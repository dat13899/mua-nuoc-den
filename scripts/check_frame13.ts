// Self-check Y tuong 7 — Khung sung hiem thu 13: Sung Luoi (LUOI).
// 1. Chi mua o ghe Chu Tu: man Mo khoa bo qua SUNG_LUOI; menu ghe co
//    mon khung hiem 700 Hon; buyRogueGun mo vinh vien.
// 2. Save: normalize GIU LUOI/COI/VOI trong unlockedFrames (loi that
//    cua Y tuong 3: map V4 thieu COI/VOI nen load save rot 2 khung do).
// 3. Draft: LUOI chi vao pool khi da mo (isSoulFrame), khong vao truoc.
// 4. Co che luoi: dan isNet, ban kinh R150, giu mac dinh 2,5s.
// 5. Can bang: gia 700 Hon (dat nhat), tong 7 khung Hon = 3.200 Hon.
// Chay: npx tsx scripts/check_frame13.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const gameSrc = read('src/game.ts');
const uiSrc = read('src/ui.ts');
const bulletSrc = read('src/bullet.ts');
const weaponsSrc = read('src/weapons.ts');

const B = await import('../src/bigupdate.ts');
const F = await import('../src/weapon_frames.ts');
const W = await import('../src/weapons.ts');

// --- 1. Dinh danh khung hiem ---
assert.equal(B.ROGUE_GUN_COSTS.SUNG_LUOI, 700, 'Luoi 700 Hon');
assert.ok(B.ROGUE_GUN_COSTS.SUNG_LUOI > B.ROGUE_GUN_COSTS.SUNG_TRUONG, 'Luoi dat nhat (tren Tia 650)');
assert.ok(B.MERCHANT_ONLY_ROGUE_GUNS.has('SUNG_LUOI'), 'SUNG_LUOI phai nam trong MERCHANT_ONLY_ROGUE_GUNS');
assert.equal(B.MERCHANT_ONLY_ROGUE_GUNS.size, 1, 'chi 1 khung hiem (LUOI)');
assert.equal(F.frameHonCost('LUOI'), 700, 'frameHonCost LUOI 700');
const totalHon = (Object.values(B.ROGUE_GUN_COSTS) as number[]).reduce((a, b) => a + b, 0);
assert.equal(totalHon, 3200, `tong 7 khung Hon phai la 3.200, thay ${totalHon}`);
assert.equal(F.WEAPON_FRAMES.LUOI.weaponType, 'ROGUE_NET_GUN', 'LUOI map sang ROGUE_NET_GUN');
assert.equal(F.WEAPON_FRAMES.LUOI.name, 'Súng Lưới', 'ten khung LUOI');
assert.equal(F.WEAPON_FRAMES.LUOI.honCost, 700, 'honCost LUOI 700');
assert.ok(F.isSoulFrame('LUOI'), 'LUOI la khung Hon (vao pool draft khi da mo)');
assert.equal((W.WEAPON_DEFINITIONS as Record<string, { damage: number }>).ROGUE_NET_GUN.damage, 60, 'Luoi 60 dmg');
assert.equal((W.WEAPON_DEFINITIONS as Record<string, { netRadius: number }>).ROGUE_NET_GUN.netRadius, 150, 'Luoi R150');
assert.equal((W.WEAPON_DEFINITIONS as Record<string, { isNet: boolean }>).ROGUE_NET_GUN.isNet, true, 'Luoi isNet');

// --- 2. Man Mo khoa BO QUA khung hiem; menu ghe CO mon khung hiem ---
assert.ok(uiSrc.includes('MERCHANT_ONLY_ROGUE_GUNS.has(id)'), 'ui.ts: man Mo khoa phai bo qua khung hiem');
assert.ok(uiSrc.includes("import { VILLAGER_ROLES, ROGUE_GUN_IDS, ROGUE_CHARM_IDS, ROGUE_DOG_IDS, ROGUE_CAT_IDS, ROGUE_GUN_COSTS, ROGUE_CHARM_DEFS, ROGUE_DOG_DEFS, ROGUE_CAT_DEFS, ROGUE_GUN_TO_WEAPON, MERCHANT_ONLY_ROGUE_GUNS"), 'ui.ts: phai import MERCHANT_ONLY_ROGUE_GUNS');
assert.ok(gameSrc.includes("KHUNG HIẾM · Súng Lưới"), 'game.ts: menu ghe phai co mon khung hiem');
assert.ok(gameSrc.includes("buyRogueGun(this.meta.data.meta, 'SUNG_LUOI')"), 'game.ts: mua Luoi qua buyRogueGun (mo vinh vien)');
assert.ok(gameSrc.includes('LUOI_HON'), 'game.ts: gia Luoi qua hang LUOI_HON');
assert.ok(gameSrc.includes('triggerNetBurst'), 'game.ts: phai co triggerNetBurst');
assert.ok(gameSrc.includes('if (b.isNet)'), 'game.ts: dan luoi trung quai phai mo luoi');
assert.ok(gameSrc.includes('} else if (b.isNet) {'), 'game.ts: dan luoi dap tuong cung mo luoi');
assert.ok(gameSrc.includes('frame?.stun?.durationSec ?? 2.5'), 'game.ts: thoi gian giu mac dinh 2,5s (nhanh B keo dai)');
assert.ok(bulletSrc.includes('isNet: boolean = false'), 'bullet.ts: phai co field isNet');
assert.ok(bulletSrc.includes('netRadius: number = 0'), 'bullet.ts: phai co field netRadius');
assert.ok(bulletSrc.includes('this.isNet = !!config.isNet'), 'bullet.ts: dan doc isNet tu config');
assert.ok(bulletSrc.includes('if (this.isNet)'), 'bullet.ts: phai ve dan luoi rieng');
assert.ok(weaponsSrc.includes("if (b.netRadius) c.netRadius = b.netRadius * (f?.aoeRadiusMult ?? 1)"), 'weapons.ts: applyStats phai ap aoeRadiusMult vao netRadius');
assert.ok(weaponsSrc.includes("if (b.explosiveRadius) c.explosiveRadius = b.explosiveRadius * (f?.aoeRadiusMult ?? 1)"), 'weapons.ts: applyStats phai ap aoeRadiusMult vao explosiveRadius (sua loi COI-A)');

