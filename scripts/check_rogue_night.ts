// Self-check GĐ5: sự kiện đêm roguelite + phước/nguyền đầu đêm + cấp hiểm +
// khó dần theo đêm (module thuần src/rogue_night.ts + nối vào night_omens).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_rogue_night.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  NIGHT_EVENT_EFFECTS,
  NIGHT_BLESSING_IDS,
  NIGHT_BLESSING_DEFS,
  blessingDpsMult,
  pickBlessings,
  nightCountMult,
  nightHpMult,
  nightSpeedMult,
  dangerHpMult,
  dangerDmgMult,
  dangerHonMult,
  honForKill,
  rogueZombieDamage,
} from '../src/rogue_night';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);

// 1. Bảng hiệu quả sự kiện đêm: đủ 8 sự kiện (7 cũ + DEM_YEN mới).
assert.equal(Object.keys(NIGHT_EVENT_EFFECTS).length, 8, 'phai co 8 su kien dem');
assert.equal(NIGHT_EVENT_EFFECTS.TRANG_MAU.countMult, 1.5, 'trang mau: quai +50%');
assert.equal(NIGHT_EVENT_EFFECTS.TRANG_MAU.honMult, 2, 'trang mau: Hon gap doi');
assert.equal(NIGHT_EVENT_EFFECTS.SUONG.visionMult, 0.7, 'suong mu: tam nhin -30%');
assert.equal(NIGHT_EVENT_EFFECTS.SUONG.sightRange, 300, 'suong mu: quai nhin gan hon (440 -> 300)');
assert.equal(NIGHT_EVENT_EFFECTS.TRIEU_CUONG.swimSpeedMult, 1.15, 'trieu cuong: quai boi nhanh hon 15%');
assert.equal(NIGHT_EVENT_EFFECTS.DEM_YEN.countMult, 0.7, 'dem yen: quai -30%');
assert.equal(NIGHT_EVENT_EFFECTS.NONE.countMult, 1, 'dem thuong: khong doi so quai');
for (const ev of Object.keys(NIGHT_EVENT_EFFECTS)) {
  const e = NIGHT_EVENT_EFFECTS[ev as keyof typeof NIGHT_EVENT_EFFECTS];
  assert.ok(e.countMult > 0 && e.honMult > 0 && e.visionMult > 0 && e.sightRange > 0 && e.swimSpeedMult > 0, `${ev}: he so phai duong`);
}

// 2. Phước/nguyền: đúng 12, mỗi cái có 1 lợi + 1 hại (ít nhất 1 cần gạt > 1/bonus > 0 và 1 cần gạt < 1).
assert.equal(NIGHT_BLESSING_IDS.length, 12, 'phai co 12 phuoc/nguyen');
for (const id of NIGHT_BLESSING_IDS) {
  const d = NIGHT_BLESSING_DEFS[id];
  assert.ok(d.name && d.tag && d.desc, `${id}: thieu ten/tag/mo ta`);
  const e = d.effects;
  const benefit =
    e.damageMult > 1 || e.fireRateMult > 1 || e.moveSpeedMult > 1 || e.maxHpBonus > 0 || e.maxHpMult > 1 ||
    e.visionMult > 1 || e.fearMult < 1 || e.honMult > 1 || e.dmgTakenMult < 1;
  const drawback =
    e.damageMult < 1 || e.fireRateMult < 1 || e.moveSpeedMult < 1 || e.maxHpMult < 1 ||
    e.zombieCountMult > 1 || e.zombieDmgMult > 1 || e.zombieSpeedMult > 1 || e.zombieHpMult > 1 || e.dmgTakenMult > 1;
  assert.ok(benefit, `${id}: phuoc phai co loi`);
  assert.ok(drawback, `${id}: phuoc phai co hai`);
  assert.ok(!Object.values(e).some((v) => typeof v !== 'number' || !Number.isFinite(v)), `${id}: he so phai la so huu han`);
}
// Chọn 3 khác nhau; rand gieo hạt cho kết quả ổn định.
const three = pickBlessings(3, () => 0.5);
assert.equal(three.length, 3, 'chon 3 phuoc');
assert.equal(new Set(three).size, 3, '3 phuoc phai khac nhau');
const seeded = pickBlessings(3, () => 0.25);
assert.deepEqual(pickBlessings(3, () => 0.25), seeded, 'cung hat giong thi cung ket qua');
assert.equal(pickBlessings(99, () => 0.5).length, 12, 'xin nhieu hon 12 thi chi tra 12');

