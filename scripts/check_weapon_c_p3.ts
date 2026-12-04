// Self-check Huong C phase 3 — SHOP THU HEP + DAN 1 LOAI + INFUSION/
// THICH NGHI (goi y draft) + ROI SUNG/POI MO SUNG.
// - Kho dan chung: 1 pool cho moi sung (tru Luc Cu/No vo han); nap dan
//   tru cung 1 kho; cong dan chi 1 lan (khong loop tung sung).
// - Shop: het mua sung $ + het nang cap 6 chi so; chi con dan chung
//   $40/100 vien gia co dinh + can chien + min/luu/thap + do lang.
// - Infusion lo ren + duc dan bac: BO (hieu ung nguyen to gio o nhanh
//   sung; sat thuong boss o nhanh San C Dan bac).
// - Thich nghi: GIU khang x0,45 — chi them hien thi (draft + kho dan).
// - Roi sung: khung chua co -> tang khung (khong tu doi sung); da co ->
//   +50 XP khung; du 6 sung -> +100 dan. POI GAUGE/BOAT khong tang sung.
// Chay: npx tsx scripts/check_weapon_c_p3.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const F = await import('../src/weapon_frames.ts');
const { Player } = await import('../src/player.ts');
const { WeaponInstance } = await import('../src/weapons.ts');
const { WeaponType } = await import('../src/types.ts');

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const gameSrc = read('src/game.ts');
const uiSrc = read('src/ui.ts');
const weaponsSrc = read('src/weapons.ts');
const playerSrc = read('src/player.ts');

// --- 1. Hang so dan chung
{
  assert.equal(F.AMMO_COMMON_PRICE, 40, 'dan thuong $40/goi');
  assert.equal(F.AMMO_COMMON_PACK, 100, 'dan thuong 100 vien/goi');
  assert.equal(F.AMMO_DROP_COUNT, 100, 'dan roi +100 vien/lan');
  assert.equal(F.FORGE_AMMO_BATCH, 150, 'lo ren 1 me +150 dan chung');
  assert.equal(F.FRAME_DROP_XP, 50, 'roi sung da co khung: +50 XP khung');
  assert.equal(F.FRAME_DROP_FULL_AMMO, 100, 'du 6 sung nhat sung roi: +100 dan');
}

// --- 2. Kho dan chung (runtime, qua Player that)
{
  const p = new Player(0, 0);
  assert.equal(p.commonAmmo, 100, 'run moi bat dau voi 100 dan chung (1 goi)');
  assert.equal(p.weapons[1].reserveAmmo, 100, 'Hoa Cai thay kho chung 100');
  assert.equal(p.weapons[2].reserveAmmo, 100, 'Truong thay kho chung 100');
  // Set o 1 sung -> sung khac thay ngay (cung pool).
  p.weapons[1].reserveAmmo = 50;
  assert.equal(p.weapons[2].reserveAmmo, 50, 'set kho o Hoa Cai thi Truong cung thay 50');
  assert.equal(p.commonAmmo, 50, 'commonAmmo doc qua pool');
  p.addCommonAmmo(100);
  assert.equal(p.weapons[1].reserveAmmo, 150, 'addCommonAmmo(+100) cong vao pool');
  // Luc Cu + No + Voi: dan vo han, khong cham pool.
  assert.equal(p.weapons[0].reserveAmmo, Infinity, 'Luc Cu dan vo han');
  assert.equal(p.weapons[11].reserveAmmo, Infinity, 'No dan vo han');
  assert.equal(p.weapons[13].reserveAmmo, Infinity, 'Voi Rong dan vo han (bom nuoc song)');
  assert.equal(p.weapons[12].reserveAmmo, 150, 'Coi dung kho dan chung (150 sau khi cong 100)');
  p.weapons[0].reserveAmmo = 5;
  assert.equal(p.commonAmmo, 150, 'ghi reserve vao Luc Cu khong doi kho chung');
  // Nap dan tru kho chung: Truong bang 30, nap day tru 30.
  const rifle = p.weapons[2];
  rifle.currentAmmo = 0;
  rifle.finishReload();
  assert.equal(rifle.currentAmmo, 30, 'nap day bang Truong (30 vien)');
  assert.equal(p.commonAmmo, 120, 'nap Truong tru 30 kho chung (150 -> 120)');
  // Het dan chung -> sung thuong khong nap duoc, Luc van ban duoc.
  p.weapons[2].reserveAmmo = 0;
  assert.equal(p.weapons[2].reserveAmmo, 0, 'kho chung ve 0');
  assert.equal(p.weapons[2].startReload(1), false, 'het dan chung: khong nap duoc');
  assert.ok(p.weapons[0].canShoot(), 'het dan chung: Luc Cu van ban duoc (vo han)');
  // WeaponInstance doc lap (chua gan pool) van dung reserve rieng nhu cu.
  const solo = new WeaponInstance(WeaponType.RIFLE, true, 77);
  assert.equal(solo.reserveAmmo, 77, 'sung chua gan pool: reserve rieng 77');
  solo.addReserveAmmo(3);
  assert.equal(solo.reserveAmmo, 80, 'addReserveAmmo tren sung rieng cong dung');
  assert.ok(weaponsSrc.includes('SharedAmmoPool'), 'weapons.ts phai co SharedAmmoPool');
  assert.ok(weaponsSrc.includes('ammoPool'), 'WeaponInstance phai co ammoPool');
  assert.ok(playerSrc.includes('addCommonAmmo'), 'player.ts phai co addCommonAmmo');
}

