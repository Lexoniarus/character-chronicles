/**
 * V34 – cliff-aware planting, shared by trees, shrubs, rocks, grass and moss.
 * The old V27 replanting forced individual trees up 15–50 m of near-vertical
 * rock, creating the conspicuous crowded lake slope and swallowed crowns.
 * Keep a sound original position; move only plants colliding with a new rock
 * face or losing their supporting terrain, never discard a planting record.
 */
import { coastlineZAt } from './coastline.js';
import {
  mountainFootAt, mountainRiseAt, rearCliffFootAt,
  mountainBandDepthAt, ROCK_RIM_WIDTH,
} from './tunnelMountains.js';

const PLANTS = Object.freeze({
  sakura: { maxGrade: 0.65, radius: 4.5, rise: 2.8 },
  grove: { maxGrade: 0.62, radius: 4.4, rise: 2.8 },
  cedar: { maxGrade: 0.66, radius: 2.7, rise: 2.8 },
  cliffCedar: { maxGrade: 0.66, radius: 2.4, rise: 56 },
  bamboo: { maxGrade: 0.72, radius: 2.4, rise: 2.8 },
  shrub: { maxGrade: 1.05, radius: 1.25, rise: 48 },
  grass: { maxGrade: 1.30, radius: 0.55, rise: 55 },
  rock: { maxGrade: 1.80, radius: 0.95, rise: 65 },
  moss: { maxGrade: 0.42, radius: 1.15, rise: 40 },
  petals: { maxGrade: 0.60, radius: 0.7, rise: 18 },
});

/** Deterministic even for sparse/negative legacy seeds. */
function distribution(seed) {
  let n = (Math.floor(Number(seed) || 0) ^ 0x45d9f3b) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Signed toe distance: positive inside a cliff, negative in the old hills. */
export function cliffProximityAt(x, z) {
  if (![x, z].every(Number.isFinite)) throw new RangeError('Invalid cliff coordinate.');
  return Math.max(mountainFootAt('west', z) - x,
    x - mountainFootAt('east', z), rearCliffFootAt(x) - z);
}

export function terrainGradeAt(x, z, heightAt, radius = 1.8) {
  if (![x, z, radius].every(Number.isFinite) || radius <= 0
    || typeof heightAt !== 'function') throw new TypeError('Invalid terrain-grade query.');
  const dx = (heightAt(x + radius, z) - heightAt(x - radius, z)) / (2 * radius);
  const dz = (heightAt(x, z + radius) - heightAt(x, z - radius)) / (2 * radius);
  return Math.hypot(dx, dz);
}

/** A crown must clear *all sides*, not merely find a stable trunk origin. */
function stableFootprint(x, z, kind, heightAt) {
  const plant = PLANTS[kind];
  const radius = plant.radius;
  const y = heightAt(x, z);
  if (!Number.isFinite(y) || terrainGradeAt(x, z, heightAt) > plant.maxGrade) return false;
  const maxDifference = kind === 'rock' ? 2.9 : kind === 'grass' ? 0.85
    : kind === 'shrub' ? 1.75 : kind === 'moss' ? 0.35
      : kind === 'petals' ? 0.45 : 2.5;
  for (const angle of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
    const neighborY = heightAt(x + Math.cos(angle) * radius,
      z + Math.sin(angle) * radius);
    if (!Number.isFinite(neighborY) || Math.abs(neighborY - y) > maxDifference) {
      return false;
    }
  }
  return true;
}

export function viableCliffPlantAt(x, z, kind, heightAt) {
  const plant = PLANTS[kind];
  if (!plant || typeof heightAt !== 'function') throw new TypeError('Invalid cliff plant type.');
  const distance = cliffProximityAt(x, z);
  const rise = mountainRiseAt(x, z);
  // Keep plants inside the real world terrain: the outside of the closed rock
  // sheet is a vertical wall with no supporting land surface.
  if (x < -182 || x > 293 || z < -235 || z > 174) return false;
  if (z >= coastlineZAt(x) - 6) return false;
  if (mountainBandDepthAt(x, z) > ROCK_RIM_WIDTH - plant.radius - 4) return false;
  if (rise > plant.rise) return false;
  // Crowns cannot intersect the rising wall immediately behind the root.
  if (plant.radius > 2 && distance > -(plant.radius + 1) && rise < 1) return false;
  return stableFootprint(x, z, kind, heightAt);
}

/** Reposition a problem planting in a deterministic nearby fan. */
export function seatCliffPlant(spot, kind, heightAt) {
  if (!spot || !Number.isFinite(spot.x) || !Number.isFinite(spot.z)
    || typeof heightAt !== 'function' || !PLANTS[kind]) {
    throw new TypeError('Invalid cliff plant.');
  }
  const rise = mountainRiseAt(spot.x, spot.z);
  const distance = cliffProximityAt(spot.x, spot.z);
  const radius = PLANTS[kind].radius;
  // Unaffected town and walkable-hill plants keep their exact authored XYZ.
  // Only the outer narrow fringe needs a new height or crown clearance.
  if (rise < 0.03 && distance < -radius - 1.2) return spot;
  if (viableCliffPlantAt(spot.x, spot.z, kind, heightAt)) {
    return { ...spot, y: heightAt(spot.x, spot.z), cliffPlanted: true };
  }

  const score = distribution(spot.seed);
  const angle = 2 * Math.PI * score;
  let best = null;
  const rings = [3, 6, 10, 15, 22, 30, 41, 55, 72, 92];
  for (const r of rings) {
    const candidates = [];
    for (let i = 0; i < 16; i++) {
      const theta = angle + i * 2 * Math.PI / 16;
      const x = spot.x + Math.cos(theta) * r;
      const z = spot.z + Math.sin(theta) * r;
      if (!viableCliffPlantAt(x, z, kind, heightAt)) continue;
      const rock = mountainRiseAt(x, z);
      const grade = terrainGradeAt(x, z, heightAt);
      // Tall trees prefer the playable forest, shrubs/grass/stone may occupy
      // the stable terrace. Add a stable jitter to avoid regular rings.
      const prefer = radius > 2 ? rock * 0.6 : Math.abs(rock - 9) * 0.08;
      const quality = grade * 2 + prefer + 0.6 * distribution((spot.seed ?? 0) + i * 31);
      candidates.push({ x, z, quality });
    }
    if (candidates.length) {
      candidates.sort((a, b) => a.quality - b.quality);
      best = candidates[0];
      break;
    }
  }
  if (!best) {
    // Do not drop an existing plant. Keep its site grounded rather than
    // allowing the old vertical-offset bug to leave a floating asset.
    return { ...spot, y: heightAt(spot.x, spot.z), cliffPlanted: true };
  }
  return { ...spot, x: best.x, z: best.z,
    y: heightAt(best.x, best.z), cliffPlanted: true };
}
