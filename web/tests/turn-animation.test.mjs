import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AikoAvatar } from '../src/three/AikoAvatar.ts';
import { AvatarModel } from '../src/three/AvatarModel.ts';
import { legacyActorMetrics } from '../src/three/ActorMetrics.ts';

function fixture() {
  const group = new THREE.Group(),
    hips = new THREE.Bone();
  hips.name = 'hips';
  group.add(hips);
  const turns = {};
  for (const [name, angle] of Object.entries({
    left90: Math.PI / 2,
    right90: -Math.PI / 2,
    left180: Math.PI,
    right180: -Math.PI,
  })) {
    const end = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      angle,
    );
    turns[name] = new THREE.AnimationClip(name, 1, [
      new THREE.QuaternionKeyframeTrack(
        'hips.quaternion',
        [0, 1],
        [0, 0, 0, 1, ...end.toArray()],
      ),
      new THREE.VectorKeyframeTrack('hips.position', [0, 1], [0, 1, 0, 0.1, 1, 0.1]),
    ]);
  }
  const model = new AvatarModel(
    group,
    legacyActorMetrics,
    {
      idle: new THREE.AnimationClip('Idle', 1, []),
      turns,
    },
    {
      humanoid: { getNormalizedBoneNode: (name) => (name === 'hips' ? hips : null) },
      update() {},
    },
  );
  const avatar = new AikoAvatar(model),
    completed = [];
  avatar.onTurnComplete = (id) => completed.push(id);
  const input = {
    scene: {
      position: { x: 0, z: 0, elevation: 0 },
      heading: Math.PI,
      action: { name: 'idle' },
      face: null,
      gaze: null,
      turn: { id: 1, heading: Math.PI / 2, navigation: false },
    },
    moving: false,
  };
  avatar.receive(input, 1000);
  return { avatar, hips, completed, input };
}

test('a turn transfers hip yaw exactly once, holds World position and acknowledges once', () => {
  const { avatar, hips, completed } = fixture();
  for (let i = 0; i < 35; i++) avatar.update(0.05);
  assert.ok(Math.abs(avatar.object.rotation.y - Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(new THREE.Euler().setFromQuaternion(hips.quaternion).y) < 1e-6);
  assert.equal(hips.position.x, 0);
  assert.equal(hips.position.z, 0);
  assert.deepEqual(avatar.position.toArray(), [0, 0, 0]);
  assert.deepEqual(completed, [1]);
  avatar.dispose();
});

test('replacing an unfinished turn never acknowledges the cancelled identity', () => {
  const { avatar, completed, input } = fixture();
  avatar.update(0.1);
  input.scene.turn = { id: 2, heading: Math.PI * 1.5, navigation: false };
  avatar.receive(input, 1100);
  for (let i = 0; i < 50; i++) avatar.update(0.05);
  assert.deepEqual(completed, [2]);
  assert.ok(Math.abs(avatar.object.rotation.y + Math.PI / 2) < 1e-6);
  avatar.dispose();
});
