// GĐ66 clothing self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the clothing audit (5 garments,
// warmth + graded water resistance), effective water resistance
// (torn layers leak), Inventory totals, graded wetting in the rain,
// the heat penalty for warmth in hot weather, the Health-panel
// totals line, and the save round-trip (worn outer layer already
// serialized — no new save field).
// Run: node scripts/check_clothing.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'clothing-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

const {
  ITEM_DEFS, makeItem, Inventory, effectiveWarmth, effectiveWaterResist,
  tickWetness, bodyTempTarget, bodyStatus,
  HEAT_FREE_WARMTH, HEAT_PER_WARMTH, heatPenaltyC, clothingLine,
  serializeInventory, deserializeInventory,
} = M;

const mapScene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const weatherSrc = readFileSync('src/weather.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- audit: the 5 garments and their stats -----------------------------------
check('audit: 5 garments — tshirt 0.5 / jacket 2 / sweater 3 / raincoat 1 / ao_mua 0.2 warmth',
  ITEM_DEFS.tshirt?.warmth === 0.5 &&
  ITEM_DEFS.jacket?.warmth === 2 &&
  ITEM_DEFS.sweater?.warmth === 3 &&
  ITEM_DEFS.raincoat?.warmth === 1 &&
  ITEM_DEFS.ao_mua?.warmth === 0.2, '');
check('audit: water resistance is graded — raincoat 100, ao_mua 80, jacket/sweater/tshirt 0',
  ITEM_DEFS.raincoat?.waterproof === 100 &&
  ITEM_DEFS.ao_mua?.waterproof === 80 &&
  (ITEM_DEFS.jacket?.waterproof ?? 0) === 0 &&
  (ITEM_DEFS.sweater?.waterproof ?? 0) === 0 &&
  (ITEM_DEFS.tshirt?.waterproof ?? 0) === 0, '');
check('audit: only one outer layer is worn at a time (no extra slots — layering is out of scope)',
  (() => {
    const inv = new Inventory();
    inv.add(makeItem('jacket'));
    inv.add(makeItem('sweater'));
    const j = inv.items[0];
    const s = inv.items[1];
    inv.equipOuter(j);
    inv.equipOuter(s);
    return inv.wornOuter === s && inv.warmth() === 3.5;
  })(), '');

// --- effective water resistance (torn layers leak) ---------------------------
check('effectiveWaterResist: raincoat 100 @ full condition, 50 @ 50% condition; ao_mua 80 / 40',
  approx(effectiveWaterResist(ITEM_DEFS.raincoat, makeItem('raincoat')), 100) &&
  approx(effectiveWaterResist(ITEM_DEFS.raincoat, { ...makeItem('raincoat'), condition: 50 }), 50) &&
  approx(effectiveWaterResist(ITEM_DEFS.ao_mua, makeItem('ao_mua')), 80) &&
  approx(effectiveWaterResist(ITEM_DEFS.ao_mua, { ...makeItem('ao_mua'), condition: 50 }), 40), '');
check('effectiveWaterResist: jacket/tshirt 0; lining adds warmth only, not water resistance',
  effectiveWaterResist(ITEM_DEFS.jacket, makeItem('jacket')) === 0 &&
  approx(effectiveWaterResist(ITEM_DEFS.sweater, { ...makeItem('sweater'), lined: true }), 0), '');

// --- Inventory totals ----------------------------------------------------------
function wornInv(defId, extra = {}) {
  const inv = new Inventory();
  const inst = { ...makeItem(defId), ...extra };
  inv.add(inst);
  inv.equipOuter(inst);
  return inv;
}
check('Inventory.waterResist(): none 0, raincoat 100, ao_mua 80, jacket 0, torn raincoat 50',
  new Inventory().waterResist() === 0 &&
  wornInv('raincoat').waterResist() === 100 &&
  wornInv('ao_mua').waterResist() === 80 &&
  wornInv('jacket').waterResist() === 0 &&
  approx(wornInv('raincoat', { condition: 50 }).waterResist(), 50), '');
check('Inventory.waterproof() stays boolean (compat): raincoat true, ao_mua/jacket/none false',
  wornInv('raincoat').waterproof() === true &&
  wornInv('ao_mua').waterproof() === false &&
  wornInv('jacket').waterproof() === false &&
  new Inventory().waterproof() === false, '');
check('Inventory.warmth() unchanged: 0.5 bare, jacket 2.5, sweater 3.5, raincoat 1.5, ao_mua 0.7, lined sweater 4.5',
  new Inventory().warmth() === 0.5 &&
  wornInv('jacket').warmth() === 2.5 &&
  wornInv('sweater').warmth() === 3.5 &&
  wornInv('raincoat').warmth() === 1.5 &&
  approx(wornInv('ao_mua').warmth(), 0.7) &&
  approx(wornInv('sweater', { lined: true }).warmth(), 4.5), '');

// --- graded wetting ------------------------------------------------------------
check('tickWetness graded: light rain 10 min — bare +20, ao_mua +4, raincoat 0; heavy — ao_mua +8',
  approx(tickWetness(0, 'rain_light', false, 0, 10), 20) &&
  approx(tickWetness(0, 'rain_light', false, 0.8, 10), 4) &&
  approx(tickWetness(0, 'rain_light', false, 1, 10), 0) &&
  approx(tickWetness(0, 'rain_heavy', false, 0.8, 10), 8) &&
  approx(tickWetness(0, 'rain_heavy', false, 1, 10), 0), '');
check('tickWetness: snow +1/min still slowed by a rain layer (ao_mua +2 in 10 min); drying unchanged',
  approx(tickWetness(0, 'snow', false, 0.8, 10), 2) &&
  approx(tickWetness(50, 'clear', true, 0, 10), 35) &&
  approx(tickWetness(50, 'clear', false, 0, 10), 45), '');

// --- heat penalty ---------------------------------------------------------------
check('heatPenaltyC: free up to 1.5 warmth, then +0.4C per point (0/1/1.5 -> 0, 2.5 -> 0.4, 3.5 -> 0.8, 4.5 -> 1.2)',
  HEAT_FREE_WARMTH === 1.5 && HEAT_PER_WARMTH === 0.4 &&
  heatPenaltyC(0) === 0 && heatPenaltyC(1) === 0 && heatPenaltyC(1.5) === 0 &&
  approx(heatPenaltyC(2.5), 0.4) && approx(heatPenaltyC(3.5), 0.8) &&
  approx(heatPenaltyC(4.5), 1.2), '');
check('bodyTempTarget heat: 35C — bare/tshirt 38.5, jacket 38.9, sweater 39.3, sweater+running 40.3',
  approx(bodyTempTarget(35, 0, 0, false, false, false), 38.5) &&
  approx(bodyTempTarget(35, 0, 1, false, false, false), 38.5) &&
  approx(bodyTempTarget(35, 0, 2.5, false, false, false), 38.9) &&
  approx(bodyTempTarget(35, 0, 3.5, false, false, false), 39.3) &&
  approx(bodyTempTarget(35, 0, 3.5, false, false, true), 40.3), '');
check('bodyTempTarget heat: 32C midday — tshirt 37.6 (fine), jacket 38.0 (Nóng), sweater 38.4 (Nóng)',
  approx(bodyTempTarget(32, 0, 1, false, false, false), 37.6) &&
  approx(bodyTempTarget(32, 0, 2.5, false, false, false), 38.0) &&
  approx(bodyTempTarget(32, 0, 3.5, false, false, false), 38.4) &&
  bodyStatus(bodyTempTarget(32, 0, 1, false, false, false)).level === 0 &&
  bodyStatus(bodyTempTarget(32, 0, 3.5, false, false, false)).level === 1, '');
check('bodyTempTarget cold unchanged: 0C soaked no clothes 23.5C; sweater (+3) at 0C soaked 28C',
  approx(bodyTempTarget(0, 100, 0, false, false, false), 23.5) &&
  approx(bodyTempTarget(0, 100, 3, false, false, false), 28), '');
check('cold end-to-end: sweater at 0C dry holds 34.75C (Lạnh, level 1); tshirt drops to 31C (hypothermia, level 2)',
  approx(bodyTempTarget(0, 0, 3.5, false, false, false), 34.75) &&
  approx(bodyTempTarget(0, 0, 1, false, false, false), 31) &&
  bodyStatus(bodyTempTarget(0, 0, 3.5, false, false, false)).level === 1 &&
  bodyStatus(bodyTempTarget(0, 0, 1, false, false, false)).level === 2, '');

// --- totals line ------------------------------------------------------------------
check('clothingLine: comma decimals — "Giữ ấm: 3,5 — Chống nước: 80%" / "0,5 / 0%" / "1,5 / 100%"',
  clothingLine(3.5, 80) === 'Giữ ấm: 3,5 — Chống nước: 80%' &&
  clothingLine(0.5, 0) === 'Giữ ấm: 0,5 — Chống nước: 0%' &&
  clothingLine(1.5, 100) === 'Giữ ấm: 1,5 — Chống nước: 100%', '');

// --- scene wiring (source checks) -------------------------------------------------
check('MapScene: tickWetness is fed the graded resistance (waterResist() / 100)',
  mapScene.includes('this.inventory.waterResist() / 100'), '');
check('MapScene: Health panel draws the clothing totals line right after the weight line',
  mapScene.includes('clothingLine(this.inventory.warmth(), this.inventory.waterResist())'), '');
check('MapScene: Health layout counts +1 row for the clothing line',
  /healthPanelLayout\(this\.scale\.height, Math\.max\(1, statuses\.length\) \+ 1 \+ 1 \+ \(wLine/.test(mapScene), '');
check('MapScene: the "Đã mặc" notice shows the waterproof % (", chống mưa 80%")',
  mapScene.includes("`, chống mưa ${def.waterproof}%`"), '');
check('weather.ts: heat branch adds the clothing penalty (heatPenaltyC)',
  weatherSrc.includes('heatPenaltyC(warmth)') && weatherSrc.includes("import { heatPenaltyC } from './clothing'"), '');

// --- save round-trip (no new save field — the worn outer was already serialized) ---
check('save: worn raincoat survives serialize/deserialize with warmth + waterResist intact',
  (() => {
    const inv = wornInv('raincoat');
    const data = serializeInventory(inv, null);
    const back = deserializeInventory(data);
    return back.inventory.wornOuter?.defId === 'raincoat' &&
      back.inventory.warmth() === 1.5 &&
      back.inventory.waterResist() === 100;
  })(), '');
check('save: an old save without any clothing field still loads (wornOuter index was already in InventorySave)',
  saveSrc.includes('wornOuter: number') && saveSrc.includes('inv.wornOuter = at(data.wornOuter)'), '');

console.log(fail === 0 ? `\nALL CLOTHING CHECKS PASSED (${total} asserts)` : `\nCLOTHING CHECKS FAILED: ${fail}/${total}`);
process.exit(fail === 0 ? 0 : 1);