// --- 3. Loai sat thuong khung (goi y draft) + nhan tieng Viet
{
  assert.equal(F.frameDamageKind('PHUN_DAU'), 'FIRE', 'Phun Dau: lua');
  assert.equal(F.frameDamageKind('SET'), 'SHOCK', 'Set: set');
  assert.equal(F.frameDamageKind('M79'), 'BLAST', 'M79: no');
  assert.equal(F.frameDamageKind('BAN_CA'), 'LEAD', 'Ban Ca: dan chi');
  assert.equal(F.frameDamageKind('LUC'), 'LEAD', 'Luc: dan chi');
  assert.equal(F.frameDamageKind('TRUONG'), 'LEAD', 'Truong: dan chi');
  assert.equal(F.ADAPT_KIND_LABEL.FIRE, 'LỬA', 'nhan FIRE = LUA');
  assert.equal(F.ADAPT_KIND_LABEL.SHOCK, 'SÉT', 'nhan SHOCK = SET');
  assert.equal(F.ADAPT_KIND_LABEL.BLAST, 'NỔ', 'nhan BLAST = NO');
  assert.equal(F.ADAPT_KIND_LABEL.LEAD, 'ĐẠN CHÌ', 'nhan LEAD = DAN CHI');
}

// --- 4. Shop thu hep (game.ts + ui.ts + index.html)
{
  assert.ok(!gameSrc.includes('buyWeapon:'), 'game.ts: het buyWeapon o kho (khong mua sung $)');
  assert.ok(!gameSrc.includes('upgradeWeapon:'), 'game.ts: het upgradeWeapon o kho (khong nang cap 6 chi so)');
  assert.ok(!gameSrc.includes('ammoPackPrice(slotIdx'), 'game.ts: het gia dan theo slot/dem');
  assert.ok(!gameSrc.includes('0.04 *'), 'game.ts: het leo gia dan +4%/dem');
  assert.ok(gameSrc.includes('AMMO_COMMON_PRICE'), 'game.ts: gia dan dung hang chung $40');
  assert.ok(gameSrc.includes('addCommonAmmo(AMMO_COMMON_PACK)'), 'game.ts: mua dan cong goi chung 100 vien');
  assert.ok(gameSrc.includes('hordeAdaptation: this.hordeAdaptation'), 'game.ts: kho nhan thich nghi bay');
  assert.ok(uiSrc.includes('renderAmmo'), 'ui.ts: tab kho la renderAmmo (khong renderGuns)');
  assert.ok(!uiSrc.includes('renderGuns'), 'ui.ts: het renderGuns');
  assert.ok(!uiSrc.includes('Mua súng'), 'ui.ts: het nut mua sung');
  assert.ok(!uiSrc.includes('GUN_STATS'), 'ui.ts: het bang 6 chi so');
  assert.ok(uiSrc.includes('Đạn Thường — kho chung'), 'ui.ts: kho hien so dan chung');
  assert.ok(uiSrc.includes('Bầy kháng:'), 'ui.ts: kho hien dong Bay khang');
  assert.ok(uiSrc.includes('${w.currentAmmo}'), 'ui.ts: o sung chi hien so dan trong bang');
  assert.ok(!uiSrc.includes('${w.currentAmmo}/${res}'), 'ui.ts: het o dan du tru tung sung');
  assert.ok(read('index.html').includes('KHO ĐẠN &amp; ĐỒ NGHỀ'), 'index.html: doi ten dialog thanh KHO DAN & DO NGHE');
}

