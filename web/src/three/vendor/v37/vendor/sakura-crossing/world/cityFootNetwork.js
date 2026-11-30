import * as THREE from 'three';
import { PAL } from '../core/palette.js';
import { groundMats } from './ground.js';
import { groundY, centerX } from './street.js';
import { collectCityAccess } from './cityAccess.js';
import { surface, cutRectangle } from './cityGeometry.js';

const ROAD_COLORS = new Set([PAL.road, PAL.roadWorn, PAL.roadDark]);
const W = 1.55;
const intersects = (a, b, p = 0) => {
  if (!(
    a.x0 < b.x1 + p - 0.001 &&
    a.x1 > b.x0 - p + 0.001 &&
    a.z0 < b.z1 + p - 0.001 &&
    a.z1 > b.z0 - p + 0.001
  ))
    return false;
  if (b.shape === 'annulus') return intersects(b, a, p);
  if (a.shape === 'annulus') {
    const x = Math.max(b.x0, Math.min(a.cx, b.x1)),
      z = Math.max(b.z0, Math.min(a.cz, b.z1));
    const near = Math.hypot(x - a.cx, z - a.cz),
      far = Math.max(
        ...[
          [b.x0, b.z0],
          [b.x0, b.z1],
          [b.x1, b.z0],
          [b.x1, b.z1],
        ].map((v) => Math.hypot(v[0] - a.cx, v[1] - a.cz)),
      );
    if (near > a.outer + p || far < a.inner - p) return false;
    if (b.x1 < a.gap.x1 - p && b.z0 > a.gap.z0 + p && b.z1 < a.gap.z1 - p) return false;
  }
  return true;
};
const bounds = (o) => {
  o.updateWorldMatrix(true, true);
  const b = new THREE.Box3().setFromObject(o);
  return {
    x0: b.min.x,
    x1: b.max.x,
    z0: b.min.z,
    z1: b.max.z,
    lo: b.min.y,
    top: b.max.y,
  };
};
function subtract(list, rect, eligible) {
  const next = [];
  for (const p of list) {
    if (!eligible(p) || !intersects(p, rect)) {
      next.push(p);
      continue;
    }
    for (const q of [
      { ...p, x1: Math.min(p.x1, rect.x0) },
      { ...p, x0: Math.max(p.x0, rect.x1) },
      {
        ...p,
        x0: Math.max(p.x0, rect.x0),
        x1: Math.min(p.x1, rect.x1),
        z1: Math.min(p.z1, rect.z0),
      },
      {
        ...p,
        x0: Math.max(p.x0, rect.x0),
        x1: Math.min(p.x1, rect.x1),
        z0: Math.max(p.z0, rect.z1),
      },
    ])
      if (q.x1 > q.x0 && q.z1 > q.z0) next.push(q);
  }
  list.splice(0, list.length, ...next);
}

function buildTurningWalk(ctx, report) {
  const r = {
    id: 'turning-walk',
    kind: 'foot',
    shape: 'annulus',
    cx: 70.6,
    cz: 52.2,
    inner: 6.2,
    outer: 7.76,
    x0: 62.84,
    x1: 78.36,
    z0: 44.44,
    z1: 59.96,
    gap: { x0: 62, x1: 64.93, z0: 49.7, z1: 54.7 },
  };
  r.contains = (x, z) => {
    const d = Math.hypot(x - r.cx, z - r.cz);
    return (
      d >= r.inner && d <= r.outer && !(x < r.gap.x1 && z > r.gap.z0 && z < r.gap.z1)
    );
  };
  const p = [];
  for (let i = 0; i < 128; i++) {
    const a = (i * Math.PI) / 64,
      b = ((i + 1) * Math.PI) / 64;
    const vertex = (d, t) => [r.cx + Math.cos(t) * d, 0.585, r.cz + Math.sin(t) * d];
    const q = [
      vertex(r.inner, a),
      vertex(r.outer, a),
      vertex(r.inner, b),
      vertex(r.outer, b),
    ];
    p.push(...q[0], ...q[2], ...q[1], ...q[1], ...q[2], ...q[3]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, groundMats().sidewalk);
  mesh.name = 'city-foot-turning-walk';
  mesh.userData.cityTraversal = 'foot';
  mesh.receiveShadow = true;
  ctx.add(mesh);
  cutRectangle(mesh, r.gap);
  ctx.platform({ ...r, top: 0.585, citySurface: 'turning-walk' });
  ctx.cut({ ...r, top: 0.43, citySurface: 'turning-walk' });
  report.surfaces.push(r);
  report.clearances.push(r);
}

class Heap {
  values = [];
  push(value) {
    const a = this.values;
    let i = a.length;
    a.push(value);
    while (i) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= value[0]) break;
      a[i] = a[p];
      i = p;
    }
    a[i] = value;
  }
  pop() {
    const a = this.values,
      top = a[0],
      last = a.pop();
    if (a.length) {
      let i = 0;
      while (i * 2 + 1 < a.length) {
        let k = i * 2 + 1;
        if (k + 1 < a.length && a[k + 1][0] < a[k][0]) k++;
        if (a[k][0] >= last[0]) break;
        a[i] = a[k];
        i = k;
      }
      a[i] = last;
    }
    return top;
  }
}

/** Build the public walking network before vegetation is batched. Original
 * narrow municipal lanes become foot streets; driveable streets keep asphalt.
 * Door anchors and the completed public surface field drive the short links.
 */
