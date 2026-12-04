// Self-check Huong C phase 1 — data model khung sung + save migration v3->v4.
// - 14 khung map 1:1 voi sung cu, Lv.1 lay tu WEAPON_DEFINITIONS (khong hardcode).
// - 168 pick (14 khung x 3 nhanh x 4 tier), id duy nhat, Lv.5 = Thuc tinh.
// - XP 20/50/100/180, catch-up x2 duoi Lv.3, draftPool khoa khung Hon chua mo.
// - Save v3 mau (2 sung Hon + an + cho + 500 Hon) migrate -> v4 dung.
// Chay: npx tsx scripts/check_weapon_c_save.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

// localStorage chi co tren trinh duyet: gia lap bang Map truoc khi import meta.ts.
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    store.set(k, v);
  },
  removeItem: (k: string) => {
    store.delete(k);
  },
  clear: () => {
    store.clear();
  },
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size;
  },
} as Storage;

const F = await import('../src/weapon_frames.ts');
const { WEAPON_DEFINITIONS } = await import('../src/weapons.ts');
const { ROGUE_GUN_COSTS, defaultRogueMeta, normalizeRogueMeta, buyRogueGun } = await import('../src/bigupdate.ts');
const { migrateSave, SAVE_VERSION, MetaManager } = await import('../src/meta.ts');

const root = new URL('..', import.meta.url).pathname;

// --- 1. Model: 15 khung, Lv.1 lay tu dinh nghia goc, gia Hon goc, dan vo han
assert.equal(SAVE_VERSION, 4, 'SAVE_VERSION phai la 4 (phase 1)');
assert.equal(Object.keys(F.WEAPON_FRAMES).length, 15, 'phai co 15 khung');
assert.deepEqual([...F.WEAPON_FRAME_IDS].sort(), Object.keys(F.WEAPON_FRAMES).sort(), 'WEAPON_FRAME_IDS phai khop WEAPON_FRAMES');
let pickCount = 0;
const seenPickIds = new Set<string>();
for (const id of F.WEAPON_FRAME_IDS) {
  const frame = F.getFrame(id);
  const base = (WEAPON_DEFINITIONS as Record<string, { name: string; damage: number; fireRate: number; magazineSize: number }>)[F.FRAME_TO_WEAPON[id]];
  assert.ok(base, `khung ${id} phai map duoc sang WEAPON_DEFINITIONS`);
  assert.equal(frame.name, base.name, `ten khung ${id} phai lay tu dinh nghia goc`);
  assert.equal(frame.honCost, F.isSoulFrame(id) ? ROGUE_GUN_COSTS[F.FRAME_TO_ROGUE_GUN[id]!] : 0, `gia Hon khung ${id} phai khop ROGUE_GUN_COSTS (sung $ = 0)`);
  assert.equal(frame.infiniteAmmo, id === 'LUC' || id === 'NO' || id === 'VOI', `dan vo han chi Luc Cu + No + Voi (bom nuoc song) (${id})`);
  for (const b of ['A', 'B', 'C'] as const) {
    const picks = frame.branches[b];
    assert.equal(picks.length, 4, `khung ${id} nhanh ${b} phai co 4 pick (Lv2-Lv5)`);
    picks.forEach((p, i) => {
      pickCount++;
      assert.equal(p.tier, i + 2, `pick ${p.id} tier phai la ${i + 2}`);
      assert.equal(p.id, F.pickIdFor(id, b, p.tier), `pick id ${p.id} phai theo quy uoc FRAME-BRANH+TIER`);
      assert.ok(!seenPickIds.has(p.id), `pick id ${p.id} phai duy nhat`);
      seenPickIds.add(p.id);
      assert.equal(p.awakened, p.tier === 5, `chi pick Lv.5 moi la Thuc tinh (${p.id})`);
      assert.ok(p.label.length > 0 && p.effects.length > 0, `pick ${p.id} phai co label + it nhat 1 effect`);
      assert.equal(F.getPick(id, b, p.tier).id, p.id, `getPick(${id}, ${b}, ${p.tier}) phai tra dung pick`);
    });
  }
}
assert.equal(pickCount, 180, 'tong pick phai la 180 (15 khung x 3 nhanh x 4 tier)');
// Lv.1 that su dung so goc: doi chieu vai so neo (khong copy ca bang vao check).
assert.equal(F.getFrame('LUC').name, 'Súng Lục Cũ', 'ten Luc Cu tu goc');
assert.equal((WEAPON_DEFINITIONS as Record<string, { damage: number }>).PISTOL.damage, 32, 'neo: Luc Cu 32 dmg (weapons.ts)');
assert.equal((WEAPON_DEFINITIONS as Record<string, { damage: number }>).ROGUE_CROSSBOW.damage, 115, 'neo: No 115 dmg (weapons.ts)');
// Map Hon 2 chieu khop nhau + khop gia goc.
assert.deepEqual(F.ROGUE_GUN_TO_FRAME, { SUNG_SAN: 'SAN', SUNG_TRUONG: 'TIA', LUC_DOI: 'LUC_DOI', NO_LIEN_THANH: 'NO', SUNG_COI: 'COI', VOI_RONG: 'VOI', SUNG_LUOI: 'LUOI' }, 'map sung Hon cu -> khung moi');
for (const [gun, frame] of Object.entries(F.ROGUE_GUN_TO_FRAME) as [string, string][]) {
  assert.equal((F.FRAME_TO_ROGUE_GUN as Record<string, string>)[frame], gun, `map nguoc ${frame} -> ${gun}`);
}
assert.equal(F.frameHonCost('SAN'), 450, 'San 450 Hon (quyet dinh 2026-12-03 18:10)');
assert.equal(F.frameHonCost('TIA'), 650, 'Tia 650 Hon (quyet dinh 2026-12-03 18:10)');
assert.equal(F.frameHonCost('LUC_DOI'), 550, 'Song Sat 550 Hon (quyet dinh 2026-12-03 18:10)');
assert.equal(F.frameHonCost('NO'), 150, 'No 150 Hon (quyet dinh 2026-12-03 18:10)');
assert.equal(F.frameHonCost('COI'), 400, 'Coi 400 Hon (Y tuong 3 2026-12-05)');
assert.equal(F.frameHonCost('VOI'), 300, 'Voi 300 Hon (Y tuong 3 2026-12-05)');
assert.equal(F.frameHonCost('LUOI'), 700, 'Luoi 700 Hon (Y tuong 7 2026-12-05, khung hiem dat nhat)');
// Hang so dan (phase 3 dung): $40/100 vien, roi 100 vien/lan.
assert.equal(F.AMMO_COMMON_PRICE, 40, 'dan thuong $40/goi');
assert.equal(F.AMMO_COMMON_PACK, 100, 'dan thuong 100 vien/goi');
assert.equal(F.AMMO_DROP_COUNT, 100, 'dan roi 100 vien/lan (da tang tu 65)');

