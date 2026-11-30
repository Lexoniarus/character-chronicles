import * as THREE from 'three';
import { cel } from '../core/toon.js';
import { visibleCliffHeightAt } from './flatland.js';
import { sealTerrainMesh } from './terrainSeal.js';
import { distantTerrainData } from './distantLandform.js';

/**
 * V32: sealed visual-only mountain panorama. Geometry has a real underside and
 * sidewalls, while the two marine caps slope below the existing water surface.
 * No colliders, navigation data, buildings or simulated vegetation.
 */
export function buildDistantLandscape(scene) {
  if (!scene || typeof scene.add !== 'function') {
    throw new TypeError('Eine Szene für das Fernfeld ist erforderlich.');
  }
  const group = new THREE.Group();
  group.name = 'V34 · Fernfeld · Anschluss an gestufte Klippen';
  group.userData.worldZone = 'far';
  group.userData.visualOnly = true;

  const data = distantTerrainData(visibleCliffHeightAt);
  const closed = sealTerrainMesh(data.positions, data.colors, data.indices, -22);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(closed.positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(closed.colors, 3));
  geometry.setIndex(closed.indices);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(geometry, cel({
    color: 0xffffff,
    vertexColors: true,
    bands: 3,
    tint: 0x6b748b,
    side: THREE.DoubleSide,
  }));
  mesh.name = 'V34 · Ferngebirge mit weichen Küstenabschlüssen';
  mesh.userData.assetRole = 'distant-mountain-landscape';
  mesh.userData.worldZone = 'far';
  mesh.userData.visualOnly = true;
  mesh.userData.noOutline = true;
  mesh.userData.closedShell = true;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  group.add(mesh);
  scene.add(group);
  return group;
}
