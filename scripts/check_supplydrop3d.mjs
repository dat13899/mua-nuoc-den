// Đợt 5 loop5-supplydrop — Thả hàng tiếp tế bằng trực thăng (3D).
// Ý tưởng mới: trực thăng (đợt 2 radio: bay 30s, ồn 130m, lịch hash
// theo ngày) có ~50% thả 1 thùng tiếp tế xuống điểm trống trong quận;
// radio cảnh báo trước 1 ngày, thùng hiện dấu vàng trên map [M] +
// cột khói, mở [E] loot 1 lần, ồn kéo zombie tới điểm thả, lưu
// per-zone qua teleport/đổi quận, đã mở thì hết không hồi.
// Runtime test qua esbuild bundle (pattern check_radio3d.mjs) +
// static wiring asserts trên main3d.ts / index.html / save.
// Số liệu đối chiếu: trực thăng ngày >= 2, 14:00, 35%/ngày; thả hàng
// 50% trong số đó; huyết thanh đúng 5%/thùng; tầm [E] 4,5m; ồn rơi
// 90m; tối đa 3 thùng chưa mở/quận; cột khói cao 18m.
// Fail-on-old: FAILS on master b9c6aed (no supplydrop3d.ts).
// Run: node scripts/check_supplydrop3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-supplydrop3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-supplydrop3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.supplyDropWillHappen !== 'function' || !m.SUPPLYDROP3D || typeof m.rollSupplyDropLoot !== 'function') {
  console.log('FAIL: supplyDropWillHappen/SUPPLYDROP3D/rollSupplyDropLoot missing from src/renderer3d/supplydrop3d.ts (supply drop not implemented)');
  process.exit(1);
}
const {
  SUPPLYDROP3D, SUPPLYDROP_ITEMS, cratesForZone, dropAreaName,
  mergeSupplyDropSave, nearestUnopenedCrate, newSupplyDropCrate,
  openSupplyDrop, pickSupplyDropSpot, isValidDropSpot,
  unopenedCountForZone, supplyDropWillHappen, rollSupplyDropLoot,
  trySupplyCrateInteract3D,
  RADIO3D, buildBroadcastText, freshRadio3d, heliWillFly,
  pickBroadcastKind, projectDots, projectZombieDots,
} = m;

// --- helpers ---------------------------------------------------------------
const mulberry = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
// Mock map: 1 đường ngang y=0 từ x=-300..300 + 1 nhà + 1 hồ (để test
// điểm trống: không trong nhà/nước).
const mockWorld = {
  roads: [{ pts: [[-300, 0], [-100, 0], [100, 0], [300, 0]] }],
  isWater: (x, z) => x > 200 && x < 260 && Math.abs(z) < 20,
  isInsideBuilding: (x, z) => x > -50 && x < -20 && Math.abs(z) < 15,
};
const baseCtx = (over = {}) => ({
  hasRadio: true, batteryCount: 5, day: 3, hour: 6, raining: false,
  rainToday: false, rainTomorrow: false, herd: null, zombiesNear100: 2,
  supplyDropArea: 'Hoàng Cầu – Đống Đa', ...over,
});

// --- 1) hằng số -------------------------------------------------------------
assert(SUPPLYDROP3D.dropChance === 0.5, `dropChance must be 0.5 (got ${SUPPLYDROP3D.dropChance})`);
assert(SUPPLYDROP3D.serumChance === 0.05, `serumChance must be 0.05 (got ${SUPPLYDROP3D.serumChance})`);
assert(SUPPLYDROP3D.interactReach === 4.5, 'crate [E] reach must be 4.5m (same as indoor containers)');
assert(SUPPLYDROP3D.dropNoiseRadius === 90, 'drop noise must pull zombies in 90m');
assert(SUPPLYDROP3D.maxUnopenedPerZone === 3, 'at most 3 unopened crates per zone');
assert(SUPPLYDROP3D.smokeHeight === 18, 'smoke column must be 18m tall (visible from afar)');
assert(RADIO3D.supplyDropChance === 0.5, 'RADIO3D.supplyDropChance must mirror 0.5');
assert(SUPPLYDROP_ITEMS.knox_serum && SUPPLYDROP_ITEMS.knox_serum.kind === 'med', 'SUPPLYDROP_ITEMS must define knox_serum (kind med, merged like RADIO_ITEMS)');
assert(SUPPLYDROP_ITEMS.knox_serum.id === 'knox_serum', 'serum item id must be knox_serum');

