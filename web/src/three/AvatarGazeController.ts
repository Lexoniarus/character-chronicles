import * as THREE from 'three';
import type { AvatarHeadRig } from './AvatarHead.ts';
import { avatarHeadConfig as c, smoothApproach } from './AvatarHeadConfig.ts';

/** Adds a bounded offset to this frame's body pose; eyes use VRM's native limits. */
export class AvatarGazeController {
  private rig: AvatarHeadRig;
  private base = new Map<THREE.Object3D, THREE.Quaternion>();
  private yaw = 0;
  private pitch = 0;
  private eyeWeight = 0;
  private eyeTarget: THREE.Vector3 | null = null;
  private source = '';
  private sinceTarget = 0;
  constructor(rig: AvatarHeadRig) {
    this.rig = rig;
  }
  restorePose(): void {
    for (const [bone, rotation] of this.base) bone.quaternion.copy(rotation);
    this.base.clear();
  }
  reset(): void {
    this.restorePose();
    this.yaw = this.pitch = this.eyeWeight = this.sinceTarget = 0;
    this.source = '';
    this.eyeTarget = null;
    this.rig.setLookTarget(null, 0);
  }
  update(target: THREE.Vector3 | null, source: string, dt: number): void {
    const { head, neck } = this.rig;
    if (!head) return;
    if (this.rig.independent) {
      if (neck) neck.quaternion.identity();
      this.rig.root.updateWorldMatrix(true, true);
      const upright = this.rig.root.getWorldQuaternion(new THREE.Quaternion());
      const parent =
        head.parent?.getWorldQuaternion(new THREE.Quaternion()) ??
        new THREE.Quaternion();
      head.quaternion.copy(parent.invert().multiply(upright));
    }
    this.rig.root.updateWorldMatrix(true, true);
    const headWorld = head.getWorldQuaternion(new THREE.Quaternion());
    const headPoint = head.getWorldPosition(new THREE.Vector3());
    for (const bone of [neck, head])
      if (bone) this.base.set(bone, bone.quaternion.clone());
    if (source !== this.source) {
      this.source = source;
      this.sinceTarget = 0;
    }
    this.sinceTarget += dt;
    let yaw = 0,
      pitch = 0;
    if (target) {
      const direction = target
        .clone()
        .sub(headPoint)
        .applyQuaternion(headWorld.clone().invert());
      if (this.sinceTarget >= c.headDelay) {
        yaw = THREE.MathUtils.clamp(
          Math.atan2(direction.x, direction.z),
          -c.headYaw,
          c.headYaw,
        );
        pitch = THREE.MathUtils.clamp(
          -Math.atan2(direction.y, Math.hypot(direction.x, direction.z)),
          -c.headPitch,
          c.headPitch,
        );
      }
      if (!this.eyeTarget) this.eyeTarget = target.clone();
      this.eyeTarget.lerp(target, 1 - Math.exp(-dt / c.eyeResponse));
    }
    const response = target ? c.headResponse : c.releaseResponse;
    this.yaw = smoothApproach(this.yaw, yaw, dt, response);
    this.pitch = smoothApproach(this.pitch, pitch, dt, response);
    this.eyeWeight = smoothApproach(
      this.eyeWeight,
      target ? 1 : 0,
      dt,
      target ? c.eyeResponse : c.releaseResponse,
    );
    const localOffset = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'),
    );
    const deltaWorld = headWorld
      .clone()
      .multiply(localOffset)
      .multiply(headWorld.clone().invert());
    if (neck) {
      const neckWorld = neck.getWorldQuaternion(new THREE.Quaternion());
      const neckDelta = new THREE.Quaternion().slerp(deltaWorld, c.neckShare);
      const parentWorld =
        neck.parent?.getWorldQuaternion(new THREE.Quaternion()) ??
        new THREE.Quaternion();
      neck.quaternion.copy(
        parentWorld.invert().multiply(neckDelta).multiply(neckWorld),
      );
      neck.updateWorldMatrix(false, true);
    }
    const parentWorld =
      head.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
    head.quaternion.copy(parentWorld.invert().multiply(deltaWorld).multiply(headWorld));
    this.rig.root.updateWorldMatrix(true, true);
    this.rig.setLookTarget(
      this.eyeWeight > 0.001 ? this.eyeTarget : null,
      this.eyeWeight,
    );
    if (!target && this.eyeWeight <= 0.001) this.eyeTarget = null;
  }
}
