import { coastlineZAt, coastalSandWeight } from './coastline.js';
import { cliffPigmentAt } from './cliffPigment.js';

import { FLAT_WORLD_BOUNDS } from './zoneBoundaries.js';

/**
 * V32: Pure distant landscape geometry. The playable geometry is untouched.
 * The two exposed ends of V31 are extended BELOW the sea instead of ending
 * as visible cross-sections on the western/eastern coastline.
 */
export const FAR_LAND_BANDS = Object.freeze([
  0, 2.5, 5, 9, 14, 20, 28, 38, 50, 65, 83, 103,
  129, 161, 200, 244, 296, 360, 437, 525, 625, 735,
]);
export const FAR_LAND_SEA_EXTENSION = 52;
const STATION_STEP = 3;
const CORNER_BLEND = 82;
const SEA_BED_Y = -1.8;
const SEAM_GRADIENT_SAMPLE = 4;
const SEA_LEVEL = -0.12;
// Exact segment counts of V30's PlaneGeometry(481,458,205,195).
const RIM_X_STEPS = 205;
const RIM_Z_STEPS = 195;

function smooth(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

/**
 * Smooth outward normals around the two 90-degree rear corners. Each point
 * remains on the EXACT V30 boundary; only its outward direction changes.
 * This avoids V31's triangular fan at the single bisector vertex.
 */
function westNormal(z, rearZ) {
  const towardCorner = 1 - smooth((z - rearZ) / CORNER_BLEND);
  const angle = Math.PI + Math.PI / 4 * towardCorner;
  return { normalX: Math.cos(angle), normalZ: Math.sin(angle) };
}

function rearNormal(x, x0, x1) {
  const left = smooth((x - x0) / CORNER_BLEND);
  const right = 1 - smooth((x1 - x) / CORNER_BLEND);
  const angle = Math.PI * 1.25 + Math.PI / 4 * (left + right);
  return { normalX: Math.cos(angle), normalZ: Math.sin(angle) };
}

function eastNormal(z, rearZ) {
  const awayFromCorner = smooth((z - rearZ) / CORNER_BLEND);
  const angle = Math.PI * 1.75 + Math.PI / 4 * awayFromCorner;
  return { normalX: Math.cos(angle), normalZ: Math.sin(angle) };
}

/**
 * One continuous U: submerged WEST tip -> west cliffs -> rear cliffs -> east
 * cliffs -> submerged EAST tip. Both terminal rows lie below the sea so the
 * panorama never shows a land-mesh cut edge from the beach or the water.
 */
export function distantRimStations() {
  const b = FLAT_WORLD_BOUNDS;
  const leftSea = coastlineZAt(b.x0) + FAR_LAND_SEA_EXTENSION;
  const rightSea = coastlineZAt(b.x1) + FAR_LAND_SEA_EXTENSION;
  const stations = [];

  function run(x0, z0, x1, z1, normalAt, omitStart = false) {
    const count = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / STATION_STEP));
    for (let i = omitStart ? 1 : 0; i <= count; i++) {
      const t = i / count;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      stations.push({ x, z, ...normalAt(x, z) });
    }
  }

  run(b.x0, leftSea, b.x0, b.z0, (_x, z) => westNormal(z, b.z0));
  run(b.x0, b.z0, b.x1, b.z0, (x) => rearNormal(x, b.x0, b.x1), true);
  run(b.x1, b.z0, b.x1, rightSea, (_x, z) => eastNormal(z, b.z0), true);
  return stations;
}

/**
 * The V30 cliff is a 2.35 m THREE.PlaneGeometry lattice. Its rendered edge is
 * piecewise linear between lattice points; sampling the *analytic* terrain at
 * arbitrary 3 m stations leaves small gaps even if the analytic Y agrees.
 * Interpolating the exact pre-existing boundary vertices removes the cracks.
 */
