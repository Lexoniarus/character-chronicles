import { application } from './ApplicationIdentity.ts';
import { RoomCommandError } from '../../bridge/RoomClient.ts';
import type { RoomClient, RoomReply } from '../../bridge/RoomClient.ts';
import { roomProtocol, type RoomCommandName } from '../../bridge/commands.ts';
import { activePackage, packageRoot } from './PackageStore.ts';

export class BrowserRoomClient implements RoomClient {
  private worker = new Worker(new URL('./python.worker.ts', import.meta.url), {
    type: 'module',
  });
  private sequence = 0;
  private pending = new Map<
    number,
    {
      resolve: (value: RoomReply) => void;
      reject: (error: Error) => void;
      message: Record<string, unknown>;
    }
  >();
  private unsaved?: { id: number; message: Record<string, unknown> };
  private unlock: (() => void) | undefined;
  private initialized = false;
  private failure: Error | undefined;
  constructor() {
    this.worker.onmessage = (event) => {
      const reply = event.data as RoomReply;
      const pending = this.pending.get(reply.requestId);
      if (!pending) return;
      this.pending.delete(reply.requestId);
      if (reply.protocol !== roomProtocol)
        pending.reject(new Error('Unpassendes Zimmerprotokoll.'));
      else if (reply.ok) {
        if (this.unsaved?.id === reply.requestId) this.unsaved = undefined;
        pending.resolve(reply);
      } else {
        if (reply.saved === false && !this.unsaved)
          this.unsaved = { id: reply.requestId, message: pending.message };
        pending.reject(
          new RoomCommandError(
            reply.error ?? 'Aiko meldet einen Fehler.',
            reply.requestId,
            reply.saved !== false,
          ),
        );
      }
    };
    this.worker.onerror = (event) => {
      this.failure = new Error(event.message);
      for (const pending of this.pending.values()) pending.reject(this.failure);
      this.pending.clear();
    };
  }
  async initialize(root: string): Promise<RoomReply> {
    await new Promise<void>((resolve, reject) => {
      void navigator.locks
        .request(application.writerLock, { ifAvailable: true }, async (lock) => {
          if (!lock) {
            reject(new Error('Aiko ist bereits in einem anderen Fenster geöffnet.'));
            return;
          }
          await new Promise<void>((release) => {
            this.unlock = release;
            resolve();
          });
        })
        .catch(reject);
    });
    const active = await activePackage();
    if (!active || packageRoot(active.id).href !== root)
      throw new Error('Die App-Version hat sich geändert. Bitte Aiko neu öffnen.');
    const reply = await this.request({ name: 'initialize', root });
    this.initialized = true;
    return reply;
  }
  private request(
    message: Record<string, unknown>,
    requestId = ++this.sequence,
  ): Promise<RoomReply> {
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject, message });
      this.worker.postMessage({ ...message, requestId });
    });
  }
  command(
    name: RoomCommandName,
    args: Record<string, unknown> = {},
  ): Promise<RoomReply> {
    return this.request({ name, args });
  }
  retry(requestId: number): Promise<RoomReply> {
    if (this.unsaved?.id !== requestId)
      return Promise.reject(new Error('Keine passende ungespeicherte Aktion.'));
    return this.request(this.unsaved.message, requestId);
  }
  async close(preserveOnFailure = false): Promise<void> {
    if (preserveOnFailure) {
      if (this.failure) throw this.failure;
      if (this.initialized) await this.command('suspend');
      this.worker.terminate();
      this.unlock?.();
      return;
    }
    try {
      if (this.initialized && !this.failure) await this.command('suspend');
    } finally {
      this.worker.terminate();
      this.unlock?.();
    }
  }
}
