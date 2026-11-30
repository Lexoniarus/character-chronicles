import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  VRMExpression,
  VRMExpressionManager,
  VRMExpressionMorphTargetBind,
} from '@pixiv/three-vrm';
import { BlinkController } from '../src/three/BlinkController.ts';
import { CameraAttentionController } from '../src/three/CameraAttentionController.ts';
import { AikoFaceController } from '../src/three/AikoFaceController.ts';
import { AvatarGazeController } from '../src/three/AvatarGazeController.ts';
import { AvatarModel } from '../src/three/AvatarModel.ts';
import { AikoHeadController } from '../src/three/AikoHeadController.ts';
import { legacyActorMetrics } from '../src/three/ActorMetrics.ts';
import { SpeechMouthController } from '../src/three/SpeechMouthController.ts';
import { NeutralFaceController } from '../src/three/NeutralFaceController.ts';

const near = (a, b, epsilon = 1e-5) =>
  assert.ok(Math.abs(a - b) < epsilon, `${a} != ${b}`);
function modelFixture() {
  const group = new THREE.Group(),
    neck = new THREE.Bone(),
    head = new THREE.Bone();
  group.add(neck);
  neck.add(head);
  head.position.y = 1.4;
  const room = new THREE.Group();
  room.position.set(10, 2, -7);
  room.rotation.y = 0.7;
  room.add(group);
  room.updateMatrixWorld(true);
  const features = [
    'Fcl_ALL_Joy',
    'Fcl_BRW_Joy',
    'Fcl_EYE_Joy',
    'Fcl_MTH_Joy',
    'Fcl_EYE_Close',
    'Fcl_BRW_Surprised',
    'Fcl_MTH_Up',
    'Fcl_BRW_Angry',
    'Fcl_EYE_Angry',
    'Fcl_MTH_Angry',
    'Fcl_BRW_Fun',
    'Fcl_MTH_A',
    'Fcl_MTH_I',
    'Fcl_MTH_U',
    'Fcl_MTH_E',
    'Fcl_MTH_O',
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  geometry.morphAttributes.position = features.map((name, i) => {
    const a = new THREE.Float32BufferAttribute([i * 0.001, 0, 0], 3);
    a.name = name;
    return a;
  });
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  group.add(mesh);
  const manager = new VRMExpressionManager(),
    full = new VRMExpression('happy');
  full.addBind(
    new VRMExpressionMorphTargetBind({ primitives: [mesh], index: 0, weight: 1 }),
  );
  manager.registerExpression(full);
  const lookAt = {
    target: null,
    autoUpdate: true,
    reset() {
      this.target = null;
    },
  };
  const vrm = {
    humanoid: { getNormalizedBoneNode: (name) => ({ head, neck })[name] ?? null },
    expressionManager: manager,
    lookAt,
    update() {
      manager.update();
    },
  };
  const model = new AvatarModel(
    group,
    legacyActorMetrics,
    { idle: new THREE.AnimationClip('Idle', 1, []) },
    vrm,
  );
  return { room, group, neck, head, mesh, manager, model, lookAt, features };
}

test('blink has close, hold and open phases, irregular intervals and no sleeping ticks', () => {
  const blink = new BlinkController(() => 0);
  near(blink.update(0.99, false), 0);
  near(blink.update(0.04, false), 0.5);
  near(blink.update(0.035, false), 1);
  near(blink.update(0.015, false), 1);
  near(blink.update(0.05, false), 0.5);
  near(blink.update(0.051, false), 0);
  near(blink.update(0.1, false), 0);
  assert.ok(blink.update(0.05, false) > 0, 'a selected double blink follows');
  near(blink.update(0.3, false), 0);
  near(blink.update(2.9, false), 0);
  near(blink.update(0.01, true), 0);
  near(blink.update(10, true), 0);
  near(blink.update(0.99, false), 0);
  const later = new BlinkController(() => 1);
  near(later.update(1.9, false), 0);
});

test('contact animation consumes Core episodes without a second proximity decision', () => {
  const attention = new CameraAttentionController();
  const contact = { id: 1, phase: 'noticed', x: 0, y: 1.45, z: -2, available: true };
  near(attention.present(contact, 0.05).reaction, 0);
  assert.ok(attention.present(contact, 0.15).reaction > 0);
  for (let i = 0; i < 50; i++) attention.present(contact, 0.05);
  near(attention.present(contact, 0.05).reaction, 0);
  near(attention.present({ ...contact, phase: 'engaged' }, 0.05).reaction, 0);
  near(attention.present({ ...contact, id: 2 }, 0.05).reaction, 0);
  assert.ok(attention.present({ ...contact, id: 2 }, 0.15).reaction > 0);
});

test('one face writer replaces whole-preset eyes during a blink without losing brow or mouth', () => {
  const f = modelFixture(),
    face = new AikoFaceController(() => 0);
  const frame = {
    rig: f.model.headRig,
    face: { id: 1, preset: 'positive', strength: 1, elapsed: 0, duration: 20 },
    attention: 0,
    sleeping: false,
    dt: 0.01,
  };
  f.manager.setValue('happy', 1);
  for (let i = 0; i < 107; i++) {
    face.update(frame);
    f.model.update(0.01);
  }
  const value = (name) => f.mesh.morphTargetInfluences[f.features.indexOf(name)];
  near(value('Fcl_ALL_Joy'), 0);
  near(value('Fcl_EYE_Close'), 1);
  near(value('Fcl_EYE_Joy'), 0);
  assert.ok(value('Fcl_BRW_Joy') > 0.59);
  assert.ok(value('Fcl_MTH_Joy') > 0.59);
  for (let i = 0; i < 30; i++) {
    face.update({ ...frame, sleeping: true });
    f.model.update(0.01);
  }
  near(value('Fcl_EYE_Close'), 1);
  for (let i = 0; i < 100; i++) {
    face.update({ ...frame, face: null, sleeping: false });
    f.model.update(0.01);
  }
  assert.ok(value('Fcl_EYE_Close') >= 0.019 && value('Fcl_EYE_Close') <= 0.061);
  assert.ok(value('Fcl_MTH_Joy') < 0.001);
  f.model.dispose();
});

test('repeated reaction snapshots do not restart a finished reaction and a new ID does', () => {
  const f = modelFixture(),
    face = new AikoFaceController(() => 1);
  const frame = {
    rig: f.model.headRig,
    face: { id: 1, preset: 'positive', strength: 1, elapsed: 0, duration: 0.1 },
    attention: 0,
    sleeping: false,
    dt: 0.01,
  };
  for (let i = 0; i < 100; i++) {
    face.update(frame);
    f.model.update(0.01);
  }
  const index = f.features.indexOf('Fcl_MTH_Joy');
  assert.ok(f.mesh.morphTargetInfluences[index] < 0.001);
  for (let i = 0; i < 5; i++) {
    face.update({ ...frame, face: { ...frame.face, id: 2 } });
    f.model.update(0.01);
  }
  assert.ok(f.mesh.morphTargetInfluences[index] > 0.05);
  f.model.dispose();
});

test('bounded additive head pose preserves rotated room coordinates and does not accumulate', () => {
  const f = modelFixture(),
    gaze = new AvatarGazeController({ ...f.model.headRig, independent: false });
  const neckBase = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(0.05, -0.08, 0.03),
  );
  const headBase = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-0.04, 0.1, 0.02),
  );
  const target = f.room.localToWorld(new THREE.Vector3(10, 8, 2));
  let previous;
  for (let i = 0; i < 600; i++) {
    gaze.restorePose();
    f.neck.quaternion.copy(neckBase);
    f.head.quaternion.copy(headBase);
    f.room.updateMatrixWorld(true);
    const base = f.head.getWorldQuaternion(new THREE.Quaternion());
    gaze.update(target, 'object', 1 / 60);
    const offset = new THREE.Euler().setFromQuaternion(
      base.clone().invert().multiply(f.head.getWorldQuaternion(new THREE.Quaternion())),
      'YXZ',
    );
    assert.ok(Math.abs(offset.x) <= Math.PI / 9 + 0.001);
    assert.ok(Math.abs(offset.y) <= Math.PI / 4 + 0.001);
    near(offset.z, 0);
    if (i === 598) previous = f.head.quaternion.clone();
  }
  near(previous.angleTo(f.head.quaternion), 0);
  assert.ok(
    f.lookAt.target === null,
    'target remains pending until the single model tick',
  );
  f.model.update(0.01);
  assert.ok(f.lookAt.target);
  gaze.restorePose();
  near(f.head.quaternion.angleTo(headBase), 0);
  near(f.neck.quaternion.angleTo(neckBase), 0);
  gaze.reset();
  f.model.update(0);
  assert.equal(f.lookAt.target, null);
  f.model.dispose();
});

