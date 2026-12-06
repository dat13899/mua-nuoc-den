#!/usr/bin/env python3
"""Cut real-street blocks for the Hoang Cau map and emit the static game
data (GĐ16 1/3).

Pipeline (one command, reproducible from the map JSON):
  1. Domain = game mapBBox = building bbox + 60 m margin.
  2. Dividers = every NAMED road with highway type primary/secondary/
     tertiary, excluding overpasses (name starts with 'Cầu vượt').
     Polylines are clipped to the domain; the union of divider lines +
     the domain boundary is polygonized (shapely) into faces = blocks.
     NO snapping: the endpoint gaps in the data (6-38 m) are real
     T-junctions with minor streets, not digitizing noise — snapping
     would invent roads that do not exist.
  3. Merge: faces with area < 2000 m2 (slivers between near-duplicate
     ways) or with zero residential floor area (lakes, parks, school
     compounds, interchanges) are merged into the adjacent face sharing
     the longest border, until every block has homes (pop > 0).
  4. Population per block = same method as block-population-hoang-cau.md:
     floor area = sum(footprint * levels), levels = h/3 clamped 1..25,
     only cat house + apartments; building -> block by centroid.
     Total pop anchored to the inhabited extent (building bbox
     2.95 km2 x 38,957/km2 = 115,063), split by floor-area share
     (largest-remainder so the sum is exact).
  5. Loot multiplier per block: raw = share / meanShare, normalized by
     the EXACT container-count-weighted mean (container counts come
     from node scripts/block-containers.mjs, which runs the real
     interior generation), clamped to [0.5, 2]. The container-weighted
     mean of the final multipliers is 1.0 before clamping, so the
     map-wide loot total moves only by the clamp effect (verified by
     scripts/check_blocks.mjs, must stay within +/-10%).
  6. Polygons are kept at FULL precision (rounded to 0.1 m): the faces
     from polygonize share their boundary edges exactly, so every
     point of the domain is in exactly one block. Simplifying the
     faces independently would let shared edges diverge by up to the
     tolerance and open gaps/overlaps between neighbours — so no
     per-face simplification (the data file stays small anyway:
     ~10 KB). Water polygons are simplified to 2 m (they share no
     edge with any block: blockAt tests water first).

Outputs:
  - src/blocks-data.ts (generated, do not edit by hand)
  - ~/workspace/pilot-previews/blocks/blocks-preview.png (eye-check)

Requires: python3 + shapely, node + the repo's node_modules (esbuild).
Run: python3 scripts/cut-blocks.py   (from the repo root)
"""
import json, math, subprocess, sys
from collections import defaultdict
from shapely.geometry import LineString, Polygon, Point, MultiPolygon
from shapely.ops import polygonize, unary_union

REPO = '/home/hatch/workspace/mua-nuoc-den-blocks'
MAP = f'{REPO}/public/maps/hoang-cau.json'
OUT_TS = f'{REPO}/src/blocks-data.ts'
PREVIEW = '/home/hatch/workspace/pilot-previews/blocks/blocks-preview.png'

DENSITY = 38957          # people per km2 (phuong O Cho Dua, Wikipedia)
TOTAL_POP_ANCHOR_KM2 = None  # computed from the building bbox below
MERGE_MIN_AREA = 2000    # m2: slivers below this are merged away
SIMPLIFY_TOL = 2.0       # m
COORD_ROUND = 1          # decimals (0.1 m)

d = json.load(open(MAP))

def rhu(x):
    """Round half up (same as JS Math.round) — Python round() is
    banker's rounding and disagrees on .5 (e.g. 1444.5 -> 1444)."""
    return int(x + 0.5)


def poly_area(poly):
    a = 0.0
    for i in range(len(poly)):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % len(poly)]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2

def levels(h):
    return min(25, max(1, h / 3.0))

# --- 1. domain ---
bxs = []; bys = []
for b in d['buildings']:
    for x, y in b['poly']:
        bxs.append(x); bys.append(y)
