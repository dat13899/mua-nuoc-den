import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ8 logic self-check (node, no browser): bundles src/weather.ts,
// src/items.ts, src/interior.ts, src/food.ts, src/crafting.ts and
// src/zombies.ts with esbuild and asserts the weather / temperature /
// shutoff / generator / radio-TV / season logic, plus the scene wiring
// (source checks). Run: node scripts/check_phase8.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'phase8-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const {
  ITEM_DEFS, makeItem, Inventory,
  // GĐ5 (freshness / farming hooks)
  SHELF_LIFE_DAYS, freshnessOf, freshPlot, tickPlot,
  // GĐ4 (recipes / build hooks)
  RECIPES, recipeById,
  // GĐ3 (noise hooks)
  NOISE_RADIUS,
  // GĐ8
  WEATHER, WEATHER_NAME, genDayWeather, weatherAt, nextWeatherKind,
  dateOfDay, seasonOf, SEASON_NAME, SEASON_PARAMS, ambientTemp,
  tickWetness, bodyTempTarget, tickBodyTemp, bodyStatus,
  rollShutoffs, isPowerOn, isWaterOn,
  fridgeEffectiveAge, FRIDGE_SLOW,
  GENERATOR, COLLECTOR, collectorGainPerHour,
  RADIO, tvShowAt, nextTvShow, TV_XP, TV_SHOWS,
  forecastText,
  mulberry32,
} = M;

// --- weather: properties ------------------------------------------------------------
check('WEATHER: clear 1/1, cloudy 0.95/1, rain_light 0.8/0.9, rain_heavy 0.6/0.75, fog 0.35/1, snow 0.7/0.85 (vis/hear mults)',
  WEATHER.clear.visMult === 1 && WEATHER.clear.hearMult === 1 &&
  WEATHER.cloudy.visMult === 0.95 && WEATHER.cloudy.hearMult === 1 &&
  WEATHER.rain_light.visMult === 0.8 && WEATHER.rain_light.hearMult === 0.9 &&
  WEATHER.rain_heavy.visMult === 0.6 && WEATHER.rain_heavy.hearMult === 0.75 &&
  WEATHER.fog.visMult === 0.35 && WEATHER.fog.hearMult === 1 &&
  WEATHER.snow.visMult === 0.7 && WEATHER.snow.hearMult === 0.85, JSON.stringify(WEATHER));
check('WEATHER wetness: light rain +2/min, heavy rain +4/min, snow +1/min, clear/cloudy/fog 0',
  WEATHER.rain_light.wetPerMin === 2 && WEATHER.rain_heavy.wetPerMin === 4 &&
  WEATHER.snow.wetPerMin === 1 && WEATHER.clear.wetPerMin === 0 &&
  WEATHER.cloudy.wetPerMin === 0 && WEATHER.fog.wetPerMin === 0, '');
check('WEATHER durations: clear 3-8h, cloudy 2-6h, rain_light 1-4h, rain_heavy 1-3h, fog 1-3h, snow 2-6h',
  WEATHER.clear.minHours === 3 && WEATHER.clear.maxHours === 8 &&
  WEATHER.cloudy.minHours === 2 && WEATHER.cloudy.maxHours === 6 &&
  WEATHER.rain_light.minHours === 1 && WEATHER.rain_light.maxHours === 4 &&
  WEATHER.rain_heavy.minHours === 1 && WEATHER.rain_heavy.maxHours === 3 &&
  WEATHER.fog.minHours === 1 && WEATHER.fog.maxHours === 3 &&
  WEATHER.snow.minHours === 2 && WEATHER.snow.maxHours === 6, JSON.stringify(WEATHER));
