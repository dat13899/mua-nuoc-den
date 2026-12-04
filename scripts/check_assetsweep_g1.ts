// Self-check cho Asset Sweep G1 (nhan vat + quai) — chay: npx tsx scripts/check_assetsweep_g1.ts
// Khoa: boss thay duoc o bai trong (hero layer + don spawn), mat OVERLORD du lon,
// 4 cap de nham van khac >12% pixel, so mau rieng khong tang.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Pix, val } from '../src/sprite_kit';
import { drawDrowned, drawCrawler, drawOverlord, drawWisp } from '../src/sprite_gen';
import type { DrownedOpts } from '../src/sprite_gen';

// Tap literal hex goc o master c50492e (khoa palette 2358): them mau moi la fail.
const BASELINE_COLORS: Record<string, string[]> = {"src/sprite_gen.ts":["#141016","#16100c","#16120e","#18171c","#1a1410","#1a1520","#1a1a1e","#1e3a5a","#221a26","#22202a","#241e2c","#26221e","#271c34","#2a2620","#2a2622","#2a2a2a","#2a2a30","#2a6a72","#2a9ab0","#2c3a30","#2e241c","#2e2636","#2e2c36","#2f4038","#2fa89a","#33281e","#363440","#3a2410","#3a2418","#3a2a1a","#3a2a4a","#3a2e1e","#3a3048","#3a3426","#3a4a2a","#3a4e44","#3a5246","#3a6a5a","#3e4a26","#3e4a52","#45454e","#4a3826","#4a3a2a","#4a3e26","#4a4436","#4a4a50","#4a5a2a","#4a6a22","#4ac8dc","#4c3a5e","#4e3c2a","#4e6658","#55553f","#566f60","#5a1a14","#5a1a2a","#5a3a28","#5a3f28","#5a4a36","#5a7a68","#5e4222","#6a3a1a","#6a3c30","#6a4a2a","#6a4a7a","#6a5a3a","#6a5a40","#6a5a78","#6a8a32","#6f9a4a","#7a2a20","#7a2a3a","#7a4a1e","#7a6a48","#7a6a4a","#7a8a6a","#7ad8e8","#7c6438","#7d8e74","#86643e","#8a4a2a","#8a5222","#8a5a30","#8a5f3a","#8a6a1a","#8a6a3a","#8a7a3a","#8a7a5a","#8a8a80","#8a8a90","#8ab040","#8e322b","#8e8e98","#8e9c5a","#8fe8f4","#9ad0e0","#a82a1e","#a8322a","#a83a4a","#a8845a","#a8a89e","#a8ac9c","#a8b89a","#b0503a","#b07a44","#b6c47a","#b87333","#b8a888","#b8bcc0","#b8e060","#b8f0c4","#bdb6c6","#bde8ff","#bdeef7","#c8281e","#c83a2a","#c87890","#c89a3a","#c8a850","#c8c060","#c8ccc0","#c9443a","#c98e5c","#c99468","#c9a24a","#c9b27a","#cfc8b0","#d29a68","#d83a2a","#d8544a","#d898ac","#d8c890","#d8d0b8","#d8f080","#d9443a","#e0ad80","#e2cf96","#e8a860","#e8b8c8","#e8c040","#e8c050","#e8c070","#e8d070","#e8d0d0","#e8dfc8","#e8e0c8","#e8e0d0","#e8ecf0","#e8fbff","#eaff9a","#f0d060","#f0e090","#f0e0b0","#f0e8d0","#f0f0e0","#f4ecd8","#f4ffc0","#f6dce4","#ff8a3a","#ff8c1a","#ffb84d","#ffd27a","#ffdc8a","#fff0c0","#fff6e0"],"src/zombie.ts":["#060812","#0c0a10","#0f1e30","#14532d","#163a40","#16a34a","#1e1b4b","#1e293b","#1e3a5a","#2a1418","#2a1c10","#2a2214","#2a6a72","#2d4a34","#2de2e6","#2e2418","#2e3626","#2e5a24","#312e81","#334155","#365314","#3a2418","#3a2a18","#3a3028","#3b0764","#450a0a","#4a3826","#4a3e26","#4a5a3a","#4a5c50","#4a6b53","#4a7a2e","#4ad8c8","#4d3a29","#5a3a28","#5a4026","#5a4a2a","#5a4a3a","#5a5a52","#5a6a48","#5c1d1d","#64c496","#65a30d","#6a4a2a","#6a5a3a","#6a9a3a","#6ac8e0","#6b21a8","#6b5338","#6fb8d8","#76d573","#7a8a6a","#7ab8a0","#7ab8d8","#7ad8e8","#7f1d1d","#8190ab","#863eb8","#8a5a3a","#8a6a3a","#8a6a3e","#8a8a70","#8a9a72","#993b3b","#9a7550","#9fd8e8","#a855f7","#a870f0","#a88a52","#a8e040","#b87ac8","#bdeef7","#c86ae0","#c8a040","#c8a860","#c8b07a","#c8c8bc","#c8e060","#c85a34","#d8a860","#d8c890","#d946ef","#d94a38","#d96eff","#e879f9","#e8c860","#e8e0c8","#eaffb0","#f0f0e0","#f2ffb0","#ff5a3c","#ff7a33","#ff8a3a","#ff9a6a","#ffb838","#ffb84d","#ffd27a"]};
const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');

