/** Display policy only. It never moves the camera, actor or Core state. */
export const CUTAWAY_HEIGHT = 0.65;

export function visibleOnFloor(
  elevation: number,
  floor: number,
  floorRise: number,
): boolean {
  return (elevation >= floorRise / 2 ? 1 : 0) === floor;
}

type Side = 'front' | 'back' | 'east' | 'west';

/** A shared bearing for the entire floor, with a dead band near edge-on walls. */
export class DollhouseView {
  private x = 0;
  private z = 0;

  update(x: number, z: number): void {
    const length = Math.hypot(x, z);
    if (length < 1e-9) return;
    const side = (value: number, previous: number) => {
      if (value > 0.22) return 1;
      if (value < -0.22) return -1;
      return Math.abs(value) < 0.12 ? 0 : previous;
    };
    this.x = side(x / length, this.x);
    this.z = side(z / length, this.z);
  }

  lowered(side: Side): boolean {
    return (
      { front: this.z > 0, back: this.z < 0, east: this.x > 0, west: this.x < 0 }[
        side
      ] ?? false
    );
  }
}
