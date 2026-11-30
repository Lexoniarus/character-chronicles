import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AikoAvatar } from '../src/three/AikoAvatar.ts';
import { AvatarModel } from '../src/three/AvatarModel.ts';
import { legacyActorMetrics } from '../src/three/ActorMetrics.ts';
import { VRMExpressionManager } from '@pixiv/three-vrm';

function fixture(headController, modelUpdate = () => {}) {
  if (headController && !headController.restorePose)
    headController.restorePose = () => {};
  const group = new THREE.Group();
  const head = new THREE.Bone();
  head.name = 'head';
  group.add(head);
  const idle = new THREE.AnimationClip('Idle', 1, [
    new THREE.NumberKeyframeTrack('head.position[y]', [0, 1], [1, 2]),
  ]);
  const vrm = {
    humanoid: { getNormalizedBoneNode: (name) => (name === 'head' ? head : null) },
    expressionManager: new VRMExpressionManager(),
    update: modelUpdate,
  };
  const model = new AvatarModel(group, legacyActorMetrics, { idle }, vrm);
  return { avatar: new AikoAvatar(model, headController), head };
}
function input(point = { x: 0, z: 0, elevation: 0 }, moving = false, paused = false) {
  return {
    scene: {
      position: point,
      heading: 0,
      action: { id: 1, name: 'idle', elapsed: 0, duration: null },
      face: { id: 4, preset: 'positive', strength: 1, elapsed: 0.2, duration: 2 },
      gaze: { kind: 'target', space: 'room', mode: 'object', x: 1, y: 0.5, z: 2 },
    },
    moving,
    developer: { paused },
    motion: { travelled: [] },
  };
}

test('avatar updates keep the original seated skirt and body bone poses', () => {
  const group = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = 'J_Bip_C_Hips';
  group.add(hips);
  const bones = [hips];
  for (const side of ['L', 'R']) {
    const thigh = new THREE.Bone(), knee = new THREE.Bone();
    thigh.name = `J_Bip_${side}_UpperLeg`;
    knee.name = `J_Bip_${side}_LowerLeg`;
    thigh.position.set(side === 'L' ? .075 : -.075, -.04, 0);
    knee.position.y = -.38;
    hips.add(thigh); thigh.add(knee); bones.push(thigh, knee);
    for (const kind of ['Front', 'Back', 'Side']) {
      const panel = new THREE.Bone(), tip = new THREE.Bone();
      panel.name = `J_Sec_${side}_Skirt${kind}_01`;
      panel.position.set(0, -.04, kind === 'Front' ? .115 : -.11);
      tip.position.y = -.08;
      thigh.add(panel); panel.add(tip); bones.push(panel, tip);
    }
  }
  group.updateMatrixWorld(true);
  const model = new AvatarModel(group, legacyActorMetrics, {
    idle: new THREE.AnimationClip('Idle', 1, []),
  }, {
    humanoid: { getNormalizedBoneNode: () => null },
    update() {},
  });
  for (const bone of bones)
    if (bone.name.endsWith('UpperLeg')) bone.rotation.x = -Math.PI / 2;
  const transforms = () => bones.map(bone => [
    ...bone.position.toArray(), ...bone.quaternion.toArray(),
  ]);
  const original = transforms();
  for (let frame = 0; frame < 10; frame++) model.update(.016);
  assert.deepEqual(transforms(), original);
});

test('avatar displays confirmed elevated routes and owns facing without moving navigation truth', () => {
  const { avatar } = fixture();
  const start = input({ x: 0, z: 0, elevation: 0 }, true);
  avatar.receive(start, 1000);
  const end = input({ x: 1, z: 1, elevation: 2 }, true);
  end.motion.travelled = [{ x: 1, z: 0, elevation: 0 }];
  avatar.receive(end, 2000);
  avatar.advanceMotion(1600, 0.1);
  assert.equal(avatar.position.x, 1);
  assert.ok(avatar.position.y > 0 && avatar.position.y < 2);
  assert.ok(avatar.position.z > 0 && avatar.position.z < 1);
  const pose = avatar.position;
  pose.set(100, 100, 100);
  assert.notEqual(avatar.position.x, 100, 'callers receive a pose copy');
  avatar.update(0.1, { x: 100, z: 100 });
  assert.equal(
    avatar.object.rotation.y,
    0,
    'displayed route tangent wins while moving',
  );
  avatar.advanceMotion(2100, 0.1);
  const arrived = input({ x: 1, z: 1, elevation: 2 }, false);
  avatar.receive(arrived, 2101);
  avatar.advanceMotion(2201, 0.1);
  avatar.update(0.1, { x: 2, z: 1 });
  assert.ok(Math.abs(avatar.object.rotation.y - Math.PI / 2) < 1e-8);
  assert.deepEqual(end.scene.position, { x: 1, z: 1, elevation: 2 });
  avatar.dispose();
});

test('look confirmation measures the rendered head in room space, not its requested target', () => {
  const { avatar, head } = fixture({
    restorePose() {},
    reset() {},
    dispose() {},
    update() {},
  });
  const room = new THREE.Group();
  room.rotation.y = 0.7;
  room.add(avatar.object);
  const snapshot = input();
  snapshot.scene.gaze.focus_id = 17;
  snapshot.scene.gaze.x = 100;
  avatar.receive(snapshot, 0);
  head.rotation.y = 0.2;
  room.updateMatrixWorld(true);
  const report = avatar.lookObservation();
  assert.equal(report.look_id, 17);
  assert.ok(Math.abs(report.look_heading + 0.2) < 1e-8);
  avatar.dispose();
});

