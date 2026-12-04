// Self-check: man test (F9 / ?test=1[&spawn=id1,id2]).
// - Catalog that (import truc tiep): du 5 nhom (them farm P2), id duy nhat + dung scheme,
//   NPC 8 ten x 5 vai, zombie 15 loai + 2 boss, parseSpawnId dung.
// - game.ts noi F9/?test/?spawn, dung update khi mo, render stage rieng.
// - input.ts co clearPendingRequests (phim trong man test khong ro ra game).
// - test_screen.ts khong luu save (khong meta.save/localStorage), khong hex
//   literal moi (panel/grid dung rgba) de palette audit 0 mau moi.
// Chay: npx tsx scripts/check_test_screen.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEST_CATALOG, parseSpawnId, parseSpawnList } from '../src/test_screen';

const root = new URL('..', import.meta.url).pathname;
const tsSrc = fs.readFileSync(root + 'src/test_screen.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const inputSrc = fs.readFileSync(root + 'src/input.ts', 'utf8');

// 1. Catalog that: >= 100 muc, 5 nhom, id duy nhat, dung scheme.
assert.ok(TEST_CATALOG.length >= 100, `catalog phai >= 100 muc (co ${TEST_CATALOG.length})`);
const ids = TEST_CATALOG.map((i) => i.id);
assert.strictEqual(new Set(ids).size, ids.length, 'id catalog trung nhau');
for (const id of ids) {
  assert.ok(/^(npc|poi|obj|zom|farm)_[a-z0-9_]+$/.test(id), `id sai scheme: ${id}`);
}
for (const g of ['npc', 'poi', 'vat', 'zom', 'farm'] as const) {
  assert.ok(TEST_CATALOG.some((i) => i.group === g), `thieu nhom ${g}`);
}
// Farm P2: o trong + 4 cay + giot nuoc (ve qua ham bake that).
for (const id of ['farm_ruong_trong', 'farm_lua', 'farm_rau', 'farm_cu', 'farm_ot', 'farm_icon_nuoc']) {
  assert.ok(ids.includes(id), `thieu ${id}`);
}
assert.ok((TEST_CATALOG.find((i) => i.id === 'farm_lua')?.frames.length ?? 0) === 3, 'farm_lua phai co 3 frame giai doan');
// NPC: 8 ten x 5 vai = 40.
const names = ['anh_sau', 'co_ba', 'bac_tam', 'chi_tu', 'ong_ba', 'ba_hai', 'chu_bay', 'di_ut'];
const roles = ['canh_gac', 'nong_dan', 'tho', 'buon_ban', 'dan_thuong'];
for (const n of names) for (const r of roles) {
  assert.ok(ids.includes(`npc_${n}_${r}`), `thieu npc_${n}_${r}`);
}
// Zombie: 15 loai + 2 boss.
for (const z of ['walker', 'runner', 'tank', 'exploder', 'spitter', 'stalker', 'summoner', 'swimmer', 'grabber', 'diver', 'climber', 'burrower', 'wisp', 'charger', 'thrower', 'boss', 'boss_overlord']) {
  assert.ok(ids.includes(`zom_${z}`), `thieu zom_${z}`);
}
// Moi muc co ten, kich thuoc, it nhat 1 frame.
for (const it of TEST_CATALOG) {
  assert.ok(it.name.length > 0, `muc ${it.id} thieu ten`);
  assert.ok(it.w > 0 && it.h > 0, `muc ${it.id} thieu kich thuoc`);
  assert.ok(it.frames.length >= 1, `muc ${it.id} thieu frame`);
}

// 2. Spawn URL: parse + auto-place + copy link.
const p1 = parseSpawnId('npc_anh_sau_canh_gac');
assert.ok(p1?.item.id === 'npc_anh_sau_canh_gac' && p1.affix === 'NONE', 'parse npc sai');
const p2 = parseSpawnId('zom_tank_shock');
assert.ok(p2?.item.id === 'zom_tank' && p2.affix === 'SHOCK', 'parse zom_tank_shock sai');
const p3 = parseSpawnId('zom_wisp_shock');
assert.ok(p3?.item.id === 'zom_wisp' && p3.affix === 'NONE', 'WISP phai bo affix');
assert.strictEqual(parseSpawnId('khong_co_id'), undefined, 'id la phai undefined');
const list = parseSpawnList('npc_anh_sau_canh_gac,poi_bep_lua,id_la,zom_boss_overlord');
assert.strictEqual(list.length, 3, `parseSpawnList phai bo id la, giu 3 (co ${list.length})`);
assert.ok(tsSrc.includes('placeAuto('), 'thieu placeAuto (xep luoi tu URL)');
assert.ok(tsSrc.includes('spawnLink('), 'thieu spawnLink (copy link)');
assert.ok(tsSrc.includes('navigator.clipboard'), 'thieu copy clipboard');
assert.ok(tsSrc.includes("params.get('spawn')"), 'thieu doc ?spawn=');
assert.ok(tsSrc.includes("params.has('test')"), 'thieu doc ?test=');

// 3. Dieu khien: ngay/dem, frame, zoom, luoi, xoa.
for (const k of ['toggleNight', 'stepFrame', 'clearAll', 'gridOn', 'this.zoom = 2']) {
  assert.ok(tsSrc.includes(k), `thieu dieu khien ${k}`);
}
// Khong luu save: khong goi meta.save, khong localStorage.
assert.ok(!tsSrc.includes('meta.save'), 'man test khong duoc goi meta.save');
assert.ok(!tsSrc.includes('localStorage'), 'man test khong duoc dung localStorage');
// Khong hex literal moi: file khong chua '#rrggbb'.
assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(tsSrc), 'test_screen.ts chua hex literal (dung rgba)');

