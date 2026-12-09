// Đổi phím tắt kiểu Project Zomboid (UI đợt 7) — module thuần, không
// THREE/DOM: keymap hành động -> e.code, nhãn hiển thị, validate,
// gán phím (trùng phím thì HOÁN ĐỔI 2 hành động như Zomboid), sanitize.
// Phím hệ thống Esc/Enter/Tab cố định, không gán được; phím Meta
// (Cmd/Win) cũng không gán được vì trình duyệt giữ.
// Mặc định giữ y nguyên 28 phím hiện tại của game — không đổi phím nào.

export type KeyAction =
  | 'moveUp' | 'moveDown' | 'moveLeft' | 'moveRight'
  | 'sprint' | 'sneak' | 'attack' | 'interact'
  | 'inventory' | 'health' | 'skills' | 'craft' | 'quest' | 'timespeed'
  | 'hotbar1' | 'hotbar2' | 'hotbar3' | 'hotbar4' | 'hotbar5'
  | 'floorUp' | 'floorDown'
  | 'barricade' | 'sleep' | 'vehicle' | 'fuel' | 'flashlight' | 'map'
  | 'cameraRotate';

export type Keymap = Record<KeyAction, string>;

export const KEY_ACTION_IDS: KeyAction[] = [
  'moveUp', 'moveDown', 'moveLeft', 'moveRight',
  'sprint', 'sneak', 'attack', 'interact',
  'inventory', 'health', 'skills', 'craft', 'quest', 'timespeed',
  'hotbar1', 'hotbar2', 'hotbar3', 'hotbar4', 'hotbar5',
  'floorUp', 'floorDown',
  'barricade', 'sleep', 'vehicle', 'fuel', 'flashlight', 'map',
  'cameraRotate',
];

export const DEFAULT_KEYMAP: Keymap = {
  moveUp: 'KeyW', moveDown: 'KeyS', moveLeft: 'KeyA', moveRight: 'KeyD',
  sprint: 'ShiftLeft', sneak: 'ControlLeft', attack: 'Space', interact: 'KeyE',
  inventory: 'KeyI', health: 'KeyH', skills: 'KeyK', craft: 'KeyC', quest: 'KeyJ', timespeed: 'KeyT',
  hotbar1: 'Digit1', hotbar2: 'Digit2', hotbar3: 'Digit3', hotbar4: 'Digit4', hotbar5: 'Digit5',
  floorUp: 'PageUp', floorDown: 'PageDown',
  barricade: 'KeyB', sleep: 'KeyZ', vehicle: 'KeyV', fuel: 'KeyR', flashlight: 'KeyF', map: 'KeyM',
  cameraRotate: 'KeyQ',
};

/** Nhóm + nhãn tiếng Việt cho từng hành động (hiện trong Cài đặt). */
export const KEY_ACTIONS: { id: KeyAction; label: string; group: string }[] = [
  { id: 'moveUp', label: 'Đi lên', group: 'Di chuyển' },
  { id: 'moveDown', label: 'Đi xuống', group: 'Di chuyển' },
  { id: 'moveLeft', label: 'Đi sang trái', group: 'Di chuyển' },
  { id: 'moveRight', label: 'Đi sang phải', group: 'Di chuyển' },
  { id: 'sprint', label: 'Chạy', group: 'Chiến đấu & di chuyển' },
  { id: 'sneak', label: 'Lén lút (bật / tắt)', group: 'Chiến đấu & di chuyển' },
  { id: 'attack', label: 'Tấn công / Xô', group: 'Chiến đấu & di chuyển' },
  { id: 'interact', label: 'Tương tác', group: 'Tương tác' },
  { id: 'barricade', label: 'Chắn cửa', group: 'Tương tác' },
  { id: 'vehicle', label: 'Lên / xuống xe', group: 'Tương tác' },
  { id: 'fuel', label: 'Đổ xăng xe', group: 'Tương tác' },
  { id: 'flashlight', label: 'Đèn pin', group: 'Tương tác' },
  { id: 'sleep', label: 'Ngủ', group: 'Tương tác' },
  { id: 'map', label: 'Bản đồ', group: 'Tương tác' },
  { id: 'floorUp', label: 'Lên tầng', group: 'Tương tác' },
  { id: 'floorDown', label: 'Xuống tầng', group: 'Tương tác' },
  { id: 'cameraRotate', label: 'Xoay camera', group: 'Tương tác' },
  { id: 'timespeed', label: 'Xoay tốc độ thời gian', group: 'Tương tác' },
  { id: 'inventory', label: 'Túi đồ', group: 'Mở modal' },
  { id: 'health', label: 'Sức khỏe', group: 'Mở modal' },
  { id: 'skills', label: 'Kỹ năng', group: 'Mở modal' },
  { id: 'craft', label: 'Chế tạo', group: 'Mở modal' },
  { id: 'quest', label: 'Nhật ký nhiệm vụ', group: 'Mở modal' },
  { id: 'hotbar1', label: 'Ô nhanh 1', group: 'Ô nhanh' },
  { id: 'hotbar2', label: 'Ô nhanh 2', group: 'Ô nhanh' },
  { id: 'hotbar3', label: 'Ô nhanh 3', group: 'Ô nhanh' },
  { id: 'hotbar4', label: 'Ô nhanh 4', group: 'Ô nhanh' },
  { id: 'hotbar5', label: 'Ô nhanh 5', group: 'Ô nhanh' },
];

