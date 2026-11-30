import {
  MAISONETTE_PLAN as plan,
  MAISONETTE_STAIR as stair,
  FURNITURE_PHYSICAL_HEIGHTS,
  MAISONETTE_POSTURES,
} from './MaisonettePlan.ts';

export type WallPlan = (typeof plan.walls)[number];
export type FurniturePlan = (typeof plan.furniture)[number];
export interface Rectangle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function wallRuns(wall: WallPlan): Array<[number, number]> {
  const result: Array<[number, number]> = [];
  let cursor: number = wall.from;
  for (const [low, high] of wall.openings) {
    if (low > cursor) result.push([cursor, low]);
    cursor = high;
  }
  if (cursor < wall.to) result.push([cursor, wall.to]);
  return result;
}

export function wallRectangle(wall: WallPlan, from: number, to: number): Rectangle {
  const half = plan.shell.innerWallThickness / 2;
  return wall.axis === 'z'
    ? { minX: from, maxX: to, minZ: wall.at - half, maxZ: wall.at + half }
    : { minX: wall.at - half, maxX: wall.at + half, minZ: from, maxZ: to };
}

export function furnitureRectangle(item: FurniturePlan): Rectangle {
  return {
    minX: item.x - item.size[0] / 2,
    maxX: item.x + item.size[0] / 2,
    minZ: item.z - item.size[1] / 2,
    maxZ: item.z + item.size[1] / 2,
  };
}

/** Complete immutable export, independent of a rendered scene or old JSON. */
export function maisonetteDescriptor() {
  const bounds = {
    minX: plan.bounds[0],
    maxX: plan.bounds[1],
    minZ: plan.bounds[2],
    maxZ: plan.bounds[3],
  };
  return {
    version: plan.version,
    id: plan.id,
    revision: plan.revision,
    unitsPerMetre: plan.unitsPerMetre,
    floorOffset: plan.floorOffset,
    floorRise: plan.floorRise,
    walkSpeed: plan.walkSpeed,
    spawn: plan.spawn,
    stair,
    rooms: plan.rooms,
    walls: plan.walls,
    openings: plan.openings,
    floors: [0, 1].map((floor) => ({
      bounds,
      radius: 0.21,
      obstacles: [
        ...plan.walls
          .filter((w) => w.floor === floor)
          .flatMap((w) => wallRuns(w).map(([a, b]) => wallRectangle(w, a, b))),
        ...plan.furniture.filter((f) => f.floor === floor).map(furnitureRectangle),
        ...plan.rooms
          .filter((r) => r.floor === floor && r.id.startsWith('stairs-'))
          .map((r) => ({
            minX: r.bounds[0],
            maxX: r.bounds[1],
            minZ: r.bounds[2],
            maxZ: r.bounds[3],
          })),
      ],
    })),
    furniture: plan.furniture
      .map((item) => ({
        id: item.id,
        logicalId: item.logicalId ?? item.id,
        floor: item.floor,
        x: item.x,
        z: item.z,
        footprint: { width: item.size[0], depth: item.size[1] },
        surfaceHeight: item.surfaceHeight,
        physicalHeight: FURNITURE_PHYSICAL_HEIGHTS[item.id],
        ...((item.id === 'sofa' || item.id === 'bed')
          ? { posture: MAISONETTE_POSTURES[item.id] }
          : {}),
        approaches: plan.anchors
          .filter((a) => 'logicalId' in a && a.logicalId === item.logicalId)
          .map((a) => [a.x, a.z]),
      })),
  };
}
