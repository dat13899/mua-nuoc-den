// Farm Mua Nuoc Den — sprite bake cho he thong Nong trai (plan-nong-trai-day-du.md).
// Chi ve, khong gan vao game: cac ham bake() tra ve Baked, phase tich hop se blit.
// 1 px buffer = 1 don vi the gioi (README 13-15, SCENE_MUL=2); blit scale 1.
// Mau: chi DELTA_PALETTE + 7 mau prop da co trong game (village_props.ts:
// WOOD/WOOD_D/BAMBOO/THATCH/STONE/RED/GOLD) — 0 mau moi. finish() cua
// sprite_kit tu them rim-light/shade/outline, khong sinh mau moi.
// Preview da xem bang mat (pxl): ~/workspace/pilot-previews/farm/out/*.png
//   farm_crops.png (12 cay), farm_pens.png (3 chuong + ao), farm_fish.png
//   (12 ca), farm_misc.png (bep + ruong trong + 5 icon).
// Mau tham chieu that: refs/ref-lua-chin.webp, refs/ref-chuong-ga.jpg,
// refs/ref-bep-dat.jpg (cung thu muc preview).
// Ca: bong ca ve mo — luc blit dat ctx.globalAlpha ~0.7 tren mat ao;
// gon song dut doan da bake san trong sprite ca (khong dung vong tron kin).

import { bake, type Baked, type Pix } from './sprite_kit';
import { DELTA_PALETTE } from './palette';

const P = DELTA_PALETTE;
const WOOD = '#6a4a2a';
const WOOD_D = '#4a3218';
const BAMBOO = '#a8944a';
const THATCH = '#b8964a';
const STONE = '#8a8478';
const RED = '#b8321e';
const GOLD = '#e8c050';

export type CropStage = 0 | 1 | 2;

/** Tam giac dac (duoi ca, vay lung): scanline fill, vi Pix khong co poly. */
function tri(p: Pix, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: string) {
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: [number, number, number, number][] = [[x0, y0, x1, y1], [x1, y1, x2, y2], [x2, y2, x0, y0]];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
    if (xs.length >= 2) {
      const lo = Math.round(Math.min(...xs));
      const hi = Math.round(Math.max(...xs));
      p.rect(lo, y, hi - lo + 1, 1, c);
    }
  }
}

/** Cung tron dut doan (gon song): a0..a1 do, 0 = huong dong, 90 = huong nam. */
function arcDots(p: Pix, cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, c: string) {
  for (let a = a0; a <= a1; a += 6) {
    const r = (a * Math.PI) / 180;
    p.px(Math.round(cx + rx * Math.cos(r)), Math.round(cy + ry * Math.sin(r)), c);
  }
}

/** Luong dat chung cho 4 loai cay (64x64, day y=50..60). */
function soil(p: Pix) {
  p.rect(4, 50, 56, 10, P.mud);
  p.rect(4, 50, 56, 2, WOOD_D);
  p.rect(6, 54, 52, 1, WOOD_D);
  p.rect(6, 57, 52, 1, WOOD_D);
  for (const [x, y] of [[12, 52], [30, 55], [46, 52], [22, 58], [52, 58]] as const) p.px(x, y, WOOD_D);
  p.px(10, 51, P.lanternSoft);
  p.px(40, 51, P.lanternSoft);
}

