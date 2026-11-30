// Self-check: big update GĐ2 — xây làng (logic thuần trong src/bigupdate.ts).
// - Mọi loại công trình (10) đều có đường ánh xạ từ blueprint cũ/mới + giá $+gỗ/đá.
// - Khóa cấp làng, giới hạn số lượng theo cấp, ngưỡng lên cấp.
// - Đổi HP runtime <-> HP lưu đúng thang cũ (barricade 320/960/1500, bẫy 22s/1 lần...).
// - Kiểm tra bịt kín làng: vòng tường kín -> true, hở 1 cổng -> false.
// Chạy: node --import ./scripts/ts-resolve.mjs scripts/check_bigupdate_build.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  BUILD_KIND_TO_STRUCTURE_KIND,
  PERSISTENT_BUILD_COSTS,
  PERSISTENT_BUILD_KINDS,
  PERSISTENT_RUNTIME_MAX,
  STRUCTURE_CAPS,
  STRUCTURE_KIND_NAME,
  STRUCTURE_MIN_LEVEL,
  STRUCTURE_VALUE,
  VILLAGE_STRUCTURE_KINDS,
  VILLAGE_STRUCTURE_MAX_HP,
  runtimeToSavedHp,
  savedHpToRuntime,
  villageLevelForValue,
  villageRingSealed,
} from '../src/bigupdate.ts';

// 1. Mọi loại công trình đều ánh xạ được + có giá + có thang runtime
for (const kind of VILLAGE_STRUCTURE_KINDS) {
  assert.ok(
    (Object.values(BUILD_KIND_TO_STRUCTURE_KIND) as string[]).includes(kind),
    `thieu anh xa cho ${kind}`
  );
  assert.ok(STRUCTURE_MIN_LEVEL[kind] >= 1 && STRUCTURE_MIN_LEVEL[kind] <= 3, `cap mo ${kind}`);
  assert.ok(STRUCTURE_CAPS[kind].length === 3, `cap so luong ${kind}`);
}
for (const bk of PERSISTENT_BUILD_KINDS) {
  const c = PERSISTENT_BUILD_COSTS[bk];
  assert.ok(c.cash > 0, `gia $ ${bk}`);
  assert.ok(c.wood >= 0 && c.stone >= 0, `gia go/da ${bk}`);
  assert.ok(PERSISTENT_RUNTIME_MAX[bk] > 0, `thang runtime ${bk}`);
  assert.ok(BUILD_KIND_TO_STRUCTURE_KIND[bk], `anh xa ${bk}`);
}
// 13 blueprint vĩnh viễn: 9 cũ gộp + 4 mới
assert.equal(PERSISTENT_BUILD_KINDS.length, 13);
assert.equal(new Set(PERSISTENT_BUILD_KINDS).size, 13);

// 2. Khóa cấp làng (kế hoạch mục 2.1)
assert.equal(STRUCTURE_MIN_LEVEL.TUONG_DA, 2);
assert.equal(STRUCTURE_MIN_LEVEL.BAY_NO, 2);
assert.equal(STRUCTURE_MIN_LEVEL.THAP_CANH, 2);
assert.equal(STRUCTURE_MIN_LEVEL.KHO, 3);
assert.equal(STRUCTURE_MIN_LEVEL.VUON_LANG, 3);
assert.equal(STRUCTURE_MIN_LEVEL.GIENG, 3);
assert.equal(STRUCTURE_MIN_LEVEL.TUONG_GO, 1);
assert.equal(STRUCTURE_MIN_LEVEL.BAY_CHONG, 1);
assert.equal(STRUCTURE_MIN_LEVEL.NHA_DAN, 1);
assert.equal(STRUCTURE_MIN_LEVEL.DEN_LONG, 1);

