// Self-check: he EXP moi H6 — duong cong, 9 nguon, ky luc save, thanh EXP DOM.
// - Duong cong that: need(L) = 150 + 75*(L-1) (Character.need), tich luy 1500 EXP -> cap 6.
// - Character tao trong moi run (bo guard endless); gainXp tap trung xpRank;
//   9 nguon deu qua gainXp; addDeed() la cho duy nhat cong duc (12 cho goi — P4 them 1: bonus quay bep binh minh).
// - MetaSaveData co playerBestLevel/playerTotalLevels, migrateSave mac dinh.
// - syncExpBar() guard null (#expbar do D1 tao); thanh canvas an khi co DOM.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_hud_exp.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Character } from '../src/character';
import { migrateSave } from '../src/meta';
import { dangerHonMult, dangerHpMult, dangerDmgMult, boostBlessingEffects, BLESSING_EFFECTS_DEFAULT } from '../src/rogue_night';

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
  ['moc dem +150', /gainXp\(150 \* \(1 \+ this\.meta\.data\.upgrades\.xpRank \* 0\.1\)\)/],
  ['cong duc +20', /gainXp\(20\)/],
  ['nhat ky +15', /gainXp\(15\)/],
  ['manh ban do +30', /gainXp\(30\)/],
  ['thanh tich +50', /gainXp\(50\)/],
] as const) assert.ok(re.test(gameSrc), `thieu nguon EXP: ${tag}`);

// --- 5. addDeed(): cho duy nhat cong duc ---
assert.ok(gameSrc.includes('private addDeed()'), 'thieu ham addDeed()');
assert.equal((gameSrc.match(/this\.deeds\+\+;/g) || []).length, 1, 'chi duoc 1 this.deeds++ (nam trong addDeed), con lai phai goi addDeed()');
assert.equal((gameSrc.match(/this\.addDeed\(\);/g) || []).length, 13, 'phai co 13 cho goi addDeed() (P4: +1 bonus quay bep binh minh; Y tuong 11: +1 cuu nguoi mat tich, loop 2 lan = +2 viec tot)');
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

// --- 8. H7 can bang: 3.1 mult tien dem, 3.2 pool dem 3, 3.3 ren, 3.5 Hon +5%/cap ---
const spawnerSrc = fs.readFileSync(root + 'src/spawner.ts', 'utf8');
const bigSrc = fs.readFileSync(root + 'src/bigupdate.ts', 'utf8');
assert.ok(gameSrc.includes('const NIGHT_CASH_MULT = 0.5;'), 'H7 3.1: NIGHT_CASH_MULT phai 0.5');
assert.ok(spawnerSrc.includes('this.currentWave === 3 ? 0.85 : 1.05'), 'H7 3.2: dai song dem 3 phai 0.85 (vo tan giu 1.05)');
assert.ok(spawnerSrc.includes('if (roll < 0.08) type = ZombieType.TANK;'), 'H7 3.2: Tank dem 3 phai 8%');
assert.ok(!gameSrc.includes('this.spawner.nightBossHpMult ='), 'M6 (rebase): boss dem 3 x1.0 nhu endless tren master — x0.75 cua H7 3.2 chi ap dung truyen (!endless), khong ap dung vo tan (F#10 Audit 5: nhanh 0,6 dem <=2 da xoa, nightBossHpMult mac dinh 1 o spawner)');
assert.ok(bigSrc.includes('export const ENDLESS_DMG_PER_STEP = 0.08;'), 'H7 3.3: ren phai +8%/lan');
const uiSrc = fs.readFileSync(root + 'src/ui.ts', 'utf8');
const htmlSrc = fs.readFileSync(root + 'index.html', 'utf8');
assert.ok(htmlSrc.includes('id="rogueDmgNote"'), 'H7 3.3: tieu de muc ren phai co id rogueDmgNote');
assert.ok(uiSrc.includes("document.getElementById('rogueDmgNote')"), 'H7 3.3: tieu de muc ren phai set dong tu ENDLESS_DMG_PER_STEP');
assert.ok(!htmlSrc.includes('+5% sát thương mỗi lần'), 'H7 3.3: tieu de muc ren khong duoc con +5% cung');
// H7 3.5: code giu +5%/cap (dong bo mau/sat thuong quai, audit 2.13) — banner/text sua theo code.
assert.equal(dangerHonMult(2), 1.1, 'H7 3.5: dangerHonMult(2) phai 1.1 (+5%/cap)');
assert.equal(dangerHonMult(4), dangerHpMult(4), 'H7 3.5: Hon dong bo +5%/cap voi mau quai');
assert.equal(dangerHonMult(4), dangerDmgMult(4), 'H7 3.5: Hon dong bo +5%/cap voi sat thuong quai');
assert.ok(!gameSrc.includes('Hồn rơi +10%'), 'H7 3.5: banner khong duoc ghi Hon +10% nua');

