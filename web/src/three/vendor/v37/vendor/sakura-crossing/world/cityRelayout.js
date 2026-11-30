import * as THREE from 'three';
import { cel, flat } from '../core/toon.js';
import { box } from '../core/util.js';
import { groundMats } from './ground.js';
import { groundY, centerX, makeStrip } from './street.js';
import { hillAt } from './hills.js';
import { cutRectangle, surface } from './cityGeometry.js';
import {
  MAIN_STREET,
  BEACH_JUNCTIONS,
  QUARTER_STREET,
  PIER,
  ROAD_TUNNEL,
  PARK_ACCESS,
  HILL_ACCESS,
  STATION_ACCESS,
  CITY_CLEARANCES,
  CITY_LAYOUT_REVISION,
  intersectsRect,
} from './cityLayoutPlan.js';

const clamp = (v) => Math.max(0, Math.min(1, v));
const half = MAIN_STREET.width / 2;
const edge = half + MAIN_STREET.sidewalkWidth;
export function beachRoadSurfaceY() {
  return MAIN_STREET.beach.ground + MAIN_STREET.asphaltRise;
}

/** Subtract old height rectangles along with old visible paving. Otherwise
 * removing a road mesh leaves an invisible ledge in world.heightAt. */
function subtractPlatforms(ctx, rect) {
  const kept = [];
  for (const p of ctx.platforms) {
    if (p.citySurface || !intersectsRect(p, rect)) {
      kept.push(p);
      continue;
    }
    for (const r of [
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
      if (r.x1 > r.x0 && r.z1 > r.z0) kept.push(r);
  }
  ctx.platforms.splice(0, ctx.platforms.length, ...kept);
}

function clearOldPaving(ctx) {
  const beach = { x0: -8.32, x1: 1.52, z0: 58.4, z1: 126.01 };
  const mountain = { x0: -1.92, x1: 7.92, z0: -116, z1: -66 };
  for (const r of [beach, mountain]) {
    for (const object of [...ctx.root.children]) {
      object.updateWorldMatrix(true, true);
      const b = new THREE.Box3().setFromObject(object);
      const ceiling = r === beach ? 0.8 : 1.4;
      if (b.max.y < ceiling && b.min.y > -0.1 && b.max.y > 0.1)
        object.traverse((mesh) => {
          if (mesh.isMesh) cutRectangle(mesh, r);
        });
    }
    subtractPlatforms(ctx, r);
  }
  // The trail crosses before the portal, at road level, with dropped walks.
  for (const object of ctx.root.children.filter((o) => /^trail_main/.test(o.name)))
    cutRectangle(object, { x0: -1.92, x1: 7.92, z0: -99, z1: -97 });
}

function coreJunctions(ctx) {
  const gm = groundMats();
  for (const [id, z, s, outerX, width] of [
    ['ichome', -6.9, -1, -12.4, 2.8],
    ['kawabata', -32.2, 1, 19.4, 3.2],
    ['north-return',45.2,1,1.9,3.4],
  ]) {
    const cx = centerX(z),
      laneX = cx + s * half;
    const r = {
      x0: Math.min(outerX, laneX),
      x1: Math.max(outerX, laneX),
      z0: z - width / 2,
      z1: z + width / 2,
    };
    for (const object of [...ctx.root.children]) {
      if (
        /^(walk|tactile|kerb|edgeline|gutter)/.test(object.name) ||
        object.name === `V36 · ${id}-main-road`
      )
        object.traverse((mesh) => {
          if (mesh.isMesh) cutRectangle(mesh, r);
        });
    }
    subtractPlatforms(ctx, r);
    ctx.cut({ ...r, top: groundY(z), citySurface: `junction-${id}` });
    const roadY = groundY(z) + 0.012,
      oldY = groundY(z) + 0.11;
    horizontal(
      ctx,
      `city-core-junction-${id}`,
      r.x0,
      r.x1,
      z,
      width,
      s < 0 ? oldY : roadY,
      s < 0 ? roadY : oldY,
      gm.asphalt,
    );
    for (const dir of [-1, 1]) {
      const near = z + (dir * width) / 2,
        far = near + dir * 1.2,
        z0 = Math.min(near, far),
        z1 = Math.max(near, far);
      const min = Math.min(centerX(z0), centerX(z1)),
        max = Math.max(centerX(z0), centerX(z1));
      const cut = {
        x0: min + (s < 0 ? -edge - 0.23 : half - 0.01),
        x1: max + (s < 0 ? -half + 0.01 : edge + 0.23),
        z0,
        z1,
      };
      for (const object of [...ctx.root.children])
        if (/^(walk|tactile|kerb)/.test(object.name))
          object.traverse((mesh) => {
            if (mesh.isMesh) cutRectangle(mesh, cut);
          });
      subtractPlatforms(ctx, cut);
      ctx.cut({ ...cut, top: groundY(z) - 0.02 });
      const height = (x, q) => {
        const joined =
          roadY +
          (oldY - roadY) * clamp(Math.abs(x - laneX) / Math.abs(outerX - laneX));
        const t = clamp(Math.abs(q - near) / 1.2);
        return joined * (1 - t) + (groundY(q) + 0.135) * t;
      };
      const at = (q, outer) => {
        const x = centerX(q) + s * (outer ? edge + 0.22 : half);
        return { x, y: height(x, q) };
      };
      const geometry = makeStrip({
        z0,
        z1,
        step: 0.05,
        a: (q) => at(q, s < 0),
        b: (q) => at(q, s > 0),
      });
      const mesh = new THREE.Mesh(geometry, gm.sidewalk);
      mesh.name = `city-dropped-walk-${id}-${dir}`;
      mesh.userData.citySurface = true;
      mesh.receiveShadow = true;
      ctx.add(mesh);
      for (let q = z0; q < z1; q += 0.05) {
        const end = Math.min(z1, q + 0.05),
          c = centerX((q + end) / 2);
        ctx.platform({
          x0: c + (s < 0 ? -edge - 0.22 : half) - 0.001,
          x1: c + (s < 0 ? -half : edge + 0.22) + 0.001,
          z0: q - 0.0001,
          z1: end + 0.0001,
          top: groundY(z) + 0.135,
          topAt: height,
          citySurface: 'core-dropped-walk',
        });
      }
    }
  }
}

function solid(ctx, id, x0, x1, z0, z1, top, depth, mat, collide = false) {
  const mesh = box(
    x1 - x0,
    depth,
    z1 - z0,
    mat,
    (x0 + x1) / 2,
    top - depth / 2,
    (z0 + z1) / 2,
  );
  mesh.name = id;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.citySurface = true;
  ctx.add(mesh);
  if (collide) ctx.collide(x0, z0, x1, z1, top);
  return mesh;
}

/** Split kerbs and drop the sidewalk at real junction mouths. */
function road(ctx, id, spec, junctions, from = spec.from) {
  const gm = groundMats(),
    { x, to, ground } = spec;
  const asphaltY = ground + MAIN_STREET.asphaltRise;
  const walkY = ground + MAIN_STREET.walkRise;
  surface(
    ctx,
    `${id}-asphalt`,
    { x0: x - half, x1: x + half, z0: from, z1: to },
    () => asphaltY,
    gm.asphalt,
  );
  for (const s of [-1, 1]) {
    const gaps = junctions.filter((j) => j.side === 0 || j.side === s);
    const points = [from, to];
    for (const j of gaps)
      for (const d of [
        -j.width / 2 - 1.2,
        -j.width / 2,
        j.width / 2,
        j.width / 2 + 1.2,
      ]) {
        const z = j.z + d;
        if (z > from && z < to) points.push(z);
      }
    points.sort((a, b) => a - b);
    const height = (_, z) => {
      let rise = 1;
      for (const j of gaps)
        rise = Math.min(rise, clamp((Math.abs(z - j.z) - j.width / 2) / 1.2));
      return asphaltY + (walkY - asphaltY) * rise;
    };
    for (let i = 0; i < points.length - 1; i++) {
      const z0 = points[i],
        z1 = points[i + 1],
        mid = (z0 + z1) / 2;
      if (gaps.some((j) => Math.abs(mid - j.z) < j.width / 2)) continue;
      surface(
        ctx,
        `${id}-walk-${s}-${i}`,
        {
          x0: x + (s < 0 ? -edge : half),
          x1: x + (s < 0 ? -half : edge),
          z0,
          z1,
        },
        height,
        gm.sidewalk,
        0.08,
      );
      const boundary = x + s * half;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [
            boundary,
            ground,
            z0,
            boundary,
            height(0, z0),
            z0,
            boundary,
            ground,
            z1,
            boundary,
            ground,
            z1,
            boundary,
            height(0, z0),
            z0,
            boundary,
            height(0, z1),
            z1,
          ],
          3,
        ),
      );
      geo.computeVertexNormals();
      const face = new THREE.Mesh(geo, gm.curb.clone());
      face.material.side = THREE.DoubleSide;
      face.name = `${id}-kerb-${s}-${i}`;
      face.userData.citySurface = true;
      ctx.add(face);
      surface(
        ctx,
        `${id}-walkedge-${s}-${i}`,
        {
          x0: x + (s < 0 ? -edge - 0.22 : edge),
          x1: x + (s < 0 ? -edge : edge + 0.22),
          z0,
          z1,
        },
        height,
        gm.sidewalkAlt,
        0.08,
      );
    }
  }
}

