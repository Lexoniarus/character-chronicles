import * as THREE from 'three';
import type { VRMSpringBoneManager } from '@pixiv/three-vrm';

/** Keeps secondary motion in the current pose, never in a previous World pose. */
export class AvatarSpringController {
  private manager?: VRMSpringBoneManager;
  private head?: THREE.Object3D;
  private position?: THREE.Vector3;
  private rotation?: THREE.Quaternion;
  private carried = false;
  private advance?: (dt: number) => void;

  constructor(manager?: VRMSpringBoneManager, head?: THREE.Object3D) {
    this.manager = manager;
    this.head = head;
    this.advance = manager?.update.bind(manager);
  }

  /** Run after humanoid/constraints have written this frame's actual raw pose. */
  update(dt: number, bodyOwnsHead: boolean): void {
    const manager = this.manager;
    if (!manager) return;
    this.head?.updateWorldMatrix(true, true);
    const position = this.head?.getWorldPosition(new THREE.Vector3());
    const rotation = this.head?.getWorldQuaternion(new THREE.Quaternion());
    const discontinuity =
      !this.position ||
      !this.rotation ||
      (position && position.distanceTo(this.position) > 0.25) ||
      (rotation && rotation.angleTo(this.rotation) > Math.PI / 4);
    // Supported lying poses own the complete head silhouette. Reset keeps the
    // native local hair shape while the animated head rotates/moves onto a bed.
    // Never capture these poses as a new spring rest state (setInitState).
    if (bodyOwnsHead || this.carried || discontinuity) manager.reset();
    this.position = position;
    this.rotation = rotation;
    this.carried = bodyOwnsHead;
    if (bodyOwnsHead || dt <= 0) return;
    const elapsed = Math.min(0.1, dt);
    const steps = Math.max(1, Math.ceil(elapsed * 60));
    for (let i = 0; i < steps; i++) this.advance?.(elapsed / steps);
  }
}