check('every weather kind has a Vietnamese name',
  Object.keys(WEATHER).every((k) => WEATHER_NAME[k]), JSON.stringify(WEATHER_NAME));
{
  // Markov from clear in summer (weights clear 6 / cloudy 3 / rain_light 1)
  const rng = mulberry32(42);
  const counts = {};
  for (let i = 0; i < 1000; i++) {
    const k = nextWeatherKind('clear', 'summer', rng);
    counts[k] = (counts[k] || 0) + 1;
  }
  check('Markov from clear in summer: ~60% clear, ~30% cloudy, ~10% light rain, never snow/heavy rain/fog',
    counts.clear > 500 && counts.clear < 700 && counts.cloudy > 200 && counts.cloudy < 400 &&
    counts.rain_light > 50 && counts.rain_light < 180 &&
    !counts.snow && !counts.rain_heavy && !counts.fog,
    JSON.stringify(counts));
  const rngW = mulberry32(7);
  const countsW = {};
  for (let i = 0; i < 500; i++) {
    const k = nextWeatherKind('clear', 'winter', rngW);
    countsW[k] = (countsW[k] || 0) + 1;
  }
  check('Markov in winter: snow is reachable from clear (~10%)',
    (countsW.snow || 0) > 20 && (countsW.snow || 0) < 100, JSON.stringify(countsW));
}
// --- weather: per-day timeline ----------------------------------------------------
{
  const segs = genDayWeather('summer', 'clear', mulberry32(12345));
  const total = segs.reduce((s, x) => s + x.durationMin, 0);
  check('genDayWeather covers exactly 1440 min with contiguous segments, valid kinds, each <= 8h',
    total === 1440 && segs.length >= 3 && segs[0].startMin === 0 &&
    segs.every((s, i) => s.kind in WEATHER && (i === 0 || s.startMin === segs[i - 1].startMin + segs[i - 1].durationMin) &&
      s.durationMin > 0 && s.durationMin <= 8 * 60), JSON.stringify(segs.slice(0, 3)));
  const again = genDayWeather('summer', 'clear', mulberry32(12345));
  check('same season + prev kind + seed => identical timeline (so the radio forecast is always right)',
    JSON.stringify(segs) === JSON.stringify(again), '');
  const other = genDayWeather('summer', 'clear', mulberry32(999));
  check('a different seed (usually) has a different timeline',
    JSON.stringify(segs) !== JSON.stringify(other), '');
  check('weatherAt returns a kind covering the queried minute (720, 0, 1439)',
    ['clear', 'cloudy', 'rain_light', 'rain_heavy', 'fog', 'snow'].includes(weatherAt(segs, 720)) &&
    weatherAt(segs, 0) === segs[0].kind &&
    weatherAt(segs, 1439) === segs[segs.length - 1].kind,
    `${weatherAt(segs, 720)} / ${weatherAt(segs, 0)} / ${weatherAt(segs, 1439)}`);
}

// --- calendar / seasons ------------------------------------------------------------
check('dateOfDay: day 1 = 9/7/1993 (Zomboid default start), day 366 = 9/7/1994',
  JSON.stringify(dateOfDay(1)) === JSON.stringify({ year: 1993, month: 7, dayOfMonth: 9 }) &&
  JSON.stringify(dateOfDay(366)) === JSON.stringify({ year: 1994, month: 7, dayOfMonth: 9 }),
  JSON.stringify([dateOfDay(1), dateOfDay(366)]));
check('seasonOf: months 6-8 summer, 9-11 autumn, 12/1/2 winter, 3-5 spring',
  seasonOf(6) === 'summer' && seasonOf(7) === 'summer' && seasonOf(8) === 'summer' &&
  seasonOf(9) === 'autumn' && seasonOf(11) === 'autumn' &&
  seasonOf(12) === 'winter' && seasonOf(1) === 'winter' && seasonOf(2) === 'winter' &&
  seasonOf(3) === 'spring' && seasonOf(5) === 'spring',
  [seasonOf(1), seasonOf(4), seasonOf(7), seasonOf(10)].join(','));
check('season day length: summer 05:00-21:00 (16h), winter 07:00-17:00 (10h), autumn 06:00-18:30, spring 06:00-19:00',
  SEASON_PARAMS.summer.sunrise === 5 && SEASON_PARAMS.summer.sunset === 21 &&
  SEASON_PARAMS.winter.sunrise === 7 && SEASON_PARAMS.winter.sunset === 17 &&
  SEASON_PARAMS.autumn.sunrise === 6 && SEASON_PARAMS.autumn.sunset === 18.5 &&
  SEASON_PARAMS.spring.sunrise === 6 && SEASON_PARAMS.spring.sunset === 19,
  JSON.stringify(SEASON_PARAMS));
check('season base temps: summer 27, autumn 18, winter 1, spring 15',
  SEASON_PARAMS.summer.baseTemp === 27 && SEASON_PARAMS.autumn.baseTemp === 18 &&
  SEASON_PARAMS.winter.baseTemp === 1 && SEASON_PARAMS.spring.baseTemp === 15, '');
