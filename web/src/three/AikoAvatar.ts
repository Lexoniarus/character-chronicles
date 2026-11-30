import * as THREE from 'three';
import type { RoomSnapshot } from '../bridge/RoomClient.ts';
import type { AvatarCameraInput, AvatarHeadController } from './AvatarHead.ts';
import { AikoHeadController } from './AikoHeadController.ts';
import { AvatarModel, type MouthContact } from './AvatarModel.ts';
import {
  AvatarMotionController,
  type AvatarFacingTarget,
} from './AvatarMotionController.ts';
import { BodyAnimationController } from './BodyAnimationController.ts';
import type { SpeechPresentation } from '../room/SpeechPresentation.ts';
import type { SceneTurnRead } from '../bridge/scene.ts';
import { sampleTurn, type TurnCurve, type TurnName } from './BodyClips.ts';

type AvatarInput = Pick<RoomSnapshot, 'scene' | 'moving' | 'motion' | 'developer'> &
  Partial<Pick<RoomSnapshot, 'game'>>;

/** Owns all visible Aiko transforms and the ordered body/head/model lifecycle. */
export class AikoAvatar {
  readonly object = new THREE.Group();
  onTurnComplete = (_identity: number) => {};
  private turn?: {
    request: SceneTurnRead;
    curve: TurnCurve;
    start: number;
    delta: number;
    elapsed: number;
    duration: number;
    finished: boolean;
  };
  private speech?: SpeechPresentation;
  private model: AvatarModel;
  private body: BodyAnimationController;
  private motion = new AvatarMotionController();
  private head?: AvatarHeadController;
  private input?: AvatarInput;
  private disposed = false;
  private contactTarget?: THREE.Vector3;
  private mouthContact?: MouthContact['resolve'];

