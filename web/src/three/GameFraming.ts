export interface ScreenRectangle {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function gameCloseupRegion(area: ScreenRectangle): ScreenRectangle {
  const height = Math.min(440, area.bottom - area.top);
  const width = Math.min(area.right - area.left, height * 0.9);
  const x = (area.left + area.right) / 2,
    y = (area.top + area.bottom) / 2;
  return {
    left: x - width / 2,
    right: x + width / 2,
    top: y - height / 2,
    bottom: y + height / 2,
  };
}

/** The imported model's front is local +Z; this never writes a Core heading. */
export function gameFacingYaw(
  actor: { x: number; z: number },
  camera: { x: number; z: number },
): number {
  return Math.atan2(camera.x - actor.x, camera.z - actor.z);
}

/** Choose clear screen space for Aiko, separate from the existing 2D game UI. */
export function gameActorRegion(
  width: number,
  height: number,
  obstacles: ScreenRectangle[],
  top = 90,
): ScreenRectangle {
  let spaces: ScreenRectangle[] = [
    { left: 12, top, right: width - 12, bottom: height - 12 },
  ];
  for (const block of obstacles) {
    spaces = spaces.flatMap((space) => {
      if (
        block.right <= space.left ||
        block.left >= space.right ||
        block.bottom <= space.top ||
        block.top >= space.bottom
      )
        return [space];
      return [
        { ...space, right: block.left - 12 },
        { ...space, left: block.right + 12 },
        { ...space, bottom: block.top - 12 },
        { ...space, top: block.bottom + 12 },
      ].filter((r) => r.right - r.left > 32 && r.bottom - r.top > 32);
    });
  }
  const score = (r: ScreenRectangle) =>
    Math.min(r.bottom - r.top, (r.right - r.left) / 0.75);
  return (
    spaces.sort((a, b) => score(b) - score(a))[0] ?? {
      left: 12,
      top,
      right: width - 12,
      bottom: height - 12,
    }
  );
}

/** Perspective distance for a readable actor without cropping on rotation. */
export function gameCameraDistance(
  sceneHeight: number,
  region: ScreenRectangle,
  verticalFov: number,
  portraitHeight = 0.64,
): number {
  const pixels = Math.max(
    48,
    Math.min(
      340,
      (region.bottom - region.top) * 0.8,
      (region.right - region.left) / 0.8,
    ),
  );
  return (
    (portraitHeight * sceneHeight) /
    (2 * Math.tan((verticalFov * Math.PI) / 360) * pixels)
  );
}
