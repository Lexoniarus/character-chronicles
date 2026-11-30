import { Vector3 } from 'three';
import { SceneMotion, type ScenePoint } from './SceneMotion.ts';

export interface AvatarFacingTarget {
  readonly x: number;
  readonly z: number;
}

/** Display confirmed navigation, including floor elevation; never plan routes. */
export class AvatarMotionController {
  private samples = new SceneMotion();
  private current = new Vector3();
  private initialized = false;
  private heading = 0;
  private moving = false;
  private displayedSpeed = 0;

  get position(): Vector3 {
    return this.current.clone();
  }
  get walking(): boolean {
    return this.displayedSpeed > 0.025;
  }
  get speed(): number {
    return this.displayedSpeed;
  }
  receive(
    point: ScenePoint,
    path: ScenePoint[],
    heading: number,
    moving: boolean,
    now: number,
  ): void {
    this.heading = heading;
    this.moving = moving;
    this.samples.receive(
      { ...point },
      path.map((p) => ({ ...p })),
      now,
    );
    if (!this.initialized) {
      this.current.set(point.x, point.elevation, point.z);
      this.initialized = true;
    }
  }
  advance(now: number, dt: number, paused: boolean): void {
    this.displayedSpeed = 0;
    if (paused || dt <= 0) return;
    const previous = this.current.clone();
    const sample = this.samples.sample(now);
    if (sample) this.current.set(sample.x, sample.elevation, sample.z);
    this.displayedSpeed = this.current.distanceTo(previous) / dt;
    if (sample?.heading !== undefined) this.heading = sample.heading;
  }
  facing(
    currentYaw: number,
    target: AvatarFacingTarget | undefined,
    dt: number,
  ): number {
    if (this.walking || !target) return Math.PI - this.heading;
    const yaw = Math.atan2(target.x - this.current.x, target.z - this.current.z);
    const delta = Math.atan2(Math.sin(yaw - currentYaw), Math.cos(yaw - currentYaw));
    return currentYaw + delta * Math.min(1, dt * 12);
  }
}
