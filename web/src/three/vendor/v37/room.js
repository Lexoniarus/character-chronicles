import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { flat } from './vendor/sakura/toon.js';
import { ART, animeSurface } from './environmentStyle.js';
import { buildNeighborhood } from './neighborhood.js';
import { wallsForCamera } from './wallVisibility.js';
import { addRoomDetailPass } from './roomDetails.js';
import { buildAikoExterior } from './aikoExterior.js';
const cream = ART.cream;
const wood = ART.wood;
const woodDark = ART.woodDeep;
const blush = 0xe6b8b0;
const sailor = ART.navy;
const softBlue = 0xd4e4e9;
const warmLinen = ART.linen;
const navyLinen = 0x8faabd;
const honeyWood = ART.woodLight;
const paperWhite = ART.paper;
const sakuraPink = ART.pink;
const solid = (color)=>animeSurface(color);
const pale = (color)=>animeSurface(color, 'soft3');
export function buildRoom(options = {}) {
    const root = new THREE.Group();
    root.name = 'Aiko Japanese Room';
    const obstacles = [];
    const exteriorParts = options.includeNeighborhood === false ? null : buildNeighborhood();
    if (exteriorParts) root.add(exteriorParts);
    function mesh(geometry, material, parent = root) {
        const object = new THREE.Mesh(geometry, material);
        object.castShadow = true;
        object.receiveShadow = true;
        parent.add(object);
        return object;
    }
    function box(x, y, z, w, h, d, color, parent = root) {
        const object = mesh(new THREE.BoxGeometry(w, h, d), solid(color), parent);
        object.position.set(x, y, z);
        return object;
    }
    function softBox(x, y, z, w, h, d, color, parent = root) {
        const object = mesh(new THREE.BoxGeometry(w, h, d), pale(color), parent);
        object.position.set(x, y, z);
        return object;
    }
    function roundedBox(x, y, z, w, h, d, color, radius = 0.07, parent = root) {
        const bevel = Math.min(radius, w * 0.49, h * 0.49, d * 0.49);
        const object = mesh(new RoundedBoxGeometry(w, h, d, 3, bevel), pale(color), parent);
        object.position.set(x, y, z);
        return object;
    }
    function cylinder(x, y, z, radius, height, color, parent = root, topRadius = radius) {
        const object = mesh(new THREE.CylinderGeometry(topRadius, radius, height, 12), solid(color), parent);
        object.position.set(x, y, z);
        return object;
    }
    function sphere(x, y, z, sx, sy, sz, color, parent = root) {
        const object = mesh(new THREE.SphereGeometry(1, 12, 9), pale(color), parent);
        object.position.set(x, y, z);
        object.scale.set(sx, sy, sz);
        return object;
    }
    function curvedTube(points, radius, color, parent = root) {
        const path = new THREE.CatmullRomCurve3(points);
        return mesh(new THREE.TubeGeometry(path, 12, radius, 7, false), pale(color), parent);
    }
    function addObstacle(x, z, w, d) {
        obstacles.push({
            minX: x - w / 2,
            maxX: x + w / 2,
            minZ: z - d / 2,
            maxZ: z + d / 2
        });
    }
    const backWall = new THREE.Group();
    backWall.name = 'Aiko · Rückwand';
    const frontWall = new THREE.Group();
    frontWall.name = 'Aiko · Vorderwand';
    const leftWall = new THREE.Group();
    leftWall.name = 'Aiko · Linke Wand';
    const rightWall = new THREE.Group();
    rightWall.name = 'Aiko · Rechte Wand';
    root.add(backWall, frontWall, leftWall, rightWall);
    softBox(0, -0.18, 0, 8.9, 0.34, 7.0, ART.woodLight);
    for(let i = 0; i < 33; i += 1){
        const x = -4.24 + i * 0.265;
        box(x, 0.009, 0, 0.012, 0.012, 6.75, i % 4 ? 0xc8ab88 : 0xc5a382);
    }
    box(0, -0.34, 0, 9.4, 0.08, 7.45, woodDark);
    softBox(-2.73, 1.48, -3.45, 3.44, 2.96, 0.18, cream, backWall);
    softBox(2.73, 1.48, -3.45, 3.44, 2.96, 0.18, cream, backWall);
    softBox(0, 0.33, -3.45, 2.02, 0.66, 0.18, cream, backWall);
    softBox(0, 2.43, -3.45, 2.02, 1.06, 0.18, cream, backWall);
    const windowGroup = new THREE.Group();
    windowGroup.name = 'Aiko · Schiebefenster';
    windowGroup.position.y = -0.32;
    backWall.add(windowGroup);
    const glass = mesh(new THREE.PlaneGeometry(1.88, 1.19), flat({
        color: 0xbfdfe6,
        transparent: true,
        opacity: 0.15,
        side: THREE.DoubleSide
    }), windowGroup);
    glass.castShadow = false;
    glass.position.set(0, 1.59, -3.35);
    for (const y of [
        0.98,
        2.20
    ])box(0, y, -3.31, 2.04, 0.065, 0.12, ART.navy, windowGroup);
    for (const x of [
        -1.00,
        1.00
    ])box(x, 1.59, -3.31, 0.065, 1.27, 0.12, ART.navy, windowGroup);
    box(0, 1.59, -3.27, 0.042, 1.19, 0.08, ART.aqua, windowGroup);
    for (const x of [
        -0.50,
        0.50
    ])box(x, 1.42, -3.27, 0.95, 0.035, 0.07, 0xaab0ad, windowGroup);
    roundedBox(0.08, 1.55, -3.22, 0.028, 0.11, 0.025, 0xb6a393, 0.009, windowGroup);
    const sill = roundedBox(0, 0.95, -3.24, 2.16, 0.075, 0.27, honeyWood, 0.025, windowGroup);
    sill.name = 'Aiko · Fensterbank';
    const curtainGroup = new THREE.Group();
    curtainGroup.name = 'Aiko · Vorhänge';
    windowGroup.add(curtainGroup);
    cylinder(0, 2.245, -3.12, 0.019, 2.25, ART.woodDeep, curtainGroup).rotation.z = Math.PI / 2;
    for (const side of [
        -1,
        1
    ]){
        const fabric = new THREE.Shape();
        fabric.moveTo(-0.17, 0.55);
        fabric.lineTo(0.17, 0.55);
        fabric.lineTo(0.15, 0.06);
        fabric.lineTo(0.115, -0.18);
        fabric.lineTo(0.235, -0.57);
        fabric.lineTo(0.06, -0.54);
        fabric.lineTo(-0.05, -0.57);
        fabric.lineTo(-0.235, -0.55);
        fabric.lineTo(-0.115, -0.18);
        fabric.lineTo(-0.15, 0.06);
        fabric.closePath();
        const panel = mesh(new THREE.ExtrudeGeometry(fabric, {
            depth: 0.026,
            bevelEnabled: false
        }), pale(ART.linen), curtainGroup);
        panel.name = side < 0 ? 'Aiko · Vorhang links' : 'Aiko · Vorhang rechts';
        panel.position.set(side * 0.85, 1.61, -3.135);
        for (const dx of [
            -0.09,
            0.06
        ]){
            const fold = roundedBox(side * 0.85 + dx, 1.62, -3.095, 0.022, 1.03, 0.016, dx < 0 ? 0xe0d1bf : ART.paper, 0.006, curtainGroup);
            fold.castShadow = false;
        }
        roundedBox(side * 0.85, 1.43, -3.075, 0.32, 0.065, 0.025, ART.sage, 0.016, curtainGroup);
        for (const dx of [
            -0.10,
            0.0,
            0.10
        ]){
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.006, 5, 9), solid(ART.woodDeep));
            ring.position.set(side * 0.85 + dx, 2.195, -3.115);
            curtainGroup.add(ring);
        }
    }
    const windowPlant = new THREE.Group();
    windowPlant.name = 'Aiko · Fensterpflanze';
    windowGroup.add(windowPlant);
    cylinder(0.34, 1.095, -3.16, 0.086, 0.16, ART.pink, windowPlant, 0.104).name = 'Aiko · Fenstertopf';
    cylinder(0.34, 1.182, -3.16, 0.088, 0.015, ART.woodDeep, windowPlant);
    cylinder(0.34, 1.295, -3.16, 0.019, 0.235, ART.leafDeep, windowPlant);
    for (const [dx, dy, tilt] of [
        [
            -0.12,
            1.34,
            0.42
        ],
        [
            0.12,
            1.36,
            -0.42
        ],
        [
            0.0,
            1.47,
            0.0
        ]
    ]){
        const leaf = sphere(0.34 + dx, dy, -3.16, 0.125, 0.055, 0.055, ART.leaf, windowPlant);
        leaf.rotation.z = tilt;
    }
    softBox(-4.43, 1.475, -0.885, 0.20, 2.95, 5.21, cream, leftWall);
    softBox(-4.43, 1.475, 3.085, 0.20, 2.95, 0.81, cream, leftWall);
    softBox(-4.43, 2.275, 2.20, 0.20, 1.35, 0.96, cream, leftWall);
    box(-4.29, 0.10, -0.885, 0.12, 0.20, 5.19, wood, leftWall);
    box(-4.29, 0.10, 3.085, 0.12, 0.20, 0.79, wood, leftWall);
    box(-4.34, 2.93, 0, 0.17, 0.09, 6.94, woodDark, leftWall);
    box(0, 2.94, -3.34, 8.9, 0.11, 0.13, woodDark, backWall);
    for (const z of [
        -2.015,
        2.015
    ]){
        softBox(4.43, 1.475, z, 0.20, 2.95, 2.87, cream, rightWall);
    }
    softBox(4.43, 0.45, 0, 0.20, 0.90, 1.30, cream, rightWall);
    softBox(4.43, 2.50, 0, 0.20, 0.90, 1.30, cream, rightWall);
    const sideWindow = new THREE.Group();
    sideWindow.name = 'Aiko · Echtes Seitenfenster';
    rightWall.add(sideWindow);
    const sideGlass = mesh(new THREE.PlaneGeometry(1.15, 1.10), flat({
        color: 0xbfdfe6,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide
    }), sideWindow);
    sideGlass.castShadow = false;
    sideGlass.rotation.y = Math.PI / 2;
    sideGlass.position.set(4.44, 1.49, 0);
    for (const z of [
        -0.64,
        0.64
    ]){
        box(4.42, 1.49, z, 0.15, 1.19, 0.09, ART.navy, sideWindow);
    }
    for (const y of [
        0.90,
        2.08
    ]){
        box(4.42, y, 0, 0.15, 0.085, 1.38, ART.navy, sideWindow);
    }
    box(4.43, 1.49, 0, 0.12, 1.12, 0.039, ART.woodLight, sideWindow);
    box(4.47, 1.26, 0, 0.040, 0.035, 1.20, ART.paper, sideWindow);
    box(4.30, 0.13, 0, 0.09, 0.20, 6.78, wood, rightWall);
    box(4.33, 2.93, 0, 0.16, 0.09, 6.90, woodDark, rightWall);
    for (const sign of [
        -1,
        1
    ]){
        softBox(sign * 2.82, 1.475, 3.45, 3.26, 2.95, 0.20, cream, frontWall);
    }
    softBox(0, 0.36, 3.45, 2.38, 0.72, 0.20, cream, frontWall);
    softBox(0, 2.41, 3.45, 2.38, 1.08, 0.20, cream, frontWall);
    const frontGlass = mesh(new THREE.PlaneGeometry(2.26, 1.11), flat({
        color: 0xaacbd6,
        transparent: true,
        opacity: 0.20,
        side: THREE.DoubleSide
    }), frontWall);
    frontGlass.castShadow = false;
    frontGlass.position.set(0, 1.30, 3.46);
    for (const x of [
        -1.19,
        1.19
    ]){
        box(x, 1.30, 3.37, 0.065, 1.15, 0.13, ART.navy, frontWall);
    }
    for (const y of [
        0.73,
        1.87
    ]){
        box(0, y, 3.37, 2.44, 0.07, 0.13, ART.navy, frontWall);
    }
    box(0, 1.30, 3.36, 0.035, 1.10, 0.09, ART.aqua, frontWall);
    box(0, 0.13, 3.30, 8.84, 0.20, 0.09, wood, frontWall);
    box(0, 2.93, 3.32, 8.90, 0.09, 0.16, woodDark, frontWall);
    const doorGroup = new THREE.Group();
    doorGroup.name = 'Aiko · Eingangstür';
    leftWall.add(doorGroup);
    for (const z of [
        1.735,
        2.665
    ]){
        box(-4.295, 0.78, z, 0.125, 1.56, 0.075, ART.woodDeep, doorGroup);
    }
    box(-4.295, 1.58, 2.20, 0.125, 0.065, 0.96, ART.woodDeep, doorGroup);
    const leaf = roundedBox(-4.330, 0.775, 2.20, 0.065, 1.49, 0.845, ART.navy, 0.012, doorGroup);
    leaf.name = 'Aiko · Türblatt';
    roundedBox(-4.282, 0.80, 2.20, 0.018, 1.35, 0.73, ART.sage, 0.006, doorGroup);
    roundedBox(-4.263, 1.12, 2.20, 0.012, 0.48, 0.56, ART.paper, 0.006, doorGroup);
    roundedBox(-4.251, 1.12, 2.20, 0.008, 0.40, 0.48, ART.facadeBlue, 0.003, doorGroup);
    roundedBox(-4.262, 0.41, 2.20, 0.012, 0.45, 0.58, 0x91aaa7, 0.005, doorGroup);
    for (const z of [
        1.82,
        2.58
    ]){
        box(-4.253, 0.80, z, 0.012, 1.28, 0.018, ART.woodDeep, doorGroup);
    }
    for (const y of [
        0.35,
        1.21
    ]){
        roundedBox(-4.251, y, 1.782, 0.018, 0.15, 0.065, 0x9297a0, 0.006, doorGroup);
        cylinder(-4.208, y, 1.777, 0.022, 0.16, 0xc5bba9, doorGroup);
    }
    const lock = roundedBox(-4.247, 0.80, 2.515, 0.022, 0.225, 0.085, 0x92989d, 0.008, doorGroup);
    lock.name = 'Aiko · Türschloss';
    const spindle = cylinder(-4.190, 0.84, 2.515, 0.021, 0.12, 0xcac1ad, doorGroup);
    spindle.rotation.z = Math.PI / 2;
    const handle = roundedBox(-4.126, 0.84, 2.416, 0.043, 0.037, 0.225, 0xd6c7a3, 0.015, doorGroup);
    handle.name = 'Aiko · Türgriff';
    sphere(-4.225, 0.724, 2.515, 0.011, 0.016, 0.011, ART.ink, doorGroup);
    const peephole = cylinder(-4.242, 1.31, 2.20, 0.020, 0.016, 0xc7b393, doorGroup);
    peephole.rotation.z = Math.PI / 2;
    peephole.name = 'Aiko · Türspion';
    roundedBox(-4.31, 0.027, 2.20, 0.23, 0.053, 0.89, 0xb4a48e, 0.012, doorGroup);
    roundedBox(-3.90, 0.025, 2.20, 0.47, 0.012, 0.55, 0x9aaca4, 0.008);
    roundedBox(-4.205, 0.89, 1.47, 0.025, 0.12, 0.082, paperWhite, 0.009, leftWall);
    const bedGroup = new THREE.Group();
    bedGroup.name = 'Aiko · Bettgruppe';
    bedGroup.position.set(-3.13, 0, -2.44);
    bedGroup.rotation.y = Math.PI / 2;
    root.add(bedGroup);
    const bedFrame = roundedBox(0, 0.19, 0, 1.56, 0.24, 2.16, 0x937866, 0.055, bedGroup);
    bedFrame.name = 'Aiko · Einzelbett';
    for (const x of [
        -0.63,
        0.63
    ])for (const z of [
        -0.84,
        0.83
    ]){
        box(x, 0.105, z, 0.105, 0.20, 0.13, woodDark, bedGroup);
    }
    roundedBox(0, 0.38, 0, 1.47, 0.18, 2.05, warmLinen, 0.075, bedGroup);
    roundedBox(0, 0.63, -1.03, 1.60, 0.76, 0.13, 0xa88973, 0.045, bedGroup);
    for (const x of [
        -0.47,
        0,
        0.47
    ]){
        box(x, 0.62, -0.96, 0.045, 0.60, 0.025, 0x785d50, bedGroup);
    }
    roundedBox(0, 0.49, 0.47, 1.40, 0.115, 1.09, navyLinen, 0.058, bedGroup);
    roundedBox(0, 0.52, -0.08, 1.37, 0.055, 0.14, 0x6e8ca0, 0.025, bedGroup);
    roundedBox(0, 0.557, 0.77, 1.28, 0.013, 0.045, ART.aqua, 0.006, bedGroup);
    roundedBox(0, 0.56, -0.04, 1.25, 0.010, 0.065, 0xc6d7db, 0.004, bedGroup);
    for (const x of [
        -0.36,
        0.36
    ]){
        roundedBox(x, 0.52, -0.69, 0.63, 0.14, 0.43, paperWhite, 0.055, bedGroup);
        roundedBox(x, 0.575, -0.67, 0.51, 0.024, 0.31, 0xfffcf4, 0.010, bedGroup);
    }
    for (const z of [
        0.18,
        0.48,
        0.75
    ]){
        box(0, 0.553, z, 1.27, 0.007, 0.012, 0xa8bac8, bedGroup);
    }
    const bedside = new THREE.Group();
    bedside.name = 'Aiko · Nachttisch';
    root.add(bedside);
    const bedsideX = -3.92;
    const bedsideZ = -1.36;
    roundedBox(bedsideX, 0.37, bedsideZ, 0.42, 0.055, 0.45, honeyWood, 0.024, bedside);
    for (const x of [
        bedsideX - 0.16,
        bedsideX + 0.16
    ]){
        for (const z of [
            bedsideZ - 0.17,
            bedsideZ + 0.17
        ]){
            box(x, 0.17, z, 0.045, 0.31, 0.045, woodDark, bedside);
        }
    }
    roundedBox(bedsideX, 0.19, bedsideZ, 0.34, 0.045, 0.36, 0xc6a688, 0.012, bedside);
    roundedBox(bedsideX, 0.289, bedsideZ + 0.214, 0.33, 0.095, 0.018, ART.linen, 0.008, bedside);
    roundedBox(bedsideX, 0.304, bedsideZ + 0.228, 0.075, 0.015, 0.009, ART.woodDeep, 0.005, bedside);
    cylinder(bedsideX, 0.430, bedsideZ, 0.067, 0.045, ART.woodDeep, bedside);
    cylinder(bedsideX, 0.510, bedsideZ, 0.014, 0.13, ART.woodDeep, bedside);
    cylinder(bedsideX, 0.615, bedsideZ, 0.132, 0.19, ART.paper, bedside, 0.072);
    addObstacle(-3.13, -2.44, 2.20, 1.62);
    addObstacle(bedsideX, bedsideZ, 0.51, 0.54);
    const kitchenBase = new THREE.Group();
    kitchenBase.name = 'Aiko · Küchenzeile';
    kitchenBase.position.z = -0.17;
    root.add(kitchenBase);
    roundedBox(2.53, 0.275, -2.85, 1.47, 0.52, 0.60, ART.linen, 0.035, kitchenBase);
    const kitchenTop = roundedBox(2.53, 0.56, -2.85, 1.53, 0.065, 0.66, paperWhite, 0.027, kitchenBase);
    kitchenTop.name = 'Aiko · Küchenarbeitsplatte';
    roundedBox(2.13, 0.597, -2.87, 0.42, 0.012, 0.33, 0x9fb5ba, 0.011, kitchenBase);
    roundedBox(2.13, 0.604, -2.86, 0.32, 0.006, 0.23, 0x627c88, 0.008, kitchenBase);
    cylinder(2.14, 0.613, -2.86, 0.02, 0.006, 0xcbd4d2, kitchenBase);
    curvedTube([
        new THREE.Vector3(2.26, 0.60, -3.07),
        new THREE.Vector3(2.26, 0.73, -3.07),
        new THREE.Vector3(2.20, 0.77, -3.02),
        new THREE.Vector3(2.13, 0.72, -2.95)
    ], 0.012, 0xb7c4c5, kitchenBase);
    cylinder(2.36, 0.61, -3.05, 0.018, 0.043, 0xc9c5ba, kitchenBase);
    for (const x of [
        2.68,
        3.04
    ]){
        cylinder(x, 0.603, -2.88, 0.10, 0.012, 0x3b4657, kitchenBase);
        cylinder(x, 0.611, -2.88, 0.068, 0.008, 0x798b92, kitchenBase);
        cylinder(x, 0.605, -2.61, 0.018, 0.025, 0xa7a7a5, kitchenBase);
    }
    for (const x of [
        2.09,
        2.53,
        2.97
    ]){
        roundedBox(x, 0.28, -2.525, 0.40, 0.39, 0.033, ART.paper, 0.018, kitchenBase);
        roundedBox(x, 0.423, -2.502, 0.18, 0.018, 0.020, 0xb8a798, 0.008, kitchenBase);
    }
    box(2.53, 0.075, -2.53, 1.43, 0.05, 0.028, 0xa69483, kitchenBase);
    box(2.53, 0.89, -3.325, 1.57, 0.54, 0.020, 0xe4e8df, backWall);
    for (const y of [
        0.755,
        0.90,
        1.045
    ]){
        box(2.53, y, -3.302, 1.48, 0.009, 0.012, 0xe4d5c5, backWall);
    }
    for (const x of [
        2.14,
        2.53,
        2.92
    ]){
        box(x, 0.89, -3.301, 0.008, 0.49, 0.012, 0xe4d5c5, backWall);
    }
    roundedBox(2.53, 1.225, -3.21, 1.28, 0.065, 0.28, honeyWood, 0.018, backWall);
    for (const [x, tint] of [
        [
            2.16,
            0xe7c9b9
        ],
        [
            2.41,
            0xd5e5db
        ],
        [
            2.68,
            0xd3dfeb
        ]
    ]){
        cylinder(x, 1.34, -3.21, 0.074, 0.16, tint, backWall);
        cylinder(x, 1.427, -3.21, 0.079, 0.015, paperWhite, backWall);
    }
    for (const x of [
        3.055,
        3.245
    ]){
        box(x, 1.02, -3.296, 0.023, 0.046, 0.115, woodDark, backWall);
    }
    box(3.15, 1.02, -3.24, 0.21, 0.016, 0.026, woodDark, backWall);
    roundedBox(3.15, 0.89, -3.18, 0.19, 0.24, 0.035, 0xbad4cf, 0.018, backWall);
    const cooker = new THREE.Group();
    cooker.name = 'Aiko · Reiskocher';
    kitchenBase.add(cooker);
    roundedBox(3.10, 0.6775, -2.61, 0.19, 0.17, 0.19, 0xf4eadd, 0.035, cooker);
    roundedBox(3.10, 0.775, -2.61, 0.20, 0.025, 0.19, ART.aqua, 0.011, cooker);
    roundedBox(3.10, 0.797, -2.61, 0.085, 0.015, 0.043, ART.paper, 0.007, cooker);
    roundedBox(3.065, 0.696, -2.510, 0.075, 0.032, 0.010, ART.navy, 0.006, cooker);
    sphere(3.155, 0.698, -2.507, 0.009, 0.009, 0.006, 0xe6b89c, cooker);
    addObstacle(2.53, -3.02, 1.59, 0.74);
    const fridgeGroup = new THREE.Group();
    fridgeGroup.name = 'Aiko · Kühlschrankeinheit';
    fridgeGroup.position.z = -0.25;
    root.add(fridgeGroup);
    const fridge = roundedBox(3.74, 0.645, -2.70, 0.58, 1.27, 0.69, ART.facadeSage, 0.050, fridgeGroup);
    fridge.name = 'Aiko · Kühlschrank';
    roundedBox(3.74, 0.82, -2.343, 0.53, 0.018, 0.022, 0xbcc8c2, 0.008, fridgeGroup);
    roundedBox(3.51, 0.975, -2.335, 0.031, 0.23, 0.020, 0x99aea9, 0.010, fridgeGroup);
    roundedBox(3.51, 0.415, -2.335, 0.031, 0.21, 0.020, 0x99aea9, 0.010, fridgeGroup);
    roundedBox(3.74, 1.16, -2.33, 0.25, 0.035, 0.012, 0xf7f6ef, 0.006, fridgeGroup);
    sphere(3.87, 1.17, -2.319, 0.012, 0.012, 0.005, 0xb0c9bd, fridgeGroup);
    addObstacle(3.74, -2.95, 0.64, 0.74);
    const dining = new THREE.Group();
    dining.name = 'Aiko · Essplatz';
    root.add(dining);
    const diningX = 0.55;
    const diningZ = -1.55;
    const diningTop = roundedBox(diningX, 0.50, diningZ, 1.36, 0.065, 0.72, honeyWood, 0.028, dining);
    diningTop.name = 'Aiko · Esstischplatte';
    for (const x of [
        diningX - 0.54,
        diningX + 0.54
    ]){
        for (const z of [
            diningZ - 0.26,
            diningZ + 0.26
        ]){
            box(x, 0.24, z, 0.067, 0.455, 0.067, woodDark, dining);
        }
    }
    for (const x of [
        diningX - 0.30,
        diningX + 0.30
    ]){
        const setting = new THREE.Group();
        setting.name = 'Aiko · Gedeck';
        dining.add(setting);
        cylinder(x, 0.545, diningZ, 0.132, 0.016, ART.paper, setting);
        cylinder(x, 0.571, diningZ, 0.087, 0.048, ART.facadeBlue, setting, 0.107);
        cylinder(x, 0.598, diningZ, 0.083, 0.008, 0xe7e1d7, setting);
        for (const dz of [
            -0.024,
            0.024
        ]){
            box(x + 0.18, 0.545, diningZ + dz, 0.21, 0.009, 0.009, ART.woodDeep, setting);
        }
    }
    const diningChairs = [
        {
            name: 'Aiko · Essstuhl links',
            x: -0.55,
            z: diningZ,
            angle: -Math.PI / 2
        },
        {
            name: 'Aiko · Essstuhl rechts',
            x: 1.66,
            z: diningZ,
            angle: Math.PI / 2
        },
        {
            name: 'Aiko · Essstuhl vorne',
            x: diningX,
            z: -0.77,
            angle: 0
        }
    ];
    for (const spec of diningChairs){
        const chair = new THREE.Group();
        chair.name = spec.name;
        chair.position.set(spec.x, 0, spec.z);
        chair.rotation.y = spec.angle;
        dining.add(chair);
        roundedBox(0, 0.24, 0, 0.42, 0.075, 0.43, honeyWood, 0.023, chair);
        roundedBox(0, 0.291, -0.02, 0.36, 0.035, 0.34, ART.linen, 0.016, chair);
        for (const x of [
            -0.15,
            0.15
        ]){
            for (const z of [
                -0.145,
                0.145
            ]){
                box(x, 0.10, z, 0.046, 0.19, 0.046, woodDark, chair);
            }
            box(x, 0.44, 0.20, 0.045, 0.42, 0.050, woodDark, chair);
        }
        roundedBox(0, 0.56, 0.20, 0.36, 0.22, 0.055, ART.sage, 0.018, chair);
        addObstacle(spec.x, spec.z, 0.47, 0.49);
    }
    addObstacle(diningX, diningZ, 1.42, 0.78);
    const deskAssembly = new THREE.Group();
    deskAssembly.name = 'Aiko · Schreibtischecke';
    deskAssembly.position.z = 1.08;
    root.add(deskAssembly);
    const deskTop = roundedBox(2.38, 0.515, 1.87, 1.70, 0.07, 0.72, honeyWood, 0.029, deskAssembly);
    deskTop.name = 'Aiko · Schreibtischplatte';
    const deskLeftLegs = new THREE.Group();
    deskLeftLegs.name = 'Aiko · Schreibtischbeine links';
    deskAssembly.add(deskLeftLegs);
    for (const z of [
        1.59,
        2.15
    ]){
        box(1.67, 0.2525, z, 0.055, 0.455, 0.055, woodDark, deskLeftLegs);
    }
    const laptop = new THREE.Group();
    laptop.name = 'Aiko · Laptop';
    deskAssembly.add(laptop);
    const keyboard = roundedBox(2.21, 0.57, 1.755, 0.54, 0.025, 0.32, ART.navy, 0.008, laptop);
    keyboard.name = 'Aiko · Laptop Tastatur';
    roundedBox(2.21, 0.585, 1.77, 0.47, 0.006, 0.19, 0x8397a3, 0.003, laptop);
    for (const z of [
        1.735,
        1.78,
        1.825
    ]){
        box(2.18, 0.591, z, 0.37, 0.002, 0.004, 0xd4e2e4, laptop);
    }
    roundedBox(2.21, 0.594, 1.654, 0.10, 0.003, 0.031, 0xb6c9ca, 0.002, laptop);
    const laptopScreen = roundedBox(2.21, 0.762, 1.952, 0.54, 0.34, 0.032, 0x4c627d, 0.010, laptop);
    laptopScreen.name = 'Aiko · Laptop Bildschirm';
    laptopScreen.rotation.x = 0.10;
    const screen = roundedBox(2.21, 0.765, 1.925, 0.47, 0.274, 0.009, 0xcde6e4, 0.004, laptop);
    screen.name = 'Aiko · Laptop Displayfläche';
    screen.rotation.x = 0.10;
    box(2.21, 0.655, 1.916, 0.32, 0.012, 0.012, 0xa6c6bf, laptop);
    const notebooks = new THREE.Group();
    notebooks.name = 'Aiko · Notizbuch-Stapel';
    deskAssembly.add(notebooks);
    for (const [x, y, w, tint] of [
        [
            2.85,
            0.562,
            0.20,
            sakuraPink
        ],
        [
            2.86,
            0.586,
            0.17,
            softBlue
        ]
    ]){
        roundedBox(x, y, 1.70, w, 0.022, 0.24, tint, 0.008, notebooks);
        box(x + 0.004, y + 0.001, 1.712, w - 0.028, 0.010, 0.194, ART.paper, notebooks);
        box(x - w / 2 + 0.008, y + 0.009, 1.70, 0.014, 0.007, 0.230, ART.woodDeep, notebooks);
    }
    cylinder(1.78, 0.625, 2.09, 0.065, 0.15, 0xe8dfd1, deskAssembly);
    cylinder(1.78, 0.707, 2.09, 0.068, 0.008, 0xf9f5eb, deskAssembly);
    for (const x of [
        1.75,
        1.79,
        1.83
    ]){
        box(x, 0.73, 2.09, 0.012, 0.11, 0.012, x > 1.80 ? sailor : blush, deskAssembly);
    }
    cylinder(3.01, 0.563, 2.10, 0.080, 0.018, woodDark, deskAssembly);
    curvedTube([
        new THREE.Vector3(3.01, 0.58, 2.10),
        new THREE.Vector3(2.98, 0.77, 2.10),
        new THREE.Vector3(2.89, 0.84, 2.02)
    ], 0.014, woodDark, deskAssembly);
    cylinder(2.89, 0.815, 2.02, 0.10, 0.075, 0xf3e4d0, deskAssembly, 0.055);
    const pedestal = new THREE.Group();
    pedestal.name = 'Aiko · Schreibtisch-Unterschrank';
    deskAssembly.add(pedestal);
    roundedBox(3.01, 0.25, 1.87, 0.38, 0.45, 0.63, 0xb89578, 0.023, pedestal);
    for (const y of [
        0.16,
        0.29,
        0.41
    ]){
        roundedBox(3.01, y, 1.542, 0.29, 0.105, 0.018, 0xdfc0a5, 0.008, pedestal);
        roundedBox(3.01, y + 0.012, 1.526, 0.092, 0.017, 0.013, 0x907b68, 0.006, pedestal);
    }
    const deskChair = new THREE.Group();
    deskChair.name = 'Aiko · Schreibtischstuhl';
    deskAssembly.add(deskChair);
    roundedBox(2.38, 0.27, 0.99, 0.56, 0.12, 0.48, 0xc3a58f, 0.042, deskChair);
    for (const x of [
        2.16,
        2.60
    ])for (const z of [
        0.83,
        1.16
    ]){
        box(x, 0.13, z, 0.051, 0.23, 0.051, woodDark, deskChair);
    }
    roundedBox(2.38, 0.345, 0.99, 0.49, 0.039, 0.40, ART.linen, 0.018, deskChair);
    addObstacle(2.38, 2.95, 1.76, 0.78);
    addObstacle(2.38, 2.07, 0.62, 0.55);
    const shelfZ = 0.66;
    const bookshelf = new THREE.Group();
    bookshelf.name = 'Aiko · Bücherregal';
    bookshelf.scale.set(0.90, 0.82, 0.80);
    bookshelf.position.set(-0.544, 0, 0.132);
    root.add(bookshelf);
    const shelfBack = box(-4.14, 0.98, shelfZ, 0.035, 1.77, 1.57, ART.woodLight, bookshelf);
    shelfBack.name = 'Aiko · Regalrückwand';
    for (const z of [
        shelfZ - 0.79,
        shelfZ + 0.79
    ]){
        roundedBox(-3.86, 0.98, z, 0.60, 1.89, 0.078, honeyWood, 0.026, bookshelf);
        roundedBox(-3.56, 0.98, z, 0.046, 1.76, 0.093, woodDark, 0.014, bookshelf);
    }
    for (const y of [
        0.105,
        0.36,
        0.81,
        1.26,
        1.72,
        1.91
    ]){
        roundedBox(-3.855, y, shelfZ, 0.61, 0.055, 1.66, y === 1.91 ? honeyWood : ART.woodLight, 0.015, bookshelf);
        box(-3.537, y, shelfZ, 0.018, 0.045, 1.57, woodDark, bookshelf);
    }
    const bookColors = [
        ART.aqua,
        ART.pink,
        ART.linen,
        ART.sage,
        0xa2b8ce,
        0xe8d9b7
    ];
    for (const y of [
        0.39,
        0.84,
        1.29
    ]){
        for(let j = 0; j < 7; j += 1){
            const bookHeight = 0.27 + j * 3 % 5 * 0.014;
            const book = roundedBox(-3.83, y + bookHeight / 2, shelfZ - 0.63 + j * 0.19, 0.17, bookHeight, 0.125, bookColors[(j + Math.floor(y * 6)) % bookColors.length], 0.012, bookshelf);
            book.rotation.x = j % 5 === 0 ? 0.09 : 0;
        }
    }
    for(let i = 0; i < 3; i += 1){
        roundedBox(-3.79, 1.76 + i * 0.045, shelfZ + 0.34, 0.32, 0.037, 0.39 - i * 0.02, [
            ART.sage,
            ART.linen,
            ART.aqua
        ][i], 0.008, bookshelf);
    }
    addObstacle(-4.00, shelfZ, 0.66, 1.40);
    const rug = mesh(new THREE.PlaneGeometry(3.25, 1.90), flat({
        color: ART.aqua,
        side: THREE.DoubleSide
    }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(-0.35, 0.02, 0.83);
    rug.receiveShadow = true;
    const rugInset = mesh(new THREE.PlaneGeometry(3.10, 1.73), flat({
        color: 0xd7dfd4,
        side: THREE.DoubleSide
    }));
    rugInset.rotation.x = -Math.PI / 2;
    rugInset.position.set(-0.35, 0.026, 0.83);
    const cushions = new THREE.Group();
    cushions.name = 'Aiko · Sitzkissen';
    root.add(cushions);
    for (const [x, z, tint] of [
        [
            -1.48,
            0.87,
            0xa9bdb6
        ],
        [
            0.82,
            0.87,
            0xd2b7b4
        ],
        [
            -0.33,
            0.16,
            0xb6c8bb
        ],
        [
            -0.33,
            1.56,
            0xc8b7b6
        ]
    ]){
        roundedBox(x, 0.06, z, 0.53, 0.075, 0.47, tint, 0.035, cushions);
        roundedBox(x, 0.104, z, 0.36, 0.009, 0.30, 0xe7e2d8, 0.004, cushions);
    }
    const coffeeTop = roundedBox(-0.33, 0.30, 0.87, 1.45, 0.12, 0.72, honeyWood, 0.048);
    coffeeTop.name = 'Aiko · Couchtischplatte';
    for (const x of [
        -0.90,
        0.24
    ])for (const z of [
        0.61,
        1.13
    ])box(x, 0.14, z, 0.075, 0.26, 0.075, woodDark);
    const bookOnCoffeeTable = new THREE.Group();
    bookOnCoffeeTable.name = 'Aiko · Buch auf Couchtisch';
    root.add(bookOnCoffeeTable);
    roundedBox(-0.62, 0.387, 0.85, 0.30, 0.052, 0.20, ART.paper, 0.014, bookOnCoffeeTable);
    roundedBox(-0.62, 0.414, 0.85, 0.32, 0.012, 0.22, 0xe7b7aa, 0.006, bookOnCoffeeTable);
    box(-0.766, 0.386, 0.85, 0.013, 0.05, 0.22, ART.navy, bookOnCoffeeTable);
    const cup = new THREE.Group();
    cup.name = 'Aiko · Teetasse';
    root.add(cup);
    cylinder(0.02, 0.421, 0.87, 0.097, 0.12, ART.paper, cup, 0.112);
    cylinder(0.02, 0.484, 0.87, 0.099, 0.007, 0x99b8a5, cup);
    const cupHandle = mesh(new THREE.TorusGeometry(0.051, 0.013, 7, 13), pale(ART.paper), cup);
    cupHandle.position.set(0.139, 0.432, 0.87);
    cylinder(0.02, 0.370, 0.87, 0.13, 0.020, 0xe2c8a9, cup);
    addObstacle(-0.33, 0.87, 1.49, 0.82);
    const housePlant = new THREE.Group();
    housePlant.name = 'Aiko · Zimmerpflanze';
    housePlant.position.set(-1.75, 0, 2.70);
    root.add(housePlant);
    cylinder(0, 0.2025, 0, 0.26, 0.405, ART.pink, housePlant, 0.31);
    cylinder(0, 0.417, 0, 0.245, 0.025, ART.woodDeep, housePlant);
    for (const [dx, dz, height, tilt] of [
        [
            -0.19,
            -0.04,
            0.73,
            0.55
        ],
        [
            0.20,
            0.06,
            0.79,
            -0.52
        ],
        [
            -0.02,
            -0.18,
            0.87,
            0.13
        ],
        [
            0.03,
            0.18,
            0.82,
            -0.16
        ]
    ]){
        const stalk = cylinder(dx * 0.4, 0.56, dz * 0.4, 0.021, height - 0.37, ART.leafDeep, housePlant);
        stalk.rotation.z = -tilt * 0.22;
        const leaf = sphere(dx, height, dz, 0.215, 0.080, 0.125, ART.leaf, housePlant);
        leaf.rotation.z = tilt;
    }
    sphere(0, 0.99, 0, 0.145, 0.087, 0.115, ART.leafDeep, housePlant);
    addObstacle(-1.75, 2.70, 0.67, 0.67);
    box(-4.29, 1.79, -1.22, 0.055, 0.76, 0.82, ART.woodDeep, leftWall);
    box(-4.253, 1.79, -1.22, 0.012, 0.66, 0.72, ART.facadeBlue, leftWall);
    sphere(-4.239, 1.69, -1.39, 0.012, 0.18, 0.21, ART.roofTeal, leftWall);
    sphere(-4.237, 1.66, -1.08, 0.011, 0.12, 0.18, ART.leaf, leftWall);
    sphere(-4.235, 1.96, -1.13, 0.012, 0.082, 0.085, ART.blossom, leftWall);
    const clock = cylinder(3.18, 2.36, -3.29, 0.16, 0.045, 0xe8ded3, backWall);
    clock.rotation.x = Math.PI / 2;
    cylinder(0, 2.88, 0.10, 0.027, 0.28, woodDark);
    const lamp = cylinder(0, 2.63, 0.10, 0.37, 0.25, 0xf6e5ca, root, 0.16);
    lamp.material = pale(0xf7edda);
    addRoomDetailPass({
        laptop,
        bookshelf,
        dining,
        cup,
        plant: housePlant,
        backWall,
        cooker
    });
    let exteriorRoof = null;
    let exterior = null;
    if (options.includeHouseExterior !== false) {
        exteriorRoof = new THREE.Group();
        exteriorRoof.name = 'Aiko · Hausdach';
        root.add(exteriorRoof);
        const roofHalfWidth = 4.72;
        const roofRise = 1.06;
        const roofSlope = Math.atan2(roofRise, roofHalfWidth);
        const roofPanelLength = Math.hypot(roofHalfWidth, roofRise) + 0.12;
        for (const sign of [
            -1,
            1
        ]){
            const roofPanel = box(sign * roofHalfWidth / 2, 2.97 + roofRise / 2, 0, roofPanelLength, 0.16, 7.70, ART.roofBlue, exteriorRoof);
            roofPanel.rotation.z = -sign * roofSlope;
        }
        box(0, 4.035, 0, 0.22, 0.18, 7.80, ART.roofBlue, exteriorRoof);
        const gable = new THREE.Shape();
        gable.moveTo(-4.44, 0);
        gable.lineTo(4.44, 0);
        gable.lineTo(0, roofRise * 4.44 / roofHalfWidth);
        gable.closePath();
        for (const z of [
            -3.51,
            3.51
        ]){
            const triangle = mesh(new THREE.ExtrudeGeometry(gable, {
                depth: 0.08,
                bevelEnabled: false
            }), pale(cream), exteriorRoof);
            triangle.position.set(0, 2.96, z - 0.04);
        }
        exterior = buildAikoExterior();
        root.add(exterior.facade, exterior.garden);
        exteriorRoof.add(exterior.roofDetails);
        exterior.facade.visible = false;
        exteriorRoof.visible = false;
    }
    return {
        root,
        area: {
            bounds: {
                minX: -4.25,
                maxX: 4.25,
                minZ: -3.25,
                maxZ: 3.25
            },
            obstacles,
            radius: 0.23
        },
        setExteriorView (enabled) {
            if (exteriorParts) exteriorParts.visible = true;
            root.userData.exteriorView = enabled;
        },
        updateCameraWalls (cameraPosition, distance) {
            const showcase = root.userData.exteriorView === true;
            const visible = wallsForCamera(cameraPosition, showcase);
            backWall.visible = visible.back;
            frontWall.visible = visible.front;
            leftWall.visible = visible.left;
            rightWall.visible = visible.right;
            if (exteriorRoof) exteriorRoof.visible = showcase;
            if (exterior) exterior.facade.visible = showcase;
        }
    };
}