function horizontal(ctx, id, x0, x1, z, width, y0, y1, material) {
  return surface(
    ctx,
    id,
    { x0, x1, z0: z - width / 2, z1: z + width / 2 },
    (x) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0),
    material,
    0.08,
    'x',
  );
}

function quarter(ctx) {
  const gm = groundMats(),
    q = QUARTER_STREET,
    x = MAIN_STREET.beach.x;
  const roadY = beachRoadSurfaceY(),
    walkY = 0.585;
  horizontal(
    ctx,
    'city-quarter-west',
    q.westStart,
    x - half,
    q.z,
    q.westWidth,
    0.56,
    roadY,
    gm.asphalt,
  );
  horizontal(
    ctx,
    'city-quarter-east',
    x + half,
    q.eastEnd,
    q.z,
    q.eastWidth,
    roadY,
    roadY,
    gm.asphalt,
  );
  for (const s of [-1, 1]) {
    horizontal(
      ctx,
      `city-quarter-walk-west-${s}`,
      -12.6,
      x - edge,
      q.z + s * (q.westWidth / 2 + q.sidewalkWidth / 2),
      q.sidewalkWidth,
      0.585,
      walkY,
      gm.sidewalk,
    );
    horizontal(
      ctx,
      `city-quarter-walk-west-seam-${s}`,
      q.westStart,
      -12.6,
      q.z + s * (q.westWidth / 2 + 0.7),
      1.4,
      0.585,
      0.585,
      gm.sidewalk,
    );
    horizontal(
      ctx,
      `city-quarter-walk-east-${s}`,
      x + edge,
      q.eastEnd,
      q.z + s * (q.eastWidth / 2 + q.sidewalkWidth / 2),
      q.sidewalkWidth,
      walkY,
      walkY,
      gm.sidewalk,
    );
    surface(
      ctx,
      `city-quarter-corner-${s}`,
      {
        x0: x + half,
        x1: x + edge,
        z0: q.z + (s < 0 ? -q.westWidth / 2 : q.eastWidth / 2),
        z1: q.z + (s < 0 ? -q.eastWidth / 2 : q.westWidth / 2),
      },
      () => roadY,
      gm.asphalt,
    );
  }
  for (const r of [
    { id: 'nagaya-forecourt', x0: 10.5, x1: 21.5, z0: 95.45, z1: 97.3 },
    { id: 'corp-entrance', x0: 22.2, x1: 24, z0: 95.45, z1: 97.4 },
    { id: 'attic-entrance', x0: 41.1, x1: 42.9, z0: 95.45, z1: 96.7 },
    { id: 'park-north', x0: 39, x1: 41, z0: PARK_ACCESS.northZ, z1: 87.75 },
    { id: 'park-south', x0: 39, x1: 41, z0: 77.25, z1: 79.5 },
    { id: 'park-gate', x0: 39, x1: 41, z0: 77.25, z1: 81.0 },
  ])
    surface(ctx, `city-${r.id}`, r, () => walkY, gm.sidewalk);
}

