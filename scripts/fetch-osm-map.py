#!/usr/bin/env python3
"""Fetch OpenStreetMap data around Ho Hoang Cau (Hanoi) and convert it to a
compact game map JSON (1 game unit = 1 meter, origin = bbox centre).

Usage:
  python3 scripts/fetch-osm-map.py [--out public/maps/hoang-cau.json]

Notes:
- Uses Overpass API via urllib (plain curl is blocked by the VM proxy, 406).
- Overpass is flaky (502 / disconnects): each query retries with backoff.
- POIs are best-effort: if the POI query fails after retries, the map is
  written without POIs.
- Raw OSM responses are saved under ~/workspace/osm-hoang-cau-raw/ (NOT in repo).
"""
import argparse
import json
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

# --- bbox: ~1.5 x 1.5 km around Ho Hoang Cau ------------------------------
S, W, N, E = 21.009, 105.811, 21.024, 105.826
LAT0 = (S + N) / 2.0
LON0 = (W + E) / 2.0
OVERPASS = "https://overpass-api.de/api/interpreter"
RAW_DIR = os.path.expanduser("~/workspace/osm-hoang-cau-raw")

# --- projection: lat/lon -> meters relative to bbox centre -----------------
def to_meters(lat, lon):
    x = (lon - LON0) * 111320.0 * math.cos(math.radians(LAT0))
    y = (LAT0 - lat) * 110540.0  # y = south is positive (iso-friendly)
    return x, y

# --- Overpass -------------------------------------------------------------
def overpass(query, tries=8):
    data = urllib.parse.urlencode({"data": query}).encode()
    req = urllib.request.Request(
        OVERPASS, data=data,
        headers={"User-Agent": "MuseGame/1.0 (map prototype)",
                 "Content-Type": "application/x-www-form-urlencoded"})
    last = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.load(r)
        except Exception as ex:  # noqa: BLE001 - retry on any transient failure
            last = ex
            print(f"  overpass try {i + 1}/{tries} failed: {type(ex).__name__}: {ex}",
                  flush=True)
            time.sleep(15 * (i + 1))
    raise RuntimeError(f"overpass failed after {tries} tries: {last}")

def overpass_tiled(query_fn, label, n_tiles=3):
    """Run a query over an n_tiles x n_tiles grid of the bbox and dedupe by OSM id.

    A single `out geom` query for the whole bbox is too heavy for the
    Overpass server (repeated 502s); tiles keep each response small.
    Roads use a finer grid (6x6): the 4x4 tiles still died mid-response
    (IncompleteRead at 49-73 KB) — the server drops slow/large road queries.
    Each tile's raw response is saved as soon as it succeeds, so re-running
    the script resumes instead of refetching (the server drops connections
    often, so expect several runs to collect all tiles).
    """
    lat_step, lon_step = (N - S) / n_tiles, (E - W) / n_tiles
    tiles = []
    for i in range(n_tiles):
        for j in range(n_tiles):
            tiles.append((S + i * lat_step, W + j * lon_step,
                          S + (i + 1) * lat_step, W + (j + 1) * lon_step))
    seen, out = set(), []
    for i, (s, w, n, e) in enumerate(tiles):
        raw_path = os.path.join(RAW_DIR, f"{label}-tile{i}.json")
        if os.path.exists(raw_path):
            try:
                d = json.load(open(raw_path))
                print(f"  {label} tile {i + 1}/{len(tiles)}: cached", flush=True)
            except Exception:
                print(f"  {label} tile {i + 1}/{len(tiles)}: cached file corrupt, refetching",
                      flush=True)
                d = overpass(query_fn(s, w, n, e))
                json.dump(d, open(raw_path, "w"))
        else:
            print(f"  {label} tile {i + 1}/{len(tiles)}: fetching ...", flush=True)
            d = overpass(query_fn(s, w, n, e))
            json.dump(d, open(raw_path, "w"))
        for el in d.get("elements", []):
            key = (el.get("type"), el.get("id"))
            if key not in seen:
                seen.add(key)
                out.append(el)
    return out

