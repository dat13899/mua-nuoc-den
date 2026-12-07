#!/usr/bin/env python3
"""Convert an OSM API map export (.osm XML) + optional Microsoft Global ML
Building Footprints (.geojsonl) into a high-detail Hanoi game map JSON
(1 game unit = 1 meter, origin = bbox centre).

Upgrades over v1:
- 0.1m coordinate precision + 0.35m Douglas-Peucker for crisp Hanoi tube houses
- Full OSM relation type=multipolygon support for buildings, water, and landuse
- Realistic Hanoi height estimation from OSM height/levels or footprint area
- Building names & richer categories (hospital, religious, government, etc.)
- Real road width from OSM width/lanes tags
- Landuse polygons (parks, grass, sports pitches, parking, plazas, cemeteries)
  and surface railway tracks (Ga Hanoi / Train Street)
- Optional satellite-AI footprint merge (--ms-buildings) with spatial dedup
  against OSM buildings, water bodies, and roads.

Usage:
  py -3.14 scripts/osm-xml-to-map.py <input.osm> \
      --out public/maps/hoang-cau.json \
      --bbox 21.009,105.811,21.024,105.826 \
      --name "Ho Hoang Cau, Hanoi" \
      [--ms-buildings path/to/ms-hanoi-buildings.geojsonl]
"""
import argparse
import hashlib
import json
import math
import os
import re
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict

# --- default bbox: ~1.5 x 1.5 km around Ho Hoang Cau ----------------------
S, W, N, E = 21.009, 105.811, 21.024, 105.826
LAT0 = (S + N) / 2.0
LON0 = (W + E) / 2.0


def to_meters(lat, lon):
    x = (lon - LON0) * 111320.0 * math.cos(math.radians(LAT0))
    y = (LAT0 - lat) * 110540.0  # y = south is positive (iso-friendly)
    return x, y


# --- geometry helpers -----------------------------------------------------
def douglas_peucker(pts, tol):
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True

    def rec(a, b):
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        seg_len2 = dx * dx + dy * dy
        worst, worst_i = 0.0, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            if seg_len2 == 0:
                d = math.hypot(px - ax, py - ay)
            else:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / seg_len2))
                d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
            if d > worst:
                worst, worst_i = d, i
        if worst > tol and worst_i > 0:
            keep[worst_i] = True
            rec(a, worst_i)
            rec(worst_i, b)

    rec(0, len(pts) - 1)
    return [p for p, k in zip(pts, keep) if k]


def polygon_area(pts):
    a = 0.0
    n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2.0


def poly_bbox(pts):
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def poly_centroid(pts):
    n = len(pts) - 1 if len(pts) > 1 and pts[0] == pts[-1] else len(pts)
    if n <= 0:
        return 0.0, 0.0
    return sum(p[0] for p in pts[:n]) / n, sum(p[1] for p in pts[:n]) / n


def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def dist_point_to_seg(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    l2 = dx * dx + dy * dy
    if l2 == 0.0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / l2))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def segs_intersect(ax, ay, bx, by, cx, cy, dx, dy):
    def orient(px, py, qx, qy, rx, ry):
        return (qx - px) * (ry - py) - (qy - py) * (rx - px)
    o1 = orient(ax, ay, bx, by, cx, cy)
    o2 = orient(ax, ay, bx, by, dx, dy)
    o3 = orient(cx, cy, dx, dy, ax, ay)
    o4 = orient(cx, cy, dx, dy, bx, by)
    return (o1 * o2 < 0.0) and (o3 * o4 < 0.0)


