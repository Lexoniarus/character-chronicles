import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { reachArm } from '../src/three/ArmContact.ts';

function arm() {
  const root = new THREE.Group(),
    upper = new THREE.Bone(),
    lower = new THREE.Bone(),
    hand = new THREE.Bone();
  root.add(upper);
  upper.add(lower);
  lower.add(hand);
  lower.position.set(0.5, 0, 0);
  hand.position.set(0.5, 0, 0);
  lower.rotation.z = -0.5;
  root.position.set(2, 1, -3);
  root.rotation.y = 0.7;
  root.updateMatrixWorld(true);
  return { root, upper, lower, hand };
}
test('an explicit World wrist constraint reaches a target with fixed lengths and World orientation', () => {
  const { root, upper, lower, hand } = arm();
  const target = root.localToWorld(new THREE.Vector3(0.4, -0.5, 0.2));
  const rotation = hand.getWorldQuaternion(new THREE.Quaternion());
  reachArm(upper, lower, hand, target, 1, { preserveWristLocal: false });
  root.updateMatrixWorld(true);
  assert.ok(hand.getWorldPosition(new THREE.Vector3()).distanceTo(target) < 1e-5);
  assert.ok(
    Math.abs(
      upper
        .getWorldPosition(new THREE.Vector3())
        .distanceTo(lower.getWorldPosition(new THREE.Vector3())) - 0.5,
    ) < 1e-8,
  );
  assert.ok(
    Math.abs(
      lower
        .getWorldPosition(new THREE.Vector3())
        .distanceTo(hand.getWorldPosition(new THREE.Vector3())) - 0.5,
    ) < 1e-8,
  );
  assert.ok(hand.getWorldQuaternion(new THREE.Quaternion()).angleTo(rotation) < 1e-7);
});
test('out of reach targets clamp anatomically and invalid/zero-weight correction is inert', () => {
  const { root, upper, lower, hand } = arm();
  const before = upper.quaternion.clone();
  reachArm(upper, lower, hand, new THREE.Vector3(NaN, 0, 0), 1);
  reachArm(upper, lower, hand, new THREE.Vector3(100, 0, 0), 0);
  assert.deepEqual(upper.quaternion.toArray(), before.toArray());
  reachArm(upper, lower, hand, new THREE.Vector3(100, 0, 0), 1);
  root.updateMatrixWorld(true);
  const distance = hand
    .getWorldPosition(new THREE.Vector3())
    .distanceTo(upper.getWorldPosition(new THREE.Vector3()));
  assert.ok(distance < 1 && distance > 0.99);
});

test('arm contact can preserve the native local wrist instead of locking its old World orientation', () => {
  const { root, upper, lower, hand } = arm();
  hand.quaternion.setFromEuler(new THREE.Euler(0.2, -0.15, 0.3));
  root.updateMatrixWorld(true);
  const local = hand.quaternion.clone(),
    world = hand.getWorldQuaternion(new THREE.Quaternion());
  const target = root.localToWorld(new THREE.Vector3(0.3, 0.5, 0.2));
  reachArm(upper, lower, hand, target, 1);
  root.updateMatrixWorld(true);
  assert.deepEqual(hand.quaternion.toArray(), local.toArray());
  assert.ok(
    hand.getWorldQuaternion(new THREE.Quaternion()).angleTo(world) > 0.1,
    'hand follows the newly oriented forearm',
  );
  assert.ok(hand.getWorldPosition(new THREE.Vector3()).distanceTo(target) < 1e-5);
});
