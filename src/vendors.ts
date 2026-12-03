// Gánh rong ghé sân làng buổi sáng/chiều/trưa (vòng 38-44): bà bán vé số,
// bà bán xôi, bà bán cháo gà, chú bán cà phê sữa đá, chú bán hủ tiếu gõ,
// chú bán bánh mì, chú bán kem ống.
//
// Trước đây mỗi gánh là 2 field riêng trên Game (vị trí + ngày đã mua) cộng
// 7 khối spawn xoắn ốc giống hệt nhau, 7 khối tương tác giống hệt nhau và 7
// nhánh prompt giống hệt nhau rải khắp game.ts — giờ gom thành một bảng dữ
// liệu VENDOR_DEFS + một VendorSystem xử lý chung. Thêm một gánh mới chỉ cần
// thêm một dòng vào VENDOR_DEFS (xem ví dụ ở cuối file).
import type { Player } from './player';
import type { DeltaWorld } from './delta_world';
import type { ParticleSystem } from './particles';
import type { SoundManager } from './audio';

export type VendorId = 'lotteryLady' | 'xoiLady' | 'chaoGa' | 'caPhe' | 'huTieu' | 'banhMi' | 'kemOng';

export interface VendorDef {
  id: VendorId;
  /** Kind trong depth queue (vẽ ở PLAZA_FIGURE_DRAW) */
  kind: number;
  /** Xoắn ốc tìm chỗ đứng quanh sân làng: góc = k * spiralStep + spiralA0 */
  spiralA0: number;
  spiralStep: number;
  /** Chỗ đứng dự phòng khi xoắn ốc 200 vòng không ra chỗ (lệch so với tâm làng) */
  fallback: [number, number];
  /** Cửa giờ ghé làng (time01) */
  window: [number, number];
  /** Giá một lần mua */
  price: number;
  /** Hiệu ứng khi ăn/uống xong (vé số: tất cả 0) */
  belly: number;
  hp: number;
  fear: number;
  heat: number;
  /** Câu thoại nổi (đã mua hôm nay / ngoài giờ / không đủ tiền / mua xong) */
  alreadyMsg: string;
  windowMsg: string;
  poorMsg: string;
  successMsg: string;
  successColor: string;
  /** Nhãn prompt trên màn hình (đã mua / trong giờ / ngoài giờ) */
  promptBought: string;
  promptIn: string;
  promptOut: string;
  /** Màu chấm trên bản đồ */
  dotColor: string;
}

/**
 * Thứ tự tương tác = thứ tự các khối if cũ trong tryDeltaInteract (gánh nào
 * gần trước thì xử lý trước). Đổi thứ tự này là đổi hành vi khi người chơi
 * đứng gần 2 gánh cùng lúc, nên giữ nguyên.
 */
