import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ART, animeSurface } from './environmentStyle.js';
import { DUPLEX_FLOOR_RISE } from './duplexRoomGeometry.js';
export function buildDuplexBathroom() {
    const bathroom = new THREE.Group();
    bathroom.name = 'Aiko · Badezimmer mit Dusche';
    bathroom.position.y = DUPLEX_FLOOR_RISE;
    const colors = {
        tiles: animeSurface(0xdce9e5, 'soft3'),
        white: animeSurface(ART.paper, 'soft3'),
        pale: animeSurface(ART.aqua, 'soft3'),
        wood: animeSurface(ART.woodLight, 'soft3'),
        metal: animeSurface(0x91a7aa)
    };
    function part(parent, name, x, y, z, width, height, depth, material, bevel = 0.018) {
        const radius = Math.min(bevel, width * 0.45, height * 0.45, depth * 0.45);
        const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, radius), material);
        mesh.name = name;
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
    }
    part(bathroom, 'Aiko · Badezimmer Fliesenboden', 2.995, 0.016, -2.65, 1.90, 0.030, 2.32, colors.tiles, 0.003);
    for(let x = 2.23; x < 3.89; x += 0.29){
        part(bathroom, 'Aiko · Badezimmer Fuge', x, 0.034, -2.65, 0.008, 0.002, 2.28, colors.white, 0.001);
    }
    const shower = new THREE.Group();
    shower.name = 'Aiko · Bad Dusche';
    bathroom.add(shower);
    part(shower, 'Aiko · Dusche erhöhte Wanne', 3.42, 0.075, -3.15, 0.78, 0.15, 0.88, colors.white, 0.035);
    part(shower, 'Aiko · Dusche Ablauf', 3.42, 0.155, -3.15, 0.085, 0.007, 0.085, colors.metal, 0.008);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.38, 14), colors.metal);
    pipe.name = 'Aiko · Dusche Steigleitung';
    pipe.position.set(3.75, 1.04, -3.50);
    shower.add(pipe);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.055, 18), colors.metal);
    head.name = 'Aiko · Dusche Brausekopf';
    head.position.set(3.68, 1.72, -3.48);
    head.rotation.z = Math.PI / 7;
    shower.add(head);
    for (const z of [
        -3.58,
        -2.74
    ]){
        part(shower, 'Aiko · Dusche Glasprofil', 3.04, 0.90, z, 0.027, 1.67, 0.029, colors.metal, 0.007);
    }
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.83, 1.63), new THREE.MeshBasicMaterial({
        color: 0xc9eaf0,
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
        side: THREE.DoubleSide
    }));
    glass.name = 'Aiko · Duschwand transparent';
    glass.rotation.y = Math.PI / 2;
    glass.position.set(3.04, 0.92, -3.15);
    shower.add(glass);
    const sink = new THREE.Group();
    sink.name = 'Aiko · Bad Waschbecken';
    bathroom.add(sink);
    part(sink, 'Aiko · Waschbecken Unterschrank', 2.34, 0.315, -2.84, 0.43, 0.60, 0.41, colors.wood);
    part(sink, 'Aiko · Waschbecken Keramik', 2.34, 0.632, -2.84, 0.48, 0.11, 0.44, colors.white, 0.045);
    part(sink, 'Aiko · Waschbecken Mulde', 2.34, 0.694, -2.84, 0.34, 0.011, 0.26, colors.pale);
    part(sink, 'Aiko · Wasserhahn', 2.22, 0.748, -2.84, 0.032, 0.14, 0.033, colors.metal);
    part(sink, 'Aiko · Waschbecken Griff', 2.59, 0.34, -2.84, 0.027, 0.10, 0.09, colors.metal);
    part(bathroom, 'Aiko · Bad Spiegelrahmen', 2.085, 1.39, -2.84, 0.035, 0.66, 0.45, colors.wood);
    part(bathroom, 'Aiko · Bad Spiegelfläche', 2.11, 1.39, -2.84, 0.007, 0.55, 0.36, colors.pale);
    const toilet = new THREE.Group();
    toilet.name = 'Aiko · Bad Toilette';
    bathroom.add(toilet);
    part(toilet, 'Aiko · WC Keramiksockel', 3.39, 0.23, -2.09, 0.41, 0.46, 0.50, colors.white, 0.09);
    part(toilet, 'Aiko · WC Sitzring', 3.39, 0.468, -2.04, 0.43, 0.04, 0.44, colors.pale, 0.08);
    part(toilet, 'Aiko · WC Deckel', 3.39, 0.53, -2.25, 0.38, 0.13, 0.05, colors.white, 0.025);
    part(toilet, 'Aiko · WC Spülkasten', 3.39, 0.63, -2.36, 0.43, 0.40, 0.17, colors.white, 0.045);
    part(toilet, 'Aiko · WC Spültaste', 3.39, 0.843, -2.36, 0.12, 0.012, 0.055, colors.metal, 0.005);
    return bathroom;
}
