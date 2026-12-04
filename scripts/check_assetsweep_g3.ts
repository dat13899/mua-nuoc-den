// Self-check Asset Sweep G3 phase 2 (hieu ung): A301/A303/A304/A317/A328 + P2.
// Khoa: sheet no/cryo du 16 khung co noi dung, lua trai cac khung khac nhau ro,
// pixelfx da wire (sheet duoc game load + blit), khoi khong con fillRect vuong.
// Chay: npx tsx scripts/check_assetsweep_g3.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inflateSync } from 'node:zlib';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const readBuf = (p: string) => fs.readFileSync(root + p);

// --- PNG decoder toi thieu: 8-bit, khong interlace, color type 2 (RGB) / 6 (RGBA)
function decodePng(buf: Buffer): { w: number; h: number; data: Uint8Array } {
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'khong phai PNG');
  let off = 8;
  let w = 0;
  let h = 0;
  let colorType = 0;
  const idat: Buffer[] = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      assert.equal(data[8], 8, 'chi ho tro PNG 8-bit');
      colorType = data[9];
      assert.ok(colorType === 2 || colorType === 6, `color type ${colorType} chua ho tro`);
      assert.equal(data[10], 0, 'compression phai la 0');
      assert.equal(data[11], 0, 'filter method phai la 0');
      assert.equal(data[12], 0, 'chi ho tro PNG khong interlace');
    } else if (type === 'IDAT') {
      idat.push(Buffer.from(data));
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  const ch = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const out = new Uint8Array(w * h * 4);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[pos++];
    const row = raw.subarray(pos, pos + stride);
    pos += stride;
    const prev = y === 0 ? null : out.subarray((y - 1) * w * 4, y * w * 4);
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? out[y * w * 4 + i - ch] : 0;
      const b = prev ? prev[i] : 0;
      const c = i >= ch && prev ? prev[i - ch] : 0;
      let v = row[i];
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      out[y * w * 4 + i] = v;
    }
    if (ch === 3) {
      for (let x = 0; x < w; x++) out[(y * w + x) * 4 + 3] = 255;
    }
  }
  return { w, h, data: out };
}

function frameOpaque(img: { w: number; h: number; data: Uint8Array }, fw: number, fh: number, fi: number, cols: number): number {
  const fx = (fi % cols) * fw;
  const fy = Math.floor(fi / cols) * fh;
  let n = 0;
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      if (img.data[((fy + y) * img.w + fx + x) * 4 + 3] >= 128) n++;
    }
  }
  return n;
}

function frameColors(img: { w: number; h: number; data: Uint8Array }): Set<string> {
  const s = new Set<string>();
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] >= 128) {
      s.add('#' + [img.data[i], img.data[i + 1], img.data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
    }
  }
  return s;
}

function frameDiff(img: { w: number; h: number; data: Uint8Array }, fw: number, fh: number, a: number, b: number, cols: number): number {
  const ax = (a % cols) * fw;
  const ay = Math.floor(a / cols) * fh;
  const bx = (b % cols) * fw;
  const by = Math.floor(b / cols) * fh;
  let n = 0;
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      const ia = ((ay + y) * img.w + ax + x) * 4;
      const ib = ((by + y) * img.w + bx + x) * 4;
      if (img.data[ia] !== img.data[ib] || img.data[ia + 1] !== img.data[ib + 1] || img.data[ia + 2] !== img.data[ib + 2] || img.data[ia + 3] !== img.data[ib + 3]) n++;
    }
  }
  return n;
}

// Ramp da chot (bake_g3.py) — moi pixel trong sheet phai thuoc dung ramp cua no
const FIRE = new Set(['#262422', '#8a3a26', '#a8261a', '#d94a38', '#ee6420', '#ff7a33', '#ffb84d', '#ffd27a', '#fffbe0', '#6a6a62']);
const TOXIC = new Set(['#262422', '#3f6a34', '#22c55e', '#4ade80', '#bef264', '#e2ecd6', '#6a6a62']);
const BLESS = new Set(['#3f6a34', '#5f8e40', '#22c55e', '#4ade80', '#bef264', '#ffd27a', '#e2ecd6', '#fffbe0']);
const CURSE = new Set(['#262422', '#1c1612', '#2a1150', '#6f2cc0', '#9d5cec', '#c084fc', '#e879f9', '#f6eaff']);
const CRYO = new Set(['#e0f2fe', '#7dd3fc', '#38bdf8', '#0e7490', '#262422']);