test('head receives body pose and independent intents before the single model update', () => {
  const events = [];
  let resets = 0,
    disposed = 0;
  const { avatar } = fixture(
    {
      restorePose() {
        events.push('restore');
      },
      reset() {
        resets++;
      },
      dispose() {
        disposed++;
      },
      update(frame) {
        events.push('head');
        assert.ok(frame.rig.head.position.y > 1);
        assert.equal(frame.face.id, 4);
        assert.equal(frame.gaze.z, 2);
      },
    },
    () => events.push('model'),
  );
  avatar.receive(input(), 1000);
  events.length = 0;
  avatar.update(0.1);
  assert.deepEqual(events, ['restore', 'head', 'model']);
  assert.equal(resets, 1);
  avatar.dispose();
  avatar.dispose();
  assert.equal(disposed, 1);
  assert.equal(resets, 2);
});

test('pause freezes visible position, facing, body, head and secondary physics', () => {
  let headTicks = 0,
    modelTicks = 0;
  const { avatar, head } = fixture(
    {
      reset() {},
      dispose() {},
      update() {
        headTicks++;
      },
    },
    () => modelTicks++,
  );
  avatar.receive(input(), 1000);
  avatar.update(0.1);
  const pose = avatar.object.position.clone(),
    rotation = avatar.object.quaternion.clone(),
    y = head.position.y;
  const count = [headTicks, modelTicks];
  avatar.receive(input({ x: 1, z: 0, elevation: 0 }, true, true), 2000);
  avatar.advanceMotion(2100, 0.1);
  avatar.update(0.1, { x: -10, z: 3 });
  assert.deepEqual(avatar.object.position, pose);
  assert.deepEqual(avatar.object.quaternion.toArray(), rotation.toArray());
  assert.equal(head.position.y, y);
  assert.deepEqual([headTicks, modelTicks], count);
  avatar.receive(input({ x: 1, z: 0, elevation: 0 }, true, false), 2200);
  avatar.advanceMotion(2300, 0.1);
  avatar.update(0.1);
  assert.equal(avatar.object.position.x, 1);
  assert.ok(modelTicks > count[1]);
  avatar.dispose();
});

test('a cached constant body sample restores native arm FK before every procedural contact', () => {
  const group = new THREE.Group(),
    upper = new THREE.Bone(),
    lower = new THREE.Bone(),
    hand = new THREE.Bone(),
    middle = new THREE.Bone();
  upper.name = 'upper';
  lower.name = 'lower';
  hand.name = 'hand';
  group.add(upper);
  upper.add(lower);
  lower.add(hand);
  hand.add(middle);
  lower.position.x = 0.5;
  hand.position.x = 0.5;
  middle.position.x = 0.06;
  lower.rotation.z = -0.5;
  const source = new THREE.AnimationClip('pick_up', 1, [
    new THREE.QuaternionKeyframeTrack(
      'upper.quaternion',
      [0, 1],
      [...upper.quaternion.toArray(), ...upper.quaternion.toArray()],
    ),
    new THREE.QuaternionKeyframeTrack(
      'lower.quaternion',
      [0, 1],
      [...lower.quaternion.toArray(), ...lower.quaternion.toArray()],
    ),
  ]);
  const bones = {
    rightUpperArm: upper,
    rightLowerArm: lower,
    rightHand: hand,
    rightMiddleProximal: middle,
  };
  const nativePositions = [];
  const vrm = {
    humanoid: {
      getNormalizedBoneNode: (name) => bones[name] ?? null,
      getRawBoneNode: (name) => bones[name] ?? null,
      update() {},
    },
    update() {
      group.updateWorldMatrix(true, true);
      nativePositions.push(hand.getWorldPosition(new THREE.Vector3()));
    },
  };
  const model = new AvatarModel(
    group,
    legacyActorMetrics,
    {
      idle: new THREE.AnimationClip('Idle', 1, []),
      actions: {
        pick_up: {
          clip: source,
          upperClip: source,
          lowerClip: source,
          contactAt: 0.5,
        },
      },
    },
    vrm,
  );
  const avatar = new AikoAvatar(model);
  nativePositions.length = 0;
  const snapshot = input();
  snapshot.scene.heading = Math.PI;
  snapshot.scene.action = {
    id: 1,
    name: 'pick_up',
    elapsed: 0.49,
    duration: 1,
    subject: null,
  };
  avatar.setContactTarget(new THREE.Vector3(0.55, -0.4, 0.1));
  for (let i = 0; i < 20; i++) {
    avatar.receive(snapshot, 1000 + i * 10);
    avatar.update(0.01);
  }
  assert.equal(nativePositions.length, 20);
  for (const point of nativePositions)
    assert.ok(
      point.distanceTo(nativePositions[0]) < 1e-6,
      'unchanged source FK is not replaced by last frame IK',
    );
  assert.ok(
    avatar.handPose().position.distanceTo(nativePositions[0]) > 0.2,
    'the procedural contact actually moved the hand',
  );
  avatar.dispose();
});
