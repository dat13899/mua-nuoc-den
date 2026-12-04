// Self-check: save big update — khoi village + meta trong MetaSaveData.
// - Save cu (thieu 2 khoi, ca dang v2 lan v1) load ra mac dinh, game chay binh thuong.
// - Save/load round-trip giu nguyen village + meta.
// - Du lieu hong (loai la, hp am, role la, mo khoa trung/lạ, bua deo chua so huu) bi chuan hoa, khong crash.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_bigupdate_save.ts
import assert from 'node:assert/strict';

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

const { MetaManager } = await import('../src/meta.ts');
const { defaultVillageSave, defaultRogueMeta, normalizeVillageSave } = await import('../src/bigupdate.ts');

const KEY = 'zombie_sector04_meta_v2';
const LEGACY_V1 = 'zombie_sector04_meta_v1';

// --- 1. Save cu (v2, khong co village/meta) -> mac dinh, field cu van giu
store.clear();
store.set(KEY, JSON.stringify({ highScore: 120, bioShards: 5, chapterUnlocked: 2, gameCompleted: true, bestWave: 9 }));
let m = new MetaManager();
assert.deepEqual(m.data.village, defaultVillageSave(), 'save cu phai ra village mac dinh');
assert.deepEqual(m.data.meta, defaultRogueMeta(), 'save cu phai ra meta mac dinh');
assert.equal(m.data.highScore, 120, 'field cu van giu');
assert.ok(!('chapterUnlocked' in m.data), 'M10: chapterUnlocked phai bien mat sau migrate v3');
assert.ok(!('gameCompleted' in m.data), 'M10: gameCompleted phai bien mat sau migrate v3');
assert.ok(!('bestWave' in m.data), 'M10: bestWave phai bien mat sau migrate v3');

// --- 2. Save cu dang v1 (chi co key v1) -> mac dinh
store.clear();
store.set(LEGACY_V1, JSON.stringify({ highScore: 77 }));
m = new MetaManager();
assert.deepEqual(m.data.village, defaultVillageSave(), 'save v1 phai ra village mac dinh');
assert.deepEqual(m.data.meta, defaultRogueMeta(), 'save v1 phai ra meta mac dinh');

// --- 3. Round-trip: ghi village + meta day du, doc lai giu nguyen
store.clear();
m = new MetaManager();
m.data.village.level = 2;
m.data.village.wood = 40;
m.data.village.stone = 12;
m.data.village.structures = [
  { id: 1, kind: 'TUONG_GO', x: 100, y: 200, hp: 80, maxHp: 100, level: 1, build: 'TUONG' },
  { id: 2, kind: 'THAP_CANH', x: 300, y: 400, hp: 150, maxHp: 150, level: 2, build: 'THAP' },
];
m.data.village.folk = [{ id: 3, role: 'CANH_GAC', level: 2, xp: 0, postId: 2 }];
// NPC/POI P1: village co dan CANH_GAC + cong trinh -> normalize grant U0/U1/U2/U3/U9
// (phuong an 1); ghi luon vao ban goc de round-trip deepEqual dung.
m.data.village.unlocks = ['U0', 'U1', 'U2', 'U3', 'U9'];
m.data.village.stored = [{ id: 'GAO', n: 5 }];
m.data.village.nextId = 4;
// Farm P1: village co farm day du -> round-trip giu nguyen (normalize idempotent).
m.data.village.farm = {
  unlocks: ['N0', 'N1', 'N2'],
  plots: [{ x: 1000, y: 700, cell: 0, crop: 'LUA', plantedDay: 5, wateredDay: 6 }],
  coops: [{ kind: 'GA', x: 1000, y: 800, cell: 10, count: 4, fedDay: 6, meals: 0, eggs: 3, hp: 25 }],
  ponds: [{ x: 1000, y: 900, cell: 20, fish: 'RO', count: 5, stockedDay: 4, fedDay: 6, scaredDay: -1 }],
  kitchen: { x: 1300, y: 800, cell: 13 },
  recipes: ['Canh rau'],
  cooked: ['Canh rau'],
  dishSellDay: 6,
  dishSellCount: 2,
  farmDay: 7,
};
m.data.meta.hon = 25;
m.data.meta.danger = 1;
m.data.meta.guns = ['SUNG_SAN'];
m.data.meta.unlockedFrames = ['SAN']; // Huong C v4: guns + frames hop nhat khi load
m.data.meta.charms = ['BUA_SAT', 'BUA_GIO'];
m.data.meta.equippedCharms = ['BUA_SAT'];
m.data.meta.dog = ['MUC_CAN_MANH'];
m.data.meta.bestNight = 5;
m.save();
const m2 = new MetaManager();
assert.deepEqual(m2.data.village, m.data.village, 'round-trip village phai giu nguyen');
assert.deepEqual(m2.data.meta, m.data.meta, 'round-trip meta phai giu nguyen');

