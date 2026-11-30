import { Box3, Vector3 } from 'three';
import { MAISONETTE_PLAN } from './maisonette/MaisonettePlan.ts';

/** Presentation hysteresis in house coordinates, independent of orbit focus. */
export class HousePresentationPolicy {
  private nearby = false;
  private bounds: Box3;
  constructor() {
    const shell = MAISONETTE_PLAN.shell;
    this.bounds = new Box3(
      new Vector3(-shell.halfWidth, 0, -shell.halfDepth),
      new Vector3(shell.halfWidth, shell.topY, shell.halfDepth),
    );
  }
  distance(camera: Vector3): number {
    return this.bounds.distanceToPoint(camera);
  }
  update(camera: Vector3): boolean {
    const distance = this.distance(camera);
    this.nearby = distance <= (this.nearby ? 7 : 5) + 1e-9;
    return this.nearby;
  }
}
