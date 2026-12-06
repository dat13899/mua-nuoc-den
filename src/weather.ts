// GĐ8 — Weather, seasons, body temperature, power/water shutoff,
// generator, rain collector, radio & TV. Pure TypeScript (no Phaser)
// so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Weather is a Markov chain over in-game hours, generated as a
//   deterministic per-day timeline (seeded by run seed + day), so the
//   09:00 radio forecast for tomorrow is always right. Rain/fog cut
//   visibility (zombie sight), rain muffles sound a little, rain makes
//   the player wet.
// - The run starts on Zomboid's default date: July 9 (summer).
//   Seasons shift day length (summer 05:00-21:00, winter 07:00-17:00)
//   and base temperature; crops do not grow in winter.
// - Power/water shut off on random days 1-31 after the start
//   (Zomboid sandbox: 0-30 days). The radio warns the day before.
// - A powered fridge ages food 4x slower; an unpowered fridge is just
//   a cupboard. A generator (10 fuel, 0.5/h, 20m radius, 30m noise)
//   re-powers nearby buildings. A rain-collector barrel (40 units)
//   gathers rainwater. Radios run on batteries (1 per 6 game-hours
//   of listening); TVs need power and air Life-and-Living shows at
//   06:00 / 12:00 / 18:00 (watching trains the matching skill).

import { heatPenaltyC } from './clothing';

export type WeatherKind = 'clear' | 'cloudy' | 'rain_light' | 'rain_heavy' | 'fog' | 'snow';

export const WEATHER_NAME: Record<WeatherKind, string> = {
  clear: 'Trời quang',
  cloudy: 'Nhiều mây',
  rain_light: 'Mưa nhẹ',
  rain_heavy: 'Mưa to',
  fog: 'Sương mù',
  snow: 'Tuyết rơi',
};

export interface WeatherProps {
  /** shortest / longest a stretch of this weather lasts, in game-hours */
  minHours: number;
  maxHours: number;
  /** zombie sight range multiplier (fog 0.35 = nearly blind) */
  visMult: number;
  /** zombie hearing radius multiplier (rain muffles footsteps) */
  hearMult: number;
  /** wetness gained per game-minute while outdoors in this weather */
  wetPerMin: number;
  /** °C added to the ambient temperature */
  tempMod: number;
  /** extra darkness-overlay alpha while this weather lasts */
  darkAdd: number;
}

export const WEATHER: Record<WeatherKind, WeatherProps> = {
  clear: { minHours: 3, maxHours: 8, visMult: 1, hearMult: 1, wetPerMin: 0, tempMod: 0, darkAdd: 0 },
  cloudy: { minHours: 2, maxHours: 6, visMult: 0.95, hearMult: 1, wetPerMin: 0, tempMod: -2, darkAdd: 0.05 },
  rain_light: { minHours: 1, maxHours: 4, visMult: 0.8, hearMult: 0.9, wetPerMin: 2, tempMod: -3, darkAdd: 0.12 },
  rain_heavy: { minHours: 1, maxHours: 3, visMult: 0.6, hearMult: 0.75, wetPerMin: 4, tempMod: -5, darkAdd: 0.15 },
  fog: { minHours: 1, maxHours: 3, visMult: 0.35, hearMult: 1, wetPerMin: 0, tempMod: -1, darkAdd: 0.08 },
  snow: { minHours: 2, maxHours: 6, visMult: 0.7, hearMult: 0.85, wetPerMin: 1, tempMod: -2, darkAdd: 0.1 },
};

// --- weather Markov chain ----------------------------------------------------
export type Season = 'summer' | 'autumn' | 'winter' | 'spring';

export const SEASON_NAME: Record<Season, string> = {
  summer: 'Mùa hè',
  autumn: 'Mùa thu',
  winter: 'Mùa đông',
  spring: 'Mùa xuân',
};

