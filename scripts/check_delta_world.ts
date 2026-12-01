// Self-check for the Bến Đầu Nguồn tide and secrets. Run: node scripts/check_delta_world.ts
// Guards the design promises: the boat only shows around noon, the sandbar only at low tide,
// the village never floods, and Người Chìm always spawn in deep water away from the player.
import assert from 'node:assert/strict';
import { DeltaWorld, VILLAGE } from '../src/delta_world.ts';
const HOUSES = CHAPTERS.BEN_DAU_NGUON.houses;

const w = new DeltaWorld(2400, 1800);
const poi = (id: string) => {
  const p = w.pois.find((q) => q.id === id);
  assert.ok(p, `missing POI ${id}`);
  return p;
};

// Noon = lowest ebb, midnight = highest flood
w.setTime(0.25);
assert.ok(Math.abs(w.tide) < 1e-9);
w.setTime(0.75);
assert.ok(Math.abs(w.tide - 1) < 1e-9);

// The sunken boat: exposed only around noon, hidden again by mid-afternoon.
w.setTime(0.25);
assert.ok(w.isExposed(poi('boat')), 'boat visible at noon');
w.setTime(0.35);
assert.ok(!w.isExposed(poi('boat')), 'boat hidden by mid-afternoon');

// Sandbar to the shrine islet: walkable at low tide, flooded at night
w.setTime(0.25);
assert.ok(!w.isWet(560, 1350), 'sandbar dry at low tide');
w.setTime(0.75);
assert.ok(w.isWet(560, 1350), 'sandbar flooded at high tide');
assert.ok(w.isExposed(poi('shrine')), 'shrine islet itself stays above water');

// Mud-flat caches only at lowish tide
w.setTime(0.25);
assert.ok(w.isExposed(poi('cache_west')));
w.setTime(0.75);
assert.ok(!w.isExposed(poi('cache_west')));

// Village, houses and the pier never flood, even on the third night
w.floodBoost = 0.06;
w.setTime(0.75);
assert.ok(!w.isWet(VILLAGE.x, VILLAGE.y), 'village yard dry');
for (const h of HOUSES) assert.ok(!w.isWet(h.x + h.w / 2, h.y + h.h + 10), 'house front dry');
assert.ok(!w.isWet(1204, 1150), 'pier dry');
for (const p of w.pois.filter((q) => q.kind === 'LANTERN' || q.kind === 'SURVIVOR' || q.kind === 'NOTE')) {
  if (p.id === 'note_bottle') continue; // sits on the pond edge on purpose
  assert.ok(w.isExposed(p), `${p.id} reachable at high tide`);
}

// Night spawns come out of deep water, far from the player
for (let i = 0; i < 200; i++) {
  const s = w.pickNightSpawn(VILLAGE.x, VILLAGE.y);
  assert.ok(s, 'found a spawn');
  assert.ok(w.depthAt(s.x, s.y) >= 0.05);
  assert.ok(Math.hypot(s.x - VILLAGE.x, s.y - VILLAGE.y) >= 520);
}

// Interaction respects exposure: nothing to dig at the cache while it is under water
w.setTime(0.75);
assert.equal(w.findInteractable(900, 1215), null);
w.setTime(0.25);
assert.equal(w.findInteractable(900, 1215)?.id, 'cache_west');

// Second layer: the 73 mark on the tide gauge is reachable (tide passes 73% during the night, gauge stays dry)
let hit73 = false;
for (let t = 0.5; t < 0.95; t += 0.001) {
  w.setTime(t);
  if (Math.abs(w.tide * 100 - 73) <= 1.5 && w.isExposed(poi('gauge'))) hit73 = true;
}
assert.ok(hit73, 'gauge 73 reachable at night');

console.log('delta_world OK');

