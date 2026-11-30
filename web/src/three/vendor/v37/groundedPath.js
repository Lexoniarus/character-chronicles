import * as THREE from 'three';
import { animeSurface } from './environmentStyle.js';
import { WORLD_SURFACE } from './worldSurface.js';
export function groundedRamp(spec) {
    const groundY = spec.groundY ?? WORLD_SURFACE.ground - 0.004;
    if (![
        spec.x,
        spec.zFrom,
        spec.zTo,
        spec.width,
        spec.topFrom,
        spec.topTo,
        groundY
    ].every(Number.isFinite) || spec.width <= 0 || Math.abs(spec.zFrom - spec.zTo) < 0.001 || Math.min(spec.topFrom, spec.topTo) <= groundY) {
        throw new RangeError('A ramp requires finite, supported endpoints and a positive width.');
    }
    const left = spec.x - spec.width / 2;
    const right = spec.x + spec.width / 2;
    const topA = spec.topFrom;
    const topB = spec.topTo;
    const vertices = [
        [
            left,
            topA,
            spec.zFrom
        ],
        [
            right,
            topA,
            spec.zFrom
        ],
        [
            left,
            topB,
            spec.zTo
        ],
        [
            right,
            topB,
            spec.zTo
        ],
        [
            left,
            groundY,
            spec.zFrom
        ],
        [
            right,
            groundY,
            spec.zFrom
        ],
        [
            left,
            groundY,
            spec.zTo
        ],
        [
            right,
            groundY,
            spec.zTo
        ]
    ];
    const triangles = [
        0,
        1,
        2,
        2,
        1,
        3,
        0,
        4,
        1,
        1,
        4,
        5,
        2,
        3,
        6,
        6,
        3,
        7,
        0,
        2,
        4,
        4,
        2,
        6,
        1,
        5,
        3,
        3,
        5,
        7,
        4,
        6,
        5,
        5,
        6,
        7
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flatMap((index)=>vertices[index]), 3));
    geometry.computeVertexNormals();
    const material = animeSurface(spec.color, 'soft3').clone();
    material.side = THREE.DoubleSide;
    const surface = new THREE.Mesh(geometry, material);
    surface.name = spec.name;
    surface.castShadow = false;
    surface.receiveShadow = true;
    surface.userData.role = 'path.ramp';
    surface.userData.endpoints = [
        {
            x: spec.x,
            z: spec.zFrom,
            y: spec.topFrom
        },
        {
            x: spec.x,
            z: spec.zTo,
            y: spec.topTo
        }
    ];
    return surface;
}
