// Map-anchor regression check (node, no browser) — Dec 2026 Overpass regen.
// The 3ac8323 regen (OSM API map call) silently LOST real map features:
// Ho Linh Quang (Ga Ha Noi, 30.260 m2) vanished because one outer way of
// its multipolygon lay 44-53m outside the fetch bbox, so stitch_rings
// could not close the ring and the converter dropped it WITHOUT A WORD;
// Pho Co lost its ferry-terminal POI (2462 -> 2461) and the Red River
// ring (7 -> 6 waters). The Overpass re-fetch with full relation members
// ((._;>;)) restored all of them. These anchors make the NEXT regen fail
// LOUDLY instead of losing a lake silently:
//  - Ho Linh Quang exists by name in Ga Ha Noi with a sane area.
//  - Water counts per zone never drop below the regen values.
//  - The Red River ring (huge area) and the ferry-terminal POI exist.
// A failure here means "decide deliberately" — either restore the feature
// or update the anchor with a comment saying the loss is intentional
// (e.g. OSM deleted it for real). Never silently accept a drop.
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const load = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
const area = (poly) => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
};

const ga = load('ga-hanoi');
const pc = load('pho-co');
const hc = load('hoang-cau');
const bm = load('bach-mai');

// --- Ho Linh Quang (Ga Ha Noi): the lake the API map call lost -----------
const linhQuang = ga.water.filter((w) => w.name === 'Hồ Linh Quang');
check('Ga Ha Noi: Ho Linh Quang exists by name', linhQuang.length === 1, linhQuang.length);
const lqArea = linhQuang.length === 1 ? area(linhQuang[0].poly) : 0;
check('Ga Ha Noi: Ho Linh Quang area is sane (25.000-35.000 m2; regen: 30.406, old file: 30.260)',
  lqArea >= 25000 && lqArea <= 35000, `${lqArea.toFixed(0)} m2`);
check('Ga Ha Noi: water count >= 7 (regen: 7; API-call file had 6)',
  ga.water.length >= 7, ga.water.length);

// --- Pho Co: Red River ring + ferry terminal + counts ----------------------
check('Pho Co: water count >= 7 (regen: 7; API-call file had 6)',
  pc.water.length >= 7, pc.water.length);
const redRiver = pc.water.filter((w) => area(w.poly) > 10000000);
check('Pho Co: Red River ring exists (area > 10.000.000 m2; regen: 34.269.771)',
  redRiver.length === 1, redRiver.length);
const ferry = pc.pois.filter((p) => p.kind === 'ferry_terminal');
check('Pho Co: ferry-terminal POI exists (regen: 1 at ~(-12998, -8660), 15.6km outside the play area)',
  ferry.length === 1, ferry.length);
const ferryPos = ferry.length === 1
  && Math.abs(ferry[0].x + 12998) < 10 && Math.abs(ferry[0].y + 8660) < 10;
check('Pho Co: ferry-terminal POI is at the expected spot (-12998, -8660)',
  ferryPos, ferry.length === 1 ? `(${ferry[0].x}, ${ferry[0].y})` : 'missing');
check('Pho Co: POI count >= 2461 (regen: 2463; API-call file had 2461)',
  pc.pois.length >= 2461, pc.pois.length);

// --- Other zones: counts never drop below the regen values ----------------
check('Hoang Cau: water count >= 6 (regen: 6)', hc.water.length >= 6, hc.water.length);
check('Hoang Cau: POI count >= 275 (regen: 275)', hc.pois.length >= 275, hc.pois.length);
check('Ga Ha Noi: POI count >= 1219 (regen: 1219)', ga.pois.length >= 1219, ga.pois.length);
check('Bach Mai: water count >= 12 (regen: 12)', bm.water.length >= 12, bm.water.length);
check('Bach Mai: POI count >= 633 (regen: 633)', bm.pois.length >= 633, bm.pois.length);

console.log(fail === 0
  ? `\nALL MAP-ANCHOR CHECKS PASSED (${total} asserts)`
  : `\n${fail}/${total} MAP-ANCHOR CHECKS FAILED`);
process.exit(fail === 0 ? 0 : 1);
