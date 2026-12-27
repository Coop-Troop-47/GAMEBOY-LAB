"""Draws the console lettering and saves it as small fonts beside this file.

Every letter is our own, built from pen strokes: a centre line with a width. Sizes are in
hundredths of the capital height, measured up from the baseline.
Run: pip install fonttools brotli shapely && python3 app/fonts/lettering.py
"""
from math import cos, pi, sin
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

CAP = 7.16  # font units in a hundredth of a capital, so capitals match Arial's height


def arc(cx, cy, rx, ry, start, end, steps=40):
    turns = [(start + (end - start) * i / steps) * pi / 180 for i in range(steps + 1)]
    return [(cx + rx * cos(a), cy + ry * sin(a)) for a in turns]


def pen(points, width, cap="flat", join="mitre"):
    return LineString(points).buffer(width / 2, cap_style=cap, join_style=join, mitre_limit=3, quad_segs=12)


def soften(shape, radius):
    return shape.buffer(-radius, quad_segs=6).buffer(2 * radius, quad_segs=6).buffer(-radius, quad_segs=6)


def cut(shape, low=0, high=100):
    return shape.intersection(box(-300, low, 300, high))


def ring(left, right, low, high, width):
    cx, cy, rx, ry = (left + right) / 2, (low + high) / 2, (right - left) / 2, (high - low) / 2
    outer = Polygon(arc(cx, cy, rx, ry, 0, 360, 72))
    return outer.difference(Polygon(arc(cx, cy, rx - width, ry - width, 0, 360, 72)))


def bowls(stem, right, waist, width, upper):
    """The two bowls of a B, from the stem's centre line."""
    half = width / 2
    shapes = []
    for low, high, edge in ((waist - half, 100, upper), (0, waist + half, right)):
        radius = (high - low) / 2 - half
        middle = (high + low) / 2
        start = max(stem, edge - half - radius * 1.1)
        shapes.append(pen([(stem, high - half), (start, high - half), *arc(start, middle, edge - half - start, radius, 90, -90), (stem, low + half)], width))
    return shapes


def wordmark(w, g, a, m, e, b, o, y):
    """GAME BOY. Each argument holds that letter's own proportions."""
    h = w / 2
    letters = {}
    right, bar, bar_left, spur = g
    cx, rx = right * 0.62, right * 0.62 - h
    bowl = arc(cx, 50, rx, 51 - h, 90, 285)
    letters["G"] = [pen([(right, 101 - h), *bowl, (right - h, h + 5)], w),
                    pen([(bar_left, bar - h), (right, bar - h)], w), pen([(right - h, bar), (right - h, spur)], w)]
    foot, apex, beam = a
    slope = (foot - apex) / 2
    mid = foot / 2
    lean = w * 1.05
    legs = [Polygon([(0, 0), (lean, 0), (mid - apex / 2 + lean, 100), (mid - apex / 2, 100)]),
            Polygon([(foot - lean, 0), (foot, 0), (mid + apex / 2, 100), (mid + apex / 2 - lean, 100)])]
    letters["A"] = [*legs, pen([(slope * 0.4, beam), (foot - slope * 0.4, beam)], w * 0.86)]
    wide, left_top, right_top, vee, floor = m
    letters["M"] = [Polygon([(0, 0), (lean, 0), (left_top + lean, 100), (left_top, 100)]),
                    Polygon([(wide - lean, 0), (wide, 0), (right_top + lean, 100), (right_top, 100)]),
                    Polygon([(left_top, 100), (left_top + lean * 1.15, 100), (vee + lean * 0.55, floor), (vee - lean * 0.55, floor)]),
                    Polygon([(right_top + lean, 100), (right_top - lean * 0.1, 100), (vee - lean * 0.55, floor), (vee + lean * 0.55, floor)])]
    low, middle = e
    letters["E"] = [pen([(h, 0), (h, 100)], w), *(pen([(0, at), (to, at)], w * 0.94) for at, to in ((100 - h * 0.94, middle + 1), (51, middle - 3), (h * 0.94, low)))]
    letters["B"] = [pen([(h, 0), (h, 100)], w), *bowls(h, b[0], 52, w, b[1])]
    letters["O"] = [ring(0, o, -1, 101, w)]
    top, stem, fork = y
    letters["Y"] = [pen([(stem, -5), (stem, fork)], w),
                    cut(pen([(stem, fork - w * 0.2), (h * 1.1, 100), (h * 1.1 - (stem - h * 1.1) * 0.1, 110)], w * 1.02)),
                    cut(pen([(stem, fork - w * 0.2), (top - h * 1.1, 100), (top - h * 1.1 + (top - stem) * 0.1, 110)], w * 1.02))]
    return {k: soften(cut(unary_union(v), -1, 101), 1.4) for k, v in letters.items()}


