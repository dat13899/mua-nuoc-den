// Self-check GĐ4: mo khoa roguelite — Hon roi khi ha quai, mua sung/bua/cho bang Hon,
// bua đeo toi da 3, hieu qua bua/cho/sung noi dung vao game, man Mo khoa + HUD Hon,
// 2 ho bua tach ro (6 bua roguelite khac 8 bua cu village.ts).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_rogue_unlock.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  defaultRogueMeta,
  normalizeRogueMeta,
  rogueHonForKill,
  rogueKillKind,
  ROGUE_GUN_COSTS,
  ROGUE_CHARM_DEFS,
  ROGUE_DOG_DEFS,
  ROGUE_GUN_IDS,
  ROGUE_CHARM_IDS,
  ROGUE_DOG_IDS,
  ROGUE_GUN_TO_WEAPON,
  rogueGunIdForWeapon,
  hasRogueDog,
  isRogueCharmEquipped,
  buyRogueGun,
  buyRogueCharm,
  toggleRogueCharm,
  buyRogueDog,
  offerBlessing,
  grantEndlessMilestones,
  OFFERING_HON_COST,
  ENDLESS_MILESTONES,
  buyEndlessDmg,
  endlessDmgCost,
  endlessDmgMult,
  ENDLESS_DMG_BASE_COST,
  ENDLESS_DMG_COST_STEP,
  ENDLESS_DMG_PER_STEP,
  MAX_EQUIPPED_CHARMS,
} from '../src/bigupdate';
import { NIGHT_BLESSING_IDS } from '../src/rogue_night';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);
const game = read('src/game.ts');
const player = read('src/player.ts');
const weapons = read('src/weapons.ts');
const companion = read('src/companion.ts');
const lighting = read('src/lighting.ts');
const spawner = read('src/spawner.ts');
const village = read('src/village.ts');
const ui = read('src/ui.ts');
const html = read('index.html');

// 1. Hồn rơi đúng khi hạ quái: thường 1, mạnh 5, boss 20.
assert.equal(rogueHonForKill('normal'), 1, 'quai thuong phai 1 Hon');
assert.equal(rogueHonForKill('strong'), 5, 'quai manh phai 5 Hon');
assert.equal(rogueHonForKill('boss'), 20, 'boss phai 20 Hon');
assert.equal(rogueKillKind('BOSS', 'NONE', false), 'boss', 'BOSS phai la boss');
assert.equal(rogueKillKind('WALKER', 'NONE', true), 'boss', 'trum dan gian phai la boss');
assert.equal(rogueKillKind('TANK', 'NONE', false), 'strong', 'TANK phai la manh');
assert.equal(rogueKillKind('SUMMONER', 'NONE', false), 'strong', 'SUMMONER phai la manh');
assert.equal(rogueKillKind('WALKER', 'SHOCK', false), 'strong', 'quai co affix phai la manh');
assert.equal(rogueKillKind('WALKER', 'NONE', false), 'normal', 'quai thuong phai la normal');
must(game, /rogueKillKind\(z\.type, z\.affix, !!\(z\.folk && !z\.decoy\)\)/, 'onZombieKilled chua phan loai quai de tinh Hon');
// Audit 10.9: onZombieKilled khong cong Hon truc tiep nua — qua addHon duy nhat.
// addHon moi la cho cong vao meta.hon (xem check_audit_small_b).
must(game, /this\.addHon\(honGot, 'kill'\)/, 'onZombieKilled chua cong Hon qua addHon(honGot, kill)');

