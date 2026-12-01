// Self-check: he EXP moi H6 — duong cong, 9 nguon, ky luc save, thanh EXP DOM.
// - Duong cong that: need(L) = 150 + 75*(L-1) (Character.need), tich luy 1500 EXP -> cap 6.
// - Character tao trong moi run (bo guard endless); gainXp tap trung xpRank;
//   9 nguon deu qua gainXp; addDeed() la cho duy nhat cong duc (11 cho goi).
// - MetaSaveData co playerBestLevel/playerTotalLevels, migrateSave mac dinh.
// - syncExpBar() guard null (#expbar do D1 tao); thanh canvas an khi co DOM.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_hud_exp.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Character } from '../src/character';
import { migrateSave } from '../src/meta';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const typesSrc = fs.readFileSync(root + 'src/types.ts', 'utf8');

// --- 1. Duong cong that (dung class that, khong phai so chep tay) ---
const c = new Character();
const needs: number[] = [];
for (let lv = 1; lv <= 6; lv++) { c.level = lv; needs.push(c.need); }
assert.deepEqual(needs, [150, 225, 300, 375, 450, 525], `need(L) phai la 150+75*(L-1), thay ${needs}`);
const c2 = new Character();
const up = c2.gain(1500);
assert.equal(c2.level, 6, `gain(1500) tu cap 1 phai len cap 6, thay cap ${c2.level}`);
assert.equal(up, 5, `gain(1500) phai len 5 cap, thay ${up}`);
assert.equal(c2.points, 15, `5 cap phai +15 diem thuoc tinh, thay ${c2.points}`);
assert.equal(c2.skillPoints, 4, `cap 2/4/6 phai +3 diem ky nang (1 co san + 3), thay ${c2.skillPoints}`);
assert.equal(c2.xp, 0, `1500 EXP vua du cap 6, du phai 0, thay ${c2.xp}`);
const c3 = new Character();
c3.gain(1600);
assert.equal(c3.level, 6, 'gain(1600) phai cap 6');
assert.equal(c3.xp, 100, 'gain(1600) phai du 100 EXP o cap 6');

// --- 2. Character moi run: bo guard endless ---
assert.ok(!gameSrc.includes('this.character = this.endless'), 'con guard endless o cho tao Character');
assert.ok(gameSrc.includes('this.character = new Character();'), 'thieu tao Character moi run');

// --- 3. gainXp tap trung: xpRank trong gainXp, khong con o cho goi cu ---
const gainStart = gameSrc.indexOf('private gainXp(');
assert.ok(gainStart >= 0, 'khong tim thay gainXp');
const gainEnd = gameSrc.indexOf('private syncExpBar(', gainStart);
assert.ok(gainEnd > gainStart, 'khong tim thay syncExpBar sau gainXp');
const gainBody = gameSrc.slice(gainStart, gainEnd);
assert.ok(gainBody.includes('xpRank'), 'gainXp phai nhan xpRank cho moi nguon');
assert.ok(gainBody.includes("addHon(10, 'level')"), 'gainXp phai +10 Hon moi cap 5');
assert.ok(gainBody.includes('playerBestLevel'), 'gainXp phai cap nhat playerBestLevel');
assert.ok(gainBody.includes('playerTotalLevels'), 'gainXp phai cap nhat playerTotalLevels');
assert.ok(!gameSrc.includes('gainXp(Math.max(2, z.config.cashValue * 0.6) * (1 +'), 'cho goi ha quai con tu nhan xpRank (trung 2 lan)');
assert.ok(!gameSrc.includes('gainXp((50 + this.nightNumber * 15) * (1 +'), 'cho goi binh minh con tu nhan xpRank (trung 2 lan)');

// --- 4. 9 nguon EXP deu qua gainXp ---
for (const [tag, re] of [
  ['ha quai', /gainXp\(Math\.max\(2, z\.config\.cashValue \* 0\.6\)\)/],
  ['binh minh', /gainXp\(50 \+ this\.nightNumber \* 15\)/],
  ['dare', /gainXp\(60 \+ this\.nightNumber \* 10\)/],
  ['nho viec +25', /gainXp\(25\)/],
  ['qua chuong +150', /gainXp\(150\)/],
  ['cong duc +20', /gainXp\(20\)/],
  ['nhat ky +15', /gainXp\(15\)/],
  ['manh ban do +30', /gainXp\(30\)/],
  ['thanh tich +50', /gainXp\(50\)/],
] as const) assert.ok(re.test(gameSrc), `thieu nguon EXP: ${tag}`);

// --- 5. addDeed(): cho duy nhat cong duc ---
assert.ok(gameSrc.includes('private addDeed()'), 'thieu ham addDeed()');
assert.equal((gameSrc.match(/this\.deeds\+\+;/g) || []).length, 1, 'chi duoc 1 this.deeds++ (nam trong addDeed), con lai phai goi addDeed()');
assert.equal((gameSrc.match(/this\.addDeed\(\);/g) || []).length, 11, 'phai co 11 cho goi addDeed()');
assert.ok(!gameSrc.includes('this.deeds++') || gameSrc.indexOf('private addDeed()') < gameSrc.indexOf('this.deeds++;'), 'deeds++ duy nhat phai nam trong addDeed()');

// --- 6. Save: 2 field ky luc + migrate mac dinh ---
assert.ok(typesSrc.includes('playerBestLevel: number;'), 'types.ts thieu playerBestLevel');
assert.ok(typesSrc.includes('playerTotalLevels: number;'), 'typesSrc thieu playerTotalLevels');
const fresh = migrateSave({}, 0).data;
assert.equal(fresh.playerBestLevel, 1, 'save moi playerBestLevel phai 1');
assert.equal(fresh.playerTotalLevels, 0, 'save moi playerTotalLevels phai 0');
const kept = migrateSave({ playerBestLevel: 7, playerTotalLevels: 23 } as never, 0).data;
assert.equal(kept.playerBestLevel, 7, 'migrate phai giu playerBestLevel cu');
assert.equal(kept.playerTotalLevels, 23, 'migrate phai giu playerTotalLevels cu');

// --- 7. Thanh EXP DOM: syncExpBar guard null + thanh canvas an khi co DOM ---
assert.ok(gameSrc.includes('private syncExpBar()'), 'thieu syncExpBar()');
assert.ok(gameSrc.includes("document.getElementById('expbar')"), 'syncExpBar phai doc #expbar');
const syncStart = gameSrc.indexOf('private syncExpBar()');
const syncEnd = gameSrc.indexOf('private raiseAttr(', syncStart);
const syncBody = gameSrc.slice(syncStart, syncEnd > syncStart ? syncEnd : syncStart + 800);
assert.ok(syncBody.includes("if (!bar || !this.character) return;"), 'syncExpBar phai guard null khi #expbar chua ton tai');
assert.ok(syncBody.includes("CẤP ${c.level} · EXP ${c.xp}/${c.need}"), 'syncExpBar phai ghi nhan CẤP n · EXP x/y');
assert.ok(gameSrc.includes('if (!this.hasDomExpBar)'), 'thanh canvas cu phai an khi thanh DOM da co');

console.log('check_hud_exp: OK (duong cong 150+75*(L-1), 9 nguon EXP, addDeed x11, save ky luc, syncExpBar guard null)');
