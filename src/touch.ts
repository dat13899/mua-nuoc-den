// touch.ts — điều khiển cảm ứng cho mobile.
// Kiến trúc: bàn phím + cảm ứng cùng ghi vào một VirtualInput duy nhất;
// MapScene chỉ đọc VirtualInput (qua keyDown/keyJustDown/moveVector) nên
// không có 2 đường logic riêng. Mọi hàm pure (layout, context, joystick,
// pinch) đều export để scripts/check_mobile.mjs kiểm chứng được mà không
// cần Phaser runtime (file này chỉ `import type Phaser`).
import type Phaser from 'phaser';
import { UI_FONT, STATS_PANEL_W, estimateTextWidth } from './ui';
import { edgeMargin, ZERO_INSETS, type SafeInsets } from './safearea';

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

/**
 * Whether the touch overlay is shown for this game context (pure, so the
 * eye-fix3 check can assert it). The overlay hides when a panel is open —
 * the panel is the top layer (depth 1500/200) and the touch buttons would
 * otherwise sit on top of it (portrait: the panel row covered the last
 * two skill rows). Every panel has its own "Đóng" button, so hiding the
 * overlay never traps the player; it also releases held keys (setVisible)
 * and the scene routes taps to the panel instead of the overlay.
 *
 * fix-touch-portrait: portrait NO LONGER hides the overlay — portrait is
 * playable now (stacked layout in touchLayout + floating joystick), the
 * full-screen rotate prompt is replaced by a small dismissible hint
 * banner (RotateOverlay hint mode). ctx.portrait is kept in the context
 * for callers that still need it, but it no longer gates visibility.
 */
export function overlayVisible(
  settings: TouchSettings, hasTouch: boolean, ctx: TouchContext,
): boolean {
  return shouldShowTouchControls(settings, hasTouch)
    && !ctx.paused && !ctx.gameOver && !ctx.sleeping && !ctx.panelOpen;
}

// ---------------------------------------------------------------------------
// VirtualInput — trạng thái input chung (bàn phím + cảm ứng cùng ghi vào)
// ---------------------------------------------------------------------------

/** Thời gian một lần nhấn cạnh (edge press) còn hiệu lực nếu chưa ai đọc. */
export const EDGE_PRESS_TTL_MS = 500;
/** Vùng chết joystick (độ lệch < 0,15 coi như không đẩy). */
export const JOYSTICK_DEAD_ZONE = 0.15;
/** Dung sai bám joystick: chạm trong vòng base + 8px vẫn bắt joystick
 *  (ngón hay đáp lệch vành ngoài vòng đế). 8px là mức lớn nhất còn an
 *  toàn: ở cỡ M, vòng bắt joystick (r+8) cách nút CHẠY 2px (tâm cách
 *  106px, 72 + 32 = 104); S/L cũng còn dư 2px. Vòng VẼ không đổi — chỉ
 *  vùng bấm rộng hơn. */
export const JOYSTICK_GRAB_EXTRA = 8;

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
// Joystick nổi (fix-touch-portrait) — đế xuất hiện tại điểm ngón chạm,
// thả ngón thì đế biến mất. Pure (không Phaser) để check Node kiểm
// chứng được.
// ---------------------------------------------------------------------------

/** Vùng joystick: NỬA TRÁI màn hình (tay phải; tay trái thì mirror sang
 *  nửa phải), TRỪ vùng cấm HUD/stats trên cùng (tap lên bảng thông tin
 *  không phải là bấm joystick — nó rơi xuống drag camera như cũ). Nửa
 *  còn lại của màn hình vẫn là drag-pan camera. Nút/nút pill được hit
 *  test TRƯỚC (TouchOverlay.handlePointerDown gọi hitAction trước),
 *  nên tap lên nút trong nửa joystick vẫn bấm nút, không bắt joystick. */
export function joystickZoneContains(
  x: number, y: number, W: number, H: number, leftHanded: boolean,
): boolean {
  void H;
  const inHalf = leftHanded ? x >= W / 2 : x < W / 2;
  if (!inHalf) return false;
  for (const z of touchExclusionZones(W)) {
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return false;
  }
  return true;
}

export interface FloatingJoystickState {
  active: boolean;
  pointerId: number;
  baseX: number;
  baseY: number;
  /** Bán kính đế (px màn hình) — lấy từ layout (L.joystick.r). */
  radius: number;
}

/** Máy trạng thái joystick nổi: ngón ĐẦU TIÊN chạm vùng joystick thì
 *  bắt (đế xuất hiện tại điểm chạm); ngón thứ 2 cùng chạm vùng đó thì
 *  KHÔNG bắt (nó rơi xuống MapScene làm drag/pinch như thường — pinch
 *  zoom vẫn hoạt động trong lúc giữ joystick). Vector di chuyển dùng
 *  đúng joystickVector (dead zone 0,15 + tuyến tính theo độ nghiêng),
 *  chỉ khác là gốc vector là điểm chạm thay vì tâm đế cố định. */
export class FloatingJoystick {
  private st: FloatingJoystickState = {
    active: false, pointerId: -1, baseX: 0, baseY: 0, radius: 0,
  };

  get state(): FloatingJoystickState {
    return { ...this.st };
  }

  /** Thử bắt 1 pointerdown làm joystick. Trả true nếu bắt được (đế
   *  xuất hiện tại x,y); false nếu đã có joystick khác đang giữ hoặc
   *  điểm chạm ngoài vùng joystick. */
  tryStart(
    id: number, x: number, y: number, W: number, H: number,
    leftHanded: boolean, radius: number,
  ): boolean {
    if (this.st.active) return false;
    if (!joystickZoneContains(x, y, W, H, leftHanded)) return false;
    this.st = { active: true, pointerId: id, baseX: x, baseY: y, radius };
    return true;
  }

  /** Bắt joystick TẠI điểm chạm mà KHÔNG kiểm tra vùng (dùng khi tap đã
   *  trúng vòng joystick "nhà" qua hitAction — vòng đó nằm trong vùng
   *  joystick theo layout nên không cần kiểm lại; hollow overlay trong
   *  check cũ không set lastW/lastH nên kiểm vùng sẽ sai). Trả false
   *  nếu đã có joystick khác đang giữ. */
  startAt(id: number, x: number, y: number, radius: number): boolean {
    if (this.st.active) return false;
    this.st = { active: true, pointerId: id, baseX: x, baseY: y, radius };
    return true;
  }

  /** Cập nhật vector từ vị trí con trỏ (chỉ con trỏ đang giữ joystick).
   *  Trả null nếu không phải con trỏ đó / joystick không hoạt động. */
  move(id: number, x: number, y: number): { x: number; y: number } | null {
    if (!this.st.active || id !== this.st.pointerId || this.st.radius <= 0) return null;
    return joystickVector((x - this.st.baseX) / this.st.radius, (y - this.st.baseY) / this.st.radius);
  }

  /** Nhả joystick (pointerup/cancel/xoay máy/overlay ẩn). Trả true nếu
   *  đúng là con trỏ đang giữ joystick (đế biến mất). */
  end(id: number): boolean {
    if (!this.st.active || id !== this.st.pointerId) return false;
    this.st = { active: false, pointerId: -1, baseX: 0, baseY: 0, radius: 0 };
    return true;
  }

  /** Bỏ joystick đang giữ bất kể id (xoay máy / overlay ẩn). */
  reset(): void {
    this.st = { active: false, pointerId: -1, baseX: 0, baseY: 0, radius: 0 };
  }
}

// ---------------------------------------------------------------------------
// Bảng map nút cảm ứng -> phím PC (đọc từ MapScene.ts, xem check_mobile.mjs)
// ---------------------------------------------------------------------------

export type TouchActionId =
  | 'attack' | 'shove' | 'interact' | 'run'
  | 'eat' | 'drink' | 'weapon' | 'sneak'
  | 'inventory' | 'health' | 'skills' | 'craft' | 'pause'
  | 'barricade' | 'unbarricade' | 'digPlot' | 'digWorms' | 'dismantle'
  | 'barricadeMetal' | 'unbarricadeMetal' // GĐ14: weld / cut steel plates
  | 'trunk' | 'repair' | 'hotwire' | 'siphon'
  | 'headlights' | 'horn' | 'exitCar' | 'refuel'
  | 'place' | 'cancelPlace'
  | 'reload' | 'clearJam' // GĐ11: gun reload / jam-clear (both = R)
  // fix-interact-loot (A4): tương tác gần thứ 2 / thứ 3 (pill) — KHÔNG
  // có phím PC riêng (không vào TOUCH_ACTION_KEY: check_mobile bắt
  // đúng 32 map phím); scene xử lý qua onAction của overlay.
  | 'interact2' | 'interact3'
  // fix-floatprompt2: pill Tập / Ngủ — cũng KHÔNG có phím PC riêng
  // (không vào TOUCH_ACTION_KEY — giữ đúng 32 map phím theo
  // check_firearms / check_interactloot); scene xử lý qua onAction
  // (handleTouchAction -> tryExercise / trySleep).
  | 'exercise' | 'sleepFloor';

/** Phím PC tương ứng của mỗi nút cảm ứng (code trong this.keys của MapScene).
 *  controls-rework: theo bảng phím mới chuẩn Zomboid (xem src/controls.ts) —
 *  sneak M -> C, skills K -> L, craft C -> B, barricade B -> Z, hotwire L -> M. */
/** Action cảm ứng có phím PC tương ứng — interact2/interact3 KHÔNG có
 *  (fix-interact-loot A4: không phím riêng, scene xử lý qua onAction;
 *  check_mobile bắt map này đúng 32 phím); exercise/sleepFloor cũng
 *  vậy (fix-floatprompt2: pill Tập/Ngủ đi qua onAction). */
export type KeyMappedTouchAction = Exclude<TouchActionId, 'interact2' | 'interact3' | 'exercise' | 'sleepFloor'>;
export const TOUCH_ACTION_KEY: Record<KeyMappedTouchAction, string> = {
  attack: 'J',
  // fix-shove: nút Xô cảm ứng đi qua phím ảo Space — đúng phím mà
  // MapScene đã đọc (keyJustDown('SPACE') -> shove()), không sửa scene.
  shove: 'SPACE',
  interact: 'E',
  run: 'SHIFT',
  eat: 'ONE',
  drink: 'TWO',
  weapon: 'Q',
  sneak: 'C',
  inventory: 'I',
  health: 'H',
  skills: 'L',
  craft: 'B',
  pause: 'ESC',
  barricade: 'Z',
  unbarricade: 'N',
  // GĐ14: O welds a steel plate on (N cuts the outermost layer off —
  // steel first when there is any, wood otherwise: the scene decides,
  // like R decides repair / reload / clearJam).
  barricadeMetal: 'O',
  unbarricadeMetal: 'N',
  digPlot: 'G',
  digWorms: 'V',
  dismantle: 'F',
  trunk: 'T',
  repair: 'R',
  hotwire: 'M',
  siphon: 'F',
  headlights: 'L',
  horn: 'Q',
  exitCar: 'E',
  refuel: 'F',
  place: 'ENTER',
  cancelPlace: 'ESC',
  // GĐ11: both gun actions are the R key — the scene decides by gun
  // state (jammed -> clear the jam, else reload); the pill shows the
  // one that applies (see contextButtons).
  reload: 'R',
  clearJam: 'R',
};

