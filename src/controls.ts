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
  // fix-shove: Space đã xô ngã zombie trong code từ GĐ29 (shove() —
  // MapScene) nhưng bị giấu khỏi bảng này; hiện ra để tân thủ biết.
  { group: 'Chiến đấu', key: 'Space', codes: ['SPACE'], action: 'Xô ngã zombie', ctx: 'world', note: 'Ngã 2,6 giây — đánh gần để giẫm kết liễu' },
  { group: 'Chiến đấu', key: 'R', codes: ['R'], action: 'Nạp đạn / Thông nòng', ctx: 'world', note: 'Súng kẹt: thông nòng; sửa xe: menu chuột phải / pill "Sửa xe"' },
  { group: 'Chiến đấu', key: '1 / 2', codes: ['ONE', 'TWO'], action: 'Ăn / Uống nhanh', ctx: 'world' },
  { group: 'Chiến đấu', key: '3', codes: ['THREE'], action: 'Tập thể dục', ctx: 'world' },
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
  { group: 'Túi đồ & Bảng', key: 'P', codes: ['P'], action: 'Bản đồ giấy & Ghi chú', ctx: 'world', note: 'Trong bảng Sức khỏe: giảm đau' },
  { group: 'Túi đồ & Bảng', key: 'U', codes: ['U'], action: 'Dùng / Đọc (trong túi)', ctx: 'panel-inventory' },
  { group: 'Túi đồ & Bảng', key: 'U', codes: ['U'], action: 'Băng bó (bảng Sức khỏe)', ctx: 'panel-health' },
  { group: 'Túi đồ & Bảng', key: 'Q', codes: ['Q'], action: 'Trang bị (trong túi)', ctx: 'panel-inventory', note: 'Khi lái xe: còi xe' },
  { group: 'Túi đồ & Bảng', key: 'X', codes: ['X'], action: 'Bỏ đồ đang chọn', ctx: 'panel-inventory' },
  { group: 'Túi đồ & Bảng', key: 'K', codes: ['K'], action: 'Khâu (bảng Sức khỏe)', ctx: 'panel-health' },
  { group: 'Túi đồ & Bảng', key: 'R', codes: ['R'], action: 'Gỡ băng (bảng Sức khỏe)', ctx: 'panel-health', note: 'Ngoài bảng: nạp đạn' },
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
  P: ['Bản đồ giấy & Ghi chú', 'Giảm đau (bảng Sức khỏe)'],
  Q: ['Trang bị (trong túi)', 'Còi xe'],
  R: ['Nạp đạn / Thông nòng', 'Gỡ băng (bảng Sức khỏe)'],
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
  // fix-shove: nút Xô cảm ứng (Space ảo) — hiện trong bảng Cảm ứng.
  { key: 'Xô', action: 'Xô ngã zombie (Space)' },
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
  // fix-floatprompt2: pill Tập/Ngủ — nhãn TOUCH_ACTION_LABEL mới
  // ('Tập'/'Ngủ') phải có mặt trong bảng này (check_controls §7 bắt
  // mọi nhãn nút cảm ứng đều được liệt kê).
  { key: 'Pill: Tập, Ngủ', action: '' },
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
  /** Các cột đã chia theo nhóm (mỗi cột là danh sách dòng hiển thị,
   *  bắt đầu bằng tiêu đề nhóm) — MenuScene render theo cột này. */
  columns: string[][];
  /** Có vẽ dòng ghi chú cuối panel không — màn thấp bỏ để đủ chỗ cho
   *  18 hàng/cột (xem controlPanelLayout). */
  showNote: boolean;
}

/**
 * Chia các nhóm (tiêu đề + hàng) thành cột mà KHÔNG BAO GIỜ tách tiêu
 * đề nhóm khỏi các mục của nó:
 * - Nhóm vừa thì gói nguyên vào cột hiện tại.
 * - Nhóm không vừa: nếu cột còn chỗ cho tiêu đề + ít nhất 2 hàng thì
 *   bắt đầu nhóm ở đó (điền đầy cột), phần còn lại sang cột mới với
 *   tiêu đề LẶP LẠI ở đầu; nếu không đủ chỗ thì chuyển nguyên nhóm
 *   sang cột mới.
 * - Cột không bao giờ bắt đầu giữa nhóm mà thiếu tiêu đề, và tiêu đề
 *   không bao giờ bị bỏ lại cuối cột với <2 hàng theo sau.
 * Thuần, test được — check_controls quét mọi cột để chứng minh. */
