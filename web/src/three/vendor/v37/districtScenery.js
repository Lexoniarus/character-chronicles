import * as THREE from 'three';
import { ART, animeSurface } from './environmentStyle.js';
import { overlapsStreet } from './streetLayout.js';
export const DISTRICT_LAYERS = Object.freeze({
    middle: {
        near: 32,
        far: 85,
        walkable: false
    },
    far: {
        near: 85,
        far: 165,
        walkable: false
    }
});
const facadeColors = [
    ART.facadeCream,
    ART.facadeSage,
    ART.facadeBlue,
    ART.facadeRose
];
const roofColors = [
    ART.roofBlue,
    ART.roofTea,
    ART.roofTeal
];
export function buildDistrictScenery() {
    const root = new THREE.Group();
    root.name = 'Sakura · Nicht begehbare Kulissen';
    root.userData.traversal = 'disabled';
    const middle = new THREE.Group();
    middle.name = 'Sakura · Mittelentfernte Nachbarschaft';
    middle.userData.walkable = DISTRICT_LAYERS.middle.walkable;
    root.add(middle);
    const far = new THREE.Group();
    far.name = 'Sakura · Ferne Skyline und Hügel';
    far.userData.walkable = DISTRICT_LAYERS.far.walkable;
    root.add(far);
    const materialCache = new Map();
    function material(color) {
        const cached = materialCache.get(color);
        if (cached) return cached;
        const created = animeSurface(color, 'soft3');
        if (!created) throw new Error('Ein Toon-Material konnte nicht erstellt werden.');
        materialCache.set(color, created);
        return created;
    }
    function block(parent, x, y, z, w, h, d, color) {
        const object = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
        object.position.set(x, y, z);
        object.receiveShadow = true;
        object.castShadow = false;
        parent.add(object);
        return object;
    }
    function distantHouse(parent, x, z, width, height, index, reversed = false) {
        const group = new THREE.Group();
        group.name = `Sakura · Mittelhaus ${index}`;
        group.position.set(x, -0.48, z);
        if (reversed) group.rotation.y = Math.PI;
        group.userData.footprint = {
            x,
            z,
            halfX: width / 2 + 0.4,
            halfZ: 3.5
        };
        const archetypes = [
            'flachdach',
            'holzhaus',
            'bungalow',
            'balkonhaus',
            'pultdach',
            'atelier',
            'reihenhaus'
        ];
        const archetype = archetypes[index % archetypes.length];
        group.userData.archetype = archetype;
        group.userData.assetRole = 'building.middle-distance.residence';
        parent.add(group);
        const facade = facadeColors[index % facadeColors.length];
        const roof = roofColors[index % roofColors.length];
        const depth = 6.10;
        block(group, 0, 0.025, 0, width + 0.30, 0.19, depth + 0.24, 0xc5bcb2);
        block(group, 0, height / 2, 0, width, height, depth, facade);
        const half = width / 2 + 0.30;
        if (archetype === 'flachdach' || archetype === 'atelier') {
            block(group, 0, height + 0.12, 0, width + 0.62, 0.24, depth + 0.65, roof);
            for (const side of [
                -1,
                1
            ]){
                block(group, side * (width / 2 + 0.24), height + 0.27, 0, 0.12, 0.40, depth + 0.64, ART.paper);
            }
            if (archetype === 'atelier') {
                block(group, 0, height + 0.27, depth / 2 + 0.26, width + 0.44, 0.40, 0.12, ART.woodLight);
                block(group, -width * 0.29, height + 0.51, -depth * 0.12, 1.18, 0.22, 1.13, ART.navy);
            }
        } else if (archetype === 'pultdach') {
            const slab = block(group, 0, height + 0.45, 0, width + 0.78, 0.19, depth + 0.76, roof);
            slab.rotation.z = -0.19;
            block(group, width * 0.37, height + 0.66, 0, 0.16, 0.25, depth + 0.76, ART.woodDeep);
        } else {
            const rise = archetype === 'holzhaus' || archetype === 'reihenhaus' ? 1.04 : 0.72;
            for (const side of [
                -1,
                1
            ]){
                const slope = Math.atan2(rise, half);
                const roofPiece = block(group, side * half / 2, height + rise / 2, 0, Math.hypot(half, rise) + 0.10, 0.14, depth + 0.65, roof);
                roofPiece.rotation.z = -side * slope;
            }
            block(group, 0, height + rise + 0.02, 0, 0.17, 0.12, depth + 0.79, ART.woodDeep);
        }
        for (const edge of [
            -1,
            1
        ]){
            block(group, edge * (width / 2 - 0.12), height * 0.48, depth / 2 + 0.045, 0.09, height - 0.25, 0.085, ART.woodLight);
        }
        const paneY = height > 5.3 ? [
            1.65,
            3.8
        ] : [
            2.05
        ];
        for (const y of paneY){
            for (const xOffset of [
                -width * 0.22,
                width * 0.18
            ]){
                block(group, xOffset, y, depth / 2 + 0.05, 1.05, 0.86, 0.13, ART.woodDeep);
                block(group, xOffset, y, depth / 2 + 0.12, 0.94, 0.76, 0.018, 0xa9c2c9);
                block(group, xOffset, y, depth / 2 + 0.137, 0.025, 0.76, 0.02, ART.paper);
                block(group, xOffset, y - 0.45, depth / 2 + 0.18, 1.22, 0.08, 0.18, ART.woodLight);
            }
        }
        for (const y of paneY){
            for (const xOffset of [
                -width * 0.24,
                width * 0.23
            ]){
                const rearWindow = new THREE.Group();
                rearWindow.name = 'Sakura · Mittelhaus Rückfenster';
                group.add(rearWindow);
                block(rearWindow, xOffset, y, -depth / 2 - 0.064, 1.08, 0.87, 0.12, ART.woodDeep);
                block(rearWindow, xOffset, y, -depth / 2 - 0.128, 0.94, 0.72, 0.022, 0xa9c2c9);
                block(rearWindow, xOffset, y, -depth / 2 - 0.149, 0.033, 0.72, 0.022, ART.paper);
            }
            for (const side of [
                -1,
                1
            ]){
                const window = new THREE.Group();
                window.name = side > 0 ? 'Sakura · Mittelhaus Seitenfenster +X' : 'Sakura · Mittelhaus Seitenfenster -X';
                group.add(window);
                for (const z of [
                    -1.05,
                    1.10
                ]){
                    block(window, side * (width / 2 + 0.067), y, z, 0.13, 0.87, 1.03, ART.woodDeep);
                    block(window, side * (width / 2 + 0.137), y, z, 0.022, 0.74, 0.90, 0xa9c2c9);
                    block(window, side * (width / 2 + 0.16), y, z, 0.022, 0.74, 0.034, ART.paper);
                }
            }
        }
        block(group, width * 0.34, 0.87, depth / 2 + 0.12, 0.79, 1.70, 0.14, ART.navy);
        block(group, width * 0.34 - 0.22, 1.04, depth / 2 + 0.20, 0.03, 0.18, 0.023, 0xe7d6bc);
        block(group, width * 0.34, 1.78, depth / 2 + 0.36, 1.18, 0.075, 0.67, ART.woodDeep);
        block(group, width * 0.34, 0.08, depth / 2 + 0.59, 1.24, 0.11, 0.54, ART.sidewalk);
        if (archetype === 'holzhaus') {
            for (const xStripe of [
                -width * 0.46,
                -width * 0.42,
                width * 0.43,
                width * 0.47
            ]){
                block(group, xStripe, height * 0.50, depth / 2 + 0.085, 0.07, height - 0.26, 0.052, ART.woodDeep);
            }
        }
        if (archetype === 'reihenhaus') {
            for (const side of [
                -1,
                1
            ]){
                block(group, side * (width / 2 - 0.24), height / 2, depth / 2 + 0.095, 0.20, height - 0.22, 0.15, ART.woodLight);
            }
            block(group, 0, height * 0.71, depth / 2 + 0.12, width * 0.94, 0.16, 0.19, ART.woodDeep);
        }
        if (archetype === 'atelier') {
            block(group, -width * 0.17, 2.17, depth / 2 + 0.23, width * 0.54, 1.12, 0.14, ART.navy);
            block(group, -width * 0.17, 2.18, depth / 2 + 0.32, width * 0.50, 1.01, 0.018, 0xa9c2c9);
            block(group, -width * 0.17, 2.87, depth / 2 + 0.47, width * 0.57, 0.09, 0.45, ART.roofTeal);
        }
        if (archetype === 'bungalow') {
            block(group, -width * 0.18, 0.19, depth / 2 + 0.45, width * 0.52, 0.19, 0.65, ART.woodLight);
        }
        if (archetype === 'balkonhaus') {
            block(group, 0, height * 0.58, depth / 2 + 0.48, width * 0.69, 0.16, 0.92, ART.woodLight);
            for (const xRail of [
                -width * 0.33,
                width * 0.33
            ]){
                block(group, xRail, height * 0.66, depth / 2 + 0.91, 0.09, 0.63, 0.07, ART.navy);
            }
            block(group, 0, height * 0.74, depth / 2 + 0.91, width * 0.69, 0.07, 0.07, ART.navy);
        }
        block(group, -width * 0.30, 0.43, depth / 2 + 0.25, 0.74, 0.65, 0.42, 0xd6d8d2);
        for(let bar = -1; bar <= 1; bar += 1){
            block(group, -width * 0.30, 0.44 + bar * 0.12, depth / 2 + 0.471, 0.56, 0.025, 0.02, ART.navy);
        }
        block(group, -width * 0.15, 0.20, depth / 2 + 1.02, 0.80, 0.37, 0.40, ART.woodLight);
        block(group, -width * 0.15, 0.44, depth / 2 + 1.02, 0.71, 0.16, 0.30, ART.leaf);
        if (height > 5.3 && archetype !== 'balkonhaus') {
            block(group, 0, 3.04, depth / 2 + 0.43, width * 0.67, 0.11, 0.90, ART.woodLight);
            for (const side of [
                -1,
                1
            ]){
                block(group, side * width * 0.33, 3.42, depth / 2 + 0.83, 0.075, 0.75, 0.072, ART.navy);
            }
            block(group, 0, 3.54, depth / 2 + 0.83, width * 0.67, 0.065, 0.07, ART.navy);
        }
        if (height > 5.3) {
            const upper = new THREE.Group();
            upper.name = 'Sakura · Obergeschoss-Details';
            upper.userData.assetRole = 'building.upper-storey.details';
            group.add(upper);
            block(upper, 0, 3.14, depth / 2 + 0.055, width * 0.90, 0.10, 0.12, ART.woodLight);
            block(upper, 0, 3.14, -depth / 2 - 0.07, width * 0.90, 0.10, 0.12, ART.woodLight);
            for (const xWindow of [
                -width * 0.22,
                width * 0.18
            ]){
                block(upper, xWindow, 4.31, depth / 2 + 0.29, 1.30, 0.095, 0.50, roof);
                block(upper, xWindow, 3.38, -depth / 2 - 0.19, 1.21, 0.075, 0.22, ART.woodLight);
            }
            for (const side of [
                -1,
                1
            ]){
                block(upper, side * (width / 2 + 0.25), 4.32, 0, 0.46, 0.085, 2.58, roof);
                block(upper, side * (width / 2 + 0.22), 3.24, 0, 0.12, 0.11, depth * 0.89, ART.woodLight);
            }
            block(upper, width / 2 - 0.23, height * 0.48, depth / 2 + 0.12, 0.075, height - 0.34, 0.11, ART.navy);
            block(upper, width / 2 - 0.23, 0.31, depth / 2 + 0.18, 0.35, 0.13, 0.27, ART.navy);
        }
    }
    let index = 0;
    for (const z of [
        -55,
        -68,
        49,
        59
    ]){
        for(let x = -114; x <= 114; x += 12.3){
            const xOffset = x + (index % 2 ? 0.34 : -0.34);
            const width = 6.85 + index % 3 * 0.40;
            if (overlapsStreet(xOffset, z, width / 2 + 0.4, 3.5, 0.73)) {
                index += 1;
                continue;
            }
            distantHouse(middle, xOffset, z, width, 4.1 + index % 4 * 0.78, index, z === -68 || z === 59);
            index += 1;
        }
    }
    for (const z of [
        -25,
        24
    ]){
        for(let x = -119; x <= 119; x += 10.8){
            const xOffset = x + (index % 3 - 1) * 0.35;
            const width = 6.05 + index % 4 * 0.35;
            const besideExistingSideHouse = Math.abs(Math.abs(xOffset) - 52) < 8.5;
            const besidePark = z < 0 && xOffset > -91 && xOffset < -66;
            const besideMarket = z < 0 && xOffset > 10 && xOffset < 37;
            if (Math.abs(xOffset) < 44 || besideExistingSideHouse || besidePark || besideMarket || overlapsStreet(xOffset, z, width / 2 + 0.62, 3.5, 0.86)) {
                index += 1;
                continue;
            }
            distantHouse(middle, xOffset, z, width, 5.4 + index % 4 * 0.55, index, z < 0);
            index += 1;
        }
    }
    for (const side of [
        -1,
        1
    ]){
        for (const z of [
            -25,
            21
        ]){
            const house = new THREE.Group();
            distantHouse(house, 0, 0, 7.5, 5.3 + Math.abs(z) / 40, index);
            house.name = 'Sakura · Seitliche Mittelhäuser';
            house.position.set(side * 52, 0, z);
            house.rotation.y = side * Math.PI / 2;
            middle.add(house);
            index += 1;
        }
    }
    for (const side of [
        -1,
        1
    ]){
        const z = side * 147;
        const hill = new THREE.Shape();
        hill.moveTo(-155, -1);
        hill.lineTo(-155, 5);
        hill.quadraticCurveTo(-123, 22, -85, 11);
        hill.quadraticCurveTo(-49, 28, -12, 12);
        hill.quadraticCurveTo(32, 24, 72, 11);
        hill.quadraticCurveTo(115, 25, 155, 8);
        hill.lineTo(155, -1);
        hill.closePath();
        const hillMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(hill, {
            depth: 0.5,
            bevelEnabled: false
        }), material(side < 0 ? 0xa5bcb7 : 0xb5c6bb));
        hillMesh.position.set(0, -0.20, z);
        hillMesh.castShadow = false;
        far.add(hillMesh);
    }
    const skylineWindows = [];
    const skylineSills = [];
    for (const side of [
        -1,
        1
    ]){
        for(let x = -117; x <= 117; x += 11.3){
            const indexFar = Math.round(x * 10) + side * 2;
            const height = 4.3 + Math.abs(indexFar) % 6 * 1.25;
            const color = facadeColors[Math.abs(indexFar) % facadeColors.length];
            const skylineZ = side * (111 + Math.abs(indexFar) % 3 * 2.7);
            block(far, x, height / 2 - 0.43, skylineZ, 7.4, height, 6.1, color);
            block(far, x, height - 0.36, skylineZ, 8.15, 0.20, 6.8, roofColors[Math.abs(indexFar) % roofColors.length]);
            for (const windowY of [
                height * 0.37 - 0.43,
                height * 0.73 - 0.43
            ]){
                for (const xOffset of [
                    -1.85,
                    1.85
                ]){
                    skylineWindows.push(new THREE.Vector3(x + xOffset, windowY, skylineZ - side * 3.10));
                    skylineSills.push(new THREE.Vector3(x + xOffset, windowY - 0.42, skylineZ - side * 3.22));
                }
            }
        }
    }
    function facadeInstances(name, points, width, height, depth, color) {
        const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(width, height, depth), material(color), points.length);
        mesh.name = name;
        mesh.userData.assetRole = 'building.far-distance.facade-detail';
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        const placement = new THREE.Object3D();
        points.forEach((point, position)=>{
            placement.position.copy(point);
            placement.updateMatrix();
            mesh.setMatrixAt(position, placement.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        far.add(mesh);
    }
    facadeInstances('Sakura · Ferne Fassadenfenster', skylineWindows, 0.94, 0.70, 0.11, ART.woodDeep);
    facadeInstances('Sakura · Ferne Fensterbänke', skylineSills, 1.16, 0.08, 0.17, ART.woodLight);
    return root;
}
