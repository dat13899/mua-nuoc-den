// P8 — 1 nguon gio duy nhat cho ca game (SpriteCook: cay, co, la, khoi, mua,
// phan chieu cung 1 nhip). Moi he sway doc tu day, khong tu sin(time*…)
// rieng nua — tranh moi he 1 nhip, cay rung khong dong bo voi bong.
//
// Quy uoc pha: windSway(time, phase, amp, freq) = sin(time*freq + phase)*amp.
// Tai t = 0 tra ve dung gia tri cu (sin(phase)*amp) nen doi sang doc wind.ts
// khong lam anh doi dot ngot; cac he giu nguyen bien do/toc do cu, chi
// thong nhat nguon + pha. 2 nhom khong chung nhip (bai tuyet): cay lon sway
// cham (0.9), co/la sway nhanh (1.3/1.8), lech pha theo vi tri/seed.

/** Tan so sway cay lon (rad/s) — nhip dua cu: sin(time*0.9 + seed). */
export const WIND_FREQ_SLOW = 0.9;
/** Tan so sway co/la nhanh (rad/s) — nhip dien dien cu: sin(time*1.3 + x). */
export const WIND_FREQ_FAST = 1.3;
/** Tan so sway co tranh (rad/s) — nhip co cu: sin(clock*1.8 + …). */
export const WIND_FREQ_GRASS = 1.8;
/** Tan so rung song phan chieu (rad/s) — nhip cu: sin(sy*0.48 + time*4.8). */
export const WIND_FREQ_RIPPLE = 4.8;

/** Pha gio chung: thoi gian * tan so + lech pha theo vi tri/seed. */
export function windPhase(time: number, phase: number, freq: number = WIND_FREQ_SLOW): number {
  return time * freq + phase;
}

/** Do lech sway (-amp..amp) theo pha gio chung. */
export function windSway(time: number, phase: number, amp: number, freq: number = WIND_FREQ_SLOW): number {
  return Math.sin(windPhase(time, phase, freq)) * amp;
}

/** Do lech sway luong tu hoa (so nguyen) — lam key cache cac tu the bake
 *  san (dua 7 tu the, chuoi 5 tu the, duoc 3 muc): -amp..amp. */
export function windSwayQ(time: number, phase: number, amp: number, freq: number = WIND_FREQ_SLOW): number {
  return Math.round(windSway(time, phase, amp, freq));
}

/** Lech pha on dinh theo vi tri (hash, khong random moi khung): cay gan
 *  nhau lech it, cay xa nhau lech nhieu. Cung ham hash grass dung cho seed. */
export function phaseFor(x: number, y: number): number {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return (h - Math.floor(h)) * Math.PI * 2;
}

/** Gio hien tai: huong (+1 = thoi ve dong, nhu mua nghieng) + manh
 *  (lay tu weather.wind + gust; mac dinh 0.3 = troi quang). Game set 1 lan
 *  moi khung; cac he sway doc qua getWind()/windAmp(). */
export interface WindState {
  dir: 1 | -1;
  strength: number;
}
let currentWind: WindState = { dir: 1, strength: 0.3 };

export function setWind(dir: 1 | -1, strength: number): void {
  currentWind = { dir, strength };
}

export function getWind(): WindState {
  return currentWind;
}

/** Gio tai 1 diem: (huong, manh) hien tai + pha gio tai diem do. */
export function wind(time: number, x: number, y: number): { dir: 1 | -1; strength: number; phase: number } {
  return { dir: currentWind.dir, strength: currentWind.strength, phase: windPhase(time, phaseFor(x, y)) };
}

/** Bien do sway co tinh cuong do gio: troi quang (strength 0.3) = 1x dung
 *  nhu cu, mua/gio chuong (strength ~1) = ~1.35x. */
export function windAmp(amp: number, strength: number = currentWind.strength): number {
  return amp * (0.85 + 0.5 * Math.min(1.5, Math.max(0, strength)));
}
