"""Generate Character Chronicles launcher icons without private artwork."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    for size in (192, 512):
        icon = Image.new("RGB", (size, size), "#172b3a")
        draw = ImageDraw.Draw(icon)
        for left in (0.15, 0.48):
            draw.arc(
                (int(size * left), int(size * 0.27),
                 int(size * (left + 0.35)), int(size * 0.73)),
                45, 315, fill="#a9e4cb", width=max(2, int(size * 0.055)),
            )
        icon.save(ROOT / f"web/public/icon-{size}.png")


if __name__ == "__main__":
    main()
