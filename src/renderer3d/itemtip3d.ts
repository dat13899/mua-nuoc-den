// UI đợt 3 — tooltip món đồ khi hover, kiểu Project Zomboid (pure,
// node-checkable như moodles3d.ts/healthpanel3d.ts). buildItemTipHtml
// chỉ ráp HTML từ dữ liệu đã có — không bịa số: sát thương/tầm/đạn
// lấy từ ItemDef, độ bền quần áo từ CLOTHING3D + đồ đang mặc, tiến
// độ sách từ skillBookProgressLabel, độ hỏng từ spoilStage3D, trạng
// thái radio từ radio state. Game KHÔNG có độ bền vũ khí nên tooltip
// vũ khí không hiện độ bền (không bịa).

export const ITEMTIP_KIND_LABEL: Record<string, string> = {
  weapon: 'Vũ khí',
  food: 'Đồ ăn',
  water: 'Nước',
  med: 'Thuốc',
  ammo: 'Đạn',
  book: 'Sách',
  mat: 'Vật liệu',
  throwable: 'Khác',
};

export interface ItemTipWeapon {
  dmg?: number;
  range?: number;
  cd?: number;
  melee?: boolean;
  /** Tên đạn đã resolve từ ITEMS[ammoId] (undefined = cận chiến). */
  ammoName?: string;
  pellets?: number;
  /** Bán kính tiếng động khi đánh/bắn (m) — từ ItemDef.noise. */
  noise?: number;
  /** Số đạn tương thích còn trong túi (undefined = cận chiến). */
  ammoInBag?: number;
  /** Đợt 15 — đạn trong băng + cỡ băng (undefined = không phải súng
   *  có băng / súng chưa có state, ví dụ save cũ giữa chừng restore). */
  ammoInMag?: number;
  magSize?: number;
  /** true = súng đang kẹt (không bắn được cho tới khi gỡ kẹt). */
  jammed?: boolean;
  /** Đợt 17 — jamsignal: độ bền súng 0–100 (undefined = không phải
   *  súng có băng / súng chưa có state). */
  condition?: number;
}

export interface ItemTipClothing {
  slotLabel: string;
  /** Tỉ lệ chặn sát thương 0..1 (CLOTHING3D.block). */
  block: number;
  durabilityMax: number;
  /** Chỉ có khi đang mặc món này (độ bền hiện tại). */
  wornDurability?: number;
  /** Giữ ấm °C (CLOTHING3D.warmC) — chỉ hiện khi so sánh. */
  warmC?: number;
}

/** Món đang cầm/mặc để so sánh với món đang hover (UI đợt 7):
 *  vũ khí so với vũ khí đang cầm, quần áo so với món cùng slot
 *  đang mặc. Chỉ có 1 trong 2 field weapon/clothing. */
export interface ItemTipCompare {
  name: string;
  weapon?: ItemTipWeapon;
  clothing?: ItemTipClothing;
}

export interface ItemTipSpoil {
  /** Tên giai đoạn: 'Ôi' | 'Thiu' (từ SPOIL_STAGE_NAME). */
  stageLabel: string;
  /** Ngày trong game món bắt đầu hỏng (acquiredDay + hạn dùng). */
  turnedDay: number;
  /** true = Thiu (ngộ độc nặng), false = Ôi (ngộ độc nhẹ). */
  severe: boolean;
}

export interface ItemTipRadio {
  listening: boolean;
  /** Giờ nghe còn lại trên pin đang dùng + pin trong túi. */
  hoursLeft: number;
}

