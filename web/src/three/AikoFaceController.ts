import type {
  AvatarFaceController,
  AvatarFaceFrame,
  FaceWeights,
} from './AvatarHead.ts';
import { avatarHeadConfig as c, smoothApproach } from './AvatarHeadConfig.ts';
import { BlinkController } from './BlinkController.ts';
import { NeutralFaceController } from './NeutralFaceController.ts';
import { SpeechMouthController } from './SpeechMouthController.ts';

const components = (suffix: string): FaceWeights => ({
  ['Fcl_BRW_' + suffix]: 1,
  ['Fcl_EYE_' + suffix]: 1,
  ['Fcl_MTH_' + suffix]: 1,
});
const reactions: Readonly<Record<string, FaceWeights>> = {
  neutral: {},
  positive: components('Joy'),
  downcast: components('Sorrow'),
  firm: components('Angry'),
  questioning: { Fcl_BRW_Surprised: 0.6, Fcl_EYE_Surprised: 0.2 },
  worried: { Fcl_BRW_Sorrow: 0.8, Fcl_EYE_Sorrow: 0.4, Fcl_MTH_Down: 0.3 },
};

/** Single face writer: whole expressions resolve into brow/eye/mouth features. */
export class AikoFaceController implements AvatarFaceController {
  private blink: BlinkController;
  private neutral: NeutralFaceController;
  private mouth = new SpeechMouthController();
  private weights: Record<string, number> = {};
  private sleepLid = 0;
  private reactionId: number | undefined;
  private reactionElapsed = 0;
  constructor(random: () => number = Math.random) {
    this.blink = new BlinkController(random);
    this.neutral = new NeutralFaceController(random);
  }
  reset(): void {
    this.blink.reset();
    this.neutral.reset();
    this.mouth.reset();
    this.weights = {};
    this.sleepLid = 0;
    this.reactionId = undefined;
    this.reactionElapsed = 0;
  }
  update(frame: AvatarFaceFrame): void {
    const { dt, sleeping, face, rig } = frame;
    if (face?.id !== this.reactionId) {
      this.reactionId = face?.id;
      this.reactionElapsed = face?.elapsed ?? 0;
    } else
      this.reactionElapsed = Math.max(this.reactionElapsed + dt, face?.elapsed ?? 0);
    const active =
      !sleeping &&
      face?.preset &&
      (face.duration === null || this.reactionElapsed < face.duration);
    const target: Record<string, number> = {};
    const neutral = this.neutral.update(dt);
    if (!sleeping && face?.baseline_preset) {
      for (const [key, value] of Object.entries(reactions[face.baseline_preset] ?? {}))
        target[key] = value * (face.baseline_strength ?? 0.12);
    }
    if (active) {
      const duration = face.duration ?? Infinity;
      const scale = Math.min(1, duration / 0.53);
      const attack = Math.max(0.001, 0.18 * scale),
        release = Math.max(0.001, 0.35 * scale);
      const envelope = Math.max(
        0,
        Math.min(
          1,
          this.reactionElapsed / attack,
          (duration - this.reactionElapsed) / release,
        ),
      );
      for (const [key, value] of Object.entries(reactions[face.preset!] ?? {}))
        target[key] = value * Math.min(1, Math.max(0, face.strength)) * envelope;
    } else if (!sleeping) {
      target.Fcl_EYE_Close = neutral.lid;
      target.Fcl_BRW_Fun = neutral.brow;
      target.Fcl_BRW_Surprised = frame.attention * 0.15;
      target.Fcl_MTH_Up = frame.attention * 0.08;
    }
    for (const key of new Set([...Object.keys(this.weights), ...Object.keys(target)])) {
      const value = smoothApproach(
        this.weights[key] ?? 0,
        target[key] ?? 0,
        dt,
        c.reactionResponse,
      );
      if (value < 0.00001 && !target[key]) delete this.weights[key];
      else this.weights[key] = value;
    }
    this.sleepLid = sleeping
      ? Math.min(1, this.sleepLid + dt / 0.2)
      : Math.max(0, this.sleepLid - dt / 0.25);
    const blink = Math.max(this.sleepLid, this.blink.update(dt, sleeping));
    const resolved: Record<string, number> = { ...this.weights };
    const restingLid = resolved.Fcl_EYE_Close ?? 0;
    delete resolved.Fcl_EYE_Close;
    const mouth = this.mouth.update(frame.speech, dt, sleeping);
    const speechWeight = Math.min(
      1,
      Object.values(mouth).reduce((sum, value) => sum + value, 0),
    );
    for (const key of Object.keys(resolved))
      if (key.startsWith('Fcl_MTH_')) resolved[key]! *= 1 - speechWeight;
    for (const [key, value] of Object.entries(mouth))
      resolved[key] = (resolved[key] ?? 0) + value;
    for (const prefix of ['Fcl_BRW_', 'Fcl_EYE_', 'Fcl_MTH_']) {
      const keys = Object.keys(resolved).filter((key) => key.startsWith(prefix));
      const sum = keys.reduce((total, key) => total + resolved[key]!, 0);
      for (const key of keys)
        resolved[key] =
          (resolved[key]! / Math.max(1, sum)) * (prefix === 'Fcl_EYE_' ? 1 - blink : 1);
    }
    resolved.Fcl_EYE_Close = Math.max(blink, restingLid);
    rig.applyFace(resolved);
  }
  dispose(): void {
    this.weights = {};
    this.mouth.reset();
  }
}
