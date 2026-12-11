// Deep medical 3D check (node, no browser): Knox infection + wounds
// (loop1-medical) on the real pure module src/renderer3d/medical3d.ts
// (bundled directly with esbuild — the module is dependency-free, so
// bundling it alone is exact), plus static asserts that main3d.ts
// is wired
//
// What it pins (numbers from the old 2D MED table + Zomboid B41):
//  - Knox odds by wound: scratch 7%, laceration 25%, bite 100%.
//  - Knox kills in 48–72 game-hours, through stages incubation
//    (<12h, no drain) -> nausea (12–24h, 0.5 HP/h) -> fever
//    (24–36h, 1.5 HP/h) -> terminal (>=36h, 3 HP/h).
//  - Antibiotics (12h course) halve Knox progression AND clear
//    ordinary wound infection (10/h) — but never cure Knox.
//  - Bleeding only while a wound is open: scratch 1, laceration 3,
//    bite 5 HP/game-hour; a clean bandage stops it.
//  - Healing: scratch 12h / laceration 24h / bite 36h bandaged;
//    faster with high Medical skill + being fed; a dirty bandage
//    heals half as fast and infects the wound faster than a clean one.
//  - Serum cures Knox (the 3D tradeoff: it costs 1 serum count).
//  - Save round-trip, and old saves (no med3d field) load safely.
// Fail-on-old: FAILS on master 9f6dd75 (no medical3d.ts, main3d.ts
// still has the single `state.bleeding` boolean + 35% bite roll).
// Run: node scripts/check_medical3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
const check = (name, cond, got = '') => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// Bundle the module DIRECTLY: medical3d.ts is dependency-free,
// so bundling it alone is exact.
let M = null;
try {
  const out = join(tmpdir(), 'medical3d-bundle.mjs');
  buildSync({
    entryPoints: ['src/renderer3d/medical3d.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
  M = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
} catch (e) {
  console.log(`FAIL  medical3d: bundle failed (old code has no medical3d.ts): ${e.message}`);
  process.exit(1);
}

const {
  MED3D, freshMedical3d, addWound3d, applyZombieHit, bandageWound,
  bandageWorstBleedingWound, startAntibiotics, antibioticsActive,
  cureKnoxWithSerum, isBleeding, isBandageDirty, knoxStage, knoxHoursLeft,
  tickMedical3d, serializeMedical3d, deserializeMedical3d,
} = M;

// Fail-on-old guard: on code before the extraction the module has no
// addWound3d — report FAIL instead of crashing on the call.
if (typeof addWound3d !== 'function' || typeof tickMedical3d !== 'function') {
  console.log('FAIL  medical3d: addWound3d/tickMedical3d are not exported (old code keeps a boolean bleeding flag)');
  process.exit(1);
}

// Deterministic rng: returns the given values in order, then 0.5.
const seqRng = (vals) => {
  let i = 0;
  return () => (i < vals.length ? vals[i++] : 0.5);
};
const H = 60; // 1 game-hour in minutes
const tickOpts = (nowMin = 0, extra = {}) => ({ nowMin, medicalLevel: 1, fed: false, hydrated: false, ...extra });

// --- 1. Knox odds ------------------------------------------------------------
check('knox odds: scratch 7% / laceration 25% / bite 100%',
  approx(MED3D.knoxChance.scratch, 0.07) && approx(MED3D.knoxChance.laceration, 0.25) && approx(MED3D.knoxChance.bite, 1.0),
  JSON.stringify(MED3D.knoxChance));
{
  // Bite always infects, even on a mid roll.
  const s = freshMedical3d();
  const r = addWound3d(s, 'bite', 'armL', 0, seqRng([0.5, 0.5]));
  check('bite always infects Knox', r.knoxInfected && s.knox !== null, String(r.knoxInfected));
  check('knox death in 48-72h', s.knox.deathHours >= 48 && s.knox.deathHours <= 72, String(s.knox?.deathHours));
  // Scratch at roll 0.5 (> 7%) does not infect; at 0.01 it does.
  const s2 = freshMedical3d();
  check('scratch roll 0.5: no Knox', addWound3d(s2, 'scratch', 'armL', 0, seqRng([0.5])).knoxInfected === false);
  const s3 = freshMedical3d();
  check('scratch roll 0.01: Knox', addWound3d(s3, 'scratch', 'armL', 0, seqRng([0.01, 0.5])).knoxInfected === true);
  // Laceration at 0.2 (< 25%) infects; at 0.5 does not.
  const s4 = freshMedical3d();
  check('laceration roll 0.2: Knox', addWound3d(s4, 'laceration', 'armL', 0, seqRng([0.2, 0.5])).knoxInfected === true);
  const s5 = freshMedical3d();
  check('laceration roll 0.5: no Knox', addWound3d(s5, 'laceration', 'armL', 0, seqRng([0.5])).knoxInfected === false);
}

// --- 2. Knox progression through stages + death ------------------------------
{
  const s = freshMedical3d();
  s.knox = { startMin: 0, deathHours: 48, progressHours: 0 };
  let r = tickMedical3d(s, 11 * H, tickOpts(0));
  check('knox 11h: incubation, no drain', knoxStage(s) === 'incubation' && approx(r.hpDelta, 0), `${knoxStage(s)} hpDelta=${r.hpDelta}`);
  r = tickMedical3d(s, 2 * H, tickOpts(11 * H));
  check('knox 13h: nausea, 0.5 HP/h', knoxStage(s) === 'nausea' && approx(r.hpDelta, -1.0), `${knoxStage(s)} hpDelta=${r.hpDelta}`);
  r = tickMedical3d(s, 12 * H, tickOpts(13 * H));
  check('knox 25h: fever, 1.5 HP/h', knoxStage(s) === 'fever' && approx(r.hpDelta, -18.0), `${knoxStage(s)} hpDelta=${r.hpDelta}`);
  check('knox hours left at 25h = 23', approx(knoxHoursLeft(s), 23), String(knoxHoursLeft(s)));
  r = tickMedical3d(s, 12 * H, tickOpts(25 * H));
  check('knox 37h: terminal, 3 HP/h', knoxStage(s) === 'terminal' && approx(r.hpDelta, -36.0), `${knoxStage(s)} hpDelta=${r.hpDelta}`);
  r = tickMedical3d(s, 11 * H, tickOpts(37 * H));
  check('knox dies at 48h', r.knoxDied === true, String(r.knoxDied));
}

// --- 3. Antibiotics slow Knox (half speed), clear wound infection, never cure Knox
{
  const a = freshMedical3d();
  a.knox = { startMin: 0, deathHours: 48, progressHours: 0 };
  startAntibiotics(a, 0);
  check('antibiotics active for 12h', antibioticsActive(a, 0) && !antibioticsActive(a, 12 * H));
  const b = freshMedical3d();
  b.knox = { startMin: 0, deathHours: 48, progressHours: 0 };
  tickMedical3d(a, 24 * H, tickOpts(0));
  tickMedical3d(b, 24 * H, tickOpts(0));
  check('antibiotics: Knox progresses half as fast (12h vs 24h in 24h)',
    approx(a.knox.progressHours, 12) && approx(b.knox.progressHours, 24),
    `with=${a.knox.progressHours} without=${b.knox.progressHours}`);
  check('antibiotics: Knox still present (no cure)', a.knox !== null);
  check('antibiotics: stage nausea not fever at 24h wall-clock',
    knoxStage(a) === 'nausea' && knoxStage(b) === 'fever', `${knoxStage(a)} vs ${knoxStage(b)}`);
  // Wound infection cleared by the course: open scratch +24 in 6h,
  // then antibiotics clear 10/h.
  const c = freshMedical3d();
  addWound3d(c, 'scratch', 'armL', 0, seqRng([0.99]));
  tickMedical3d(c, 6 * H, tickOpts(0));
  const infectedBefore = c.wounds[0].infection;
  startAntibiotics(c, 6 * H);
  tickMedical3d(c, 6 * H, tickOpts(6 * H));
  check('antibiotics clear wound infection (24 -> ~0 in 6h)',
    infectedBefore >= 23 && c.wounds[0].infection <= 1,
    `before=${infectedBefore} after=${c.wounds[0].infection}`);
}

// --- 4. Bleeding per wound type, stopped by a clean bandage ------------------
{
  for (const [type, perHour] of [['scratch', 1], ['laceration', 3], ['bite', 5]]) {
    const s = freshMedical3d();
    addWound3d(s, type, 'armL', 0, seqRng([0.99]));
    const r = tickMedical3d(s, 1 * H, tickOpts(0));
    check(`open ${type} bleeds ${perHour} HP/h`, approx(r.hpDelta, -perHour), String(r.hpDelta));
    check(`open ${type} is bleeding`, isBleeding(s));
  }
  const s = freshMedical3d();
  addWound3d(s, 'bite', 'armL', 0, seqRng([0.99]));
  bandageWorstBleedingWound(s);
  const r = tickMedical3d(s, 1 * H, tickOpts(0));
  check('bandaged bite: no bleeding', approx(r.hpDelta, 0) && !isBleeding(s), String(r.hpDelta));
  // A dirty bandage still stops bleeding (it is a bandage) but the
  // wound underneath gets infected faster — see section 5.
  const s2 = freshMedical3d();
  addWound3d(s2, 'laceration', 'armL', 0, seqRng([0.99]));
  bandageWound(s2, s2.wounds[0].id, false);
  const r2 = tickMedical3d(s2, 1 * H, tickOpts(0));
  check('dirty bandage still stops bleeding', approx(r2.hpDelta, 0), String(r2.hpDelta));
}

// --- 5. Healing: bandaged heals, open/dirty heal slower, skill + food faster
{
  const healedIn = (setup, hours, opts) => {
    const s = freshMedical3d();
    addWound3d(s, 'scratch', 'armL', 0, seqRng([0.99]));
    setup(s);
    tickMedical3d(s, hours * H, tickOpts(0, opts));
    return s;
  };
  const bandaged = healedIn((s) => bandageWound(s, s.wounds[0].id), 12, { fed: true });
  check('bandaged scratch heals in 12h when fed (12h base)',
    bandaged.wounds.length === 0, `left=${bandaged.wounds.length}`);
  const open = healedIn(() => {}, 12, { fed: true });
  check('open scratch NOT healed in 12h (open heals x0.35)',
    open.wounds.length === 1 && open.wounds[0].heal < 100, `heal=${open.wounds[0]?.heal}`);
  const dirty = healedIn((s) => bandageWound(s, s.wounds[0].id, false), 12, { fed: true });
  const clean = healedIn((s) => bandageWound(s, s.wounds[0].id, true), 12, { fed: true });
  check('dirty bandage heals slower than clean bandage',
    dirty.wounds.length === 1 && clean.wounds.length === 0,
    `dirty heal=${dirty.wounds[0]?.heal} clean left=${clean.wounds.length}`);
  check('dirty bandage infects faster than clean (2/h vs 0.5/h)',
    dirty.wounds[0].infection > clean.wounds[0]?.infection || clean.wounds.length === 0,
    `dirty inf=${dirty.wounds[0]?.infection}`);
  const dirtyInf = healedIn((s) => bandageWound(s, s.wounds[0].id, false), 12, {});
  check('dirty bandage 12h: infection ~24', dirtyInf.wounds[0]?.infection >= 20, String(dirtyInf.wounds[0]?.infection));
  const hiSkill = healedIn((s) => bandageWound(s, s.wounds[0].id), 6, { fed: false, medicalLevel: 10 });
  const loSkill = healedIn((s) => bandageWound(s, s.wounds[0].id), 6, { fed: false, medicalLevel: 1 });
  check('high Medical skill heals faster than level 1',
    (hiSkill.wounds[0]?.heal ?? 100) > (loSkill.wounds[0]?.heal ?? 0),
    `lv10=${hiSkill.wounds[0]?.heal} lv1=${loSkill.wounds[0]?.heal}`);
  const fed = healedIn((s) => bandageWound(s, s.wounds[0].id), 6, { fed: true, medicalLevel: 1 });
  const hungry = healedIn((s) => bandageWound(s, s.wounds[0].id), 6, { fed: false, medicalLevel: 1 });
  check('fed heals faster than hungry',
    (fed.wounds[0]?.heal ?? 100) > (hungry.wounds[0]?.heal ?? 0),
    `fed=${fed.wounds[0]?.heal} hungry=${hungry.wounds[0]?.heal}`);
  // Infected wound (>=50) does not heal at all.
  const s = freshMedical3d();
  addWound3d(s, 'scratch', 'armL', 0, seqRng([0.99]));
  s.wounds[0].infection = 60;
  bandageWound(s, s.wounds[0].id);
  tickMedical3d(s, 6 * H, tickOpts(0));
  check('infected wound does not heal', s.wounds[0].heal === 0, String(s.wounds[0].heal));
}

// --- 6. Serum cures Knox -------------------------------------------------------
{
  const s = freshMedical3d();
  s.knox = { startMin: 0, deathHours: 60, progressHours: 30 };
  check('serum cures Knox', cureKnoxWithSerum(s) === true && s.knox === null);
  check('serum on healthy player does nothing', cureKnoxWithSerum(s) === false);
}

// --- 7. Zombie hit roll ---------------------------------------------------------
{
  // rng: no-wound roll 0.5 (> 0.25) -> wound; type roll 0.1 -> scratch;
  // part roll 0.5 -> armL-ish; knox roll 0.99 -> no Knox.
  const s = freshMedical3d();
  const hit = applyZombieHit(s, 0, { rng: seqRng([0.5, 0.1, 0.5, 0.99]) });
  check('zombie hit can wound (scratch)', hit.wound?.type === 'scratch', String(hit.wound?.type));
  const s2 = freshMedical3d();
  const miss = applyZombieHit(s2, 0, { rng: seqRng([0.1]) });
  check('zombie hit can leave no wound (roll < 25%)', miss.wound === null && s2.wounds.length === 0);
}

// --- 8. Save round-trip + old saves ---------------------------------------------
{
  const s = freshMedical3d();
  addWound3d(s, 'bite', 'legL', 100, seqRng([0.5, 0.5]));
  bandageWound(s, s.wounds[0].id);
  startAntibiotics(s, 100);
  const back = deserializeMedical3d(serializeMedical3d(s));
  check('save round-trip keeps wound + knox + antibiotics',
    back.wounds.length === 1 && back.wounds[0].bandaged && back.knox !== null
    && back.antibioticsUntilMin === 100 + 12 * H,
    JSON.stringify(back));
  const legacy = deserializeMedical3d(undefined, true);
  check('old save (no med3d, was bleeding) migrates to 1 open wound',
    legacy.wounds.length === 1 && !legacy.wounds[0].bandaged && legacy.knox === null,
    JSON.stringify(legacy.wounds));
  const legacy2 = deserializeMedical3d(undefined, false);
  check('old save (no med3d, was fine) loads empty', legacy2.wounds.length === 0 && legacy2.knox === null);
  const corrupt = deserializeMedical3d({ wounds: 'nope', knox: { deathHours: 'x' } });
  check('corrupt med3d field loads empty, does not throw', corrupt.wounds.length === 0 && corrupt.knox === null);
}

// --- 9. Day jump: medical time must follow the jumped game-minutes ----
// BUG (loop3-med-tick, eye-check on live): debugSetDay +2 days only moved
// the Knox clock 68 -> 67h (the ~1h of frame ticks after the jump) and
// wounds barely healed — debugSetDay changed state.day without ticking
// medical at all. The fix wires every clock jump (debug day, debug
// hour, cooking +10 min; sleep +4h already did) through advanceMedical.
// The pure module already honours a big dtMin, so these behavioural
// checks pin the semantics the wiring must deliver, and the static
// checks pin the wiring itself.
// Fail-on-old: FAILS on master 5826b29 (debugSetDay/debugSetTime have
// no advanceMedical call, advanceMedical does not chunk long jumps).
{
  // NOTE: a jump is simulated the way advanceMedical() does it — in
  // <=1h chunks. One 48h tickMedical3d call would be wrong here: dirt
  // hits 100 and infection 96 inside the single call, so the wound
  // would count as infected before it ever healed (and antibiotics /
  // Knox-stage drains would use one rate for the whole jump). The
  // chunking in advanceMedical is what makes long jumps correct.
  const tickHours = (s, n, startMin) => {
    let r = null;
    for (let i = 0; i < n; i++) r = tickMedical3d(s, H, tickOpts(startMin + i * H));
    return r;
  };
  // +2 days = 48 game-hours: Knox deathHours 60 -> 12h left, terminal.
  const s = freshMedical3d();
  s.knox = { startMin: 0, deathHours: 60, progressHours: 0 };
  const r = tickHours(s, 48, 0);
  check('day jump +2d: Knox progresses ~48h (60h death -> ~12h left)',
    approx(s.knox.progressHours, 48) && approx(knoxHoursLeft(s), 12) && knoxStage(s) === 'terminal' && r.knoxDied === false,
    `progress=${s.knox.progressHours} left=${knoxHoursLeft(s)} stage=${knoxStage(s)}`);
  const r2 = tickHours(s, 12, 48 * H);
  check('day jump +2d then +12h: Knox kills at 60h', r2.knoxDied === true, String(r2.knoxDied));
  // +2 days on a bandaged scratch: healed (12h base, level-1 mult 1.08).
  const w = freshMedical3d();
  addWound3d(w, 'scratch', 'armL', 0, seqRng([0.99]));
  bandageWound(w, w.wounds[0].id);
  tickHours(w, 48, 0);
  check('day jump +2d: bandaged scratch fully heals', w.wounds.length === 0, `left=${w.wounds.length}`);
  // Bandage dirt: clean bandage ~24h -> dirt ~100 (>= 70 = dirty, the
  // "Thay băng bẩn" button condition); ~12h -> dirt ~50, not dirty yet.
  const d24 = freshMedical3d();
  addWound3d(d24, 'laceration', 'armL', 0, seqRng([0.99]));
  bandageWound(d24, d24.wounds[0].id);
  tickMedical3d(d24, 24 * H, tickOpts(0));
  check('bandage dirty after ~24h (dirt >= 70) -> rebandage button applies',
    isBandageDirty(d24.wounds[0]) && d24.wounds[0].dirt >= 70, `dirt=${d24.wounds[0]?.dirt}`);
  const d12 = freshMedical3d();
  addWound3d(d12, 'laceration', 'armL', 0, seqRng([0.99]));
  bandageWound(d12, d12.wounds[0].id);
  tickMedical3d(d12, 12 * H, tickOpts(0));
  check('bandage NOT dirty after ~12h (dirt ~50 < 70)',
    !isBandageDirty(d12.wounds[0]) && d12.wounds[0].dirt < 70, `dirt=${d12.wounds[0]?.dirt}`);
  // Wiring: every clock jump in main3d.ts ticks medical.
  // S11: debugSetDay/debugSetTime là method trong debug3d.ts, tick y tế qua host.
  const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const dbg3d = readFileSync('src/renderer3d/debug3d.ts', 'utf8');
  const sliceBetween = (src, from, to) => {
    const a = src.indexOf(from);
    const b = src.indexOf(to, a + 1);
    return a < 0 || b < 0 ? '' : src.slice(a, b);
  };
  const dayFn = sliceBetween(dbg3d, 'debugSetDay(day: number)', 'advanceClockNatural');
  const timeFn = sliceBetween(dbg3d, 'debugSetTime(hour: number)', 'debugFindWalkable');
  const advFn = sliceBetween(main3d, 'function advanceMedical', 'const inventoryHost'); // S10a: `let inventory` đã dời vào inventory3d.ts, neo cuối mới là host nối inventory
  check('wiring: debugSetDay ticks medical by the jumped delta',
    dayFn.includes('advanceMedical(this.h.nowAbsMin() - prevAbs)'), dayFn.slice(0, 120));
  check('wiring: debugSetTime ticks medical by the jumped delta (forward only)',
    timeFn.includes('advanceMedical(this.h.nowAbsMin() - prevAbs)'), timeFn.slice(0, 120));
  check('wiring: cooking +10 min ticks medical',
    main3d.includes('advanceMedical(r.minutes)'));
  check('wiring: advanceMedical chunks long jumps into <=1h steps (antibiotics expiry / Knox stage changes mid-jump)',
    advFn.includes('Math.min(60, remaining)') && advFn.includes('while (remaining > 0)'));
  check('wiring: health modal offers "Thay băng bẩn" for a dirty bandage',
    main3d.includes('data-rebandage-wound') && main3d.includes('isBandageDirty(w)'));
}

// --- 10. Wiring: main3d.ts uses the module, old boolean path is gone -----------
{
  const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const combatSrc = readFileSync('src/renderer3d/combat3d.ts', 'utf8'); // S10b: bite roll sống ở đây
  check('main3d imports medical3d', main3d.includes("from './medical3d'"));
  check('combat3d calls applyZombieHit on zombie bite (S10b)', combatSrc.includes('applyZombieHit(h.med(), h.nowAbsMin()'));
  check('main3d: old 35% bleeding roll is gone', !main3d.includes("if (Math.random() < 0.35) state.bleeding = true;"));
  check('main3d: old flat 2.0/s bleed drain is gone', !main3d.includes('state.hp - dt * 2.0'));
  check('main3d: medical tick runs on the game clock', main3d.includes('advanceMedical(nowAbsMin() - prevAbsMin)'));
  // loop7-sleep: ngủ 4/6/8 tiếng (hoặc ít hơn khi ác mộng/bị đánh
  // thức/báo thức) nên tick y tế theo số phút ngủ THỰC, không còn
  // cố định 240 — ý định của check giữ nguyên: ngủ vẫn tick y tế.
  check('main3d: sleep advances medical time', main3d.includes('advanceMedical(r.sleptMinutes)'));
  check('main3d: save carries med3d', main3d.includes('med3d: serializeMedical3d(med3d)'));
  check('main3d: load restores med3d (no version bump)', main3d.includes('deserializeMedical3d(data.med3d, state.bleeding)'));
  check('main3d: health modal lists wounds + Knox + serum cure',
    main3d.includes('hl-serum') && main3d.includes('cureKnoxWithSerum') && main3d.includes('woundSummary'));
  check('main3d: serum cure costs 1 serum (tradeoff in code)',
    main3d.includes('deep.serum -= 1') && main3d.includes('thắng chậm lại'));
  const readme = readFileSync('README.md', 'utf8');
  check('README documents 3D deep medical + serum tradeoff',
    readme.includes('Y tế sâu 3D') && readme.includes('huyết thanh') && readme.includes('thắng chậm lại'));
}

console.log(fail === 0 ? '\ncheck_medical3d: ALL OK' : `\ncheck_medical3d: ${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