def colour_word():
    w = 24.5
    r = dict(cap="round", join="round")
    h = w / 2
    return {
        "C": pen([*arc(52, 47, 39.5, 46, 54, 262, 50), (57, 2), (78, 3)], w, **r),
        "O": ring(0, 95, -7, 86, w),
        "L": pen([(12.5, 90), (15, 70), (19.5, 22), (22, 3), (40, 7), (62, 13)], w, **r),
        "R": unary_union([pen([(15, 2), (17, 45), (15, 82)], w, **r),
                          pen([*round_corners([(13, 76), (22, 91), (50, 91)], 14), *arc(52, 70, 17.5, 21, 86, -90, 30), (30, 47), (52, 27), (79, 1)], w, **r)]),
    }


def squared():
    """The original's button names: wide, with squared bowls."""
    w, s = 22, 130
    h = w / 2
    r = dict(join="round")
    t, m, b = 100 - h, 50, h
    k = 18
    def bend(points, radius=k):
        return round_corners(points, radius)
    return {k2: soften(unary_union(v), 1.2) for k2, v in {
        "S": [pen(bend([(s - 3, t), (h, t), (h, m), (s - h, m), (s - h, b), (3, b)]), w, **r)],
        "E": [pen(bend([(s, t), (h, t), (h, b), (s, b)], 8), w, **r), pen([(h, m), (s - 5, m)], w)],
        "L": [pen(bend([(h, 100), (h, b), (s - 6, b)], 8), w, **r)],
        "C": [pen(bend([(s, t), (h, t), (h, b), (s, b)]), w, **r)],
        "T": [pen([(0, t), (s, t)], w), pen([(s / 2, t), (s / 2, 0)], w)],
        "A": [cut(pen(bend([(h * 1.1, -8), (30, t), (s - 30, t), (s - h * 1.1, -8)], 14), w, **r)), pen([(18, 33), (s - 18, 33)], w)],
        "R": [pen([(h, 0), (h, 100)], w), pen(bend([(h, t), (s - h, t), (s - h, 38), (h, 38)]), w, **r), cut(pen([(s * 0.52, 42), (s - 6, -8)], w * 1.1), 0, 45)],
        "B": [pen([(h, 0), (h, 100)], w), pen(bend([(h, t), (102, t), (102, 54), (h, 54)], 13), w, **r), pen(bend([(h, 54), (109, 54), (109, b), (h, b)], 15), w, **r)],
    }.items()}


def round_corners(points, radius):
    out = [points[0]]
    for before, at, after in zip(points, points[1:], points[2:]):
        ends = []
        for other in (before, after):
            length = LineString([at, other]).length
            reach = min(radius, length / 2) / length
            ends.append((at[0] + (other[0] - at[0]) * reach, at[1] + (other[1] - at[1]) * reach))
        (ax, ay), (bx, by) = ends
        out += [((1 - u) ** 2 * ax + 2 * u * (1 - u) * at[0] + u * u * bx, (1 - u) ** 2 * ay + 2 * u * (1 - u) * at[1] + u * u * by) for u in (i / 10 for i in range(11))]
    return [*out, points[-1]]


