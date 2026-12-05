// GĐ1 — Sống còn cơ bản: tuning numbers + pure helpers (no Phaser here,
// so they can be unit-checked from node with esbuild).
//
// Time: 1 real second = 1 in-game minute. A full day = 24 real minutes.
// Stats drain per REAL second (= per in-game minute):
//   hunger 100 -> 0 in ~14 game-hours (14 real min)
//   thirst 100 -> 0 in ~10 game-hours (10 real min)
//   fatigue 100 -> 0 in ~16 game-hours awake (16 real min)

export const SURVIVAL = {
  // --- player ---
  walkSpeed: 4.2, // m/s
  runSpeed: 6.5, // m/s while Shift is held
  runFatigueDrain: 0.05, // extra fatigue / real second while running
  fatigueSlowMult: 0.6, // speed multiplier when fatigue hits 0
  idleFatigueRegen: 0.05, // fatigue / real second while standing still
  maxHealth: 100,
  maxHunger: 100,
  maxThirst: 100,
  maxFatigue: 100,
  hungerDrain: 100 / (14 * 60), // per real second
  thirstDrain: 100 / (10 * 60), // per real second
  fatigueDrain: 100 / (16 * 60), // per real second while awake
  starveHealthDrain: 0.05, // HP / real second per empty stat (hunger or thirst)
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
  zombieCount: 40,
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
  zombieSpawnMinDist: 60, // m from the player spawn
  zombieDeathFade: 2.0, // s a corpse stays before disappearing
  // --- clock ---
  startMinutes: 9 * 60, // Day 1, 09:00
  minutesPerDay: 1440,
  nightDarkness: 0.55, // overlay alpha at full night
  // --- pickups ---
  foodCount: 12,
  waterCount: 12,
  pickupRadius: 1.5, // m: walk-over radius
} as const;

/** Split absolute in-game minutes into day / hour / minute. */
export function clockParts(totalMinutes: number): { day: number; hour: number; minute: number } {
  const day = Math.floor(totalMinutes / SURVIVAL.minutesPerDay) + 1;
  const inDay = totalMinutes % SURVIVAL.minutesPerDay;
  return { day, hour: Math.floor(inDay / 60), minute: Math.floor(inDay % 60) };
}

/** Night is 21:00–05:00. */
export function isNight(hour: number): boolean {
  return hour >= 21 || hour < 5;
}

/** Darkness overlay alpha (0 = full day, 0.55 = full night). */
export function darknessAt(hour: number): number {
  const n = SURVIVAL.nightDarkness;
  if (hour >= 6 && hour < 18) return 0;
  if (hour >= 18 && hour < 21) return ((hour - 18) / 3) * n;
  if (hour >= 21 || hour < 5) return n;
  return n * (1 - (hour - 5)); // 05:00–06:00 dawn ramp
}

/** "09:00" style clock label. */
export function clockLabel(totalMinutes: number): string {
  const { day, hour, minute } = clockParts(totalMinutes);
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `Ngày ${day} | ${hh}:${mm} ${isNight(hour) ? '☾ Đêm' : '☀ Ban ngày'}`;
}
