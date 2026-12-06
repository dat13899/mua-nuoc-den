import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ12 helicopter event self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the schedule, the radio warning, the
// flight path (enter / buzz the player / circle / leave, ~2-3 game-hours),
// the 200m noise + investigate attraction through the existing path, the
// population cap, zombies lingering after the event, save round-trip and
// audio safety. Run: node scripts/check_helicopter.mjs
import { buildSync } from 'esbuild';
import { readFileSync, existsSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'helicopter-bundle.mjs');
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
  HELI, heliSpeedPerMin, rollEventDay, eventStartMin, nextEventAfter,
  pickEntryPoint, nearestEdgePoint, rollFlightParams, createFlight,
  updateFlight, rotorLevel, serializeFlight, deserializeFlight,
  mulberry32, NOISE_RADIUS, POP, respawnBatch, SoundFX, SURVIVAL,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const heliSrc = readFileSync('src/helicopter.ts', 'utf8');

// --- scheduling ------------------------------------------------------------
const firstDays = new Set();
const firstHours = new Set();
let firstOk = true;
let repeatOk = true;
for (let seed = 1; seed <= 60; seed++) {
  const f = rollEventDay(seed, 0, 0);
  firstDays.add(f.day);
  firstHours.add(f.hour);
  if (f.day < HELI.firstDayMin || f.day > HELI.firstDayMax) firstOk = false;
  if (f.hour < HELI.startHourMin || f.hour > HELI.startHourMax) firstOk = false;
  const r1 = rollEventDay(seed, 1, 7);
  if (r1.day - 7 < HELI.repeatMinDays || r1.day - 7 > HELI.repeatMaxDays) repeatOk = false;
  const r2 = rollEventDay(seed, 2, r1.day);
  if (r2.day - r1.day < HELI.repeatMinDays || r2.day - r1.day > HELI.repeatMaxDays) repeatOk = false;
}
check('first event: day 6-9, hour 09-12 (60 seeds)', firstOk, `days=${[...firstDays]} hours=${[...firstHours]}`);
check('first event day varies across seeds (not constant)', firstDays.size >= 3, `distinct=${firstDays.size}`);
check('repeats: 10-20 days after the previous event (index 1 + 2, 60 seeds)', repeatOk, '');
check('schedule is deterministic per (runSeed, index)',
  JSON.stringify(rollEventDay(12345, 0, 0)) === JSON.stringify(rollEventDay(12345, 0, 0)) &&
  JSON.stringify(rollEventDay(12345, 1, 7)) === JSON.stringify(rollEventDay(12345, 1, 7)) &&
  JSON.stringify(rollEventDay(12345, 0, 0)) !== JSON.stringify(rollEventDay(54321, 0, 0)),
  JSON.stringify(rollEventDay(12345, 0, 0)));
check('eventStartMin(7, 9) = 6*1440 + 540', eventStartMin(7, 9) === 6 * 1440 + 540, eventStartMin(7, 9));
{
  const n1 = nextEventAfter(999, 1);
  check('nextEventAfter(day 1) = the first event (day 6-9, index 0)',
    n1.index === 0 && n1.day >= 6 && n1.day <= 9, JSON.stringify(n1));
  const n20 = nextEventAfter(999, 20);
  check('nextEventAfter(day 20) = an event on/after day 20', n20.day >= 20, JSON.stringify(n20));
  const n100 = nextEventAfter(999, 100);
  check('nextEventAfter(day 100) = a later repeat (index > 0)', n100.day >= 100 && n100.index > 0, JSON.stringify(n100));
  check('nextEventAfter(day 1) matches rollEventDay index 0',
    n1.day === rollEventDay(999, 0, 0).day && n1.hour === rollEventDay(999, 0, 0).hour, JSON.stringify(n1));
}

// --- radio warning (scene wiring) ------------------------------------------
check('radio warning: text exists in the scene',
  scene.includes('trực thăng sẽ bay qua khu vực vào ngày mai'), '');
check('radio warning: day before the event, 09:00, gated on the radio',
  scene.includes('const eventDay = Math.floor(this.heliNextMin / 1440) + 1;') &&
  scene.includes('day === eventDay - 1 && hour >= 9') &&
  scene.includes('!this.heliWarned && this.heliFlight === null'), '');