export const VENDOR_DEFS: VendorDef[] = [
  {
    id: 'lotteryLady', kind: 82, spiralA0: 4.4, spiralStep: 2.9, fallback: [80, 30],
    window: [0.3, 0.45], price: 2, belly: 0, hp: 0, fear: 0, heat: 0,
    alreadyMsg: 'Hôm nay mua vé rồi, sáng mai dò số nhé',
    windowMsg: 'Bà bán vé số chỉ ghé buổi chiều thôi, chiều ra sân làng gặp bà',
    poorMsg: 'Mua 1 vé số cần $2 — trong túi không đủ tiền',
    successMsg: 'Mua 1 vé số $2 của bà — sáng mai dò số, trúng độc đắc $50, an ủi $5',
    successColor: '#e8d07a',
    promptBought: 'VÉ SỐ (hôm nay mua rồi — sáng mai dò số)',
    promptIn: 'MUA VÉ SỐ CỦA BÀ ($2/vé — sáng mai dò số, độc đắc $50, an ủi $5)',
    promptOut: 'BÀ BÁN VÉ SỐ (buổi chiều mới ghé làng)',
    dotColor: '#e88ab0',
  },
  {
    id: 'xoiLady', kind: 88, spiralA0: 2.2, spiralStep: 2.5, fallback: [80, -30],
    window: [0.05, 0.3], price: 3, belly: 25, hp: 0, fear: -5, heat: 0,
    alreadyMsg: 'Hôm nay ăn xôi rồi, mai bà lại ghé',
    windowMsg: 'Bà bán xôi chỉ ghé buổi sáng thôi, sáng ra sân làng gặp bà',
    poorMsg: 'Mua 1 gói xôi cần $3 — trong túi không đủ tiền',
    successMsg: 'Ăn gói xôi đậu xanh thơm dẻo: +25 bụng, bớt 5 sợ',
    successColor: '#f0d890',
    promptBought: 'XÔI (hôm nay ăn rồi — mai bà lại ghé)',
    promptIn: 'MUA XÔI CỦA BÀ ($3/gói — ăn +25 bụng, bớt 5 sợ)',
    promptOut: 'BÀ BÁN XÔI (buổi sáng mới ghé làng)',
    dotColor: '#c89030',
  },
  {
    id: 'chaoGa', kind: 85, spiralA0: 4.4, spiralStep: 2.7, fallback: [100, 30],
    window: [0.05, 0.3], price: 4, belly: 30, hp: 10, fear: -5, heat: 0,
    alreadyMsg: 'Hôm nay ăn cháo gà rồi, mai bà lại ghé',
    windowMsg: 'Bà bán cháo gà chỉ ghé buổi sáng thôi, sáng ra sân làng gặp bà',
    poorMsg: 'Mua 1 tô cháo gà cần $4 — trong túi không đủ tiền',
    successMsg: 'Ăn tô cháo gà nóng hổi thơm nức: +30 bụng, +10 máu, bớt 5 sợ',
    successColor: '#f0d8a0',
    promptBought: 'CHÁO GÀ (hôm nay ăn rồi — mai bà lại ghé)',
    promptIn: 'MUA CHÁO GÀ CỦA BÀ ($4/tô — ăn +30 bụng, +10 máu, bớt 5 sợ)',
    promptOut: 'BÀ BÁN CHÁO GÀ (buổi sáng mới ghé làng)',
    dotColor: '#d8a040',
  },
  {
    id: 'caPhe', kind: 86, spiralA0: 1.3, spiralStep: 2.8, fallback: [-80, 30],
    window: [0.05, 0.3], price: 3, belly: 10, hp: 0, fear: -10, heat: 0,
    alreadyMsg: 'Hôm nay uống cà phê rồi, mai chú lại ghé',
    windowMsg: 'Chú bán cà phê chỉ ghé buổi sáng thôi, sáng ra sân làng gặp chú',
    poorMsg: 'Mua 1 ly cà phê sữa đá cần $3 — trong túi không đủ tiền',
    successMsg: 'Uống ly cà phê sữa đá mát lạnh tỉnh cả người: +10 bụng, bớt 10 sợ',
    successColor: '#8a5a2a',
    promptBought: 'CÀ PHÊ SỮA ĐÁ (hôm nay uống rồi — mai chú lại ghé)',
    promptIn: 'MUA CÀ PHÊ SỮA ĐÁ CỦA CHÚ ($3/ly — uống +10 bụng, bớt 10 sợ)',
    promptOut: 'CHÚ BÁN CÀ PHÊ (buổi sáng mới ghé làng)',
    dotColor: '#8a5a2a',
  },
  {
    id: 'huTieu', kind: 84, spiralA0: 4.7, spiralStep: 2.6, fallback: [80, 30],
    window: [0.05, 0.3], price: 4, belly: 35, hp: 0, fear: -5, heat: 0,
    alreadyMsg: 'Hôm nay ăn hủ tiếu rồi, mai chú lại ghé',
    windowMsg: 'Chú bán hủ tiếu chỉ ghé buổi sáng thôi, sáng ra sân làng gặp chú',
    poorMsg: 'Mua 1 tô hủ tiếu cần $4 — trong túi không đủ tiền',
    successMsg: 'Ăn tô hủ tiếu gõ nóng hổi thơm nước lèo: +35 bụng, bớt 5 sợ',
    successColor: '#e8a020',
    promptBought: 'HỦ TIẾU GÕ (hôm nay ăn rồi — mai chú lại ghé)',
    promptIn: 'MUA HỦ TIẾU GÕ CỦA CHÚ ($4/tô — ăn +35 bụng, bớt 5 sợ)',
    promptOut: 'CHÚ BÁN HỦ TIẾU (buổi sáng mới ghé làng)',
    dotColor: '#e8a020',
  },
  {
    id: 'banhMi', kind: 83, spiralA0: 3.3, spiralStep: 2.6, fallback: [-80, -30],
    window: [0.05, 0.3], price: 3, belly: 30, hp: 0, fear: -5, heat: 0,
    alreadyMsg: 'Hôm nay ăn bánh mì rồi, mai chú lại ghé',
    windowMsg: 'Chú bán bánh mì chỉ ghé buổi sáng thôi, sáng ra sân làng gặp chú',
    poorMsg: 'Mua 1 ổ bánh mì cần $3 — trong túi không đủ tiền',
    successMsg: 'Ăn ổ bánh mì giòn rụm thơm bơ: +30 bụng, bớt 5 sợ',
    successColor: '#e8c820',
    promptBought: 'BÁNH MÌ (hôm nay ăn rồi — mai chú lại ghé)',
    promptIn: 'MUA BÁNH MÌ CỦA CHÚ ($3/ổ — ăn +30 bụng, bớt 5 sợ)',
    promptOut: 'CHÚ BÁN BÁNH MÌ (buổi sáng mới ghé làng)',
    dotColor: '#e8c820',
  },
  {
    id: 'kemOng', kind: 87, spiralA0: 6.8, spiralStep: 2.9, fallback: [-80, 30],
    window: [0.2, 0.35], price: 2, belly: 15, hp: 0, fear: -5, heat: -10,
    alreadyMsg: 'Hôm nay ăn kem rồi, mai chú lại ghé',
    windowMsg: 'Chú bán kem ống chỉ ghé buổi trưa thôi, trưa ra sân làng gặp chú',
    poorMsg: 'Mua 1 kem ống cần $2 — trong túi không đủ tiền',
    successMsg: 'Ăn kem ống mát lạnh ngọt lịm: +15 bụng, mát người, bớt 5 sợ',
    successColor: '#a8e8f0',
    promptBought: 'KEM ỐNG (hôm nay ăn rồi — mai chú lại ghé)',
    promptIn: 'MUA KEM ỐNG CỦA CHÚ ($2/cây — ăn +15 bụng, mát người, bớt 5 sợ)',
    promptOut: 'CHÚ BÁN KEM ỐNG (buổi trưa mới ghé làng)',
    dotColor: '#f0a8c8',
  },
];

