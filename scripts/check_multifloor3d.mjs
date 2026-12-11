// PILLAR A4 — Nhà nhiều tầng 3D (node, no browser): tầng theo
// chiều cao OSM thật (1/2/3 tầng, tối đa 3 — khác 2D tối đa 4),
// cầu thang computeStairwell 2D tái dùng, [E] slot 5c + PgUp/PgDn,
// zombie tầng trệt không cắn được người tầng trên, tủ tầng trên
// +20% đồ hiếm/giáp mỗi tầng (key `:fN`), tầng lưu save (field
// optional `floor`, không bump v5).
//
// Số nhà có cầu thang đếm THẬT từ public/maps/*.json (cửa thật qua
// computeDoor + stairwellFor3D), base 580b6ea:
//   hoang-cau 817 · pho-co 1582 · ga-hanoi 1503 · bach-mai 765
//   = 4667 / 20800 nhà (22,4%) — khớp audit phase 1 (~4.679, 23%;
///  12 nhà ≥7.5m rớt vì < 3x3m / không đặt được cầu thang).
// Fail-on-old: FAILS on master 580b6ea (không có multifloor3d.ts).
// Run: node scripts/check_multifloor3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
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

const out = join(tmpdir(), 'multifloor3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-multifloor3d-entry.ts'],
    bundle: true, format: 'esm', outfile: out, logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (multifloor3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const auto = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: autotestMultifloor sống ở đây
const worldSim = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8'); // S10d: tickDogs sống ở đây
const multifloor = readFileSync('src/renderer3d/multifloor3d.ts', 'utf8');
const interior = readFileSync('src/renderer3d/interior3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 1) hằng số + ngưỡng tầng -------------------------------------------
check('FLOOR_HEIGHT_3D = 3.2 (đúng FLOOR_HEIGHT_M 2D)', M.FLOOR_HEIGHT_3D === 3.2 && M.FLOOR_HEIGHT_M === 3.2, M.FLOOR_HEIGHT_3D);
check('MAX_FLOORS_3D = 3 (khác 2D MAX_FLOORS = 4)', M.MAX_FLOORS_3D === 3 && M.MAX_FLOORS === 4, `${M.MAX_FLOORS_3D}/${M.MAX_FLOORS}`);
check('ngưỡng 7.5m / 12m', M.FLOOR_2_MIN_H_M === 7.5 && M.FLOOR_3_MIN_H_M === 12, `${M.FLOOR_2_MIN_H_M}/${M.FLOOR_3_MIN_H_M}`);
check('bonus +20% / tầng', M.UPPER_FLOOR_BONUS_PER_FLOOR === 0.2, M.UPPER_FLOOR_BONUS_PER_FLOOR);
const b = (h) => ({ h, poly: [[0, 0], [10, 0], [10, 10], [0, 10]] });
check('h 7.4m -> 1 tầng', M.buildingFloorCount3D(b(7.4)) === 1, M.buildingFloorCount3D(b(7.4)));
check('h 7.5m -> 2 tầng', M.buildingFloorCount3D(b(7.5)) === 2, M.buildingFloorCount3D(b(7.5)));
check('h 10m -> 2 tầng 3D (2D floor() cho 3 — bẫy ngưỡng)', M.buildingFloorCount3D(b(10)) === 2 && M.buildingFloorCount(b(10)) === 3, `${M.buildingFloorCount3D(b(10))}/${M.buildingFloorCount(b(10))}`);
check('h 11.9m -> 2 tầng', M.buildingFloorCount3D(b(11.9)) === 2, M.buildingFloorCount3D(b(11.9)));
check('h 12m -> 3 tầng', M.buildingFloorCount3D(b(12)) === 3, M.buildingFloorCount3D(b(12)));
check('h 30m -> vẫn 3 tầng (kẹp trần)', M.buildingFloorCount3D(b(30)) === 3, M.buildingFloorCount3D(b(30)));
check('không có h -> 1 tầng', M.buildingFloorCount3D({ poly: [[0, 0], [10, 0], [10, 10], [0, 10]] }) === 1, '');
check('floorY: tầng 0/1/2 = 0 / 3.2 / 6.4', M.floorY(0) === 0 && M.floorY(1) === 3.2 && Math.abs(M.floorY(2) - 6.4) < 1e-9, `${M.floorY(1)}/${M.floorY(2)}`);
check('clampFloor: kẹp [0, max-1], save hỏng -> 0', M.clampFloor(5, 2) === 1 && M.clampFloor(-1, 3) === 0 && M.clampFloor(NaN, 3) === 0, '');

// --- 2) cầu thang: tái dùng computeStairwell 2D, kẹp tầng 3D ----------
const door = { mid: { x: 5, y: 0 }, ux: 0, uy: -1, nx: 0, ny: 1, edge: [0, 0, 10, 0] };
const s1 = M.stairwellFor3D(b(7.4), 0, door);
check('nhà 1 tầng không có cầu thang', s1 === null, JSON.stringify(s1));
const s2 = M.stairwellFor3D(b(9.6), 1, door);
check('nhà 9.6m có cầu thang, maxFloors = 2 (3D) chứ không phải 3 (2D)', s2 !== null && s2.maxFloors === 2, s2 ? s2.maxFloors : 'null');
check('cầu thang deterministic (gọi 2 lần ra cùng vị trí)', (() => {
  const a = M.stairwellFor3D(b(15), 3, door);
  const c = M.stairwellFor3D(b(15), 3, door);
  return !!a && !!c && a.x === c.x && a.y === c.y;
})(), '');
check('cầu thang tránh cửa trước >= 2.2m', (() => {
  const s = M.stairwellFor3D(b(15), 3, door);
  return !!s && Math.hypot(s.x - door.mid.x, s.y - door.mid.y) >= 2.2;
})(), '');
check('nhà < 3x3m không có cầu thang', M.stairwellFor3D({ h: 15, poly: [[0, 0], [2, 0], [2, 2], [0, 2]] }, 4, door) === null, '');
check('nhà 15m có cầu thang 3 tầng', (() => { const s = M.stairwellFor3D(b(15), 5, door); return !!s && s.maxFloors === 3; })(), '');
check('nearStairwell: trong 2.0m thì gần', (() => {
  const s = M.stairwellFor3D(b(15), 5, door);
  return !!s && M.nearStairwell(s.x + 1, s.y, s) && !M.nearStairwell(s.x + 2.5, s.y, s);
})(), '');
check('canChangeFloor/nextFloorAfterStairs tái dùng từ 2D', M.canChangeFloor(1, 1, 2) === false && M.canChangeFloor(0, 1, 2) === true && M.nextFloorAfterStairs(1, 2) === 0, '');

// --- 3) loot tầng trên: key + bonus ---------------------------------------
check('key tầng trệt giữ nguyên (save cũ đọc được)', M.containerKeyForFloor('hoang-cau', 12, 3, 0) === 'hoang-cau:12:3', M.containerKeyForFloor('hoang-cau', 12, 3, 0));
check('key tầng 1 thêm :f1 (container riêng)', M.containerKeyForFloor('hoang-cau', 12, 3, 1) === 'hoang-cau:12:3:f1', M.containerKeyForFloor('hoang-cau', 12, 3, 1));
check('key tầng 2 thêm :f2', M.containerKeyForFloor('hoang-cau', 12, 3, 2) === 'hoang-cau:12:3:f2', '');
check('floorOfContainerKey đọc lại đúng', M.floorOfContainerKey('hoang-cau:12:3:f2') === 2 && M.floorOfContainerKey('hoang-cau:12:3') === 0, '');
check('tầng trệt không có bonus', M.rollUpperFloorBonus(0, () => 0.01).length === 0, '');
check('tầng 1, rnd luôn trúng -> 1 món, món đầu là leather_vest (bonus-đặc trưng)', (() => {
  const r = M.rollUpperFloorBonus(1, () => 0.01);
  return r.length === 1 && r[0].id === 'leather_vest' && r[0].qty === 1;
})(), JSON.stringify(M.rollUpperFloorBonus(1, () => 0.01)));
check('tầng 1, rnd luôn trượt -> không bonus', M.rollUpperFloorBonus(1, () => 0.99).length === 0, '');
check('tầng 2, rnd luôn trúng -> 2 lần roll (gộp cùng món: qty 2)', (() => {
  const r = M.rollUpperFloorBonus(2, () => 0.01);
  return r.length === 1 && r[0].id === 'leather_vest' && r[0].qty === 2;
})(), JSON.stringify(M.rollUpperFloorBonus(2, () => 0.01)));
check('pool bonus có đủ hiếm/giáp: vest + đạn + thuốc + sách', M.UPPER_FLOOR_BONUS_POOL.map((x) => x.id).join(',') === 'leather_vest,ammo9,antibiotic,skill_book', '');
check('leather_vest KHÔNG có trong bảng roll tủ thường (loot3d.ts)', !readFileSync('src/renderer3d/loot3d.ts', 'utf8').includes('leather_vest'), '');

// --- 4) đếm thật từ map ----------------------------------------------------
const EXPECTED = { 'hoang-cau': 817, 'pho-co': 1582, 'ga-hanoi': 1503, 'bach-mai': 765 };
let totalStair = 0;
let totalB = 0;
for (const [slug, expected] of Object.entries(EXPECTED)) {
  const map = JSON.parse(readFileSync(`public/maps/${slug}.json`, 'utf8'));
  const nearRoad = (x, y) => {
    let best = Infinity;
    for (const r of map.roads) {
      const pts = r.pts;
      for (let j = 0; j < pts.length - 1; j++) {
        const d = M.distToSegment(x, y, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]);
        if (d < best) best = d;
      }
    }
    return best;
  };
  let stair = 0;
  let badMax = 0;
  for (let i = 0; i < map.buildings.length; i++) {
    const bb = map.buildings[i];
    if (M.buildingFloorCount3D(bb) < 2) continue;
    const s = M.stairwellFor3D(bb, i, M.computeDoor(bb, nearRoad));
    if (s) {
      stair++;
      if (s.maxFloors !== M.buildingFloorCount3D(bb)) badMax++;
    }
  }
  totalStair += stair;
  totalB += map.buildings.length;
  check(`số nhà có cầu thang ${slug}: ${expected}`, stair === expected, stair);
  check(`cầu thang ${slug}: maxFloors luôn khớp số tầng 3D`, badMax === 0, badMax);
}
check(`tổng nhà có cầu thang: 4667 / ${totalB} nhà (22,4%)`, totalStair === 4667, totalStair);

// --- 5) wiring tĩnh: main3d.ts --------------------------------------------
check('main3d import multifloor3d', main.includes("from './multifloor3d'") && main.includes('buildingFloorCount3D') && main.includes('stairwellFor3D') && main.includes('rollUpperFloorBonus') && main.includes('containerKeyForFloor'), '');
check('main3d có state tầng playerFloor', main.includes('let playerFloor = 0'), '');
check('S6a: stairs [E] action lives in multifloor3d.ts (tryStairInteract3D), registered at boot in main3d', typeof M.tryStairInteract3D === 'function' && typeof M.registerStairInteracts === 'function' && main.includes('registerStairInteracts();') && main.includes('5c'), '');
check('main3d có PgUp/PgDn đổi tầng', main.includes("e.code === kb().floorUp") && main.includes("e.code === kb().floorDown") && main.includes('tryChangeFloor'), '');
check('main3d: HUD trong nhà hiện tầng (Tầng X/Y)', main.includes('Tầng ${playerFloor + 1}'), '');
check('main3d: zombie chỉ cắn khi cùng tầng (playerFloor === 0)', main.includes('playerFloor === 0'), '');
check('main3d: save có field floor (không bump v5)', main.includes('floor: playerFloor') && main.includes('v: 5'), '');
check('main3d: loadZone restore floor + kẹp theo nhà', main.includes('restore.floor') || main.includes('restoreFloor'), '');
check('main3d: mở tủ dùng key theo tầng', main.includes('containerKeyForFloor(state.zoneSlug'), '');
check('S6a: prompt cầu thang sống trong multifloor3d.ts (slot 5c, sau cửa sổ trước xe)', multifloor.includes("id: 'stairs', priority: 58") && multifloor.includes('Lên tầng') && multifloor.includes('Xuống tầng trệt'), '');
check('worldSim: chó chờ ở chân cầu thang khi người lên tầng (S10d: tickDogs)', worldSim.includes('sim.playerFloor > 0'), '');
check('autotest3d: autotest multifloor đăng ký (S11)', auto.includes('multifloor: () => this.autotestMultifloor()'), '');
check('interior3d: setFloor nâng nội thất theo tầng', interior.includes('setFloor'), '');
check('interior3d: refreshNearbyStairs render cầu thang gần', interior.includes('refreshNearbyStairs'), '');
check('check_all.mjs đăng ký check_multifloor3d.mjs', checkAll.includes('check_multifloor3d.mjs'), '');

// --- 6) S6a: mock-host tests for tryStairInteract3D -------------------------
// Same pattern as S5's mock-host tests in check_forage3d.mjs.
const makeStairWorld = (over = {}) => {
  const state = {
    floor: 0, blocked: false,
    stair: { bIdx: 3, stair: { maxFloors: 3 }, d: 1.0 },
    applied: -1, ...over,
  };
  const host = {
    blocked: () => state.blocked,
    nearestStairwell: () => state.stair,
    applyFloor: (f) => { state.applied = f; },
  };
  const ctx = {
    px: 0, pz: 0, floor: state.floor, day: 1, gameMinutes: 540, nowMs: 100000,
    fishing: null, shiftHeld: false, countItem: () => 0, stairs: host,
  };
  return { state, host, ctx };
};
check('S6a stairs: [E] on floor 0 of 3 -> floor 1', (() => { const w = makeStairWorld(); return M.tryStairInteract3D(w.ctx) === true && w.state.applied === 1; })(), '');
check('S6a stairs: [E] on floor 1 of 3 -> floor 2', (() => { const w = makeStairWorld({ floor: 1 }); return M.tryStairInteract3D(w.ctx) === true && w.state.applied === 2; })(), '');
check('S6a stairs: [E] on top floor (2/3) wraps to ground', (() => { const w = makeStairWorld({ floor: 2 }); return M.tryStairInteract3D(w.ctx) === true && w.state.applied === 0; })(), '');
check('S6a stairs: no stairwell -> false', (() => { const w = makeStairWorld({ stair: null }); return M.tryStairInteract3D(w.ctx) === false && w.state.applied === -1; })(), '');
check('S6a stairs: blocked (driving) -> false', (() => { const w = makeStairWorld({ blocked: true }); return M.tryStairInteract3D(w.ctx) === false; })(), '');
check('S6a stairs: no host -> false', M.tryStairInteract3D({ px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 0, nowMs: 0, fishing: null, shiftHeld: false, countItem: () => 0 }) === false, '');

console.log(`\n${total - fail}/${total} checks passed, ${fail} failed.`);
if (fail > 0) process.exit(1);
