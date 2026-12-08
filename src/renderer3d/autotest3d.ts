// Autotest trong game (loop-autotest) — bộ tự kiểm chạy bằng đúng các
// hàm thật của game qua ?debug=1&autotest=<tên|all>.
// File này thuần (không THREE/DOM) để node-check được từ
// scripts/check_autotest3d.mjs; phần lái game (gọi hàm nội bộ
// main3d.ts: cho đồ, mở modal, nhảy ngày, đặt zombie...) nằm trong
// main3d.ts. Kết quả mỗi test là 1 dòng `AUTOTEST <tên>: PASS` hoặc
// `FAIL — lý do`, ghi vào div #autotest-result + console.log.
// Vì sao cần: kiểm mắt bằng browser agent mất ~1 giờ/đợt vì mỗi bước
// đọc màn hình tốn 30–60 giây; autotest chạy hết kịch bản trong 1 lần
// mở trang (vài chục giây) rồi dừng ở màn hình kết quả.

/** Tên các test — thứ tự này cũng là thứ tự chạy của `autotest=all`. */
export const AUTOTEST_NAMES = [
  'radio',
  'e-priority',
  'forage',
  'bicycle',
  'barter',
  'lootrespawn',
  'trader',
  'supplydrop',
  'newgame',
  'door',
  'dog',
  'autosave',
  'city',
  'streets',
  'lights',
  'stealth',
  'multifloor',
  'clothing',
  'pillar2',
  'zombiepop',
] as const;
export type AutotestName = (typeof AUTOTEST_NAMES)[number];

/** Các mốc phát sóng đài Knox trong ngày (giờ game) — khớp RADIO3D. */
export const BROADCAST_SLOTS = [0, 6, 12, 18] as const;

/** Số phút game từ `gameMinutes` tới mốc phát sóng KẾ TIẾP. Đang đúng
 *  trên mốc thì tính mốc sau (tin của mốc hiện tại đã phát khi đồng
 *  hồ chạy qua nó rồi, tua tới đó nữa cũng không phát bù). */
export function minutesToNextBroadcastSlot(gameMinutes: number): number {
  const m = ((Math.floor(gameMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  for (const h of BROADCAST_SLOTS) {
    const target = h * 60;
    if (target > m) return target - m;
  }
  return 24 * 60 - m; // sau 18:00 thì mốc tiếp là 00:00 ngày mai
}

/** Đọc param `autotest` từ query string: null khi không có (không chạy
 *  autotest); 'all' -> toàn bộ test; còn lại là danh sách tên cách
 *  nhau bằng dấu phẩy (tên lạ giữ nguyên để harness báo FAIL). */
export function parseAutotestParam(search: string): string[] | null {
  const raw = new URLSearchParams(search).get('autotest');
  if (raw === null) return null;
  const v = raw.trim();
  if (v === '' || v.toLowerCase() === 'all') return [...AUTOTEST_NAMES];
  return v.split(',').map((s) => s.trim()).filter((s) => s.length > 0);
}

/** 1 dòng kết quả — đúng format div #autotest-result + console.log
 *  đọc được trên 1 màn hình. */
export function formatAutotestLine(name: string, ok: boolean, detail = ''): string {
  return ok ? `AUTOTEST ${name}: PASS` : `AUTOTEST ${name}: FAIL — ${detail || 'không rõ lý do'}`;
}
