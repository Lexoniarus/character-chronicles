import { CITY_PARCELS } from './cityLayoutPlan.js';

/** Build a complete parcel in its authored frame, translating every emitted
 * surface, prop, collider and deferred plant together. No coordinate scavenging.
 */
export function buildCityParcel(ctx, id, plants, build) {
  if (!ctx.flatWorld) return build(ctx);
  const plan = CITY_PARCELS[id];
  const dx = plan.to[0] - plan.from[0],
    dz = plan.to[1] - plan.from[1];
  const counts = plants.map((p) => p.length);
  const parcel = { id, x: plan.to[0], z: plan.to[1], objects: 0, colliders: 0 };
  const shifted = {
    ...ctx,
    add(object) {
      object.position.x += dx;
      object.position.z += dz;
      if (object.userData.cityLane) {
        const p = object.userData.cityLane;
        p.at += p.axis === 'z' ? dx : dz;
        p.from += p.axis === 'z' ? dz : dx;
        p.to += p.axis === 'z' ? dz : dx;
      }
      if (object.userData.cityPad) {
        object.userData.cityPad.x += dx;
        object.userData.cityPad.z += dz;
      }
      object.userData.cityParcel = id;
      parcel.objects++;
      return ctx.add(object);
    },
    collide(x0, z0, x1, z1, top, bottom) {
      ctx.collide(x0 + dx, z0 + dz, x1 + dx, z1 + dz, top, bottom);
      ctx.colliders.at(-1).cityParcel = id;
      parcel.colliders++;
    },
    platform(p) {
      ctx.platform({
        ...p,
        x0: p.x0 + dx,
        x1: p.x1 + dx,
        z0: p.z0 + dz,
        z1: p.z1 + dz,
        ...(p.topAt ? { topAt: (x, z) => p.topAt(x - dx, z - dz) } : {}),
        ...(p.contains ? { contains: (x, z) => p.contains(x - dx, z - dz) } : {}),
        cityParcel: id,
      });
    },
    cut(p) {
      ctx.cut({
        ...p,
        x0: p.x0 + dx,
        x1: p.x1 + dx,
        z0: p.z0 + dz,
        z1: p.z1 + dz,
        ...(p.contains ? { contains: (x, z) => p.contains(x - dx, z - dz) } : {}),
      });
    },
    groundAt(x, z) {
      return ctx.groundAt(x + dx, z + dz);
    },
  };
  const result = build(shifted);
  plants.forEach((p, group) => {
    for (let i = counts[group]; i < p.length; i++) {
      p[i].x += dx;
      p[i].z += dz;
      p[i].cityParcel = id;
    }
  });
  (ctx.root.userData.cityParcels ??= []).push(parcel);
  return result;
}
