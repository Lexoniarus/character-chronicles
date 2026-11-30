import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { roomProtocol } from '../src/bridge/commands.ts';

const source = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');

test('the sole Room entry requires a 3D scene and has no legacy renderer fallback', () => {
  assert.equal(roomProtocol, 9);
  assert.doesNotMatch(source('bootstrap.ts'), /new RoomView|room\/RoomView/);
  assert.match(source('bootstrap.ts'), /keine gültige 3D-Szene/);
  assert.doesNotMatch(
    source('room/RoomRenderer.ts'),
    /from[^;]*(?:AikoView|RoomView|ConnectFourScene)/,
  );
  for (const name of [
    'RoomView',
    'AikoView',
    'RoomCamera',
    'RoomProjection',
    'RoomScene',
  ])
    assert.equal(
      existsSync(new URL('../src/room/' + name + '.ts', import.meta.url)),
      false,
    );
});
import { validateManifest } from '../src/platforms/browser/PackageImporter.ts';
import { supportsRuntime } from '../src/platforms/browser/PackageStore.ts';

test('the starter admits protocol 9 and refuses legacy runtime fallback', () => {
  const manifest = {
    format: 2,
    applicationId: 'character-chronicles',
    protocol: 9,
    saveSchema: 9,
    version: 'test',
    entry: 'app.js',
    files: { 'app.js': { size: 1, sha256: 'a'.repeat(64) } },
  };
  assert.equal(validateManifest(manifest).protocol, 9);
  for (const protocol of [1, 2, 3, 4, 5, 6, 7, 8])
    assert.throws(() => validateManifest({ ...manifest, protocol }));
  assert.throws(() => validateManifest({ ...manifest, saveSchema: 6 }));
  assert.equal(
    supportsRuntime({
      format: 2,
      applicationId: 'character-chronicles',
      protocol: 9,
      saveSchema: 9,
    }),
    true,
  );
  assert.equal(
    supportsRuntime({
      format: 2,
      applicationId: 'character-chronicles',
      protocol: 8,
      saveSchema: 9,
    }),
    false,
  );
  assert.equal(
    supportsRuntime({
      format: 2,
      applicationId: 'character-chronicles',
      protocol: 2,
      saveSchema: 9,
    }),
    false,
  );
  assert.equal(
    supportsRuntime({
      format: 2,
      applicationId: 'character-chronicles',
      protocol: 1,
      saveSchema: 6,
    }),
    false,
  );
  assert.equal(
    supportsRuntime({
      format: 2,
      applicationId: 'character-chronicles',
      saveSchema: 9,
    }),
    false,
  );
});