def moulded():
    """The Color's SELECT and START: thin and geometric, with a round C."""
    w = 15
    h = w / 2
    s = [*arc(29, 73, 20, 27 - h, 25, 235, 24), *arc(29, 27, 23, 27 - h, 60, -155, 24)]
    r_bowl = bowls(h, 58, 48, w, 56)[0]
    return {
        "S": pen(s, w, join="round"),
        "E": unary_union([pen([(h, 0), (h, 100)], w), *(pen([(0, y), (x, y)], w) for y, x in ((100 - h, 52), (51, 50), (h, 52)))]),
        "L": unary_union([pen([(h, 0), (h, 100)], w), pen([(0, h), (47, h)], w)]),
        "C": pen(arc(51, 50, 51 - h, 51 - h, 42, 318, 50), w),
        "T": unary_union([pen([(0, 100 - h), (54, 100 - h)], w), pen([(27, 0), (27, 100)], w)]),
        "A": unary_union([Polygon([(0, 0), (16, 0), (50, 100), (35, 100)]), Polygon([(69, 0), (85, 0), (50, 100), (35, 100)]), pen([(18, 29), (67, 29)], w * 0.9)]),
        "R": unary_union([pen([(h, 0), (h, 100)], w), r_bowl, cut(pen([(26, 50), (60, -8)], w * 1.05), 0, 48)]),
    }


def tall():
    """The letters moulded into the Color's A and B buttons."""
    w = 16
    h = w / 2
    return {
        "A": unary_union([Polygon([(0, 0), (17, 0), (40, 100), (23, 100)]), Polygon([(46, 0), (63, 0), (40, 100), (23, 100)]), pen([(9, 27), (54, 27)], w * 0.9)]),
        "B": unary_union([pen([(h, 0), (h, 100)], w), *bowls(h, 55, 53, w, 51)]),
    }


def save(name, letters, advances, slant=0):
    glyphs, metrics = {".notdef": TTGlyphPen(None).glyph()}, {".notdef": (500, 0)}
    letters = {**letters, " ": Point(0, 0).buffer(0)}
    for letter, shape in letters.items():
        key = "space" if letter == " " else letter
        shape = affinity.affine_transform(shape, [CAP, slant * CAP, 0, CAP, 0, 0]).simplify(0.6)
        glyph = TTGlyphPen(None)
        for part in getattr(shape, "geoms", [shape]):
            for index, loop in enumerate([part.exterior, *part.interiors] if not part.is_empty else []):
                points = [(round(x), round(y)) for x, y in loop.coords[:-1]]
                if loop.is_ccw == (index == 0):
                    points.reverse()
                glyph.moveTo(points[0])
                for point in points[1:]:
                    glyph.lineTo(point)
                glyph.closePath()
        glyphs[key] = glyph.glyph()
        metrics[key] = (round(advances[letter] * CAP), 0)
    font = FontBuilder(1000)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap({ord(k): "space" if k == " " else k for k in letters})
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics({k: (advance, font.font["glyf"][k].xMin if hasattr(font.font["glyf"][k], "xMin") else 0) for k, (advance, _) in metrics.items()})
    font.setupHorizontalHeader(ascent=905, descent=-212)
    font.setupNameTable({"familyName": f"Lab {name}", "styleName": "Regular"})
    font.setupOS2(sTypoAscender=905, sTypoDescender=-212, usWinAscent=905, usWinDescent=212)
    font.setupPost()
    font.font.flavor = "woff2"
    font.save(Path(__file__).parent / f"{name.lower()}.woff2")


def spaced(letters, gap, space=60):
    return {" ": space, **{k: v.bounds[2] + gap for k, v in letters.items()}}


if __name__ == "__main__":
    # The same skeleton twice: thin on the original, heavy and touching on the Color.
    thin = wordmark(13.5, g=(77, 47, 46, 6), a=(70, 17, 32), m=(104, 15, 72, 56, 8), e=(62, 63), b=(58, 52), o=80, y=(70, 38, 42))
    save("Original", thin, {"G": 88, "A": 81, "M": 116, "E": 69, " ": 25, "B": 64, "O": 75, "Y": 70}, slant=0.165)
    heavy = wordmark(22, g=(83, 51, 43, 4), a=(88, 34, 30), m=(114, 15, 72, 58, 0), e=(61, 58), b=(75, 68), o=88, y=(79, 41, 42))
    save("Color", heavy, {"G": 79, "A": 81, "M": 114, "E": 66, " ": 26, "B": 72, "O": 70, "Y": 79}, slant=0.155)
    save("Playful", colour_word(), {"C": 77.6, "O": 89, "L": 60.6, "R": 92, " ": 30})
    save("Squared", squared(), spaced(squared(), 35))
    save("Moulded", moulded(), spaced(moulded(), 11))
    save("Tall", tall(), spaced(tall(), 0))