// ---------------------------------------------------------------- all chapters
import { CHAPTERS, RIVER_MAPS } from '../src/delta_chapters.ts';
for (const id of RIVER_MAPS) {
  const L = CHAPTERS[id];
  const cw = new DeltaWorld(2400, 1800, L);
  cw.floodBoost = 0.06;
  cw.setTime(0.75);
  assert.ok(!cw.isWet(L.village.x, L.village.y), `${id}: village dry at peak flood`);
  for (const h of L.houses) assert.ok(!cw.isWet(h.x + h.w / 2, h.y + h.h + 10), `${id}: house front dry`);
  for (const [x, y] of L.lanterns) assert.ok(!cw.isWet(x, y), `${id}: lantern spot dry`);
  for (const p of cw.pois.filter((q) => q.kind === 'SURVIVOR' || q.kind === 'BENCH' || q.kind === 'SHRINE'))
    assert.ok(cw.isExposed(p), `${id}: ${p.id} above water at flood`);
  let spawns = 0;
  for (let i = 0; i < 50; i++) if (cw.pickNightSpawn(L.village.x, L.village.y)) spawns++;
  assert.ok(spawns >= 45, `${id}: night spawns available (${spawns}/50)`);
  // Every POI can be reached at some time of day
  for (const p of cw.pois) {
    let ever = false;
    for (let t = 0; t < 1; t += 0.01) {
      cw.setTime(t);
      if (cw.isExposed(p)) ever = true;
    }
    assert.ok(ever, `${id}: ${p.id} is exposed at some point`);
  }
}
// Chapter 2's skiff only shows at low water; chapter 3's altar causeway only at the lowest ebb
const c2 = new DeltaWorld(2400, 1800, CHAPTERS.RUNG_DUOC);
const skiff = c2.pois.find((q) => q.kind === 'SKIFF')!;
c2.setTime(0.25);
assert.ok(c2.isExposed(skiff), 'skiff visible at ebb');
c2.setTime(0.75);
assert.ok(!c2.isExposed(skiff), 'skiff hidden at flood');
const c3 = new DeltaWorld(2400, 1800, CHAPTERS.DAU_NGUON);
c3.setTime(0.25);
assert.ok(!c3.isWet(1200, 850), 'altar causeway dry at noon');
c3.setTime(0.5);
assert.ok(c3.isWet(1200, 850), 'altar causeway flooded by dusk');
// Audit 11.1: CH3 them 4 POI (6 -> 10) + 3 trang nhat ky; CH2/CH3 co mechanic rieng.
import { JOURNAL_PAGES } from '../src/delta_world.ts';
import fs from 'node:fs';
const read = (p: string) => fs.readFileSync(new URL('..', import.meta.url).pathname + p, 'utf8');
const gameSrc = read('src/game.ts');
const uiSrc = read('src/ui.ts');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
assert.equal(CHAPTERS.DAU_NGUON.pois.length, 10, 'CH3 phai co 10 POI (truoc 6)');
for (const id of ['src_sunken', 'src_well', 'src_fisher', 'src_cache3']) {
  assert.ok(CHAPTERS.DAU_NGUON.pois.some((p) => p.id === id), `CH3 thieu POI ${id}`);
}
assert.equal(CHAPTERS.DAU_NGUON.pois.filter((p) => p.kind === 'SURVIVOR').length, 1, 'CH3 co 1 nguoi song sot (Ba Sau)');
for (const id of ['src_sunken', 'src_well', 'src_fisher']) {
  assert.ok(JOURNAL_PAGES.some((p) => p.id === id), `thieu trang nhat ky ${id}`);
}
// CH2: tan duoc che tam nhin dem x0,8 + quai tang hinh tren minimap.
must(gameSrc, /layout\.chapter === 2 && this\.dayCycle\.isNight\) m \*= 0\.8/, 'CH2 ban dem phai giam tam nhin x0,8');
must(gameSrc, /const mangroveHide = d\.layout\.chapter === 2;/, 'minimap song phai biet chuong 2 de an quai');
must(gameSrc, /mangroveHide && z\.type !== ZombieType\.BOSS && Math\.hypot\(z\.x - this\.player\.x, z\.y - this\.player\.y\) > 350/, 'CH2 phai an quai thuong tren minimap song khi xa hon 350');
// CH3: ho Den rut mau ca ngay (dem -7, ngay -4) + banner duong da chim luc nuoc rong.
must(gameSrc, /const bwDmg = this\.dayCycle\.isNight \? 7 : 4;/, 'ho Den ngay -4 / dem -7');
must(gameSrc, /causewayAnnouncedDay/, 'phai co co bao duong da chim 1 lan/ngay');
must(gameSrc, /Nước ròng — đường đá chìm ra đền giữa hồ đã lộ/, 'phai bao duong da chim khi nuoc rong CH3');

console.log('chapters OK');

