import * as THREE from 'three';
import type {
  AvatarHeadController,
  AvatarHeadFrame,
  AvatarHeadRig,
} from './AvatarHead.ts';
import { AikoFaceController } from './AikoFaceController.ts';
import { CameraAttentionController } from './CameraAttentionController.ts';
import { AvatarGazeController } from './AvatarGazeController.ts';
import { avatarHeadConfig as c } from './AvatarHeadConfig.ts';

/** Composes camera attention, existing Core gaze, bounded head pose and one face. */
export class AikoHeadController implements AvatarHeadController {
  private rig: AvatarHeadRig;
  private face: AikoFaceController;
  private attention = new CameraAttentionController();
  private gaze: AvatarGazeController;
  constructor(rig: AvatarHeadRig, random: () => number = Math.random) {
    this.rig = rig;
    this.face = new AikoFaceController(random);
    this.gaze = new AvatarGazeController(rig);
  }
  restorePose(): void {
    this.gaze.restorePose();
  }
  reset(): void {
    this.gaze.reset();
    this.attention.reset();
    this.face.reset();
    this.rig.applyFace({});
  }
  update(frame: AvatarHeadFrame): void {
    const head = this.rig.head;
    if (!head) return;
    this.rig.root.updateWorldMatrix(true, true);
    const rotation = head.getWorldQuaternion(new THREE.Quaternion());
    const intent = frame.gaze;
    const attention = frame.userContact
      ? this.attention.present(frame.userContact, frame.dt)
      : { reaction: 0 };
    let target: THREE.Vector3 | null = null,
      source = '';
    if (!frame.sleeping) {
      if (intent?.kind === 'target' && intent.space === 'room' && intent.z !== null) {
        target = new THREE.Vector3(intent.x, intent.y, intent.z).applyMatrix4(
          frame.roomWorld,
        );
        source = `${intent.source}:${intent.focus_id}`;
      }
      if (!target && intent?.kind === 'direction' && intent.space === 'view') {
        // This is an angular direction, never an inferred physical depth.
        const yaw = THREE.MathUtils.clamp(intent.x, -1, 1) * c.headYaw;
        const pitch = -THREE.MathUtils.clamp(intent.y, -1, 1) * c.headPitch;
        const direction = new THREE.Vector3(0, 0, 1)
          .applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))
          .applyQuaternion(rotation);
        target = head.getWorldPosition(new THREE.Vector3()).add(direction);
        source = 'direction';
      }
    }
    if (frame.bodyOwnsHead) this.gaze.reset();
    else this.gaze.update(target, source, frame.dt);
    this.face.update({
      rig: this.rig,
      face: frame.face,
      attention: attention.reaction,
      sleeping: frame.sleeping,
      dt: frame.dt,
      speech: frame.speech,
    });
  }
  dispose(): void {
    this.reset();
    this.face.dispose();
  }
}