check('radio warning: sets the HUD broadcast line',
  scene.includes("CẢNH BÁO: trực thăng sẽ bay qua khu vực vào ngày mai"), '');

// --- flight path (full simulation) ------------------------------------------
const bounds = { minX: -800, minY: -850, maxX: 800, maxY: 850 };
const outside = (x, y) => x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY;

/** Simulate one whole flight; the player optionally walks (m per game-minute). */
function simulateFlight(seed, index, playerMove) {
  const params = rollFlightParams(seed, index, bounds);
  const f = createFlight(params.entry, { x: 0, y: 0 }, bounds, params.circleMin, params.dir);
  let px = 0;
  let py = 0;
  const seen = [];
  let totalMin = 0;
  let minDistPlayer = Infinity;
  let maxRadiusCircle = 0;
  let within200 = 0;
  let stepSum = 0;
  let stepCount = 0;
  let status = 'approach';
  let steps = 0;
  const gmin = 0.25;
  let prevX = f.x;
  let prevY = f.y;
  while (status !== 'done' && steps < 20000) {
    steps++;
    if (playerMove) {
      px += playerMove.dx * gmin;
      py += playerMove.dy * gmin;
    }
    status = updateFlight(f, gmin, px, py);
    if (seen[seen.length - 1] !== status) seen.push(status);
    totalMin += gmin;
    const dPlayer = Math.hypot(f.x - px, f.y - py);
    if (dPlayer < minDistPlayer) minDistPlayer = dPlayer;
    if (dPlayer < HELI.noiseRadius) within200 += gmin;
    if (f.phase === 'circle' && f.radius > maxRadiusCircle) maxRadiusCircle = f.radius;
    const step = Math.hypot(f.x - prevX, f.y - prevY);
    stepSum += step;
    stepCount++;
    prevX = f.x;
    prevY = f.y;
  }
  return {
    status, seen, totalMin, minDistPlayer, maxRadiusCircle, within200,
    meanStepPerMin: stepCount > 0 ? (stepSum / stepCount) / gmin : 0,
    startX: params.entry.x, startY: params.entry.y, endX: f.x, endY: f.y, circleMin: params.circleMin,
  };
}
{
  const r = simulateFlight(42, 0, null);
  check('flight: enters from outside the map', outside(r.startX, r.startY), `${r.startX},${r.startY}`);
  check('flight: phases in order approach -> circle -> leave -> done',
    JSON.stringify(r.seen) === JSON.stringify(['approach', 'circle', 'leave', 'done']), JSON.stringify(r.seen));
  check('flight: total duration ~2-3 game-hours (115-185 game-min)',
    r.totalMin >= 115 && r.totalMin <= 185, r.totalMin);
  check('flight: buzzes the player (min distance <= 10m)',
    r.minDistPlayer <= 10, r.minDistPlayer);
  check('flight: speed ~30 m/s (mean step ~75 m per game-minute)',
    r.meanStepPerMin >= 65 && r.meanStepPerMin <= 85, r.meanStepPerMin);
  check('flight: orbit radius reaches ~120m', Math.abs(r.maxRadiusCircle - HELI.circleRadius) < 3, r.maxRadiusCircle);
  check('flight: the roar covers the player for the whole circle (>= 100 game-min)',
    r.within200 >= 100, r.within200);
  check('flight: leaves by a map edge (ends outside the map)', outside(r.endX, r.endY), `${r.endX},${r.endY}`);
}
{
  // the player walks away (4.2 m/s = 10.5 m per game-minute): the
  // helicopter still catches them and the event still completes
  const r = simulateFlight(7, 0, { dx: 10.5, dy: 0 });
  check('flight: walking player — still completes (approach catches the anchor)',
    r.status === 'done' && r.seen.includes('circle'), JSON.stringify(r.seen));
  check('flight: walking player — still buzzes near the player (<= 30m)',
    r.minDistPlayer <= 30, r.minDistPlayer);
  check('flight: walking player — total duration stays sane (115-200 game-min)',
    r.totalMin >= 115 && r.totalMin <= 200, r.totalMin);
}
{
  // entry / exit geometry over many seeds
  let entryOk = true;
  let exitOk = true;
  for (let seed = 1; seed <= 30; seed++) {
    const params = rollFlightParams(seed, 0, bounds);
    if (!outside(params.entry.x, params.entry.y)) entryOk = false;
    const e = nearestEdgePoint(0, 0, bounds);
    if (!outside(e.x, e.y)) exitOk = false;
  }
  check('entry points are always outside the map (30 seeds)', entryOk, '');
  check('nearestEdgePoint is always outside the map', exitOk, '');
  check('nearestEdgePoint: centre -> west edge (the map is wider in y, so W/E are nearer)',
    JSON.stringify(nearestEdgePoint(0, 0, bounds)) === JSON.stringify({ x: bounds.minX - HELI.entryOffset, y: 0 }),
    JSON.stringify(nearestEdgePoint(0, 0, bounds)));
  check('nearestEdgePoint: near the north edge -> north edge (minY - offset)',
    JSON.stringify(nearestEdgePoint(0, -800, bounds)) === JSON.stringify({ x: 0, y: bounds.minY - HELI.entryOffset }),
    JSON.stringify(nearestEdgePoint(0, -800, bounds)));
  check('pickEntryPoint: all four edges are used across seeds',
    (() => {
      const edges = new Set();
      for (let seed = 1; seed <= 60; seed++) {
        const p = pickEntryPoint(mulberry32(seed), bounds);
        if (p.y === bounds.minY - HELI.entryOffset) edges.add('N');
        else if (p.y === bounds.maxY + HELI.entryOffset) edges.add('S');
        else if (p.x === bounds.minX - HELI.entryOffset) edges.add('W');
        else if (p.x === bounds.maxX + HELI.entryOffset) edges.add('E');
      }
      return edges.size === 4;
    })(), '');
}