// ------------------------------------------------------------------ 1. LUA
export function bakeCropRice(stage: CropStage): Baked {
  return bake(`farmRice|${stage}`, 64, 64, 32, 61, (p) => {
    soil(p);
    if (stage === 0) {
      // Ma non xanh nhat, 3 khom nho
      for (const x of [16, 32, 48]) {
        p.line(x, 50, x, 42, P.drownedFleshLight);
        p.line(x, 45, x - 4, 41, P.drownedFleshLight);
        p.line(x, 45, x + 4, 41, P.leaf);
      }
    } else if (stage === 1) {
      // Cao nua o, la xanh
      for (const [x, top] of [[12, 28], [26, 26], [40, 28], [52, 30]] as const) {
        p.line(x, 50, x, top, P.leaf);
        p.line(x, 38, x - 6, 32, P.leaf);
        p.line(x, 34, x + 6, 28, P.weed);
      }
    } else {
      // Chin vang + bong ru (mau that: bong ru xuong, hat vang day)
      for (const [x, top] of [[12, 20], [26, 18], [40, 20], [52, 22]] as const) {
        p.line(x, 50, x, top, BAMBOO);
        p.line(x, 32, x - 7, 26, BAMBOO);
        p.line(x, 28, x + 7, 22, GOLD);
        p.line(x, top, x + 5, top + 8, GOLD);
        p.px(x + 2, top + 3, GOLD); p.px(x + 4, top + 6, P.lantern); p.px(x + 6, top + 9, GOLD);
        p.px(x + 3, top + 7, P.lanternSoft); p.px(x + 5, top + 11, P.lantern);
      }
    }
  });
}

// ------------------------------------------------------------------ 2. RAU MUONG
export function bakeCropRau(stage: CropStage): Baked {
  return bake(`farmRau|${stage}`, 64, 64, 32, 61, (p) => {
    soil(p);
    if (stage === 0) {
      for (const x of [20, 44]) {
        p.line(x, 50, x, 45, P.leaf);
        p.ellipse(x - 3, 43, 3, 3, P.leaf);
        p.ellipse(x + 3, 43, 3, 3, P.drownedFleshLight);
      }
    } else if (stage === 1) {
      for (const x of [16, 32, 48]) {
        p.line(x, 50, x, 44, P.leaf);
        p.ellipse(x - 4, 42, 4, 4, P.leaf);
        p.ellipse(x + 4, 42, 4, 4, P.weed);
        p.ellipse(x, 38, 4, 4, P.leaf);
      }
    } else {
      // Xanh dam, la to + giot suong
      for (const [x, y] of [[12, 42], [20, 44], [16, 37], [32, 43], [38, 40], [28, 39], [48, 42], [54, 44], [50, 37]] as const)
        p.ellipse(x, y, x % 2 ? 5 : 6, 5, (x + y) % 3 ? P.leaf : P.weed);
      for (const [x, y] of [[14, 39], [18, 36], [34, 38], [52, 39]] as const) p.px(x, y, P.drownedDrip);
    }
  });
}

// ------------------------------------------------------------------ 3. CU KHOAI
export function bakeCropKhoai(stage: CropStage): Baked {
  return bake(`farmKhoai|${stage}`, 64, 64, 32, 61, (p) => {
    soil(p);
    if (stage === 0) {
      for (const x of [20, 44]) {
        p.line(x, 50, x, 45, P.weed);
        p.ellipse(x - 3, 43, 3, 3, P.leaf);
        p.ellipse(x + 3, 43, 3, 3, P.leaf);
      }
    } else if (stage === 1) {
      // Day bo doc mat dat
      p.rect(8, 48, 48, 1, P.weed);
      p.rect(10, 51, 44, 1, P.leaf);
      p.rect(12, 46, 40, 1, P.weed);
      for (const [x, y, c] of [[14, 46, P.leaf], [24, 49, P.leaf], [34, 46, P.weed], [44, 49, P.leaf], [52, 46, P.leaf], [18, 44, P.leaf], [38, 44, P.leaf], [48, 44, P.weed]] as const)
        p.ellipse(x, y, 3, 3, c);
      p.line(32, 50, 32, 44, P.weed);
      p.ellipse(32, 42, 3, 3, P.leaf);
    } else {
      // Day vang la + cu nho khoi dat
      p.rect(8, 48, 48, 1, BAMBOO);
      p.rect(10, 51, 44, 1, GOLD);
      for (const [x, y, c] of [[14, 46, BAMBOO], [24, 49, GOLD], [34, 46, BAMBOO], [44, 49, BAMBOO], [52, 46, GOLD]] as const)
        p.ellipse(x, y, 4, 4, c);
      p.ellipse(20, 52, 4, 2, P.skin);
      p.ellipse(44, 52, 4, 2, P.skin);
      p.px(21, 52, WOOD_D);
      p.px(45, 52, WOOD_D);
      p.px(20, 51, P.lanternSoft);
      p.px(44, 51, P.lanternSoft);
    }
  });
}