// --- 4. Du lieu hong -> chuan hoa an toan, khong crash
store.clear();
store.set(
  KEY,
  JSON.stringify({
    village: {
      level: 99,
      wood: -5,
      stone: 3.7,
      structures: [
        { id: 1, kind: 'TUONG_GO', x: 10, y: 20, hp: -30, maxHp: 100, level: 9 },
        { id: 1, kind: 'TUONG_GO', x: 0, y: 0, hp: 10, maxHp: 100, level: 1 },
        { id: 2, kind: 'TUONG_LA', x: 0, y: 0, hp: 10, maxHp: 100, level: 1 },
        { id: 3, kind: 'THAP_CANH', x: 1.9, y: 2.1, hp: 999, maxHp: 150, level: 1 },
      ],
      folk: [
        { id: 4, role: 'CANH_GAC', level: 5, postId: 3 },
        { id: 5, role: 'LAM_THUE', level: 1, postId: null },
        { id: 6, role: 'THO', level: 1, postId: 999 },
      ],
      stored: [
        { id: 'GAO', n: 2 },
        { id: 'GAO', n: 3 },
        { id: '', n: 1 },
        { id: 'CA', n: 0 },
      ],
      nextId: 2,
    },
    meta: {
      hon: -10,
      danger: 2,
      guns: ['SUNG_SAN', 'SUNG_SAN', 'SUNG_MAY'],
      charms: ['BUA_SAT', 'BUA_GIO', 'BUA_DA', 'BUA_LANG'],
      equippedCharms: ['BUA_SAT', 'BUA_MAY', 'BUA_GIO', 'BUA_DA', 'BUA_LANG'],
      dog: ['MUC_CAN_MANH', 'MUC_CAN_MANH'],
      bestNight: 4,
    },
  }),
);
m = new MetaManager();
const v = m.data.village;
assert.equal(v.level, 3, 'cap lang kep toi da 3');
assert.equal(v.wood, 0, 'go am ve 0');
assert.equal(v.stone, 3, 'da lam tron xuong');
assert.equal(v.structures.length, 2, 'chi giu 2 cong trinh hop le (trung id + loai la bi loai)');
assert.equal(v.structures[0].hp, 0, 'hp am kep ve 0');
assert.equal(v.structures[0].level, 3, 'cap cong trinh kep toi da 3');
assert.equal(v.structures[0].build, 'TUONG', 'thieu build thi ve mac dinh theo loai');
assert.equal(v.structures[1].build, 'THAP', 'thieu build thi ve mac dinh theo loai');
assert.equal(v.structures[1].hp, 150, 'hp vuot max kep ve max');
assert.equal(v.folk.length, 2, 'chi giu 2 dan hop le (role la bi loai)');
assert.equal(v.folk[0].level, 3, 'cap dan kep toi da 3');
assert.equal(v.folk[0].postId, 3, 'postId dung thi giu');
assert.equal(v.folk[1].postId, null, 'postId khong ton tai ve null');
assert.deepEqual(v.stored, [{ id: 'GAO', n: 5 }], 'kho gop trung id, bo id rong/so luong 0');
assert.equal(v.nextId, 7, 'nextId phai vuot id lon nhat da dung');
const r = m.data.meta;
assert.equal(r.hon, 0, 'Hon am ve 0');
assert.deepEqual(r.guns, ['SUNG_SAN'], 'sung trung + la bi loai');
assert.deepEqual(r.dog, ['MUC_CAN_MANH'], 'nang cap cho trung bi loai');
assert.deepEqual(r.equippedCharms, ['BUA_SAT', 'BUA_GIO', 'BUA_DA'], 'bua deo: chi bua da so huu, toi da 3');


