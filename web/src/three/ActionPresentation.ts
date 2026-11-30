import type { SceneActionRead, ScenePostureRead } from '../bridge/scene.ts';

/** Rendering samples Core time; it never emits gameplay markers or completion. */
export class PresentationClock {
  private key = '';
  private received = 0;
  private extrapolated = 0;
  duration: number | null = null;
  receive(key: string, elapsed: number, duration: number | null): void {
    this.key = key;
    this.received = Math.max(0, elapsed);
    this.extrapolated = 0;
    this.duration = duration;
  }
  advance(dt: number): void {
    this.extrapolated = Math.min(0.25, this.extrapolated + Math.max(0, dt));
  }
  get elapsed(): number {
    const value = this.received + this.extrapolated;
    return this.duration === null ? value : Math.min(value, this.duration);
  }
  get identity(): string {
    return this.key;
  }
}

export function actionRole(action: SceneActionRead): string | undefined {
  if (action.subject?.visual_state === 'open_reading') return 'read';
  if (['idle', 'rest-neutral', 'walk', 'sleep'].includes(action.name)) return;
  if (action.name === 'eat' && action.subject?.use === 'drink') return 'drink';
  return action.name;
}

export function postureRole(
  posture: ScenePostureRead | null | undefined,
): string | undefined {
  if (!posture) return;
  const prefix =
    posture.furniture_id === 'bed'
      ? 'bed'
      : posture.furniture_id === 'sofa'
        ? 'sofa'
        : undefined;
  return prefix
    ? `${prefix}_${posture.phase === 'active' ? 'loop' : posture.phase}`
    : undefined;
}

export function presentationTime(
  elapsed: number,
  duration: number | null,
  clipDuration: number,
  loop: boolean,
): number {
  if (loop) return elapsed % clipDuration;
  return Math.min(
    clipDuration,
    duration && duration > 0 ? (elapsed / duration) * clipDuration : elapsed,
  );
}