// ------------------------------------------------------------------ 4. OT HIEM
export function bakeCropOt(stage: CropStage): Baked {
  return bake(`farmOt|${stage}`, 64, 64, 32, 61, (p) => {
    soil(p);
    if (stage === 0) {
      for (const x of [20, 44]) {
        p.line(x, 50, x, 45, P.leaf);
        p.ellipse(x - 3, 43, 3, 3, P.leaf);
        p.ellipse(x + 3, 43, 3, 3, P.weed);
      }
    } else if (stage === 1) {
      // Bui xanh + hoa trang
      for (const [x, y, r, c] of [[16, 42, 7, P.leaf], [24, 45, 6, P.weed], [20, 37, 5, P.leaf], [44, 42, 7, P.weed], [52, 45, 6, P.leaf], [48, 37, 5, P.leaf]] as const)
        p.ellipse(x, y, r, r, c);
      for (const [x, y] of [[14, 36], [24, 33], [42, 36], [52, 33]] as const) {
        p.rect(x, y, 3, 3, P.khanLight);
        p.px(x + 1, y + 1, P.lanternSoft);
      }
    } else {
      // Bui xanh + ot do ruc (nhin la biet chin tu xa)
      for (const [x, y, r, c] of [[16, 44, 8, P.leaf], [24, 46, 6, P.weed], [20, 38, 6, P.leaf], [44, 44, 8, P.weed], [52, 46, 6, P.leaf], [48, 38, 6, P.leaf]] as const)
        p.ellipse(x, y, r, r, c);
      for (const [x, y, h, c] of [[13, 30, 8, RED], [18, 28, 9, RED], [23, 31, 8, RED], [28, 34, 7, RED], [41, 30, 8, RED], [46, 28, 9, RED], [51, 31, 8, RED], [55, 34, 7, P.leaf]] as const) {
        p.rect(x, y, 2, h, c);
        if (c === RED) p.px(x, y + 1, P.lanternSoft);
      }
    }
  });
}

// ------------------------------------------------------------------ 4b. BI DO
// IDEA-MERCHANT — hat giong hiem chi mua o thuong nhan: day leo bo rong +
// 2 qua bi vang to (nhin la biet chin tu xa). Chi mau da co trong file
// (GOLD/WOOD_D + P.leaf/P.weed/P.khanLight), 0 mau moi.
export function bakeCropBi(stage: CropStage): Baked {
  return bake(`farmBi|${stage}`, 64, 64, 32, 61, (p) => {
    soil(p);
    if (stage === 0) {
      for (const x of [20, 44]) {
        p.line(x, 50, x, 44, P.leaf);
        p.ellipse(x - 4, 42, 3, 3, P.leaf);
        p.ellipse(x + 4, 42, 3, 3, P.weed);
      }
    } else if (stage === 1) {
      // Day leo bo rong + hoa vang
      for (const [x, y, r, c] of [[14, 44, 7, P.leaf], [26, 47, 6, P.weed], [38, 44, 7, P.weed], [50, 47, 6, P.leaf]] as const)
        p.ellipse(x, y, r, r, c);
      p.line(14, 44, 50, 44, P.weed);
      for (const [x, y] of [[20, 36], [32, 33], [44, 36]] as const) {
        p.rect(x, y, 3, 3, GOLD);
        p.px(x + 1, y + 1, P.lanternSoft);
      }
    } else {
      // 2 qua bi vang to, gan doc + cuong xanh
      for (const [x, y, r, c] of [[12, 44, 6, P.leaf], [52, 44, 6, P.weed], [32, 47, 7, P.leaf]] as const)
        p.ellipse(x, y, r, r, c);
      for (const [cx, cy, r] of [[22, 40, 8], [44, 40, 8]] as const) {
        p.ellipse(cx, cy, r, r - 1, GOLD);
        p.line(cx, cy - r + 1, cx, cy + r - 2, WOOD_D); // gan doc giua qua
        p.line(cx - 4, cy - r + 3, cx - 4, cy + r - 3, WOOD_D);
        p.line(cx + 4, cy - r + 3, cx + 4, cy + r - 3, WOOD_D);
        p.px(cx - 2, cy - 4, P.lanternSoft); // anh sang tren vo bi
        p.line(cx, cy - r - 2, cx, cy - r, P.leaf); // cuong
      }
    }
  });
}

