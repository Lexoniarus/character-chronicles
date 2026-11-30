/**
 * V36: surviving V35 pedestrian links through EXISTING plot gaps, never across the tracks.
 * Coordinates are Sakura's original flat metres. There is deliberately no
 * invented second main road or new train crossing.
 */
export const ACCESS_LINKS = Object.freeze([
  Object.freeze({
    id: 'ichome-access', name: 'V35 · Fußweg nach Ichome',
    axis: 'x', at: -11.31, from: -12.9, to: -4.48, width: 0.74,
    kind: 'pedestrian',
  }),
]);

/**
 * Reject any corridor which intersects a building, wall or fixed facility.
 * An obstructed route must be reported instead of secretly clipping through
 * Sakura's carefully placed houses and railway infrastructure.
 */
export function passageIntersectsCollider(route, collider, margin = 0.04) {
  const hw = route.width / 2 + margin;
  const x0 = route.axis === 'x' ? Math.min(route.from, route.to) : route.at - hw;
  const x1 = route.axis === 'x' ? Math.max(route.from, route.to) : route.at + hw;
  const z0 = route.axis === 'z' ? Math.min(route.from, route.to) : route.at - hw;
  const z1 = route.axis === 'z' ? Math.max(route.from, route.to) : route.at + hw;
  return x0 < collider.x1 && x1 > collider.x0 &&
    z0 < collider.z1 && z1 > collider.z0;
}

export function validateAccessRoute(route, colliders = []) {
  if (!['x', 'z'].includes(route.axis) ||
      ![route.at, route.from, route.to, route.width].every(Number.isFinite) ||
      route.width < 0.65 || route.to - route.from < 1) return 'invalid';
  // Never connect across the fixed tracks or excavated canal with a flat slab.
  const z0 = route.axis === 'z' ? route.from : route.at;
  const z1 = route.axis === 'z' ? route.to : route.at;
  if (z0 < 2.96 && z1 > -2.96) return 'railway';
  if (z0 < -20.6 && z1 > -27.4) return 'canal';
  if (colliders.some((c) => passageIntersectsCollider(route, c))) return 'obstructed';
  return null;
}

/** Objects that may shift without moving Aiko's apartment or any railway part. */
export const SPACED_HOME_POSITIONS = Object.freeze({
  38: 34.0, 39: 47.5, 41: -37.3,
});

export function spacePeripheralHouse(house) {
  const revisedX = SPACED_HOME_POSITIONS[house.seed];
  return revisedX === undefined ? house : { ...house, x: revisedX };
}
