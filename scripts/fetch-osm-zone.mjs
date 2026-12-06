// GĐ35 — Fetch ONE Hanoi zone from Overpass API (read-only OSM query endpoint)
// and convert it to game JSON via scripts/osm-xml-to-map.py.
// Polite: single request per invocation, stops immediately on non-200 (no retry loop).
// Usage: node scripts/fetch-osm-zone.mjs <zoneId>
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// bbox = south,west,north,east (≈1.5 km square each, matching Hoàng Cầu)
const ZONES = {
  pho_co: { bbox: '21.0240,105.8440,21.0390,105.8600', name: 'Phố Cổ - Hồ Gươm, Hà Nội', out: 'public/maps/pho-co.json' },
  ga_hanoi: { bbox: '21.0140,105.8380,21.0290,105.8540', name: 'Ga Hà Nội - Lê Duẩn, Hà Nội', out: 'public/maps/ga-hanoi.json' },
  bach_mai: { bbox: '20.9960,105.8340,21.0110,105.8500', name: 'Bệnh viện Bạch Mai, Hà Nội', out: 'public/maps/bach-mai.json' },
};

const id = process.argv[2];
const z = ZONES[id];
if (!z) {
  console.error(`Unknown zone "${id}". Choose one of: ${Object.keys(ZONES).join(', ')}`);
  process.exit(2);
}

const ql = `[out:xml][timeout:45];(way(${z.bbox})["building"];way(${z.bbox})["highway"];way(${z.bbox})["natural"="water"];relation(${z.bbox})["natural"="water"];node(${z.bbox})["amenity"];node(${z.bbox})["shop"];way(${z.bbox})["amenity"];way(${z.bbox})["shop"];);(._;>;);out body;`;

console.log(`Fetching Overpass XML for ${id} (${z.name})...`);
const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  body: 'data=' + encodeURIComponent(ql),
  headers: {
    'Content-Type': 'application/x-www-form-urlencoded',
    'User-Agent': 'game-AI-zomboid-hanoi/1.0 (single-request zone build)',
  },
});
if (!res.ok) {
  const ra = res.headers.get('retry-after');
  console.error(`Overpass returned ${res.status}${ra ? ` — Retry-After ${ra}s` : ''}. Not retrying; try again later.`);
  process.exit(3);
}
const xml = await res.text();
const tmp = join(tmpdir(), `osm-${id}.osm`);
writeFileSync(tmp, xml);
mkdirSync('public/maps', { recursive: true });

// Pick a working Python interpreter
const candidates = [['py', ['-3.14']], ['py', ['-3']], ['python', []]];
let pyCmd = null;
for (const [cmd, pre] of candidates) {
  const probe = spawnSync(cmd, [...pre, '-c', 'import xml.etree.ElementTree, json, argparse'], { stdio: 'ignore' });
  if (probe.status === 0) {
    pyCmd = [cmd, pre];
    break;
  }
}
if (!pyCmd) {
  console.error('No working Python found.');
  process.exit(4);
}
const py = spawnSync(
  pyCmd[0],
  [...pyCmd[1], 'scripts/osm-xml-to-map.py', tmp, '--out', z.out, '--bbox', z.bbox, '--name', z.name],
  { stdio: 'inherit' },
);
process.exit(py.status ?? 1);
