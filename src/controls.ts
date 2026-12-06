// controls.ts — BẢNG ĐIỀU KHIỂN (single source of truth, thuần — không
// kéo Phaser runtime, để check Node đọc được).
//
// Chuẩn: Project Zomboid Build 42 (Options → Key Bindings), áp cho các
// tính năng game đã có; phím riêng của game (không có tương đương ở
// Zomboid) giữ nguyên. Bảng này là nguồn DUY NHẤT cho màn "Điều khiển"
// trong Cài đặt + bảng phím ở "Hướng dẫn" — không hard-code bảng phím
// ở 2 nơi nữa (lệch nhau là lỗi cũ: hint bar thiếu B/N/O/F/T/R/L/G/V).
//
// LỊCH SỬ ĐỔI PHÍM (controls-rework, theo chuẩn Zomboid):
//   - Lén lút: M -> C (Zomboid: C = sneak, toggle)
//   - Chế tạo: C -> B (Zomboid: B = crafting; bị đẩy khỏi C vì lén lấy C)
//   - Chắn cửa: B -> Z (Zomboid không có phím chắn cửa; Z là phím chữ
//     duy nhất còn trống, ngay cạnh cụm WASD)
//   - Kỹ năng: K -> L (Zomboid: L = skills)
//   - Câu dây: L -> M (nhường L cho kỹ năng; M trống sau khi lén chuyển;
//     câu dây hiếm + theo ngữ cảnh nên phím xa vẫn ổn)
//   - Khâu vết thương giữ K (chỉ trong bảng Sức khỏe, không đụng L toàn cục).
// Phím dùng chung theo ngữ cảnh (panel thắng toàn cục, lái xe thắng đi
// bộ — cùng mẫu chuỗi ưu tiên R đã có từ GĐ11) được liệt kê ở
// ALLOWED_CODE_SHARING để check_controls.mjs bắt mọi lần dùng chung
// mới mà không ghi chú.

export interface ControlRow {
  /** Nhóm hiển thị (Di chuyển / Chiến đấu / ...). */
  group: string;
  /** Nhãn phím hiện trên bảng (vd 'C', 'WASD / Mũi tên', 'Lăn chuột'). */
  key: string;
  /** Mã phím Phaser (addKeys trong MapScene) — rỗng với chuột/lăn chuột. */
  codes: string[];
  /** Tác dụng (tiếng Việt). */
  action: string;
  /** Ngữ cảnh áp dụng — 1 phím có thể làm nhiều việc ở ngữ cảnh khác
   *  nhau (vd R: nạp đạn ở ngoài, gỡ băng trong bảng Sức khỏe). */
  ctx: string;
  /** Ghi chú ngắn (điều kiện, hệ quả). */
  note?: string;
}

/** Ngữ cảnh: world = đi bộ ngoài bản đồ, driving = đang lái xe,
 *  panel-inventory / panel-health = bảng đang mở, any = mọi lúc. */
export const CONTROL_GROUPS = [
  'Di chuyển',
  'Chiến đấu',
  'Tương tác & Xây dựng',
  'Túi đồ & Bảng',
  'Xe (khi đang lái)',
  'Hệ thống',
] as const;

