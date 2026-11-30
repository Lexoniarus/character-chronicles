export interface ScenePoint {
  x: number;
  z: number;
  elevation: number;
}
/** Body posture and confirmed root interpolation share this display latency. */
export const SCENE_PRESENTATION_DELAY_MS = 100;
export interface SceneSample extends ScenePoint {
  heading?: number;
}
function samplePose(point: ScenePoint, a?: ScenePoint, b?: ScenePoint): SceneSample {
  return {
    ...point,
    ...(a && b && Math.hypot(b.x - a.x, b.z - a.z) > 0.00001
      ? { heading: Math.atan2(b.x - a.x, a.z - b.z) }
      : {}),
  };
}
const distance = (a: ScenePoint, b: ScenePoint): number =>
  Math.hypot(a.x - b.x, a.z - b.z, a.elevation - b.elevation);

/** Follow confirmed physical waypoints, never predict through a wall or floor. */
export class SceneMotion {
  private samples: Array<{ time: number; point: ScenePoint; path: ScenePoint[] }> = [];
  receive(point: ScenePoint, path: ScenePoint[], time = performance.now()): void {
    const last = this.samples.at(-1);
    if (last && time <= last.time) return;
    this.samples.push({
      time,
      point,
      path: last ? [last.point, ...path, point] : [point],
    });
    while (this.samples.length > 2 && this.samples[1]!.time < time - 1000)
      this.samples.shift();
  }
  sample(now = performance.now()): SceneSample | undefined {
    if (!this.samples.length) return;
    const time = now - SCENE_PRESENTATION_DELAY_MS;
    let from = this.samples[0]!;
    for (const to of this.samples.slice(1)) {
      if (time < to.time) {
        if (time <= from.time) return from.point;
        const lengths = to.path
          .slice(1)
          .map((point, i) => distance(to.path[i]!, point));
        let remaining =
          (lengths.reduce((a, b) => a + b, 0) * (time - from.time)) /
          (to.time - from.time);
        for (let i = 0; i < lengths.length; i++) {
          const length = lengths[i]!;
          if (length > 0 && remaining <= length) {
            const a = to.path[i]!,
              b = to.path[i + 1]!,
              t = remaining / length;
            return samplePose(
              {
                x: a.x + (b.x - a.x) * t,
                z: a.z + (b.z - a.z) * t,
                elevation: a.elevation + (b.elevation - a.elevation) * t,
              },
              a,
              b,
            );
          }
          remaining -= length;
        }
        return to.point;
      }
      from = to;
    }
    return from.point;
  }
}