export function sampleCliffRimEdgeAt(x, z, sampleAt) {
  if (![x, z].every(Number.isFinite) || typeof sampleAt !== 'function') {
    throw new TypeError('Ungültige Geländekante.');
  }
  const bounds = FLAT_WORLD_BOUNDS;
  let axis = 'z';
  let fixed = x;
  let start = bounds.z0;
  let span = bounds.z1 - bounds.z0;
  let segments = RIM_Z_STEPS;
  if (Math.abs(z - bounds.z0) <= 1e-7) {
    axis = 'x'; fixed = z;
    start = bounds.x0; span = bounds.x1 - bounds.x0;
    segments = RIM_X_STEPS;
  } else if (Math.abs(x - bounds.x0) > 1e-7 && Math.abs(x - bounds.x1) > 1e-7) {
    throw new RangeError('Fernlandschaft ist nicht am Kartenrand verankert.');
  }
  const t = clamp(((axis === 'x' ? x : z) - start) / span * segments,
    0, segments);
  const i0 = Math.min(segments - 1, Math.floor(t));
  const frac = t - i0;
  const a = start + (span / segments) * i0;
  const b = start + (span / segments) * (i0 + 1);
  const va = axis === 'x' ? sampleAt(a, fixed) : sampleAt(fixed, a);
  const vb = axis === 'x' ? sampleAt(b, fixed) : sampleAt(fixed, b);
  if (Array.isArray(va) && Array.isArray(vb)) {
    return va.map((value, index) => value * (1 - frac) + vb[index] * frac);
  }
  return va * (1 - frac) + vb * frac;
}

/**
 * A sequence of distinct forested ridges, not V31's uniform smooth hill.
 * Close to the cliff, angular rock detail survives. Farther away only broad
 * slopes and strongly simplified summit silhouettes remain.
 */
export function distantHeightAt(x, z, distance, seamHeight, seamSlope = 0) {
  if (![x, z, distance, seamHeight, seamSlope].every(Number.isFinite)
    || distance < 0) {
    throw new RangeError('Ungültiges Ferngebirgsprofil.');
  }
  if (distance === 0) return seamHeight;

  // A sequence of broad, overlapping ridges instead of a plateau after one
  // seam band. Their heights are related to the middle-field mountain crest.
  const broad = 71 + 17 * Math.sin(x / 143 + z / 229)
    + 11 * Math.sin(z / 114 - x / 177);
  const firstRidge = 21 * Math.max(0, Math.sin(distance / 90
    + 0.58 * Math.sin((x - z) / 193))) ** 2;
  const secondRidge = 19 * Math.max(0, Math.sin((distance - 200) / 148
    + 0.44 * Math.cos((x + z) / 169))) ** 2;
  const crags = (3.8 * Math.sin(x * 0.073 + z * 0.033)
    * Math.sin(z * 0.067 - x * 0.022))
    * (1 - smooth((distance - 45) / 275));
  const ridge = broad + firstRidge + secondRidge + crags;

  // Continuous coastal apron: inland shoulders descend slowly to an undersea
  // bottom. The first V31-V32 panorama dissolved into water in ~43 m, making
  // the land/water junction appear as an abrupt cut in angled camera views.
  const inland = coastlineZAt(x) - z;
  const landFraction = smooth((inland + 28) / 103);
  const seabed = SEA_BED_Y - 0.006 * Math.max(0, -inland);
  const target = seabed + landFraction * (ridge - seabed);

  // Respect the *rendered* middle-field edge's outgoing tangent. A seam that
  // only matched the first height row still left a visible slope discontinuity.
  const slope = clamp(seamSlope, -0.45, 0.45);
  const tangent = seamHeight + slope * distance
    * (1 - smooth(distance / 115));
  return tangent * (1 - smooth(distance / 166))
    + target * smooth(distance / 166);
}