// 2. Mua súng trừ Hồn đúng + mở 1 lần dùng mãi.
// GĐ7: giá súng x5 so với kế hoạch gốc (sim: 1 run cho 26-314 Hồn, giá cũ về ngay run 1).
// User chốt 2026-12-03 18:10: tăng ×2–3, tổng 810 -> 1.800 Hồn.
// Y tuong 3 (2026-12-05): +SUNG_COI 400 +VOI_RONG 300, tong 2.500 Hon.
// Y tuong 7 (2026-12-05): +SUNG_LUOI 700 (khung HIEM chi mua o ghe Chu
// Tu, dat nhat), tong 3.200 Hon.
assert.deepEqual(ROGUE_GUN_COSTS, { SUNG_SAN: 450, SUNG_TRUONG: 650, LUC_DOI: 550, NO_LIEN_THANH: 150, SUNG_COI: 400, VOI_RONG: 300, SUNG_LUOI: 700 }, 'gia sung khong dung quyet dinh 2026-12-03 18:10 (tang x2-3, tong 1800) + Y tuong 3 2026-12-05 (+COI 400 +VOI 300, tong 2500) + Y tuong 7 2026-12-05 (+LUOI 700, tong 3200)');
{
  const m = defaultRogueMeta();
  m.hon = 1500;
  assert.equal(buyRogueGun(m, 'SUNG_SAN'), true, 'phai mua duoc SUNG_SAN voi 1500 Hon');
  assert.equal(m.hon, 1050, 'mua SUNG_SAN 450 Hon thi con 1050');
  assert.ok(m.guns.includes('SUNG_SAN'), 'da mua thi guns phai co SUNG_SAN');
  assert.equal(buyRogueGun(m, 'SUNG_SAN'), false, 'mua lai sung da mo phai false');
  assert.equal(m.hon, 1050, 'mua lai khong duoc tru Hon');
  assert.equal(buyRogueGun(m, 'SUNG_TRUONG'), true, 'phai mua duoc SUNG_TRUONG voi 1050 Hon');
  assert.equal(m.hon, 400, 'mua SUNG_TRUONG 650 Hon thi con 400');
  assert.equal(buyRogueGun(m, 'LUC_DOI'), false, 'het Hon thi khong mua duoc');
  assert.ok(!m.guns.includes('LUC_DOI'), 'chua mua thi guns khong co LUC_DOI');
}
// Map súng roguelite -> WeaponType: đủ 7, khác nhau, khứ hồi đúng.
assert.equal(ROGUE_GUN_IDS.length, 7, 'phai co 7 sung roguelite');
for (const id of ROGUE_GUN_IDS) {
  const wt = ROGUE_GUN_TO_WEAPON[id];
  assert.ok(/^ROGUE_/.test(wt), `sung ${id} phai map sang WeaponType ROGUE_*`);
  assert.equal(rogueGunIdForWeapon(wt), id, `map nguoc cua ${id} phai dung`);
}
// Định nghĩa súng mới: chùm 5 viên / xa chuẩn / nhanh / tên vô hạn.
must(weapons, /ROGUE_SHOTGUN\]: \{[\s\S]*?bulletsPerShot: 5/, 'Sung San phai ban chum 5 vien');
must(weapons, /ROGUE_RIFLE\]: \{[\s\S]*?damage: 450/, 'Sung Ban Tia phai damage 450 (audit 2.1)');
must(weapons, /ROGUE_DUAL\]: \{[\s\S]*?fireRate: 9/, 'Luc Doi phai fireRate 9');
must(weapons, /_infiniteAmmo = type === WeaponType\.PISTOL \|\| type === WeaponType\.ROGUE_CROSSBOW \|\| type === WeaponType\.ROGUE_WATER_CANNON/, 'No Lien Thanh + Luc Cu + Voi Rong phai dan du tru vo han (phase 3: reserveAmmo thanh getter qua _infiniteAmmo/pool chung — hanh vi giong cu, check_weapon_c_p3 kiem chung bang runtime: ca 3 tra Infinity; Voi bom nuoc song nen vo han)');
// Y tuong 3 (2026-12-05): 2 sung Hon moi co luat DPS RIENG theo vai tro
// (khong ap 400-500 cua 4 sung cu): Coi cham nhung no to — DPS don thap
// (231) nhung DPS ben vs bay 3 con ~404 (trong 380-460); Voi la sung ho
// tro (uot + hat vang, mo combo Set) — DPS truc tiep thap co y (150).
{
  const dpsOf = (key: string): number => {
    const block = weapons.split(`[WeaponType.${key}]`)[1].split('},')[0];
    const num = (re: RegExp, name: string): number => {
      const m = block.match(re);
      assert.ok(m, `${key} thieu ${name}`);
      return parseFloat(m[1]);
    };
    return num(/damage: ([\d.]+)/, 'damage') * num(/fireRate: ([\d.]+)/, 'fireRate') * num(/bulletsPerShot: (\d+)/, 'bulletsPerShot');
  };
  const blockOf = (key: string): string => weapons.split(`[WeaponType.${key}]`)[1].split('},')[0];
  const numOf = (block: string, re: RegExp, name: string): number => {
    const m = block.match(re);
    assert.ok(m, `thieu ${name}`);
    return parseFloat(m[1]);
  };
  // Coi: dan no vong cung R320, DPS don 231 (200-260), DPS ben vs 3 con ~404.
  const coiDps = dpsOf('ROGUE_MORTAR');
  assert.ok(coiDps >= 200 && coiDps <= 260, `Sung Coi DPS don ${coiDps} phai trong 200-260 (cham nhung no to)`);
  const coiBlock = blockOf('ROGUE_MORTAR');
  const coiFireTime = numOf(coiBlock, /magazineSize: (\d+)/, 'magazineSize') / numOf(coiBlock, /fireRate: ([\d.]+)/, 'fireRate');
  const coiSustAoe3 = coiDps * (coiFireTime / (coiFireTime + numOf(coiBlock, /reloadTime: ([\d.]+)/, 'reloadTime'))) * 3;
  assert.ok(coiSustAoe3 >= 380 && coiSustAoe3 <= 460, `Sung Coi DPS ben vs 3 con ${coiSustAoe3.toFixed(0)} phai trong 380-460 (ngang 4 sung cu, chi manh khi bay dong)`);
  must(weapons, /ROGUE_MORTAR\]: [\s\S]*?isLobbed: true/, 'Sung Coi phai dan vong cung (isLobbed)');
  must(weapons, /ROGUE_MORTAR\]: [\s\S]*?explosiveRadius: 320/, 'Sung Coi phai no R320');
  // Y tuong 3: dan coi KHONG de lai lua (no thuan) — tranh ben mai nha
  // khi ban trong lang (vung lua + ignite R208 ben mai, nha chay 35s
  // phai xach nuoc dap). Ca 2 cho goi triggerExplosion phai tru dan vong
  // cung khoi leaveFire; M79 giu lua nhu cu.
  must(game, /triggerExplosion\(zh\.x, zh\.y, b\.explosiveRadius, b\.damage, false, !isMiniHe && !b\.explosiveFromFrame && !b\.isLobbed/, 'dan coi trung quai phai khong de lai lua (leaveFire tru isLobbed)');
  must(game, /triggerExplosion\(solidHitX, solidHitY, b\.explosiveRadius, b\.damage, false, !isMiniHe && !b\.isLobbed/, 'dan coi dap tuong phai khong de lai lua (leaveFire tru isLobbed)');
  // Voi: tia nuoc lam uot, DPS truc tiep 150 (120-180) — gia tri la uot + hat vang.
  const voiDps = dpsOf('ROGUE_WATER_CANNON');
  assert.ok(voiDps >= 120 && voiDps <= 180, `Voi Rong DPS ${voiDps} phai trong 120-180 (sung ho tro, thap co y)`);
  must(weapons, /ROGUE_WATER_CANNON\]: [\s\S]*?isWater: true/, 'Voi Rong phai dan nuoc (isWater)');
  assert.ok(voiDps < 400, `Voi Rong DPS ${voiDps} phai thap hon 4 sung cu (khong ap dao vai tro DPS)`);
}
// Audit 2.1: DPS sung roguelite (dmg x fireRate x bulletsPerShot) phai ~400-500,
// vuot Sung Truong (38x9.8 = 372 DPS) — phan thuong meta phai dang mo bang Hon.
{
  const dpsOf = (key: string): number => {
    const block = weapons.split(`[WeaponType.${key}]`)[1].split('},')[0];
    const num = (re: RegExp, name: string): number => {
      const m = block.match(re);
      assert.ok(m, `${key} thieu ${name}`);
      return parseFloat(m[1]);
    };
    return num(/damage: ([\d.]+)/, 'damage') * num(/fireRate: ([\d.]+)/, 'fireRate') * num(/bulletsPerShot: (\d+)/, 'bulletsPerShot');
  };
  for (const [key, want] of [
    ['ROGUE_SHOTGUN', 412.5],
    ['ROGUE_RIFLE', 405],
    ['ROGUE_DUAL', 450],
    ['ROGUE_CROSSBOW', 402.5],
  ] as const) {
    const dps = dpsOf(key);
    assert.ok(Math.abs(dps - want) < 1, `${key} DPS phai ~${want}, thay ${dps}`);
    assert.ok(dps >= 400 && dps <= 500, `${key} DPS ${dps} phai trong 400-500`);
    assert.ok(dps > 372, `${key} DPS ${dps} phai vuot Sung Truong 372`);
  }
  const pistol = dpsOf('PISTOL');
  assert.ok(pistol < 400, `Luc Cu DPS ${pistol} phai thap hon sung roguelite`);
}
must(player, /rogueGuns\.includes\('SUNG_SAN'\)/, 'Player chua mo SUNG_SAN tu meta.meta.guns');
must(player, /rogueGuns\.includes\('NO_LIEN_THANH'\)/, 'Player chua mo NO_LIEN_THANH tu meta.meta.guns');
must(player, /rogueGuns\.includes\('SUNG_COI'\)/, 'Player chua mo SUNG_COI tu meta.meta.guns (Y tuong 3)');
must(player, /rogueGuns\.includes\('VOI_RONG'\)/, 'Player chua mo VOI_RONG tu meta.meta.guns (Y tuong 3)');
must(player, /rogueGuns\.includes\('SUNG_LUOI'\)/, 'Player chua mo SUNG_LUOI tu meta.meta.guns (Y tuong 7)');
must(html, /data-slot="8"/, 'HUD thieu o sung 8');
must(html, /data-slot="11"/, 'HUD thieu o sung 11');
must(ui, /'ROGUE_SHOTGUN', 'ROGUE_RIFLE', 'ROGUE_DUAL', 'ROGUE_CROSSBOW'/, 'slotOrder chua co 4 sung moi');