/** Nhãn ngắn hiện trên nút (tiếng Việt, tối đa ~8 ký tự để vừa nút tròn).
 *  Nhãn mặc định của TƯƠNG TÁC là 'Tương tác' (chữ thường) thay vì
 *  'TƯƠNG TÁC' viết hoa — viết hoa rộng hơn ~15% nên tràn khỏi vòng tròn
 *  (74px trong vòng 64px, chữ T đầu bị cắt nửa). */
export const TOUCH_ACTION_LABEL: Record<TouchActionId, string> = {
  attack: 'ĐÁNH',
  shove: 'Xô', // fix-shove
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
  barricadeMetal: 'Hàn cửa', // GĐ14
  unbarricadeMetal: 'Gỡ thép', // GĐ14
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
  reload: 'Nạp đạn',
  clearJam: 'Thông nòng',
  // fix-interact-loot (A4): nhãn tĩnh chỉ là fallback — pill thật lấy
  // nhãn động từ ctx.interactOptions (xem update()); 'Tương tác' đã có
  // trong TOUCH_CONTROL_ROWS nên check_controls §7 vẫn pass.
  interact2: 'Tương tác',
  interact3: 'Tương tác',
  // fix-floatprompt2: pill Tập / Ngủ (nhãn ngắn như các pill khác;
  // 'Tập'/'Ngủ' có trong TOUCH_CONTROL_ROWS — xem src/controls.ts —
  // để check_controls §7 pass).
  exercise: 'Tập',
  sleepFloor: 'Ngủ',
};

/** Nút nào giữ (held, vd ĐÁNH giữ để chém liên tục) và nút nào chỉ nhấn cạnh. */
export const TOUCH_ACTION_HELD: Record<TouchActionId, boolean> = {
  attack: true,
  // fix-shove: Xô là nhấn cạnh (1 lần xô mỗi lần bấm — MapScene đọc
  // keyJustDown('SPACE')); giữ nút không xô liên tục.
  shove: false,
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
  barricadeMetal: false, // GĐ14
  unbarricadeMetal: false, // GĐ14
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
  reload: false,
  clearJam: false,
  interact2: false,
  interact3: false,
  // fix-floatprompt2: Tập/Ngủ là nhấn cạnh (1 lần bấm = 1 lần mở
  // panel tập / ngủ — như phím 3 / E; giữ nút không lặp lại).
  exercise: false,
  sleepFloor: false,
};

// ---------------------------------------------------------------------------
// Nút ngữ cảnh — chỉ hiện khi đúng điều kiện trong game
// ---------------------------------------------------------------------------

/** Trạng thái game mà overlay cần để quyết định nút nào hiện. */
export interface TouchContext {
  driving: boolean;
  paused: boolean;
  gameOver: boolean;
  /** Màn hình đang dọc (H > W) — fix-touch-portrait: màn dọc chơi được
   *  (overlay hiện, layout xếp chồng); trường này còn lại để caller
   *  nào cần thì dùng, KHÔNG còn chặn overlay nữa. */
  portrait: boolean;
  sleeping: boolean;
  /** Có panel nào (túi/sức khỏe/kỹ năng/chế tạo/nấu/luống...) đang mở không. */
  panelOpen: boolean;
  /** Đang ở chế độ đặt đồ xây (placing != null). */
  placing: boolean;
  sneaking: boolean;
  /** Loại + nhãn đầy đủ của prompt tương tác gần nhất (nearestInteract). */
  interactKind: string | null;
  interactLabel: string | null;
  /** FLOAT PROMPT: các tương tác khả thi gần đó, đã xếp theo khoảng
   *  cách (cùng danh sách menu chuột phải trên PC, tối đa 3) — giữ lại
   *  cho check / tương thích, nhưng KHÔNG còn sinh pill nữa: nhãn nổi
   *  cạnh vật đọc thẳng nearInteracts trong MapScene. Thiếu (code cũ /
   *  ctx tổng hợp trong check) = chỉ 1 mục. */
  interactOptions?: { kind: string; label: string }[];
  /** Số ván đang chắn cửa gần nhất; null nếu không gần cửa nào. */
  doorPlanks: number | null;
  /** GĐ14: số tấm thép đang chắn cửa gần nhất; null nếu không gần cửa nào. */
  doorMetal: number | null;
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
  /** GĐ11: súng đang cầm cần nạp đạn (băng chưa đầy + còn đạn trong
   * túi) — pill "Nạp đạn" hiện khi đúng. */
  canReload: boolean;
  /** GĐ11: súng đang cầm bị kẹt — pill "Thông nòng" hiện thay cho
   * "Nạp đạn" (kẹt thì nạp cũng vô ích). */
  gunJammed: boolean;
  /** fix-floatprompt2: có thể tập lúc này không — đúng gate của
   *  tryExercise (canExercise qua hết: không lái/đạp xe, không trong
   *  nước, không zombie đuổi trong 20m, không thương nặng, mệt ≥ 20).
   *  Scene tính sẵn; touch.ts chỉ đọc, không tự đoán gate. */
  canExercise: boolean;
  /** fix-floatprompt2: có thể ngủ sàn lúc này không — mệt (canSleep,
   *  mệt ≤ 50) + không có giường gần (nhãn nổi giường lo) + không
   *  trong nước / lái xe / đạp xe (cùng gate với interact sleepFloor
   *  trong updateInteract). Scene tính sẵn. */
  canSleepFloor: boolean;
  /** fix-floatprompt2: đang chạy 1 timed action — 2 pill Tập/Ngủ ẩn
   *  (tryExercise / trySleep đều chặn lúc đang bận; các pill khác
   *  giữ nguyên hành vi cũ). */
  timed: boolean;
}

/** Tối đa 4 ván chắn 1 cửa (BARRICADE.maxPlanks trong crafting.ts). */
export const MAX_PLANKS_PER_DOOR = 4;
/** GĐ14: tối đa 2 tấm thép chắn 1 cửa (BARRICADE.maxMetalPlates). */
export const MAX_METAL_PLATES_PER_DOOR = 2;