// --- 2) lịch thả hash ổn định cùng ngày --------------------------------------
assert(supplyDropWillHappen(5) === supplyDropWillHappen(5), 'supplyDropWillHappen must be deterministic per day');
assert(!supplyDropWillHappen(1), 'no supply drop on day 1 (no heli before day 2)');
{
  // Thả hàng là tập con của ngày có trực thăng.
  let bad = 0;
  for (let d = 2; d <= 120; d++) if (supplyDropWillHappen(d) && !heliWillFly(d)) bad++;
  assert(bad === 0, 'a drop day must always be a heli day');
  const drops = Array.from({ length: 119 }, (_, i) => supplyDropWillHappen(i + 2));
  const n = drops.filter(Boolean).length;
  // Kỳ vọng 35% * 50% = 17,5% ngày có thả (~21/119); biên rộng.
  assert(n >= 10 && n <= 32, `drop rate over days 2-120 should be ~17.5% (got ${n}/119)`);
}

// --- 3) radio cảnh báo trước 1 ngày ------------------------------------------
{
  // Tìm 1 ngày có thả hàng để test cảnh báo hôm trước.
  let dropDay = -1;
  for (let d = 3; d <= 60; d++) if (supplyDropWillHappen(d)) { dropDay = d; break; }
  assert(dropDay > 0, 'need at least one drop day in 3..60 to test the warning');
  if (dropDay > 0) {
    const s = freshRadio3d();
    assert(pickBroadcastKind(s, dropDay - 1, 1) === 'supplydrop', 'day before a drop, the broadcast must be supplydrop (not plain heli)');
    const text = buildBroadcastText('supplydrop', baseCtx({ day: dropDay - 1 }), dropDay - 1, 6);
    assert(text.includes('Hoàng Cầu'), 'supplydrop broadcast must name the area');
    assert(text.includes('14:00') && /NGÀY MAI/.test(text), 'supplydrop broadcast must say tomorrow 14:00');
    assert(/thả/i.test(text) && /zombie/i.test(text), 'supplydrop broadcast must mention the drop and the zombie pull');
  }
  // Ngày mai chỉ có trực thăng (không thả) thì vẫn là tin heli cũ.
  let heliOnlyDay = -1;
  for (let d = 3; d <= 60; d++) if (heliWillFly(d) && !supplyDropWillHappen(d)) { heliOnlyDay = d; break; }
  if (heliOnlyDay > 0) {
    const s = freshRadio3d();
    assert(pickBroadcastKind(s, heliOnlyDay - 1, 1) === 'heli', 'day before a heli-only day, the broadcast must stay heli');
  }
}

// --- 4) điểm rơi ở đất trống --------------------------------------------------
{
  assert(isValidDropSpot(mockWorld, 0, 0), 'road point must be a valid drop spot');
  assert(!isValidDropSpot(mockWorld, -35, 0), 'point inside a building must NOT be a valid drop spot');
  assert(!isValidDropSpot(mockWorld, 230, 0), 'point on water must NOT be a valid drop spot');
  const rnd = mulberry(1234);
  let bad = 0, got = 0;
  for (let i = 0; i < 200; i++) {
    const spot = pickSupplyDropSpot(rnd, mockWorld, 0, 0);
    if (!spot) continue;
    got++;
    const d = Math.hypot(spot.x, spot.z);
    if (!isValidDropSpot(mockWorld, spot.x, spot.z) || d > 250) bad++;
  }
  assert(got >= 190, `spot picking must succeed on an open road map (got ${got}/200)`);
  assert(bad === 0, 'every picked spot must be open ground (not in a building/water) within 250m of the player');
  // Map toàn nước/nhà -> không thả (null), không rơi thùng vào nhà.
  const noSpot = pickSupplyDropSpot(mulberry(7), {
    roads: [{ pts: [[0, 0], [10, 0]] }],
    isWater: () => true, isInsideBuilding: () => false,
  }, 0, 0);
  assert(noSpot === null, 'all-water map must yield no drop spot (drop skipped, never inside water)');
  const noRoads = pickSupplyDropSpot(mulberry(7), { roads: [], isWater: () => false, isInsideBuilding: () => false }, 0, 0);
  assert(noRoads === null, 'map with no roads must yield no drop spot');
}