  constructor(model: AvatarModel, head?: AvatarHeadController) {
    this.model = model;
    this.head =
      head ?? (model.headRig.head ? new AikoHeadController(model.headRig) : undefined);
    this.object.add(model.group);
    this.body = new BodyAnimationController(
      model.group,
      model.clips.idle,
      model.clips.walk,
      model.stride,
      model.clips.actions,
    );
    this.head?.reset();
    this.model.update(0);
  }
  get position(): THREE.Vector3 {
    return this.motion.position;
  }
  get metrics() {
    return this.input?.scene.posture ? this.model.posedMetrics() : this.model.metrics;
  }
  get walkAvailable(): boolean {
    return this.body.walkAvailable;
  }
  get presentation(): string {
    return this.body.presentation;
  }
  handPose(
    side = this.body.activeHand,
  ): { position: THREE.Vector3; quaternion: THREE.Quaternion } | undefined {
    return this.model.handPose(side);
  }
  mouthPosition(): THREE.Vector3 | undefined {
    return this.model.mouthPosition();
  }
  setMouthContactResolver(resolve: MouthContact['resolve']): void {
    this.mouthContact = resolve;
  }
  setContactTarget(target: THREE.Vector3 | undefined): void {
    this.contactTarget = target?.clone();
  }
  get turnsAvailable(): boolean {
    return Object.keys(this.model.turns).length === 4;
  }
  setSpeechPresentation(speech: SpeechPresentation): void {
    this.speech = speech;
  }
  receive(input: AvatarInput, now = performance.now()): void {
    if (this.disposed) return;
    const first = !this.input;
    this.input = input;
    this.body.receive(input.scene.action, input.scene.posture, input.game);
    this.motion.receive(
      input.scene.position,
      input.scene.posture ? [] : (input.motion?.travelled ?? []),
      input.scene.heading,
      input.scene.posture ? false : input.moving,
      now,
    );
    this.object.position.copy(this.motion.position);
    if (first) this.object.rotation.y = this.motion.facing(0, undefined, 0);
  }
  /** Position first, so this frame's camera can return a facing request. */
  advanceMotion(now: number, dt: number): void {
    if (this.disposed) return;
    this.motion.advance(now, dt, this.input?.developer?.paused ?? false);
    this.object.position.copy(this.motion.position);
  }
  update(
    dt: number,
    facingTarget?: AvatarFacingTarget,
    camera: AvatarCameraInput | null = null,
  ): void {
    if (this.disposed || dt <= 0 || this.input?.developer?.paused) return;
    const delta = Math.min(dt, 0.1);
    const posture = this.input?.scene.posture;
    const request = posture ? null : this.input?.scene.turn;
    if (this.turn && request?.id !== this.turn.request.id) {
      this.body.finishTurn();
      this.turn = undefined;
    }
    if (request && !this.turn && this.motion.speed < 0.025) {
      const start = this.object.rotation.y;
      const difference = Math.atan2(
        Math.sin(Math.PI - request.heading - start),
        Math.cos(Math.PI - request.heading - start),
      );
      const degrees = Math.abs(THREE.MathUtils.radToDeg(difference));
      const name = ((difference >= 0 ? 'left' : 'right') +
        (degrees <= 135 ? '90' : '180')) as TurnName;
      const curve = this.model.turns[name];
      if (curve) {
        const duration = THREE.MathUtils.clamp(
          (curve.clip.duration * degrees) / (degrees <= 135 ? 90 : 180),
          0.35,
          2,
        );
        this.turn = {
          request,
          curve,
          start,
          delta: difference,
          elapsed: 0,
          duration,
          finished: false,
        };
        this.body.playTurn(curve.clip, duration);
      } else this.onTurnComplete(request.id);
    }
    if (this.turn) {
      const turn = this.turn;
      turn.elapsed = Math.min(turn.duration, turn.elapsed + delta);
      this.object.rotation.y =
        turn.start +
        turn.delta *
          sampleTurn(
            turn.curve,
            (turn.elapsed / turn.duration) * turn.curve.clip.duration,
          );
      if (turn.elapsed >= turn.duration && !turn.finished) {
        turn.finished = true;
        this.object.rotation.y = turn.start + turn.delta;
        this.body.finishTurn();
        this.onTurnComplete(turn.request.id);
      }
    } else if (posture && this.input)
      this.object.rotation.y = Math.PI - this.input.scene.heading;
    else
      this.object.rotation.y = this.motion.facing(
        this.object.rotation.y,
        facingTarget,
        delta,
      );
    this.body.setWalking(!posture && this.motion.walking, this.motion.speed);
    this.model.restoreContactPose();
    this.head?.restorePose();
    this.body.update(delta);
    this.object.updateWorldMatrix(true, true);
    this.head?.update({
      rig: this.model.headRig,
      face: this.input?.scene.face ?? null,
      gaze: this.input?.scene.gaze ?? null,
      dt: delta,
      roomWorld: this.object.parent?.matrixWorld.clone() ?? new THREE.Matrix4(),
      camera,
      speech: this.speech,
      bodyOwnsHead: this.body.bodyOwnsHead,
      moving: this.input?.moving ?? false,
      sleeping: this.input?.scene.action.name === 'sleep',
      idle:
        !this.input || ['rest-neutral', 'idle'].includes(this.input.scene.action.name),
      userContact: this.input?.scene.user_contact,
    });
    this.model.update(
      delta,
      this.body.bodyOwnsHead,
      this.mouthContact
        ? {
            weight: this.body.consumeWeight,
            hand: this.body.activeHand,
            resolve: this.mouthContact,
          }
        : undefined,
      this.contactTarget
        ? {
            weight: this.body.contactWeight,
            hand: this.body.activeHand,
            target: this.contactTarget,
          }
        : undefined,
    );
  }
  /** Report the rendered head direction; never infer visibility from a target. */
  lookObservation(): { look_id: number; look_heading: number } | undefined {
    const head = this.model.headRig.head;
    const gaze = this.input?.scene.gaze;
    if (!head || !gaze || !this.object.parent) return undefined;
    const direction = new THREE.Vector3(0, 0, 1)
      .applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()))
      .transformDirection(this.object.parent.matrixWorld.clone().invert());
    return {
      look_id: gaze.focus_id,
      look_heading: Math.atan2(direction.x, -direction.z),
    };
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.body.dispose();
    this.head?.reset();
    this.head?.dispose();
    this.model.dispose();
    this.object.removeFromParent();
  }
}