// --- 5. Audit 9.3: save version + migrate
const { migrateSave, SAVE_VERSION } = await import('../src/meta.ts');
assert.equal(SAVE_VERSION, 4, 'SAVE_VERSION hien tai la 4');
// Save cu khong co saveVersion -> coi la v1, du lieu hop le giu nguyen, dem muc loai.
{
  const { data, report } = migrateSave({
    highScore: 50, bioShards: -3,
    village: { level: 2, wood: 5, stone: 0, structures: [
      { id: 1, kind: 'TUONG_GO', x: 0, y: 0, hp: 10, maxHp: 100, level: 1 },
      { id: 1, kind: 'TUONG_GO', x: 0, y: 0, hp: 10, maxHp: 100, level: 1 },
      { id: 2, kind: 'TUONG_LA', x: 0, y: 0, hp: 10, maxHp: 100, level: 1 },
    ], folk: [], stored: [], nextId: 3 },
    meta: { hon: 10, danger: 0, guns: ['SUNG_SAN', 'SUNG_SAN'], charms: [], dog: [], equippedCharms: [], bestNight: 0, offeredBlessing: null, titles: [], dmgBonus: 0 },
  } as any, 0);
  assert.equal(data.saveVersion, 4, 'migrate phai dong dau v4');
  assert.equal(report.fromVersion, 1, 'save khong co saveVersion duoc coi la v1');
  assert.equal(report.droppedStructures, 2, 'migrate dem 2 cong trinh bi loai (trung id + loai la)');
  assert.equal(report.droppedGuns, 1, 'migrate dem 1 sung trung bi loai');
  assert.equal(data.bioShards, 0, 'bioShards am kep ve 0');
  assert.equal(report.bioShardsClamped, true, 'report danh dau bioShards am');
  assert.equal(data.village.structures.length, 1, 'cong trinh hop le van giu');
  assert.equal(data.highScore, 50, 'field hop le giu nguyen');
}
// Save da co v2 + sach -> migrate len v4, khong loai gi, fromVersion 2.
{
  const { data, report } = migrateSave({ saveVersion: 2, highScore: 10 } as any, 0);
  assert.equal(report.fromVersion, 2, 'save v2 migrate len v4');
  assert.equal(report.droppedStructures + report.droppedFolk + report.droppedGuns, 0, 'save sach khong loai muc nao');
  assert.equal(data.saveVersion, 4, 'save v2 len dau v4');
}
// MetaManager.load() dong dau v4 ca khi save cu khong co version.
store.clear();
store.set(KEY, JSON.stringify({ highScore: 120, bioShards: 5 }));
m = new MetaManager();
assert.equal(m.data.saveVersion, 4, 'load() save cu phai dong dau v4');
assert.equal(m.data.highScore, 120, 'save cu van giu du lieu');