check('ambientTemp: summer noon clear ~30.5C (base 27 + diurnal swing), winter midnight clear ~-2.5C, rain -3C',
  approx(ambientTemp('summer', 12, 'clear'), 27 + 5 * Math.SQRT1_2, 0.01) &&
  approx(ambientTemp('winter', 0, 'clear'), 1 - 5 * Math.SQRT1_2, 0.01) &&
  approx(ambientTemp('summer', 12, 'rain_light'), 27 + 5 * Math.SQRT1_2 - 3, 0.01) &&
  ambientTemp('summer', 12, 'clear') > ambientTemp('summer', 0, 'clear'),
  [ambientTemp('summer', 12, 'clear'), ambientTemp('winter', 0, 'clear'), ambientTemp('summer', 12, 'rain_light')].join(','));

// --- wetness / body temperature ------------------------------------------------------
check('tickWetness: light rain +2/min, heavy +4/min, snow +1/min, dry indoors -1.5/min, dry outdoors -0.5/min, raincoat blocks rain',
  approx(tickWetness(0, 'rain_light', false, false, 10), 20) &&
  approx(tickWetness(0, 'rain_heavy', false, false, 10), 40) &&
  approx(tickWetness(0, 'snow', false, false, 10), 10) &&
  approx(tickWetness(50, 'clear', true, false, 10), 35) &&
  approx(tickWetness(50, 'clear', false, false, 10), 45) &&
  approx(tickWetness(50, 'rain_heavy', false, true, 10), 50), '');
check('tickWetness clamps 0-100',
  tickWetness(99, 'rain_heavy', false, false, 10) === 100 && tickWetness(1, 'clear', true, false, 10) === 0, '');
check('bodyTempTarget: 20C dry no clothes => 37C; 0C soaked no clothes => 23.5C; sweater (+3) at 0C soaked => 28C',
  approx(bodyTempTarget(20, 0, 0, false, false, false), 37) &&
  approx(bodyTempTarget(0, 100, 0, false, false, false), 23.5) &&
  approx(bodyTempTarget(0, 100, 3, false, false, false), 28) &&
  approx(bodyTempTarget(10, 0, 0, false, false, false), 34.5), '');
check('bodyTempTarget: warm clothes + indoors can hold 37C at 10C; a torch adds +2C of cold-stress relief at 0C',
  approx(bodyTempTarget(10, 0, 2, true, false, false), 37) &&
  approx(bodyTempTarget(0, 0, 0, false, true, false), 31.5), '');
check('bodyTempTarget: heat — 35C ambient => 38.5C, running in the heat => 39.5C',
  approx(bodyTempTarget(35, 0, 0, false, false, false), 38.5) &&
  approx(bodyTempTarget(35, 0, 0, false, false, true), 39.5), '');
check('tickBodyTemp drifts toward the target at 0.03C/min',
  approx(tickBodyTemp(34, 37, 10), 34.3) && approx(tickBodyTemp(37.5, 37, 10), 37.2), '');
check('bodyStatus: <33 hypothermia (-4 hp/h, fatigue x2), <35.5 cold (-1 hp/h, fatigue x1.5), >39.5 heatstroke, >38 hot (thirst x1.5)',
  bodyStatus(32).level === 2 && bodyStatus(32).label === 'Hạ thân nhiệt!' &&
  bodyStatus(32).hpDrainPerHour === 4 && bodyStatus(32).fatigueMult === 2 &&
  bodyStatus(35).level === 1 && bodyStatus(35).label === 'Lạnh' &&
  bodyStatus(35).hpDrainPerHour === 1 && bodyStatus(35).fatigueMult === 1.5 &&
  bodyStatus(37).level === 0 && bodyStatus(37).label === '' && bodyStatus(37).hpDrainPerHour === 0 &&
  bodyStatus(39.6).level === 2 && bodyStatus(39.6).label === 'Say nắng!' &&
  bodyStatus(39.6).hpDrainPerHour === 2 && bodyStatus(39.6).thirstMult === 2 &&
  bodyStatus(38.5).level === 1 && bodyStatus(38.5).label === 'Nóng' && bodyStatus(38.5).thirstMult === 1.5,
  JSON.stringify(bodyStatus(32)));