# --- geometry helpers ------------------------------------------------------
def douglas_peucker(pts, tol):
    """Simplify a polyline/polygon (list of (x, y)). tol in meters."""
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

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="public/maps/hoang-cau.json")
    args = ap.parse_args()
    os.makedirs(RAW_DIR, exist_ok=True)
    bbox = f"({S},{W},{N},{E})"

    # --- buildings ---------------------------------------------------------
    print("fetching buildings ...", flush=True)
    raw_b = overpass_tiled(
        lambda s, w, n, e: f'[out:json][timeout:100];(way["building"]({s},{w},{n},{e}););out geom;',
        "buildings")
    json.dump({"elements": raw_b}, open(os.path.join(RAW_DIR, "buildings.json"), "w"))
    print(f"  raw buildings: {len(raw_b)}", flush=True)

    buildings = []
    for el in raw_b:
        geom = el.get("geometry") or []
        if len(geom) < 4:
            continue
        pts = [to_meters(g["lat"], g["lon"]) for g in geom]
        if pts[0] != pts[-1]:
            pts.append(pts[0])
        if polygon_area(pts) < 6.0:  # skip tiny sheds
            continue
        pts = douglas_peucker(pts, 1.5)
        if len(pts) < 4:
            continue
        tags = el.get("tags", {})
        buildings.append({
            "poly": [round_pt(p) for p in pts],
            "h": estimate_height(tags),
            "cat": building_category(tags),
            "type": tags.get("building", "yes"),
        })
    print(f"  kept buildings: {len(buildings)}", flush=True)

    # --- roads ---------------------------------------------------------------
    # Two passes: the street network (major roads) is essential and small
    # enough to fetch reliably; the minor ways (service/footway/...) are
    # ~70% of all road ways and their large responses keep getting cut off
    # mid-stream (IncompleteRead), so they are best-effort.
    print("fetching roads (major) ...", flush=True)
    raw_r = overpass_tiled(
        lambda s, w, n, e: (
            f'[out:json][timeout:100];(way["highway"~'
            f'"^(motorway|trunk|primary|secondary|tertiary|residential|'
            f'unclassified|living_street|primary_link|secondary_link|'
            f'tertiary_link)$"]({s},{w},{n},{e}););out geom;'),
        "roads-major", n_tiles=3)
    print("fetching roads (minor, best effort) ...", flush=True)
    try:
        raw_minor = overpass_tiled(
            lambda s, w, n, e: (
                f'[out:json][timeout:100];(way["highway"~'
                f'"^(service|footway|path|cycleway|steps|pedestrian)$"]'
                f'({s},{w},{n},{e}););out geom;'),
            "roads-minor", n_tiles=6)
        seen_ids = {(el.get("type"), el.get("id")) for el in raw_r}
        raw_r += [el for el in raw_minor
                  if (el.get("type"), el.get("id")) not in seen_ids]
    except Exception as ex:  # noqa: BLE001 - minor roads are optional
        print(f"  minor roads fetch failed (tolerated): {ex}", flush=True)
    json.dump({"elements": raw_r}, open(os.path.join(RAW_DIR, "roads.json"), "w"))
    print(f"  raw roads: {len(raw_r)}", flush=True)

    roads = []
    for el in raw_r:
        geom = el.get("geometry") or []
        if len(geom) < 2:
            continue
        pts = [to_meters(g["lat"], g["lon"]) for g in geom]
        pts = douglas_peucker(pts, 2.0)
        if len(pts) < 2:
            continue
        tags = el.get("tags", {})
        hw = tags.get("highway", "unclassified")
        roads.append({
            "pts": [round_pt(p) for p in pts],
            "w": ROAD_WIDTH.get(hw, 5),
            "type": hw,
            "name": tags.get("name", ""),
        })
    print(f"  kept roads: {len(roads)}", flush=True)

    # --- water ---------------------------------------------------------------
    print("fetching water ...", flush=True)
    raw_w = overpass_tiled(
        lambda s, w, n, e: f'[out:json][timeout:100];(way["natural"="water"]({s},{w},{n},{e});'
        f'relation["natural"="water"]({s},{w},{n},{e}););out geom;',
        "water")
    json.dump({"elements": raw_w}, open(os.path.join(RAW_DIR, "water.json"), "w"))
    print(f"  raw water: {len(raw_w)}", flush=True)

    water = []
    for el in raw_w:
        geom = el.get("geometry") or []
        if len(geom) < 4:
            continue
        pts = [to_meters(g["lat"], g["lon"]) for g in geom]
        if pts[0] != pts[-1]:
            pts.append(pts[0])
        if polygon_area(pts) < 20.0:
            continue
        pts = douglas_peucker(pts, 2.0)
        if len(pts) < 4:
            continue
        tags = el.get("tags", {})
        water.append({
            "poly": [round_pt(p) for p in pts],
            "name": tags.get("name", ""),
        })
    print(f"  kept water: {len(water)}", flush=True)

    # --- POIs (best effort) ---------------------------------------------------
    pois = []
    try:
        print("fetching POIs ...", flush=True)
        raw_p = overpass_tiled(
            lambda s, w, n, e: f'[out:json][timeout:100];(node["amenity"]({s},{w},{n},{e});'
            f'node["shop"]({s},{w},{n},{e});way["amenity"]({s},{w},{n},{e});'
            f'way["shop"]({s},{w},{n},{e}););out center;',
            "pois")
        json.dump({"elements": raw_p}, open(os.path.join(RAW_DIR, "pois.json"), "w"))
        for el in raw_p:
            tags = el.get("tags", {})
            kind = tags.get("amenity") or tags.get("shop") or "poi"
            c = el.get("center") or el
            if "lat" not in c or "lon" not in c:
                continue
            x, y = to_meters(c["lat"], c["lon"])
            pois.append({
                "x": round(x), "y": round(y),
                "kind": kind, "name": tags.get("name", ""),
            })
        print(f"  kept POIs: {len(pois)}", flush=True)
    except Exception as ex:  # noqa: BLE001 - POIs are optional
        print(f"  POI fetch failed (tolerated): {ex}", flush=True)

    out = {
        "meta": {
            "name": "Ho Hoang Cau, Hanoi",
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
