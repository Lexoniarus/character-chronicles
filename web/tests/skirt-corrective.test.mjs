import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SkirtPoseCorrective } from '../src/three/SkirtPoseCorrective.ts';

function fixture() {
  const root = new THREE.Group(), hips = new THREE.Bone(), thigh = new THREE.Bone();
  hips.position.y = .83; root.add(hips); hips.add(thigh);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -.08,.97,.10, .08,.97,.10, -.12,.675,.12, .12,.675,.12,
    0,1.2,0, // Unreferenced shared-body vertex must never change.
  ], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(Array(5).fill([0,0,1]).flat(),3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1,.5,.5],2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([
    0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0,0,0,0,0,
  ],4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array(5).fill([1,0,0,0]).flat(),4));
  geometry.setIndex([0,2,1,1,2,3]);
  const material = new THREE.MeshBasicMaterial(); material.name = 'N00_001_03_Bottoms_01_CLOTH';
  const mesh = new THREE.SkinnedMesh(geometry,material); root.add(mesh);
  root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton([hips,thigh]));
  const liner = mesh.clone(false); liner.geometry=geometry.clone(); liner.userData.aikoModestyLiner=true; root.add(liner);
  const original = new Float32Array(geometry.attributes.position.array);
  const normals = new Float32Array(geometry.attributes.normal.array);
  return {root,hips,thigh,mesh,liner,geometry,original,normals,controller:new SkirtPoseCorrective(root,hips)};
}

test('corrective owns only indexed skirt positions and preserves source, UV, skin and liner contact',()=>{
  const r=fixture();
  r.thigh.rotation.x=-Math.PI/2; r.root.updateMatrixWorld(true);
  r.controller.update(1);
  assert.notEqual(r.mesh.geometry,r.geometry);
  assert.deepEqual(r.geometry.attributes.position.array,r.original);
  assert.deepEqual(r.mesh.geometry.attributes.uv.array,r.geometry.attributes.uv.array);
  for(const name of ['skinIndex','skinWeight'])
    assert.deepEqual(r.mesh.geometry.attributes[name].array,r.geometry.attributes[name].array);
  assert.equal(r.liner.geometry.attributes.position,r.mesh.geometry.attributes.position);
  assert.equal(r.liner.geometry.attributes.normal,r.mesh.geometry.attributes.normal);
  assert.deepEqual(Array.from(r.mesh.geometry.attributes.position.array.slice(12)),Array.from(r.original.slice(12)));
  assert.ok(Array.from(r.mesh.geometry.attributes.position.array).every(Number.isFinite));
  assert.notDeepEqual(r.mesh.geometry.attributes.position.array,r.original);
});

test('pose corrections do not accumulate and standing restores exact authored buffers',()=>{
  const r=fixture();
  r.thigh.rotation.x=-Math.PI/2; r.root.updateMatrixWorld(true);
  r.controller.update(1);
  const once=new Float32Array(r.mesh.geometry.attributes.position.array);
  for(let i=0;i<10;i++)r.controller.update(1);
  assert.deepEqual(r.mesh.geometry.attributes.position.array,once);
  r.controller.update(0);
  assert.deepEqual(r.mesh.geometry.attributes.position.array,r.original);
  assert.deepEqual(r.mesh.geometry.attributes.normal.array,r.normals);
});

test('inverse skin corrective is invariant below a translated and rotated room ancestor',()=>{
  const plain=fixture(), room=fixture();
  const ancestor=new THREE.Group();
  ancestor.position.set(-35,.4,-13); ancestor.rotation.y=1.17;
  ancestor.add(room.root);
  for(const r of [plain,room]) {
    r.thigh.rotation.x=-Math.PI/2;
    // Deliberately use the generic ancestor propagation that does not refresh
    // the attached SkinnedMesh inverse; the corrective must do that itself.
    r.root.updateWorldMatrix(true,true);
    r.controller.update(1);
  }
  const a=plain.mesh.geometry.attributes.position.array;
  const b=room.mesh.geometry.attributes.position.array;
  // Bone palettes use Float32 world matrices: allow ten micrometres at 35m.
  for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<1e-5,`local vertex component ${i}`);
});

