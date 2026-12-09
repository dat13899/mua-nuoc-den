// Menu chuột phải kiểu Project Zomboid (UI đợt 3) — CHỈ định nghĩa dữ
// liệu + hình học của menu, không đổi logic game: mọi hành động trong
// menu gọi lại đúng handler đang có ([E] qua resolveInteract, nút
// hàng túi/loot qua click giả lên chính nút đó). Không THREE, không
// DOM — dùng được trong node check.
//
// Menu là 1 div #ctx-menu duy nhất (con trực tiếp của body, như
// #moodle-tip — tránh .panel backdrop-filter thành containing block
// cho position:fixed). Mở tại vị trí chuột, kẹp trong viewport,
// đóng khi bấm ra ngoài / bấm trái / Esc / chạy 1 mục.

/** 1 mục menu: main3d gắn `run` khi mở menu (click nút cũ / act [E] /
// toast Nhìn). `btnSel` (nếu có) là selector nút trong hàng đồ mà mục
// này đại diện — main3d click giả nút đó thay vì viết lại handler. */
export interface CtxMenuItem {
  /** id ổn định — dùng cho data-ctx, autotest + node check. */
  id: string;
  /** Nhãn hiện trong menu (đã strip "[E] " ở mục hành động world). */
  label: string;
  /** Emoji đầu mục (tùy chọn). */
  icon?: string;
  /** true = mục mờ, không bấm được (vd món đã hết pin...). */
  disabled?: boolean;
  /** Selector nút trong hàng đồ (vd '[data-use]') — chỉ dùng cho
   *  menu trên hàng túi/loot. */
  btnSel?: string;
}

/** Lề kẹp menu trong viewport (px). */
export const CTX_MENU_MARGIN = 8;

/** Kẹp vị trí menu trong viewport: mở tại (x, y) nhưng không tràn
 *  mép phải/dưới; menu luôn nằm trọn trong màn hình. */
export function clampCtxMenu(
  x: number,
  y: number,
  menuW: number,
  menuH: number,
  vw: number,
  vh: number,
): { left: number; top: number } {
  const left = Math.max(CTX_MENU_MARGIN, Math.min(x, vw - menuW - CTX_MENU_MARGIN));
  const top = Math.max(CTX_MENU_MARGIN, Math.min(y, vh - menuH - CTX_MENU_MARGIN));
  return { left, top };
}

/** Prompt [E] dạng "📦 [E] Lục tủ lạnh" → nhãn menu "📦 Lục tủ lạnh".
 *  "[E] " nằm sau emoji đầu prompt (không phải đầu chuỗi) nên strip lần
 *  xuất hiện đầu tiên ở bất cứ đâu, không chỉ prefix. */
