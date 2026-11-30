import * as THREE from 'three';
import { centerX } from '../../src/three/vendor/v37/vendor/sakura-crossing/world/street.js';

/** Flood-fill actual paved surfaces with a 56 cm body and 26 cm maximum step.
 * High roofs/overbridge decks cannot masquerade as paving at ground level. */
export function cityConnectivity(world, targets) {
  const rects = [...world.platforms];
  for (const o of world.root.children)
    if (
      /road|walk|lane|foot|mouth|junction|path|bridge|court|apron|spur|crossing|station/i.test(
        o.name,
      )
    ) {
      const b = new THREE.Box3().setFromObject(o);
      if (b.max.y - b.min.y < 0.6)
        rects.push({
          x0: b.min.x,
          x1: b.max.x,
          z0: b.min.z,
          z1: b.max.z,
          top: b.max.y,
        });
    }
  const radius = 0.28,
    step = 0.35,
    x0 = -80,
    z0 = -118,
    cols = Math.ceil(180 / step),
    rows = Math.ceil(282 / step);
  const bins = (items, pad = 0) => {
    const m = new Map();
    for (const r of items)
      for (let x = Math.floor(r.x0 - pad); x <= Math.floor(r.x1 + pad); x++)
        for (let z = Math.floor(r.z0 - pad); z <= Math.floor(r.z1 + pad); z++) {
          const k = x + ',' + z;
          if (!m.has(k)) m.set(k, []);
          m.get(k).push(r);
        }
    return m;
  };
  const objects = bins(world.colliders, radius),
    paving = bins(rects);
  const heights = new Float32Array(cols * rows);
  heights.fill(NaN);
  function height(i) {
    if (!Number.isNaN(heights[i])) return heights[i];
    const x = x0 + (i % cols) * step,
      z = z0 + Math.floor(i / cols) * step;
    if (!world.canWalkAt(x, z)) return (heights[i] = -999);
    const h = world.heightAt(x, z, 1.5);
    const paved =
      (z >= -66 && z <= 52 && Math.abs(x - centerX(z)) <= 4.92) ||
      (paving.get(Math.floor(x) + ',' + Math.floor(z)) ?? []).some(
        (r) =>
          x > r.x0 &&
          x < r.x1 &&
          z > r.z0 &&
          z < r.z1 &&
          (!r.contains || r.contains(x, z)) &&
          Math.abs((r.topAt ? r.topAt(x, z) : r.top) - h) < 0.08,
      );
    if (!paved) return (heights[i] = -999);
    const blocked = (objects.get(Math.floor(x) + ',' + Math.floor(z)) ?? []).some(
      (c) =>
        x > c.x0 - radius &&
        x < c.x1 + radius &&
        z > c.z0 - radius &&
        z < c.z1 + radius &&
        c.top > h + 0.24 &&
        (c.bottom === undefined || c.bottom < h + 1.14),
    );
    return (heights[i] = blocked ? -999 : h);
  }
  const nearest = (x, z) => {
    let found = -1,
      best = 1e9;
    for (let a = -3; a <= 3; a++)
      for (let b = -3; b <= 3; b++) {
        const ix = Math.round((x - x0) / step) + a,
          iz = Math.round((z - z0) / step) + b,
          i = iz * cols + ix;
        if (ix < 0 || ix >= cols || iz < 0 || iz >= rows || height(i) < -900) continue;
        const d = Math.hypot(x0 + ix * step - x, z0 + iz * step - z);
        if (d < best) {
          found = i;
          best = d;
        }
      }
    return { index: found, distance: best };
  };
  const start = nearest(-37, -8.4),
    queue = [start.index],
    visited = new Set(queue);
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head],
      y = height(i),
      ix = i % cols,
      iz = Math.floor(i / cols);
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = ix + dx,
        nz = iz + dz,
        j = nz * cols + nx;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows || visited.has(j)) continue;
      const h = height(j);
      if (h > -900 && Math.abs(h - y) < 0.26) {
        visited.add(j);
        queue.push(j);
      }
    }
  }
  return {
    visited: visited.size,
    targets: targets.map(([id, x, z]) => {
      const t = nearest(x, z);
      return { id, distance: t.distance, connected: visited.has(t.index) };
    }),
  };
}