bx0, bx1, by0, by1 = min(bxs), max(bxs), min(bys), max(bys)
DOM = (bx0 - 60, by0 - 60, bx1 + 60, by1 + 60)
domain_poly = Polygon([(DOM[0], DOM[1]), (DOM[2], DOM[1]), (DOM[2], DOM[3]), (DOM[0], DOM[3])])
inhabited_km2 = (bx1 - bx0) * (by1 - by0) / 1e6
total_pop = round(inhabited_km2 * DENSITY)
print(f'domain {DOM} area {(DOM[2]-DOM[0])*(DOM[3]-DOM[1])/1e6:.3f} km2; '
      f'inhabited {inhabited_km2:.3f} km2 -> total pop {total_pop}')

# --- 2. dividers + polygonize ---
DIV_TYPES = {'primary', 'secondary', 'tertiary'}
lines = []
road_geoms = defaultdict(list)  # name -> list of clipped LineStrings (for naming)
for r in d['roads']:
    if r['type'] not in DIV_TYPES or not r.get('name'):
        continue
    if r['name'].startswith('Cầu vượt'):
        continue
    clipped = LineString(r['pts']).intersection(domain_poly)
    if clipped.is_empty:
        continue
    geoms = list(clipped.geoms) if clipped.geom_type == 'MultiLineString' else [clipped]
    for g in geoms:
        if g.length >= 1:
            lines.append(g)
            road_geoms[r['name']].append(g)
faces = list(polygonize(unary_union(lines + [domain_poly.boundary])))
print(f'raw faces: {len(faces)}')

# --- water (clipped to domain) ---
water_polys = []
for w in d['water']:
    p = Polygon(w['poly'])
    inter = p.intersection(domain_poly)
    if inter.is_empty:
        continue
    geoms = list(inter.geoms) if inter.geom_type == 'MultiPolygon' else [inter]
    for g in geoms:
        if g.area >= 10:
            water_polys.append(g)
water_union = unary_union(water_polys)
print(f'water polygons in domain: {len(water_polys)}, total {water_union.area:,.0f} m2')

# --- 3. per-face stats + merge ---
def face_stats(f):
    nb = defaultdict(int); floor = 0.0; cont = 0
    for b in d['buildings']:
        cx = sum(q[0] for q in b['poly']) / len(b['poly'])
        cy = sum(q[1] for q in b['poly']) / len(b['poly'])
        if f.contains(Point(cx, cy)):
            nb[b['cat']] += 1
            if b['cat'] in ('house', 'apartments'):
                floor += poly_area(b['poly']) * levels(b['h'])
    return dict(nb=dict(nb), floor=floor)

def neighbors(faces, i):
    out = []
    fi = faces[i]
    for j, fj in enumerate(faces):
        if i == j:
            continue
        inter = fi.boundary.intersection(fj.boundary)
        if inter.is_empty:
            continue
        L = inter.length if inter.geom_type in ('LineString', 'MultiLineString') else 0.0
        if L > 0.5:
            out.append((L, j))
    return sorted(out, reverse=True)

faces = [f for f in faces if f.area > 1]
stats = [face_stats(f) for f in faces]
merged = 0
while True:
    target = None
    for i, f in enumerate(faces):
        if f.area < MERGE_MIN_AREA or stats[i]['floor'] <= 0:
            target = i
            break
    if target is None:
        break
    nbrs = neighbors(faces, target)
    if not nbrs:
        print(f'WARNING: isolated face {target} area {faces[target].area:.0f} cannot merge; dropping')
        faces.pop(target); stats.pop(target)
        merged += 1
        continue
    # prefer a neighbour that already has homes, else the longest border
    pick = None
    for L, j in nbrs:
        if stats[j]['floor'] > 0:
            pick = j
            break
    if pick is None:
        pick = nbrs[0][1]
    merged_face = unary_union([faces[pick], faces[target]])
    if merged_face.geom_type == 'MultiPolygon':
        merged_face = max(merged_face.geoms, key=lambda g: g.area)
    # delete the absorbed face FIRST, then store the merged face at the
    # (possibly shifted) pick index and recompute its stats — deleting
    # after storing corrupts the stats/faces alignment when target < pick.
    del faces[target]
    del stats[target]
    if target < pick:
        pick -= 1
    faces[pick] = merged_face
    stats[pick] = face_stats(merged_face)
    merged += 1
print(f'merged {merged} sliver/empty faces -> {len(faces)} blocks')