// 3. Giới hạn số lượng: loại khóa ở cấp 1 có cap 0, cap tăng dần theo cấp
for (const kind of VILLAGE_STRUCTURE_KINDS) {
  const [c1, c2, c3] = STRUCTURE_CAPS[kind];
  assert.ok(c1 <= c2 && c2 <= c3, `cap tang dan ${kind}`);
  if (STRUCTURE_MIN_LEVEL[kind] === 2) assert.equal(c1, 0, `cap cap 1 ${kind}`);
  if (STRUCTURE_MIN_LEVEL[kind] === 3) {
    assert.equal(c1, 0, `cap cap 1 ${kind}`);
    assert.equal(c2, 0, `cap cap 2 ${kind}`);
  }
}
assert.equal(STRUCTURE_CAPS.TUONG_GO[2], 20);
assert.equal(STRUCTURE_CAPS.DEN_LONG[0], 6);

// 4. Ngưỡng lên cấp làng theo tổng giá trị $
assert.equal(villageLevelForValue(0), 1);
assert.equal(villageLevelForValue(199), 1);
assert.equal(villageLevelForValue(200), 2); // GĐ7: ngưỡng cấp 2 $300 -> $200
assert.equal(villageLevelForValue(899), 2);
assert.equal(villageLevelForValue(900), 3);
assert.equal(villageLevelForValue(5000), 3);

// 5. Đổi HP runtime <-> HP lưu (thang cũ của game)
const roundTrip = (bk: (typeof PERSISTENT_BUILD_KINDS)[number], runtime: number) => {
  const sk = BUILD_KIND_TO_STRUCTURE_KIND[bk];
  const hp = runtimeToSavedHp(sk, runtime, PERSISTENT_RUNTIME_MAX[bk]);
  const back = savedHpToRuntime(sk, hp, PERSISTENT_RUNTIME_MAX[bk]);
  return { hp, back };
};
assert.deepEqual(roundTrip('RAO', 320), { hp: 100, back: 320 });
assert.deepEqual(roundTrip('TUONG', 960), { hp: 100, back: 960 });
assert.deepEqual(roundTrip('TUONG_DA', 1500), { hp: 300, back: 1500 });
assert.deepEqual(roundTrip('NHA_DAN', 600), { hp: 200, back: 600 });
assert.deepEqual(roundTrip('KHO', 400), { hp: 120, back: 400 });
assert.deepEqual(roundTrip('CHONG', 22), { hp: 3, back: 22 });
assert.deepEqual(roundTrip('PHAO', 1), { hp: 1, back: 1 });
assert.deepEqual(roundTrip('CHOI', 30), { hp: 150, back: 30 });
assert.deepEqual(roundTrip('THAP', 9999), { hp: 150, back: 9999 });
// Nửa thời gian đâm còn lại của hố chông -> 2 lần dùng, khôi phục ~14.7 giây
assert.equal(roundTrip('CHONG', 11).hp, 2);
assert.ok(Math.abs(roundTrip('CHONG', 11).back - (22 * 2) / 3) < 0.01);
// Hết HP -> 0 cả hai chiều; vượt max -> kẹp về max
assert.equal(runtimeToSavedHp('TUONG_GO', 0, 320), 0);
assert.equal(savedHpToRuntime('TUONG_GO', 0, 320), 0);
assert.equal(runtimeToSavedHp('TUONG_GO', 9999, 320), VILLAGE_STRUCTURE_MAX_HP.TUONG_GO);
assert.equal(savedHpToRuntime('TUONG_GO', 9999, 320), 320);