// --- noise + investigate (the existing path, reused) -------------------------
check('noise radius is 200m — far bigger than a gunshot (60m)',
  HELI.noiseRadius === 200 && HELI.noiseRadius > NOISE_RADIUS.gunshot, `${HELI.noiseRadius} vs ${NOISE_RADIUS.gunshot}`);
check('noise re-emit spacing (100m) is inside the noise radius (continuous coverage)',
  HELI.noiseReEmitDist < HELI.noiseRadius, `${HELI.noiseReEmitDist} < ${HELI.noiseRadius}`);
{
  // the exact condition updateZombies uses for a noise event
  const heard = (zx, zy, nx, ny, radius) => Math.hypot(nx - zx, ny - zy) < radius;
  check('zombies at 50m / 150m / 199m hear the helicopter',
    heard(50, 0, 0, 0, 200) && heard(150, 0, 0, 0, 200) && heard(199, 0, 0, 0, 200), '');
  check('zombies at exactly 200m / 250m do NOT hear it (strict <, same as the scene)',
    !heard(200, 0, 0, 0, 200) && !heard(250, 0, 0, 0, 200), '');
}
check('scene re-emits the roar along the flight path (radius 200)',
  scene.includes('emitNoiseRadius(f.x, f.y, HELI.noiseRadius)'), '');
check('scene roars immediately when the event starts',
  scene.includes('emitNoiseRadius(this.heliFlight.x, this.heliFlight.y, HELI.noiseRadius)'), '');
check('noise re-emit: distance OR time trigger (covers the 10x sleep fast-forward)',
  scene.includes('this.heliNoiseT >= HELI.noiseReEmitSec') &&
  scene.includes('moved >= HELI.noiseReEmitDist'), '');
{
  // the helicopter adds NO spawns: its tick never touches the zombie array
  const tickStart = scene.indexOf('private tickHelicopter');
  const tickEnd = scene.indexOf('\n  private ', tickStart + 10);
  const tickBody = tickStart >= 0 && tickEnd > tickStart ? scene.slice(tickStart, tickEnd) : '';
  check('helicopter spawns nothing (tickHelicopter never pushes / respawns zombies)',
    tickBody !== '' && !tickBody.includes('zombies.push') && !tickBody.includes('respawnZombies') && !tickBody.includes('makeZombie'),
    tickBody === '' ? 'tickHelicopter not found' : '');
  check('helicopter module has no spawn logic (never imports zombies, never spawns)',
    !heliSrc.includes("from './zombies'") && !heliSrc.includes('makeZombie(') &&
    !heliSrc.includes('respawnBatch('), '');
}
check('respawn at the cap is 0 (the trickle never exceeds POP.cap = 400)',
  respawnBatch(400, POP.cap) === 0 && respawnBatch(399, POP.cap) === 1, `${respawnBatch(400, POP.cap)}/${respawnBatch(399, POP.cap)}`);