// --- G1-02 P0: boss hero layer + don spawn ---
// R-B#1 (rescan-fix-graphics): lop hero vo dieu kien da XOA (son de nha/cay
// truoc boss). Boss tro lai depth queue (case 10) voi "hero boost" +32 sortY:
// thang prop thap/gan chan, thua mat tien nha/cay cao co goc xa hon.
const gm = read('src/game.ts');
assert.ok(!gm.includes('G1 P0 (hero layer)'), 'R-B#1: lop hero vo dieu kien phai xoa');
assert.ok(!gm.includes('if (z.type === ZombieType.BOSS) continue;'), 'R-B#1: boss khong duoc bo qua depth queue nua');
assert.ok(gm.includes('z.y + (z.type === ZombieType.BOSS ? 32 : 0)'), 'R-B#1: boss phai vao queue voi hero boost +32 sortY');
assert.ok(gm.includes('G1 P0 (b)'), 'G1-02: phai don co quanh diem spawn boss');
assert.ok(gm.includes('ch.scorch[r * ch.cols + c] = 160'), 'G1-02: don spawn phai dung scorch san co');

// --- G1-07: vien sang dem day hon cho 4 loai toi mau nhat ---
const zb = read('src/zombie.ts');
assert.ok(zb.includes('G1-07'), 'G1-07: phai co vien sang dem cho 4 loai toi mau');
assert.ok(zb.includes("this.type === ZombieType.WALKER ||"), 'G1-07: phai liet ke WALKER');
assert.ok(zb.includes('fillRect(Math.round(headCx - headBarW / 2), headTopY, Math.round(headBarW), 4);'), 'G1-07/R-B#7: vien dau phai day 4px (cu 3px), neo theo dinh dau do tu sprite v2');
assert.ok(zb.includes('ZOMBIE_NIGHT_EYES'), 'G1-07: vi tri mat/dinh dau dem phai lay tu bang do tu sprite v2');

// --- Boss 1:1 (redraw-chars): sheet boss 128x128 ve 128 world (1 px = 1 don vi,
// thay cho sheet 64 cu nhan 2 — nhan 2 lam mo/vay 1px khong thay, dung luat
// mat do README 13/14). Boss van cao 128 world (gap doi hero), chi doi nguon
// ve: sheet 128 -> scale 1, sheet 64 cu (neu con) -> scale 2. ---
assert.ok(zb.includes('const bossDrawScale = (this.type === ZombieType.BOSS || isMiniBossType(this.type)) ? ((pSheet?.frameW ?? 64) >= 128 ? 1 : 2) : 1;'), 'Boss 1:1: sheet boss 128 phai ve 1:1, sheet 64 cu van nhan 2 (TYRANT/OVERLORD + 6 trum mini roster 3)');
assert.ok((zb.match(/const bossDrawScale/g) || []).length === 2, 'Boss 1:1: bossDrawScale phai co o ca render chinh va renderReflection');
assert.ok(zb.includes('* bossDrawScale;'), 'Boss 1:1: drawW/drawH phai nhan bossDrawScale');