/** Transition weights: current weather -> [next weather, weight]. */
const NEXT: Record<Season, Record<WeatherKind, [WeatherKind, number][]>> = {
  summer: {
    clear: [['clear', 6], ['cloudy', 3], ['rain_light', 1]],
    cloudy: [['clear', 3], ['cloudy', 4], ['rain_light', 2], ['rain_heavy', 1]],
    rain_light: [['cloudy', 4], ['rain_light', 3], ['clear', 2], ['rain_heavy', 1]],
    rain_heavy: [['rain_light', 5], ['cloudy', 3], ['clear', 1]],
    fog: [['clear', 5], ['cloudy', 3]],
    snow: [['clear', 6], ['cloudy', 3]],
  },
  autumn: {
    clear: [['clear', 4], ['cloudy', 4], ['rain_light', 2]],
    cloudy: [['rain_light', 4], ['cloudy', 3], ['clear', 2], ['fog', 1]],
    rain_light: [['rain_heavy', 2], ['rain_light', 3], ['cloudy', 4], ['clear', 1]],
    rain_heavy: [['rain_light', 5], ['cloudy', 3]],
    fog: [['cloudy', 4], ['clear', 3], ['rain_light', 1]],
    snow: [['cloudy', 5], ['clear', 3]],
  },
  winter: {
    clear: [['clear', 5], ['cloudy', 3], ['snow', 1]],
    cloudy: [['snow', 3], ['cloudy', 3], ['clear', 2], ['fog', 1]],
    rain_light: [['snow', 3], ['cloudy', 4], ['clear', 2]],
    rain_heavy: [['snow', 4], ['cloudy', 3]],
    fog: [['cloudy', 4], ['clear', 3], ['snow', 1]],
    snow: [['snow', 4], ['cloudy', 4], ['clear', 2]],
  },
  spring: {
    clear: [['clear', 4], ['cloudy', 4], ['rain_light', 1]],
    cloudy: [['rain_light', 4], ['cloudy', 3], ['clear', 2], ['fog', 1]],
    rain_light: [['rain_heavy', 2], ['rain_light', 3], ['cloudy', 3], ['clear', 2]],
    rain_heavy: [['rain_light', 5], ['cloudy', 3]],
    fog: [['cloudy', 4], ['clear', 4]],
    snow: [['cloudy', 5], ['clear', 3]],
  },
};

/** Next weather after `current` in this season. Snow only ever falls in winter. */
export function nextWeatherKind(
  current: WeatherKind,
  season: Season,
  rng: () => number,
): WeatherKind {
  const options = NEXT[season][current].filter(
    ([k]) => k !== 'snow' || season === 'winter',
  );
  const total = options.reduce((s, [, w]) => s + w, 0);
  let roll = rng() * total;
  for (const [kind, w] of options) {
    roll -= w;
    if (roll <= 0) return kind;
  }
  return options[options.length - 1][0];
}

export interface WeatherSeg {
  /** in-day minutes this stretch starts at (0..1439) */
  startMin: number;
  kind: WeatherKind;
  durationMin: number;
}

/** One full day of weather: stretches covering exactly 1440 minutes. */
export function genDayWeather(
  season: Season,
  prevKind: WeatherKind,
  rng: () => number,
): WeatherSeg[] {
  const segs: WeatherSeg[] = [];
  let t = 0;
  let kind = prevKind;
  while (t < 1440) {
    const p = WEATHER[kind];
    let dur = Math.round((p.minHours + rng() * (p.maxHours - p.minHours)) * 60);
    dur = Math.min(dur, 1440 - t);
    segs.push({ startMin: t, kind, durationMin: dur });
    t += dur;
    if (t < 1440) kind = nextWeatherKind(kind, season, rng);
  }
  return segs;
}

/** Weather at an in-day minute inside a day's segments. */
export function weatherAt(segs: WeatherSeg[], inDayMin: number): WeatherKind {
  for (const s of segs) {
    if (inDayMin >= s.startMin && inDayMin < s.startMin + s.durationMin) return s.kind;
  }
  return segs.length > 0 ? segs[segs.length - 1].kind : 'clear';
}

// --- calendar / seasons --------------------------------------------------------
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * Calendar date of an in-game day. Day 1 = 9 July 1993, Zomboid's
 * default start date. (Leap years are ignored — 1993 is not one, and
 * a run rarely spans a year boundary.)
 */
export function dateOfDay(day: number): { year: number; month: number; dayOfMonth: number } {
  let year = 1993;
  let month = 7;
  let dom = 9;
  let left = day - 1;
  while (left > 0) {
    const dim = MONTH_DAYS[month - 1];
    const step = Math.min(left, dim - dom + 1);
    dom += step;
    left -= step;
    if (dom > dim) {
      dom = 1;
      month++;
      if (month > 12) {
        month = 1;
        year++;
      }
    }
  }
  return { year, month, dayOfMonth: dom };
}

export function seasonOf(month: number): Season {
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  if (month === 12 || month <= 2) return 'winter';
  return 'spring';
}

