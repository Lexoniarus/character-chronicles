import * as THREE from 'three';
import { ART, animeSurface } from './environmentStyle.js';
const FLOOR = -0.425;
function block(parent, name, x, y, z, w, h, d, tint) {
    const item = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), animeSurface(tint, 'soft3'));
    item.name = name;
    item.position.set(x, y, z);
    item.receiveShadow = true;
    item.castShadow = false;
    parent.add(item);
    return item;
}
function signage(parent, name, label, x, y, z, w, h, base, ink) {
    const material = animeSurface(ART.paper, 'soft3');
    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.fillStyle = base;
            ctx.fillRect(0, 0, 1024, 256);
            ctx.fillStyle = ink;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = 'bold 126px "Yu Gothic", "Meiryo", "Noto Sans JP", sans-serif';
            ctx.fillText(label, 512, 134, 950);
            const texture = new THREE.CanvasTexture(canvas);
            texture.colorSpace = THREE.SRGBColorSpace;
            material.map = texture;
            material.needsUpdate = true;
        }
    }
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    face.name = name;
    face.position.set(x, y, z);
    face.castShadow = false;
    parent.add(face);
    return face;
}
function parkedKeiCar(parent, x, z, tint) {
    const car = new THREE.Group();
    car.name = 'Sakura · Kleiner geparkter Kei-Wagen';
    car.position.set(x, 0.09, z);
    parent.add(car);
    block(car, 'Sakura · Karosserie', 0, 0.65, 0, 1.37, 0.62, 2.72, tint);
    block(car, 'Sakura · Fahrzeugdach', 0, 1.19, -0.10, 1.19, 0.55, 1.82, tint);
    block(car, 'Sakura · Windschutzscheibe', 0, 1.20, 0.835, 1.07, 0.44, 0.047, ART.facadeBlue);
    block(car, 'Sakura · Heckscheibe', 0, 1.21, -1.035, 1.06, 0.39, 0.045, ART.facadeBlue);
    for (const side of [
        -1,
        1
    ]){
        block(car, 'Sakura · Seitenscheibe', side * 0.62, 1.22, -0.09, 0.043, 0.42, 1.32, ART.facadeBlue);
        block(car, 'Sakura · Seitenspiegel', side * 0.77, 1.01, 0.72, 0.21, 0.14, 0.16, ART.ink);
        for (const positionZ of [
            -0.86,
            0.88
        ]){
            const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.15, 11), animeSurface(ART.ink, 'soft3'));
            tyre.name = 'Sakura · Autoreifen';
            tyre.rotation.z = Math.PI / 2;
            tyre.position.set(side * 0.67, 0.30, positionZ);
            car.add(tyre);
        }
        block(car, 'Sakura · Scheinwerfer', side * 0.46, 0.80, 1.383, 0.32, 0.18, 0.04, ART.paper);
        block(car, 'Sakura · Rückleuchte', side * 0.46, 0.79, -1.383, 0.27, 0.17, 0.040, ART.pink);
    }
    block(car, 'Sakura · Stoßstange', 0, 0.50, 1.40, 1.30, 0.20, 0.10, ART.woodDeep);
    return car;
}
export function buildNeighborhoodMarket() {
    const root = new THREE.Group();
    root.name = 'Sakura · Nachbarschaftssupermarkt';
    root.userData.role = 'retail-landmark';
    root.userData.futureInterior = true;
    root.userData.walkable = false;
    root.position.set(20.0, FLOOR, -31.2);
    root.rotation.y = Math.PI / 2;
    const body = new THREE.Group();
    body.name = 'Sakura · Supermarktgebäude';
    root.add(body);
    block(body, 'Sakura · Ladenfundament', 0, 0.13, 0, 14.5, 0.26, 8.80, 0xbcb6b3);
    block(body, 'Sakura · Markthalle', 0, 2.08, -0.78, 13.65, 4.16, 7.03, ART.facadeCream);
    block(body, 'Sakura · Flachdach', 0, 4.32, 0, 14.20, 0.29, 8.85, ART.roofTeal);
    for (const x of [
        -6.67,
        6.67
    ]){
        block(body, 'Sakura · Arkadenpfeiler', x, 1.86, 3.63, 0.42, 3.72, 1.54, ART.woodLight);
        block(body, 'Sakura · Großes Seitenfenster', x * 0.975, 2.08, -1.85, 0.15, 1.66, 2.4, 0x91b8c1);
    }
    block(body, 'Sakura · Eingangsunterzug', 0, 3.88, 3.45, 13.50, 0.61, 1.45, ART.paper);
    block(body, 'Sakura · Zurückgesetzte Glasfront', 0, 1.88, 2.83, 12.38, 2.63, 0.07, 0x84acb6);
    for (const x of [
        -5.8,
        -3.3,
        -1.18,
        0,
        1.18,
        3.30,
        5.8
    ]){
        block(body, 'Sakura · Schaufenster-Sprosse', x, 1.88, 2.89, 0.075, 2.63, 0.065, ART.woodDeep);
    }
    block(body, 'Sakura · Türsturz', 0, 3.16, 2.94, 2.55, 0.13, 0.09, ART.woodDeep);
    for (const x of [
        -1.10,
        1.10
    ]){
        block(body, 'Sakura · Schiebetürgriff', x, 1.59, 2.99, 0.045, 0.27, 0.05, ART.paper);
    }
    block(body, 'Sakura · Ladenschildträger', 0, 3.68, 4.28, 9.45, 0.72, 0.12, ART.roofBlue);
    signage(body, 'Sakura · Supermarkt-Schriftzug', 'こもれびマート', 0, 3.68, 4.356, 8.99, 0.61, '#f8f1e4', '#3e6675');
    for (const x of [
        -4.95,
        4.95
    ]){
        block(body, 'Sakura · Leuchtkasten', x, 3.68, 4.36, 0.29, 0.53, 0.075, ART.aqua);
    }
    const court = new THREE.Group();
    court.name = 'Sakura · Supermarktvorplatz';
    root.add(court);
    block(court, 'Sakura · Gepflasterter Vorplatz', 0, 0.057, 7.0, 14.95, 0.11, 6.85, ART.sidewalk);
    for (const x of [
        -3.95,
        0,
        3.95
    ]){
        block(court, 'Sakura · Kurzzeitparkplätze', x, 0.127, 8.18, 0.055, 0.017, 3.20, ART.paper);
    }
    block(court, 'Sakura · Parkplatz-Beschriftung', 0, 0.137, 9.79, 11.67, 0.018, 0.045, ART.paper);
    parkedKeiCar(court, -2.55, 8.23, ART.facadeRose);
    parkedKeiCar(court, 2.70, 8.23, ART.facadeBlue);
    const carts = new THREE.Group();
    carts.name = 'Sakura · Einkaufswagen-Station';
    court.add(carts);
    for (const x of [
        -5.45,
        -3.80
    ]){
        block(carts, 'Sakura · Wagenstation Pfosten', x, 0.77, 5.78, 0.10, 1.53, 0.10, ART.woodDeep);
    }
    block(carts, 'Sakura · Einkaufswagen-Regendach', -4.63, 1.55, 5.78, 1.91, 0.13, 2.24, ART.roofBlue);
    for(let i = 0; i < 3; i += 1){
        const z = 5.10 + i * 0.46;
        block(carts, 'Sakura · Einkaufswagen-Korb', -4.62, 0.76, z, 0.68, 0.48, 0.35, ART.aqua);
        block(carts, 'Sakura · Einkaufswagen-Schiebegriff', -4.62, 1.03, z + 0.16, 0.78, 0.06, 0.07, ART.woodDeep);
        for (const x of [
            -4.88,
            -4.35
        ]){
            block(carts, 'Sakura · Einkaufswagen-Rad', x, 0.20, z, 0.085, 0.16, 0.15, ART.ink);
        }
    }
    for (const [x, label, tint] of [
        [
            4.25,
            'PET',
            ART.sage
        ],
        [
            5.21,
            '紙',
            ART.facadeBlue
        ]
    ]){
        block(court, 'Sakura · Recyclingcontainer', x, 0.48, 5.16, 0.77, 0.94, 0.77, tint);
        block(court, 'Sakura · Einwurföffnung', x, 0.91, 5.58, 0.49, 0.08, 0.04, ART.navy);
        signage(court, 'Sakura · Wertstoff-Beschriftung', label, x, 0.59, 5.552, 0.53, 0.24, '#f8f1e4', '#436077');
    }
    block(court, 'Sakura · Getränkeautomat', 6.22, 0.84, 6.06, 0.95, 1.68, 0.83, ART.paper);
    block(court, 'Sakura · Getränkeauswahl', 6.22, 1.17, 6.50, 0.74, 0.68, 0.04, ART.navy);
    for(let i = 0; i < 9; i += 1){
        block(court, 'Sakura · Flaschen im Automat', 5.94 + i % 3 * 0.28, 1.04 + Math.floor(i / 3) * 0.16, 6.535, 0.11, 0.12, 0.024, i % 2 ? ART.aqua : ART.pink);
    }
    for (const x of [
        -6.68,
        6.68
    ]){
        block(court, 'Sakura · Blumenbeet am Markteingang', x, 0.34, 4.74, 0.59, 0.46, 1.0, ART.woodLight);
        for (const z of [
            4.42,
            4.72,
            5.02
        ]){
            block(court, 'Sakura · Beetpflanze', x, 0.61, z, 0.32, 0.31, 0.30, ART.leaf);
        }
    }
    return root;
}
export function parkElevation(x, z) {
    const edgeX = Math.max(0, 1 - (x / 8.5) ** 2);
    const edgeZ = Math.max(0, 1 - (z / 6.5) ** 2);
    return 0.68 * edgeX * edgeZ * (0.73 + 0.27 * Math.cos(x * 0.28 + z * 0.14));
}
export function buildPocketPark() {
    const park = new THREE.Group();
    park.name = 'Sakura · Kleiner Park am Hang';
    park.position.set(-79, 0, -25);
    park.userData.walkable = false;
    park.userData.elevationModel = 'shared-park-heightfield';
    const surface = new THREE.Group();
    surface.name = 'Sakura · Parkrelief';
    park.add(surface);
    const columns = 26;
    const rows = 20;
    const vertices = [];
    for(let ix = 0; ix < columns; ix += 1){
        const x0 = -8.5 + ix * 17 / columns;
        const x1 = -8.5 + (ix + 1) * 17 / columns;
        for(let iz = 0; iz < rows; iz += 1){
            const z0 = -6.5 + iz * 13 / rows;
            const z1 = -6.5 + (iz + 1) * 13 / rows;
            const a = [
                x0,
                FLOOR + 0.01 + parkElevation(x0, z0),
                z0
            ];
            const b = [
                x1,
                FLOOR + 0.01 + parkElevation(x1, z0),
                z0
            ];
            const c = [
                x0,
                FLOOR + 0.01 + parkElevation(x0, z1),
                z1
            ];
            const d = [
                x1,
                FLOOR + 0.01 + parkElevation(x1, z1),
                z1
            ];
            vertices.push(...a, ...c, ...b, ...b, ...c, ...d);
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    const berm = new THREE.Mesh(geometry, animeSurface(ART.sage, 'soft3'));
    berm.name = 'Sakura · Gepflegter Gras-Hang';
    berm.castShadow = false;
    berm.receiveShadow = true;
    surface.add(berm);
    for(let i = 0; i <= 15; i += 1){
        const x = -7.8 + i * 1.04;
        const z = 0.88 * Math.sin(x * 0.30);
        block(park, 'Sakura · Parkweg Stein', x, FLOOR + parkElevation(x, z) + 0.040, z, 0.78, 0.060, 0.69, ART.sidewalk);
    }
    for (const [x, z] of [
        [
            -5.4,
            -2.9
        ],
        [
            3.2,
            -3.7
        ],
        [
            5.5,
            3.8
        ]
    ]){
        const base = FLOOR + parkElevation(x, z);
        block(park, 'Sakura · Parkbaum Stamm', x, base + 1.15, z, 0.20, 2.30, 0.20, ART.woodDeep);
        const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(1.23, 1), animeSurface(ART.blossom, 'soft3'));
        canopy.name = 'Sakura · Parkbaum Krone';
        canopy.position.set(x, base + 2.35, z);
        canopy.scale.set(1.16, 0.90, 1.10);
        park.add(canopy);
    }
    for (const x of [
        -6.3,
        -3.2,
        2.8,
        6.1
    ]){
        for (const z of [
            -5.2,
            4.9
        ]){
            const base = FLOOR + parkElevation(x, z);
            block(park, 'Sakura · Parkhecke', x, base + 0.26, z, 0.69, 0.56, 0.66, ART.leafDeep);
        }
    }
    const seatY = FLOOR + parkElevation(-1.8, -2.2);
    block(park, 'Sakura · Parkbank Sitzfläche', -1.8, seatY + 0.55, -2.2, 1.94, 0.12, 0.57, ART.woodLight);
    block(park, 'Sakura · Parkbank Lehne', -1.8, seatY + 0.87, -2.42, 1.94, 0.55, 0.12, ART.woodDeep);
    for (const x of [
        -2.6,
        -1.0
    ]){
        block(park, 'Sakura · Parkbank Fuß', x, seatY + 0.24, -2.2, 0.11, 0.50, 0.35, ART.woodDeep);
    }
    return park;
}
