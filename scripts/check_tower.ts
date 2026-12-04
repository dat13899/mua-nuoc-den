// Self-check y tuong 10 — Nang cap thap trong: cap thap 1..3 + gia nang cap
// + dan xuyen + trong dong cham quai + E nang cap + prompt.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_tower.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  TOWER_STATS,
  TOWER_LEVELS,
  TOWER_MAX_LEVEL,
  towerLevelStats,
  towerUpgradeCost,
  TOWER_DRUM_SLOW,
  unmannedTowerStats,
} from '../src/tower_stats';
import { guardStats, guardCheerStats } from '../src/folk_roles';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const game = read('src/game.ts');
const terrain = read('src/terrain.ts');
const testScreen = read('src/test_screen.ts');

// 1. Bang cap thap: cap 1 = nen cu, cap sau manh dan, khong doi so cu.
assert.equal(TOWER_MAX_LEVEL, 3, 'thap toi da cap 3');
assert.deepEqual(TOWER_LEVELS[0], { range: 430, fireRate: 7.0, damage: 24, pierce: 0, drum: false }, 'cap 1 = nen thap cu (168 DPS)');
assert.deepEqual(TOWER_LEVELS[1], { range: 490, fireRate: 7.0, damage: 30, pierce: 0, drum: false }, 'cap 2: +60 tam, +25% dmg (210 DPS)');
assert.deepEqual(TOWER_LEVELS[2], { range: 550, fireRate: 7.0, damage: 36, pierce: 1, drum: true }, 'cap 3: +60 tam, +50% dmg, xuyen 1, trong (252 DPS)');
assert.deepEqual(towerLevelStats(0), TOWER_LEVELS[0], 'cap 0 kep ve 1');
assert.deepEqual(towerLevelStats(99), TOWER_LEVELS[2], 'cap 99 kep ve 3');
assert.equal(TOWER_DRUM_SLOW, 0.85, 'trong cham quai 15%');

// 2. Gia nang cap: $ + go lang; tong len cap 3 = $470 + 35 go.
assert.deepEqual(towerUpgradeCost(1), { cash: 120, wood: 8 }, '1->2: $120 + 8 go');
assert.deepEqual(towerUpgradeCost(2), { cash: 200, wood: 12 }, '2->3: $200 + 12 go');
assert.equal(towerUpgradeCost(3), null, 'cap 3 khong nang duoc nua');
assert.equal(towerUpgradeCost(0)?.cash, 120, 'cap 0 tinh nhu cap 1');

// 3. Dan gac cong them TREN nen cap thap — khong hoi quy so cu (check_folk_roles).
assert.deepEqual(guardStats(1), { range: 430, fireRate: 7.0, damage: 24 }, 'gac cap 1 + thap cap 1 = nen cu');
const g31 = guardStats(3);
assert.equal(g31.range, 470, 'gac cap 3 + thap cap 1: tam 470');
assert.ok(Math.abs(g31.damage - 31.2) < 1e-9, 'gac cap 3 + thap cap 1: dmg 31.2 (so cu)');
assert.deepEqual(guardStats(1, 2), { range: 490, fireRate: 7.0, damage: 30 }, 'gac cap 1 + thap cap 2');
const g33 = guardStats(3, 3);
assert.equal(g33.range, 590, 'gac cap 3 + thap cap 3: tam 590');
assert.ok(Math.abs(g33.damage - 46.8) < 1e-9, 'gac cap 3 + thap cap 3: dmg 46.8 (328 DPS)');
assert.ok(guardStats(3, 3).damage * guardStats(3, 3).fireRate > guardStats(1, 1).damage * guardStats(1, 1).fireRate, 'thap cap cao + dan cap cao DPS cao hon');
const cheer33 = guardCheerStats(3, 3);
assert.ok(cheer33.damage * cheer33.fireRate > guardStats(3, 3).damage * guardStats(3, 3).fireRate, 'co vu manh hon gac thuong cung cap');
assert.deepEqual(unmannedTowerStats(1, 3), { range: 550, fireRate: 7.0, damage: 36 }, 'thap trong cap 3');
assert.deepEqual(unmannedTowerStats(2, 1), { range: 430, fireRate: 14, damage: 48 }, 'he so suc manh van nhan toc/dmg');
assert.deepEqual(unmannedTowerStats(1), { range: 430, fireRate: 7.0, damage: 24 }, 'khong truyen cap thap = cap 1 (khong hoi quy)');

// 4. Game noi dung cap thap (khong ghi de bang so literal).
assert.ok(game.includes('t.towerLevel = Math.max(1, Math.min(TOWER_MAX_LEVEL, s.level || 1));'), 'khoi phuc thap gan cap tu save');
assert.ok(game.includes('guardStats(f.level, rec.level ?? 1)'), 'dan gac len thap dung nen cap thap');
assert.ok(game.includes('unmannedTowerStats(mult, t.towerLevel ?? 1)'), 'go dan xuong giu cap thap');
assert.ok(game.includes('guardCheerStats(f ? f.level : 1, t.towerLevel ?? 1)'), 'co vu giu cap thap');
assert.ok(game.includes('if (this.towerDrumSlows(z.x, z.y)) z.speedMultiplier *= TOWER_DRUM_SLOW;'), 'trong cham quai trong updateZombies');
assert.ok(game.includes('private towerDrumSlows(x: number, y: number): boolean'), 'co ham kiem tra vung trong');
assert.ok(game.includes('(t.towerLevel ?? 1) >= TOWER_MAX_LEVEL ? 1 : 0'), 'dan thap cap 3 xuyen 1 con');
assert.ok(game.includes('this.sound.playDrum();'), 'thap cap 3 danh trong khi co quai trong tam');
assert.ok(game.includes('if (this.tryTowerUpgrade()) return;'), 'E nang cap thap o cuoi chuoi E');
assert.ok(game.includes('const promptTower = this.towerUpgradePrompt();'), 'prompt nang cap thap duoc tinh');
assert.ok(game.includes('NÂNG CẤP THÁP LÊN CẤP'), 'prompt co chu NANG CAP THAP');
assert.ok(game.includes('rec.level = lv + 1;'), 'nang cap ghi cap moi vao save');
assert.ok(game.includes('t.towerLevel = lv + 1;'), 'nang cap doi cap thap runtime');
assert.ok(!game.includes('t.damage = 55'), 'khong ghi de damage cu (audit 2.2)');
assert.ok(!game.includes('t.fireRate = 2.4'), 'khong ghi de fireRate cu (audit 2.2)');

// 5. Hinh cap thap: co do cap 2, trong dong + vien vang cap 3, vong trong — chi mau da co.
assert.ok(terrain.includes('private renderTowerLevelExtras'), 'co ham ve diem nhan cap thap');
assert.ok(terrain.includes("r('#c83a2a', 18, -118, 14, 8);"), 'co do cap 2');
assert.ok(terrain.includes("r('#d8d0b0', -22, -54, 8, 8);"), 'mat trong dong cap 3');
assert.ok(terrain.includes("r('#ffd27a', -12, -68, 24, 2);"), 'vien vang cap 3');
assert.ok(terrain.includes('t.drumPulse'), 'vong lan trong duoc ve theo drumPulse');
assert.ok(testScreen.includes('obj_thap_trong_1'), 'man test co thap cap 1');
assert.ok(testScreen.includes('obj_thap_trong_2'), 'man test co thap cap 2');
assert.ok(testScreen.includes('obj_thap_trong_3'), 'man test co thap cap 3');
assert.ok(testScreen.includes('towerLevel: 3'), 'man test truyen cap 3 vao renderTurret34');

console.log('tower OK');
