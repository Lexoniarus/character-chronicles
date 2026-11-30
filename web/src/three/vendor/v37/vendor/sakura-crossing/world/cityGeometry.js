import * as THREE from 'three';

/** Clip triangles, including interpolated UVs/vertex colours, outside an XZ
 * rectangle. This opens real terrain/kerb geometry instead of hiding it with
 * asphalt. Meshes can be transformed; clipping is evaluated in world space.
 */
export function cutRectangle(mesh, rect) {
  const original = mesh.geometry;
  if (!original?.attributes.position) return false;
  mesh.updateWorldMatrix(true, false);
  const bounds = new THREE.Box3().setFromObject(mesh);
  if (rect.frame) {
    const f = rect.frame;
    const corners = [
      [rect.x0, rect.z0],
      [rect.x0, rect.z1],
      [rect.x1, rect.z0],
      [rect.x1, rect.z1],
    ].map(([u, v]) => [f.x + u * f.nz + v * f.nx, f.z - u * f.nx + v * f.nz]);
    if (
      bounds.max.x <= Math.min(...corners.map((p) => p[0])) ||
      bounds.min.x >= Math.max(...corners.map((p) => p[0])) ||
      bounds.max.z <= Math.min(...corners.map((p) => p[1])) ||
      bounds.min.z >= Math.max(...corners.map((p) => p[1]))
    )
      return false;
  }
  if (
    !rect.frame &&
    (bounds.max.x <= rect.x0 ||
      bounds.min.x >= rect.x1 ||
      bounds.max.z <= rect.z0 ||
      bounds.min.z >= rect.z1)
  )
    return false;
  if (mesh.isInstancedMesh) {
    original.computeBoundingBox();
    const matrix = new THREE.Matrix4(),
      combined = new THREE.Matrix4(),
      color = new THREE.Color();
    let kept = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      combined.multiplyMatrices(mesh.matrixWorld, matrix);
      const b = original.boundingBox.clone().applyMatrix4(combined);
      let x0 = b.min.x,
        x1 = b.max.x,
        z0 = b.min.z,
        z1 = b.max.z;
      if (rect.frame) {
        const f = rect.frame;
        const p = [
          [x0, z0],
          [x0, z1],
          [x1, z0],
          [x1, z1],
        ].map(([x, z]) => {
          const dx = x - f.x,
            dz = z - f.z;
          return [dx * f.nz - dz * f.nx, dx * f.nx + dz * f.nz];
        });
        x0 = Math.min(...p.map((v) => v[0]));
        x1 = Math.max(...p.map((v) => v[0]));
        z0 = Math.min(...p.map((v) => v[1]));
        z1 = Math.max(...p.map((v) => v[1]));
      }
      if (x0 < rect.x1 && x1 > rect.x0 && z0 < rect.z1 && z1 > rect.z0) continue;
      if (kept !== i) {
        mesh.setMatrixAt(kept, matrix);
        if (mesh.instanceColor) {
          mesh.getColorAt(i, color);
          mesh.setColorAt(kept, color);
        }
      }
      kept++;
    }
    mesh.count = kept;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    return true;
  }
  const source = original.index ? original.toNonIndexed() : original;
  const attrs = Object.entries(source.attributes);
  const output = Object.fromEntries(attrs.map(([key]) => [key, []]));
  const pos = new THREE.Vector3();
  const vertex = (i) => {
    const values = Object.fromEntries(
      attrs.map(([key, a]) => [
        key,
        Array.from({ length: a.itemSize }, (_, j) => a.array[i * a.itemSize + j]),
      ]),
    );
    pos.fromArray(values.position).applyMatrix4(mesh.matrixWorld);
    if (rect.frame) {
      const f = rect.frame,
        dx = pos.x - f.x,
        dz = pos.z - f.z;
      return { values, y: pos.y, x: dx * f.nz - dz * f.nx, z: dx * f.nx + dz * f.nz };
    }
    return { values, y: pos.y, x: pos.x, z: pos.z };
  };
  const lerp = (a, b, t) => ({
    y: a.y + (b.y - a.y) * t,
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    values: Object.fromEntries(
      attrs.map(([key]) => [
        key,
        a.values[key].map((v, j) => v + (b.values[key][j] - v) * t),
      ]),
    ),
  });
  function split(poly, axis, edge, direction) {
    const inside = [],
      outside = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const ai = (a[axis] - edge) * direction >= 0;
      const bi = (b[axis] - edge) * direction >= 0;
      (ai ? inside : outside).push(a);
      if (ai !== bi) {
        const p = lerp(a, b, (edge - a[axis]) / (b[axis] - a[axis]));
        inside.push(p);
        outside.push(p);
      }
    }
    return [inside, outside];
  }
  function emit(poly) {
    for (let i = 1; i < poly.length - 1; i++) {
      const a = poly[0].values.position,
        b = poly[i].values.position,
        c = poly[i + 1].values.position;
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        uz = b[2] - a[2],
        vx = c[0] - a[0],
        vy = c[1] - a[1],
        vz = c[2] - a[2];
      // Repeated adjacent cuts share edges. Do not re-triangulate their
      // zero-area boundary fragments: those otherwise multiply exponentially.
      if (
        (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2 <
        1e-12
      )
        continue;
      for (const v of [poly[0], poly[i], poly[i + 1]])
        for (const [key] of attrs) output[key].push(...v.values[key]);
    }
  }
  for (let i = 0; i < source.attributes.position.count; i += 3) {
    let poly = [vertex(i), vertex(i + 1), vertex(i + 2)];
    if (rect.minY !== undefined) {
      const [above, below] = split(poly, 'y', rect.minY, 1);
      emit(below);
      poly = above;
    }
    for (const [axis, edge, dir] of [
      ['x', rect.x0, 1],
      ['x', rect.x1, -1],
      ['z', rect.z0, 1],
      ['z', rect.z1, -1],
    ]) {
      if (poly.length < 3) break;
      const [inside, outside] = split(poly, axis, edge, dir);
      emit(outside);
      poly = inside;
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [key, attr] of attrs)
    geometry.setAttribute(
      key,
      new THREE.Float32BufferAttribute(output[key], attr.itemSize),
    );
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  mesh.geometry = geometry;
  if (source !== original) source.dispose();
  original.dispose();
  return true;
}

/** Sample a visible ribbon and publish the SAME top surface to heightAt. */
export function surface(
  ctx,
  id,
  rect,
  height,
  material,
  step = 0.4,
  axis = 'z',
  exact = false,
) {
  if (exact) {
    const nx = Math.max(1, Math.ceil((rect.x1 - rect.x0) / step)),
      nz = Math.max(1, Math.ceil((rect.z1 - rect.z0) / step)),
      positions = [];
    for (let ix = 0; ix < nx; ix++)
      for (let iz = 0; iz < nz; iz++) {
        const x0 = rect.x0 + ((rect.x1 - rect.x0) * ix) / nx,
          x1 = rect.x0 + ((rect.x1 - rect.x0) * (ix + 1)) / nx;
        const z0 = rect.z0 + ((rect.z1 - rect.z0) * iz) / nz,
          z1 = rect.z0 + ((rect.z1 - rect.z0) * (iz + 1)) / nz;
        for (const [x, z] of [
          [x0, z0],
          [x0, z1],
          [x1, z0],
          [x1, z0],
          [x0, z1],
          [x1, z1],
        ])
          positions.push(x, height(x, z), z);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = id;
    mesh.receiveShadow = true;
    mesh.userData.citySurface = true;
    ctx.add(mesh);
    ctx.platform({
      ...rect,
      top: height((rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2),
      topAt: height,
      citySurface: id,
    });
    return mesh;
  }
  const lo = axis === 'z' ? rect.z0 : rect.x0;
  const hi = axis === 'z' ? rect.z1 : rect.x1;
  const samples = [
    height(rect.x0, rect.z0),
    height(rect.x1, rect.z1),
    height(rect.x0, rect.z1),
    height(rect.x1, rect.z0),
    height((rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2),
  ];
  const level = samples.every((y) => Math.abs(y - samples[0]) < 1e-9);
  const count = level ? 1 : Math.max(1, Math.ceil((hi - lo) / step));
  const positions = [];
  for (let i = 0; i < count; i++) {
    const a = lo + ((hi - lo) * i) / count,
      b = lo + ((hi - lo) * (i + 1)) / count;
    const r = axis === 'z' ? { ...rect, z0: a, z1: b } : { ...rect, x0: a, x1: b };
    for (const [x, z] of [
      [r.x0, r.z0],
      [r.x0, r.z1],
      [r.x1, r.z0],
      [r.x1, r.z0],
      [r.x0, r.z1],
      [r.x1, r.z1],
    ]) {
      positions.push(x, height(x, z), z);
    }
    // Ramp platforms are sub-centimetre steps; visible geometry stays smooth.
    ctx.platform({
      x0: r.x0 - 0.0001,
      x1: r.x1 + 0.0001,
      z0: r.z0 - 0.0001,
      z1: r.z1 + 0.0001,
      top: height((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2),
      citySurface: id,
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = id;
  mesh.receiveShadow = true;
  mesh.userData.citySurface = true;
  ctx.add(mesh);
  return mesh;
}
