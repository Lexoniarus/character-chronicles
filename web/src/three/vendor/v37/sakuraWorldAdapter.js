import * as THREE from 'three';
import { WORLD_SURFACE } from './worldSurface.js';
export const AIKO_SAKURA_SITE = Object.freeze({
    seed: 36,
    x: -37,
    z: -13.6,
    yaw: 0
});
export function aikoSakuraResidence(houses) {
    const house = houses.get(AIKO_SAKURA_SITE.seed);
    if (!house || house.x !== AIKO_SAKURA_SITE.x || house.z !== AIKO_SAKURA_SITE.z || house.face !== 'z+' || house.floors !== 2) {
        throw new Error('Aikos Sakura-Wohnhaus fehlt oder seine Originalposition wurde verändert.');
    }
    return house;
}
export function roomToFlat(point) {
    const { x, z, yaw } = AIKO_SAKURA_SITE;
    return {
        x: x + point.x * Math.cos(yaw) + point.z * Math.sin(yaw),
        z: z - point.x * Math.sin(yaw) + point.z * Math.cos(yaw)
    };
}
export function placeAikoRoom(room, flatGroundHeight) {
    if (!Number.isFinite(flatGroundHeight)) throw new RangeError('Invalid house ground height.');
    const { x, z, yaw } = AIKO_SAKURA_SITE;
    room.position.set(x, flatGroundHeight - WORLD_SURFACE.ground, z);
    room.rotation.set(0, yaw, 0);
    room.updateMatrixWorld(true);
}
export function setAikoApartmentView(house, room, inside) {
    if (house === room) throw new Error('The Sakura shell and Aiko room must be separate nodes.');
    house.visible = !inside;
    room.visible = true;
}
export function roomToWorld(room, point, y = 0) {
    return room.localToWorld(new THREE.Vector3(point.x, y, point.z));
}
