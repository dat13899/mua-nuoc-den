// IDEA-BRIDGE — cau go ra ben (chuoi quest C0..C4).
//
// Cau go bac tu lang ra ben song (boardwalk[0] — cai cau go trong delta),
// gay tu dot nuoc den dang. Khac cau khi (cau tre ra bai boi, gop 6 tre,
// tam, 2 mua lu thi gay — game.ts bridgeSite): cau go ra ben la cau chinh,
// vinh vien, ton $ + go, xong mo loi ich that.
//
// Ve bang code tren boardwalk san co (khong sua ground bake): stage 0 ve
// 2 lo thung + van gay + bien bao, stage 1 ve cot + dam doc (dang xay),
// stage 2 ve van moi + lan can + den long + co do. Mau tai dung bang mau
// boardwalk san co (delta_world.ts) + mau den long/nuoc da co trong game.

export type BridgeStage = 0 | 1 | 2;

/** C1: gom du 20 go trong kho lang. */
export const BRIDGE_WOOD_GOAL = 20;
/** C3: dung khung cau. */
export const BRIDGE_FRAME_COST = { cash: 60, wood: 12 } as const;
/** C4: lop mat cau. */
export const BRIDGE_DECK_COST = { cash: 40, wood: 8 } as const;

export interface BridgePier {
  x: number;
  y: number;
  w: number;
  h: number;
}

const snap = (q: number) => Math.round(q / 2) * 2;

/** Dau cau phia lang (dau gan tam lang nhat) — cho dat bien bao + diem E xay. */
export function bridgePierStart(pier: BridgePier, village: { x: number; y: number }): { x: number; y: number } {
  const vertical = pier.h > pier.w;
  if (vertical) {
    const top = { x: pier.x + pier.w / 2, y: pier.y };
    const bottom = { x: pier.x + pier.w / 2, y: pier.y + pier.h };
    return Math.hypot(top.x - village.x, top.y - village.y) < Math.hypot(bottom.x - village.x, bottom.y - village.y) ? top : bottom;
  }
  const left = { x: pier.x, y: pier.y + pier.h / 2 };
  const right = { x: pier.x + pier.w, y: pier.y + pier.h / 2 };
  return Math.hypot(left.x - village.x, left.y - village.y) < Math.hypot(right.x - village.x, right.y - village.y) ? left : right;
}

/** Dau cau phia nuoc (dau xa lang nhat) — cho cam co + den long. */
export function bridgePierEnd(pier: BridgePier, village: { x: number; y: number }): { x: number; y: number } {
  const vertical = pier.h > pier.w;
  if (vertical) {
    const top = { x: pier.x + pier.w / 2, y: pier.y };
    const bottom = { x: pier.x + pier.w / 2, y: pier.y + pier.h };
    return Math.hypot(top.x - village.x, top.y - village.y) >= Math.hypot(bottom.x - village.x, bottom.y - village.y) ? top : bottom;
  }
  const left = { x: pier.x, y: pier.y + pier.h / 2 };
  const right = { x: pier.x + pier.w, y: pier.y + pier.h / 2 };
  return Math.hypot(left.x - village.x, left.y - village.y) >= Math.hypot(right.x - village.x, right.y - village.y) ? left : right;
}

/** Ve trang thai cau len boardwalk (goi trong renderGroundLayer — nam duoi
 *  nguoi dung, nhu van cau goc). vertical = cau doc (h > w), ngang thi xoay. */
