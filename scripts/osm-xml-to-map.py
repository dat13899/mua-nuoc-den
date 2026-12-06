#!/usr/bin/env python3
"""Convert an OSM API map export (.osm XML) for Ho Hoang Cau into the compact
game map JSON (1 game unit = 1 meter, origin = bbox centre).

Usage:
  python3 scripts/osm-xml-to-map.py <input.osm> [--out public/maps/hoang-cau.json]

Why this instead of Overpass: the Overpass API is heavily loaded right now
(each query waits ~30s+ in the queue and large responses get cut off
mid-stream / IncompleteRead). The OSM API map call
  https://api.openstreetmap.org/api/0.6/map?bbox=105.811,21.009,105.826,21.024
returns the WHOLE bbox (1972 buildings, 1394 roads, water, POIs) as one
5.5 MB XML file in ~5s. The raw XML is saved under
~/workspace/osm-hoang-cau-raw/osm-api-map.xml (NOT in the repo).

Conversion mirrors scripts/fetch-osm-map.py (same projection, height
estimation, simplification) so the output schema is identical.
"""
import argparse
import json
import math
import os
import sys
import xml.etree.ElementTree as ET

# --- bbox: ~1.5 x 1.5 km around Ho Hoang Cau ------------------------------
S, W, N, E = 21.009, 105.811, 21.024, 105.826
LAT0 = (S + N) / 2.0
LON0 = (W + E) / 2.0

# --- projection: lat/lon -> meters relative to bbox centre -----------------
def to_meters(lat, lon):
    x = (lon - LON0) * 111320.0 * math.cos(math.radians(LAT0))
    y = (LAT0 - lat) * 110540.0  # y = south is positive (iso-friendly)
    return x, y

# --- geometry helpers (same as fetch-osm-map.py) ---------------------------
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
    for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]):
        a += x1 * y2 - x2 * y1
    return abs(a) / 2.0

def round_pt(p):
    return [round(p[0]), round(p[1])]

# --- height estimation ------------------------------------------------------
def estimate_height(tags):
    try:
        if "height" in tags:
            h = float(str(tags["height"]).replace("m", "").strip())
            if 2 <= h <= 200:
                return round(h, 1)
    except ValueError:
        pass
    try:
        if "building:levels" in tags:
            lv = float(tags["building:levels"])
            if 1 <= lv <= 100:
                return round(lv * 3.0, 1)
    except ValueError:
        pass
    b = tags.get("building", "yes")
    return {
        "apartments": 15.0, "hotel": 15.0, "office": 12.0,
        "commercial": 9.0, "school": 9.0, "university": 12.0,
        "college": 9.0, "kindergarten": 6.0, "hospital": 12.0,
        "government": 9.0, "retail": 6.0, "house": 6.0,
        "residential": 6.0, "industrial": 9.0, "warehouse": 8.0,
    }.get(b, 5.0)

def building_category(tags):
    b = tags.get("building", "yes")
    if b in ("apartments", "hotel"):
        return "apartments"
    if b in ("commercial", "retail", "office"):
        return "commercial"
    if b in ("school", "university", "college", "kindergarten"):
        return "school"
    if b in ("industrial", "warehouse"):
        return "industrial"
    if b in ("house", "residential"):
        return "house"
    return "house"

ROAD_WIDTH = {  # meters, by highway type
    "motorway": 14, "trunk": 12, "primary": 12, "secondary": 9,
    "tertiary": 8, "residential": 6, "unclassified": 6, "living_street": 5,
    "service": 4, "pedestrian": 5, "footway": 2, "path": 2, "steps": 2,
    "cycleway": 2, "primary_link": 8, "secondary_link": 7, "tertiary_link": 6,
}

def way_tags(way_el):
    return {t.get("k"): t.get("v") for t in way_el.iter("tag")}

