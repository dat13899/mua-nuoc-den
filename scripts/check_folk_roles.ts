// Self-check: GĐ3 dan lang co vai tro — logic thuan trong folk_roles.ts + xp trong normalize.
// - Cong thuc cap dan, cap dan, so dan, thu nhap/san luong/sua chua theo cap.
// - Thap gac: thap trong, uu tien THAP truoc CHOI; thap khong dan van tu ban (thang cu).
// - Ten dan on dinh theo id; xp luu trong normalize (thieu -> 0, am -> 0, qua lon -> kep).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_folk_roles.ts
import assert from 'node:assert/strict';

const {
  folkCap,
  folkLevelForXp,
  applyFolkXp,
  guardStats,
  guardCheerStats,
  GUARD_TOWER_BASE,
  TURRET_UNMANNED_BASE,
  farmerYield,
  builderRepairRate,
  BUILDER_WOOD_PER_HP,
  vendorIncome,
  storedCapacity,
  FOLK_VALUE,
  folkName,
  availableGuardPosts,
  availableGardenPosts,
} = await import('../src/folk_roles.ts');
const { normalizeVillageSave, postLabel } = await import('../src/bigupdate.ts');
import fs from 'node:fs';
const gameSrc = fs.readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');

// --- 1. Dan so toi da: 6 + 2×cap lang + 2×nha dan
assert.equal(folkCap(1, 0), 8, 'cap 1, 0 nha -> 8 dan');
assert.equal(folkCap(2, 1), 12, 'cap 2, 1 nha -> 12 dan');
assert.equal(folkCap(3, 3), 18, 'cap 3, 3 nha -> 18 dan');
assert.equal(folkCap(0, 0), 8, 'cap lang kep toi thieu 1');

// --- 2. Cap dan theo xp: 6 -> cap 2, 18 -> cap 3
assert.equal(folkLevelForXp(0), 1, '0 xp -> cap 1');
assert.equal(folkLevelForXp(5), 1, '5 xp -> cap 1');
assert.equal(folkLevelForXp(6), 2, '6 xp -> cap 2');
assert.equal(folkLevelForXp(17), 2, '17 xp -> cap 2');
assert.equal(folkLevelForXp(18), 3, '18 xp -> cap 3');
assert.equal(folkLevelForXp(999), 3, 'xp lon -> cap 3');

// --- 3. Cong xp: len cap dung nguong, khong doi object goc
const f0 = { id: 1, role: 'THO' as const, level: 1, postId: null };
const r1 = applyFolkXp(f0, 5);
assert.equal(r1.folk.level, 1, '5 xp chua len cap');
assert.equal(r1.leveledUp, false, 'khong len cap');
assert.equal(f0.level, 1, 'khong doi object goc');
const r2 = applyFolkXp(f0, 6);
assert.equal(r2.folk.level, 2, '6 xp len cap 2');
assert.equal(r2.leveledUp, true, 'bao len cap');
const r3 = applyFolkXp({ ...f0, level: 2, xp: 17 }, 1);
assert.equal(r3.folk.level, 3, '18 xp len cap 3');
assert.equal(r3.leveledUp, true, 'bao len cap 3');