export function packControlColumns(
  groups: { header: string; rows: string[] }[],
  rowsPerCol: number,
): string[][] {
  const rpc = Math.max(2, rowsPerCol);
  const cols: string[][] = [[]];
  for (const g of groups) {
    let i = 0; // số hàng đã đặt
    let first = true;
    while (first || i < g.rows.length) {
      const cur = cols[cols.length - 1];
      const space = rpc - cur.length;
      const remaining = g.rows.length - i;
      if (1 + remaining <= space) {
        // Cả phần còn lại của nhóm vừa cột hiện tại.
        cur.push(g.header, ...g.rows.slice(i));
        i = g.rows.length;
        first = false;
      } else if (space >= 3 || cur.length === 0) {
        // Bắt đầu / tiếp tục nhóm ở đây: tiêu đề + nhiều hàng nhất có
        // thể (ít nhất 1 hàng — cột rỗng luôn đặt được, nên vòng lặp
        // luôn tiến triển và không bao giờ kẹt).
        const take = Math.min(remaining, space - 1);
        cur.push(g.header, ...g.rows.slice(i, i + take));
        i += take;
        first = false;
        if (i < g.rows.length) cols.push([]);
      } else {
        // Cột còn <3 chỗ: không đủ tiêu đề + 2 hàng — chuyển nguyên
        // nhóm sang cột mới (tiêu đề không bị bỏ lại cuối cột).
        cols.push([]);
      }
    }
  }
  return cols.filter((c) => c.length > 0);
}

/** Tính layout panel Điều khiển cho 1 khung hình.
 *  - Desktop (H >= 500): 2-3 cột, hàng 22px, chữ 14px (luật
 *    readability của dự án: không chữ nào dưới 14px), panel rộng
 *    900px, đặt ở y=160 (như panel Help/Cài đặt) — 66 dòng vừa 881px.
 *  - Màn thấp (H < 500, điện thoại ngang): panel tràn từ y=8, hàng
 *    17px, chữ 14px, chia tab (tab 'pc' = 50 dòng + tiêu đề lặp /
 *    3 cột, tab 'touch' = 20 dòng + tiêu đề lặp / 2 cột).
 *  - uiux-fix (3b): cột chia theo NHÓM (packControlColumns) thay vì
 *    cắt đều theo số học — cột không bao giờ bắt đầu giữa nhóm mà
 *    thiếu tiêu đề. Màn thấp BỎ dòng ghi chú cuối panel (showNote =
 *    false) để rowsPerCol lên 18 — với 17 hàng/cột thì 50 dòng PC
 *    cần 4 cột (fix-shove: 44 hàng PC + 6 tiêu đề nhóm = 50 dòng)
 *    và dòng dài nhất (252px) không vừa cột 196px. */
