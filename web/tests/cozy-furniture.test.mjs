import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildMaisonetteRoom } from '../src/three/MaisonetteRoom.ts';
import { FurnitureModels } from '../src/three/maisonette/FurnitureModels.ts';
import { MAISONETTE_PLAN as plan } from '../src/three/maisonette/MaisonettePlan.ts';
import { furnitureFixture } from './helpers/cozy-fixture.mjs';

test('missing purchased furniture fails instead of restoring procedural furniture', () => {
  const models = new FurnitureModels(new THREE.Group());
  assert.throws(() => models.create(plan.furniture[0]), /Missing bought furniture/);
});

test('failed replacement preserves the installed room and releases rejected resources', () => {
  const room = buildMaisonetteRoom();
  room.installFurniture(furnitureFixture());
  const original = room.editableFurniture.get('sofa');
  const invalid = furnitureFixture();
  invalid.getObjectByName('wall_clock').removeFromParent();
  let disposed = 0;
  invalid
    .getObjectByName('sofa')
    .children[0].geometry.addEventListener('dispose', () => disposed++);
  assert.throws(() => room.installFurniture(invalid), /wall_clock/);
  assert.equal(disposed, 1);
  assert.equal(room.editableFurniture.get('sofa'), original);
  assert.ok(original.parent);
  room.dispose();
});

test('room teardown detaches shared furniture before general scene resource cleanup', () => {
  const room = buildMaisonetteRoom();
  const source = furnitureFixture();
  // Real GLBs share atlases and geometry across clones and variants.
  const mesh = source.getObjectByName('sofa').children[0];
  source.getObjectByName('armchair').children[0].geometry = mesh.geometry;
  source.getObjectByName('armchair').children[0].material = mesh.material;
  const atlas = new THREE.Texture();
  mesh.material.map = atlas;
  let geometries = 0,
    materials = 0,
    textures = 0;
  mesh.geometry.addEventListener('dispose', () => geometries++);
  mesh.material.addEventListener('dispose', () => materials++);
  atlas.addEventListener('dispose', () => textures++);
  room.installFurniture(source);
  room.dispose();
  room.root.traverse((object) => {
    assert.notEqual(object.userData.source, 'cozy-interiors');
  });
  room.dispose();
  assert.deepEqual([geometries, materials, textures], [1, 1, 1]);
});

const path = process.env.CC_FURNITURE_FILE ?? '';

test(
  'private bought geometry fits rooms without runtime scaling',
  {
    skip:
      !path || !existsSync(path)
        ? 'CC_FURNITURE_FILE private fixture unavailable'
        : false,
  },
  async () => {
    const file = readFileSync(path);
    const length = file.readUInt32LE(12);
    const doc = JSON.parse(file.subarray(20, 20 + length).toString('utf8'));
    assert.ok(doc.images.length <= 2, 'shared atlases deduplicated');
    for (const r of [...doc.buffers, ...doc.images]) assert.equal(r.uri, undefined);
    // Measure actual source geometry in Node without requiring an image decoder.
    // Renderer QA uses the original, unmodified GLB including its materials.
    doc.materials = doc.materials.map(() => ({ pbrMetallicRoughness: {} }));
    doc.images = [];
    doc.textures = [];
    let json = Buffer.from(JSON.stringify(doc));
    json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
    const binary = file.subarray(20 + length),
      header = Buffer.alloc(20);
    header.write('glTF');
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(20 + json.length + binary.length, 8);
    header.writeUInt32LE(json.length, 12);
    header.write('JSON', 16);
    const bytes = Buffer.concat([header, json, binary]);
    const gltf = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
    const room = buildMaisonetteRoom();
    room.installFurniture(gltf.scene);
    assert.equal(room.editableFurniture.size, 18);
    room.root.updateMatrixWorld(true);
    const boxes = [];
    for (const item of plan.furniture) {
      const object = room.editableFurniture.get(item.id),
        b = new THREE.Box3().setFromObject(object);
      assert.equal(object.scale.x, 1);
      const region = plan.rooms.find((r) => r.id === item.room).bounds;
      assert.ok(
        b.min.x >= region[0] - 1e-5 && b.max.x <= region[1] + 1e-5,
        item.id + ' room X',
      );
      assert.ok(
        b.min.z >= region[2] - 1e-5 && b.max.z <= region[3] + 1e-5,
        item.id + ' room Z',
      );
      assert.ok(b.max.x - b.min.x <= item.size[0] + 1e-5, item.id + ' footprint X');
      assert.ok(b.max.z - b.min.z <= item.size[1] + 1e-5, item.id + ' footprint Z');
      assert.ok(
        Math.abs(b.min.y - item.floor * plan.floorRise) < 1e-5,
        item.id + ' floor',
      );
      assert.ok(b.max.y < plan.shell.topY, item.id + ' headroom');
      boxes.push([item, b]);
    }
    for (const [i, [a, x]] of boxes.entries())
      for (const [b, y] of boxes.slice(i + 1)) {
        if (a.floor !== b.floor) continue;
        const dx = Math.min(x.max.x, y.max.x) - Math.max(x.min.x, y.min.x);
        const dz = Math.min(x.max.z, y.max.z) - Math.max(x.min.z, y.min.z);
        assert.ok(dx < 1e-5 || dz < 1e-5, a.id + '/' + b.id + ' no overlap');
      }
    room.dispose();
  },
);