// --- 2. XP / level-up / catch-up / picks
assert.deepEqual([1, 2, 3, 4, 5].map((lv) => F.xpForLevel(lv)), [0, 20, 50, 100, 180], 'nguong XP 20/50/100/180');
assert.deepEqual([[0, 1], [19, 1], [20, 2], [49, 2], [50, 3], [99, 3], [100, 4], [179, 4], [180, 5], [999, 5]].map(([xp, lv]) => [F.levelForXpKills(xp), lv]), [[1, 1], [1, 1], [2, 2], [2, 2], [3, 3], [3, 3], [4, 4], [4, 4], [5, 5], [5, 5]], 'levelForXpKills dung bien');
{
  const s0 = F.createInitialRunFrameState();
  assert.deepEqual(F.ownedFrameIds(s0), ['LUC'], 'run moi chi co Luc Cu');
  assert.equal(F.canLevelUp(s0.ownedFrames[0]), false, 'Luc Lv.1 0 kill chua len cap');
  // Catch-up x2: 10 kill -> 20 XP (du Lv.2); 15 kill nua -> 50 XP (van x2 vi chua Lv.3).
  const s1 = F.addFrameKillXp(s0, 'LUC', 10);
  assert.equal(s0.ownedFrames[0].xpKills, 0, 'addFrameKillXp khong sua state cu');
  assert.equal(s1.ownedFrames[0].xpKills, 20, '10 kill duoi Lv.3 = 20 XP (x2)');
  assert.equal(s1.ownedFrames[0].kills, 10, 'kills dem dung so kill that (khong nhan x2) — phase 2: hien "da ha N con"');
  const s2 = F.addFrameKillXp(s1, 'LUC', 15);
  assert.equal(s2.ownedFrames[0].xpKills, 50, '15 kill nua = +30 XP (van x2, tong 50)');
  assert.equal(F.addFrameKillXp(s2, 'TRUONG', 10), s2, 'kill voi khung chua co tra ve state cu');
  // Len cap A-B-A-B (MIX): 4 luot len cap den Lv.5, pick cuoi la Thuc tinh.
  const r1 = F.applyBranchPick(s2, 'LUC', 'A');
  assert.ok(r1, 'du XP phai pick duoc');
  assert.equal(r1.pick.id, 'LUC-A2', 'pick dau la LUC-A2');
  assert.equal(r1.state.ownedFrames[0].level, 2, 'len Lv.2');
  assert.deepEqual(r1.state.ownedFrames[0].picks, ['LUC-A2'], 'picks ghi theo thu tu');
  assert.equal(r1.state.ownedFrames[0].branchCount.A, 1, 'branchCount A = 1');
  assert.equal(F.canLevelUp(r1.state.ownedFrames[0]), true, '50 XP du len Lv.3 ngay (ton 2 luot)');
  const r2 = F.applyBranchPick(r1.state, 'LUC', 'B');
  assert.equal(r2!.pick.id, 'LUC-B3', 'pick thu 2 la LUC-B3');
  assert.equal(F.canLevelUp(r2!.state.ownedFrames[0]), false, '50 XP chua du Lv.4 (can 100)');
  // Het catch-up khi da Lv.3: 25 kill = +25 XP (khong x2) -> 75; them 25 -> 100.
  const s3 = F.addFrameKillXp(r2!.state, 'LUC', 25);
  assert.equal(s3.ownedFrames[0].xpKills, 75, 'o Lv.3 kill XP khong nhan doi nua');
  const s4 = F.addFrameKillXp(s3, 'LUC', 25);
  assert.equal(s4.ownedFrames[0].xpKills, 100, 'them 25 kill = 100 XP');
  const r3 = F.applyBranchPick(s4, 'LUC', 'A');
  const s5 = F.addFrameKillXp(r3!.state, 'LUC', 80);
  assert.equal(s5.ownedFrames[0].xpKills, 180, 'them 80 kill = 180 XP');
  const r4 = F.applyBranchPick(s5, 'LUC', 'B');
  assert.equal(r4!.pick.id, 'LUC-B5', 'pick cuoi la LUC-B5');
  assert.equal(r4!.pick.awakened, true, 'LUC-B5 la Thuc tinh');
  assert.equal(r4!.state.ownedFrames[0].level, 5, 'dat Lv.5');
  assert.deepEqual(r4!.state.ownedFrames[0].picks, ['LUC-A2', 'LUC-B3', 'LUC-A4', 'LUC-B5'], 'duong MIX A-B-A-B');
  assert.deepEqual(r4!.state.ownedFrames[0].branchCount, { A: 2, B: 2, C: 0 }, 'branchCount MIX');
  assert.equal(F.canLevelUp(r4!.state.ownedFrames[0]), false, 'Lv.5 khong len cap nua');
  assert.equal(F.applyBranchPick(r4!.state, 'LUC', 'A'), null, 'Lv.5 pick nua phai null');
  assert.equal(F.applyBranchPick(s0, 'LUC', 'A'), null, 'chua du XP pick phai null');
  assert.equal(F.applyBranchPick(s0, 'TRUONG', 'A'), null, 'khung chua co pick phai null');
  assert.equal(F.applyBranchPick(s2, 'LUC', 'D' as never), null, 'nhanh la pick phai null');
}

