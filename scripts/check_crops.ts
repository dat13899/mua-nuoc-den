// Self-check audit 2.7: 4 cay co hieu qua dac biet.
// crops.ts keo theo sprite_kit (parameter property) nen khong import truc tiep
// duoc (strip-only); check nay assert tren source.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_crops.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const cropsSrc = read('src/crops.ts');
const game = read('src/game.ts');

// 4 cay moi co trong CropId + bang CROPS, moi cay 1 special khac nhau.
for (const [id, special] of [
  ['ngaiCuu', 'WARD'],
  ['vanTho', 'FLOWER'],
  ['nhanLong', 'CALM'],
  ['khoQuaRung', 'HEAL'],
] as const) {
  assert.ok(cropsSrc.includes(`"${id}"`), `CropId thieu ${id}`);
  assert.ok(cropsSrc.includes(`{ id: "${id}"`), `CROPS thieu ${id}`);
  assert.ok(cropsSrc.includes(`special: "${special}"`), `${id} phai co special ${special}`);
}
assert.equal((cropsSrc.match(/special: "(WARD|CALM|HEAL|FLOWER)"/g) ?? []).length, 4, 'phai co dung 4 cay dac biet');
// Hang so tru ma.
assert.ok(cropsSrc.includes('export const WARD_RADIUS = 260;'), 'ban kinh tru ma 260');
assert.ok(cropsSrc.includes('export const WARD_SLOW = 0.75;'), 'quai trong vung tru cham 25%');
// Hieu qua an: nhan long bot 15 so, kho qua rung +15 mau.
assert.ok(cropsSrc.includes("if (def.special === 'CALM') ctx.calmFear(15);"), 'an nhan long phai bot 15 so');
assert.ok(cropsSrc.includes("if (def.special === 'HEAL') ctx.player.health = Math.min(ctx.player.maxHealth, ctx.player.health + 15);"), 'an kho qua rung phai +15 mau');
// Van tho: hai ra flowers, 2 bong/lan, toi da 10.
assert.ok(cropsSrc.includes('carried: "flowers"'), 'van tho hai ra flowers');
assert.ok(cropsSrc.includes('stock: "flowers", harvest: 2'), 'van tho hai 2 bong/lan');
assert.ok(cropsSrc.includes('wardSpots()'), 'CropSystem phai co wardSpots()');
assert.ok(cropsSrc.includes('renderAll(') && cropsSrc.includes('for (const def of CROPS) this.renderOne(def.id'), 'renderAll phai lap qua CROPS (audit 10.4)');
assert.ok(cropsSrc.includes('shadowAll(') && cropsSrc.includes('for (const def of CROPS) this.shadowOne(def.id'), 'shadowAll phai lap qua CROPS (audit 10.4)');
// Game noi du 4 diem cho moi cay moi.
for (const id of ['ngaiCuu', 'vanTho', 'nhanLong', 'khoQuaRung']) {
  assert.ok(game.includes(`spawnOne('${id}'`), `game phai spawnOne ${id}`);
  assert.ok(game.includes('this.crops.renderAll('), 'game phai ve cay bang renderAll (audit 10.4)');
  assert.ok(game.includes(`onDawnOne('${id}'`), `game phai onDawnOne ${id}`);
  assert.ok(game.includes(`tryOne('${id}'`), `game phai tryOne ${id}`);
}
assert.ok(game.includes('const wards = this.crops.wardSpots();'), 'updateZombies phai lay wardSpots 1 lan/khung');
assert.ok(game.includes('z.speedMultiplier *= WARD_SLOW;'), 'quai trong vung tru phai cham lai');
assert.ok(game.includes("this.crops.carried('flowers') >= 2"), 'cung sao phai nhan 2 bong van tho thay $15');
assert.ok(game.includes("this.crops.addCarried('flowers', -2);"), 'cung sao bang hoa phai tru 2 bong');
assert.ok(game.includes('calmFear: (n) => {'), 'cropCtx phai noi calmFear');

console.log('crops OK');
