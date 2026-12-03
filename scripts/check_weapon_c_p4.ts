// Self-check Huong C phase 4 — CAN CHIEN DRAFT + MOD VINH VIEN MO DAU +
// DON DEAD CODE + MA TROI.
// - Can chien: het ban/nang cap trong shop; dau run draft chon 1 trong 3
//   mon ngau nhien (tai dung dialog draft); dao giu DPS goc, khong len cap.
// - Mod vinh vien: 5 mod mua 1 lan bang Hon (tong 770), ap moi run tu dau:
//   +200 dan / +5% dmg / dan roi +25% / them Sung Truong / nap nhanh 10%.
// - Dead code: infusion (WeaponInstance/Bullet) + isSilver + silverMult,
//   ammoPackCost/ammoPackAmount, GUN_STATS/statCost/upgradeStat — xoa han.
//   upgradeLevel/isAwakened gio tinh theo cap khung (Lv.5 = Thuc tinh).
// - Ma troi: phase 3 bo duc dan bac lam ma troi khong bao gio tan khi bi
//   ban (regression) — phase 4 sua: dan thuong nao trung cung xua tan.
// Chay: npx tsx scripts/check_weapon_c_p4.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const B = await import('../src/bigupdate.ts');
const { Player } = await import('../src/player.ts');
const { WeaponInstance } = await import('../src/weapons.ts');
const { computeFrameStats } = await import('../src/frame_effects.ts');
const M = await import('../src/melee.ts');
const { WeaponType } = await import('../src/types.ts');

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const gameSrc = read('src/game.ts');
const uiSrc = read('src/ui.ts');
const weaponsSrc = read('src/weapons.ts');
const playerSrc = read('src/player.ts');
const bulletSrc = read('src/bullet.ts');
const typesSrc = read('src/types.ts');
const meleeSrc = read('src/melee.ts');
const htmlSrc = read('index.html');

/** MetaSaveData toi thieu de new Player(x, y, meta) chay (chi cac truong
 *  constructor doc). */
function fakeMeta(permanentMods: string[], hon = 0): never {
  return {
    saveVersion: 4,
    highScore: 0,
    bioShards: 0,
    totalKillsAllTime: 0,
    totalBossKills: 0,
    totalBarrelKills: 0,
    unlockedAchievements: [],
    journal: [],
    endlessBest: 0,
    endlessRuns: [],
    seenTips: [],
    upgrades: {
      hpRank: 0, armorRank: 0, cashRank: 0, critRank: 0, dmgRank: 0,
      speedRank: 0, gearRank: 0, foodRank: 0, resRank: 0, dogRank: 0,
      meleeRank: 0, pointRank: 0,
    },
    settings: {},
    village: { level: 1, wood: 0, stone: 0, structures: [], folk: [], stored: [], nextId: 1 },
    meta: { ...B.defaultRogueMeta(), hon, permanentMods },
    cashKept: 0,
    playerBestLevel: 0,
    playerTotalLevels: 0,
  } as never;
}

// --- 1. Mod vinh vien: du lieu + mua ban (bigupdate.ts)
{
  assert.equal(B.PERMANENT_MOD_IDS.length, 5, 'phai co dung 5 mod vinh vien');
  assert.equal(B.PERMANENT_MOD_DEFS.MOD_AMMO_STOCK.cost, 100, 'Bang dan du phong 100 Hon');
  assert.equal(B.PERMANENT_MOD_DEFS.MOD_SHARP_BARREL.cost, 150, 'Nong da mai 150 Hon');
  assert.equal(B.PERMANENT_MOD_DEFS.MOD_BIG_POUCH.cost, 120, 'Tui dan lon 120 Hon');
  assert.equal(B.PERMANENT_MOD_DEFS.MOD_READY_BOAT.cost, 250, 'Ghe cho san 250 Hon');
  assert.equal(B.PERMANENT_MOD_DEFS.MOD_FAST_HANDS.cost, 150, 'Tay nap nhanh 150 Hon');
  const total = B.PERMANENT_MOD_IDS.reduce((a: number, id: string) => a + B.PERMANENT_MOD_DEFS[id as keyof typeof B.PERMANENT_MOD_DEFS].cost, 0);
  assert.equal(total, 770, 'tong 5 mod = 770 Hon (sink Hon moi)');
  const meta = B.defaultRogueMeta();
  meta.hon = 500;
  assert.equal(B.hasPermanentMod(meta, 'MOD_AMMO_STOCK'), false, 'chua mua thi has = false');
  assert.equal(B.buyPermanentMod(meta, 'MOD_AMMO_STOCK'), true, 'mua duoc Bang dan du phong voi 500 Hon');
  assert.equal(meta.hon, 400, 'tru 100 Hon');
  assert.equal(B.hasPermanentMod(meta, 'MOD_AMMO_STOCK'), true, 'mua xong has = true');
  assert.equal(B.buyPermanentMod(meta, 'MOD_AMMO_STOCK'), false, 'khong mua trung');
  assert.equal(meta.hon, 400, 'mua trung khong tru Hon');
  assert.equal(B.buyPermanentMod(meta, 'MOD_LA' as never), false, 'id la khong mua duoc');
  const poor = B.defaultRogueMeta();
  poor.hon = 50;
  assert.equal(B.buyPermanentMod(poor, 'MOD_AMMO_STOCK'), false, 'thieu Hon khong mua duoc');
  assert.equal(poor.hon, 50, 'thieu Hon giu nguyen Hon');
}