function srgbHex(hex) {
  return [16, 8, 0].map((shift) => {
    const c = ((hex >>> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

function hash(ix, iz) {
  let v = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967295;
}

function noise(x, z, spacing) {
  const fx = x / spacing; const fz = z / spacing;
  const ix = Math.floor(fx); const iz = Math.floor(fz);
  const a = smooth(fx - ix); const b = smooth(fz - iz);
  const lo = hash(ix, iz) * (1 - a) + hash(ix + 1, iz) * a;
  const hi = hash(ix, iz + 1) * (1 - a) + hash(ix + 1, iz + 1) * a;
  return lo * (1 - b) + hi * b;
}

/** Same exact Sakura linear-RGB pigment function as the middle-field mesh. */
export function cliffEdgeColorAt(x, z) {
  return cliffPigmentAt(x, z);
}

const ROCK = srgbHex(0x777b7e);
const BRACKEN = srgbHex(0xc6bf86);
const MEADOW = srgbHex(0x9fbc90);
const DEEP_GREEN = srgbHex(0x7a9c78);
const EARTH = srgbHex(0xbdb2a2);
const HAZE = srgbHex(0xc1d0d4);

/**
 * Linear RGB like Sakura's Three.Color vertex attributes. V31 accidentally
 * used 0.47,0.49,0.51 as *linear* values at the seam, making the new mountain
 * dramatically lighter than the V30 stone (roughly 0.18,0.20,0.21 linear).
 * Stone now matches at the join and transitions into Sakura hill-palette
 * patches across 25–130 m. Farther colors are lifted gently by mist/fog.
 */
export function distantColorAt(x, z, distance, height = 65, seamColor = null) {
  if (![x, z, distance, height].every(Number.isFinite) || distance < 0) {
    throw new RangeError('Ungültiger Ferngebirgspixel.');
  }
  if (distance === 0) return seamColor ?? cliffEdgeColorAt(x, z);
  const mixed = noise(x + 81, z - 35, 69) * 0.75
    + noise(x - 120, z + 70, 32) * 0.25;
  const patches = mixed < 0.30 ? DEEP_GREEN
    : mixed < 0.50 ? MEADOW
      : mixed < 0.68 ? BRACKEN : EARTH;
  // Rock reappears on exposed peaks without imposing a sharp colour stripe
  // exactly at the middle/far boundary.  Large patches follow the terrain.
  const summit = smooth((height - 92) / 45)
    * smooth((distance - 70) / 190) * 0.48;
  const vegetation = patches.map((component, i) =>
    component * (1 - summit) + ROCK[i] * summit);
  const edge = seamColor ?? cliffEdgeColorAt(x, z);
  const transitionNoise = 0.83 + 0.34 * noise(x + 57, z - 61, 130);
  const forestWeight = smooth((distance - 12) / 245) * transitionNoise;
  const coastalLand = smooth((coastlineZAt(x) - z + 26) / 103);
  const seaRock = srgbHex(0x858e90);
  const coastalWetness = (1 - coastalLand) * smooth(distance / 110);
  const seaside = edge.map((component, i) => component * (1 - coastalWetness)
    + seaRock[i] * coastalWetness);
  const fog = 0.53 * smooth((distance - 275) / 530);
  return seaside.map((component, i) => clamp(
    (component * (1 - forestWeight) + vegetation[i] * forestWeight)
      * (1 - fog) + HAZE[i] * fog, 0, 1));
}

/** One continuous, water-capped U-shaped terrain sheet with smooth corners. */
export function distantTerrainData(seamHeightAt) {
  if (typeof seamHeightAt !== 'function') {
    throw new TypeError('The distant terrain requires a seam-height provider.');
  }
  const rim = distantRimStations();
  const positions = [];
  const colors = [];
  const indices = [];
  const bandCount = FAR_LAND_BANDS.length;
  for (let j = 0; j < rim.length; j++) {
    const station = rim[j];
    const seamHeight = sampleCliffRimEdgeAt(station.x, station.z, seamHeightAt);
    const seamColor = sampleCliffRimEdgeAt(station.x, station.z, cliffEdgeColorAt);
    // The tangent is the height difference across the visible middle-field
    // edge, sampled on the inside of the existing terrain boundary.
    const inwardHeight = seamHeightAt(
      station.x - station.normalX * SEAM_GRADIENT_SAMPLE,
      station.z - station.normalZ * SEAM_GRADIENT_SAMPLE);
    const seamSlope = (seamHeight - inwardHeight) / SEAM_GRADIENT_SAMPLE;
    if (!Number.isFinite(seamHeight)) {
      throw new RangeError('Missing far-landscape seam height.');
    }
    for (const distance of FAR_LAND_BANDS) {
      const x = station.x + station.normalX * distance;
      const z = station.z + station.normalZ * distance;
      const y = distantHeightAt(x, z, distance, seamHeight, seamSlope);
      positions.push(x, y, z);
      colors.push(...distantColorAt(x, z, distance, y, seamColor));
    }
    if (j === 0) continue;
    for (let k = 0; k < bandCount - 1; k++) {
      const a = (j - 1) * bandCount + k;
      const b = j * bandCount + k;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return { positions, colors, indices, stations: rim.length, bands: bandCount,
    seaLevel: SEA_LEVEL };
}
