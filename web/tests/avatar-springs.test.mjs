import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { VRMSpringBoneJoint, VRMSpringBoneManager } from '@pixiv/three-vrm';
import { AvatarSpringController } from '../src/three/AvatarSpringController.ts';
import { AvatarModel } from '../src/three/AvatarModel.ts';
import { legacyActorMetrics } from '../src/three/ActorMetrics.ts';

function fixture() {
  const group = new THREE.Group(),
    head = new THREE.Bone(),
    hair = new THREE.Bone(),
    tail = new THREE.Bone();
  group.add(head);
  head.add(hair);
  hair.add(tail);
  head.position.y = 1.4;
  tail.position.y = -0.2;
  group.updateMatrixWorld(true);
  const manager = new VRMSpringBoneManager(),
    joint = new VRMSpringBoneJoint(hair, tail, { stiffness: 0.6, gravityPower: 0.3 });
  manager.addJoint(joint);
  manager.setInitState();
  return { group, head, hair, tail, manager };
}

test('real spring joints stay in authored local shape throughout bed entry, lying and exit, then resume', () => {
  const f = fixture(),
    controller = new AvatarSpringController(f.manager, f.head),
    rest = f.hair.quaternion.clone();
  controller.update(0.016, false);
  f.head.rotation.z = 0.3;
  f.group.updateMatrixWorld(true);
  controller.update(0.016, false);
  assert.ok(f.hair.quaternion.angleTo(rest) > 1e-5, 'upright secondary motion is live');
  for (let frame = 0; frame <= 120; frame++) {
    const phase = frame / 120;
    f.head.rotation.x = (Math.sin(phase * Math.PI) * Math.PI) / 2;
    f.group.position.set(phase * 2, Math.sin(phase * Math.PI) * 0.7, -phase);
    f.group.updateMatrixWorld(true);
    controller.update(1 / 60, true);
    assert.ok(
      f.hair.quaternion.angleTo(rest) < 1e-7,
      `stable local hair at transition frame ${frame}`,
    );
    assert.ok(
      f.tail.getWorldPosition(new THREE.Vector3()).toArray().every(Number.isFinite),
    );
  }
  f.head.rotation.set(0, 0, 0);
  f.group.updateMatrixWorld(true);
  controller.update(1 / 60, false);
  assert.ok(
    f.hair.quaternion.angleTo(rest) < 0.05,
    'no old lying velocity leaks into standing',
  );
  f.head.rotation.z = 0.2;
  f.group.updateMatrixWorld(true);
  controller.update(1 / 60, false);
  assert.ok(f.hair.quaternion.angleTo(rest) > 1e-5);
});

test('large World or head discontinuities rebase real spring history instead of launching hair', () => {
  const f = fixture(),
    controller = new AvatarSpringController(f.manager, f.head);
  controller.update(0.016, false);
  f.group.position.set(10, 3, -8);
  f.head.rotation.x = 1.5;
  f.group.updateMatrixWorld(true);
  controller.update(0.016, false);
  assert.ok(f.hair.quaternion.angleTo(new THREE.Quaternion()) < 0.15);
  assert.ok(
    f.tail
      .getWorldPosition(new THREE.Vector3())
      .distanceTo(f.hair.getWorldPosition(new THREE.Vector3())) -
      0.2 <
      1e-7,
  );
});

test('AvatarModel applies spring policy after the raw pose within the single native update', () => {
  const f = fixture(),
    events = [];
  const original = f.manager.update;
  const vrm = {
    springBoneManager: f.manager,
    humanoid: {
      getNormalizedBoneNode: (name) => (name === 'head' ? f.head : null),
      getRawBoneNode: (name) => (name === 'head' ? f.head : null),
    },
    update(dt) {
      events.push('raw pose');
      f.head.rotation.x = 1.2;
      f.group.updateMatrixWorld(true);
      this.springBoneManager.update(dt);
      events.push('native complete');
    },
  };
  const model = new AvatarModel(
    f.group,
    legacyActorMetrics,
    { idle: new THREE.AnimationClip('Idle', 1, []) },
    vrm,
  );
  model.update(0.1, true);
  assert.deepEqual(events, ['raw pose', 'native complete']);
  assert.ok(f.hair.quaternion.angleTo(new THREE.Quaternion()) < 1e-7);
  model.dispose();
  assert.equal(
    f.manager.update,
    original,
    'component callback is restored on teardown',
  );
});