/** Phím hệ thống: Esc đóng modal/pause, Enter xác nhận ở menu/tạo
 *  nhân vật, Tab chuyển focus — không gán cho hành động nào được. */
export const RESERVED_CODES: readonly string[] = ['Escape', 'Enter', 'Tab'];

const BINDABLE_RE = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F([1-9]|1[0-2])|Arrow(Up|Down|Left|Right)|Space|ShiftLeft|ShiftRight|ControlLeft|ControlRight|AltLeft|AltRight|PageUp|PageDown|Home|End|Insert|Delete|CapsLock|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/;

/** Phím này có gán cho hành động được không (loại phím hệ thống /
 *  Meta / mã lạ). */
export function isBindableCode(code: unknown): code is string {
  return typeof code === 'string' && !RESERVED_CODES.includes(code) && BINDABLE_RE.test(code);
}

/** Nhãn ngắn hiện trên nút phím (kbd) trong Cài đặt + hint-line. */
export function keyLabel(code: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `Num ${code.slice(6)}`;
  switch (code) {
    case 'ShiftLeft': case 'ShiftRight': return 'Shift';
    case 'ControlLeft': case 'ControlRight': return 'Ctrl';
    case 'AltLeft': case 'AltRight': return 'Alt';
    case 'ArrowUp': return '↑';
    case 'ArrowDown': return '↓';
    case 'ArrowLeft': return '←';
    case 'ArrowRight': return '→';
    case 'PageUp': return 'PgUp';
    case 'PageDown': return 'PgDn';
    case 'Backquote': return '`';
    case 'Minus': return '-';
    case 'Equal': return '=';
    case 'BracketLeft': return '[';
    case 'BracketRight': return ']';
    case 'Backslash': return '\\';
    case 'Semicolon': return ';';
    case 'Quote': return "'";
    case 'Comma': return ',';
    case 'Period': return '.';
    case 'Slash': return '/';
    default: return code;
  }
}

/** Validate keymap thô (JSON từ localStorage có thể bị sửa tay) về
 *  1 keymap hợp lệ: mã lạ / phím hệ thống → về mặc định của hành
 *  động đó; trùng phím → hành động trước (theo thứ tự KEY_ACTION_IDS)
 *  giữ phím, hành động sau về mặc định — mặc định cũng bị chiếm thì
 *  lấy phím dự phòng chưa dùng. Không throw, luôn đủ 28 hành động,
 *  không bao giờ trùng phím. */
const KEYMAP_FALLBACKS: string[] = [
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
  'Numpad0', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5',
  'Numpad6', 'Numpad7', 'Numpad8', 'Numpad9', 'Home', 'End', 'Insert', 'Delete', 'CapsLock',
];
export function sanitizeKeymap(raw: unknown): Keymap {
  const out: Keymap = { ...DEFAULT_KEYMAP };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const o = raw as Record<string, unknown>;
  const used = new Set<string>();
  for (const a of KEY_ACTION_IDS) {
    const v = o[a];
    if (isBindableCode(v) && !used.has(v)) {
      out[a] = v;
      used.add(v);
      continue;
    }
    if (!used.has(DEFAULT_KEYMAP[a])) {
      out[a] = DEFAULT_KEYMAP[a];
      used.add(DEFAULT_KEYMAP[a]);
      continue;
    }
    const fb = KEYMAP_FALLBACKS.find((c) => !used.has(c));
    out[a] = fb ?? DEFAULT_KEYMAP[a];
    if (fb) used.add(fb);
  }
  return out;
}

/** Gán phím mới cho 1 hành động (trả map mới, không sửa map cũ):
 *  phím đã có hành động khác giữ thì HOÁN ĐỔI 2 hành động (như
 *  Zomboid) và báo lại qua `swappedWith`; gán đúng phím cũ hoặc
 *  phím không gán được thì trả map cũ, `swappedWith` null. */
export function bindKey(map: Keymap, action: KeyAction, code: string): { map: Keymap; swappedWith: KeyAction | null } {
  if (!isBindableCode(code) || map[action] === code) return { map, swappedWith: null };
  const other = (Object.keys(map) as KeyAction[]).find((a) => a !== action && map[a] === code) ?? null;
  const next: Keymap = { ...map, [action]: code };
  if (other) next[other] = map[action];
  return { map: next, swappedWith: other };
}

/** Ô nhanh nào ứng với phím vừa bấm (-1 = không phải phím ô nhanh).
 *  Dùng trong keydown handler thay cho kiểm tra khoảng Digit1–5. */
export function hotbarSlotForCode(map: Keymap, code: string): number {
  const slots: KeyAction[] = ['hotbar1', 'hotbar2', 'hotbar3', 'hotbar4', 'hotbar5'];
  return slots.findIndex((a) => map[a] === code);
}
