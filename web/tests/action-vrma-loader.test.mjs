import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMHumanoid } from '@pixiv/three-vrm';
import {
  VRMAnimationLoaderPlugin,
  createVRMAnimationClip,
} from '@pixiv/three-vrm-animation';

const folder = process.env.CC_ACTIONS_DIR ?? '';

test(
  'private functional VRMA library parses and binds to normalized humanoid tracks',
  {
    skip:
      !folder || !existsSync(resolve(folder, 'actions.json'))
        ? 'CC_ACTIONS_DIR private fixture unavailable'
        : false,
  },
  async () => {
    const manifest = JSON.parse(readFileSync(resolve(folder, 'actions.json'), 'utf8'));
    const loader = new GLTFLoader().register(
      (parser) => new VRMAnimationLoaderPlugin(parser),
    );
    let humanoid, root;
    for (const [role, descriptor] of Object.entries(manifest.actions)) {
      const file = readFileSync(resolve(folder, descriptor.file));
      const gltf = await loader.parseAsync(
        file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
        '',
      );
      const animation = gltf.userData.vrmAnimations?.[0];
      assert.ok(animation, role);
      if (!humanoid) {
        const doc = gltf.parser.json,
          bones = {};
        for (const [name, bone] of Object.entries(
          doc.extensions.VRMC_vrm_animation.humanoid.humanBones,
        ))
          bones[name] = { node: await gltf.parser.getDependency('node', bone.node) };
        humanoid = new VRMHumanoid(bones);
        root = gltf.scene;
        root.add(humanoid.normalizedHumanBonesRoot);
      }
      assert.equal(animation.expressionTracks.preset.size, 0, role);
      assert.equal(animation.expressionTracks.custom.size, 0, role);
      assert.equal(animation.lookAtTrack, null, role);
      const clip = createVRMAnimationClip(animation, {
        humanoid,
        meta: { metaVersion: '1' },
      });
      assert.ok(clip.duration > 0 && clip.tracks.length > 0, role);
      const mixer = new THREE.AnimationMixer(root),
        action = mixer.clipAction(clip).play();
      action.time = clip.duration / 2;
      mixer.update(0);
      humanoid.update();
      root.updateMatrixWorld(true);
      const hand = humanoid.getRawBoneNode('rightHand');
      assert.ok(
        hand.getWorldPosition(new THREE.Vector3()).toArray().every(Number.isFinite),
        role,
      );
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    }
  },
);