// --- 5) nội dung thùng: đồ hiếm + huyết thanh ≤ 5% (Monte Carlo) -------------
{
  const VALID_IDS = new Set(['ammo9', 'shells', 'canned_food', 'water_bottle', 'antibiotic', 'painkillers', 'battery', 'bandage', 'flashlight', 'coffee', 'knox_serum', 'alcohol']); // UI đợt 6: + bông cồn
  const rnd = mulberry(99);
  const N = 20000;
  let serum = 0, bad = 0, empty = 0;
  for (let i = 0; i < N; i++) {
    const loot = rollSupplyDropLoot(rnd);
    const byId = Object.fromEntries(loot.map((s) => [s.id, s.qty]));
    if (loot.length === 0) empty++;
    for (const s of loot) if (!VALID_IDS.has(s.id) || s.qty <= 0) bad++;
    if ((byId.ammo9 ?? 0) < 10) bad++;
    if ((byId.canned_food ?? 0) < 1) bad++;
    if ((byId.antibiotic ?? 0) < 1) bad++;
    if ((byId.battery ?? 0) < 1) bad++;
    if (byId.knox_serum) serum++;
  }
  assert(empty === 0, 'a supply crate must never be empty');
  assert(bad === 0, 'every crate must hold >=10 ammo9, >=1 canned food, >=1 antibiotic, >=1 battery, only valid 3D item ids');
  const rate = serum / N;
  assert(rate >= 0.03 && rate <= 0.07, `serum rate must be ~5% (got ${(rate * 100).toFixed(2)}% over ${N} crates)`);
  // 1 thùng mẫu phải có đủ 4 nhóm hiếm (đạn/thuốc/đồ hộp/pin).
  const sample = rollSupplyDropLoot(mulberry(5));
  const ids = sample.map((s) => s.id);
  assert(ids.includes('ammo9') && ids.includes('antibiotic') && ids.includes('canned_food') && ids.includes('battery'), 'sample crate must contain ammo + medicine + canned food + battery');
}

// --- 6) mở 1 lần hết, không hồi ----------------------------------------------
{
  const c = newSupplyDropCrate(1, 10, 20, 'hoang-cau', 5, 'Đường Hoàng Cầu, Hoàng Cầu – Đống Đa', mulberry(42));
  assert(c.zone === 'hoang-cau' && c.day === 5 && !c.opened && c.loot.length > 0, 'new crate must be unopened with loot');
  const first = openSupplyDrop(c);
  assert(first.length > 0 && c.opened && c.loot.length === 0, 'first open must return the loot and empty the crate');
  const second = openSupplyDrop(c);
  assert(second.length === 0 && c.opened, 'second open must return nothing (no respawn)');
  assert(dropAreaName('Đường Hoàng Cầu', 'Hoàng Cầu – Đống Đa') === 'Đường Hoàng Cầu, Hoàng Cầu – Đống Đa', 'area name must be "street, zone"');
  assert(dropAreaName('', 'Hoàng Cầu – Đống Đa') === 'Hoàng Cầu – Đống Đa', 'area name without a street must fall back to the zone name');
}

