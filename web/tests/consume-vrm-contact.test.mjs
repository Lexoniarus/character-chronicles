import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin } from '@pixiv/three-vrm';
import {
  VRMAnimationLoaderPlugin,
  createVRMAnimationClip,
} from '@pixiv/three-vrm-animation';
import { AvatarModel } from '../src/three/AvatarModel.ts';
import { AikoAvatar } from '../src/three/AikoAvatar.ts';
import { disableBodySprings } from '../src/three/BodySpringPolicy.ts';
import { legacyActorMetrics } from '../src/three/ActorMetrics.ts';

const folder = process.env.CC_QA_RUNTIME ?? '';

const library = process.env.CC_ACTIONS_DIR ?? '';

const homeManifest = process.env.CC_HOME_MANIFEST ?? '';

function bytes(path, measurementsOnly = false) {
  let file = readFileSync(path);
  if (measurementsOnly) {
    const length = file.readUInt32LE(12),
      doc = JSON.parse(file.subarray(20, 20 + length).toString());
    // Numeric SDK test: preserve exact skin, skeleton and morph data. Actual
    // render acceptance uses the unmodified native MToon/texture asset.
    doc.materials = doc.materials.map(() => ({ pbrMetallicRoughness: {} }));
    doc.images = [];
    doc.textures = [];
    delete doc.extensions.VRMC_vrm.meta.thumbnailImage;
    let json = Buffer.from(JSON.stringify(doc));
    json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
    const header = Buffer.alloc(20);
    header.write('glTF');
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(20 + json.length + file.length - 20 - length, 8);
    header.writeUInt32LE(json.length, 12);
    header.write('JSON', 16);
    file = Buffer.concat([header, json, file.subarray(20 + length)]);
  }
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}