// --- 3. Draft pool: chi khung chua co; khung Hon chi khi da mo
{
  assert.deepEqual(F.draftPool([], ['LUC']), ['HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY'], 'chua mo khung Hon nao: pool chi 7 khung $ chua co');
  assert.deepEqual(F.draftPool(['SAN', 'NO'], ['LUC']), ['HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY', 'SAN', 'NO'], 'da mo SAN + NO: pool them 2 khung Hon do');
  assert.deepEqual(F.draftPool(['SAN', 'TIA', 'LUC_DOI', 'NO'], ['LUC']), ['HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY', 'SAN', 'TIA', 'LUC_DOI', 'NO'], 'mo het 4 khung Hon cu: pool 11 khung');
  assert.deepEqual(F.draftPool(['SAN', 'TIA', 'LUC_DOI', 'NO', 'COI', 'VOI'], ['LUC']), ['HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY', 'SAN', 'TIA', 'LUC_DOI', 'NO', 'COI', 'VOI'], 'mo het 6 khung Hon: pool 13 khung');
  assert.deepEqual(F.draftPool(['SAN', 'TIA', 'LUC_DOI', 'NO', 'COI', 'VOI'], [...F.WEAPON_FRAME_IDS]), [], 'da co het 14 khung: pool rong');
  assert.deepEqual(F.draftPool(['SAN'], ['LUC', 'SAN']), ['HOA_CAI', 'TRUONG', 'M79', 'PHUN_DAU', 'SET', 'BAN_CA', 'SUNG_MAY'], 'khung Hon da co khong vao pool lai');
  // drawDraft: 3 la khac nhau, nam trong pool; rng giong nhau -> ket qua giong nhau.
  const pool = F.draftPool(['SAN', 'NO'], ['LUC']);
  const seeded = (seed: number) => { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; };
  const d1 = F.drawDraft(pool, 3, seeded(42));
  const d2 = F.drawDraft(pool, 3, seeded(42));
  assert.deepEqual(d1, d2, 'cung seed phai rut cung 3 la');
  assert.equal(d1.length, 3, 'rut dung 3 la');
  assert.equal(new Set(d1).size, 3, '3 la phai khac nhau');
  assert.ok(d1.every((x) => pool.includes(x)), '3 la phai nam trong pool');
  const small = F.drawDraft(['LUC', 'NO'], 3, seeded(7));
  assert.equal(small.length, 2, 'pool nho hon 3 thi tra het pool');
  assert.deepEqual([...small].sort(), ['LUC', 'NO'], 'pool 2 khung tra dung 2 khung do');
}