// --- power / water shutoff -------------------------------------------------------------
{
  const s = rollShutoffs(mulberry32(99));
  check('rollShutoffs: power and water days are each 1-31 (Zomboid 0-30 days, day-counted)',
    s.powerDay >= 1 && s.powerDay <= 31 && s.waterDay >= 1 && s.waterDay <= 31,
    JSON.stringify(s));
  const s2 = rollShutoffs(mulberry32(100));
  check('rollShutoffs is seeded: a different seed (usually) rolls different days',
    s.powerDay !== s2.powerDay || s.waterDay !== s2.waterDay, JSON.stringify([s, s2]));
}
check('isPowerOn/isWaterOn: on before the shutoff day, off on and after it',
  isPowerOn(1, 5) && !isPowerOn(5, 5) && !isPowerOn(40, 5) &&
  isWaterOn(3, 10) && !isWaterOn(10, 10), '');
check('FRIDGE_SLOW is 4x (fridge slows spoilage fourfold while powered)',
  FRIDGE_SLOW === 4, String(FRIDGE_SLOW));
check('fridgeEffectiveAge: 1000 min old with 800 min in the fridge = 1000 - 800*0.75 = 400',
  approx(fridgeEffectiveAge(1000, 800), 400) &&
  approx(fridgeEffectiveAge(1000, 0), 1000) &&
  approx(fridgeEffectiveAge(1000, 1000), 250), '');
{
  // apple shelf life 2 days: 2 days old outside = spoiled (0); 2 days
  // old but always in a powered fridge = 0.5 effective days = 75 fresh
  // (freshnessOf takes the def object and returns 0..100)
  const spoiled = freshnessOf(ITEM_DEFS.apple, 0, 2 * 1440);
  const fridge = freshnessOf(ITEM_DEFS.apple, 0, 2 * 1440, 2 * 1440);
  check('freshnessOf with fridgeMin: apple 2 days old spoiled outside, 75 fresh in a powered fridge',
    approx(spoiled, 0) && approx(fridge, 75), `${spoiled} / ${fridge}`);
  const half = freshnessOf(ITEM_DEFS.apple, 0, 1440, 1440);
  check('freshnessOf: apple 1 day old in a powered fridge = 87.5 fresh',
    approx(half, 87.5), String(half));
}

// --- generator / rain collector ---------------------------------------------------------
check('GENERATOR: 10 fuel cap, burns 0.5/h (= 20h per full tank), radius 20m, noise radius 30m',
  GENERATOR.fuelCap === 10 && GENERATOR.usePerHour === 0.5 &&
  GENERATOR.radius === 20 && GENERATOR.noiseRadius === 30,
  JSON.stringify(GENERATOR));
check('generator noise is wired into the GĐ3 noise table (30m)',
  NOISE_RADIUS.generator === 30, String(NOISE_RADIUS.generator));
check('COLLECTOR: cap 40, light rain 2/h, heavy rain 6/h, snow 0.5/h, clear 0',
  COLLECTOR.cap === 40 &&
  collectorGainPerHour('rain_light') === 2 && collectorGainPerHour('rain_heavy') === 6 &&
  collectorGainPerHour('snow') === 0.5 && collectorGainPerHour('clear') === 0 &&
  collectorGainPerHour('fog') === 0, '');
check('collector recipe (id build_collector): 4 plank + 4 nails + 1 sheet, 10s, buildKind collector',
  (() => {
    const r = recipeById('build_collector');
    return r && r.buildKind === 'collector' && r.timeSec === 10 &&
      r.ingredients.some((i) => i.id === 'plank' && i.count === 4) &&
      r.ingredients.some((i) => i.id === 'nails' && i.count === 4) &&
      r.ingredients.some((i) => i.id === 'sheet' && i.count === 1);
  })(), JSON.stringify(recipeById('build_collector')));

// --- radio / TV ---------------------------------------------------------------------------
check('RADIO: 1 battery = 360 game-minutes (6h) of listening',
  RADIO.batteryMin === 360, String(RADIO.batteryMin));
check('TV schedule: 06:00 cooking, 12:00 carpentry, 18:00 first aid; no show at 09:00 or 23:00',
  tvShowAt(6)?.skill === 'cooking' && tvShowAt(12)?.skill === 'carpentry' &&
  tvShowAt(18)?.skill === 'firstAid' && tvShowAt(9) === null && tvShowAt(23) === null,
  JSON.stringify([tvShowAt(6), tvShowAt(12), tvShowAt(18)]));
check('TV shows give 15 XP for a full 1-hour show',
  TV_XP === 15 && TV_SHOWS.length === 3, JSON.stringify(TV_SHOWS));