export interface ItemTipInput {
  id: string;
  name: string;
  kind: string;
  desc: string;
  weight: number;
  qty: number;
  weapon?: ItemTipWeapon;
  clothing?: ItemTipClothing;
  /** Món đang cầm/mặc để so sánh (undefined = không có đối chiếu,
   *  tooltip 1 cột như cũ). */
  compare?: ItemTipCompare;
  /** Nhãn tiến độ sách ('' = chưa đọc / không phải sách). */
  bookLabel?: string;
  /** Đợt 17 — calo món ăn (kcal, phần tươi) để hiện trong tooltip. */
  calories?: number;
  /** Đợt 18 — cảm ứng hay không (gợi ý súng đổi [R] → chạm giữ);
   *  undefined = PC (giữ text cũ). */
  isTouch?: boolean;
  /** Đợt 18 — hàng đang xem có phải món đang cầm không (chỉ hiện gợi
   *  ý nạp đạn khi đang cầm đúng khẩu đó — [R]/menu chỉ tác dụng lên
   *  súng đang cầm, không phải súng nằm trong túi). */
  isEquipped?: boolean;
  spoil?: ItemTipSpoil;
  radio?: ItemTipRadio;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Đợt 18 — gợi ý gỡ kẹt súng theo thiết bị: PC bấm [R], cảm ứng
 *  chạm giữ hàng súng trong túi [I] để mở menu chuột phải. */
export function gunJamHint(isTouch: boolean): string {
  return isTouch ? ' — 🔧 Đang kẹt, chạm giữ hàng súng để gỡ kẹt' : ' — 🔧 Đang kẹt, bấm [R] để gỡ kẹt';
}

/** Đợt 18 — gợi ý nạp đạn theo thiết bị (chỉ khi đang cầm súng, băng
 *  chưa đầy, không kẹt): PC bấm [R], cảm ứng chạm giữ hàng súng mở menu. */
export function gunReloadHint(isTouch: boolean): string {
  return isTouch ? '🔄 Chạm giữ hàng súng để nạp đạn' : '🔄 Bấm [R] để nạp đạn';
}

/** HTML tooltip đầy đủ cho 1 món đồ: tên + loại, mô tả, cân nặng
 *  (tổng stack), rồi theo loại: vũ khí → sát thương/tầm/đạn/tốc độ
 *  (+ số đạn tương thích trong túi); quần áo → vị trí/chặn/độ bền;
 *  sách → tiến độ đọc; món hỏng → trạng thái + ngày hỏng + cảnh báo
 *  ngộ độc; radio → trạng thái nghe + giờ pin còn lại. UI đợt 7:
 *  có `compare` thì vũ khí/quần áo hiện bảng so sánh 2 cột với món
 *  đang cầm/mặc thay cho các dòng đơn, số tốt hơn tô xanh. */
export function buildItemTipHtml(t: ItemTipInput): string {
  const kindLabel = ITEMTIP_KIND_LABEL[t.kind] ?? 'Khác';
  const lines: string[] = [];
  lines.push(`<b>${esc(t.name)}</b> <span class="item-tip-kind">${kindLabel}</span>`);
  if (t.desc) lines.push(`<div>${esc(t.desc)}</div>`);
  const totalW = (t.weight * t.qty).toFixed(1);
  lines.push(`<div>Cân nặng: ${totalW} kg${t.qty > 1 ? ` (${t.weight.toFixed(1)} kg × ${t.qty})` : ''}</div>`);
  // Đợt 17 — calo: dòng "🔥 N kcal" cho món ăn/đồ uống có calo.
  if (t.calories !== undefined && t.calories > 0) {
    lines.push(`<div class="tip-line">🔥 ${t.calories} kcal</div>`);
  }
  if (t.weapon) {
    const w = t.weapon;
    const cw = t.compare?.weapon;
    if (cw) {
      // UI đợt 7 — so sánh với vũ khí đang cầm: 2 cột chỉ số cạnh
      // nhau, số tốt hơn tô xanh (dmg/tầm cao hơn tốt, ồn/tốc độ
      // thấp hơn tốt). Thiếu số thì '—'.
      const rows: { label: string; a: string; b: string; aBetter: boolean; bBetter: boolean }[] = [];
      const numRow = (label: string, a: number | undefined, b: number | undefined, fmt: (n: number) => string, higherBetter: boolean): void => {
        const aBetter = a !== undefined && b !== undefined && (higherBetter ? a > b : a < b);
        const bBetter = a !== undefined && b !== undefined && (higherBetter ? b > a : b < a);
        rows.push({ label, a: a === undefined ? '—' : fmt(a), b: b === undefined ? '—' : fmt(b), aBetter, bBetter });
      };
      numRow('Sát thương', w.dmg, cw.dmg, (n) => `${n}`, true);
      numRow('Tầm', w.range, cw.range, (n) => `${n} m`, true);
      numRow('Độ ồn', w.noise, cw.noise, (n) => `${n} m`, false);
      numRow('Tốc độ', w.cd, cw.cd, (n) => `${n} s/đòn`, false);
      const cell = (v: string, better: boolean): string => better ? `<td class="item-tip-better">${v}</td>` : `<td>${v}</td>`;
      lines.push('<div class="item-tip-compare"><table><tr><th></th><th>Món này</th><th>Đang cầm</th></tr>'
        + rows.map((r) => `<tr><td>${r.label}</td>${cell(r.a, r.aBetter)}${cell(r.b, r.bBetter)}</tr>`).join('') + '</table></div>');
      if (w.ammoName) {
        lines.push(`<div>Đạn: ${esc(w.ammoName)}${w.pellets !== undefined && w.pellets > 1 ? ` · ${w.pellets} viên/lần` : ''}</div>`);
      }
      if (w.ammoName && w.ammoInBag !== undefined) lines.push(`<div>${esc(w.ammoName)} trong túi: ${w.ammoInBag}</div>`);
      if (cw.ammoName && cw.ammoInBag !== undefined && cw.ammoName !== w.ammoName) lines.push(`<div>${esc(cw.ammoName)} trong túi: ${cw.ammoInBag}</div>`);
      // Đợt 15 — đạn trong băng của món đang xem + của món đang cầm.
      if (w.ammoInMag !== undefined && w.magSize !== undefined) lines.push(`<div>Đạn trong băng: ${w.ammoInMag}/${w.magSize}${w.jammed ? gunJamHint(t.isTouch ?? false) : ''}</div>`);
      if (cw.ammoInMag !== undefined && cw.magSize !== undefined) lines.push(`<div>Đang cầm — đạn trong băng: ${cw.ammoInMag}/${cw.magSize}${cw.jammed ? ' — 🔧 Đang kẹt' : ''}</div>`);
      // Đợt 17 — jamsignal: độ bền súng (chỉ súng có băng).
      if (w.condition !== undefined && w.magSize !== undefined) lines.push(`<div>Độ bền: ${Math.round(w.condition)}%</div>`);
      if (cw.condition !== undefined && cw.magSize !== undefined) lines.push(`<div>Đang cầm — độ bền: ${Math.round(cw.condition)}%</div>`);
    } else {
      if (w.dmg !== undefined) lines.push(`<div>Sát thương: ${w.dmg}</div>`);
      if (w.range !== undefined) lines.push(`<div>Tầm: ${w.range} m</div>`);
      if (w.ammoName) {
        lines.push(`<div>Đạn: ${esc(w.ammoName)}${w.pellets !== undefined && w.pellets > 1 ? ` · ${w.pellets} viên/lần` : ''}</div>`);
      }
      if (w.ammoName && w.ammoInBag !== undefined) lines.push(`<div>${esc(w.ammoName)} trong túi: ${w.ammoInBag}</div>`);
      // Đợt 15 — đạn trong băng (chỉ súng có băng; cung gỗ không có).
      if (w.ammoInMag !== undefined && w.magSize !== undefined) lines.push(`<div>Đạn trong băng: ${w.ammoInMag}/${w.magSize}${w.jammed ? gunJamHint(t.isTouch ?? false) : ''}</div>`);
      // Đợt 18 — gợi ý nạp đạn khi đang cầm đúng khẩu này, băng chưa
      // đầy, không kẹt (PC bấm [R], cảm ứng chạm giữ hàng súng mở menu).
      if (t.isEquipped && w.ammoInMag !== undefined && w.magSize !== undefined && !w.jammed && w.ammoInMag < w.magSize) lines.push(`<div>${gunReloadHint(t.isTouch ?? false)}</div>`);
      // Đợt 17 — jamsignal: độ bền súng (chỉ súng có băng).
      if (w.condition !== undefined && w.magSize !== undefined) lines.push(`<div>Độ bền: ${Math.round(w.condition)}%</div>`);
      if (w.cd !== undefined) lines.push(`<div>Tốc độ: ${w.cd} s/đòn</div>`);
    }
  }
  if (t.clothing) {
    const c = t.clothing;
    const cc = t.compare?.clothing;
    if (cc) {
      // UI đợt 7 — so sánh với món cùng slot đang mặc: chặn/độ bền/
      // giữ ấm, số tốt hơn tô xanh. Độ bền món chưa mặc = mới nguyên
      // (max/max), món đang mặc = độ bền hiện tại.
      const aDur = c.durabilityMax;
      const bDur = cc.wornDurability ?? cc.durabilityMax;
      const rows: { label: string; a: string; b: string; aBetter: boolean; bBetter: boolean }[] = [
        { label: 'Chặn sát thương', a: `${Math.round(c.block * 100)}%`, b: `${Math.round(cc.block * 100)}%`, aBetter: c.block > cc.block, bBetter: cc.block > c.block },
        { label: 'Độ bền', a: `${aDur}/${c.durabilityMax}`, b: `${bDur}/${cc.durabilityMax}`, aBetter: aDur > bDur, bBetter: bDur > aDur },
        { label: 'Giữ ấm', a: `+${c.warmC ?? 0}°C`, b: `+${cc.warmC ?? 0}°C`, aBetter: (c.warmC ?? 0) > (cc.warmC ?? 0), bBetter: (cc.warmC ?? 0) > (c.warmC ?? 0) },
      ];
      const cell = (v: string, better: boolean): string => better ? `<td class="item-tip-better">${v}</td>` : `<td>${v}</td>`;
      lines.push(`<div>Vị trí: ${esc(c.slotLabel)}</div>`);
      lines.push('<div class="item-tip-compare"><table><tr><th></th><th>Món này</th><th>Đang mặc</th></tr>'
        + rows.map((r) => `<tr><td>${r.label}</td>${cell(r.a, r.aBetter)}${cell(r.b, r.bBetter)}</tr>`).join('') + '</table></div>');
    } else {
      lines.push(`<div>Vị trí: ${esc(c.slotLabel)}</div>`);
      if (c.block > 0) lines.push(`<div>Chặn sát thương: ${Math.round(c.block * 100)}%</div>`);
      lines.push(c.wornDurability !== undefined
        ? `<div>Độ bền: ${c.wornDurability}/${c.durabilityMax}</div>`
        : `<div>Độ bền tối đa: ${c.durabilityMax}</div>`);
    }
  }
  if (t.bookLabel) lines.push(`<div>${esc(t.bookLabel)}</div>`);
  if (t.spoil) {
    lines.push(`<div class="item-tip-spoil">Trạng thái: ${esc(t.spoil.stageLabel)} (từ ngày ${t.spoil.turnedDay}) — ${t.spoil.severe ? 'ngộ độc nặng' : 'ăn vào ngộ độc'}</div>`);
  }
  if (t.radio) {
    lines.push(t.radio.listening
      ? `<div>Đang nghe — còn ~${t.radio.hoursLeft} giờ pin</div>`
      : `<div>Radio đang tắt</div>`);
  }
  return lines.join('');
}