// ------------------------------------------------------------------ 5. CHUONG GA
// Vach nan tre dung + mai rom xoe rong (mau that ref-chuong-ga.jpg), ga truoc san.
export function bakePenGa(): Baked {
  return bake('farmPenGa', 96, 96, 48, 90, (p) => {
    p.ellipse(48, 84, 42, 8, P.mud);
    p.px(20, 82, WOOD_D); p.px(70, 86, WOOD_D); p.px(40, 88, WOOD_D);
    // Vach nan tre
    p.rect(14, 26, 68, 46, BAMBOO);
    for (let x = 18; x <= 78; x += 6) p.rect(x, 26, 1, 46, WOOD_D);
    p.rect(14, 40, 68, 1, WOOD);
    p.rect(14, 56, 68, 1, WOOD);
    // Cua toi
    p.rect(40, 44, 16, 28, P.khanDark);
    p.rect(42, 46, 12, 26, P.drownedMaw);
    // Mai rom 3 lop xoe
    p.rect(8, 14, 80, 12, THATCH);
    p.rect(12, 8, 72, 8, THATCH);
    p.rect(20, 3, 56, 6, THATCH);
    for (const x of [16, 28, 40, 52, 64, 76]) p.rect(x, 15, 1, 10, WOOD);
    p.rect(20, 4, 56, 1, GOLD);
    p.px(48, 5, P.lanternSoft);
    // Coc goc
    p.rect(10, 58, 3, 16, WOOD);
    p.rect(83, 58, 3, 16, WOOD);
    // Ga mai trang
    p.ellipse(30, 78, 7, 5, P.khanLight);
    p.ellipse(24, 72, 3, 3, P.khanLight);
    p.px(21, 71, P.lantern);
    p.px(24, 69, RED);
    p.line(28, 83, 28, 86, P.lantern);
    p.line(32, 83, 32, 86, P.lantern);
    // Ga trong nau do, duoi cong
    p.ellipse(62, 76, 8, 6, P.brick);
    p.ellipse(56, 70, 3, 3, P.brick);
    p.px(53, 69, P.lantern);
    p.px(56, 67, RED);
    p.line(68, 71, 74, 64, P.drownedHair);
    p.line(69, 73, 75, 68, P.drownedHair);
    p.line(70, 75, 76, 72, P.khanDark);
    p.line(60, 82, 60, 85, P.lantern);
    p.line(64, 82, 64, 85, P.lantern);
  });
}

