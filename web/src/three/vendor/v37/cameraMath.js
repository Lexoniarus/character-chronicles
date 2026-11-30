export const CAMERA_MIN_DISTANCE = 0.65;
export const CAMERA_MAX_DISTANCE = 680;
export function distanceForZoom(percent) {
    const position = Math.min(100, Math.max(0, percent)) / 100;
    return CAMERA_MAX_DISTANCE * Math.pow(CAMERA_MIN_DISTANCE / CAMERA_MAX_DISTANCE, position);
}
export function zoomForDistance(distance) {
    const clamped = Math.min(CAMERA_MAX_DISTANCE, Math.max(CAMERA_MIN_DISTANCE, distance));
    return Math.round(100 * Math.log(CAMERA_MAX_DISTANCE / clamped) / Math.log(CAMERA_MAX_DISTANCE / CAMERA_MIN_DISTANCE));
}
