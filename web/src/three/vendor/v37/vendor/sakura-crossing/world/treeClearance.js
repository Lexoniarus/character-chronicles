/**
 * Sakura Crossing's trees are combined into large batched meshes. Once baked,
 * a single clipping tree cannot be removed without rebuilding that entire batch.
 * Filter planting points first, against full-height building-sized footprints.
 *
 * The original tree generators, colors, seeds and surviving coordinates are
 * unchanged; the geometry test can inspect the suppressed planting records.
 */

/** @param {Array<{x0:number,x1:number,z0:number,z1:number,top:number,bottom?:number}>} colliders */
export function buildingClearanceVolumes(colliders) {
  return colliders.filter((c) => {
    const width = c.x1 - c.x0;
    const depth = c.z1 - c.z0;
    // Short fences, street props and pavement slabs are not house envelopes.
    return width >= 3.4 && depth >= 3.4 && Number.isFinite(c.top) && c.top >= 2.45;
  });
}

const CROWN = Object.freeze({
  sakura: { radius: 3.7, bottom: 1.3, top: 7.5 },
  grove: { radius: 3.9, bottom: 1.25, top: 8.2 },
  cedar: { radius: 2.25, bottom: 2.4, top: 14.2 },
  bamboo: { radius: 1.1, bottom: 1.3, top: 6.7 },
});

/** @param {{x:number,z:number,y?:number,scale?:number,spread?:number}} spot */
export function treeClipsBuilding(spot, type, buildings) {
  const species = CROWN[type];
  if (!species) throw new RangeError(`Unknown tree type: ${type}`);
  const scale = spot.scale ?? 1;
  const spread = spot.spread ?? (type === 'bamboo' ? 1.2 : 1);
  const radius = type === 'bamboo'
    ? species.radius * scale + spread : species.radius * scale * Math.max(1, spread);
  const radiusSquared = radius * radius;
  const y = spot.y ?? 0;
  const crownMin = y + species.bottom * scale;
  const crownMax = y + species.top * scale;
  return buildings.some((building) => {
    if (building.top <= crownMin ||
      (building.bottom !== undefined && building.bottom >= crownMax)) return false;
    const dx = Math.max(building.x0 - spot.x, 0, spot.x - building.x1);
    const dz = Math.max(building.z0 - spot.z, 0, spot.z - building.z1);
    return dx * dx + dz * dz < radiusSquared;
  });
}

/** Return stable lists and diagnostics without moving any trees. */
export function clearClippingTrees(spots, type, buildings) {
  const kept = [];
  const removed = [];
  for (const spot of spots) {
    if (treeClipsBuilding(spot, type, buildings)) removed.push(spot);
    else kept.push(spot);
  }
  return { kept, removed };
}
