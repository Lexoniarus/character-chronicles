import * as THREE from 'three';
import { makeStrip } from './street.js';
import { groundMats, lane, pad } from './ground.js';
import { CITY_NETWORK_LINKS, validateCityRoute } from './cityNetworkPlan.js';

/**
 * Non-rendered platforms follow each ramp in a few-centimetre rise increment.
 * They must not be emitted as solid visible steps, which would create seams.
 * The actual surface is a single swept, closed, slightly raised ribbon.
 */
export function gradedFootway(ctx, link, material) {
  const a = link.from, b = link.to;
  const n = Math.max(10, Math.ceil((b - a) / 0.24));
  const at = link.at;
  const half = link.width / 2;
  // Read the old terrain BEFORE registering our own new platforms.
  const y0 = ctx.groundAt(at, a) + 0.018;
  const y1 = ctx.groundAt(at, b) + 0.018;
  const geometry = makeStrip({
    z0: a, z1: b, step: 0.24,
    a: (z) => ({ x: at - half, y: y0 + (y1 - y0) * (z - a) / (b - a) }),
    b: (z) => ({ x: at + half, y: y0 + (y1 - y0) * (z - a) / (b - a) }),
  });
  for (let i = 0; i < n; i++) {
    const z0 = a + (b - a) * i / n;
    const z1 = a + (b - a) * (i + 1) / n;
    const y1step = y0 + (y1 - y0) * (i + 1) / n;
    ctx.platform({ x0: at - half, x1: at + half, z0: z0 - 0.015,
      z1: z1 + 0.015, top: y1step });
  }
  const surface = new THREE.Mesh(geometry, material);
  surface.receiveShadow = true;
  surface.name = `V36 · ${link.id}`;
  ctx.add(surface);
  return surface;
}

/**
 * Build only legal joins. A missing link is reported as skipped rather than
 * painting a fake road through a building. The render surface and route audit
 * use the same ordered specification to prevent metadata/geometry drift.
 */
export function buildCityNetwork(ctx) {
  const mats = groundMats();
  const report = [];
  for (const link of CITY_NETWORK_LINKS) {
    const block = validateCityRoute(link, ctx.colliders);
    if (block) {
      report.push({ id: link.id, status: 'skipped', reason: block });
      continue;
    }
    if (link.kind === 'foot' && link.axis === 'z') {
      gradedFootway(ctx, link, mats.concreteMid);
    } else if (link.kind === 'foot') {
      // At constant grade the footway is a single connected concrete slab.
      // Its top is aligned with adjacent graded paths, not with a kerb.
      pad(ctx, { x: (link.from + link.to) / 2, z: link.at,
        w: link.to - link.from, d: link.width, y: link.baseY,
        h: 0.032, mat: mats.concreteMid, platform: true,
        name: `V36 · ${link.id}` });
    } else {
      // The road and parking mouths share the same pavement/height at joins.
      lane(ctx, { axis: link.axis, at: link.at, from: link.from, to: link.to,
        w: link.width, rise: 0.05, y: link.baseY,
        mat: link.kind === 'road' ? mats.asphaltWorn : mats.asphalt,
        kerb: false, platform: true, name: `V36 · ${link.id}` });
    }
    report.push({ id: link.id, status: 'connected' });
  }
  ctx.root.userData.cityNetwork = report;
  return report;
}