/** Nút ngữ cảnh hiện theo điều kiện — thứ tự: cửa, xe, mặt đất. */
export function contextButtons(ctx: TouchContext): TouchActionId[] {
  if (ctx.driving || ctx.paused || ctx.gameOver || ctx.sleeping || ctx.panelOpen) return [];
  if (ctx.placing) return ['place', 'cancelPlace'];
  const out: TouchActionId[] = [];
  // FLOAT PROMPT: pill interact2/interact3 ĐÃ BỎ — món gần thứ 2–3 giờ
  // hiện bằng nhãn nổi nhỏ ngay cạnh vật (xem src/floatprompt.ts), không
  // còn pill cố định dưới màn hình nữa. Nút TƯƠNG TÁC tròn cũng đã bỏ
  // (chỉ còn là nút 'Còi' khi lái xe — xem TouchOverlay.update).
  // GĐ11: reload / jam-clear first — when your gun is empty or jammed
  // in a fight, it is the most urgent action; a jammed gun shows
  // "Thông nòng" instead of "Nạp đạn" (reloading a jammed gun is useless).
  if (ctx.gunJammed) out.push('clearJam');
  else if (ctx.canReload) out.push('reload');
  if (ctx.doorPlanks !== null && ctx.doorPlanks < MAX_PLANKS_PER_DOOR) out.push('barricade');
  // GĐ14: steel is the outermost layer — N cuts it off first, so the
  // 'Gỡ ván' pill only shows when there is no steel on the door.
  if (ctx.doorMetal !== null && ctx.doorMetal < MAX_METAL_PLATES_PER_DOOR) out.push('barricadeMetal');
  if (ctx.doorMetal !== null && ctx.doorMetal > 0) out.push('unbarricadeMetal');
  else if (ctx.doorPlanks !== null && ctx.doorPlanks > 0) out.push('unbarricade');
  // fix-floatprompt2: pill Tập/Ngủ — exercise + sleepFloor mất nhãn
  // nổi (không có vật để neo), nên quay lại bằng pill ngữ cảnh: đây
  // là đường bấm DUY NHẤT còn lại của 2 hành động này trên cảm ứng
  // (PC vẫn có E / menu chuột phải / phím 3 cho tập). Đặt sau nhóm
  // cửa, trước nhóm xe/mặt đất để còn nằm trong cap 8 pill khi
  // nhiều thứ cùng hiện. Ẩn khi đang chạy timed action (cả 2 handler
  // đều chặn lúc đang bận — xem handleTouchAction trong MapScene).
  if (!ctx.timed) {
    if (ctx.canExercise) out.push('exercise');
    if (ctx.canSleepFloor) out.push('sleepFloor');
  }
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
    // fix-interact-loot (A4): các loại còn lại — pill interact2/3 và
    // nút TƯƠNG TÁC dùng chung hàm này; nhãn dài nhất 'Nói chuyện'
    // vẫn vừa vòng tròn (fitFontSize tự nhỏ chữ, xem check_mobile).
    case 'corpse': return 'Lục xác';
    case 'burnCorpse': return 'Đốt xác';
    case 'campfire': return 'Lửa trại';
    case 'trap': return 'Bẫy';
    case 'butcher': case 'butcherDeer': case 'butcherFawn': return 'Xẻ thịt';
    case 'window': return 'Cửa sổ';
    case 'stairs': return 'Cầu thang';
    case 'rope': return 'Dây vải';
    case 'bike': return 'Lên xe';
    case 'npc': return 'Nói';
    case 'wash': return 'Rửa máu';
    case 'leaves': return 'Nhặt lá';
    case 'composter': return 'Ủ phân';
    case 'sleepFloor': return 'Ngủ';
    case 'exercise': return 'Tập';
    case 'radio_station': return 'Đài';
    case 'zone_portal': return 'Cổng';
    case 'coop_heal': return 'Chữa';
    case 'wartime_bunker': return 'Hầm';
    case 'removeWindow': return 'Tháo kính';
    case 'installWindow': return 'Lắp kính';
    case 'repairCar': return 'Sửa xe';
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
  /** Nút Xô (Space ảo) — null khi đang lái (shove() tự return khi
   *  driving) hoặc khi không còn chỗ vừa cho nút >=56px (màn thấp cỡ
   *  L: vùng cấm HUD đáy 210 vs đỉnh CHẠY chỉ cách nhau ~56px). Quy
   *  tắc GĐ49: nút không vừa thì ẩn thay vì chồng nút khác. */
  shove: CirclePos | null;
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

export const QUICK_ACTIONS: TouchActionId[] = ['eat', 'drink', 'weapon', 'sneak'];
export const PANEL_ACTIONS: TouchActionId[] = ['inventory', 'health', 'skills', 'craft', 'pause'];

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
  // S mới (0,88) vẫn to hơn S cũ (0,85) vì bán kính gốc đã tăng hẳn:
  // nút nhỏ nhất đường kính 56px ở S (chuẩn ngón cái), 64px ở M,
  // 74px ở L. Mặc định M mới to hơn L cũ ở mọi nút (joy 64 > 59,8;
  // ĐÁNH 48 > 43,7; nút hàng 32 > 23) — user phàn nàn "nút nhỏ" là
  // vì ngay cả L cũ, nút hàng cũng chỉ ~46px đường kính.
  return size === 'S' ? 0.88 : size === 'L' ? 1.15 : 1;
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

// ---------------------------------------------------------------------------
// Tầm với ngón cái + vùng cấm (HUD/stats) — layout và check dùng chung.
// ---------------------------------------------------------------------------
/** Đế ngón cái (nơi ngón gắn vào bàn tay) nằm cách góc dưới ~100px vào
 *  trong và ~24px lên trên khi cầm máy ngang 2 tay. Tầm với thoải mái
 *  ~360px từ đế ngón (ngón cái dài ~65mm — nút giữa hàng panel ở màn
 *  844px cách đế ngón xa nhất ~345px nên ngân sách 360px vừa đủ);
 *  màn dọc hẹp nên ngón đi dọc mép được xa hơn (~520px, ~62% chiều
 *  cao màn). Mọi nút tròn phải nằm trong tầm với của ÍT NHẤT MỘT
 *  đế ngón. Ngân sách này chỉ áp cho màn điện thoại — màn desktop
 *  rộng (1396/1920px) thì tâm màn hình vốn đã xa cả 2 góc >360px,
 *  ở đó touch không phải input chính (có bàn phím) nên không assert. */
export const THUMB_BASE_INSET_X = 100;
export const THUMB_BASE_INSET_Y = 24;
export const THUMB_REACH_LANDSCAPE = 360;
export const THUMB_REACH_PORTRAIT = 520;
export function thumbReachFor(portrait: boolean): number {
  return portrait ? THUMB_REACH_PORTRAIT : THUMB_REACH_LANDSCAPE;
}
/** Khoảng cách (px màn hình) từ tâm nút tới đế ngón gần nhất. */
export function thumbReachDistance(x: number, y: number, W: number, H: number): number {
  const ly = H - THUMB_BASE_INSET_Y;
  return Math.min(
    Math.hypot(x - THUMB_BASE_INSET_X, y - ly),
    Math.hypot(x - (W - THUMB_BASE_INSET_X), y - ly),
  );
}

/** Mép dưới của 2 bảng thông tin trên cùng (HUD trái + stats phải).
 *  HUD: y 10, tối đa ~10 dòng 15px ≈ 190px; stats: y 10, cao 196px.
 *  Nút cảm ứng không được đè lên 2 vùng này (lấy max = 210 để an toàn). */
export const TOP_PANELS_BOTTOM = 210;
/** Vùng cấm (HUD trái + stats phải) cho 1 màn hình rộng W. */
export function touchExclusionZones(W: number): { x: number; y: number; w: number; h: number }[] {
  return [
    { x: 10, y: 10, w: 360, h: TOP_PANELS_BOTTOM - 10 }, // HUD trái
    { x: W - 10 - STATS_PANEL_W, y: 10, w: STATS_PANEL_W, h: touchStatsPanelHeight() }, // stats phải
  ];
}

// ---------------------------------------------------------------------------
// Vùng bấm (hit area) của nút tròn — bug nút II (xem TouchOverlay).
// ---------------------------------------------------------------------------
/** LỊCH SỬ BUG NÚT II (đọc trước khi đụng vào hit test):
 *  - Gốc: Phaser tạo hit area lúc setInteractive() từ kích thước LÚC TẠO
 *    (Rectangle 0,0,2*R0,2*R0) rồi không cập nhật, trong khi overlay gọi
 *    setRadius() mỗi frame để nút to theo layout/zoom — nút nhìn to
 *    (hàng nút tạo r=20, nhìn r=32px màn hình ở M) nhưng chỉ bấm được
 *    trong hình vuông ±15px quanh tâm.
 *  - touch-usability sửa bằng hit area HÌNH TRÒN tường minh
 *    ({x:R0,y:R0,radius:R0} + circleHitAreaCallback) và đồng bộ
 *    ha.radius = def.r*ws mỗi frame. Trên giấy + mô phỏng thuần đều ĐÚNG.
 *  - NHƯNG browser kiểm live 19:50–20:00 vẫn thấy nút II chỉ bấm được
 *    ở tâm (tap cách tâm 17/26/37px đều trượt; vùng chạm hiệu dụng
 *    ~7–17px ≈ bán kính lúc tạo 20 local × zoom 0,75). Parent chạy
 *    ĐÚNG ĐƯỜNG INPUT THẬT của Phaser 3.90 trong Node (real
 *    InputManager.hitTest + BaseCamera.getWorldPoint + Transform +
 *    CreateInteractiveObject) và chứng minh: với ha.radius=20 thì đúng
 *    y hệt browser (tâm HIT, 17/26/37px MISS); với ha.radius=42,67
 *    (đã đồng bộ) thì tap 90% bán kính HIT; đổi radius trên CÙNG object
 *    có hiệu lực ngay. Tức đường Phaser + việc đổi radius VỀ LÝ THUYẾT
 *    đều đúng, nhưng trong build live việc đồng bộ KHÔNG có tác dụng —
 *    nguyên nhân runtime không quan sát được (không chạy được Chrome
 *    headless trên VM để debug live).
 *  - KẾT LUẬN (eye-fix2): KHÔNG TIN đường hitArea của Phaser nữa. Nút/
 *    joystick KHÔNG dùng setInteractive; mọi tap được giải quyết bằng
 *    HIT TEST THỦ CÔNG theo tọa độ màn hình (TouchOverlay.handlePointerDown
 *    + `hits` — đúng tọa độ user thấy, bán kính hiện tại từ layout).
 *    3 hàm thuần dưới đây GIỮ LẠI chỉ để check Node tái hiện bug cũ
 *    bằng đường Phaser thật (xem check_eyefix2.mjs) — game không dùng
 *    chúng nữa. Điểm local = offset màn hình / zoom; điểm test =
 *    local + (R0,R0). */
export function circleHitContains(
  _creationRadius: number, currentRadius: number,
  dxScreen: number, dyScreen: number, zoom: number,
): boolean {
  const lx = dxScreen / zoom;
  const ly = dyScreen / zoom;
  return lx * lx + ly * ly <= currentRadius * currentRadius;
}
/** Hit test của hình chữ nhật CŨ (stale) — dùng để chứng minh bug:
 *  Rectangle(0,0,2*R0,2*R0), điểm test = local + (R0,R0). */
export function staleRectHitContains(
  creationRadius: number, dxScreen: number, dyScreen: number, zoom: number,
): boolean {
  const tx = dxScreen / zoom + creationRadius;
  const ty = dyScreen / zoom + creationRadius;
  return tx >= 0 && tx <= 2 * creationRadius && ty >= 0 && ty <= 2 * creationRadius;
}

/** Callback hit area hình tròn cho nút Arc — CHỈ dùng trong check Node
 *  (tái hiện đường Phaser thật, xem check_eyefix2.mjs); game KHÔNG dùng
 *  setInteractive cho nút cảm ứng nữa (hit test thủ công, xem
 *  TouchOverlay.handlePointerDown). Điểm (x, y) Phaser truyền vào đã là
 *  local + displayOrigin, nên trừ tâm ra là offset khỏi tâm nút. */
export function circleHitAreaCallback(
  hitArea: { x: number; y: number; radius: number },
  x: number, y: number,
): boolean {
  const dx = x - hitArea.x;
  const dy = y - hitArea.y;
  return dx * dx + dy * dy <= hitArea.radius * hitArea.radius;
}

/** Tính layout nút cảm ứng cho 1 khung hình. Toàn bộ tọa độ là px màn hình
 *  (gốc trên-trái); overlay sẽ đổi sang tọa độ world qua camera transform.
 *
 *  THIẾT KẾ MỚI (touch-usability, sau khi user chơi trên điện thoại thật
 *  và chê "nút nhỏ, khó với"): bỏ hẳn cụm 9 nút ở ĐÁY-GIỮA (ngoài tầm
 *  với cả 2 ngón cái) — chia nút ra 2 cụm ngón cái 2 bên:
 *  - Ngón trái: joystick góc dưới-trái + CHẠY cạnh nó + XÔ trên
 *    CHẠY (landscape; portrait thì XÔ ở trái TƯƠNG TÁC — cụm phải).
 *    Xô ẩn khi lái xe và ẩn khi không vừa chỗ (màn thấp cỡ L).
 *  - Ngón phải: ĐÁNH (to nhất, góc dưới-phải) + TƯƠNG TÁC cạnh nó +
 *    4 nút nhanh (Ăn/Uống ở đáy, trái TƯƠNG TÁC; Vũ khí/Lén nối vào
 *    đuôi hàng panel, cùng hàng y).
 *  - Hàng panel (Túi/Sức khỏe/Kỹ năng/Chế tạo/II): 1 hàng ngang phía
 *    trên đáy, bên phải CHẠY, dưới HUD/stats — mỗi nút cách 1 đế ngón
 *    <= 360px (tầm với thoải mái). Nút hàng cap ở 64px đường kính
 *    (cỡ M) để hàng 7 nút vừa 1 hàng trên màn 844px — nếu to hơn thì
 *    phải gập thành lưới 3+2, mà hàng dưới của lưới lại đè nút lái.
 *    (Code vẫn giữ nhánh lưới cho màn hẹp hơn nữa, nhưng với cap này
 *    nó không kích hoạt ở các viewport đã kiểm.)
 *  - Nút lái (Đèn/Đổ xăng) + pills ngữ cảnh dùng chung khoảng trống
 *    đáy giữa CHẠY và nút nhanh trái nhất — 2 thứ không bao giờ hiện
 *    cùng lúc (contextButtons trả [] khi lái), nên không đụng nhau.
 *  Mọi tọa độ tính từ bán kính (tham số theo cỡ S/M/L) nên S/M/L đều
 *  vừa, không hard-code vị trí tuyệt đối. Tính tay phải trước rồi
 *  mirror (x -> W - x) nếu tay trái — mọi nút đều mirror. */
export function touchLayout(
  W: number, H: number, size: TouchSize, leftHanded: boolean,
  driving: boolean, contextCount: number,
  insets: SafeInsets = ZERO_INSETS,
): TouchLayout {
  const s = sizeScale(size);
  // uiux-fix (5): lề ngoài theo safe-area của thiết bị thay cho 14px cố
  // định. mSide lấy max 2 bên để mirror tay trái vẫn an toàn (nút
  // mirror sang bên kia không lấn vào vùng cấm); mBottom lấy inset
  // dưới (home indicator / thanh cử chỉ). Không có nút nào neo mép
  // trên (HUD/stats do MapScene vẽ, không thuộc overlay này) nên
  // không cần mTop riêng — assert safe-area vẫn kiểm mép trên.
  const mSide = edgeMargin(Math.max(insets.left, insets.right));
  const mBottom = edgeMargin(insets.bottom);
  const portrait = H > W;
  const joyR = 64 * s;
  const runR = 32 * s;
  const atkR = 48 * s;
  const intR = 42 * s;
  // Nút hàng nhanh + panel: KHÔNG scale theo L (cap ở cỡ M = 32, đường
  // kính 64px). Nếu rowR = 36,8 ở L, hàng panel 7 nút dài ~563px không
  // vừa khoảng trống giữa 2 cụm trên màn 844px → phải gập thành lưới
  // 3+2, mà hàng dưới của lưới lại đè lên nút lái (Đèn/Đổ xăng) ở
  // đáy. Cap 64px vẫn to gấp rưỡi nút hàng cũ ở L (46px) và vừa 1
  // hàng trên mọi màn hình điện thoại; nút chính (joystick/ĐÁNH/
  // TƯƠNG TÁC/CHẠY/lái) vẫn to lên ở L.
  const rowR = 32 * Math.min(s, 1);
  const smallR = 32 * s; // nút lái (đèn/đổ xăng)
  // fix-shove: nút Xô cỡ nút hàng (đường kính 56/64/73,6px ở S/M/L —
  // đạt chuẩn ngón cái 56px, cùng cỡ nút lái smallR).
  const shoveR = 32 * s;
  // controls-rework: pill cao 44px ở cỡ M (nút chạm tối thiểu 44pt —
  // trước đây 40px; S = 39px, L = 51px). Vẫn vừa khoảng trống đáy ở
  // màn thấp nhất (844x390: 2 hàng pill cần 44*2+6 = 94px, còn 104px).
  const pillHBase = 44 * s;
  const pillWBase = 112 * s;
  const statsBottom = 10 + touchStatsPanelHeight();

  // Cỡ chữ hàng nút: lớn nhất để nhãn dài nhất vừa nút (2*rowR - 8).
  // Nhãn dài nhất trong 9 nút hàng là 'Sức khỏe' (~4,5em).
  const rowLabels = [...QUICK_ACTIONS, ...PANEL_ACTIONS].map((a) => TOUCH_ACTION_LABEL[a]);
  const longestRowLabel = rowLabels.reduce((a, b) =>
    (estimateTextWidth(a, 13) >= estimateTextWidth(b, 13) ? a : b));
  let rowFontPx = 13;
  while (rowFontPx > 9 && estimateTextWidth(longestRowLabel, rowFontPx) > 2 * rowR - 8) rowFontPx -= 0.5;

  // --- Tính tay phải trước (mirror ở cuối nếu tay trái). ---
  let joystick: CirclePos;
  let run: CirclePos;
  let attack: CirclePos;
  let interact: CirclePos;
  let shove: CirclePos | null = null;
  let headlights: CirclePos | null = null;
  let refuel: CirclePos | null = null;
  const quickRow: TouchLayout['quickRow'] = [];
  const panelRow: TouchLayout['panelRow'] = [];
  const contextPills: PillPos[] = [];
  let rotateHint: { x: number; y: number } | null = null;

  // fix-shove: nút Xô vừa chỗ này không — trong màn + đủ khe 4px với
  // mọi nút tròn đã đặt + ngoài vùng cấm HUD/stats (cùng luật với
  // check_mobile layoutOk). Gọi sau khi cụm chính + hàng nút đã đặt.
  const shoveFits = (x: number, y: number): boolean => {
    if (x - shoveR < -0.5 || x + shoveR > W + 0.5 || y - shoveR < -0.5 || y + shoveR > H + 0.5) return false;
    const cs: CirclePos[] = [joystick, run, attack, interact, ...quickRow, ...panelRow];
    for (const c of cs) if (Math.hypot(x - c.x, y - c.y) < shoveR + c.r + 4 - 0.5) return false;
    for (const z of touchExclusionZones(W)) {
      const nx = Math.max(z.x, Math.min(x, z.x + z.w));
      const ny = Math.max(z.y, Math.min(y, z.y + z.h));
      if (Math.hypot(x - nx, y - ny) < shoveR - 0.5) return false;
    }
    return true;
  };

  if (!portrait) {
    // --- Landscape: 2 cụm ngón cái + hàng panel trên đáy. ---
    const joyX = mSide + joyR;
    const joyY = H - mBottom - joyR;
    const runX = joyX + joyR + 10 + runR;
    const runY = joyY;
    joystick = { x: joyX, y: joyY, r: joyR };
    run = { x: runX, y: runY, r: runR };
    const atkX = W - mSide - atkR;
    const atkY = H - mBottom - atkR;
    const intX = atkX - atkR - 12 - intR;
    const intY = H - mBottom - intR;
    attack = { x: atkX, y: atkY, r: atkR };
    interact = { x: intX, y: intY, r: intR };

    // Hàng nhanh: Ăn/Uống ở đáy (trái TƯƠNG TÁC, gần ngón phải nhất).
    // uiux-fix (5): đáy hàng dùng max(rowR, smallR) — nút lái (Đèn/
    // Đổ xăng, r = smallR) to hơn nút hàng ở cỡ L (36,8 > 32px); lấy
    // rowR thì mép dưới nút lái lấn vào vùng an toàn dưới.
    const qBottomY = H - mBottom - Math.max(rowR, smallR);
    const q1x = intX - intR - 10 - rowR; // Ăn
    const q2x = q1x - 2 * rowR - 10; // Uống
    // GĐ48: khi lái ở màn ngang hẹp, khoảng trống đáy giữa CHẠY và
    // nút nhanh trái nhất có thể không đủ cho cặp nút lái ở CỠ ĐẦY
    // (4*smallR+16) — ở 700×390 cỡ L, Đèn đè CHẠY còn Đổ xăng đè
    // Uống; ở 700×390 cỡ M và 778×390 cỡ L cặp nút bị co lại dưới
    // cỡ đầy. Ẩn Ăn/Uống khi lái trong trường hợp đó (vẫn ăn/uống
    // được qua túi đồ I — nút lái quan trọng hơn khi đang lái) để
    // khoảng trống mở rộng tới nút TƯƠNG TÁC và cặp nút giữ cỡ đầy.
    const quickHiddenWhileDriving =
      driving && (q2x - rowR - 8) - (runX + runR + 8) < 4 * smallR + 16;
    // GĐ49: Ăn/Uống KHÔNG đẩy ở đây nữa — đẩy sau khi dựng xong hàng
    // panel (xem dưới), chỉ đặt nút nào đủ khe hở với CHẠY và với hàng
    // panel đã đặt.

    // Hàng panel: y = max(dưới HUD/stats, trên đáy) — màn cao thì bám
    // đáy (trong tầm với), màn thấp thì bám dưới HUD. Khoảng cách dưới
    // HUD chỉ +2px (không phải +6) để hàng panel đủ xa nút TƯƠNG TÁC
    // ở đáy: màn 390px cỡ L mà +6 thì nút Vũ khí (đuôi hàng panel)
    // chỉ cách TƯƠNG TÁC 1,3px — gần như chạm nhau.
    const panelY = Math.max(TOP_PANELS_BOTTOM + 2 + rowR, H - mBottom - 2 * joyR - 12 - rowR);
    // GĐ49: +6 (không phải +2) — khe hở yêu cầu giữa 2 nút tròn là 4px;
    // với +2, nút đầu hàng dưới của lưới panel chỉ cách CHẠY 2px theo
    // trục x nên khi 2 nút gần như cùng cao độ thì chồng ~2px (lỗi hệ
    // thống ở 600–778×390 đi bộ: run~craft 0,7–1,9px). +6 cho 4px khe
    // hở + 2px biên an toàn số thực ở mọi cỡ S/M/L.
    const panelX0 = runX + runR + 6 + rowR;
    // 1 hàng nếu vừa (5 panel + 2 nhanh nối đuôi không đè ĐÁNH/TƯƠNG
    // TÁC); không vừa thì gập thành lưới 3+2. Thử khe chuẩn (8px) rồi
    // khe hẹp (4px) trước khi gập — màn hẹp + insets bên lớn (iPhone
    // ngang 44px) thì khe chuẩn không vừa ở cỡ L. Khi lái, đuôi nhanh
    // (Vũ khí/Lén) ẨN — 2 nút đó không dùng được trên xe, và giữ
    // chúng thì hàng không vừa, lưới hàng dưới lại đè lên nút lái
    // (Đèn/Đổ xăng) ở đáy.
    const clears = (x: number, y: number, r: number, c: CirclePos): boolean =>
      Math.hypot(x - c.x, y - c.y) >= r + c.r + 4;
    // GĐ49: nút hàng chỉ được đặt khi vừa màn hình (lề mSide) VÀ đủ khe
    // hở 4px với cả 2 cụm ngón cái. Nhánh lưới trước đây đặt mù nên ở
    // màn hẹp nút tràn mép phải (Sneak 500×390) hoặc đè ĐÁNH/TƯƠNG TÁC
    // (kỹ năng, tạm dừng). Nút không vừa thì ẩn — hành động vẫn làm
    // được qua bàn phím / túi đồ, còn hơn nút chồng nhau bấm nhầm.
    const fits = (x: number, y: number, r: number): boolean =>
      x - r >= mSide - 0.5 && x + r <= W - mSide + 0.5 && y - r >= -0.5 && y + r <= H + 0.5 &&
      clears(x, y, r, joystick) && clears(x, y, r, run) && clears(x, y, r, attack) && clears(x, y, r, interact);
    // GĐ49: pill chữ nhật vừa khi không đè nút tròn nào (tính theo điểm
    // gần nhất trên rect, cùng công thức với check — nghiêm hơn check
    // 0,5px để không bao giờ lọt) và không đè vùng cấm HUD/stats.
    const rectClears = (x: number, y: number, w: number, h: number): boolean => {
      if (x < -0.5 || x + w > W + 0.5 || y < -0.5 || y + h > H + 0.5) return false;
      const circles: CirclePos[] = [joystick, run, attack, interact, ...quickRow, ...panelRow];
      if (headlights) circles.push(headlights);
      if (refuel) circles.push(refuel);
      for (const c of circles) {
        const nx = Math.max(x, Math.min(c.x, x + w));
        const ny = Math.max(y, Math.min(c.y, y + h));
        if (Math.hypot(c.x - nx, c.y - ny) < c.r) return false;
      }
      for (const z of touchExclusionZones(W)) {
        if (x < z.x + z.w && x + w > z.x && y < z.y + z.h && y + h > z.y) return false;
      }
      return true;
    };
    let panelGap = 2 * rowR + 8;
    let singleOk = false;
    for (const g of [2 * rowR + 8, 2 * rowR + 4]) {
      const lastX = panelX0 + 4 * g;
      const tailEndX = lastX + 2 * g;
      const rowOk =
        clears(lastX, panelY, rowR, attack) && clears(lastX, panelY, rowR, interact) &&
        lastX + rowR <= W - mSide;
      const tailOk = driving ||
        (clears(tailEndX, panelY, rowR, attack) && clears(tailEndX, panelY, rowR, interact) &&
          tailEndX + rowR <= W - mSide);
      if (rowOk && tailOk) {
        panelGap = g;
        singleOk = true;
        break;
      }
    }
    if (singleOk) {
      for (let i = 0; i < PANEL_ACTIONS.length; i++) {
        panelRow.push({ action: PANEL_ACTIONS[i], x: panelX0 + i * panelGap, y: panelY, r: rowR });
      }
      if (!driving) {
        quickRow.push(
          { action: 'weapon', x: panelX0 + 5 * panelGap, y: panelY, r: rowR },
          { action: 'sneak', x: panelX0 + 6 * panelGap, y: panelY, r: rowR },
        );
      }
    } else {
      // Lưới 3+2: 3 panel trên + 2 panel dưới; 2 nhanh nối đuôi hàng trên.
      // GĐ48: khi lái thì KHÔNG vẽ lưới — hàng dưới lưới trước đây
      // đè lên nút lái (Đèn/Đổ xăng) ở đáy, không bấm được. Hàng
      // panel ẩn khi lái ở màn hẹp (5 nút vẫn mở được sau khi dừng/
      // xuống xe); cặp nút lái được đặt vào band panel ở dưới. Màn
      // hẹp + không lái: lưới vẫn hiện như cũ.
      if (!driving) {
        // GĐ49: lưới chỉ đặt nút nào vừa (fits) — xem ghi chú ở fits.
        const topXs = [0, 1, 2].map((i) => panelX0 + i * panelGap);
        for (let i = 0; i < 3; i++) {
          if (fits(topXs[i], panelY, rowR)) panelRow.push({ action: PANEL_ACTIONS[i], x: topXs[i], y: panelY, r: rowR });
        }
        const bottomY = panelY + panelGap;
        for (let i = 0; i < 2; i++) {
          const bx = panelX0 + i * panelGap;
          if (fits(bx, bottomY, rowR)) panelRow.push({ action: PANEL_ACTIONS[3 + i], x: bx, y: bottomY, r: rowR });
        }
        const q3x = topXs[2] + panelGap;
        const q4x = q3x + panelGap;
        if (fits(q3x, panelY, rowR)) quickRow.push({ action: 'weapon', x: q3x, y: panelY, r: rowR });
        if (fits(q4x, panelY, rowR)) quickRow.push({ action: 'sneak', x: q4x, y: panelY, r: rowR });
      }
    }

    // GĐ49: Ăn/Uống ở đáy chỉ đặt khi đủ khe hở với CHẠY, 2 cụm ngón
    // cái và với hàng panel đã đặt — ở màn hẹp Uống đè CHẠY tới 35px
    // (500×390 M), Ăn đè nút Chế tạo/Tạm dừng của lưới panel (hàng
    // dưới lưới chỉ cách hàng đáy 28px theo trục y). Nút nào không vừa
    // thì ẩn (vẫn ăn/uống được qua túi đồ I / phím 1-2).
    let eatPlaced = false;
    let drinkPlaced = false;
    if (!quickHiddenWhileDriving) {
      const bottomFits = (x: number, y: number, r: number): boolean =>
        fits(x, y, r) && panelRow.every((b) => Math.hypot(x - b.x, y - b.y) >= r + b.r + 4);
      if (bottomFits(q1x, qBottomY, rowR)) {
        quickRow.push({ action: 'eat', x: q1x, y: qBottomY, r: rowR });
        eatPlaced = true;
      }
      if (bottomFits(q2x, qBottomY, rowR)) {
        quickRow.push({ action: 'drink', x: q2x, y: qBottomY, r: rowR });
        drinkPlaced = true;
      }
    }

    // Khoảng trống đáy giữa CHẠY và nút nhanh trái nhất (q2): nút lái
    // (khi lái) và pills (khi đi bộ) dùng chung — không bao giờ cùng lúc.
    // GĐ48: Ăn/Uống đã bị ẩn khi lái ở màn hẹp (xem trên) — khoảng
    // trống mở rộng tới nút TƯƠNG TÁC trong trường hợp đó.
    const gapL = runX + runR + 8;
    // GĐ49: khoảng trống đáy mở rộng tới TƯƠNG TÁC khi hàng nhanh đáy
    // bị ẩn (lái — GĐ48 — hoặc đi bộ ở màn hẹp, xem trên) để pills /
    // nút lái có chỗ; nếu chỉ Ăn còn thì tính tới mép trái của Ăn.
    const gapR = eatPlaced || drinkPlaced
      ? (drinkPlaced ? q2x : q1x) - rowR - 8
      : intX - intR - 8;
    const gapCx = (gapL + gapR) / 2;
    if (driving) {
      if (!singleOk) {
        // GĐ48: hàng panel gập lưới khi lái ở màn ngang hẹp — hàng
        // panel đã ẩn (nhánh lưới trên), đặt cặp nút lái vào band
        // panel (2 slot đầu) thay vì đáy: đáy ở màn hẹp không còn
        // chỗ (kể cả khi đã ẩn Ăn/Uống). Cặp nút kẹp vào trong màn
        // nếu band panel tràn mép phải. Cặp nút lấy CỠ NÚT PANEL
        // (rowR) chứ không phải smallR: ở 500×390 cỡ L, nút lái cỡ
        // đầy (73,6px) không vừa band panel với đủ clearance — band
        // bị kẹp giữa vùng HUD (đáy y=210) và cụm ĐÁNH/TƯƠNG TÁC,
        // cửa sổ y cho r=36,8 chỉ rộng ~0,7px; nút cỡ panel (64px)
        // thì thừa đủ mọi phía và vẫn trên chuẩn ngón cái 56px. Ở
        // cỡ S/M thì smallR == rowR nên cỡ nút không đổi.
        const driveR = rowR;
        const pairX0 = Math.min(panelX0, W - mSide - (4 * driveR + 16));
        headlights = { x: pairX0, y: panelY, r: driveR };
        refuel = { x: pairX0 + 2 * (driveR + 8), y: panelY, r: driveR };
      } else {
        // uiux-fix (5): nút lái phải vừa khoảng trống đáy — ở cỡ L +
        // insets bên lớn, cặp nút (r = smallR) rộng hơn khoảng trống
        // (cần 4*smallR+16, chỉ có ~142px) nên Đổ xăng đè lên nút
        // Uống. Co nút lái lại vừa khoảng trống (sàn 22px = đường kính
        // 44px, vẫn đạt chuẩn nút chạm); màn thường không chạm sàn
        // này nên cỡ nút không đổi.
        const driveR = Math.min(smallR, Math.max(22, (gapR - gapL - 16) / 4));
        headlights = { x: gapCx - driveR - 8, y: qBottomY, r: driveR };
        refuel = { x: gapCx + driveR + 8, y: qBottomY, r: driveR };
      }
    }
    // Pills: 2 hàng dưới hàng panel (lưới thì lấy hàng dưới cùng),
    // tối đa 2/hàng (3/hàng nếu đủ rộng), nhãn vừa khung.
    if (!driving && contextCount > 0) {
      // GĐ49: hàng panel có thể rỗng ở màn rất hẹp (mọi nút đều không
      // vừa) — Math.max() trên mảng rỗng ra -Infinity, pills sẽ bay
      // khỏi màn hình; rơi về đáy band panel.
      const panelBottom = panelRow.length > 0
        ? Math.max(...panelRow.map((b) => b.y + b.r))
        : panelY + rowR;
      // uiux-fix (5): đáy khoảng trống là mép an toàn dưới (H -
      // mBottom), không phải H - 4 — pill hàng 2 trước đây lấn vào
      // vùng home indicator / thanh cử chỉ.
      const availH = (H - mBottom) - (panelBottom + 6);
      const gapW = gapR - gapL;
      const pillH = Math.min(pillHBase, Math.max(28, (availH - 6) / 2));
      if (gapW >= 110 && availH >= pillH + 4) {
        let perRow = contextCount <= 2 ? contextCount : contextCount <= 4 ? 2 : 3;
        let pillW = Math.min(pillWBase, (gapW - (perRow - 1) * 8) / perRow);
        // Hẹp quá không đủ chỗ cho nhãn (>= 62px) thì về 2/hàng, tối đa 4.
        if (pillW < 62) {
          perRow = 2;
          pillW = Math.min(pillWBase, (gapW - 8) / 2);
        }
        // GĐ49: chỉ hiện số hàng vừa chiều cao còn lại — trước đây luôn
        // hiện tối đa 2 hàng, nên ở màn hẹp (600×390 S: chỉ vừa 1 hàng)
        // hàng pill thứ 2 tràn khỏi đáy màn hình. Các action còn lại
        // vẫn làm được qua nút TƯƠNG TÁC (E).
        const maxRows = Math.max(1, Math.floor((availH + 6) / (pillH + 6)));
        const shown = Math.min(contextCount, perRow * maxRows);
        for (let i = 0; i < shown; i++) {
          const row = Math.floor(i / perRow);
          const inRow = Math.min(perRow, shown - row * perRow);
          const col = i % perRow;
          const rowW = inRow * pillW + (inRow - 1) * 8;
          contextPills.push({
            x: gapCx - rowW / 2 + col * (pillW + 8),
            // PillPos.y là MÉP TRÊN (khớp hitPillAction + cách render sau
            // khi setOrigin(0,0)) — không cộng pillH/2 như tâm.
            y: panelBottom + 6 + row * (pillH + 6),
            w: pillW,
            h: pillH,
            action: 'place', // action thật được gán lúc render (xem TouchOverlay)
          });
        }
      } else {
        // GĐ49: khoảng trống đáy không đủ chỗ cho pill — đặt 1 pill duy
        // nhất, nhưng vị trí cũ (góc trên-phải, dưới bảng stats) đè lên
        // hàng panel ở màn hẹp (500–700×390: pill y 214..258 chồng
        // hàng panel y 212..276). Thử lần lượt các vị trí ứng viên với
        // pill nhỏ 62×28 (62px là chiều rộng tối thiểu cho nhãn dài nhất
        // "Đào luống" 54,2px) và lấy vị trí đầu tiên vừa (rectClears).
        // Thứ tự: trên-phải (cũ) → đáy phải → đáy trái → trên-trái.
        // Action còn lại vẫn bấm được qua nút TƯƠNG TÁC (E).
        const smallW = 62;
        const smallH = 28;
        const candidates: { x: number; y: number }[] = [
          { x: Math.min(atkX - smallW / 2, W - mSide - smallW), y: TOP_PANELS_BOTTOM + 4 },
          { x: q1x - smallW / 2, y: H - mBottom - smallH },
          { x: q2x - smallW / 2, y: H - mBottom - smallH },
          { x: mSide, y: TOP_PANELS_BOTTOM + 4 },
        ];
        const spot = candidates.find((c) => rectClears(c.x, c.y, smallW, smallH))
          ?? candidates[0];
        contextPills.push({
          x: spot.x,
          // y là mép trên (xem ghi chú ở pills đáy).
          y: spot.y,
          w: smallW,
          h: smallH,
          action: 'place',
        });
      }
    }
    // fix-shove: nút XÔ trên CHẠY (cụm trái, ngón cái trái với tới —
    // bên phải đã kín: trên ĐÁNH là đuôi hàng panel, trên TƯƠNG TÁC
    // cũng vậy, và vùng cấm stats chặn từ trên xuống; đã quét brute
    // force 844x390 cỡ L: không còn chỗ cho nút >=56px). Thử khe 12px
    // rồi 4px — màn 390px cao cỡ M chỉ vừa với khe 4px; không vừa
    // thì ẩn (null) thay vì chồng nút khác. Pills không đè được Xô:
    // pills bắt đầu ở gapL = runX + runR + 8, mép phải Xô chỉ tới
    // runX + shoveR (luôn <= runX + runR, cách pills >= 8px).
    if (!driving) {
      for (const gap of [12, 4]) {
        const sx = runX;
        const sy = runY - runR - gap - shoveR;
        if (shoveFits(sx, sy)) { shove = { x: sx, y: sy, r: shoveR }; break; }
      }
    }
  } else {
    // --- Portrait: cụm đáy 2 tầng + 2 hàng ngang trên. ---
    const joyX = mSide + joyR;
    const joyY = H - mBottom - joyR;
    joystick = { x: joyX, y: joyY, r: joyR };
    // CHẠY ở trên joystick (hàng đáy hẹp, không đủ 4 nút 1 hàng).
    const runX = joyX;
    const runY = joyY - joyR - 10 - runR;
    run = { x: runX, y: runY, r: runR };
    const atkX = W - mSide - atkR;
    const atkY = H - mBottom - atkR;
    attack = { x: atkX, y: atkY, r: atkR };
    // TƯƠNG TÁC ở trên ĐÁNH.
    const intX = atkX;
    const intY = atkY - atkR - 12 - intR;
    interact = { x: intX, y: intY, r: intR };
    if (driving) {
      // Đèn/Đổ xăng ở giữa (trái TƯƠNG TÁC/ĐÁNH, phải CHẠY/joystick).
      const midX = (joyX + joyR + atkX - atkR) / 2;
      headlights = { x: midX, y: intY, r: smallR };
      refuel = { x: midX, y: atkY, r: smallR };
    }
    // Hàng nhanh: 1 hàng ngang trên tầng 2 (CHẠY/TƯƠNG TÁC).
    const secondTop = Math.min(runY - runR, intY - intR);
    const quickY = secondTop - 12 - rowR;
    const qPitch = 2 * rowR + 8;
    const qX0 = mSide + rowR;
    for (let i = 0; i < QUICK_ACTIONS.length; i++) {
      quickRow.push({ action: QUICK_ACTIONS[i], x: qX0 + i * qPitch, y: quickY, r: rowR });
    }
    // Hàng panel: 1 hàng nếu vừa, không thì lưới 3+2 (cỡ L màn hẹp).
    const panelGap = 2 * rowR + 8;
    const panelX0 = mSide + rowR;
    const panelSingleY = quickY - 2 * rowR - 10;
    const singleFits = panelX0 + 4 * panelGap + rowR <= W - mSide;
    if (singleFits) {
      for (let i = 0; i < PANEL_ACTIONS.length; i++) {
        panelRow.push({ action: PANEL_ACTIONS[i], x: panelX0 + i * panelGap, y: panelSingleY, r: rowR });
      }
    } else {
      // Lưới: hàng dưới ngay trên hàng nhanh, hàng trên ở trên nữa.
      const bottomY = quickY - 2 * rowR - 10;
      const topY = bottomY - panelGap;
      for (let i = 0; i < 3; i++) {
        panelRow.push({ action: PANEL_ACTIONS[i], x: panelX0 + i * panelGap, y: topY, r: rowR });
      }
      for (let i = 0; i < 2; i++) {
        panelRow.push({ action: PANEL_ACTIONS[3 + i], x: panelX0 + i * panelGap, y: bottomY, r: rowR });
      }
    }
    // Pills: trên hàng panel (lưới thì lấy hàng trên cùng), tối đa
    // 3/hàng (2/hàng nếu pill to), 2 hàng, căn giữa màn hình.
    if (!driving && contextCount > 0) {
      const panelTop = Math.min(...panelRow.map((b) => b.y - b.r));
      const pillH = pillHBase;
      const pillW = pillWBase;
      const perRow = Math.max(1, Math.floor((W - 2 * mSide + 8) / (pillW + 8)));
      const shown = Math.min(contextCount, perRow * 2);
      const rows = Math.ceil(shown / perRow);
      for (let i = 0; i < shown; i++) {
        const row = Math.floor(i / perRow);
        const inRow = Math.min(perRow, shown - row * perRow);
        const col = i % perRow;
        const rowW = inRow * pillW + (inRow - 1) * 8;
        contextPills.push({
          x: (W - rowW) / 2 + col * (pillW + 8),
          // y là mép trên: hàng pill dưới cùng kết thúc cách mép trên
          // của hàng panel 12px (panelTop - 12 = đáy pill dưới cùng).
          y: panelTop - 12 - pillH - (rows - 1 - row) * (pillH + 6),
          w: pillW,
          h: pillH,
          action: 'place',
        });
      }
    }
    // fix-shove: nút XÔ trái TƯƠNG TÁC, cùng hàng (ngón cái phải với
    // tới, cạnh cụm ĐÁNH; trên TƯƠNG TÁC là hàng nhanh nên không đặt
    // lên trên được). Ẩn khi lái; ẩn khi không vừa (phòng thủ — đã
    // kiểm mọi cỡ đều vừa).
    if (!driving) {
      const sx = intX - intR - 12 - shoveR;
      if (shoveFits(sx, intY)) shove = { x: sx, y: intY, r: shoveR };
    }
    rotateHint = { x: W / 2, y: statsBottom + 8 };
  }

  const L: TouchLayout = {
    portrait, joystick, run, attack, interact, shove, headlights, refuel,
    quickRow, panelRow, contextPills, rotateHint, statsBottom, rowFontPx,
  };
  // Tay trái: mirror toàn bộ (x -> W - x; pill là hình chữ nhật nên
  // mép trái mirror = W - x - w). Mọi nút đều mirror nên check "tay
  // trái mirror tay phải" đúng với từng nút.
  if (!leftHanded) return L;
  return {
    ...L,
    joystick: { ...L.joystick, x: W - L.joystick.x },
    run: { ...L.run, x: W - L.run.x },
    attack: { ...L.attack, x: W - L.attack.x },
    interact: { ...L.interact, x: W - L.interact.x },
    shove: L.shove ? { ...L.shove, x: W - L.shove.x } : null,
    headlights: L.headlights ? { ...L.headlights, x: W - L.headlights.x } : null,
    refuel: L.refuel ? { ...L.refuel, x: W - L.refuel.x } : null,
    quickRow: L.quickRow.map((b) => ({ ...b, x: W - b.x })),
    panelRow: L.panelRow.map((b) => ({ ...b, x: W - b.x })),
    contextPills: L.contextPills.map((p) => ({ ...p, x: W - p.x - p.w })),
    rotateHint: L.rotateHint ? { x: W - L.rotateHint.x, y: L.rotateHint.y } : null,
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

export const MAX_CONTEXT_PILLS = 8;

/** Hit test THỦ CÔNG theo tọa độ màn hình (eye-fix2): sau 2 lần sửa
 *  đường hitArea của Phaser mà nút II vẫn chỉ bấm được ở tâm (xem
 *  hitAreaNote bên dưới), nút/joystick KHÔNG dùng setInteractive nữa —
 *  mọi tap được giải quyết ở đây, trong đúng tọa độ màn hình user thấy,
 *  qua `hits` (tọa độ màn hình, bán kính hiện tại từ layout). `action`
 *  là nút bấm tại hit đó; `joystick` = vòng joystick (kéo analog). */
interface ScreenHit { kind: 'circle' | 'rect'; x: number; y: number; r?: number; w?: number; h?: number; action?: TouchActionId; joystick?: boolean }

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
  /** Vùng an toàn màn hình thật (notch / home indicator / mép cử chỉ)
   *  — MapScene probe từ trình duyệt, fallback bảo thủ theo thiết bị.
   *  Trả 0 trên desktop (không có vùng cấm hệ thống). */
  safeInsets: () => SafeInsets;
  /** fix-interact-loot (A4/A5): action KHÔNG có phím PC riêng
   *  (interact2/interact3, và pill 'repair' sau khi R chỉ còn nạp
   *  đạn) thì scene tự xử lý thay vì đi qua VirtualInput. Trả true =
   *  đã xử lý (overlay không pressKey nữa); false = đi đường phím cũ.
   *  'release' chỉ để nuốt lần nhả tương ứng, scene không làm gì thêm. */
  onAction?: (action: TouchActionId, phase: 'press' | 'release') => boolean;
}

/** Con trỏ (chuột/cảm ứng) tối thiểu cần cho hit test thủ công — chỉ
 *  cần id + tọa độ màn hình, không cần object Phaser đầy đủ (để check
 *  Node gọi được handlePointerDown/Up với con trỏ giả). */
export interface PointerLike { id: number; x: number; y: number }

export class TouchOverlay {
  private scene: Phaser.Scene;
  private p: TouchOverlayProviders;
  private container: Phaser.GameObjects.Container | null = null;
  private visible = false;
  private hits: ScreenHit[] = [];
  private joyPointerId = -1;
  /** Joystick nổi (fix-touch-portrait): đế xuất hiện tại điểm ngón chạm
   *  trong nửa joystick, thả thì biến mất. Pure state machine — xem
   *  FloatingJoystick ở trên. */
  private floating = new FloatingJoystick();

  /** Đảm bảo floating tồn tại: các hollow overlay trong check cũ
   *  (check_mobile / check_controls) dựng overlay bằng
   *  Object.create(TouchOverlay.prototype) nên constructor không chạy
   *  và field initializer không có hiệu lực — mọi entry point xài
   *  floating đều gọi ensure này trước. Đường game thật luôn có
   *  floating từ constructor. */
  private ensureFloating(): void {
    if (!this.floating) this.floating = new FloatingJoystick();
  }
  /** Kích thước màn hình của frame gần nhất (để tính vùng joystick +
   *  phát hiện xoay máy giữa chừng). */
  private lastW = 0;
  private lastH = 0;
  /** Các lần bấm nút đang giữ, theo id con trỏ (đa chạm: tay trái giữ
   *  joystick, tay phải bấm ĐÁNH cùng lúc). Nhả phím chỉ khi không còn
   *  con trỏ nào giữ cùng action (tránh 2 ngón bấm 1 nút rồi nhả 1 ngón
   *  làm mất lần bấm của ngón còn lại). */
  private activePresses = new Map<number, TouchActionId>();
  private joyBase: Phaser.GameObjects.Arc | null = null;
  private joyKnob: Phaser.GameObjects.Arc | null = null;
  private runBtn: Phaser.GameObjects.Arc | null = null;
  private runLabel: Phaser.GameObjects.Text | null = null;
  private atkBtn: Phaser.GameObjects.Arc | null = null;
  private atkLabel: Phaser.GameObjects.Text | null = null;
  private shoveBtn: Phaser.GameObjects.Arc | null = null; // fix-shove
  private shoveLabel: Phaser.GameObjects.Text | null = null; // fix-shove
  private intBtn: Phaser.GameObjects.Arc | null = null;
  private intLabel: Phaser.GameObjects.Text | null = null;
  private lightBtn: Phaser.GameObjects.Arc | null = null;
  private lightLabel: Phaser.GameObjects.Text | null = null;
  private fuelBtn: Phaser.GameObjects.Arc | null = null;
  private fuelLabel: Phaser.GameObjects.Text | null = null;
  private rowBtns: { bg: Phaser.GameObjects.Arc; label: Phaser.GameObjects.Text; action: TouchActionId }[] = [];
  private pillBgs: Phaser.GameObjects.Rectangle[] = [];
  private pillLabels: Phaser.GameObjects.Text[] = [];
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
    // fix-shove: nút Xô — nâu hổ phách, khác đỏ ĐÁNH để không bấm nhầm.
    this.shoveBtn = mk(s.add.circle(0, 0, 26, 0x5a3a1f, 0.65).setStrokeStyle(2, 0xd8b878, 0.9));
    this.shoveLabel = mk(s.add.text(0, 0, 'Xô', { fontFamily: UI_FONT, fontSize: '13px', color: '#ffe8b8' }).setOrigin(0.5));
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
      // PillPos dùng gốc TRÊN-TRÁI (khớp hitPillAction) — Rectangle mặc
      // định origin (0.5, 0.5) sẽ vẽ pill lệch lên-trái nửa khung so
      // với vùng bấm (lỗi cũ: bấm nửa trên-trái của pill nhìn thấy thì
      // trượt, bấm khoảng trống dưới-phải pill thì lại trúng).
      const bg = mk(s.add.rectangle(0, 0, 108, 38, 0x3a2f1a, 0.75).setStrokeStyle(1.5, 0xd8c090, 0.9).setOrigin(0, 0));
      const label = mk(s.add.text(0, 0, '', { fontFamily: UI_FONT, fontSize: '13px', color: '#ffe8b8' }).setOrigin(0.5));
      this.pillBgs.push(bg);
      this.pillLabels.push(label);
    }
    // fix-touch-portrait: KHÔNG còn chữ gợi ý xoay máy ở overlay nữa
    // (xem cuối update() — gợi ý giờ là banner của RotateOverlay hint
    // mode, tránh 2 gợi ý chồng nhau).

    // --- Input THỦ CÔNG theo tọa độ màn hình (eye-fix2) ---
    // Nút/joystick KHÔNG dùng setInteractive của Phaser nữa (xem ghi chú
    // bug nút II ở đầu file: đường hitArea của Phaser đã làm nút II chỉ
    // bấm được ở tâm dù đã đồng bộ radius). Mọi tap được giải quyết ở
    // handlePointerDown() — MapScene gọi nó trong pointerdown của scene —
    // qua `hits` (tọa độ màn hình, bán kính hiện tại từ layout). Joystick
    // kéo vẫn dùng pointermove của scene (theo joyPointerId); nhả nút/
    // joystick dùng pointerup/pointerupoutside của scene.
    s.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (ptr.id === this.joyPointerId) this.updateJoystickFromPointer(ptr);
    });
    const endPress = (ptr: Phaser.Input.Pointer) => this.handlePointerUp(ptr);
    s.input.on('pointerup', endPress);
    s.input.on('pointerupoutside', endPress);
    // uiux-fix (2): pointercancel — OS ngắt touch (cuộc gọi đến,
    // notification, cử chỉ hệ thống) thì Phaser bắn pointercancel chứ
    // KHÔNG bắn pointerup; không đăng ký sự kiện này thì vector
    // joystick kẹt lại và nhân vật tự đi. Cùng handler với pointerup.
    s.input.on('pointercancel', endPress);

    c.setVisible(false);
  }

  /** Nút tròn (Arc) đang hiển thị action này — để bấm/nút có phản hồi
   *  thu nhỏ (setScale 0.9). Action của nút ĐÁNH/TƯƠNG TÁC đổi theo
   *  trạng thái lái xe; hàng nút đổi action theo layout — đọc LÚC BẤM. */
  private bgForAction(action: TouchActionId): Phaser.GameObjects.Arc | null {
    const driving = this.lastCtx?.driving ?? false;
    if (action === 'run') return this.runBtn;
    if (action === (driving ? 'exitCar' : 'attack')) return this.atkBtn;
    if (action === 'shove') return this.shoveBtn; // fix-shove
    if (action === (driving ? 'horn' : 'interact')) return this.intBtn;
    if (action === 'headlights') return this.lightBtn;
    if (action === 'refuel') return this.fuelBtn;
    for (const b of this.rowBtns) if (b.action === action) return b.bg;
    return null;
  }

  /** Bấm 1 nút cảm ứng (gọi từ handlePointerDown). CHẠY là toggle (bấm
   *  là đổi trạng thái, không có nhả); các nút khác là pressKey + thu
   *  nhỏ nút làm phản hồi. */
  pressButton(action: TouchActionId): void {
    if (action === 'run') {
      this.p.vinput.runToggle = !this.p.vinput.runToggle;
      return;
    }
    // fix-interact-loot (A4/A5): action không phím PC (interact2/3,
    // pill 'repair') do scene xử lý trực tiếp qua onAction.
    if (this.p.onAction?.(action, 'press')) return;
    const key = (TOUCH_ACTION_KEY as Partial<Record<TouchActionId, string>>)[action];
    if (key === undefined) return; // không phím PC và onAction không nhận
    this.p.vinput.pressKey(key);
    this.bgForAction(action)?.setScale(0.9);
  }

  /** Nhả 1 nút cảm ứng (gọi từ handlePointerUp). Edge press vẫn được
   *  giữ qua pressedAt/consumed nên nhả phím ở đây không làm mất lần
   *  bấm (chỉ dọn trạng thái held). */
  releaseButton(action: TouchActionId): void {
    if (action === 'run') return;
    if (this.p.onAction?.(action, 'release')) return;
    const key = (TOUCH_ACTION_KEY as Partial<Record<TouchActionId, string>>)[action];
    if (key === undefined) return;
    this.p.vinput.releaseKey(key);
    this.bgForAction(action)?.setScale(1);
  }

  /** Giải quyết 1 tap (tọa độ màn hình) thành action — trả null nếu
   *  tap không trúng nút/joystick/pill nào. Pill được kiểm trước (nó
   *  là mục tiêu nhỏ, ngữ cảnh); joystick và nút không chồng nhau nên
   *  thứ tự giữa chúng không quan trọng. Dùng `hits` của frame gần
   *  nhất (update() dựng lại mỗi frame theo layout hiện tại). */
  hitAction(sx: number, sy: number): { kind: 'joystick' } | { kind: 'button'; action: TouchActionId } | null {
    const pill = this.hitPillAction(sx, sy);
    if (pill) return { kind: 'button', action: pill };
    for (const h of this.hits) {
      if (h.kind !== 'circle') continue;
      if (Math.hypot(sx - h.x, sy - h.y) > (h.r ?? 0)) continue;
      if (h.joystick) return { kind: 'joystick' };
      if (h.action) return { kind: 'button', action: h.action };
    }
    return null;
  }

  /** Xử lý pointerdown của scene cho overlay cảm ứng. Trả true nếu tap
   *  đã được overlay "ăn" (pill/nút/joystick) — MapScene KHÔNG được
   *  coi đó là drag/đánh nữa; false nếu tap rơi ra ngoài overlay (scene
   *  xử lý như drag/pinch bình thường — tap KHÔNG còn đánh nữa, xem
   *  endDrag trong MapScene).
   *
   *  Thứ tự: pill/nút trước (hitAction), rồi joystick nổi — tap trong
   *  NỬA JOYSTICK (nửa trái, tay phải) mà không trúng nút nào thì bắt
   *  joystick TẠI ĐIỂM CHẠM; tap ở nửa còn lại thì rơi xuống MapScene
   *  làm drag-pan camera. */
  handlePointerDown(ptr: PointerLike): boolean {
    if (!this.visible || !this.container) return false;
    this.ensureFloating();
    const hit = this.hitAction(ptr.x, ptr.y);
    if (hit) {
      // Tap trúng vòng joystick "nhà": bắt joystick TẠI ĐIỂM CHẠM (đế
      // nổi lên ở đó), không kiểm vùng lại — hitAction đã chứng minh
      // điểm chạm nằm trong vùng joystick.
      if (hit.kind === 'joystick') {
        const L = this.lastLayout;
        if (!L) return false;
        this.ensureFloating();
        if (!this.floating.startAt(ptr.id, ptr.x, ptr.y, L.joystick.r)) return false;
        this.joyPointerId = ptr.id;
        this.p.vinput.setJoystick(0, 0, true);
        return true;
      }
      this.pressButton(hit.action);
      this.activePresses.set(ptr.id, hit.action);
      return true;
    }
    return this.startFloatingJoystick(ptr);
  }

  /** Bắt 1 pointerdown làm joystick nổi (đế xuất hiện tại điểm chạm).
   *  Trả false nếu điểm chạm ngoài vùng joystick hoặc đã có joystick
   *  khác đang giữ (ngón thứ 2 cùng chạm nửa trái thì KHÔNG bắt —
   *  nó rơi xuống MapScene làm drag/pinch). */
  private startFloatingJoystick(ptr: PointerLike): boolean {
    const L = this.lastLayout;
    if (!L) return false;
    if (!this.floating.tryStart(
      ptr.id, ptr.x, ptr.y, this.lastW, this.lastH,
      this.p.settings().leftHanded, L.joystick.r,
    )) return false;
    this.joyPointerId = ptr.id;
    this.p.vinput.setJoystick(0, 0, true);
    return true;
  }

  /** Xử lý pointerup/pointerupoutside của scene cho overlay cảm ứng.
   *  Nhả nút theo id con trỏ (đa chạm: mỗi ngón giữ 1 nút riêng); chỉ
   *  nhả phím khi không còn ngón nào giữ cùng action. Idempotent —
   *  gọi 2 lần cũng không sao. */
  handlePointerUp(ptr: PointerLike): void {
    this.ensureFloating();
    // Joystick nổi: nhả là đế biến mất + vector về 0. Nhả khi ĐÚNG
    // con trỏ giữ joystick (floating.end) HOẶC khi id trùng
    // joyPointerId — hollow overlay trong check cũ set joyPointerId
    // trực tiếp (không qua tryStart) nên chỉ kiểm floating thì không
    // nhả được; đường game thật thì 2 cái luôn đi cùng nhau.
    if (this.floating.end(ptr.id) || ptr.id === this.joyPointerId) {
      this.joyPointerId = -1;
      this.p.vinput.setJoystick(0, 0, false);
    }
    const action = this.activePresses.get(ptr.id);
    if (action === undefined) return;
    this.activePresses.delete(ptr.id);
    let stillHeld = false;
    for (const a of this.activePresses.values()) if (a === action) { stillHeld = true; break; }
    if (!stillHeld) this.releaseButton(action);
  }

  /** Cập nhật joystick từ vị trí con trỏ (tọa độ màn hình -> vector analog).
   *  Gốc vector là ĐIỂM CHẠM của joystick nổi (không phải tâm đế cố
   *  định) — dead zone 0,15 + tuyến tính theo độ nghiêng như cũ (xem
   *  FloatingJoystick.move / joystickVector). */
  private updateJoystickFromPointer(ptr: PointerLike): void {
    this.ensureFloating();
    const v = this.floating.move(ptr.id, ptr.x, ptr.y);
    if (!v) return;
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
    if (!v) {
      this.ensureFloating();
      // Overlay ẩn (tạm dừng/game over/ngủ/panel mở) thì bỏ joystick
      // nổi đang giữ — không để vector kẹt lại làm nhân vật tự đi.
      this.floating.reset();
      if (this.joyPointerId !== -1) {
        this.joyPointerId = -1;
        this.p.vinput.setJoystick(0, 0, false);
      }
      // Overlay ẩn (tạm dừng/game over/ngủ) thì nhả hết nút đang giữ —
      // không để phím ảo kẹt ở trạng thái held.
      for (const a of new Set(this.activePresses.values())) this.releaseButton(a);
      this.activePresses.clear();
    }
  }

  /** Vẽ lại toàn bộ overlay theo layout hiện tại + context game. Gọi mỗi frame. */
  update(): void {
    const c = this.container;
    if (!c) return;
    const ctx = this.p.getContext();
    this.lastCtx = ctx;
    // Quyết định hiện/ẩn dùng ĐÚNG 1 công thức với touchControlsOn của
    // MapScene (overlayVisible — xem src/touch.ts) — 2 nơi không được tự
    // tính khác nhau nữa (lỗi cũ: overlay hard-code true).
    const show = overlayVisible(this.p.settings(), this.p.hasTouch(), ctx);
    if (show !== this.visible) this.setVisible(show);
    if (!show) return;

    const scale = this.scene.scale;
    const W = scale.width;
    const H = scale.height;
    this.ensureFloating();
    // Xoay máy giữa chừng (ngang <-> dọc): kích thước đổi thì bỏ
    // joystick nổi đang giữ + sắp lại layout — không để vector kẹt
    // theo tọa độ màn hình cũ (MapScene cũng bỏ drag/pinch khi vào
    // portrait; chiều ngược lại cũng phải bỏ ở đây).
    if (W !== this.lastW || H !== this.lastH) {
      this.lastW = W;
      this.lastH = H;
      if (this.floating.state.active) {
        this.floating.reset();
        this.joyPointerId = -1;
        this.p.vinput.setJoystick(0, 0, false);
      }
    }
    const settings = this.p.settings();
    const actions = contextButtons(ctx);
    this.lastActions = actions;
    const L = touchLayout(W, H, settings.size, settings.leftHanded, ctx.driving, actions.length, this.p.safeInsets());
    this.lastLayout = L;
    const ws = this.p.worldScale();
    const toW = this.p.toWorld;
    const pos = (sx: number, sy: number) => toW(sx, sy);

    // Hit rects (tọa độ màn hình) — vừa để MapScene chặn drag/đánh, vừa
    // là nguồn DUY NHẤT cho hit test thủ công (handlePointerDown): mỗi
    // hit mang theo action của nó (joystick riêng 1 cờ). Bán kính lấy
    // từ layout HIỆN TẠI nên tap ở vành ngoài nút vẫn trúng (bug nút II).
    const driving = ctx.driving;
    this.hits = [
      // controls-rework: vòng bắt joystick rộng hơn vòng vẽ
      // JOYSTICK_GRAB_EXTRA (bám ngón) — xem hằng số ở đầu file.
      // fix-touch-portrait: entry này chỉ còn là VÙNG BÁM ở vị trí
      // "nhà" của joystick (góc dưới-trái) — đế VẼ thì nổi theo điểm
      // chạm (xem startFloatingJoystick + phần vẽ joystick dưới);
      // tap ở nửa joystick mà ngoài vòng này vẫn bắt joystick qua
      // vùng joystick (joystickZoneContains). Giữ entry để
      // check_controls §9 (vòng bám +8px) vẫn đúng.
      { kind: 'circle', x: L.joystick.x, y: L.joystick.y, r: L.joystick.r + JOYSTICK_GRAB_EXTRA, joystick: true },
      { kind: 'circle', x: L.run.x, y: L.run.y, r: L.run.r, action: 'run' },
      { kind: 'circle', x: L.attack.x, y: L.attack.y, r: L.attack.r, action: driving ? 'exitCar' : 'attack' },
      // FLOAT PROMPT: nút tròn ở vị trí này chỉ còn là 'Còi' KHI LÁI XE
      // — đi bộ thì không có hit (nhãn nổi cạnh vật làm thay nút Tương
      // tác; tap vào vùng trống đó không được ăn nữa).
      ...(driving
        ? [{ kind: 'circle' as const, x: L.interact.x, y: L.interact.y, r: L.interact.r, action: 'horn' as const }]
        : []),
    ];
    // fix-shove: nút Xô bấm qua phím ảo Space (TOUCH_ACTION_KEY.shove).
    if (L.shove) this.hits.push({ kind: 'circle', x: L.shove.x, y: L.shove.y, r: L.shove.r, action: 'shove' });
    if (L.headlights) this.hits.push({ kind: 'circle', x: L.headlights.x, y: L.headlights.y, r: L.headlights.r, action: 'headlights' });
    if (L.refuel) this.hits.push({ kind: 'circle', x: L.refuel.x, y: L.refuel.y, r: L.refuel.r, action: 'refuel' });
    for (const b of [...L.quickRow, ...L.panelRow]) {
      this.hits.push({ kind: 'circle', x: b.x, y: b.y, r: b.r, action: b.action });
    }
    for (let i = 0; i < L.contextPills.length; i++) {
      const pl = L.contextPills[i];
      this.hits.push({ kind: 'rect', x: pl.x, y: pl.y, w: pl.w, h: pl.h, action: actions[i] });
    }

    const setCircle = (o: Phaser.GameObjects.Arc | null, p: CirclePos, fill: number) => {
      if (!o) return;
      const w = pos(p.x, p.y);
      o.setPosition(w.x, w.y);
      o.setRadius(p.r * ws);
      // KHÔNG còn đồng bộ hitArea Phaser ở đây (eye-fix2): nút không
      // dùng setInteractive nữa, hit test thủ công dùng `hits` ở trên.
      o.setFillStyle(fill, o.fillAlpha);
    };
    const setText = (t: Phaser.GameObjects.Text | null, sx: number, sy: number, fontPx: number, str: string) => {
      if (!t) return;
      const w = pos(sx, sy);
      t.setPosition(w.x, w.y);
      t.setFontSize(Math.max(10, Math.round(fontPx * ws)));
      if (t.text !== str) t.setText(str);
    };

    // Joystick NỔI (fix-touch-portrait): đế chỉ hiện KHI ĐANG GIỮ, tại
    // ĐIỂM NGÓN CHẠM (floating.base) — không còn đế cố định ở góc
    // dưới-trái; thả ngón thì đế biến mất (setVisible false cả đế lẫn
    // núm). Núm theo vector analog quanh điểm chạm đó.
    const joySt = this.floating.state;
    this.joyBase?.setVisible(joySt.active);
    this.joyKnob?.setVisible(joySt.active);
    if (joySt.active && this.joyBase) {
      setCircle(this.joyBase, { x: joySt.baseX, y: joySt.baseY, r: joySt.radius }, 0x1a1f1a);
      if (this.joyKnob) {
        const v = this.p.vinput.joystickVector();
        const kx = joySt.baseX + v.x * joySt.radius * 0.55;
        const ky = joySt.baseY + v.y * joySt.radius * 0.55;
        const w = pos(kx, ky);
        this.joyKnob.setPosition(w.x, w.y);
        this.joyKnob.setRadius(22 * (joySt.radius / 52) * ws);
      }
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
    // FLOAT PROMPT: nút tròn ở vị trí interact chỉ còn là 'Còi' KHI LÁI
    // XE — đi bộ thì ẩn hẳn (nhãn nổi cạnh vật làm thay nút Tương tác
    // cố định; layout vẫn giữ chỗ để cụm nút không xô lệch + để nút
    // Còi có chỗ khi lên xe).
    const showInt = ctx.driving;
    this.intBtn?.setVisible(showInt);
    this.intLabel?.setVisible(showInt);
    if (showInt) {
      setCircle(this.intBtn, L.interact, 0x5a4a1f);
      setText(this.intLabel, L.interact.x, L.interact.y,
        fitFontSize('Còi', 12 * (L.interact.r / 34), 2 * L.interact.r - 6), 'Còi');
    }
    // fix-shove: nút XÔ — chỉ khi đi bộ và vừa chỗ (L.shove null khi
    // lái xe / màn thấp cỡ L). Bấm -> phím ảo Space -> shove().
    const showShove = !!L.shove;
    this.shoveBtn?.setVisible(showShove);
    this.shoveLabel?.setVisible(showShove);
    if (showShove && L.shove) {
      setCircle(this.shoveBtn, L.shove, 0x5a3a1f);
      setText(this.shoveLabel, L.shove.x, L.shove.y,
        fitFontSize('Xô', 13 * (L.shove.r / 26), 2 * L.shove.r - 6), 'Xô');
    }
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
      // (eye-fix2) Không đồng bộ hitArea Phaser nữa — nút không dùng
      // setInteractive; hit test thủ công dùng `hits` (đã gán action
      // cho hàng nút ở trên).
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
      // Nhãn ở GIỮA pill (bg giờ origin (0,0) nên góc trên-trái là
      // (def.x, def.y), tâm là +w/2, +h/2).
      const wc = pos(def.x + def.w / 2, def.y + def.h / 2);
      label.setPosition(wc.x, wc.y);
      // fix-interact-loot (A4): pill interact2/3 lấy nhãn ĐỘNG từ mục
      // tương tác [1]/[2] (vd 'Lục xác', 'Mở cửa'); các pill khác dùng
      // nhãn tĩnh như cũ.
      const optIdx = action === 'interact2' ? 1 : action === 'interact3' ? 2 : -1;
      const text =
        optIdx >= 0
          ? shortInteractLabel(
              ctx.interactOptions?.[optIdx]?.kind ?? null,
              ctx.interactOptions?.[optIdx]?.label ?? null,
            )
          : TOUCH_ACTION_LABEL[action];
      // Nhãn pill tự nhỏ chữ cho vừa khung (khung hẹp nhất ở cỡ S).
      label.setFontSize(Math.max(10, Math.round(fitFontSize(text, 13 * (def.h / 38), def.w - 10) * ws)));
      if (label.text !== text) label.setText(text);
      // Tap pill được MapScene xử lý qua hitPillAction() (xem create()).
    }

    // fix-touch-portrait: gợi ý xoay máy KHÔNG còn vẽ ở đây nữa — nó là
    // banner nhỏ của RotateOverlay (hint mode, MapScene điều khiển),
    // tránh 2 gợi ý chồng nhau. rotateHint vẫn giữ trong TouchLayout
    // (check_mobile assert nó có ở portrait) nhưng overlay không vẽ.
  }
}
