// Quái vật cổ tích: the night boss on the river maps is drawn at random from Vietnamese folk tales.
// Each one keeps the river boss's charge as its base and adds the trick its tale is known for, plus
// a weakness the tale hints at. Game owns the abilities (folkUpdate); this file holds the roster,
// the per-boss state and the drawing.

export type FolkId = 'CHAN_TINH' | 'DAI_BANG' | 'THUY_TINH' | 'HO_TINH' | 'NGU_TINH' | 'MOC_TINH' | 'ONG_BA_MUOI';

export interface FolkDef {
  name: string;
  tale: string;
  /** read out when it rises */
  story: string;
  /** what the tale says beats it, shown after the story */
  hint: string;
  /** read out when it falls */
  moral: string;
  hp: number;
  speed: number;
}

export const FOLK: Record<FolkId, FolkDef> = {
  CHAN_TINH: {
    name: 'CHẰN TINH',
    tale: 'Thạch Sanh',
    story: 'Ngày xưa Chằn Tinh ở gốc đa đầu làng, mỗi năm bắt một người ăn thịt. Nước đen dâng, nó lại thức dậy, bẻ đá núi mà ném.',
    hint: 'Thạch Sanh chém Chằn Tinh bằng búa: dao rựa đánh nó đau gấp đôi.',
    moral: 'Chằn Tinh gục. Ở hiền thì gặp lành, như chàng Thạch Sanh ngày trước.',
    hp: 1.1,
    speed: 0.9,
  },
  DAI_BANG: {
    name: 'ĐẠI BÀNG TINH',
    tale: 'Thạch Sanh',
    story: 'Con đại bàng từng quắp công chúa bay về hang. Đêm nay nó lượn trên làng, bóng nó che cả ánh trăng.',
    hint: 'Nó chỉ đáp xuống khi lao vô vồ người. Né cái bóng dưới đất, rồi bắn lúc nó đứng.',
    moral: 'Đại Bàng Tinh rơi xuống sông. Cây cung của Thạch Sanh vẫn còn đó.',
    hp: 0.85,
    speed: 1.1,
  },
  THUY_TINH: {
    name: 'THỦY TINH',
    tale: 'Sơn Tinh Thủy Tinh',
    story: 'Thủy Tinh cưới hụt Mỵ Nương, năm nào cũng dâng nước đánh Sơn Tinh. Năm nay nó tìm tới làng mình, nước sông lên theo từng bước.',
    hint: 'Nước dâng bao nhiêu núi cao bấy nhiêu: đứng trên gò cao mà bắn, nó đau gấp rưỡi.',
    moral: 'Thủy Tinh rút về biển. Nước cũng rút theo, như mỗi năm Sơn Tinh vẫn thắng.',
    hp: 1.2,
    speed: 0.85,
  },
  HO_TINH: {
    name: 'HỒ TINH CHÍN ĐUÔI',
    tale: 'Lạc Long Quân',
    story: 'Con cáo chín đuôi sống ngàn năm, hóa người dụ dỗ dân làng. Lạc Long Quân từng đánh nó ba ngày ba đêm.',
    hint: 'Nó hóa ra nhiều con: con thật mới có bóng dưới chân, và Mực sủa đúng con thật.',
    moral: 'Hồ Tinh hiện nguyên hình rồi tan. Chỗ đó về sau gọi là Hồ Tây.',
    hp: 0.9,
    speed: 1.15,
  },
  NGU_TINH: {
    name: 'NGƯ TINH',
    tale: 'Lạc Long Quân',
    story: 'Ngư Tinh mình dài năm mươi trượng, há miệng nuốt thuyền bè. Đêm nay nó ngoi lên trong con sông trước làng.',
    hint: 'Nó chỉ trồi lên khi mình đứng gần mé nước. Tránh xa bờ thì nó phải bò lên cạn, chậm rì.',
    moral: 'Ngư Tinh chìm hẳn, khúc đuôi trôi dạt vô bãi. Sông lại hiền.',
    hp: 1,
    speed: 1,
  },
  MOC_TINH: {
    name: 'MỘC TINH',
    tale: 'Lạc Long Quân',
    story: 'Cây chiên đàn ngàn năm thành tinh, rễ bò đi bắt người. Nước đen thấm vô gốc, nó đi lững thững về phía làng.',
    hint: 'Cây gặp lửa thì cháy: đốt nó, nó đau gấp đôi. Coi chừng rễ trồi dưới chân.',
    moral: 'Mộc Tinh cháy rụi thành than. Tro nó bón cho ruộng mùa sau.',
    hp: 1.3,
    speed: 0.55,
  },
  ONG_BA_MUOI: {
    name: 'ÔNG BA MƯƠI',
    tale: 'Trí khôn của ta đây',
    story: 'Con cọp từng hỏi anh nông dân trí khôn để đâu, bị trói vô gốc cây đốt cho vằn mình. Nó chưa quên mối thù, rình trong bóng tối.',
    hint: 'Cọp sợ lửa từ hồi đó: đứng gần đèn, đuốc mà bắn, nó đau hơn và chần chừ không vồ.',
    moral: 'Ông Ba Mươi bỏ chạy vô rừng, vằn trên lưng còn khét mùi lửa.',
    hp: 0.95,
    speed: 1.35,
  },
};
export const FOLK_ORDER = Object.keys(FOLK) as FolkId[];

