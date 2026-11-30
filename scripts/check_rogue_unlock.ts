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
  hasRogueGun,
  hasRogueCharm,
  hasRogueDog,
  isRogueCharmEquipped,
  buyRogueGun,
  buyRogueCharm,
  toggleRogueCharm,
  buyRogueDog,
  MAX_EQUIPPED_CHARMS,
} from '../src/bigupdate';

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
must(game, /this\.meta\.data\.meta\.hon \+= honGot/, 'onZombieKilled chua cong Hon vao meta.hon');

// 2. Mua súng trừ Hồn đúng + mở 1 lần dùng mãi.
// GĐ7: giá súng x5 so với kế hoạch gốc (sim: 1 run cho 26-314 Hồn, giá cũ về ngay run 1).
assert.deepEqual(ROGUE_GUN_COSTS, { SUNG_SAN: 200, SUNG_TRUONG: 300, LUC_DOI: 250, NO_LIEN_THANH: 60 }, 'gia sung khong dung can bang GD7 + audit 2.3 (No 150 -> 60)');
{
  const m = defaultRogueMeta();
  m.hon = 500;
  assert.equal(buyRogueGun(m, 'SUNG_SAN'), true, 'phai mua duoc SUNG_SAN voi 500 Hon');
  assert.equal(m.hon, 300, 'mua SUNG_SAN 200 Hon thi con 300');
  assert.ok(hasRogueGun(m, 'SUNG_SAN'), 'da mua thi hasRogueGun phai true');
  assert.equal(buyRogueGun(m, 'SUNG_SAN'), false, 'mua lai sung da mo phai false');
  assert.equal(m.hon, 300, 'mua lai khong duoc tru Hon');
  assert.equal(buyRogueGun(m, 'SUNG_TRUONG'), true, 'phai mua duoc SUNG_TRUONG voi 300 Hon');
  assert.equal(m.hon, 0, 'mua SUNG_TRUONG 300 Hon thi het');
  assert.equal(buyRogueGun(m, 'LUC_DOI'), false, 'het Hon thi khong mua duoc');
  assert.ok(!hasRogueGun(m, 'LUC_DOI'), 'chua mua thi hasRogueGun phai false');
}
// Map súng roguelite -> WeaponType: đủ 4, khác nhau, khứ hồi đúng.
assert.equal(ROGUE_GUN_IDS.length, 4, 'phai co 4 sung roguelite');
for (const id of ROGUE_GUN_IDS) {
  const wt = ROGUE_GUN_TO_WEAPON[id];
  assert.ok(/^ROGUE_/.test(wt), `sung ${id} phai map sang WeaponType ROGUE_*`);
  assert.equal(rogueGunIdForWeapon(wt), id, `map nguoc cua ${id} phai dung`);
}
// Định nghĩa súng mới: chùm 5 viên / xa chuẩn / nhanh / tên vô hạn.
must(weapons, /ROGUE_SHOTGUN\]: \{[\s\S]*?bulletsPerShot: 5/, 'Sung San phai ban chum 5 vien');
must(weapons, /ROGUE_RIFLE\]: \{[\s\S]*?damage: 450/, 'Sung Ban Tia phai damage 450 (audit 2.1)');
must(weapons, /ROGUE_DUAL\]: \{[\s\S]*?fireRate: 9/, 'Luc Doi phai fireRate 9');
must(weapons, /type === WeaponType\.ROGUE_CROSSBOW \? Infinity/, 'No Lien Thanh phai dan du tru vo han');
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
must(game, /equippedCharms\.includes\('BUA_LANG'\)\) rate \*= 0\.8/, 'BUA_LANG chua giam so tang 20% o updateFear');
must(game, /equippedCharms\.includes\('BUA_MAY'\) \? 1\.15 : 1/, 'BUA_MAY chua +15% roi o rollDrop');
must(spawner, /roll > 0\.23 \* dropMult/, 'rollDrop chua nhan dropMult');
must(lighting, /playerLightMult: number = 1/, 'Lighting chua co playerLightMult');
must(lighting, /185 \* this\.playerLightMult/, 'BUA_SANG chua mo rong tam nhin dem');
must(game, /equippedCharms\.includes\('BUA_SANG'\)\) m \*= 1\.2/, 'BUA_SANG chua x1.2 tam nhin trong applyNightLightMult (GĐ5)');

// 4. Chó Mực: mua đủ 5, cộng dồn, không mua trùng.
assert.deepEqual(
  Object.fromEntries(ROGUE_DOG_IDS.map((id) => [id, ROGUE_DOG_DEFS[id].cost])),
  { MUC_CAN_MANH: 60, MUC_CHAY_NHANH: 60, MUC_DANH_HOI: 90, MUC_CANH_GIOI: 90, MUC_GIU_NHA: 120 },
  'gia nang cap cho khong dung can bang GD7',
);
{
  const m = defaultRogueMeta();
  m.hon = 500;
  for (const id of ROGUE_DOG_IDS) assert.equal(buyRogueDog(m, id), true, `phai mua duoc ${id}`);
  assert.equal(m.hon, 80, 'mua het 5 nang cap cho (420 Hon) thi con 80');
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
must(ui, /ĐÊM CAO NHẤT.*CHƯƠNG ĐÃ QUA.*CẤP HIỂM/, 'dialog chua hien ky luc dem/chuong/cap hiem');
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
assert.equal(ROGUE_DOG_IDS.length, 5, 'phai co 5 nang cap cho');

console.log('rogue_unlock OK');