function pier(ctx) {
  const gm = groundMats(),
    p = PIER;
  surface(
    ctx,
    'city-strand-plaza',
    { x0: p.x - edge, x1: p.x + edge, z0: 126, z1: 134 },
    () => p.plazaTop,
    gm.sidewalk,
  );
  surface(
    ctx,
    'city-strand-arrival',
    { x0: p.x - half, x1: p.x + half, z0: 123, z1: 126 },
    (_, z) =>
      beachRoadSurfaceY() + ((p.plazaTop - beachRoadSurfaceY()) * (z - 123)) / 3,
    gm.asphalt,
    0.08,
  );
  const timber = cel({ color: 0x9c7f5e, bands: 3, tint: 0x5c5680 });
  const deckY = (z) =>
    p.plazaTop + (p.top - p.plazaTop) * clamp((z - p.from) / (p.rampEnd - p.from));
  cutRectangle(
    ctx.root.children.find((o) => o.name === 'city-strand-plaza'),
    { x0: p.x - p.width / 2, x1: p.x + p.width / 2, z0: p.from, z1: 134.01 },
  );
  surface(
    ctx,
    'city-pier-deck',
    {
      x0: p.x - p.width / 2,
      x1: p.x + p.width / 2,
      z0: p.from,
      z1: p.to - p.headDepth / 2,
    },
    (_, z) => deckY(z),
    timber,
    0.08,
  );
  solid(
    ctx,
    'city-pier-head',
    p.x - p.headWidth / 2,
    p.x + p.headWidth / 2,
    p.to - p.headDepth / 2,
    p.to + p.headDepth / 2,
    p.top,
    0.18,
    timber,
  );
  ctx.platform({
    x0: p.x - p.headWidth / 2,
    x1: p.x + p.headWidth / 2,
    z0: p.to - p.headDepth / 2,
    z1: p.to + p.headDepth / 2,
    top: p.top,
    citySurface: 'pier-head',
  });
  const rail = (id, x0, x1, z0, z1, top) => {
    solid(ctx, id, x0, x1, z0, z1, top + 1.05, 0.08, timber);
    ctx.collide(x0, z0, x1, z1, top + 1.05);
  };
  for (const s of [-1, 1]) {
    const x = p.x + s * (p.width / 2 - 0.06);
    for (let z = p.from; z < 155; z += 2) {
      const end = Math.min(155, z + 2),
        y = deckY((z + end) / 2);
      rail('city-pier-railing', x - 0.05, x + 0.05, z, end, y);
      solid(
        ctx,
        'city-pier-post',
        x - 0.06,
        x + 0.06,
        z,
        z + 0.12,
        y + 1.09,
        1.18,
        timber,
      );
    }
    const hx = p.x + s * (p.headWidth / 2 - 0.06);
    rail('city-pier-head-rail', hx - 0.05, hx + 0.05, 155, 161, p.top);
    const [a, b] = s < 0 ? [p.x - 4, p.x - 1.8] : [p.x + 1.8, p.x + 4];
    rail('city-pier-head-return', a, b, 155, 155.1, p.top);
  }
  rail('city-pier-end', p.x - 4, p.x + 4, 160.9, 161, p.top);
  for (let z = 136; z <= 158; z += 5)
    for (const s of [-1, 1])
      solid(
        ctx,
        'city-pier-pile',
        p.x + s * 1.25 - 0.12,
        p.x + s * 1.25 + 0.12,
        z - 0.12,
        z + 0.12,
        0.65,
        1.5,
        timber,
      );
  return { from: p.from, to: p.to, width: p.width, pedestrian: true };
}

