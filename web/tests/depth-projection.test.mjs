import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Pipeline } from '../src/three/vendor/v37/vendor/sakura/post.js';

test('depth ink uses the live camera projection on every render without resizing', () => {
  const renderer = { setRenderTarget() {}, clear() {}, render() {} };
  const camera = new THREE.PerspectiveCamera(39, 1, 0.055, 930);
  const pipeline = new Pipeline(renderer, new THREE.Scene(), camera);
  for (const [near, far] of [
    [0.055, 930],
    [1.2, 930],
    [0.18, 600],
    [0.055, 930],
  ]) {
    camera.near = near;
    camera.far = far;
    camera.updateProjectionMatrix();
    pipeline.render();
    assert.equal(pipeline.ink.mat.uniforms.uNear.value, near);
    assert.equal(pipeline.ink.mat.uniforms.uFar.value, far);
  }
  pipeline.dispose();
});
