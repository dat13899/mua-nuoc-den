// Day/night clock driving ambient darkness, colour grade and sun (shadow) direction.
// time01: 0 = dawn, 0.25 = noon, 0.5 = dusk, 0.75 = midnight.

export interface SkyState {
  /** Alpha of the darkness layer the lighting system punches lights into (0 = full daylight). */
  darkness: number;
  /** Multiply-blend colour grade applied over the scene. */
  gradeR: number;
  gradeG: number;
  gradeB: number;
  /** Colour of the darkness layer (deep blue at night, violet at dusk/dawn) */
  ambR: number;
  ambG: number;
  ambB: number;
  /** Unit vector the shadows fall along (away from the sun/moon), in world space. */
  shadowDirX: number;
  shadowDirY: number;
  /** World units of shadow per world unit of object height. */
  shadowLength: number;
  /** Opacity of cast shadows. */
  shadowAlpha: number;
  /** P6: do lanh k 0..1 (0 = trua, 1 = nua dem) — cong thuc lam lanh bai tuyet. */
  coolK: number;
}

interface Key {
  t: number;
  darkness: number;
  grade: [number, number, number];
  amb: [number, number, number];
  shadowLength: number;
  shadowAlpha: number;
}

// Keyframes around the clock; last key wraps to the first.
const KEYS: Key[] = [
  { t: 0.0, darkness: 0.34, amb: [52, 26, 44], grade: [255, 205, 178], shadowLength: 1.6, shadowAlpha: 0.30 }, // dawn
  { t: 0.08, darkness: 0.1, amb: [40, 26, 40], grade: [255, 236, 214], shadowLength: 0.9, shadowAlpha: 0.38 },
  { t: 0.25, darkness: 0.0, amb: [20, 24, 40], grade: [255, 255, 250], shadowLength: 0.35, shadowAlpha: 0.42 }, // noon
  { t: 0.42, darkness: 0.08, amb: [46, 26, 34], grade: [255, 222, 188], shadowLength: 1.0, shadowAlpha: 0.4 },
  { t: 0.5, darkness: 0.3, amb: [50, 28, 44], grade: [255, 208, 170], shadowLength: 1.8, shadowAlpha: 0.32 }, // dusk
  { t: 0.58, darkness: 0.52, amb: [22, 16, 52], grade: [170, 150, 215], shadowLength: 1.2, shadowAlpha: 0.18 },
  { t: 0.75, darkness: 0.64, amb: [6, 12, 36], grade: [140, 160, 220], shadowLength: 0.8, shadowAlpha: 0.14 }, // midnight
  { t: 0.92, darkness: 0.5, amb: [12, 14, 42], grade: [140, 140, 196], shadowLength: 1.2, shadowAlpha: 0.16 },
];

// ---------------------------------------------------------------------------
// P6 SpriteCook — cong thuc lam lanh (bai tuyet, muc anh sang).
//   c = (c*(1-0.35k) + xam*0.35k) * (1-0.12k, 1-0.05k, 1+0.10k)
//   bong multiply (0.56,0.62,0.74) -> (0.66,0.74,0.92)
// k chay muot qua cac moc 0.12/0.38/0.62/0.86 theo giai doan, = 1 o dem sau.
// Keyframe grade/amb giu lam MAU NEN AM; grade/amb cuoi = cong thuc tren
// mau nen. Trua k = 0 tuyet doi nen grade trua bang dung keyframe goc.
// ---------------------------------------------------------------------------
/** Do lanh k tu darkness: 0 khi darkness <= 0.08, 1 khi darkness >= 0.64. */
export function coolK(darkness: number): number {
  const c = Math.min(1, Math.max(0, (darkness - 0.08) / (0.64 - 0.08)));
  return c * c * (3 - 2 * c); // smoothstep
}

/** Lam lanh 1 mau: giam bao hoa 35% ve xam roi dich kenh (-12% R, -5% G, +10% B). */
export function coolColor(c: [number, number, number], k: number): [number, number, number] {
  const grey = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const m = 1 - 0.35 * k;
  const g = grey * 0.35 * k;
  const cl = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
  return [
    cl((c[0] * m + g) * (1 - 0.12 * k)),
    cl((c[1] * m + g) * (1 - 0.05 * k)),
    cl((c[2] * m + g) * (1 + 0.10 * k)),
  ];
}

/** He so nhan mau bong: (0.56,0.62,0.74) -> (0.66,0.74,0.92) khi k 0 -> 1. */
export function shadowFactor(k: number): [number, number, number] {
  return [0.56 + 0.10 * k, 0.62 + 0.12 * k, 0.74 + 0.18 * k];
}

