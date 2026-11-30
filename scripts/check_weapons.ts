// Self-check audit 2.8: dan M79/Railgun/Minigun re lai + AoE/dmg dang tien.
// weapons.ts dung enum value nen khong import truc tiep duoc (strip-only);
// check nay trich so tu source va tinh lai DPS/gia dan.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_weapons.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const src = fs.readFileSync(root + 'src/weapons.ts', 'utf8');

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
const costPerShot = (b: string) => num(b, 'ammoPackCost') / num(b, 'ammoPackAmount');

const rifle = block('TRƯỜNG');
const shotgun = block('HOA CẢI');
const m79 = block('M79');
const rail = block('BẮN CÁ');
const mini = block('SÚNG MÁY');

// M79: dan $30/6 vien, AoE 220.
assert.equal(num(m79, 'ammoPackCost'), 30, 'dan M79 phai $30/6 vien');
assert.equal(num(m79, 'ammoPackAmount'), 6, 'dan M79 6 vien/goi');
assert.ok(costPerShot(m79) < costPerShot(shotgun) * 3, `dan M79 $${costPerShot(m79).toFixed(1)}/vien phai re hon truoc nhieu (shotgun $${costPerShot(shotgun).toFixed(1)}/vien)`);
assert.equal(num(m79, 'explosiveRadius'), 220, 'AoE M79 phai 220 (truoc 170)');
// Railgun: dan $40/14 vien, DPS vuot Sung Truong.
assert.equal(num(rail, 'ammoPackCost'), 40, 'dan Railgun phai $40/14 vien');
assert.equal(num(rail, 'ammoPackAmount'), 14, 'dan Railgun 14 vien/goi');
assert.ok(costPerShot(rail) < costPerShot(rifle) * 5, `dan Railgun $${costPerShot(rail).toFixed(1)}/vien phai re hon truoc nhieu`);
assert.ok(dps(rail) > dps(rifle), `DPS Railgun ${dps(rail)} phai vuot Sung Truong ${dps(rifle)}`);
// Minigun: dan $80/200 vien -> $8,4/giay bop co (truoc $12,6/giay).
assert.equal(num(mini, 'ammoPackCost'), 80, 'dan Minigun phai $80/200 vien');
const burnPerSec = costPerShot(mini) * num(mini, 'fireRate');
assert.ok(burnPerSec < 10, `Minigun dot $${burnPerSec.toFixed(1)}/giay phai < $10/giay (truoc $12,6)`);
assert.ok(dps(mini) > dps(rifle), `DPS Minigun ${dps(mini)} phai cao nhat`);

console.log('weapons OK');