// --- 4. Thap gac (audit 2.2): thap trong lam nen, dan gac chi cong them —
// giao dan len thap khong bao gio lam thap yeu di.
assert.deepEqual(GUARD_TOWER_BASE, { range: 430, fireRate: 7.0, damage: 24 }, 'nen thap gac = thap trong');
assert.deepEqual(TURRET_UNMANNED_BASE, { range: 430, fireRate: 7.0, damage: 24 }, 'thap khong dan tu ban nhu cu');
const unmannedDps = TURRET_UNMANNED_BASE.damage * TURRET_UNMANNED_BASE.fireRate;
const g1 = guardStats(1);
assert.equal(g1.range, 430, 'tam gac cap 1 = 430 (bang thap trong)');
assert.ok(Math.abs(g1.fireRate - 7.0) < 1e-9 && Math.abs(g1.damage - 24) < 1e-9, 'cap 1: 7.0/s, 24 dmg = nen thap trong');
assert.ok(g1.damage * g1.fireRate >= unmannedDps, 'cap 1: DPS gac phai >= DPS thap trong (168)');
const g3 = guardStats(3);
assert.equal(g3.range, 470, 'cap 3: tam +40 (430 + 20 x 2)');
assert.ok(Math.abs(g3.damage - 31.2) < 1e-9, 'cap 3: sat thuong +30% (24 x 1.3)');
assert.ok(g3.damage * g3.fireRate > g1.damage * g1.fireRate, 'cap 3 DPS phai cao hon cap 1');
// Co vu: manh hon nen gac, khong yeu hon thap trong.
const c1 = guardCheerStats(1);
assert.ok(c1.damage * c1.fireRate > g1.damage * g1.fireRate, 'co vu cap 1 DPS phai cao hon gac thuong');
assert.ok(c1.damage * c1.fireRate > unmannedDps, 'co vu DPS phai cao hon thap trong');

// --- 4b. Game dung chung 1 nguon so thap gac (audit 2.2): khong con hard-code 55/2.4.
assert.ok(!gameSrc.includes('t.damage = 55'), 'game khong duoc ghi de t.damage = 55');
assert.ok(!gameSrc.includes('t.fireRate = 2.4'), 'game khong duoc ghi de t.fireRate = 2.4');
assert.equal((gameSrc.match(/this\.cheerMannedTurrets\(\);/g) ?? []).length, 3, 'co vu phai goi cheerMannedTurrets o 3 cho: don ca, hat boi, mung lan');
assert.ok(gameSrc.includes('guardCheerStats(1)'), 'thap dan cuu phai dung guardCheerStats(1) khi co vu');
assert.ok(gameSrc.includes('const gs = guardStats(1);'), 'co dau chu re phai dung guardStats(1)');

// --- 5. Nong dan / tho / buon ban / kho
assert.deepEqual(farmerYield(1), [{ id: 'RAU', n: 3 }, { id: 'CU', n: 2 }], 'nong dan cap 1: 3 rau + 2 cu');
assert.deepEqual(farmerYield(3), [{ id: 'RAU', n: 5 }, { id: 'CU', n: 4 }], 'nong dan cap 3: 5 rau + 4 cu');
assert.equal(builderRepairRate(1), 5, 'tho cap 1: 5 HP/s');
assert.equal(builderRepairRate(3), 9, 'tho cap 3: 9 HP/s');
assert.equal(BUILDER_WOOD_PER_HP, 25, '1 go / 25 HP sua');
assert.equal(vendorIncome(1), 10, 'buon ban cap 1: $10/sang');
assert.equal(vendorIncome(3), 30, 'buon ban cap 3: $30/sang');
assert.equal(storedCapacity(0), 20, 'khong kho: chua 20 do');
assert.equal(storedCapacity(2), 120, '2 kho: chua 120 do');
assert.equal(FOLK_VALUE, 25, '1 dan tinh $25 vao cap lang');

// --- 6. Ten dan on dinh theo id
assert.equal(folkName(1), 'Anh Sáu', 'id 1 -> Anh Sáu');
assert.equal(folkName(2), 'Cô Ba', 'id 2 -> Cô Ba');
assert.notEqual(folkName(1), folkName(21), 'id 21 khac ten id 1');
assert.equal(folkName(21), 'Anh Sáu 2', 'id 21 -> Anh Sáu 2');

// --- 7. Thap trong: loai thap da co dan, uu tien THAP truoc CHOI
const mk = (id: number, kind: 'THAP_CANH' | 'VUON_LANG', build: 'THAP' | 'CHOI' | 'AO_CA', hp = 150) =>
  ({ id, kind, x: 0, y: 0, hp, maxHp: 150, level: 1, build }) as never;