// --- 5. Infusion + dan bac o lo ren: BO
{
  assert.ok(!gameSrc.includes('private nextInfusion('), 'game.ts: het nextInfusion (bo ghep nguyen to)');
  assert.ok(!gameSrc.includes('private availableInfusions('), 'game.ts: het availableInfusions');
  assert.ok(!gameSrc.includes('private infusionLabel('), 'game.ts: het infusionLabel');
  assert.ok(!gameSrc.includes('silverAmmo'), 'game.ts: het silverAmmo (bo duc dan bac)');
  assert.ok(!gameSrc.includes('ĐÚC ĐẠN BẠC'), 'game.ts: het prompt duc dan bac');
  assert.ok(gameSrc.includes('Bàn thợ nay chỉ để ngắm súng'), 'game.ts: ban tho chi con thong bao (khong nut chet)');
  assert.ok(gameSrc.includes('FORGE_AMMO_BATCH'), 'game.ts: lo ren duc dan chung theo me');
  assert.ok(gameSrc.includes('HÔM NAY ĐỦ 3 MẺ RỒI'), 'game.ts: het 3 me lo bao het luot (khong duc dan bac)');
  assert.ok(!uiSrc.includes('ĐẠN BẠC'), 'ui.ts: HUD het tag dan bac');
}

// --- 6. Dan roi / cong dan: cong 1 lan vao kho chung (khong loop sung)
{
  // Huong C phase 4: dan roi qua bien ammoGain (100 mac dinh, 125 khi co
  // mod Tui dan lon) thay vi goi thang addCommonAmmo(AMMO_DROP_COUNT).
  assert.ok(gameSrc.includes('addCommonAmmo(ammoGain)'), 'game.ts: dan roi cong qua ammoGain vao kho chung');
  assert.ok(gameSrc.includes('AMMO_DROP_COUNT * 1.25'), 'game.ts: mod Tui dan lon cho dan roi x1,25');
  assert.ok(!gameSrc.includes('ammoPackAmount * 0.65'), 'game.ts: het cong dan roi +65% goi tung sung');
  assert.ok(gameSrc.includes('addCommonAmmo(FORGE_AMMO_BATCH)'), 'game.ts: lo ren/me sao +150 vao kho chung');
  assert.ok(!gameSrc.includes('for (const w of p.weapons) w.addReserveAmmo'), 'game.ts: het loop cong dan tung sung');
  assert.ok(!gameSrc.includes('for (const w of this.player.weapons) w.addReserveAmmo'), 'game.ts: het loop dan lang gop tung sung');
  assert.ok(read('src/fishing.ts').includes('addCommonAmmo'), 'fishing.ts: cau dinh hop dan cong vao kho chung');
  assert.ok(!read('src/fishing.ts').includes('w.addReserveAmmo'), 'fishing.ts: het loop cong dan tung sung');
}

// --- 7. Roi sung + POI: khong tang sung nua
{
  assert.ok(gameSrc.includes('collectFrameDrop'), 'game.ts: phai co collectFrameDrop');
  assert.ok(gameSrc.includes('Nhặt được khung'), 'game.ts: nhat khung chua co -> toast Nhặt được khung');
  assert.ok(gameSrc.includes('KHÔNG tự đổi súng') || gameSrc.includes('KHONG tu doi sung'), 'game.ts: nhat khung KHONG tu doi sung');
  assert.ok(gameSrc.includes('FRAME_DROP_XP'), 'game.ts: khung da co -> +50 XP khung');
  assert.ok(gameSrc.includes('FRAME_DROP_FULL_AMMO'), 'game.ts: du 6 sung -> +100 dan chung');
  assert.ok(gameSrc.includes('addCommonAmmo(300)'), 'game.ts: GAUGE +300 dan chung');
  assert.ok(gameSrc.includes('addCommonAmmo(200)'), 'game.ts: BOAT +200 dan chung');
  assert.ok(gameSrc.includes("addHon(20, 'poi')"), 'game.ts: BOAT +20 Hon qua addHon');
  assert.ok(!gameSrc.includes("grantWeaponFrame('BAN_CA')"), 'game.ts: GAUGE khong grant Ban Ca nua');
  assert.ok(!gameSrc.includes("grantWeaponFrame('SET')"), 'game.ts: BOAT khong grant Set nua');
  assert.ok(!gameSrc.includes('LẤY ĐƯỢC SÚNG SÉT'), 'game.ts: BOAT het toast lay sung Set');
}

// --- 8. Thich nghi bay: GIU khang x0,45 + them hien thi
{
  assert.ok(gameSrc.includes('0.45'), 'game.ts: khang bay x0,45 van giu');
  assert.ok(gameSrc.includes('adaptMult'), 'game.ts: adaptMult van ap luc trung dich');
  assert.ok(gameSrc.includes('Bầy đêm nay kháng'), 'game.ts: draft hien goi y khang');
  assert.ok(gameSrc.includes('frameDamageKind(frameId)'), 'game.ts: draft phan loai la theo loai sat thuong khung');
  assert.ok(uiSrc.includes('card.good'), 'ui.ts: la draft hop duoc to sang (good)');
  assert.ok(uiSrc.includes('Hợp đêm nay'), 'ui.ts: la hop co dong goi y xanh');
  assert.ok(uiSrc.includes('Bầy kháng:'), 'ui.ts: kho dan hien dong Bay khang');
}

console.log('weapon_c_p3 OK');
