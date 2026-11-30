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
const { defaultVillageSave, defaultRogueMeta } = await import('../src/bigupdate.ts');

const KEY = 'zombie_sector04_meta_v2';
const LEGACY_V1 = 'zombie_sector04_meta_v1';

// --- 1. Save cu (v2, khong co village/meta) -> mac dinh, field cu van giu
store.clear();
store.set(KEY, JSON.stringify({ highScore: 120, bioShards: 5, chapterUnlocked: 2 }));
let m = new MetaManager();
assert.deepEqual(m.data.village, defaultVillageSave(), 'save cu phai ra village mac dinh');
assert.deepEqual(m.data.meta, defaultRogueMeta(), 'save cu phai ra meta mac dinh');
assert.equal(m.data.highScore, 120, 'field cu van giu');
assert.equal(m.data.chapterUnlocked, 2, 'field cu van giu');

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
m.data.village.stored = [{ id: 'GAO', n: 5 }];
m.data.village.nextId = 4;
m.data.meta.hon = 25;
m.data.meta.danger = 1;
m.data.meta.guns = ['SUNG_SAN'];
m.data.meta.charms = ['BUA_SAT', 'BUA_GIO'];
m.data.meta.equippedCharms = ['BUA_SAT'];
m.data.meta.dog = ['MUC_CAN_MANH'];
m.data.meta.bestNight = 5;
m.data.meta.chaptersDone = 1;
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
      chaptersDone: 7,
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
assert.equal(r.chaptersDone, 3, 'chuong hoan thanh kep toi da 3');


// --- 5. Audit 9.3: save version + migrate
const { migrateSave, SAVE_VERSION } = await import('../src/meta.ts');
assert.equal(SAVE_VERSION, 2, 'SAVE_VERSION hien tai la 2');
// Save cu khong co saveVersion -> coi la v1, du lieu hop le giu nguyen, dem muc loai.
{
  const { data, report } = migrateSave({
    highScore: 50, bioShards: -3,
    village: { level: 2, wood: 5, stone: 0, structures: [
      { id: 1, kind: 'TUONG_GO', x: 0, y: 0, hp: 10, maxHp: 100, level: 1 },
      { id: 1, kind: 'TUONG_GO', x: 0, y: 0, hp: 10, maxHp: 100, level: 1 },
      { id: 2, kind: 'TUONG_LA', x: 0, y: 0, hp: 10, maxHp: 100, level: 1 },
    ], folk: [], stored: [], nextId: 3 },
    meta: { hon: 10, danger: 0, guns: ['SUNG_SAN', 'SUNG_SAN'], charms: [], dog: [], equippedCharms: [], bestNight: 0, chaptersDone: 0, offeredBlessing: null, titles: [], dmgBonus: 0 },
  } as any, 0);
  assert.equal(data.saveVersion, 2, 'migrate phai dong dau v2');
  assert.equal(report.fromVersion, 1, 'save khong co saveVersion duoc coi la v1');
  assert.equal(report.droppedStructures, 2, 'migrate dem 2 cong trinh bi loai (trung id + loai la)');
  assert.equal(report.droppedGuns, 1, 'migrate dem 1 sung trung bi loai');
  assert.equal(data.bioShards, 0, 'bioShards am kep ve 0');
  assert.equal(report.bioShardsClamped, true, 'report danh dau bioShards am');
  assert.equal(data.village.structures.length, 1, 'cong trinh hop le van giu');
  assert.equal(data.highScore, 50, 'field hop le giu nguyen');
}
// Save da co v2 + sach -> khong loai gi, fromVersion 2.
{
  const { data, report } = migrateSave({ saveVersion: 2, highScore: 10 } as any, 0);
  assert.equal(report.fromVersion, 2, 'save v2 khong can migrate');
  assert.equal(report.droppedStructures + report.droppedFolk + report.droppedGuns, 0, 'save sach khong loai muc nao');
  assert.equal(data.saveVersion, 2, 'save v2 giu dau v2');
}
// MetaManager.load() dong dau v2 ca khi save cu khong co version.
store.clear();
store.set(KEY, JSON.stringify({ highScore: 120, bioShards: 5 }));
m = new MetaManager();
assert.equal(m.data.saveVersion, 2, 'load() save cu phai dong dau v2');
assert.equal(m.data.highScore, 120, 'save cu van giu du lieu');

console.log('bigupdate_save OK');
