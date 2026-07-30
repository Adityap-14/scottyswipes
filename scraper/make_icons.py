"""Generate PWA icons: the ScottySwipes gold shield on the navy brand blue.

Recreates the header SVG (path M14 1 L27 5.5 V20 Q27 29 14 33 Q1 29 1 20 V5.5 Z)
by sampling its two quadratic beziers, then renders at 192/512/maskable-512.

  python scraper/make_icons.py     # writes icons/icon-*.png at repo root
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

NAVY = (0, 41, 117, 255)      # #002975
GOLD = (241, 171, 0, 255)     # #F1AB00

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"


def quad(p0: tuple, p1: tuple, p2: tuple, steps: int = 24) -> list[tuple]:
    """Sample a quadratic bezier from p0 to p2 with control p1."""
    pts = []
    for i in range(1, steps + 1):
        t = i / steps
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t**2 * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t**2 * p2[1]
        pts.append((x, y))
    return pts


def shield_points() -> list[tuple]:
    """The 28x34 viewBox shield outline as a point list."""
    pts: list[tuple] = [(14, 1), (27, 5.5), (27, 20)]
    pts += quad((27, 20), (27, 29), (14, 33))
    pts += quad((14, 33), (1, 29), (1, 20))
    pts.append((1, 5.5))
    return pts


def render(size: int, shield_scale: float, corner_frac: float, out_name: str) -> None:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    # Rounded-square navy background
    radius = int(size * corner_frac)
    draw.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=NAVY)

    # Scale the 28x34 shield to fit, centered
    sw, sh = 28.0, 34.0
    target_h = size * shield_scale
    k = target_h / sh
    ox = (size - sw * k) / 2
    oy = (size - sh * k) / 2
    pts = [(ox + x * k, oy + y * k) for x, y in shield_points()]

    # Supersample the polygon for smooth edges
    ss = 4
    big = Image.new("RGBA", (size * ss, size * ss), (0, 0, 0, 0))
    ImageDraw.Draw(big).polygon([(x * ss, y * ss) for x, y in pts], fill=GOLD)
    img.alpha_composite(big.resize((size, size), Image.LANCZOS))

    OUT.mkdir(exist_ok=True)
    img.save(OUT / out_name)
    print(f"wrote icons/{out_name} ({size}x{size})")


def main() -> None:
    render(192, shield_scale=0.62, corner_frac=0.22, out_name="icon-192.png")
    render(512, shield_scale=0.62, corner_frac=0.22, out_name="icon-512.png")
    # Maskable: content must sit inside the inner 80% "safe zone"; square bg.
    render(512, shield_scale=0.52, corner_frac=0.0, out_name="icon-maskable-512.png")


if __name__ == "__main__":
    main()
