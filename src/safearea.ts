/**
 * safearea.ts — vùng an toàn màn hình (notch, home indicator, mép cử chỉ).
 *
 * uiux-fix (5): các nút cảm ứng trước đây neo cách mép một lề cố định
 * 14px, nên trên điện thoại có notch / home indicator / thanh cử chỉ
 * chúng vẫn bị sát mép hoặc bị hệ thống che. Module này thuần, test
 * được, không phụ thuộc Phaser:
 *
 *   probeSafeInsets() — đọc insets thật của thiết bị qua CSS
 *     env(safe-area-inset-*) bằng một div thăm dò ẩn (chỉ khi có DOM;
 *     trong Node / test trả về toàn 0).
 *   fallbackInsets() — bảng bảo thủ theo loại thiết bị + hướng màn,
 *     dùng khi probe không đọc được (trình duyệt cũ, WebView không
 *     hỗ trợ env(), hoặc meta viewport thiếu viewport-fit=cover).
 *   resolveSafeInsets() — probe trước, fallback sau (chỉ khi có cảm
 *     ứng — máy tính không có notch nên không cần lề thêm).
 *
 * Để env() trả giá trị thật, index.html phải có viewport-fit=cover
 * (đã thêm cùng lượt sửa này); thiếu nó thì env() luôn trả 0 và ta
 * rơi về fallback bảo thủ.
 */

export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const ZERO_INSETS: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

export type DeviceKind = 'ios' | 'android' | 'desktop';

/** Đoán loại thiết bị từ user agent; không có navigator thì 'desktop'. */
export function detectPlatform(ua?: string): DeviceKind {
  const s = (ua ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')).toLowerCase();
  if (/iphone|ipad|ipod|ios/.test(s)) return 'ios';
  if (/android/.test(s)) return 'android';
  return 'desktop';
}

/**
 * Đọc insets thật qua CSS env(). Tạo một div thăm dò cố định với
 * padding env(...) rồi đọc computed style — cách chuẩn để lấy
 * safe-area-inset-* từ trình duyệt mà không cần viewport meta nào
 * khác. Trả về toàn 0 khi không có DOM hoặc env() không hỗ trợ.
 */
export function probeSafeInsets(doc?: Document): SafeInsets {
  try {
    const d: Document | undefined = doc ?? (typeof document !== 'undefined' ? document : undefined);
    if (!d || !d.body) return { ...ZERO_INSETS };
    const el = d.createElement('div');
    el.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;' +
      'padding-top:env(safe-area-inset-top,0px);' +
      'padding-right:env(safe-area-inset-right,0px);' +
      'padding-bottom:env(safe-area-inset-bottom,0px);' +
      'padding-left:env(safe-area-inset-left,0px);';
    d.body.appendChild(el);
    const cs = d.defaultView?.getComputedStyle(el);
    const n = (v: string | undefined): number => {
      const x = parseFloat(v ?? '');
      return Number.isFinite(x) ? Math.max(0, Math.round(x)) : 0;
    };
    const out: SafeInsets = {
      top: n(cs?.paddingTop),
      right: n(cs?.paddingRight),
      bottom: n(cs?.paddingBottom),
      left: n(cs?.paddingLeft),
    };
    el.remove();
    return out;
  } catch {
    return { ...ZERO_INSETS };
  }
}

/**
 * Fallback bảo thủ khi probe trả 0 (không đọc được env): số lấy theo
 * guideline của Apple / Android cho thiết bị có notch / home indicator.
 * Desktop trả 0 — không có vùng cấm hệ thống.
 */
export function fallbackInsets(kind: DeviceKind, portrait: boolean): SafeInsets {
  if (kind === 'ios') {
    return portrait
      ? { top: 44, right: 0, bottom: 34, left: 0 }
      : { top: 0, right: 44, bottom: 21, left: 44 };
  }
  if (kind === 'android') {
    return portrait
      ? { top: 28, right: 0, bottom: 24, left: 0 }
      : { top: 0, right: 0, bottom: 16, left: 0 };
  }
  return { ...ZERO_INSETS };
}

/** Probe trước, fallback sau. Máy tính (không cảm ứng) luôn trả 0. */
export function resolveSafeInsets(
  hasTouch: boolean,
  W: number,
  H: number,
  kind: DeviceKind = detectPlatform(),
  probed?: SafeInsets,
): SafeInsets {
  if (!hasTouch) return { ...ZERO_INSETS };
  const p = probed ?? probeSafeInsets();
  if (p.top > 0 || p.right > 0 || p.bottom > 0 || p.left > 0) return p;
  return fallbackInsets(kind, H > W);
}

/** Lề tối thiểu cho một cạnh: không bao giờ nhỏ hơn lề gốc 14px. */
export function edgeMargin(inset: number, base = 14): number {
  return Math.max(base, inset);
}