// ------------------------------------------------------------------ 6. CHUONG VIT
// Hang rao thap + o tru nho mai rom + mang nuoc (theo Pen src/ducks.ts).
export function bakePenVit(): Baked {
  return bake('farmPenVit', 96, 96, 48, 90, (p) => {
    p.ellipse(48, 84, 42, 8, P.mud);
    // Rom lot san
    p.rect(10, 76, 76, 6, THATCH);
    p.dither(10, 76, 76, 6, BAMBOO, 3);
    // O tru
    p.rect(16, 34, 30, 24, WOOD);
    p.rect(16, 34, 30, 3, WOOD_D);
    p.rect(12, 28, 38, 8, THATCH);
    p.rect(16, 24, 30, 6, THATCH);
    for (const x of [20, 32, 44]) p.rect(x, 29, 1, 6, WOOD);
    p.rect(26, 44, 10, 14, P.khanDark);
    // Hang rao: coc + 2 thanh ngang
    for (const x of [10, 30, 50, 70, 86]) p.rect(x, 56, 3, 22, WOOD);
    p.rect(8, 60, 82, 1, BAMBOO);
    p.rect(8, 70, 82, 1, BAMBOO);
    // Vit trang
    p.ellipse(54, 76, 8, 5, P.khanLight);
    p.ellipse(47, 70, 3, 3, P.khanLight);
    p.rect(43, 71, 3, 2, P.lantern);
    p.px(46, 69, P.hair);
    p.line(52, 81, 52, 84, P.lantern);
    p.line(56, 81, 56, 84, P.lantern);
    // Vit nau
    p.ellipse(74, 78, 7, 4, P.mud);
    p.ellipse(68, 73, 3, 3, P.mud);
    p.rect(64, 74, 3, 2, P.lantern);
    p.px(67, 72, P.hair);
    // Mang nuoc
    p.rect(38, 80, 18, 5, P.riverDeep);
    p.rect(39, 80, 16, 2, P.riverShallow);
    p.px(44, 81, P.drownedDrip);
  });
}

// ------------------------------------------------------------------ 7. CHUONG TRAU
// Bai dat + coc buoc + mang co; trau lon den + nghe nho nau (theo Buffalo.scale).
export function bakePenTrau(): Baked {
  return bake('farmPenTrau', 96, 96, 48, 90, (p) => {
    p.ellipse(48, 84, 44, 9, P.mud);
    p.px(16, 82, WOOD_D); p.px(80, 86, WOOD_D); p.px(52, 88, WOOD_D);
    // Coc buoc + day thung
    p.rect(18, 40, 4, 30, WOOD);
    p.rect(17, 38, 6, 3, WOOD_D);
    p.line(22, 44, 34, 52, BAMBOO);
    // Mang co
    p.rect(66, 62, 26, 10, WOOD);
    p.rect(66, 62, 26, 2, WOOD_D);
    p.rect(68, 57, 22, 6, THATCH);
    for (const x of [72, 78, 84]) p.rect(x, 58, 1, 5, BAMBOO);
    // Trau lon (nhin trai) — dau sang hon than de tach khoi
    p.ellipse(46, 58, 17, 10, P.drownedHair);
    p.ellipse(46, 55, 15, 6, P.drownedHairLight);
    p.rect(28, 50, 11, 11, P.drownedHairLight);
    p.rect(28, 50, 11, 3, P.drownedHair);
    p.line(29, 50, 24, 44, P.tooth);
    p.line(38, 50, 43, 44, P.tooth);
    p.px(31, 54, P.khanLight);
    p.px(29, 58, P.khanDark);
    for (const x of [34, 42, 52, 58]) p.rect(x, 66, 3, 10, P.drownedHair);
    // Nghe nho
    p.ellipse(72, 76, 8, 5, P.mud);
    p.ellipse(72, 74, 7, 3, P.skin);
    p.ellipse(65, 71, 3, 3, P.mud);
    p.px(63, 70, P.hair);
    p.line(64, 68, 62, 66, P.tooth);
    p.line(67, 68, 69, 66, P.tooth);
    p.rect(67, 80, 2, 5, P.mud);
    p.rect(76, 80, 2, 5, P.mud);
  });
}

