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
  { t: 0.0, darkness: 0.34, amb: [44, 22, 58], grade: [255, 196, 178], shadowLength: 1.6, shadowAlpha: 0.30 }, // dawn
  { t: 0.08, darkness: 0.1, amb: [40, 26, 40], grade: [255, 236, 214], shadowLength: 0.9, shadowAlpha: 0.38 },
  { t: 0.25, darkness: 0.0, amb: [20, 24, 40], grade: [255, 255, 250], shadowLength: 0.35, shadowAlpha: 0.42 }, // noon
  { t: 0.42, darkness: 0.08, amb: [40, 22, 30], grade: [255, 226, 186], shadowLength: 1.0, shadowAlpha: 0.4 },
  { t: 0.5, darkness: 0.3, amb: [46, 22, 50], grade: [255, 178, 140], shadowLength: 1.8, shadowAlpha: 0.32 }, // dusk
  { t: 0.58, darkness: 0.56, amb: [22, 16, 52], grade: [170, 150, 215], shadowLength: 1.2, shadowAlpha: 0.18 },
  { t: 0.75, darkness: 0.7, amb: [6, 12, 36], grade: [140, 160, 220], shadowLength: 0.8, shadowAlpha: 0.14 }, // midnight
  { t: 0.92, darkness: 0.55, amb: [12, 14, 42], grade: [140, 140, 196], shadowLength: 1.2, shadowAlpha: 0.16 },
];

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
