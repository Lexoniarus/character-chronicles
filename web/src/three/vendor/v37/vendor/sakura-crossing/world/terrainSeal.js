/**
 * Seal a heightfield patch into a closed, consistently wound volume.
 *
 * A single-sided PlaneGeometry is invisible from behind. DoubleSide only masks
 * the problem: at the trimmed mountain rim the underside is still an open hole.
 * Duplicate the surface at a buried datum, reverse the lower triangles, and
 * build downward-facing edge walls for every boundary of the surviving mesh.
 * This module has no Three.js dependency so its manifold is testable offline.
 */
export function sealTerrainMesh(positions, colors, triangles, bottomY = -18) {
  if (positions.length !== colors.length || positions.length % 3 !== 0 ||
    !Number.isFinite(bottomY)) throw new RangeError('Invalid terrain vertices.');
  if (triangles.length % 3 !== 0) throw new RangeError('Invalid terrain triangles.');
  const count = positions.length / 3;
  const outputPositions = Array.from(positions);
  const outputColors = Array.from(colors);
  const darkStone = [0.26, 0.285, 0.30];
  for (let i = 0; i < count; i++) {
    outputPositions.push(positions[3 * i], bottomY, positions[3 * i + 2]);
    outputColors.push(...darkStone);
  }
  const indices = [];
  const edgeCount = new Map();
  const registerEdge = (a, b) => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    const entry = edgeCount.get(key);
    if (entry) entry.count++;
    else edgeCount.set(key, { a, b, count: 1 });
  };
  for (let i = 0; i < triangles.length; i += 3) {
    const a = triangles[i]; const b = triangles[i + 1]; const c = triangles[i + 2];
    if (![a, b, c].every((index) => Number.isInteger(index) && index >= 0 && index < count)) {
      throw new RangeError('Terrain triangle references a missing vertex.');
    }
    indices.push(a, b, c, count + a, count + c, count + b);
    registerEdge(a, b); registerEdge(b, c); registerEdge(c, a);
  }
  let boundaryEdges = 0;
  for (const edge of edgeCount.values()) {
    if (edge.count === 2) continue;
    if (edge.count !== 1) throw new RangeError('Non-manifold terrain surface.');
    const { a, b } = edge;
    indices.push(a, count + a, count + b, a, count + b, b);
    boundaryEdges++;
  }
  return {
    positions: new Float32Array(outputPositions),
    colors: new Float32Array(outputColors),
    indices,
    boundaryEdges,
  };
}
