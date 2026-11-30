import assert from 'node:assert/strict';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { application } from '../src/platforms/browser/ApplicationIdentity.ts';
import {
  importPackage,
  validateManifest,
} from '../src/platforms/browser/PackageImporter.ts';
import {
  installPublishedPackage,
  validatePublishedPackage,
} from '../src/platforms/browser/PublishedPackage.ts';
import {
  activatePackage,
  stagePackage,
  validateInstalledPackage,
} from '../src/platforms/browser/PackageStore.ts';
import { BrowserVoicePreferences } from '../src/platforms/browser/BrowserVoicePreferences.ts';

const identity = { format: 2, applicationId: 'character-chronicles' };

const manifest = {
  ...identity,
  protocol: 9,
  saveSchema: 9,
  version: 'checked',
  entry: 'app.js',
  files: { 'app.js': { size: 0, sha256: '0'.repeat(64) } },
};

const publication = {
  ...identity,
  version: 'checked',
  package: 'packages/checked.zip',
  size: 123,
  manifestSHA256: '0'.repeat(64),
};

const installed = {
  ...identity,
  id: 'checked',
  version: 'checked',
  entry: 'app.js',
  protocol: 9,
  saveSchema: 9,
  installedAt: 1,
};

function replace(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else delete globalThis[name];
  });
}

test('distribution validators reject legacy, missing and foreign application identity', () => {
  for (const [validate, good] of [
    [validateManifest, manifest],
    [validatePublishedPackage, publication],
    [validateInstalledPackage, installed],
  ]) {
    assert.deepEqual(validate(good), good);
    for (const bad of [
      { ...good, format: 1 },
      { ...good, applicationId: undefined },
      { ...good, applicationId: 'aiko-desktop-pet' },
      { ...good, applicationId: 'magical-handy-cats' },
    ])
      assert.throws(() => validate(bad));
  }
});

test('foreign offers and installed records fail before network or IndexedDB writes', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', () => {
    throw Error('unexpected fetch');
  });
  let databaseOpens = 0;
  replace(t, 'indexedDB', {
    open() {
      databaseOpens++;
      throw Error('unexpected database');
    },
  });
  const foreign = { applicationId: 'aiko-desktop-pet' };
  await assert.rejects(
    installPublishedPackage({ ...publication, ...foreign }, () => {}),
  );
  await assert.rejects(stagePackage({ ...installed, ...foreign }));
  await assert.rejects(activatePackage({ ...installed, ...foreign }));
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(databaseOpens, 0);
});

test('a foreign ZIP cannot create or prune a cache or touch the save database', async (t) => {
  const touched = [];
  replace(t, 'location', { href: 'http://127.0.0.1:8942/' });
  replace(t, 'navigator', {
    locks: {
      request(name, callback) {
        assert.equal(name, application.installerLock);
        return callback();
      },
    },
  });
  replace(t, 'caches', {
    open() {
      touched.push('cache open');
      throw Error('unexpected cache');
    },
    delete() {
      touched.push('cache deletion');
    },
  });
  replace(t, 'indexedDB', {
    open() {
      touched.push('database');
      throw Error('unexpected database');
    },
  });
  for (const change of [{ format: 1 }, { applicationId: 'magical-handy-cats' }]) {
    const archive = zipSync({
      'manifest.json': strToU8(JSON.stringify({ ...manifest, ...change })),
      'app.js': new Uint8Array(),
    });
    const blob = new Blob([archive]);
    await assert.rejects(
      importPackage(blob, () => {}),
      /Character-Chronicles-Starter/,
    );
  }
  assert.deepEqual(touched, []);
});

test('voice preferences preserve an existing Aiko setting on the same origin', (t) => {
  const values = new Map([['aiko.room.voice.enabled', 'false']]);
  replace(t, 'localStorage', {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  });
  const preferences = new BrowserVoicePreferences();
  assert.equal(preferences.enabled, true);
  preferences.setEnabled(false);
  assert.equal(values.get('aiko.room.voice.enabled'), 'false');
  assert.equal(values.get(application.voicePreference), 'false');
});
