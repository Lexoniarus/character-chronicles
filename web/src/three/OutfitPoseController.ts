import * as THREE from 'three';
import { SkirtPoseCorrective } from './SkirtPoseCorrective.ts';

interface Panel {
  bone: THREE.Object3D;
  thigh: THREE.Object3D;
  knee: THREE.Object3D;
  kind: 'Front' | 'Back' | 'Side';
  position: THREE.Vector3;
  rotation: THREE.Quaternion;
  tip: THREE.Vector3;
}

const down = new THREE.Vector3(0, -1, 0);
const smooth = (value: number, low: number, high: number) =>
  THREE.MathUtils.smoothstep(value, low, high);

/** Deterministic draping of Aiko's six weighted skirt panels after humanoid FK.
 * The alpha-visible jacket has no CoatSkirt weights; those hidden long-coat
 * chains stay at their authored transforms. No spring simulation is enabled.
 */
export class OutfitPoseController {
  private panels: Panel[] = [];
  private hips?: THREE.Object3D;
  private skirt?: SkirtPoseCorrective;

  constructor(root: THREE.Object3D) {
    this.hips = root.getObjectByName('J_Bip_C_Hips');
    if (this.hips) this.skirt = new SkirtPoseCorrective(root, this.hips);
    for (const side of ['L', 'R']) {
      const thigh = root.getObjectByName(`J_Bip_${side}_UpperLeg`);
      const knee = root.getObjectByName(`J_Bip_${side}_LowerLeg`);
      if (!thigh || !knee) continue;
      for (const kind of ['Front', 'Back', 'Side'] as const) {
        const bone = root.getObjectByName(`J_Sec_${side}_Skirt${kind}_01`);
        const tip = bone?.children[0];
        if (bone && tip) this.panels.push({
          bone, thigh, knee, kind,
          position: bone.position.clone(), rotation: bone.quaternion.clone(),
          tip: tip.position.clone(),
        });
      }
    }
  }

  update(): void {
    if (!this.hips) return;
    // Secondary transforms are not reset by humanoid animation. Always solve
    // from authored state, never from yesterday's correction.
    for (const panel of this.panels) {
      panel.bone.position.copy(panel.position);
      panel.bone.quaternion.copy(panel.rotation);
      panel.bone.updateMatrix(); // Native VRM secondary nodes disable auto-update.
    }
    this.hips.updateWorldMatrix(true, true);
    const hipsQ = this.hips.getWorldQuaternion(new THREE.Quaternion());
    const inverseHips = hipsQ.clone().invert();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hipsQ);
    const lying = smooth(1 - Math.abs(up.y), .35, .8);
    let skirtWeight = 0;
    for (const panel of this.panels) {
      const start = panel.thigh.getWorldPosition(new THREE.Vector3());
      const end = panel.knee.getWorldPosition(new THREE.Vector3());
      const direction = end.clone().sub(start).normalize();
      const localDirection = direction.clone().applyQuaternion(inverseHips);
      const flexion = Math.atan2(localDirection.z, -localDirection.y);
      const seated = smooth(flexion, .55, 1.3) * (1 - lying);
      skirtWeight = Math.max(skirtWeight, seated);
      if (seated < 1e-6 && lying < 1e-6) continue;
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(hipsQ);
      const position = panel.bone.getWorldPosition(new THREE.Vector3());
      const q = panel.bone.getWorldQuaternion(new THREE.Quaternion());
      const tipDirection = panel.tip.clone().applyQuaternion(q).normalize();
      if (panel.kind === 'Front') {
        // Let the free hem unfold over the lap instead of leaving it bunched
        // against the jacket, then let its edge drop towards the knees.
        position.addScaledVector(forward, .15 * seated);
        position.addScaledVector(down, .035 * seated + .025 * lying);
      } else if (panel.kind === 'Side') {
        position.addScaledVector(forward, .045 * seated);
        position.addScaledVector(down, .020 * (seated + lying));
      } else {
        position.addScaledVector(down, .012 * lying);
      }
      const gravity = panel.kind === 'Side' ? .85 : panel.kind === 'Front' ? .22 : 0;
      const targetDirection = direction.clone().addScaledVector(down, gravity * seated + .5 * lying).normalize();
      const weight = Math.max(seated, lying);
      const target = tipDirection.clone().lerp(targetDirection, weight).normalize();
      const desiredQ = new THREE.Quaternion().setFromUnitVectors(tipDirection, target).multiply(q);
      // The hem endpoint stays outside an explicit upper-thigh capsule. This
      // is bounded, local contact handling, not an unconstrained cloth solver.
      if (panel.kind !== 'Back') {
        const endpoint = position.clone().addScaledVector(target, panel.tip.length());
        const segment = end.clone().sub(start);
        const t = THREE.MathUtils.clamp(endpoint.clone().sub(start).dot(segment) / segment.lengthSq(), 0, 1);
        const closest = start.clone().addScaledVector(segment, t);
        const separation = endpoint.clone().sub(closest);
        const clearance = panel.kind === 'Front' ? .075 : .085;
        if (separation.length() < clearance) {
          if (separation.lengthSq() < 1e-10) separation.copy(up);
          position.add(separation.normalize().multiplyScalar(clearance - endpoint.distanceTo(closest)));
        }
      }
      const parent = panel.bone.parent!;
      panel.bone.position.copy(parent.worldToLocal(position));
      panel.bone.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(desiredQ));
      panel.bone.updateMatrix();
      panel.bone.updateWorldMatrix(false, true);
    }
    this.skirt?.update(skirtWeight);
  }
}