// --- A326: overlay chay/dong bang song (pixelfx status/burning + status/frozen) ---
assert.ok(zb.includes('private renderBurningOverlay'), 'A326: phai co renderBurningOverlay');
assert.ok(zb.includes('private renderFrozenOverlay'), 'A326: phai co renderFrozenOverlay');
assert.ok(zb.includes('this.renderBurningOverlay(ctx, drawW, drawH);'), 'A326: chay phai ve overlay khi isBurning');
assert.ok(zb.includes('this.renderFrozenOverlay(ctx, drawW, drawH);'), 'A326: dong bang phai ve overlay khi freezeTimer > 0');
assert.ok(zb.includes("drawTint(ctx, pSheet, 'fire', frame, drawW, drawH, 2, 0.5"), 'A326/R-B#4: tint lua dam 0.5 lam nen flash than (pixelfx flash moi tick)');
assert.ok(zb.includes("drawTint(ctx, pSheet, 'ice', frame, drawW, drawH, 2, 0.5)"), 'A326: tint bang van giu lam nen lanh than');
// A6-G#2: overlay chay KHONG duoc ve khung chu nhat strokeRect quanh than
// (doc thanh khung chon/UI); thay bang luoi lua bam me than (edgeFlames).
assert.ok(zb.includes('edgeFlames'), 'A6-G#2: renderBurningOverlay phai co luoi lua bam me than (edgeFlames)');
{
  const burnFn = zb.slice(zb.indexOf('private renderBurningOverlay'), zb.indexOf('private renderFrozenOverlay'));
  assert.ok(!burnFn.includes('ctx.strokeRect'), 'A6-G#2: renderBurningOverlay khong duoc chua ctx.strokeRect (khung chu nhat cam)');
}
assert.ok(zb.includes('#2de2e6'), 'A326: thanh mau cyan khi dong bang van giu (zombie.ts: HP bar)');
for (const c of ['#ff5a3c', '#ff8a3a', '#ffd27a', '#ffb84d', '#8a8a70', '#bdeef7', '#6fb8d8']) {
  assert.ok((BASELINE_COLORS['src/zombie.ts'] as string[]).includes(c), `A326: mau overlay ${c} phai la mau da co trong zombie.ts`);
}

// --- Ky luat mau: khong mau moi, khong #ffffff ---
const HEX_RE = /#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const norm = (raw: string) => {
  let h = raw.toLowerCase();
  if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  if (h.length === 9) h = h.slice(0, 7);
  return h;
};
const literals = (f: string) => new Set([...read(f).matchAll(HEX_RE)].map((m) => norm(m[0])));
for (const [f, base] of Object.entries(BASELINE_COLORS) as [string, string[]][]) {
  const now = literals(f);
  const added = [...now].filter((c) => !base.includes(c));
  assert.deepStrictEqual(added, [], `G1-01: ${f} them mau moi ${JSON.stringify(added)} (khoa palette 2358)`);
  assert.ok(!now.has('#ffffff'), `G1-01: ${f} khong duoc dung #ffffff`);
}

// --- Pixel: OVERLORD mat to gap doi, mat 2x3 ---
{
  const g = new Pix(152, 60);
  drawOverlord(g, 0);
  g.finish();
  const face = val('#c8ccc0'), eye = val('#f2ffb0');
  let fMinX = 152, fMaxX = -1, fMinY = 60, fMaxY = -1, eyeN = 0;
  for (let y = 0; y < 60; y++) for (let x = 0; x < 152; x++) {
    const v = g.buf[y * 152 + x];
    if (v === face) { fMinX = Math.min(fMinX, x); fMaxX = Math.max(fMaxX, x); fMinY = Math.min(fMinY, y); fMaxY = Math.max(fMaxY, y); }
    if (v === eye) eyeN++;
  }
  const faceW = fMaxX - fMinX + 1, faceH = fMaxY - fMinY + 1;
  console.log(`A127: mat OVERLORD ${faceW}x${faceH}px, mat sang ${eyeN}px`);
  assert.ok(faceW >= 30, `A127: mat phai rong >=30px sheet (cu ~20px), thuc te ${faceW}`);
  assert.ok(faceH >= 12, `A127: mat phai cao >=12px sheet, thuc te ${faceH}`);
  assert.ok(eyeN >= 40, `A127: 2 mat 2x3 (4x6 sheet) phai >=40px #f2ffb0, thuc te ${eyeN}`);
}

// --- Pixel: EXPLODER dau nho len + mat to ---
{
  const g = new Pix(56, 52);
  drawDrowned(g, { w: 28, h: 26, torsoW: 8, torsoH: 8, legH: 6, head: 2.5, lean: 1, stride: 1, reach: 4, cloth: '#4e3c2a', bloat: 2, belly: true, variant: 'exploder' }, 0);
  g.finish();
  const eye = val('#eaff9a');
  let minY = 52, eyeN = 0;
  for (let y = 0; y < 52; y++) for (let x = 0; x < 56; x++) {
    const v = g.buf[y * 56 + x];
    if (v) minY = Math.min(minY, y);
    if (v === eye) eyeN++;
  }
  console.log(`A122: EXPLODER dinh dau y=${minY}, mat #eaff9a ${eyeN}px`);
  assert.ok(minY <= 8, `A122: dau phai nho len sat dinh sheet (y<=8), thuc te ${minY}`);
  assert.ok(eyeN >= 40, `A122: mat 2x2 + mach bung phai >=40px #eaff9a, thuc te ${eyeN}`);
}