const structs = [mk(2, 'THAP_CANH', 'CHOI'), mk(1, 'THAP_CANH', 'THAP'), mk(3, 'THAP_CANH', 'THAP', 0)];
const folk = [{ id: 10, role: 'CANH_GAC' as const, level: 1, postId: 1 }];
const free = availableGuardPosts(structs as never, folk);
assert.deepEqual(free.map((s) => s.id), [2], 'thap 1 da co dan, thap 3 het HP -> chi con chòi 2');
assert.deepEqual(availableGuardPosts(structs as never, []).map((s) => s.id), [1, 2], 'khong ai gac: THAP truoc CHOI, thap het HP loai');
const gardens = [mk(5, 'VUON_LANG', 'AO_CA', 80), mk(6, 'VUON_LANG', 'AO_CA', 0)];
assert.deepEqual(availableGardenPosts(gardens as never, []), [gardens[0]], 'vuon het HP khong dung duoc');
assert.equal(postLabel(mk(1, 'THAP_CANH', 'THAP') as never), 'Tháp súng #1', 'nhan thap');
assert.equal(postLabel(mk(2, 'THAP_CANH', 'CHOI') as never), 'Chòi canh #2', 'nhan chòi');

// --- 8. xp trong normalize: thieu -> 0, am -> 0, qua lon -> kep
const norm = (raw: unknown) => normalizeVillageSave(raw);
let d = norm({ folk: [{ id: 1, role: 'THO', level: 2, postId: null, xp: 12 }] });
assert.equal(d.folk[0].xp, 12, 'xp giu nguyen');
d = norm({ folk: [{ id: 1, role: 'THO', level: 1, postId: null }] });
assert.equal(d.folk[0].xp, 0, 'thieu xp -> 0');
d = norm({ folk: [{ id: 1, role: 'THO', level: 1, postId: null, xp: -5 }] });
assert.equal(d.folk[0].xp, 0, 'xp am -> 0');
d = norm({ folk: [{ id: 1, role: 'THO', level: 3, postId: null, xp: 99999 }] });
assert.equal(d.folk[0].xp, 1000, 'xp qua lon -> kep 1000');

// --- 9. Giao viec (B6): gac chiem thap theo thu tu, het thap thi khong con; doi vai
// tro ve Dan thuong thi thap trong lai; nong dan chiem vuon, het vuon thi dung ruong
const gstructs = [mk(1, 'THAP_CANH', 'THAP'), mk(2, 'THAP_CANH', 'CHOI')];
const gfolk = [
  { id: 1, role: 'CANH_GAC' as const, level: 1, postId: 1 },
  { id: 2, role: 'CANH_GAC' as const, level: 1, postId: 2 },
];
assert.deepEqual(availableGuardPosts(gstructs as never, gfolk), [], '2 thap da co 2 dan gac -> het thap trong');
const gfolkBack = [{ id: 1, role: 'DAN_THUONG' as const, level: 1, postId: null }, gfolk[1]];
assert.deepEqual(availableGuardPosts(gstructs as never, gfolkBack).map((s) => s.id), [1], 'dan 1 ve Dan thuong -> thap 1 trong lai');
const vstructs = [mk(5, 'VUON_LANG', 'AO_CA', 80)];
const vfolk = [{ id: 3, role: 'NONG_DAN' as const, level: 1, postId: 5 }];
assert.deepEqual(availableGardenPosts(vstructs as never, vfolk), [], 'vuon duy nhat da co nong dan -> het vuon');
assert.deepEqual(availableGardenPosts(vstructs as never, []), [vstructs[0]], 'chua ai trong vuon -> vuon trong');
assert.equal(postLabel(mk(5, 'VUON_LANG', 'AO_CA') as never), 'Ao cá #5', 'nhan vuon');

// H8 2.4: seedAndLinkFolk phai tinh lai cap lang (silent) sau khi link dan.
assert.ok(gameSrc.includes('this.recomputeVillageLevel(true);'), 'seedAndLinkFolk phai goi recomputeVillageLevel(true) sau khi link dan (H8 2.4)');
assert.ok(gameSrc.includes('private recomputeVillageLevel(silent = false)'), 'recomputeVillageLevel phai co tham so silent (H8 2.4)');

console.log('folk_roles OK');