test('independent head basis removes body clip droop before gaze is applied', () => {
  const f = modelFixture(),
    gaze = new AvatarGazeController(f.model.headRig);
  f.neck.rotation.x = 0.6;
  f.head.rotation.x = 0.3;
  gaze.update(null, '', 1 / 60);
  const headWorld = f.head.getWorldQuaternion(new THREE.Quaternion());
  const rootWorld = f.model.headRig.root.getWorldQuaternion(new THREE.Quaternion());
  near(headWorld.angleTo(rootWorld), 0);
  f.model.dispose();
});

test('head displays Core targets, sleep and neutral return', () => {
  const f = modelFixture(),
    head = new AikoHeadController(f.model.headRig, () => 1);
  const frame = {
    rig: f.model.headRig,
    face: null,
    gaze: {
      kind: 'target',
      space: 'room',
      mode: 'survey',
      source: 'user',
      focus_id: 1,
      reason: 'user_contact',
      x: 0.5,
      y: 1.4,
      z: 2,
    },
    dt: 0.05,
    roomWorld: f.room.matrixWorld.clone(),
    camera: { position: { x: 0.5, y: 1.4, z: 2 }, visible: true },
    moving: false,
    idle: true,
    sleeping: false,
  };
  const tick = (extra) => {
    head.restorePose();
    f.room.updateMatrixWorld(true);
    head.update({ ...frame, ...extra });
    f.model.update(0.05);
  };
  for (let i = 0; i < 20; i++) tick({});
  const eye = f.lookAt.target.getWorldPosition(new THREE.Vector3());
  near(eye.distanceTo(f.room.localToWorld(new THREE.Vector3(0.5, 1.4, 2))), 0, 0.003);
  for (let i = 0; i < 20; i++)
    tick({
      gaze: { kind: 'target', space: 'room', mode: 'object', x: -1, y: 1.4, z: 1 },
    });
  assert.ok(
    f.lookAt.target.position.distanceTo(
      f.room.localToWorld(new THREE.Vector3(-1, 1.4, 1)),
    ) < 0.003,
  );
  for (let i = 0; i < 40; i++) tick({ sleeping: true });
  near(f.mesh.morphTargetInfluences[f.features.indexOf('Fcl_EYE_Close')], 1);
  assert.equal(f.lookAt.target, null);
  for (let i = 0; i < 35; i++)
    tick({ gaze: null, camera: { position: { x: 0, y: 1.4, z: 10 }, visible: true } });
  assert.ok(f.mesh.morphTargetInfluences[f.features.indexOf('Fcl_EYE_Close')] <= 0.061);
  head.dispose();
  f.model.dispose();
});