// Plaza 75%: sân thu còn 0.75 lần tuyến tính (rộng ×0.75, cao ×0.75).
// Đo trên 5 seed cố định ở kích thước map sông thật (4800x3600): trước ~1060-1240x800-820,
// sau 920x620 (w/2hw 0.75, h/2hh 0.77), 47 ô grid dùng được.
import { generateChapter } from '../src/delta_gen.ts';
{
  const dwSrc = read('src/delta_world.ts');
  must(dwSrc, /const PLAZA_SCALE = 0\.75;/, 'phai co PLAZA_SCALE = 0.75');
  must(dwSrc, /\) \* PLAZA_SCALE;/, 'placePlaza phai nhan dich moc voi PLAZA_SCALE');
  for (const seed of [11, 42, 777, 1234, 2024]) {
    const L = generateChapter(CHAPTERS.BEN_DAU_NGUON, 4800, 3600, seed);
    const w = new DeltaWorld(4800, 3600, L);
    const pz = w.plaza;
    const res = (w as any).plazaReserve as { hw: number; hh: number };
    const rw = pz.w / (2 * res.hw);
    const rh = pz.h / (2 * res.hh);
    assert.ok(rw >= 0.7 && rw <= 0.82, `seed ${seed}: plaza w/2hw ${rw.toFixed(2)} phai ~0.75`);
    assert.ok(rh >= 0.7 && rh <= 0.82, `seed ${seed}: plaza h/2hh ${rh.toFixed(2)} phai ~0.75`);
    assert.ok(pz.x0 <= L.village.x && L.village.x <= pz.x1 && pz.y0 <= L.village.y && L.village.y <= pz.y1, `seed ${seed}: san phai chua tam lang`);
    let cells = 0;
    for (let i = 0; ; i++) { if (!w.plazaCell(i)) break; cells++; }
    assert.ok(cells >= 30, `seed ${seed}: san phai co >= 30 o grid dung duoc (co ${cells})`);
  }
}
console.log('plaza 75% OK');

// Plaza grid: NPC dung random trong o grid con, khong dung tam o.
// - plazaCellSpot(i) tra diem trong o (cach tam <= CELL/2), trong san, kho.
// - 2 o ke nhau cho diem cach nhau >= 40 (CELL 96 - 2*lech toi da 24).
// - Goi nhieu lan cho diem khac nhau (random that).
// - claimPlazaCell/squareSpot dung grid (khong dung vong tron/xep tam o).
{
  const dwSrc2 = read('src/delta_world.ts');
  must(dwSrc2, /plazaCellSpot\(i: number\): \{ x: number; y: number \} \| null/, 'phai co plazaCellSpot');
  const gSrc = read('src/game.ts');
  must(gSrc, /return d\.plazaCellSpot\(bestI\) \?\? best;/, 'claimPlazaCell phai tra diem random trong o');
  must(gSrc, /const cell = this\.claimPlazaCell\(\);\s*\n\s*if \(cell\) return cell;/, 'squareSpot phai uu tien o grid truoc');
  for (const seed of [11, 777]) {
    const L = generateChapter(CHAPTERS.BEN_DAU_NGUON, 4800, 3600, seed);
    const w = new DeltaWorld(4800, 3600, L);
    const centers = [];
    for (let i = 0; ; i++) {
      const c = w.plazaCell(i);
      if (!c) break;
      centers.push(c);
    }
    assert.ok(centers.length >= 30, `seed ${seed}: phai co >= 30 o (co ${centers.length})`);
    const seen = new Set();
    for (let i = 0; i < Math.min(8, centers.length); i++) {
      const s = w.plazaCellSpot(i);
      assert.ok(s, `seed ${seed}: plazaCellSpot(${i}) phai co diem`);
      assert.ok(Math.hypot(s.x - centers[i].x, s.y - centers[i].y) <= 48, `seed ${seed}: diem phai trong o (cach tam <= 48)`);
      assert.ok(w.inPlaza(s.x, s.y), `seed ${seed}: diem phai trong san`);
      assert.ok(w.elevationAt(s.x, s.y) > 0.4, `seed ${seed}: diem phai kho`);
      seen.add(s.x.toFixed(3) + ',' + s.y.toFixed(3));
    }
    const spots = [];
    for (let i = 0; i < centers.length; i++) spots.push(w.plazaCellSpot(i));
    let adjMin = Infinity;
    for (let i = 0; i < centers.length; i++) for (let j = i + 1; j < centers.length; j++) {
      if (Math.hypot(centers[i].x - centers[j].x, centers[i].y - centers[j].y) === 96) {
        adjMin = Math.min(adjMin, Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y));
      }
    }
    assert.ok(adjMin >= 40, `seed ${seed}: 2 o ke nhau phai cach nhau >= 40 (duoc ${adjMin.toFixed(1)})`);
    const again = new Set();
    for (let k = 0; k < 10; k++) {
      const s = w.plazaCellSpot(0);
      again.add(s.x.toFixed(3) + ',' + s.y.toFixed(3));
    }
    assert.ok(again.size >= 2, 'plazaCellSpot phai random (goi 10 lan phai cho >= 2 diem khac nhau)');
  }
}
console.log('plaza grid OK');
