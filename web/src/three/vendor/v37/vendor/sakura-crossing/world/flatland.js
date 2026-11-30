import * as THREE from 'three';
import { cel } from '../core/toon.js';
import { groundY, TERRAIN_DROP } from './street.js';
import { hillAt } from './hills.js';
import { sealTerrainMesh } from './terrainSeal.js';
import { cliffPigmentAt } from './cliffPigment.js';
import { COAST, coastlineZAt, coastalFloorY, coastalSandWeight,
  beachCoverageAt } from './coastline.js';
import { mountainRiseAt, mountainFootAt, rearCliffFootAt } from './tunnelMountains.js';
import { FLAT_TERRAIN_BOUNDS, FLAT_WORLD_BOUNDS } from './zoneBoundaries.js';

export { COAST, coastlineZAt, beachCoverageAt, beachWidthAt,
  coastalFloorY, coastalSandWeight } from './coastline.js';
export { mountainRiseAt, mountainFootAt, mountainWalkLimitsAt,
  rearCliffFootAt, rearWalkLimitAt, distanceIntoMountains,
  mountainBandDepthAt, ROCK_RIM_WIDTH } from './tunnelMountains.js';

/**
 * Sakura's authored street/terrain is unchanged inside this rectangle.
 * Outlying V15 placeholder buildings are gone: they made the far fringe look
 * like an accidental second city without streets, districts or context.
 */
export { FLAT_TERRAIN_BOUNDS, FLAT_WORLD_BOUNDS,
  FLAT_PLAYABLE_BOUNDS } from './zoneBoundaries.js';


function ease(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

/**
 * The southern hill finish from V22 is untouched. The two old side skirts now
 * rise steeply beyond the *real* outer tunnel portals, while a small overlap
 * patch joins them to the pre-existing near-field hills. No side is extended.
 * The beach and the far eastern lake retain their original floor underneath.
 */
export function flatSkirtElevation(x, z) {
  if (![x, z].every(Number.isFinite)) throw new RangeError('Unzulässiger Geländepunkt.');
  const datum = groundY(z) - TERRAIN_DROP - 0.02;
  if (z <= FLAT_TERRAIN_BOUNDS.z0) {
    // V26: the old 530 m grass ramp beyond z=-180 is gone. The new rear
    // cliff joins the authored hill edge and rises into solid grey rock.
    // Its first row meets the short interior overlap strip to 3.5 cm.
    const distance = FLAT_TERRAIN_BOUNDS.z0 - z;
    const edgeHill = Math.max(0, hillAt(x, FLAT_TERRAIN_BOUNDS.z0) - 0.035);
    return datum + edgeHill * (1 - ease(distance / 12))
      + mountainRiseAt(x, z);
  }
  // Outside the original terrain square, support the existing hill mesh from
  // below (the lake's east rim in particular reaches almost x=300).
  const side = x <= FLAT_TERRAIN_BOUNDS.x0 || x >= FLAT_TERRAIN_BOUNDS.x1;
  const hillSupport = side ? Math.max(0, hillAt(x, z) - 0.035) : 0;
  return coastalFloorY(x, z, datum + hillSupport) + mountainRiseAt(x, z);
}

/**
 * One stitched terrain surface around the original Sakura hill field.
 * A rectangular grid with a hole for the inhabited core eliminates the open
 * canyons at V27's seven independently sealed skirt intersections.  A narrow
 * underlaid overlap inside the core carries the steep railway rock faces.
 */
export function inConnectedTerrain(x, z) {
  const b = FLAT_TERRAIN_BOUNDS;
  const insideCore = x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
  if (!insideCore) return true;
  // The rounded mountain shoulder can extend 4.5m inward from the old
  // separate feet. A 7.5m buried overlap prevents new gaps at that toe.
  return x < mountainFootAt('west', z) + 7.5
    || x > mountainFootAt('east', z) - 7.5
    || z < rearCliffFootAt(x) + 7.5;
}

export function visibleCliffHeightAt(x, z) {
  const b = FLAT_TERRAIN_BOUNDS;
  if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) {
    return coastalFloorY(x, z, groundY(z) - TERRAIN_DROP - 0.02
      + Math.max(0, hillAt(x, z) - 0.035)) + mountainRiseAt(x, z);
  }
  return flatSkirtElevation(x, z);
}