export const PC_CONTROL_ROWS: ControlRow[] = [
  // --- Di chuyển ---
  { group: 'Di chuyển', key: 'WASD / Mũi tên', codes: ['W', 'A', 'S', 'D', 'UP', 'DOWN', 'LEFT', 'RIGHT'], action: 'Di chuyển', ctx: 'world' },
  { group: 'Di chuyển', key: 'Shift (giữ)', codes: ['SHIFT'], action: 'Chạy (ồn, tốn mệt)', ctx: 'world' },
  { group: 'Di chuyển', key: 'C', codes: ['C'], action: 'Lén lút (bật/tắt)', ctx: 'world' },
  { group: 'Di chuyển', key: '0', codes: ['ZERO'], action: 'Đặt lại zoom', ctx: 'world' },
  { group: 'Di chuyển', key: 'Lăn chuột', codes: [], action: 'Zoom (0,4–2,5)', ctx: 'any' },
  { group: 'Di chuyển', key: 'Kéo chuột', codes: [], action: 'Xem xung quanh', ctx: 'any' },
  // --- Chiến đấu ---
  { group: 'Chiến đấu', key: 'J / Click chuột', codes: ['J'], action: 'Chém / Bắn', ctx: 'world', note: 'Giữ J để chém liên tục' },
  { group: 'Chiến đấu', key: 'R', codes: ['R'], action: 'Nạp đạn / Sửa / Thông nòng', ctx: 'world', note: 'Gần xe: sửa xe; súng kẹt: thông nòng' },
  { group: 'Chiến đấu', key: '1 / 2', codes: ['ONE', 'TWO'], action: 'Ăn / Uống nhanh', ctx: 'world' },
  // --- Tương tác & Xây dựng ---
  { group: 'Tương tác & Xây dựng', key: 'E', codes: ['E'], action: 'Tương tác / Đóng bảng', ctx: 'world' },
  { group: 'Tương tác & Xây dựng', key: 'Z', codes: ['Z'], action: 'Chắn cửa', ctx: 'world', note: 'Cần búa + ván + đinh' },
  { group: 'Tương tác & Xây dựng', key: 'N', codes: ['N'], action: 'Gỡ ván / thép khỏi cửa', ctx: 'world', note: 'Gỡ lớp ngoài cùng trước (thép rồi ván)' },
  { group: 'Tương tác & Xây dựng', key: 'O', codes: ['O'], action: 'Hàn thép lên cửa (Kim khí 1)', ctx: 'world' },
  { group: 'Tương tác & Xây dựng', key: 'F', codes: ['F'], action: 'Phá đồ / Hút xăng', ctx: 'world', note: 'Trong nhà: phá đồ; ngoài trời gần xe: hút xăng' },
  { group: 'Tương tác & Xây dựng', key: 'G', codes: ['G'], action: 'Cuốc đất (cần cuốc)', ctx: 'world' },
  { group: 'Tương tác & Xây dựng', key: 'V', codes: ['V'], action: 'Đào giun (cần xẻng tay)', ctx: 'world' },
  { group: 'Tương tác & Xây dựng', key: 'T', codes: ['T'], action: 'Mở cốp xe', ctx: 'world', note: 'Trong bảng Sức khỏe: kháng sinh' },
  { group: 'Tương tác & Xây dựng', key: 'M', codes: ['M'], action: 'Câu dây xe khóa', ctx: 'world', note: 'Cần Cơ khí 1 hoặc Điện 1' },
  { group: 'Tương tác & Xây dựng', key: 'Enter', codes: ['ENTER'], action: 'Đặt đồ đang xây', ctx: 'world', note: 'Trong túi/bảng: xác nhận (chuyển đồ, chế tạo, nấu ăn)' },
  // --- Túi đồ & Bảng ---
  { group: 'Túi đồ & Bảng', key: 'I / Tab', codes: ['I', 'TAB'], action: 'Mở/đóng túi đồ', ctx: 'any' },
  { group: 'Túi đồ & Bảng', key: 'H', codes: ['H'], action: 'Sức khỏe', ctx: 'any' },
  { group: 'Túi đồ & Bảng', key: 'L', codes: ['L'], action: 'Kỹ năng', ctx: 'any', note: 'Trong bảng Sức khỏe: khử trùng; khi lái: đèn pha' },
  { group: 'Túi đồ & Bảng', key: 'B', codes: ['B'], action: 'Chế tạo & Xây dựng', ctx: 'any' },
  { group: 'Túi đồ & Bảng', key: 'U', codes: ['U'], action: 'Dùng / Đọc (trong túi)', ctx: 'panel-inventory' },
  { group: 'Túi đồ & Bảng', key: 'U', codes: ['U'], action: 'Băng bó (bảng Sức khỏe)', ctx: 'panel-health' },
  { group: 'Túi đồ & Bảng', key: 'Q', codes: ['Q'], action: 'Trang bị (trong túi)', ctx: 'panel-inventory', note: 'Khi lái xe: còi xe' },
  { group: 'Túi đồ & Bảng', key: 'X', codes: ['X'], action: 'Bỏ đồ đang chọn', ctx: 'panel-inventory' },
  { group: 'Túi đồ & Bảng', key: 'K', codes: ['K'], action: 'Khâu (bảng Sức khỏe)', ctx: 'panel-health' },
  { group: 'Túi đồ & Bảng', key: 'R', codes: ['R'], action: 'Gỡ băng (bảng Sức khỏe)', ctx: 'panel-health', note: 'Ngoài bảng: nạp đạn / sửa xe' },
  { group: 'Túi đồ & Bảng', key: 'Y', codes: ['Y'], action: 'Nẹp xương (bảng Sức khỏe)', ctx: 'panel-health' },
  { group: 'Túi đồ & Bảng', key: 'P', codes: ['P'], action: 'Giảm đau (bảng Sức khỏe)', ctx: 'panel-health' },
  { group: 'Túi đồ & Bảng', key: 'T', codes: ['T'], action: 'Kháng sinh (bảng Sức khỏe)', ctx: 'panel-health', note: 'Ngoài bảng: mở cốp xe' },
  { group: 'Túi đồ & Bảng', key: 'L', codes: ['L'], action: 'Khử trùng (bảng Sức khỏe)', ctx: 'panel-health', note: 'Ngoài bảng: kỹ năng; khi lái: đèn pha' },
  // --- Xe (khi đang lái) ---
  { group: 'Xe (khi đang lái)', key: 'W / S', codes: ['W', 'S'], action: 'Ga / Phanh, lùi', ctx: 'driving' },
  { group: 'Xe (khi đang lái)', key: 'A / D', codes: ['A', 'D'], action: 'Lái', ctx: 'driving' },
  { group: 'Xe (khi đang lái)', key: 'E', codes: ['E'], action: 'Xuống xe', ctx: 'driving' },
  { group: 'Xe (khi đang lái)', key: 'L', codes: ['L'], action: 'Đèn pha (bật/tắt)', ctx: 'driving' },
  { group: 'Xe (khi đang lái)', key: 'Q', codes: ['Q'], action: 'Còi xe', ctx: 'driving' },
  { group: 'Xe (khi đang lái)', key: 'F', codes: ['F'], action: 'Đổ xăng (ở trạm xăng)', ctx: 'driving' },
  // --- Hệ thống ---
  { group: 'Hệ thống', key: 'Esc', codes: ['ESC'], action: 'Đóng bảng / Tạm dừng', ctx: 'any', note: 'Đang đặt đồ: hủy đặt' },
  { group: 'Hệ thống', key: 'F9', codes: ['F9'], action: 'Hiện/ẩn debug', ctx: 'any' },
];