export interface SeasonParams {
  sunrise: number; // hour the sun comes up
  sunset: number; // hour the sun goes down
  baseTemp: number; // °C at midday, clear sky (Kentucky-like climate)
}

export const SEASON_PARAMS: Record<Season, SeasonParams> = {
  summer: { sunrise: 5, sunset: 21, baseTemp: 27 },
  autumn: { sunrise: 6, sunset: 18.5, baseTemp: 18 },
  winter: { sunrise: 7, sunset: 17, baseTemp: 1 },
  spring: { sunrise: 6, sunset: 19, baseTemp: 15 },
};

/** Ambient temperature: base + diurnal swing (coldest ~03:00, warmest ~15:00) + weather. */
export function ambientTemp(season: Season, hour: number, weather: WeatherKind): number {
  const base = SEASON_PARAMS[season].baseTemp;
  const swing = -Math.cos(((hour - 3) / 24) * Math.PI * 2) * 5;
  return base + swing + WEATHER[weather].tempMod;
}

// --- wetness / body temperature --------------------------------------------------
/** Wetness 0..100 after `gmin` game-minutes. Rain soaks (water
 * resistance slows it: 1.0 = a raincoat, fully dry; 0.8 = áo mưa
 * cánh dơi, 20% of the rain still gets through — GĐ66 graded the
 * old boolean, which blocked rain 100% for both); indoors dries fast. */
export function tickWetness(
  wetness: number,
  weather: WeatherKind,
  indoors: boolean,
  waterResist: number,
  gmin: number,
): number {
  const p = WEATHER[weather];
  if (indoors) return Math.max(0, wetness - 1.5 * gmin);
  if (p.wetPerMin > 0) {
    return Math.min(100, wetness + p.wetPerMin * (1 - waterResist) * gmin);
  }
  return Math.max(0, wetness - 0.5 * gmin);
}

/**
 * Target core temperature (°C). Insulation can only bring you back to
 * 37 — it never warms you above it. Heat only bites above 30°C ambient
 * (plus +1 while running in the heat).
 * GĐ66: warmth ALSO traps heat above 30°C (heatPenaltyC — a sweater
 * in a 32°C midday pushes the target up; a t-shirt does not). Before
 * GĐ66 the heat branch ignored clothing entirely, so a sweater was
 * as cool as bare skin in summer — the opposite of Zomboid
 * ("wear less clothing" is the Hyperthermia level-1 tip, B42).
 * GĐ15 `coldResist`: Outdoorsman +1.5 (≈ one extra warmth point
 * against the cold), Prone to Illness -1.5 (the cold bites harder).
 */
export function bodyTempTarget(
  ambient: number,
  wetness: number,
  warmth: number,
  indoors: boolean,
  nearHeat: boolean,
  running: boolean,
  coldResist = 0,
): number {
  if (ambient > 30)
    return 37 + (ambient - 30) * 0.3 + (running ? 1 : 0) + heatPenaltyC(warmth);
  const coldStress = Math.max(
    0,
    (15 - ambient) * 0.5 + wetness * 0.06 - warmth * 1.5 - (indoors ? 1.5 : 0) - (nearHeat ? 2 : 0) - coldResist,
  );
  return 37 - coldStress;
}

/** Drift core temperature toward the target (0.03°C per game-minute). */
export function tickBodyTemp(current: number, target: number, gmin: number): number {
  const rate = 0.03;
  const d = target - current;
  const step = Math.max(-rate * gmin, Math.min(rate * gmin, d));
  return current + step;
}

export interface BodyStatus {
  level: number; // 0 fine, 1 cold/hot, 2 hypothermia/heatstroke
  label: string;
  hpDrainPerHour: number;
  fatigueMult: number;
  thirstMult: number;
}

/** Cold / heat status from the core temperature (Zomboid-style). */
export function bodyStatus(bodyTemp: number): BodyStatus {
  if (bodyTemp < 33)
    return { level: 2, label: 'Hạ thân nhiệt!', hpDrainPerHour: 4, fatigueMult: 2, thirstMult: 1 };
  if (bodyTemp < 35.5)
    return { level: 1, label: 'Lạnh', hpDrainPerHour: 1, fatigueMult: 1.5, thirstMult: 1 };
  if (bodyTemp > 39.5)
    return { level: 2, label: 'Say nắng!', hpDrainPerHour: 2, fatigueMult: 1.5, thirstMult: 2 };
  if (bodyTemp > 38)
    return { level: 1, label: 'Nóng', hpDrainPerHour: 0, fatigueMult: 1, thirstMult: 1.5 };
  return { level: 0, label: '', hpDrainPerHour: 0, fatigueMult: 1, thirstMult: 1 };
}