// --- 2. Mod ap vao Player luc tao (dmg +5% / nap nhanh 10%)
{
  const plain = new Player(0, 0, fakeMeta([]));
  assert.equal(plain.modifiers.damageMult, 1, 'khong mod: dmg x1');
  assert.equal(plain.modifiers.reloadSpeedMult, 1, 'khong mod: nap x1');
  assert.equal(plain.commonAmmo, 100, 'run moi bat dau 100 dan (mod +200 ap o startNewRun, khong phai constructor)');
  const modded = new Player(0, 0, fakeMeta(['MOD_SHARP_BARREL', 'MOD_FAST_HANDS']));
  assert.equal(modded.modifiers.damageMult, 1.05, 'Nong da mai: dmg +5% tu dau run');
  assert.equal(modded.modifiers.reloadSpeedMult, 1.1, 'Tay nap nhanh: toc do nap x1,1');
}

// --- 3. Can chien: du lieu (khong gia, khong nang cap) + draft dau run
{
  assert.equal(Object.keys(M.MELEE).length, 6, 'van du 6 mon can chien');
  for (const id of Object.keys(M.MELEE)) {
    assert.ok(!('cost' in M.MELEE[id as keyof typeof M.MELEE]), `mon ${id} khong con gia ban`);
  }
  assert.ok(!('meleeCost' in M), 'melee.ts: het meleeCost');
  assert.ok(!('MELEE_MAX_LV' in M), 'melee.ts: het MELEE_MAX_LV');
  // DPS goc giu nguyen (dao la do du phong, khong len cap).
  const dps = (id: string) => {
    const m = M.MELEE[id as keyof typeof M.MELEE];
    return Math.round((m.dmg / m.cd) * 10) / 10;
  };
  assert.equal(dps('DAO_RUA'), 100, 'Dao rua DPS goc 100');
  assert.equal(dps('MA_TAU'), 116, 'Ma tau DPS goc 116');
  assert.equal(dps('BUA'), 100, 'Bua ta DPS goc 100');
  assert.equal(dps('LIEM'), 107.1, 'Liem gat DPS goc ~107');
  assert.ok(!gameSrc.includes('meleeOwned'), 'game.ts: het meleeOwned (chi 1 dao/run)');
  assert.ok(!gameSrc.includes('meleeLv'), 'game.ts: het meleeLv (bo nang cap dao)');
  assert.ok(!gameSrc.includes('buyMelee'), 'game.ts: het buyMelee o kho');
  assert.ok(!gameSrc.includes('upgradeMelee'), 'game.ts: het upgradeMelee o kho');
  assert.ok(!gameSrc.includes('equipMelee'), 'game.ts: het equipMelee o kho');
  assert.ok(!gameSrc.includes('lv * 0.15'), 'game.ts: chem dao het nhan lv +15%');
  assert.ok(!gameSrc.includes('lv * 0.05'), 'game.ts: chem dao het giam cd theo lv');
  assert.ok(gameSrc.includes('openMeleeDraft'), 'game.ts: phai co openMeleeDraft');
  assert.ok(gameSrc.includes('CHỌN DAO ĐI RỪNG'), 'game.ts: draft dao co tieu de rieng');
  assert.ok(gameSrc.includes('MELEE_ORDER'), 'game.ts: draft dao rut tu MELEE_ORDER');
  assert.ok(gameSrc.includes('applyPermanentModsAtRunStart'), 'game.ts: phai co applyPermanentModsAtRunStart');
  assert.ok(gameSrc.includes("grantWeaponFrame('TRUONG')"), 'game.ts: Ghe cho san grant Sung Truong dau run');
  assert.ok(gameSrc.includes('addCommonAmmo(200)'), 'game.ts: Bang dan du phong +200 dan dau run');
  assert.ok(gameSrc.includes('MOD_BIG_POUCH'), 'game.ts: Tui dan lon ap luc nhat dan roi');
  assert.ok(gameSrc.includes('AMMO_DROP_COUNT * 1.25'), 'game.ts: dan roi +25% = x1,25');
  assert.ok(!uiSrc.includes('renderMelee'), 'ui.ts: het renderMelee');
  assert.ok(!uiSrc.includes("'MELEE'"), 'ui.ts: het tab MELEE o kho');
}

