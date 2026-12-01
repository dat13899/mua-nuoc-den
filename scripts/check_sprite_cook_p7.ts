// Self-check: nuoc dang theo giai doan P7 SpriteCook — 4 bac cung + ao cham hon song.
// - TIDE_STAGES = 4, TIDE_RANGE = 0.31; setTime luong hoa muc nuoc theo bac
//   (khong con waterLine = LOW_WATER + tide * ... lien tuc).
// - Doi bac: renderWater huy rebuild cu, bat dau rebuild moi 40 hang/khung
//   (KHONG rebuild Infinity 1 khung — do duoc 58-292 ms o headless, >> 8 ms).
// - game.ts bao 1 tin chat khi doi bac (len/xuong), khong bao o run moi.
// - Nhom nuoc: waterGroup (0 = mo/song-kenh, 1 = tu/ao-vung) bake 1 lan cung
//   waterElev; stillStageLine cham hon stageLine (delay tang theo bac).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_sprite_cook_p7.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DeltaWorld } from '../src/delta_world.ts';

const root = new URL('..', import.meta.url).pathname;
const deltaSrc = fs.readFileSync(root + 'src/delta_world.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');

// --- P7-1: 4 bac cung ---
assert.ok(deltaSrc.includes('const TIDE_STAGES = 4;'), 'thieu TIDE_STAGES = 4');
assert.ok(deltaSrc.includes('const TIDE_RANGE = 0.31;'), 'thieu TIDE_RANGE = 0.31');

const setTimeStart = deltaSrc.indexOf('setTime(time01: number) {');
assert.ok(setTimeStart >= 0, 'khong tim thay setTime');
const setTimeBody = deltaSrc.slice(setTimeStart, deltaSrc.indexOf('const arc =', setTimeStart));
assert.ok(deltaSrc.includes('const TIDE_STAGE_CUTS = [0.08, 0.4, 0.75];'), 'thieu TIDE_STAGE_CUTS = [0.08, 0.4, 0.75]');
assert.ok(setTimeBody.includes('this.tide < TIDE_STAGE_CUTS[0] ? 0'), 'setTime chua tinh bac theo nguong TIDE_STAGE_CUTS');
assert.ok(setTimeBody.includes('stage / (TIDE_STAGES - 1)'), 'setTime chua tinh muc bac stage/(TIDE_STAGES-1)');
assert.ok(setTimeBody.includes('this.waterLine = this.stageLine;'), 'waterLine phai lay tu stageLine (luong hoa), khong troi lien tuc');
assert.ok(!/this\.waterLine = LOW_WATER \+ this\.tide/.test(setTimeBody), 'setTime con gan waterLine lien tuc theo tide');
assert.ok(setTimeBody.includes('this.stageChanged = true;'), 'setTime chua dat stageChanged khi doi bac');
assert.ok(deltaSrc.includes('tideStage = 0;'), 'thieu field tideStage');
assert.ok(deltaSrc.includes('stageLine: number = LOW_WATER;'), 'thieu field stageLine');
assert.ok(deltaSrc.includes('stageChanged = false;'), 'thieu field stageChanged');

// Doi bac: huy rebuild cu + rebuild 40 hang (khong Infinity).
const rwStart = deltaSrc.indexOf('renderWater(ctx: CanvasRenderingContext2D');
assert.ok(rwStart >= 0, 'khong tim thay renderWater');
const rwHead = deltaSrc.slice(rwStart, rwStart + 2200);
assert.ok(rwHead.includes('this.stageChanged'), 'renderWater chua xu ly stageChanged');
assert.ok(rwHead.includes('this.waterRebuilding = false;'), 'doi bac phai huy rebuild dang do (waterRebuilding = false)');
assert.ok(/stageChanged[\s\S]{0,600}rebuildWater\(40\)/.test(rwHead), 'doi bac phai rebuild 40 hang/khung (mo dan ~0.4 s), khong Infinity');

// game.ts: bao 1 tin khi doi bac.
assert.ok(gameSrc.includes('private prevTideStage = -1;'), 'thieu field prevTideStage o game.ts');
assert.ok(gameSrc.includes('this.prevTideStage = -1; // P7'), 'startNewRun chua reset prevTideStage');
assert.ok(gameSrc.includes("delta.tideStage !== this.prevTideStage"), 'game.ts chua so bac trieu moi khung');
assert.ok(gameSrc.includes("'🌊 Nước đang lên…'"), 'thieu tin chat nuoc len');
assert.ok(gameSrc.includes("'🌊 Nước đang rút…'"), 'thieu tin chat nuoc rut');