// --- Pixel: CHARGER sung ngang dai ra 2 ben (trau dam lay) ---
{
  const g = new Pix(60, 60);
  drawDrowned(g, { w: 30, h: 30, torsoW: 10, torsoH: 9, legH: 8, head: 3.5, lean: 2, stride: 2, reach: 6, cloth: '#5a3a28', bloat: 2, variant: 'charger' }, 0);
  // Do tren buf tho (khong finish): finish() nhuom pixel bien thanh shade nen
  // diem chot sung khong con dung mau TOOTH goc nua.
  const tooth = val('#d8d0b0');
  let tMinX = 60, tMaxX = -1, tMinY = 60;
  for (let y = 0; y < 30; y++) for (let x = 0; x < 60; x++) {
    if (g.buf[y * 60 + x] === tooth) { tMinX = Math.min(tMinX, x); tMaxX = Math.max(tMaxX, x); tMinY = Math.min(tMinY, y); }
  }
  console.log(`A119: sung CHARGER tooth x ${tMinX}-${tMaxX}, top y=${tMinY}`);
  assert.ok(tMaxX >= 56, `A119: sung phai vuon toi x>=56 (cu 52), thuc te ${tMaxX}`);
  assert.ok(tMinX <= 24, `A119: sung trai phai vuon toi x<=24, thuc te ${tMinX}`);
  assert.ok(tMinY <= 10, `A119: chot sung phai cao toi y<=10, thuc te ${tMinY}`);
}

// --- Pixel: WISP van ve duoc sau khi sua duoi (khong vo frame) ---
{
  const g = new Pix(24, 32);
  drawWisp(g, 0);
  g.finish();
  let n = 0;
  for (const v of g.buf) if (v) n++;
  console.log(`A118: WISP ${n}px`);
  assert.ok(n > 100, `A118: WISP phai ve duoc (>100px), thuc te ${n}`);
}

// --- Cap de nham van khac >12% (logic check_audit5_roster, opts moi) ---
function maskDrowned(o: DrownedOpts): boolean[][] {
  const g = new Pix(o.w * 2, o.h * 2);
  drawDrowned(g, o, 0);
  const m: boolean[][] = [];
  for (let y = 0; y < o.h * 2; y++) { const row: boolean[] = []; for (let x = 0; x < o.w * 2; x++) row.push(g.buf[y * o.w * 2 + x] !== 0); m.push(row); }
  return m;
}
function maskCrawler(o: { w: number; h: number; body: string; roots?: boolean; bile?: boolean; kind?: 'spitter' | 'stalker' | 'burrower' }): boolean[][] {
  const g = new Pix(o.w * 2, o.h * 2);
  drawCrawler(g, o, 0);
  const m: boolean[][] = [];
  for (let y = 0; y < o.h * 2; y++) { const row: boolean[] = []; for (let x = 0; x < o.w * 2; x++) row.push(g.buf[y * o.w * 2 + x] !== 0); m.push(row); }
  return m;
}
function diffRatio(a: boolean[][], b: boolean[][]): number {
  const W = 80, H = 80;
  const place = (m: boolean[][]) => { const h = m.length, wdt = m[0].length; const ox = Math.floor((W - wdt) / 2), oy = H - h; const out = new Set<string>(); for (let y = 0; y < h; y++) for (let x = 0; x < wdt; x++) if (m[y][x]) out.add(`${ox + x},${oy + y}`); return out; };
  const A = place(a), B = place(b);
  let inter = 0;
  for (const k of A) if (B.has(k)) inter++;
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : 1 - inter / union;
}
const OPTS: Record<string, DrownedOpts> = {
  WALKER: { w: 22, h: 26, torsoW: 6, torsoH: 7, legH: 7, head: 3, lean: 1, stride: 1, reach: 4, cloth: '#55553f', variant: 'walker' },
  RUNNER: { w: 24, h: 26, torsoW: 6, torsoH: 7, legH: 8, head: 2.5, lean: 3, stride: 2, reach: 5, cloth: '#6a3c30', variant: 'runner' },
  GRABBER: { w: 26, h: 28, torsoW: 6, torsoH: 8, legH: 8, head: 2.5, lean: 2, stride: 1, reach: 11, cloth: '#7a8a6a', variant: 'grabber' },
  DIVER: { w: 26, h: 26, torsoW: 7, torsoH: 7, legH: 7, head: 2.5, lean: 2, stride: 1, reach: 4, cloth: '#1e3a5a', variant: 'diver' },
  CHARGER: { w: 30, h: 30, torsoW: 10, torsoH: 9, legH: 8, head: 3.5, lean: 2, stride: 2, reach: 6, cloth: '#5a3a28', bloat: 2, variant: 'charger' },
  TANK: { w: 34, h: 31, torsoW: 12, torsoH: 10, legH: 7, head: 3.5, lean: 1, stride: 1, reach: 5, cloth: '#3e4a52', bloat: 3, net: true, variant: 'tank' },
};
const pairs: [string, string, number][] = [
  ['RUNNER', 'GRABBER', diffRatio(maskDrowned(OPTS.RUNNER), maskDrowned(OPTS.GRABBER))],
  ['CHARGER', 'TANK', diffRatio(maskDrowned(OPTS.CHARGER), maskDrowned(OPTS.TANK))],
  ['WALKER', 'DIVER', diffRatio(maskDrowned(OPTS.WALKER), maskDrowned(OPTS.DIVER))],
  ['STALKER', 'BURROWER', diffRatio(maskCrawler({ w: 26, h: 17, body: '#2f4038', roots: true, kind: 'stalker' }), maskCrawler({ w: 28, h: 18, body: '#4a3826', roots: true, kind: 'burrower' }))],
];
for (const [a, b, d] of pairs) {
  console.log(`G1-04: ${a}-${b} khac ${(d * 100).toFixed(1)}%`);
  assert.ok(d > 0.12, `G1-04: cap ${a}-${b} chi khac ${(d * 100).toFixed(1)}%, can >12%`);
}