/** Phím nào được dùng chung giữa các ngữ cảnh — check_controls.mjs
 *  bắt mọi lần dùng chung KHÔNG có trong danh sách này. Giá trị là
 *  DANH SÁCH ĐẦY ĐỦ các tác dụng được phép dùng chung phím đó (check
 *  assert khớp chính xác — thêm 1 tác dụng mới cho phím mà không ghi
 *  vào đây là FAIL). Quy tắc ưu tiên: bảng đang mở thắng phím toàn
 *  cục; đang lái thắng đi bộ (2 chế độ loại nhau nên không bao giờ
 *  đụng thật). */
export const ALLOWED_CODE_SHARING: Record<string, string[]> = {
  W: ['Di chuyển', 'Ga / Phanh, lùi'],
  A: ['Di chuyển', 'Lái'],
  S: ['Di chuyển', 'Ga / Phanh, lùi'],
  D: ['Di chuyển', 'Lái'],
  E: ['Tương tác / Đóng bảng', 'Xuống xe'],
  F: ['Phá đồ / Hút xăng', 'Đổ xăng (ở trạm xăng)'],
  L: ['Kỹ năng', 'Khử trùng (bảng Sức khỏe)', 'Đèn pha (bật/tắt)'],
  Q: ['Trang bị (trong túi)', 'Còi xe'],
  R: ['Nạp đạn / Sửa / Thông nòng', 'Gỡ băng (bảng Sức khỏe)'],
  T: ['Mở cốp xe', 'Kháng sinh (bảng Sức khỏe)'],
  U: ['Dùng / Đọc (trong túi)', 'Băng bó (bảng Sức khỏe)'],
};

/** Hàng nút cảm ứng — nhãn hiện trên nút + phím PC tương ứng (đọc từ
 *  TOUCH_ACTION_KEY trong touch.ts; đây chỉ là bảng hiển thị cho màn
 *  Điều khiển, không phải nguồn map phím). */
export interface TouchControlRow {
  key: string;
  action: string;
}

export const TOUCH_CONTROL_ROWS: TouchControlRow[] = [
  { key: 'Joystick', action: 'Nghiêng nhẹ = đi chậm' },
  { key: 'CHẠY', action: 'Chạy (bấm để bật/tắt)' },
  { key: 'ĐÁNH', action: 'Chém / Bắn (giữ liên tục)' },
  { key: 'Tương tác', action: 'E theo ngữ cảnh' },
  { key: 'Ăn / Uống', action: 'Ăn / Uống nhanh (1 / 2)' },
  { key: 'Vũ khí', action: 'Trang bị vũ khí (Q)' },
  { key: 'Lén', action: 'Lén lút bật/tắt (C)' },
  { key: 'Túi / Sức khỏe', action: 'Mở bảng (I / H)' },
  { key: 'Kỹ năng / Chế tạo', action: 'Mở bảng (L / B)' },
  { key: 'II', action: 'Tạm dừng (Esc)' },
  { key: 'Pill: Chắn cửa, Gỡ ván, Gỡ thép', action: '' },
  { key: 'Pill: Hàn cửa, Phá đồ, Đào luống', action: '' },
  { key: 'Pill: Đào giun, Cốp xe, Sửa xe', action: '' },
  { key: 'Pill: Câu dây, Hút xăng, Đổ xăng', action: '' },
  { key: 'Pill: Nạp đạn, Thông nòng', action: '' },
  { key: 'Khi xây', action: 'Đặt / Hủy (Enter / Esc)' },
  { key: 'Khi lái', action: 'Xuống xe / Còi / Đèn / Xăng' },
  { key: 'Kéo / Pinch / Tap', action: 'Xem / Zoom / Đánh' },
];

