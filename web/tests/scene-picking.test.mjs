import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { visibleSceneHit, belongsTo } from '../src/three/ScenePicking.ts';

test('a visible wall blocks tapping the actor behind it and a hidden cutaway does not', () => {
  const scene = new THREE.Scene(),
    actor = new THREE.Group(),
    wall = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
  );
  actor.add(body);
  scene.add(actor, wall);
  wall.add(
    new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.1), new THREE.MeshBasicMaterial()),
  );
  wall.position.z = 2;
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(
    new THREE.Vector3(0, 0, 5),
    new THREE.Vector3(0, 0, -1),
  );
  assert.equal(belongsTo(visibleSceneHit(scene, ray).object, actor), false);
  wall.visible = false;
  assert.equal(belongsTo(visibleSceneHit(scene, ray).object, actor), true);
});

test('a hidden floor cannot receive a tap through a visible floor slab', () => {
  const scene = new THREE.Scene(),
    food = new THREE.Sprite(new THREE.SpriteMaterial());
  food.position.set(0, 0, 0);
  scene.add(food);
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(3, 3, 0.1),
    new THREE.MeshBasicMaterial(),
  );
  floor.position.z = 1;
  scene.add(floor);
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(
    new THREE.Vector3(0, 0, 3),
    new THREE.Vector3(0, 0, -1),
  );
  ray.camera = new THREE.PerspectiveCamera();
  ray.camera.position.z = 3;
  ray.camera.updateMatrixWorld(true);
  assert.equal(visibleSceneHit(scene, ray).object, floor);
});
