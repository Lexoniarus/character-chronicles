import { ACCESS_LINKS, validateAccessRoute } from './roadAccessPlan.js';
import { lane, groundMats } from './ground.js';
import { groundY } from './street.js';

/**
 * Only build links whose full corridor is clear of existing colliders.
 * Registration is metadata on the world so unsolved gaps are not misreported
 * as connected. All these surfaces remain walkable along the original terrain.
 */
export function buildAccessLinks(ctx) {
  const report = [];
  const mats = groundMats();
  for (const link of ACCESS_LINKS) {
    const blocked = validateAccessRoute(link, ctx.colliders);
    if (blocked) {
      report.push({ id: link.id, status: 'skipped', reason: blocked });
      continue;
    }
    // X-lanes sit at fixed z. Z-lanes derive their own varying groundY(z),
    // but a midpoint sample still documents their grade explicitly.
    const laneZ = link.axis === 'x' ? link.at : (link.from + link.to) / 2;
    lane(ctx, {
      axis: link.axis, at: link.at, from: link.from, to: link.to,
      w: link.width, y: groundY(laneZ), rise: 0.07,
      kerb: false, platform: true, mat: mats.concreteMid, name: link.name,
    });
    report.push({ id: link.id, status: 'connected' });
  }
  ctx.root.userData.streetAccess = report;
  return report;
}