// --- 7) save/load giữ crate per-zone ------------------------------------------
{
  const store = [
    newSupplyDropCrate(1, 10, 20, 'hoang-cau', 5, 'A, Hoàng Cầu', mulberry(1)),
    newSupplyDropCrate(2, -30, 40, 'pho-co', 6, 'B, Phố Cổ', mulberry(2)),
  ];
  openSupplyDrop(store[0]); // thùng Hoàng Cầu đã mở
  assert(cratesForZone(store, 'hoang-cau').length === 0, 'opened crate must not count as available in its zone');
  assert(cratesForZone(store, 'pho-co').length === 1, 'unopened crate in another zone must survive');
  assert(unopenedCountForZone(store, 'pho-co') === 1, 'unopened count must be per-zone');
  assert(nearestUnopenedCrate(store, 'pho-co', -30, 40) === store[1], 'nearest unopened crate must find the crate in reach');
  assert(nearestUnopenedCrate(store, 'hoang-cau', 10, 20) === null, 'no unopened crate must be found where the only crate is opened');
  // Merge save: thùng đã mở KHÔNG hồi lại; save cũ (không field) giữ nguyên.
  const merged = mergeSupplyDropSave([], [
    { id: 1, x: 10, z: 20, zone: 'hoang-cau', day: 5, area: 'A', loot: [], opened: true },
    { id: 2, x: -30, z: 40, zone: 'pho-co', day: 6, area: 'B', loot: [{ id: 'ammo9', qty: 10 }], opened: false },
  ], 'hoang-cau');
  assert(merged.length === 2, 'merge must restore both crates from save');
  assert(merged[0].opened && merged[0].loot.length === 0, 'merged opened crate must stay opened with empty loot (never resurrects)');
  assert(!merged[1].opened && merged[1].loot[0].id === 'ammo9', 'merged unopened crate must keep its loot');
  assert(openSupplyDrop(merged[1]).length === 1, 'merged unopened crate must still open once');
  const kept = mergeSupplyDropSave(merged, undefined, 'hoang-cau');
  assert(kept === merged, 'old save without supplyDrops must leave the store untouched (no crates)');
  const dupe = mergeSupplyDropSave(merged, [{ id: 9, x: 10.2, z: 20.1, zone: 'hoang-cau', day: 5, area: 'A', loot: [], opened: false }], 'hoang-cau');
  assert(dupe.length === 2, 're-merging the same spot must not duplicate a crate (or resurrect it as unopened)');
}

// --- 8) dấu map vàng dùng chung hệ chấm đỏ ------------------------------------
{
  const W = 800, H = 600;
  const camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 1600);
  camera.position.set(0, 390, 0.01);
  camera.lookAt(0, 1.5, 0);
  camera.updateMatrixWorld();
  const r = projectDots([{ x: 0, z: 0, alive: true }], 1, camera, W, H);
  assert(r[0].visible && Math.abs(r[0].sx - 400) < 30 && Math.abs(r[0].sy - 300) < 30, 'crate dot at map centre must project visible near screen centre');
  const far = projectDots([{ x: 1500, z: 0, alive: true }], 1, camera, W, H);
  assert(!far[0].visible, 'crate dot far outside the frustum must be invisible');
  const closed = projectDots([{ x: 0, z: 0, alive: false }], 1, camera, W, H);
  assert(!closed[0].visible, 'opened crate (alive=false) must have no map dot');
  // projectZombieDots vẫn là cùng 1 hàm (delegate) — không phá chấm đỏ cũ.
  const zr = projectZombieDots([{ x: 0, z: 0, alive: true }], 1, camera, W, H);
  assert(zr[0].visible, 'projectZombieDots must still work through the shared projector');
}