# --- 4. population ---
total_floor = sum(s['floor'] for s in stats)
assert total_floor > 0
for s in stats:
    s['share'] = s['floor'] / total_floor
# largest remainder to total_pop
raw = [s['share'] * total_pop for s in stats]
base = [int(math.floor(v)) for v in raw]
rem = total_pop - sum(base)
order = sorted(range(len(stats)), key=lambda i: (-(raw[i] - base[i]), i))
for k in range(rem):
    base[order[k]] += 1
for s, p in zip(stats, base):
    s['pop'] = p
    s['households'] = rhu(p / 4)  # round-half-up, same as JS Math.round
print(f'total floor {total_floor:,.0f} m2, total pop {sum(base)} (target {total_pop})')

# --- 5. exact container counts (node, real interior generation) ---
print('running node scripts/block-containers.mjs ...')
proc = subprocess.run(['node', 'scripts/block-containers.mjs'], cwd=REPO,
                      capture_output=True, text=True)
if proc.returncode != 0:
    print(proc.stderr[-2000:])
    sys.exit('block-containers.mjs failed')
cont = json.loads(proc.stdout)
bld_containers = {r['bIdx']: r['containers'] for r in cont['rows']}
for i, f in enumerate(faces):
    c = 0; nb_res = 0
    for bi, b in enumerate(d['buildings']):
        cx = sum(q[0] for q in b['poly']) / len(b['poly'])
        cy = sum(q[1] for q in b['poly']) / len(b['poly'])
        if f.contains(Point(cx, cy)):
            c += bld_containers.get(bi, 0)
            if b['cat'] in ('house', 'apartments'):
                nb_res += 1
    stats[i]['containers'] = c
    stats[i]['resBuildings'] = nb_res
tot_cont = sum(s['containers'] for s in stats)
print(f'total containers in blocks: {tot_cont} (probe total {cont["totalContainers"]})')
assert tot_cont == cont['totalContainers'], 'container assignment lost buildings!'

n = len(faces)
mean_share = 1.0 / n
wmean = sum((s['share'] / mean_share) * s['containers'] for s in stats) / tot_cont
for s in stats:
    raw_mult = (s['share'] / mean_share) / wmean
    s['lootMult'] = round(min(2.0, max(0.5, raw_mult)), 3)
    s['lootRaw'] = round(raw_mult, 3)
print(f'container-weighted mean of raw mult: {wmean:.3f} (1.0 = no clamp effect)')

# --- 6. naming: two longest boundary roads ---
def boundary_roads(f):
    res = []
    fb = f.boundary
    for name, geoms in road_geoms.items():
        L = 0.0
        for g in geoms:
            inter = fb.intersection(g)
            if not inter.is_empty:
                L += inter.length
        if L >= 15:
            res.append((L, name))
    return sorted(res, reverse=True)

blocks = []
for i, f in enumerate(faces):
    c = f.centroid
    br = boundary_roads(f)
    land = f.area - f.intersection(water_union).area if not water_union.is_empty else f.area
    blocks.append(dict(poly=f, centroid=(c.x, c.y), area=f.area, landArea=land,
                       roads=[name for _, name in br[:2]], roadLens=[round(L) for L, _ in br[:2]],
                       **stats[i]))
# sort north -> south (y = south, so ascending y), then west -> east
blocks.sort(key=lambda b: (b['centroid'][1], b['centroid'][0]))

def compass(x, y):
    # direction of the centroid from the map centre, for edge blocks
    cx = (DOM[0] + DOM[2]) / 2; cy = (DOM[1] + DOM[3]) / 2
    ns = 'Bắc' if y < cy - 200 else ('Nam' if y > cy + 200 else '')
    ew = 'Tây' if x < cx - 200 else ('Đông' if x > cx + 200 else '')
    return (ns + '-' + ew).strip('-') or 'Giữa'

def short_road(name):
    # 'Phố Láng Hạ' -> 'Láng Hạ', 'Đường La Thành' -> 'La Thành' (short
    # names read better in the HUD and in tables; the full name is in the
    # map data). 'Cầu Mọc' and 'Vành đai 1' have no prefix to strip.
    for prefix in ('Phố ', 'Đường ', 'Ngõ '):
        if name.startswith(prefix):
            return name[len(prefix):]
    return name