function checkSheet(file: string, fw: number, fh: number, cols: number, rows: number, ramp: Set<string>, minOpaque: number, label: string) {
  const img = decodePng(readBuf(`public/assets/sheets/${file}`));
  assert.equal(img.w, fw * cols, `${label}: rong sheet sai`);
  assert.equal(img.h, fh * rows, `${label}: cao sheet sai`);
  const counts: number[] = [];
  for (let f = 0; f < cols * rows; f++) {
    const n = frameOpaque(img, fw, fh, f, cols);
    counts.push(n);
    assert.ok(n >= minOpaque, `${label}: khung f${f} chi co ${n} px duc (< ${minOpaque}) — khung trong/tat ngom`);
  }
  const colors = frameColors(img);
  const off = [...colors].filter((c) => !ramp.has(c));
  assert.deepEqual(off, [], `${label}: mau ngoai ramp: ${off.join(', ')}`);
  console.log(`  ${label}: ${cols * rows} khung, opaque/khung ${Math.min(...counts)}-${Math.max(...counts)}, ${colors.size} mau, 0 ngoai ramp`);
  return img;
}

// A303/A304: no + cryo du 16 khung co noi dung (truoc day khung 9-15 trong hoan toan)
const explImg = checkSheet('fx_explosion_sheet.png', 128, 128, 8, 2, FIRE, 40, 'A303 no');
const toxImg = checkSheet('fx_explosion_toxic_sheet.png', 128, 128, 8, 2, TOXIC, 40, 'A303 no doc');
// A6-G#1: no doc KHONG duoc la recolor 1:1 cua no thuong — mask alpha moi khung
// phai khac ro (IoU TB < 0.25, max < 0.4; truoc fix IoU = 1.000 moi khung);
// vet loang xanh phai luu lai tren dat o khung cuoi (f12-15: >= 500 px duc vung y>=96).
function frameMaskIoU(imgA: { w: number; h: number; data: Uint8Array }, imgB: { w: number; h: number; data: Uint8Array }, fw: number, fh: number, fi: number, cols: number): number {
  const ax = (fi % cols) * fw; const ay = Math.floor(fi / cols) * fh;
  let inter = 0; let union = 0;
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    const a = imgA.data[((ay + y) * imgA.w + ax + x) * 4 + 3] >= 128;
    const b = imgB.data[((ay + y) * imgB.w + ax + x) * 4 + 3] >= 128;
    if (a && b) inter++;
    if (a || b) union++;
  }
  return union === 0 ? 1 : inter / union;
}
function frameBottomOpaque(img: { w: number; h: number; data: Uint8Array }, fw: number, fh: number, fi: number, cols: number, y0: number): number {
  const fx = (fi % cols) * fw; const fy = Math.floor(fi / cols) * fh;
  let n = 0;
  for (let y = y0; y < fh; y++) for (let x = 0; x < fw; x++) {
    if (img.data[((fy + y) * img.w + fx + x) * 4 + 3] >= 128) n++;
  }
  return n;
}
{
  const ious: number[] = [];
  for (let f = 0; f < 16; f++) ious.push(frameMaskIoU(toxImg, explImg, 128, 128, f, 8));
  const mean = ious.reduce((s, v) => s + v, 0) / ious.length;
  const max = Math.max(...ious);
  assert.ok(mean < 0.25, `A6-G#1: no doc vs no thuong IoU TB ${mean.toFixed(3)} (>= 0.25) — gan nhu recolor`);
  assert.ok(max < 0.4, `A6-G#1: no doc vs no thuong IoU max ${max.toFixed(3)} (>= 0.4) — co khung trung silhouette`);
  for (let f = 12; f < 16; f++) {
    const n = frameBottomOpaque(toxImg, 128, 128, f, 8, 96);
    assert.ok(n >= 500, `A6-G#1: vet loang khung f${f} chi ${n} px duc vung dat (< 500)`);
  }
  console.log(`  A6-G#1: no doc vs no thuong IoU TB ${mean.toFixed(3)} / max ${max.toFixed(3)}, vet loang f12-15 >= 500 px dat`);
}
checkSheet('fx_cryo_sheet.png', 128, 128, 8, 2, CRYO, 40, 'A304 cryo');
// A328: phuoc/nguyen du 16 khung
checkSheet('fx_bless_sheet.png', 128, 68, 8, 2, BLESS, 40, 'A328 phuoc');
checkSheet('fx_curse_sheet.png', 168, 128, 8, 2, CURSE, 40, 'A328 nguyen');
// A301: lua trai 8 khung, cac khung khac nhau ro (f0 vs f3)
const camp = checkSheet('fx_campfire_sheet.png', 64, 64, 8, 1, FIRE, 100, 'A301 lua trai');
const diff = frameDiff(camp, 64, 64, 0, 3, 8);
assert.ok(diff > 200, `A301: lua trai f0 vs f3 chi khac ${diff} px (<= 200) — cac khung gan nhu giong nhau nhu PNG cu`);
console.log(`  A301: lua trai diff f0-f3 = ${diff} px / 4096`);