// --- 9. H7 3.4: toi da 2 lan keo ve/run (ca nhanh tra tien) ---
assert.ok(gameSrc.includes('private reviveCount: number = 0;'), 'H7 3.4: thieu khai bao reviveCount');
assert.ok(gameSrc.includes('this.reviveCount = 0; // H7 3.4'), 'H7 3.4: startNewRun phai reset reviveCount');
assert.ok(gameSrc.includes('this.scars < 2 && this.reviveCount < 2'), 'H7 3.4: cua keo ve phai chan reviveCount < 2');
assert.ok(gameSrc.includes('this.reviveCount++; // H7 3.4'), 'H7 3.4: reviveAtDawn phai dem lan keo ve');

// --- 10. H7 3.6: phuoc hien manh hon 25% (chi phan loi) ---
{
  const t = (over: Partial<typeof BLESSING_EFFECTS_DEFAULT>) => boostBlessingEffects({ ...BLESSING_EFFECTS_DEFAULT, ...over });
  assert.equal(t({ damageMult: 1.2 }).damageMult, 1.25, '3.6: damage +20% -> +25% khi hien');
  assert.equal(t({ damageMult: 0.9 }).damageMult, 0.9, '3.6: damage -10% (hai) giu nguyen khi hien');
  assert.equal(t({ fireRateMult: 1.2 }).fireRateMult, 1.25, '3.6: toc ban +20% -> +25% khi hien');
  assert.equal(t({ fearMult: 0.7 }).fearMult, 0.625, '3.6: so -30% -> -37.5% khi hien');
  assert.equal(t({ dmgTakenMult: 0.85 }).dmgTakenMult, 0.8125, '3.6: sat thuong nhan -15% -> -18.75% khi hien');
  assert.equal(t({ maxHpBonus: 20 }).maxHpBonus, 25, '3.6: mau toi da +20 -> +25 khi hien');
  assert.equal(t({ visionMult: 1.3 }).visionMult, 1.375, '3.6: tam nhin +30% -> +37.5% khi hien');
  assert.equal(t({ honMult: 1.25 }).honMult, 1.3125, '3.6: Hon +25% -> +31.25% khi hien');
  assert.equal(t({ zombieCountMult: 1.1 }).zombieCountMult, 1.1, '3.6: quai dong hon (hai) giu nguyen khi hien');
  assert.equal(t({ zombieDmgMult: 1.1 }).zombieDmgMult, 1.1, '3.6: quai manh hon (hai) giu nguyen khi hien');
  assert.equal(t({ maxHpMult: 0.9 }).maxHpMult, 0.9, '3.6: mau toi da -10% (hai) giu nguyen khi hien');
}
assert.ok(gameSrc.includes('private nightBlessingOfferedBoost = false;'), 'H7 3.6: thieu co nightBlessingOfferedBoost');
assert.ok(gameSrc.includes('applyNightBlessing(offered as NightBlessingId, true)'), 'H7 3.6: duong hien phuoc phai truyen offered=true');
assert.ok(gameSrc.includes('mạnh hơn 25% nhờ hiến Hồn'), 'H7 3.6: banner phuoc hien phai noi +25%');

console.log('check_hud_exp: OK (duong cong 150+75*(L-1), 9 nguon EXP, addDeed x12, save ky luc, syncExpBar guard null, H7 3.1-3.6)');