/** Per-boss state for its trick */
export interface FolkState {
  id: FolkId;
  t: number;
  /** cooldown to the next trick */
  cd: number;
  phase: 'GROUND' | 'AIR' | 'DIVE' | 'UNDER' | 'UP';
  tx: number;
  ty: number;
  /** a high-in-the-air height (eagle) */
  alt: number;
}

export function renderFolkBoss(ctx: CanvasRenderingContext2D, x: number, y: number, s: FolkState, face: number, hurt: boolean, charging: boolean, time: number, decoy = false) {
  const X = Math.round(x / 2) * 2;
  const Y = Math.round(y / 2) * 2;
  const r = (c: string, rx: number, ry: number, w: number, h: number) => {
    ctx.fillStyle = hurt ? '#ffffff' : c;
    ctx.fillRect(face > 0 ? X + rx : X - rx - w, Y + ry, w, h);
  };
  const shadow = (w: number) => {
    if (decoy) return;
    ctx.fillStyle = 'rgba(10, 8, 6, 0.4)';
    ctx.fillRect(X - w / 2, Y - 4, w, 8);
  };
  const O = '#140c08';
  const bob = Math.round(Math.sin(time * 4)) * 2;
  switch (s.id) {
    case 'CHAN_TINH': {
      // a hulking ogre with a snake's tail, tusks and a club of driftwood
      shadow(80);
      for (let i = 0; i < 8; i++) r('#3a5a3a', -30 - i * 6, -10 + Math.round(Math.sin(time * 3 + i) * 3), 8, 8);
      r(O, -24, -20, 18, 20);
      r(O, 6, -20, 18, 20);
      r('#5a4a3a', -22, -18, 14, 18);
      r('#5a4a3a', 8, -18, 14, 18);
      r(O, -30, -86 + bob, 60, 70);
      r('#6a7a4a', -28, -84 + bob, 56, 66);
      r('#8a9a5a', -28, -84 + bob, 18, 66);
      r('#4a2a1a', -26, -40 + bob, 52, 10);
      r(O, -18, -116 + bob, 40, 34);
      r('#7a8a52', -16, -114 + bob, 36, 30);
      r('#e8402a', 6, -104 + bob, 6, 4);
      r('#e8402a', -6, -104 + bob, 6, 4);
      r('#f0ead8', 0, -92 + bob, 4, 8);
      r('#f0ead8', 12, -92 + bob, 4, 8);
      r('#3a2a1a', -18, -122 + bob, 40, 8);
      // club
      r('#5a3a1a', 28, -96 + bob, 10, 70);
      r('#6a4a24', 24, -110 + bob, 18, 20);
      break;
    }
    case 'DAI_BANG': {
      // in the air: only its shadow on the ground, the bird drawn high above
      const a = s.alt;
      ctx.fillStyle = 'rgba(10, 8, 6, 0.45)';
      const sw = Math.round(90 - a * 0.12);
      ctx.fillRect(X - sw / 2, Y - 6, sw, 12);
      const fy = Y - 70 - a;
      const flap = Math.round(Math.sin(time * (s.phase === 'DIVE' ? 2 : 9)) * 14);
      const rr = (c: string, rx: number, ry: number, w: number, h: number) => {
        ctx.fillStyle = hurt ? '#ffffff' : c;
        ctx.fillRect(face > 0 ? X + rx : X - rx - w, fy + ry, w, h);
      };
      for (let k = 0; k < 6; k++) {
        rr('#4a3420', -70 + k * 8, -flap * (1 - k / 6) - 4, 10, 8);
        rr('#4a3420', 20 + k * 8, -flap * (k / 6) - 4, 10, 8);
      }
      rr('#2a1c10', -74, -flap - 6, 8, 6);
      rr('#2a1c10', 66, -flap - 6, 8, 6);
      rr(O, -22, -14, 44, 26);
      rr('#6a4a2a', -20, -12, 40, 22);
      rr('#e8e0c8', 14, -20, 14, 14);
      rr('#e8b030', 26, -14, 8, 4);
      rr('#e82a1a', 20, -16, 2, 2);
      rr('#3a2a1a', -34, -6, 14, 10);
      rr('#e8b030', -4, 10, 4, 8);
      rr('#e8b030', 6, 10, 4, 8);
      break;
    }
    case 'THUY_TINH': {
      // the water lord: a robed figure rising out of a swirl, crowned, a trident, water pouring off him
      shadow(70);
      for (let i = 0; i < 12; i++) {
        const a = time * 3 + i * 0.52;
        ctx.fillStyle = i % 2 ? '#5a9ab8' : '#8ac8e0';
        ctx.fillRect(Math.round(X + Math.cos(a) * 36), Math.round(Y - 4 + Math.sin(a) * 10), 4, 4);
      }
      r(O, -22, -76 + bob, 44, 74);
      r('#2a5a7a', -20, -74 + bob, 40, 72);
      r('#3a7a9a', -20, -74 + bob, 12, 72);
      r('#c8a040', -20, -50 + bob, 40, 4);
      r(O, -14, -100 + bob, 28, 26);
      r('#a8c8c8', -12, -98 + bob, 24, 22);
      r('#1a3a4a', 2, -90 + bob, 4, 4);
      r('#1a3a4a', -8, -90 + bob, 4, 4);
      r('#e8e8f0', -14, -82 + bob, 28, 10);
      r('#e8c050', -14, -108 + bob, 28, 8);
      r('#e8c050', -10, -114 + bob, 4, 6);
      r('#e8c050', 6, -114 + bob, 4, 6);
      r('#8a8a90', 26, -120 + bob, 4, 110);
      r('#c8c8d0', 18, -126 + bob, 20, 4);
      r('#c8c8d0', 18, -134 + bob, 4, 8);
      r('#c8c8d0', 26, -136 + bob, 4, 10);
      r('#c8c8d0', 34, -134 + bob, 4, 8);
      for (let i = 0; i < 5; i++) r('rgba(140, 200, 230, 0.8)', -18 + i * 9, -40 + ((time * 60 + i * 13) % 40), 2, 4);
      break;
    }
    case 'HO_TINH': {
      // a white fox with nine tails fanned behind it
      shadow(60);
      for (let k = 0; k < 9; k++) {
        const a = -2.6 + k * 0.2 + Math.sin(time * 2 + k) * 0.08;
        for (let j = 0; j < 7; j++) {
          ctx.fillStyle = hurt ? '#ffffff' : j > 4 ? '#f8f0e8' : '#e8d8c8';
          const px = X - face * 20 + Math.cos(a) * j * 7 * -face;
          const py = Y - 30 + Math.sin(a) * j * 7;
          ctx.fillRect(Math.round(px / 2) * 2, Math.round(py / 2) * 2, 6, 6);
        }
      }
      r(O, -22, -40 + bob, 44, 26);
      r('#f0e6dc', -20, -38 + bob, 40, 22);
      r('#d8c8b8', -20, -20 + bob, 40, 4);
      for (const lx of [-18, -8, 8, 16]) r('#d8c8b8', lx, -16, 4, 16);
      r(O, 14, -58 + bob, 22, 22);
      r('#f0e6dc', 16, -56 + bob, 18, 18);
      r('#f0e6dc', 16, -64 + bob, 6, 8);
      r('#f0e6dc', 28, -64 + bob, 6, 8);
      r('#c82a5a', 26, -50 + bob, 4, 2);
      r('#3a1a2a', 34, -44 + bob, 4, 4);
      r('#e8a0c0', 20, -36 + bob, 8, 2);
      break;
    }
    case 'NGU_TINH': {
      if (s.phase === 'UNDER') {
        // only a dark back and a wake
        ctx.fillStyle = 'rgba(20, 30, 30, 0.55)';
        ctx.fillRect(X - 50, Y - 6, 100, 10);
        ctx.fillStyle = 'rgba(200, 230, 240, 0.6)';
        for (let i = 0; i < 6; i++) ctx.fillRect(X - 60 - i * 8, Y - 4 + ((i * 3) % 6), 4, 2);
        r('#2a3a3a', -4, -20, 8, 16);
        break;
      }
      // a huge armoured fish rearing out of the water, jaws open
      const rise = s.phase === 'UP' ? 0 : 20;
      r(O, -40, -80 + rise, 60, 80 - rise);
      r('#3a5a5a', -38, -78 + rise, 56, 76 - rise);
      for (let yy = -72; yy < -4; yy += 8) for (let xx = -34; xx < 14; xx += 10) r('#4a7a72', xx + ((yy / 8) % 2 ? 4 : 0), yy + rise, 6, 4);
      r('#6a9a8a', -38, -78 + rise, 10, 76 - rise);
      r(O, 10, -100 + rise, 40, 34);
      r('#3a5a5a', 12, -98 + rise, 36, 30);
      r('#1a0a0a', 30, -84 + rise, 22, 14);
      for (let k = 0; k < 4; k++) r('#f0ead8', 32 + k * 5, -84 + rise, 2, 4);
      r('#e8d030', 24, -94 + rise, 6, 6);
      r('#1a1a1a', 26, -92 + rise, 2, 2);
      r('#5a8a7a', -20, -110 + rise, 4, 30);
      r('#5a8a7a', -10, -104 + rise, 4, 24);
      ctx.fillStyle = 'rgba(200, 230, 240, 0.7)';
      for (let i = 0; i < 10; i++) ctx.fillRect(X - 50 + i * 10, Y - 4 - ((i * 7 + Math.floor(time * 10)) % 8), 4, 4);
      break;
    }
    case 'MOC_TINH': {
      // a walking tree: root legs, bark body with a face, a crown of dark leaves
      shadow(90);
      const step = Math.round(Math.sin(time * 2) * 4);
      for (let k = 0; k < 6; k++) r('#4a3020', -36 + k * 14 + (k % 2 ? step : -step), -14, 6, 14);
      r(O, -26, -110, 52, 100);
      r('#5a4028', -24, -108, 48, 98);
      r('#7a5a38', -24, -108, 12, 98);
      for (let yy = -100; yy < -16; yy += 12) r('#3a2818', -12 + ((yy / 12) % 2) * 8, yy, 2, 8);
      r('#1a0a04', -10, -76, 8, 6);
      r('#1a0a04', 6, -76, 8, 6);
      r('#c8f060', -8, -74, 4, 2);
      r('#c8f060', 8, -74, 4, 2);
      r('#1a0a04', -8, -56, 20, 8);
      r('#5a4028', -50, -96, 26, 8);
      r('#5a4028', 24, -88, 26, 8);
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7;
        r(i % 2 ? '#2a4a24' : '#3a5a2a', Math.round(Math.cos(a) * 36) - 16, -150 + Math.round(Math.sin(a) * 18), 32, 24);
      }
      break;
    }
    case 'ONG_BA_MUOI': {
      // the tiger, stripes burnt across its back from the tale
      shadow(80);
      const run = charging ? Math.round(Math.sin(time * 18) * 4) : Math.round(Math.sin(time * 6) * 2);
      for (const [lx, d] of [[-30, run], [-16, -run], [16, run], [28, -run]]) r('#c8782a', lx, -18, 8, 18 + d);
      r(O, -38, -48, 76, 32);
      r('#d8882a', -36, -46, 72, 28);
      r('#f0e0c8', -30, -24, 56, 6);
      for (let k = 0; k < 7; k++) r('#2a1408', -30 + k * 10, -46, 4, 16);
      r(O, 30, -64, 30, 30);
      r('#d8882a', 32, -62, 26, 26);
      r('#f0e0c8', 44, -46, 16, 8);
      r('#e8d030', 48, -56, 4, 4);
      r('#2a1408', 36, -62, 4, 8);
      r('#2a1408', 32, -66, 6, 6);
      r('#1a0a04', 56, -48, 4, 4);
      if (charging) r('#f0ead8', 48, -40, 8, 4);
      for (let k = 0; k < 6; k++) r(k % 2 ? '#2a1408' : '#d8882a', -44 - k * 6, -46 - k * 3 + Math.round(Math.sin(time * 4 + k) * 2), 8, 6);
      break;
    }
  }
}
