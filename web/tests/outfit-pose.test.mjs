import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OutfitPoseController } from '../src/three/OutfitPoseController.ts';

function rig() {
  const root = new THREE.Group(), hips = new THREE.Bone();
  hips.name = 'J_Bip_C_Hips';
  hips.position.y = .83;
  root.add(hips);
  const thighs = [], panels = [];
  for (const side of ['L', 'R']) {
    const thigh = new THREE.Bone(), knee = new THREE.Bone();
    thigh.name = `J_Bip_${side}_UpperLeg`;
    knee.name = `J_Bip_${side}_LowerLeg`;
    thigh.position.set(side === 'L' ? .075 : -.075, -.04, 0);
    knee.position.y = -.38;
    hips.add(thigh); thigh.add(knee); thighs.push(thigh);
    for (const kind of ['Front', 'Back', 'Side']) {
      const bone = new THREE.Bone(), tip = new THREE.Bone();
      bone.name = `J_Sec_${side}_Skirt${kind}_01`;
      bone.position.set(kind === 'Side' ? (side === 'L' ? .09 : -.09) : 0, -.04,
        kind === 'Front' ? .115 : kind === 'Back' ? -.11 : 0);
      tip.position.y = -.08;
      thigh.add(bone); bone.add(tip);
      bone.updateMatrix(); bone.matrixAutoUpdate = false;
      panels.push(bone);
    }
  }
  const hiddenCoat = new THREE.Bone();
  hiddenCoat.name = 'J_Sec_L_CoatSkirtFront_01';
  hips.add(hiddenCoat);
  root.updateMatrixWorld(true);
  const controller = new OutfitPoseController(root);
  return { root, hips, thighs, panels, hiddenCoat, controller };
}

const transforms = (bones) => bones.map((b) => [...b.position.toArray(), ...b.quaternion.toArray()]);

test('standing outfit stays authored and returns exactly after a seated pose', () => {
  const r = rig(), original = transforms(r.panels), coat = transforms([r.hiddenCoat]);
  r.controller.update();
  assert.deepEqual(transforms(r.panels), original);
  for (const thigh of r.thighs) thigh.rotation.x = -Math.PI / 2;
  r.controller.update();
  assert.notDeepEqual(transforms(r.panels), original);
  assert.deepEqual(transforms([r.hiddenCoat]), coat);
  for (const thigh of r.thighs) thigh.quaternion.identity();
  r.controller.update();
  assert.deepEqual(transforms(r.panels), original);
});

test('seated drape updates native static matrices without accumulating correction', () => {
  const r = rig();
  for (const thigh of r.thighs) thigh.rotation.x = -Math.PI / 2;
  r.root.updateMatrixWorld(true);
  const front = r.panels[0];
  const before = front.getWorldPosition(new THREE.Vector3());
  r.controller.update();
  const after = front.getWorldPosition(new THREE.Vector3());
  assert.ok(after.z > before.z + .1, 'free hem unfolds across the lap');
  assert.ok(after.y < before.y, 'fabric drops away from the jacket');
  assert.equal(front.matrixAutoUpdate, false);
  const once = transforms(r.panels);
  for (let i = 0; i < 120; i++) r.controller.update();
  assert.deepEqual(transforms(r.panels), once);
  assert.ok(once.flat().every(Number.isFinite));
});

test('lying correction stays bounded and does not change body joint animation', () => {
  const r = rig();
  r.hips.rotation.x = -Math.PI / 2;
  r.root.updateMatrixWorld(true);
  const body = transforms([r.hips, ...r.thighs]);
  const positions = r.panels.map((b) => b.getWorldPosition(new THREE.Vector3()));
  r.controller.update();
  assert.deepEqual(transforms([r.hips, ...r.thighs]), body);
  for (const [i, panel] of r.panels.entries()) {
    const displacement = panel.getWorldPosition(new THREE.Vector3()).distanceTo(positions[i]);
    assert.ok(displacement < .075, 'lying contact remains local and bounded');
  }
});

test('avatars without Aiko outfit bones are untouched', () => {
  const root = new THREE.Group();
  const bone = new THREE.Bone(); root.add(bone);
  const before = transforms([bone]);
  new OutfitPoseController(root).update();
  assert.deepEqual(transforms([bone]), before);
});
