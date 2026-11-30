import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BodyAnimationController } from '../src/three/BodyAnimationController.ts';
import { VRMSpringBoneJoint, VRMSpringBoneManager } from '@pixiv/three-vrm';
import { disableBodySprings } from '../src/three/BodySpringPolicy.ts';

test('development physics excludes bust, skirt and blazer while preserving hair', () => {
  const manager = new VRMSpringBoneManager();
  const root = new THREE.Group();
  const joints = [
    'J_Sec_L_Bust1',
    'J_Sec_R_Bust2',
    'J_Sec_L_SkirtBack_01',
    'J_Sec_R_CoatSkirtSide2_02',
    'J_Sec_Hair1_01',
  ].map((name) => {
    const bone = new THREE.Bone(),
      child = new THREE.Bone();
    bone.name = name;
    child.position.y = 0.1;
    bone.add(child);
    root.add(bone);
    return new VRMSpringBoneJoint(bone, child);
  });
  root.updateMatrixWorld(true);
  for (const joint of joints) manager.addJoint(joint);
  manager.setInitState();
  for (const joint of joints) joint.bone.rotation.z = 0.4;
  assert.equal(disableBodySprings(manager), 4);
  assert.deepEqual([...manager.joints], [joints[4]]);
  for (const joint of joints.slice(0, 4))
    assert.ok(joint.bone.quaternion.angleTo(new THREE.Quaternion()) < 1e-6);
  assert.ok(joints[4].bone.rotation.z > 0.3);
  assert.equal(disableBodySprings(manager), 0);
});

test('body loops, crossfades and pause preserve independent face and world placement', () => {
  const group = new THREE.Group();
  const bone = new THREE.Bone();
  bone.name = 'hips';
  group.add(bone);
  group.position.set(4, 2, 6);
  const idle = new THREE.AnimationClip('Idle', 1, [
    new THREE.NumberKeyframeTrack('hips.position[y]', [0, 0.5, 1], [1, 1.1, 1]),
  ]);
  const walk = new THREE.AnimationClip('Walk', 1, [
    new THREE.NumberKeyframeTrack('hips.position[y]', [0, 0.5, 1], [1, 1.2, 1]),
  ]);
  const actor = new BodyAnimationController(group, idle, walk, 2);
  assert.equal(bone.position.y, 1, 'initial pose before visibility');
  actor.update(0.1);
  const frozen = bone.position.y;
  actor.update(0);
  assert.equal(bone.position.y, frozen);
  for (let cycle = 0; cycle < 4; cycle++) {
    actor.setWalking(true, 2);
    for (let i = 0; i < 25; i++) actor.update(0.1);
    actor.setWalking(false);
    for (let i = 0; i < 25; i++) actor.update(0.1);
  }
  assert.deepEqual(group.position.toArray(), [4, 2, 6]);
  actor.setWalking(true, 0);
  for (let i = 0; i < 3; i++) actor.update(0.1);
  const stationary = bone.position.y;
  actor.update(0.1);
  assert.equal(
    bone.position.y,
    stationary,
    'no walking in place while navigation is stalled',
  );
  actor.dispose();
});

test('walk speed follows source stride instead of a fixed multiplier', () => {
  function sample(speed) {
    const group = new THREE.Group(),
      bone = new THREE.Bone();
    bone.name = 'hips';
    group.add(bone);
    const clip = new THREE.AnimationClip('Walk', 1, [
      new THREE.NumberKeyframeTrack('hips.position[y]', [0, 1], [0, 1]),
    ]);
    const actor = new BodyAnimationController(
      group,
      new THREE.AnimationClip('Idle', 1, []),
      clip,
      2,
    );
    actor.setWalking(true, speed);
    for (let i = 0; i < 4; i++) actor.update(0.1);
    const y = bone.position.y;
    actor.dispose();
    return y;
  }
  assert.ok(Math.abs(sample(2) - 0.4) < 1e-6);
  assert.ok(Math.abs(sample(1) - 0.2) < 1e-6);
});