export function controlPanelLayout(
  W: number, H: number, includeTouch: boolean, tab: 'pc' | 'touch' = 'pc',
): ControlPanelLayout {
  const compact = H < 500;
  // Màn thấp chia tab: tab 'pc' chỉ hiện dòng PC, tab 'touch' chỉ
  // hiện dòng cảm ứng; desktop hiện cả 2 (includeTouch quyết định).
  const lines = compact
    ? (tab === 'touch' ? touchLines() : controlLines(false))
    : controlLines(includeTouch);
  const rowH = compact ? 17 : 22;
  // fix-shove: compact rowH 17 (was 18) — 50 dòng PC (44 hàng + 6
  // tiêu đề) cần 18 hàng/cột để giữ 3 cột ở 844x390 (colW 261px vừa
  // dòng dài nhất 252px); với hàng 18px thì rowsPerCol chỉ 17 và bảng
  // tràn sang 4 cột (colW 196px < 252px). Chữ 14px trong hàng 17px là
  // line-height 1,2em chuẩn; panelH tính từ rowH nên khung không lệch.
  const fontPx = 14;
  const panelW = compact ? W - 40 : Math.min(900, W - 40);
  const panelY = compact ? 8 : 160;
  // Chiều cao panel = tiêu đề (28) + các hàng + ghi chú cuối (20, chỉ
  // desktop) + lề dưới (8) + hàng tab (30, chỉ màn thấp); số hàng mỗi
  // cột = tối đa vừa chiều cao còn lại của màn hình.
  const tabH = compact ? 30 : 0;
  const overhead = compact ? 36 : 56;
  // eye-fix7 (2): chừa vùng footer của menu (footer nằm ở H-30) —
  // ngân sách cũ (H-8) để panel cao tới mức dòng ghi chú cuối
  // ("Phím cố định theo mẫu Project Zomboid...") đè lên footer
  // ("Chết là hết..."): ở 1920x1000 ghi chú ở 962-982, footer ở
  // 970-996 (chồng 12px); ở 1396x881 khe hở chỉ 1px. Compact giữ
  // ngân sách cũ: nó không có dòng ghi chú, và 18 hàng/cột là mức
  // giữ tab PC ở 3 cột.
  const footerReserve = compact ? 8 : 32;
  const rowsPerCol = Math.max(1, Math.floor((H - footerReserve - panelY - overhead - tabH) / rowH));
  const pcGroups = groupedControlRows().map((g) => ({
    header: g.header,
    rows: g.rows.map((r) => `${r.key} — ${r.action}`),
  }));
  const touchGroup = { header: 'Cảm ứng', rows: touchLines().slice(1) };
  const groups = compact
    ? (tab === 'touch' ? [touchGroup] : pcGroups)
    : (includeTouch ? [...pcGroups, touchGroup] : pcGroups);
  const columns = packControlColumns(groups, rowsPerCol);
  const cols = columns.length;
  const shownRows = Math.max(...columns.map((c) => c.length));
  const panelH = shownRows * rowH + overhead + tabH;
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
    columns,
    showNote: !compact,
  };
}

// ---------------------------------------------------------------------------
// Đổi phím (rebind, A9) — thuần, không kéo Phaser runtime.
// ---------------------------------------------------------------------------

/**
 * Đổi phím (A9): trước đây phím cố định ("Phím cố định theo mẫu
 * Project Zomboid — chưa đổi được trong game"). Vanilla cho rebind
 * toàn bộ; ở đây làm cho các phím hay dùng nhất (13 phím dưới) —
 * rebind toàn bộ 40+ phím (kể cả phím chỉ dùng trong panel Sức khỏe)
 * quá lớn so với lợi ích, xem REBINDABLE_ACTIONS.
 *
 * Mô hình: mỗi phím đổi được là 1 "action" có mã mặc định = chính mã
 * đó (vd action 'J' mặc định bấm J). Keymap là action -> mã phím
 * hiện tại. MapScene.keyDown/keyJustDown dịch mã mặc định qua keymap
 * trước khi đọc Phaser.Key — nên game đọc phím đã đổi thay vì phím
 * mặc định, và phím ảo cảm ứng (VirtualInput, dùng mã mặc định) vẫn
 * chạy như cũ.
 *
 * Xung đột (không cho gán đè lén): phím mới không được trùng phím đã
 * dùng — nhưng chỉ tính khi NGỮ CẢNH CHỒNG NHAU (xem ctxOverlap).
 * Vd J (world) đổi sang K được vì K chỉ dùng trong bảng Sức khỏe
 * (panel-health), 2 ngữ cảnh không bao giờ mở cùng lúc; J đổi sang E
 * thì không được vì E cũng là world. Phím 'any' (I/B/H) chồng với
 * mọi ngữ cảnh nên đổi sang phím nào đã dùng cũng đều trùng.
 */

export type RebindCtx = 'world' | 'driving' | 'panel-inventory' | 'panel-health' | 'any';

export interface RebindableAction {
  /** Mã mặc định = id (vd 'J', 'SPACE', 'SHIFT'). */
  id: string;
  label: string;
  /** Ngữ cảnh action này sống (để tính xung đột). */
  ctx: RebindCtx;
  /** Tác dụng trong PC_CONTROL_ROWS được phép dùng chung mã này
   *  (cùng 1 hành động logic ở ngữ cảnh khác — vd R vừa nạp đạn
   *  ngoài đời vừa gỡ băng trong bảng Sức khỏe). */
  allowedActions: string[];
}

