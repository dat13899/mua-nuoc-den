// Self-check: dai dong ho (this.ui.clockLabel, game.ts) khong bao gio sinh ra
// muc '_' hay muc rong, va dai HUD rut gon vua 2 dong trong khung 360px
// (audit 4.7). Ngay 2026-11-30 anh live thay dai hien
// 'NGÀY 1 · Ô ĂN QUAN · LÒ CÒ · ĐÁ GÀ · +11 · VÔ TẬN · _' — mo phong lai
// logic xay chuoi (216 to hop ngay 1 vo tan) + do font VT323 chung minh '_' do
// KHONG phai mot nhan trong chuoi: no la dau '…' cua -webkit-line-clamp: 2
// (VT323 ve '…' bang 3 cham 1,6px, cung khung voi '_', dai ~91 ky tu thi
// 874px trong khi khung song chi ~344px nen luon tran 2 dong).
// Check nay khoa phia chuoi: moi nhan dong ho that deu khong chua '_' va
// khong rong, va logic rut gon (src/clock_label.ts) khong bao gio sinh muc '_'.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_clock_label.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { YARD_GAMES } from '../src/yard_games.ts';
import { shortenClockLabel, isClockStatusPart, HUD_CLOCK_MAX_CHARS } from '../src/clock_label';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const critterSrc = fs.readFileSync(root + 'src/critters.ts', 'utf8');
const LABEL = /^ · [^_]+$/;

// 1. Nhan san lang (that, YARD_GAMES khong import gi nen strip duoc).
assert.ok(YARD_GAMES.length === 20, `YARD_GAMES can 20 tro, thay ${YARD_GAMES.length}`);
for (const def of YARD_GAMES) {
  if (def.clockLabel === null) continue;
  assert.match(def.clockLabel, LABEL, `YARD_GAMES ${def.id} clockLabel chua '_' hoac rong: ${JSON.stringify(def.clockLabel)}`);
  assert.ok(def.clockLabel.slice(3).trim().length > 0, `YARD_GAMES ${def.id} clockLabel ten rong`);
}

