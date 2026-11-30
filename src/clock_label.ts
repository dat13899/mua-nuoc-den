// Dai dong ho (waveTitle) chi du ~2 dong trong khung 360px (Be Vietnam Pro 700
// 20px, letter-spacing 0.08em: do that ~12,3px/ky tu -> 2 dong ~54 ky tu).
// Rut gon nhan day du (clockLabelFull, xem o man tam dung) thanh dai HUD:
// toi da 3 su kien, phan thua gom vao +N, nhan trang thai rut gon, bo
// "ĐỔI MÙA SAU… ĐÊM", cat bot su kien cho toi khi vua ngan sach ky tu.
// Logic thuan de check_clock_label.ts test truc tiep (audit 4.7).
export const HUD_CLOCK_MAX_CHARS = 52;

/** Mot muc cua dai dong ho co phai nhan trang thai (khong phai su kien) khong. */
export function isClockStatusPart(p: string): boolean {
  return /^(VÔ TẬN|KHÔ|LŨ|BÃO|ĐỔI MÙA|NƯỚC |ỐM ×|CỒN CÁT|BÙA ×|KHO )/.test(p);
}

/** Rut gon 1 nhan trang thai cho dai HUD; tra null neu muc nay bo han. */
export function shortClockStatusPart(p: string): string | null {
  if (p.startsWith('ĐỔI MÙA')) return null;
  if (p === 'NƯỚC RÒNG') return 'RÒNG';
  if (p === 'NƯỚC LỚN') return 'LỚN';
  if (p === 'NƯỚC ĐANG LÊN') return 'LÊN';
  if (p === 'NƯỚC ĐANG RÚT') return 'RÚT';
  const kho = /^KHO (\d+) LON$/.exec(p);
  if (kho) return `KHO ${kho[1]}`;
  return p;
}

export function shortenClockLabel(full: string): string {
  const parts = full.split(' · ');
  const head = parts[0];
  const statusParts: string[] = [];
  for (const p of parts.slice(1)) {
    if (!isClockStatusPart(p)) continue;
    const s = shortClockStatusPart(p);
    if (s !== null) statusParts.push(s);
  }
  const eventParts = parts.slice(1).filter((p) => !isClockStatusPart(p));
  let shownEvents = eventParts.slice(0, 3);
  let hiddenCount = eventParts.length - shownEvents.length;
  const build = () =>
    [head, ...shownEvents, ...(hiddenCount > 0 ? [`+${hiddenCount}`] : []), ...statusParts].join(' · ');
  while (shownEvents.length > 0 && build().length > HUD_CLOCK_MAX_CHARS) {
    shownEvents = shownEvents.slice(0, -1);
    hiddenCount++;
  }
  // Trang thai chong chat (vo tan + om + con cat + bua + kho) van co the vuot
  // 2 dong khi het su kien de cat: bo bot muc trang thai tu cuoi (kem quan
  // trong nhat truoc), giu lai it nhat 1 muc; ban day du van o man tam dung.
  while (statusParts.length > 1 && build().length > HUD_CLOCK_MAX_CHARS) {
    statusParts.pop();
  }
  return build();
}
