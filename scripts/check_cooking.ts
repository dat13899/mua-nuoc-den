// Self-check audit 2.6 (cach 1: buff theo nhom mon): moi nhom mon co buff dem rieng.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_cooking.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DISHES, dishBuffFor } from '../src/cooking.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');

// Nhom ban sao cu (mon dung CA, belly 55 hp 15/20) gio deu co buff rieng.
const fishDishes = DISHES.filter((d) => d.use.CA);
assert.ok(fishDishes.length >= 20, `phai co >=20 mon dung CA, thay ${fishDishes.length}`);
for (const d of fishDishes) {
  assert.ok(dishBuffFor(d), `${d.name} (mon ca) phai co buff nhom`);
}
// Moi nhom 1 buff khac nhau, dung so lieu goi y.
const byName = (name: string) => DISHES.find((d) => d.name === name)!;
assert.deepEqual(dishBuffFor(byName('Canh chua cá lóc với cơm'))?.effects, { fearMult: 0.7 }, 'Canh chua: khang so (fear x0,7)');
assert.deepEqual(dishBuffFor(byName('Cá kho tộ với cơm trắng'))?.effects, { damageMult: 1.1 }, 'Ca kho: +10% dmg');
assert.deepEqual(dishBuffFor(byName('Cá nướng lá lốt'))?.effects, { moveSpeedMult: 1.1 }, 'Ca nuong: +10% toc chay');
assert.deepEqual(dishBuffFor(byName('Lẩu cá kèo rau đắng'))?.effects, { moveSpeedMult: 1.1 }, 'Lau: +10% toc chay');
assert.deepEqual(dishBuffFor(byName('Chè hạt sen nước cốt dừa'))?.effects, { dmgTakenMult: 0.9 }, 'Che: sat thuong nhan -10%');
assert.deepEqual(dishBuffFor(byName('Gỏi cá diếp cá'))?.effects, { honMult: 1.2 }, 'Goi: Hon roi +20%');
assert.equal(dishBuffFor(byName('Trứng luộc')), null, 'mon khong thuoc nhom buff thi khong co buff');
// It nhat 5 loai hieu qua khac nhau tren toan bo thuc don.
const keys = new Set<string>();
for (const d of DISHES) {
  const b = dishBuffFor(d);
  if (b) for (const k of Object.keys(b.effects)) keys.add(k);
}
assert.ok(keys.size >= 5, `phai co >=5 loai buff khac nhau, thay ${[...keys]}`);
// Game noi: nau xong gan buff cho dem nay, gop vao nightBlessingEffects, reset khi run moi.
assert.ok(game.includes('private dishBuff: Partial<BlessingEffects> | null = null;'), 'game thieu field dishBuff');
assert.ok(game.includes('this.dishBuffNight = this.nightNumber;'), 'nau xong phai gan dishBuffNight = dem nay');
assert.ok(game.includes('const dish = this.dishBuff && this.dishBuffNight === this.nightNumber ? this.dishBuff : null;'), 'nightBlessingEffects phai het buff khi sang dem moi');
assert.ok(game.includes('this.dishBuff = null;\n    this.dishBuffNight = -1;'), 'startNewRun phai reset dishBuff');
assert.ok(game.includes('${buff.label}'), 'thong bao nau xong phai ghi buff');

console.log('cooking OK');
