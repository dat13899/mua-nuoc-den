// playtime3d.ts — Thời gian chơi thực (wall-clock) kiểu Project Zomboid
// (UI đợt 8: replay). Module thuần: không three, không document, không
// window — chỉ cộng dồn giây + định dạng tiếng Việt + fragment save.
//
// Thiết kế:
// - Cộng dồn wall-clock thật (performance.now ở main3d.animate) chỉ
//   khi đang chơi VÀ thế giới không dừng (isSimPaused: tốc độ 0 /
//   modal Pause / Cài đặt). Mở modal thường (túi, chế tạo, bản đồ...)
//   thì đồng hồ vẫn chạy như Zomboid — giống isSimPaused.
// - Lưu save dưới field optional `playtimeSec` (giây, floor), KHÔNG
//   bump save v5: save cũ thiếu field thì restore về 0, màn Load
//   hiện "—" (phân biệt bằng SaveSlotMeta.playtimeSec === undefined).
// - Chết/thắng không cần cộng thêm: triggerGameOver/triggerWin đọc
//   đúng số đang cộng dồn (animate đã dừng cộng khi modal mở vì
//   gamePhase vẫn 'playing' nhưng isSimPaused... — không, modal chết
//   không phải Pause nên animate vẫn tick; số hiển thị là số lúc gọi
//   trigger, cộng thêm vài ms sau đó không đáng kể và không lưu lại
//   vì save đã xóa).

import { registerSaveFragment, type SaveCtx } from './save3d';

/** Host save của playtime — main3d nối vào bộ đếm live của module. */
export interface PlaytimeSaveHost {
  getPlaytimeSec(): number;
  setPlaytimeSec(s: number): void;
}

/** Chuẩn hóa giây chơi từ save/ngoài vào: chỉ số hữu hạn ≥ 0, floor;
 *  thiếu/lạ → 0 (save cũ không có field). */
export function parsePlaytimeSec(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

/** Định dạng "2 giờ 14 phút" / "45 phút" / "0 phút" (< 1 phút → 0 phút). */
export function formatPlaytimeVi(sec: number): string {
  const s = parsePlaytimeSec(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} giờ ${m} phút` : `${m} phút`;
}

// --- Bộ đếm live (main3d.animate gọi tickPlaytime mỗi frame) --------------
let playtimeSec = 0;
/** Mốc wall-clock (ms) của frame trước; null = chưa có mốc (mới bắt
 *  đầu / vừa resume sau pause / vừa set lại số). */
let lastTickMs: number | null = null;
/** Một frame không cộng quá 5s: tab ẩn thì rAF dừng, lúc quay lại
 *  delta có thể hàng phút — thời gian không chơi không tính. */
const MAX_TICK_GAP_SEC = 5;

export function getPlaytimeSec(): number {
  return playtimeSec;
}

/** Gán lại số giây (khôi phục từ save / autotest đặt mốc). */
export function setPlaytimeSec(s: number): void {
  playtimeSec = parsePlaytimeSec(s);
  lastTickMs = null;
}

/** Về 0 khi bắt đầu nhân vật mới. */
export function resetPlaytime(): void {
  playtimeSec = 0;
  lastTickMs = null;
}

/** Cộng dồn wall-clock từ frame trước tới `nowMs`. `paused` thì
 *  không cộng và xóa mốc (resume không ăn cả quãng pause). */
export function tickPlaytime(nowMs: number, paused: boolean): void {
  if (paused) { lastTickMs = null; return; }
  if (lastTickMs === null) { lastTickMs = nowMs; return; }
  const gap = (nowMs - lastTickMs) / 1000;
  lastTickMs = nowMs;
  if (gap > 0) playtimeSec += Math.min(gap, MAX_TICK_GAP_SEC);
}

/** Fragment save — field optional `playtimeSec`, phase main, đăng ký
 *  cuối registry (sau invpolish). */
export function registerPlaytimeSave(): void {
  registerSaveFragment({
    id: 'playtime', keys: ['playtimeSec'], phase: 'main',
    save: (ctx: SaveCtx) => ({ playtimeSec: Math.floor(ctx.playtime!.getPlaytimeSec()) }),
    restore: (data, ctx) => {
      ctx.playtime!.setPlaytimeSec(parsePlaytimeSec(data.playtimeSec));
    },
  });
}
