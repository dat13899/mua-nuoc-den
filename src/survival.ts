// GĐ1 — Sống còn cơ bản + GĐ2 — ngày dài theo chuẩn Zomboid:
// tuning numbers + pure helpers (no Phaser here, so they can be
// unit-checked from node with esbuild).
//
// Time (Zomboid default: 1 real hour = 1 game day):
//   1 real second = 0.4 in-game minutes. A full day = 60 real minutes.
// Stats drain per IN-GAME minute (so they last the same number of
// game-hours whatever the day length is):
//   hunger 100 -> 0 in ~24 game-hours
//   thirst 100 -> 0 in ~32 game-hours
//   fatigue 100 -> 0 in ~16 game-hours awake
// Starving / dehydrated: -3 HP per game-hour per empty stat.
// (fix-balance: was 14h hunger / 10h thirst — 2-3.5x faster than
// vanilla. Zomboid B42: thirst falls ~2.875%/game-hour, so a full
// meter lasts ~35 game-hours ("Thirst" moodle at 2.875%/h —
// wiki/Thirst); hunger reaches "Hungry" after ~24 game-hours.
// 32h thirst sits inside that vanilla band; 24h hunger matches
// the vanilla "Hungry" timing. Only the drain RATE changed — the
// moodle thresholds (45/30/15) and HP drain are untouched.)

export const SURVIVAL = {
  // --- player ---
  walkSpeed: 4.2, // m/s
  runSpeed: 6.5, // m/s while Shift is held
  runFatigueDrainPerMin: 0.125, // extra fatigue / game-minute while running
  // fix-balance (B7): fatigue 0 no longer slows WALKING at all (was
  // x0.6). In Zomboid, Exhausted blocks sprinting, it does not make
  // you shuffle slower than a shambler — the old x0.6 stacked with
  // wound/pain slows into a death spiral (exhausted + hurt = slower
  // than the zombie chasing you, so you get hit again). Fatigue 0
  // still blocks running (the `fatigue > 0` gate in MapScene), so
  // exhaustion still costs you the sprint — just not the escape.
  fatigueSlowMult: 1.0, // speed multiplier when fatigue hits 0
  // fix-balance (B7): standing still recovers fatigue 4x faster than
  // before (was 0.125). A few seconds standing still buys back a
  // sprint burst, so "fatigue 0" is a breather, not a death
  // sentence. The day-long drain (fatigueDrainPerMin, ~16h awake)
  // is unchanged, so sleep pressure is exactly as before.
  idleFatigueRegenPerMin: 0.5, // fatigue / game-minute while standing still
  maxHealth: 100,
  maxHunger: 100,
  maxThirst: 100,
  maxFatigue: 100,
  hungerDrainPerMin: 100 / (24 * 60), // per game-minute — 24h to empty (vanilla "Hungry" timing)
  thirstDrainPerMin: 100 / (32 * 60), // per game-minute — 32h to empty (vanilla ~2.875%/h ≈ 35h)
  fatigueDrainPerMin: 100 / (16 * 60), // per game-minute while awake
  starveHpPerHour: 3, // HP / game-hour per empty stat (hunger or thirst)
  foodRestore: 30, // hunger per canned food
  waterRestore: 40, // thirst per water bottle
  // --- katana ---
  attackRange: 2.0, // m
  attackArcCos: 0.5, // cos(60deg): 120-degree arc in front
  attackDamage: 25,
  attackCooldown: 0.5, // s
  attackKnockback: 1.5, // m
  swingTime: 0.25, // s the slash arc is drawn
  // --- zombie (shambler) ---
  // zombie-density: Zomboid town density, not the early-prototype 40.
  // Normal starts with 200 zombies on the streets (Easy 120 / Hard 300
  // via the difficulty multiplier); the cap is POP.cap in zombies.ts.
  zombieCount: 200,
  zombieHp: 50,
  zombieWalkSpeed: 1.0, // m/s
  zombieChaseSpeed: 2.2, // m/s
  zombieNightSpeedMult: 1.18, // chase 2.6 / walk 1.18 at night
  zombieSight: 25, // m (day)
  zombieSightNight: 30, // m
  zombieHearWalk: 8, // m: hears the player walking
  zombieHearRun: 20, // m: hears the player running
  zombieAttackRange: 1.2, // m
  zombieAttackCooldown: 1.2, // s
  zombieAttackDamage: 10,
  zombieDeathFade: 2.0, // s a corpse stays before disappearing
  // --- clock (Zomboid default day length: 1 real hour = 1 game day) ---
  startMinutes: 9 * 60, // Day 1, 09:00
  minutesPerDay: 1440,
  minPerRealSec: 0.4, // game-minutes advanced per real second
  dayLengthRealSec: 3600, // 1 real hour per game day
  nightDarkness: 0.55, // overlay alpha at full night
  // --- pickups ---
  foodCount: 12,
  waterCount: 12,
  stickCount: 6, // GĐ4: branches on the ground (crafting material)
  pickupRadius: 1.5, // m: walk-over radius
} as const;

/** Split absolute in-game minutes into day / hour / minute. */
export function clockParts(totalMinutes: number): { day: number; hour: number; minute: number } {
  const day = Math.floor(totalMinutes / SURVIVAL.minutesPerDay) + 1;
  const inDay = totalMinutes % SURVIVAL.minutesPerDay;
  return { day, hour: Math.floor(inDay / 60), minute: Math.floor(inDay % 60) };
}

/** Night is sunset–sunrise (GĐ8: seasonal — summer 21:00-05:00, winter 17:00-07:00). */
export function isNight(hour: number, sunrise = 5, sunset = 21): boolean {
  return hour >= sunset || hour < sunrise;
}

/**
 * Darkness overlay alpha (0 = full day, 0.55 = full night).
 * GĐ8: sunrise/sunset are seasonal (defaults = summer, the old fixed
 * hours). Dawn is sunrise..sunrise+1, dusk is sunset-3..sunset.
 */
export function darknessAt(hour: number, sunrise = 5, sunset = 21): number {
  const n = SURVIVAL.nightDarkness;
  if (hour >= sunrise + 1 && hour < sunset - 3) return 0;
  if (hour >= sunset - 3 && hour < sunset) return ((hour - (sunset - 3)) / 3) * n;
  if (hour >= sunset || hour < sunrise) return n;
  return n * (1 - (hour - sunrise)); // sunrise..sunrise+1 dawn ramp
}

/** "Ngày 1 | 09:00 Ban ngày" — plain text only, no sun/moon glyphs (GĐ2). */
export function clockLabel(totalMinutes: number): string {
  const { day, hour, minute } = clockParts(totalMinutes);
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `Ngày ${day} | ${hh}:${mm} ${isNight(hour) ? 'Đêm' : 'Ban ngày'}`;
}

/** Fill fraction 0..1 of a HUD stat bar (pure, so the check script can test it). */
export function barFrac(value: number, max: number): number {
  return Math.max(0, Math.min(1, value / max));
}
