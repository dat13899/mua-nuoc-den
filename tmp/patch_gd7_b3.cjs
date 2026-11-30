// GĐ7 B3: giá $ công trình tăng +10% mỗi cái cùng loại đã xây (chống spam,
// kế hoạch mục 4 — chưa từng triển khai). Chỉ tăng tiền $, gỗ/đá không tăng
// (gỗ đã là nút thắt). Đếm theo loại lưu (RAO/TUONG chung TUONG_GO...),
// dùng persistentCount có sẵn (chỉ đếm công trình đang đứng). Hoàn tháo dỡ
// và sửa chữa vẫn tính theo giá gốc.
const fs = require('node:fs');
function rep(path, oldText, newText, label) {
  const s = fs.readFileSync(path, 'utf8');
  const n = s.split(oldText).length - 1;
  if (n !== 1) throw new Error(`${label}: tim thay ${n} lan, can dung 1 lan`);
  fs.writeFileSync(path, s.replace(oldText, newText));
  console.log(`ok ${label}`);
}

// 1. Hàm thuần trong bigupdate.ts (đặt ngay sau bảng giá).
rep('src/bigupdate.ts',
  `  TUONG_DA: { cash: 120, wood: 20, stone: 10 },
  NHA_DAN: { cash: 100, wood: 10, stone: 0 },
  KHO: { cash: 60, wood: 10, stone: 0 },
  GIENG: { cash: 70, wood: 0, stone: 10 },
};`,
  `  TUONG_DA: { cash: 120, wood: 20, stone: 10 },
  NHA_DAN: { cash: 100, wood: 10, stone: 0 },
  KHO: { cash: 60, wood: 10, stone: 0 },
  GIENG: { cash: 70, wood: 0, stone: 10 },
};

/**
 * GĐ7: giá $ của công trình thứ (owned + 1) cùng loại: tăng +10% mỗi cái đã
 * xây cùng loại (kế hoạch mục 4, chống spam một loại). Chỉ tăng tiền $,
 * gỗ/đá giữ nguyên; hoàn tháo dỡ + sửa chữa vẫn tính theo giá gốc.
 * Vd: tường gỗ $40 -> cái thứ 2 $44, thứ 3 $48, thứ 6 $60.
 */
export function escalatedBuildCash(baseCash: number, ownedSameKind: number): number {
  return Math.round(baseCash * (1 + 0.1 * Math.max(0, ownedSameKind)));
}`,
  'ham escalatedBuildCash');

// 2. Import vào game.ts.
rep('src/game.ts',
  `  PERSISTENT_BUILD_KINDS,
  PERSISTENT_BUILD_COSTS,
  BUILD_KIND_TO_STRUCTURE_KIND,`,
  `  PERSISTENT_BUILD_KINDS,
  PERSISTENT_BUILD_COSTS,
  escalatedBuildCash,
  BUILD_KIND_TO_STRUCTURE_KIND,`,
  'import escalatedBuildCash');

// 3. Giá $ thực tế theo số lượng đã xây + dùng trong đủ tiền/trả tiền/hiển thị.
rep('src/game.ts',
  `  private persistentCostText(k: PersistentBuildKind): string {
    const c = PERSISTENT_BUILD_COSTS[k];
    const parts = [\`$\${c.cash}\`];`,
  `  /** GĐ7: giá $ thực tế của công trình sắp xây = giá gốc +10% mỗi cái cùng loại đã đứng. */
  private persistentBuildCash(k: PersistentBuildKind): number {
    const sk = BUILD_KIND_TO_STRUCTURE_KIND[k];
    return escalatedBuildCash(PERSISTENT_BUILD_COSTS[k].cash, this.persistentCount(sk));
  }

  private persistentCostText(k: PersistentBuildKind): string {
    const c = PERSISTENT_BUILD_COSTS[k];
    const parts = [\`$\${this.persistentBuildCash(k)}\`];`,
  'persistentBuildCash + costText');
rep('src/game.ts',
  `  private canAffordPersistent(k: PersistentBuildKind): boolean {
    const c = PERSISTENT_BUILD_COSTS[k];
    const v = this.meta.data.village;
    return this.player.cash >= c.cash && v.wood >= c.wood && v.stone >= c.stone;
  }

  private payPersistent(k: PersistentBuildKind): void {
    const c = PERSISTENT_BUILD_COSTS[k];
    const v = this.meta.data.village;
    this.player.cash -= c.cash;`,
  `  private canAffordPersistent(k: PersistentBuildKind): boolean {
    const c = PERSISTENT_BUILD_COSTS[k];
    const v = this.meta.data.village;
    return this.player.cash >= this.persistentBuildCash(k) && v.wood >= c.wood && v.stone >= c.stone;
  }

  private payPersistent(k: PersistentBuildKind): void {
    const c = PERSISTENT_BUILD_COSTS[k];
    const v = this.meta.data.village;
    this.player.cash -= this.persistentBuildCash(k);`,
  'canAfford/pay dung gia leo');

// 4. Menu xây hiển thị giá leo (cả độ rộng đo chữ + màu đủ/thiếu tiền).
rep('src/game.ts',
  `          // Công trình vĩnh viễn: giá $ + gỗ/đá (BLUEPRINTS.cost trống với loại này)
          const pc = PERSISTENT_BUILD_COSTS[k];
          const vv = this.meta.data.village;`,
  `          // Công trình vĩnh viễn: giá $ + gỗ/đá (BLUEPRINTS.cost trống với loại này)
          // GĐ7: giá $ hiển thị là giá leo (+10% mỗi cái cùng loại đã xây).
          const pc = PERSISTENT_BUILD_COSTS[k];
          const cash = this.persistentBuildCash(k);
          const vv = this.meta.data.village;`,
  'menu xay gia leo (khai bao)');
rep('src/game.ts',
  `          const cashW = ctx.measureText(\`$\${pc.cash}\`).width;`,
  `          const cashW = ctx.measureText(\`$\${cash}\`).width;`,
  'menu xay do rong gia leo');
rep('src/game.ts',
  `          ctx.fillStyle = this.player.cash >= pc.cash ? '#c8e0a0' : '#f8a070';
          ctx.fillText(\`$\${pc.cash}\`, cx, cy);`,
  `          ctx.fillStyle = this.player.cash >= cash ? '#c8e0a0' : '#f8a070';
          ctx.fillText(\`$\${cash}\`, cx, cy);`,
  'menu xay ve gia leo');

// 5. Sửa comment cũ ở recomputeVillageLevel (ngưỡng cấp 2 đã đổi $300 -> $200 ở B2).
rep('src/game.ts',
  `  /** Tính lại cấp làng từ tổng giá trị $ công trình vĩnh viễn (300 -> cấp 2, 900 -> cấp 3) + $25 mỗi dân (GĐ3) */`,
  `  /** Tính lại cấp làng từ tổng giá trị $ công trình vĩnh viễn (200 -> cấp 2, 900 -> cấp 3; GĐ7 đổi 300 -> 200) + $25 mỗi dân (GĐ3) */`,
  'comment nguong cap 2');
console.log('patch GD7 B3 xong');