def polys_overlap(poly_a, bb_a, poly_b, bb_b, pad=0.6):
    """Exact polygon-polygon overlap / near-touch test (with clearance pad)."""
    if (bb_a[2] + pad < bb_b[0] or bb_a[0] - pad > bb_b[2] or
            bb_a[3] + pad < bb_b[1] or bb_a[1] - pad > bb_b[3]):
        return False
    na = len(poly_a) - 1 if len(poly_a) > 1 and poly_a[0] == poly_a[-1] else len(poly_a)
    nb = len(poly_b) - 1 if len(poly_b) > 1 and poly_b[0] == poly_b[-1] else len(poly_b)
    for i in range(na):
        if point_in_poly(poly_a[i][0], poly_a[i][1], poly_b):
            return True
    for j in range(nb):
        if point_in_poly(poly_b[j][0], poly_b[j][1], poly_a):
            return True
    for i in range(na):
        ax, ay = poly_a[i]
        bx, by = poly_a[(i + 1) % na]
        for j in range(nb):
            cx, cy = poly_b[j]
            dx, dy = poly_b[(j + 1) % nb]
            if segs_intersect(ax, ay, bx, by, cx, cy, dx, dy):
                return True
            if pad > 0.0 and dist_point_to_seg(ax, ay, cx, cy, dx, dy) < pad:
                return True
    return False


def round_pt(p):
    return [round(p[0], 1), round(p[1], 1)]


def det_unit(cx, cy):
    """Deterministic pseudo-random float in [0, 1) from world coords."""
    h = hashlib.md5(f"{round(cx, 1)}:{round(cy, 1)}".encode()).digest()
    return int.from_bytes(h[:4], "little") / 4294967296.0


# --- building classification & realistic Hanoi heights --------------------
def building_category(tags):
    b = tags.get("building", "yes")
    am = tags.get("amenity", "")
    if b in ("hospital", "clinic") or am in ("hospital", "clinic"):
        return "hospital"
    if b in ("church", "temple", "pagoda", "religious", "cathedral", "chapel") or am == "place_of_worship":
        return "religious"
    if b in ("government", "civic", "public") or am in ("townhall", "police", "courthouse", "embassy", "fire_station"):
        return "government"
    if b in ("school", "university", "college", "kindergarten") or am in ("school", "university", "college", "kindergarten"):
        return "school"
    if b in ("apartments", "hotel", "dormitory"):
        return "apartments"
    if b in ("commercial", "retail", "office", "supermarket", "kiosk") or "shop" in tags:
        return "commercial"
    if b in ("industrial", "warehouse", "factory", "garage", "garages", "shed"):
        return "industrial"
    return "house"


def parse_float_prefix(val):
    if not val:
        return None
    m = re.search(r"[-+]?\d+(?:\.\d+)?", str(val).replace(",", "."))
    if not m:
        return None
    try:
        return float(m.group(0))
    except ValueError:
        return None


def estimate_height(tags, area, cx, cy, cat):
    h = parse_float_prefix(tags.get("height"))
    if h is not None and 2.0 <= h <= 200.0:
        return round(h, 1)
    lv = parse_float_prefix(tags.get("building:levels"))
    if lv is not None and 1.0 <= lv <= 100.0:
        return round(lv * 3.2, 1)

    u = det_unit(cx, cy)
    if cat == "apartments":
        base = 11.0 if area >= 350 else 9.0
        return round(base + u * 3.0, 1)
    if cat == "hospital":
        base = 10.5 if area >= 400 else 8.5
        return round(base + u * 2.5, 1)
    if cat in ("school", "government"):
        base = 8.0 if area >= 250 else 6.8
        return round(base + u * 2.0, 1)
    if cat == "religious":
        return round(6.5 + u * 2.0, 1)
    if cat == "commercial":
        base = 7.5 if area >= 250 else 6.0
        return round(base + u * 2.2, 1)
    if cat == "industrial":
        return round(5.5 + u * 2.0, 1)

    # Zomboid-readable Hanoi residential scale (clean 1.5 - 3 story variety)
    if area < 22.0:
        return round(3.2 + u * 1.0, 1)
    if area < 90.0:
        return round(4.5 + u * 2.3, 1)
    if area < 240.0:
        return round(6.0 + u * 2.5, 1)
    return round(8.5 + u * 3.0, 1)


ROAD_WIDTH = {
    "motorway": 16.0, "trunk": 14.0, "primary": 13.0, "secondary": 10.0,
    "tertiary": 8.0, "residential": 6.0, "unclassified": 5.5, "living_street": 4.2,
    "service": 3.5, "pedestrian": 4.5, "footway": 2.0, "path": 1.8, "steps": 2.0,
    "cycleway": 2.2, "primary_link": 8.0, "secondary_link": 7.0, "tertiary_link": 6.0,
}


