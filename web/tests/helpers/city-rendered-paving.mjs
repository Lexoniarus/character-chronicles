import * as THREE from 'three';
import { PAL } from '../../src/three/vendor/v37/vendor/sakura-crossing/core/palette.js';
import { centerX } from '../../src/three/vendor/v37/vendor/sakura-crossing/world/street.js';

/** Conservative ground-level audit from rendered triangles, not height AABBs.
 * Roads and pedestrian paving are kept separate. A route through asphalt does
 * not prove that a continuous sidewalk exists. Dirt/grass are not made paving.
 */
export function renderedPavingConnectivity(world, targets, { step = 0.25 } = {}) {
  const x0 = -90,
    z0 = -118,
    cols = Math.ceil(220 / step),
    rows = Math.ceil(282 / step);
  const count = cols * rows;
  const roadColors = new Set([PAL.road, PAL.roadWorn, PAL.roadDark]);
  const footColors = new Set([
    PAL.sidewalk,
    PAL.sidewalkAlt,
    PAL.concrete,
    PAL.concreteMid,
    PAL.concreteDark,
    PAL.gravel,
    PAL.stone,
    PAL.stoneDark,
    PAL.stoneWarm,
    PAL.curb,
  ]);
  const terrain = new Float32Array(count),
    road = new Float32Array(count),
    foot = new Float32Array(count);
  terrain.fill(-999);
  road.fill(-999);
  foot.fill(-999);
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  const ab = new THREE.Vector3(),
    ac = new THREE.Vector3(),
    normal = new THREE.Vector3();
  let triangles = 0;
  world.root.updateMatrixWorld(true);
  world.root.traverse((mesh) => {
    if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.visible) return;
    const isTerrain = mesh.name === 'terrain';
    const geometry = mesh.geometry,
      position = geometry.attributes.position,
      index = geometry.index;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const n = index ? index.count : position.count;
    for (let k = 0; k < n; k += 3) {
      const group = geometry.groups.find((g) => k >= g.start && k < g.start + g.count);
      const mat =
        materials[Array.isArray(mesh.material) ? (group?.materialIndex ?? 0) : 0];
      if (!mat || mat.transparent || (!isTerrain && mat.map)) continue;
      const color = mat.color?.getHex();
      const isRoad = roadColors.has(color),
        isFoot = footColors.has(color);
      if (!isRoad && !isFoot && !isTerrain) continue;
      a.fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(
        mesh.matrixWorld,
      );
      b.fromBufferAttribute(position, index ? index.getX(k + 1) : k + 1).applyMatrix4(
        mesh.matrixWorld,
      );
      c.fromBufferAttribute(position, index ? index.getX(k + 2) : k + 2).applyMatrix4(
        mesh.matrixWorld,
      );
      normal.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a)).normalize();
      if (
        normal.y < 0.7 ||
        (!isTerrain && Math.min(a.y, b.y, c.y) > 2.05) ||
        Math.max(a.y, b.y, c.y) < -0.1
      )
        continue;
      const den = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (Math.abs(den) < 1e-9) continue;
      triangles++;
      const ix0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - x0) / step));
      const ix1 = Math.min(cols - 1, Math.floor((Math.max(a.x, b.x, c.x) - x0) / step));
      const iz0 = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - z0) / step));
      const iz1 = Math.min(rows - 1, Math.floor((Math.max(a.z, b.z, c.z) - z0) / step));
      const dest = isTerrain ? terrain : isRoad ? road : foot;
      for (let iz = iz0; iz <= iz1; iz++)
        for (let ix = ix0; ix <= ix1; ix++) {
          const x = x0 + ix * step,
            z = z0 + iz * step;
          const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / den;
          const v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / den;
          if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
          const y = u * a.y + v * b.y + (1 - u - v) * c.y;
          const i = iz * cols + ix;
          dest[i] = Math.max(dest[i], y);
        }
    }
  });
  const radius = 0.34,
    bins = new Map();
  for (const v of world.colliders)
    for (let x = Math.floor(v.x0 - radius); x <= Math.floor(v.x1 + radius); x++)
      for (let z = Math.floor(v.z0 - radius); z <= Math.floor(v.z1 + radius); z++) {
        const key = x + ',' + z;
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key).push(v);
      }
  const levels = new Float32Array(count);
  levels.fill(-999);
  const crossings =
    world.root.userData.cityAccess?.surfaces.filter((s) => s.kind === 'crossing') ?? [];
  for (let i = 0; i < count; i++) {
    const x = x0 + (i % cols) * step,
      z = z0 + Math.floor(i / cols) * step;
    const crossing = crossings.some(
      (r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1,
    );
    const visible = Math.max(crossing ? road[i] : -999, foot[i]);
    if (visible < -900 || terrain[i] > visible + 0.04) continue;
    if (!world.canWalkAt(x, z)) continue;
    const h = world.heightAt(x, z, 1.5);
    if (Math.abs(visible - h) > 0.035) continue;
    const blocked = (bins.get(Math.floor(x) + ',' + Math.floor(z)) ?? []).some(
      (v) =>
        x > v.x0 - radius &&
        x < v.x1 + radius &&
        z > v.z0 - radius &&
        z < v.z1 + radius &&
        v.top > h + 0.24 &&
        (v.bottom === undefined || v.bottom < h + 1.14),
    );
    if (!blocked) levels[i] = h;
  }
  const nearest = (x, z) => {
    let index = -1,
      distance = Infinity;
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        const ix = Math.round((x - x0) / step) + dx,
          iz = Math.round((z - z0) / step) + dz;
        const i = iz * cols + ix;
        if (ix < 0 || iz < 0 || ix >= cols || iz >= rows || levels[i] < -900) continue;
        const d = Math.hypot(x0 + ix * step - x, z0 + iz * step - z);
        if (d < distance) {
          index = i;
          distance = d;
        }
      }
    return { index, distance };
  };
  const start = nearest(centerX(20) + 3.95, 20),
    visited = new Uint8Array(count),
    queue = [];
  if (start.index >= 0) {
    queue.push(start.index);
    visited[start.index] = 1;
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q],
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
      if (
        nx < 0 ||
        nz < 0 ||
        nx >= cols ||
        nz >= rows ||
        visited[j] ||
        levels[j] < -900
      )
        continue;
      if (Math.abs(levels[j] - levels[i]) > 0.201) continue;
      visited[j] = 1;
      queue.push(j);
    }
  }
  const publicSurfaces = (world.root.userData.cityAccess?.surfaces ?? []).filter(
    (r) => r.kind === 'foot',
  );
  const publicSegments = publicSurfaces.map((r) => {
    let reachable = 0,
      disconnected = 0;
    const examples = [];
    for (
      let z = Math.ceil((r.z0 - z0) / step);
      z <= Math.floor((r.z1 - z0) / step);
      z += 2
    )
      for (
        let x = Math.ceil((r.x0 - x0) / step);
        x <= Math.floor((r.x1 - x0) / step);
        x += 2
      ) {
        if (x < 0 || z < 0 || x >= cols || z >= rows) continue;
        const i = z * cols + x,
          wx = x0 + x * step,
          wz = z0 + z * step;
        if ((r.contains && !r.contains(wx, wz)) || levels[i] < -900 || foot[i] < -900)
          continue;
        if (visited[i]) reachable++;
        else {
          disconnected++;
          if (examples.length < 2) examples.push([wx, wz]);
        }
      }
    return { id: r.id, reachable, disconnected, examples };
  });
  return {
    publicSegments,
    triangles,
    step,
    radius,
    visited: queue.length,
    targets: targets.map((t) => {
      const n = nearest(t.x, t.z);
      return {
        ...t,
        distance: Number.isFinite(n.distance) ? n.distance : null,
        status:
          n.distance > 0.36
            ? 'missing-or-blocked-approach'
            : visited[n.index]
              ? 'reachable'
              : 'disconnected-paving',
      };
    }),
    // Retained for a local diagnostic map; not serialized by callers.
    grid: { x0, z0, cols, rows, step, terrain, road, foot, levels, visited },
  };
}