// --- 4. Dead code: infusion / dan bac / goi dan rieng / 6 chi so
{
  assert.ok(!weaponsSrc.includes('ammoPackCost'), 'weapons.ts: het ammoPackCost');
  assert.ok(!weaponsSrc.includes('ammoPackAmount'), 'weapons.ts: het ammoPackAmount');
  assert.ok(!weaponsSrc.includes('GUN_STATS'), 'weapons.ts: het GUN_STATS');
  assert.ok(!weaponsSrc.includes('statCost'), 'weapons.ts: het statCost');
  assert.ok(!weaponsSrc.includes('upgradeStat'), 'weapons.ts: het upgradeStat');
  assert.ok(!weaponsSrc.includes('getAwakeningName'), 'weapons.ts: het getAwakeningName (ten Thuc tinh cu)');
  assert.ok(!weaponsSrc.includes('getUpgrade'), 'weapons.ts: het getUpgrade*Mult');
  assert.ok(!weaponsSrc.includes('stats: Record'), 'weapons.ts: het field stats 6 chi so');
  assert.ok(!weaponsSrc.includes('infusion'), 'weapons.ts: het infusion');
  assert.ok(!bulletSrc.includes('infusion'), 'bullet.ts: het infusion');
  assert.ok(!bulletSrc.includes('isSilver'), 'bullet.ts: het isSilver');
  assert.ok(!typesSrc.includes('Infusion'), 'types.ts: het type Infusion');
  assert.ok(!typesSrc.includes('ammoPack'), 'types.ts: het ammoPack khoi WeaponConfig');
  assert.ok(!playerSrc.includes('.infusion'), 'player.ts: het ve infusion tren sung');
  assert.ok(!playerSrc.includes('getUpgradeDamageMult'), 'player.ts: het getUpgradeDamageMult');
  assert.ok(!gameSrc.includes('b.infusion'), 'game.ts: het b.infusion');
  assert.ok(!gameSrc.includes('b.isSilver'), 'game.ts: het b.isSilver');
  assert.ok(!gameSrc.includes('isSilver'), 'game.ts: het isSilver');
  assert.ok(!gameSrc.includes('silverMult'), 'game.ts: het silverMult');
  assert.ok(!gameSrc.includes('meleeCost'), 'game.ts: het meleeCost');
  assert.ok(!gameSrc.includes('MELEE_MAX_LV'), 'game.ts: het MELEE_MAX_LV');
  assert.ok(!uiSrc.includes('GUN_STATS'), 'ui.ts: het GUN_STATS (giu tu phase 3)');
  assert.ok(!uiSrc.includes('ĐẠN BẠC'), 'ui.ts: het tag dan bac (giu tu phase 3)');
}

// --- 5. upgradeLevel/isAwakened gio tinh theo cap khung (Lv.5 = Thuc tinh)
{
  assert.equal(computeFrameStats('LUC', []).level, 1, 'khung chua pick: Lv.1');
  assert.equal(computeFrameStats('LUC', ['LUC-A2', 'LUC-A3', 'LUC-A4', 'LUC-A5']).level, 5, 'khung 4 pick: Lv.5');
  assert.equal(computeFrameStats('LUC', ['LUC-A2', 'PICK_LA']).level, 2, 'pick la khong tinh cap');
  const w = new WeaponInstance(WeaponType.PISTOL, true);
  assert.equal(w.upgradeLevel, 1, 'sung chua co khung: cap 1');
  assert.equal(w.isAwakened, false, 'sung chua co khung: chua Thuc tinh');
  w.frameStats = computeFrameStats('LUC', ['LUC-A2', 'LUC-A3', 'LUC-A4', 'LUC-A5']);
  assert.equal(w.upgradeLevel, 5, 'khung Lv.5: upgradeLevel 5');
  assert.equal(w.isAwakened, true, 'khung Lv.5: Thuc tinh');
  w.applyStats();
  assert.equal(w.config.magazineSize, 14, 'applyStats khong stats shop: bang Luc van 14');
}

// --- 6. Mod o UI (man Mo khoa, tab HIEN & REN — lo ren)
{
  assert.ok(htmlSrc.includes('rogueMods'), 'index.html: phai co #rogueMods');
  assert.ok(htmlSrc.includes('MOD VĨNH VIỄN'), 'index.html: phai co muc MOD VINH VIEN o lo ren');
  assert.ok(uiSrc.includes('PERMANENT_MOD_DEFS'), 'ui.ts: muc mod doc tu PERMANENT_MOD_DEFS');
  assert.ok(uiSrc.includes('ĐÃ MUA'), 'ui.ts: mod da mua hien ĐÃ MUA');
  assert.ok(uiSrc.includes('onBuyMod'), 'ui.ts: openRogueDialog nhan onBuyMod');
  assert.ok(gameSrc.includes('buyPermanentMod'), 'game.ts: mua mod qua buyPermanentMod + meta.save()');
}

// --- 7. Ma troi: dan thuong xua tan (sua regression phase 3)
{
  assert.ok(gameSrc.includes('Đạn xua tan ma trơi!'), 'game.ts: dan trung ma troi hien dong moi');
  assert.ok(!gameSrc.includes('Đạn bạc xua tan'), 'game.ts: het dong dan bac xua ma troi');
  assert.ok(!gameSrc.includes('mt && b.isSilver'), 'game.ts: ma troi khong con doi dan bac');
}

console.log('weapon_c_p4 OK');