def estimate_road_width(tags, hw):
    w = parse_float_prefix(tags.get("width"))
    if w is not None and 1.5 <= w <= 28.0:
        return round(w, 1)
    lanes = parse_float_prefix(tags.get("lanes"))
    if lanes is not None and 1.0 <= lanes <= 8.0:
        return round(max(3.5, min(22.0, lanes * 3.2)), 1)
    return ROAD_WIDTH.get(hw, 5.0)


def landuse_kind(tags):
    le = tags.get("leisure", "")
    lu = tags.get("landuse", "")
    am = tags.get("amenity", "")
    pl = tags.get("place", "")
    if le in ("park", "garden", "nature_reserve") or lu in ("recreation_ground", "village_green"):
        return "park"
    if le in ("pitch", "stadium", "playground", "sports_centre", "track"):
        return "pitch"
    if lu in ("grass", "meadow", "forest") or tags.get("natural") in ("grassland", "wood", "scrub"):
        return "grass"
    if am == "parking":
        return "parking"
    if lu == "cemetery" or am == "grave_yard":
        return "cemetery"
    if lu in ("construction", "brownfield"):
        return "construction"
    if pl == "square":
        return "plaza"
    return None


def stitch_rings(outer_ways):
    """Stitch a list of node-id lists into one or more closed rings."""
    rings = []
    remaining = [list(w) for w in outer_ways if len(w) >= 2]
    while remaining:
        ring = remaining.pop(0)
        changed = True
        while changed and ring[0] != ring[-1]:
            changed = False
            for i, nids in enumerate(remaining):
                if nids[0] == ring[-1]:
                    ring.extend(nids[1:])
                    remaining.pop(i)
                    changed = True
                    break
                elif nids[-1] == ring[-1]:
                    ring.extend(reversed(nids[:-1]))
                    remaining.pop(i)
                    changed = True
                    break
                elif nids[-1] == ring[0]:
                    ring = nids[:-1] + ring
                    remaining.pop(i)
                    changed = True
                    break
                elif nids[0] == ring[0]:
                    ring = list(reversed(nids[1:])) + ring
                    remaining.pop(i)
                    changed = True
                    break
        if len(ring) >= 4 and ring[0] == ring[-1]:
            rings.append(ring)
    return rings


def way_tags(way_el):
    return {t.get("k"): t.get("v") for t in way_el.iter("tag")}