def main():
    global S, W, N, E, LAT0, LON0
    ap = argparse.ArgumentParser()
    ap.add_argument("input", help="OSM API map export (.osm XML)")
    ap.add_argument("--out", default="public/maps/hoang-cau.json")
    # GD35: other Hanoi zones reuse this converter with their own bbox/name.
    ap.add_argument("--bbox", default=None,
                    help="south,west,north,east (default: Ho Hoang Cau)")
    ap.add_argument("--name", default="Ho Hoang Cau, Hanoi")
    args = ap.parse_args()
    if args.bbox:
        S, W, N, E = [float(v) for v in args.bbox.split(",")]
        LAT0 = (S + N) / 2.0
        LON0 = (W + E) / 2.0

    root = ET.parse(args.input).getroot()

    # --- nodes: id -> (lat, lon) -------------------------------------------
    nodes = {}
    for n in root.iter("node"):
        nodes[int(n.get("id"))] = (float(n.get("lat")), float(n.get("lon")))

    # --- ways: id -> (tags, [node ids]) -------------------------------------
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

    # --- buildings -----------------------------------------------------------
    buildings = []
    for wid, (tags, nids) in ways.items():
        if "building" not in tags:
            continue
        pts = way_points(nids)
        if len(pts) < 4:
            continue
        if pts[0] != pts[-1]:
            pts.append(pts[0])
        if polygon_area(pts) < 6.0:
            continue
        pts = douglas_peucker(pts, 1.5)
        if len(pts) < 4:
            continue
        buildings.append({
            "poly": [round_pt(p) for p in pts],
            "h": estimate_height(tags),
            "cat": building_category(tags),
            "type": tags.get("building", "yes"),
        })
    print(f"  buildings: {len(buildings)}", flush=True)

    # --- roads -----------------------------------------------------------------
    roads = []
    for wid, (tags, nids) in ways.items():
        if "highway" not in tags:
            continue
        pts = way_points(nids)
        if len(pts) < 2:
            continue
        pts = douglas_peucker(pts, 2.0)
        if len(pts) < 2:
            continue
        hw = tags.get("highway", "unclassified")
        roads.append({
            "pts": [round_pt(p) for p in pts],
            "w": ROAD_WIDTH.get(hw, 5),
            "type": hw,
            "name": tags.get("name", ""),
        })
    print(f"  roads: {len(roads)}", flush=True)

    # --- water ---------------------------------------------------------------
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
        pts = douglas_peucker(pts, 2.0)
        if len(pts) < 4:
            continue
        water.append({"poly": [round_pt(p) for p in pts],
                      "name": tags.get("name", "")})
    # multipolygon relations (lakes are often relations, not ways)
    for rel in root.iter("relation"):
        rtags = {t.get("k"): t.get("v") for t in rel.iter("tag")}
        if rtags.get("type") != "multipolygon":
            continue
        if rtags.get("natural") != "water" and rtags.get("water") is None:
            continue
        outer = []
        for m in rel.iter("member"):
            if m.get("type") == "way" and m.get("role") == "outer":
                w = ways.get(int(m.get("ref")))
                if w:
                    outer.append(w[1])
        if not outer:
            continue
        # stitch outer ways into one ring (by matching endpoints)
        ring = list(outer[0])
        used = {0}
        while len(used) < len(outer):
            progressed = False
            for i, nids in enumerate(outer):
                if i in used:
                    continue
                if nids[0] == ring[-1]:
                    ring += nids[1:]
                    used.add(i)
                    progressed = True
                elif nids[-1] == ring[-1]:
                    ring += list(reversed(nids))[1:]
                    used.add(i)
                    progressed = True
                elif nids[-1] == ring[0]:
                    ring = nids[:-1] + ring
                    used.add(i)
                    progressed = True
                elif nids[0] == ring[0]:
                    ring = list(reversed(nids))[:-1] + ring
                    used.add(i)
                    progressed = True
            if not progressed:
                break
        if ring[0] != ring[-1]:
            continue  # outer ring did not close; skip (covered by ways if any)
        pts = way_points(ring)
        if len(pts) < 4 or polygon_area(pts) < 20.0:
            continue
        pts = douglas_peucker(pts, 2.0)
        if len(pts) < 4:
            continue
        water.append({"poly": [round_pt(p) for p in pts],
                      "name": rtags.get("name", "")})
    print(f"  water: {len(water)}", flush=True)

    # --- POIs ------------------------------------------------------------------
    pois = []
    for n in root.iter("node"):
        tags = {t.get("k"): t.get("v") for t in n.iter("tag")}
        kind = tags.get("amenity") or tags.get("shop")
        if not kind:
            continue
        x, y = to_meters(float(n.get("lat")), float(n.get("lon")))
        pois.append({"x": round(x), "y": round(y),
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
        pois.append({"x": round(cx), "y": round(cy),
                     "kind": kind, "name": tags.get("name", "")})
    print(f"  pois: {len(pois)}", flush=True)

    out = {
        "meta": {
            "name": args.name,
            "bbox": {"south": S, "west": W, "north": N, "east": E},
            "centre": {"lat": LAT0, "lon": LON0},
            "scale": "1 unit = 1 meter",
            "counts": {"buildings": len(buildings), "roads": len(roads),
                       "water": len(water), "pois": len(pois)},
        },
        "buildings": buildings,
        "roads": roads,
        "water": water,
        "pois": pois,
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    size_kb = os.path.getsize(args.out) / 1024
    print(f"WROTE {args.out} ({size_kb:.0f} KB): "
          f"{len(buildings)} buildings, {len(roads)} roads, "
          f"{len(water)} water, {len(pois)} pois", flush=True)

if __name__ == "__main__":
    sys.exit(main())
