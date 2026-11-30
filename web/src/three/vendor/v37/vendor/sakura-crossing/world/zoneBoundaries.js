/**
 * V31: shared, immutable dimensions of Sakura's flat projection.  These are
 * gameplay/world measurements, not positions of the visual far backdrop.
 * Keep them independent of Three.js so movement and topology can be tested
 * without starting a renderer.
 */
export const FLAT_TERRAIN_BOUNDS = Object.freeze({
  x0: -160, x1: 160, z0: -180, z1: 140,
});

export const FLAT_WORLD_BOUNDS = Object.freeze({
  x0: -185, x1: 296, z0: -238, z1: 220,
});

export const FLAT_PLAYABLE_BOUNDS = Object.freeze({
  x0: -184, x1: 295, z0: -184, z1: 176,
});