// --- power / water shutoff -------------------------------------------------------
/**
 * Roll the shutoff days once per run. `powerDay` is the first day
 * WITHOUT power (1 = off from the very start — Zomboid sandbox allows
 * 0-30 days, so the shutoff lands on day 1..31).
 */
export function rollShutoffs(rng: () => number): { powerDay: number; waterDay: number } {
  return { powerDay: 1 + Math.floor(rng() * 31), waterDay: 1 + Math.floor(rng() * 31) };
}

export function isPowerOn(day: number, powerDay: number): boolean {
  return day < powerDay;
}

export function isWaterOn(day: number, waterDay: number): boolean {
  return day < waterDay;
}

// --- fridge (powered cooling) ------------------------------------------------------
export const FRIDGE_SLOW = 4; // food in a powered fridge ages 4x slower

/** Effective age of a perishable after `fridgeMin` minutes in a powered fridge. */
export function fridgeEffectiveAge(ageMin: number, fridgeMin: number): number {
  return Math.max(0, ageMin - fridgeMin * (1 - 1 / FRIDGE_SLOW));
}

// --- generator ---------------------------------------------------------------------
export const GENERATOR = {
  fuelCap: 10, // units of gasoline a generator holds
  usePerHour: 0.5, // units burned per game-hour while running (20 game-hours per tank)
  radius: 20, // m: buildings within this of a running generator are powered
  noiseRadius: 30, // m: zombies hear a running generator (re-emitted every 5s)
} as const;

// --- rain collector ------------------------------------------------------------------
export const COLLECTOR = {
  cap: 40, // water units a barrel holds (1 unit = 1 bottle, or 1/4 of a watering can)
  lightPerHour: 2, // units gathered per game-hour of light rain
  heavyPerHour: 6, // ... heavy rain
  snowPerHour: 0.5, // ... snow (melts slowly)
} as const;

/** Water units a collector gathers per game-hour in this weather. */
export function collectorGainPerHour(weather: WeatherKind): number {
  if (weather === 'rain_light') return COLLECTOR.lightPerHour;
  if (weather === 'rain_heavy') return COLLECTOR.heavyPerHour;
  if (weather === 'snow') return COLLECTOR.snowPerHour;
  return 0;
}

// --- radio -----------------------------------------------------------------------------
export const RADIO = {
  batteryMin: 360, // one battery = 6 game-hours of listening
} as const;

// --- TV (Life and Living) --------------------------------------------------------------
export interface TvShow {
  hour: number; // show starts at this hour, runs 1 game-hour
  name: string;
  skill: string; // SkillId of the skill the show trains
}

export const TV_SHOWS: TvShow[] = [
  { hour: 6, name: 'Nấu ăn cùng đầu bếp', skill: 'cooking' },
  { hour: 12, name: 'Nghề mộc cơ bản', skill: 'carpentry' },
  { hour: 18, name: 'Y tế gia đình', skill: 'firstAid' },
];

/** The show airing at this hour (null between shows). */
export function tvShowAt(hour: number): TvShow | null {
  const h = Math.floor(hour);
  return TV_SHOWS.find((s) => s.hour === h) ?? null;
}

/** The next show after this hour (tomorrow's 06:00 show if none left today). */
export function nextTvShow(hour: number): TvShow {
  for (const s of TV_SHOWS) if (s.hour > hour) return s;
  return TV_SHOWS[0];
}

/** XP for watching a full 1-hour show (Zomboid: one show is a real chunk of XP). */
export const TV_XP = 15;

// --- forecast ----------------------------------------------------------------------------
/** One-line forecast for a day: its dominant weather + temperature range. */
export function forecastText(segs: WeatherSeg[], season: Season): string {
  let main: WeatherKind = 'clear';
  let maxDur = 0;
  for (const s of segs) {
    if (s.durationMin > maxDur) {
      maxDur = s.durationMin;
      main = s.kind;
    }
  }
  const tMorning = Math.round(ambientTemp(season, 6, main));
  const tAfter = Math.round(ambientTemp(season, 15, main));
  const lo = Math.min(tMorning, tAfter);
  const hi = Math.max(tMorning, tAfter);
  return `${WEATHER_NAME[main]}, ${lo}–${hi}°C`;
}
