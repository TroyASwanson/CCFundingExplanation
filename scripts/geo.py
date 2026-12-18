import json, sys, math
from shapely.geometry import Polygon, MultiPolygon, box, Point
from shapely.ops import unary_union

topo = json.load(open(sys.argv[1]))
sc, tr = topo['transform']['scale'], topo['transform']['translate']
arcs = []
for a in topo['arcs']:
    x = y = 0; pts = []
    for dx, dy in a:
        x += dx; y += dy
        pts.append((x*sc[0]+tr[0], y*sc[1]+tr[1]))
    arcs.append(pts)

def ring(idx):
    out = []
    for i in idx:
        pts = arcs[i] if i >= 0 else arcs[~i][::-1]
        out.extend(pts if not out else pts[1:])
    return out

counties = {}
for g in topo['objects']['counties']['geometries']:
    if not g['id'].startswith('17'): continue
    polys = [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
    geom = unary_union([Polygon(ring(p[0]), [ring(h) for h in p[1:]]) for p in polys]).buffer(0)
    counties[g['properties']['name']] = geom

A = {
 501:'Marion Clinton Fayette Bond Washington', 502:'DuPage', 503:'Rock_Island Henry Mercer Stark',
 505:'Champaign Ford Piatt Douglas', 506:'Lee Whiteside', 507:'Vermilion', 511:'Winnebago Boone Ogle',
 513:'LaSalle Bureau Putnam Marshall', 514:'Peoria Tazewell Woodford Mason',
 517:'Coles Cumberland Effingham Moultrie Clark Edgar Shelby', 518:'Knox Warren Henderson',
 519:'Stephenson Jo_Daviess Carroll', 520:'Kankakee Iroquois', 521:'Franklin Jefferson',
 522:'St._Clair Monroe Randolph', 523:'DeKalb', 525:'Will Grundy', 516:'Kendall',
 526:'Sangamon Morgan Montgomery Macoupin Christian Logan Menard Cass Scott Greene',
 528:'McHenry', 529:'Crawford Lawrence Wabash Richland Edwards Wayne Clay Jasper',
 530:'Williamson Jackson Perry', 531:'Alexander Pulaski Union Johnson Massac', 532:'Lake',
 533:'Saline Gallatin Hamilton White Hardin Pope', 534:'Fulton McDonough Schuyler',
 536:'Madison Jersey Calhoun', 537:'Macon', 539:'Adams Pike Brown Hancock', 540:'McLean Livingston De_Witt',
}
parts = {k: [] for k in A}
for k in (504,508,509,510,512,515,524,527,535): parts[k] = []
used = set()
for d, names in A.items():
    for n in names.split():
        n = n.replace('_', ' ')
        if n not in counties: print('MISSING', n, file=sys.stderr); continue
        used.add(n); parts[d].append(counties[n])
left = set(counties) - used - {'Cook', 'Kane'}
print('unassigned:', left, file=sys.stderr)

chicago = Polygon([(-87.45,42.03),(-87.67,42.023),(-87.71,42.02),(-87.71,41.998),(-87.84,41.998),(-87.84,42.005),
 (-87.94,42.005),(-87.94,41.955),(-87.806,41.955),(-87.806,41.91),(-87.775,41.91),(-87.775,41.866),(-87.74,41.866),
 (-87.74,41.80),(-87.80,41.80),(-87.80,41.765),(-87.74,41.765),(-87.74,41.70),(-87.68,41.70),(-87.68,41.645),
 (-87.45,41.645)])

def cook_rule(x, y):
    if chicago.contains(Point(x, y)): return 508
    if y > 41.985:
        if x < -88.11 and y < 42.04: return 509
        return 512 if x < -87.895 else 535
    if y > 41.82:
        if -87.82 < x < -87.74 and y < 41.866: return 527
        if x < -88.11: return 509
        return 504
    if y < 41.555: return 515
    if x > -87.76 and y < 41.70: return 510
    return 524

def kane_rule(x, y):
    return 509 if y > 41.935 else 516

def split(geom, rule, step=0.004):
    minx, miny, maxx, maxy = geom.bounds
    cells = {}
    x = minx
    while x < maxx:
        y = miny
        while y < maxy:
            cells.setdefault(rule(x+step/2, y+step/2), []).append(box(x, y, x+step, y+step))
            y += step
        x += step
    return {d: unary_union(c).intersection(geom) for d, c in cells.items()}

for d, g in list(split(counties['Cook'], cook_rule).items()) + list(split(counties['Kane'], kane_rule).items()):
    parts[d].append(g)

lat0 = 40.0; k = math.cos(math.radians(lat0))
S = 100  # svg units per degree latitude
minlon, maxlat = -91.52, 42.51
def P(lon, lat): return ((lon-minlon)*k*S, (maxlat-lat)*S)

def path(g, tol):
    g = g.simplify(tol, preserve_topology=True)
    polys = [g] if g.geom_type == 'Polygon' else [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']
    out = []
    for p in polys:
        if p.area < 1e-5: continue
        for r in [p.exterior, *p.interiors]:
            pts = [P(*c) for c in r.coords[:-1]]
            out.append('M' + 'L'.join(f'{a:.1f},{b:.1f}' for a, b in pts) + 'Z')
    return ''.join(out)

res = {}
for d, ps in parts.items():
    g = unary_union(ps).buffer(0.0005).buffer(-0.0005)
    c = g.representative_point()
    res[d] = {'d': path(g, 0.0015 if d in (502,504,508,509,510,512,515,516,524,525,527,528,532,535) else 0.005), 'c': [round(v, 1) for v in P(c.x, c.y)]}
state = unary_union(list(counties.values()))
cty = ''.join(path(g, 0.006) for n, g in counties.items())
x0, y0, x1, y1 = state.bounds
print('viewbox', P(x0, y1), P(x1, y0), file=sys.stderr)
cb = (-88.30, 41.45, -87.50, 42.50)
print('chicagoland box', P(cb[0], cb[3]), P(cb[2], cb[1]), file=sys.stderr)
json.dump({'districts': res, 'counties': cty}, open(sys.argv[2], 'w'))
