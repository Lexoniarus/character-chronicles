/**
 * V23 coastline: a traced, *world-space* approximation of Alex's red line in
 * the 19 November city screenshot.  +Z is the sea-facing side of town.
 *
 * Keep the shore as data: it should be possible to reshape the coast later
 * without changing Sakura's houses, vegetation generators or railway.
 * V25 gives BOTH projecting wooded headlands a sandy waterline, while the
 * forest interiors remain intact. They are not the new mountain foothills.
 */
export const SHORELINE_POINTS = Object.freeze([
  [-185, 114], [-175, 116], [-160, 113], [-145, 111],
  [-126, 108], [-110, 109], [-100, 104], [-88, 105], [-63, 120], [-46, 127],
  [-32, 125], [-13, 132], [5, 137], [19, 138], [33, 139],
  [38, 133], [42, 121], [49, 108], [58, 105], [74, 103],
  [88, 103], [97, 116], [108, 128], [123, 133], [136, 126],
  [150, 109], [156, 96], [160, 79], [169, 58], [177, 50],
  [189, 39], [199, 43], [240, 38], [296, 35],
].map(([x, z]) => Object.freeze({ x, z })));

export const COAST = Object.freeze({
  seaLevel: -0.12,
  bathingWidth: 28,
  walkableWadingDepth: 8,
  inlandSandMaxWidth: 15,
});

function ease(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function checkPosition(x, z) {
  if (![x, z].every(Number.isFinite)) {
    throw new RangeError('Unzulässiger Küstenpunkt.');
  }
}

/** The water's first edge, not the back of an oversized sandy apron. */
export function coastlineZAt(x) {
  if (!Number.isFinite(x)) throw new RangeError('Unzulässige Küsten-X-Koordinate.');
  const knots = SHORELINE_POINTS;
  if (x <= knots[0].x) return knots[0].z;
  if (x >= knots[knots.length - 1].x) return knots[knots.length - 1].z;
  let low = 0;
  let high = knots.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (x < knots[middle].x) high = middle;
    else low = middle;
  }
  const a = knots[low];
  const b = knots[high];
  return a.z + (b.z - a.z) * ((x - a.x) / (b.x - a.x));
}

/**
 * A central town beach plus separate sandy fringes on the west and east
 * land tongues. The narrow gap at x=-100 protects the western shoreline grove;
 * the broader part of that beach sits on its outward-projecting tip.
 */
export function beachCoverageAt(x) {
  if (!Number.isFinite(x)) throw new RangeError('Unzulässige Strand-X-Koordinate.');
  // V28: a continuous, naturally variable sandy fringe over both headlands.
  // A gap in V27 left the western tongue with almost no visible beach.
  // Sand only tapers in the last 12–18 m next to the rock on either side.
  const westEnd = ease((x + 182) / 13);
  const eastEnd = 1 - ease((x - 194) / 12);
  const variation = 0.91 + 0.065 * Math.sin(x * 0.043 + 0.7)
    + 0.025 * Math.sin(x * 0.12 - 0.8);
  return Math.max(0, Math.min(1, westEnd * eastEnd * variation));
}

export function beachWidthAt(x) {
  return 0.3 + 14.7 * beachCoverageAt(x);
}

/**
 * Beach sand continues below the water for the full bathing shallows. The
 * sandy sea floor only grades into darker sediment farther offshore; V29
 * erroneously faded the sand immediately at the water's first edge.
 */
export function coastalSandWeight(x, z) {
  checkPosition(x, z);
  const shore = coastlineZAt(x);
  const fromLand = ease((z - (shore - beachWidthAt(x))) / 5.5);
  const offshore = Math.max(0, z - shore);
  // Retain clean sand throughout 28 m of shallow bathing water. The fade
  // happens over the NEXT 48 m, so there's no colour seam at z=shore.
  const submergedSand = 1 - ease((offshore - COAST.bathingWidth) / 48);
  return Math.max(0, beachCoverageAt(x) * fromLand * submergedSand);
}

/**
 * Lower the *existing* Sakura floor only beside its new shore.  The original
 * terrain, outside skirts and collision height all call the same function.
 * At the shoreline the bed lies 5 cm below the opaque sea, eliminating the
 * coplanar sand/water flicker that the old flat water plane produced.
 */
export function coastalFloorY(x, z, dryY) {
  checkPosition(x, z);
  if (!Number.isFinite(dryY)) throw new RangeError('Ungültige Landhöhe.');
  const shore = coastlineZAt(x);
  const sandStart = shore - beachWidthAt(x);
  if (z <= sandStart) return dryY;
  if (z < shore) {
    const t = ease((z - sandStart) / (shore - sandStart));
    return dryY * (1 - t) + (COAST.seaLevel - 0.05) * t;
  }
  const offshore = z - shore;
  return COAST.seaLevel - 0.05
    - 0.55 * ease(offshore / COAST.bathingWidth)
    - 2.6 * ease((offshore - COAST.bathingWidth) / 240);
}
