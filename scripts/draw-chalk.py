"""Draws the chalk pitch lines behind the Organizers page, as public/organizers/chalk-*.svg.

The wobble is baked into the paths: an SVG filter would do it too, but makes phones slow to scroll.
Run it from the repository root: python scripts/draw-chalk.py
"""
import math
import random

SKY = "#4cc3ff"


def line(*points):
    """Straight strokes through the points, as many small steps."""
    out = []
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        steps = max(2, int(math.hypot(x2 - x1, y2 - y1) / 9))
        out += [(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps) for i in range(steps)]
    return out + [points[-1]]


def arc(cx, cy, r, start=0, end=360):
    steps = max(12, int(abs(end - start) / 360 * 2 * math.pi * r / 9))
    return [(cx + r * math.cos(math.radians(start + (end - start) * i / steps)), cy + r * math.sin(math.radians(start + (end - start) * i / steps))) for i in range(steps + 1)]


def curve(a, b, c, d):
    steps = 90
    return [tuple((1 - t) ** 3 * p + 3 * (1 - t) ** 2 * t * q + 3 * (1 - t) * t * t * r + t ** 3 * s for p, q, r, s in zip(a, b, c, d)) for t in (i / steps for i in range(steps + 1))]


def cross(x, y, s=20):
    return [line((x - s, y - s), (x + s, y + s)), line((x + s, y - s), (x - s, y + s))]


def chalk(points, rng, colour="#fff", dash=""):
    """One stroke: a wobbling line, and a thinner one beside it for the crumbly edge."""
    out = ""
    for width, wobble in ((4, 1.3), (1.6, 2.6)):
        dx = dy = 0.0
        path = []
        for x, y in points:
            dx, dy = dx * 0.72 + rng.gauss(0, wobble * 0.7), dy * 0.72 + rng.gauss(0, wobble * 0.7)
            path.append(f"{x + dx:.0f} {y + dy:.0f}" if width == 4 else f"{x + dx:.1f} {y + dy:.1f}")
        out += f'<path d="M{"L".join(path)}" stroke="{colour}" stroke-width="{width}"{dash}/>'
    return out


def save(name, width, height, opacity, marks, run=None, side=0):
    """`side` is extra room left and right, for screens wider than the drawing was planned on."""
    rng = random.Random(name)
    body = "".join(chalk(m, rng) for m in marks)
    if run:
        body += chalk(run[0], rng, SKY, ' stroke-dasharray="20 18"') + chalk(run[1], rng, SKY)
    with open(f"public/organizers/chalk-{name}.svg", "w", encoding="utf8", newline="\n") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{width + 2 * side}" height="{height}" viewBox="{-side} 0 {width + 2 * side} {height}" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="{opacity}">{body}</svg>\n')


SIDE = 700
# Laptops: one drawing per section, with a run of play that leads from each to the next.
save("head", 1366, 883, 0.45, [arc(1010, 430, 370), line((-SIDE, 760), (1366 + SIDE, 760)), *cross(585, 110)],
     (curve((585, 150), (565, 420), (640, 640), (760, 878)), line((728, 850), (762, 880), (772, 834))), SIDE)
save("co", 1366, 891, 0.35, [line((-SIDE, 90), (556, 90), (556, 800), (-SIDE, 800)), arc(490, 445, 160, -65, 65), arc(1310, 70, 26)],
     (curve((770, -10), (700, 200), (590, 560), (660, 880)), line((622, 852), (662, 884), (680, 836))), SIDE)
save("ground", 1366, 1388, 0.36, [line((-SIDE, 810), (1366 + SIDE, 810)), arc(683, 810, 400), *cross(1000, 300)],
     (curve((660, -10), (720, 110), (1010, 90), (1150, 500)), line((1108, 468), (1152, 504), (1172, 452))), SIDE)
save("tech", 1366, 888, 0.36, [line((-SIDE, 50), (626, 50), (626, 840), (-SIDE, 840)), *cross(1300, 330)],
     (curve((1150, -10), (1110, 90), (900, 110), (650, 104)), line((690, 72), (648, 104), (692, 136))), SIDE)
save("patron", 1366, 888, 0.36, [line((1366 + SIDE, 50), (712, 50), (712, 840), (1366 + SIDE, 840)), arc(60, 830, 26)], side=SIDE)
# Phones: fewer lines, kept to the edges.
save("head-phone", 390, 1053, 0.4, [arc(195, 330, 215)])
save("co-phone", 390, 1690, 0.24, [line((6, -20), (6, 1710)), line((384, -20), (384, 1710))])
save("ground-phone", 390, 2320, 0.28, [line((0, 1180), (390, 1180)), arc(195, 1180, 190)])
save("tech-phone", 390, 1053, 0.24, [line((6, 1080), (6, 600), (384, 600), (384, 1080)), arc(350, 24, 14)])
save("patron-phone", 390, 900, 0.24, [line((6, -20), (6, 480), (384, 480), (384, -20))])