// ------------------------------------------------------------------ 8. AO CA
// Bo dat + mat nuoc xanh + beo + gon song dut doan.
export function bakePond(): Baked {
  return bake('farmPond', 96, 96, 48, 90, (p) => {
    p.ellipse(48, 52, 45, 27, P.mud);
    p.ellipse(48, 52, 38, 21, P.riverDeep);
    p.ellipse(40, 46, 14, 5, P.riverShallow);
    p.ellipse(58, 58, 12, 4, P.riverShallow);
    p.px(34, 50, P.drownedDrip);
    p.px(62, 46, P.drownedDrip);
    p.px(50, 60, P.drownedDrip);
    p.px(44, 54, P.lanternSoft);
    // Beo
    p.ellipse(30, 44, 6, 3, P.leaf);
    p.ellipse(66, 60, 5, 2, P.weed);
    p.ellipse(56, 42, 4, 2, P.leaf);
    // Gon song dut doan
    arcDots(p, 48, 52, 26, 15, 200, 280, P.drownedDrip);
    arcDots(p, 48, 52, 26, 15, 20, 100, P.drownedDrip);
    arcDots(p, 48, 52, 16, 9, 210, 270, P.riverShallow);
    arcDots(p, 48, 52, 16, 9, 30, 90, P.riverShallow);
    // Co bo duoi
    p.line(20, 74, 23, 69, P.leaf);
    p.line(23, 74, 25, 70, P.weed);
    p.line(74, 74, 77, 69, P.leaf);
  });
}

/** Vi tri bong ca thu i trong ao (offset so voi chan ao — neo bakePond
 *  (48,90), tam nuoc o y-38, nuoc rong x±38, cao y-59..y-17).
 *  Ca boi quanh tam nuoc, KHONG xuong day ao (y-14 cu nam duoi nuoc,
 *  trong nhu ca chet dat bo — sua 2026-12-04 sau khi nhin anh test). */
export function pondFishOffset(i: number, t: number, scared: boolean): { dx: number; dy: number } {
  const ang = i * (Math.PI * 2 / 5) + 0.7;
  const speed = scared ? 3.2 : 0.8;
  const amp = scared ? 12 : 4;
  // Xen ke 2 vong (ngoai 20x10 / trong 11x5.5) de 5 con khong chum 1 cuc
  // o tam ao — dan ca phai doc duoc tung con.
  const ring = i % 2 === 0 ? 1 : 0.55;
  return {
    dx: Math.cos(ang) * 20 * ring + Math.sin(t * speed + i * 2.1) * amp * 0.4,
    dy: -38 + Math.sin(ang) * 10 * ring + Math.cos(t * speed * 0.7 + i * 1.3) * (amp / 2),
  };
}

// ------------------------------------------------------------------ 9. CA
// Bong ca duoi nuoc, nhin ngang, dau phai. Loai nhan ra bang mau:
// ro xam xanh, tra trang bac, tre vang nau, loc xanh den.
function fishBase(p: Pix, len: number, body: string, back: string, belly: string) {
  const h = Math.max(3, Math.round(len / 3.2));
  const x0 = 32 - Math.round(len / 2);
  const x1 = 32 + Math.round(len / 2);
  tri(p, x0, 32, x0 - 7, 27, x0 - 7, 37, body); // duoi
  p.ellipse(32, 32, Math.round(len / 2), Math.round(h / 2) + 1, body);
  p.ellipse(32, 30, Math.round(len / 2) - 2, Math.max(1, Math.round(h / 4)), back);
  p.ellipse(32, 34, Math.round(len / 2) - 3, Math.max(1, Math.round(h / 4)), belly);
  p.px(x1 - 4, 30, P.hair); // mat
  p.px(x1 - 4, 29, P.khanLight); // anh sang mat
}

function fishRipple(p: Pix, len: number) {
  const h = Math.max(3, Math.round(len / 3.2));
  const rx = Math.round(len / 2) + 6;
  const ry = Math.round(h / 2) + 5;
  arcDots(p, 32, 32, rx, ry, 195, 285, P.drownedDrip);
  arcDots(p, 32, 32, rx, ry, 15, 105, P.drownedDrip);
}

function fishDorsal(p: Pix, x: number, y: number, c: string) {
  tri(p, x, y, x + 4, y - 5, x + 8, y, c);
}

function fishWhiskers(p: Pix, x: number, y: number, len: number) {
  p.line(x, y, x + len, y + 3, P.khanDark);
  p.line(x, y, x + len - 1, y - 3, P.khanDark);
}