for i, b in enumerate(blocks):
    b['id'] = f'B{i+1:02d}'
    roads = [short_road(r) for r in b['roads']]
    if len(roads) >= 2:
        b['name'] = f"{roads[0]} × {roads[1]}"
    elif len(roads) == 1:
        b['name'] = f"{roads[0]} ({compass(*b['centroid'])})"
    else:
        b['name'] = f"Khu {compass(*b['centroid'])}"
# disambiguate: the same pair of roads can bound two different blocks
# (e.g. two stretches of Thái Hà × Thái Thịnh) — append a compass word.
from collections import Counter
name_count = Counter(b['name'] for b in blocks)
for b in blocks:
    if name_count[b['name']] > 1:
        b['name'] = f"{b['name']} ({compass(*b['centroid'])})"
name_count = Counter(b['name'] for b in blocks)
for b in blocks:
    if name_count[b['name']] > 1:
        b['name'] = f"{b['name']} [{b['id']}]"

# --- 7. emit TS (full-precision polygons, rounded to 0.1 m) ---
def raw_poly_coords(f):
    coords = [[round(x, COORD_ROUND), round(y, COORD_ROUND)] for x, y in f.exterior.coords]
    if coords[0] != coords[-1]:
        coords.append(coords[0])
    return coords

total_area = sum(b['area'] for b in blocks)
print(f'\nfinal blocks: {len(blocks)}, total area {total_area/1e6:.3f} km2, '
      f'shares sum {sum(b["share"] for b in blocks):.6f}')
print(f"{'id':4} {'name':38} {'area':>9} {'floor':>9} {'share':>6} {'pop':>7} {'hh':>6} {'cont':>5} {'loot':>5}")
for b in blocks:
    print(f"{b['id']:4} {b['name'][:36]:36} {b['area']:9.0f} {b['floor']:9.0f} "
          f"{b['share']*100:5.1f}% {b['pop']:7d} {b['households']:6d} {b['containers']:5d} {b['lootMult']:5.2f}")

def fmt_poly(coords):
    return '[' + ', '.join(f'[{x}, {y}]' for x, y in coords) + ']'

with open(OUT_TS, 'w') as fo:
    fo.write('// GENERATED by scripts/cut-blocks.py — do not edit by hand.\n')
    fo.write('// Regenerate: python3 scripts/cut-blocks.py   (needs shapely + node)\n')
    fo.write('// Method: blocks = faces of the planar subdivision formed by the\n')
    fo.write('// named primary/secondary/tertiary roads + the map boundary\n')
    fo.write('// (domain = game mapBBox = building bbox + 60 m). Population per\n')
    fo.write('// block uses the same floor-area method as\n')
    fo.write('// block-population-hoang-cau.md (footprint x levels, h/3 clamped\n')
    fo.write('// 1..25, house + apartments only); total pop = inhabited extent\n')
    fo.write(f'// 2.95 km2 x 38,957/km2 = {total_pop}. Sliver faces (< 2000 m2)\n')
    fo.write('// and faces with no homes were merged into the neighbour sharing\n')
    fo.write('// the longest border. Water (lakes + river) is excluded: blockAt\n')
    fo.write('// returns null for points in water. Polygons are full precision\n')
    fo.write('// (0.1 m rounding) so shared edges coincide exactly — no gaps\n')
    fo.write('// or overlaps between neighbouring blocks.\n')
    fo.write("import type { BlockDef } from './blocks';\n\n")
    fo.write('export const BLOCK_DOMAIN = {\n')
    fo.write(f'  minX: {DOM[0]}, minY: {DOM[1]}, maxX: {DOM[2]}, maxY: {DOM[3]},\n}};\n\n')
    fo.write(f'export const BLOCK_TOTAL_POP = {total_pop};\n\n')
    fo.write('export const BLOCKS: BlockDef[] = [\n')
    for b in blocks:
        coords = raw_poly_coords(b['poly'])
        fo.write('  {\n')
        fo.write(f"    id: '{b['id']}', name: '{b['name']}',\n")
        fo.write(f"    poly: {fmt_poly(coords)},\n")
        fo.write(f"    area: {rhu(b['area'])}, landArea: {rhu(b['landArea'])},\n")
        fo.write(f"    pop: {b['pop']}, households: {b['households']}, share: {b['share']:.6f},\n")
        fo.write(f"    floorArea: {rhu(b['floor'])}, buildings: {b['resBuildings']}, "
                 f"containers: {b['containers']}, lootMult: {b['lootMult']},\n")
        fo.write('  },\n')
    fo.write('];\n\n')
    fo.write('// Water polygons (lakes + river), clipped to the domain, simplified\n')
    fo.write('// to 2 m. blockAt() returns null for points inside any of these.\n')
    fo.write('export const BLOCK_WATER: [number, number][][] = [\n')
    for w in water_polys:
        g = w.simplify(SIMPLIFY_TOL, preserve_topology=True)
        geoms = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
        for gg in geoms:
            coords = [[round(x, COORD_ROUND), round(y, COORD_ROUND)] for x, y in gg.exterior.coords]
            if coords[0] != coords[-1]:
                coords.append(coords[0])
            fo.write(f'  {fmt_poly(coords)},\n')
    fo.write('];\n')
