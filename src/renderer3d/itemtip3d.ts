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
}

export interface ItemTipClothing {
  slotLabel: string;
  /** Tỉ lệ chặn sát thương 0..1 (CLOTHING3D.block). */
  block: number;
  durabilityMax: number;
  /** Chỉ có khi đang mặc món này (độ bền hiện tại). */
  wornDurability?: number;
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
  /** Nhãn tiến độ sách ('' = chưa đọc / không phải sách). */
  bookLabel?: string;
  spoil?: ItemTipSpoil;
  radio?: ItemTipRadio;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** HTML tooltip đầy đủ cho 1 món đồ: tên + loại, mô tả, cân nặng
 *  (tổng stack), rồi theo loại: vũ khí → sát thương/tầm/đạn/tốc độ;
 *  quần áo → vị trí/chặn/độ bền; sách → tiến độ đọc; món hỏng →
 *  trạng thái + ngày hỏng + cảnh báo ngộ độc; radio → trạng thái
 *  nghe + giờ pin còn lại. */
export function buildItemTipHtml(t: ItemTipInput): string {
  const kindLabel = ITEMTIP_KIND_LABEL[t.kind] ?? 'Khác';
  const lines: string[] = [];
  lines.push(`<b>${esc(t.name)}</b> <span class="item-tip-kind">${kindLabel}</span>`);
  if (t.desc) lines.push(`<div>${esc(t.desc)}</div>`);
  const totalW = (t.weight * t.qty).toFixed(1);
  lines.push(`<div>Cân nặng: ${totalW} kg${t.qty > 1 ? ` (${t.weight.toFixed(1)} kg × ${t.qty})` : ''}</div>`);
  if (t.weapon) {
    const w = t.weapon;
    if (w.dmg !== undefined) lines.push(`<div>Sát thương: ${w.dmg}</div>`);
    if (w.range !== undefined) lines.push(`<div>Tầm: ${w.range} m</div>`);
    if (w.ammoName) {
      lines.push(`<div>Đạn: ${esc(w.ammoName)}${w.pellets !== undefined && w.pellets > 1 ? ` · ${w.pellets} viên/lần` : ''}</div>`);
    }
    if (w.cd !== undefined) lines.push(`<div>Tốc độ: ${w.cd} s/đòn</div>`);
  }
  if (t.clothing) {
    const c = t.clothing;
    lines.push(`<div>Vị trí: ${esc(c.slotLabel)}</div>`);
    if (c.block > 0) lines.push(`<div>Chặn sát thương: ${Math.round(c.block * 100)}%</div>`);
    lines.push(c.wornDurability !== undefined
      ? `<div>Độ bền: ${c.wornDurability}/${c.durabilityMax}</div>`
      : `<div>Độ bền tối đa: ${c.durabilityMax}</div>`);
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