// --- Ca ro: xam xanh, vay lung gai ---
export function bakeFishCaRo(stage: CropStage): Baked {
  const len = [14, 22, 32][stage];
  return bake(`farmFishRo|${stage}`, 64, 64, 32, 32, (p) => {
    fishBase(p, len, P.drownedFleshDark, P.drownedFleshDeep, P.drownedFleshLight);
    fishDorsal(p, 28, 29, P.drownedHair);
    if (stage >= 1) { p.px(30, 26, P.drownedHair); p.px(32, 25, P.drownedHair); }
    if (stage >= 2) { p.px(35, 24, P.drownedHair); p.px(38, 26, P.drownedHair); }
    fishRipple(p, len);
  });
}

// --- Ca tra: trang bac, ria mep, lung xanh dam ---
export function bakeFishCaTra(stage: CropStage): Baked {
  const len = [14, 22, 32][stage];
  return bake(`farmFishTra|${stage}`, 64, 64, 32, 32, (p) => {
    fishBase(p, len, P.khanLight, P.riverDeep, P.drownedFleshLight);
    const hx = 32 + Math.round(len / 2) - 4;
    fishWhiskers(p, hx, 33, 5 + stage * 2);
    if (stage >= 1) fishDorsal(p, 28, 28, P.drownedFleshLight);
    if (stage >= 2) p.px(40, 33, P.riverDeep);
    fishRipple(p, len);
  });
}

// --- Ca tre: vang nau, dau bet, ria dai ---
export function bakeFishCaTre(stage: CropStage): Baked {
  const len = [14, 22, 32][stage];
  return bake(`farmFishTre|${stage}`, 64, 64, 32, 32, (p) => {
    fishBase(p, len, P.mud, BAMBOO, P.tooth);
    const hx = 32 + Math.round(len / 2) - 4;
    fishWhiskers(p, hx, 33, 6 + stage * 2);
    p.line(hx, 34, hx + 6 + stage * 2, 34, P.khanDark);
    if (stage >= 2) p.line(hx, 35, hx + 6, 39, P.khanDark);
    fishRipple(p, len);
  });
}

// --- Ca loc: xanh den, dau nhon nhu ran, vay lung dai sat lung ---
export function bakeFishCaLoc(stage: CropStage): Baked {
  const len = [14, 22, 32][stage];
  return bake(`farmFishLoc|${stage}`, 64, 64, 32, 32, (p) => {
    fishBase(p, len, P.drownedFleshDeep, P.drownedHair, P.drownedFleshLight);
    const hx = 32 + Math.round(len / 2);
    tri(p, hx + 6, 29, hx + 10, 32, hx + 6, 35, P.drownedFleshDeep); // mom nhon
    p.rect(26 - stage * 2, 28, 12 + stage * 4, 2, P.drownedHair); // vay lung dai
    if (stage >= 2) { p.px(30, 33, P.drownedEye); p.px(36, 33, P.drownedEye); }
    fishRipple(p, len);
  });
}

// ------------------------------------------------------------------ 10. BEP NAU
// Bep dat + noi den + cui (khac bep lua chung: co noi + ke gia vi).
export function bakeBepNau(): Baked {
  return bake('farmBepNau', 64, 64, 32, 61, (p) => {
    p.rect(14, 36, 36, 18, P.brick);
    p.rect(14, 42, 36, 1, WOOD_D);
    p.rect(14, 48, 36, 1, WOOD_D);
    p.rect(24, 36, 1, 18, WOOD_D);
    p.rect(38, 36, 1, 18, WOOD_D);
    p.rect(12, 32, 40, 5, STONE);
    p.rect(12, 32, 40, 1, P.khanLight);
    // Cua lua + ngon lua
    p.rect(26, 40, 12, 8, P.drownedMaw);
    p.px(29, 44, P.lantern);
    p.px(32, 42, P.lanternSoft);
    p.px(35, 45, P.lantern);
    // Cui hai ben chan bep
    p.line(8, 56, 14, 50, WOOD);
    p.line(56, 56, 50, 50, WOOD);
    p.rect(6, 54, 10, 3, WOOD);
    p.rect(48, 54, 10, 3, WOOD);
    // Noi den + nap
    p.rect(20, 20, 24, 12, P.drownedHair);
    p.rect(18, 24, 3, 3, P.drownedHair);
    p.rect(43, 24, 3, 3, P.drownedHair);
    p.ellipse(32, 20, 13, 3, P.drownedHairLight);
    p.px(32, 18, P.khanLight);
    // Ke gia vi: 3 hu (muoi trang, ot do, la xanh)
    p.rect(44, 14, 16, 3, WOOD);
    p.rect(46, 8, 4, 6, P.khanLight);
    p.rect(52, 8, 4, 6, RED);
    p.rect(58, 7, 3, 7, P.leaf);
  });
}