// --- 9) wiring tĩnh: main3d / index.html / save -------------------------------
{
  const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const auto = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: autotestSupplyDrop sống ở đây
  const world = readFileSync('src/renderer3d/world3d.ts', 'utf8');
  const radio = readFileSync('src/renderer3d/radio3d.ts', 'utf8');
  const html = readFileSync('index.html', 'utf8');
  const supplydrop3d = readFileSync('src/renderer3d/supplydrop3d.ts', 'utf8');
  // S7: the 14:00 drop lives in world3d.ts (registerHelicopterHourly).
  assert(world.includes('supplyDropWillHappen(day)') && world.includes('dropSupplyCrate()'), 'heli 14:00 trigger must call dropSupplyCrate when the day has a drop');
  assert(supplydrop3d.includes('supplyDrops: ctx.supplyDrops!.crates()') && supplydrop3d.includes('mergeSupplyDropSave([], data.supplyDrops'), 'saveGame must serialise the supplyDrops field and loadZone must merge it (old saves load with none)');
  assert(main.includes('refreshSupplyDropVisuals()'), 'loadZone / new game must rebuild crate visuals (smoke column) per zone');
  assert(main.includes("Object.assign(ITEMS, SUPPLYDROP_ITEMS)"), 'knox_serum item must be merged into ITEMS like RADIO_ITEMS');
  assert(main.includes("if (id === 'knox_serum')") && main.includes('cureKnoxWithSerum(med3d)'), 'using knox_serum must cure Knox (and count 1/3 serum)');
  // [E] đúng thứ tự: tủ (4) -> thùng (4b) -> cửa (5).
  // S4: order lives in the registry priorities (40/45/50) — prompt
  // and handler read the same table, so they cannot diverge.
  // S6a: container lives in loot3d.ts, door in build3d.ts — merge
  // all tables like check_prompt3d.mjs does.
  // S6c2: supply-crate lives in supplydrop3d.ts — merge it too.
  const loot3d = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
  const build3d = readFileSync('src/renderer3d/build3d.ts', 'utf8');
  const regPairs = [
    ...main.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...loot3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...build3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...supplydrop3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ].map((m) => [m[1], Number(m[2])]).sort((a, b) => a[1] - b[1]);
  const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
  assert(pri('container') === 40 && pri('supply-crate') === 45 && pri('door') === 50, '[E] order must be container (40) -> supply crate (45) -> door (50)');
  assert(main.includes("openLootModal(`supplydrop:${c.id}`"), '[E] on a crate must open the loot modal with the crate loot (1-time, like a container)');
  // Prompt dùng chung 1 resolve: text thùng nằm trong entry
  // supply-crate (priority 45), giữa container (40) và door (50).
  // S6a: container/door entries moved out of main3d — order is by
  // registry priority now, not by text position in main3d.
  assert(pri('container') < pri('supply-crate') && pri('supply-crate') < pri('door'), 'registry order must be container -> crate -> door');
  assert(supplydrop3d.includes('Mở thùng tiếp tế trực thăng'), 'prompt must offer [E] to open the supply crate');
  assert(main.includes('SUPPLYDROP3D.dropNoiseRadius') && main.includes('combat.alert(spot.x, spot.z'), 'dropping a crate must alert zombies to the drop point');
  assert(main.includes('crate-dots') && main.includes('crateDotEls') && main.includes('projectDots(crateSources'), 'map [M] must render yellow crate dots via the shared projector');
  // Test supplydrop lia camera map tới thùng trước khi đọc dấu
  // vàng (map mặc định lấy tâm hồ quận, thùng rơi tới 250m nên có
  // thể ngoài khung — không lia thì test flake theo điểm rơi).
  assert(auto.includes('cam.targetX = crate.x') && auto.includes('cam.targetZ = crate.z'), 'autotestSupplyDrop must pan the map camera to the crate before reading the yellow dot');
  // S6c2: trySupplyCrateInteract3D with a mock host (node, no browser).
  {
    const mkCtx = (host) => ({
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false, countItem: () => 0, supplyCrate: host,
    });
    const crate = { id: 3, x: 1, z: 0, area: 'Hoàng Cầu', loot: [{ id: 'ammo9', qty: 15 }] };
    const opened = [];
    const ctx1 = mkCtx({
      nearestCrate: () => crate,
      openCrate: (c) => { opened.push(c.id); },
      blocked: () => false,
    });
    assert(trySupplyCrateInteract3D(ctx1) === true && opened.join() === '3',
      'S6c2: trySupplyCrateInteract3D opens the loot modal for the nearest unopened crate');
    const ctx2 = mkCtx({
      nearestCrate: () => null,
      openCrate: (c) => { opened.push(c.id); },
      blocked: () => false,
    });
    assert(trySupplyCrateInteract3D(ctx2) === false && opened.length === 1,
      'S6c2: no unopened crate nearby -> false');
    // No host on the ctx (entry not wired): false. There is no
    // blocked() gate here by design — the old inline act had none
    // either; nearestSupplyDrop() returns null with no map, and
    // tryInteractE itself gates on !currentMap before resolve.
    const ctx3 = mkCtx(undefined);
    assert(trySupplyCrateInteract3D(ctx3) === false && opened.length === 1,
      'S6c2: no supplyCrate host on the ctx -> false');
  }
  // S7: the tickRadio ctx (incl. supplyDropArea) is built in radio3d.ts
  // (registerRadioHourly); the zone name comes from the radio host
  // in main3d (ZONES lookup there, not inline).
  assert(radio.includes('supplyDropArea: h.zoneName()') && main.includes("zoneName: () => ZONES[SLUG_TO_ZONE[state.zoneSlug]"),
    'radio tick must pass the zone name so the broadcast can name the drop area');
  assert(count(main, 'refreshSupplyDropVisuals()') >= 3, 'crate visuals must refresh on drop, loadZone and new game');
  assert(html.includes('id="crate-dots"') && html.includes('.crate-dot'), 'index.html must have the #crate-dots layer and .crate-dot (yellow) style');
  assert(html.includes('#f7d117'), 'crate dot colour must be yellow #f7d117 (not zombie red)');
}

console.log(`\nsupplydrop3d: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
