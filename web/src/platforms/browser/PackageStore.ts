import { application } from './ApplicationIdentity.ts';
import { roomProtocol, roomSaveSchema } from '../../bridge/commands.ts';

export interface InstalledPackage {
  format: typeof application.packageFormat;
  applicationId: typeof application.id;
  id: string;
  version: string;
  entry: string;
  installedAt: number;
  protocol?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | typeof roomProtocol;
  saveSchema?: number;
}
/** Distribution identity is checked independently from gameplay compatibility. */

export function supportsRuntime(installed: InstalledPackage): boolean {
  return (
    installed.format === application.packageFormat &&
    installed.applicationId === application.id &&
    installed.protocol === roomProtocol &&
    installed.saveSchema === roomSaveSchema
  );
}

export function validateInstalledPackage(value: unknown): InstalledPackage {
  const installed = value as Partial<InstalledPackage> | null;
  if (
    !installed ||
    !supportsRuntime(installed as InstalledPackage) ||
    typeof installed.id !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,80}$/.test(installed.id) ||
    typeof installed.version !== 'string' ||
    !/^[\w.-]{1,80}$/.test(installed.version) ||
    typeof installed.entry !== 'string' ||
    !/^[a-zA-Z0-9_.\-/]+\.js$/.test(installed.entry) ||
    installed.entry.split('/').some((part) => !part || part === '.' || part === '..') ||
    !Number.isSafeInteger(installed.installedAt) ||
    installed.installedAt! < 0
  ) {
    throw new Error('Dieses installierte Paket gehört nicht zu Character Chronicles.');
  }
  return installed as InstalledPackage;
}

const databaseName = application.packageDatabase;

export const packageCachePrefix = application.packageCachePrefix;

export function packageDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('settings');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onblocked = () =>
      reject(new Error('Bitte andere Character-Chronicles-Fenster schließen.'));
  });
}

async function storedPackage(key: string): Promise<InstalledPackage | undefined> {
  const db = await packageDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('settings').objectStore('settings').get(key);
      request.onsuccess = () => {
        try {
          resolve(
            request.result === undefined
              ? undefined
              : validateInstalledPackage(request.result),
          );
        } catch (error) {
          reject(error);
        }
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export const activePackage = (): Promise<InstalledPackage | undefined> =>
  storedPackage('active');

export const pendingPackage = (): Promise<InstalledPackage | undefined> =>
  storedPackage('pending');

export async function stagePackage(value: InstalledPackage): Promise<void> {
  validateInstalledPackage(value);
  const db = await packageDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('settings', 'readwrite');
      tx.objectStore('settings').put(value, 'pending');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function activatePackage(value: InstalledPackage): Promise<void> {
  validateInstalledPackage(value);
  const current = await activePackage();
  if ((value.saveSchema ?? 6) < (current?.saveSchema ?? 6))
    throw new Error(
      'Diese ältere Version unterstützt den aktualisierten Spielstand nicht.',
    );
  const db = await packageDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('settings', 'readwrite');
      const store = tx.objectStore('settings');
      const previous = store.get('active');
      previous.onsuccess = () => {
        if (previous.result) store.put(previous.result, 'previous');
        store.put(value, 'active');
        store.delete('pending');
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Paketaktivierung abgebrochen.'));
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
/** Call with the save writer and package installer locks held. */

export async function prunePackageCaches(): Promise<void> {
  const preserved = await Promise.all(
    ['active', 'previous', 'pending'].map(storedPackage),
  );
  const keep = new Set(
    preserved.filter((item) => !!item).map((item) => packageCachePrefix + item.id),
  );
  for (const name of await caches.keys()) {
    if (name.startsWith(packageCachePrefix) && !keep.has(name))
      await caches.delete(name);
  }
}
// Never switch packages or prune files while a runtime owns the pet database.
// A second window must not change the program beneath an existing session.

export async function activatePendingPackage(): Promise<boolean> {
  return navigator.locks.request(
    application.writerLock,
    { ifAvailable: true },
    async (writer) => {
      if (!writer) return false;
      return navigator.locks.request(
        application.installerLock,
        { ifAvailable: true },
        async (installer) => {
          if (!installer) return false;
          const pending = await pendingPackage();
          if (pending) await activatePackage(pending);
          await prunePackageCaches();
          return !!pending;
        },
      );
    },
  );
}

export function packageRoot(id: string): URL {
  return new URL(
    `${application.packageDirectory}/${encodeURIComponent(id)}/`,
    new URL('./', location.href),
  );
}
