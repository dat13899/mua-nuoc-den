// Self-check cho pass Audit5 roster nhin duoc (B#1, B#2, B#4, B#5, B#7, B#8, B#9, B#10).
// Chay: npx tsx scripts/check_audit5_roster.ts
// Do silhouette that: ve frame 0 cua moi loai vao Pix roi so mask (pixel co ve/khong),
// can duoi-goc trai — 2 loai giong nhau thi ti le pixel khac nhau tren hop rat thap.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Pix } from '../src/sprite_kit';
import { drawDrowned, drawCrawler, drawThrower, drawTyrant, type DrownedOpts } from '../src/sprite_gen';
import { NIGHT_EYE_COLOR } from '../src/zombie';
import { ZombieType } from '../src/types';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');

// --- B#5: prop_tree.png da xoa, cay chung ve bang code ---
assert.ok(!fs.existsSync(root + 'public/assets/pixel/prop_tree.png'), 'B#5: prop_tree.png phai da xoa');
assert.ok(!read('src/assets.ts').includes('prop_tree'), 'B#5: assets.ts khong con load prop_tree.png');
assert.ok(!read('src/assets.ts').includes('pixelTree'), 'B#5: assets.ts khong con pixelTree');
assert.ok(!read('src/terrain.ts').includes('prop_tree') && !read('src/terrain.ts').includes('pixelTree'), 'B#5: terrain.ts khong con dung pixelTree');
assert.ok(read('src/terrain.ts').includes('canopySprite'), 'B#5: cay chung phai dung chung canopySprite');

// --- B#9: THROWER 40x56 ---
const sg = read('src/sprite_gen.ts');
assert.ok(sg.includes('[ZombieType.THROWER]: makeSheet(40, 56,'), 'B#9: sheet THROWER phai 40x56');

// --- B#10: mat dem 6x4 + ma mau theo loai ---
const zb = read('src/zombie.ts');
assert.ok(zb.includes('ctx.fillRect(ex - 1, ey, 6, 4);'), 'B#10: mat dem phai 6x4 (cu 4x3)');
assert.ok(zb.includes('NIGHT_EYE_COLOR'), 'B#10: phai co bang NIGHT_EYE_COLOR');
assert.strictEqual(NIGHT_EYE_COLOR[ZombieType.SPITTER], '#a8e040', 'B#10: SPITTER mat xanh la');
assert.strictEqual(NIGHT_EYE_COLOR[ZombieType.SUMMONER], '#a870f0', 'B#10: SUMMONER mat tim');
assert.strictEqual(NIGHT_EYE_COLOR[ZombieType.WISP], '#7ad8e8', 'B#10: WISP mat cyan');
assert.strictEqual(NIGHT_EYE_COLOR[ZombieType.CHARGER], '#ff5a3c', 'B#10: CHARGER mat do');
const eyeColors = new Set(Object.values(NIGHT_EYE_COLOR));
assert.ok(eyeColors.size >= 10, `B#10: can >=10 mau mat rieng, thuc te ${eyeColors.size}`);

// --- B#7: mua thay duoc ---
const w = read('src/weather.ts');
assert.ok(w.includes('[11, 17]'), 'B#7: vet mua lop gan phai dai 11-17px');
assert.ok(w.includes('0.8]'), 'B#7: alpha lop gan phai 0.8');
assert.ok(w.includes('const wdt = layer === 2 ? 3'), 'B#7: vet gan phai day 3px');
assert.ok(w.includes('VONG GON thay duoc'), 'B#7: splash tren dat kho phai ve vong gon');

// --- B#4: tan duoc lech manh (1 vom to trai thap + 1 vom nho phai thap hon) ---
const dr = read('src/delta_render.ts');
assert.ok(dr.includes('{ x: 18, y: 27, r: 14, rx: 15, ry: 11 }'), 'B#4: vom to phai lech han trai, thap');
assert.ok(dr.includes('{ x: 52, y: 31, r: 7, rx: 9, ry: 6 }'), 'B#4: vom nho phai thap han ben doi dien');
assert.ok(dr.includes('drawBranch(branchDir, by - 118, 96);'), 'B#4: canh chinh phai dai 96');
// R-B#3 (2026-12-02): canh ve thanh doan bac thang 2px cong bac 2 ru xuong
// 26px — van day 4px nhu cu, chi them do vong (chuoi fillRect cu la canh
// thang ngang ru 10px, buoc 8px).
assert.ok(dr.includes('ctx.fillRect(Math.min(bx0, bx0 + dir * 3), by0, 3, 4);'), 'B#4: canh phai day 4px');
assert.ok(dr.includes('const SAG = 26;'), 'B#4: canh phai vong 26px');
assert.ok(dr.includes('SAG * t * t'), 'B#4: canh phai cong bac 2');