// 2. Nhan critter (doc tu source: critters.ts import critter_sprites -> sprite_kit
// dung parameter property nen Node strip-only khong import duoc).
const crMatches = [...critterSrc.matchAll(/clock: ("([^"]*)"|'([^']*)'|null)/g)];
assert.ok(crMatches.length >= 15, `CRITTER_DEFS can >= 15, thay ${crMatches.length}`);
const crLabels = crMatches.map((m) => m[2] ?? m[3] ?? null).filter((c): c is string => c !== null);
assert.ok(crLabels.length >= 11, `CRITTER_DEFS can >= 11 nhan, thay ${crLabels.length}`);
for (const c of crLabels) {
  assert.match(c, LABEL, `CRITTER_DEFS clock chua '_' hoac rong: ${JSON.stringify(c)}`);
  assert.ok(c.slice(3).trim().length > 0, `CRITTER_DEFS clock ten rong: ${JSON.stringify(c)}`);
}

// 3. game.ts phai rut gon dai HUD bang ham thuan (clock_label.ts), giu ban day
// du o clockLabelFull; doan xay clockLabel khong chua ky tu '_' nao.
assert.ok(gameSrc.includes('this.ui.clockLabel = shortenClockLabel(this.ui.clockLabel);'), 'game.ts phai goi shortenClockLabel');
assert.ok(gameSrc.includes('this.ui.clockLabelFull = this.ui.clockLabel;'), 'game.ts phai giu ban day du o clockLabelFull');
const clockSrc = fs.readFileSync(root + 'src/clock_label.ts', 'utf8');
assert.ok(!/'_'/.test(clockSrc), 'clock_label.ts khong duoc chua chuoi ky tu _ (placeholder)');
const start = gameSrc.indexOf('this.ui.clockLabel = (night ?');
assert.ok(start >= 0, 'khong tim thay dong gan this.ui.clockLabel');
const stmtEnd = gameSrc.indexOf(';\n', start);
assert.ok(stmtEnd > start, 'khong tim thay cuoi cau lenh gan clockLabel');
assert.ok(!gameSrc.slice(start, stmtEnd).includes('_'), 'doan xay clockLabel chua ky tu _');

// 4. Rut gon that (audit 4.7): nhan xau nhat vo tan — vua 2 dong (<= 52 ky tu),
// khong cat giua tu, khong mat dau muc, khong con DOI MUA / MUA KHO.
const worstEndless = [
  'ĐÊM 4', 'MÚA LÂN · RỐI NƯỚC', 'HỘI MA · VUA HỘI MA', 'ÔNG TÁO PHÙ HỘ',
  'ĐUA GHE NGO', 'GÁNH CHÈ', 'VÔ TẬN', 'KHÔ', 'ĐỔI MÙA SAU 3 ĐÊM',
  'NƯỚC ĐANG LÊN', 'ỐM ×2', 'CỒN CÁT', 'BÙA ×2', 'KHO 5 LON',
].join(' · ');
const shortWorst = shortenClockLabel(worstEndless);
assert.ok(shortWorst.length <= HUD_CLOCK_MAX_CHARS, `dai xau nhat vo tan ${shortWorst.length} ky tu phai <= ${HUD_CLOCK_MAX_CHARS}: ${shortWorst}`);
assert.ok(!shortWorst.includes('ĐỔI MÙA'), 'dai rut gon khong duoc chua DOI MUA SAU');
assert.ok(!shortWorst.includes('MÙA KHÔ') && !shortWorst.includes('NƯỚC ĐANG'), 'dai rut gon phai dung nhan rut gon');
assert.ok(shortWorst.startsWith('ĐÊM 4'), 'dai rut gon phai giu dau muc');
assert.ok(shortWorst.includes(' · +'), 'dai rut gon phai gom su kien thua vao +N');
for (const p of shortWorst.split(' · ')) {
  assert.notEqual(p, '_', 'dai rut gon sinh muc _');
  assert.notEqual(p, '', 'dai rut gon sinh muc rong');
}
// Nhan trang thai mau van duoc nhan dung.
for (const s of ['VÔ TẬN', 'KHÔ', 'LŨ', 'BÃO', 'ĐỔI MÙA SAU 4 ĐÊM', 'NƯỚC RÒNG', 'ỐM ×2', 'CỒN CÁT', 'BÙA ×2', 'KHO 5 LON']) {
  assert.ok(isClockStatusPart(s), `isClockStatusPart khong nhan trang thai ${s}`);
}
assert.ok(!isClockStatusPart('ĐÁ GÀ'), 'isClockStatusPart khong duoc nhan su kien la trang thai');
// Ngay thuong ngan thi giu 3 su kien dau, thua gom +1, thuy trieu rut gon.
assert.equal(
  shortenClockLabel('NGÀY 1 · Ô ĂN QUAN · LÒ CÒ · ĐÁ GÀ · KÉO CO · NƯỚC RÒNG'),
  'NGÀY 1 · Ô ĂN QUAN · LÒ CÒ · ĐÁ GÀ · +1 · RÒNG',
  'ngay thuong: giu 3 su kien, thua gom +1, thuy trieu rut gon',
);

// 5. Hoi quy loi ngay 1 hien 'ĐỔI MÙA SAU 4 ĐÊM': (nightNumber-1)%3 am khi
// nightNumber=0 vi % JS giu dau am, nen 3-(-1)=4. Cong thuc trong game.ts
// phai cho ra 1..3 voi moi nightNumber 0..30 (ngay 1 ra 3).
const m = gameSrc.match(/const seasonLeft = ([^;]+);/);
assert.ok(m, 'khong tim thay cong thuc seasonLeft');
const seasonExpr = m[1].replace(/this\.nightNumber/g, 'nightNumber');
for (let n = 0; n <= 30; n++) {
  const v = new Function('nightNumber', `return (${seasonExpr});`)(n);
  assert.ok(Number.isInteger(v) && v >= 1 && v <= 3, `seasonLeft=${v} o nightNumber=${n}, cong thuc: ${m[1]}`);
}

// 6. Hoi quy loi mua ra undefined khi nightNumber=0: floor((0-1)/3)=-1,
// index -1 vao mang mua ra undefined, roi roi vao nhanh BAO (bao + tang
// spawn) sai. Chi so phai luon 0..2, dem 0 ra KHO.
const sm = gameSrc.match(/const s = \(\['KHO', 'LU', 'BAO'\] as const\)\[([^\]]+)\];/);
assert.ok(sm, 'khong tim thay cong thuc chi so mua');
const seasons = ['KHO', 'LU', 'BAO'] as const;
for (let n = 0; n <= 30; n++) {
  const idx = new Function('nightNumber', `return (${sm[1].replace(/this\.nightNumber/g, 'nightNumber')});`)(n);
  assert.ok(Number.isInteger(idx) && idx >= 0 && idx <= 2, `chi so mua=${idx} o nightNumber=${n}`);
  assert.ok(seasons[idx] !== undefined, `mua undefined o nightNumber=${n}`);
}

console.log('clock_label OK');
