import { beachWidthAt, coastlineZAt } from './coastline.js';

/**
 * V26 – the visible inner mouths of both railway bores still face the town.
 * Their *outer* mouths are buried by the grey cliff whose foot lies several
 * metres on the townward side of the old exterior portal (west -132, east 138).
 * The same inaccessible rock wall closes the BACK of Sakura between them.
 * Its foot is the existing walkable hill edge, not an additional world skirt.
 *
 * Each point is [z,x]; west/east edge data do not modify the red shoreline.
 */
export const MOUNTAIN_FOOT = Object.freeze({
  west: Object.freeze([
    // V30: sweep the rear corner toward the valley so the western and rear
    // rock faces make a rounded continuous shoulder, not a sharp V-saddle.
    [-180, -142], [-170, -139], [-155, -140], [-140, -145],
    [-125, -151], [-100, -150],
    [-80, -151], [-50, -149], [-22, -140], [0, -125],
    [20, -131], [42, -142], [65, -149], [80, -157], [102, -160],
  ].map(([z, x]) => Object.freeze({ z, x }))),
  east: Object.freeze([
    // The east-facing corner follows the same rounded shoulder, but stops
    // short of the inhabited lake paths and the beach-facing cape.
    [-180, 268], [-170, 266], [-155, 265], [-145, 267],
    [-125, 280], [-100, 281],
    [-85, 280], [-75, 282], [-60, 271], [-48, 255],
    [-38, 227], [-25, 183], [-10, 145], [0, 130],
    [18, 139], [30, 159], [40, 180], [55, 203],
    [70, 223], [90, 234], [110, 237],
  ].map(([z, x]) => Object.freeze({ z, x }))),
});

/** The rear edge of the original walkable hills, [x,z], not a new landmass. */
export const REAR_CLIFF_FOOT = Object.freeze([
  // Round both rear/side-cliff junctions toward the valley. The old nearly
  // straight foot formed two sharp V saddles between otherwise tall ridges.
  // The walking edge follows these knots, so no invisible pass is introduced.
  // Both corner bulges start at the outer edge of the actual low hills.
  // Their tangent/foot positions are continuous with the west and east walls;
  // the sharp concave elbows in V29 were the visible beachfront notches.
  [-185, -159], [-174, -146], [-160, -139], [-149, -138],
  [-138, -146], [-119, -162], [-90, -171],
  [-40, -173], [0, -174], [60, -174], [110, -175],
  // The lake's south-east forest belongs to the NEAR field. The V33 rear
  // foot cut into its paths and crowded trees against a cliff at x=235-270.
  [160, -179], [205, -183], [225, -180], [241, -170],
  [253, -163], [266, -164], [280, -174], [296, -187],
].map(([x, z]) => Object.freeze({ x, z })));

/** Width of the rocky cliff ribbon – there is no vast flat ground behind it. */
export const ROCK_RIM_WIDTH = 61;

function ease(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function interpolate(knots, position, coordinate, result) {
  if (position <= knots[0][coordinate]) return knots[0][result];
  if (position >= knots[knots.length - 1][coordinate]) {
    return knots[knots.length - 1][result];
  }
  let low = 0;
  let high = knots.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (position < knots[middle][coordinate]) high = middle;
    else low = middle;
  }
  // Cubic Hermite curve with a common slope at each knot. Unlike linear
  // segments the west/rear rock junction has no visibly sharp polygon kink.
  const a = knots[low]; const b = knots[high];
  const before = knots[Math.max(0, low - 1)];
  const after = knots[Math.min(knots.length - 1, high + 1)];
  const h = b[coordinate] - a[coordinate];
  const t = (position - a[coordinate]) / h;
  const m0 = (b[result] - before[result]) / (b[coordinate] - before[coordinate]);
  const m1 = (after[result] - a[result]) / (after[coordinate] - a[coordinate]);
  return (2 * t ** 3 - 3 * t ** 2 + 1) * a[result]
    + (t ** 3 - 2 * t ** 2 + t) * h * m0
    + (-2 * t ** 3 + 3 * t ** 2) * b[result]
    + (t ** 3 - t ** 2) * h * m1;
}

export function mountainFootAt(side, z) {
  if (side !== 'west' && side !== 'east') {
    throw new RangeError('Unbekannte Bergseite.');
  }
  if (!Number.isFinite(z)) throw new RangeError('Ungültige Berg-Z-Koordinate.');
  return interpolate(MOUNTAIN_FOOT[side], z, 'z', 'x');
}

export function rearCliffFootAt(x) {
  if (!Number.isFinite(x)) throw new RangeError('Ungültige Berg-X-Koordinate.');
  return interpolate(REAR_CLIFF_FOOT, x, 'x', 'z');
}

/** Depth past a side wall, excluding the rear cliff (for UI walk limits). */
export function distanceIntoMountains(x, z) {
  if (![x, z].every(Number.isFinite)) throw new RangeError('Ungültiger Bergpunkt.');
  const west = mountainFootAt('west', z);
  const east = mountainFootAt('east', z);
  return x < west ? west - x : x > east ? x - east : 0;
}

/** Positive behind the back wall; never covers the northern coastal headlands. */
export function distanceIntoRearCliff(x, z) {
  if (![x, z].every(Number.isFinite)) throw new RangeError('Ungültiger Bergpunkt.');
  return Math.max(0, rearCliffFootAt(x) - z);
}

