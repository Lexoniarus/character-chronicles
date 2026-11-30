import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AvatarMouthAnchor } from '../src/three/AvatarMouthAnchor.ts';

test('mouth contact follows actual skinned head and current speech morphs without writing them', () => {
  const root = new THREE.Group(),
    head = new THREE.Bone();
  root.add(head);
  head.position.y = 1;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [-0.02, 1.1, 0.1, 0.02, 1.1, 0.1, 0, 1.12, 0.1],
      3,
    ),
  );
  geometry.setAttribute(
    'skinIndex',
    new THREE.Uint16BufferAttribute(Array(12).fill(0), 4),
  );
  geometry.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4),
  );
  geometry.morphTargetsRelative = true;
  const mouthO = new THREE.Float32BufferAttribute(
    [0, -0.01, 0, 0, -0.01, 0, 0, -0.01, 0],
    3,
  );
  mouthO.name = 'Fcl_MTH_O';
  const mouthA = new THREE.Float32BufferAttribute(
    [0, -0.02, 0, 0, -0.02, 0, 0, -0.02, 0],
    3,
  );
  mouthA.name = 'Fcl_MTH_A';
  geometry.morphAttributes.position = [mouthO, mouthA];
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([head]));
  root.updateMatrixWorld(true);
  const anchor = new AvatarMouthAnchor(root),
    neutral = anchor.position();
  mesh.morphTargetInfluences[1] = 0.8;
  const speaking = anchor.position();
  assert.ok(Math.abs(neutral.y - speaking.y - 0.016) < 1e-6);
  const local = head.worldToLocal(speaking.clone());
  head.rotation.z = 0.6;
  root.position.set(3, 0.4, -2);
  root.updateWorldMatrix(true, true);
  assert.ok(anchor.position().distanceTo(head.localToWorld(local)) < 1e-6);
  assert.equal(mesh.morphTargetInfluences[1], 0.8);
  assert.equal(mesh.morphTargetInfluences[0], 0);
});
