// GĐ51 — Cân nặng (Project Zomboid, faithfully).
// Pure TypeScript so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Weight is tracked in kilograms: Zomboid starts a survivor at
//   80 kg and clamps weight to 35–140 kg (the same clamp the
//   Underweight / Obese traits push against at character creation).
// - Zomboid tracks CALORIES: the body burns roughly 2.000 kcal a day
//   at rest and more when active; food restores calories per item and
//   a sustained surplus / deficit moves weight slowly — weeks of
//   over- or under-eating, not a single meal. This module uses the
//   real-physiology conversion 1 kg of body mass ≈ 7.700 kcal, which
//   lands in the same slow range: eating nothing for a day is about
//   −0,29 kg, and a 1.200 kcal/day deficit takes ~6 days per kilo.
// - The calorie books are kept in HUNGER points (the game's own food
//   currency): 1 hunger point ≈ 15 kcal. That scale is chosen so the
//   game's own economy lines up with the daily need — hunger drains
//   100 points in ~14 game-hours, i.e. ~143 hunger/day to stay fed,
//   which is ~2.150 kcal/day against the 2.200 kcal need. A 35-hunger
//   cooked meal is ~525 kcal: a realistic dinner.
// - Weight bands (Zomboid has the same idea — very light or very
//   heavy survivors lose Fitness, and the extremes lose Strength):
//   under 60 kg = Thiếu cân, 60–100 kg = Bình thường, over 100 kg =
//   Thừa cân. Underweight costs 1 effective level of Strength and
//   Fitness and heals 25% slower (a starved body mends slowly);
//   overweight costs 1 effective level of Fitness, 10% movement
//   speed, and 25% more fatigue while running (carrying the extra
//   kilos is work). The 60–100 kg band is penalty-free.
// - Weight is settled ONCE PER GAME-DAY (at midnight, in tickClock),
//   never per frame — like erosion stages, it is a slow clock.
// - Eating counts the calories of the item EATEN (its hunger value
//   after freshness / cooking), not the hunger actually restored:
//   hunger caps at 100, but Zomboid lets you eat past full — that is
//   exactly how weight is gained. Rotten food restores 0 hunger, so
//   it also adds 0 kcal; drinks restore 0 hunger, so 0 kcal.