function tunnel(ctx) {
  const gm = groundMats(),
    t = ROAD_TUNNEL,
    floor = MAIN_STREET.mountain.ground;
  const inner = edge + 0.22;
  for (const s of [-1, 1]) {
    solid(
      ctx,
      'city-tunnel-wall',
      t.x + (s < 0 ? -t.outerHalf : inner),
      t.x + (s < 0 ? -inner : t.outerHalf),
      t.endZ,
      t.portalZ,
      t.roofTop,
      t.roofTop - floor,
      gm.concreteDark,
      true,
    );
  }
  solid(
    ctx,
    'city-tunnel-roof',
    t.x - t.outerHalf,
    t.x + t.outerHalf,
    t.endZ,
    t.portalZ,
    t.roofTop,
    t.roofTop - floor - t.clearHeight,
    gm.concreteDark,
  );
  ctx.platform({
    x0: t.x - t.outerHalf,
    x1: t.x + t.outerHalf,
    z0: t.endZ,
    z1: t.portalZ,
    top: t.roofTop,
    citySurface: 'tunnel-roof',
  });
  const dark = flat({ color: 0x12121c, side: THREE.DoubleSide });
  solid(
    ctx,
    'city-tunnel-back',
    t.x - inner,
    t.x + inner,
    t.endZ,
    t.endZ + 0.18,
    floor + t.clearHeight,
    t.clearHeight,
    dark,
    true,
  );
  for (let i = 0; i < 8; i++) {
    const z = t.portalZ - i - 0.5;
    const shade = flat({
      color: new THREE.Color(0x77737e).multiplyScalar(1 - 0.105 * i),
      side: THREE.DoubleSide,
    });
    solid(
      ctx,
      'city-tunnel-lining',
      t.x - inner,
      t.x - inner + 0.025,
      z - 0.5,
      z + 0.5,
      floor + t.clearHeight,
      t.clearHeight,
      shade,
    );
    solid(
      ctx,
      'city-tunnel-lining',
      t.x + inner - 0.025,
      t.x + inner,
      z - 0.5,
      z + 0.5,
      floor + t.clearHeight,
      t.clearHeight,
      shade,
    );
    solid(
      ctx,
      'city-tunnel-ceiling',
      t.x - inner,
      t.x + inner,
      z - 0.5,
      z + 0.5,
      floor + t.clearHeight + 0.025,
      0.025,
      shade,
    );
    const shadow = new THREE.MeshBasicMaterial({
      color: 0x101018,
      transparent: true,
      opacity: (i / 8) * 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      side: THREE.DoubleSide,
    });
    for (const [x0, x1, rise] of [
      [t.x - half, t.x + half, 0.012],
      [t.x - inner, t.x - half, 0.135],
      [t.x + half, t.x + inner, 0.135],
    ])
      solid(
        ctx,
        'city-tunnel-shadow',
        x0,
        x1,
        z - 0.5,
        z + 0.5,
        floor + rise + 0.001,
        0.001,
        shadow,
      );
  }
  const rock = cel({ color: 0xa39daf, bands: 3, tint: 0x655d80 });
  const roofHeight = (x, z) =>
    t.roofTop +
    0.02 +
    Math.max(0, floor + hillAt(x, z) - t.roofTop - 0.02) * clamp((t.portalZ - z) / 5);
  const capVertices = [];
  for (let z = t.endZ; z < t.portalZ; z += 2) {
    const z1 = Math.min(t.portalZ, z + 2);
    for (let x = t.x - t.outerHalf; x < t.x + t.outerHalf; x += 2) {
      const x1 = Math.min(t.x + t.outerHalf, x + 2);
      for (const [px, pz] of [
        [x, z],
        [x, z1],
        [x1, z],
        [x1, z],
        [x, z1],
        [x1, z1],
      ])
        capVertices.push(px, roofHeight(px, pz), pz);
    }
  }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(capVertices, 3));
  cap.computeVertexNormals();
  const capMesh = new THREE.Mesh(cap, rock);
  capMesh.name = 'city-tunnel-rock-cap';
  capMesh.userData.citySurface = true;
  ctx.add(capMesh);
  ctx.platform({
    x0: t.x - t.outerHalf,
    x1: t.x + t.outerHalf,
    z0: t.endZ,
    z1: t.portalZ,
    top: t.roofTop,
    citySurface: 'tunnel-rock-cap',
    topAt(x, z) {
      const x0 = t.x - t.outerHalf + Math.floor((x - t.x + t.outerHalf) / 2) * 2;
      const z0 = t.endZ + Math.floor((z - t.endZ) / 2) * 2;
      const x1 = Math.min(t.x + t.outerHalf, x0 + 2),
        z1 = Math.min(t.portalZ, z0 + 2);
      const u = (x - x0) / (x1 - x0),
        v = (z - z0) / (z1 - z0);
      const a = roofHeight(x0, z0),
        b = roofHeight(x0, z1),
        c = roofHeight(x1, z0),
        d = roofHeight(x1, z1);
      return u + v <= 1
        ? a + (b - a) * v + (c - a) * u
        : d + (b - d) * (1 - u) + (c - d) * (1 - v);
    },
  });
  for (const s of [-1, 1]) {
    const positions = [];
    const stops = [t.endZ, -112, t.portalZ, -105, -102, t.approachZ];
    for (let i = 0; i < stops.length - 1; i++) {
      const z = stops[i],
        z1 = stops[i + 1],
        xi = t.x + s * t.outerHalf,
        xo = xi + s * 4;
      const roofSection = z1 <= t.portalZ;
      const innerY = (q) => (roofSection ? roofHeight(xi, q) : floor);
      const outerY = (q) => floor + hillAt(xo, q) - 0.015;
      const a = innerY(z),
        b = innerY(z1),
        c = outerY(z),
        d = outerY(z1);
      const stairsLength = Math.hypot(
        HILL_ACCESS.to[0] - HILL_ACCESS.from[0],
        HILL_ACCESS.to[1] - HILL_ACCESS.from[1],
      );
      const nx = (HILL_ACCESS.to[0] - HILL_ACCESS.from[0]) / stairsLength;
      const nz = (HILL_ACCESS.to[1] - HILL_ACCESS.from[1]) / stairsLength;
      ctx.platform({
        x0: Math.min(xi, xo),
        x1: Math.max(xi, xo),
        z0: z,
        z1,
        top: Math.max(a, b, c, d),
        terrain: true,
        citySurface: 'tunnel-rock-shoulder',
        contains(x, q) {
          const dx = x - HILL_ACCESS.from[0],
            dz = q - HILL_ACCESS.from[1];
          const u = dx * nz - dz * nx,
            v = dx * nx + dz * nz;
          return Math.abs(u) > HILL_ACCESS.width / 2 || v < 0 || v > stairsLength;
        },
        topAt(x, q) {
          const u = (x - xi) / (xo - xi),
            v = (q - z) / (z1 - z);
          return u + v <= 1
            ? a + (b - a) * v + (c - a) * u
            : d + (b - d) * (1 - u) + (c - d) * (1 - v);
        },
      });
      for (const v of [
        [xi, innerY(z), z],
        [xi, innerY(z1), z1],
        [xo, outerY(z), z],
        [xo, outerY(z), z],
        [xi, innerY(z1), z1],
        [xo, outerY(z1), z1],
      ])
        positions.push(...v);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, rock.clone());
    mesh.material.side = THREE.DoubleSide;
    mesh.name = 'city-tunnel-rock-shoulder';
    mesh.userData.citySurface = true;
    ctx.add(mesh);
    // Close the triangular gap between the roof-height hillside and the
    // excavated approach at the portal. Without this wing the cap floats.
    const xi = t.x + s * t.outerHalf,
      xo = xi + s * 4,
      z = t.portalZ;
    const wing = new THREE.BufferGeometry();
    wing.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [xi, floor, z, xi, roofHeight(xi, z), z, xo, floor + hillAt(xo, z) - 0.015, z],
        3,
      ),
    );
    wing.computeVertexNormals();
    const facade = new THREE.Mesh(wing, rock.clone());
    facade.material.side = THREE.DoubleSide;
    facade.name = 'city-tunnel-wing';
    facade.userData.citySurface = true;
    ctx.add(facade);
  }
  return { portal: [t.x, t.portalZ], end: [t.x, t.endZ], functionalExit: false };
}

