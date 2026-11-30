import * as THREE from 'three';

export interface CameraPose {
  eye: THREE.Vector3;
  target: THREE.Vector3;
  zoom: number;
  offset: THREE.Vector2;
}

/** Render-time interpolation only; this clock cannot advance a Python action. */
export class CameraJourney {
  private elapsed = 0;
  private from: CameraPose;
  private duration: number;
  constructor(from: CameraPose, duration: number) {
    this.from = from;
    this.duration = duration;
  }
  get complete(): boolean {
    return this.elapsed >= this.duration;
  }
  sample(to: CameraPose, dt: number): CameraPose {
    this.elapsed = Math.min(this.duration, this.elapsed + Math.max(0, dt));
    const t = this.elapsed / this.duration;
    const ease = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    return {
      eye: this.from.eye.clone().lerp(to.eye, ease),
      target: this.from.target.clone().lerp(to.target, ease),
      zoom: THREE.MathUtils.lerp(this.from.zoom, to.zoom, ease),
      offset: this.from.offset.clone().lerp(to.offset, ease),
    };
  }
}
