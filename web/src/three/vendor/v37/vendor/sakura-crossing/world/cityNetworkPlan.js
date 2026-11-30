import { CORE_HOME_MOVES } from './cityLayoutPlan.js';
import { spacePeripheralHouse } from './roadAccessPlan.js';

/**
 * V36 coherent street layout. Coordinates are in flat-world metres.
 * Only a handful of central houses move; the station, track, trains and
 * occupied Sakura residence #36 must keep their exact authored transforms.
 * The two rebuilt south-east homes are on the existing low-grade city plateau.
 */
export const CITY_HOME_MOVES = Object.freeze({
  31: Object.freeze({ z: -8.3 }),
  32: Object.freeze({ z: -15.6 }),
  41: Object.freeze({ z: 10.6 }),
  28: Object.freeze({ x: 67.5, z: -37.4, d: 5.2, face: 'z+' }),
  35: Object.freeze({ z: -12.8 }),
  39: Object.freeze({ x: 57.0 }),
  45: Object.freeze({ x: 81.0, z: -37.4, d: 5.2, face: 'z+' }),
  ...CORE_HOME_MOVES,
});

export function spaceCityHouse(house) {
  const spaced = spacePeripheralHouse(house);
  const change = CITY_HOME_MOVES[house.seed];
  return change === undefined ? spaced : { ...spaced, ...change };
}

/**
 * Every surface has an intentional destination; no isolated cosmetic patches.
 * A 'road' is a genuine driveable-width pavement; 'parking' is its short mouth;
 * 'foot' transitions are exclusively pedestrian and are graded to existing pads.
 */
export const CITY_NETWORK_LINKS = Object.freeze([
  // The old house #28 stood in this only possible west-side road junction.
  Object.freeze({ id: 'ichome-main-road', kind: 'road', axis: 'x', at: -6.9,
    from: -12.4, to: -3.14, width: 2.8, baseY: 0 }),
  // The old house #45 and three pieces of street furniture stood in this mouth.
  Object.freeze({ id: 'kawabata-main-road', kind: 'road', axis: 'x', at: -32.2,
    from: 7.85, to: 19.4, width: 3.2, baseY: 1.05 }),
  Object.freeze({ id: 'kawabata-east-road', kind: 'road', axis: 'x', at: -32.2,
    from: 55.6, to: 86.5, width: 3.2, baseY: 1.05 }),
  // These houses now front onto the above connected municipal lane.
  Object.freeze({ id: 'kawabata-home-28', kind: 'parking', axis: 'z', at: 67.5,
    from: -34.58, to: -33.55, width: 2.7, baseY: 1.05 }),
  Object.freeze({ id: 'kawabata-home-45', kind: 'parking', axis: 'z', at: 81.0,
    from: -34.58, to: -33.55, width: 2.7, baseY: 1.05 }),
  // Concrete/parking seams which currently read as detached green strips.
  Object.freeze({ id: 'nichome-parking-mouth', kind: 'parking', axis: 'x', at: 8.5,
    from: 52.45, to: 54.15, width: 2.6, baseY: 0 }),
  Object.freeze({ id: 'shotengai-coinpark-mouth', kind: 'parking', axis: 'z', at: 27.6,
    from: 46.65, to: 47.65, width: 3.2, baseY: 0.45 }),
  Object.freeze({ id: 'rokuchome-parking-mouth', kind: 'parking', axis: 'x', at: 57.7,
    from: 52.65, to: 54.05, width: 2.0, baseY: 0.45 }),
  // Continuous grade-aware footway connections to Sakura's canal concrete.
  Object.freeze({ id: 'canal-ichome-walk', kind: 'foot', axis: 'z', at: -42.65,
    from: -19.75, to: -16.95, width: 1.5 }),
  Object.freeze({ id: 'canal-tsugakuro-walk', kind: 'foot', axis: 'z', at: -21.85,
    from: -31.0, to: -28.35, width: 1.5 }),
  Object.freeze({ id: 'canal-kawabata-walk', kind: 'foot', axis: 'z', at: 40.0,
    from: -31.1, to: -28.35, width: 1.5 }),
]);

export function routeBounds(link, margin = 0) {
  const half = link.width / 2 + margin;
  return link.axis === 'x'
    ? { x0: Math.min(link.from, link.to), x1: Math.max(link.from, link.to), z0: link.at - half, z1: link.at + half }
    : { x0: link.at - half, x1: link.at + half, z0: Math.min(link.from, link.to), z1: Math.max(link.from, link.to) };
}

export function obstacleOnCityRoute(link, collider, margin = 0.03) {
  const bounds = routeBounds(link, margin);
  return bounds.x0 < collider.x1 && bounds.x1 > collider.x0 &&
    bounds.z0 < collider.z1 && bounds.z1 > collider.z0;
}

export function validateCityRoute(link, colliders = []) {
  if (!['x', 'z'].includes(link.axis) || !['road', 'parking', 'foot'].includes(link.kind) ||
      ![link.at, link.from, link.to, link.width].every(Number.isFinite) ||
      link.width < (link.kind === 'road' ? 2.6 : link.kind === 'parking' ? 1.8 : 1.3) ||
      link.to - link.from < 0.9) return 'invalid';
  const b = routeBounds(link);
  if (b.z0 < 2.96 && b.z1 > -2.96) return 'railway';
  if (b.z0 < -20.6 && b.z1 > -27.4) return 'canal';
  return colliders.some((c) => obstacleOnCityRoute(link, c)) ? 'obstructed' : null;
}