test(
  'actual Aiko SDK preserves native wrists through mouth and floor contacts',
  {
    skip:
      !folder || !library || !homeManifest || !existsSync(folder + '/scene3d/aiko.vrm')
        ? 'CC_QA_RUNTIME, CC_ACTIONS_DIR or CC_HOME_MANIFEST private fixture unavailable'
        : false,
  },
  async (t) => {
    const gltf = await new GLTFLoader()
      .register((p) => new VRMLoaderPlugin(p))
      .parseAsync(bytes(folder + '/scene3d/aiko.vrm', true), '');
    const vrm = gltf.userData.vrm,
      loader = new GLTFLoader().register((p) => new VRMAnimationLoaderPlugin(p));
    disableBodySprings(vrm.springBoneManager);
    let nativeNormalizedWrist;
    let nativeArm;
    const nativeUpdate = vrm.update.bind(vrm);
    vrm.update = (dt) => {
      nativeNormalizedWrist = vrm.humanoid
        .getNormalizedBoneNode('rightHand')
        .quaternion.clone();
      nativeUpdate(dt);
      nativeArm = Object.fromEntries(
        ['hips', 'rightUpperArm', 'rightLowerArm', 'rightHand'].map((name) => [
          name,
          vrm.humanoid
            .getRawBoneNode(name)
            .getWorldPosition(new THREE.Vector3())
            .toArray(),
        ]),
      );
    };
    const descriptions = JSON.parse(
      readFileSync(library + '/actions.json', 'utf8'),
    ).actions;
    const clip = async (path, name, ownsHead = false) => {
      const loaded = await loader.parseAsync(bytes(path), ''),
        result = createVRMAnimationClip(loaded.userData.vrmAnimations[0], vrm);
      result.name = name;
      const names = ['neck', 'head'].map(
        (key) => vrm.humanoid.getNormalizedBoneNode(key).name + '.quaternion',
      );
      if (!ownsHead)
        result.tracks = result.tracks.filter((track) => !names.includes(track.name));
      return result;
    };
    const idle = await clip(folder + '/scene3d/idle.vrma', 'Idle'),
      actions = {};
    for (const role of ['eat', 'drink', 'pick_up', 'put_down']) {
      const source = await clip(
        library + '/' + descriptions[role].file,
        'action:' + role,
        descriptions[role].fullBody,
      );
      actions[role] = {
        ...descriptions[role],
        clip: source,
        lowerClip: source,
        upperClip: source,
      };
    }
    const model = new AvatarModel(
        vrm.scene,
        legacyActorMetrics,
        { idle, actions },
        vrm,
      ),
      avatar = new AikoAvatar(model);
    // Match Sakura placement without relying on a render to refresh skin binds.
    const actorSpace = new THREE.Group();
    actorSpace.position.set(-35, 0.4, -13);
    actorSpace.rotation.y = 0.37;
    actorSpace.add(avatar.object);
    actorSpace.updateWorldMatrix(true, true);
    const itemAssets = JSON.parse(readFileSync(homeManifest, 'utf8')).items;
    const alignment = new THREE.Quaternion(),
      useFromGrip = new THREE.Vector3();
    let nativeWrist;
    avatar.setMouthContactResolver((mouth, hand) => {
      nativeWrist ??= vrm.humanoid.getRawBoneNode('rightHand').quaternion.clone();
      return mouth
        .clone()
        .sub(
          useFromGrip
            .clone()
            .applyQuaternion(hand.quaternion.clone().multiply(alignment)),
        );
    });
    const distances = [];
    let frame = 0;
    for (const [index, role] of ['eat', 'drink'].entries()) {
      const item = itemAssets[role === 'eat' ? 'apple' : 'energy_drink'];
      assert.ok(item.usePoint, `${role} requires its actual model use point`);
      const actionGrip = item.actionGrips?.[role];
      alignment.fromArray(actionGrip?.gripRotation ?? item.gripRotation).normalize();
      useFromGrip
        .fromArray(item.usePoint)
        .sub(new THREE.Vector3(...(actionGrip?.grip ?? item.grip)));
      for (let step = 0; step <= 342; step++) {
        const time = step / 60,
          now = (++frame * 1000) / 60;
        if (step === 30) actorSpace.updateMatrixWorld(true); // A first renderer binding refresh.
        if (step === 54) {
          // A later scene relocation must not reuse the previous draw's bind.
          actorSpace.position.x += 0.37;
          actorSpace.rotation.y += 0.18;
          actorSpace.updateWorldMatrix(true, true);
        }
        avatar.receive(
          {
            moving: false,
            developer: { paused: false },
            motion: { travelled: [] },
            scene: {
              position: { x: 0, z: 0, elevation: 0 },
              heading: Math.PI,
              face: null,
              gaze: null,
              posture: null,
              turn: null,
              action: {
                id: index + 1,
                name: 'eat',
                elapsed: Math.max(0, time - 1 / 60),
                duration: 7.42,
                subject: {
                  instance_id: 'food',
                  definition_id: role === 'eat' ? 'apple' : 'energy_drink',
                  kind: 'world',
                  use: role,
                  position: null,
                },
              },
            },
          },
          now,
        );
        avatar.advanceMotion(now, 1 / 60);
        nativeWrist = undefined;
        avatar.update(1 / 60);
        if (nativeWrist)
          assert.ok(
            nativeWrist
              .normalize()
              .angleTo(
                vrm.humanoid.getRawBoneNode('rightHand').quaternion.clone().normalize(),
              ) < 1e-6,
            'contact never changes native wrist local pose',
          );
        if (![78, 204, 324].includes(step)) continue;
        const hand = avatar.handPose(),
          use = hand.position
            .clone()
            .add(
              useFromGrip
                .clone()
                .applyQuaternion(hand.quaternion.clone().multiply(alignment)),
            );
        const distance = use.distanceTo(avatar.mouthPosition());
        distances.push({ role, time, distance });
        assert.ok(distance < 0.01, `${role} ${time}s actual use-to-mouth ${distance}m`);
        const wrist = vrm.humanoid
          .getRawBoneNode('rightHand')
          .getWorldPosition(new THREE.Vector3());
        const middle = vrm.humanoid
          .getRawBoneNode('rightMiddleProximal')
          .getWorldPosition(new THREE.Vector3());
        const elbow = vrm.humanoid
          .getRawBoneNode('rightLowerArm')
          .getWorldPosition(new THREE.Vector3());
        const flex = Math.acos(
          THREE.MathUtils.clamp(
            middle.sub(wrist).normalize().dot(wrist.clone().sub(elbow).normalize()),
            -1,
            1,
          ),
        );
        assert.ok(
          flex < Math.PI / 2,
          `${role} anatomical wrist cannot fold back along the forearm`,
        );
      }
    }
    assert.equal(distances.length, 6);
    t.diagnostic(JSON.stringify(distances));
    const groundContacts = [];
    for (const [index, role] of ['pick_up', 'put_down'].entries()) {
      const at = descriptions[role].contactAt,
        target = actorSpace.localToWorld(
          new THREE.Vector3(2, 0, 0).add(new THREE.Vector3(...itemAssets.apple.grip)),
        );
      const times = [
        ...new Set([
          ...Array.from({ length: Math.ceil((at + 0.1) * 60) }, (_, i) => i / 60),
          at,
        ]),
      ].sort((a, b) => a - b);
      let previous = 0;
      avatar.setContactTarget(target);
      for (const time of times) {
        const dt = time > previous ? time - previous : 1 / 60,
          now = (++frame * 1000) / 60;
        avatar.receive(
          {
            moving: false,
            developer: { paused: false },
            motion: { travelled: [] },
            scene: {
              // Approved Core grasp profile: .823m forward, facing the subject.
              position: { x: 2 - 0.823, elevation: 0, z: 0 },
              heading: Math.PI / 2,
              face: null,
              gaze: null,
              turn: null,
              posture: null,
              action: {
                id: index + 20,
                name: role,
                elapsed: Math.max(0, time - dt),
                duration: descriptions[role].duration,
                subject: {
                  instance_id: 'food',
                  definition_id: 'apple',
                  kind: 'world',
                  use: 'hold',
                  position: { x: target.x, elevation: 0, z: 0 },
                },
              },
            },
          },
          now,
        );
        avatar.advanceMotion(now, dt);
        avatar.update(dt);
        assert.ok(
          nativeNormalizedWrist
            .normalize()
            .angleTo(
              vrm.humanoid
                .getNormalizedBoneNode('rightHand')
                .quaternion.clone()
                .normalize(),
            ) < 1e-6,
          `${role} preserves original wrist local pose`,
        );
        if (time === at) {
          const error = avatar.handPose().position.distanceTo(target);
          groundContacts.push({ role, time, error });
          if (error >= 0.01)
            t.diagnostic(
              JSON.stringify({
                role,
                time,
                error,
                target: target.toArray(),
                nativeArm,
                correctedPalm: avatar.handPose().position.toArray(),
                root: avatar.position.toArray(),
              }),
            );
          assert.ok(error < 0.01, `${role} actual palm contact ${error}m`);
        }
        previous = time;
      }
    }
    t.diagnostic(JSON.stringify(groundContacts));
    avatar.dispose();
  },
);
