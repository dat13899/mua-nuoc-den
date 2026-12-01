// Self-check: dan co broadphase theo bbox doan dan (audit 6.6).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_audit_perf.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const game = fs.readFileSync(root + 'src/game.ts', 'utf8');

assert.ok(
  game.includes('const segMinX = Math.min(b.prevX, b.x);'),
  'updateBullets phai tinh bbox doan dan (segMinX) 1 lan/vien',
);
assert.ok(
  game.includes('if (wall.x > segMaxX || wall.x + wall.width < segMinX'),
  'vong walls phai loc bbox truoc khi segmentIntersectsRect',
);
assert.ok(
  game.includes('if (bar.x > segMaxX || bar.x + bar.width < segMinX'),
  'vong barricades phai loc bbox truoc khi segmentIntersectsRect',
);
assert.ok(
  game.includes('if (car.x > segMaxX || car.x + car.width < segMinX'),
  'vong carWrecks phai loc bbox truoc khi segmentIntersectsRect',
);
assert.ok(
  game.includes('if (barrel.x + br < segMinX || barrel.x - br > segMaxX'),
  'vong barrels phai loc bbox truoc khi segmentIntersectsCircle',
);
assert.ok(
  game.includes('Math.abs(t.x - midX) <= segHalfLen + 12'),
  '.find den phai loc khoang cach truoc khi segmentIntersectsCircle',
);


// --- 6.7: he so moi truong zombie cache 0.25s/con
const zombie = fs.readFileSync(root + 'src/zombie.ts', 'utf8');
assert.ok(zombie.includes('envStamp: number = -1;'), 'Zombie phai co envStamp cache moi truong');
assert.ok(game.includes('if (this.runClock - z.envStamp >= 0.25)'), 'updateZombies phai refresh env moi 0.25s');
assert.ok(game.includes('z.speedMultiplier = z.envMult;'), 'speedMultiplier phai lay tu env cache');
assert.ok(!game.includes('z.speedMultiplier = Math.min(this.terrain.getMudSlowFactor(z.x, z.y), zChem.speedMult);'), 'khong tinh mud/chem moi khung nua');
assert.ok(game.includes('z.envChemFire'), 'doChemTick phai dung chem da cache');


// --- 6.8: DepthQueue chi sort item song
const depth = fs.readFileSync(root + 'src/depth_renderer.ts', 'utf8');
assert.ok(depth.includes('arr.length = n;'), 'sortAndIterate phai thu mang ve count truoc khi sort');
assert.ok(!depth.includes('arr[i].sortY = Infinity;'), 'khong danh dau Infinity slot thua roi sort ca mang nua');
assert.ok(depth.includes('smallFrames > 600'), 'phai thu mang khi count nho hon nhieu trong nhieu khung');


// --- 6.10: cay parallax + cap foreground bake thanh sprite
assert.ok(depth.includes('ensurePineSprites'), 'parallax phai bake sprite cay thong');
assert.ok(depth.includes('ctx.drawImage(sp, sx, baseH2 - sp.height);'), 'lop giua phai ve cay bang drawImage sprite');
assert.ok(!depth.includes('ctx.fillRect(sx + 7 - Math.floor(w * 0.5), baseH2 - h + row, w, 1);'), 'khong ve cay tung hang fillRect moi khung nua (vong bake 1 lan thi van co)');
assert.ok(depth.includes('ensureCableSprite'), 'cap foreground phai bake thanh sprite');


// --- 6.11: renderWater tra mat na o thay vi depthAt moi o
const delta = fs.readFileSync(root + 'src/delta_world.ts', 'utf8');
assert.ok(delta.includes('private waterCellDepth: Float32Array | null = null;'), 'phai co mat na do sau theo o 48x16');
assert.ok(delta.includes('const depth = this.cellDepth(gx, y);'), 'shimmer phai tra cellDepth thay vi depthAt');
// P3: dai song liem thay bot cham — doc do sau truc tiep tu waterElev
// (baked san, O(1) moi cell) thay vi cellDepth; van cam depthAt moi o.
assert.ok(
  delta.includes('const depth = this.cellDepth(x, y);') || delta.includes('lineNow - lapElev[gi]'),
  'bot/song liem phai tra do sau theo o (cellDepth hoac waterElev bake san) thay vi depthAt',
);
assert.ok(!delta.includes('const depth = this.depthAt(gx, y);') && !delta.includes('const depth = this.depthAt(x, y);'), 'renderWater khong goi depthAt cho shimmer/bot nua');


// --- 10.3: code chet da xoa khong duoc quay lai
const kin = fs.readFileSync(root + 'src/kinematics.ts', 'utf8');
const types = fs.readFileSync(root + 'src/types.ts', 'utf8');
const folk = fs.readFileSync(root + 'src/folk_roles.ts', 'utf8');
const events = fs.readFileSync(root + 'src/events.ts', 'utf8');
const big = fs.readFileSync(root + 'src/bigupdate.ts', 'utf8');
const deltaWorld = fs.readFileSync(root + 'src/delta_world.ts', 'utf8');
assert.ok(!kin.includes('LowerBodyRig'), 'LowerBodyRig chet phai giu xoa');
assert.ok(!types.includes('TerrainProp'), 'TerrainProp chet phai giu xoa');
assert.ok(!folk.includes('folkAtPost'), 'folkAtPost chet phai giu xoa');
assert.ok(!events.includes('dawn:') && !events.includes('dusk:'), 'event dawn/dusk chet phai giu xoa');
assert.ok(!big.includes('hasRogueGun') && !big.includes('hasRogueCharm'), 'hasRogueGun/hasRogueCharm chet phai giu xoa');
assert.ok(!deltaWorld.includes('export const HOUSES'), 'HOUSES chet phai giu xoa khoi src');
assert.ok(game.includes('hasRogueDog(this.meta.data.meta,'), 'game.ts phai dung hasRogueDog thay check inline');
assert.ok(game.includes('isRogueCharmEquipped(this.meta.data.meta,'), 'game.ts phai dung isRogueCharmEquipped thay check inline');