// --- zombies linger after the event -----------------------------------------
check('zombies are only ever removed as corpses (investigate / wander stay)',
  scene.includes("z.state !== 'dying' || z.deathT < SURVIVAL.zombieDeathFade"), '');
check('investigate -> wander after looking around (POP.investigateLook = 2.5s)',
  POP.investigateLook === 2.5 && scene.includes('if (z.invT > POP.investigateLook)') &&
  scene.includes("z.state = 'wander';"), `${POP.investigateLook}`);

// --- save round-trip ----------------------------------------------------------
{
  const params = rollFlightParams(42, 0, bounds);
  const f = createFlight(params.entry, { x: 10, y: -20 }, bounds, params.circleMin, params.dir);
  // advance to mid-circle
  let status = 'approach';
  let steps = 0;
  while (status !== 'circle' && steps < 5000) {
    status = updateFlight(f, 0.5, 10, -20);
    steps++;
  }
  check('flight reaches the circle phase in the round-trip fixture', status === 'circle', status);
  const ser = serializeFlight(f);
  const back = deserializeFlight(ser);
  check('save round-trip: flight state survives serialise -> deserialise',
    back !== null && JSON.stringify(back) === JSON.stringify(ser), back === null ? 'null' : '');
  // the deserialised flight keeps flying from exactly where it stopped
  const f2 = deserializeFlight(JSON.parse(JSON.stringify(ser)));
  const s1 = updateFlight(f, 1, 10, -20);
  const s2 = updateFlight(f2, 1, 10, -20);
  check('resumed flight continues identically (same phase + position)',
    s1 === s2 && approx(f.x, f2.x) && approx(f.y, f2.y) && f.phase === f2.phase,
    `${s1} vs ${s2}, (${f.x},${f.y}) vs (${f2.x},${f2.y})`);
  check('deserialiseFlight rejects corrupt states',
    deserializeFlight(null) === null && deserializeFlight({}) === null &&
    deserializeFlight({ ...ser, phase: 'bogus' }) === null &&
    deserializeFlight({ ...ser, dir: 0 }) === null &&
    deserializeFlight({ ...ser, x: NaN }) === null &&
    deserializeFlight({ ...ser, bounds: null }) === null, '');
}
check('save.ts: HelicopterSave has nextEventMin / nextEventIndex / warned / flight',
  saveSrc.includes('interface HelicopterSave') &&
  saveSrc.includes('nextEventMin: number;') && saveSrc.includes('nextEventIndex: number;') &&
  saveSrc.includes('warned: boolean;') && saveSrc.includes('flight: HeliFlightState | null;'), '');
check('save.ts: RunSave carries the optional helicopter field',
  saveSrc.includes('helicopter?: HelicopterSave;'), '');
check('scene saves the helicopter state (collectSaveData)',
  scene.includes('helicopter: {') && scene.includes('flight: this.heliFlight ? serializeFlight(this.heliFlight) : null,'), '');
check('scene restores the helicopter state (applySaveData)',
  scene.includes('if (r.helicopter) {') && scene.includes('deserializeFlight(r.helicopter.flight)'), '');
check('scene migrates old saves (no helicopter field -> roll forward from the seed)',
  scene.includes('nextEventAfter(this.runSeed, day)'), '');

