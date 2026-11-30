import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ART, animeSurface } from './environmentStyle.js';
const materialCache = new Map();
const templates = new Map();
const SIZES = {
    bed: [
        1.60,
        0.90,
        2.12
    ],
    nightstand: [
        0.48,
        0.80,
        0.48
    ],
    kitchen: [
        1.54,
        0.86,
        0.67
    ],
    fridge: [
        0.62,
        1.29,
        0.70
    ],
    dining: [
        2.51,
        0.78,
        1.68
    ],
    sofa: [
        1.84,
        0.88,
        0.84
    ],
    armchair: [
        0.73,
        0.86,
        0.76
    ],
    wardrobe: [
        1.29,
        1.80,
        0.63
    ]
};
function matte(color) {
    let mat = materialCache.get(color);
    if (!mat) {
        mat = animeSurface(color, 'soft3');
        if (!mat) throw new Error('Möbelmaterial konnte nicht erzeugt werden.');
        materialCache.set(color, mat);
    }
    return mat;
}
function shape(parent, name, geometry, color, x, y, z) {
    const part = new THREE.Mesh(geometry, matte(color));
    part.name = name;
    part.position.set(x, y, z);
    part.castShadow = true;
    part.receiveShadow = true;
    parent.add(part);
    return part;
}
function box(parent, name, x, y, z, w, h, d, color, radius = 0.025) {
    const bevel = Math.max(0.001, Math.min(radius, w * 0.45, h * 0.45, d * 0.45));
    return shape(parent, name, new RoundedBoxGeometry(w, h, d, 3, bevel), color, x, y, z);
}
function cylinder(parent, name, x, y, z, radius, height, color, topRadius = radius) {
    return shape(parent, name, new THREE.CylinderGeometry(topRadius, radius, height, 18), color, x, y, z);
}
function sphere(parent, name, x, y, z, sx, sy, sz, color) {
    const mesh = shape(parent, name, new THREE.SphereGeometry(1, 16, 12), color, x, y, z);
    mesh.scale.set(sx, sy, sz);
    return mesh;
}
function tube(parent, name, points, thickness, color) {
    return shape(parent, name, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 15, thickness, 7, false), color, 0, 0, 0);
}
function bed() {
    const group = new THREE.Group();
    group.name = 'Aiko · Detailbett mit Polsterdecke';
    box(group, 'Aiko · Einzelbett', 0, 0.22, 0, 1.53, 0.24, 2.10, ART.woodDeep, 0.052);
    box(group, 'Aiko · Bettgestell umlaufende Zarge', 0, 0.31, 0, 1.47, 0.063, 2.03, ART.woodLight);
    for (const x of [
        -0.65,
        0.65
    ])for (const z of [
        -0.89,
        0.89
    ]){
        box(group, 'Aiko · Konische Bettfüße', x, 0.08, z, 0.10, 0.16, 0.11, ART.woodDeep);
    }
    box(group, 'Aiko · Gepolstertes Kopfteil', 0, 0.56, -1.035, 1.57, 0.68, 0.13, ART.woodLight, 0.055);
    box(group, 'Aiko · Kopfteil Stoffeinsatz', 0, 0.57, -0.956, 1.39, 0.46, 0.028, 0xb9cbd0, 0.013);
    for (const x of [
        -0.48,
        -0.16,
        0.16,
        0.48
    ]){
        box(group, 'Aiko · Kopfteil-Steppnaht', x, 0.57, -0.933, 0.011, 0.38, 0.009, 0x9cb6be, 0.004);
    }
    box(group, 'Aiko · Matratze mit heller Paspel', 0, 0.41, 0.01, 1.42, 0.19, 1.91, ART.paper, 0.086);
    box(group, 'Aiko · Matratzen-Paspel', 0, 0.339, 0.02, 1.43, 0.017, 1.91, ART.linen, 0.006);
    for (const x of [
        -0.36,
        0.36
    ]){
        const pillow = sphere(group, 'Aiko · Voluminöses Kopfkissen', x, 0.555, -0.66, 0.32, 0.105, 0.24, ART.paper);
        pillow.rotation.z = x < 0 ? 0.05 : -0.05;
        box(group, 'Aiko · Kissennaht', x, 0.64, -0.66, 0.46, 0.006, 0.21, ART.linen, 0.003);
    }
    box(group, 'Aiko · Weiche Steppdecke', 0, 0.565, 0.40, 1.45, 0.125, 1.10, 0x91aebd, 0.058);
    box(group, 'Aiko · Umgeschlagener Deckenrand', 0, 0.623, -0.145, 1.42, 0.044, 0.15, 0xc1d0d5, 0.018);
    for (const z of [
        0.08,
        0.36,
        0.65
    ]){
        box(group, 'Aiko · Deckensteppung', 0, 0.633, z, 1.28, 0.007, 0.012, 0x6f92a6, 0.004);
    }
    box(group, 'Aiko · Tagesdecke am Fußende', 0, 0.642, 0.83, 1.43, 0.059, 0.33, ART.pink, 0.026);
    for (const x of [
        -0.61,
        0.61
    ]){
        box(group, 'Aiko · Tagesdecken-Saum', x, 0.657, 0.83, 0.016, 0.012, 0.29, 0xc99a9a, 0.005);
    }
    return group;
}
function nightstand() {
    const group = new THREE.Group();
    group.name = 'Aiko · Nachttisch mit Schubladen';
    box(group, 'Aiko · Nachttisch-Korpus', 0, 0.27, 0, 0.46, 0.46, 0.44, ART.woodLight);
    box(group, 'Aiko · Nachttischplatte', 0, 0.515, 0, 0.49, 0.048, 0.47, ART.woodDeep);
    for (const y of [
        0.22,
        0.385
    ]){
        box(group, 'Aiko · Ausgeformte Schubladen', 0, y, 0.229, 0.39, 0.127, 0.028, ART.linen);
        box(group, 'Aiko · Messinggriff Schublade', 0, y + 0.018, 0.248, 0.12, 0.017, 0.018, 0xbaa184, 0.008);
    }
    for (const x of [
        -0.16,
        0.16
    ])for (const z of [
        -0.15,
        0.15
    ]){
        box(group, 'Aiko · Nachttischfüße', x, 0.027, z, 0.055, 0.058, 0.055, ART.woodDeep);
    }
    cylinder(group, 'Aiko · Leselampe Sockel', 0.10, 0.558, -0.09, 0.067, 0.035, ART.navy);
    cylinder(group, 'Aiko · Leselampe Hals', 0.10, 0.65, -0.09, 0.013, 0.16, ART.woodDeep);
    cylinder(group, 'Aiko · Leselampe Stoffschirm', 0.10, 0.743, -0.09, 0.095, 0.11, ART.paper, 0.056);
    box(group, 'Aiko · Buch auf Nachttisch', -0.11, 0.558, 0.02, 0.12, 0.026, 0.18, ART.aqua, 0.006);
    return group;
}
function kitchen() {
    const group = new THREE.Group();
    group.name = 'Aiko · Modulare japanische Küchenzeile';
    box(group, 'Aiko · Küchensockel', 0, 0.06, -0.04, 1.46, 0.10, 0.55, ART.woodDeep);
    box(group, 'Aiko · Küchenunterschrank', 0, 0.30, -0.017, 1.50, 0.47, 0.62, ART.linen);
    box(group, 'Aiko · Küchenarbeitsplatte', 0, 0.568, -0.012, 1.55, 0.068, 0.68, ART.paper, 0.034);
    for(let i = 0; i < 3; i++){
        const x = -0.49 + i * 0.49;
        box(group, 'Aiko · Küchen-Schranktür', x, 0.29, 0.305, 0.455, 0.392, 0.032, i === 1 ? 0xdde4d9 : ART.facadeSage);
        box(group, 'Aiko · Kassettenrahmen', x, 0.29, 0.323, 0.37, 0.31, 0.008, ART.paper, 0.008);
        box(group, 'Aiko · Schrankgriff', x + 0.16, 0.405, 0.337, 0.021, 0.093, 0.020, 0x889b9e, 0.008);
    }
    box(group, 'Aiko · Spülbecken Edelstahlrand', -0.43, 0.607, -0.05, 0.48, 0.018, 0.36, 0xaebdc2, 0.014);
    box(group, 'Aiko · Eingelassenes Spülbecken', -0.43, 0.618, -0.05, 0.36, 0.006, 0.25, 0x698a95, 0.012);
    cylinder(group, 'Aiko · Spülbeckenabfluss', -0.43, 0.625, -0.05, 0.025, 0.004, 0xd2d9d7);
    tube(group, 'Aiko · Geschwungener Wasserhahn', [
        new THREE.Vector3(-0.63, 0.61, -0.24),
        new THREE.Vector3(-0.63, 0.78, -0.24),
        new THREE.Vector3(-0.47, 0.79, -0.20),
        new THREE.Vector3(-0.43, 0.72, -0.12)
    ], 0.016, 0x9daeb6);
    for (const x of [
        0.22,
        0.54
    ]){
        cylinder(group, 'Aiko · Kochfeld mit Ring', x, 0.619, -0.08, 0.125, 0.014, ART.navy);
        const ring = shape(group, 'Aiko · Kochfeld Ring', new THREE.TorusGeometry(0.078, 0.007, 7, 20), 0xb7c9c9, x, 0.629, -0.08);
        ring.rotation.x = -Math.PI / 2;
        cylinder(group, 'Aiko · Herdregler', x, 0.609, 0.265, 0.021, 0.023, ART.woodDeep);
    }
    box(group, 'Aiko · Schneidebrett', 0.10, 0.611, -0.26, 0.23, 0.025, 0.12, ART.woodLight);
    cylinder(group, 'Aiko · Gewürzdose', 0.12, 0.66, -0.24, 0.038, 0.09, ART.pink);
    cylinder(group, 'Aiko · Gewürzdeckel', 0.12, 0.71, -0.24, 0.042, 0.012, ART.woodDeep);
    const cooker = new THREE.Group();
    cooker.name = 'Aiko · Reiskocher';
    cooker.position.set(-0.02, 0.603, 0.17);
    group.add(cooker);
    box(cooker, 'Aiko · Reiskocher Keramikkorpus', 0, 0.10, 0, 0.19, 0.18, 0.18, ART.paper, 0.04);
    box(cooker, 'Aiko · Reiskocher Deckel', 0, 0.206, 0, 0.20, 0.035, 0.19, ART.aqua, 0.016);
    box(cooker, 'Aiko · Reiskocher Anzeige', 0, 0.12, 0.097, 0.085, 0.035, 0.012, ART.navy, 0.007);
    box(cooker, 'Aiko · Reiskocher Griff', 0, 0.23, 0, 0.07, 0.026, 0.036, ART.woodDeep, 0.012);
    return group;
}
function fridge() {
    const group = new THREE.Group();
    group.name = 'Aiko · Zweitüriger Kühlschrank';
    box(group, 'Aiko · Kühlschrank', 0, 0.654, 0, 0.61, 1.27, 0.69, ART.facadeSage, 0.065);
    box(group, 'Aiko · Gefrierfach', 0, 1.002, 0.350, 0.56, 0.50, 0.018, 0xc6d8cf);
    box(group, 'Aiko · Kühlfach', 0, 0.42, 0.350, 0.56, 0.62, 0.018, 0xd4e1d4);
    box(group, 'Aiko · Gummidichtung', 0, 0.737, 0.361, 0.53, 0.024, 0.013, 0x8eaaa5, 0.006);
    for (const y of [
        0.54,
        1.06
    ]){
        box(group, 'Aiko · Gerundeter Kühlschrankgriff', -0.21, y, 0.384, 0.035, 0.22, 0.034, ART.woodDeep, 0.016);
    }
    box(group, 'Aiko · Kühlschrank-Emblem', 0.14, 1.19, 0.368, 0.14, 0.025, 0.009, ART.paper, 0.005);
    sphere(group, 'Aiko · Magnete Sakura', 0.18, 0.86, 0.376, 0.042, 0.040, 0.012, ART.pink);
    for (const z of [
        -0.17,
        -0.09,
        -0.01
    ]){
        box(group, 'Aiko · Kühlschrank Lüftungsschlitz', 0.26, 0.155, z, 0.009, 0.018, 0.06, 0x8eaaa5, 0.004);
    }
    return group;
}
function chair(parent, name, x, z, rotation, upholstery) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(x, 0, z);
    group.rotation.y = rotation;
    parent.add(group);
    box(group, 'Aiko · Stuhl Sitzfläche', 0, 0.276, 0, 0.43, 0.075, 0.44, ART.woodLight);
    box(group, 'Aiko · Sitzkissen mit Naht', 0, 0.325, -0.015, 0.38, 0.045, 0.39, upholstery);
    for (const ix of [
        -0.15,
        0.15
    ]){
        for (const iz of [
            -0.14,
            0.14
        ]){
            box(group, 'Aiko · Gedrechselte Stuhlbeine', ix, 0.125, iz, 0.044, 0.245, 0.044, ART.woodDeep);
        }
        box(group, 'Aiko · Rückenlehnenpfosten', ix, 0.49, -0.198, 0.043, 0.39, 0.043, ART.woodDeep);
    }
    box(group, 'Aiko · Stuhl gepolsterte Rückenlehne', 0, 0.598, -0.19, 0.40, 0.255, 0.082, upholstery, 0.032);
    box(group, 'Aiko · Lehnen-Einlage', 0, 0.598, -0.238, 0.32, 0.17, 0.008, ART.paper);
}
function dining() {
    const group = new THREE.Group();
    group.name = 'Aiko · Essplatz aus Holz und Keramik';
    box(group, 'Aiko · Esstischplatte', 0, 0.535, 0, 1.39, 0.072, 0.76, ART.woodLight, 0.040);
    box(group, 'Aiko · Tisch-Zarge', 0, 0.467, 0, 1.27, 0.070, 0.62, ART.woodDeep);
    for (const x of [
        -0.55,
        0.55
    ])for (const z of [
        -0.26,
        0.26
    ]){
        box(group, 'Aiko · Tischbeine', x, 0.228, z, 0.075, 0.455, 0.07, ART.woodDeep);
    }
    chair(group, 'Aiko · Essstuhl links', -1.01, 0, Math.PI / 2, ART.pink);
    chair(group, 'Aiko · Essstuhl rechts', 1.01, 0, -Math.PI / 2, ART.aqua);
    chair(group, 'Aiko · Essstuhl vorne', 0, 0.75, Math.PI, ART.sage);
    for (const x of [
        -0.31,
        0.31
    ]){
        cylinder(group, 'Aiko · Gedeck Keramikteller', x, 0.584, -0.09, 0.143, 0.021, ART.paper);
        cylinder(group, 'Aiko · Reis-Schale', x, 0.615, -0.09, 0.084, 0.063, ART.facadeBlue, 0.103);
        cylinder(group, 'Aiko · Reis im Schälchen', x, 0.652, -0.09, 0.077, 0.007, ART.paper);
        for (const z of [
            -0.02,
            0.02
        ]){
            box(group, 'Aiko · Essstäbchen', x + 0.17, 0.585, -0.10 + z, 0.21, 0.011, 0.012, ART.woodDeep, 0.004);
        }
    }
    const tea = new THREE.Group();
    tea.name = 'Aiko · Teekännchen am Esstisch';
    tea.position.set(0, 0.575, 0.215);
    group.add(tea);
    const profile = [
        [
            0.035,
            0
        ],
        [
            0.089,
            0.013
        ],
        [
            0.120,
            0.054
        ],
        [
            0.119,
            0.105
        ],
        [
            0.075,
            0.142
        ],
        [
            0.045,
            0.147
        ]
    ];
    shape(tea, 'Aiko · Teekanne aus Porzellan', new THREE.LatheGeometry(profile.map(([r, y])=>new THREE.Vector2(r, y)), 18), ART.paper, 0, 0, 0);
    cylinder(tea, 'Aiko · Teekannendeckel', 0, 0.15, 0, 0.071, 0.022, ART.facadeBlue);
    sphere(tea, 'Aiko · Teekannenknauf', 0, 0.173, 0, 0.022, 0.022, 0.022, ART.navy);
    tube(tea, 'Aiko · Geschwungener Teekannenausguss', [
        new THREE.Vector3(-0.10, 0.07, 0),
        new THREE.Vector3(-0.17, 0.10, 0),
        new THREE.Vector3(-0.20, 0.17, 0)
    ], 0.018, ART.paper);
    const handle = shape(tea, 'Aiko · Teekannenhenkel', new THREE.TorusGeometry(0.071, 0.017, 8, 16), ART.facadeBlue, 0.15, 0.10, 0);
    handle.rotation.y = Math.PI / 2;
    return group;
}
function sofa() {
    const group = new THREE.Group();
    group.name = 'Aiko · Polstersofa mit einzelnen Kissen';
    for (const x of [
        -0.74,
        0.74
    ])for (const z of [
        -0.29,
        0.29
    ]){
        box(group, 'Aiko · Sofa Holzfüße', x, 0.082, z, 0.085, 0.16, 0.08, ART.woodDeep);
    }
    box(group, 'Aiko · Sofa gestreifte Basis', 0, 0.235, 0, 1.81, 0.19, 0.82, ART.sage, 0.065);
    box(group, 'Aiko · Sofa Rückenlehne', 0, 0.556, -0.334, 1.79, 0.50, 0.17, 0x91b3ab, 0.076);
    for (const side of [
        -1,
        1
    ]){
        box(group, 'Aiko · Abgerundete Armlehne', side * 0.835, 0.424, 0.04, 0.18, 0.43, 0.73, 0x91b3ab, 0.072);
    }
    for (const x of [
        -0.42,
        0.42
    ]){
        box(group, 'Aiko · Sofa getrennte Sitzpolster', x, 0.388, 0.09, 0.78, 0.16, 0.57, 0xb1d0c0, 0.064);
        box(group, 'Aiko · Sofa Rückenpolster', x, 0.633, -0.20, 0.77, 0.34, 0.165, 0xbad5c7, 0.070);
    }
    const leftPillow = box(group, 'Aiko · Sofakissen Kirschblüte', -0.57, 0.605, 0.10, 0.30, 0.27, 0.11, ART.pink, 0.050);
    leftPillow.rotation.y = 0.28;
    const rightPillow = box(group, 'Aiko · Sofakissen Creme', 0.56, 0.62, 0.07, 0.27, 0.26, 0.12, ART.paper, 0.052);
    rightPillow.rotation.y = -0.19;
    box(group, 'Aiko · Plaid über Lehne', 0.80, 0.647, 0.08, 0.13, 0.035, 0.49, ART.aqua, 0.016);
    return group;
}
function armchair() {
    const group = new THREE.Group();
    group.name = 'Aiko · Lesesessel mit gepolsterter Rückenlehne';
    for (const x of [
        -0.26,
        0.26
    ])for (const z of [
        -0.26,
        0.26
    ]){
        box(group, 'Aiko · Sesselbeine', x, 0.105, z, 0.075, 0.21, 0.075, ART.woodDeep);
    }
    box(group, 'Aiko · Lesesessel Polsterbasis', 0, 0.305, 0, 0.72, 0.21, 0.73, ART.pink, 0.080);
    box(group, 'Aiko · Lesesessel Rückenteil', 0, 0.608, -0.292, 0.70, 0.46, 0.17, 0xc89f9b, 0.078);
    for (const x of [
        -0.30,
        0.30
    ]){
        box(group, 'Aiko · Lesesessel Armauflage', x, 0.465, 0.06, 0.12, 0.27, 0.59, 0xc89f9b, 0.052);
    }
    box(group, 'Aiko · Lesesessel herausnehmbares Kissen', 0, 0.425, 0.085, 0.53, 0.15, 0.52, ART.linen, 0.068);
    box(group, 'Aiko · Lesesessel Lendenkissen', 0, 0.626, -0.17, 0.38, 0.24, 0.095, ART.paper, 0.052);
    return group;
}
function wardrobe() {
    const group = new THREE.Group();
    group.name = 'Aiko · Shoji-Kleiderschrank';
    box(group, 'Aiko · Kleiderschrank Sockel', 0, 0.075, 0, 1.28, 0.15, 0.60, ART.woodDeep);
    box(group, 'Aiko · Kleiderschrank Korpus', 0, 0.96, -0.015, 1.27, 1.62, 0.59, ART.woodLight);
    for (const x of [
        -0.31,
        0.31
    ]){
        box(group, 'Aiko · Schrank-Schiebetür', x, 0.95, 0.295, 0.60, 1.52, 0.043, ART.paper);
        for (const offset of [
            -0.24,
            0.24
        ]){
            box(group, 'Aiko · Schrank-Türrahmen', x + offset, 0.95, 0.322, 0.026, 1.50, 0.028, ART.woodDeep);
        }
        for(let i = 1; i <= 5; i++){
            box(group, 'Aiko · Schrank-Shoji-Querstrebe', x, 0.20 + i * 0.25, 0.322, 0.49, 0.022, 0.026, ART.woodDeep);
        }
        box(group, 'Aiko · Schiebetür-Muschelgriff', x < 0 ? x + 0.16 : x - 0.16, 0.88, 0.342, 0.064, 0.15, 0.015, 0xb5a28a);
    }
    box(group, 'Aiko · Kleiderschrank Abschlussleiste', 0, 1.785, 0, 1.31, 0.060, 0.63, ART.woodDeep);
    return group;
}
const BUILDERS = {
    bed,
    nightstand,
    kitchen,
    fridge,
    dining,
    sofa,
    armchair,
    wardrobe
};
export function createFurnitureModel(kind, preloadedAsset) {
    if (!Object.prototype.hasOwnProperty.call(BUILDERS, kind)) {
        throw new RangeError('Unbekannter Möbeltyp: ' + kind);
    }
    if (preloadedAsset) {
        const clone = preloadedAsset.clone(true);
        clone.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(clone);
        const size = bounds.getSize(new THREE.Vector3());
        if (![
            size.x,
            size.y,
            size.z
        ].every((v)=>Number.isFinite(v) && v > 0.0001)) {
            throw new RangeError('Das GLB-Möbel hat keine gültigen Abmessungen.');
        }
        const [w, h, d] = SIZES[kind];
        const factor = Math.min(w / size.x, h / size.y, d / size.z);
        const wrapper = new THREE.Group();
        wrapper.name = 'Aiko · Lizenziertes Möbel-Asset ' + kind;
        const centered = new THREE.Group();
        centered.scale.setScalar(factor);
        centered.position.set(-(bounds.min.x + size.x / 2) * factor, -bounds.min.y * factor, -(bounds.min.z + size.z / 2) * factor);
        centered.add(clone);
        wrapper.add(centered);
        return wrapper;
    }
    let template = templates.get(kind);
    if (!template) {
        template = BUILDERS[kind]();
        templates.set(kind, template);
    }
    return template.clone(true);
}