export function buildCityFootNetwork(ctx) {
  for (const o of ctx.root.children.filter((o) => o.name === 'canalChannel'))
    for (let z = -27.7; z < -20.2; z += 0.2) {
      const a = centerX(z),
        b = centerX(z + 0.2);
      cutRectangle(o, {
        x0: Math.min(a, b) - 4.71,
        x1: Math.max(a, b) + 4.71,
        z0: z,
        z1: z + 0.2001,
        minY: 0.1,
      });
    }
  const began = performance.now();
  const trace = (name) => {
    if (globalThis.__CITY_ACCESS_PROFILE)
      console.log(name, Math.round(performance.now() - began));
  };
  const inventory = collectCityAccess(ctx.root),
    gm = groundMats();
  trace('inventory');
  const report = {
    revision: 2,
    buildings: inventory.buildings.map(({ group, ...b }) => b),
    entrances: inventory.entrances,
    clearances: [],
    surfaces: [],
    relocations: [],
    conflicts: [],
    connections: [],
  };
  ctx.root.userData.cityAccess = report;
  const original = [...ctx.root.children];
  const protectedBounds = [{ x0: 10.6, x1: 84, z0: -86, z1: -41 }];
  const inSchool = (r) => protectedBounds.some((p) => intersects(r, p));
  const hard = ctx.colliders.filter(
    (c) =>
      c.cityProtected ||
      (c.x1 - c.x0 > 0.8 &&
        c.z1 - c.z0 > 0.8 &&
        c.top - groundY((c.z0 + c.z1) / 2) > 2.8),
  );
  const bodies = inventory.buildings.map((b) => ({
    ...b,
    x0: b.x0 + 0.1,
    x1: b.x1 - 0.1,
    z0: b.z0 + 0.1,
    z1: b.z1 - 0.1,
  }));
  for (const o of original)
    if (o.userData.cityBuilding) {
      const { w, d } = o.userData.cityBuilding;
      const q = [
        [-w / 2, -d / 2],
        [w / 2, d / 2],
        [-w / 2, d / 2],
        [w / 2, -d / 2],
      ].map(([x, z]) => o.localToWorld(new THREE.Vector3(x, 0, z)));
      bodies.push({
        x0: Math.min(...q.map((p) => p.x)),
        x1: Math.max(...q.map((p) => p.x)),
        z0: Math.min(...q.map((p) => p.z)),
        z1: Math.max(...q.map((p) => p.z)),
      });
    }
  const rectangles = [];
  const roads = [
    { id: 'school-road', x0: 7.7, x1: 90.2, z0: -92.45, z1: -88.05 },
    { id: 'north-return', x0: -0.25, x1: 52.6, z0: 43.5, z1: 46.9 },
    { id: 'roku-mouth', x0: 49.4, x1: 52.6, z0: 45.2, z1: 49.7 },
    { id: 'roku-north', x0: 49.4, x1: 52.9, z0: 54.7, z1: 73.9 },
    { id: 'lower-link', x0: -0.25, x1: 52.9, z0: 72.1, z1: 75.7 },
    { id: 'nichome', x0: 48.9, x1: 52.5, z0: 6.8, z1: 45.2 },
    { id: 'market-west', x0: -56, x1: -6.55, z0: 88.6, z1: 94.6 },
    { id: 'quarter-east', x0: -0.25, x1: 47, z0: 89.3, z1: 93.9 },
    { id: 'market-spur', x0: -18.6, x1: -13.6, z0: 73.9, z1: 91.6 },
    { id: 'market-link', x0: -22.4, x1: -6.55, z0: 72.1, z1: 75.7 },
    { id: 'roku-road', x0: 49.4, x1: 64.93, z0: 49.7, z1: 54.7 },
    { id: 'school-east-road', x0: 86, x1: 90, z0: -92.45, z1: -62 },
  ];
  report.roads = roads;
  for (const id of ['north-return', 'roku-mouth', 'roku-north', 'lower-link']) {
    const r = roads.find((r) => r.id === id),
      h = (x, z) =>
        id === 'lower-link'
          ? 0.462
          : id === 'roku-north'
            ? 0.4321152 +
              (0.51 - 0.4321152) * Math.min(1, Math.max(0, z - 54.7)) +
              (0.462 - 0.51) * Math.min(1, Math.max(0, (z - 70.9) / 1.2))
            : id === 'roku-mouth'
              ? 0.5361152 +
                (0.4321152 - 0.5361152) * Math.min(1, Math.max(0, (z - 46.9) / 2.8))
              : groundY(45.2) +
                0.012 +
                0.098 * Math.min(1, Math.max(0, (x + 0.25) / 2.15));
    for (const o of original)
      if (
        (o.userData.cityPad ||
          (o.userData.citySurface && bounds(o).top < 1.6) ||
          o.name === 'rokuchomeNorthLane') &&
        !o.userData.cityProtected &&
        intersects(bounds(o), r)
      )
        o.traverse((m) => {
          if (m.isMesh) cutRectangle(m, r);
        });
    subtract(ctx.platforms, r, (p) => !p.cityProtected && p.top < 1.2);
    ctx.cut({ ...r, top: groundY(45.2) - 0.03, citySurface: 'asphalt-cut-' + id });
    surface(
      ctx,
      'city-asphalt-' + id,
      r,
      h,
      gm.asphalt,
      0.2,
      id === 'north-return' ? 'x' : 'z',
      true,
    );
    ctx.platform({
      ...r,
      top: h(0, (r.z0 + r.z1) / 2),
      topAt: h,
      citySurface: 'asphalt-' + id,
    });
    report.clearances.push({ ...r, kind: 'road' });
  }

  function onRoad(x, z, pad = 0) {
    if (z >= -116 - pad && z <= 123 + pad && Math.abs(x - centerX(z)) < 3.15 + pad)
      return true;
    if (
      roads.some(
        (r) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad,
      )
    )
      return true;
    return x > 64.9 - pad && Math.hypot(x - 70.6, z - 52.2) < 6.2 + pad;
  }
  const roadOverlaps = (r) => {
    if (roads.some((p) => intersects(r, p))) return true;
    for (let z = r.z0; z <= r.z1 + 0.001; z += Math.max(0.2, (r.z1 - r.z0) / 12))
      for (const x of [r.x0, (r.x0 + r.x1) / 2, r.x1]) if (onRoad(x, z)) return true;
    return false;
  };
  function excludeCarriageways(mesh, r) {
    for (const road of roads) if (intersects(r, road)) cutRectangle(mesh, road);
    const straightMain = r.z0 >= 44 || r.z1 <= -44;
    if (straightMain && r.z0 < 123 && r.z1 > -116) {
      const c = centerX((r.z0 + r.z1) / 2);
      cutRectangle(mesh, {
        x0: c - 3.15,
        x1: c + 3.15,
        z0: Math.max(-116, r.z0) - 0.001,
        z1: Math.min(123, r.z1) + 0.001,
      });
    }
    if (!straightMain && r.z0 < 123 && r.z1 > -116)
      for (let z = Math.max(-116, r.z0); z < Math.min(123, r.z1); z += 0.1) {
        const end = Math.min(z + 0.1, r.z1),
          a = centerX(z),
          b = centerX(end);
        cutRectangle(mesh, {
          x0: Math.min(a, b) - 3.15,
          x1: Math.max(a, b) + 3.15,
          z0: z - 0.0001,
          z1: end + 0.0001,
        });
      }
    if (r.x1 > 64.9 && r.x0 < 76.8 && r.z1 > 46 && r.z0 < 58.4)
      for (let z = Math.max(46, r.z0); z < Math.min(58.4, r.z1); z += 0.1) {
        const end = Math.min(z + 0.1, r.z1),
          q = Math.min(Math.abs(z - 52.2), Math.abs(end - 52.2));
        const half = Math.sqrt(Math.max(0, 6.2 * 6.2 - q * q));
        cutRectangle(mesh, {
          x0: Math.max(64.9, 70.6 - half),
          x1: 70.6 + half,
          z0: z - 0.0001,
          z1: end + 0.0001,
        });
      }
  }
  const droppedFloors = ctx.platforms.filter(
    (p) => p.citySurface === 'core-dropped-walk',
  );
  const floor = (x, z) => {
    const p = droppedFloors.find(
      (p) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1,
    );
    let y = p ? Math.min(groundY(z) + 0.135, p.topAt(x, z)) : groundY(z) + 0.135;
    if (Math.abs(x - centerX(z)) >= 3.14 && Math.abs(x - centerX(z)) <= 4.96) {
      const d = Math.max(Math.abs(z - 91.6) - 3, 0);
      if (d < 1.2) y = Math.min(y, groundY(z) + 0.012 + (0.123 * d) / 1.2);
    }
    if (Math.abs(x - centerX(z)) >= 3.14 && Math.abs(x - centerX(z)) <= 4.96)
      for (const r of roads) {
        if (x < r.x0 || x > r.x1) continue;
        const d = Math.max(r.z0 - z, z - r.z1, 0);
        if (d < 1.2) y = Math.min(y, groundY(z) + 0.012 + (0.123 * d) / 1.2);
      }
    return y;
  };
  const tag = (o, kind) =>
    o.traverse((m) => {
      if (m.isMesh) m.userData.cityTraversal = kind;
    });
  for (const o of original) {
    if (o.userData.cityProtected || o.userData.cityHome) continue;
    const p = o.userData.cityLane;
    if (o.name === 'nichomeSpine')
      ctx.platform({
        x0: p.at - p.w / 2,
        x1: p.at + p.w / 2,
        z0: p.from,
        z1: p.to,
        top: groundY(p.from) + p.rise,
        topAt: (_, z) => groundY(z) + p.rise,
        citySurface: 'asphalt-nichome',
      });
    if (
      o.userData.cityPad &&
      ['shotengaiJunction', 'restCornerPatch', 'terraceApron'].includes(o.name)
    ) {
      o.material = gm.sidewalk;
      o.userData.cityTraversal = 'foot';
      const d = o.userData.cityPad;
      for (const body of bodies) cutRectangle(o, body);
      if (o.name === 'shotengaiJunction')
        rectangles.push({
          id: o.name,
          a: [22.2, 42.5],
          b: [22.2, 45.2],
          w: 5.4,
          kind: 'foot',
        });
      else
        rectangles.push({
          id: o.name,
          a: [d.x - d.w / 2, d.z],
          b: [d.x + d.w / 2, d.z],
          w: d.d,
          kind: 'foot',
        });
    }
    if (p && Math.min(p.from, p.to) >= -66 && Math.max(p.from, p.to) <= 108) {
      const b = bounds(o);
      if (b.x0 < -85 || b.x1 > 97 || inSchool(b)) continue;
      if (p.w <= 3.5 && o.name !== 'rokuchomeNorthLane') {
        // Obsolete service slits: frontage doors use the rail-front street.
        if (
          o.name === 'V35 · Fußweg nach Ichome' ||
          (o.name === 'ichomeAlley' && p.at < -14)
        ) {
          o.removeFromParent();
          subtract(ctx.platforms, b, (q) => !q.cityProtected && q.top < 1.5);
          continue;
        }
        if (o.name === 'shotengaiWalk') continue;
        o.traverse((m) => {
          if (m.isMesh && ROAD_COLORS.has(m.material?.color?.getHex())) {
            excludeCarriageways(m, b);
            m.material = gm.sidewalk;
            m.userData.cityTraversal = 'foot';
          }
        });
        const at = o.name === 'ichomeAlley' ? -12.75 : p.at;
        const from = o.name === 'backAlleyWide' ? 33.45 : Math.min(p.from, p.to);
        const a = p.axis === 'z' ? [at, from] : [from, at];
        const end =
          p.axis === 'z' ? [at, Math.max(p.from, p.to)] : [Math.max(p.from, p.to), at];
        rectangles.push({ id: o.name, a, b: end, w: Math.max(1.8, p.w), kind: 'foot' });
      } else tag(o, 'road');
    }
    if (
      /^(walk_[lr]|walkedge_[lr]|city-.*(walk|entrance|station-access|park)|shrineFootpath)/.test(
        o.name,
      )
    )
      tag(o, 'foot');
  }
  function segment(id, a, b, w = W, kind = 'foot', height = floor) {
    const axis = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? 'x' : 'z';
    const r =
      axis === 'x'
        ? {
            x0: Math.min(a[0], b[0]) - 0.001,
            x1: Math.max(a[0], b[0]) + 0.001,
            z0: a[1] - w / 2,
            z1: a[1] + w / 2,
          }
        : {
            x0: a[0] - w / 2,
            x1: a[0] + w / 2,
            z0: Math.min(a[1], b[1]) - 0.001,
            z1: Math.max(a[1], b[1]) + 0.001,
          };
    if (inSchool(r)) {
      report.conflicts.push({ id, reason: 'protected-school', ...r });
      return;
    }
    const obstruction = hard.find(
      (c) =>
        c.top > floor((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2) + 0.24 &&
        intersects(r, c) &&
        (c.cityProtected ||
          !bodies.some(
            (b) =>
              Math.max(
                Math.abs(c.x0 - b.x0),
                Math.abs(c.x1 - b.x1),
                Math.abs(c.z0 - b.z0),
                Math.abs(c.z1 - b.z1),
              ) < 1.1 && !intersects(r, b),
          )) &&
        (!c.bottom || c.bottom < floor((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2) + 1.14),
    );
    // End caps may meet the facade; the path must never cut its building.
    if (obstruction && kind !== 'entrance') {
      report.conflicts.push({ id, reason: 'building', ...r, obstruction });
      return;
    }
    for (const o of original)
      if (o.userData.cityPad && !o.userData.cityProtected && intersects(bounds(o), r))
        o.traverse((m) => {
          if (m.isMesh) cutRectangle(m, r);
        });
    subtract(
      ctx.platforms,
      r,
      (p) =>
        !p.cityProtected &&
        !/asphalt/.test(p.citySurface ?? '') &&
        p.top < groundY((r.z0 + r.z1) / 2) + 0.6,
    );
    ctx.cut({
      ...r,
      top: groundY((r.z0 + r.z1) / 2) - 0.02,
      citySurface: id,
      contains: (x, z) => !onRoad(x, z),
    });
    const before = ctx.platforms.length;
    const mesh = surface(
      ctx,
      'city-foot-' + id,
      r,
      height,
      gm.sidewalk,
      0.2,
      axis,
      true,
    );
    // A footway can meet a road, but never overlay its carriageway. Keep the
    // exact same exclusion in visible geometry and physical floor queries.
    for (const p of ctx.platforms.slice(before)) p.contains = (x, z) => !onRoad(x, z);
    excludeCarriageways(mesh, r);
    mesh.userData.cityTraversal = 'foot';
    mesh.userData.cityFootRect = r;
    const s = { id, kind, ...r };
    report.surfaces.push(s);
    // A broad pedestrian street may retain displays/benches at its edges.
    // Its continuous clear walking band is reserved independently of paving.
    const clearWidth = Math.min(w, 1.8);
    report.clearances.push(
      axis === 'x'
        ? { ...s, z0: a[1] - clearWidth / 2, z1: a[1] + clearWidth / 2 }
        : { ...s, x0: a[0] - clearWidth / 2, x1: a[0] + clearWidth / 2 },
    );
    return s;
  }
  // The two original rail-front streets and the shrine's garden street.
  rectangles.push(
    { id: 'rail-west', a: [-76, -6.9], b: [-3.4, -6.9], w: 2.4 },
    { id: 'rail-east', a: [13.55, -6.9], b: [64, -6.9], w: 2.2 },
    { id: 'station-approach', a: [4.6, -4.205], b: [13.55, -4.205], w: 1.65 },
    { id: 'station-corner', a: [13.55, -6.9], b: [13.55, -4.205], w: 1.65 },
    { id: 'rail-north-west', a: [-29.1, 4.4], b: [-3.4, 4.4], w: 1.8 },
    { id: 'rail-west-gardens', a: [-39, 6], b: [-28.5, 6], w: 1.55 },
    { id: 'rail-west-corner', a: [-28.5, 4.4], b: [-28.5, 6], w: 1.8 },
    { id: 'rail-north-east', a: [13.5, 4.4], b: [45.1, 4.4], w: 1.8 },
    { id: 'shop-north-walk', a: [4.6, 14.2], b: [13.5, 14.2], w: 1.8 },
    { id: 'shop-east-walk', a: [13.5, 4.4], b: [13.5, 14.2], w: 1.8 },
    { id: 'shrine-alley', a: [-27.5, 4.4], b: [-27.5, 16], w: 2.2 },
    { id: 'school-east-corner', a: [90.775, -93.225], b: [90.775, -90.25], w: 1.55 },
    { id: 'timber-entry', a: [-19.3, 14.6], b: [-19.3, 17.2], w: 1.55 },
    { id: 'timber-garden', a: [-27.5, 15.4], b: [-19.3, 15.4], w: 1.55 },
    { id: 'canal-west-bank', a: [-21.8, -28.8], b: [-2.8, -28.8], w: 1.55 },
    { id: 'shopping-foot-street', a: [22.2, 15.7], b: [22.2, 42.6], w: 5.5 },
    { id: 'northblock-bike-court', a: [18.95, 58.2], b: [18.95, 70], w: 1.55 },
    { id: 'alley-bike-court', a: [11.8, 47.675], b: [11.8, 49.6], w: 1.55 },
    { id: 'kawabata', a: [7.7, -32.2], b: [86.5, -32.2], w: 2.8 },
  );
  for (const s of rectangles) {
    trace('start ' + s.id);
    segment(s.id, s.a, s.b, s.w);
    trace('end ' + s.id);
  }
  trace('base-footways');

  // Roadside walks. Junction openings are handled by explicit crossings, never
  // by treating the whole carriageway as a pedestrian route.
  segment('lower-link-north', [-0.25, 71.325], [49.4, 71.325], 1.55);
  segment('lower-link-south', [-0.25, 76.475], [54.45, 76.475], 1.55);
  segment('lower-link-east', [53.675, 71.325], [53.675, 76.475], 1.55);
  segment('roku-north-corner-a', [49.1, 55.475], [49.1, 55.95], 1.55);
  segment('roku-north-corner-b', [48.625, 55.95], [49.1, 55.95], 1.55);
  segment('north-return-walk', [-0.25, 47.675], [49.4, 47.675], 1.55);
  const streets = [
    { id: 'roku-mouth', axis: 'z', at: 51, from: 46.9, to: 49.7, w: 3.2 },
    { id: 'roku-north', axis: 'z', at: 51.15, from: 55.95, to: 72.1, w: 3.5 },
    { id: 'susomichi', axis: 'x', at: -90.25, from: 7.7, to: 91.55, w: 4.4 },
    { id: 'nichome', axis: 'z', at: 50.7, from: 6.8, to: 45.2, w: 3.6 },
    { id: 'supermarket', axis: 'x', at: 91.6, from: -56, to: 47, w: 6 },
    { id: 'market-spur', axis: 'z', at: -16.1, from: 75.7, to: 88.6, w: 5 },
    { id: 'market-link', axis: 'x', at: 73.9, from: -22.4, to: -6.55, w: 3.6 },
    { id: 'school-east-road', axis: 'z', at: 88, from: -92.45, to: -62, w: 4 },
    { id: 'roku-road', axis: 'x', at: 52.2, from: 49.4, to: 64.93, w: 5 },
  ];
  for (const s of streets)
    for (const side of [-1, 1]) {
      const at = s.at + side * (s.w / 2 + W / 2);
      const a = s.axis === 'x' ? [s.from, at] : [at, s.from],
        b = s.axis === 'x' ? [s.to, at] : [at, s.to];
      if (s.id === 'supermarket') {
        segment(s.id + '-' + side + '-west', a, [-6.55, at]);
        segment(s.id + '-' + side + '-east', [-0.25, at], b);
      } else segment(s.id + '-' + side, a, b);
    }
  buildTurningWalk(ctx, report);
  // Marked crossings use the real asphalt floor, with no platform over rails.
  const crossings = [];
  for (const z of [-98, -90, -32.2, -6.9, 4.4, 45.2, 56.9, 64.8, 73.9, 91.6]) {
    const x = centerX(z);
    crossings.push({
      id: 'main-crossing-' + z,
      x0: x - 4.95,
      x1: x + 4.95,
      z0: z - 0.9,
      z1: z + 0.9,
    });
  }
  // Approach inside the existing crossing before the gate machinery. A
  // pedestrian must be able to turn in upstream of its protected gate boxes.
  crossings.push({ id: 'rail-crossing', x0: -3.1, x1: 3.1, z0: -6.5, z1: 6.5 });
  for (const z of [6.8, 16.25, 31, 45.2])
    crossings.push({
      id: 'nichome-crossing-' + z,
      x0: 47.35,
      x1: 54.05,
      z0: z - 1,
      z1: z + 1,
    });
  for (const x of [18, 50, 88])
    crossings.push({
      id: 'school-outside-crossing-' + x,
      x0: x - 1,
      x1: x + 1,
      z0: -94.1,
      z1: -86.5,
    });
  crossings.push({ id: 'roku-mouth-crossing', x0: 47.85, x1: 54.15, z0: 48, z1: 49.7 });
  crossings.push({
    id: 'roku-north-crossing',
    x0: 47.85,
    x1: 54.45,
    z0: 55.2,
    z1: 57.2,
  });
  for (const x of [8.5, 19.5, 32, 45, 51.15])
    crossings.push({
      id: 'lower-link-crossing-' + x,
      x0: x - 0.9,
      x1: x + 0.9,
      z0: 70.55,
      z1: 77.25,
    });
  for (const x of [13.5, 22.2, 33])
    crossings.push({
      id: 'north-return-crossing-' + x,
      x0: x - 0.9,
      x1: x + 0.9,
      z0: 42.5,
      z1: 48.45,
    });
  crossings.push({ id: 'roku-crossing', x0: 50.15, x1: 52.15, z0: 48.15, z1: 56.25 });
  for (const z of [71.325, 73.9, 76.475, 85, 91.6])
    crossings.push({
      id: 'market-spur-crossing-' + z,
      x0: -20.15,
      x1: -12.05,
      z0: z - 1,
      z1: z + 1,
    });
  for (const [z, w, sides] of [
    [-90.25, 4.4, [1]],
    [-98, 2, [-1, 1]],
    [-32.2, 3.2, [1]],
    [-6.9, 2.8, [-1]],
    [45.2, 3.4, [1]],
    [56.9, 2.8, [1]],
    [64.8, 2.3, [-1]],
    [73.9, 3.6, [-1, 1]],
    [91.6, 6, [-1, 1]],
  ]) {
    const x = centerX(z);
    for (const side of sides)
      crossings.push({
        id: `side-mouth-${z}-${side}`,
        x0: x + (side < 0 ? -4.95 : 3.14),
        x1: x + (side < 0 ? -3.14 : 4.95),
        z0: z - w / 2 - 0.03,
        z1: z + w / 2 + 0.03,
      });
  }
  for (const c of crossings) {
    report.surfaces.push({ ...c, kind: 'crossing' });
    if (c.id === 'rail-crossing' || c.id.startsWith('side-mouth')) continue;
    const acrossX = c.x1 - c.x0 > c.z1 - c.z0;
    const lo = acrossX ? c.x0 : c.z0,
      hi = acrossX ? c.x1 : c.z1;
    for (let q = lo + 0.3; q < hi - 0.2; q += 0.65) {
      const x = acrossX ? q : (c.x0 + c.x1) / 2,
        z = acrossX ? (c.z0 + c.z1) / 2 : q;
      if (!onRoad(x, z)) continue;
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(acrossX ? 0.32 : 1.35, acrossX ? 1.35 : 0.32),
        gm.white,
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(x, ctx.groundAt(x, z) + 0.004, z);
      stripe.name = 'city-crossing-stripe';
      ctx.add(stripe);
    }
  }

  // Deterministic rectilinear routing. It reuses existing public paving and
  // never tunnels through buildings, the school, tracks, or canal banks.
  const step = 0.25,
    x0 = -82,
    z0 = -104,
    cols = 720,
    rows = 920,
    n = cols * rows;
  const valid = new Uint8Array(n),
    publicCells = new Uint8Array(n),
    connected = new Uint8Array(n);
  const index = (x, z) =>
    Math.round((z - z0) / step) * cols + Math.round((x - x0) / step);
  const point = (i) => [x0 + (i % cols) * step, z0 + Math.floor(i / cols) * step];
  const bins = new Map();
  for (const c of hard)
    for (let x = Math.floor(c.x0 - 1); x <= Math.floor(c.x1 + 1); x++)
      for (let z = Math.floor(c.z0 - 1); z <= Math.floor(c.z1 + 1); z++) {
        const key = x + ',' + z;
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key).push(c);
      }
  function allowed(x, z, r = 0.79) {
    if (
      onRoad(x, z) &&
      !crossings.some(
        (c) => x > c.x0 + 0.1 && x < c.x1 - 0.1 && z > c.z0 + 0.1 && z < c.z1 - 0.1,
      )
    )
      return false;
    if (z > -3.1 - r && z < 3.1 + r && Math.abs(x) > 2.2) return false;
    if (z > -27.4 - r && z < -20.6 + r && Math.abs(x - centerX(z)) > 4.8 - r)
      return false;
    const h = floor(x, z);
    return !(bins.get(Math.floor(x) + ',' + Math.floor(z)) ?? []).some(
      (c) =>
        c.top > h + 0.24 &&
        (c.bottom === undefined || c.bottom < h + 1.14) &&
        x > c.x0 - r &&
        x < c.x1 + r &&
        z > c.z0 - r &&
        z < c.z1 + r,
    );
  }
  for (let iz = 0; iz < rows; iz++)
    for (let ix = 0; ix < cols; ix++) {
      const i = iz * cols + ix,
        x = x0 + ix * step,
        z = z0 + iz * step;
      if (allowed(x, z)) valid[i] = 1;
      const cx = centerX(z);
      if (z >= -104 && z <= 125 && Math.abs(Math.abs(x - cx) - 3.95) < 0.64)
        publicCells[i] = 1;
    }
  function paint(r) {
    for (
      let z = Math.max(0, Math.ceil((r.z0 - z0) / step));
      z <= Math.min(rows - 1, Math.floor((r.z1 - z0) / step));
      z++
    )
      for (
        let x = Math.max(0, Math.ceil((r.x0 - x0) / step));
        x <= Math.min(cols - 1, Math.floor((r.x1 - x0) / step));
        x++
      )
        if (!r.contains || r.contains(x0 + x * step, z0 + z * step))
          publicCells[z * cols + x] = 1;
  }
  report.surfaces.forEach(paint);
  trace('rasterized');
  let component = [];
  function flood() {
    connected.fill(0);
    component = [];
    const start = index(centerX(20) + 3.95, 20);
    if (!valid[start]) return;
    component.push(start);
    connected[start] = 1;
    for (let q = 0; q < component.length; q++) {
      const i = component[q];
      for (const j of [i - 1, i + 1, i - cols, i + cols])
        if (j >= 0 && j < n && !connected[j] && valid[j] && publicCells[j]) {
          connected[j] = 1;
          component.push(j);
        }
    }
  }
  flood();
  // One multi-source search for the whole city, rather than a new unbounded
  // search per entrance. Its parent tree also makes neighbouring links share
  // routes instead of creating competing diagonals through a courtyard.
  const distance = new Float32Array(n);
  distance.fill(Infinity);
  const parentTree = new Int32Array(n);
  parentTree.fill(-1);
  const frontier = new Heap();
  for (const i of component) {
    distance[i] = 0;
    frontier.push([0, i]);
  }
  while (frontier.values.length) {
    const [g, i] = frontier.pop();
    if (g > distance[i] + 0.0001) continue;
    for (const j of [i - 1, i + 1, i - cols, i + cols]) {
      if (j < 0 || j >= n || !valid[j] || Math.abs((j % cols) - (i % cols)) > 1)
        continue;
      const cost = g + (publicCells[j] ? 0.25 : 1);
      if (cost < distance[j]) {
        distance[j] = cost;
        parentTree[j] = i;
        frontier.push([cost, j]);
      }
    }
  }
  trace('distance-field');
  if (globalThis.__CITY_ACCESS_PROFILE)
    globalThis.__cityRoutingGrid = {
      valid,
      publicCells,
      connected,
      distance,
      cols,
      rows,
      x0,
      z0,
      step,
      hard,
    };
  function connect(id, x, z, entrance = null) {
    if (entrance) {
      const e = entrance;
      const r = segment(
        id + '-threshold',
        [
          e.doorX + e.nx * (e.type === 'bespoke-timber' ? 0.6 : 0.45),
          e.doorZ + e.nz * (e.type === 'bespoke-timber' ? 0.6 : 0.45),
        ],
        [x, z],
        W,
        'entrance',
      );
      if (r) paint(r);
      flood();
    }
    let start = index(x, z);
    if (!valid[start]) {
      let best = Infinity,
        found = -1;
      for (let dz = -6; dz <= 6; dz++)
        for (let dx = -6; dx <= 6; dx++) {
          const i = start + dx + dz * cols;
          if (i < 0 || i >= n || !valid[i]) continue;
          const p = point(i),
            d = Math.hypot(p[0] - x, p[1] - z);
          if (d < best) {
            best = d;
            found = i;
          }
        }
      if (found < 0 || (!entrance && best > 0.8)) {
        report.connections.push({ id, status: 'blocked-start', x, z });
        return;
      }
      start = found;
    }
    if (connected[start]) {
      report.connections.push({ id, status: 'connected', x, z });
      return;
    }
    if (!Number.isFinite(distance[start])) {
      report.connections.push({ id, status: 'unroutable', x, z });
      return;
    }
    const route = [];
    let cursor = start;
    for (let k = 0; k < n; k++) {
      route.push(point(cursor));
      if (connected[cursor]) break;
      cursor = parentTree[cursor];
      if (cursor < 0) break;
    }
    // Merge collinear grid cells into a few clean, shared street segments.
    const corners = [route[0]];
    for (let i = 1; i < route.length - 1; i++)
      if (
        route[i][0] - route[i - 1][0] !== route[i + 1][0] - route[i][0] ||
        route[i][1] - route[i - 1][1] !== route[i + 1][1] - route[i][1]
      )
        corners.push(route[i]);
    corners.push(route.at(-1));
    if (entrance) {
      const e = entrance,
        near = [
          e.doorX + e.nx * (e.type === 'bespoke-timber' ? 0.6 : 0.45),
          e.doorZ + e.nz * (e.type === 'bespoke-timber' ? 0.6 : 0.45),
        ];
      const first = corners[0];
      const elbow = Math.abs(e.nx) > 0.5 ? [first[0], near[1]] : [near[0], first[1]];
      for (const [a, b] of [
        [near, elbow],
        [elbow, first],
      ])
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) {
          const r = segment(id + '-door', a, b, W, 'entrance');
          if (r) paint(r);
        }
    }
    for (let k = 0; k < corners.length - 1; k++) {
      const r = segment(id + '-' + k, corners[k], corners[k + 1]);
      if (r) paint(r);
    }
    flood();
    report.connections.push({
      id,
      status: connected[start] ? 'connected' : 'disconnected',
      x,
      z,
    });
  }
  // Join disconnected public lanes first, then individual entrances.
  const routes = [...report.surfaces.filter((s) => s.kind !== 'crossing')].sort(
    (a, b) => Math.abs((a.x0 + a.x1) / 2) - Math.abs((b.x0 + b.x1) / 2),
  );
  for (const r of routes) {
    if (r.shape === 'annulus')
      for (const a of [0, Math.PI / 2, Math.PI * 1.5])
        connect(
          'join-' + r.id + '-' + a,
          r.cx + (Math.cos(a) * (r.inner + r.outer)) / 2,
          r.cz + (Math.sin(a) * (r.inner + r.outer)) / 2,
        );
    else connect('join-' + r.id, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
  }
  trace('public-joins');
  for (const e of report.entrances) {
    let reach = 2.5;
    for (let d = 1.05; d <= 3; d += 0.1) {
      const x = e.doorX + e.nx * d,
        z = e.doorZ + e.nz * d;
      if (
        report.surfaces.some(
          (r) =>
            r.kind === 'foot' &&
            !r.shape &&
            x > r.x0 + 0.36 &&
            x < r.x1 - 0.36 &&
            z > r.z0 + 0.36 &&
            z < r.z1 - 0.36,
        )
      ) {
        reach = d;
        break;
      }
    }
    const x = e.doorX + e.nx * reach,
      z = e.doorZ + e.nz * reach;
    connect(e.id, x, z, e);
  }
  trace('entrances');
  clearCorridors(ctx, report, inventory.buildings, original, roadOverlaps);
  registerEntranceTreads(ctx, report);
  // Height queries use strict bounds. Split adjacent slabs overlap by 0.1 mm
  // so an exact grid/foot position on their common edge cannot fall through.
  for (const p of ctx.platforms)
    if (/^(city-foot-|city-asphalt-|asphalt-)/.test(p.citySurface ?? '')) {
      p.x0 -= 0.0001;
      p.x1 += 0.0001;
      p.z0 -= 0.0001;
      p.z1 += 0.0001;
    }
  trace('cleared-props');
  report.conflicts.push(...report.connections.filter((c) => c.status !== 'connected'));
  return report;
}

function registerEntranceTreads(ctx, report) {
  for (const e of report.entrances) {
    const s = e.steps;
    if (!s) continue;
    for (let i = 0; i < s.n; i++) {
      const lo = i * s.run,
        hi = (i + 1) * s.run,
        half = (s.width - i * (s.shrink ?? 0)) / 2;
      const points = [];
      for (const d of [lo, hi])
        for (const side of [-half, half])
          points.push([
            e.doorX + e.nx * d - e.nz * side,
            e.doorZ + e.nz * d + e.nx * side,
          ]);
      const top = e.baseY + (s.n - i) * s.rise;
      const p = {
        x0: Math.min(...points.map((v) => v[0])) - 0.0001,
        x1: Math.max(...points.map((v) => v[0])) + 0.0001,
        z0: Math.min(...points.map((v) => v[1])) - 0.0001,
        z1: Math.max(...points.map((v) => v[1])) + 0.0001,
        top,
        citySurface: 'entrance-tread',
        cityEntrance: e.id,
      };
      ctx.platform(p);
      if (s.build) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(p.x1 - p.x0, top - e.baseY, p.z1 - p.z0),
          groundMats().stone,
        );
        mesh.position.set((p.x0 + p.x1) / 2, (top + e.baseY) / 2, (p.z0 + p.z1) / 2);
        mesh.name = 'city-entrance-tread-' + e.id;
        mesh.userData.cityTraversal = 'foot';
        mesh.receiveShadow = true;
        ctx.add(mesh);
      }
    }
  }
}

