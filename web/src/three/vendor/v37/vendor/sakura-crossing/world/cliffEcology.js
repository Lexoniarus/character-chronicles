/**
 * Sparse V34 middle-field ecology. Keep the original Sakura near-field planting
 * separate, and add a few existing-style trees, shrubs, grasses and stones to
 * stable rock benches. Procedural sites are deterministic and terrain-aware.
 * No new collider, walkable path or gameplay zone is created here.
 */
import { mountainFootAt, rearCliffFootAt, mountainRiseAt } from './tunnelMountains.js';
import { viableCliffPlantAt } from './cliffPlanting.js';

function hash(n) {
  let x = (Math.floor(n) ^ 0x6d2b79f5) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  return ((x ^ (x >>> 12)) >>> 0) / 4294967296;
}

function sites() {
  const result = [];
  // West and east wall, including the steep coastal headlands. The far-east
  // side is often beyond the fixed map width and will be naturally skipped.
  for (const side of ['west', 'east']) {
    for (let z = -157; z <= 61; z += 9) {
      for (const d of [13, 24, 34, 46]) {
        const x = mountainFootAt(side, z) + (side === 'west' ? -d : d);
        result.push({ x, z, seed: 23000 + (side === 'west' ? 0 : 8000)
          + Math.round(z + 180) * 11 + d, side, d });
      }
    }
  }
  for (let x = -142; x < 275; x += 9) {
    for (const d of [13, 24, 34, 46]) {
      const z = rearCliffFootAt(x) - d;
      result.push({ x, z, seed: 43000 + Math.round(x + 200) * 11 + d,
        side: 'rear', d });
    }
  }
  return result;
}

export function cliffEcologySpots(heightAt) {
  if (typeof heightAt !== 'function') {
    throw new TypeError('Cliff ecology requires a terrain-height provider.');
  }
  const out = { trees: [], shrubs: [], rocks: [], tufts: [] };
  const occupied = [];
  for (const point of sites()) {
    const { x, z, seed } = point;
    const rise = mountainRiseAt(x, z);
    if (rise < 8 || rise > 62) continue;
    const score = hash(seed);
    // Rare narrow cedars only on gently inclined mid-height rock benches.
    // Boulders dominate exposed ground; shrubs and grasses soften the shelves.
    const kind = score > 0.84 ? 'cliffCedar' : score > 0.68 ? 'shrub'
      : score > 0.30 ? 'grass' : 'rock';
    if (!viableCliffPlantAt(x, z, kind, heightAt)) continue;
    const spacing = kind === 'cliffCedar' ? 11 : kind === 'shrub' ? 4.2 : 2.4;
    if (occupied.some(p => Math.hypot(p.x - x, p.z - z)
      < Math.max(spacing, p.spacing))) continue;
    occupied.push({ x, z, spacing });
    const y = heightAt(x, z);
    const common = { x, z, y, seed, cliffPlanted: true };
    if (kind === 'cliffCedar') {
      out.trees.push({ ...common, scale: 0.66 + score * 0.22,
        collide: false });
    } else if (kind === 'shrub') {
      out.shrubs.push({ ...common, count: 2, spread: 0.36,
        r: 0.40 + score * 0.24 });
    } else if (kind === 'grass') {
      out.tufts.push({ ...common, n: 2, spread: 0.28,
        scale: 0.77 + 0.30 * score });
    } else {
      out.rocks.push({ ...common, n: 1, spread: 0.15,
        r: 0.55 + 0.55 * score });
    }
  }
  return out;
}