// 3. Bùa: giá đúng, đeo tối đa 3, mua lại/không đủ Hồn thì false.
assert.deepEqual(
  Object.fromEntries(ROGUE_CHARM_IDS.map((id) => [id, ROGUE_CHARM_DEFS[id].cost])),
  { BUA_SAT: 75, BUA_GIO: 75, BUA_DA: 90, BUA_LANG: 60, BUA_MAY: 105, BUA_SANG: 60 },
  'gia bua khong dung can bang GD7',
);
assert.equal(MAX_EQUIPPED_CHARMS, 3, 'bua deo toi da phai la 3');
{
  const m = defaultRogueMeta();
  m.hon = 500;
  for (const id of ROGUE_CHARM_IDS) assert.equal(buyRogueCharm(m, id), true, `phai mua duoc ${id}`);
  assert.equal(m.hon, 35, 'mua het 6 bua (465 Hon) thi con 35');
  assert.equal(buyRogueCharm(m, 'BUA_SAT'), false, 'mua lai bua da mo phai false');
  assert.equal(toggleRogueCharm(m, 'BUA_SAT'), true, 'phai deo duoc bua da mo');
  assert.equal(toggleRogueCharm(m, 'BUA_GIO'), true, 'phai deo duoc bua thu 2');
  assert.equal(toggleRogueCharm(m, 'BUA_DA'), true, 'phai deo duoc bua thu 3');
  assert.equal(isRogueCharmEquipped(m, 'BUA_SAT'), true, 'BUA_SAT phai dang deo');
  assert.equal(toggleRogueCharm(m, 'BUA_LANG'), false, 'de du 3 bua thi khong deo them duoc');
  assert.equal(toggleRogueCharm(m, 'BUA_DA'), true, 'phai go duoc bua dang deo');
  assert.equal(isRogueCharmEquipped(m, 'BUA_DA'), false, 'BUA_DA phai het deo sau khi go');
  assert.equal(toggleRogueCharm(m, 'BUA_LANG'), true, 'go 1 bua thi deo bua khac duoc');
  const poor = defaultRogueMeta();
  poor.hon = 10;
  assert.equal(buyRogueCharm(poor, 'BUA_SAT'), false, 'khong du Hon thi khong mua duoc bua');
  assert.equal(toggleRogueCharm(poor, 'BUA_SAT'), false, 'bua chua mo thi khong deo duoc');
}
// normalize kẹp bùa đeo về tối đa 3 (save hỏng cũng không đeo quá 3), và bỏ bùa đeo chưa sở hữu.
{
  const raw = defaultRogueMeta();
  raw.charms = ['BUA_SAT', 'BUA_GIO', 'BUA_DA', 'BUA_LANG'];
  raw.equippedCharms = ['BUA_SAT', 'BUA_GIO', 'BUA_DA', 'BUA_LANG'];
  const n = normalizeRogueMeta(raw);
  assert.equal(n.equippedCharms.length, 3, 'normalize phai kep equippedCharms ve 3');
  assert.deepEqual(n.equippedCharms, ['BUA_SAT', 'BUA_GIO', 'BUA_DA'], 'normalize giu 3 bua dau');
  const raw2 = defaultRogueMeta();
  raw2.charms = ['BUA_SAT'];
  raw2.equippedCharms = ['BUA_SAT', 'BUA_GIO'];
  assert.deepEqual(normalizeRogueMeta(raw2).equippedCharms, ['BUA_SAT'], 'normalize phai bo bua deo chua so huu');
}
// Hiệu quả bùa áp dụng thật vào game (không chỉ ghi số).
must(player, /rogueCharms\.includes\('BUA_DA'\)\) this\.maxHealth \+= 30/, 'BUA_DA chua +30 mau toi da o Player');
must(player, /rogueCharms\.includes\('BUA_GIO'\)\) this\.modifiers\.moveSpeedMult \+= 0\.15/, 'BUA_GIO chua +15% toc chay o Player');
must(player, /rogueCharms\.includes\('BUA_SAT'\)\) this\.modifiers\.damageMult \+= 0\.2/, 'BUA_SAT chua +20% sat thuong o Player');
must(game, /isRogueCharmEquipped\(this\.meta\.data\.meta, 'BUA_LANG'\)\) rate \*= 0\.7/, 'BUA_LANG chua giam so tang 30% o updateFear (A#17 Audit 5: 20% -> 30%)');
must(game, /const mayBonus = isRogueCharmEquipped\(this\.meta\.data\.meta, 'BUA_MAY'\) \? 0\.15 : 0;/, 'BUA_MAY chua +15 diem phan tram roi o rollDrop (audit 2.11)');
must(spawner, /roll > 0\.23 \* dropMult/, 'rollDrop chua nhan dropMult');
must(lighting, /playerLightMult: number = 1/, 'Lighting chua co playerLightMult');
must(lighting, /230 \* this\.playerLightMult/, 'BUA_SANG chua mo rong tam nhin dem (audit 3.1: ban kinh goc 185 -> 230)');
must(game, /isRogueCharmEquipped\(this\.meta\.data\.meta, 'BUA_SANG'\)\) m \*= 1\.2/, 'BUA_SANG chua x1.2 tam nhin trong applyNightLightMult (GĐ5)');

