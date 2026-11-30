/** Compatibility exports for the adopted V37 world. Local layout is owned by
 * cityLayoutPlan.js; the former narrow curved extension is no longer built. */
import {
  CORE_HOME_MOVES,
  MAIN_STREET,
  QUARTER_STREET,
  PIER,
  ROAD_TUNNEL,
} from './cityLayoutPlan.js';
import { coastlineZAt, beachWidthAt } from './coastline.js';
export const V37_HOUSE_MOVES = CORE_HOME_MOVES;
export const V37_MAIN_ROAD_KNOTS = Object.freeze(
  [
    { z: MAIN_STREET.beach.from, x: MAIN_STREET.beach.x },
    { z: MAIN_STREET.beach.to, x: MAIN_STREET.beach.x },
  ].map(Object.freeze),
);
export function beachRoadCenterAt(z) {
  if (!Number.isFinite(z)) throw new RangeError('Invalid street coordinate.');
  return MAIN_STREET.beach.x;
}
export const V37_BEACH_ROAD = Object.freeze({
  from: 58.4,
  to: MAIN_STREET.beach.to,
  width: MAIN_STREET.width,
  sidewalkWidth: MAIN_STREET.sidewalkWidth,
});
export const V37_NEW_QUARTER_ROAD = Object.freeze({
  fromX: -13.6,
  toX: QUARTER_STREET.eastEnd,
  z: QUARTER_STREET.z,
  width: QUARTER_STREET.eastWidth,
});
export const V37_FUTURE_RESERVATIONS = Object.freeze({
  pier: Object.freeze({ x: PIER.x, z: PIER.from, status: 'built-pedestrian' }),
  mountainTunnel: Object.freeze({
    x: ROAD_TUNNEL.x,
    z: ROAD_TUNNEL.portalZ,
    status: 'built-scenery-no-exit',
  }),
});
export function beachRoadEndIsDry() {
  const { x, to: z } = MAIN_STREET.beach;
  return z < coastlineZAt(x) && z > coastlineZAt(x) - beachWidthAt(x);
}
export function sampleBeachRoadObstacles(colliders, halfWidth = MAIN_STREET.width / 2) {
  const { x, from, to } = MAIN_STREET.beach;
  return colliders.filter(
    (c) => c.z0 < to && c.z1 > from && c.x0 < x + halfWidth && c.x1 > x - halfWidth,
  );
}
