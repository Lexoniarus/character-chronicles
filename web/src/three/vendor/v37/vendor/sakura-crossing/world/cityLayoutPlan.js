/** Local city revision 2. All coordinates are flat Sakura metres.
 * The renderer, terrain excavation, parcel transforms and route audits share
 * this specification. Railway, canal, school and occupied residence stay fixed.
 */
export const CITY_LAYOUT_REVISION = 2;
export const MAIN_STREET = Object.freeze({
  width: 6.3,
  sidewalkWidth: 1.55,
  asphaltRise: 0.012,
  walkRise: 0.135,
  beach: Object.freeze({ x: -3.4, from: 52, to: 126, ground: 0.45 }),
  mountain: Object.freeze({ x: 3, from: -116, to: -66, ground: 1.05 }),
});
export const CORE_HOME_MOVES = Object.freeze({
  22: Object.freeze({ x: -11, z: 23.2, face: 'x+' }),
  23: Object.freeze({ x: -12.2, z: 33.5, face: 'x+' }),
  24: Object.freeze({ x: -13.5, z: 43, face: 'x+' }),
  26: Object.freeze({ x: 8.9, z: 29.6, face: 'x-' }),
  27: Object.freeze({ x: 7.4, z: 38.5, face: 'x-' }),
});
// House 25 stays put. Its bicycle fits in the side gap, leaving the door free.
export const HOME_SIDE_SLOTS = Object.freeze({
  25: Object.freeze({ x: 9.4, z: 25.05, w: 2.4, d: 1.25 }),
});
// Houses 31/32 move back to leave a 1.65 m station passage.
// The railway fence, stairs and all other railway geometry remain fixed.
export const STATION_ACCESS = Object.freeze({
  x0: 4.7,
  x1: 13.55,
  z0: -5.03,
  z1: -3.38,
  top: 0.135,
});
export const CITY_PARCELS = Object.freeze({
  'yon-housing': Object.freeze({ from: [0, 0], to: [0, 5] }),
  'north-attic': Object.freeze({ from: [0, 0], to: [0, 1.0] }),
  'north-terrace': Object.freeze({ from: [0, 0], to: [0, 1.2] }),
  'north-shed': Object.freeze({ from: [0, 0], to: [0, 0.9] }),
  'roku-nagaya': Object.freeze({ from: [0, 0], to: [0.5, 20.8] }),
  'nichome-spine': Object.freeze({ from: [0, 0], to: [1.5, 0] }),
  'nichome-carpark': Object.freeze({ from: [0, 0], to: [3.8, 0] }),
  'nichome-services': Object.freeze({ from: [0, 0], to: [3.8, 0] }),
  'nichome-heights': Object.freeze({ from: [0, 0], to: [3.8, 0] }),
  'nichome-shido': Object.freeze({ from: [0, 0], to: [3.8, 0] }),
  'nichome-allotment': Object.freeze({ from: [0, 0], to: [3.8, 0] }),
  'rokuchome-shops': Object.freeze({ from: [0, 0], to: [1.1, -1.1] }),
  'rokuchome-house': Object.freeze({ from: [0, 0], to: [0, -1.1] }),
  'rokuchome-north-homes': Object.freeze({ from: [0, 0], to: [0.8, 0.7] }),
  'uramachi-nagaya-8931': Object.freeze({ from: [-5.6, 68.6], to: [16, 100] }),
  'nanachome-corp-7811': Object.freeze({ from: [-7, 82.6], to: [29, 101.5] }),
  'nanachome-attic-7820': Object.freeze({ from: [-8.6, 101.4], to: [42, 100] }),
  'northblock-shop-fittings': Object.freeze({ from: [0, 0], to: [7.2, 0] }),
});
export const QUARTER_STREET = Object.freeze({
  z: 91.6,
  eastEnd: 47,
  westStart: -13.6,
  eastWidth: 4.6,
  westWidth: 6,
  sidewalkWidth: 1.55,
});
export const PIER = Object.freeze({
  x: -3.4,
  from: 132,
  rampEnd: 136,
  to: 158,
  width: 3.6,
  top: 0.75,
  plazaTop: 0.585,
  headWidth: 8,
  headDepth: 6,
});
export const ROAD_TUNNEL = Object.freeze({
  x: 3,
  portalZ: -108,
  endZ: -116,
  approachZ: -99,
  clearHeight: 4.8,
  outerHalf: 5.4,
  roofTop: 6.65,
});
export const PARK_ACCESS = Object.freeze({
  x: 40,
  northZ: 87.3,
  southZ: 79.5,
  width: 2,
  southLinkZ: 77.25,
});
export const HILL_ACCESS = Object.freeze({
  from: [-3.5, -101],
  to: [-9, -105.6],
  width: 1.8,
  maximumRise: 0.2,
});

export const BEACH_JUNCTIONS = Object.freeze(
  [
    { id: 'yonchome', side: 1, z: 56.9, width: 2.8 },
    { id: 'uramachi', side: -1, z: 64.8, width: 2.3 },
    { id: 'nanachome', side: 0, z: 73.9, width: 3.6 },
    { id: 'quarter', side: 0, z: 91.6, width: 6 },
  ].map(Object.freeze),
);

/** Reserved pedestrian/vehicle surfaces, not just centre lines. */
export const CITY_CLEARANCES = Object.freeze(
  [
    { id: 'beach-main', x0: -8.1, x1: 1.3, z0: 52, z1: 126 },
    { id: 'mountain-main', x0: -1.7, x1: 7.7, z0: -116, z1: -66 },
    { id: 'quarter-east', x0: 1.3, x1: 47, z0: 87.75, z1: 95.45 },
    { id: 'quarter-west', x0: -13.6, x1: -12.6, z0: 87.2, z1: 96 },
    { id: 'quarter-west-corner', x0: -12.6, x1: -8.1, z0: 87.05, z1: 96.15 },
    { id: 'park-north', x0: 39, x1: 41, z0: 87.3, z1: 87.75 },
    { id: 'park-south', x0: 39, x1: 41, z0: 77.25, z1: 79.5 },
    { id: 'park-gate', x0: 39, x1: 41, z0: 77.25, z1: 81.0 },
    { id: 'corp-entrance', x0: 22.2, x1: 24, z0: 95.45, z1: 105.6 },
    { id: 'hill-stairs', x0: -10, x1: -2.5, z0: -106.6, z1: -100.2 },
    { id: 'station-access', ...STATION_ACCESS },
  ].map(Object.freeze),
);
export function intersectsRect(a, b, margin = 0) {
  return (
    a.x0 < b.x1 + margin &&
    a.x1 > b.x0 - margin &&
    a.z0 < b.z1 + margin &&
    a.z1 > b.z0 - margin
  );
}
export function plantInCityClearance(spot, margin = 0.8, additional = []) {
  return [...CITY_CLEARANCES, ...additional].some((r) =>
    intersectsRect(r, { x0: spot.x, x1: spot.x, z0: spot.z, z1: spot.z }, margin),
  );
}

export function onCityPier(x, z) {
  return (
    (z >= PIER.from &&
      z <= PIER.to - PIER.headDepth / 2 &&
      Math.abs(x - PIER.x) <= PIER.width / 2) ||
    (z >= PIER.to - PIER.headDepth / 2 &&
      z <= PIER.to + PIER.headDepth / 2 &&
      Math.abs(x - PIER.x) <= PIER.headWidth / 2)
  );
}