function clearCorridors(ctx, report, buildings, original, roadOverlaps) {
  const forbidden = (r) =>
    roadOverlaps(r) || report.clearances.some((c) => intersects(r, c));
  const visibleBuildings = buildings.map((b) => ({
    ...b,
    x0: b.x0 + 0.1,
    x1: b.x1 - 0.1,
    z0: b.z0 + 0.1,
    z1: b.z1 - 0.1,
  }));
  for (const o of original)
    if (o.userData.cityBuilding) {
      const { w, d } = o.userData.cityBuilding;
      const corners = [
        [-w / 2, -d / 2],
        [w / 2, d / 2],
        [-w / 2, d / 2],
        [w / 2, -d / 2],
      ].map(([x, z]) => o.localToWorld(new THREE.Vector3(x, 0, z)));
      visibleBuildings.push({
        x0: Math.min(...corners.map((p) => p.x)),
        x1: Math.max(...corners.map((p) => p.x)),
        z0: Math.min(...corners.map((p) => p.z)),
        z1: Math.max(...corners.map((p) => p.z)),
      });
    }
  const structural = new Set(
    ctx.colliders.filter((c) =>
      visibleBuildings.some(
        (b) =>
          Math.max(
            Math.abs(c.x0 - b.x0),
            Math.abs(c.x1 - b.x1),
            Math.abs(c.z0 - b.z0),
            Math.abs(c.z1 - b.z1),
          ) < 0.4,
      ),
    ),
  );
  const building = (r) => visibleBuildings.some((b) => intersects(r, b, 0.005));
  for (const object of original) {
    if (
      object.userData.cityProtected ||
      object.userData.cityHome ||
      object.userData.cityBuilding ||
      object.userData.citySurface ||
      object.userData.cityLane ||
      object.userData.cityPad
    )
      continue;
    let b = bounds(object);
    if (
      !Number.isFinite(b.top) ||
      b.top - b.lo < 0.25 ||
      b.lo > groundY((b.z0 + b.z1) / 2) + 2.1 ||
      !report.clearances.some((c) => intersects(b, c))
    )
      continue;
    if (b.x1 - b.x0 > 130 || b.z1 - b.z0 > 130) continue;
    const thin = Math.min(b.x1 - b.x0, b.z1 - b.z0) < 0.9;
    const boundary =
      object.userData.cityBoundary ||
      /Fence|Guardrail|Railing|Hedge/.test(object.userData.cityProp ?? '') ||
      object.userData.top !== undefined;
    const wall =
      b.top - b.lo < 3 &&
      (boundary || (thin && Math.max(b.x1 - b.x0, b.z1 - b.z0) > 2 && object.isMesh));
    if (wall) {
      for (const r of report.clearances.filter((r) => intersects(b, r)))
        object.traverse((m) => {
          if (m.isMesh) cutRectangle(m, r);
        });
      continue;
    }
    if (b.top - b.lo > 4 || Math.max(b.x1 - b.x0, b.z1 - b.z0) > 4.5) continue;
    const owned = ctx.colliders.filter(
      (c) =>
        !c.cityProtected &&
        c.x0 >= b.x0 - 0.25 &&
        c.x1 <= b.x1 + 0.25 &&
        c.z0 >= b.z0 - 0.25 &&
        c.z1 <= b.z1 + 0.25 &&
        c.top <= b.top + 0.4,
    );
    const initial = object.position.clone(),
      initialRotation = object.rotation.y;
    const cx = (b.x0 + b.x1) / 2,
      cz = (b.z0 + b.z1) / 2;
    const colliderState = owned.map((c) => ({ ...c }));
    const options = [];
    if (object.userData.vehicle) {
      for (const [x, z] of [
        [-44.75, 98.2],
        [-37.25, 98.2],
        [-32.25, 98.2],
        [26.8, 49.5],
        [29.2, 49.5],
        [53, -5.1],
        [57.8, -5.1],
      ])
        options.push({ dx: x - cx, dz: z - cz, angle: -Math.PI / 2 - initialRotation });
      for (const x of [-41.3, -36.5, -31.7])
        options.push({
          dx: x - cx,
          dz: 79.42 - cz,
          angle: -Math.PI / 2 - initialRotation,
          y: 6.2,
        });
      for (const x of [-41.4, -36.6])
        options.push({
          dx: x - cx,
          dz: 68.18 - cz,
          angle: Math.PI / 2 - initialRotation,
          y: 6.2,
        });
    } else {
      for (let v = -40; v <= 40; v++)
        for (const [dx, dz] of [
          [v * 0.05, 0],
          [0, v * 0.05],
        ])
          for (const angle of [0, Math.PI / 2]) options.push({ dx, dz, angle });
      for (let dx = -20; dx <= 20; dx++)
        for (let dz = -20; dz <= 20; dz++) {
          if (!dx && !dz) continue;
          for (const angle of [0, Math.PI / 2])
            options.push({ dx: dx * 0.25, dz: dz * 0.25, angle });
        }
      options.sort(
        (a, b) =>
          Math.hypot(a.dx, a.dz) -
          Math.hypot(b.dx, b.dz) +
          Math.abs(a.angle) * 0.05 -
          Math.abs(b.angle) * 0.05,
      );
    }
    let placed = false;
    for (const { dx, dz, angle, y } of options) {
      const co = Math.abs(Math.cos(angle)),
        si = Math.abs(Math.sin(angle));
      const hw = ((b.x1 - b.x0) * co + (b.z1 - b.z0) * si) / 2,
        hd = ((b.x1 - b.x0) * si + (b.z1 - b.z0) * co) / 2;
      const r = {
        ...b,
        x0: cx + dx - hw,
        x1: cx + dx + hw,
        z0: cz + dz - hd,
        z1: cz + dz + hd,
      };
      const landing = y ?? groundY((r.z0 + r.z1) / 2);
      if (
        forbidden(r) ||
        (y === undefined && building(r)) ||
        ctx.colliders.some(
          (c) =>
            !owned.includes(c) &&
            !structural.has(c) &&
            c.top > landing + 0.24 &&
            (c.bottom === undefined || c.bottom < landing + 1.9) &&
            intersects(r, c, 0.03),
        )
      )
        continue;
      object.position.copy(initial);
      object.rotation.y = initialRotation + angle;
      const turned = bounds(object);
      object.position.x += cx + dx - (turned.x0 + turned.x1) / 2;
      object.position.z += cz + dz - (turned.z0 + turned.z1) / 2;
      const dy = y !== undefined ? y - initial.y : groundY(cz + dz) - groundY(cz);
      object.position.y = initial.y + dy;
      owned.forEach((c, i) => {
        const old = colliderState[i],
          ox = (old.x0 + old.x1) / 2 - cx,
          oz = (old.z0 + old.z1) / 2 - cz;
        const x = cx + dx + ox * Math.cos(angle) + oz * Math.sin(angle),
          z = cz + dz - ox * Math.sin(angle) + oz * Math.cos(angle);
        const hw = ((old.x1 - old.x0) * co + (old.z1 - old.z0) * si) / 2,
          hd = ((old.x1 - old.x0) * si + (old.z1 - old.z0) * co) / 2;
        Object.assign(c, {
          x0: x - hw,
          x1: x + hw,
          z0: z - hd,
          z1: z + hd,
          top: old.top + dy,
        });
        if (old.bottom !== undefined) c.bottom = old.bottom + dy;
        else if (y !== undefined) c.bottom = y - 0.1;
      });
      report.relocations.push({
        object: object.userData.cityProp || object.name || object.type,
        from: initial.toArray(),
        to: object.position.toArray(),
      });
      placed = true;
      break;
    }
    if (!placed)
      report.conflicts.push({
        reason: 'prop-space',
        object: object.userData.cityProp || object.name || object.type,
        ...b,
      });
  }
  for (const r of report.clearances) {
    subtract(
      ctx.colliders,
      r,
      (c) =>
        !c.cityProtected &&
        c.top < groundY((c.z0 + c.z1) / 2) + 3 &&
        (c.x1 - c.x0 < 0.9 || c.z1 - c.z0 < 0.9),
    );
  }
}