export const REBINDABLE_ACTIONS: RebindableAction[] = [
  { id: 'W', label: 'Di chuyển lên', ctx: 'world', allowedActions: ['Di chuyển', 'Ga / Phanh, lùi'] },
  { id: 'A', label: 'Di chuyển trái', ctx: 'world', allowedActions: ['Di chuyển', 'Lái'] },
  { id: 'S', label: 'Di chuyển xuống', ctx: 'world', allowedActions: ['Di chuyển', 'Ga / Phanh, lùi'] },
  { id: 'D', label: 'Di chuyển phải', ctx: 'world', allowedActions: ['Di chuyển', 'Lái'] },
  { id: 'J', label: 'Chém / Bắn', ctx: 'world', allowedActions: ['Chém / Bắn'] },
  { id: 'E', label: 'Tương tác', ctx: 'world', allowedActions: ['Tương tác / Đóng bảng', 'Xuống xe'] },
  { id: 'SPACE', label: 'Xô', ctx: 'world', allowedActions: ['Xô'] },
  { id: 'R', label: 'Nạp đạn', ctx: 'world', allowedActions: ['Nạp đạn / Thông nòng', 'Gỡ băng (bảng Sức khỏe)'] },
  { id: 'I', label: 'Túi đồ', ctx: 'any', allowedActions: ['Mở/đóng túi đồ'] },
  { id: 'C', label: 'Lén lút', ctx: 'world', allowedActions: ['Lén lút (bật/tắt)'] },
  { id: 'SHIFT', label: 'Chạy', ctx: 'world', allowedActions: ['Chạy (ồn, tốn mệt)'] },
  { id: 'B', label: 'Chế tạo', ctx: 'any', allowedActions: ['Chế tạo & Xây dựng'] },
  { id: 'H', label: 'Sức khỏe', ctx: 'any', allowedActions: ['Sức khỏe'] },
];

/** Mã phím được phép gán làm phím mới: chữ, số, F1–F12, Space, Shift.
 *  Enter/Tab/Esc/mũi tên KHÔNG gán được trực tiếp — chúng là phím hệ
 *  thống (xác nhận / đóng bảng / tạm dừng / di chuyển phụ), gán đè
 *  sẽ phá chúng; tryRebind báo 'invalid' cho các mã này. */
export const ALLOWED_BIND_CODES: string[] = [
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
  'ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
  'SPACE', 'SHIFT',
];

export type Keymap = Record<string, string>;

export const KEYMAP_STORAGE_KEY = 'zomboid-hanoi-keymap-v1';

/** Keymap mặc định: mỗi action dùng đúng mã của nó. */
export function defaultKeymap(): Keymap {
  const m: Keymap = {};
  for (const a of REBINDABLE_ACTIONS) m[a.id] = a.id;
  return m;
}

/** Keymap mặc định (bản const để check đối chiếu + MenuScene reset). */
export const DEFAULT_KEYMAP: Keymap = defaultKeymap();

/** Hai ngữ cảnh có bao giờ cùng "sống" không (để tính xung đột phím).
 *  'any' chồng với mọi thứ; world/driving loại nhau về chế độ nhưng
 *  vẫn tính là chồng (cùng 1 phím vật lý, đổi là đổi cả 2 — giữ
 *  nghiêm để không gán đè lén); 2 panel khác nhau không bao giờ mở
 *  cùng lúc nên không chồng; panel vs world/driving không chồng (mở
 *  panel thì phím world bị chặn). */
export function ctxOverlap(a: RebindCtx, b: RebindCtx): boolean {
  if (a === 'any' || b === 'any') return true;
  if (a === b) return true;
  if ((a === 'world' && b === 'driving') || (a === 'driving' && b === 'world')) return true;
  return false;
}

export interface KeyConflict {
  /** Tác dụng đang giữ phím đó (để báo cho người chơi). */
  holder: string;
}

/**
 * Phím mới có dùng được cho action này không? Trả về null nếu được,
 * còn không thì holder đang giữ phím (xung đột) — tryRebind dùng để
 * báo trùng. Mã không nằm trong ALLOWED_BIND_CODES thì báo lỗi
 * riêng ('invalid'), không tính là xung đột.
 */
