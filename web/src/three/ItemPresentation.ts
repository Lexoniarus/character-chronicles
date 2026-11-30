import type { RoomItemAsset } from '../room/RoomAssets';

/** Preserve authored item size/world zoom when a PNG becomes a 3D sprite. */
export function sceneItemSize(
  asset: RoomItemAsset,
  characterHeight: number,
): [number, number] {
  const scale =
    (1.14 / characterHeight) *
    (asset.worldZoom ?? 1) *
    (asset.size === undefined ? 1 : asset.size / asset.dimensions[0]);
  return [asset.dimensions[0] * scale, asset.dimensions[1] * scale];
}
