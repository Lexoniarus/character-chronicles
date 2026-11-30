import type { TableGameFrame } from '../games/ConnectFourGeometry';

interface Rectangle {
  left: number;
  right: number;
  top?: number;
  bottom: number;
}

/** Keep temporary 2D game art reachable inside the actual 3D scene viewport. */
export function tableOverlayFrame(
  width: number,
  height: number,
  anchor: { x: number; y: number },
  panel?: Rectangle,
  speechHeight = 0,
): TableGameFrame {
  {
    const portrait = height > width;
    const top = portrait ? 90 : 12;
    const bottom = Math.min(
      height - 50,
      portrait && panel ? (panel.top ?? height) - 50 : height - 50,
    );
    const reserve = portrait ? Math.min(200, height * 0.25) : 0;
    const size = Math.max(
      80,
      Math.min(
        420,
        width - 24,
        portrait ? bottom - top - reserve : height - top - 50,
        portrait ? Infinity : width * 0.45,
      ),
    );
    const x = portrait ? (width - size) / 2 : width - size - 12;
    const y = Math.max(top, bottom - size);
    const scale = size / 480;
    return {
      order: 0,
      x,
      y,
      scale,
      chip: 32 * scale,
      playerX: x + size * 0.14,
      playerY: y + size + 22,
    };
  }
}