/** Dòng hiển thị đã gộp nhóm cho màn Điều khiển: tiêu đề nhóm + các
 *  hàng trong nhóm, theo đúng thứ tự CONTROL_GROUPS. */
export function groupedControlRows(): { header: string; rows: ControlRow[] }[] {
  return CONTROL_GROUPS.map((g) => ({
    header: g,
    rows: PC_CONTROL_ROWS.filter((r) => r.group === g),
  }));
}

/** Số dòng hiển thị của bảng PC (tiêu đề nhóm + hàng) và bảng cảm ứng. */
export function controlLineCount(includeTouch: boolean): number {
  const pc = PC_CONTROL_ROWS.length + CONTROL_GROUPS.length;
  return includeTouch ? pc + 1 + TOUCH_CONTROL_ROWS.length : pc;
}

/** Tất cả dòng hiển thị (tiêu đề nhóm + 'phím — tác dụng'), theo thứ
 *  tự nhóm — nguồn duy nhất cho cả Help và màn Điều khiển. */
export function controlLines(includeTouch: boolean): string[] {
  const out: string[] = [];
  for (const g of groupedControlRows()) {
    out.push(g.header);
    for (const r of g.rows) out.push(`${r.key} — ${r.action}`);
  }
  if (includeTouch) out.push(...touchLines());
  return out;
}

/** Chỉ dòng cảm ứng (tiêu đề 'Cảm ứng' + các hàng) — tab Cảm ứng
 *  trên màn thấp dùng riêng danh sách này. */
export function touchLines(): string[] {
  const out: string[] = ['Cảm ứng'];
  for (const t of TOUCH_CONTROL_ROWS) out.push(t.action ? `${t.key} — ${t.action}` : t.key);
  return out;
}

// ---------------------------------------------------------------------------
// Layout panel Điều khiển (thuần — MenuScene và check dùng chung)
// ---------------------------------------------------------------------------

export interface ControlPanelLayout {
  /** true khi màn hình thấp (H < 500) — panel tràn, chia tab PC/Cảm ứng. */
  compact: boolean;
  cols: number;
  rowsPerCol: number;
  rowH: number;
  fontPx: number;
  panelW: number;
  panelH: number;
  panelX: number;
  panelY: number;
  /** Bề rộng 1 cột (để check đo dòng dài nhất có vừa không). */
  colW: number;
  lines: string[];
}

/** Tính layout panel Điều khiển cho 1 khung hình.
 *  - Desktop (H >= 500): 2-3 cột, hàng 22px, chữ 14px (luật
 *    readability của dự án: không chữ nào dưới 14px), panel rộng
 *    900px, đặt ở y=160 (như panel Help/Cài đặt) — 66 dòng vừa 881px.
 *  - Màn thấp (H < 500, điện thoại ngang): panel tràn từ y=8, hàng
 *    18px, chữ 14px, chia tab (tab 'pc' = 47 dòng / 3 cột, tab
 *    'touch' = 19 dòng / 2 cột) — 3 cột vẫn vừa 390px. */
export function controlPanelLayout(
  W: number, H: number, includeTouch: boolean, tab: 'pc' | 'touch' = 'pc',
): ControlPanelLayout {
  const compact = H < 500;
  // Màn thấp chia tab: tab 'pc' chỉ hiện dòng PC, tab 'touch' chỉ
  // hiện dòng cảm ứng; desktop hiện cả 2 (includeTouch quyết định).
  const lines = compact
    ? (tab === 'touch' ? touchLines() : controlLines(false))
    : controlLines(includeTouch);
  const rowH = compact ? 18 : 22;
  const fontPx = 14;
  const panelW = compact ? W - 40 : Math.min(900, W - 40);
  const panelY = compact ? 8 : 160;
  // Chiều cao panel = tiêu đề (28) + các hàng + ghi chú cuối (20) +
  // lề dưới (8) + hàng tab (30, chỉ màn thấp); số hàng mỗi cột =
  // tối đa vừa chiều cao còn lại của màn hình.
  const tabH = compact ? 30 : 0;
  const rowsPerCol = Math.max(1, Math.floor((H - 8 - panelY - 56 - tabH) / rowH));
  const cols = Math.max(1, Math.ceil(lines.length / rowsPerCol));
  const shownRows = Math.ceil(lines.length / cols);
  const panelH = shownRows * rowH + 56 + tabH;
  return {
    compact,
    cols,
    rowsPerCol,
    rowH,
    fontPx,
    panelW,
    panelH,
    panelX: Math.floor((W - panelW) / 2),
    panelY,
    colW: (panelW - 20) / cols,
    lines,
  };
}