function skirt(x0, x1, z0, z1, name, mountainPatch = false, unified = false) {
  const width = x1 - x0;
  const depth = z1 - z0;
  const side = x1 <= FLAT_TERRAIN_BOUNDS.x0 || x0 >= FLAT_TERRAIN_BOUNDS.x1;
  const rear = z1 <= FLAT_TERRAIN_BOUNDS.z0;
  const xStep = unified ? 2.35 : mountainPatch ? 1.5 : rear ? 2.0 : side ? 2.8 : 7;
  const zStep = unified ? 2.35 : mountainPatch ? 1.5 : rear ? 1.5 : 4;
  const geometry = new THREE.PlaneGeometry(width, depth,
    Math.max(1, Math.round(width / (z0 >= FLAT_TERRAIN_BOUNDS.z1 ? 2.3 : xStep))),
    Math.max(1, Math.round(depth / zStep)));
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const mountain = mountainRiseAt(x, z);
    // The overlap strip is 3.5 cm below Sakura's walkable hill mesh where it
    // has no extra rise, so the two surfaces never z-fight at the new foot.
    const h = unified ? visibleCliffHeightAt(x, z)
      : mountainPatch
        ? coastalFloorY(x, z, groundY(z) - TERRAIN_DROP - 0.02
          + Math.max(0, hillAt(x, z) - 0.035)) + mountain
        : flatSkirtElevation(x, z);
    positions.setY(i, h);
    // V33: the same broad, irregular rock/earth palette is used for both
    // sides of the middle/far seam.  No more sudden green→slate colour band.
    color.setRGB(...cliffPigmentAt(x, z));
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  // V29: do not punch holes through the rock behind its ridge. The previous
  // per-vertex band cutoff deleted entire high-altitude triangles, exposing
  // sky-sized slits between the rear and side cliffs. This world is already
  // confined to FLAT_WORLD_BOUNDS; its solid rock exterior is the boundary.
  // Only the original inhabited Sakura core is masked, below its own hills.
  const originalIndex = geometry.getIndex();
  const visible = [];
  for (let i = 0; i < originalIndex.count; i += 3) {
    const triangle = [originalIndex.getX(i), originalIndex.getX(i + 1),
      originalIndex.getX(i + 2)];
    if (unified) {
      const midX = triangle.reduce((sum, j) => sum + positions.getX(j), 0) / 3;
      const midZ = triangle.reduce((sum, j) => sum + positions.getZ(j), 0) / 3;
      if (!inConnectedTerrain(midX, midZ)) continue;
    }
    visible.push(...triangle);
  }
  // V27: a single heightfield has no underside. Seal the surviving rock and
  // coastal surface as a proper volume, including the exposed cut edge of the
  // 52-m cliff ribbon. From behind there is no transparent hollow mountain.
  const sealed = sealTerrainMesh(positions.array, colors, visible, -18);
  geometry.setAttribute('position', new THREE.BufferAttribute(sealed.positions, 3));
  geometry.setIndex(sealed.indices);
  geometry.setAttribute('color', new THREE.BufferAttribute(sealed.colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry,
    cel({ color: 0xffffff, vertexColors: true, bands: 3, tint: 0x6b748b }));
  mesh.receiveShadow = true;
  mesh.name = name || (z1 <= FLAT_TERRAIN_BOUNDS.z0
    ? 'V26 · Graue rückwärtige Felswand' : z0 >= FLAT_TERRAIN_BOUNDS.z1
      ? 'V23 · Gewundene Nordküste' : 'V26 · Steile seitliche Felswand');
  mesh.userData.assetRole = unified ? 'connected-valley' :
    mountainPatch ? 'tunnel-mountain-join' : 'terrain-skirt';
  mesh.userData.closedCliff = true;
  mesh.userData.boundaryEdges = sealed.boundaryEdges;
  mesh.userData.worldZone = 'middle';
  mesh.userData.zoneCoverage = ['near', 'middle'];
  return mesh;
}

/** Calm shallow water is turquoise; only the outer sea turns blue. */
export function seaColorAt(offshore, x = 0) {
  if (![offshore, x].every(Number.isFinite)) {
    throw new RangeError('Ungültiger Meerespixel.');
  }
  // Water is rendered opaque in the Sakura toon shader. Warm, sandy shallows
  // in the first metres visually continue the sand colour beneath that water;
  // the actual seabed uses coastalSandWeight() for all 28 bathing metres.
  const beach = beachCoverageAt(x);
  const waterAgainstStone = new THREE.Color(0x91b8bb);
  const coastalTurquoise = new THREE.Color(0xadd5d3);
  const shoreWater = waterAgainstStone.lerp(coastalTurquoise, beach);
  const shallow = shoreWater.clone().lerp(new THREE.Color(0xbddace), beach);
  if (offshore <= 8) return shallow.lerp(shoreWater, ease(offshore / 8));
  if (offshore <= 20) return shoreWater
    .lerp(new THREE.Color(0x87c4cc), ease((offshore - 8) / 12));
  if (offshore <= 50) return new THREE.Color(0x87c4cc)
    .lerp(new THREE.Color(0x70afc1), ease((offshore - 20) / 30));
  return new THREE.Color(0x70afc1)
    .lerp(new THREE.Color(0x649eaf), ease((offshore - 50) / 115));
}

function seaGeometry(rows) {
  // The shoreline itself is the *first row* of this mesh, not a big sea plane
  // intersecting a land plane at arbitrary heights (V22's flickering edge).
  // V32: cover both seaward far-land caps (which reach x ≈ -920/+1031).
  // Original coast sampling remains on the exact same 5 m grid.
  const x0 = -1050, x1 = 1200;
  const cols = 451;
  const positions = [];
  const colors = [];
  const indices = [];
  for (let ix = 0; ix < cols; ix++) {
    const x = x0 + (x1 - x0) * ix / (cols - 1);
    const shore = coastlineZAt(x);
    for (const offset of rows) {
      positions.push(x, COAST.seaLevel, shore + offset);
      const color = seaColorAt(offset, x);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let ix = 0; ix < cols - 1; ix++) {
    for (let iz = 0; iz < rows.length - 1; iz++) {
      const a = ix * rows.length + iz;
      const b = a + rows.length;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function foamRibbon(x0, x1, offshore, width, material, index) {
  const rows = Math.max(3, Math.ceil((x1 - x0) / 2.3));
  const positions = [];
  const indices = [];
  for (let i = 0; i <= rows; i++) {
    const x = x0 + (x1 - x0) * i / rows;
    const bend = 0.25 * Math.sin(x * 0.16 + offshore);
    const center = coastlineZAt(x) + offshore + bend;
    positions.push(x, COAST.seaLevel + 0.028, center - width / 2,
      x, COAST.seaLevel + 0.028, center + width / 2);
    if (i < rows) {
      const a = 2 * i;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const foam = new THREE.Mesh(geometry, material);
  foam.name = `V23 · Strandbrandung ${index}`;
  foam.userData.assetRole = 'wave-detail';
  foam.userData.noOutline = true;
  return foam;
}

function addSea(group) {
  // V31: separate geometry for (1) walkable shallow water, (2) the deep
  // non-playable sea boundary, (3) the purely scenic offshore extension.
  // Adjacent strips share the same world-space row and same material, so the
  // existing V30 waterline and sandy seabed remain visually continuous.
  const sharedMaterial = cel({ color: 0xffffff, vertexColors: true,
    bands: 'soft3', tint: 0x829fba, side: THREE.DoubleSide });
  const segments = [
    {
      name: 'V31 · Flaches Uferwasser',
      rows: [0, 1, 3, 7, COAST.walkableWadingDepth],
      zone: 'near', role: 'coastal-shallows',
    },
    {
      name: 'V23 · Meer an der markierten Sakura-Küstenlinie',
      rows: [COAST.walkableWadingDepth, 12, 20, 28, 40, 60, 90, 130, 240],
      zone: 'middle', role: 'coastal-water',
    },
    {
      name: 'V31 · Meereshorizont',
      rows: [240, 400, 700, 1000],
      zone: 'far', role: 'distant-sea',
    },
  ];
  for (const segment of segments) {
    const sea = new THREE.Mesh(seaGeometry(segment.rows), sharedMaterial);
    sea.name = segment.name;
    sea.userData.assetRole = segment.role;
    sea.userData.worldZone = segment.zone;
    sea.userData.noOutline = true;
    sea.receiveShadow = false;
    group.add(sea);
  }

  const foam = new THREE.MeshBasicMaterial({ color: 0xe6f1e9,
    transparent: true, opacity: 0.39, depthWrite: false,
    side: THREE.DoubleSide, fog: true });
  group.add(foamRibbon(-185, -111, 0.8, 0.31, foam, 0));
  group.add(foamRibbon(-82, 189, 0.8, 0.36, foam, 1));
  group.add(foamRibbon(-53, 38, 5.4, 0.23, foam, 2));
  group.add(foamRibbon(49, 124, 7.5, 0.21, foam, 3));
  group.add(foamRibbon(6, 80, 17.1, 0.18, foam, 4));
  group.add(foamRibbon(195, 296, 0.8, 0.31, foam, 5));
}

/**
 * A closed, readable world instead of a 760 m featureless meadow surrounded
 * by instanced fake apartment blocks. The old canal trench remains open:
 * skirts never overlap Sakura's original 320×320 m terrain rectangle.
 */
export function buildFlatLandscape(scene) {
  const group = new THREE.Group();
  group.name = 'V31 · Mittelfeld · Bergklippen und offenes Meer';
  group.userData.worldZone = 'middle';
  const b = FLAT_TERRAIN_BOUNDS;
  const outer = FLAT_WORLD_BOUNDS;
  // V28: one connected, manifold terrain shell instead of seven overlapping
  // heightfield patches.  Its inner seam is tucked beneath the original hills.
  // The rear/east/west cliff joints can no longer expose a flat hollow floor.
  group.add(skirt(outer.x0, outer.x1, outer.z0, outer.z1,
    'V30 · Gerundete Bergschultern und Küstenboden', false, true));

  addSea(group);
  scene.add(group);
  return group;
}
