// GĐ36 (1/3) — Giao thức Co-op 2–4 người: kiểu tin nhắn, mã phòng, mã hoá/giải mã
// có kiểm tra chặt (server KHÔNG tin client). Pure TypeScript, dùng chung client + Worker.

export const MAX_PLAYERS = 4;
export const MAX_RAW_BYTES = 16 * 1024;
export const MAX_NAME_LEN = 16;
export const COORD_LIMIT = 5000;

// Không có I, L, O, 0, 1 để tránh đọc nhầm khi đọc mã qua điện thoại.
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LEN = 4;

export const QUICK_CHATS = {
  help: 'Cứu với!',
  get_in: 'Lên xe!',
  zombies: 'Có zombie!',
  need_bandage: 'Cần băng!',
  follow: 'Theo tôi!',
  clear: 'An toàn rồi.',
} as const;
export type QuickChatId = keyof typeof QUICK_CHATS;

export interface PlayerView {
  id: number;
  name: string;
  x: number;
  y: number;
  fx: number;
  fy: number;
  hp: number;
  moving: boolean;
}

// client -> server
export type ClientMsg =
  | { t: 'hello'; name: string }
  | { t: 'pos'; x: number; y: number; fx: number; fy: number; hp: number; moving: boolean }
  | { t: 'chat'; id: QuickChatId }
  | { t: 'heal'; target: number }
  | { t: 'snap'; data: unknown } // chỉ host gửi: snapshot mô phỏng (zombie, cửa, xe...)
  | { t: 'act'; data: unknown }; // peer gửi: hành động để host xử lý

// server -> client
export type ServerMsg =
  | { t: 'welcome'; you: number; host: number; code: string; players: PlayerView[] }
  | { t: 'joined'; player: PlayerView }
  | { t: 'left'; id: number }
  | { t: 'host'; id: number }
  | { t: 'state'; players: PlayerView[] }
  | { t: 'chat'; from: number; id: QuickChatId }
  | { t: 'heal'; from: number; to: number }
  | { t: 'snap'; data: unknown }
  | { t: 'act'; from: number; data: unknown }
  | { t: 'error'; reason: 'full' | 'bad_code' | 'bad_msg' };

export function isValidRoomCode(code: unknown): code is string {
  if (typeof code !== 'string' || code.length !== ROOM_CODE_LEN) return false;
  for (const ch of code) if (!ROOM_CODE_ALPHABET.includes(ch)) return false;
  return true;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function randomRoomCode(rng: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < ROOM_CODE_LEN; i++) {
    s += ROOM_CODE_ALPHABET[Math.floor(rng() * ROOM_CODE_ALPHABET.length) % ROOM_CODE_ALPHABET.length];
  }
  return s;
}

export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Người chơi';
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, MAX_NAME_LEN);
  return clean.length > 0 ? clean : 'Người chơi';
}

function num(v: unknown, lo: number, hi: number): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.max(lo, Math.min(hi, v));
}

/** Parse + validate a client message. Returns null for anything malformed. */
export function decodeClient(raw: string): ClientMsg | null {
  if (typeof raw !== 'string' || raw.length > MAX_RAW_BYTES) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'hello':
      return { t: 'hello', name: sanitizeName(o.name) };
    case 'pos': {
      const x = num(o.x, -COORD_LIMIT, COORD_LIMIT);
      const y = num(o.y, -COORD_LIMIT, COORD_LIMIT);
      const fx = num(o.fx, -1, 1);
      const fy = num(o.fy, -1, 1);
      const hp = num(o.hp, 0, 100);
      if (x === null || y === null || fx === null || fy === null || hp === null) return null;
      return { t: 'pos', x, y, fx, fy, hp, moving: o.moving === true };
    }
    case 'chat':
      return typeof o.id === 'string' && Object.prototype.hasOwnProperty.call(QUICK_CHATS, o.id)
        ? { t: 'chat', id: o.id as QuickChatId }
        : null;
    case 'heal': {
      const target = num(o.target, 0, 1e6);
      return target === null ? null : { t: 'heal', target: Math.floor(target) };
    }
    case 'snap':
      return 'data' in o ? { t: 'snap', data: o.data } : null;
    case 'act':
      return 'data' in o ? { t: 'act', data: o.data } : null;
    default:
      return null;
  }
}

export function encodeServer(msg: ServerMsg): string {
  return JSON.stringify(msg);
}

export function encodeClient(msg: ClientMsg): string {
  return JSON.stringify(msg);
}

/** Parse a server message on the client; null if malformed (never throws). */
export function decodeServer(raw: string): ServerMsg | null {
  if (typeof raw !== 'string' || raw.length > MAX_RAW_BYTES * 4) return null;
  try {
    const m = JSON.parse(raw) as { t?: unknown };
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return null;
    return m as ServerMsg;
  } catch {
    return null;
  }
}