def main():
    global S, W, N, E, LAT0, LON0
    ap = argparse.ArgumentParser()
    ap.add_argument("input", help="OSM API map export (.osm XML)")
    ap.add_argument("--out", default="public/maps/hoang-cau.json")
    ap.add_argument("--bbox", default=None,
                    help="south,west,north,east (default: Ho Hoang Cau)")
    ap.add_argument("--name", default="Ho Hoang Cau, Hanoi")
    ap.add_argument("--ms-buildings", default=None,
                    help="Optional Microsoft Global ML Building Footprints .geojsonl")
    args = ap.parse_args()
    if args.bbox:
        S, W, N, E = [float(v) for v in args.bbox.split(",")]
        LAT0 = (S + N) / 2.0
        LON0 = (W + E) / 2.0

    # Playable clip box in meters (exact bbox + 30m margin so buildings don't sprawl)
    x_min_box, y_max_box = to_meters(S, W)
    x_max_box, y_min_box = to_meters(N, E)
    CLIP_MARGIN = 30.0
    C_MIN_X, C_MAX_X = x_min_box - CLIP_MARGIN, x_max_box + CLIP_MARGIN
    C_MIN_Y, C_MAX_Y = y_min_box - CLIP_MARGIN, y_max_box + CLIP_MARGIN

    root = ET.parse(args.input).getroot()

    # --- nodes: id -> (lat, lon) -------------------------------------------
    nodes = {}
    for n in root.iter("node"):
        nodes[int(n.get("id"))] = (float(n.get("lat")), float(n.get("lon")))

    # --- ways: id -> (tags, [node ids]) ------------------------------------
    ways = {}
    for w in root.iter("way"):
        nid_list = [int(nd.get("ref")) for nd in w.iter("nd")]
        ways[int(w.get("id"))] = (way_tags(w), nid_list)

    def way_points(nid_list):
        pts = []
        for nid in nid_list:
            ll = nodes.get(nid)
            if ll is None:
                continue
            pts.append(to_meters(ll[0], ll[1]))
        return pts

    # Track ways that are outer members of building relations so we don't duplicate
    rel_building_way_ids = set()

    # --- buildings (ways + multipolygon relations) -------------------------
    buildings = []
    osm_mp_count = 0

    def add_osm_building(pts, tags):
        if len(pts) < 4:
            return False
        if pts[0] != pts[-1]:
            pts = pts + [pts[0]]
        area = polygon_area(pts)
        if area < 8.0 or area > 40000.0:
            return False
        cx, cy = poly_centroid(pts)
        if not (C_MIN_X <= cx <= C_MAX_X and C_MIN_Y <= cy <= C_MAX_Y):
            return False
        simp = douglas_peucker(pts, 0.75)
        if len(simp) < 4:
            return False
        cat = building_category(tags)
        b_obj = {
            "poly": [round_pt(p) for p in simp],
            "h": estimate_height(tags, area, cx, cy, cat),
            "cat": cat,
            "type": tags.get("building", "yes"),
        }
        name = tags.get("name", "").strip()
        if name:
            b_obj["name"] = name
        buildings.append(b_obj)
        return True

    # 1) Multipolygon building relations first
    for rel in root.iter("relation"):
        rtags = {t.get("k"): t.get("v") for t in rel.iter("tag")}
        if rtags.get("type") != "multipolygon" or "building" not in rtags:
            continue
        outer_ways = []
        for m in rel.iter("member"):
            if m.get("type") == "way" and m.get("role") == "outer":
                wid = int(m.get("ref"))
                w = ways.get(wid)
                if w:
                    outer_ways.append(w[1])
                    rel_building_way_ids.add(wid)
        for ring in stitch_rings(outer_ways):
            if add_osm_building(way_points(ring), rtags):
                osm_mp_count += 1

    # 2) Regular building ways
    for wid, (tags, nids) in ways.items():
        if "building" not in tags:
            continue
        if wid in rel_building_way_ids:
            continue
        add_osm_building(way_points(nids), tags)

    osm_bld_count = len(buildings)
    print(f"  OSM buildings: {osm_bld_count} (incl. {osm_mp_count} multipolygons)", flush=True)

    # --- roads -------------------------------------------------------------
    roads = []
    for wid, (tags, nids) in ways.items():
        if "highway" not in tags:
            continue
        pts = way_points(nids)
        if len(pts) < 2:
            continue
        pts = douglas_peucker(pts, 0.5)
        if len(pts) < 2:
            continue
        hw = tags.get("highway", "unclassified")
        roads.append({
            "pts": [round_pt(p) for p in pts],
            "w": estimate_road_width(tags, hw),
            "type": hw,
            "name": tags.get("name", ""),
        })
    print(f"  roads: {len(roads)}", flush=True)

    # --- railways (surface rail + elevated metro viaducts like Cat Linh - Ha Dong) ---
    railways = []
    for wid, (tags, nids) in ways.items():
        rw = tags.get("railway", "")
        if rw not in ("rail", "light_rail", "tram", "narrow_gauge", "subway", "monorail"):
            continue
        if tags.get("tunnel") == "yes":
            continue
        layer_val = parse_float_prefix(tags.get("layer"))
        if rw == "subway" and (layer_val is not None and layer_val < 0):
            continue
        pts = way_points(nids)
        if len(pts) < 2:
            continue
        pts = douglas_peucker(pts, 0.8)
        if len(pts) < 2:
            continue
        elevated = (
            tags.get("bridge") in ("yes", "viaduct")
            or (layer_val is not None and layer_val >= 1)
            or rw in ("subway", "monorail")
        )
        r_obj = {"pts": [round_pt(p) for p in pts]}
        if elevated:
            r_obj["elevated"] = True
        name = tags.get("name", "").strip()
        if name:
            r_obj["name"] = name
        railways.append(r_obj)
    print(f"  railways: {len(railways)}", flush=True)

    # --- water -------------------------------------------------------------
    water = []
    for wid, (tags, nids) in ways.items():
        if tags.get("natural") != "water":
            continue
        pts = way_points(nids)
        if len(pts) < 4:
            continue
        if pts[0] != pts[-1]:
            pts.append(pts[0])
        if polygon_area(pts) < 20.0:
            continue
        pts = douglas_peucker(pts, 1.0)
        if len(pts) < 4:
            continue
        water.append({"poly": [round_pt(p) for p in pts],
                      "name": tags.get("name", "")})
    for rel in root.iter("relation"):
        rtags = {t.get("k"): t.get("v") for t in rel.iter("tag")}
        if rtags.get("type") != "multipolygon":
            continue
        if rtags.get("natural") != "water" and rtags.get("water") is None:
            continue
        outer_ways = []
        inner_ways = []
        declared_outer = []
        missing_outer = []
        for m in rel.iter("member"):
            if m.get("type") == "way":
                w = ways.get(int(m.get("ref")))
                if m.get("role") == "outer":
                    declared_outer.append(int(m.get("ref")))
                    if not w:
                        # Member way absent from the input file: the fetch
                        # did not return full relation members (classic OSM
                        # API map call: ways fully outside the bbox are
                        # omitted). stitch_rings below cannot close the ring
                        # and the water body is dropped — warn LOUDLY instead
                        # of silently losing a lake (Ho Linh Quang, Dec 2026).
                        missing_outer.append(int(m.get("ref")))
                        continue
                    outer_ways.append(w[1])
                elif m.get("role") == "inner":
                    if not w:
                        continue
                    inner_ways.append(w[1])
        holes_polys = []
        for iring in stitch_rings(inner_ways):
            ipts = way_points(iring)
            if len(ipts) >= 4 and polygon_area(ipts) >= 15.0:
                ipts = douglas_peucker(ipts, 0.8)
                if len(ipts) >= 4:
                    holes_polys.append([round_pt(p) for p in ipts])
        stitched = stitch_rings(outer_ways)
        if missing_outer or not stitched:
            # LOUD warning: a named water body is being dropped (or kept
            # incomplete). Never silent — a missing lake is a 1:1 map bug.
            print(f"  !!! WATER RELATION NOT CLOSED: rel {rel.get('id')} "
                  f"name='{rtags.get('name', '')}' "
                  f"declared_outer={len(declared_outer)} "
                  f"found_outer={len(outer_ways)} "
                  f"missing_way_ids={missing_outer} "
                  f"stitched_rings={len(stitched)} "
                  f"-> water body DROPPED/INCOMPLETE "
                  f"(fetch with full relation members, e.g. Overpass (._;>;))",
                  flush=True)
        for ring in stitched:
            pts = way_points(ring)
            if len(pts) < 4 or polygon_area(pts) < 20.0:
                continue
            pts = douglas_peucker(pts, 1.0)
            if len(pts) < 4:
                continue
            w_obj = {"poly": [round_pt(p) for p in pts],
                     "name": rtags.get("name", "")}
            if holes_polys:
                w_obj["holes"] = holes_polys
            water.append(w_obj)
    print(f"  water: {len(water)}", flush=True)

    # --- landuse (parks, pitches, grass, parking, plazas, cemeteries) ------
    landuse = []

    def add_landuse(pts, tags):
        kind = landuse_kind(tags)
        if not kind or len(pts) < 4:
            return
        if pts[0] != pts[-1]:
            pts = pts + [pts[0]]
        area = polygon_area(pts)
        if area < 40.0 or area > 400000.0:
            return
        pts = douglas_peucker(pts, 1.0)
        if len(pts) < 4:
            return
        lu_obj = {"poly": [round_pt(p) for p in pts], "kind": kind}
        name = tags.get("name", "").strip()
        if name:
            lu_obj["name"] = name
        landuse.append(lu_obj)

    for wid, (tags, nids) in ways.items():
        if "building" in tags or tags.get("natural") == "water":
            continue
        if landuse_kind(tags):
            add_landuse(way_points(nids), tags)
    for rel in root.iter("relation"):
        rtags = {t.get("k"): t.get("v") for t in rel.iter("tag")}
        if rtags.get("type") != "multipolygon" or "building" in rtags:
            continue
        if not landuse_kind(rtags):
            continue
        outer_ways = []
        for m in rel.iter("member"):
            if m.get("type") == "way" and m.get("role") == "outer":
                w = ways.get(int(m.get("ref")))
                if w:
                    outer_ways.append(w[1])
        for ring in stitch_rings(outer_ways):
            add_landuse(way_points(ring), rtags)
    print(f"  landuse: {len(landuse)}", flush=True)

    # --- merge Microsoft Global ML Building Footprints (satellite AI) ------
    ms_added = 0
    if args.ms_buildings and os.path.isfile(args.ms_buildings):
        CELL = 25.0
        bld_grid = defaultdict(list)
        bld_meta = []

        def register_bld(poly):
            idx = len(bld_meta)
            bb = poly_bbox(poly)
            bld_meta.append((poly, bb))
            for gx in range(int(math.floor((bb[0] - 1.0) / CELL)), int(math.floor((bb[2] + 1.0) / CELL)) + 1):
                for gy in range(int(math.floor((bb[1] - 1.0) / CELL)), int(math.floor((bb[3] + 1.0) / CELL)) + 1):
                    bld_grid[(gx, gy)].append(idx)

        for b in buildings:
            register_bld(b["poly"])

        water_meta = [(w["poly"], poly_bbox(w["poly"])) for w in water]

        road_grid = defaultdict(list)
        for r in roads:
            pts = r["pts"]
            hw_half = max(1.2, r["w"] * 0.5 + 0.4)
            for i in range(len(pts) - 1):
                ax, ay = pts[i]
                bx, by = pts[i + 1]
                rminx, rmaxx = min(ax, bx) - hw_half, max(ax, bx) + hw_half
                rminy, rmaxy = min(ay, by) - hw_half, max(ay, by) + hw_half
                seg = (ax, ay, bx, by, hw_half)
                for gx in range(int(math.floor(rminx / CELL)), int(math.floor(rmaxx / CELL)) + 1):
                    for gy in range(int(math.floor(rminy / CELL)), int(math.floor(rmaxy / CELL)) + 1):
                        road_grid[(gx, gy)].append(seg)

        with open(args.ms_buildings, "r", encoding="utf-8") as f:
            for line in f:
                if not line.strip():
                    continue
                feat = json.loads(line)
                coords = feat.get("geometry", {}).get("coordinates", [])
                if not coords or not coords[0]:
                    continue
                ring_ll = coords[0]
                lon0, lat0 = ring_ll[0][0], ring_ll[0][1]
                if not (S <= lat0 <= N and W <= lon0 <= E):
                    continue
                pts = [to_meters(lat, lon) for lon, lat in ring_ll]
                if len(pts) < 4:
                    continue
                if pts[0] != pts[-1]:
                    pts.append(pts[0])
                area = polygon_area(pts)
                if area < 16.0 or area > 8000.0:
                    continue
                cx, cy = poly_centroid(pts)
                if not (C_MIN_X <= cx <= C_MAX_X and C_MIN_Y <= cy <= C_MAX_Y):
                    continue

                simp = douglas_peucker(pts, 0.75)
                if len(simp) < 4:
                    continue
                rpoly = [round_pt(p) for p in simp]
                mbb = poly_bbox(rpoly)

                # Skip if centroid or any vertex inside water
                in_water = False
                for wpoly, wbb in water_meta:
                    if mbb[2] >= wbb[0] and mbb[0] <= wbb[2] and mbb[3] >= wbb[1] and mbb[1] <= wbb[3]:
                        if point_in_poly(cx, cy, wpoly) or any(point_in_poly(vx, vy, wpoly) for vx, vy in rpoly[:-1]):
                            in_water = True
                            break
                if in_water:
                    continue

                # Skip if centroid or any vertex sits on a road/alley
                on_road = False
                check_pts = [(cx, cy)] + rpoly[:-1]
                road_cands = set()
                for gx in range(int(math.floor(mbb[0] / CELL)), int(math.floor(mbb[2] / CELL)) + 1):
                    for gy in range(int(math.floor(mbb[1] / CELL)), int(math.floor(mbb[3] / CELL)) + 1):
                        for seg in road_grid.get((gx, gy), ()):
                            road_cands.add(seg)
                for ax, ay, bx, by, hw_half in road_cands:
                    if any(dist_point_to_seg(px, py, ax, ay, bx, by) < hw_half for px, py in check_pts):
                        on_road = True
                        break
                if on_road:
                    continue

                # Strict exact polygon overlap + 0.6m clearance check against ALL OSM & accepted MS buildings
                cand_ids = set()
                for gx in range(int(math.floor((mbb[0] - 1.0) / CELL)), int(math.floor((mbb[2] + 1.0) / CELL)) + 1):
                    for gy in range(int(math.floor((mbb[1] - 1.0) / CELL)), int(math.floor((mbb[3] + 1.0) / CELL)) + 1):
                        for idx in bld_grid.get((gx, gy), ()):
                            cand_ids.add(idx)

                overlaps = False
                for idx in cand_ids:
                    opoly, obb = bld_meta[idx]
                    if polys_overlap(rpoly, mbb, opoly, obb, pad=0.6):
                        overlaps = True
                        break
                if overlaps:
                    continue

                cat = "apartments" if area >= 450.0 else "house"
                buildings.append({
                    "poly": rpoly,
                    "h": estimate_height({}, area, cx, cy, cat),
                    "cat": cat,
                    "type": "ms_footprint",
                    "src": "ms",
                })
                register_bld(rpoly)
                ms_added += 1
        print(f"  MS AI buildings added: +{ms_added} (total: {len(buildings)})", flush=True)

    # --- POIs --------------------------------------------------------------
    pois = []
    for n in root.iter("node"):
        tags = {t.get("k"): t.get("v") for t in n.iter("tag")}
        kind = tags.get("amenity") or tags.get("shop")
        if not kind:
            continue
        x, y = to_meters(float(n.get("lat")), float(n.get("lon")))
        pois.append({"x": round(x, 1), "y": round(y, 1),
                     "kind": kind, "name": tags.get("name", "")})
    for wid, (tags, nids) in ways.items():
        kind = tags.get("amenity") or tags.get("shop")
        if not kind:
            continue
        pts = way_points(nids)
        if not pts:
            continue
        cx = sum(p[0] for p in pts) / len(pts)
        cy = sum(p[1] for p in pts) / len(pts)
        pois.append({"x": round(cx, 1), "y": round(cy, 1),
                     "kind": kind, "name": tags.get("name", "")})
    print(f"  pois: {len(pois)}", flush=True)

    out = {
        "meta": {
            "name": args.name,
            "bbox": {"south": S, "west": W, "north": N, "east": E},
            "centre": {"lat": LAT0, "lon": LON0},
            "scale": "1 unit = 1 meter",
            "counts": {
                "buildings": len(buildings),
                "osmBuildings": osm_bld_count,
                "msBuildings": ms_added,
                "roads": len(roads),
                "water": len(water),
                "pois": len(pois),
                "landuse": len(landuse),
                "railways": len(railways),
            },
        },
        "buildings": buildings,
        "roads": roads,
        "water": water,
        "pois": pois,
        "landuse": landuse,
        "railways": railways,
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    size_kb = os.path.getsize(args.out) / 1024
    print(f"WROTE {args.out} ({size_kb:.0f} KB): "
          f"{len(buildings)} buildings ({osm_bld_count} OSM + {ms_added} MS AI), "
          f"{len(roads)} roads, {len(water)} water, {len(landuse)} landuse, "
          f"{len(railways)} railways, {len(pois)} pois", flush=True)


if __name__ == "__main__":
    sys.exit(main())
