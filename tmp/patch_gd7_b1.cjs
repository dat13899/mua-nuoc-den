// GĐ7 B1: giá Hồn mở khóa — súng x5, bùa x3, chó x3 (sim Monte Carlo:
// Hồn/run: mới 26, đang lên 108, khá 259, giỏi 314; giá cũ 20-60 Hồn nên súng
// rẻ nhất về ngay run 1. Mục tiêu: bùa rẻ nhất ~run 1, súng đầu tiên ~2-3 run).
const fs = require('node:fs');
function rep(path, oldText, newText, label) {
  const s = fs.readFileSync(path, 'utf8');
  const n = s.split(oldText).length - 1;
  if (n !== 1) throw new Error(`${label}: tim thay ${n} lan, can dung 1 lan`);
  fs.writeFileSync(path, s.replace(oldText, newText));
  console.log(`ok ${label}`);
}

// --- src/bigupdate.ts: giá súng ---
rep('src/bigupdate.ts',
  `/** Giá Hồn mở súng (kế hoạch mục 3.1). */
export const ROGUE_GUN_COSTS: Record<RogueGunId, number> = {
  SUNG_SAN: 40,
  SUNG_TRUONG: 60,
  LUC_DOI: 50,
  NO_LIEN_THANH: 30,
};`,
  `/** Giá Hồn mở súng — GĐ7 cân bằng lại (gốc kế hoạch mục 3.1 x5: sim cho thấy
 * 1 run cho 26-314 Hồn nên giá cũ 30-60 về ngay run 1; mục tiêu súng đầu tiên
 * sau ~2-3 lần chơi). */
export const ROGUE_GUN_COSTS: Record<RogueGunId, number> = {
  SUNG_SAN: 200,
  SUNG_TRUONG: 300,
  LUC_DOI: 250,
  NO_LIEN_THANH: 150,
};`,
  'gia sung x5');
// --- bùa x3 ---
rep('src/bigupdate.ts',
  `  BUA_SAT: { name: 'Bùa Sắt', desc: 'Sát thương +20%', cost: 25 },
  BUA_GIO: { name: 'Bùa Gió', desc: 'Tốc chạy +15%', cost: 25 },
  BUA_DA: { name: 'Bùa Đá', desc: 'Máu tối đa +30', cost: 30 },
  BUA_LANG: { name: 'Bùa Lặng', desc: 'Sợ tăng chậm hơn 20%', cost: 20 },
  BUA_MAY: { name: 'Bùa May', desc: 'Tỉ lệ rơi đồ tốt +15%', cost: 35 },
  BUA_SANG: { name: 'Bùa Sáng', desc: 'Tầm nhìn đêm +20%', cost: 20 },`,
  `  BUA_SAT: { name: 'Bùa Sắt', desc: 'Sát thương +20%', cost: 75 },
  BUA_GIO: { name: 'Bùa Gió', desc: 'Tốc chạy +15%', cost: 75 },
  BUA_DA: { name: 'Bùa Đá', desc: 'Máu tối đa +30', cost: 90 },
  BUA_LANG: { name: 'Bùa Lặng', desc: 'Sợ tăng chậm hơn 20%', cost: 60 },
  BUA_MAY: { name: 'Bùa May', desc: 'Tỉ lệ rơi đồ tốt +15%', cost: 105 },
  BUA_SANG: { name: 'Bùa Sáng', desc: 'Tầm nhìn đêm +20%', cost: 60 },`,
  'gia bua x3');
// --- chó x3 ---
rep('src/bigupdate.ts',
  `  MUC_CAN_MANH: { name: 'Mực Cắn Mạnh', desc: 'Sát thương cắn +50%', cost: 20 },
  MUC_CHAY_NHANH: { name: 'Mực Chạy Nhanh', desc: 'Tốc độ chó +25%', cost: 20 },
  MUC_DANH_HOI: { name: 'Mực Đánh Hơi', desc: 'Chó tự nhặt đồ rơi quanh bạn, mang về', cost: 30 },
  MUC_CANH_GIOI: { name: 'Mực Cảnh Giới', desc: 'Chó sủa báo trước khi quái tới gần', cost: 30 },
  MUC_GIU_NHA: { name: 'Mực Giữ Nhà', desc: 'Ban đêm chó ở lại làng, cắn quái tới gần tường', cost: 40 },`,
  `  MUC_CAN_MANH: { name: 'Mực Cắn Mạnh', desc: 'Sát thương cắn +50%', cost: 60 },
  MUC_CHAY_NHANH: { name: 'Mực Chạy Nhanh', desc: 'Tốc độ chó +25%', cost: 60 },
  MUC_DANH_HOI: { name: 'Mực Đánh Hơi', desc: 'Chó tự nhặt đồ rơi quanh bạn, mang về', cost: 90 },
  MUC_CANH_GIOI: { name: 'Mực Cảnh Giới', desc: 'Chó sủa báo trước khi quái tới gần', cost: 90 },
  MUC_GIU_NHA: { name: 'Mực Giữ Nhà', desc: 'Ban đêm chó ở lại làng, cắn quái tới gần tường', cost: 120 },`,
  'gia cho x3');