// 3. Khó dần theo đêm: tuyến tính, đêm 1 hệ số 1, đêm sau cộng thêm.
assert.equal(nightCountMult(1), 1, 'dem 1: so quai x1');
assert.equal(nightCountMult(2), 1.25, 'dem 2: so quai +25%');
assert.equal(nightCountMult(3), 1.5, 'dem 3: so quai +50%');
assert.equal(nightHpMult(2), 1.15, 'dem 2: mau quai +15%');
assert.equal(nightHpMult(3), 1.3, 'dem 3: mau quai +30%');
assert.equal(nightSpeedMult(2), 1.05, 'dem 2: toc quai +5%');
assert.equal(nightSpeedMult(3), 1.1, 'dem 3: toc quai +10%');
// R-A#1: toc ham tu wave 5 (SPEED_BRAKE_START=5, tang sau do chi con 15%):
// dem 1-5 giu nguyen, dem 8 ~1,2225, dem 10 ~1,2375, dem 20 ~1,3125,
// dem 30 ~1,3875 (cu: ham tu wave 10 → 1,45 / 1,525 / 1,6).
assert.equal(nightSpeedMult(10), 1.2375, 'dem 10: toc +23,75%');
assert.ok(Math.abs(nightSpeedMult(20) - 1.3125) < 1e-9, `dem 20: toc phai ~1,3125, do ${nightSpeedMult(20)}`);
assert.ok(Math.abs(nightSpeedMult(30) - 1.3875) < 1e-9, `dem 30: toc phai ~1,3875, do ${nightSpeedMult(30)}`);
assert.equal(nightCountMult(0), 1, 'wave <= 0 kep ve 1');

// 4. Cấp hiểm: +5% máu/sát thương, +10% Hồn mỗi cấp.
assert.equal(dangerHpMult(0), 1, 'cap hiem 0: khong doi');
assert.equal(dangerHpMult(2), 1.1, 'cap hiem 2: mau +10%');
// R-A#2: thue mau danger tang dan theo wave (ramp wave/15) thay vi bat ngay
// tu dem 1: cap hiem 2 dem 10 chi +6,7% (1+0,1*10/15) thay vi +10%.
assert.ok(Math.abs(dangerHpMult(2, 10) - (1 + 0.1 * (10 / 15))) < 1e-9, `cap hiem 2 dem 10: ~1,067 (ramp 10/15), do ${dangerHpMult(2, 10)}`);
// A#9 + R-A#2: sau wave 10 bonus mau danger giam 10%/wave, san 50%,
// tren nen ramp: danger 10 dem 12 = 1+0,5*0,8*0,8=1,32; dem 15
// 1+0,5*1*0,5=1,25 (thay vi 1,5); dem 20 san 1,25; khong truyen wave thi giu cu.
assert.equal(dangerHpMult(10, 15), 1.25, 'danger 10 dem 15: bonus mau chi con 50%');
assert.equal(dangerHpMult(10, 20), 1.25, 'danger 10 dem 20: bonus mau san 50%');
assert.ok(Math.abs(dangerHpMult(10, 12) - 1.32) < 1e-9, `danger 10 dem 12: 1+0,5*0,8*0,8=1,32, do ${dangerHpMult(10, 12)}`);
assert.equal(dangerDmgMult(3), 1.15, 'cap hiem 3: sat thuong +15%');
assert.equal(dangerHonMult(3), 1.15, 'cap hiem 3: Hon +15% (audit 2.13: dong bo +5%/cap voi mau/dmg quai)');

