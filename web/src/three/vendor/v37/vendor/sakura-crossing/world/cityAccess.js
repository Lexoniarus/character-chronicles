import * as THREE from 'three';

/** Metric entrance anchors emitted by the same builders as the doors. */
export function markCityHome(group, type, options, w, d) {
  const o = options;
  let doors = [],
    normal = [0, 1];
  if (type === 'house') {
    normal = { 'x-': [-1, 0], 'x+': [1, 0], 'z-': [0, -1], 'z+': [0, 1] }[
      o.face ?? 'x-'
    ];
    doors = [[group.userData.entrance.x, group.userData.entrance.z]];
  } else if (type === 'attic') doors = [[w / 2 - 1.15, d / 2]];
  else if (type === 'walkup') doors = [[-w / 2 - 0.8, d / 2 + 0.4]];
  else if (type === 'terrace')
    doors = Array.from({ length: o.units ?? 3 }, (_, i) => [
      -w / 2 + (o.unitW ?? 2.9) * i + 0.78,
      d / 2,
    ]);
  else if (type === 'nagaya')
    doors = Array.from({ length: o.units ?? 4 }, (_, i) => [
      -w / 2 + (o.unitW ?? 2.7) * i + 0.44 + Math.min(1.1, (o.unitW ?? 2.7) * 0.42) / 2,
      d / 2,
    ]);
  else doors = [[group.userData.doorAt, d / 2]];
  const steps =
    type === 'attic'
      ? { n: 3, run: 0.24, rise: 0.46 / 3, width: 1.55 }
      : type === 'garage'
        ? { n: 3, run: 0.68 / 3, rise: 0.14, width: 1.55 }
        : type === 'timber'
          ? { n: 3, run: 0.24, rise: 0.44 / 3, width: 1.9 }
          : type === 'terrace'
            ? { n: 2, run: 0.32, rise: 0.2, width: 1.24, shrink: 0.14 }
            : type === 'nagaya'
              ? {
                  n: 2,
                  run: 0.25,
                  rise: 0.16,
                  width: Math.min(1.1, (o.unitW ?? 2.7) * 0.42) + 0.26,
                }
              : type === 'house' && o.porch
                ? { n: 3, run: 0.68 / 3, rise: 0.14, width: 1.55 }
                : null;
  group.userData.cityHome = {
    type,
    seed: o.seed,
    w,
    d,
    doors,
    normal,
    steps,
    occupied: !!o.occupiedHome,
  };
}

export function collectCityAccess(root) {
  root.updateMatrixWorld(true);
  const buildings = [],
    entrances = [];
  root.traverse((group) => {
    const h = group.userData.cityHome;
    if (!h) return;
    const centre = group.getWorldPosition(new THREE.Vector3());
    const id = `${h.type}-${h.seed ?? group.name}`;
    const body = h.body ?? { x0: -h.w / 2, x1: h.w / 2, z0: -h.d / 2, z1: h.d / 2 };
    const corners = [
      [body.x0, body.z0],
      [body.x1, body.z1],
      [body.x0, body.z1],
      [body.x1, body.z0],
    ].map(([x, z]) => group.localToWorld(new THREE.Vector3(x, 0, z)));
    buildings.push({
      id,
      group,
      x: centre.x,
      z: centre.z,
      x0: Math.min(...corners.map((p) => p.x)) - 0.1,
      x1: Math.max(...corners.map((p) => p.x)) + 0.1,
      z0: Math.min(...corners.map((p) => p.z)) - 0.1,
      z1: Math.max(...corners.map((p) => p.z)) + 0.1,
    });
    const rotation = group.getWorldQuaternion(new THREE.Quaternion());
    const n = new THREE.Vector3(h.normal[0], 0, h.normal[1]).applyQuaternion(rotation);
    h.doors.forEach(([x, z], unit) => {
      const p = group.localToWorld(new THREE.Vector3(x, h.baseY ?? 0, z));
      const out = h.type === 'walkup' || h.type === 'apartment' ? 0.55 : 0.85;
      entrances.push({
        id: `${id}-${unit}`,
        building: id,
        type: h.type,
        seed: h.seed,
        x: p.x + n.x * out,
        z: p.z + n.z * out,
        doorX: p.x,
        doorZ: p.z,
        nx: n.x,
        nz: n.z,
        baseY: p.y,
        steps: h.steps,
        occupied: h.occupied,
      });
    });
  });
  return { buildings, entrances };
}

/** Protect an entire authored facility, including deferred planting. */
export function protectedFacility(ctx, id, build) {
  const objects = ctx.root.children.length,
    colliders = ctx.colliders.length,
    platforms = ctx.platforms.length,
    cuts = ctx.cuts.length;
  const value = build();
  for (const o of ctx.root.children.slice(objects)) o.userData.cityProtected = id;
  for (const list of [
    ctx.colliders.slice(colliders),
    ctx.platforms.slice(platforms),
    ctx.cuts.slice(cuts),
  ])
    for (const item of list)
      Object.defineProperty(item, 'cityProtected', { value: id });
  if (value && typeof value === 'object')
    for (const key of ['sakura', 'shrubs', 'grove', 'cedar', 'bamboo', 'petals'])
      for (const spot of value[key] ?? [])
        Object.defineProperty(spot, 'cityProtected', { value: id });
  return value;
}