export function drawBridgeOverlay(
  ctx: CanvasRenderingContext2D,
  pier: BridgePier,
  village: { x: number; y: number },
  stage: BridgeStage,
  t: number,
  isNight: boolean,
): void {
  const vertical = pier.h > pier.w;
  const len = vertical ? pier.h : pier.w;
  const wid = vertical ? pier.w : pier.h;
  // Toa do doc theo cau (0 = dau lang) — doi chieu neu dau lang o cuoi rect.
  const start = bridgePierStart(pier, village);
  const flip = vertical ? start.y > pier.y + pier.h / 2 : start.x > pier.x + pier.w / 2;
  // Diem doc cau tai khoang cach s tu dau lang (tra ve x, y tam cau).
  const at = (s: number): { x: number; y: number } => {
    const d = flip ? len - s : s;
    return vertical
      ? { x: pier.x + pier.w / 2, y: pier.y + d }
      : { x: pier.x + d, y: pier.y + pier.h / 2 };
  };
  // Ve 1 doan doc cau: rect ngang doc theo huong cau, rong = w, dai = l.
  const seg = (s: number, l: number, w: number, color: string) => {
    const c = at(s + l / 2);
    ctx.fillStyle = color;
    if (vertical) ctx.fillRect(snap(c.x - w / 2), snap(c.y - l / 2), snap(w), snap(l));
    else ctx.fillRect(snap(c.x - l / 2), snap(c.y - w / 2), snap(l), snap(w));
  };
  // Ve 1 cot vuong goc cau tai khoang cach s, lech ngang off.
  const post = (s: number, off: number, w: number, h: number, color: string) => {
    const c = at(s);
    ctx.fillStyle = color;
    if (vertical) ctx.fillRect(snap(c.x + off - w / 2), snap(c.y - h / 2), snap(w), snap(h));
    else ctx.fillRect(snap(c.x - h / 2), snap(c.y + off - w / 2), snap(h), snap(w));
  };

  if (stage === 0) {
    // --- Cau gay: 2 lo thung giua cau + van gay nghieng + bien bao o dau lang.
    for (const frac of [0.38, 0.66]) {
      const s = len * frac;
      // Lo nuoc toi (van mat hoan toan).
      seg(s - 13, 26, wid - 4, '#12261f');
      // Dau van gay: 2 tam van nghieng 2 ben lo.
      seg(s - 18, 8, wid - 6, '#8a6a34');
      seg(s + 10, 8, wid - 6, '#9a7550');
      // Vun van roi xuong nuoc ben canh lo.
      const c = at(s + 30);
      ctx.fillStyle = '#6a5028';
      if (vertical) ctx.fillRect(snap(c.x - wid / 2 + 4), snap(c.y), 10, 3);
      else ctx.fillRect(snap(c.x), snap(c.y - wid / 2 + 4), 3, 10);
    }
    // Bien bao nghieng o dau cau: cot + bang (van sang vien toi + dau X do).
    const b = at(10);
    ctx.fillStyle = '#3b2a1c';
    if (vertical) ctx.fillRect(snap(b.x + wid / 2 - 2), snap(b.y - 22), 3, 24);
    else ctx.fillRect(snap(b.x - 22), snap(b.y + wid / 2 - 2), 24, 3);
    ctx.fillStyle = '#c9a77a';
    if (vertical) ctx.fillRect(snap(b.x - wid / 2 - 2), snap(b.y - 34), 16, 12);
    else ctx.fillRect(snap(b.x - 34), snap(b.y - wid / 2 - 2), 12, 16);
    ctx.fillStyle = '#d94a38';
    if (vertical) {
      ctx.fillRect(snap(b.x - wid / 2 + 1), snap(b.y - 33), 2, 10);
      ctx.fillRect(snap(b.x - wid / 2 + 10), snap(b.y - 33), 2, 10);
    } else {
      ctx.fillRect(snap(b.x - 33), snap(b.y - wid / 2 + 1), 10, 2);
      ctx.fillRect(snap(b.x - 33), snap(b.y - wid / 2 + 10), 10, 2);
    }
    return;
  }

  if (stage === 1) {
    // --- Dang xay: cot + dam doc 2 ben (khung cau), chua lop van moi.
    for (let s = 16; s < len - 8; s += 48) {
      post(s, -wid / 2 + 3, 4, 14, '#3b2a1c');
      post(s, wid / 2 - 3, 4, 14, '#3b2a1c');
    }
    // Dam doc 2 ben (lech ngang).
    const c0 = at(8);
    const c1 = at(len - 8);
    ctx.fillStyle = '#8a6a34';
    if (vertical) {
      ctx.fillRect(snap(c0.x - wid / 2 + 2), snap(c0.y), 4, snap(c1.y - c0.y));
      ctx.fillRect(snap(c0.x + wid / 2 - 6), snap(c0.y), 4, snap(c1.y - c0.y));
    } else {
      ctx.fillRect(snap(c0.x), snap(c0.y - wid / 2 + 2), snap(c1.x - c0.x), 4);
      ctx.fillRect(snap(c0.x), snap(c0.y + wid / 2 - 6), snap(c1.x - c0.x), 4);
    }
    // 2 van cheo (X) o dau cau — dau hieu dang thi cong.
    const b = at(14);
    ctx.fillStyle = '#c9a77a';
    if (vertical) {
      ctx.fillRect(snap(b.x - 8), snap(b.y - 4), 16, 3);
      ctx.fillRect(snap(b.x - 8), snap(b.y + 2), 16, 3);
    } else {
      ctx.fillRect(snap(b.x - 4), snap(b.y - 8), 3, 16);
      ctx.fillRect(snap(b.x + 2), snap(b.y - 8), 3, 16);
    }
    return;
  }

  // --- Cau xong: van moi sang hon + lan can 2 ben + 2 den long + co do o dau nuoc.
  for (let s = 4; s < len - 4; s += 8) {
    seg(s, 6, wid - 2, ((s / 8) | 0) % 3 === 0 ? '#a9845c' : '#9a7550');
  }
  // Lan can: cot + tay vin 2 ben.
  for (let s = 12; s < len - 6; s += 40) {
    post(s, -wid / 2 + 2, 3, 12, '#6a5028');
    post(s, wid / 2 - 2, 3, 12, '#6a5028');
  }
  const r0 = at(6);
  const r1 = at(len - 6);
  ctx.fillStyle = '#8a6a34';
  if (vertical) {
    ctx.fillRect(snap(r0.x - wid / 2 + 1), snap(r0.y - 12), 3, snap(r1.y - r0.y + 24));
    ctx.fillRect(snap(r0.x + wid / 2 - 4), snap(r0.y - 12), 3, snap(r1.y - r0.y + 24));
  } else {
    ctx.fillRect(snap(r0.x - 12), snap(r0.y - wid / 2 + 1), snap(r1.x - r0.x + 24), 3);
    ctx.fillRect(snap(r0.x - 12), snap(r0.y + wid / 2 - 4), snap(r1.x - r0.x + 24), 3);
  }
  // Den long 2 ben giua cau — dem thi co quang mo.
  const flick = 0.8 + 0.2 * Math.sin(t * 3);
  for (const s of [len * 0.3, len * 0.7]) {
    const c = at(s);
    for (const off of [-wid / 2 + 2, wid / 2 - 2]) {
      const px = vertical ? c.x + off : c.x;
      const py = vertical ? c.y - 14 : c.y + off;
      if (isNight) {
        ctx.fillStyle = `rgba(240, 192, 64, ${0.14 * flick})`;
        ctx.beginPath();
        ctx.arc(snap(px), snap(py - 4), 16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#3b2a1c';
      ctx.fillRect(snap(px - 1), snap(py - 14), 2, 10);
      ctx.fillStyle = '#f0c040';
      ctx.fillRect(snap(px - 3), snap(py - 12), 6, 8);
      ctx.fillStyle = '#d94a38';
      ctx.fillRect(snap(px - 3), snap(py - 13), 6, 2);
    }
  }
  // Co do o dau nuoc.
  const e = bridgePierEnd(pier, village);
  ctx.fillStyle = '#3b2a1c';
  ctx.fillRect(snap(e.x - 1), snap(e.y - 26), 2, 26);
  ctx.fillStyle = '#d94a38';
  ctx.fillRect(snap(e.x + 1), snap(e.y - 26), 12, 8);
  ctx.fillRect(snap(e.x + 1), snap(e.y - 26), 8, 5);
}