/** Do toi tai thoi diem t01 (noi suy keyframe nhu recompute, khong can instance). */
export function darknessAt(t01: number): number {
  const t = ((t01 % 1) + 1) % 1;
  let i = KEYS.length - 1;
  while (i > 0 && KEYS[i].t > t) i--;
  const a = KEYS[i];
  const b = KEYS[(i + 1) % KEYS.length];
  const span = (b.t > a.t ? b.t : b.t + 1) - a.t;
  const f = span > 0 ? (t - a.t) / span : 0;
  const e = f * f * (3 - 2 * f);
  return a.darkness + (b.darkness - a.darkness) * e;
}

/** Do lanh k tai thoi diem t01 — dung chung cho day_cycle + backdrop. */
export function coolKAt(t01: number): number {
  return coolK(darknessAt(t01));
}

export class DayCycle {
  time01: number;
  /** Real seconds for one full day. */
  dayLength: number;
  readonly state: SkyState = {
    darkness: 0,
    gradeR: 255,
    gradeG: 255,
    gradeB: 255,
    ambR: 4,
    ambG: 7,
    ambB: 14,
    shadowDirX: 0,
    shadowDirY: 1,
    shadowLength: 0,
    shadowAlpha: 0,
    coolK: 0,
  };

  constructor(dayLength: number = 300, startTime01: number = 0.12) {
    this.dayLength = dayLength;
    this.time01 = startTime01;
    this.recompute();
  }

  update(dt: number) {
    this.time01 = (this.time01 + dt / this.dayLength) % 1;
    this.recompute();
  }

  private recompute() {
    const t = this.time01;
    let i = KEYS.length - 1;
    while (i > 0 && KEYS[i].t > t) i--;
    const a = KEYS[i];
    const b = KEYS[(i + 1) % KEYS.length];
    const span = (b.t > a.t ? b.t : b.t + 1) - a.t;
    const f = span > 0 ? (t - a.t) / span : 0;
    const e = f * f * (3 - 2 * f); // smoothstep: chuyen mau cham dan o hai dau doan keyframe
    const lerp = (x: number, y: number) => x + (y - x) * e;

    const s = this.state;
    s.darkness = lerp(a.darkness, b.darkness);
    s.gradeR = Math.round(lerp(a.grade[0], b.grade[0]));
    s.gradeG = Math.round(lerp(a.grade[1], b.grade[1]));
    s.gradeB = Math.round(lerp(a.grade[2], b.grade[2]));
    s.ambR = Math.round(lerp(a.amb[0], b.amb[0]));
    s.ambG = Math.round(lerp(a.amb[1], b.amb[1]));
    s.ambB = Math.round(lerp(a.amb[2], b.amb[2]));
    s.shadowLength = lerp(a.shadowLength, b.shadowLength);
    s.shadowAlpha = lerp(a.shadowAlpha, b.shadowAlpha);

    // P6: grade/amb cuoi = cong thuc lam lanh tren keyframe (keyframe la
    // mau nen am). k = 0 o trua nen grade trua khong doi (pixel-perfect);
    // hoang hon/binh minh bot do-nau, dem lanh xanh (B > R ro).
    const k = coolK(s.darkness);
    s.coolK = k;
    const cg = coolColor([s.gradeR, s.gradeG, s.gradeB], k);
    s.gradeR = cg[0];
    s.gradeG = cg[1];
    s.gradeB = cg[2];
    const sf = shadowFactor(k);
    s.ambR = Math.round(Math.min(255, s.ambR * sf[0]));
    s.ambG = Math.round(Math.min(255, s.ambG * sf[1]));
    s.ambB = Math.round(Math.min(255, s.ambB * sf[2]));

    // Sun rises east, sets west (shadows sweep west -> north-ish -> east); moon takes over at night.
    // Sun arc phase over daytime half [0, 0.5], moon over [0.5, 1].
    const arc = (t < 0.5 ? t / 0.5 : (t - 0.5) / 0.5) * Math.PI;
    // Light comes from "behind" the scene (north), so shadows lean toward the camera (+y) and stay
    // visible in front of objects in the 3/4 view; facades facing the camera sit in soft shade.
    s.shadowDirX = -Math.cos(arc);
    s.shadowDirY = 0.45 + Math.sin(arc) * 0.25;
    const len = Math.hypot(s.shadowDirX, s.shadowDirY);
    s.shadowDirX /= len;
    s.shadowDirY /= len;
  }

  get isNight(): boolean {
    return this.time01 > 0.55 && this.time01 < 0.95;
  }
}
