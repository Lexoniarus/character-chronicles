import { terrainPigmentAt } from './terrainPalette.js';
import { coastalSandWeight } from './coastline.js';
import { mountainRiseAt } from './tunnelMountains.js';

/**
 * V33: The middle-field cliff keeps Sakura's meadow/earth pigments in its toe.
 * Rock grows through that same palette over a broad, irregular slope instead
 * of snapping from green to uniform slate as soon as the hill is steep.
 * Shared by the visible near/middle terrain and the far-field seam sampler.
 * Returned components are linear RGB for Three.js vertex colours.
 */
function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

function smooth(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function linearRgb(hex) {
  return [16, 8, 0].map((shift) => {
    const c = ((hex >>> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

function mixColor(a, b, weight) {
  return a.map((c, i) => c + (b[i] - c) * weight);
}

const ROCK = linearRgb(0x777b7e);
const WARM_ROCK = linearRgb(0x96948a);
const ALPINE = linearRgb(0x9a9ea3);
const SAND = linearRgb(0xedd3a5);

export function cliffPigmentAt(x, z) {
  if (![x, z].every(Number.isFinite)) {
    throw new RangeError('Ungültige Koordinate für Felsfarben.');
  }
  const rise = mountainRiseAt(x, z);
  const sand = coastalSandWeight(x, z);
  let pigment = terrainPigmentAt(x, z);
  pigment = mixColor(pigment, SAND, sand * 0.96);

  // Keep earth and green at the foot but expose unmistakable grey cliffstone
  // beyond it.  The earth/rock transition varies over multi-metre patches.
  const patch = 0.5 + 0.5 * Math.sin(x / 21 + z / 39)
    * Math.sin(z / 27 - x / 35);
  const rocky = smooth((rise - 1.1 - patch * 3.5) / 27)
    * (0.91 + 0.075 * patch);
  const rockTint = mixColor(ROCK, WARM_ROCK, 0.12 + 0.26 * patch);
  pigment = mixColor(pigment, rockTint, rocky);
  pigment = mixColor(pigment, ALPINE, smooth((rise - 43) / 34) * 0.13);
  const facets = 0.955 + 0.034 * Math.sin((x - z) * 0.18) ** 2;
  return pigment.map((component) => clamp(component * (rise > 5 ? facets : 1)));
}
