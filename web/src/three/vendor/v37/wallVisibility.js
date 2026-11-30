export const ROOM_ENVELOPE = Object.freeze({
    halfWidth: 4.43,
    halfDepth: 3.45,
    wallHeight: 2.95
});
const ALL_WALLS = Object.freeze({
    back: true,
    front: true,
    left: true,
    right: true
});
export function wallsForCamera(camera, outsideShowcase = false) {
    if (outsideShowcase) return {
        ...ALL_WALLS
    };
    const envelope = ROOM_ENVELOPE;
    const inside = Math.abs(camera.x) < envelope.halfWidth - 0.12 && Math.abs(camera.z) < envelope.halfDepth - 0.12 && camera.y > 0.05 && camera.y < envelope.wallHeight - 0.06;
    if (inside) return {
        ...ALL_WALLS
    };
    return {
        back: camera.z >= -envelope.halfDepth,
        front: camera.z <= envelope.halfDepth,
        left: camera.x >= -envelope.halfWidth,
        right: camera.x <= envelope.halfWidth
    };
}