// --- 6. M10: migrate v2 -> v3 — save co tien trinh chuong 2/3
{
  const { migrateSave: migrateV3 } = await import('../src/meta.ts');
  const { data, report } = migrateV3({
    saveVersion: 2, highScore: 500, bioShards: 40, endlessBest: 12,
    chapterUnlocked: 3, gameCompleted: true, bestWave: 9,
    journal: ['stele', 'mg_arrival', 'src_gate', 'ending', 'healer'],
    village: { level: 2, wood: 40, stone: 12, structures: [{ id: 1, kind: 'TUONG_GO', x: 100, y: 200, hp: 80, maxHp: 100, level: 1, build: 'TUONG' }], folk: [{ id: 3, role: 'CANH_GAC', level: 2, xp: 0, postId: 1 }], stored: [], nextId: 4 },
    meta: { hon: 25, danger: 2, guns: ['SUNG_SAN'], charms: ['BUA_SAT'], equippedCharms: ['BUA_SAT'], dog: ['MUC_CAN_MANH'], bestNight: 12, chaptersDone: 3, offeredBlessing: null, titles: [], dmgBonus: 1, milestone30Shown: false },
  } as any, 0);
  assert.equal(report.fromVersion, 2, 'migrate v2 -> v3: fromVersion 2');
  assert.equal(data.saveVersion, 4, 'migrate v2 -> v3: dong dau v4');
  assert.equal(data.highScore, 500, 'migrate v2 -> v3: diem giu nguyen');
  assert.equal(data.bioShards, 40, 'migrate v2 -> v3: ngoc giu nguyen');
  assert.equal(data.endlessBest, 12, 'migrate v2 -> v3: ky luc dem giu nguyen');
  assert.equal(data.village.level, 2, 'migrate v2 -> v3: cap lang giu nguyen');
  assert.equal(data.village.structures.length, 1, 'migrate v2 -> v3: cong trinh giu nguyen');
  assert.equal(data.village.folk.length, 1, 'migrate v2 -> v3: dan giu nguyen');
  assert.equal(data.meta.hon, 25, 'migrate v2 -> v3: Hon giu nguyen');
  assert.deepEqual(data.meta.guns, ['SUNG_SAN'], 'migrate v2 -> v3: mo khoa sung giu nguyen');
  assert.equal(data.meta.danger, 2, 'migrate v2 -> v3: danger = max(2, floor(12/5)) = 2');
  assert.ok(!('chapterUnlocked' in data), 'migrate v2 -> v3: chapterUnlocked bien mat');
  assert.ok(!('gameCompleted' in data), 'migrate v2 -> v3: gameCompleted bien mat');
  assert.ok(!('bestWave' in data), 'migrate v2 -> v3: bestWave bien mat');
  assert.ok(!('chaptersDone' in data.meta), 'migrate v2 -> v3: chaptersDone bien mat');
  assert.deepEqual(data.journal, ['stele', 'healer'], 'migrate v2 -> v3: journal chi con id ch1');
  assert.equal(report.droppedJournal, 3, 'migrate v2 -> v3: loai 3 trang nhat ky chuong cu');
}
// Danger noi khi endlessBest cao hon danger cu.
{
  const { migrateSave: migrateV3b } = await import('../src/meta.ts');
  const { data } = migrateV3b({ saveVersion: 2, endlessBest: 27, meta: { danger: 1 } } as any, 0);
  assert.equal(data.meta.danger, 5, 'migrate v2 -> v3: danger = max(1, floor(27/5)) = 5');
}
// Danger khong vuot cap 10.
{
  const { migrateSave: migrateV3c } = await import('../src/meta.ts');
  const { data } = migrateV3c({ saveVersion: 2, endlessBest: 60, meta: { danger: 0 } } as any, 0);
  assert.equal(data.meta.danger, 10, 'migrate v2 -> v3: danger cap 10');
}