// --- audio (node-safe) --------------------------------------------------------
check('rotorLevel: 0m -> 1, 400m -> 0.5, 800m+ -> 0',
  approx(rotorLevel(0), 1) && approx(rotorLevel(400), 0.5) &&
  rotorLevel(800) === 0 && rotorLevel(1000) === 0, `${rotorLevel(0)}/${rotorLevel(400)}/${rotorLevel(800)}`);
{
  const sfx = new SoundFX();
  let ok = true;
  try {
    sfx.setHeliLevel(0.5);
    if (sfx.rotorLevel !== 0.5) ok = false;
    sfx.setHeliLevel(2);
    if (sfx.rotorLevel !== 1) ok = false;
    sfx.setHeliLevel(-1);
    if (sfx.rotorLevel !== 0) ok = false;
    sfx.setHeliLevel(0);
    sfx.stopAllLoops();
  } catch {
    ok = false;
  }
  check('SoundFX.setHeliLevel is a safe no-op in node (clamped, recorded, no throw)', ok, '');
}

// --- scene wiring --------------------------------------------------------------
check('tickHelicopter runs in all three update branches (sleep / drive / walk)',
  (scene.match(/this\.tickHelicopter\(dt\);/g) || []).length === 3, '');
check('event start: announces + sets the HUD broadcast',
  scene.includes("Trực thăng đang bay qua khu vực! Tiếng ồn sẽ thu hút rất nhiều zombie."), '');
check('event end: warns the area stays hot + schedules the next event',
  scene.includes('Trực thăng đã bay đi. Zombie vẫn còn lảng vảng quanh khu vực') &&
  scene.includes('rollEventDay(this.runSeed, this.heliNextIndex + 1'), '');
check('schedule initialised in create() from the run seed',
  scene.includes('nextEventAfter(this.runSeed, 1)'), '');
check('helicopter drawn: body on top + ground shadow in the ground pass',
  scene.includes('if (this.heliFlight) this.drawHelicopter(gTop);') &&
  scene.includes('helicopter ground shadow'), '');
check('rotor sound follows the player distance (quantised, no per-frame spam)',
  scene.includes('Math.round(rotorLevel(dist) * 20) / 20'), '');
check('existing noise path untouched (emitNoise still uses NOISE_RADIUS)',
  scene.includes('this.emitNoiseRadius(x, y, NOISE_RADIUS[kind]);'), '');

// --- the touch overlay is untouched (eye-fix2 hit-area logic) ------------------
// (eye-fix3: the blanket "touch.ts untouched" guard is too strict for a
// branch built on the helicopter master that legitimately changes the
// overlay for another reason. The guard now checks the SUBSTANCE — the
// eye-fix2 manual hit-test logic is intact — instead of the file being
// untouched. eye-fix3 only extracted the show decision into overlayVisible
// (same condition + panelOpen) and did not touch the hit test; that is
// covered by check_mobile fix1-c + check_eyefix2.)
{
  const touchSrc = readFileSync('src/touch.ts', 'utf8');
  check('touch.ts manual hit test intact (eye-fix2: handlePointerDown + hits)',
    touchSrc.includes('handlePointerDown') && touchSrc.includes('this.hits') &&
    touchSrc.includes('Hit test THỦ CÔNG theo tọa độ màn hình (eye-fix2)'),
    'manual hit test missing from touch.ts');
  // zombie-density: the blanket "zombies.ts untouched" guard became a
  // substance check (eye-fix3 precedent) — the density branch changes
  // ONLY the population numbers in zombies.ts, and the heli module's
  // real concern is the noise radii, so pin those instead.
  check('zombies.ts noise radii unchanged (the heli module owns noise radius)',
    NOISE_RADIUS.swing === 8 && NOISE_RADIUS.door === 15 &&
    NOISE_RADIUS.gunshot === 60 && NOISE_RADIUS.dismantle === 20 &&
    NOISE_RADIUS.break === 25 && NOISE_RADIUS.generator === 30 &&
    NOISE_RADIUS.car === 25 && NOISE_RADIUS.crash === 30,
    JSON.stringify(NOISE_RADIUS));
}

console.log(fail === 0 ? '\nALL HELICOPTER CHECKS PASSED' : `\n${fail} HELICOPTER CHECK(S) FAILED`);
process.exit(fail === 0 ? 0 : 1);