// --- 4. Save migration v3 -> v4 (mau tay: 2 sung Hon + an + cho + 500 Hon)
{
  const v3save = {
    saveVersion: 3,
    highScore: 1200,
    bioShards: 55,
    totalKillsAllTime: 777,
    totalBossKills: 9,
    totalBarrelKills: 3,
    unlockedAchievements: [],
    journal: ['stele'],
    endlessBest: 12,
    endlessRuns: [],
    seenTips: [],
    upgrades: { hpRank: 3, dmgRank: 10, cashRank: 2 },
    village: { level: 2, wood: 40, stone: 12, structures: [], folk: [], stored: [], nextId: 1 },
    meta: {
      hon: 500, danger: 2, guns: ['SUNG_TRUONG', 'NO_LIEN_THANH'],
      charms: ['BUA_SAT'], equippedCharms: ['BUA_SAT'], dog: ['MUC_CAN_MANH'],
      bestNight: 6, offeredBlessing: null, titles: [], dmgBonus: 1, milestone30Shown: false,
    },
    cashKept: 80,
    playerBestLevel: 4,
    playerTotalLevels: 9,
  };
  const { data, report } = migrateSave(v3save as never, 0);
  assert.equal(report.fromVersion, 3, 'save mau phai nhan fromVersion 3');
  assert.equal(data.saveVersion, 4, 'migrate v3 -> v4 phai dong dau 4');
  assert.deepEqual(data.meta.unlockedFrames, ['TIA', 'NO'], '2 sung Hon cu map 1:1 sang khung (SUNG_TRUONG->TIA, NO_LIEN_THANH->NO)');
  assert.deepEqual(data.meta.permanentMods, [], 'truong mod moi mac dinh rong');
  assert.deepEqual(data.meta.guns, ['SUNG_TRUONG', 'NO_LIEN_THANH'], 'truong guns cu GIU NGUYEN (khong xoa)');
  assert.deepEqual(data.meta.charms, ['BUA_SAT'], 'an giu nguyen');
  assert.deepEqual(data.meta.dog, ['MUC_CAN_MANH'], 'cho giu nguyen');
  assert.equal(data.meta.hon, 500, 'Hon 500 giu nguyen');
  assert.equal(data.meta.danger, 2, 'danger giu nguyen (chi tinh lai khi fromVersion < 3)');
  assert.equal(report.droppedGuns, 0, 'khong rot sung nao khi migrate v3 sach');
  assert.equal(data.bioShards, 55, 'ngoc giu nguyen');
  assert.equal(data.endlessBest, 12, 'ky luc dem giu nguyen');
  assert.equal(data.cashKept, 80, 'tien giu giu nguyen');
  // Save v3 khong co khoi meta: ve mac dinh v4 (khung rong, mod rong).
  const { data: d2 } = migrateSave({ saveVersion: 3, highScore: 10 } as never, 0);
  assert.deepEqual(d2.meta.unlockedFrames, [], 'save v3 thieu meta -> khung rong');
  assert.deepEqual(d2.meta.permanentMods, [], 'save v3 thieu meta -> mod rong');
  assert.equal(d2.saveVersion, 4, 'save v3 thieu meta van len dau 4');
  // default + normalize truc tiep.
  assert.deepEqual(defaultRogueMeta().unlockedFrames, [], 'default khung rong');
  assert.deepEqual(defaultRogueMeta().permanentMods, [], 'default mod rong');
  assert.deepEqual(normalizeRogueMeta({ guns: ['SUNG_SAN', 'SUNG_SAN', 'SUNG_MAY'] }).unlockedFrames, ['SAN'], 'normalize: sung trung + la bi loai, chi giu SAN');
  assert.deepEqual(normalizeRogueMeta({ guns: [], unlockedFrames: ['SAN', 'SAN', 'TIA', 'KHUNG_LA'] }).unlockedFrames, ['SAN', 'TIA'], 'normalize: khung trung + la bi loai');
  assert.deepEqual(normalizeRogueMeta({ guns: ['SUNG_SAN'], unlockedFrames: [] }).unlockedFrames, ['SAN'], 'normalize: guns va frames hop nhat (khong mat khung da mo)');
  // Huong C phase 4: normalize mod chi giu id that trong PERMANENT_MOD_DEFS
  // (placeholder 'MOD_A'/'MOD_MO_DAU' cua phase 1 gio la id la, bi loai).
  assert.deepEqual(normalizeRogueMeta({ permanentMods: ['MOD_AMMO_STOCK', '', 'MOD_AMMO_STOCK', 42, 'MOD_LA'] }).permanentMods, ['MOD_AMMO_STOCK'], 'normalize: mod rong/so/trung/la bi loai, chi giu id that');
  // buyRogueGun dong bo khung moi.
  {
    const meta = defaultRogueMeta();
    meta.hon = 500;
    assert.equal(buyRogueGun(meta, 'SUNG_SAN'), true, 'mua duoc SUNG_SAN voi 500 Hon');
    assert.deepEqual(meta.guns, ['SUNG_SAN'], 'guns them SUNG_SAN');
    assert.deepEqual(meta.unlockedFrames, ['SAN'], 'unlockedFrames dong bo SAN');
    assert.equal(meta.hon, 50, 'tru 450 Hon');
    assert.equal(buyRogueGun(meta, 'SUNG_SAN'), false, 'mua trung khong tru Hon');
    assert.equal(meta.hon, 50, 'mua trung giu nguyen Hon');
  }
  // Round-trip v4 qua MetaManager: khung + mod giu nguyen.
  store.clear();
  const KEY = 'zombie_sector04_meta_v2';
  const mm = new MetaManager();
  mm.data.meta.hon = 500;
  mm.data.meta.guns = ['SUNG_TRUONG'];
  mm.data.meta.unlockedFrames = ['TIA'];
  mm.data.meta.permanentMods = ['MOD_SHARP_BARREL'];
  mm.save();
  const mm2 = new MetaManager();
  assert.deepEqual(mm2.data.meta.unlockedFrames, ['TIA'], 'round-trip v4 giu khung');
  assert.deepEqual(mm2.data.meta.permanentMods, ['MOD_SHARP_BARREL'], 'round-trip v4 giu mod');
  assert.deepEqual(mm2.data.meta.guns, ['SUNG_TRUONG'], 'round-trip v4 giu guns cu');
  assert.equal(mm2.data.saveVersion, 4, 'round-trip v4 dong dau 4');
  void KEY;
}

// --- 5. Noi state run vao Player (khong doi logic cu): chi kiem tra source
{
  const playerSrc = fs.readFileSync(root + 'src/player.ts', 'utf8');
  assert.ok(playerSrc.includes('runFrames: RunFrameState = createInitialRunFrameState()'), 'Player phai co field runFrames khoi tao tu createInitialRunFrameState');
  assert.ok(playerSrc.includes("from './weapon_frames'"), 'player.ts phai import weapon_frames');
  const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
  assert.ok(gameSrc.includes('this.player = new Player('), 'startNewRun phai tao Player moi (=> runFrames reset theo run)');
}

console.log('weapon_c_save OK');