// 5. Hồn rơi: gốc × cấp hiểm × trăng máu × phước, tối thiểu 1.
assert.equal(honForKill(1, 0, false), 1, 'quai thuong dem thuong: 1 Hon');
assert.equal(honForKill(1, 0, true), 2, 'quai thuong dem trang mau: 2 Hon');
assert.equal(honForKill(5, 2, true, 1.25), 14, 'quai manh, cap hiem 2, trang mau, phuoc san hon: 5*1.1*2*1.25=13.75->14 (audit 2.13)');
assert.equal(honForKill(20, 1, false), 21, 'boss cap hiem 1: 20*1.05=21 (audit 2.13)');
assert.equal(honForKill(1, 0, false, 0.5), 1, 'Hon toi thieu 1');

// 6. Sát thương quái gây ra: gốc × cấp hiểm × phước, tối thiểu 1.
assert.equal(rogueZombieDamage(14, 0), 14, 'sat thuong goc khong doi khi cap hiem 0');
assert.equal(rogueZombieDamage(14, 2), 15, 'cap hiem 2: 14*1.1=15.4 lam tron 15');
assert.equal(rogueZombieDamage(14, 0, 1.1, 1.15), 18, 'phuoc long gan + mau lieu: 14*1.1*1.15=17.71 lam tron 18');
assert.equal(rogueZombieDamage(14, 0, 1, 0.85), 12, 'phuoc da sat: 14*0.85=11.9 lam tron 12');
assert.equal(rogueZombieDamage(1, 0, 1, 0.1), 1, 'sat thuong toi thieu 1');

// 7. Nối type: DEM_YEN phải có trong NightEvent + nhãn ở night_omens.ts.
const omens = read('src/night_omens.ts');
must(omens, /'DEM_YEN'/, 'night_omens.ts thieu DEM_YEN trong NightEvent');
must(omens, /DEM_YEN: 'ĐÊM YÊN'/, 'night_omens.ts thieu nhan DEM_YEN');

// 8. B2: leo khó nối vào spawner + game (số lượng/máu/tốc theo đêm, cấp hiểm).
const game = read('src/game.ts');
const ui = read('src/ui.ts');
const spawner = read('src/spawner.ts');
must(spawner, /dangerLevel: number = 0/, 'spawner thieu dangerLevel');
must(spawner, /nightCountMult\(this\.currentWave\)/, 'spawner chua nhan so quai theo dem');
must(spawner, /nightHpMult\(this\.currentWave\)/, 'spawner chua nhan mau quai theo dem');
must(spawner, /dangerHpMult\(this\.dangerLevel, this\.currentWave\)/, 'spawner chua nhan mau quai theo cap hiem + wave (A#9: ham bonus sau wave 10)');
must(game, /this\.spawner\.dangerLevel = this\.meta\.data\.meta\.danger/, 'game chua set dangerLevel cho spawner');
// M1: finishChapter bi xoa cung 3 chuong — cap hiem se leo theo endlessBest o M6, khong con banner xong chuong.
must(game, /honForKill\(rogueHonForKill\(honKind\), this\.meta\.data\.meta\.danger, this\.nightOmens\.event === 'TRANG_MAU', this\.nightBlessingEffects\(\)\.honMult\)/, 'Hon roi chua nhan cap hiem/trang mau/phuoc san hon');
must(game, /private zombieHitDamage\(base: number\)/, 'game thieu zombieHitDamage');
must(game, /this\.player\.takeDamage\(this\.zombieHitDamage\(z\.config\.damage( \* z\.kingPower)?\)\)/, 'quai can chua chiu cap hiem');
must(game, /const barDamage = this\.zombieHitDamage\(z\.config\.damage( \* z\.kingPower)?\)/, 'quai pha tuong chua chiu cap hiem');
must(game, /damage: this\.zombieHitDamage\(z\.config\.damage\)/, 'dan axit chua chiu cap hiem');
must(game, /private rogueZombieSpeedMult\(z: Zombie\)/, 'game thieu rogueZombieSpeedMult');
must(game, /z\.speedMultiplier \*= this\.rogueZombieSpeedMult\(z\)/, 'toc quai chua nhan theo dem/trieu cuong');
must(game, /nightSpeedMult\(this\.spawner\.currentWave\)/, 'toc quai chua nhan +5%/dem');
must(game, /NIGHT_EVENT_EFFECTS\.TRIEU_CUONG\.swimSpeedMult/, 'trieu cuong chua cho quai boi nhanh');

