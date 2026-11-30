import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ART, animeSurface } from '../vendor/v37/environmentStyle.js';
import type { FurniturePlan } from './LayoutGeometry.ts';

/** Structural room geometry only; furniture comes from the licensed GLB. */
export function box(
  parent: THREE.Object3D,
  name: string,
  size: [number, number, number],
  position: [number, number, number],
  color: number = ART.cream,
  rounded = false,
): THREE.Mesh {
  const geometry = rounded
    ? new RoundedBoxGeometry(...size, 3, Math.min(0.025, ...size.map((n) => n * 0.2)))
    : new THREE.BoxGeometry(...size);
  const mesh = new THREE.Mesh(geometry, animeSurface(color));
  mesh.name = name;
  mesh.position.set(...position);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Prepared groups are already metre-sized; no runtime bounding-box stretching. */
export class FurnitureModels {
  private source: THREE.Object3D;

  constructor(source: THREE.Object3D) {
    this.source = source;
  }

  create(item: FurniturePlan): THREE.Group {
    const model = this.clone(item.id);
    model.name = item.name;
    model.userData.editorId = item.id;
    model.userData.front = item.front;
    model.rotation.y =
      { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2, none: 0 }[
        item.front
      ];
    return model;
  }

  clock(): THREE.Group {
    const clock = this.clone('wall_clock');
    clock.name = 'Aiko · Wanduhr mit Zeigern';
    return clock;
  }

  private clone(id: string): THREE.Group {
    const source = this.source.getObjectByName(id);
    if (!source) throw new Error('Missing bought furniture assembly: ' + id);
    const group = new THREE.Group();
    group.add(source.clone(true));
    group.userData.source = 'cozy-interiors';
    group.traverse((object) => {
      if (object instanceof THREE.Mesh)
        object.castShadow = object.receiveShadow = true;
    });
    return group;
  }

  dispose(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    this.source.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material]) {
        materials.add(material);
        for (const value of Object.values(material))
          if (value instanceof THREE.Texture) textures.add(value);
      }
    });
    textures.forEach((texture) => texture.dispose());
    materials.forEach((material) => material.dispose());
    geometries.forEach((geometry) => geometry.dispose());
  }
}