// --- B#8: the truyen boss hien tre 9s, khong mo ngay luc spawn ---
const gm = read('src/game.ts');
assert.ok(gm.includes('setTimeout(() => {'), 'B#8: the boss phai hien tre qua setTimeout');
assert.ok(gm.includes('}, 9000);'), 'B#8: the boss hien sau 9000ms');
assert.ok(!gm.includes("this.ui.showNoteCard(`${def.name} · truyện ${def.tale}`, `${def.story}\\n\\n${def.hint}`, true, this.folkSeen.length, FOLK_ORDER.length, 'Quái vật cổ tích');\n      this.ui.showEventBanner"),
  'B#8: the boss khong duoc mo ngay truoc banner spawn');

// --- Do silhouette: mask frame 0, can duoi-goc, ti le khac nhau / hop ---
function maskDrowned(o: DrownedOpts): boolean[][] {
  const g = new Pix(o.w * 2, o.h * 2);
  drawDrowned(g, o, 0);
  const m: boolean[][] = [];
  for (let y = 0; y < o.h * 2; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < o.w * 2; x++) row.push(g.buf[y * o.w * 2 + x] !== 0);
    m.push(row);
  }
  return m;
}
function diffRatio(a: boolean[][], b: boolean[][]): number {
  // Can duoi-goc: dat 2 mask len canvas chung 80x80, day xuong day, can giua ngang.
  const W = 80, H = 80;
  const place = (m: boolean[][]) => {
    const h = m.length, wdt = m[0].length;
    const ox = Math.floor((W - wdt) / 2), oy = H - h;
    const out = new Set<string>();
    for (let y = 0; y < h; y++) for (let x = 0; x < wdt; x++) if (m[y][x]) out.add(`${ox + x},${oy + y}`);
    return out;
  };
  const A = place(a), B = place(b);
  let inter = 0;
  for (const k of A) if (B.has(k)) inter++;
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : 1 - inter / union;
}
const DROWNED: [string, DrownedOpts][] = [
  ['WALKER', { w: 22, h: 26, torsoW: 6, torsoH: 7, legH: 7, head: 3, lean: 1, stride: 1, reach: 4, cloth: '#55553f', variant: 'walker' }],
  ['RUNNER', { w: 24, h: 26, torsoW: 6, torsoH: 7, legH: 8, head: 2.5, lean: 3, stride: 2, reach: 5, cloth: '#6a3c30', variant: 'runner' }],
  ['SWIMMER', { w: 28, h: 24, torsoW: 8, torsoH: 6, legH: 6, head: 2.5, lean: 4, stride: 3, reach: 6, cloth: '#2a6a72', variant: 'swimmer' }],
  ['GRABBER', { w: 26, h: 28, torsoW: 6, torsoH: 8, legH: 8, head: 2.5, lean: 2, stride: 1, reach: 11, cloth: '#7a8a6a', variant: 'grabber' }],
  ['DIVER', { w: 26, h: 26, torsoW: 7, torsoH: 7, legH: 7, head: 2.5, lean: 2, stride: 1, reach: 4, cloth: '#1e3a5a', variant: 'diver' }],
  ['CLIMBER', { w: 24, h: 32, torsoW: 5, torsoH: 6, legH: 12, head: 2.5, lean: 4, stride: 3, reach: 5, cloth: '#3a4a2a', variant: 'climber' }],
  ['CHARGER', { w: 30, h: 30, torsoW: 10, torsoH: 9, legH: 8, head: 3.5, lean: 2, stride: 2, reach: 6, cloth: '#5a3a28', bloat: 2, variant: 'charger' }],
  ['TANK', { w: 34, h: 31, torsoW: 12, torsoH: 10, legH: 7, head: 3.5, lean: 1, stride: 1, reach: 5, cloth: '#3e4a52', bloat: 3, net: true, variant: 'tank' }],
  ['EXPLODER', { w: 28, h: 26, torsoW: 8, torsoH: 8, legH: 6, head: 2.5, lean: 1, stride: 1, reach: 4, cloth: '#4e3c2a', bloat: 2, belly: true, variant: 'exploder' }],
];
const masks = new Map<string, boolean[][]>();
for (const [name, o] of DROWNED) masks.set(name, maskDrowned(o));
let minDiff = 1, minPair = '';
for (let i = 0; i < DROWNED.length; i++) {
  for (let j = i + 1; j < DROWNED.length; j++) {
    const d = diffRatio(masks.get(DROWNED[i][0])!, masks.get(DROWNED[j][0])!);
    if (d < minDiff) { minDiff = d; minPair = `${DROWNED[i][0]}-${DROWNED[j][0]}`; }
  }
}
console.log(`B#1: cap giong nhau nhat ${minPair}: khac ${(minDiff * 100).toFixed(1)}% pixel`);
assert.ok(minDiff > 0.12, `B#1: cap giong nhau nhat (${minPair}) chi khac ${(minDiff * 100).toFixed(1)}%, can >12%`);