print(f'\nwrote {OUT_TS}')

# --- 8. preview render (PIL) ---
from PIL import Image, ImageDraw, ImageFont
W = 1100
H = int(W * (DOM[3] - DOM[1]) / (DOM[2] - DOM[0]))
S = W / (DOM[2] - DOM[0])
def X(x): return (x - DOM[0]) * S
def Y(y): return (y - DOM[1]) * S
img = Image.new('RGB', (W, H), (238, 238, 230))
dr = ImageDraw.Draw(img)
# face fill by share: light yellow -> deep red
def share_color(s):
    t = min(1.0, s / 0.20)
    return (int(255 - 120 * t), int(240 - 150 * t), int(180 - 120 * t))
for b in blocks:
    coords = raw_poly_coords(b['poly'])
    dr.polygon([(X(x), Y(y)) for x, y in coords], fill=share_color(b['share']),
               outline=(120, 120, 120))
for w in water_polys:
    g = w.simplify(SIMPLIFY_TOL, preserve_topology=True)
    geoms = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
    for gg in geoms:
        dr.polygon([(X(x), Y(y)) for x, y in gg.exterior.coords], fill=(120, 170, 220))
for r in d['roads']:
    if r['type'] not in DIV_TYPES or not r.get('name'):
        continue
    if r['name'].startswith('Cầu vượt'):
        continue
    dr.line([(X(x), Y(y)) for x, y in r['pts']], fill=(60, 60, 60), width=2)
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
    small = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12)
except Exception:
    font = ImageFont.load_default(); small = font
for b in blocks:
    # representative_point() is guaranteed on land even when the polygon
    # centroid falls in a lake (B05's centroid is inside Hồ Thành Công).
    rp = b['poly'].representative_point()
    cx, cy = rp.x, rp.y
    # keep the label inside the image (edge blocks have their
    # representative point near the border)
    lx = min(max(X(cx), 90), W - 90)
    ly = min(max(Y(cy), 12), H - 12)
    dr.text((lx, ly - 8), f"{b['id']} {b['share']*100:.1f}%", fill=(0, 0, 0),
            font=font, anchor='mm')
    dr.text((lx, ly + 8), b['name'], fill=(40, 40, 40), font=small, anchor='mm')
img.save(PREVIEW)
print(f'wrote {PREVIEW} ({W}x{H})')

# --- 9. dump a JSON summary for the doc + check ---
summary = {
    'domain': list(DOM), 'totalPop': total_pop, 'totalFloor': rhu(total_floor),
    'totalContainers': tot_cont,
    'blocks': [
        dict(id=b['id'], name=b['name'], area=rhu(b['area']), landArea=rhu(b['landArea']),
             floorArea=rhu(b['floor']), share=round(b['share'], 6), pop=b['pop'],
             households=b['households'], buildings=b['resBuildings'],
             containers=b['containers'], lootMult=b['lootMult'],
             centroid=[round(b['centroid'][0]), round(b['centroid'][1])])
        for b in blocks
    ],
}
json.dump(summary, open('/tmp/blocks-summary.json', 'w'), ensure_ascii=False, indent=1)
print('wrote /tmp/blocks-summary.json')
