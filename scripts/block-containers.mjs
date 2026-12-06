// One-off probe: exact container counts per building (for GĐ16 block
// loot normalization). Uses the real interior generation:
// generateInterior(building, seed, computeDoor(building, nearestRoadDist))
// with the same seeds MapScene.getInterior uses. Writes JSON to stdout.
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = '/tmp/blocks-probe-bundle.mjs';
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(out);

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

// nearest road distance via the bundled nearestRoadPoint (zombies.ts)
function nearestRoadDist(x, y) {
  const p = M.nearestRoadPoint(map, x, y);
  return Math.hypot(p.x - x, p.y - y);
}

let totalContainers = 0;
const byCat = {};
const rows = [];
for (let bIdx = 0; bIdx < map.buildings.length; bIdx++) {
  const b = map.buildings[bIdx];
  const door = M.computeDoor(b, nearestRoadDist);
  const it = M.generateInterior(b, 1000003 + bIdx * 7919, door);
  const containers = it.furniture.filter((f) => f.container);
  const byType = {};
  for (const f of containers) byType[f.container] = (byType[f.container] ?? 0) + 1;
  totalContainers += containers.length;
  byCat[b.cat] = byCat[b.cat] ?? { buildings: 0, containers: 0 };
  byCat[b.cat].buildings++;
  byCat[b.cat].containers += containers.length;
  rows.push({ bIdx, cat: b.cat, containers: containers.length, byType });
}
console.log(JSON.stringify({ totalContainers, byCat, rows }));
