// GĐ7 B2: gỗ/tháp/cấp làng — sim baseline: tháp ngày 10-11 (cần 75 gỗ, tối đa
// 8 gỗ/ngày), mục tiêu tháp sau ~3 đêm (ngày 4). Bó gỗ chợ 5 -> 8, ngưỡng cấp 2
// $300 -> $200, tường 8 -> 6 gỗ, nhà dân 15 -> 10 gỗ, tháp 25 -> 15 gỗ.
const fs = require('node:fs');
function rep(path, oldText, newText, label) {
  const s = fs.readFileSync(path, 'utf8');
  const n = s.split(oldText).length - 1;
  if (n !== 1) throw new Error(`${label}: tim thay ${n} lan, can dung 1 lan`);
  fs.writeFileSync(path, s.replace(oldText, newText));
  console.log(`ok ${label}`);
}

// 1. Bó gỗ chợ nổi: +5 -> +8 gỗ (giá $10 không đổi) — gỗ/ngày tối đa 3 chặt + 8 = 11.
rep('src/game.ts',
  `      else if (mb.kind === 'GO') {
        this.meta.data.village.wood += 5;
        this.meta.save();`,
  `      else if (mb.kind === 'GO') {
        // GĐ7: bó gỗ +5 -> +8 (gỗ là nút thắt: tháp cần 15 gỗ + lên cấp 2)
        this.meta.data.village.wood += 8;
        this.meta.save();`,
  'bo go cho +8');
rep('src/game.ts',
  `          ? \` · +5 gỗ (đang có \${this.meta.data.village.wood})\``,
  `          ? \` · +8 gỗ (đang có \${this.meta.data.village.wood})\``,
  'text bo go +8');

// 2. Ngưỡng cấp làng 2: $300 -> $200 (cấp 3 giữ $900).
rep('src/bigupdate.ts',
  `/**
 * Ngưỡng tổng giá trị $ công trình vĩnh viễn để lên cấp làng (cấp 2: $300,
 * cấp 3: $900). Chỉ tính giá $ (không tính gỗ/đá) cho đơn giản; dân làng
 * (kế hoạch: "giá trị công trình + số dân") sẽ cộng vào ở GĐ3.
 */
export const VILLAGE_LEVEL_VALUES = [0, 300, 900];`,
  `/**
 * Ngưỡng tổng giá trị $ công trình vĩnh viễn để lên cấp làng — GĐ7: cấp 2
 * $300 -> $200 (sim: ngưỡng cũ + tháp 25 gỗ đẩy tháp canh tới ngày 10-11,
 * mục tiêu sau ~3 đêm); cấp 3 giữ $900. Chỉ tính giá $ (không tính gỗ/đá)
 * cho đơn giản; dân làng (kế hoạch: "giá trị công trình + số dân") cộng vào ở GĐ3.
 */
export const VILLAGE_LEVEL_VALUES = [0, 200, 900];`,
  'nguong cap 2 $200');

// 3. Gỗ xây: tường 8 -> 6, nhà dân 15 -> 10, tháp 25 -> 15.
rep('src/bigupdate.ts',
  `  TUONG: { cash: 40, wood: 8, stone: 0 },`,
  `  TUONG: { cash: 40, wood: 6, stone: 0 },`,
  'tuong 6 go');
rep('src/bigupdate.ts',
  `  THAP: { cash: 150, wood: 25, stone: 0 },`,
  `  THAP: { cash: 150, wood: 15, stone: 0 },`,
  'thap 15 go');
rep('src/bigupdate.ts',
  `  NHA_DAN: { cash: 100, wood: 15, stone: 0 },`,
  `  NHA_DAN: { cash: 100, wood: 10, stone: 0 },`,
  'nha dan 10 go');

// 4. Cập nhật assert cũ theo số GĐ7.
rep('scripts/check_bigupdate_build.ts',
  `assert.equal(villageLevelForValue(0), 1);
assert.equal(villageLevelForValue(299), 1);
assert.equal(villageLevelForValue(300), 2);`,
  `assert.equal(villageLevelForValue(0), 1);
assert.equal(villageLevelForValue(199), 1);
assert.equal(villageLevelForValue(200), 2); // GĐ7: ngưỡng cấp 2 $300 -> $200`,
  'assert nguong cap 2');
rep('scripts/check_bigupdate_build.ts',
  `// tháp $150+25 gỗ -> $75+12 gỗ; rào $25+5 gỗ -> $12+2 gỗ; giếng $70+10 đá -> $35+5 đá`,
  `// tháp $150+15 gỗ -> $75+7 gỗ (GĐ7: tháp 25 -> 15 gỗ); rào $25+5 gỗ -> $12+2 gỗ; giếng $70+10 đá -> $35+5 đá`,
  'comment hoan thap');
rep('scripts/check_bigupdate_build.ts',
  `assert.deepEqual(half(PERSISTENT_BUILD_COSTS.THAP), { cash: 75, wood: 12, stone: 0 });`,
  `assert.deepEqual(half(PERSISTENT_BUILD_COSTS.THAP), { cash: 75, wood: 7, stone: 0 });`,
  'assert hoan thap');

// 5. Sim dùng bó gỗ mới để kiểm chứng.
rep('scripts/sim_gd7_balance.ts',
  `export const BUNDLE_WOOD = 5; // số hiện tại trong game (đổi ở đây để thử tuning)`,
  `export const BUNDLE_WOOD = 8; // GĐ7: bó gỗ chợ +5 -> +8 (đọc từ game.ts, sửa ở đây nếu đổi lại)`,
  'sim bo go 8');
console.log('patch GD7 B2 xong');
