import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ART, animeSurface } from './environmentStyle.js';
import { NEIGHBORHOOD_METRES } from './neighborhoodPlan.js';
import { attachResidentialPlot } from './residentialPlots.js';
import { WORLD_SURFACE } from './worldSurface.js';
function mesh(parent, name, geometry, color) {
    const part = new THREE.Mesh(geometry, animeSurface(color, 'soft3'));
    part.name = name;
    part.castShadow = false;
    part.receiveShadow = true;
    parent.add(part);
    return part;
}
function block(parent, name, x, y, z, w, h, d, color) {
    const part = mesh(parent, name, new THREE.BoxGeometry(w, h, d), color);
    part.position.set(x, y, z);
    return part;
}
function facePoint(elevation, u, y, offset, size) {
    if (elevation === '+Z') return new THREE.Vector3(u, y, size.depth / 2 + offset);
    if (elevation === '-Z') return new THREE.Vector3(u, y, -size.depth / 2 - offset);
    if (elevation === '+X') return new THREE.Vector3(size.width / 2 + offset, y, u);
    return new THREE.Vector3(-size.width / 2 - offset, y, u);
}
function wallBox(parent, elevation, name, u, y, length, height, depth, offset, size, color) {
    const alongX = elevation.endsWith('Z');
    const pos = facePoint(elevation, u, y, offset, size);
    return block(parent, name, pos.x, pos.y, pos.z, alongX ? length : depth, height, alongX ? depth : length, color);
}
function uniqueSorted(numbers) {
    return [
        ...new Set(numbers.map((number)=>Number(number.toFixed(5))))
    ].sort((a, b)=>a - b);
}
function wallWithOpenings(parent, elevation, size, openings, color) {
    const span = elevation.endsWith('Z') ? size.width : size.depth;
    const minY = 0.32;
    const uCoords = uniqueSorted([
        -span / 2,
        span / 2,
        ...openings.flatMap((opening)=>[
                opening.center - opening.width / 2,
                opening.center + opening.width / 2
            ])
    ]);
    const yCoords = uniqueSorted([
        minY,
        size.height,
        ...openings.flatMap((opening)=>[
                opening.bottom,
                opening.top
            ])
    ]);
    const panels = [];
    for(let ix = 0; ix < uCoords.length - 1; ix += 1){
        for(let iy = 0; iy < yCoords.length - 1; iy += 1){
            const u = (uCoords[ix] + uCoords[ix + 1]) / 2;
            const y = (yCoords[iy] + yCoords[iy + 1]) / 2;
            if (openings.some((slot)=>Math.abs(u - slot.center) < slot.width / 2 - 0.00001 && y > slot.bottom + 0.00001 && y < slot.top - 0.00001)) continue;
            const length = uCoords[ix + 1] - uCoords[ix];
            const height = yCoords[iy + 1] - yCoords[iy];
            if (length < 0.001 || height < 0.001) continue;
            const alongX = elevation.endsWith('Z');
            const panel = new THREE.BoxGeometry(alongX ? length : 0.18, height, alongX ? 0.18 : length);
            const pos = facePoint(elevation, u, y, 0, size);
            panel.translate(pos.x, pos.y, pos.z);
            panels.push(panel);
        }
    }
    const joined = mergeGeometries(panels, false);
    if (!joined) throw new Error(`Could not merge house elevation ${elevation}`);
    const wall = mesh(parent, `Hausmodul · Echte Wandöffnungen ${elevation}`, joined, color);
    wall.userData.assetRole = 'house.elevation.wall';
    wall.userData.openings = openings.map((opening)=>({
            ...opening
        }));
    for (const geometry of panels)geometry.dispose();
    return wall;
}
function windowModule(parent, elevation, opening, size) {
    const window = new THREE.Group();
    window.name = `Hausmodul · Fenster ${elevation} ${opening.id}`;
    window.userData.assetRole = 'house.window.sliding';
    parent.add(window);
    const h = opening.top - opening.bottom;
    const midY = (opening.top + opening.bottom) / 2;
    const u = opening.center;
    for (const du of [
        -opening.width / 2,
        opening.width / 2
    ]){
        wallBox(window, elevation, 'Hausmodul · Fensterlaibung', u + du, midY, 0.075, h + 0.075, 0.12, 0.075, size, ART.woodDeep);
    }
    for (const y of [
        opening.bottom,
        opening.top
    ]){
        wallBox(window, elevation, 'Hausmodul · Fenstersturz/Sims', u, y, opening.width + 0.11, 0.070, 0.15, 0.080, size, ART.woodLight);
    }
    wallBox(window, elevation, 'Hausmodul · Schiebefenster-Mittelsteg', u, midY, 0.044, h, 0.056, 0.105, size, ART.paper);
    wallBox(window, elevation, 'Hausmodul · Außenfensterbank', u, opening.bottom - 0.075, opening.width + 0.25, 0.080, 0.27, 0.135, size, ART.woodLight);
    const glass = wallBox(window, elevation, 'Hausmodul · Fensterverglasung', u, midY, opening.width - 0.075, h - 0.060, 0.035, 0.022, size, 0x8cb2bb);
    glass.material = glass.material.clone();
    const material = glass.material;
    material.transparent = true;
    material.opacity = 0.74;
    material.depthWrite = false;
    material.needsUpdate = true;
    glass.castShadow = false;
    if (Math.floor(opening.center * 10 + size.width) % 2 === 0) {
        wallBox(window, elevation, 'Hausmodul · Gardine', u - opening.width * 0.29, midY, opening.width * 0.36, h * 0.83, 0.026, -0.082, size, ART.linen);
    }
}
function entranceModule(parent, opening, size, variant) {
    const door = new THREE.Group();
    door.name = 'Hausmodul · Eingangstür +Z';
    door.userData.assetRole = 'house.door.front';
    parent.add(door);
    const centerY = (opening.top + opening.bottom) / 2;
    const height = opening.top - opening.bottom;
    wallBox(door, '+Z', 'Hausmodul · Türblatt', opening.center, centerY, opening.width - 0.09, height - 0.05, 0.09, -0.01, size, variant % 2 ? ART.navy : ART.woodDeep);
    for (const u of [
        opening.center - opening.width / 2,
        opening.center + opening.width / 2
    ]){
        wallBox(door, '+Z', 'Hausmodul · Türzarge', u, centerY, 0.10, height + 0.065, 0.18, 0.090, size, ART.woodLight);
    }
    wallBox(door, '+Z', 'Hausmodul · Türsturz', opening.center, opening.top, opening.width + 0.10, 0.10, 0.18, 0.090, size, ART.woodLight);
    wallBox(door, '+Z', 'Hausmodul · Oberlicht', opening.center, centerY + 0.43, opening.width * 0.55, 0.43, 0.105, 0.075, size, ART.facadeBlue);
    wallBox(door, '+Z', 'Hausmodul · Türgriff', opening.center + opening.width * 0.32, opening.bottom + 0.97, 0.10, 0.04, 0.07, 0.135, size, ART.paper);
}
function elevationModule(parent, elevation, size, openings, wall, variant) {
    const face = new THREE.Group();
    face.name = `Hausmodul · Fassade ${elevation}`;
    face.userData.assetRole = `house.facade.${elevation}`;
    parent.add(face);
    wallWithOpenings(face, elevation, size, openings, wall);
    for (const opening of openings){
        if (opening.kind === 'window') windowModule(face, elevation, opening, size);
        else entranceModule(face, opening, size, variant);
    }
    const span = elevation.endsWith('Z') ? size.width : size.depth;
    wallBox(face, elevation, 'Hausmodul · Sockelleiste', 0, 0.40, span, 0.14, 0.20, 0.15, size, ART.woodLight);
    wallBox(face, elevation, 'Hausmodul · Dachgesims', 0, size.height - 0.055, span + 0.10, 0.09, 0.26, 0.12, size, ART.woodDeep);
    for (const side of [
        -1,
        1
    ]){
        wallBox(face, elevation, 'Hausmodul · Eckbrett', side * (span / 2 - 0.085), size.height / 2, 0.105, size.height - 0.52, 0.16, 0.10, size, ART.woodLight);
    }
}
function roofModule(parent, size, roofColor, wallColor, profile) {
    const roof = new THREE.Group();
    roof.name = 'Hausmodul · Dach';
    roof.userData.assetRole = 'house.roof';
    parent.add(roof);
    const eave = 0.48;
    const roofWidth = size.width + eave * 2;
    const roofDepth = size.depth + eave * 2;
    if (profile === 3) {
        block(roof, 'Hausmodul · Flachdach', 0, size.height + 0.11, 0, roofWidth, 0.22, roofDepth, roofColor);
        for (const side of [
            -1,
            1
        ]){
            block(roof, 'Hausmodul · Flachdach Attika', side * roofWidth * 0.48, size.height + 0.31, 0, 0.11, 0.30, roofDepth, ART.paper);
        }
        return;
    }
    const rise = profile === 2 ? 0.57 : profile === 1 ? 1.20 : 0.95;
    const slope = Math.atan2(rise, roofWidth / 2);
    const slabLength = Math.hypot(roofWidth / 2, rise) + 0.11;
    for (const side of [
        -1,
        1
    ]){
        const slab = block(roof, 'Hausmodul · Satteldach-Fläche', side * roofWidth / 4, size.height + rise / 2, 0, slabLength, 0.15, roofDepth, roofColor);
        slab.rotation.z = -side * slope;
    }
    block(roof, 'Hausmodul · Dachfirst', 0, size.height + rise + 0.018, 0, 0.19, 0.13, roofDepth + 0.08, roofColor);
    const shape = new THREE.Shape();
    shape.moveTo(-size.width / 2, 0);
    shape.lineTo(size.width / 2, 0);
    shape.lineTo(0, rise * size.width / roofWidth);
    shape.closePath();
    for (const sign of [
        -1,
        1
    ]){
        const triangle = mesh(roof, 'Hausmodul · Giebel Stirnseite', new THREE.ExtrudeGeometry(shape, {
            depth: 0.12,
            bevelEnabled: false
        }), wallColor);
        triangle.position.set(0, size.height, sign * (size.depth / 2) - 0.06);
    }
}
function porchModule(parent, size, entranceX, roofColor) {
    const porch = new THREE.Group();
    porch.name = 'Hausmodul · Hauseingang und Treppe';
    porch.userData.assetRole = 'house.porch';
    parent.add(porch);
    const front = size.depth / 2;
    block(porch, 'Hausmodul · Podest', entranceX, 0.16, front + 0.40, 1.70, 0.32, 1.10, ART.sidewalk);
    block(porch, 'Hausmodul · Untere Eingangsstufe', entranceX, 0.11, front + 1.05, 1.45, 0.22, 0.54, ART.woodLight);
    const canopyTop = 2.55;
    const canopyThickness = 0.14;
    block(porch, 'Hausmodul · Eingangsüberdachung', entranceX, canopyTop - canopyThickness / 2, front + 0.45, 1.79, canopyThickness, 1.47, roofColor);
    const poleTop = canopyTop - canopyThickness;
    for (const du of [
        -0.76,
        0.76
    ]){
        block(porch, 'Hausmodul · Auf Podest stehende Stütze', entranceX + du, (poleTop + 0.32) / 2, front + 0.82, 0.095, poleTop - 0.32, 0.095, ART.woodDeep);
    }
}
function utilityModules(parent, size, variant) {
    const utility = new THREE.Group();
    utility.name = 'Hausmodul · Seitenanschlüsse';
    utility.userData.assetRole = 'house.utilities';
    parent.add(utility);
    const side = variant % 2 ? 1 : -1;
    const x = side * (size.width / 2 + 0.28);
    block(utility, 'Hausmodul · Außengerät Klimaanlage', x, 0.70, -1.48, 0.52, 0.57, 0.79, ART.paper);
    for (const y of [
        0.55,
        0.69,
        0.83
    ]){
        block(utility, 'Hausmodul · Klimagerät Lamellen', x + side * 0.27, y, -1.48, 0.016, 0.03, 0.60, ART.navy);
    }
    for (const z of [
        -1.80,
        -1.14
    ]){
        block(utility, 'Hausmodul · Klimagerät Wandkonsole', x - side * 0.22, 0.38, z, 0.26, 0.08, 0.09, ART.woodDeep);
    }
    block(utility, 'Hausmodul · Fallrohr bis Boden', -size.width / 2 + 0.13, size.height / 2, -size.depth / 2 + 0.23, 0.075, size.height, 0.075, ART.woodLight);
    block(utility, 'Hausmodul · Dachrinne Rückseite', 0, size.height - 0.07, -size.depth / 2 - 0.22, size.width + 0.40, 0.085, 0.13, ART.woodDeep);
}
function characterModules(parent, size, variant) {
    const details = new THREE.Group();
    details.name = 'Hausmodul · Haustyp und Lebenszeichen';
    details.userData.assetRole = 'house.character';
    parent.add(details);
    const profile = variant % 5;
    const wallZ = size.depth / 2;
    if (profile === 0) {
        block(details, 'Haustyp · Engawa Holzbank', -size.width * 0.23, 0.48, wallZ + 0.41, 1.85, 0.12, 0.72, ART.woodDeep);
        for (const x of [
            -size.width * 0.23 - 0.71,
            -size.width * 0.23 + 0.71
        ]){
            block(details, 'Haustyp · Engawa Stütze', x, 0.21, wallZ + 0.66, 0.09, 0.42, 0.09, ART.woodLight);
        }
        for(let bar = -3; bar <= 3; bar += 1){
            block(details, 'Haustyp · Holzlamelle Rückseite', 1.55 + bar * 0.17, 1.33, -wallZ - 0.22, 0.06, 1.40, 0.09, ART.woodLight);
        }
        return 'engawa-detached';
    }
    if (profile === 1) {
        const balconyX = -size.width * 0.22;
        block(details, 'Haustyp · Obergeschoss Balkonboden', balconyX, 2.73, wallZ + 0.52, 1.92, 0.14, 0.98, ART.woodDeep);
        for (const dx of [
            -0.87,
            0.87
        ]){
            block(details, 'Haustyp · Balkon-Bodenkonsole', balconyX + dx, 2.53, wallZ + 0.57, 0.12, 0.30, 0.69, ART.woodDeep);
            block(details, 'Haustyp · Balkonpfosten', balconyX + dx, 3.12, wallZ + 0.95, 0.075, 0.72, 0.075, ART.woodLight);
        }
        block(details, 'Haustyp · Balkongeländer', balconyX, 3.42, wallZ + 0.95, 1.85, 0.095, 0.10, ART.woodLight);
        return 'balcony-two-storey';
    }
    if (profile === 2) {
        const bayX = -size.width * 0.23;
        block(details, 'Haustyp · Tiefe Fensterblende', bayX, 2.20, wallZ + 0.33, 1.94, 0.15, 0.79, ART.roofTea);
        for (const dx of [
            -0.84,
            0.84
        ]){
            block(details, 'Haustyp · Fensterblende Strebe', bayX + dx, 1.0625, wallZ + 0.69, 0.085, 2.125, 0.085, ART.woodDeep);
        }
        for (const z of [
            -1.36,
            -1.11,
            -0.86,
            -0.61
        ]){
            block(details, 'Haustyp · Lattenfassade Seitenwand', -size.width / 2 - 0.16, 0.82, z, 0.07, 1.43, 0.11, ART.woodLight);
        }
        return 'shaded-bungalow';
    }
    if (profile === 3) {
        block(details, 'Haustyp · Flachdach Technikschacht', size.width * 0.24, size.height + 0.46, -0.55, 0.88, 0.52, 0.94, ART.paper);
        for(let level = 0; level < 4; level += 1){
            block(details, 'Haustyp · Eck-Holzlamellen', -size.width / 2 - 0.18, 0.85 + level * 0.48, -2.25, 0.10, 0.12, 0.73, ART.woodDeep);
        }
        return 'flat-roof-townhouse';
    }
    block(details, 'Haustyp · Hintereingangsregenschutz', -size.width * 0.24, 2.25, -wallZ - 0.41, 1.73, 0.14, 0.82, ART.roofTeal);
    for (const x of [
        -size.width * 0.24 - 0.63,
        -size.width * 0.24 + 0.63
    ]){
        block(details, 'Haustyp · Rückseitige Blendläden', x, 1.52, -wallZ - 0.14, 0.13, 1.06, 0.08, ART.woodDeep);
    }
    block(details, 'Haustyp · Hinterhof Geräteschrank', size.width * 0.36, 0.64, -wallZ - 0.42, 0.74, 1.28, 0.71, ART.woodLight);
    return 'family-gabled';
}
export function createResidentialHouse(spec) {
    const group = new THREE.Group();
    group.name = `Sakura · Wohnhaus ${spec.variant}`;
    group.position.set(spec.x, WORLD_SURFACE.ground, spec.z);
    const profile = spec.variant % 5;
    const h = (profile === 2 ? 2.85 : profile === 3 ? 4.12 : profile === 1 ? 3.83 : 3.34) * NEIGHBORHOOD_METRES.residentialScale.height;
    const size = {
        width: spec.width * NEIGHBORHOOD_METRES.residentialScale.width,
        depth: 2.95 * NEIGHBORHOOD_METRES.residentialScale.depth,
        height: h
    };
    const entranceX = size.width * 0.27;
    const ground = new THREE.Group();
    ground.name = 'Hausmodul · Fundament und Boden';
    ground.userData.assetRole = 'house.foundation';
    group.add(ground);
    block(ground, 'Hausmodul · Bodenplatte', 0, 0.16, 0, size.width + 0.15, 0.32, size.depth + 0.16, 0xc9c3be);
    const door = {
        id: 'eingang',
        center: entranceX,
        width: 1.07,
        bottom: 0.32,
        top: 2.28,
        kind: 'door'
    };
    const win = (id, center, width, bottom, height)=>({
            id,
            center,
            width,
            bottom,
            top: bottom + height,
            kind: 'window'
        });
    const upper = h >= 4.08;
    const front = [
        door,
        win('wohnzimmer', -size.width * 0.23, 1.43, 1.12, 0.91)
    ];
    const back = [
        win('küche', -size.width * 0.24, 1.31, 1.10, 0.89),
        win('zimmer', size.width * 0.25, 1.34, 1.15, 0.87)
    ];
    const left = [
        win('seite-unten', -0.95, 1.27, 1.20, 0.82)
    ];
    const right = [
        win('seite-unten', 0.82, 1.28, 1.10, 0.91)
    ];
    if (upper) {
        front.push(win('oberlicht', -size.width * 0.22, 1.15, 2.93, 0.74));
        back.push(win('rückseite-oben', size.width * 0.13, 1.22, 2.95, 0.71));
        left.push(win('seite-oben', 1.24, 1.06, 2.96, 0.72));
        right.push(win('seite-oben', -1.30, 1.07, 2.97, 0.72));
    }
    elevationModule(group, '+Z', size, front, spec.wall, spec.variant);
    elevationModule(group, '-Z', size, back, spec.wall, spec.variant);
    elevationModule(group, '-X', size, left, spec.wall, spec.variant);
    elevationModule(group, '+X', size, right, spec.wall, spec.variant);
    roofModule(group, size, spec.roof, spec.wall, profile);
    porchModule(group, size, entranceX, spec.roof);
    utilityModules(group, size, spec.variant);
    const archetype = characterModules(group, size, spec.variant);
    attachResidentialPlot(group, size.width, spec.variant, {
        gateX: entranceX,
        houseDepth: size.depth,
        streetConnectionMetres: spec.connectionMetres ?? 0
    });
    group.userData.houseKit = 'aiko-v12-modular-360';
    group.userData.units = 'metres';
    group.userData.footprint = {
        width: size.width,
        depth: size.depth
    };
    group.userData.front = '+Z';
    group.userData.archetype = archetype;
    return group;
}