// Loi hua thuyen (check_delta_world): lo luc buoi trua, het lo truoc 0.35.
{
  const w = new DeltaWorld(2400, 1800);
  w.setTime(0.25);
  assert.equal(w.tideStage, 0, 'buoi trua phai bac 0 (nuoc rong)');
  assert.ok(Math.abs(w.waterLine - 0.12) < 1e-9, 'bac 0 phai o muc LOW_WATER 0.12');
  w.setTime(0.35);
  assert.ok(w.tideStage >= 1, '0.35 (mid-afternoon) phai qua bac 1 de thuyen het lo');
  w.setTime(0.5);
  assert.equal(w.tideStage, 2, 'chieu toi (tide 0.5) phai bac 2');
  w.setTime(0.75);
  assert.equal(w.tideStage, 3, 'nua dem (tide 1) phai bac 3');
  assert.ok(Math.abs(w.waterLine - 0.43) < 1e-9, 'bac 3 phai o muc lon nhat 0.43');
}

// --- P7-2: nhom nuoc mo/tu + nuoc tu cham hon ---
assert.ok(deltaSrc.includes('private buildWaterGroups(w: number, h: number)'), 'thieu buildWaterGroups');
assert.ok(deltaSrc.includes('this.buildWaterGroups(w, h);'), 'rebuildWater chua goi buildWaterGroups cung buildShoreFields');
assert.ok(deltaSrc.includes('waterGroup: Uint8Array | null = null;'), 'thieu field waterGroup');
assert.ok(deltaSrc.includes('stillStageLine: number = LOW_WATER;'), 'thieu field stillStageLine');
assert.ok(deltaSrc.includes('private stillCatchUpAt = -1;'), 'thieu field stillCatchUpAt');
assert.ok(deltaSrc.includes('private stillDrawnLine = -1;'), 'thieu field stillDrawnLine');
assert.ok(deltaSrc.includes('private waterTargetStillLine = LOW_WATER;'), 'thieu field waterTargetStillLine');
assert.ok(deltaSrc.includes('this.stillCatchUpAt = time + 0.5 + 0.2 * this.tideStage;'), 'thieu cong thuc delay bat kip 0.5 + 0.2*bac');
assert.ok(deltaSrc.includes('grp[y * w + x] === 1 ? stillLine : line'), 'rebuildWater chua dung muc theo nhom (tu = stillLine)');
assert.ok(deltaSrc.includes('Math.abs(this.stillDrawnLine - this.stillStageLine) > 0.0025'), 'trigger rebuild chua tinh stillDrawnLine');
assert.ok(deltaSrc.includes('private firstSetTime = true;'), 'thieu firstSetTime (nuoc tu khoi dong cung muc)');
assert.ok(deltaSrc.includes('this.stillStageLine = line;'), 'firstSetTime chua cho nuoc tu cung muc nuoc mo');

// Runtime: lag ton tai o muc setTime (khong can renderWater).
{
  const w = new DeltaWorld(2400, 1800);
  w.setTime(0.25); // lan dau: nuoc tu cung muc nuoc mo
  assert.equal(w.stillStageLine, w.stageLine, 'mo run: nuoc tu phai cung muc nuoc mo');
  assert.equal(w.stageLine, 0.12, 'mo run bac 0 muc 0.12');
  w.setTime(0.42); // len bac 1: nuoc mo nhay, nuoc tu o lai muc cu
  assert.equal(w.tideStage, 1, '0.42 phai bac 1');
  assert.ok(Math.abs(w.stageLine - 0.223) < 0.002, 'bac 1 muc ~0.223');
  assert.equal(w.stillStageLine, 0.12, 'nuoc tu chua bat kip ngay sau khi doi bac (con 0.12)');
  assert.ok((w as any).stageChanged, 'doi bac phai dat stageChanged');
}

// Runtime: phan nhom co ca song (0) lan ao (1) trong map mac dinh.
{
  const w = new DeltaWorld(2400, 1800);
  const W = Math.ceil(2400 / 4), H = Math.ceil(1800 / 4);
  const elev = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) elev[y * W + x] = w.elevationAt(x * 4, y * 4);
  (w as any).waterElev = elev;
  (w as any).buildWaterGroups(W, H);
  const grp = (w as any).waterGroup as Uint8Array;
  assert.ok(grp && grp.length === W * H, 'waterGroup phai du W*H o');
  let ones = 0, zeros = 0;
  for (const v of grp) (v === 1 ? ones++ : zeros++);
  assert.ok(ones > 0, 'phai co o nuoc tu (ao/vung) trong map mac dinh');
  assert.ok(zeros > ones, 'nhom mo (song) phai lon hon nhom tu');
  assert.ok(typeof (w as any).waterGroupBakeMs === 'number' && (w as any).waterGroupBakeMs >= 0, 'thieu waterGroupBakeMs');
}

console.log('check_sprite_cook_p7: OK (4 bac cung + bao doi bac + ao cham hon song)');