// --- 7. A6-F#2: migrateSave khu gia tri upgrades am / khong phai so + field so la.
// Truoc fix: hpRank -3 giu nguyen -> getUpgradeCost = 12 + (-3)*10 = -18 Hon
// (mua duoc tra them); hpRank 'abc' -> NaN -> bioShards thanh NaN, shop Hon vo.
{
  const { migrateSave: migrateA6F2, META_UPGRADE_DEFS } = await import('../src/meta.ts');
  const { data } = migrateA6F2({
    saveVersion: 2, highScore: 'zzz', bioShards: 'abc',
    totalKillsAllTime: 'zzz', totalBossKills: -5, totalBarrelKills: -1,
    endlessBest: '27', cashKept: -20,
    playerBestLevel: 'x', playerTotalLevels: 'x',
    upgrades: { hpRank: -3, dmgRank: 'abc', pointRank: 99, speedRank: Infinity, cashRank: 7.9 },
  } as any, 0);
  assert.equal(data.upgrades.hpRank, 0, 'A6-F#2: hpRank -3 -> 0');
  assert.equal(data.upgrades.dmgRank, 0, "A6-F#2: dmgRank 'abc' -> 0");
  assert.equal(data.upgrades.pointRank, 5, 'A6-F#2: pointRank 99 kep ve maxRank 5');
  assert.equal(data.upgrades.speedRank, 0, 'A6-F#2: speedRank Infinity -> 0 (khong phai so huu han)');
  assert.equal(data.upgrades.cashRank, 7, 'A6-F#2: cashRank 7.9 lam tron xuong 7');
  assert.equal(data.upgrades.armorRank, 0, 'A6-F#2: upgrade thieu ve 0');
  assert.equal(data.totalKillsAllTime, 0, "A6-F#2: totalKillsAllTime 'zzz' -> 0");
  assert.equal(data.totalBossKills, 0, 'A6-F#2: totalBossKills -5 -> 0');
  assert.equal(data.totalBarrelKills, 0, 'A6-F#2: totalBarrelKills -1 -> 0');
  assert.equal(data.endlessBest, 0, "A6-F#2: endlessBest '27' -> 0");
  assert.equal(data.meta.danger, 0, "A6-F#2: endlessBest la khong lam danger thanh NaN");
  assert.equal(data.cashKept, 0, 'A6-F#2: cashKept -20 -> 0');
  assert.equal(data.playerBestLevel, 1, "A6-F#2: playerBestLevel 'x' -> 1");
  assert.equal(data.playerTotalLevels, 0, "A6-F#2: playerTotalLevels 'x' -> 0");
  assert.equal(data.bioShards, 0, "A6-F#2: bioShards 'abc' -> 0");
  assert.equal(data.highScore, 0, "A6-F#2: highScore 'zzz' -> 0");
  for (const [k, v] of Object.entries(data.upgrades)) {
    assert.equal(typeof v, 'number', 'A6-F#2: upgrade ' + k + ' phai la so');
    assert.ok(Number.isFinite(v) && v >= 0, 'A6-F#2: upgrade ' + k + ' phai huu han va >= 0');
  }
  for (const [k, v] of Object.entries({ totalKillsAllTime: data.totalKillsAllTime, totalBossKills: data.totalBossKills, endlessBest: data.endlessBest, cashKept: data.cashKept, playerTotalLevels: data.playerTotalLevels, bioShards: data.bioShards })) {
    assert.ok(Number.isFinite(v) && v >= 0, 'A6-F#2: field so ' + k + ' phai huu han va >= 0');
  }
  // Lo hong gia am da dong: sau migrate, gia hpRank la 12 (khong phai -18),
  // mua that tru 12 Hon chu khong duoc tra them.
  store.clear();
  store.set(KEY, JSON.stringify({ saveVersion: 2, bioShards: 100, upgrades: { hpRank: -3, dmgRank: -2 } }));
  const mm = new MetaManager();
  const hpDef = META_UPGRADE_DEFS.find((d) => d.key === 'hpRank');
  assert.equal(mm.data.upgrades.hpRank, 0, 'A6-F#2 live: hpRank -3 ve 0 khi load');
  assert.equal(mm.data.upgrades.dmgRank, 0, 'A6-F#2 live: dmgRank -2 ve 0 khi load');
  assert.equal(mm.getUpgradeCost(hpDef), 12, 'A6-F#2 live: gia hpRank sau migrate la 12, khong am');
  assert.equal(mm.buyUpgrade(hpDef), true, 'A6-F#2 live: mua duoc voi gia duong');
  assert.equal(mm.data.bioShards, 88, 'A6-F#2 live: mua tru 12 Hon (100 -> 88), khong duoc tra them');
  assert.equal(mm.data.upgrades.hpRank, 1, 'A6-F#2 live: hpRank 0 -> 1 sau khi mua');
}
// --- 7b. A6-F#2 hoi quy: save v2 HOP LE van migrate dung nhu cu (so do audit 6 §3.1).
{
  const { migrateSave: migrateValid } = await import('../src/meta.ts');
  const { data } = migrateValid({
    saveVersion: 2, highScore: 1200, bioShards: 55, endlessBest: 12, cashKept: 80,
    totalKillsAllTime: 777, totalBossKills: 9, totalBarrelKills: 3,
    playerBestLevel: 4, playerTotalLevels: 9,
    upgrades: { hpRank: 3, dmgRank: 10, cashRank: 2 },
    village: { level: 2, wood: 40, stone: 12, structures: [
      { id: 1, kind: 'TUONG_GO', x: 100, y: 200, hp: 80, maxHp: 100, level: 1, build: 'TUONG' },
      { id: 2, kind: 'NHA_DAN', x: 300, y: 400, hp: 200, maxHp: 200, level: 1, build: 'NHA' },
    ], folk: [
      { id: 3, role: 'NONG_DAN', level: 2, xp: 7, postId: null },
      { id: 4, role: 'CANH_GAC', level: 3, xp: 20, postId: 1 },
    ], stored: [], nextId: 5 },
    meta: { hon: 55, danger: 2, guns: ['SUNG_TRUONG', 'LUC_DOI'], charms: ['BUA_SAT'], equippedCharms: ['BUA_SAT'], dog: ['MUC_CAN_MANH'], bestNight: 12, offeredBlessing: null, titles: [], dmgBonus: 0, milestone30Shown: false },
  } as any, 0);
  assert.equal(data.meta.danger, 2, 'A6-F#2 hoi quy: danger = max(2, floor(12/5)) = 2');
  assert.equal(data.bioShards, 55, 'A6-F#2 hoi quy: Hon 55 giu nguyen');
  assert.equal(data.endlessBest, 12, 'A6-F#2 hoi quy: endlessBest 12 giu nguyen');
  assert.equal(data.cashKept, 80, 'A6-F#2 hoi quy: cashKept 80 giu nguyen');
  assert.equal(data.totalKillsAllTime, 777, 'A6-F#2 hoi quy: totalKills 777 giu nguyen');
  assert.equal(data.playerBestLevel, 4, 'A6-F#2 hoi quy: bestLevel 4 giu nguyen');
  assert.equal(data.playerTotalLevels, 9, 'A6-F#2 hoi quy: totalLevels 9 giu nguyen');
  assert.equal(data.upgrades.hpRank, 3, 'A6-F#2 hoi quy: hpRank 3 giu nguyen');
  assert.equal(data.upgrades.dmgRank, 10, 'A6-F#2 hoi quy: dmgRank 10 (max) giu nguyen');
  assert.equal(data.village.structures.length, 2, 'A6-F#2 hoi quy: 2 cong trinh giu nguyen');
  assert.equal(data.village.folk.length, 2, 'A6-F#2 hoi quy: 2 dan giu nguyen');
  assert.deepEqual(data.meta.guns, ['SUNG_TRUONG', 'LUC_DOI'], 'A6-F#2 hoi quy: sung giu nguyen');
  assert.equal(data.meta.bestNight, 12, 'A6-F#2 hoi quy: bestNight 12 giu nguyen');
}