/** Used only to terminate rock geometry, NOT to delete sandy coast surfaces. */
export function mountainBandDepthAt(x, z) {
  return Math.max(distanceIntoMountains(x, z), distanceIntoRearCliff(x, z));
}

/**
 * Steep but shaped grey cliff: a short earth/rock shoulder leads into an
 * unclimbable rock face; the crest becomes naturally irregular. All noise is proportional to the rise:
 * the shared foot remains exactly continuous with Sakura's existing hills.
 */
function rockHeight(distance, x, z, scale) {
  if (distance <= 0) return 0;
  // V34: three readable cliff shoulders (toe / rocky bench / upper escarpment)
  // instead of one unbroken exponential wall. The first 3m stay too steep to
  // climb, but the gentler middle shelf supports low, sparse vegetation.
  const toe = 12 * (1 - Math.exp(-distance / 6.6));
  const lowerFace = 22 * ease((distance - 3) / 22);
  const upperFace = 24 * ease((distance - 27) / 22);
  const summit = 4 * ease((distance - 51) / 25);
  const ridge = 0.973
    + 0.037 * Math.sin(x / 39 + z / 58)
    + 0.029 * Math.cos(z / 36 - x / 49)
    + 0.030 * Math.sin(0.23 * x + 0.08 * z) ** 2;
  return (toe + lowerFace + upperFace + summit) * (scale / 62) * ridge;
}

/** Cliff noses meet the water, but the sandy headlands are still safe. */
function sideCliffRiseAt(x, z) {
  const depth = distanceIntoMountains(x, z);
  if (depth <= 0) return 0;
  const side = x < mountainFootAt('west', z) ? 'west' : 'east';
  const shoreline = coastlineZAt(x);
  const coastalRoom = shoreline - z - beachWidthAt(x) - 3;
  const cliffNose = side === 'west'
    ? 1 - ease((x + 185) / 12)
    : ease((x - 205) / 12);
  // Near the coastal nose the cliff keeps rising all the way to the water;
  // nearer town the old fade preserves the real sandy beaches.
  const inlandCoastFade = ease(coastalRoom / 23);
  // Do not let the land/sea/far-field junction terminate in a 9m rock blade.
  // A much wider tidal shoulder submerges gradually without adding sand to
  // the rocky nose or changing the walkable beach.
  const seaCliffFade = ease((shoreline - z + 12) / 28);
  const coastFade = inlandCoastFade * (1 - cliffNose)
    + seaCliffFade * cliffNose;
  const inlandFade = ease((z + 180) / 26);
  const headlandFade = side === 'west'
    ? 1 - ease((z - 86) / 42) * (1 - cliffNose)
    : 1 - ease((z - 35) / 40) * (1 - cliffNose);
  return rockHeight(depth, x, z, 62) * inlandFade * coastFade * headlandFade;
}

/**
 * A smooth union of signed toe distances. At a 90-degree mountain junction a
 * plain max() makes a sharp concave V in the ridge seen from the beach. The
 * quadratic blend rounds only the last ~9 m of that corner, lifting the
 * shoulder continuously, while remaining exactly equal to max outside it.
 */
function roundedToeDistance(sideDistance, rearDistance) {
  const radius = 18;
  const separation = Math.abs(sideDistance - rearDistance);
  const blend = Math.max(0, radius - separation);
  return Math.max(sideDistance, rearDistance)
    + blend * blend / (4 * radius);
}

/** Steep REAR wall joins the sides without two gaping mountain saddles. */
export function mountainRiseAt(x, z) {
  if (![x, z].every(Number.isFinite)) throw new RangeError('Ungültiger Bergpunkt.');
  const westDistance = mountainFootAt('west', z) - x;
  const eastDistance = x - mountainFootAt('east', z);
  const rearDistance = rearCliffFootAt(x) - z;
  const sideDistance = Math.max(westDistance, eastDistance);

  // The coastline must still obey the special cape fade: there are no extra
  // rock shoulders on the western and eastern *sandy* land tongues.
  const coastalSide = sideCliffRiseAt(x, z);
  const coastalRear = rockHeight(Math.max(0, rearDistance), x, z, 62);
  const coastalRise = Math.max(coastalSide, coastalRear);

  // Inland, a single signed-distance field forms one connected ridge. This
  // removes the separate steep side-vs-rear profile at both V29 saddles.
  const joinedDepth = Math.max(0, roundedToeDistance(sideDistance, rearDistance));
  const joinedRise = rockHeight(joinedDepth, x, z, 62);
  const inland = ease((-z - 110) / 20);
  return coastalRise * (1 - inland) + joinedRise * inland;
}

/** The player never walks up a cliff even though Three.js can render its top. */
export function mountainWalkLimitsAt(z) {
  if (!Number.isFinite(z)) throw new RangeError('Ungültige Grenz-Z-Koordinate.');
  return Object.freeze({
    west: mountainFootAt('west', z) + (z < -120 ? 5.5 : 0.5),
    east: mountainFootAt('east', z) - (z < -120 ? 5.5 : 0.5),
  });
}

export function rearWalkLimitAt(x) {
  const corner = (x < -119 || x > 220) ? 5.5 : 0.5;
  return rearCliffFootAt(x) + corner;
}
