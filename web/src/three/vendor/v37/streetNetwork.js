import * as THREE from 'three';
import { ART, animeSurface } from './environmentStyle.js';
import { CURVED_STREETS, roadApproachesSide, spansExcept, STREET_LAYOUT, streetCrossings } from './streetLayout.js';
import { supportedSlab, WORLD_SURFACE } from './worldSurface.js';
import { NEIGHBORHOOD_METRES } from './neighborhoodPlan.js';
const TERRAIN_TOP = WORLD_SURFACE.ground;
const ROAD_TOP = WORLD_SURFACE.asphalt;
const PAVEMENT_TOP = WORLD_SURFACE.sidewalk;
const SIDEWALK_WIDTH = NEIGHBORHOOD_METRES.sidewalkWidth;
export function buildStreetNetwork() {
    const root = new THREE.Group();
    root.name = 'Sakura · Zusammenhängendes Straßennetz';
    root.userData.datum = 'flat-local-XZ';
    root.userData.roadIds = STREET_LAYOUT.map((street)=>street.id);
    root.userData.curvedRoadIds = CURVED_STREETS.map((street)=>street.id);
    const materials = new Map();
    const markings = [];
    const crossings = streetCrossings();
    function material(color) {
        let existing = materials.get(color);
        if (!existing) {
            existing = animeSurface(color, 'soft3');
            if (!existing) throw new Error('Straßenmaterial konnte nicht erzeugt werden.');
            materials.set(color, existing);
        }
        return existing;
    }
    function box(parent, x, y, z, w, h, d, color, name) {
        const object = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
        object.name = name ?? '';
        object.position.set(x, y, z);
        object.castShadow = false;
        object.receiveShadow = true;
        parent.add(object);
        return object;
    }
    const terrain = new THREE.Group();
    terrain.name = 'Sakura · Einheitlicher Boden';
    root.add(terrain);
    box(terrain, 0, TERRAIN_TOP - 0.13, -4, 273, 0.26, 331, 0xabbcaf);
    for (const z of [
        -91.5,
        92
    ]){
        box(terrain, 0, TERRAIN_TOP + 0.003, z, 264, 0.01, 17.0, 0xafbfaf);
    }
    const roadGroup = new THREE.Group();
    roadGroup.name = 'Sakura · Straßen und Gehwege';
    root.add(roadGroup);
    function junctionCuts(street, side) {
        const straightCuts = crossings.filter((crossing)=>street.axis === 'x' ? crossing.horizontalId === street.id : crossing.verticalId === street.id).map((crossing)=>{
            const adjacent = STREET_LAYOUT.find((candidate)=>candidate.id === (street.axis === 'x' ? crossing.verticalId : crossing.horizontalId));
            const at = street.axis === 'x' ? crossing.x : crossing.z;
            if (side && !roadApproachesSide(adjacent, street.at, side)) return null;
            return {
                from: at - adjacent.width / 2 - 0.76,
                to: at + adjacent.width / 2 + 0.76
            };
        }).filter((span)=>span !== null);
        const curvedCuts = CURVED_STREETS.flatMap((path)=>[
                0,
                path.points.length - 1
            ].filter((index)=>{
                const point = path.points[index];
                if (street.axis === 'x' ? Math.abs(point.z - street.at) >= 0.001 : Math.abs(point.x - street.at) >= 0.001) return false;
                if (!side) return true;
                const adjacent = path.points[index === 0 ? 1 : index - 1];
                const direction = street.axis === 'x' ? adjacent.z - point.z : adjacent.x - point.x;
                return direction * side > 0.001;
            }).map((index)=>{
                const point = path.points[index];
                const at = street.axis === 'x' ? point.x : point.z;
                return {
                    from: at - path.width / 2 - 0.42,
                    to: at + path.width / 2 + 0.42
                };
            }));
        return [
            ...straightCuts,
            ...curvedCuts
        ];
    }
    for (const street of STREET_LAYOUT){
        const road = new THREE.Group();
        road.name = street.name;
        road.userData.streetId = street.id;
        road.userData.axis = street.axis;
        roadGroup.add(road);
        const length = street.to - street.from;
        const middle = (street.from + street.to) / 2;
        const horizontal = street.axis === 'x';
        box(road, horizontal ? middle : street.at, ROAD_TOP - 0.055 + (horizontal ? 0 : 0.003), horizontal ? street.at : middle, horizontal ? length : street.width, 0.11, horizontal ? street.width : length, ART.asphalt, `Sakura · Asphalt ${street.id}`);
        for (const sign of [
            -1,
            1
        ]){
            for (const span of spansExcept(street.from, street.to, junctionCuts(street, sign))){
                const spanLength = span.to - span.from;
                if (spanLength < 0.22) continue;
                const spanMiddle = (span.from + span.to) / 2;
                const edge = street.at + sign * (street.width / 2 + SIDEWALK_WIDTH / 2);
                const pavementSlab = supportedSlab(PAVEMENT_TOP, TERRAIN_TOP - 0.004);
                box(road, horizontal ? spanMiddle : edge, pavementSlab.centerY, horizontal ? edge : spanMiddle, horizontal ? spanLength : SIDEWALK_WIDTH, pavementSlab.height, horizontal ? SIDEWALK_WIDTH : spanLength, ART.sidewalk, `Sakura · Gehweg ${street.id} ${sign}`);
                const curb = street.at + sign * (street.width / 2 + 0.035);
                const curbSlab = supportedSlab(PAVEMENT_TOP + 0.012, TERRAIN_TOP - 0.004);
                box(road, horizontal ? spanMiddle : curb, curbSlab.centerY, horizontal ? curb : spanMiddle, horizontal ? spanLength : 0.09, curbSlab.height, horizontal ? 0.09 : spanLength, 0xc3b9bb, `Sakura · Bordstein ${street.id} ${sign}`);
            }
        }
        const cutRanges = junctionCuts(street);
        for(let at = street.from + 3.4; at < street.to - 2.5; at += 5.2){
            if (cutRanges.some((cut)=>at >= cut.from - 1.7 && at <= cut.to + 1.7)) continue;
            markings.push(horizontal ? {
                x: at,
                z: street.at,
                w: 1.60,
                d: 0.055
            } : {
                x: street.at,
                z: at,
                w: 0.055,
                d: 1.60
            });
        }
    }
    function ribbon(points, width, offset, y, color, name) {
        const left = [];
        const right = [];
        for(let i = 0; i < points.length; i += 1){
            const before = points[Math.max(0, i - 1)];
            const here = points[i];
            const after = points[Math.min(points.length - 1, i + 1)];
            const first = new THREE.Vector2(here.x - before.x, here.z - before.z);
            const last = new THREE.Vector2(after.x - here.x, after.z - here.z);
            if (first.lengthSq() < 0.0001) first.copy(last);
            if (last.lengthSq() < 0.0001) last.copy(first);
            first.normalize();
            last.normalize();
            const n1 = new THREE.Vector2(-first.y, first.x);
            const n2 = new THREE.Vector2(-last.y, last.x);
            const miter = n1.clone().add(n2).normalize();
            const divisor = Math.max(0.46, miter.dot(n1));
            const center = new THREE.Vector2(here.x, here.z);
            left.push(center.clone().addScaledVector(miter, (offset + width / 2) / divisor));
            right.push(center.clone().addScaledVector(miter, (offset - width / 2) / divisor));
        }
        const positions = [];
        function vertex(p, height) {
            positions.push(p.x, height, p.y);
        }
        function quad(a, ay, b, by, c, cy, d, dy) {
            vertex(a, ay);
            vertex(b, by);
            vertex(c, cy);
            vertex(a, ay);
            vertex(c, cy);
            vertex(d, dy);
        }
        const supportY = TERRAIN_TOP - 0.004;
        for(let i = 0; i < points.length - 1; i += 1){
            vertex(left[i], y);
            vertex(left[i + 1], y);
            vertex(right[i], y);
            vertex(right[i], y);
            vertex(left[i + 1], y);
            vertex(right[i + 1], y);
            quad(left[i], y, left[i + 1], y, left[i + 1], supportY, left[i], supportY);
            quad(right[i + 1], y, right[i], y, right[i], supportY, right[i + 1], supportY);
        }
        const last = points.length - 1;
        quad(right[0], y, left[0], y, left[0], supportY, right[0], supportY);
        quad(left[last], y, right[last], y, right[last], supportY, left[last], supportY);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.computeVertexNormals();
        const surface = material(color).clone();
        surface.side = THREE.DoubleSide;
        const surfaceMesh = new THREE.Mesh(geometry, surface);
        surfaceMesh.name = name;
        surfaceMesh.castShadow = false;
        surfaceMesh.receiveShadow = true;
        return surfaceMesh;
    }
    function trimmedEndpoints(points) {
        if (points.length < 3) return [
            ...points
        ];
        const result = points.map((point)=>({
                ...point
            }));
        result[0].x += (result[1].x - result[0].x) * 0.39;
        result[0].z += (result[1].z - result[0].z) * 0.39;
        const end = result.length - 1;
        result[end].x += (result[end - 1].x - result[end].x) * 0.28;
        result[end].z += (result[end - 1].z - result[end].z) * 0.28;
        return result;
    }
    for (const lane of CURVED_STREETS){
        const group = new THREE.Group();
        group.name = lane.name;
        group.userData.streetId = lane.id;
        roadGroup.add(group);
        group.add(ribbon(lane.points, lane.width, 0, ROAD_TOP + 0.004, ART.asphalt, `Sakura · Kurvenfahrbahn ${lane.id}`));
        for (const sign of [
            -1,
            1
        ]){
            group.add(ribbon(trimmedEndpoints(lane.points), SIDEWALK_WIDTH, sign * (lane.width / 2 + SIDEWALK_WIDTH / 2), PAVEMENT_TOP, ART.sidewalk, `Sakura · Kurvengehweg ${sign}`));
        }
    }
    const zebra = new THREE.Group();
    zebra.name = 'Sakura · Fußgängerüberwege';
    root.add(zebra);
    const marked = new Set([
        'front/lane',
        'front/east',
        'north/lane',
        'rear/west',
        'south/east'
    ]);
    for (const crossing of crossings){
        if (!marked.has(`${crossing.horizontalId}/${crossing.verticalId}`)) continue;
        const stripeGroup = new THREE.Group();
        stripeGroup.name = `Sakura · Übergang ${crossing.horizontalId}/${crossing.verticalId}`;
        zebra.add(stripeGroup);
        const z = crossing.z;
        for(let i = -4; i <= 4; i += 1){
            markings.push({
                x: crossing.x + 3.75 + i * 0.25,
                z,
                w: 0.135,
                d: 2.85
            });
        }
    }
    const paint = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material(0xe9e5dd), markings.length);
    paint.name = 'Sakura · Markierungen instanziert';
    paint.castShadow = false;
    paint.receiveShadow = true;
    const transform = new THREE.Object3D();
    markings.forEach((marking, index)=>{
        transform.position.set(marking.x, ROAD_TOP + 0.004, marking.z);
        transform.scale.set(marking.w, 0.008, marking.d);
        transform.updateMatrix();
        paint.setMatrixAt(index, transform.matrix);
    });
    paint.instanceMatrix.needsUpdate = true;
    root.add(paint);
    return root;
}
