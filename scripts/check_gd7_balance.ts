// Self-check GĐ7: cân bằng big update — giá Hồn mở khóa, gỗ/tháp/cấp làng,
// giá $ leo +10% mỗi cái cùng loại.
// Số đo từ Monte Carlo scripts/sim_gd7_balance.ts (400 run x 4 kiểu người chơi,
// số thật từ spawner/zombie/bigupdate): Hồn/run: mới 26, đang lên 108, khá 259,
// giỏi 314; tường gỗ ngày 1; tháp ngày 4-5 (mục tiêu ~3 đêm); bùa rẻ nhất run 1,
// súng đầu tiên ~2 run (người đang lên).
// LƯU Ý: kế hoạch mục 2.3 giữ 50% tiền qua lần chơi ĐÃ triển khai trong pass bổ sung
// (sau GĐ7): MetaSaveData.cashKept = floor(tiền cuối run / 2), run mới bắt đầu với
// max($60 + $35/cấp cashRank, tiền đã giữ); sim đã mô hình theo luật mới.
// Chạy: node --import ./scripts/ts-resolve.mjs scripts/check_gd7_balance.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PERSISTENT_BUILD_COSTS,
  escalatedBuildCash,
  cashKeptFor,
  startCashFor,
  VILLAGE_LEVEL_VALUES,
  villageLevelForValue,
  STRUCTURE_VALUE,
  ROGUE_GUN_COSTS,
  ROGUE_CHARM_DEFS,
  ROGUE_DOG_DEFS,
} from '../src/bigupdate';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const game = read('src/game.ts');

// 1. Giá $ leo +10% mỗi cái cùng loại (chỉ $, gỗ/đá không leo).
assert.equal(escalatedBuildCash(40, 0), 40, 'cai dau tien: gia goc');
assert.equal(escalatedBuildCash(40, 1), 44, 'tuong thu 2: $40 x1.1 = 44');
assert.equal(escalatedBuildCash(40, 2), 48, 'tuong thu 3: $40 x1.2 = 48');
assert.equal(escalatedBuildCash(40, 5), 60, 'tuong thu 6: $40 x1.5 = 60');
assert.equal(escalatedBuildCash(150, 0), 150, 'thap dau tien: gia goc');
assert.equal(escalatedBuildCash(100, 3), 130, 'nha thu 4: $100 x1.3 = 130');
assert.equal(escalatedBuildCash(40, -2), 40, 'so luong am kep ve 0');
assert.equal(escalatedBuildCash(25, 10), 50, 'leo 10 cai: gap doi');

// 2. Leo giá nối vào game: đủ tiền/trả tiền/hiển thị dùng giá leo;
// hoàn tháo dỡ + sửa chữa vẫn theo giá gốc (không bòn rút người chơi).
must(game, /private persistentBuildCash\(k: PersistentBuildKind\): number/, 'game thieu persistentBuildCash');
must(game, /return escalatedBuildCash\(PERSISTENT_BUILD_COSTS\[k\]\.cash, this\.persistentCount\(sk\)\)/, 'persistentBuildCash chua dung escalatedBuildCash + persistentCount');
must(game, /return this\.player\.cash >= this\.persistentBuildCash\(k\)/, 'canAffordPersistent chua dung gia leo');
must(game, /this\.player\.cash -= this\.persistentBuildCash\(k\);/, 'payPersistent chua tru gia leo');
must(game, /const parts = \[`\$?\$\{this\.persistentBuildCash\(k\)\}`\];/, 'persistentCostText chua hien gia leo');
must(game, /const cash = this\.persistentBuildCash\(k\);/, 'menu xay chua lay gia leo de ve');
must(game, /ctx\.fillText\(`\$?\$\{cash\}`, cx, cy\);/, 'menu xay chua ve gia leo');
must(game, /refundPersistentHalf/, 'thao do phai co refundPersistentHalf');
must(game, /const cash = Math\.floor\(c\.cash \/ 2\);/, 'hoan thao do phai theo gia goc, khong leo');