function hillStairs(ctx) {
  const a = HILL_ACCESS.from,
    b = HILL_ACCESS.to,
    w = HILL_ACCESS.width;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const nx = (b[0] - a[0]) / len,
    nz = (b[1] - a[1]) / len;
  const y0 = MAIN_STREET.mountain.ground,
    y1 = groundY(b[1]) + hillAt(...b);
  const count = Math.ceil((y1 - y0) / HILL_ACCESS.maximumRise),
    run = len / count;
  const frame = { x: a[0], z: a[1], nx, nz };
  for (const object of [...ctx.root.children])
    if (/^hill|^trail_main|^city-tunnel-rock-shoulder/.test(object.name))
      object.traverse((mesh) => {
        if (mesh.isMesh)
          cutRectangle(mesh, { x0: -w / 2, x1: w / 2, z0: 0, z1: len, frame });
      });
  const material = cel({ color: 0x9c7f5e, bands: 3, tint: 0x5c5680 });
  for (let i = 0; i < count; i++) {
    const d = run * (i + 0.5),
      x = a[0] + nx * d,
      z = a[1] + nz * d;
    const top = y0 + ((y1 - y0) * (i + 1)) / count;
    const mesh = box(
      w,
      top - y0 + 0.05,
      run + 0.002,
      material,
      x,
      (top + y0 - 0.05) / 2,
      z,
    );
    mesh.rotation.y = Math.atan2(nx, nz);
    mesh.name = 'city-hill-tread';
    mesh.userData.citySurface = true;
    mesh.receiveShadow = true;
    ctx.add(mesh);
    const hx = (Math.abs(nz) * w) / 2 + (Math.abs(nx) * run) / 2;
    const hz = (Math.abs(nx) * w) / 2 + (Math.abs(nz) * run) / 2;
    const contains = (px, pz) =>
      Math.abs((px - x) * nz - (pz - z) * nx) <= w / 2 + 0.0001 &&
      Math.abs((px - x) * nx + (pz - z) * nz) <= run / 2 + 0.0001;
    const bounds = {
      x0: x - hx - 0.0001,
      x1: x + hx + 0.0001,
      z0: z - hz - 0.0001,
      z1: z + hz + 0.0001,
      contains,
    };
    ctx.cut({ ...bounds, top: y0, citySurface: 'hill-stairs-cut' });
    ctx.platform({ ...bounds, top, citySurface: 'hill-stairs' });
  }
}

