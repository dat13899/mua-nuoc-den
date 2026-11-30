// Self-check: dai dong ho (this.ui.clockLabel, game.ts) khong bao gio sinh ra
// muc '_' hay muc rong. Ngay 2026-11-30 anh live thay dai hien
// 'NGÀY 1 · Ô ĂN QUAN · LÒ CÒ · ĐÁ GÀ · +11 · VÔ TẬN · _' — mo phong lai
// logic xay chuoi (216 to hop ngay 1 vo tan) + do font VT323 chung minh '_' do
// KHONG phai mot nhan trong chuoi: no la dau '…' cua -webkit-line-clamp: 2
// (VT323 ve '…' bang 3 cham 1,6px, cung khung voi '_', dai ~91 ky tu thi
// 874px trong khi khung song chi ~344px nen luon tran 2 dong).
// Check nay khoa phia chuoi: moi nhan dong ho that deu khong chua '_' va
// khong rong, va logic cat 3 su kien + gom '+N' khong bao gio sinh muc '_'.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_clock_label.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { YARD_GAMES } from '../src/yard_games.ts';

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

// 3. Doan xay + cat clockLabel trong game.ts (tu dong gan den join cuoi):
// khong co ky tu '_' nao — neu sau nay ai them placeholder '_' o day thi
// check nay rot truoc khi no len duoc man hinh.
const start = gameSrc.indexOf('this.ui.clockLabel = (night ?');
assert.ok(start >= 0, 'khong tim thay dong gan this.ui.clockLabel');
const end = gameSrc.indexOf(".join(' · ');", start);
assert.ok(end > start, 'khong tim thay dong join ket thuc cat clockLabel');
const slice = gameSrc.slice(start, end);
assert.ok(!slice.includes('_'), 'doan xay + cat clockLabel chua ky tu _');

// 4. Mo phong logic cat (dung regex + thu tu nhu game.ts) tren tap muc xau
// nhat: tat ca nhan that (san lang + critter + literal trong template) cong
// cac muc trang thai — khang dinh khong muc nao hien ra la '_' hay ''.
const hudIsStatus = (p: string) => /^(VÔ TẬN|MÙA |ĐỔI MÙA|NƯỚC |ỐM ×|CỒN CÁT|BÙA ×|KHO )/.test(p);
const parts = new Set<string>();
for (const def of YARD_GAMES) if (def.clockLabel) parts.add(def.clockLabel.slice(3));
for (const c of crLabels) parts.add(c.slice(3));
for (const m of slice.matchAll(/' · ([^']*)'/g)) {
  for (const p of m[1].replace(/\$\{[^}]*\}/g, '9').split(' · ')) if (p.trim()) parts.add(p.trim());
}
const statusSamples = ['VÔ TẬN', 'MÙA KHÔ', 'ĐỔI MÙA SAU 4 ĐÊM', 'NƯỚC RÒNG', 'ỐM ×2', 'CỒN CÁT', 'BÙA ×2', 'KHO 5 LON'];
for (const s of statusSamples) {
  assert.ok(hudIsStatus(s), `regex hudIsStatus khong nhan trang thai ${s}`);
  parts.add(s);
}
const full = ['NGÀY 1', ...parts].join(' · ');
const hudParts = full.split(' · ');
const hudStatusParts = hudParts.slice(1).filter(hudIsStatus);
const hudEventParts = hudParts.slice(1).filter((p) => !hudIsStatus(p));
const hudShownEvents = hudEventParts.slice(0, 3);
const hudHiddenCount = hudEventParts.length - hudShownEvents.length;
const short = [hudParts[0], ...hudShownEvents, ...(hudHiddenCount > 0 ? [`+${hudHiddenCount}`] : []), ...hudStatusParts].join(' · ');
for (const p of short.split(' · ')) {
  assert.notEqual(p, '_', 'dai rut gon sinh muc _');
  assert.notEqual(p, '', 'dai rut gon sinh muc rong');
}
assert.ok(short.includes('+'), 'dai rut gon mat muc +N gom su kien an');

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
