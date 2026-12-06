import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ12 helicopter END-TO-END verification (node, no browser): drives the
// REAL src/helicopter.ts functions through a faithful model of the scene's
// state machine over a full run (day 1 until 3 events have fired) and
// asserts the event actually fires, warns, flies, attracts, resumes and
// repeats — not just that the pure functions are correct (that is
// check_helicopter.mjs).
//
// The simulation mirrors MapScene's helicopter state machine exactly:
//   - clockMin starts at SURVIVAL.startMinutes (day 1, 09:00), 1 step =
//     1 game-minute (dt = 2.5 real s awake, 0.25 s asleep at SLEEP.timeMult
//     10 — the scene's tickHelicopter computes gmin from dt the same way)
//   - radio warning: the tickWeather rule (radio on, day before, hour>=9)
//   - tickHelicopter: start at clockMin >= heliNextMin, updateFlight per
//     game-minute, noise re-emit on 100m moved OR 4 real seconds, rotor
//     level from rotorLevel(dist), end schedules the next event
//   - population: 200 initial zombies, respawn trickle 1 per 8 real seconds
//     via respawnBatch (cap POP.cap) — the ONLY population change in the sim
// Run: node scripts/check_heli_verify.mjs
import { buildSync } from 'esbuild';

const out = __checkJoin(__checkTmpdir(), 'heli-verify-bundle.mjs');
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
  HELI, rollEventDay, eventStartMin, nextEventAfter, rollFlightParams,
  createFlight, updateFlight, rotorLevel, serializeFlight, deserializeFlight,
  mulberry32, SURVIVAL, clockParts, respawnBatch, POP, SLEEP, SoundFX,
} = M;
import { readFileSync } from 'node:fs';
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const audioSrc = readFileSync('src/audio.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

const BOUNDS = { minX: -800, minY: -850, maxX: 800, maxY: 850 };
const DT_AWAKE = 1 / SURVIVAL.minPerRealSec; // 2.5 real s per game-minute
const DT_ASLEEP = DT_AWAKE / SLEEP.timeMult; // 0.25 real s per game-minute
// The run continues until 3 events have fired (cap 60 days — worst case:
// first day 9, then +20, then +20 = day 49). The day-12 milestone for the
// first event is asserted separately.
const END_MIN = 60 * 1440;
const within = (x, y, cx, cy, r) => Math.hypot(cx - x, cy - y) < r;

/**
 * One full run, day 1 (09:00) until 3 events have fired (cap 60 days),
 * in 1-game-minute steps, using only the real helicopter functions. Returns everything the asserts
 * need. Options:
 *   radioOn (default true), napDuringFlight1 (force a 60-min sleep
 *   mid-circle of flight 1), walkDuringFlight1 (player walks east at
 *   4.2 m/s = 10.5 m/game-min during flight 1).
 */
function simulateRun(seed, opts = {}) {
  const radioOn = opts.radioOn !== false;
  let clockMin = SURVIVAL.startMinutes;
  const first = nextEventAfter(seed, 1);
  let heliNextIndex = first.index;
  let heliNextMin = eventStartMin(first.day, first.hour);
  let heliWarned = false;
  let heliFlight = null;
  let heliLevel = -1;
  let heliNoiseT = 0;
  let heliNoiseX = 0;
  let heliNoiseY = 0;
  let px = 0;
  let py = 0;
  let realSec = 0;
  let respawnAcc = 0;
  let napLeft = 0;
  let napDone = false;
  const zrng = mulberry32((seed ^ 0x5a4f4d42) >>> 0);
  const zombies = [];
  for (let i = 0; i < SURVIVAL.zombieCount; i++) {
    zombies.push({
      x: BOUNDS.minX + zrng() * (BOUNDS.maxX - BOUNDS.minX),
      y: BOUNDS.minY + zrng() * (BOUNDS.maxY - BOUNDS.minY),
      investigating: false,
    });
  }
  let alive = zombies.length;
  let maxAlive = alive;
  const events = [];
  const warnings = [];
  let warningMin = null;
  let warningCount = 0;
  let cur = null;
  let resumeCheck = null;
  let lastEmission = null;

  // Noise emission (the scene's emitNoiseRadius): zombies inside the
  // 200m roar investigate through the existing path. The sim marks them
  // the same way updateZombies would (strict <, same radius).
  const emitNoise = (x, y) => {
    let heard = 0;
    for (let i = 0; i < zombies.length; i++) {
      if (within(zombies[i].x, zombies[i].y, x, y, HELI.noiseRadius)) {
        if (!zombies[i].investigating) {
          zombies[i].investigating = true;
          heard++;
        }
        if (cur) cur.heard.add(i);
      }
    }
    if (cur && lastEmission) {
      cur.maxGap = Math.max(cur.maxGap, Math.hypot(x - lastEmission.x, y - lastEmission.y));
    }
    lastEmission = { x, y };
    if (cur) cur.emissions++;
    return heard;
  };

  let steps = 0;
  while (events.length < 3 && clockMin < END_MIN && steps < 120000) {
    steps++;
    const { day, hour } = clockParts(clockMin);
    // --- sleep model: nights 23:00-07:00 + the forced nap (flight 1) ---
    let sleeping = hour >= 23 || hour < 7;
    if (opts.napDuringFlight1 && !napDone && heliFlight && heliFlight.phase === 'circle' && heliFlight.phaseMin >= 5) {
      napDone = true;
      napLeft = 60;
    }
    if (napLeft > 0) {
      sleeping = true;
      napLeft--;
    }
    const dt = sleeping ? DT_ASLEEP : DT_AWAKE;
    realSec += dt;

    // --- radio warning (tickWeather rule, verbatim) ---
    if (radioOn && !heliWarned && heliFlight === null) {
      const eventDay = Math.floor(heliNextMin / 1440) + 1;
      if (day === eventDay - 1 && hour >= 9) {
        heliWarned = true;
        warningMin = clockMin;
        warningCount++;
        warnings.push({ min: clockMin, eventIndex: heliNextIndex, eventMin: heliNextMin });
      }
    }

    // --- tickHelicopter (verbatim state machine) ---
    if (heliFlight === null && clockMin >= heliNextMin) {
      const params = rollFlightParams(seed, heliNextIndex, BOUNDS);
      heliFlight = createFlight(params.entry, { x: px, y: py }, BOUNDS, params.circleMin, params.dir);
      heliNoiseT = 0;
      heliNoiseX = heliFlight.x;
      heliNoiseY = heliFlight.y;
      cur = {
        index: events.length,
        day, hour, startMin: clockMin, phases: ['approach'],
        circleMin: params.circleMin, heard: new Set(), emissions: 0,
        maxGap: 0, minCircleLevel: 1, napDistTriggers: 0, napTimeTriggers: 0,
        minDistPlayer: Infinity, respawnAdded: 0, zombiesAtStart: zombies.length,
      };
      lastEmission = null; // fresh event — no gap against the previous one
      emitNoise(heliFlight.x, heliFlight.y); // roar immediately
    }
    if (heliFlight) {
      const f = heliFlight;
      // walking player (variant): move before the flight chases the anchor
      if (opts.walkDuringFlight1 && cur && cur.index === 0) {
        px = Math.min(BOUNDS.maxX, px + 10.5); // 4.2 m/s, scene clamps to mapBBox
      }
      const prevPhase = f.phase;
      const status = updateFlight(f, 1, px, py);
      if (f.phase !== prevPhase) cur.phases.push(f.phase);
      // noise re-emit: 100m moved OR 4 real seconds (scene rule)
      heliNoiseT += dt;
      const moved = Math.hypot(f.x - heliNoiseX, f.y - heliNoiseY);
      if (heliNoiseT >= HELI.noiseReEmitSec || moved >= HELI.noiseReEmitDist) {
        if (sleeping) {
          if (moved >= HELI.noiseReEmitDist) cur.napDistTriggers++;
          else cur.napTimeTriggers++;
        }
        heliNoiseT = 0;
        heliNoiseX = f.x;
        heliNoiseY = f.y;
        emitNoise(f.x, f.y);
      }
      // rotor level from distance (scene: quantised to 0.05)
      const dist = Math.hypot(f.x - px, f.y - py);
      const level = Math.round(rotorLevel(dist) * 20) / 20;
      if (level !== heliLevel) heliLevel = level;
      if (f.phase === 'circle') cur.minCircleLevel = Math.min(cur.minCircleLevel, level);
      cur.minDistPlayer = Math.min(cur.minDistPlayer, dist);
      // --- (e) mid-circle save / resume: snapshot once, run a shadow
      // copy to 'done' with identical inputs (player frozen at the
      // snapshot position) and compare with the snapshot's own copy ---
      if (!resumeCheck && cur.index === 0 && f.phase === 'circle' && f.phaseMin >= 10) {
        const saved = JSON.parse(JSON.stringify(serializeFlight(f)));
        const restored = deserializeFlight(saved);
        const rtOk = restored !== null && JSON.stringify(restored) === JSON.stringify(saved);
        const runCopy = (flight) => {
          let st = 'circle';
          let mins = 0;
          const ph = ['circle'];
          while (st !== 'done' && mins < 10000) {
            st = updateFlight(flight, 1, px, py);
            mins++;
            if (ph[ph.length - 1] !== st) ph.push(st);
          }
          return { status: st, mins, endX: flight.x, endY: flight.y, phases: ph };
        };
        const copyA = deserializeFlight(JSON.parse(JSON.stringify(saved)));
        const rA = runCopy(copyA);
        const rB = restored ? runCopy(restored) : null;
        resumeCheck = {
          rtOk,
          identical:
            rB !== null && rA.status === rB.status && rA.mins === rB.mins &&
            approx(rA.endX, rB.endX) && approx(rA.endY, rB.endY) &&
            JSON.stringify(rA.phases) === JSON.stringify(rB.phases),
          remainingMin: rA.mins,
          endX: rA.endX, endY: rA.endY, phases: rA.phases,
        };
      }
      if (status === 'done') {
        heliFlight = null;
        heliLevel = 0; // endHelicopterEvent: setHeliLevel(0)
        cur.levelAtEnd = heliLevel;
        cur.endMin = clockMin + 1;
        cur.duration = cur.endMin - cur.startMin;
        cur.phases.push('done');
        cur.zombiesAtEnd = zombies.length;
        const startDay = Math.floor(heliNextMin / 1440) + 1;
        const next = rollEventDay(seed, heliNextIndex + 1, startDay);
        heliNextIndex += 1;
        heliNextMin = eventStartMin(next.day, next.hour);
        heliWarned = false;
        cur.nextDay = next.day;
        cur.nextHour = next.hour;
        events.push(cur);
        cur = null;
      }
    }

    // --- respawn trickle: 1 per 8 real seconds, capped (scene rule) ---
    respawnAcc += dt;
    while (respawnAcc >= 8) {
      respawnAcc -= 8;
      const b = respawnBatch(alive, POP.cap);
      const added = Math.min(b, POP.cap - alive); // eye-fix2 clamp
      for (let i = 0; i < added; i++) {
        zombies.push({
          x: BOUNDS.minX + zrng() * (BOUNDS.maxX - BOUNDS.minX),
          y: BOUNDS.minY + zrng() * (BOUNDS.maxY - BOUNDS.minY),
          investigating: false,
        });
      }
      alive += added;
      if (cur) cur.respawnAdded += added;
    }
    maxAlive = Math.max(maxAlive, alive);
    clockMin += 1;
  }
  return {
    seed, events, warnings, warningMin, warningCount, maxAlive, alive,
    zombies: zombies.length, resumeCheck, napFired: napDone,
    nextMin: heliNextMin, nextIndex: heliNextIndex,
  };
}

// --- (a) schedule: first event day 6-9, 09:00-12:00; repeats 10-20 days ---
{
  let firstOk = true;
  let repeatOk = true;
  let detOk = true;
  for (let seed = 1; seed <= 200; seed++) {
    const f = rollEventDay(seed, 0, 0);
    if (f.day < 6 || f.day > 9 || f.hour < 9 || f.hour > 12) firstOk = false;
    let prev = f.day;
    for (let idx = 1; idx <= 3; idx++) {
      const r = rollEventDay(seed, idx, prev);
      if (r.day - prev < 10 || r.day - prev > 20) repeatOk = false;
      prev = r.day;
    }
    if (JSON.stringify(rollEventDay(seed, 0, 0)) !== JSON.stringify(rollEventDay(seed, 0, 0))) detOk = false;
  }
  check('schedule: first event day 6-9, hour 09-12 (200 seeds)', firstOk, '');
  check('schedule: repeats 10-20 days after the previous event (indices 1-3, 200 seeds)', repeatOk, '');
  check('schedule: deterministic per (runSeed, index)', detOk, '');
}

// --- the full run (seed 20261205, radio on, player at spawn) ---------------
// The run goes until 3 events have fired (cap 60 days); the first event
// must still land in the day 6-9 window and finish before day 12 ends.
const SEED = 20261205;
const run = simulateRun(SEED);
const e1 = run.events[0];
const e2 = run.events[1];
const e3 = run.events[2];
check('run: three events fire (run extended until the third completes)',
  run.events.length === 3, run.events.length);
check('run: first event is day 6-9 at 09:00-12:00',
  e1 && e1.day >= 6 && e1.day <= 9 && e1.hour >= 9 && e1.hour <= 12, JSON.stringify(e1 && { day: e1.day, hour: e1.hour }));
check('run: first event finishes before the end of day 12 (reachable in one session)',
  e1 && e1.endMin <= 12 * 1440, e1 && e1.endMin);
check('run: first event phases approach -> circle -> leave -> done',
  e1 && JSON.stringify(e1.phases) === JSON.stringify(['approach', 'circle', 'leave', 'done']), e1 && JSON.stringify(e1.phases));
check('run: first event lasts 120-180 game-minutes',
  e1 && e1.duration >= 115 && e1.duration <= 185, e1 && e1.duration);
check('run: second event lasts 120-180 game-minutes',
  e2 && e2.duration >= 115 && e2.duration <= 185, e2 && e2.duration);
check('run: rotor is audible through the whole circle (min level > 0)',
  e1 && e1.minCircleLevel > 0 && e2 && e2.minCircleLevel > 0, `${e1 && e1.minCircleLevel}/${e2 && e2.minCircleLevel}`);
check('run: rotor is silenced after each event (level 0 on end)',
  e1 && e1.levelAtEnd === 0 && e2 && e2.levelAtEnd === 0, `${e1 && e1.levelAtEnd}/${e2 && e2.levelAtEnd}`);
check('run: noise coverage is continuous (max gap between roars < 200m)',
  e1 && e1.maxGap < 200 && e2 && e2.maxGap < 200, `${e1 && e1.maxGap}/${e2 && e2.maxGap}`);
check('run: the roar is re-emitted many times along the flight (no single blast)',
  e1 && e1.emissions >= 10 && e2 && e2.emissions >= 10, `${e1 && e1.emissions}/${e2 && e2.emissions}`);

// --- (b) the radio warning ----------------------------------------------------
{
  // one warning per event, each the day before its event at exactly 09:00
  const perEvent = run.warnings.length === run.events.length &&
    run.warnings.every((w, i) => {
      const ev = run.events[i];
      const expectMin = (ev.day - 2) * 1440 + 540; // day before, 09:00
      return w.eventIndex === i && w.min === expectMin && w.min < ev.startMin;
    });
  check('run: radio warning fires exactly once per event, the day before at 09:00',
    perEvent, JSON.stringify(run.warnings));
  check('run: each warning comes before its event (a full day to prepare)',
    run.warnings.every((w, i) => w.min < run.events[i].startMin),
    JSON.stringify(run.warnings.map((w) => w.min)));
}
{
  const off = simulateRun(SEED, { radioOn: false });
  check('run: radio off — no warning, but the event still fires on schedule',
    off.warnings.length === 0 && off.events.length >= 1 &&
    off.events[0].startMin === e1.startMin, `warnings=${off.warnings.length} events=${off.events.length}`);
}

// --- (f) repeats: 10-20 days after the previous event ------------------------
check('run: second event is 10-20 days after the first',
  e1 && e2 && e2.day - e1.day >= 10 && e2.day - e1.day <= 20, `${e1 && e1.day} -> ${e2 && e2.day}`);
check('run: third event is 10-20 days after the second',
  e2 && e3 && e3.day - e2.day >= 10 && e3.day - e2.day <= 20, `${e2 && e2.day} -> ${e3 && e3.day}`);
check('run: second event starts 09:00-12:00 like the first',
  e2 && e2.hour >= 9 && e2.hour <= 12, e2 && e2.hour);

// --- (d) population: attracted, never spawned ----------------------------------
check('run: alive never exceeds POP.cap over the whole run',
  run.maxAlive <= POP.cap, `maxAlive=${run.maxAlive}`);
check('run: the roar is heard — zombies investigate during both flights',
  e1 && e1.heard.size > 0 && e2 && e2.heard.size > 0, `${e1 && e1.heard.size}/${e2 && e2.heard.size}`);
check('run: the flight adds no zombies by itself (population only grows by the respawn trickle)',
  e1 && e1.zombiesAtEnd - e1.zombiesAtStart === e1.respawnAdded &&
  e2 && e2.zombiesAtEnd - e2.zombiesAtStart === e2.respawnAdded,
  `${e1 && (e1.zombiesAtEnd - e1.zombiesAtStart)} vs ${e1 && e1.respawnAdded}`);

// --- (e) mid-flight save / resume ----------------------------------------------
check('run: mid-circle save round-trips through JSON and deserialises equal',
  run.resumeCheck !== null && run.resumeCheck.rtOk, run.resumeCheck === null ? 'no snapshot taken' : 'round-trip mismatch');
check('run: resumed flight flies identically to the snapshot (same remaining minutes + end position)',
  run.resumeCheck !== null && run.resumeCheck.identical,
  run.resumeCheck === null ? 'no snapshot taken' : `${run.resumeCheck.remainingMin} min to ${run.resumeCheck.endX},${run.resumeCheck.endY}`);

// --- sleep fast-forward: the nap must not change the flight --------------------
{
  const nap = simulateRun(SEED, { napDuringFlight1: true });
  const n1 = nap.events[0];
  check('run: a 60-min sleep mid-flight does not change the flight (same game-minutes, same end)',
    nap.napFired && n1 && n1.duration === e1.duration &&
    approx(n1.endMin, e1.endMin) && n1.phases.join() === e1.phases.join(),
    `nap=${nap.napFired} dur=${n1 && n1.duration} vs ${e1.duration}`);
  check('run: during the sleep the DISTANCE trigger carries the roar (not the 4s timer)',
    n1 && n1.napDistTriggers > 0, n1 && `${n1.napDistTriggers} dist / ${n1.napTimeTriggers} time`);
  check('run: noise coverage still holds through the sleep (max gap < 200m)',
    n1 && n1.maxGap < 200, n1 && n1.maxGap);
}

// --- walking player: the anchor chases ------------------------------------------
{
  const walk = simulateRun(SEED, { walkDuringFlight1: true });
  const w1 = walk.events[0];
  check('run: walking player — flight still completes and buzzes the player (<= 30m)',
    w1 && w1.phases.includes('done') && w1.minDistPlayer <= 30,
    w1 && `${w1.minDistPlayer}m phases=${w1.phases.join(',')}`);
}

// --- late load: an event whose hour already passed starts at once ---------------
{
  const first = nextEventAfter(SEED, 1);
  const nextMin = eventStartMin(first.day, first.hour);
  const lateClock = nextMin + 60; // loaded an hour after the event should have started
  // the scene's condition is `clockMin >= heliNextMin` — with the clock
  // past the event minute, the first tick starts it immediately.
  const startsAtOnce = lateClock >= nextMin;
  const params = rollFlightParams(SEED, first.index, BOUNDS);
  const f = createFlight(params.entry, { x: 0, y: 0 }, BOUNDS, params.circleMin, params.dir);
  check('late load: event whose hour already passed starts on the first tick (>=, not ==)',
    startsAtOnce && f.phase === 'approach' && scene.includes('if (this.heliFlight === null && this.clockMin >= this.heliNextMin)'),
    `lateClock=${lateClock} nextMin=${nextMin}`);
}

// --- integration: tickHelicopter in all three update branches -------------------
{
  const calls = scene.match(/this\.tickHelicopter\(dt\);/g) || [];
  check('integration: tickHelicopter runs in all three update branches (sleep / drive / walk)',
    calls.length === 3, `calls=${calls.length}`);
  check('integration: the sleep branch flies the helicopter too (comment + call)',
    scene.includes('this.tickHelicopter(dt); // GĐ12: helicopter event (flies while asleep too)'), '');
  check('integration: the drive branch flies the helicopter too (comment + call)',
    scene.includes('this.tickHelicopter(dt); // GĐ12: helicopter event (flies while driving too)'), '');
  // the tick is driven by game-minutes in every branch (sleep 10x included)
  check('integration: the tick is driven by game-minutes (sleep fast-forwards it 10x)',
    scene.includes('const gmin = dt * SURVIVAL.minPerRealSec * (this.sleeping ? SLEEP.timeMult : 1);') &&
    scene.includes('const status = updateFlight(f, gmin, this.player.x, this.player.y);'), '');
}

// --- integration: radio warning on the same 09:00 slot ---------------------------
{
  const warnIdx = scene.indexOf('trực thăng sẽ bay qua khu vực vào ngày mai');
  const forecastIdx = scene.indexOf('Dự báo thời tiết ngày mai:');
  const powerIdx = scene.indexOf('lưới điện sẽ ngừng hoạt động vào ngày mai');
  const waterIdx = scene.indexOf('hệ thống cấp nước sẽ ngừng hoạt động vào ngày mai');
  check('integration: heli warning is inside the same radioOn block as the power/water warnings',
    warnIdx > powerIdx && warnIdx > waterIdx &&
    scene.slice(Math.max(0, warnIdx - 3000), warnIdx).includes('if (this.radioOn)'), '');
  check('integration: heli warning comes AFTER the daily forecast (so the warning, not the forecast, is the HUD line)',
    warnIdx > forecastIdx, `warn=${warnIdx} forecast=${forecastIdx}`);
  check('integration: heli warning fires the day before at 09:00, gated on radio + not warned + no flight',
    scene.includes('const eventDay = Math.floor(this.heliNextMin / 1440) + 1;') &&
    scene.includes('if (day === eventDay - 1 && hour >= 9)') &&
    scene.includes('if (!this.heliWarned && this.heliFlight === null)'), '');
  check('integration: schedule initialised in create() from the run seed',
    scene.includes('const heliFirst = nextEventAfter(this.runSeed, 1);') &&
    scene.includes('this.heliNextMin = eventStartMin(heliFirst.day, heliFirst.hour);'), '');
}

// --- integration: rotor audio follows distance, stops on end / death / quit ------
{
  const tickStart = scene.indexOf('private tickHelicopter');
  const tickBody = tickStart >= 0 ? scene.slice(tickStart, scene.indexOf('\n  private ', tickStart + 10)) : '';
  check('integration: rotor level is set from the player distance (quantised, no per-frame spam)',
    tickBody.includes('const level = Math.round(rotorLevel(dist) * 20) / 20') &&
    tickBody.includes('this.sfx.setHeliLevel(level);'), '');
  check('integration: the rotor is silenced when the event ends',
    scene.includes("private endHelicopterEvent(): void") &&
    scene.includes('this.sfx.setHeliLevel(0);\n    this.heliLevel = -1;'), '');
  check('integration: stopAllLoops silences the rotor (audio.ts)',
    audioSrc.includes('stopAllLoops(): void') && audioSrc.includes('this.setHeliLevel(0);'), '');
  const dieBody = scene.slice(scene.indexOf('private die()'), scene.indexOf('private die()') + 600);
  const quitBody = scene.slice(scene.indexOf('private quitToMenu()'), scene.indexOf('private quitToMenu()') + 400);
  check('integration: death and quit-to-menu both stop all loops (rotor included)',
    dieBody.includes('this.sfx.stopAllLoops();') && quitBody.includes('this.sfx.stopAllLoops();'), '');
  const sfx = new SoundFX();
  let audioOk = true;
  try {
    sfx.setHeliLevel(0.5);
    if (sfx.rotorLevel !== 0.5) audioOk = false;
    sfx.setHeliLevel(0);
    sfx.stopAllLoops();
    if (sfx.rotorLevel !== 0) audioOk = false;
  } catch {
    audioOk = false;
  }
  check('integration: SoundFX.setHeliLevel / stopAllLoops are node-safe and silence the rotor', audioOk, '');
}

// --- integration: save / resume ---------------------------------------------------
check('integration: the save carries the helicopter schedule + flight',
  saveSrc.includes('interface HelicopterSave') && saveSrc.includes('flight: HeliFlightState | null;') &&
  scene.includes('flight: this.heliFlight ? serializeFlight(this.heliFlight) : null,'), '');
check('integration: a resumed flight roars immediately (heliNoiseT = re-emit interval on load)',
  scene.includes('this.heliNoiseT = HELI.noiseReEmitSec; // roar immediately on resume'), '');
check('integration: old saves migrate (no helicopter field -> roll forward from the seed)',
  scene.includes('const next = nextEventAfter(this.runSeed, day);'), '');
check('integration: the event start announces + roars at once',
  scene.includes("Trực thăng đang bay qua khu vực! Tiếng ồn sẽ thu hút rất nhiều zombie.") &&
  scene.includes('this.emitNoiseRadius(this.heliFlight.x, this.heliFlight.y, HELI.noiseRadius);'), '');
check('integration: the event end warns the area stays hot + schedules the next event',
  scene.includes('Trực thăng đã bay đi. Zombie vẫn còn lảng vảng quanh khu vực') &&
  scene.includes('const next = rollEventDay(this.runSeed, this.heliNextIndex + 1, startDay);'), '');

console.log(fail === 0 ? '\nALL HELI-VERIFY CHECKS PASSED' : `\n${fail} HELI-VERIFY CHECK(S) FAILED`);
process.exit(fail === 0 ? 0 : 1);
