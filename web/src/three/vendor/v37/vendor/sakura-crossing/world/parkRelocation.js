/** Shift an authored public-space parcel, including its decorated meshes,
 * collision boxes, traversable paving and all plant spawn definitions.
 * Keeping everything under the same transform prevents orphaned benches,
 * railings and vegetation when streets are replanned. */
export const V37_PARK_SHIFT = Object.freeze({ x: 34, z: 7.6 });

export function buildRelocatedPark(ctx, buildPark, ...args) {
  if (!ctx.flatWorld) return buildPark(ctx, ...args);
  const { x: dx, z: dz } = V37_PARK_SHIFT;
  const [,, , , sakura, grove, shrubs, petals] = args;
  const counts = [sakura, grove, shrubs, petals].map(items => items.length);
  const shifted = {
    ...ctx,
    add(obj) {
      obj.position.x += dx;
      obj.position.z += dz;
      return ctx.add(obj);
    },
    collide(x0, z0, x1, z1, top, bottom) {
      return ctx.collide(x0 + dx, z0 + dz, x1 + dx, z1 + dz, top, bottom);
    },
    platform(rect) {
      return ctx.platform({ ...rect, x0: rect.x0 + dx, x1: rect.x1 + dx,
        z0: rect.z0 + dz, z1: rect.z1 + dz });
    },
    groundAt(x, z) { return ctx.groundAt(x + dx, z + dz); },
  };
  const result = buildPark(shifted, ...args);
  [sakura, grove, shrubs, petals].forEach((items, group) => {
    for (let i = counts[group]; i < items.length; i++) {
      items[i].x += dx;
      items[i].z += dz;
    }
  });
  return result;
}
