import * as THREE from 'three';
import { MToonMaterial } from '@pixiv/three-vrm';

const bodyMaterial = 'N00_000_00_Body_00_SKIN';
const skirtMaterial = 'N00_001_03_Bottoms_01_CLOTH';

function opaqueBlack(source: MToonMaterial): MToonMaterial {
  const black = source.clone();
  black.name = 'Aiko · opaque black modesty';
  black.color.set(0);
  black.shadeColorFactor.set(0);
  black.emissive.set(0);
  black.matcapFactor.set(0);
  black.parametricRimColorFactor.set(0);
  black.map = black.shadeMultiplyTexture = black.matcapTexture = null;
  black.emissiveMap = black.rimMultiplyTexture = null;
  black.transparent = false;
  black.opacity = 1;
  black.alphaTest = 0;
  black.depthWrite = true;
  black.ignoreVertexColor = true;
  black.isOutline = false;
  black.outlineWidthMode = 'none';
  black.side = THREE.DoubleSide;
  black.needsUpdate = true;
  return black;
}

/** Owned runtime treatment of Aiko's existing mesh; source VRM stays unchanged.
 * Body underwear is painted into the shared skin atlas, so blackening the skin
 * material or changing its alpha would also alter arms, neck and stockings.
 */
export function applyAikoModesty(root: THREE.Object3D): void {
  if (root.userData.aikoModestyApplied) return;
  const meshes: THREE.SkinnedMesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.SkinnedMesh) meshes.push(object);
  });
  for (const mesh of meshes) {
    const materials = Array.isArray(mesh.material) ? [...mesh.material] : [mesh.material];
    const surface = materials.find((material) =>
      material instanceof MToonMaterial && !material.isOutline,
    ) as MToonMaterial | undefined;
    if (!surface) continue;
    if (surface.name === bodyMaterial) {
      const geometry = mesh.geometry;
      const position = geometry.getAttribute('position');
      const index = geometry.index;
      if (!index) continue;
      const covered: number[] = [], original: number[] = [];
      for (let i = 0; i < index.count; i += 3) {
        const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        // Audited original VRM metre coordinates. This band is hidden by the
        // standing skirt (hem .674m, waist .970m), and includes the pelvis and
        // upper thighs when seated/lying. Arms, neck, calves and face stay intact.
        const inside = ids.every((id) =>
          position.getY(id) >= .65 && position.getY(id) <= .94 &&
          Math.abs(position.getX(id)) <= .22,
        );
        (inside ? covered : original).push(...ids);
      }
      if (!covered.length) continue; // Other primitives share the skin material.
      const patched = geometry.clone();
      patched.setIndex([...original, ...covered]);
      patched.clearGroups();
      const blackIndex = materials.length;
      const surfaceIndex = materials.indexOf(surface);
      patched.addGroup(0, original.length, surfaceIndex);
      patched.addGroup(original.length, covered.length, blackIndex);
      for (const [i, material] of materials.entries())
        if (material instanceof MToonMaterial && material.isOutline)
          patched.addGroup(0, index.count, i);
      materials.push(opaqueBlack(surface));
      mesh.geometry = patched;
      mesh.material = materials;
      mesh.userData.aikoModestyTriangles = covered.length / 3;
    } else if (surface.name === skirtMaterial) {
      // Use exclusive sides: two coincident double-sided layers would z-fight.
      const outer = surface.clone();
      outer.side = THREE.FrontSide;
      outer.needsUpdate = true;
      materials[materials.indexOf(surface)] = outer;
      mesh.material = materials;
      const liner = mesh.clone(false);
      liner.name = 'Aiko · black skirt inside';
      liner.userData = { aikoModestyLiner: true };
      liner.geometry = mesh.geometry.clone();
      liner.geometry.clearGroups();
      const black = opaqueBlack(surface);
      black.side = THREE.BackSide;
      liner.material = black;
      // clone(false) retains the same skeleton, bind matrices and morph weights.
      // Sharing morph influences also preserves any later expression updates.
      liner.morphTargetInfluences = mesh.morphTargetInfluences;
      mesh.parent?.add(liner);
    }
  }
  root.userData.aikoModestyApplied = true;
}