export function findKeyConflict(
  map: Keymap,
  actionId: string,
  newCode: string,
): { kind: 'invalid' } | { kind: 'conflict'; holder: string } | null {
  const code = (newCode ?? '').toUpperCase();
  if (!ALLOWED_BIND_CODES.includes(code)) return { kind: 'invalid' };
  const action = REBINDABLE_ACTIONS.find((a) => a.id === actionId);
  if (!action) return { kind: 'invalid' };
  // (a) 1 action đổi phím khác đang giữ mã này (ngữ cảnh chồng nhau).
  for (const other of REBINDABLE_ACTIONS) {
    if (other.id === actionId) continue;
    if (map[other.id] === code && ctxOverlap(action.ctx, other.ctx)) {
      return { kind: 'conflict', holder: other.label };
    }
  }
  // (b) 1 hàng trong bảng phím đang giữ mã này (ngữ cảnh chồng nhau,
  // trừ tác dụng cùng hành động logic với action này).
  for (const row of PC_CONTROL_ROWS) {
    if (!row.codes.includes(code)) continue;
    if (action.allowedActions.includes(row.action)) continue;
    if (ctxOverlap(action.ctx, row.ctx as RebindCtx)) {
      return { kind: 'conflict', holder: row.action };
    }
  }
  return null;
}

export type RebindResult =
  | { ok: true; map: Keymap }
  | { ok: false; reason: 'invalid' | 'conflict'; holder?: string };

/** Đổi phím 1 action — trả về keymap mới (không mutate map cũ).
 *  Trùng phím thì FAIL, không gán đè lén (xem findKeyConflict). */
export function tryRebind(map: Keymap, actionId: string, newCode: string): RebindResult {
  const conflict = findKeyConflict(map, actionId, newCode);
  if (conflict) {
    return conflict.kind === 'invalid'
      ? { ok: false, reason: 'invalid' }
      : { ok: false, reason: 'conflict', holder: conflict.holder };
  }
  return { ok: true, map: { ...map, [actionId]: (newCode ?? '').toUpperCase() } };
}

/** Dịch mã mặc định (vd 'J') sang mã phím thật theo keymap — MapScene
 *  đọc phím qua hàm này nên rebind có hiệu lực ngay, không cần load
 *  lại. Mã không đổi được (ONE, ENTER, ...) trả về chính nó. */
export function resolveKeyCode(map: Keymap, canonicalCode: string): string {
  return map[canonicalCode] ?? canonicalCode;
}

/** Nhãn phím hiện trên UI (vd 'SPACE' -> 'Space', 'ONE' -> '1'). */
export function keyLabel(code: string): string {
  const labels: Record<string, string> = {
    SPACE: 'Space', SHIFT: 'Shift', ENTER: 'Enter', ESC: 'Esc', TAB: 'Tab',
    ZERO: '0', ONE: '1', TWO: '2', THREE: '3', FOUR: '4', FIVE: '5',
    SIX: '6', SEVEN: '7', EIGHT: '8', NINE: '9',
    UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→',
  };
  return labels[code] ?? code;
}

export interface KeymapStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): KeymapStorage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // localStorage bị chặn (private mode) — chơi với mặc định.
  }
  return null;
}

/**
 * Đọc keymap đã lưu (localStorage KEYMAP_STORAGE_KEY). Dữ liệu hỏng
 * (JSON vỡ / mã lạ / trùng phím) thì trả về mặc định — không bao giờ
 * throw, không bao giờ trả keymap nửa vời. Nhận storage giả để test.
 */
export function loadKeymap(storage: KeymapStorage | null = defaultStorage()): Keymap {
  const def = defaultKeymap();
  if (!storage) return def;
  try {
    const raw = storage.getItem(KEYMAP_STORAGE_KEY);
    if (!raw) return def;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return def;
    const out: Keymap = {};
    const seen = new Set<string>();
    for (const a of REBINDABLE_ACTIONS) {
      const v = (parsed as Record<string, unknown>)[a.id];
      if (typeof v !== 'string' || !ALLOWED_BIND_CODES.includes(v.toUpperCase())) return def;
      const code = v.toUpperCase();
      if (seen.has(code)) return def;
      seen.add(code);
      out[a.id] = code;
    }
    return out;
  } catch {
    return def;
  }
}

