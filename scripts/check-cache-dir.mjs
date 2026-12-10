// Thư mục gốc BỀN cho các cache của check (Tầng 2 tốc độ check_all).
//
// /tmp (512MB tmpfs) mất khi reboot + từng đầy ENOSPC làm chết full run
// (tầng 1) — cache cần sống qua reboot nên đặt dưới ~/.cache (XDG;
// /home/hatch bền qua reboot/VM mới, như bản config ssh bền vững).
// Không commit gì thêm (ngoài repo), không động tới file game.
//
// Override: env CHECK_CACHE_DIR (dùng cho test — trỏ cache sang thư
// mục tạm để đo cold/warm mà không động cache thật).
// Fallback: /tmp/mua-nuoc-den-check (best-effort; cache không bao giờ
// được làm fail check — các module dùng root này phải tự fallback
// tính live khi ghi/đọc cache lỗi).
import { homedir, tmpdir } from 'node:os';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

let rootMemo = null;

/** Thư mục gốc cho mọi cache check (plan + bundle). Không bao giờ throw. */
export function getCheckCacheRoot() {
  if (rootMemo) return rootMemo;
  const override = process.env.CHECK_CACHE_DIR;
  if (override) {
    try {
      mkdirSync(override, { recursive: true });
      rootMemo = override;
      return rootMemo;
    } catch { /* rơi xuống các lựa chọn bên dưới */ }
  }
  try {
    const root = join(homedir(), '.cache', 'mua-nuoc-den-check');
    mkdirSync(root, { recursive: true });
    rootMemo = root;
    return rootMemo;
  } catch { /* rơi xuống /tmp */ }
  const fallback = join(tmpdir(), 'mua-nuoc-den-check');
  try { mkdirSync(fallback, { recursive: true }); } catch { /* bỏ qua */ }
  rootMemo = fallback;
  return rootMemo;
}
