import * as THREE from 'three';

export type TurnName = 'left90' | 'right90' | 'left180' | 'right180';
export interface BodyClips {
  idle: THREE.AnimationClip;
  walk?: THREE.AnimationClip;
  turns?: Partial<Record<TurnName, THREE.AnimationClip>>;
  actions?: Record<string, BodyActionClip>;
}
export interface BodyActionAsset {
  file: string;
  loop?: boolean;
  fullBody?: boolean;
  upperBody?: boolean;
  hand?: 'right' | 'left';
  /** Visual contact landmark in source clip seconds, not a gameplay trigger. */
  contactAt?: number;
  /** Visual mouth-contact centers, in source seconds; Core owns all bites. */
  mouthAt?: number[];
}
export interface BodyActionClip extends Omit<BodyActionAsset, 'file'> {
  clip: THREE.AnimationClip;
  upperClip: THREE.AnimationClip;
  lowerClip: THREE.AnimationClip;
}
export interface BodyAnimationAssets {
  idle: string;
  walk: string;
  turns?: Partial<Record<TurnName, string>>;
  actions?: Record<string, BodyActionAsset>;
}
export interface TurnCurve {
  clip: THREE.AnimationClip;
  times: number[];
  yaw: number[];
}

/** Extract locomotion yaw once; the mixer must never rotate the world root too. */
export function inPlaceTurn(
  clip: THREE.AnimationClip,
  hips: THREE.Object3D,
): TurnCurve {
  const result = clip.clone();
  const times: number[] = [],
    yaw: number[] = [];
  const q = new THREE.Quaternion(),
    euler = new THREE.Euler(0, 0, 0, 'YXZ');
  for (const track of result.tracks) {
    if (![hips.name, hips.uuid].some((name) => track.name.startsWith(name + '.')))
      continue;
    if (track.name.endsWith('.position')) {
      for (let i = 0; i < track.values.length; i += 3) {
        track.values[i] = 0;
        track.values[i + 2] = 0;
      }
    }
    if (track.name.endsWith('.quaternion')) {
      let previous = 0,
        total = 0;
      for (let i = 0; i < track.times.length; i++) {
        q.fromArray(track.values, i * 4);
        const angle = euler.setFromQuaternion(q).y;
        if (!i) previous = angle;
        total += Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous));
        previous = angle;
        times.push(track.times[i]!);
        yaw.push(total);
        q.premultiply(
          new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -angle),
        );
        q.toArray(track.values, i * 4);
      }
    }
  }
  if (times.length < 2 || Math.abs(yaw.at(-1) ?? 0) < 0.1)
    throw new Error('Dem Drehclip fehlt eine auswertbare Hüftdrehung.');
  return { clip: result, times, yaw };
}

export function sampleTurn(curve: TurnCurve, time: number): number {
  let i = 1;
  while (i < curve.times.length - 1 && curve.times[i]! < time) i++;
  const t = THREE.MathUtils.clamp(
    (time - curve.times[i - 1]!) /
      Math.max(0.00001, curve.times[i]! - curve.times[i - 1]!),
    0,
    1,
  );
  return THREE.MathUtils.lerp(curve.yaw[i - 1]!, curve.yaw[i]!, t) / curve.yaw.at(-1)!;
}
