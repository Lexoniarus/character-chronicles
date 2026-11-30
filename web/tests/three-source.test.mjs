import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildMaisonetteRoom } from '../src/three/MaisonetteRoom.ts';
import { MAISONETTE_PLAN } from '../src/three/maisonette/MaisonettePlan.ts';

test('the imported V37 rendering dependency closure has no missing or changed sources', () => {
  const base = new URL('../src/three/vendor/v37/', import.meta.url);
  const inventory = JSON.parse(readFileSync(new URL('SOURCE.json', base), 'utf8'));
  assert.ok(inventory.files.length > 0);
  for (const file of inventory.files) {
    const hash = createHash('sha256')
      .update(readFileSync(new URL(file.file, base), 'utf8').replaceAll('\r\n', '\n'))
      .digest('hex');
    assert.equal(hash, file.importSHA256, file.file);
    assert.doesNotMatch(
      file.file,
      /(?:^|\/)(main|autonomy|duplexRoutineAdapter|developmentEditor)\./,
    );
  }
});

test('V37 constructs the two-storey structure before licensed furniture is loaded', () => {
  const room = buildMaisonetteRoom();
  const shared = JSON.parse(
    readFileSync(
      new URL('../../aiko_pet/assets/room/maisonette/layout.json', import.meta.url),
      'utf8',
    ),
  );
  assert.deepEqual(room.floorAreas, shared.floors);
  for (const item of shared.furniture) {
    const original = MAISONETTE_PLAN.furniture.find((entry) => entry.id === item.id);
    assert.equal(original.floor, item.floor);
    const pose = original;
    assert.equal(pose.x, item.x);
    assert.equal(pose.z, item.z);
  }
  assert.equal(room.floorAreas.length, 2);
  assert.equal(room.editableFurniture.size, 0);
  assert.equal(typeof room.loadFurniture, 'function');
  assert.equal(typeof room.installFurniture, 'function');
  room.dispose();
  room.root.traverse((mesh) => {
    mesh.geometry?.dispose();
    for (const material of mesh.material
      ? Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]
      : [])
      material.dispose();
  });
});