// 9. B3: sự kiện đêm roguelite (DEM_YEN, trăng máu +50%, sương mù tối + nhìn gần).
must(omens, /\['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM', 'DEM_YEN'\]/, 'pool roll chua co DEM_YEN');
must(omens, /case 'DEM_YEN': \{/, 'roll chua co case DEM_YEN');
must(omens, /NIGHT_EVENT_EFFECTS\.DEM_YEN\.countMult/, 'DEM_YEN chua tru quai theo bang');
must(omens, /NIGHT_EVENT_EFFECTS\.TRANG_MAU\.countMult - 1/, 'trang mau chua +50% theo bang');
must(omens, /case 'DEM_YEN': return 'Đêm yên/, 'du bao chieu toi chua co DEM_YEN');
assert.equal((game.match(/\['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM', 'DEM_YEN'\]/g) || []).length, 4, '4 pool du bao (thay lang/dai/chuyen ma/thay boi) phai co DEM_YEN');
must(game, /private applyNightLightMult\(\): void/, 'game thieu applyNightLightMult');
must(game, /NIGHT_EVENT_EFFECTS\.SUONG\.visionMult/, 'suong mu chua toi tam nhin');
must(game, /this\.applyNightLightMult\(\);/, 'chua goi applyNightLightMult');
must(game, /this\.nightBlessing = null;/, 'startNewRun chua reset phuoc dem');
must(game, /private zombieSightRange\(\): number/, 'game thieu zombieSightRange');
must(game, /if \(distToPlayer < this\.zombieSightRange\(\)\) \{/, 'tam nhin quai chua dung zombieSightRange');
mustNot(game, /playerLightMult = this\.meta\.data\.meta\.equippedCharms\.includes\('BUA_SANG'\) \? 1\.2 : 1/, 'tam nhin dem phai tinh qua applyNightLightMult, khong gan truc tiep nua');

// 10. B4: phước/nguyền đầu đêm — dialog chọn 1 trong 3 + áp/gỡ + các hook.
must(game, /private openNightBlessing\(\): void/, 'game thieu openNightBlessing');
must(game, /pickBlessings\(3\)/, 'dialog phuoc phai chon 3');
must(game, /title\.textContent = 'PHƯỚC ĐÊM'/, 'dialog phuoc thieu tieu de PHƯỚC ĐÊM');
must(game, /this\.openNightBlessing\(\);/, 'chap toi chua mo dialog chon phuoc');
must(game, /private applyNightBlessing\(id: NightBlessingId, offered = false\): void/, 'game thieu applyNightBlessing (H7 3.6: them tham so offered)');
must(game, /this\.blessingApplied = \{ dmg, rof, maxHp \}/, 'phuoc phai nam ca 3 delta trong 1 object blessingApplied (audit 10.6)');
must(game, /this\.player\.modifiers\.damageMult \+= dmg/, 'phuoc chua cong sat thuong vao modifiers');
must(game, /this\.player\.modifiers\.fireRateMult \+= rof/, 'phuoc chua cong toc ban vao modifiers');
must(game, /this\.player\.maxHealth = newMax/, 'phuoc chua doi mau toi da');
must(game, /this\.spawner\.blessingHpMult = e\.zombieHpMult/, 'phuoc Long sat chua set blessingHpMult');
must(game, /private clearNightBlessing\(\): void/, 'game thieu clearNightBlessing');
must(game, /this\.clearNightBlessing\(\);/, 'binh minh chua go phuoc dem');
must(game, /this\.player\.modifiers\.damageMult -= a\.dmg/, 'go phuoc chua tra lai sat thuong');
must(game, /this\.player\.modifiers\.fireRateMult -= a\.rof/, 'go phuoc chua tra lai toc ban');
must(game, /private blessingEffectsCache/, 'nightBlessingEffects phai cache merge buff mon an (audit 10.6)');
must(game, /this\.player\.speedMultiplier \*= this\.nightBlessingEffects\(\)\.moveSpeedMult/, 'phuoc chua nhan toc chay');
must(game, /rate \*= this\.nightBlessingEffects\(\)\.fearMult/, 'phuoc chua nhan toc do so tang');
must(game, /rogueZombieDamage\(base, this\.meta\.data\.meta\.danger, e\.zombieDmgMult, e\.dmgTakenMult\)/, 'zombieHitDamage chua nhan phuoc');
must(game, /m \*= this\.nightBlessingEffects\(\)\.zombieSpeedMult/, 'toc quai chua nhan phuoc');

// Audit 2.10: Tay chac khong con la bay + hien DPS rong trong dialog.
// TAY_CHAC cu dmg 1,15 x toc 0,85 = DPS 0,9775 (GIAM); moi: 1,2 x 0,9 = 1,08.
const dps = (id) => blessingDpsMult(id);
assert.ok(Math.abs(dps('TAY_CHAC') - 1.08) < 1e-9, `DPS Tay chac phai 1,08, duoc ${dps('TAY_CHAC')}`);
const tayChac = NIGHT_BLESSING_DEFS.TAY_CHAC;
assert.equal(tayChac.effects.damageMult, 1.2, 'Tay chac dmg +20%');
assert.equal(tayChac.effects.fireRateMult, 0.9, 'Tay chac toc ban -10%');
assert.ok(tayChac.tag.includes('+20%'), 'tag Tay chac phai ghi +20%');
// TIM_THEP: phuoc MAU nhung DPS cu 0,9 — doi cai hai sang toc chay -5%, DPS ve 1,0.
assert.ok(Math.abs(dps('TIM_THEP') - 1) < 1e-9, `DPS Tim thep phai 1,0, duoc ${dps('TIM_THEP')}`);
assert.equal(NIGHT_BLESSING_DEFS.TIM_THEP.effects.fireRateMult, 1, 'Tim thep khong giam toc ban nua');
assert.equal(NIGHT_BLESSING_DEFS.TIM_THEP.effects.moveSpeedMult, 0.95, 'Tim thep giam toc chay -5%');
// Ra het 12 phuoc: khong phuoc nao DPS rong am.
for (const id of NIGHT_BLESSING_IDS) {
  assert.ok(dps(id) >= 1, `phuoc ${id} DPS rong ${dps(id)} < 1`);
}
must(game, /blessingDpsNote/, 'game phai co ham ghi chu DPS rong');
must(game, /description: d\.desc \+ this\.blessingDpsNote\(id\)/, 'dialog chon phuoc phai ghep ghi chu DPS rong');
must(ui, /blessingDpsMult/, 'muc hien Hon phai hien DPS rong');

// Audit 4.10: 12 phuoc moi phuoc 1 icon SVG rieng (khong dung chung tia set).
const blessIcons = NIGHT_BLESSING_IDS.map((id) => NIGHT_BLESSING_DEFS[id].icon);
assert.equal(blessIcons.length, 12, '4.10: phai co du 12 icon phuoc');
for (const id of NIGHT_BLESSING_IDS) {
  const icon = NIGHT_BLESSING_DEFS[id].icon;
  assert.ok(icon.startsWith('<svg'), `4.10: phuoc ${id} phai co icon SVG`);
}
assert.equal(new Set(blessIcons).size, 12, '4.10: 12 phuoc phai co 12 icon khac nhau');

console.log('rogue_night OK');
