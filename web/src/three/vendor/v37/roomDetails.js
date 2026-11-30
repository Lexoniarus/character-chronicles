import * as THREE from 'three';
import { ART, animeSurface } from './environmentStyle.js';
export function addRoomDetailPass(targets) {
    const materials = new Map();
    function material(color) {
        let cached = materials.get(color);
        if (!cached) {
            cached = animeSurface(color, 'soft3');
            if (!cached) throw new Error('Möbelmaterial konnte nicht erzeugt werden.');
            materials.set(color, cached);
        }
        return cached;
    }
    function mesh(parent, geometry, color, name) {
        const part = new THREE.Mesh(geometry, material(color));
        part.name = name;
        part.castShadow = true;
        part.receiveShadow = true;
        parent.add(part);
        return part;
    }
    function box(parent, name, x, y, z, w, h, d, color) {
        const part = mesh(parent, new THREE.BoxGeometry(w, h, d), color, name);
        part.position.set(x, y, z);
        return part;
    }
    const keys = new THREE.Group();
    keys.name = 'Aiko · Laptop Einzeltasten';
    targets.laptop.add(keys);
    const keyMaterial = material(ART.paper);
    const keyCount = 4 * 11;
    const keyMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), keyMaterial, keyCount);
    keyMesh.name = 'Aiko · Tastenfeld';
    const key = new THREE.Object3D();
    let keyIndex = 0;
    for(let row = 0; row < 4; row += 1){
        for(let col = 0; col < 11; col += 1){
            key.position.set(1.995 + col * 0.042, 0.594, 1.700 + row * 0.041);
            key.scale.set(0.030, 0.0035, 0.026);
            key.updateMatrix();
            keyMesh.setMatrixAt(keyIndex++, key.matrix);
        }
    }
    keyMesh.instanceMatrix.needsUpdate = true;
    keyMesh.castShadow = false;
    keys.add(keyMesh);
    box(targets.laptop, 'Aiko · Laptop Scharnier', 2.21, 0.595, 1.926, 0.42, 0.025, 0.031, 0x435a6c);
    box(targets.laptop, 'Aiko · Laptop Display-Kopfzeile', 2.21, 0.860, 1.914, 0.408, 0.020, 0.012, ART.navy);
    box(targets.laptop, 'Aiko · Laptop Fenster', 2.127, 0.751, 1.914, 0.17, 0.115, 0.013, ART.paper);
    for (const offset of [
        -0.038,
        0.0,
        0.038
    ]){
        box(targets.laptop, 'Aiko · Laptop Textzeile', 2.32, 0.737 + offset, 1.914, 0.125, 0.008, 0.015, ART.navy);
    }
    const spines = new THREE.Group();
    spines.name = 'Aiko · Lesbare Buchrücken';
    targets.bookshelf.add(spines);
    for (const y of [
        0.39,
        0.84,
        1.29
    ]){
        for(let j = 0; j < 7; j += 1){
            const z = 0.66 - 0.63 + j * 0.19;
            box(spines, 'Aiko · Buchtitel', -3.737, y + 0.145, z, 0.007, 0.052, 0.073, j % 3 ? ART.paper : ART.navy);
            box(spines, 'Aiko · Buchrückenlinie', -3.734, y + 0.041, z, 0.007, 0.012, 0.089, 0xdbb987);
        }
    }
    const teapot = new THREE.Group();
    teapot.name = 'Aiko · Teekännchen am Esstisch';
    teapot.position.set(0.55, 0.538, -1.335);
    targets.dining.add(teapot);
    const profile = [
        [
            0.035,
            0
        ],
        [
            0.087,
            0.014
        ],
        [
            0.12,
            0.050
        ],
        [
            0.127,
            0.094
        ],
        [
            0.113,
            0.127
        ],
        [
            0.076,
            0.145
        ],
        [
            0.055,
            0.145
        ]
    ].map(([r, y])=>new THREE.Vector2(r, y));
    mesh(teapot, new THREE.LatheGeometry(profile, 16), ART.paper, 'Aiko · Teekanne Keramik');
    const lid = mesh(teapot, new THREE.CylinderGeometry(0.077, 0.082, 0.018, 16), ART.facadeBlue, 'Aiko · Teekannendeckel');
    lid.position.y = 0.15;
    const knob = mesh(teapot, new THREE.SphereGeometry(0.024, 10, 8), ART.navy, 'Aiko · Teekannenknauf');
    knob.position.y = 0.176;
    const spout = mesh(teapot, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.095, 0.065, 0),
        new THREE.Vector3(-0.157, 0.09, 0),
        new THREE.Vector3(-0.195, 0.156, 0)
    ]), 9, 0.017, 7, false), ART.paper, 'Aiko · Teekannenausguss');
    spout.castShadow = false;
    const handle = mesh(teapot, new THREE.TorusGeometry(0.070, 0.018, 7, 17), ART.facadeBlue, 'Aiko · Teekannenhenkel');
    handle.position.set(0.160, 0.104, 0);
    const cupRim = mesh(targets.cup, new THREE.TorusGeometry(0.107, 0.010, 7, 20), ART.paper, 'Aiko · Tassenrand');
    cupRim.rotation.x = Math.PI / 2;
    cupRim.position.set(0.02, 0.485, 0.87);
    const tea = mesh(targets.cup, new THREE.CircleGeometry(0.087, 18), 0x9aa886, 'Aiko · Teeoberfläche');
    tea.rotation.x = -Math.PI / 2;
    tea.position.set(0.02, 0.486, 0.87);
    const cookerHandle = mesh(targets.cooker, new THREE.TorusGeometry(0.057, 0.009, 7, 16, Math.PI), ART.navy, 'Aiko · Reiskocher Tragegriff');
    cookerHandle.position.set(3.10, 0.807, -2.61);
    for (const x of [
        3.04,
        3.09,
        3.14
    ]){
        box(targets.cooker, 'Aiko · Reiskocher Anzeige', x, 0.695, -2.498, 0.020, 0.012, 0.008, x === 3.09 ? ART.pink : ART.paper);
    }
    const utensils = new THREE.Group();
    utensils.name = 'Aiko · Küchenwerkzeug an der Wand';
    targets.backWall.add(utensils);
    for (const [x, headWidth] of [
        [
            2.37,
            0.090
        ],
        [
            2.68,
            0.065
        ]
    ]){
        box(utensils, 'Aiko · Küchenutensil Stiel', x, 0.95, -3.260, 0.021, 0.32, 0.021, ART.woodDeep);
        const head = mesh(utensils, new THREE.SphereGeometry(1, 10, 8), x < 2.5 ? 0xb8bdc2 : ART.woodLight, 'Aiko · Küchenutensil Kopf');
        head.position.set(x, 0.75, -3.253);
        head.scale.set(headWidth, 0.092, 0.018);
    }
    const clockDetails = new THREE.Group();
    clockDetails.name = 'Aiko · Wanduhr mit Zeigern';
    targets.backWall.add(clockDetails);
    const ring = mesh(clockDetails, new THREE.TorusGeometry(0.132, 0.009, 7, 22), ART.woodDeep, 'Aiko · Zifferblattring');
    ring.position.set(3.18, 2.36, -3.259);
    for(let hour = 0; hour < 12; hour += 1){
        const angle = hour / 12 * Math.PI * 2;
        box(clockDetails, 'Aiko · Stundenmarkierung', 3.18 + Math.sin(angle) * 0.107, 2.36 + Math.cos(angle) * 0.107, -3.255, 0.009, 0.016, 0.010, ART.navy);
    }
    const minute = box(clockDetails, 'Aiko · Minutenzeiger', 3.18, 2.410, -3.249, 0.010, 0.108, 0.010, ART.navy);
    minute.rotation.z = -0.46;
    const hour = box(clockDetails, 'Aiko · Stundenzeiger', 3.214, 2.35, -3.246, 0.074, 0.012, 0.010, ART.navy);
    hour.rotation.z = 0.36;
    const foliage = new THREE.Group();
    foliage.name = 'Aiko · Zimmerpflanze Blattwerk';
    targets.plant.add(foliage);
    for(let i = 0; i < 7; i += 1){
        const angle = i * 2 * Math.PI / 7;
        const leafShape = new THREE.Shape();
        leafShape.moveTo(0, 0);
        leafShape.quadraticCurveTo(-0.11, 0.20, 0, 0.39);
        leafShape.quadraticCurveTo(0.13, 0.23, 0, 0);
        const leaf = mesh(foliage, new THREE.ShapeGeometry(leafShape), i % 3 === 0 ? ART.leafDeep : ART.leaf, 'Aiko · Lanzettblatt');
        leaf.material.side = THREE.DoubleSide;
        leaf.position.set(Math.sin(angle) * 0.065, 0.44, Math.cos(angle) * 0.065);
        leaf.rotation.y = angle;
        leaf.rotation.z = 0.24 * Math.sin(angle);
        leaf.rotation.x = 0.38 * Math.cos(angle);
    }
}