check('nextTvShow: at 07:00 the next show is 12:00 carpentry; at 19:00 it wraps to 06:00 cooking',
  nextTvShow(7).hour === 12 && nextTvShow(7).skill === 'carpentry' &&
  nextTvShow(19).hour === 6 && nextTvShow(19).skill === 'cooking',
  JSON.stringify([nextTvShow(7), nextTvShow(19)]));
{
  const segs = genDayWeather('summer', 'clear', mulberry32(777));
  const fc = forecastText(segs, 'summer');
  let main = 'clear';
  let maxDur = 0;
  for (const s of segs) if (s.durationMin > maxDur) { maxDur = s.durationMin; main = s.kind; }
  check("forecastText names the day's dominant weather + a temperature range",
    fc.includes(WEATHER_NAME[main]) && fc.includes('°C'), fc);
}

// --- new items / clothing ----------------------------------------------------------------------
check('clothing items: jacket warmth 2 (0.8kg), sweater warmth 3 (0.6kg), raincoat warmth 1 + waterproof (0.5kg), tshirt warmth 0.5',
  ITEM_DEFS.jacket?.warmth === 2 && ITEM_DEFS.jacket?.weight === 0.8 &&
  ITEM_DEFS.sweater?.warmth === 3 && ITEM_DEFS.sweater?.weight === 0.6 &&
  ITEM_DEFS.raincoat?.warmth === 1 && ITEM_DEFS.raincoat?.waterproof === true &&
  ITEM_DEFS.raincoat?.weight === 0.5 && ITEM_DEFS.tshirt?.warmth === 0.5,
  JSON.stringify([ITEM_DEFS.jacket, ITEM_DEFS.sweater, ITEM_DEFS.raincoat]));
check('gasoline 1.0kg, battery 0.1kg, radio 0.4kg, generator 8.0kg — all exist as lootable items',
  ITEM_DEFS.gasoline?.weight === 1.0 && ITEM_DEFS.battery?.weight === 0.1 &&
  ITEM_DEFS.radio?.weight === 0.4 && ITEM_DEFS.generator?.weight === 8.0, '');
{
  const inv = new Inventory();
  const jacket = makeItem('jacket');
  const sweater = makeItem('sweater');
  const raincoat = makeItem('raincoat');
  inv.add(jacket); inv.add(sweater); inv.add(raincoat);
  check('Inventory.warmth() is 0.5 with nothing worn (the clothes you start in)',
    inv.warmth() === 0.5, String(inv.warmth()));
  inv.equipOuter(jacket);
  check('Inventory.warmth() = 2.5 wearing the jacket; waterproof() false',
    inv.warmth() === 2.5 && inv.waterproof() === false, `${inv.warmth()} / ${inv.waterproof()}`);
  inv.equipOuter(raincoat);
  check('wearing the raincoat replaces the jacket: warmth 1.5, waterproof true',
    inv.warmth() === 1.5 && inv.waterproof() === true && inv.wornOuter === raincoat,
    `${inv.warmth()} / ${inv.waterproof()}`);
  inv.equipOuter(null);
  check('taking the outer layer off returns warmth to 0.5 and waterproof to false',
    inv.warmth() === 0.5 && inv.waterproof() === false, '');
  const inv2 = new Inventory();
  check('a fresh Inventory has no worn outer layer',
    inv2.wornOuter === null && inv2.warmth() === 0.5, '');
}
check('ItemInstance tracks fridgeMin (time spent in a powered fridge), starting at 0',
  makeItem('apple', 100).fridgeMin === 0, String(makeItem('apple', 100).fridgeMin));

// --- winter stops farming -----------------------------------------------------------------------
{
  // tickPlot mutates the plot in place (returns void); a planted, watered
  // plot grows in summer and does not grow in winter
  const pS = freshPlot(0, 0); pS.crop = 'cabbage'; pS.water = 100;
  tickPlot(pS, 60, 0, 1);
  const pW = freshPlot(1, 0); pW.crop = 'cabbage'; pW.water = 100;
  tickPlot(pW, 60, 0, 0);
  check('tickPlot: crops grow in summer (seasonMult 1) and do not grow in winter (seasonMult 0)',
    pS.progress > 0 && pW.progress === 0, `${pS.progress} / ${pW.progress}`);
}