// --- So mau rieng / frame khong tang (RUNNER +1 brick, STALKER +1 dau gai WEED_L hien ra) ---
function colorCount(fn: (g: Pix) => void, w: number, h: number): number {
  const g = new Pix(w, h);
  fn(g);
  const s = new Set<number>();
  for (const v of g.buf) if (v) s.add(v);
  return s.size;
}
const EXPECTED_COLORS: [string, number][] = [
  ['WALKER', colorCount((g) => drawDrowned(g, OPTS.WALKER, 0), 44, 52)],
  ['RUNNER', colorCount((g) => drawDrowned(g, OPTS.RUNNER, 0), 48, 52)],
  ['GRABBER', colorCount((g) => drawDrowned(g, OPTS.GRABBER, 0), 52, 56)],
  ['DIVER', colorCount((g) => drawDrowned(g, OPTS.DIVER, 0), 52, 52)],
  ['CHARGER', colorCount((g) => drawDrowned(g, OPTS.CHARGER, 0), 60, 60)],
  ['TANK', colorCount((g) => drawDrowned(g, OPTS.TANK, 0), 68, 62)],
  ['EXPLODER', colorCount((g) => drawDrowned(g, { w: 28, h: 26, torsoW: 8, torsoH: 8, legH: 6, head: 2.5, lean: 1, stride: 1, reach: 4, cloth: '#4e3c2a', bloat: 2, belly: true, variant: 'exploder' }, 0), 56, 52)],
  ['STALKER', colorCount((g) => drawCrawler(g, { w: 26, h: 17, body: '#2f4038', roots: true, kind: 'stalker' }, 0), 52, 34)],
  ['BURROWER', colorCount((g) => drawCrawler(g, { w: 28, h: 18, body: '#4a3826', roots: true, kind: 'burrower' }, 0), 56, 36)],
];
const BASELINE_FRAME_COLORS: Record<string, number> = { WALKER: 16, RUNNER: 17, GRABBER: 16, DIVER: 15, CHARGER: 13, TANK: 17, EXPLODER: 17, STALKER: 14, BURROWER: 14 };
// DIVER 14 -> 15 (sau nghiem thu mat): soc sang FL (= DELTA_PALETTE.drownedFleshLight,
// mau ramp co san, khong phai mau moi — palette tong van 2358) de binh hoi doc ra.
for (const [name, n] of EXPECTED_COLORS) {
  console.log(`mau/frame ${name}: ${n} (khoa ${BASELINE_FRAME_COLORS[name]})`);
  assert.strictEqual(n, BASELINE_FRAME_COLORS[name], `G1-01: ${name} doi so mau rieng ${n} != ${BASELINE_FRAME_COLORS[name]}`);
}

console.log('check_assetsweep_g1: OK');
