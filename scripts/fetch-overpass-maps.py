#!/usr/bin/env python3
"""Fetch OSM data for all 4 Hanoi game zones from Overpass with FULL relation
members, then convert with scripts/osm-xml-to-map.py (+ MS AI footprints).

Why Overpass instead of the OSM API map call: the API map call only returns
ways with >=1 node inside the bbox, so a multipolygon whose outer way lies
fully outside the bbox (e.g. Ho Linh Quang, Ga Ha Noi — one outer way sits
44-53m west of the bbox edge) comes back with a missing member, stitch_rings
cannot close the ring, and the converter drops the lake SILENTLY. Overpass
with `(._;>;)` recurse returns every member way + node of every matched
relation, so rings close.

Usage:
  python3 scripts/fetch-overpass-maps.py            # fetch all 4 zones
  python3 scripts/fetch-overpass-maps.py --only ga-hanoi
  python3 scripts/fetch-overpass-maps.py --convert  # also run the converter

Raw XML is saved under ~/workspace/osm-overpass-raw/ (NOT in repo) and the
script resumes from cached files, so re-running after a 502 does not refetch.
Converter output goes to public/maps/<zone>.json (repo worktree).
"""
import argparse
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

OVERPASS = "https://overpass-api.de/api/interpreter"
OVERPASS_MIRRORS = [
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
RAW_DIR = os.path.expanduser("~/workspace/osm-overpass-raw")
MS_FILE = os.path.expanduser("~/workspace/ms-buildings-raw/hanoi-ms.geojsonl")

# south,west,north,east + display name (must match the current map metas)
ZONES = {
    "hoang-cau": ((21.009, 105.811, 21.024, 105.826), "Hồ Hoàng Cầu - Đống Đa, Hà Nội"),
    "pho-co": ((21.024, 105.844, 21.039, 105.86), "Phố Cổ - Hồ Gươm, Hà Nội"),
    "ga-hanoi": ((21.014, 105.838, 21.029, 105.854), "Ga Hà Nội - Lê Duẩn, Hà Nội"),
    "bach-mai": ((20.996, 105.834, 21.011, 105.85), "Bệnh viện Bạch Mai, Hà Nội"),
}

# Everything scripts/osm-xml-to-map.py reads, as Overpass selectors.
# The converter resolves geometry through the node table, so the fetch must
# return API-style XML (separate <node>/<way>/<relation> elements) — i.e.
# `out body;` + recurse, NOT `out geom;` (which embeds geometry in ways and
# leaves the node table empty).
SELECTORS = [
    'way["building"]',
    'relation["building"]',
    'way["highway"]',
    'way["railway"]',
    'way["natural"="water"]',
    'relation["natural"="water"]',
    'way["water"]',
    'relation["water"]',
    'way["landuse"]',
    'relation["landuse"]',
    'way["leisure"]',
    'relation["leisure"]',
    'way["natural"~"^(grassland|wood|scrub)$"]',
    'node["amenity"]',
    'way["amenity"]',
    'relation["amenity"]',
    'node["shop"]',
    'way["shop"]',
    'relation["shop"]',
    'way["place"="square"]',
]


def build_query(bbox):
    s, w, n, e = bbox
    bb = f"({s},{w},{n},{e})"
    parts = "\n".join(f"  {sel}{bb};" for sel in SELECTORS)
    return (
        "[out:xml][timeout:180];\n(\n"
        + parts
        + "\n);\n(._;>;);\nout body;"
    )


def overpass(query, tries=8):
    """Fetch from Overpass, validating the payload: mirrors sometimes answer
    HTTP 200 with an HTML error page (e.g. kumi's osm3s backend down), which
    must NOT be saved as if it were data."""
    data = urllib.parse.urlencode({"data": query}).encode()
    endpoints = [OVERPASS] + OVERPASS_MIRRORS
    last = None
    for i in range(tries):
        url = endpoints[i % len(endpoints)]
        req = urllib.request.Request(
            url, data=data,
            headers={"User-Agent": "MuseGame/1.0 (map regen)",
                     "Content-Type": "application/x-www-form-urlencoded"})
        try:
            with urllib.request.urlopen(req, timeout=240) as r:
                payload = r.read()
            if b"<osm " not in payload[:2000] or b"Error" in payload[:2000]:
                raise RuntimeError(
                    f"invalid payload from {url} "
                    f"({len(payload)} bytes, no <osm root or error page)")
            return payload
        except Exception as ex:  # noqa: BLE001 - retry on any transient failure
            last = ex
            print(f"  overpass try {i + 1}/{tries} ({url}) failed: "
                  f"{type(ex).__name__}: {ex}", flush=True)
            time.sleep(20 * (i + 1))
    raise RuntimeError(f"overpass failed after {tries} tries: {last}")


def fetch_zone(zone, bbox):
    os.makedirs(RAW_DIR, exist_ok=True)
    raw_path = os.path.join(RAW_DIR, f"{zone}.osm")
    if os.path.exists(raw_path) and os.path.getsize(raw_path) > 1000:
        with open(raw_path, "rb") as f:
            head = f.read(2000)
        if b"<osm " in head:
            print(f"[{zone}] using cached {raw_path}", flush=True)
            return raw_path
        print(f"[{zone}] cached file invalid, refetching", flush=True)
    print(f"[{zone}] fetching Overpass ...", flush=True)
    xml = overpass(build_query(bbox))
    with open(raw_path, "wb") as f:
        f.write(xml)
    print(f"[{zone}] saved {raw_path} ({len(xml) / 1024:.0f} KB)", flush=True)
    return raw_path


def convert_zone(zone, bbox, name, raw_path):
    out = os.path.join("public", "maps", f"{zone}.json")
    cmd = [
        sys.executable, "scripts/osm-xml-to-map.py", raw_path,
        "--out", out,
        "--bbox", ",".join(str(v) for v in bbox),
        "--name", name,
    ]
    if os.path.isfile(MS_FILE):
        cmd += ["--ms-buildings", MS_FILE]
    else:
        print(f"[{zone}] WARNING: MS file missing ({MS_FILE}), converting OSM only",
              flush=True)
    print(f"[{zone}] converting -> {out}", flush=True)
    subprocess.run(cmd, check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default=None, choices=list(ZONES))
    ap.add_argument("--convert", action="store_true",
                    help="also run the converter into public/maps/")
    ap.add_argument("--no-convert", dest="convert", action="store_false")
    ap.set_defaults(convert=False)
    args = ap.parse_args()

    zones = [args.only] if args.only else list(ZONES)
    for zone in zones:
        bbox, name = ZONES[zone]
        raw_path = fetch_zone(zone, bbox)
        if args.convert:
            convert_zone(zone, bbox, name, raw_path)
    print("DONE", flush=True)


if __name__ == "__main__":
    sys.exit(main())