/**
 * Thứ tự spawn = thứ tự các khối xoắn ốc cũ trong startNewRun. Mỗi gánh tìm
 * chỗ né các gánh đã spawn trước nó (mảng taken), nên đổi thứ tự này là đổi
 * vị trí đứng của các gánh — giữ nguyên.
 */
export const VENDOR_SPAWN_ORDER: VendorId[] = ['lotteryLady', 'kemOng', 'banhMi', 'huTieu', 'caPhe', 'chaoGa', 'xoiLady'];

const DEFS_BY_ID: Record<VendorId, VendorDef> = Object.fromEntries(VENDOR_DEFS.map((d) => [d.id, d])) as Record<VendorId, VendorDef>;

export interface VendorCtx {
  player: Player;
  isNight: boolean;
  time01: number;
  nightNumber: number;
  particles: ParticleSystem;
  sound: SoundManager;
  eat: (n: number) => void;
  heal: (n: number) => void;
  addFear: (n: number) => void;
  addHeat: (n: number) => void;
}

export interface LotteryCtx {
  nightNumber: number;
  player: Player;
  sound: SoundManager;
  particles: ParticleSystem;
}

export class VendorSystem {
  /** Vị trí đứng của từng gánh (null = chưa spawn lượt này) */
  pos: Record<VendorId, { x: number; y: number } | null> = {
    lotteryLady: null, xoiLady: null, chaoGa: null, caPhe: null, huTieu: null, banhMi: null, kemOng: null,
  };
  /** Đêm đã mua của từng gánh (ngày mua 1 lần) — vé số dùng chung ô này làm ngày mua vé */
  day: Record<VendorId, number> = {
    lotteryLady: -1, xoiLady: -1, chaoGa: -1, caPhe: -1, huTieu: -1, banhMi: -1, kemOng: -1,
  };
  /** Ngày Mực đã sủa báo bà bán cháo gà (1 lần/ngày) */
  private chaoGaBarkDay = -1;

