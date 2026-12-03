// Self-check audit 2.8: dan M79/Railgun/Minigun re lai + AoE/dmg dang tien.
// weapons.ts dung enum value nen khong import truc tiep duoc (strip-only);
// check nay trich so tu source va tinh lai DPS/gia dan.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_weapons.ts
//
// Huong C phase 3 (2026-12-03): DAN 1 LOAI — cac assert gia dan rieng
// tung sung (ammoPackCost/ammoPackAmount) DA XOA: gia do khong con dung
// nua (shop chi ban Dan Thuong $40/100 vien, gia co dinh, xem
// weapon_frames.ts AMMO_COMMON_*). Truong ammoPackCost/ammoPackAmount
// trong WEAPON_DEFINITIONS van ton tai nhu field legacy (khong doc o
// game nua) nen khong xoa field — chi xoa assert gia o day. So goc Lv.1
// (damage/fireRate/bulletsPerShot/AoE) VAN GIU NGUYEN, assert nhu cu.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const src = fs.readFileSync(root + 'src/weapons.ts', 'utf8');
const frames = fs.readFileSync(root + 'src/weapon_frames.ts', 'utf8');

// Cat 1 khoi dinh nghia theo shortName roi doc cac so trong khoi do.
function block(shortName: string): string {
  const i = src.indexOf(`shortName: '${shortName}'`);
  assert.ok(i >= 0, `khong tim thay sung ${shortName}`);
  return src.slice(i, src.indexOf('},', i));
}
function num(b: string, key: string): number {
  const m = b.match(new RegExp(`${key}: ([0-9.]+)`));
  assert.ok(m, `thieu ${key}`);
  return Number(m[1]);
}
const dps = (b: string) => num(b, 'damage') * num(b, 'fireRate') * (b.includes('bulletsPerShot') ? num(b, 'bulletsPerShot') : 1);

const rifle = block('TRƯỜNG');
const m79 = block('M79');
const rail = block('BẮN CÁ');
const mini = block('SÚNG MÁY');

// So goc Lv.1 khong doi (phase 3 chi doi dan/shop, khong doi chi so sung).
assert.equal(num(m79, 'explosiveRadius'), 220, 'AoE M79 phai 220 (truoc 170)');
assert.ok(dps(rail) > dps(rifle), `DPS Railgun ${dps(rail)} phai vuot Sung Truong ${dps(rifle)}`);
assert.ok(dps(mini) > dps(rifle), `DPS Minigun ${dps(mini)} phai cao nhat`);

// Dan 1 loai (phase 3): gia chung $40/100 vien, roi +100/lan, lo ren +150/me.
const constNum = (name: string): number => {
  const m = frames.match(new RegExp(`export const ${name} = ([0-9]+)`));
  assert.ok(m, `thieu hang ${name} trong weapon_frames.ts`);
  return Number(m[1]);
};
assert.equal(constNum('AMMO_COMMON_PRICE'), 40, 'dan thuong $40/goi');
assert.equal(constNum('AMMO_COMMON_PACK'), 100, 'dan thuong 100 vien/goi');
assert.equal(constNum('AMMO_DROP_COUNT'), 100, 'dan roi 100 vien/lan');
assert.equal(constNum('FORGE_AMMO_BATCH'), 150, 'lo ren 1 me +150 dan chung');
assert.equal(constNum('AMMO_COMMON_PRICE') / constNum('AMMO_COMMON_PACK'), 0.4, 'dan thuong $0,40/vien');

console.log('weapons OK');
