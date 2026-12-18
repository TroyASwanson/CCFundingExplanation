#!/usr/bin/env python3
"""Print the Illinois outline paths used on the page, built from data/districts-geo.json.

Usage:  pip install shapely
        python scripts/illinois-outline.py

Prints two SVG paths: the large outline for the 22-cent opening (viewBox 0 0 316 562)
and a small one for the state-grant square icon (viewBox 0 0 24 24). Paste them into
index.html and js/squares.js if the district boundaries ever change.
"""
import json
import os
import re

from shapely.geometry import Polygon
from shapely.ops import unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
geo = json.load(open(os.path.join(ROOT, "data", "districts-geo.json")))

polys = []
for d in geo["districts"].values():
    for ring in re.findall(r"M([^Z]+)Z", d["d"]):
        pts = [tuple(map(float, p.split(","))) for p in ring.split("L")]
        if len(pts) >= 3:
            polys.append(Polygon(pts).buffer(0))
state = unary_union([p.buffer(0.6) for p in polys]).buffer(-0.6)
if state.geom_type != "Polygon":
    state = max(state.geoms, key=lambda p: p.area)


def path(poly, tol, scale, pad):
    s = poly.simplify(tol)
    x0, y0, _, _ = s.bounds
    pts = [((x - x0) * scale + pad, (y - y0) * scale + pad) for x, y in s.exterior.coords[:-1]]
    return "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + "Z"


x0, y0, x1, y1 = state.bounds
print("Opening outline, viewBox 0 0 %.0f %.0f:" % (x1 - x0 + 8, y1 - y0 + 8))
print(path(state, 1.2, 1, 4))
k = 22 / (y1 - y0)
print("\nIcon, viewBox 0 0 24 24 (centre it horizontally):")
print(path(state, 6, k, 1))