  reset(): void {
    for (const d of VENDOR_DEFS) {
      this.pos[d.id] = null;
      this.day[d.id] = -1;
    }
    this.chaoGaBarkDay = -1;
  }

  /** Tìm chỗ đứng cho cả 7 gánh quanh sân làng (gọi trong startNewRun, sau bồ câu, trước chuồng gà). */
  spawnAll(delta: DeltaWorld, taken: ({ x: number; y: number } | null)[]): void {
    for (const id of VENDOR_SPAWN_ORDER) {
      const def = DEFS_BY_ID[id];
      let found: { x: number; y: number } | null = null;
      // Gánh sau đứng xa tâm hơn gánh trước để 7 gánh rải khắp sân thay vì dồn một cụm
      // ở giữa (spiral cũ 60+k*1.5 dồn cả 7 gánh vào ~240 world giữa sân 1240x820,
      // sân càng to càng lộ rõ). Gánh cuối ở ~390 world, vẫn trong sân (nửa sân 620x410).
      const placed = Object.values(this.pos).filter((o) => o).length;
      const baseRx = 60 + placed * 55;
      const baseRy = 45 + placed * 41;
      for (let k = 0; k < 200 && !found; k++) {
        const a = k * def.spiralStep + def.spiralA0;
        const gx = delta.village.x + Math.cos(a) * (baseRx + k * 1.5);
        const gy = delta.village.y + Math.sin(a) * (baseRy + k * 1.2);
        if (delta.depthAt(gx, gy) > 0 || delta.inHouse(gx, gy, 130) || delta.onPath(gx, gy, 15)) continue;
        if (taken.some((o) => o && Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        if (delta.pois.some((o) => Math.hypot(o.x - gx, o.y - gy) < 80)) continue;
        found = { x: gx, y: gy };
      }
      this.pos[id] = found ?? { x: delta.village.x + def.fallback[0], y: delta.village.y + def.fallback[1] };
      taken.push(this.pos[id]);
    }
  }

  /**
   * Bấm E gần một gánh: đã mua hôm nay / ngoài giờ / không đủ tiền / mua xong.
   * Chi tra true khi that su tuong tac (mua xong hoac thieu tien). Ngoai gio
   * hoac da mua hom nay chi hien chu thong bao roi cho E roi xuong cac tuong
   * tac khac (bep lua / gieng / da mai o san lang) — neu khong, ganh dung
   * gan bep se nuot E ca luc ngoai gio, lam quest U0 (nghe ke ben bep, cua
   * so 0.45-0.52, dung luc ve so het gio 0.45) khong bao gio an duoc.
   */
  tryInteract(ctx: VendorCtx): boolean {
    if (ctx.isNight) return false;
    for (const def of VENDOR_DEFS) {
      const pos = this.pos[def.id];
      if (!pos) continue;
      if (Math.hypot(pos.x - ctx.player.x, pos.y - ctx.player.y) >= 50) continue;
      const t = ctx.time01;
      const float = (text: string, color: string) => ctx.particles.spawnFloatingText(text, pos.x, pos.y - 50, color, 11);
      if (this.day[def.id] === ctx.nightNumber) { float(def.alreadyMsg, '#c8b890'); continue; }
      else if (t < def.window[0] || t >= def.window[1]) { float(def.windowMsg, '#c8b890'); continue; }
      // C#5: thieu tien — tieng loi tram.
      else if (ctx.player.cash < def.price) { ctx.sound.playUIError(); float(def.poorMsg, '#f87171'); }
      else {
        ctx.player.cash -= def.price;
        this.day[def.id] = ctx.nightNumber;
        if (def.belly) ctx.eat(def.belly);
        if (def.hp) ctx.heal(def.hp);
        if (def.heat) ctx.addHeat(def.heat);
        if (def.fear) ctx.addFear(def.fear);
        // C#3: mua ban dung tieng keng tien + xac nhan, khong dung arpeggio nhat do.
        ctx.sound.playBuy();
        float(def.successMsg, def.successColor);
      }
      return true;
    }
    return false;
  }

  /** Nhãn prompt E khi đứng gần một gánh (đã mua / trong giờ / ngoài giờ). */
  promptLabel(id: VendorId, time01: number, nightNumber: number): string {
    const def = DEFS_BY_ID[id];
    if (this.day[id] === nightNumber) return def.promptBought;
    if (time01 >= def.window[0] && time01 < def.window[1]) return def.promptIn;
    return def.promptOut;
  }

  /** Chấm gánh rong trên bản đồ (màu trong def). */
  dots(): { x: number; y: number; color: string }[] {
    const out: { x: number; y: number; color: string }[] = [];
    for (const def of VENDOR_DEFS) {
      const p = this.pos[def.id];
      if (p) out.push({ x: p.x, y: p.y, color: def.dotColor });
    }
    return out;
  }

  /** Vòng 44 — cải thiện C: Mực sủa báo bà bán cháo gà ghé sân làng buổi sáng (1 lần/ngày). */
  maybeBarkChaoGa(nightNumber: number): { bark: string; banner: string } | null {
    if (!this.pos.chaoGa || this.chaoGaBarkDay === nightNumber) return null;
    this.chaoGaBarkDay = nightNumber;
    return {
      bark: 'Gâu gâu! Bà bán cháo gà ghé sân làng rồi — $4 một tô nóng hổi, ăn vô no bụng lại hồi máu!',
      banner: '🍲 Bà bán cháo gà ghé sân làng! Mực sủa báo — $4 một tô, ăn +30 bụng, +10 máu.',
    };
  }

  /** Vòng 38 — vé số: sáng hôm sau dò số vé mua chiều qua — 15% độc đắc $50, 35% an ủi $5, còn lại trượt. */
  resolveLottery(ctx: LotteryCtx): void {
    if (this.day.lotteryLady !== ctx.nightNumber - 1) return;
    this.day.lotteryLady = -1;
    const lr = Math.random();
    if (lr < 0.15) {
      ctx.player.cash += 50;
      // C#3/C#4: trung doc dac la phan thuong lon — arpeggio dai, khong phai jingle thanh tich.
      ctx.sound.playQuestReward();
      ctx.particles.spawnFloatingText('Dò số trúng độc đắc! Tờ vé số $2 hóa $50 — cả làng xúm lại chúc mừng', ctx.player.x, ctx.player.y - 120, '#ffd27a', 12);
    } else if (lr < 0.5) {
      ctx.player.cash += 5;
      ctx.sound.playPickup();
      ctx.particles.spawnFloatingText('Dò số trúng an ủi $5 — gỡ lại vốn vé số chiều qua', ctx.player.x, ctx.player.y - 120, '#e8d07a', 11);
    } else {
      ctx.particles.spawnFloatingText('Dò số trượt rồi — tờ vé số chiều qua chỉ là giấy lộn, mai mua lại vận may mới', ctx.player.x, ctx.player.y - 120, '#c8b890', 11);
    }
  }
}

// Ví dụ thêm gánh mới chỉ bằng dữ liệu (không sửa code hệ thống):
//   VENDOR_DEFS.push({
//     id: 'cheBaBa', kind: 96, spiralA0: 5.1, spiralStep: 2.7, fallback: [-100, -30],
//     window: [0.3, 0.45], price: 3, belly: 20, hp: 0, fear: -5, heat: 0,
//     alreadyMsg: 'Hôm nay ăn chè rồi, mai bà lại ghé',
//     windowMsg: 'Bà bán chè ba ba chỉ ghé buổi chiều thôi, chiều ra sân làng gặp bà',
//     poorMsg: 'Mua 1 chén chè cần $3 — trong túi không đủ tiền',
//     successMsg: 'Ăn chén chè ba ba ngọt bùi: +20 bụng, bớt 5 sợ',
//     successColor: '#e8c820',
//     promptBought: 'CHÈ BA BA (hôm nay ăn rồi — mai bà lại ghé)',
//     promptIn: 'MUA CHÈ BA BA CỦA BÀ ($3/chén — ăn +20 bụng, bớt 5 sợ)',
//     promptOut: 'BÀ BÁN CHÈ (buổi chiều mới ghé làng)',
//     dotColor: '#d8a0c0',
//   });
//   VENDOR_SPAWN_ORDER.push('cheBaBa');
//   — và thêm kind 96 vào PLAZA_FIGURE_DRAW (src/plaza_figures.ts) để vẽ bà bán chè.
//   Lưu ý: VendorId là union type nên id mới phải thêm vào union ở trên.