// --- scripts/check_rogue_unlock.ts: cập nhật assert theo giá GĐ7 ---
rep('scripts/check_rogue_unlock.ts',
  `assert.deepEqual(ROGUE_GUN_COSTS, { SUNG_SAN: 40, SUNG_TRUONG: 60, LUC_DOI: 50, NO_LIEN_THANH: 30 }, 'gia sung khong dung ke hoach');
{
  const m = defaultRogueMeta();
  m.hon = 100;
  assert.equal(buyRogueGun(m, 'SUNG_SAN'), true, 'phai mua duoc SUNG_SAN voi 100 Hon');
  assert.equal(m.hon, 60, 'mua SUNG_SAN 40 Hon thi con 60');
  assert.ok(hasRogueGun(m, 'SUNG_SAN'), 'da mua thi hasRogueGun phai true');
  assert.equal(buyRogueGun(m, 'SUNG_SAN'), false, 'mua lai sung da mo phai false');
  assert.equal(m.hon, 60, 'mua lai khong duoc tru Hon');
  assert.equal(buyRogueGun(m, 'SUNG_TRUONG'), true, 'phai mua duoc SUNG_TRUONG voi 60 Hon');
  assert.equal(m.hon, 0, 'mua SUNG_TRUONG 60 Hon thi het');`,
  `// GĐ7: giá súng x5 so với kế hoạch gốc (sim: 1 run cho 26-314 Hồn, giá cũ về ngay run 1).
assert.deepEqual(ROGUE_GUN_COSTS, { SUNG_SAN: 200, SUNG_TRUONG: 300, LUC_DOI: 250, NO_LIEN_THANH: 150 }, 'gia sung khong dung can bang GD7');
{
  const m = defaultRogueMeta();
  m.hon = 500;
  assert.equal(buyRogueGun(m, 'SUNG_SAN'), true, 'phai mua duoc SUNG_SAN voi 500 Hon');
  assert.equal(m.hon, 300, 'mua SUNG_SAN 200 Hon thi con 300');
  assert.ok(hasRogueGun(m, 'SUNG_SAN'), 'da mua thi hasRogueGun phai true');
  assert.equal(buyRogueGun(m, 'SUNG_SAN'), false, 'mua lai sung da mo phai false');
  assert.equal(m.hon, 300, 'mua lai khong duoc tru Hon');
  assert.equal(buyRogueGun(m, 'SUNG_TRUONG'), true, 'phai mua duoc SUNG_TRUONG voi 300 Hon');
  assert.equal(m.hon, 0, 'mua SUNG_TRUONG 300 Hon thi het');`,
  'assert gia sung GD7');
rep('scripts/check_rogue_unlock.ts',
  `  { BUA_SAT: 25, BUA_GIO: 25, BUA_DA: 30, BUA_LANG: 20, BUA_MAY: 35, BUA_SANG: 20 },
  'gia bua khong dung ke hoach',`,
  `  { BUA_SAT: 75, BUA_GIO: 75, BUA_DA: 90, BUA_LANG: 60, BUA_MAY: 105, BUA_SANG: 60 },
  'gia bua khong dung can bang GD7',`,
  'assert gia bua GD7');
rep('scripts/check_rogue_unlock.ts',
  `  const m = defaultRogueMeta();
  m.hon = 200;
  for (const id of ROGUE_CHARM_IDS) assert.equal(buyRogueCharm(m, id), true, \`phai mua duoc \${id}\`);
  assert.equal(m.hon, 45, 'mua het 6 bua (155 Hon) thi con 45');`,
  `  const m = defaultRogueMeta();
  m.hon = 500;
  for (const id of ROGUE_CHARM_IDS) assert.equal(buyRogueCharm(m, id), true, \`phai mua duoc \${id}\`);
  assert.equal(m.hon, 35, 'mua het 6 bua (465 Hon) thi con 35');`,
  'assert mua het bua GD7');
rep('scripts/check_rogue_unlock.ts',
  `  { MUC_CAN_MANH: 20, MUC_CHAY_NHANH: 20, MUC_DANH_HOI: 30, MUC_CANH_GIOI: 30, MUC_GIU_NHA: 40 },
  'gia nang cap cho khong dung ke hoach',`,
  `  { MUC_CAN_MANH: 60, MUC_CHAY_NHANH: 60, MUC_DANH_HOI: 90, MUC_CANH_GIOI: 90, MUC_GIU_NHA: 120 },
  'gia nang cap cho khong dung can bang GD7',`,
  'assert gia cho GD7');
rep('scripts/check_rogue_unlock.ts',
  `  const m = defaultRogueMeta();
  m.hon = 200;
  for (const id of ROGUE_DOG_IDS) assert.equal(buyRogueDog(m, id), true, \`phai mua duoc \${id}\`);
  assert.equal(m.hon, 60, 'mua het 5 nang cap cho (140 Hon) thi con 60');`,
  `  const m = defaultRogueMeta();
  m.hon = 500;
  for (const id of ROGUE_DOG_IDS) assert.equal(buyRogueDog(m, id), true, \`phai mua duoc \${id}\`);
  assert.equal(m.hon, 80, 'mua het 5 nang cap cho (420 Hon) thi con 80');`,
  'assert mua het cho GD7');
console.log('patch GD7 B1 xong');
