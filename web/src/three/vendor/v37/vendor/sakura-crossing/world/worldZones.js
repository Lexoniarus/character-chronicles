import { COAST, coastlineZAt, beachWidthAt } from './coastline.js';
import { mountainRiseAt, mountainWalkLimitsAt, rearWalkLimitAt } from './tunnelMountains.js';
import { FLAT_PLAYABLE_BOUNDS, FLAT_WORLD_BOUNDS } from './zoneBoundaries.js';

/**
 * V31: the accessible world is smaller than the rendered world.
 * Near: Sakura city, walkable wooded hills and the full dry beach, plus
 *       eight metres of optional shoreline wading.
 * Middle: unclimbable cliffs and deeper water, used as the world boundary.
 * Far: purely decorative, low-poly land behind the visible rock walls.
 * This is a world-space *classification*, not a restriction on camera motion.
 */
export const WORLD_ZONE = Object.freeze({
  NEAR: 'near', MIDDLE: 'middle', FAR: 'far',
});

export const ZONE_DESCRIPTIONS = Object.freeze({
  near: 'Begehbare Stadt, Waldwege, Hügelland, Strand und Uferwasser',
  middle: 'Nicht begehbare Steilklippen und tieferes Meer',
  far: 'Vereinfachte Fernlandschaft ohne Gameplay- oder Kollisionselemente',
});

function finite(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    throw new RangeError('Ungültige Kartenkoordinaten.');
  }
}

/** The existing shore is not moved by V31. The BEACH remains a walkable zone. */
export function walkableWaterLimitAt(x) {
  finite(x, 0);
  return coastlineZAt(x) + COAST.walkableWadingDepth;
}

/** Explicit no-simulation border independent from what the camera can see. */
export function worldZoneAt(x, z) {
  finite(x, z);
  const outer = FLAT_WORLD_BOUNDS;
  if (x < outer.x0 || x > outer.x1 || z < outer.z0 || z > outer.z1) {
    return WORLD_ZONE.FAR;
  }
  const bounds = FLAT_PLAYABLE_BOUNDS;
  if (x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1) {
    return WORLD_ZONE.MIDDLE;
  }
  if (z > walkableWaterLimitAt(x)) return WORLD_ZONE.MIDDLE;
  if (z < rearWalkLimitAt(x)) return WORLD_ZONE.MIDDLE;
  const limits = mountainWalkLimitsAt(z);
  if ((x < limits.west || x > limits.east) && mountainRiseAt(x, z) > 0.8) {
    return WORLD_ZONE.MIDDLE;
  }
  if (mountainRiseAt(x, z) > 1.5) return WORLD_ZONE.MIDDLE;
  return WORLD_ZONE.NEAR;
}

export function isWalkableWorldPoint(x, z) {
  return worldZoneAt(x, z) === WORLD_ZONE.NEAR;
}

/** A dry beach is always land: neither the sea nor a decorative hill. */
export function isDryBeach(x, z) {
  finite(x, z);
  const shore = coastlineZAt(x);
  return z >= shore - beachWidthAt(x) && z <= shore
    && isWalkableWorldPoint(x, z);
}