// --- B#2: 3 loai bo phai khac nhau ---
function maskCrawler(o: { w: number; h: number; body: string; roots?: boolean; bile?: boolean; kind?: 'spitter' | 'stalker' | 'burrower' }): boolean[][] {
  const g = new Pix(o.w * 2, o.h * 2);
  drawCrawler(g, o, 0);
  const m: boolean[][] = [];
  for (let y = 0; y < o.h * 2; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < o.w * 2; x++) row.push(g.buf[y * o.w * 2 + x] !== 0);
    m.push(row);
  }
  return m;
}
const CRAWLERS = [
  ['SPITTER', { w: 26, h: 20, body: '#8ea592', bile: true, kind: 'spitter' as const }],
  ['STALKER', { w: 26, h: 17, body: '#2f4038', roots: true, kind: 'stalker' as const }],
  ['BURROWER', { w: 28, h: 18, body: '#4a3826', roots: true, kind: 'burrower' as const }],
] as const;
const cmasks = CRAWLERS.map(([n, o]) => [n, maskCrawler(o)] as const);
let minCrawl = 1, minCPair = '';
for (let i = 0; i < cmasks.length; i++) for (let j = i + 1; j < cmasks.length; j++) {
  const d = diffRatio(cmasks[i][1], cmasks[j][1]);
  if (d < minCrawl) { minCrawl = d; minCPair = `${cmasks[i][0]}-${cmasks[j][0]}`; }
}
console.log(`B#2: cap bo giong nhau nhat ${minCPair}: khac ${(minCrawl * 100).toFixed(1)}% pixel`);
assert.ok(minCrawl > 0.12, `B#2: cap bo giong nhau nhat (${minCPair}) chi khac ${(minCrawl * 100).toFixed(1)}%, can >12%`);

// --- B#8/B#9: boss dung thang + thrower to ---
{
  const g = new Pix(152, 88);
  drawTyrant(g, 0);
  let minX = 152, maxX = -1, minY = 88, maxY = -1;
  for (let y = 0; y < 88; y++) for (let x = 0; x < 152; x++) {
    if (g.buf[y * 152 + x] !== 0) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  }
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  console.log(`B#8: boss bbox ${bw}x${bh} (top y=${minY}, bottom y=${maxY})`);
  assert.ok(minY <= 6, `B#8: dau boss phai ngang len gan dinh sheet (top y=${minY})`);
  assert.ok(bh >= 70, `B#8: boss phai co chieu dung (bbox cao ${bh}, can >=70)`);
  const tg = new Pix(40, 56);
  drawThrower(tg, 0);
  let tMinY = 56, tMaxY = -1;
  for (let y = 0; y < 56; y++) for (let x = 0; x < 40; x++) if (tg.buf[y * 40 + x] !== 0) { tMinY = Math.min(tMinY, y); tMaxY = Math.max(tMaxY, y); }
  console.log(`B#9: thrower bbox cao ${tMaxY - tMinY + 1} (y ${tMinY}-${tMaxY})`);
  assert.ok(tMaxY - tMinY + 1 >= 48, 'B#9: thrower phai cao gan het sheet 56');
}

console.log('check_audit5_roster: OK');