// 3b. Dem: glow quai tinh anh phai ve lai SAU lop toi (buoc 9 fix-leftovers:
// Zombie.renderNightGlow ve lai overlay affix alpha 0.55; man test khong goi
// thi 4 affix mo va giong nhau duoi lop toi rgba(8,12,32,0.55)).
assert.ok(tsSrc.includes('renderNightGlow'), 'man test thieu goi renderNightGlow (glow tinh anh dem)');
assert.ok(
  tsSrc.indexOf('renderNightGlow') > tsSrc.indexOf('rgba(8,12,32,0.55)'),
  'renderNightGlow phai goi SAU lop toi ban dem',
);

// 4. Noi vao game.ts.
assert.ok(gameSrc.includes("import { TestScreen } from './test_screen';"), 'game.ts thieu import TestScreen');
assert.ok(gameSrc.includes('testScreen: TestScreen;'), 'game.ts thieu field testScreen');
assert.ok(gameSrc.includes('new TestScreen({'), 'game.ts thieu khoi tao TestScreen');
assert.ok(gameSrc.includes('this.testScreen.openFromUrl();'), 'game.ts thieu openFromUrl (?test=1)');
assert.ok(gameSrc.includes('if (this.testScreen.isOpen) {'), 'loop() thieu nhanh man test');
assert.ok(gameSrc.includes('this.testScreen.update(dt);'), 'loop() thieu testScreen.update');
assert.ok(gameSrc.includes('if (this.testScreen.isOpen || this.state === GameState.PLAYING'), 'loop() thieu render khi man test mo');
assert.ok(gameSrc.includes('this.testScreen.renderStage(ctx, virtW, virtH, useGl);'), 'render() thieu renderStage');
assert.ok(gameSrc.includes('this.presentScene(useGl);'), 'render() thieu presentScene');
assert.ok(gameSrc.includes('nightAmount = this.testScreen.isNight ? 1 : 0'), 'render() thieu nightAmount theo man test');
// F9: TestScreen tu lang nghe keydown.
assert.ok(tsSrc.includes("e.code === 'F9'"), 'TestScreen thieu phim F9');

// 4b. Dialog modal: man test mo phai dong tam dialog (khong thi trang inert,
// nuot het click) + mo lai khi dong; portrait gate khong mo khi dang test.
assert.ok(tsSrc.includes('suspendDialogs()'), 'TestScreen thieu suspendDialogs');
assert.ok(tsSrc.includes('restoreDialogs()'), 'TestScreen thieu restoreDialogs');
assert.ok(gameSrc.includes('!this.testScreen.isOpen && (this.state === GameState.PAUSED'), 'portrait gate phai tru man test');

// 5. input.ts: clearPendingRequests.
assert.ok(inputSrc.includes('clearPendingRequests(): void'), 'input.ts thieu clearPendingRequests');
assert.ok(tsSrc.includes('clearPendingRequests()'), 'TestScreen thieu goi clearPendingRequests');

console.log(`test_screen OK (${TEST_CATALOG.length} muc catalog)`);