function excavate(ctx) {
  const t = ROAD_TUNNEL;
  const cut = {
    x0: t.x - t.outerHalf,
    x1: t.x + t.outerHalf,
    z0: t.endZ,
    z1: t.approachZ,
  };
  const landscapeCut = { ...cut, x0: cut.x0 - 4, x1: cut.x1 + 4 };
  for (const object of [...ctx.root.children])
    if (/^hill|^urayamaToeKerb/.test(object.name))
      object.traverse((mesh) => {
        if (mesh.isMesh) cutRectangle(mesh, landscapeCut);
      });
  ctx.cut({
    ...landscapeCut,
    top: MAIN_STREET.mountain.ground,
    citySurface: 'tunnel-cut',
  });
}

/** V37 integration entry: the complete approved local city revision. */
export function buildBeachRoad(ctx) {
  const oldJoins = BEACH_JUNCTIONS.map((j) => ({
    ...j,
    leftHeight: ctx.groundAt(-3.4 - edge - 0.23, j.z),
    rightHeight: ctx.groundAt(-3.4 + edge + 0.23, j.z),
  }));
  clearOldPaving(ctx);
  coreJunctions(ctx);
  excavate(ctx);
  road(ctx, 'city-beach-main', MAIN_STREET.beach, BEACH_JUNCTIONS, 58.4);
  cutRectangle(
    ctx.root.children.find((o) => o.name === 'city-beach-main-asphalt'),
    { x0: -6.551, x1: -0.249, z0: 123, z1: 126.01 },
  );
  road(ctx, 'city-mountain-main', MAIN_STREET.mountain, [
    { side: 1, z: -90.25, width: 4.4 },
    { side: 0, z: -98, width: 2 },
  ]);
  quarter(ctx);
  const gm = groundMats();
  surface(
    ctx,
    'city-station-access',
    STATION_ACCESS,
    () => STATION_ACCESS.top,
    gm.sidewalk,
  );
  for (const j of oldJoins.filter((j) => j.id !== 'quarter')) {
    const x = MAIN_STREET.beach.x;
    if (j.side <= 0)
      horizontal(
        ctx,
        `city-mouth-${j.id}-west`,
        x - edge - 0.22,
        x - half,
        j.z,
        j.width,
        j.leftHeight,
        beachRoadSurfaceY(),
        gm.asphalt,
      );
    if (j.side >= 0)
      horizontal(
        ctx,
        `city-mouth-${j.id}-east`,
        x + half,
        x + edge + 0.22,
        j.z,
        j.width,
        beachRoadSurfaceY(),
        j.rightHeight,
        gm.asphalt,
      );
  }
  horizontal(
    ctx,
    'city-mountain-side-road',
    3 + half,
    // clearOldPaving excavates through x=7.92. Overlap the surviving lane,
    // rather than ending inside the cleared strip and leaving a grass seam.
    8.2,
    -90.25,
    4.4,
    1.062,
    1.13,
    gm.asphalt,
  );
  for (const [x0, x1] of [
    [-1.7, -0.15],
    [6.15, 7.7],
  ])
    horizontal(ctx, 'city-trail-crossing', x0, x1, -98, 2, 1.062, 1.062, gm.asphalt);
  for (const e of ctx.root.userData.cityEntrances ?? []) {
    horizontal(
      ctx,
      `city-${e.id}-entrance`,
      Math.min(e.curbX, e.facadeX),
      Math.max(e.curbX, e.facadeX),
      e.z,
      1.5,
      e.side < 0 ? e.baseY : e.streetY,
      e.side < 0 ? e.streetY : e.baseY,
      gm.sidewalk,
    );
  }
  const report = {
    revision: CITY_LAYOUT_REVISION,
    width: MAIN_STREET.width,
    sidewalkWidth: MAIN_STREET.sidewalkWidth,
    pier: pier(ctx),
    tunnel: tunnel(ctx),
  };
  hillStairs(ctx);
  ctx.root.userData.cityRelayout = report;
  return report;
}

export function auditCityLayout(ctx) {
  const conflicts = [];
  for (const route of [...CITY_CLEARANCES, ...(ctx.root.userData.cityEntrances ?? [])])
    for (const c of ctx.colliders)
      if (
        intersectsRect(route, c) &&
        c.top > (route.z0 < -60 ? 1.25 : 0.8) &&
        !(route.id === 'mountain-main' && c.z1 <= ROAD_TUNNEL.endZ + 0.2)
      )
        conflicts.push({ route: route.id, ...c });
  ctx.root.userData.cityRelayout.conflicts = conflicts;
  return conflicts;
}
