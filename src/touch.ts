// touch.ts — điều khiển cảm ứng cho mobile.
// Kiến trúc: bàn phím + cảm ứng cùng ghi vào một VirtualInput duy nhất;
// MapScene chỉ đọc VirtualInput (qua keyDown/keyJustDown/moveVector) nên
// không có 2 đường logic riêng. Mọi hàm pure (layout, context, joystick,
// pinch) đều export để scripts/check_mobile.mjs kiểm chứng được mà không
// cần Phaser runtime (file này chỉ `import type Phaser`).
import type Phaser from 'phaser';
import { UI_FONT } from './ui';

// ---------------------------------------------------------------------------
// Cài đặt cảm ứng (localStorage)
// ---------------------------------------------------------------------------

export type TouchMode = 'auto' | 'on' | 'off';
export type TouchSize = 'S' | 'M' | 'L';

export interface TouchSettings {
  mode: TouchMode;
  size: TouchSize;
  leftHanded: boolean;
}

export const TOUCH_STORAGE_KEY = 'zomboid-hanoi-touch-v1';

export const DEFAULT_TOUCH_SETTINGS: TouchSettings = {
  mode: 'auto',
  size: 'M',
  leftHanded: false,
};

export function loadTouchSettings(): TouchSettings {
  try {
    const raw = localStorage.getItem(TOUCH_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TOUCH_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<TouchSettings>;
    return {
      mode: parsed.mode === 'on' || parsed.mode === 'off' || parsed.mode === 'auto'
        ? parsed.mode
        : 'auto',
      size: parsed.size === 'S' || parsed.size === 'M' || parsed.size === 'L'
        ? parsed.size
        : 'M',
      leftHanded: parsed.leftHanded === true,
    };
  } catch {
    return { ...DEFAULT_TOUCH_SETTINGS };
  }
}

export function saveTouchSettings(s: TouchSettings): void {
  try {
    localStorage.setItem(TOUCH_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // localStorage có thể bị chặn (private mode) — cứ chơi với mặc định.
  }
}

/** Có hiện điều khiển cảm ứng không: 'on' ép hiện, 'off' ép ẩn,
 *  'auto' hiện khi thiết bị có cảm ứng. */
export function shouldShowTouchControls(s: TouchSettings, hasTouch: boolean): boolean {
  if (s.mode === 'on') return true;
  if (s.mode === 'off') return false;
  return hasTouch;
}

// ---------------------------------------------------------------------------
// VirtualInput — trạng thái input chung (bàn phím + cảm ứng cùng ghi vào)
// ---------------------------------------------------------------------------

/** Thời gian một lần nhấn cạnh (edge press) còn hiệu lực nếu chưa ai đọc. */
export const EDGE_PRESS_TTL_MS = 500;
/** Vùng chết joystick (độ lệch < 0,15 coi như không đẩy). */
export const JOYSTICK_DEAD_ZONE = 0.15;

interface KeyState {
  held: boolean;
  /** ms (performance.now) lúc nhấn xuống lần cuối; null nếu chưa nhấn. */
  pressedAt: number | null;
  /** Đã có ai đọc (consume) lần nhấn này chưa. */
  consumed: boolean;
}

export class VirtualInput {
  private keys = new Map<string, KeyState>();
  private joy = { active: false, x: 0, y: 0 };
  /** Nút CHẠY (Shift) ở dạng toggle — bấm 1 lần để chạy, bấm nữa để thôi. */
  runToggle = false;

  private state(code: string): KeyState {
    let st = this.keys.get(code);
    if (!st) {
      st = { held: false, pressedAt: null, consumed: true };
      this.keys.set(code, st);
    }
    return st;
  }

  /** Nhấn một phím ảo xuống (giữ). */
  pressKey(code: string): void {
    const st = this.state(code);
    if (!st.held) {
      st.pressedAt = performance.now();
      st.consumed = false;
    }
    st.held = true;
  }

  /** Nhả một phím ảo. */
  releaseKey(code: string): void {
    this.state(code).held = false;
  }

  /** Phím đang giữ không (bàn phím vật lý OR phím ảo). */
  isHeld(code: string): boolean {
    return this.state(code).held;
  }

  /** Nhấn cạnh: true đúng 1 lần cho mỗi lần nhấn (consume on read).
   *  Quá EDGE_PRESS_TTL_MS mà không ai đọc thì hết hạn. */
  justPressed(code: string, now = performance.now()): boolean {
    const st = this.state(code);
    if (st.consumed || st.pressedAt === null) return false;
    if (now - st.pressedAt > EDGE_PRESS_TTL_MS) {
      st.consumed = true;
      return false;
    }
    st.consumed = true;
    return true;
  }

  /** Có phím ảo nào vừa được nhấn mà chưa ai đọc không (đánh thức khi ngủ). */
  anyJustPressed(now = performance.now()): boolean {
    for (const st of this.keys.values()) {
      if (!st.consumed && st.pressedAt !== null && now - st.pressedAt <= EDGE_PRESS_TTL_MS) {
        return true;
      }
    }
    return false;
  }

  /** Joystick analog: x/y trong [-1, 1] (x phải +, y xuống +). */
  setJoystick(x: number, y: number, active: boolean): void {
    this.joy.active = active;
    this.joy.x = x;
    this.joy.y = y;
  }

  get joystickActive(): boolean {
    return this.joy.active;
  }

  /** Vector di chuyển từ joystick: dead zone + clamp độ lớn 1. */
  joystickVector(): { x: number; y: number } {
    return joystickVector(this.joy.x, this.joy.y);
  }
}

/** Vector joystick thuần: dead zone 0,15, clamp độ lớn 1, giữ hướng. */
export function joystickVector(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (len < JOYSTICK_DEAD_ZONE) return { x: 0, y: 0 };
  const scale = Math.min(1, len) / len;
  return { x: x * scale, y: y * scale };
}

// ---------------------------------------------------------------------------
// Bảng map nút cảm ứng -> phím PC (đọc từ MapScene.ts, xem check_mobile.mjs)
// ---------------------------------------------------------------------------

export type TouchActionId =
  | 'attack' | 'interact' | 'run'
  | 'eat' | 'drink' | 'weapon' | 'sneak'
  | 'inventory' | 'health' | 'skills' | 'craft' | 'pause'
  | 'barricade' | 'unbarricade' | 'digPlot' | 'digWorms' | 'dismantle'
  | 'trunk' | 'repair' | 'hotwire' | 'siphon'
  | 'headlights' | 'horn' | 'exitCar' | 'refuel'
  | 'place' | 'cancelPlace';

/** Phím PC tương ứng của mỗi nút cảm ứng (code trong this.keys của MapScene). */
export const TOUCH_ACTION_KEY: Record<TouchActionId, string> = {
  attack: 'J',
  interact: 'E',
  run: 'SHIFT',
  eat: 'ONE',
  drink: 'TWO',
  weapon: 'Q',
  sneak: 'M',
  inventory: 'I',
  health: 'H',
  skills: 'K',
  craft: 'C',
  pause: 'ESC',
  barricade: 'B',
  unbarricade: 'N',
  digPlot: 'G',
  digWorms: 'V',
  dismantle: 'F',
  trunk: 'T',
  repair: 'R',
  hotwire: 'L',
  siphon: 'F',
  headlights: 'L',
  horn: 'Q',
  exitCar: 'E',
  refuel: 'F',
  place: 'ENTER',
  cancelPlace: 'ESC',
};

/** Nhãn ngắn hiện trên nút (tiếng Việt, tối đa ~8 ký tự để vừa nút tròn).
 *  Nhãn mặc định của TƯƠNG TÁC là 'Tương tác' (chữ thường) thay vì
 *  'TƯƠNG TÁC' viết hoa — viết hoa rộng hơn ~15% nên tràn khỏi vòng tròn
 *  (74px trong vòng 64px, chữ T đầu bị cắt nửa). */
export const TOUCH_ACTION_LABEL: Record<TouchActionId, string> = {
  attack: 'ĐÁNH',
  interact: 'Tương tác',
  run: 'CHẠY',
  eat: 'Ăn',
  drink: 'Uống',
  weapon: 'Vũ khí',
  sneak: 'Lén',
  inventory: 'Túi',
  health: 'Sức khỏe',
  skills: 'Kỹ năng',
  craft: 'Chế tạo',
  pause: 'II',
  barricade: 'Chắn cửa',
  unbarricade: 'Gỡ ván',
  digPlot: 'Đào luống',
  digWorms: 'Đào giun',
  dismantle: 'Phá đồ',
  trunk: 'Cốp xe',
  repair: 'Sửa xe',
  hotwire: 'Câu dây',
  siphon: 'Hút xăng',
  headlights: 'Đèn',
  horn: 'Còi',
  exitCar: 'Xuống xe',
  refuel: 'Đổ xăng',
  place: 'Đặt',
  cancelPlace: 'Hủy',
};

/** Nút nào giữ (held, vd ĐÁNH giữ để chém liên tục) và nút nào chỉ nhấn cạnh. */
export const TOUCH_ACTION_HELD: Record<TouchActionId, boolean> = {
  attack: true,
  interact: false,
  run: false,
  eat: false,
  drink: false,
  weapon: false,
  sneak: false,
  inventory: false,
  health: false,
  skills: false,
  craft: false,
  pause: false,
  barricade: false,
  unbarricade: false,
  digPlot: false,
  digWorms: false,
  dismantle: false,
  trunk: false,
  repair: false,
  hotwire: false,
  siphon: false,
  headlights: false,
  horn: false, // JustDown(Q) trong handleCarKeys — còi 1 tiếng mỗi lần bấm
  exitCar: false,
  refuel: false,
  place: false,
  cancelPlace: false,
};

// ---------------------------------------------------------------------------
// Nút ngữ cảnh — chỉ hiện khi đúng điều kiện trong game
// ---------------------------------------------------------------------------

/** Trạng thái game mà overlay cần để quyết định nút nào hiện. */
export interface TouchContext {
  driving: boolean;
  paused: boolean;
  gameOver: boolean;
  sleeping: boolean;
  /** Có panel nào (túi/sức khỏe/kỹ năng/chế tạo/nấu/luống...) đang mở không. */
  panelOpen: boolean;
  /** Đang ở chế độ đặt đồ xây (placing != null). */
  placing: boolean;
  sneaking: boolean;
  /** Loại + nhãn đầy đủ của prompt tương tác gần nhất (nearestInteract). */
  interactKind: string | null;
  interactLabel: string | null;
  /** Số ván đang chắn cửa gần nhất; null nếu không gần cửa nào. */
  doorPlanks: number | null;
  /** Đứng trên cỏ + có cuốc + ô đất đào được (canDigAt). */
  canDigPlot: boolean;
  /** Đứng trên cỏ + có xẻng tay. */
  canDigWorms: boolean;
  /** Gần đồ đạc phá được (nearestDismantle != null). */
  canDismantle: boolean;
  /** Đang đứng gần một xe (đi bộ). */
  nearCar: boolean;
  /** Xe gần nhất bị khóa và người chơi không có chìa. */
  nearCarLockedNoKey: boolean;
}

/** Tối đa 4 ván chắn 1 cửa (BARRICADE.maxPlanks trong crafting.ts). */
export const MAX_PLANKS_PER_DOOR = 4;

/** Nút ngữ cảnh hiện theo điều kiện — thứ tự: cửa, xe, mặt đất. */
export function contextButtons(ctx: TouchContext): TouchActionId[] {
  if (ctx.driving || ctx.paused || ctx.gameOver || ctx.sleeping || ctx.panelOpen) return [];
  if (ctx.placing) return ['place', 'cancelPlace'];
  const out: TouchActionId[] = [];
  if (ctx.doorPlanks !== null && ctx.doorPlanks < MAX_PLANKS_PER_DOOR) out.push('barricade');
  if (ctx.doorPlanks !== null && ctx.doorPlanks > 0) out.push('unbarricade');
  if (ctx.canDismantle) out.push('dismantle');
  if (ctx.nearCar) {
    out.push('trunk', 'repair');
    if (ctx.nearCarLockedNoKey) out.push('hotwire');
    out.push('siphon');
  }
  if (ctx.canDigPlot) out.push('digPlot');
  if (ctx.canDigWorms) out.push('digWorms');
  return out;
}

/** Nhãn ngắn cho nút TƯƠNG TÁC theo prompt tương tác hiện tại của game.
 *  Mọi nhãn phải vừa vòng tròn nút (xem fitFontSize) — nhãn dài nhất
 *  'Đổ đầy bình' (79px ở 12px) đã rút thành 'Đổ bình'. */
export function shortInteractLabel(kind: string | null, label: string | null): string {
  if (!kind) return 'Tương tác';
  switch (kind) {
    case 'door': {
      if (label && label.includes('Đóng cửa')) return 'Đóng cửa';
      if (label && label.includes('Cửa đã chắn')) return 'Cửa chắn';
      if (label && label.includes('Cửa đã hỏng')) return 'Cửa hỏng';
      return 'Mở cửa';
    }
    case 'container': return 'Lục đồ';
    case 'bed': return 'Ngủ';
    case 'stove': return 'Nấu ăn';
    case 'sink': return label && label.includes('cạn') ? 'Vòi cạn' : 'Uống nước';
    case 'tv': return 'Xem TV';
    case 'crate': return 'Mở thùng';
    case 'collector': return 'Lấy nước';
    case 'generator': return 'Máy phát';
    case 'car': {
      if (label && label.includes('khóa')) return 'Xe khóa';
      if (label && label.includes('hỏng')) return 'Xe hỏng';
      return 'Lên xe';
    }
    case 'pump': return 'Lấy xăng';
    case 'plot': return 'Luống';
    case 'ground': return 'Nhặt đồ';
    case 'fill': return 'Đổ bình';
    case 'fish': return 'Câu cá';
    case 'forage': return 'Hái lượm';
    default: return 'Tương tác';
  }
}

// ---------------------------------------------------------------------------
// Layout thuần (tọa độ màn hình px) — không phụ thuộc Phaser
// ---------------------------------------------------------------------------

export interface CirclePos { x: number; y: number; r: number }
export interface PillPos { x: number; y: number; w: number; h: number; action: TouchActionId }

export interface TouchLayout {
  /** true khi màn hình dọc (H > W) — layout cột phải + gợi ý xoay máy. */
  portrait: boolean;
  joystick: CirclePos;
  run: CirclePos;
  attack: CirclePos;
  interact: CirclePos;
  /** Nút nhỏ phía trên cụm lái (chỉ khi driving): đèn pha + đổ xăng. */
  headlights: CirclePos | null;
  refuel: CirclePos | null;
  /** Hàng nút nhanh: Ăn/Uống/Vũ khí/Lén. */
  quickRow: { action: TouchActionId; x: number; y: number; r: number }[];
  /** Hàng nút panel: Túi/Sức khỏe/Kỹ năng/Chế tạo/Tạm dừng. */
  panelRow: { action: TouchActionId; x: number; y: number; r: number }[];
  /** Cỡ chữ (px màn hình) cho nhãn 2 hàng nút — overlay nhân thêm 1/zoom
   *  (worldScale) khi vẽ, nên đây là cỡ chữ HIỂN THỊ, không phải cỡ font
   *  Phaser. Cả 2 hàng dùng chung 1 cỡ (lấy theo hàng dài nhãn nhất). */
  rowFontPx: number;
  /** Nút ngữ cảnh (pills) — xếp hàng, wrap tối đa 2 hàng. */
  contextPills: PillPos[];
  /** Gợi ý xoay máy (chỉ portrait): vị trí chữ. */
  rotateHint: { x: number; y: number } | null;
  /** Mép dưới bảng stats gọn (dùng cho cột portrait): xem TOUCH_STATS_INFO_INDEXES. */
  statsBottom: number;
}

const QUICK_ACTIONS: TouchActionId[] = ['eat', 'drink', 'weapon', 'sneak'];
const PANEL_ACTIONS: TouchActionId[] = ['inventory', 'health', 'skills', 'craft', 'pause'];

/** Các dòng info của bảng stats khi bật touch (chỉ giữ 3 dòng gọn).
 *  Chỉ số theo mảng info[] trong MapScene.updateHud():
 *  [3] túi kg, [5] zombie còn, [7] vết thương.
 *  Chiều cao bảng gọn = 12 + 4*26 + 8 + 3*20 + 12 = 196 (xem touchStatsPanelHeight). */
export const TOUCH_STATS_INFO_INDEXES = [3, 5, 7];

/** Chiều cao (px màn hình) của bảng stats gọn khi bật touch. */
export function touchStatsPanelHeight(): number {
  return 12 + 4 * 26 + 8 + TOUCH_STATS_INFO_INDEXES.length * 20 + 12;
}

function sizeScale(size: TouchSize): number {
  return size === 'S' ? 0.85 : size === 'L' ? 1.15 : 1;
}

/** Ước lượng chiều rộng chữ (px màn hình) — để kiểm tra nhãn có vừa
 *  nút không mà không cần đo thật trên canvas. Hệ số bảo thủ (chữ hoa
 *  0,74em, chữ thường/chữ số 0,58em, khoảng trắng 0,30em); đã đối chiếu
 *  với lỗi thật: 'Sức khỏe' ở 12px ước lượng 58,1px (nhãn dính nhau
 *  khi ô chỉ 52px), 'TƯƠNG TÁC' 74,6px trong vòng tròn 64px. */
export function estimateTextWidth(text: string, fontPx: number): number {
  let em = 0;
  for (const ch of text) {
    em += ch === ' ' ? 0.30 : /[A-ZÀ-ỸĐ]/.test(ch) ? 0.74 : 0.58;
  }
  return em * fontPx;
}

/** Thu nhỏ cỡ chữ cho tới khi nhãn vừa maxWidth (không nhỏ hơn minFontPx).
 *  Trả về cỡ chữ dùng được (px màn hình). Dùng cho nhãn nút tròn — nhãn
 *  dài ('Uống nước', 'Tương tác') tự nhỏ chữ thay vì tràn khỏi vòng. */
export function fitFontSize(
  text: string, baseFontPx: number, maxWidthPx: number, minFontPx = 9,
): number {
  let px = baseFontPx;
  while (px > minFontPx && estimateTextWidth(text, px) > maxWidthPx) px -= 0.5;
  return px;
}

/** Tính layout nút cảm ứng cho 1 khung hình. Toàn bộ tọa độ là px màn hình
 *  (gốc trên-trái); overlay sẽ đổi sang tọa độ world qua camera transform. */
export function touchLayout(
  W: number, H: number, size: TouchSize, leftHanded: boolean,
  driving: boolean, contextCount: number,
): TouchLayout {
  const s = sizeScale(size);
  const m = 14; // lề ngoài
  const portrait = H > W;
  const joyR = 52 * s;
  const runR = 26 * s;
  const atkR = 38 * s;
  // Nút TƯƠNG TÁC: r 34 (đường kính 68) thay vì 32 — nhãn 'Tương tác'
  // ở 12px rộng ~67px, vòng 64px cũ cắt chữ T đầu; vòng mới + fitFontSize
  // (tự nhỏ chữ tới 9px) chứa được mọi nhãn ngữ cảnh.
  const intR = 34 * s;
  const smallR = 24 * s;
  const btnR = 20 * s;
  const pillH = 38 * s;
  const statsBottom = 10 + touchStatsPanelHeight();

  // Joystick góc dưới-trái (hoặc phải nếu tay trái), nút CHẠY cạnh nó về phía giữa.
  const joyX = leftHanded ? W - m - joyR : m + joyR;
  const joyY = H - m - joyR;
  const runX = joyX + (leftHanded ? -1 : 1) * (joyR + 10 + runR);
  const joystick: CirclePos = { x: joyX, y: joyY, r: joyR };
  const run: CirclePos = { x: runX, y: joyY, r: runR };

  // Cụm nút phải: ĐÁNH to nhất + TƯƠNG TÁC (lái xe: Xuống xe + Còi).
  const side = leftHanded ? 1 : -1;
  const atkX = leftHanded ? m + atkR : W - m - atkR;
  const atkY = H - m - atkR;
  const intX = atkX + side * (atkR + 10 + intR);
  const intY = H - m - intR;
  const attack: CirclePos = { x: atkX, y: atkY, r: atkR };
  const interact: CirclePos = { x: intX, y: intY, r: intR };
  const headlights: CirclePos | null = driving
    ? { x: atkX, y: atkY - atkR - 10 - smallR, r: smallR }
    : null;
  const refuel: CirclePos | null = driving
    ? { x: intX, y: intY - intR - 10 - smallR, r: smallR }
    : null;

  const quickRow: TouchLayout['quickRow'] = [];
  const panelRow: TouchLayout['panelRow'] = [];
  const contextPills: PillPos[] = [];
  let rotateHint: { x: number; y: number } | null = null;
  // Cỡ chữ chung cho cả 2 hàng nút (px màn hình). Ô của mỗi nút rộng ít
  // nhất bằng đường kính nút, và ít nhất bằng chiều rộng nhãn + 8px —
  // nhãn 2 nút kề nhau không bao giờ dính (lỗi cũ: 'Sức khỏe' 58px
  // trong ô 52px nên dính thành 'Sức khỏeKỹ năng').
  let rowFontPx = 12 * (btnR / 20);
  const cellsFor = (actions: TouchActionId[], fontPx: number): number[] =>
    actions.map((a) => Math.max(2 * btnR, estimateTextWidth(TOUCH_ACTION_LABEL[a], fontPx) + 8));
  const rowTotal = (actions: TouchActionId[], fontPx: number, gap: number): number =>
    cellsFor(actions, fontPx).reduce((sum, c) => sum + c, 0) + (actions.length - 1) * gap;

  if (!portrait) {
    // --- Landscape: 2 hàng nút xếp chồng ở đáy-giữa, pills phía trên. ---
    // Khoảng trống giữa nút CHẠY và cụm nút phải.
    const runEdge = leftHanded ? runX - runR : runX + runR;
    const clusterEdge = leftHanded ? intX + intR : intX - intR;
    const lo = Math.min(runEdge, clusterEdge);
    const hi = Math.max(runEdge, clusterEdge);
    const cx = (lo + hi) / 2;
    const availW = Math.max(0, hi - lo - 16);

    // Hẹp quá thì thu chữ trước (tối thiểu 10px) rồi mới thu khoảng cách.
    while (
      rowFontPx > 10 &&
      (rowTotal(QUICK_ACTIONS, rowFontPx, 12) > availW ||
        rowTotal(PANEL_ACTIONS, rowFontPx, 12) > availW)
    ) {
      rowFontPx -= 0.5;
    }
    const layRow = (actions: TouchActionId[], y: number, target: TouchLayout['quickRow']) => {
      const cells = cellsFor(actions, rowFontPx);
      const sum = cells.reduce((s, c) => s + c, 0);
      const gap = Math.min(12, Math.max(4, (availW - sum) / Math.max(1, actions.length - 1)));
      const total = sum + (actions.length - 1) * gap;
      let x = cx - total / 2;
      for (let i = 0; i < actions.length; i++) {
        target.push({ action: actions[i], x: x + cells[i] / 2, y, r: btnR });
        x += cells[i] + gap;
      }
    };
    const quickY = H - m - btnR;
    const panelY = H - m - 3 * btnR - 10;
    layRow(QUICK_ACTIONS, quickY, quickRow);
    layRow(PANEL_ACTIONS, panelY, panelRow);

    // Pills ngữ cảnh: hàng ngang căn giữa, wrap tối đa 2 hàng, phía trên panel row.
    if (contextCount > 0) {
      const pillW = 108 * s;
      const gap = 8;
      const perRow = Math.max(1, Math.floor((availW + gap) / (pillW + gap)));
      const rows = Math.ceil(contextCount / perRow);
      const rowH = pillH + 6;
      // Hàng cuối cùng kết thúc cách mép trên của panel row 8px.
      const topY = panelY - btnR - 8 - pillH - (rows - 1) * rowH;
      for (let i = 0; i < contextCount; i++) {
        const row = Math.floor(i / perRow);
        const inRow = Math.min(perRow, contextCount - row * perRow);
        const col = i % perRow;
        const rowW = inRow * pillW + (inRow - 1) * gap;
        contextPills.push({
          x: cx - rowW / 2 + col * (pillW + gap),
          y: topY + row * rowH,
          w: pillW,
          h: pillH,
          action: 'place', // action thật được gán lúc render (xem TouchOverlay)
        });
      }
    }
  } else {
    // --- Portrait: quick+panel thành cột dọc cạnh phải dưới bảng stats. ---
    const colX = W - m - btnR;
    let y = statsBottom + 12 + btnR;
    for (const a of [...QUICK_ACTIONS, ...PANEL_ACTIONS]) {
      (QUICK_ACTIONS.includes(a) ? quickRow : panelRow).push({ action: a, x: colX, y, r: btnR });
      y += 2 * btnR + 6;
    }
    // Pills: hàng ngang, giới hạn trong khoảng TRÁI của cột nút phải
    // (không đè lên cột), mép dưới cách cụm nút 10px, wrap tối đa 3 hàng.
    if (contextCount > 0) {
      const pillW = 100 * s;
      const gap = 8;
      const pillAreaRight = colX - btnR - 12;
      const pillAreaW = pillAreaRight - m;
      const perRow = Math.max(1, Math.floor((pillAreaW + gap) / (pillW + gap)));
      const rows = Math.ceil(contextCount / perRow);
      const rowH = pillH + 6;
      const clusterTop = Math.min(joyY - joyR, atkY - atkR);
      const bottomY = clusterTop - 10 - pillH;
      for (let i = 0; i < contextCount; i++) {
        const row = Math.floor(i / perRow);
        const inRow = Math.min(perRow, contextCount - row * perRow);
        const col = i % perRow;
        const rowW = inRow * pillW + (inRow - 1) * gap;
        contextPills.push({
          x: m + (pillAreaW - rowW) / 2 + col * (pillW + gap),
          y: bottomY - (rows - 1 - row) * rowH,
          w: pillW,
          h: pillH,
          action: 'place',
        });
      }
    }
    rotateHint = { x: W / 2, y: statsBottom + 8 };
  }

  return {
    portrait, joystick, run, attack, interact, headlights, refuel,
    quickRow, panelRow, contextPills, rotateHint, statsBottom, rowFontPx,
  };
}

/** Pinch zoom: tỉ lệ khoảng cách 2 ngón, clamp như lăn chuột (0,4–2,5). */
export function pinchZoom(prevDist: number, dist: number, zoom: number): number {
  if (prevDist <= 0 || dist <= 0) return zoom;
  return Math.min(2.5, Math.max(0.4, zoom * (dist / prevDist)));
}

// ---------------------------------------------------------------------------
// TouchOverlay — vẽ + xử lý nút cảm ứng (Phaser, chỉ import type)
// ---------------------------------------------------------------------------

const MAX_CONTEXT_PILLS = 8;

interface ScreenHit { kind: 'circle' | 'rect'; x: number; y: number; r?: number; w?: number; h?: number }

export interface TouchOverlayProviders {
  vinput: VirtualInput;
  settings: () => TouchSettings;
  getContext: () => TouchContext;
  /** Thiết bị thật có cảm ứng không — PHẢI là khả năng thật của máy,
   *  không được hard-code true: desktop ở chế độ auto phải ẨN nút cảm
   *  ứng (lỗi cũ: overlay hard-code true nên hiện nút trên desktop auto,
   *  trong khi MapScene tính touchControlsOn=false nên thanh gợi ý vẫn
   *  hiện — 2 lớp đè nhau). */
  hasTouch: () => boolean;
  /** Đổi tọa độ màn hình -> tọa độ world của UI scrollFactor(0)
   *  (camera zoom biến đổi quanh tâm viewport — xem MapScene.screenToUiPoint). */
  toWorld: (sx: number, sy: number) => { x: number; y: number };
  /** Tỉ lệ world/px màn hình = 1/zoom (để nút giữ đúng kích thước trên màn hình). */
  worldScale: () => number;
}

export class TouchOverlay {
  private scene: Phaser.Scene;
  private p: TouchOverlayProviders;
  private container: Phaser.GameObjects.Container | null = null;
  private visible = false;
  private hits: ScreenHit[] = [];
  private joyPointerId = -1;
  private joyBase: Phaser.GameObjects.Arc | null = null;
  private joyKnob: Phaser.GameObjects.Arc | null = null;
  private runBtn: Phaser.GameObjects.Arc | null = null;
  private runLabel: Phaser.GameObjects.Text | null = null;
  private atkBtn: Phaser.GameObjects.Arc | null = null;
  private atkLabel: Phaser.GameObjects.Text | null = null;
  private intBtn: Phaser.GameObjects.Arc | null = null;
  private intLabel: Phaser.GameObjects.Text | null = null;
  private lightBtn: Phaser.GameObjects.Arc | null = null;
  private lightLabel: Phaser.GameObjects.Text | null = null;
  private fuelBtn: Phaser.GameObjects.Arc | null = null;
  private fuelLabel: Phaser.GameObjects.Text | null = null;
  private rowBtns: { bg: Phaser.GameObjects.Arc; label: Phaser.GameObjects.Text; action: TouchActionId }[] = [];
  private pillBgs: Phaser.GameObjects.Rectangle[] = [];
  private pillLabels: Phaser.GameObjects.Text[] = [];
  private rotateText: Phaser.GameObjects.Text | null = null;
  private lastLayout: TouchLayout | null = null;
  private lastCtx: TouchContext | null = null;
  private lastActions: TouchActionId[] = [];

  constructor(scene: Phaser.Scene, providers: TouchOverlayProviders) {
    this.scene = scene;
    this.p = providers;
  }

  create(): void {
    const s = this.scene;
    const c = s.add.container(0, 0).setScrollFactor(0).setDepth(2000);
    this.container = c;
    const mk = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as { setScrollFactor: (v: number) => unknown }).setScrollFactor(0);
      c.add(o as unknown as Phaser.GameObjects.GameObject);
      return o;
    };

    // Mọi nhãn nút dùng UI_FONT (sans-serif, dấu tiếng Việt gắn chữ) —
    // mặc định Phaser là Courier monospace, dấu tách khỏi chữ.
    this.joyBase = mk(s.add.circle(0, 0, 52, 0x1a1f1a, 0.45).setStrokeStyle(2, 0x8a8f8a, 0.8));
    this.joyKnob = mk(s.add.circle(0, 0, 22, 0x9aa89a, 0.65));
    this.runBtn = mk(s.add.circle(0, 0, 26, 0x2a332a, 0.6).setStrokeStyle(2, 0x8a8f8a, 0.8));
    this.runLabel = mk(s.add.text(0, 0, 'CHẠY', { fontFamily: UI_FONT, fontSize: '13px', color: '#e8e8e8' }).setOrigin(0.5));
    this.atkBtn = mk(s.add.circle(0, 0, 38, 0x5a1f1f, 0.65).setStrokeStyle(2, 0xd8a0a0, 0.9));
    this.atkLabel = mk(s.add.text(0, 0, 'ĐÁNH', { fontFamily: UI_FONT, fontSize: '15px', color: '#ffd8d8' }).setOrigin(0.5));
    this.intBtn = mk(s.add.circle(0, 0, 32, 0x1f3a5a, 0.65).setStrokeStyle(2, 0xa0c8d8, 0.9));
    this.intLabel = mk(s.add.text(0, 0, 'Tương tác', { fontFamily: UI_FONT, fontSize: '12px', color: '#d8ecff' }).setOrigin(0.5));
    this.lightBtn = mk(s.add.circle(0, 0, 24, 0x2a332a, 0.6).setStrokeStyle(2, 0x8a8f8a, 0.8));
    this.lightLabel = mk(s.add.text(0, 0, 'Đèn', { fontFamily: UI_FONT, fontSize: '12px', color: '#e8e8e8' }).setOrigin(0.5));
    this.fuelBtn = mk(s.add.circle(0, 0, 24, 0x2a332a, 0.6).setStrokeStyle(2, 0x8a8f8a, 0.8));
    this.fuelLabel = mk(s.add.text(0, 0, 'Đổ xăng', { fontFamily: UI_FONT, fontSize: '11px', color: '#e8e8e8' }).setOrigin(0.5));

    for (let i = 0; i < 9; i++) {
      const bg = mk(s.add.circle(0, 0, 20, 0x2a332a, 0.6).setStrokeStyle(1.5, 0x8a8f8a, 0.8));
      const label = mk(s.add.text(0, 0, '', { fontFamily: UI_FONT, fontSize: '12px', color: '#e8e8e8' }).setOrigin(0.5));
      this.rowBtns.push({ bg, label, action: 'eat' });
    }
    for (let i = 0; i < MAX_CONTEXT_PILLS; i++) {
      const bg = mk(s.add.rectangle(0, 0, 108, 38, 0x3a2f1a, 0.75).setStrokeStyle(1.5, 0xd8c090, 0.9));
      const label = mk(s.add.text(0, 0, '', { fontFamily: UI_FONT, fontSize: '13px', color: '#ffe8b8' }).setOrigin(0.5));
      this.pillBgs.push(bg);
      this.pillLabels.push(label);
    }
    this.rotateText = mk(s.add.text(0, 0, 'Xoay ngang điện thoại để chơi', {
      fontFamily: UI_FONT,
      fontSize: '14px', color: '#ffe8b8', backgroundColor: 'rgba(8,10,8,0.85)',
      padding: { x: 10, y: 6 },
    }).setOrigin(0.5, 0));

    // --- Input: joystick kéo, nút bấm. ---
    this.joyBase.setInteractive({ useHandCursor: false });
    this.joyBase.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      this.joyPointerId = ptr.id;
      this.updateJoystickFromPointer(ptr);
    });
    s.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (ptr.id === this.joyPointerId) this.updateJoystickFromPointer(ptr);
    });
    const endJoy = (ptr: Phaser.Input.Pointer) => {
      if (ptr.id === this.joyPointerId) {
        this.joyPointerId = -1;
        this.p.vinput.setJoystick(0, 0, false);
      }
    };
    s.input.on('pointerup', endJoy);
    s.input.on('pointerupoutside', endJoy);

    const bindButton = (
      obj: Phaser.GameObjects.Arc | Phaser.GameObjects.Rectangle,
      getAction: () => TouchActionId,
      isToggleRun = false,
    ) => {
      // Action được đọc LÚC BẤM (getter) vì nút ĐÁNH/TƯƠNG TÁC và hàng nút
      // đổi action theo trạng thái lái xe / layout — bind cố định sẽ sai.
      obj.setInteractive({ useHandCursor: true });
      obj.on('pointerdown', () => {
        if (isToggleRun) {
          this.p.vinput.runToggle = !this.p.vinput.runToggle;
          return;
        }
        const a = getAction();
        this.p.vinput.pressKey(TOUCH_ACTION_KEY[a]);
        (obj as Phaser.GameObjects.Arc).setScale(0.9);
      });
      const release = () => {
        if (isToggleRun) return;
        // Edge press vẫn được giữ qua pressedAt/consumed nên nhả phím ở đây
        // không làm mất lần bấm (chỉ dọn trạng thái held).
        this.p.vinput.releaseKey(TOUCH_ACTION_KEY[getAction()]);
        (obj as Phaser.GameObjects.Arc).setScale(1);
      };
      obj.on('pointerup', release);
      obj.on('pointerupoutside', release);
    };
    if (this.runBtn) bindButton(this.runBtn, () => 'run', true);
    if (this.atkBtn) bindButton(this.atkBtn, () => (this.lastCtx?.driving ? 'exitCar' : 'attack'));
    if (this.intBtn) bindButton(this.intBtn, () => (this.lastCtx?.driving ? 'horn' : 'interact'));
    if (this.lightBtn) bindButton(this.lightBtn, () => 'headlights');
    if (this.fuelBtn) bindButton(this.fuelBtn, () => 'refuel');
    for (const b of this.rowBtns) bindButton(b.bg, () => b.action);
    // Pills ngữ cảnh KHÔNG bind ở đây: danh sách pills đổi theo context,
    // MapScene xử lý tap qua hitPillAction() (hit area Phaser của Rectangle
    // không theo kịp setSize đổi mỗi frame).

    c.setVisible(false);
  }

  /** Cập nhật joystick từ vị trí con trỏ (tọa độ màn hình -> vector analog). */
  private updateJoystickFromPointer(ptr: Phaser.Input.Pointer): void {
    const L = this.lastLayout;
    if (!L) return;
    const dx = (ptr.x - L.joystick.x) / L.joystick.r;
    const dy = (ptr.y - L.joystick.y) / L.joystick.r;
    const v = joystickVector(dx, dy);
    this.p.vinput.setJoystick(v.x, v.y, true);
  }

  /** Điểm màn hình có trúng nút/joystick nào của overlay không (để MapScene chặn drag/đánh). */
  hitTest(sx: number, sy: number): boolean {
    for (const h of this.hits) {
      if (h.kind === 'circle') {
        if (Math.hypot(sx - h.x, sy - h.y) <= (h.r ?? 0)) return true;
      } else if (sx >= h.x && sx <= h.x + (h.w ?? 0) && sy >= h.y && sy <= h.y + (h.h ?? 0)) {
        return true;
      }
    }
    return false;
  }

  /** Trả về action của pill ngữ cảnh tại điểm màn hình (null nếu không trúng pill). */
  hitPillAction(sx: number, sy: number): TouchActionId | null {
    const L = this.lastLayout;
    if (!L) return null;
    for (let i = 0; i < L.contextPills.length; i++) {
      const pl = L.contextPills[i];
      if (sx >= pl.x && sx <= pl.x + pl.w && sy >= pl.y && sy <= pl.y + pl.h) {
        return this.lastActions[i] ?? null;
      }
    }
    return null;
  }

  isVisible(): boolean {
    return this.visible;
  }

  setVisible(v: boolean): void {
    this.visible = v;
    this.container?.setVisible(v);
    if (!v && this.joyPointerId !== -1) {
      this.joyPointerId = -1;
      this.p.vinput.setJoystick(0, 0, false);
    }
  }

  /** Vẽ lại toàn bộ overlay theo layout hiện tại + context game. Gọi mỗi frame. */
  update(): void {
    const c = this.container;
    if (!c) return;
    const ctx = this.p.getContext();
    this.lastCtx = ctx;
    // Quyết định hiện/ẩn dùng ĐÚNG 1 công thức với touchControlsOn của
    // MapScene (shouldShowTouchControls + khả năng cảm ứng thật) — 2 nơi
    // không được tự tính khác nhau nữa (lỗi cũ: overlay hard-code true).
    const show = shouldShowTouchControls(this.p.settings(), this.p.hasTouch())
      && !ctx.paused && !ctx.gameOver && !ctx.sleeping;
    if (show !== this.visible) this.setVisible(show);
    if (!show) return;

    const scale = this.scene.scale;
    const W = scale.width;
    const H = scale.height;
    const settings = this.p.settings();
    const actions = contextButtons(ctx);
    this.lastActions = actions;
    const L = touchLayout(W, H, settings.size, settings.leftHanded, ctx.driving, actions.length);
    this.lastLayout = L;
    const ws = this.p.worldScale();
    const toW = this.p.toWorld;
    const pos = (sx: number, sy: number) => toW(sx, sy);

    // Hit rects (tọa độ màn hình) để MapScene chặn drag/đánh.
    this.hits = [
      { kind: 'circle', x: L.joystick.x, y: L.joystick.y, r: L.joystick.r },
      { kind: 'circle', x: L.run.x, y: L.run.y, r: L.run.r },
      { kind: 'circle', x: L.attack.x, y: L.attack.y, r: L.attack.r },
      { kind: 'circle', x: L.interact.x, y: L.interact.y, r: L.interact.r },
    ];
    if (L.headlights) this.hits.push({ kind: 'circle', x: L.headlights.x, y: L.headlights.y, r: L.headlights.r });
    if (L.refuel) this.hits.push({ kind: 'circle', x: L.refuel.x, y: L.refuel.y, r: L.refuel.r });
    for (const b of [...L.quickRow, ...L.panelRow]) {
      this.hits.push({ kind: 'circle', x: b.x, y: b.y, r: b.r });
    }
    for (const pl of L.contextPills) {
      this.hits.push({ kind: 'rect', x: pl.x, y: pl.y, w: pl.w, h: pl.h });
    }

    const setCircle = (o: Phaser.GameObjects.Arc | null, p: CirclePos, fill: number) => {
      if (!o) return;
      const w = pos(p.x, p.y);
      o.setPosition(w.x, w.y);
      o.setRadius(p.r * ws);
      o.setFillStyle(fill, o.fillAlpha);
    };
    const setText = (t: Phaser.GameObjects.Text | null, sx: number, sy: number, fontPx: number, str: string) => {
      if (!t) return;
      const w = pos(sx, sy);
      t.setPosition(w.x, w.y);
      t.setFontSize(Math.max(10, Math.round(fontPx * ws)));
      if (t.text !== str) t.setText(str);
    };

    // Joystick: đế cố định, núm theo vector analog.
    setCircle(this.joyBase, L.joystick, 0x1a1f1a);
    if (this.joyKnob) {
      const v = this.p.vinput.joystickVector();
      const kx = L.joystick.x + v.x * L.joystick.r * 0.55;
      const ky = L.joystick.y + v.y * L.joystick.r * 0.55;
      const w = pos(kx, ky);
      this.joyKnob.setPosition(w.x, w.y);
      this.joyKnob.setRadius(22 * (L.joystick.r / 52) * ws);
    }
    // Nút CHẠY: sáng lên khi toggle đang bật.
    setCircle(this.runBtn, L.run, this.p.vinput.runToggle ? 0x4a6a2a : 0x2a332a);
    setText(this.runLabel, L.run.x, L.run.y,
      fitFontSize('CHẠY', 13 * (L.run.r / 26), 2 * L.run.r - 6), 'CHẠY');
    // Cụm phải: lái xe đổi nhãn/đổi nút nhỏ. Nhãn TƯƠNG TÁC tự nhỏ chữ
    // cho vừa vòng tròn (xem fitFontSize) thay vì tràn ra ngoài.
    const atkStr = ctx.driving ? 'Xuống xe' : 'ĐÁNH';
    setCircle(this.atkBtn, L.attack, ctx.driving ? 0x2a332a : 0x5a1f1f);
    setText(this.atkLabel, L.attack.x, L.attack.y,
      fitFontSize(atkStr, 15 * (L.attack.r / 38), 2 * L.attack.r - 6), atkStr);
    const intStr = ctx.driving ? 'Còi' : shortInteractLabel(ctx.interactKind, ctx.interactLabel);
    setCircle(this.intBtn, L.interact, ctx.driving ? 0x5a4a1f : 0x1f3a5a);
    setText(this.intLabel, L.interact.x, L.interact.y,
      fitFontSize(intStr, 12 * (L.interact.r / 34), 2 * L.interact.r - 6), intStr);
    // Nút nhỏ khi lái: đèn pha + đổ xăng (ẩn khi đi bộ).
    const showDrive = ctx.driving && L.headlights && L.refuel;
    this.lightBtn?.setVisible(!!showDrive);
    this.lightLabel?.setVisible(!!showDrive);
    this.fuelBtn?.setVisible(!!showDrive);
    this.fuelLabel?.setVisible(!!showDrive);
    if (showDrive && L.headlights && L.refuel) {
      setCircle(this.lightBtn, L.headlights, 0x2a332a);
      setText(this.lightLabel, L.headlights.x, L.headlights.y,
        fitFontSize('Đèn', 12, 2 * L.headlights.r - 6), 'Đèn');
      setCircle(this.fuelBtn, L.refuel, 0x2a332a);
      setText(this.fuelLabel, L.refuel.x, L.refuel.y,
        fitFontSize('Đổ xăng', 11, 2 * L.refuel.r - 6), 'Đổ xăng');
    }

    // Hàng nút nhanh + panel: gán action theo layout rồi đặt vị trí.
    // Cỡ chữ lấy từ layout (rowFontPx — đã tính theo nhãn dài nhất).
    const rows = [...L.quickRow, ...L.panelRow];
    for (let i = 0; i < this.rowBtns.length; i++) {
      const b = this.rowBtns[i];
      const def = rows[i];
      if (!def) {
        b.bg.setVisible(false);
        b.label.setVisible(false);
        continue;
      }
      b.bg.setVisible(true);
      b.label.setVisible(true);
      b.action = def.action;
      const w = pos(def.x, def.y);
      b.bg.setPosition(w.x, w.y);
      b.bg.setRadius(def.r * ws);
      b.label.setPosition(w.x, w.y);
      b.label.setFontSize(Math.max(10, Math.round(L.rowFontPx * ws)));
      const label = TOUCH_ACTION_LABEL[def.action];
      if (b.label.text !== label) b.label.setText(label);
      // Lén: sáng lên khi đang lén.
      if (def.action === 'sneak') b.bg.setFillStyle(ctx.sneaking ? 0x4a6a2a : 0x2a332a, 0.6);
    }

    // Pills ngữ cảnh.
    for (let i = 0; i < MAX_CONTEXT_PILLS; i++) {
      const bg = this.pillBgs[i];
      const label = this.pillLabels[i];
      const def = L.contextPills[i];
      const action = actions[i];
      if (!def || !action) {
        bg.setVisible(false);
        label.setVisible(false);
        continue;
      }
      bg.setVisible(true);
      label.setVisible(true);
      const w = pos(def.x, def.y);
      bg.setPosition(w.x, w.y);
      bg.setSize(def.w * ws, def.h * ws);
      label.setPosition(w.x, w.y);
      const text = TOUCH_ACTION_LABEL[action];
      // Nhãn pill tự nhỏ chữ cho vừa khung (khung hẹp nhất ở cỡ S).
      label.setFontSize(Math.max(10, Math.round(fitFontSize(text, 13 * (def.h / 38), def.w - 10) * ws)));
      if (label.text !== text) label.setText(text);
      // Tap pill được MapScene xử lý qua hitPillAction() (xem create()).
    }

    // Gợi ý xoay máy (portrait).
    if (this.rotateText) {
      const showHint = !!L.rotateHint;
      this.rotateText.setVisible(showHint);
      if (showHint && L.rotateHint) {
        const w = pos(L.rotateHint.x, L.rotateHint.y);
        this.rotateText.setPosition(w.x, w.y);
        this.rotateText.setFontSize(Math.max(10, Math.round(14 * ws)));
      }
    }
  }
}