export function stripCtxPrefix(prompt: string): string {
  return prompt.replace(/\[E\]\s*/, '').trim();
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** HTML 1 mục menu (nút full-width, data-ctx = id). */
export function ctxMenuItemHtml(item: CtxMenuItem): string {
  const icon = item.icon ? `${escHtml(item.icon)} ` : '';
  return `<button class="ctx-item"${item.disabled ? ' disabled' : ''} data-ctx="${escHtml(item.id)}">${icon}${escHtml(item.label)}</button>`;
}

/** HTML toàn bộ menu từ danh sách mục. */
export function ctxMenuHtml(items: CtxMenuItem[]): string {
  return items.map(ctxMenuItemHtml).join('');
}

/** Mục menu cho chuột phải trên world: mục chính = hành động [E] của
 *  target thắng resolve (lấy đúng label từ prompt), thêm mục "Nhìn".
 *  Không có target thì không mở menu (main3d quyết, không gọi hàm này). */
export function buildWorldCtxItems(promptLabel: string): CtxMenuItem[] {
  return [
    { id: 'act', label: stripCtxPrefix(promptLabel), icon: '▶' },
    { id: 'inspect', label: 'Nhìn', icon: '🔍' },
  ];
}

/** Mô tả ngắn cho mục "Nhìn" trên world, theo entry id. Chỉ là text
 *  hiển thị — không ảnh hưởng logic. Entry lạ thì dùng mô tả chung. */
export const CTX_INSPECT_DESC: Record<string, string> = {
  trader: 'Thương nhân lưu động — đổi đồ, bán đồ, hỏi tin tức.',
  market: 'Chợ phiên cuối tuần — có món nấu sẵn + sách kỹ năng.',
  blackmarket: 'Chợ đen ban đêm — đồ hiếm, giá cao, coi chừng bị chặn đường.',
  radioquest: 'Người nhờ giúp qua radio — giao đúng đồ sẽ được thưởng.',
  escape: 'Điểm hẹn chiến dịch thoát — chuẩn bị đủ đồ rồi lên máy bay.',
  survivor: 'Đài người sống sót — nghe tin tức + điểm hẹn đổi đồ.',
  npc: 'Người sống sót — có thể trao đổi đồ, làm nhiệm vụ để tăng tin cậy.',
  'dog-fetch': 'Chó của bạn đang đi lượm đồ — chờ nó mang về.',
  dog: 'Chó đồng hành — cho ăn để thuần, sai đi lượm đồ trong 30m.',
  cat: 'Mèo hoang — cho cá/thịt tươi để thuần, nó báo zombie gần.',
  chicken: 'Gà hoang — cho gạo để thuần, mái đẻ trứng khi có chuồng.',
  bunker: 'Hầm trú ẩn — nơi an toàn để qua đêm công thành.',
  'police-radio': 'Đài cảnh sát — nghe tin tức + nhiệm vụ.',
  portal: 'Cổng dịch chuyển — đi nhanh sang quận khác.',
  generator: 'Máy phát điện — cấp điện trong 22m, tốn xăng.',
  container: 'Tủ/thùng chứa đồ — lục để lấy vật dụng.',
  'supply-crate': 'Thùng tiếp tế trực thăng — đồ đã roll sẵn.',
  door: 'Cửa nhà — mở/đóng, đóng ván chắn để chống zombie.',
  'fuel-pump': 'Trạm xăng — bơm xăng cần điện hoặc máy phát gần đó.',
  'sheet-rope': 'Dây thừng ga — leo lên/xuống cửa sổ tầng trên.',
  'window-unboard': 'Cửa sổ đã đóng ván — gỡ ván để leo qua.',
  stairs: 'Cầu thang — lên/xuống tầng.',
  'fishing-reel': 'Cần câu đang chờ cá cắn — đứng yên!',
  vehicle: 'Xe — lên xe lái, lục cốp, sửa phụ tùng, đổ xăng.',
  trap: 'Bẫy đã đặt — kiểm tra xem có dính con gì không.',
  'barrel-fill': 'Thùng chứa nước — múc nước mang theo.',
  'rain-barrel': 'Thùng hứng nước mưa — nước bẩn dần theo ngày.',
  'drying-rack': 'Giá phơi — phơi khô thực phẩm để giữ lâu.',
  'fire-douse': 'Đám cháy — dập bằng chai nước.',
  butcher: 'Xác thú — xẻ thịt lấy thịt/da/gân/xương.',
  campfire: 'Lửa trại — nấu ăn, sưởi ấm, nhưng lửa kéo zombie.',
  farm: 'Đất trồng — gieo hạt, tưới nước, thu hoạch.',
  'chicken-coop': 'Chuồng gà — gà mái đẻ trứng khi có chuồng.',
  'spike-pit': 'Hố gai — zombie bước vào mất máu, có thể kẹt lại.',
  'electric-fence': 'Hàng rào điện — giật zombie, chỉ chạy khi có điện.',
  forage: 'Bãi hái lượm — hái quả dại, nấm, thảo mộc.',
  corpse: 'Xác zombie — lục lấy đồ còn sót.',
  alarm: 'Báo động nhà — tắt nhanh trước khi kéo cả đàn tới.',
  'scoop-water': 'Mặt nước — múc nước (nước hồ bẩn, cần đun sôi).',
  'fishing-cast': 'Bờ nước — quăng cần câu cá.',
};

/** Text toast cho mục "Nhìn" trên world: tên target + mô tả ngắn.
 *  `targetLabel` là label của target (nếu entry có đặt), nếu không
 *  thì lấy từ prompt đã strip "[E] ". */
export function inspectWorldText(entryId: string, targetLabel: string | undefined, promptLabel: string): string {
  const name = (targetLabel ?? '').trim() || stripCtxPrefix(promptLabel) || entryId;
  const desc = CTX_INSPECT_DESC[entryId] ?? 'Không có thêm thông tin.';
  return `🔍 ${name} — ${desc}`;
}

/** Text toast cho mục "Nhìn" trên hàng đồ: tên × số lượng + mô tả. */
export function inspectItemText(name: string, qty: number, desc: string): string {
  return `🔍 ${name} ×${qty} — ${desc}`;
}

/** Các nút hành động có thể có trên 1 hàng đồ, theo đúng thứ tự hiện
 *  trong hàng: nút Dùng/Ăn/... (data-use), Vá (data-repair), Lấy
 *  (data-take/data-take2), Cất (data-store), Vứt (data-drop). main3d
 *  đọc nút thật trong hàng rồi map qua hàm này thành mục menu. */
export function rowButtonToCtxItem(
  key: 'use' | 'repair' | 'take' | 'store' | 'drop',
  label: string,
): CtxMenuItem | null {
  const btnSel =
    key === 'use' ? '[data-use]'
    : key === 'repair' ? '[data-repair]'
    : key === 'take' ? '[data-take], [data-take2]'
    : key === 'store' ? '[data-store]'
    : '[data-drop]';
  const icon =
    key === 'use' ? '▶'
    : key === 'repair' ? '🪡'
    : key === 'take' ? '📥'
    : key === 'store' ? '📤'
    : '🗑️';
  return { id: key, label, icon, btnSel };
}