// 6. Kiểm tra bịt kín làng (tâm 0,0, bán kính làng 300)
const CX = 0;
const CY = 0;
const R = 300;
const ringRects = (frac: number, skip: number[] = []) => {
  const rects: { x: number; y: number; w: number; h: number }[] = [];
  for (let i = 0; i < 24; i++) {
    if (skip.includes(i)) continue;
    const a = (i / 24) * Math.PI * 2;
    const px = CX + Math.cos(a) * R * frac;
    const py = CY + Math.sin(a) * R * frac * 0.8;
    rects.push({ x: px - 30, y: py - 8, w: 60, h: 16 });
  }
  return rects;
};
assert.equal(villageRingSealed([], CX, CY, R), false);
assert.equal(villageRingSealed([{ x: -40, y: -8, w: 80, h: 16 }], CX, CY, R), false);
assert.equal(villageRingSealed(ringRects(0.95), CX, CY, R), true, 'vong ngoai kin');
assert.equal(villageRingSealed(ringRects(0.95, [0, 1]), CX, CY, R), false, 'vong ngoai ho 2 o');
assert.equal(villageRingSealed(ringRects(0.5), CX, CY, R), true, 'vong trong kin');
assert.equal(villageRingSealed(ringRects(0.95).slice(0, 12), CX, CY, R), false, 'nua vong');

// 7. Giá: tường đá đắt hơn tường đất, tháp canh là món đắt nhất họ tường/tháp
assert.ok(PERSISTENT_BUILD_COSTS.TUONG_DA.cash > PERSISTENT_BUILD_COSTS.TUONG.cash);
assert.equal(PERSISTENT_BUILD_COSTS.THAP.cash, 150);
assert.equal(PERSISTENT_BUILD_COSTS.DEN.cash, 20);
assert.equal(PERSISTENT_BUILD_COSTS.GIENG.stone, 10);
assert.equal(PERSISTENT_BUILD_COSTS.GIENG.wood, 0);

// 8. Giá trị cấp làng + tên hiển thị: đủ 10 loại, tường đá giá trị hơn tường gỗ
for (const kind of VILLAGE_STRUCTURE_KINDS) {
  assert.ok(STRUCTURE_VALUE[kind] > 0, `gia tri ${kind}`);
  assert.ok(STRUCTURE_KIND_NAME[kind].length > 0, `ten ${kind}`);
}
assert.ok(STRUCTURE_VALUE.TUONG_DA > STRUCTURE_VALUE.TUONG_GO);
assert.equal(STRUCTURE_VALUE.THAP_CANH, 150);

// 9. GĐ2 B9: giếng giảm sợ + tháo dỡ hoàn một nửa $+gỗ/đá (kiểm tra nguồn + số học)
const gameSrc = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
assert.ok(gameSrc.includes('b.well && b.persistent'), 'giếng giảm sợ');
assert.ok(gameSrc.includes('findNearestFullHpPersistentBarricade'), 'tháo rào/tường/nhà/kho/giếng');
assert.ok(gameSrc.includes('findNearestPersistentTurret'), 'tháo tháp canh');
assert.ok(gameSrc.includes('refundPersistentHalf'), 'hoàn một nửa chi phí');
// Hoàn một nửa (làm tròn xuống): tường đá $120+20 gỗ+10 đá -> $60+10 gỗ+5 đá;
// tháp $150+15 gỗ -> $75+7 gỗ (GĐ7: tháp 25 -> 15 gỗ); rào $25+5 gỗ -> $12+2 gỗ; giếng $70+10 đá -> $35+5 đá
const half = (c: { cash: number; wood: number; stone: number }) => ({
  cash: Math.floor(c.cash / 2),
  wood: Math.floor(c.wood / 2),
  stone: Math.floor(c.stone / 2),
});
assert.deepEqual(half(PERSISTENT_BUILD_COSTS.TUONG_DA), { cash: 60, wood: 10, stone: 5 });
assert.deepEqual(half(PERSISTENT_BUILD_COSTS.THAP), { cash: 75, wood: 7, stone: 0 });
assert.deepEqual(half(PERSISTENT_BUILD_COSTS.RAO), { cash: 12, wood: 2, stone: 0 });
assert.deepEqual(half(PERSISTENT_BUILD_COSTS.GIENG), { cash: 35, wood: 0, stone: 5 });

console.log('bigupdate_build OK');