// 3. Tường gỗ đầu tiên ngày 1: tiền (khởi đầu $60) + gỗ (ngày 1: 3 chặt + 8 bó chợ).
assert.ok(PERSISTENT_BUILD_COSTS.TUONG.cash + 10 <= 60, 'tuong ($40) + 1 bo go ($10) phai vua $60 khoi dau');
assert.ok(PERSISTENT_BUILD_COSTS.TUONG.wood <= 3 + 8, 'go tuong (6) phai vua go ngay 1 (3 chat + 8 bo cho)');
must(game, /this\.meta\.data\.village\.wood \+= 8;/, 'bo go cho phai +8 go (GD7)');
must(game, /\+8 gỗ \(đang có/, 'text mua bo go phai ghi +8 go');

// 4. Tháp canh sau ~3 đêm: đường rẻ gỗ nhất (2 nhà dân lên cấp 2 + tháp)
// cần 6 (tường) + 2x10 (nhà) + 15 (tháp) = 41 gỗ <= 4 ngày x 11 gỗ/ngày.
assert.equal(VILLAGE_LEVEL_VALUES[1], 200, 'nguong cap 2 phai la $200 (GD7)');
assert.equal(villageLevelForValue(200), 2, 'cap 2 o $200');
assert.ok(2 * STRUCTURE_VALUE.NHA_DAN >= VILLAGE_LEVEL_VALUES[1], '2 nha dan ($200) phai du len cap 2');
const woodToTower =
  PERSISTENT_BUILD_COSTS.TUONG.wood +
  2 * PERSISTENT_BUILD_COSTS.NHA_DAN.wood +
  PERSISTENT_BUILD_COSTS.THAP.wood;
assert.ok(woodToTower <= 4 * (3 + 8), `go de co thap (${woodToTower}) phai vua 4 ngay x 11 go/ngay`);
assert.equal(PERSISTENT_BUILD_COSTS.THAP.cash, 150, 'thap giu $150 (chi giam go)');
assert.equal(PERSISTENT_BUILD_COSTS.THAP.wood, 15, 'thap 15 go (GD7)');

// 5. Giá Hồn: bùa rẻ nhất về run 1 cho người đang lên (108 Hồn/run),
// súng rẻ nhất về run 2 (2x108=216 >= giá) nhưng không về run 1 (108 < giá).
const cheapestGun = Math.min(...Object.values(ROGUE_GUN_COSTS));
const cheapestCharm = Math.min(...Object.values(ROGUE_CHARM_DEFS).map((d) => d.cost));
const cheapestDog = Math.min(...Object.values(ROGUE_DOG_DEFS).map((d) => d.cost));
assert.equal(cheapestGun, 150, 'sung re nhat phai 150 Hon (GD7 x5)');
assert.equal(cheapestCharm, 60, 'bua re nhat phai 60 Hon (GD7 x3)');
assert.equal(cheapestDog, 60, 'cho re nhat phai 60 Hon (GD7 x3)');
assert.ok(cheapestCharm <= 108, 'bua re nhat phai ve run 1 cho nguoi dang len (108 Hon/run)');
assert.ok(cheapestGun > 108 && cheapestGun <= 2 * 108, 'sung re nhat phai ve run 2, khong ve run 1, cho nguoi dang len');
assert.ok(cheapestGun > 3 * 26, 'sung re nhat khong ve truoc run 4 cho nguoi moi choi (26 Hon/run)');
assert.ok(Math.max(...Object.values(ROGUE_GUN_COSTS)) <= 314, 'sung dat nhat phai ve trong 1 run cho nguoi gioi (314 Hon/run)');
// Thứ tự mở khóa: bùa rẻ mở trước, súng đắt mở sau.
assert.ok(cheapestCharm < cheapestGun, 'bua re nhat phai re hon sung re nhat');
assert.ok(Math.max(...Object.values(ROGUE_CHARM_DEFS).map((d) => d.cost)) < cheapestGun, 'bua dat nhat van re hon sung re nhat');

// 6. Giữ 50% tiền qua lần chơi (kế hoạch 2.3, pass bổ sung sau GĐ7).
assert.equal(cashKeptFor(1701), 850, 'giu 50% lam tron xuong: floor(1701/2)=850');
assert.equal(cashKeptFor(99), 49, 'floor(99/2)=49');
assert.equal(cashKeptFor(1), 0, 'tien le 1$ giu 0');
assert.equal(cashKeptFor(0), 0, 'het tien giu 0');
assert.equal(cashKeptFor(-50), 0, 'tien am kep ve 0');
assert.equal(startCashFor(0, 0), 60, 'khong co tien giu: san $60');
assert.equal(startCashFor(500, 0), 500, 'tien giu $500: bat dau $500');
assert.equal(startCashFor(30, 0), 60, 'tien giu $30 < san: bat dau $60');
assert.equal(startCashFor(0, 2), 130, 'san $60 + 2 cap cashRank x$35 = $130');
assert.equal(startCashFor(100, 2), 130, 'tien giu $100 < san $130: bat dau $130');
assert.equal(startCashFor(500, 2), 500, 'tien giu $500 > san $130: bat dau $500');
// Lưu trữ: field + chuẩn hóa save cũ (thiếu -> 0).
const types = read('src/types.ts');
must(types, /cashKept: number;/, 'MetaSaveData thieu field cashKept');
const meta = read('src/meta.ts');
must(meta, /cashKept: Math\.max\(0, Math\.floor\(parsed\.cashKept \?\? 0\)\)/, 'load() phai chuan hoa cashKept (thieu/am -> 0)');
must(meta, /cashKept: 0,/, 'load() fallback phai co cashKept: 0');
must(meta, /keepCash\(cash: number\): number/, 'MetaManager thieu keepCash');
must(meta, /this\.data\.cashKept = kept;/, 'keepCash phai ghi vao data.cashKept');
// Nhận lại khi bắt đầu run mới.
const player = read('src/player.ts');
must(player, /startCashFor\(meta\.cashKept \?\? 0, meta\.upgrades\.cashRank\)/, 'Player phai khoi dau bang startCashFor(cashKept, cashRank)');
// Ghi khi run kết thúc thật: thắng + thua + bỏ run từ menu tạm dừng (3 chỗ).
assert.equal((game.match(/this\.meta\.keepCash\(this\.player\.cash\)/g) ?? []).length, 3, 'game phai goi keepCash o 3 cho: thang, thua, bo run');
assert.equal((game.match(/^\s*cashKept,$/gm) ?? []).length, 2, 'game phai truyen cashKept vao dialog o 2 duong game-over');
// Màn game-over hiện số tiền giữ lại.
const ui = read('src/ui.ts');
must(ui, /cashKept\?: number;/, 'ui stats thieu cashKept');
must(ui, /finalCashKept/, 'ui phai set finalCashKept');
const indexHtml = read('index.html');
must(indexHtml, /id="finalCashKept"/, 'index.html thieu o finalCashKept');

console.log('gd7_balance OK');