/** Lưu keymap vào localStorage — tải lại game vẫn nhớ. Trả false khi
 *  storage không ghi được (private mode): game vẫn chơi với keymap
 *  trong bộ nhớ của phiên này. */
export function saveKeymap(map: Keymap, storage: KeymapStorage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(KEYMAP_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

/**
 * Mã phím Phaser của 1 lần nhấn (event.code của KeyboardEvent) — dùng
 * khi bắt phím mới trong màn Đổi phím. Trả null cho phím không gán
 * được (mũi tên / Enter / Tab / Esc / Ctrl / Alt / ...): màn hình
 * vẫn chờ, không nhận bừa.
 */
export function browserCodeToPhaserCode(evCode: string): string | null {
  const m = /^Key([A-Z])$/.exec(evCode);
  if (m) return m[1];
  const digits: Record<string, string> = {
    Digit0: 'ZERO', Digit1: 'ONE', Digit2: 'TWO', Digit3: 'THREE', Digit4: 'FOUR',
    Digit5: 'FIVE', Digit6: 'SIX', Digit7: 'SEVEN', Digit8: 'EIGHT', Digit9: 'NINE',
  };
  if (digits[evCode]) return digits[evCode];
  if (evCode === 'Space') return 'SPACE';
  if (evCode === 'ShiftLeft' || evCode === 'ShiftRight') return 'SHIFT';
  if (/^F([1-9]|1[0-2])$/.test(evCode)) return evCode;
  return null;
}

/**
 * Mọi mã phím MapScene đăng ký (addKeys) — PHẢI là chuỗi literal
 * trong MapScene.create (check_controls / check_mobile đọc nó bằng
 * regex), nên hằng này là bản sao để check_tutorial đối chiếu, không
 * phải nguồn để MapScene import. Bao gồm cả chữ/số/F1–F12 để phím
 * đổi tới đâu cũng có Key thật mà đọc.
 */
export const KEYMAP_ADDKEYS =
  'W,A,S,D,UP,DOWN,LEFT,RIGHT,ZERO,ONE,TWO,THREE,FOUR,FIVE,SIX,SEVEN,EIGHT,NINE,SHIFT,SPACE,ENTER,TAB,ESC,J,E,I,C,B,N,F,G,V,H,K,R,P,T,Y,L,M,O,Z,U,Q,X,F1,F2,F3,F4,F5,F6,F7,F8,F9,F10,F11,F12';

// ---------------------------------------------------------------------------
// Định tuyến lăn chuột (thuần — MapScene dùng, check kiểm chứng)
// ---------------------------------------------------------------------------

/** Đích của 1 lần lăn chuột trong MapScene. */
export type WheelTarget = 'inv' | 'craft' | 'health' | 'cook' | 'swallow' | 'zoom';

/**
 * Lăn chuột đi đâu? Panel cuộn được (túi đồ / chế tạo / sức khỏe /
 * nấu ăn) thì cuộn panel đó; MỌI panel khác đang mở (kỹ năng, luống)
 * hoặc đang tạm dừng thì NUỐT wheel (không zoom camera); còn lại mới
 * zoom camera.
 *
 * uiux-fix (4): trước đây nhánh zoom là "mặc định rơi xuống cuối" —
 * khi panel Kỹ năng / Luống mở, wheel vẫn zoom camera, nên đóng
 * panel xong camera đã thu nhỏ mà không trở lại mức lúc spawn (và
 * scene.restart() sau khi chết cũng không reset zoom — xem MapScene).
 * Thứ tự ưu tiên ở đây phải khớp y hệt handler wheel trong MapScene.
 */
export function wheelRoute(p: {
  invOpen: boolean; craftOpen: boolean; healthOpen: boolean; cookOpen: boolean;
  skillsOpen: boolean; plotOpen: boolean; paused: boolean;
}): WheelTarget {
  if (p.invOpen) return 'inv';
  if (p.craftOpen) return 'craft';
  if (p.healthOpen) return 'health';
  if (p.cookOpen) return 'cook';
  if (p.skillsOpen || p.plotOpen || p.paused) return 'swallow';
  return 'zoom';
}