test('view gaze keeps positive y upward and cursor focus takes priority over the camera', () => {
  const f = modelFixture(),
    head = new AikoHeadController(f.model.headRig, () => 1);
  for (let i = 0; i < 40; i++) {
    head.restorePose();
    head.update({
      rig: f.model.headRig,
      face: null,
      gaze: {
        kind: 'direction',
        space: 'view',
        mode: 'cursor',
        x: 0.5,
        y: 0.5,
        z: null,
      },
      dt: 0.05,
      roomWorld: f.room.matrixWorld.clone(),
      camera: { position: { x: -1, y: 1, z: 2 }, visible: true },
      moving: false,
      idle: true,
      sleeping: false,
    });
    f.model.update(0.05);
  }
  const target = f.room.worldToLocal(f.lookAt.target.position.clone());
  assert.ok(target.y > 1.5, 'positive Core y means looking up');
  assert.ok(target.x > 0.2, 'cursor direction wins over the left-hand camera');
  near(f.mesh.morphTargetInfluences[f.features.indexOf('Fcl_BRW_Surprised')], 0);
  head.dispose();
  f.model.dispose();
});

test('lying body keeps its authored neck/head rotation while the existing face still updates', () => {
  const f = modelFixture(),
    controller = new AikoHeadController(f.model.headRig, () => 1);
  const neckPose = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.8, 0.2, -0.4));
  const headPose = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.6, 0.3, 0.1));
  for (let i = 0; i < 20; i++) {
    controller.restorePose();
    f.neck.quaternion.copy(neckPose);
    f.head.quaternion.copy(headPose);
    controller.update({
      rig: f.model.headRig,
      bodyOwnsHead: true,
      face: null,
      gaze: { kind: 'target', space: 'room', x: 4, y: 5, z: 6 },
      dt: 0.05,
      roomWorld: f.room.matrixWorld.clone(),
      moving: false,
      sleeping: true,
      idle: false,
      camera: null,
    });
    f.model.update(0.05);
    assert.ok(f.neck.quaternion.angleTo(neckPose) < 1e-7);
    assert.ok(f.head.quaternion.angleTo(headPose) < 1e-7);
  }
  near(f.mesh.morphTargetInfluences[f.features.indexOf('Fcl_EYE_Close')], 1);
  assert.equal(f.lookAt.target, null);
  controller.dispose();
  f.model.dispose();
});

