// Quái vật cổ tích: the night boss on the river maps is drawn at random from Vietnamese folk tales.
// Each one keeps the river boss's charge as its base and adds the trick its tale is known for, plus
// a weakness the tale hints at. Game owns the abilities (folkUpdate); this file holds the roster,
// the per-boss state and the drawing.

export type FolkId = 'CHAN_TINH' | 'DAI_BANG' | 'THUY_TINH' | 'HO_TINH' | 'NGU_TINH' | 'MOC_TINH' | 'ONG_BA_MUOI' | 'BA_HOA';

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
  BA_HOA: {
    name: 'BÀ HỎA',
    tale: 'Bà Hỏa nhà bếp',
    story: 'Các cụ dặn giữ lửa cẩn thận kẻo Bà Hỏa về. Nước đen dâng, bà hiện thành bà già tóc lửa, đi tới đâu mái lá bén tới đó.',
    hint: 'Bà sợ nước: đứng dưới nước hay lúc trời mưa mà bắn thì bà đau gấp đôi. Coi chừng nhà cửa, xách nước dập lửa.',
    moral: 'Bà Hỏa tắt phụt như ngọn đèn hết dầu. Nhà nhà nhớ giữ lửa cho kỹ.',
    hp: 1,
    speed: 0.9,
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

// Drawing: each boss is painted into an offscreen buffer at 1 px = 1 world unit (x2 density, truoc
// day 1 px = 2 world), then finished like the other sprites: a dark outline, a rim of light along
// the top edges, shade along the bottom edges and a little dithered grain. Ground shadows and loose
// spray go straight to the world.
const BUF_W = 400;
const BUF_H = 400;
/** anchor (the feet) inside the buffer, in world units */
const AX = 200;
const AY = 380;
let buf: HTMLCanvasElement | null = null;

function finish(g: CanvasRenderingContext2D) {
  const img = g.getImageData(0, 0, BUF_W, BUF_H);
  const a = img.data;
  const W = BUF_W;
  const op = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < BUF_H && a[(y * W + x) * 4 + 3] > 120;
  const out: number[] = [];
  for (let y = 0; y < BUF_H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (a[i + 3] <= 120) {
        if (op(x - 1, y) || op(x + 1, y) || op(x, y - 1) || op(x, y + 1)) out.push(i);
        continue;
      }
      let k = 1;
      if (!op(x, y - 1)) k = 1.22;
      else if (!op(x, y - 2)) k = 1.1;
      if (!op(x, y + 1)) k = 0.72;
      else if (!op(x, y + 2)) k = 0.86;
      // ordered grain so big flat areas read as hide, bark or cloth
      const n = ((x * 7 + y * 13) & 3) === 0 ? 0.92 : ((x + y) & 1) === 0 ? 1.03 : 1;
      a[i] = Math.min(255, a[i] * k * n);
      a[i + 1] = Math.min(255, a[i + 1] * k * n);
      a[i + 2] = Math.min(255, a[i + 2] * k * n);
    }
  for (const i of out) {
    a[i] = 18;
    a[i + 1] = 10;
    a[i + 2] = 6;
    a[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

export function renderFolkBoss(ctx: CanvasRenderingContext2D, x: number, y: number, s: FolkState, face: number, hurt: boolean, charging: boolean, time: number, decoy = false) {
  const X = Math.round(x / 2) * 2;
  const Y = Math.round(y / 2) * 2;
  // ground shadow and anything that lies on the world, not the body
  const ground = (w: number, h = 8, alpha = 0.4) => {
    if (decoy) return;
    ctx.fillStyle = `rgba(10, 8, 6, ${alpha})`;
    ctx.fillRect(X - w / 2, Y - h / 2, w, h);
  };
  if (!buf) {
    buf = document.createElement('canvas');
    buf.width = BUF_W;
    buf.height = BUF_H;
  }
  const g = buf.getContext('2d', { willReadFrequently: true })!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, BUF_W, BUF_H);
  g.imageSmoothingEnabled = false;
  g.setTransform(1, 0, 0, 1, AX, AY);
  drawBody(g, ctx, X, Y, s, face, charging, time, ground);
  g.setTransform(1, 0, 0, 1, 0, 0);
  finish(g);
  if (hurt) {
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    g.fillRect(0, 0, BUF_W, BUF_H);
    g.globalCompositeOperation = 'source-over';
  }
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (decoy) ctx.globalAlpha *= 0.85;
  ctx.drawImage(buf, X - AX, Y - AY, BUF_W, BUF_H);
  ctx.restore();
}

/** One boss at the origin (feet at 0,0) in world units; `world` is for things drawn on the ground */
function drawBody(
  ctx: CanvasRenderingContext2D,
  world: CanvasRenderingContext2D,
  WX: number,
  WY: number,
  s: FolkState,
  face: number,
  charging: boolean,
  time: number,
  ground: (w: number, h?: number, alpha?: number) => void
) {
  const r = (c: string, rx: number, ry: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(face > 0 ? rx : -rx - w, ry, w, h);
  };
  const bob = Math.round(Math.sin(time * 4)) * 2;
  const blink = Math.floor(time * 0.7) % 5 === 0 && (time * 0.7) % 1 < 0.15;
  switch (s.id) {
    case 'CHAN_TINH': {
      ground(96, 10);
      // the snake tail coiling behind, scaled
      for (let i = 0; i < 12; i++) {
        const tx = -30 - i * 7;
        const ty = -12 + Math.round(Math.sin(time * 3 + i * 0.7) * 5) - (i > 8 ? (i - 8) * 4 : 0);
        r('#2a4a2a', tx, ty, 10, 10 - Math.floor(i / 4) * 2);
        r('#4a6a3a', tx + 2, ty, 4, 4);
        r('#6a8a4a', tx + 2, ty + 6 - Math.floor(i / 4) * 2, 6, 2);
      }
      // legs: thick, knotted, toenails
      for (const lx of [-24, 6]) {
        r('#4a3a2a', lx, -22, 18, 22);
        r('#6a5a42', lx + 2, -20, 6, 16);
        r('#2a1e14', lx, -10, 18, 2);
        r('#e8dcc0', lx + 2, -2, 4, 2);
        r('#e8dcc0', lx + 10, -2, 4, 2);
        r('#ffffff', lx + 3, -2, 2, 1); // tia sang mong chan
      }
      // loincloth of tiger hide with a belt of bones
      r('#c8782a', -26, -42 + bob, 52, 18);
      for (let k = 0; k < 5; k++) r('#2a1408', -22 + k * 10, -42 + bob, 3, 14);
      for (let k = 0; k < 6; k++) r('#efe6cc', -24 + k * 9, -46 + bob, 6, 4);
      // torso: green-grey hide, a pot belly, warts, a scar
      r('#5a6a3a', -30, -92 + bob, 60, 50);
      r('#7a8a4a', -28, -90 + bob, 22, 46);
      r('#8a9a5a', -14, -70 + bob, 30, 22);
      r('#a8b070', -10, -66 + bob, 18, 12);
      for (const [wx, wy] of [[-20, -80], [14, -84], [20, -60], [-24, -58]]) r('#3a4a28', wx, wy + bob, 4, 4);
      r('#c8d8a0', -19, -79 + bob, 2, 2); // mun co do sang
      r('#c8d8a0', 15, -83 + bob, 2, 2);
      r('#8a6a3a', 30, -112 + bob, 10, 2); // day thung buoc dui
      r('#8a6a3a', 30, -104 + bob, 10, 2);
      r('#8a3a2a', 4, -88 + bob, 2, 18);
      r('#8a3a2a', 0, -82 + bob, 10, 2);
      // spikes along the shoulders
      for (let k = 0; k < 5; k++) r('#d8ccb0', -28 + k * 6, -98 + bob - (k % 2) * 4, 4, 8 + (k % 2) * 4);
      // arms: one hanging with claws, one holding the club
      r('#5a6a3a', -40, -88 + bob, 12, 40);
      r('#7a8a4a', -40, -88 + bob, 4, 40);
      for (let k = 0; k < 3; k++) r('#e8dcc0', -40 + k * 4, -48 + bob, 2, 6);
      r('#5a6a3a', 26, -86 + bob, 12, 30);
      // a broken chain on the wrist
      for (let k = 0; k < 4; k++) r(k % 2 ? '#6a6a70' : '#9a9aa0', -42 + k * 2, -54 + bob + k * 4, 4, 4);
      // head: heavy brow, red eyes that glow, tusks, ragged hair
      r('#4a5a2e', -18, -122 + bob, 40, 34);
      r('#6a7a42', -16, -120 + bob, 36, 30);
      r('#3a4626', -18, -110 + bob, 40, 6);
      if (!blink) {
        r('#ff3a1a', 8, -104 + bob, 6, 4);
        r('#ff3a1a', -6, -104 + bob, 6, 4);
        r('#ffe0a0', 10, -104 + bob, 2, 2);
        r('#ffe0a0', -4, -104 + bob, 2, 2);
      } else r('#2a1a10', -6, -102 + bob, 20, 2);
      r('#2a1408', -8, -94 + bob, 28, 4);
      r('#f0ead8', -4, -96 + bob, 4, 10);
      r('#f0ead8', 14, -96 + bob, 4, 10);
      r('#7a2a1a', 2, -92 + bob, 10, 2);
      for (let k = 0; k < 7; k++) r('#1e140c', -20 + k * 6, -128 + bob - (k % 3) * 3, 6, 8);
      r('#6a7a42', 20, -112 + bob, 6, 8);
      // club of driftwood with nails and a skull lashed on
      r('#4a2e14', 30, -100 + bob, 10, 74);
      r('#6a4424', 30, -100 + bob, 4, 74);
      r('#5a3a1a', 24, -126 + bob, 22, 30);
      r('#7a5430', 24, -126 + bob, 8, 30);
      for (let k = 0; k < 4; k++) r('#b8b8c0', 46, -122 + bob + k * 7, 4, 2);
      r('#e8e0c8', 26, -138 + bob, 14, 12);
      r('#2a1a10', 28, -134 + bob, 4, 4);
      r('#2a1a10', 34, -134 + bob, 4, 4);
      break;
    }
    case 'DAI_BANG': {
      const a = s.alt;
      ground(Math.round(110 - a * 0.2), 12, 0.45 - a * 0.0012);
      const fy = -70 - a;
      const flap = Math.round(Math.sin(time * (s.phase === 'DIVE' ? 2 : 8)) * 18);
      // wings: three rows of feathers, dark tips, pale undersides
      for (let side = -1; side <= 1; side += 2) {
        for (let k = 0; k < 8; k++) {
          const span = k / 8;
          const lift = Math.round(-flap * span);
          const wx = side < 0 ? -24 - k * 10 : 14 + k * 10;
          r('#3a2614', wx, fy + lift - 6, 12, 10);
          r('#6a4a2a', wx, fy + lift - 6, 12, 4);
          r('#c8b090', wx + 2, fy + lift + 2, 8, 4 + (k < 6 ? 4 : 0));
          if (k > 4) r('#1a1008', wx + (side < 0 ? 0 : 8), fy + lift + 4, 4, 10);
        }
      }
      // body and tail fan
      r('#4a3018', -26, fy - 16, 52, 30);
      r('#6a4a2a', -24, fy - 14, 40, 10);
      r('#d8c8a8', -14, fy - 2, 24, 12);
      for (let k = 0; k < 4; k++) r(k % 2 ? '#2a1a0c' : '#5a3a1c', -44 + k * 4, fy - 8 + k * 3, 14, 6);
      // head: white with a crest, hooked golden beak, a fierce eye
      r('#efe6d4', 16, fy - 30, 18, 18);
      r('#ffffff', 18, fy - 28, 8, 6);
      for (let k = 0; k < 4; k++) r('#efe6d4', 10 - k * 3, fy - 34 + k * 2, 6, 4);
      r('#e8b030', 32, fy - 24, 10, 6);
      r('#a87810', 38, fy - 20, 4, 6);
      r('#5a3a10', 34, fy - 22, 2, 2); // lo mui tren mo
      r('#e82a1a', 26, fy - 24, 4, 4);
      r('#ffffff', 27, fy - 23, 2, 2); // tia sang trong mat
      r('#1a0a04', 28, fy - 24, 2, 2);
      r('#1a1008', 22, fy - 28, 12, 2);
      // talons, open when diving
      const open = s.phase === 'DIVE' ? 4 : 0;
      for (const tx of [-6, 6]) {
        r('#e8b030', tx, fy + 12, 4, 10);
        r('#2a1a08', tx - 2 - open, fy + 22, 4, 4);
        r('#2a1a08', tx + 2 + open, fy + 22, 4, 4);
        r('#f0e0a0', tx + 1, fy + 23, 2, 2); // vuot sang
      }
      break;
    }
    case 'THUY_TINH': {
      ground(80, 12);
      // a whirlpool round his feet
      for (let i = 0; i < 16; i++) {
        const an = time * 3 + i * 0.4;
        world.fillStyle = i % 3 ? 'rgba(90, 160, 200, 0.7)' : 'rgba(220, 240, 250, 0.8)';
        world.fillRect(Math.round(WX + Math.cos(an) * (30 + (i % 4) * 6)), Math.round(WY - 4 + Math.sin(an) * 10), 4, 2);
      }
      // robe: deep blue silk with wave-crest bands, a jade belt
      r('#1a3a5a', -24, -80 + bob, 48, 78);
      r('#2a5a7a', -22, -78 + bob, 18, 76);
      for (let band = -20; band > -76; band -= 16)
        for (let k = 0; k < 6; k++) r(k % 2 ? '#7ab8d8' : '#c8e8f0', -20 + k * 7, band + bob + (k % 2) * 2, 6, 2);
      r('#4aa87a', -22, -52 + bob, 44, 6);
      r('#8ae0b0', -4, -52 + bob, 8, 6);
      for (let k = 0; k < 3; k++) r('#f8f4ec', -16 + k * 16, -50 + bob, 2, 2); // ngoc trai that lung
      // sleeves flowing, a hand on the trident
      r('#1a3a5a', 14, -74 + bob, 16, 24);
      r('#c8d8d8', 22, -52 + bob, 8, 6);
      r('#1a3a5a', -34, -72 + bob, 14, 28);
      r('#c8d8d8', -34, -46 + bob, 8, 6);
      // face: pale sea-green, long white beard, fierce brows
      r('#9ac0b8', -12, -104 + bob, 24, 22);
      r('#bad8d0', -10, -102 + bob, 10, 18);
      r('#1a2a3a', -8, -96 + bob, 8, 2);
      r('#1a2a3a', 4, -96 + bob, 8, 2);
      if (!blink) {
        r('#e8f8ff', -6, -94 + bob, 4, 2);
        r('#e8f8ff', 6, -94 + bob, 4, 2);
      }
      for (let k = 0; k < 6; k++) r(k % 2 ? '#e8eef0' : '#ffffff', -12 + k * 4, -84 + bob, 4, 14 + ((k * 5 + Math.floor(time * 3)) % 3) * 2);
      r('#ffffff', -2, -82 + bob, 2, 4); // soi rau dai nhat
      // crown of coral and pearls
      r('#e8c050', -14, -112 + bob, 28, 8);
      for (let k = 0; k < 4; k++) r('#e86a5a', -12 + k * 7, -122 + bob - (k % 2) * 4, 4, 10 + (k % 2) * 4);
      for (let k = 0; k < 3; k++) r('#f8f4ec', -8 + k * 8, -110 + bob, 4, 4);
      r('#ff8a7a', -2, -110 + bob, 4, 4); // vien ngoc do vuong mien
      // trident
      r('#7a7a82', 26, -126 + bob, 4, 120);
      r('#b8b8c0', 26, -126 + bob, 2, 120);
      r('#c8c8d0', 16, -130 + bob, 24, 4);
      r('#e8e8f0', 16, -144 + bob, 4, 14);
      r('#e8e8f0', 26, -148 + bob, 4, 18);
      r('#e8e8f0', 36, -144 + bob, 4, 14);
      // water pouring off his sleeves
      for (let i = 0; i < 6; i++) r('#8ac8e0', -32 + i * 12, -40 + ((time * 70 + i * 13) % 40) + bob, 2, 4);
      break;
    }
    case 'HO_TINH': {
      ground(66, 10);
      // nine tails fanned behind, each with a foxfire tip
      for (let k = 0; k < 9; k++) {
        const an = -2.7 + k * 0.17 + Math.sin(time * 2 + k) * 0.1;
        for (let j = 0; j < 9; j++) {
          const w = j < 3 ? 8 : j < 7 ? 10 : 8;
          const px = -18 + Math.cos(an) * j * 7;
          const py = -34 + Math.sin(an) * j * 7;
          ctx.fillStyle = j > 6 ? '#ffffff' : j > 3 ? '#f4ece4' : '#e8d8c8';
          ctx.fillRect(Math.round((face > 0 ? px : -px - w) / 2) * 2, Math.round(py / 2) * 2, w, w);
        }
        const tx = -18 + Math.cos(an) * 66;
        const ty = -34 + Math.sin(an) * 66;
        const flick = Math.round(Math.sin(time * 9 + k) * 2);
        ctx.fillStyle = '#a8f0ff';
        ctx.fillRect(Math.round((face > 0 ? tx : -tx - 6) / 2) * 2, Math.round((ty - 8 + flick) / 2) * 2, 6, 8);
        ctx.fillStyle = '#e8ffff';
        ctx.fillRect(Math.round((face > 0 ? tx + 2 : -tx - 4) / 2) * 2, Math.round((ty - 4 + flick) / 2) * 2, 2, 4);
      }
      // body: slim, white with a cream chest ruff
      r('#f0e6dc', -22, -42 + bob, 44, 24);
      r('#ffffff', -20, -42 + bob, 30, 6);
      r('#d8c8b8', -22, -22 + bob, 44, 4);
      r('#fff8f0', 8, -40 + bob, 14, 18);
      for (const lx of [-18, -8, 8, 16]) {
        r('#e0d0c0', lx, -18, 4, 18);
        r('#3a2a2a', lx, -2, 4, 2);
      }
      // head: long snout, tall ears with pink insides, slanted red eyes, a red mark on the brow
      r('#f0e6dc', 14, -60 + bob, 22, 22);
      r('#f0e6dc', 32, -50 + bob, 12, 8);
      r('#3a1a2a', 42, -50 + bob, 4, 4);
      r('#f0e6dc', 14, -72 + bob, 6, 12);
      r('#f0e6dc', 28, -72 + bob, 6, 12);
      r('#e8a0b0', 16, -70 + bob, 2, 8);
      r('#e8a0b0', 30, -70 + bob, 2, 8);
      if (!blink) {
        r('#e8283a', 26, -56 + bob, 6, 2);
        r('#ffd0d8', 30, -56 + bob, 2, 2);
      }
      r('#d82a4a', 22, -62 + bob, 4, 2);
      r('#a0606a', 34, -42 + bob, 8, 2);
      for (let k = 0; k < 3; k++) r('#f8f4ec', 42, -48 + bob + k * 2, 6, 1); // ria mep
      r('#ffffff', 16, -74 + bob, 2, 4); // chom long tai
      r('#d8c8b8', 10, -38 + bob, 2, 2); // dom long nguc
      break;
    }
    case 'NGU_TINH': {
      if (s.phase === 'UNDER') {
        ground(110, 12, 0.5);
        for (let i = 0; i < 8; i++) {
          world.fillStyle = 'rgba(210, 236, 244, 0.65)';
          world.fillRect(WX - 64 - i * 8, WY - 4 + ((i * 3) % 6), 4, 2);
        }
        r('#2a4040', -4, -22, 10, 18);
        r('#4a6a64', -2, -22, 4, 6);
        break;
      }
      const rise = s.phase === 'UP' ? 0 : 20;
      // spray ring at the waterline
      for (let i = 0; i < 12; i++) {
        world.fillStyle = 'rgba(210, 236, 244, 0.75)';
        world.fillRect(WX - 56 + i * 10, WY - 4 - ((i * 7 + Math.floor(time * 10)) % 10), 4, 4);
      }
      // body: armoured plates, a dorsal fin, pale belly
      r('#2a4444', -42, -82 + rise, 64, 82 - rise);
      for (let yy = -76; yy < -6; yy += 8) for (let xx = -38; xx < 16; xx += 10) {
        r('#4a7a72', xx + ((yy / 8) % 2 ? 4 : 0), yy + rise, 8, 6);
        r('#6a9a8a', xx + ((yy / 8) % 2 ? 4 : 0), yy + rise, 8, 2);
      }
      r('#c8d8b8', 8, -60 + rise, 14, 54 - rise);
      for (let k = 0; k < 7; k++) r(k % 2 ? '#3a6a62' : '#6a9a8a', -36 + k * 6, -96 + rise + Math.abs(3 - k) * 3, 4, 16 - Math.abs(3 - k) * 3);
      r('#4a7a72', -46, -40 + rise, 8, 20);
      // head: big jaw with teeth, barbels, a golden eye, gill slits
      r('#2a4444', 10, -104 + rise, 44, 38);
      r('#4a6a64', 12, -102 + rise, 20, 12);
      r('#120606', 30, -86 + rise, 26, 16);
      r('#6a1a1a', 32, -80 + rise, 20, 6);
      for (let k = 0; k < 5; k++) {
        r('#f0ead8', 32 + k * 5, -86 + rise, 2, 5);
        r('#f0ead8', 34 + k * 5, -74 + rise, 2, 4);
      }
      r('#e8c030', 22, -98 + rise, 8, 8);
      r('#1a1a1a', 26, -96 + rise, 2, 4);
      for (let k = 0; k < 4; k++) r('#8abaaa', -30 + k * 12, -70 + rise, 2, 2); // vay lap lanh
      r('#ffffff', 36, -84 + rise, 2, 2); // rang sang
      r('#7aba9a', -40, -92 + rise, 2, 6); // tia vay lung
      for (let k = 0; k < 3; k++) r('#1a2a2a', 14 + k * 4, -84 + rise, 2, 10);
      for (let k = 0; k < 8; k++) {
        const sw = Math.round(Math.sin(time * 3 + k * 0.6) * 2);
        r('#8a9a6a', 52 + k * 2, -82 + rise + k * 3 + sw, 2, 2);
        r('#8a9a6a', 50 + k * 2, -74 + rise + k * 3 - sw, 2, 2);
      }
      break;
    }
    case 'MOC_TINH': {
      ground(100, 12);
      // roots for legs, crawling
      const step = Math.round(Math.sin(time * 2) * 4);
      for (let k = 0; k < 7; k++) {
        const lx = -40 + k * 13 + (k % 2 ? step : -step);
        r('#3a2616', lx, -16, 8, 16);
        r('#5a3e24', lx, -16, 3, 16);
        r('#3a2616', lx - 4, -2, 16, 2);
      }
      // trunk: furrowed bark, moss, a hollow glowing with sickly light
      r('#4a3222', -28, -116, 56, 104);
      r('#6a4a30', -26, -114, 16, 100);
      for (let yy = -108; yy < -16; yy += 10) {
        r('#2e1e12', -16 + ((yy / 10) % 3) * 6, yy, 2, 8);
        r('#2e1e12', 10 - ((yy / 10) % 2) * 6, yy + 4, 2, 6);
      }
      for (const [mx, my] of [[-24, -40], [-20, -90], [16, -70], [20, -30]]) {
        r('#4a6a2a', mx, my, 10, 6);
        r('#6a8a3a', mx + 2, my, 4, 2);
      }
      r('#e8d8b0', 22, -36, 4, 4); // nam moc tren than
      r('#c83a2a', 22, -40, 4, 4);
      r('#e8d8b0', -26, -66, 3, 3);
      r('#c83a2a', -26, -69, 3, 3);
      // face carved into the bark
      r('#140804', -12, -82, 10, 8);
      r('#140804', 6, -82, 10, 8);
      if (!blink) {
        r('#c8f060', -8, -80, 4, 4);
        r('#c8f060', 10, -80, 4, 4);
        r('#f0ffc0', -8, -80, 2, 2);
        r('#f0ffc0', 10, -80, 2, 2);
      }
      r('#140804', -10, -62, 24, 10);
      for (let k = 0; k < 5; k++) r('#5a3e24', -8 + k * 5, -62, 2, 4);
      r('#a8e050', -4, -58, 12, 2);
      // branch arms with claws of twigs
      const sway = Math.round(Math.sin(time * 1.5) * 4);
      r('#4a3222', -60, -100 + sway, 34, 8);
      r('#4a3222', -66, -108 + sway, 8, 14);
      r('#4a3222', 26, -92 - sway, 34, 8);
      r('#4a3222', 56, -100 - sway, 8, 14);
      for (let k = 0; k < 3; k++) {
        r('#3a2616', -70 - k * 4, -112 + sway + k * 6, 6, 2);
        r('#3a2616', 62 + k * 4, -104 - sway + k * 6, 6, 2);
      }
      // hanging vines and a crown of dark leaves
      for (let k = 0; k < 6; k++) r('#3a5a24', -30 + k * 12, -112, 2, 20 + ((k * 7) % 18));
      for (let i = 0; i < 12; i++) {
        const an = i * 0.55;
        const lx = Math.round(Math.cos(an) * 40) - 16;
        const ly = -156 + Math.round(Math.sin(an) * 20);
        r(i % 3 === 0 ? '#1e3a18' : i % 3 === 1 ? '#2e4e22' : '#3e6a2a', lx, ly, 34, 24);
        r('#5a8a3a', lx + 4, ly, 10, 4);
        r('#7aba4a', lx + 14, ly + 8, 6, 2); // gan la
      }
      break;
    }
    case 'BA_HOA': {
      ground(70, 10);
      // an old woman in a dark robe, hair a mane of flame, carrying an ember pot
      const fl = Math.floor(time * 10) % 3;
      r('#2a1410', -14, -60 + bob, 28, 58);
      r('#4a2418', -12, -58 + bob, 24, 54);
      r('#6a3420', -12, -58 + bob, 8, 54);
      r('#c86a3a', -12, -24 + bob, 24, 3);
      for (let k = 0; k < 3; k++) r('#ff8030', -8 + k * 8, -40 + bob, 2, 2); // dom lua tren ao
      r('#ffe080', -12, -90 + bob, 2, 2); // tay lua
      r('#d8a878', -8, -76 + bob, 16, 16);
      r('#1a0a04', -4, -70 + bob, 3, 2);
      r('#1a0a04', 3, -70 + bob, 3, 2);
      r('#ff5020', -4, -70 + bob, 1, 1);
      r('#a86a4a', -4, -64 + bob, 8, 2);
      for (let k = 0; k < 7; k++) {
        const h = 10 + ((k * 7 + fl * 3) % 10);
        r(k % 2 ? '#f08a2a' : '#c8401a', -14 + k * 4, -78 + bob - h, 4, h);
        r('#ffd060', -13 + k * 4, -78 + bob - h, 2, 3);
      }
      // the ember pot
      r('#3a2a1a', 14, -40 + bob, 12, 10);
      r('#5a3a24', 12, -38 + bob, 2, 6); // quai binh than
      r('#ff7030', 16, -42 + bob - fl, 8, 4);
      r('#ffd060', 18, -46 + bob, 4, 4);
      break;
    }
    case 'ONG_BA_MUOI': {
      ground(90, 10);
      const run = charging ? Math.round(Math.sin(time * 18) * 5) : Math.round(Math.sin(time * 6) * 2);
      // tail, curling and swaying
      for (let k = 0; k < 9; k++) r(k % 2 ? '#1a0a04' : '#d8882a', -44 - k * 5, -46 - k * 3 + Math.round(Math.sin(time * 4 + k * 0.6) * 3), 8, 6);
      r('#f0e0c8', -88, -74 + Math.round(Math.sin(time * 4 + 5.4) * 3), 6, 6);
      // legs with pale paws
      for (const [lx, d] of [[-32, run], [-18, -run], [14, run], [28, -run]]) {
        r('#c8782a', lx, -20, 10, 20 + d);
        r('#f0e0c8', lx, -2 + d, 10, 4);
        r('#ffffff', lx + 4, -1 + d, 2, 2); // mong sang
      }
      // body: orange with burnt black stripes (from the tale), cream belly
      r('#d8882a', -40, -50, 80, 34);
      r('#e8a040', -38, -50, 60, 8);
      r('#f0e0c8', -32, -22, 60, 6);
      for (let k = 0; k < 8; k++) {
        r('#1a0a04', -34 + k * 9, -50, 4, 14 + (k % 2) * 6);
        r('#1a0a04', -32 + k * 9, -36, 2, 6);
      }
      // head: broad, white cheeks, whiskers, amber eyes, a scar
      r('#d8882a', 28, -70, 34, 34);
      r('#e8a040', 30, -68, 30, 8);
      r('#f0e0c8', 40, -52, 22, 14);
      r('#f0e0c8', 30, -52, 8, 8);
      for (let k = 0; k < 3; k++) r('#1a0a04', 32 + k * 8, -70, 3, 8);
      r('#1a0a04', 28, -76, 8, 8);
      r('#d8882a', 30, -74, 4, 4);
      r('#1a0a04', 46, -76, 8, 8);
      if (!blink) {
        r('#f0c030', 46, -62, 6, 4);
        r('#1a0a04', 48, -62, 2, 4);
      }
      r('#7a2a1a', 42, -66, 2, 8);
      r('#2a1408', 58, -54, 6, 4);
      r('#5a3a3a', 59, -53, 2, 2); // mui bong
      r('#e8a0a0', 30, -73, 2, 4); // long trong tai
      for (let k = 0; k < 3; k++) r('#f8f4ec', 62, -52 + k * 3, 10, 1);
      if (charging) {
        r('#3a0a0a', 46, -44, 16, 6);
        r('#f0ead8', 48, -44, 2, 4);
        r('#f0ead8', 58, -44, 2, 4);
      }
      break;
    }
  }
}