// Pixelfx da wire: sheet duoc load trong assets.ts + blit trong particles.ts/terrain.ts
const assets = read('src/assets.ts');
const particles = read('src/particles.ts');
const terrain = read('src/terrain.ts');
const game = read('src/game.ts');
for (const sheet of ['fx_campfire_sheet.png', 'fx_explosion_toxic_sheet.png', 'fx_bless_sheet.png', 'fx_curse_sheet.png']) {
  assert.ok(assets.includes(sheet), `assets.ts chua load ${sheet}`);
}
assert.ok(assets.includes("loadSheet('/assets/sheets/fx_campfire_sheet.png', 64, 64, 8, 1)"), 'lua trai phai load sheet 64x64x8 moi');
assert.ok(particles.includes('vfxSheets.toxic') && particles.includes('vfxSheets.bless') && particles.includes('vfxSheets.curse'), 'renderParticles chua blit sheet toxic/bless/curse');
assert.ok(particles.includes("if (v.kind === 'bless' || v.kind === 'curse') ctx.globalCompositeOperation = 'lighter'"), 'bless/curse phai ve kieu lighter de doc tren nen sang');
assert.ok(game.includes('this.particles.spawnBlessingFx(this.player.x, this.player.y, cursed)'), 'game.ts chua wire spawnBlessingFx khi chon phuoc (applyNightBlessing)');
// Audit-scene2x 1c: 40x40 cu la ti le le (sheet 64 -> 40); ve 1:1 64x64.
assert.ok(terrain.includes('drawSheetFrameBottomAnchored(ctx, sheet, frame, 64, 64, 2)'), 'renderCampfire34 chua ve lua trai 64x64 1:1 (audit-scene2x 1c)');

// A317: khoi mem thay fillRect vuong — hat khoi danh dau smoke, render bang sprite
assert.ok(particles.includes("import { getSmokeSprite } from './atmosphere'"), 'particles.ts chua import getSmokeSprite');
assert.ok((particles.match(/smoke: true/g) ?? []).length >= 2, 'spawnSmokePuff + khoi no phai danh dau smoke: true');
assert.ok(particles.includes('if (p.smoke)') && particles.includes('drawImage(getSmokeSprite()'), 'renderParticles chua ve hat khoi bang sprite mem');
// A302/A305/A329/A312: P2 da lam
assert.ok(read('src/ult_fx.ts').includes('Math.max(5, Math.round(r / 6))'), 'renderFlames chua tang mat do luoi lua (r/6)');
assert.ok(read('src/weather.ts').includes('const step = layer === 2 ? 1 : 2;'), 'vet mua lop gan chua to dac');
assert.ok(read('src/atmosphere.ts').includes('ctx.fillRect(Math.round(f.x), Math.round(f.y), 3, 3);'), 'dom dom chua tang len 3px');
assert.ok(terrain.includes("ctx.globalCompositeOperation = 'lighter'"), 'phan chieu lua trai chua co luot lighter tang sang');

console.log('check_assetsweep_g3 OK: no/cryo/bless/curse du 16 khung, lua trai 8 khung khac nhau, pixelfx da wire, khoi mem, no doc silhouette rieng (A6-G#1)');