// --- 10.4: cay trong ve/bong bang 1 vong for qua CROPS, khong viet tay tung cay
assert.ok(!game.includes('crops.renderOne('), 'game.ts khong con renderOne tung cay (10.4)');
assert.ok(!game.includes('crops.shadowOne('), 'game.ts khong con shadowOne tung cay (10.4)');
assert.ok(game.includes('this.crops.renderAll('), 'game.ts phai ve cay bang renderAll');
assert.ok(game.includes('this.crops.shadowAll('), 'game.ts phai do bong cay bang shadowAll');
const crops = fs.readFileSync(root + 'src/crops.ts', 'utf8');
assert.ok(crops.includes('for (const def of CROPS) this.renderOne(def.id'), 'renderAll phai lap qua CROPS');
assert.ok(crops.includes('for (const def of CROPS) this.shadowOne(def.id'), 'shadowAll phai lap qua CROPS');


// --- 10.5: chuoi prompt chi tinh cua/ghe/dan 1 lan/khung
assert.ok(!game.includes('this.doors.indexOf(this.nearDoor()!)'), 'chuoi prompt khong con indexOf(nearDoor) lap lai (10.5)');
assert.ok(game.includes('const promptDoor = this.nearDoor();'), 'chuoi prompt phai tinh nearDoor 1 lan');
assert.ok(game.includes('const promptDoorIdx = promptDoor ? this.doors.indexOf(promptDoor) : -1;'), 'chuoi prompt phai tinh promptDoorIdx 1 lan');
assert.ok(game.includes('const promptWreck = this.nearWreck();'), 'chuoi prompt phai tinh nearWreck 1 lan');
assert.ok(game.includes("const anyoneAlive = this.people.some((v) => v.state !== 'TAKEN');"), 'chuoi prompt phai tinh anyoneAlive 1 lan');
assert.ok((game.match(/this\.nearDoor\(\)/g) || []).length === 2, 'toan file chi con 2 lan goi nearDoor() (dong 9275 + promptDoor)');


// --- 10.6: phuoc dem 1 object delta + cache effects; postLabel 1 bang o bigupdate
assert.ok(!game.includes('blessingDmgDelta') && !game.includes('blessingRofDelta') && !game.includes('blessingMaxHpDelta'), '3 field delta roi phai bien mat (10.6)');
assert.ok(game.includes('private blessingApplied: { dmg: number; rof: number; maxHp: number } | null = null;'), 'phuoc phai nam 1 object blessingApplied');
assert.ok(game.includes('if (this.blessingApplied) this.clearNightBlessing();'), 'applyNightBlessing phai go cu truoc khi ap moi');
assert.ok(game.includes('this.blessingApplied = { dmg, rof, maxHp };'), 'apply phai luu ca 3 delta vao 1 object');
assert.ok(game.includes('private blessingEffectsCache'), 'nightBlessingEffects phai co cache');
assert.ok(big.includes('BUILD_POST_NAME'), 'ten cho lam viec phai nam o bigupdate (10.6)');
assert.ok(big.includes('export function postLabel'), 'postLabel phai o bigupdate');
assert.ok(!folk.includes('export function postLabel'), 'postLabel khong con o folk_roles');

console.log('audit_perf 6.6-6.11 + 10.3-10.6 OK');

// --- Audit 5 E#1: ruong lua phai ve qua ban bake (1 drawImage/o/khung) chu
// khong ve truc tiep (~6k fillRect/o/khung — nut that lon nhat, ~70% tong
// fillRect scene). renderPaddy chi duoc goi ben trong ham bake.
const paddies = fs.readFileSync(root + 'src/paddies.ts', 'utf8');
assert.ok(game.includes('renderPaddyBaked(ctx, pd, this.runClock'), 'vong render phai ve ruong bang renderPaddyBaked');
assert.ok(!game.includes('renderPaddy(ctx, pd,'), 'vong render khong duoc ve ruong truc tiep bang renderPaddy');
assert.ok(paddies.includes('export function renderPaddyBaked'), 'paddies.ts phai co renderPaddyBaked');
assert.ok(paddies.includes('PADDY_SPRITE_MAX'), 'cache sprite ruong phai co cap so luong (LRU)');
assert.ok(paddies.includes('Math.floor(time * 8)'), 'pha dao dong ruong phai luong tu hoa de tai dung sprite');

console.log('audit_perf E#1 paddy bake OK');

// --- Audit 5 E#2: bundle phai tach chunk theo he (khong con 1 chunk duy nhat).
// Chunk chinh van >500 kB do game.ts (685 kB minify) — xem ghi chu trong
// vite.config.ts; chi khoa rang manualChunks ton tai va tach du cac he.
const viteConfig = fs.readFileSync(root + 'vite.config.ts', 'utf8');
assert.ok(viteConfig.includes('manualChunks'), 'vite.config.ts phai co manualChunks (E#2)');
for (const name of ['farm', 'ui', 'world', 'sprites', 'audio', 'side']) {
  assert.ok(viteConfig.includes(`'${name}'`), `manualChunks phai co chunk '${name}' (E#2)`);
}

console.log('audit_perf E#2 manualChunks OK');