// --- MapScene wiring (source checks) --------------------------------------------------------------
const mapScene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const interior = readFileSync('src/interior.ts', 'utf8');
const food = readFileSync('src/food.ts', 'utf8');
const itemsSrc = readFileSync('src/items.ts', 'utf8');
check('MapScene ticks the weather every frame and before the survival stats (also while sleeping)',
  mapScene.includes('tickWeather(') && mapScene.includes('this.tickWeather(dt)'), '');
check('MapScene weather overlay uses the seasonal day length + overcast darkening + indoor power-out darkness',
  mapScene.includes('SEASON_PARAMS[this.currentSeason()]') &&
  mapScene.includes('WEATHER[weather].darkAdd') &&
  mapScene.includes('isBuildingPowered(this.currentBuilding)'), '');
check('MapScene visibility: zombie sight/hearing are scaled by the weather modifiers',
  mapScene.includes('WEATHER[weather].visMult') &&
  mapScene.includes('WEATHER[weather].hearMult'), '');
check('MapScene freshness passes fridgeMin so a powered fridge slows spoilage',
  mapScene.includes('this.clockMin, it.fridgeMin)'), '');
check('MapScene rolls the shutoffs once per run (seeded) and warns the player when power/water go out',
  mapScene.includes('rollShutoffs(mulberry32(this.runSeed))') && mapScene.includes('ĐÃ MẤT ĐIỆN!') &&
  mapScene.includes('ĐÃ MẤT NƯỚC!'), '');
check('MapScene has the sink (tap water) and TV (watch) interactions + the rain collector and generator',
  mapScene.includes("kind: 'sink'") && mapScene.includes("kind: 'tv'") &&
  mapScene.includes("kind: 'collector'") && mapScene.includes("kind: 'generator'") &&
  mapScene.includes("} else if (t.kind === 'sink') {") && mapScene.includes('tryWatchTv') &&
  mapScene.includes('useCollector') && mapScene.includes('useGenerator'), '');
check('MapScene stove check: an electric stove cannot cook after the power shutoff',
  mapScene.includes('stoveWorks(') && mapScene.includes('Bếp điện không có điện'), '');
check('MapScene radio: toggling needs a battery and the 09:00 forecast only airs while it is on',
  mapScene.includes('this.radioOn') && mapScene.includes("countOfDef(this.inventory, 'battery')") &&
  mapScene.includes('forecastFor(day + 1)'), '');
check('MapScene generator: fuel burns per game-hour, powers a 20m radius, hums noise every 5s',
  mapScene.includes('GENERATOR.usePerHour') && mapScene.includes('isBuildingPowered(') &&
  mapScene.includes("emitNoise('generator'"), '');
// uiux-hud: the HUD line builders moved to src/uilayout.ts (the scene
// passes data, the module formats the lines) — search both sources.
const uiLayoutSrc = readFileSync('src/uilayout.ts', 'utf8');
check('MapScene HUD shows the date/season, weather + temperature, wetness, body temperature, power/water and radio',
  (mapScene + uiLayoutSrc).includes('Thời tiết:') && (mapScene + uiLayoutSrc).includes('Thân nhiệt') &&
  (mapScene + uiLayoutSrc).includes('Điện:') && (mapScene + uiLayoutSrc).includes('Nước:'), '');
check('MapScene draws the sink, TV, rain collector and generator',
  mapScene.includes('drawGenerator') && mapScene.includes("case 'sink'") &&
  mapScene.includes("case 'tv'") && mapScene.includes("bl.kind === 'collector'"), '');
check('interior.ts: kitchens get a sink, living rooms get a TV, stoves are 25% gas',
  interior.includes("kind: 'sink'") && interior.includes("kind: 'tv'") &&
  interior.includes('rng() < 0.25') && interior.includes('gas:'), '');
check('items.ts: wardrobes/shelves/counters/tables can loot warm clothes, gasoline, batteries, radios, generators',
  itemsSrc.includes('jacket') && itemsSrc.includes('gasoline') && itemsSrc.includes('generator') &&
  itemsSrc.includes('radio') && itemsSrc.includes('battery'), '');
check('food.ts: freshnessOf accepts fridgeMin and tickPlot accepts seasonMult',
  food.includes('fridgeMin') && food.includes('seasonMult'), '');

// --- summary ----------------------------------------------------------------------------------
try { unlinkSync(out); } catch { /* already gone */ }
console.log(fail === 0 ? '\nGĐ8 ALL OK' : `\nGĐ8 ${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
