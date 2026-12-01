// Self-check: lat tach thu 2 cua audit 10.2 — dat tre/xac ghe/cay da nam trong
// src/run_setup.ts dang ham thuan, Game.startNewRun() chi goi ham.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_run_setup.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const setupSrc = fs.readFileSync(root + 'src/run_setup.ts', 'utf8');
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');

assert.ok(setupSrc.includes('export function placeKids('), 'run_setup phai export placeKids');
assert.ok(setupSrc.includes('export function placeWrecks('), 'run_setup phai export placeWrecks');
assert.ok(setupSrc.includes('export function placeBanyans('), 'run_setup phai export placeBanyans');
assert.ok(gameSrc.includes('placeKids(delta, this.kids, this.plazaSpotClaimed);'), 'startNewRun phai goi placeKids(delta) (7.3: truyen diem dan da dat de tre tranh)');
assert.ok(!setupSrc.includes('Math.min(120, plaza.w * 0.4)'), 'placeKids khong duoc chum tre quanh tam san nua');
assert.ok(setupSrc.includes('delta.plazaCell('), 'placeKids phai dat tre theo o grid');
assert.ok(setupSrc.includes('delta.plazaCellSpot('), 'placeKids phai random tre trong o grid con');
assert.ok(gameSrc.includes('placeWrecks(delta, this.wrecks);'), 'startNewRun phai goi placeWrecks');
assert.ok(gameSrc.includes('placeBanyans(delta, v, this.paddies, this.banyans);'), 'startNewRun phai goi placeBanyans');
assert.ok(!gameSrc.includes('this.wrecks.push('), 'vong dat xac ghe inline phai duoc chuyen het');
assert.ok(!gameSrc.includes('this.banyans.push('), 'vong dat cay da inline phai duoc chuyen het');
assert.ok(!gameSrc.includes('this.kids.push('), 'vong dat tre inline phai duoc chuyen het');

// H8 5.2: khong con ve/gan trung trong startNewRun + renderGroundLayer.
const count = (re) => (gameSrc.match(re) || []).length;
assert.equal(count(/TR\.drawFishTrap\(ctx, this\.fishTrap\.x, this\.fishTrap\.y, true\)/g), 1, 'chi ve fishTrap 1 lan/khung (H8 5.2)');
assert.equal(count(/this\.lotusPond = null;/g), 1, 'lotusPond chi gan null 1 lan (H8 5.2)');
assert.equal(count(/this\.hatWeave = null;/g), 1, 'hatWeave chi gan null 1 lan (H8 5.2)');
assert.equal(count(/this\.riverNet = null;/g), 2, 'riverNet = null chi 2 cho: go luoi + startNewRun (H8 5.2)');
assert.equal(count(/this\.fishTrap = null;/g), 2, 'fishTrap = null chi 2 cho: go bay + startNewRun (H8 5.2)');
// M4 (rebase): startNewRun khong con tham so mapId — guard H8 5.3 (canh bao
// khi mapId la) tro nen vo nghia vi khong con mapId de sai; khoa lai.
assert.ok(!gameSrc.includes('[H8 5.3] startNewRun: mapId'), 'M4: guard mapId H8 5.3 phai da xoa (startNewRun khong con tham so mapId)');
assert.ok(/startNewRun\(\s*\n\s*opId: OperatorId/.test(gameSrc), 'M4: startNewRun chi con (opId, difficulty), khong con mapId');

console.log('run_setup OK');