// --- 6. NPC/POI mo dan (P1): unlocks/placements/poiPlots + grant save cu phuong an 1
{
  // 6a. Save cu co dan CANH_GAC + NONG_DAN, chua co key unlocks -> grant U0/U1/U2/U9 + U3/U4
  const old = normalizeVillageSave({
    level: 2, wood: 40, stone: 0,
    structures: [{ id: 1, kind: 'THAP_CANH', x: 100, y: 200, hp: 150, maxHp: 150, level: 1, build: 'THAP' }],
    folk: [
      { id: 2, role: 'CANH_GAC', level: 2, xp: 0, postId: 1 },
      { id: 3, role: 'NONG_DAN', level: 1, xp: 0, postId: null },
      { id: 4, role: 'DAN_THUONG', level: 1, xp: 0, postId: null },
    ],
    stored: [], nextId: 5,
  });
  assert.deepEqual(old.unlocks, ['U0', 'U1', 'U2', 'U3', 'U4', 'U9'], 'grant save cu: U0/U1/U2/U9 + U3/U4 theo role, khong U5/U6/U7/U8/U10');
  assert.ok(!('placements' in old), 'grant save cu: khong co placements');
  assert.ok(!('poiPlots' in old), 'grant save cu: khong co poiPlots');

  // 6b. Save cu co THO + BUON_BAN -> grant them U5/U6
  const old2 = normalizeVillageSave({
    level: 1, wood: 0, stone: 0, structures: [],
    folk: [
      { id: 2, role: 'THO', level: 1, xp: 0, postId: null },
      { id: 3, role: 'BUON_BAN', level: 1, xp: 0, postId: null },
    ],
    stored: [], nextId: 4,
  });
  assert.deepEqual(old2.unlocks, ['U0', 'U1', 'U2', 'U5', 'U6', 'U9'], 'grant save cu: THO/BUON_BAN -> U5/U6');

  // 6c. Save moi tinh (lang trong, khong lich su) -> KHONG grant, phai lam quest
  const fresh = normalizeVillageSave({ level: 1, wood: 0, stone: 0, structures: [], folk: [], stored: [], nextId: 1 });
  assert.ok(!('unlocks' in fresh), 'save moi: khong co key unlocks (lam quest tu U0)');

  // 6d. Round-trip: save moi co du 3 truong -> doc lai giong het
  const full = normalizeVillageSave({
    level: 2, wood: 10, stone: 0,
    structures: [{ id: 1, kind: 'THAP_CANH', x: 100, y: 200, hp: 150, maxHp: 150, level: 1, build: 'THAP' }],
    folk: [
      { id: 2, role: 'CANH_GAC', level: 2, xp: 0, postId: 1 },
      { id: 3, role: 'DAN_THUONG', level: 1, xp: 0, postId: null },
    ],
    stored: [], nextId: 4,
    unlocks: ['U0', 'U3'],
    placements: [{ folkId: 2, x: 1200, y: 760, cell: 5 }, { folkId: 3, x: 1300, y: 760, cell: 6 }],
    poiPlots: [{ poi: 'HEALER', x: 1400, y: 760, cell: 7 }],
  });
  assert.deepEqual(full.unlocks, ['U0', 'U3'], 'round-trip: unlocks giu nguyen');
  assert.deepEqual(full.placements, [{ folkId: 2, x: 1200, y: 760, cell: 5 }, { folkId: 3, x: 1300, y: 760, cell: 6 }], 'round-trip: placements giu nguyen');
  assert.deepEqual(full.poiPlots, [{ poi: 'HEALER', x: 1400, y: 760, cell: 7 }], 'round-trip: poiPlots giu nguyen');
  assert.deepEqual(normalizeVillageSave(full), full, 'round-trip lan 2: normalize idempotent');

  // 6e. Du lieu hong -> loc sach, khong crash; unlocks [] giu key (danh dau save moi tinh nang)
  const bad = normalizeVillageSave({
    level: 1, wood: 0, stone: 0, structures: [],
    folk: [{ id: 2, role: 'DAN_THUONG', level: 1, xp: 0, postId: null }],
    stored: [], nextId: 3,
    unlocks: ['U3', 'XX', 'U3', 5, 'U7'],
    placements: [
      { folkId: 2, x: 1200, y: 760, cell: 5 },
      { folkId: 2, x: 1300, y: 760, cell: 6 },
      { folkId: 99, x: 1300, y: 760, cell: 6 },
      { folkId: 2, x: NaN, y: 760, cell: 6 },
      { folkId: 2, x: 1300, y: 760, cell: -1 },
    ],
    poiPlots: [
      { poi: 'HEALER', x: 1400, y: 760, cell: 7 },
      { poi: 'HEALER', x: 1500, y: 760, cell: 8 },
      { poi: 'BOGUS', x: 1500, y: 760, cell: 8 },
      { poi: 'STALL', x: Infinity, y: 760, cell: 8 },
    ],
  });
  assert.deepEqual(bad.unlocks, ['U3', 'U7'], 'loc unlocks: bo id la + trung lap');
  assert.deepEqual(bad.placements, [{ folkId: 2, x: 1200, y: 760, cell: 5 }], 'loc placements: trung folkId + dan khong ton tai + NaN + cell am bi loai');
  assert.deepEqual(bad.poiPlots, [{ poi: 'HEALER', x: 1400, y: 760, cell: 7 }], 'loc poiPlots: trung poi + poi la + x vo cuc bi loai');
  const emptyUnlocks = normalizeVillageSave({ level: 1, wood: 0, stone: 0, structures: [], folk: [], stored: [], nextId: 1, unlocks: [] });
  assert.deepEqual(emptyUnlocks.unlocks, [], 'unlocks [] giu key (save da co tinh nang, khong grant lai)');
}

