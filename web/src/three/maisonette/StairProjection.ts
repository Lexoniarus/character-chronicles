import type { StairConnection, StairPoint } from '../../bridge/scene.ts';

/** Presentation of the exported Core path; no route choice or time progression. */
export function stairPoint(stair: StairConnection, progress: number): StairPoint {
  const lengths = stair.path.slice(1).map((p, i) => {
    const previous = stair.path[i]!;
    return Math.hypot(
      p.x - previous.x,
      p.elevation - previous.elevation,
      p.z - previous.z,
    );
  });
  let distance =
    Math.max(0, Math.min(1, progress)) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i]!;
    if (distance < length) {
      const a = stair.path[i]!,
        b = stair.path[i + 1]!,
        fraction = distance / length;
      return {
        x: a.x + (b.x - a.x) * fraction,
        elevation: a.elevation + (b.elevation - a.elevation) * fraction,
        z: a.z + (b.z - a.z) * fraction,
      };
    }
    distance -= length;
  }
  return { ...stair.path.at(-1)! };
}
