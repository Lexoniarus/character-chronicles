import * as THREE from 'three';
import { centerX, ROAD_HALF, WALK_W } from './street.js';
import { HOME_SIDE_SLOTS } from './cityLayoutPlan.js';
import { groundMats } from './ground.js';

/** Preserve fittings while reserving the actual seeded door's 1.5 m approach.
 * Check full bounds against peer fittings; report failure instead of dropping
 * functional objects or moving them onto the public sidewalk. */
export function clearHomeEntrance(ctx, house, objects) {
  const e = house.entrance;
  if (!ctx.flatWorld || !e) return;
  const bounds = (o) => {
    o.updateWorldMatrix(true, true);
    return new THREE.Box3().setFromObject(o);
  };
  const obstructs = (b) =>
    b.min.x < e.x1 &&
    b.max.x > e.x0 &&
    b.min.z < e.z1 &&
    b.max.z > e.z0 &&
    b.min.y < house.groundY + 1.9 &&
    b.max.y > house.groundY + 0.06;
  for (const object of objects) {
    const original = bounds(object);
    if (!obstructs(original)) continue;
    const initial = object.position.clone();
    const halfLength = (original.max.z - original.min.z) / 2,
      centre = (original.min.z + original.max.z) / 2;
    const candidates = [
      e.z0 - halfLength - 0.12,
      e.z1 + halfLength + 0.12,
      house.z - house.d / 2 + halfLength + 0.15,
      house.z + house.d / 2 - halfLength - 0.15,
    ];
    const slots = [];
    for (
      let target = house.z - house.d / 2 + halfLength + 0.1;
      target < house.z + house.d / 2 - halfLength - 0.1;
      target += 0.12
    )
      slots.push(target);
    slots.sort((a, b) => Math.abs(a - centre) - Math.abs(b - centre));
    candidates.push(...slots);
    let placed = false;
    for (const [target, shiftX] of candidates.flatMap((target) =>
      [0, 0.15, -0.15, 0.3, -0.3].map((dx) => [target, dx]),
    )) {
      object.position.copy(initial);
      object.position.z += target - centre;
      object.position.x += shiftX;
      object.position.y +=
        ctx.groundAt(object.position.x, object.position.z) -
        ctx.groundAt(initial.x, initial.z);
      const b = bounds(object);
      if (
        obstructs(b) ||
        b.min.z < house.z - house.d / 2 ||
        b.max.z > house.z + house.d / 2
      )
        continue;
      const outerEdge = centerX(object.position.z) + e.side * (ROAD_HALF + WALK_W);
      if (e.side < 0 ? b.max.x > outerEdge - 0.08 : b.min.x < outerEdge + 0.08)
        continue;
      if (e.side < 0 ? b.min.x < e.facadeX + 0.08 : b.max.x > e.facadeX - 0.08)
        continue;
      if (objects.some((peer) => peer !== object && b.intersectsBox(bounds(peer))))
        continue;
      placed = true;
      object.userData.cityEntranceRelocation = e.id;
      break;
    }
    if (!placed && HOME_SIDE_SLOTS[house.seed]) {
      const slot = HOME_SIDE_SLOTS[house.seed],
        material = groundMats().gravel;
      const floor = ctx.groundAt(slot.x, slot.z) + 0.04;
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(slot.w, 0.04, slot.d),
        material,
      );
      slab.position.set(slot.x, floor - 0.02, slot.z);
      slab.name = 'city-home-side-parking';
      ctx.add(slab);
      ctx.platform({
        x0: slot.x - slot.w / 2,
        x1: slot.x + slot.w / 2,
        z0: slot.z - slot.d / 2,
        z1: slot.z + slot.d / 2,
        top: floor,
      });
      object.position.set(slot.x, 0, slot.z);
      object.rotation.y += Math.PI / 2;
      object.position.y += floor - bounds(object).min.y;
      object.userData.cityEntranceRelocation = e.id;
      placed = true;
    }
    if (!placed) {
      object.position.copy(initial);
      (ctx.root.userData.cityDecorationConflicts ??= []).push({
        entrance: e.id,
        object: object.name || object.type,
        position: initial.toArray(),
        bounds: [original.min.toArray(), original.max.toArray()],
      });
    }
  }
}