// 4. Chó Mực: mua đủ 8, cộng dồn, không mua trùng (5 cũ GD7 + 3 mới ý tưởng 6).
assert.deepEqual(
  Object.fromEntries(ROGUE_DOG_IDS.map((id) => [id, ROGUE_DOG_DEFS[id].cost])),
  { MUC_CAN_MANH: 60, MUC_CHAY_NHANH: 60, MUC_DANH_HOI: 90, MUC_CANH_GIOI: 90, MUC_GIU_NHA: 120, MUC_CAN_GIU: 90, MUC_DAO_BOI: 90, MUC_TRUY_DAU: 120 },
  'gia nang cap cho khong dung can bang GD7',
);
{
  const m = defaultRogueMeta();
  m.hon = 800;
  for (const id of ROGUE_DOG_IDS) assert.equal(buyRogueDog(m, id), true, `phai mua duoc ${id}`);
  assert.equal(m.hon, 80, 'mua het 8 nang cap cho (720 Hon) thi con 80');
  assert.equal(buyRogueDog(m, 'MUC_CAN_MANH'), false, 'mua lai nang cap cho phai false');
  assert.ok(hasRogueDog(m, 'MUC_GIU_NHA'), 'da mua thi hasRogueDog phai true');
}
// Hiệu quả chó áp dụng thật.
must(companion, /return \(22 \+ this\.bond \* 3\) \* this\.rogueBiteMult/, 'Can Manh chua nhan biteDamage');
must(companion, /speed \*= this\.rogueSpeedMult/, 'Chay Nhanh chua nhan toc do cho');
must(companion, /guardVillage = false/, 'cho chua co co guardVillage (Giu Nha)');
must(companion, /villageGuard = this\.guardVillage && night/, 'Giu Nha chua doi nha cua cho ve lang ban dem');
must(game, /dogUp\.includes\('MUC_CAN_MANH'\) \? 1\.5 : 1/, 'startNewRun chua set rogueBiteMult');
must(game, /dogUp\.includes\('MUC_CHAY_NHANH'\) \? 1\.25 : 1/, 'startNewRun chua set rogueSpeedMult');
must(game, /dogUp\.includes\('MUC_GIU_NHA'\)/, 'startNewRun chua set guardVillage');
must(game, /MUC_DANH_HOI'\)\) \{\n      for \(let i = this\.spawner\.itemDrops\.length - 1/, 'Danh Hoi chua quet do roi quanh ban');
must(game, /<= 120\) \{\n          this\.collectDrop\(drop\)/, 'Danh Hoi chua nhat do trong 120 world');
must(game, /alert \? 700 : 450/, 'Canh Gioi chua mo rong tam bao truoc len 700');
must(game, /alert \? 15 : 25/, 'Canh Gioi chua rut cooldown bao truoc xuong 15s');
must(game, /Có quái tới gần!/, 'Canh Gioi chua doi cau bao thanh "Có quái tới gần!"');

// 5. Màn mở khóa + HUD Hồn.
must(html, /id="rogueDialog"/, 'thieu dialog rogueDialog');
must(html, /id="rogueHonValue"/, 'thieu o hien Hon trong dialog');
must(html, /id="rogueGuns"/, 'thieu danh sach sung trong dialog');
must(html, /id="rogueCharms"/, 'thieu danh sach bua trong dialog');
must(html, /id="rogueDogs"/, 'thieu danh sach cho trong dialog');
must(html, /id="openRogueFromStartBtn"/, 'menu chinh thieu nut MO KHOA');
must(html, /id="openRogueFromOverBtn"/, 'man game-over thieu nut MO KHOA');
must(html, /id="honValue"/, 'HUD thieu pill Hon');
must(html, /id="finalHonEarned"/, 'man game-over thieu o Hon nhan duoc');
must(ui, /openRogueDialog\(/, 'ui.ts thieu openRogueDialog');
must(ui, /ĐÊM CAO NHẤT.*CẤP HIỂM/, 'dialog chua hien ky luc dem/cap hiem (M10: khong con CHUONG DA QUA)');
must(game, /private openRogueDialog\(\)/, 'game.ts thieu phuong thuc openRogueDialog');
must(game, /this\.meta\.data\.meta\.bestNight = Math\.max\(this\.meta\.data\.meta\.bestNight, this\.nightNumber\)/, 'game-over chua cap nhat ky luc dem cao nhat');
must(game, /honEarned: this\.honEarnedRun/, 'game-over chua truyen Hon kiem duoc vao dialog');

// 6. Hai họ bùa tách rõ: bùa cũ ở village.ts, bùa roguelite ở bigupdate.ts — không lẫn.
must(village, /export const CHARMS/, 'bua cu (CHARMS) phai con trong village.ts');
must(game, /giveCharm\(source/, 'he cho bua cu (giveCharm) phai con trong game.ts');
must(game, /charmsOnKill/, 'hieu qua bua cu (charmsOnKill) phai con trong game.ts');
mustNot(village, /BUA_SAT|BUA_GIO|BUA_DA|BUA_LANG|BUA_MAY|BUA_SANG/, 'village.ts khong duoc chua id bua roguelite');
mustNot(village, /equippedCharms/, 'village.ts khong duoc dung equippedCharms (cua ho roguelite)');
assert.equal(ROGUE_CHARM_IDS.length, 6, 'phai co 6 bua roguelite');
assert.equal(ROGUE_DOG_IDS.length, 8, 'phai co 8 nang cap cho (5 cu + 3 moi y tuong 6)');

// Audit 2.5: sink Hon lap lai duoc — hien 100 Hon chon truoc 1 phuoc dem sau.
assert.equal(OFFERING_HON_COST, 100, 'hien Hon phai 100 Hon/lan');
{
  const m = defaultRogueMeta();
  m.hon = 250;
  assert.equal(offerBlessing(m, 'TAY_CHAC'), true, 'du Hon thi hien duoc phuoc');
  assert.equal(m.hon, 150, 'hien tru 100 Hon');
  assert.equal(m.offeredBlessing, 'TAY_CHAC', 'luu phuoc da hien');
  assert.equal(offerBlessing(m, 'TAY_NHANH'), false, 'dang co phuoc da hien thi khong hien them');
  assert.equal(m.hon, 150, 'hien that bai khong tru Hon');
  const poor = defaultRogueMeta();
  poor.hon = 99;
  assert.equal(offerBlessing(poor, 'TAY_CHAC'), false, 'thieu Hon thi khong hien duoc');
  assert.equal(offerBlessing(poor, 'KHONG_CO_PHUOC_NAY'), false, 'id phuoc la thi khong hien duoc');
  // normalize: save cu thieu 2 field moi thi ve mac dinh, gia tri la bi loc.
  const nm = normalizeRogueMeta({ hon: 10, offeredBlessing: 'TAY_CHAC', titles: ['Người Giữ Bến'] });
  assert.equal(nm.offeredBlessing, 'TAY_CHAC', 'normalize giu phuoc da hien hop le');
  assert.deepEqual(nm.titles, ['Người Giữ Bến'], 'normalize giu tuoc hieu');
  const nm2 = normalizeRogueMeta({ offeredBlessing: 'LA', titles: 'khong-phai-mang' });
  assert.equal(nm2.offeredBlessing, null, 'normalize loc phuoc la ve null');
  assert.deepEqual(nm2.titles, [], 'normalize loc titles khong phai mang ve []');
}
// Audit 2.5: moc vo tan 15/25/50 mo tuoc hieu.
assert.deepEqual(ENDLESS_MILESTONES.map((m) => m.night), [15, 25, 50], 'moc vo tan phai la dem 15/25/50');
{
  const m = defaultRogueMeta();
  assert.deepEqual(grantEndlessMilestones(m, 14), [], 'dem 14 chua mo tuoc hieu nao');
  assert.deepEqual(grantEndlessMilestones(m, 15), ['Người Canh Bến'], 'dem 15 mo Nguoi Canh Ben (A4-TEXT #22: doi ten tranh trung thanh tich WAVE_10)');
  assert.deepEqual(grantEndlessMilestones(m, 15), [], 'mo roi thi khong mo lai');
  assert.deepEqual(grantEndlessMilestones(m, 50), ['Kẻ Canh Sông Đen', 'Huyền Thoại Bến Đầu Nguồn'], 'dem 50 mo not 2 tuoc hieu con lai');
  assert.equal(m.titles.length, 3, 'du 3 tuoc hieu sau dem 50');
}
// Game + UI noi sink/moc.
const gameSrc = read('src/game.ts');
must(gameSrc, /offerBlessing,/, 'game phai import offerBlessing');
must(gameSrc, /grantEndlessMilestones\(this\.meta\.data\.meta, this\.nightNumber\)/, 'binh minh vo tan phai cap tuoc hieu');
must(gameSrc, /this\.meta\.data\.meta\.offeredBlessing = null;/, 'chap toi phai tieu thu phuoc da hien');
must(gameSrc, /Phước đã hiến Hồn đêm trước ứng nghiệm/, 'phuoc da hien phai co banner khi ap');
const uiSrc = read('src/ui.ts');
must(uiSrc, /onOfferBlessing: \(id: string\) => boolean/, 'man mo khoa phai nhan onOfferBlessing');
must(uiSrc, /rogueOffering/, 'man mo khoa phai render muc hien Hon');
must(uiSrc, /HIẾN · \$\{OFFERING_HON_COST\} HỒN/, 'nut hien phai ghi dung gia 100 Hon');
const indexSrc = read('index.html');
must(indexSrc, /id="rogueOffering"/, 'index.html thieu muc hien Hon');

// Audit 2.9 + H7 3.3 (chon cach 1: nang cap DPS vo han dat dan): moi lan +8% dmg vinh vien.
assert.equal(ENDLESS_DMG_BASE_COST, 500, 'gia ren khoi dau 500 Hon');
assert.equal(ENDLESS_DMG_COST_STEP, 100, 'moi lan ren sau dat them 100 Hon');
assert.equal(ENDLESS_DMG_PER_STEP, 0.08, 'moi lan ren +8% dmg');
{
  const m = defaultRogueMeta();
  assert.equal(endlessDmgCost(m), 500, 'lan ren dau 500 Hon');
  assert.equal(endlessDmgMult(m), 1, 'chua ren thi nhan dmg = 1');
  assert.equal(endlessDmgMult(null), 1, 'meta null thi nhan dmg = 1');
  m.hon = 1200;
  assert.equal(buyEndlessDmg(m), true, 'du Hon thi ren duoc');
  assert.equal(m.dmgBonus, 1, 'ren xong tang 1 lan');
  assert.equal(m.hon, 700, 'ren lan 1 tru 500 Hon');
  assert.equal(endlessDmgCost(m), 600, 'lan ren 2 gia 600 Hon');
  assert.equal(endlessDmgMult(m), 1.08, 'ren 1 lan thi +8% dmg');
  assert.equal(buyEndlessDmg(m), true, 'ren lan 2 duoc voi 700 Hon');
  assert.equal(endlessDmgMult(m), 1.16, 'ren 2 lan thi +16% dmg');
  assert.equal(buyEndlessDmg(m), false, 'con 100 Hon thi khong ren duoc lan 3 (gia 700)');
  assert.equal(m.dmgBonus, 2, 'ren that bai khong tang lan');
  const nm = normalizeRogueMeta({ dmgBonus: -3 });
  assert.equal(nm.dmgBonus, 0, 'normalize kep dmgBonus am ve 0');
  const nm2 = normalizeRogueMeta({ dmgBonus: 4 });
  assert.equal(nm2.dmgBonus, 4, 'normalize giu dmgBonus');
}
// Player ap nhan dmg luc khoi tao run; man mo khoa co muc ren.
const playerSrc = read('src/player.ts');
must(playerSrc, /endlessDmgMult/, 'player phai import endlessDmgMult');
must(playerSrc, /this\.modifiers\.damageMult \+= endlessDmgMult\(meta\.meta\) - 1;/, 'player phai cong nhan dmg da ren vao modifiers');
must(gameSrc, /buyEndlessDmg\(this\.meta\.data\.meta\)/, 'man mo khoa phai noi buyEndlessDmg');
must(uiSrc, /onBuyDmg: \(\) => boolean/, 'man mo khoa phai nhan onBuyDmg');
must(uiSrc, /rogueDmg/, 'man mo khoa phai render muc ren suc manh');
must(uiSrc, /RÈN · \$\{endlessDmgCost\(meta\)\} HỒN/, 'nut ren phai ghi dung gia lan nay');
must(indexSrc, /id="rogueDmg"/, 'index.html thieu muc ren suc manh');

console.log('rogue_unlock OK');