test('visible speech articulates once per text ID and closes on hiding, expiry or sleep', () => {
  const mouth = new SpeechMouthController();
  const speech = { id: 1, text: 'AAAAA, I U E O.', visible: false };
  const total = (weights) =>
    Object.values(weights).reduce((sum, value) => sum + value, 0);
  near(total(mouth.update(speech, 0.05, false)), 0);
  const open = mouth.update({ ...speech, visible: true }, 0.05, false);
  assert.ok(open.Fcl_MTH_A > 0.1);
  assert.ok(total(open) <= 1);
  for (let i = 0; i < 4; i++) mouth.update(speech, 0.05, false);
  near(total(mouth.update({ ...speech, visible: true }, 0.05, false)), 0);
  assert.ok(
    total(mouth.update({ ...speech, id: 2, visible: true }, 0.05, false)) > 0.1,
  );
  for (let i = 0; i < 4; i++)
    mouth.update({ ...speech, id: 2, visible: true }, 0.05, true);
  near(total(mouth.update({ ...speech, id: 2, visible: true }, 0.05, false)), 0);
  for (let i = 0; i < 180; i++)
    mouth.update({ ...speech, id: 3, visible: true }, 0.05, false);
  near(total(mouth.update({ ...speech, id: 3, visible: true }, 0.05, false)), 0);
  near(total(mouth.update({ id: 4, text: '', visible: true }, 0.05, false)), 0);
});

test('neutral face varies slowly within bounds and speech preserves emotional brows and eyes', () => {
  const neutral = new NeutralFaceController(() => 1);
  const first = neutral.update(0.1),
    last = neutral.update(3.9);
  assert.ok(first.lid < last.lid);
  near(last.lid, 0.06);
  near(last.brow, 0.025);
  const f = modelFixture(),
    face = new AikoFaceController(() => 1);
  for (let i = 0; i < 50; i++) {
    face.update({
      rig: f.model.headRig,
      face: { id: 1, preset: 'positive', strength: 1, elapsed: 0, duration: 4 },
      sleeping: false,
      attention: 0,
      dt: 0.01,
      speech: { id: 1, text: 'A'.repeat(100), visible: true },
    });
    f.model.update(0.01);
  }
  const value = (key) => f.mesh.morphTargetInfluences[f.features.indexOf(key)];
  assert.ok(value('Fcl_BRW_Joy') > 0.58 && value('Fcl_EYE_Joy') > 0.58);
  assert.ok(value('Fcl_MTH_A') > 0.9 && value('Fcl_MTH_Joy') < 0.1);
  near(value('Fcl_ALL_Joy'), 0);
  f.model.dispose();
});

test('camera proximity cannot override a Core survey target or invent contact', () => {
  const f = modelFixture(),
    head = new AikoHeadController(f.model.headRig, () => 1),
    events = [];
  const frame = {
    rig: f.model.headRig,
    face: null,
    gaze: {
      kind: 'target',
      space: 'room',
      mode: 'survey',
      source: 'survey',
      focus_id: 4,
      reason: 'survey',
      x: -1,
      y: 1.4,
      z: 1,
    },
    dt: 0.01,
    roomWorld: f.room.matrixWorld.clone(),
    camera: { position: { x: 0.5, y: 1.4, z: 2 }, visible: true },
    moving: false,
    idle: true,
    sleeping: false,
    userContact: { id: 1, phase: 'engaged', x: 0.5, y: 1.4, z: 2, available: true },
    onCameraContact: (near) => events.push(near),
  };
  const tick = (extra) => {
    head.restorePose();
    head.update({ ...frame, ...extra });
    f.model.update(0.01);
  };
  for (let i = 0; i < 100; i++) tick({});
  assert.deepEqual(events, []);
  near(
    f.lookAt.target.position.distanceTo(
      f.room.localToWorld(new THREE.Vector3(-1, 1.4, 1)),
    ),
    0,
    0.003,
  );
  for (let i = 0; i < 250; i++) tick({ gaze: null });
  assert.equal(f.lookAt.target, null);
  assert.deepEqual(events, []);
  head.dispose();
  f.model.dispose();
});
