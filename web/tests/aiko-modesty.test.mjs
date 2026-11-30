import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MToonMaterial } from '@pixiv/three-vrm';
import { applyAikoModesty } from '../src/three/AikoModesty.ts';

function material(name) {
  const m = new MToonMaterial();
  m.name = name;
  m.color.setRGB(.8, .6, .5);
  m.shadeColorFactor.setRGB(.4, .3, .2);
  m.map = new THREE.Texture();
  m.shadeMultiplyTexture = m.map;
  m.side = THREE.DoubleSide;
  m.alphaTest = .5;
  return m;
}

function skinned(name, mat, ys) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(
    ys.flatMap((y, i) => [i % 3 * .03, y, 0]), 3,
  ));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array(ys.length * 4).fill(0), 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(ys.flatMap(() => [1, 0, 0, 0]), 4));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(ys.flatMap((_, i) => [i / ys.length, .5]), 2));
  geometry.morphAttributes.position = [geometry.attributes.position.clone()];
  geometry.setIndex(ys.map((_, i) => i));
  geometry.addGroup(0, ys.length, 0);
  const mesh = new THREE.SkinnedMesh(geometry, [mat]);
  mesh.name = name;
  const bone = new THREE.Bone();
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  return mesh;
}

test('modesty isolates pelvis triangles and preserves native skin elsewhere and all rig data', () => {
  const root = new THREE.Group();
  const skin = material('N00_000_00_Body_00_SKIN');
  const body = skinned('Body_0', skin, [.7, .8, .9, 1.1, 1.2, 1.3]);
  const hand = skinned('Body_2', skin, [1.15, 1.17, 1.18]);
  const faceMaterial = material('N00_000_00_Face_00_SKIN');
  const face = skinned('Face', faceMaterial, [1.5, 1.6, 1.7]);
  const sourceGeometry = body.geometry;
  const handGeometry = hand.geometry;
  const oldUV = Array.from(sourceGeometry.attributes.uv.array);
  const skeleton = body.skeleton;
  root.add(body, hand, face);
  applyAikoModesty(root);
  assert.equal(body.userData.aikoModestyTriangles, 1);
  assert.equal(body.material[0], skin);
  const black = body.material[1];
  assert.ok(black instanceof MToonMaterial);
  assert.equal(black.color.getHex(), 0);
  assert.equal(black.shadeColorFactor.getHex(), 0);
  assert.equal(black.map, null);
  assert.equal(black.alphaTest, 0);
  assert.equal(black.transparent, false);
  assert.equal(black.opacity, 1);
  assert.equal(body.skeleton, skeleton);
  for (const key of ['position', 'skinIndex', 'skinWeight', 'uv'])
    assert.deepEqual(body.geometry.attributes[key].array, sourceGeometry.attributes[key].array);
  assert.deepEqual(body.geometry.morphAttributes.position[0].array, sourceGeometry.morphAttributes.position[0].array);
  assert.deepEqual(Array.from(body.geometry.attributes.uv.array), oldUV);
  assert.equal(sourceGeometry.groups.length, 1);
  assert.equal(hand.geometry, handGeometry);
  assert.equal(face.material[0], faceMaterial);
  assert.ok(skin.map);
  assert.notEqual(skin.color.getHex(), 0);
});

test('skirt uses exclusive front and back MToon layers with the original skeleton', () => {
  const root = new THREE.Group();
  const original = material('N00_001_03_Bottoms_01_CLOTH');
  const skirt = skinned('Body_8', original, [.7, .8, .9]);
  root.add(skirt);
  applyAikoModesty(root);
  const liner = root.children.find((object) => object.userData.aikoModestyLiner);
  assert.ok(liner instanceof THREE.SkinnedMesh);
  assert.equal(skirt.material[0].side, THREE.FrontSide);
  assert.equal(liner.material.side, THREE.BackSide);
  assert.equal(original.side, THREE.DoubleSide, 'source material is not mutated');
  assert.equal(skirt.material[0].map, original.map);
  assert.equal(liner.material.map, null);
  assert.equal(liner.skeleton, skirt.skeleton);
  assert.equal(liner.morphTargetInfluences, skirt.morphTargetInfluences);
  assert.deepEqual(liner.bindMatrix.elements, skirt.bindMatrix.elements);
  assert.deepEqual(liner.geometry.index.array, skirt.geometry.index.array);
  const count = root.children.length;
  applyAikoModesty(root);
  assert.equal(root.children.length, count, 'loading twice does not accumulate liners');
});