// --- 3. Save: normalize GIU LUOI/COI/VOI (loi that Y tuong 3) ---
{
  const raw = {
    hon: 100, danger: 0,
    guns: ['SUNG_SAN', 'SUNG_COI', 'VOI_RONG', 'SUNG_LUOI'],
    charms: [], dog: [], equippedCharms: [], bestNight: 0, offeredBlessing: null,
    titles: [], dmgBonus: 0, milestone30Shown: false,
    unlockedFrames: ['SAN', 'COI', 'VOI', 'LUOI'], permanentMods: [],
  };
  const out = B.normalizeRogueMeta(raw);
  assert.deepEqual(out.unlockedFrames, ['SAN', 'COI', 'VOI', 'LUOI'], 'normalize phai giu du 4 khung Hon (truoc fix chi con SAN)');
  // Save v3 (khong co unlockedFrames) suy ra tu guns — ca 4 khung.
  const outV3 = B.normalizeRogueMeta({ ...raw, unlockedFrames: undefined });
  assert.deepEqual(outV3.unlockedFrames, ['SAN', 'COI', 'VOI', 'LUOI'], 'save v3 suy unlockedFrames tu guns phai du 4 khung');
  // Mua Luoi qua buyRogueGun: tru Hon + mo khung.
  const meta = B.normalizeRogueMeta({ ...raw, hon: 800, guns: ['SUNG_SAN'], unlockedFrames: ['SAN'] });
  assert.equal(B.buyRogueGun(meta, 'SUNG_LUOI'), true, 'mua Luoi du Hon phai true');
  assert.equal(meta.hon, 100, 'mua Luoi 700 Hon: 800 -> 100');
  assert.ok(meta.guns.includes('SUNG_LUOI'), 'mua xong guns co SUNG_LUOI');
  assert.ok(meta.unlockedFrames.includes('LUOI'), 'mua xong unlockedFrames co LUOI');
  assert.equal(B.buyRogueGun(meta, 'SUNG_LUOI'), false, 'mua lai Luoi phai false');
}

// --- 4. Draft: LUOI chi vao pool khi da mo ---
{
  const owned: string[] = ['LUC'];
  assert.ok(!F.draftPool([], owned).includes('LUOI'), 'chua mo Luoi thi draft khong moi');
  assert.ok(F.draftPool(['LUOI'], owned).includes('LUOI'), 'da mo Luoi thi draft co the moi');
  assert.ok(!F.draftPool(['LUOI'], ['LUC', 'LUOI']).includes('LUOI'), 'da co Luoi thi draft khong moi lai');
}

// --- 5. Nhanh Luoi: 3 nhanh x 4 tier, nhan khop sim ---
{
  for (const b of ['A', 'B', 'C'] as const) {
    assert.equal(F.WEAPON_FRAMES.LUOI.branches[b].length, 4, `LUOI nhanh ${b} phai co 4 pick`);
    assert.equal(F.WEAPON_FRAMES.LUOI.branches[b][3].awakened, true, `LUOI-${b}5 phai la Thuc tinh`);
  }
  assert.equal(F.getPick('LUOI', 'B', 5).label, 'THỨC TỈNH Lưới giữ 5s + dmg +20%', 'nhan LUOI-B5 khop sim');
  assert.equal(F.getPick('LUOI', 'A', 5).label, 'THỨC TỈNH Lưới rộng +30% + dmg +25%', 'nhan LUOI-A5 khop sim');
  assert.equal(F.getPick('LUOI', 'C', 5).label, 'THỨC TỈNH Tốc bắn +30% + dmg +15% + không kẹt nòng', 'nhan LUOI-C5 khop sim');
}

console.log('check_frame13 OK');
