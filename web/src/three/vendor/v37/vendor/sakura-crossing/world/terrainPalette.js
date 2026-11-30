/**
 * V29 town terrain pigments: the same broad meadow, bracken, shady grass and
 * earth hues used by Sakura's hill facets, assigned in *coherent patches*.
 *
 * The V28 continuous sine gradient barely changed the beige city floor and
 * looked nothing like the distinct cover mosaics on the walkable hills.
 * Here two scales of seeded value noise produce rounded 10-30 m regions;
 * quantisation paints a shared tone across many neighbouring triangles.
 * No textures, downloads, random runtime state or hard-coded individual lots.
 */
const PATCH_PALETTE = Object.freeze([
  0xb4c98e, // grass in sunlight
  0x9fbc90, // mid-green hill turf
  0x7a9c78, // damp, darker grasses
  0xc6bf86, // ochre bracken
  0xbdb2a2, // beige-brown exposed earth
  0x978e79, // darker loamy soil
]);

function hash2(ix, iz) {
  let value = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t) { return t * t * (3 - 2 * t); }

function valueNoise(x, z, spacing) {
  const u = x / spacing; const v = z / spacing;
  const ix = Math.floor(u); const iz = Math.floor(v);
  const a = smoothstep(u - ix); const b = smoothstep(v - iz);
  const lo = hash2(ix, iz) * (1 - a) + hash2(ix + 1, iz) * a;
  const hi = hash2(ix, iz + 1) * (1 - a) + hash2(ix + 1, iz + 1) * a;
  return lo * (1 - b) + hi * b;
}

/** Fixed cover band, stable under a rebuild and shared by town and outskirts. */
export function terrainPatchAt(x, z) {
  if (![x, z].every(Number.isFinite)) throw new RangeError('Invalid terrain patch point.');
  const cover = valueNoise(x + 144.7, z - 51.2, 27) * 0.74
    + valueNoise(x - 81.6, z + 13.4, 10) * 0.26;
  const soil = valueNoise(x - 301.6, z + 191.2, 23);
  if (soil > 0.66 && cover < 0.70) return soil > 0.82 ? 5 : 4;
  if (cover < 0.30) return 2;
  if (cover < 0.49) return 1;
  if (cover < 0.68) return 0;
  return 3;
}

/** Linear RGB for Three.js vertex colours (the hills use sRGB PAL hex). */
export function terrainPigmentAt(x, z) {
  const hex = PATCH_PALETTE[terrainPatchAt(x, z)];
  const linear = (v) => v <= 0.04045 ? v / 12.92
    : ((v + 0.055) / 1.055) ** 2.4;
  return [16, 8, 0].map((shift) => linear(((hex >>> shift) & 255) / 255));
}