// --- 8. Farm P1: save cu khong farm -> khong co key; save co farm -> round-trip; du lieu hong -> loc sach
{
  // 8a. MetaManager round-trip: farm day du giu nguyen qua save/load.
  const fullFarm = {
    unlocks: ['N0', 'N1', 'N2'],
    plots: [{ x: 1000, y: 700, cell: 0, crop: 'LUA', plantedDay: 5, wateredDay: 6 }],
    coops: [{ kind: 'GA', x: 1000, y: 800, cell: 10, count: 4, fedDay: 6, meals: 0, eggs: 3, hp: 25 }],
    ponds: [{ x: 1000, y: 900, cell: 20, fish: 'RO', count: 5, stockedDay: 4, fedDay: 6, scaredDay: -1 }],
    kitchen: { x: 1300, y: 800, cell: 13 },
    recipes: ['Canh rau'],
    cooked: ['Canh rau'],
    dishSellDay: 6,
    dishSellCount: 2,
    farmDay: 7,
  };
  store.clear();
  const mm = new MetaManager();
  (mm.data.village as unknown as { farm: unknown }).farm = fullFarm;
  mm.save();
  const mm2 = new MetaManager();
  assert.deepEqual(mm2.data.village.farm, fullFarm, 'farm round-trip qua MetaManager phai giu nguyen');
  assert.deepEqual(normalizeVillageSave(mm2.data.village).farm, fullFarm, 'farm normalize idempotent sau load');
  // 8b. Save cu (village khong co key farm) -> load ra khong co key farm (farm trong, khong grant).
  store.clear();
  store.set(KEY, JSON.stringify({ village: { level: 2, wood: 10, stone: 0, structures: [], folk: [], stored: [], nextId: 1 } }));
  const mm3 = new MetaManager();
  assert.ok(!('farm' in mm3.data.village), 'save cu khong farm: load khong them key farm');
  assert.deepEqual(normalizeVillageSave({ level: 1, wood: 0, stone: 0, structures: [], folk: [], stored: [], nextId: 1 }).farm, undefined, 'normalize village khong farm: farm undefined');
  // 8c. Farm hong -> loc sach, khong crash (chi tiet day du o check_farm.ts muc 10).
  const bad = normalizeVillageSave({
    level: 1, wood: 0, stone: 0, structures: [], folk: [], stored: [], nextId: 1,
    farm: {
      unlocks: ['N0', 'XX', 'N0'],
      plots: [{ x: 1, y: 2, cell: 0, crop: 'LUA', plantedDay: 5, wateredDay: 6 }, { x: 1, y: 2, cell: 0, crop: 'OT', plantedDay: 1, wateredDay: 1 }],
      coops: [{ kind: 'GA', x: 1, y: 2, cell: 10, count: 99, fedDay: 1, meals: 0, eggs: 0, hp: 99 }],
      ponds: [{ x: 1, y: 2, cell: 20, fish: 'LOC', count: 9, stockedDay: 1, fedDay: 1, scaredDay: 1 }],
      kitchen: null, recipes: ['Canh rau', 'Mon la'], cooked: ['Canh rau', 'Mon la'], dishSellDay: -4, dishSellCount: -2, farmDay: -4,
    },
  });
  assert.deepEqual(bad.farm!.unlocks, ['N0'], 'farm hong: unlocks la bi loai');
  assert.equal(bad.farm!.plots!.length, 1, 'farm hong: trung cell bi loai');
  assert.equal(bad.farm!.coops![0].count, 6, 'farm hong: so ga kep ve 6');
  assert.equal(bad.farm!.ponds![0].count, 5, 'farm hong: so ca kep ve 5');
  assert.deepEqual(bad.farm!.recipes, ['Canh rau'], 'farm hong: mon la bi loai');
  assert.deepEqual(bad.farm!.cooked, ['Canh rau'], 'farm hong: mon nau la bi loai');
  assert.equal(bad.farm!.dishSellDay, -1, 'farm hong: dishSellDay am ve -1');
  assert.equal(bad.farm!.dishSellCount, 0, 'farm hong: dishSellCount am ve 0');
  assert.equal(bad.farm!.farmDay, 0, 'farm hong: farmDay am ve 0');
}

console.log('bigupdate_save OK');