// ------------------------------------------------------------------ 11. O RUONG TRONG
// Bo dat + be dat (chua gieo).
export function bakeFieldEmpty(): Baked {
  return bake('farmFieldEmpty', 64, 64, 32, 61, (p) => {
    p.rect(6, 44, 52, 14, P.mud);
    p.rect(4, 42, 56, 3, WOOD_D);
    p.rect(4, 42, 3, 16, WOOD_D);
    p.rect(57, 42, 3, 16, WOOD_D);
    p.rect(8, 48, 48, 1, WOOD_D);
    p.rect(8, 52, 48, 1, WOOD_D);
    p.rect(8, 56, 48, 1, WOOD_D);
    for (const [x, y] of [[14, 47], [30, 51], [46, 47], [22, 55], [50, 55]] as const) p.px(x, y, WOOD_D);
    p.line(12, 44, 12, 41, P.leaf);
    p.line(12, 42, 10, 39, P.leaf);
    p.line(52, 44, 52, 41, P.leaf);
    p.line(52, 42, 54, 39, P.weed);
  });
}

// ------------------------------------------------------------------ 12. ICON TRANG THAI
export function bakeIconWater(): Baked {
  return bake('farmIconWater', 24, 24, 12, 12, (p) => {
    p.ellipse(12, 14, 5, 5, P.drownedDrip);
    tri(p, 12, 3, 8, 12, 16, 12, P.drownedDrip);
    p.px(10, 12, P.khanLight);
    p.px(11, 15, P.riverShallow);
  });
}

export function bakeIconEgg(): Baked {
  return bake('farmIconEgg', 24, 24, 12, 12, (p) => {
    p.ellipse(12, 12, 6, 8, P.khanLight);
    p.px(9, 9, P.lanternSoft);
    p.px(15, 16, P.tooth);
    p.px(14, 17, P.tooth);
  });
}

export function bakeIconAlert(): Baked {
  return bake('farmIconAlert', 24, 24, 12, 12, (p) => {
    arcDots(p, 12, 12, 10, 10, 0, 359, P.lantern);
    // Dau "!" (font 3x5, scale 2)
    p.rect(13, 6, 2, 10, P.lanternSoft);
    p.rect(13, 18, 2, 2, P.lanternSoft);
  });
}

export function bakeIconFeed(): Baked {
  return bake('farmIconFeed', 24, 24, 12, 12, (p) => {
    p.ellipse(12, 17, 8, 4, BAMBOO);
    p.px(8, 15, P.mud);
    p.px(12, 14, WOOD);
    p.px(16, 15, P.mud);
    p.px(10, 17, GOLD);
    p.px(14, 16, GOLD);
    p.px(12, 18, WOOD);
  });
}

export function bakeIconSmoke(): Baked {
  return bake('farmIconSmoke', 24, 24, 12, 12, (p) => {
    p.ellipse(8, 18, 2, 2, P.khanLight);
    p.ellipse(14, 12, 3, 3, P.khanLight);
    p.ellipse(9, 6, 2, 2, P.khanLight);
    p.px(14, 12, P.drownedDrip);
    p.px(8, 18, P.drownedDrip);
  });
}
