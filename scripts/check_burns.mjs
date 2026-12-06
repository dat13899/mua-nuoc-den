// GĐ68 burns self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (fire before GĐ68 was
// a flat HP tax — pools dealt FIRE_DPS, campfires / burning corpses
// hurt nobody, no 'burn' wound type existed), the burn model
// (severity = B42 timer 50–100, tiers, pain, HP drain, heal time,
// no Knox, no bleeding, no stitching), simulated exposure (pool /
// campfire / corpse seconds), the scene wiring in tickFirePools
// (driving / cycling protects, notice on a new burn), and the save
// round-trip (burns ride in MedicalState — no new save field, zone
// transfer carries medical wholesale).
// Run: node scripts/check_burns.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'burns-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

const {
  FIRE_DPS, poolContains,
  MED, WOUND_NAME, freshMedical, addWound, addBurnWound,
  bleedRatePerHour, burnDrainPerHour, isBleeding, healRatePerHour,
  woundPain, woundLabel, statusLines, applyBandage, removeBandage, stitch, disinfect,
  worstStitchableWound, tickMedical, recomputePain,
  BURN_MIN_SEVERITY, BURN_MAX_SEVERITY,
  POOL_FIRST_SEVERITY, SMALL_FIRE_FIRST_SEVERITY,
  POOL_SEVERITY_PER_SEC, SMALL_FIRE_SEVERITY_PER_SEC,
  CAMPFIRE_BURN_DIST, CORPSE_BURN_DIST, BURN_NOTICE,
  burnSeverityPerSec, burnFirstSeverity, burnTier, BURN_TIER_NAME,
  rollBurnPart, applyBurnExposure,
} = M;

const mapScene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const burnsSrc = readFileSync('src/burns.ts', 'utf8');
const medicalSrc = readFileSync('src/medical.ts', 'utf8');
const fireSrc = readFileSync('src/fire.ts', 'utf8');

// --- audit: what fire did before GĐ68 -----------------------------------------
check('audit: molotov pools dealt flat FIRE_DPS 15 HP/s to anything in them (fire.ts)',
  FIRE_DPS === 15 && fireSrc.includes('HP lost per real second standing in a fire pool'), FIRE_DPS);
check('audit: poolContains is a disc test (edge counts) — the pool damage zone',
  poolContains({ x: 0, y: 0, r: 3, id: 1, leftSec: 10 }, 3, 0) &&
  !poolContains({ x: 0, y: 0, r: 3, id: 1, leftSec: 10 }, 3.1, 0), '');
check('audit: a lit campfire only gave light + warmth + cooking before — no player damage (fire.ts)',
  fireSrc.includes('gives light + warmth in a radius') &&
  !/campfire.*damagePlayer|damagePlayer.*campfire/i.test(fireSrc), '');
check('audit: burning a corpse only disposed of it (10 s, then gone) — no player damage',
  fireSrc.includes('CORPSE_BURN_SEC = 10') && !/corpse.*damagePlayer/i.test(fireSrc), '');
check('audit: the burn wound type is new — WOUND_NAME.burn = "Bỏng", bleed 0 (burns do not bleed)',
  WOUND_NAME.burn === 'Bỏng' && MED.bleedPerHour.burn === 0, WOUND_NAME.burn);

// --- exposure: severity table ---------------------------------------------------
check('rates: pool +12/s, campfire/corpse +6/s; first touch 60 / 50 (inside B42 timer 50–100)',
  POOL_SEVERITY_PER_SEC === 12 && SMALL_FIRE_SEVERITY_PER_SEC === 6 &&
  POOL_FIRST_SEVERITY === 60 && SMALL_FIRE_FIRST_SEVERITY === 50 &&
  BURN_MIN_SEVERITY === 50 && BURN_MAX_SEVERITY === 100, '');
check('rates: burnSeverityPerSec / burnFirstSeverity agree per source',
  burnSeverityPerSec('pool') === 12 && burnSeverityPerSec('campfire') === 6 &&
  burnSeverityPerSec('corpse') === 6 &&
  burnFirstSeverity('pool') === 60 && burnFirstSeverity('campfire') === 50 &&
  burnFirstSeverity('corpse') === 50, '');
check('distances: campfire burns within 0.6 m of its centre, burning corpse within 0.7 m',
  CAMPFIRE_BURN_DIST === 0.6 && CORPSE_BURN_DIST === 0.7, '');
check('notice text: "Lửa liếm vào người — bị bỏng!"',
  BURN_NOTICE === 'Lửa liếm vào người — bị bỏng!', BURN_NOTICE);
check('tiers: <34 mild, 34–66 moderate, >=67 severe (same cuts as the drain table)',
  burnTier(0) === 'mild' && burnTier(33) === 'mild' &&
  burnTier(34) === 'moderate' && burnTier(66) === 'moderate' &&
  burnTier(67) === 'severe' && burnTier(100) === 'severe', '');
check('tier names: nhẹ / vừa / nặng',
  BURN_TIER_NAME.mild === 'nhẹ' && BURN_TIER_NAME.moderate === 'vừa' &&
  BURN_TIER_NAME.severe === 'nặng', '');
check('rollBurnPart: rng 0.5 lands on armL (torso 0.3, armL 0.2 — same weights as a zombie hit)',
  rollBurnPart(() => 0.5) === 'armL' && rollBurnPart(() => 0.0) === 'torso' &&
  rollBurnPart(() => 0.99) === 'legR', '');

// --- exposure: first touch opens, then worsens -----------------------------------
function freshBurned(source, gain, rng = () => 0.5) {
  const s = freshMedical();
  return { s, r: applyBurnExposure(s, source, gain, 0, rng) };
}
check('pool first touch: a new burn at severity 60 (gain 12 < first-touch 60), part armL, isNew',
  (() => {
    const { s, r } = freshBurned('pool', 12);
    return r.isNew && s.wounds.length === 1 && r.wound.type === 'burn' &&
      r.wound.severity === 60 && r.wound.part === 'armL' && r.wound.heal === 0;
  })(), '');
check('campfire first touch: a new burn at severity 50 (gain 6 < first-touch 50)',
  (() => {
    const { r } = freshBurned('campfire', 6);
    return r.isNew && r.wound.severity === 50;
  })(), '');
check('worsening: second pool touch (+12) does NOT open a second wound — same wound at 72',
  (() => {
    const { s } = freshBurned('pool', 12);
    const r2 = applyBurnExposure(s, 'pool', 12, 0, () => 0.5);
    return !r2.isNew && s.wounds.length === 1 && r2.wound.severity === 72;
  })(), '');
check('cap: severity never passes 100 (60 + 5x12 = 120 → 100)',
  (() => {
    const { s } = freshBurned('pool', 12);
    for (let i = 0; i < 5; i++) applyBurnExposure(s, 'pool', 12, 0, () => 0.5);
    return s.wounds[0].severity === 100;
  })(), '');
check('simulated 1 s in a pool (12 x gain 1): first point opens at 60, rest worsen → 71 (severe)',
  (() => {
    const s = freshMedical();
    for (let i = 0; i < 12; i++) applyBurnExposure(s, 'pool', 1, 0, () => 0.5);
    return s.wounds.length === 1 && s.wounds[0].severity === 71 &&
      burnTier(s.wounds[0].severity) === 'severe';
  })(), '');
check('simulated 5 s in a pool (60 x gain 1): capped at 100',
  (() => {
    const s = freshMedical();
    for (let i = 0; i < 60; i++) applyBurnExposure(s, 'pool', 1, 0, () => 0.5);
    return s.wounds[0].severity === 100;
  })(), '');
check('simulated 1 s on a campfire (6 x gain 1): 50 + 5 = 55 (moderate)',
  (() => {
    const s = freshMedical();
    for (let i = 0; i < 6; i++) applyBurnExposure(s, 'campfire', 1, 0, () => 0.5);
    return s.wounds[0].severity === 55 && burnTier(s.wounds[0].severity) === 'moderate';
  })(), '');
check('simulated 5 s on a campfire (30 x gain 1): 50 + 29 = 79 (severe)',
  (() => {
    const s = freshMedical();
    for (let i = 0; i < 30; i++) applyBurnExposure(s, 'campfire', 1, 0, () => 0.5);
    return s.wounds[0].severity === 79 && burnTier(s.wounds[0].severity) === 'severe';
  })(), '');
check('addBurnWound directly: new wound on a chosen part, or worsens the burn already there',
  (() => {
    const s = freshMedical();
    const w = addBurnWound(s, 'legL', 0, 70);
    if (w.part !== 'legL' || w.severity !== 70 || s.wounds.length !== 1) return false;
    const w2 = addBurnWound(s, 'legL', 0, 10);
    return w2 === w && s.wounds.length === 1 && w.severity === 80;
  })(), '');

// --- pain + HP drain -------------------------------------------------------------
function burnedState(severity, bandaged = false) {
  const s = freshMedical();
  const w = addBurnWound(s, 'torso', 0, severity);
  if (bandaged) applyBandage(s, w.id);
  return { s, w };
}
check('pain: burn severity 50 hurts for 40 (30 base + 50/5), severity 100 for 50, severity 0 for 30',
  woundPain(burnedState(50).w) === 40 && woundPain(burnedState(100).w) === 50 &&
  woundPain(burnedState(0).w) === 30, '');
check('pain: recomputePain sums the burn (severity 50 → pain 40, over the 25 of a laceration)',
  (() => {
    const { s } = burnedState(50);
    recomputePain(s, 0);
    return s.pain === 40;
  })(), '');
check('pain: painkillers still suppress burn pain like any other pain',
  (() => {
    const { s } = burnedState(100);
    s.painkillerUntilMin = 99999;
    recomputePain(s, 0);
    return s.pain === 0;
  })(), '');
check('drain: open burn drains 1/h mild (<34), 2/h moderate (34–66), 4/h severe (>=67); bandaged 0',
  burnDrainPerHour(burnedState(30).w) === 1 &&
  burnDrainPerHour(burnedState(50).w) === 2 &&
  burnDrainPerHour(burnedState(80).w) === 4 &&
  burnDrainPerHour(burnedState(80, true).w) === 0, '');
check('drain: tickMedical 1 game-hour, open severity-80 burn → hpDelta -4 (no bleed, no infection yet)',
  (() => {
    const { s } = burnedState(80);
    const res = tickMedical(s, 60, 60, 0, 1, () => 1);
    return approx(res.hpDelta, -4) && !res.vomited;
  })(), '');
check('drain: tickMedical 1 game-hour, BANDAGED severity-80 burn → hpDelta 0 (bandaging stops the drain)',
  (() => {
    const { s } = burnedState(80, true);
    const res = tickMedical(s, 60, 60, 0, 1, () => 1);
    return approx(res.hpDelta, 0);
  })(), '');
check('no bleeding: an open burn does not bleed (bleedRate 0, isBleeding false — zombies do not smell it)',
  (() => {
    const { s } = burnedState(100);
    return bleedRatePerHour(s.wounds[0]) === 0 && !isBleeding(s);
  })(), '');
check('no Knox: a burn never starts the Knox infection even with rng() = 0',
  (() => {
    const s = freshMedical();
    addBurnWound(s, 'torso', 0, 100);
    const s2 = freshMedical();
    addWound(s2, 'burn', 'armL', 0, () => 0);
    return s.knox === null && s2.knox === null;
  })(), '');

// --- healing ----------------------------------------------------------------------
check('heal: bandaged burn heals at 100/severity per hour — severity 60 → 60 game-hours to close',
  approx(healRatePerHour(burnedState(60, true).w, 0, 1), 100 / 60), '');
check('heal: severity IS the timer — severity 50 heals in 50 h, severity 100 in 100 h (B42 1.9–3.9 days)',
  approx(healRatePerHour(burnedState(50, true).w, 0, 1), 2) &&
  approx(healRatePerHour(burnedState(100, true).w, 0, 1), 1), '');
check('heal: an OPEN burn does not heal (game convention for all open wounds; B42 open burns heal 20x slower)',
  healRatePerHour(burnedState(60).w, 0, 1) === 0, '');
check('heal: Fast Healer (healMult 1.3) does NOT speed a burn (B42 timer regardless of traits) — unlike a scratch',
  (() => {
    const burn = burnedState(60, true).w;
    const s2 = freshMedical();
    const scratch = addWound(s2, 'scratch', 'torso', 0, () => 1);
    applyBandage(s2, scratch.id);
    return approx(healRatePerHour(burn, 0, 1.3), healRatePerHour(burn, 0, 1)) &&
      healRatePerHour(scratch, 0, 1.3) > healRatePerHour(scratch, 0, 1);
  })(), '');
check('heal: tickMedical 60 game-hours closes a bandaged severity-60 burn (wound removed) — bandage changed every 10 h',
  (() => {
    const { s } = burnedState(60, true);
    // A bandage gets dirty after ~17 h and a dirty bandage lets the
    // burn infect (2/h) before it can heal — Zomboid: "change the
    // bandage regularly". So the 60 h are simulated in 10 h chunks
    // with a fresh bandage each chunk (dirt 42 < 70, infection +5/chunk).
    for (let i = 0; i < 6; i++) {
      tickMedical(s, 600, 600 * (i + 1), 0, 1, () => 1);
      if (s.wounds.length === 0) break;
      const w = s.wounds[0];
      removeBandage(s, w.id);
      applyBandage(s, w.id);
    }
    return s.wounds.length === 0;
  })(), '');
check('heal: a NEGLECTED burn infects before it heals — one dirty bandage for 60 h, infection 100, heal stuck at 0',
  (() => {
    const { s } = burnedState(60, true);
    tickMedical(s, 3600, 3600, 0, 1, () => 1);
    return s.wounds.length === 1 && s.wounds[0].infection >= 50 &&
      s.wounds[0].heal === 0 && s.wounds[0].dirt === 100;
  })(), '');
check('heal: tickMedical 60 game-hours leaves an OPEN severity-60 burn unhealed (heal 0)',
  (() => {
    const { s } = burnedState(60);
    tickMedical(s, 3600, 3600, 0, 1, () => 1);
    return s.wounds.length === 1 && s.wounds[0].heal === 0;
  })(), '');
check('heal: a burn heals SLOWER than a scratch (12 h bandaged) — severity 60 needs 60 h',
  healRatePerHour(burnedState(60, true).w, 0, 1) < healRatePerHour(
    (() => {
      const s2 = freshMedical();
      const w = addWound(s2, 'scratch', 'torso', 0, () => 1);
      applyBandage(s2, w.id);
      return w;
    })(), 0, 1), '');

// --- treatment ----------------------------------------------------------------------
check('treatment: a burn CAN be bandaged (bandage stops the drain)',
  (() => {
    const { s, w } = burnedState(80);
    return applyBandage(s, w.id) && w.bandaged && burnDrainPerHour(w) === 0;
  })(), '');
check('treatment: a burn CAN be disinfected (ordinary wound infection still applies to burns)',
  (() => {
    const { s, w } = burnedState(80);
    return disinfect(s, w.id) && w.disinfected;
  })(), '');
check('treatment: a burn CANNOT be stitched (stitch only takes laceration / bite)',
  (() => {
    const { s, w } = burnedState(80);
    return stitch(s, w.id) === false && !w.stitched;
  })(), '');
check('treatment: worstStitchableWound skips burns (only laceration / bite)',
  (() => {
    const { s } = burnedState(80);
    return worstStitchableWound(s) === null;
  })(), '');
check('label: "Bỏng nặng — Ngực (ĐANG HỞ — mất máu dần, hồi 0%)" for an open severity-80 torso burn',
  (() => {
    const { w } = burnedState(80);
    const label = woundLabel(w);
    return label.includes('Bỏng nặng') && label.includes('Ngực') &&
      label.includes('ĐANG HỞ') && label.includes('hồi 0%');
  })(), '');
check('label: bandaged burn shows "đang băng" + tier "vừa" at severity 50',
  (() => {
    const { w } = burnedState(50, true);
    const label = woundLabel(w);
    return label.includes('Bỏng vừa') && label.includes('đang băng');
  })(), '');
check('status: an open burn adds the "Bỏng đang hở — băng lại" line (no bleeding line — burns do not bleed)',
  (() => {
    const { s } = burnedState(80);
    const lines = statusLines(s, 0);
    return lines.some((l) => l.includes('Bỏng đang hở')) &&
      !lines.some((l) => l.includes('chảy máu'));
  })(), '');
check('status: a bandaged burn adds no open-burn line',
  (() => {
    const { s } = burnedState(80, true);
    return !statusLines(s, 0).some((l) => l.includes('Bỏng đang hở'));
  })(), '');

// --- scene wiring (source checks) -----------------------------------------------------
check('MapScene: imports the burn helpers from ../burns',
  mapScene.includes("from '../burns';") && mapScene.includes('applyBurnExposure'), '');
check('MapScene: tickFirePools applies burn exposure with the source severity rate',
  (() => {
    const start = mapScene.indexOf('private tickFirePools');
    const end = mapScene.indexOf('\n  private ', start + 1);
    const body = mapScene.slice(start, end);
    return body.includes('burnSeverityPerSec(source)') &&
      body.includes('applyBurnExposure(') &&
      body.includes('this.medical,') && body.includes('this.clockMin');
  })(), '');
check('MapScene: burn exposure banks fractional severity (burnPending) and applies whole points',
  mapScene.includes('private burnPending = 0;') &&
  mapScene.includes('this.burnPending += burnSeverityPerSec(source) * dt;') &&
  mapScene.includes('const gain = Math.floor(this.burnPending);'), '');
check('MapScene: a NEW burn shows the "bị bỏng!" notice once (isNew), not on every worsening tick',
  mapScene.includes('if (isNew) this.showNotice(BURN_NOTICE);'), '');
check('MapScene: campfire burns only within CAMPFIRE_BURN_DIST of a LIT campfire',
  mapScene.includes('nearestLitCampfire(this.campfires, this.player.x, this.player.y, CAMPFIRE_BURN_DIST)'), '');
check('MapScene: a burning corpse burns within CORPSE_BURN_DIST',
  mapScene.includes('CORPSE_BURN_DIST') &&
  mapScene.includes('this.burningCorpses.keys()'), '');
check('MapScene: driving / cycling protects the player from burns (in a vehicle)',
  (() => {
    const start = mapScene.indexOf('private tickFirePools');
    const end = mapScene.indexOf('\n  private ', start + 1);
    const body = mapScene.slice(start, end);
    return body.includes('!this.driving && this.ridingBike === null');
  })(), '');
check('MapScene: the pool flat damage is UNCHANGED (zombies + player still take FIRE_DPS)',
  mapScene.includes('z.hp -= FIRE_DPS * dt;') &&
  mapScene.includes('this.damagePlayer(FIRE_DPS * dt, false);'), '');
check('MapScene: the health panel rebuilds when a burn opens / worsens (panel shows the new wound)',
  (() => {
    const start = mapScene.indexOf('private tickFirePools');
    const end = mapScene.indexOf('\n  private ', start + 1);
    const body = mapScene.slice(start, end);
    return body.indexOf('this.buildHealthPanel();') > body.indexOf('applyBurnExposure(');
  })(), '');
check('MapScene: stitch button still only offered for laceration / bite (burns cannot be stitched)',
  mapScene.includes("if ((w.type === 'laceration' || w.type === 'bite') && !w.stitched)"), '');

// --- save round-trip (no new save field) -----------------------------------------------
check('save: no new save field — burns ride in MedicalState.wounds (save.ts validates type as a string)',
  saveSrc.includes('isWoundArray(r.medical.wounds)') &&
  saveSrc.includes('isObj(w) && isStr(w.type)') &&
  !saveSrc.includes('burns'), '');
check('save: a burn round-trips through JSON with its severity intact (severity 80, bandaged)',
  (() => {
    const { s, w } = burnedState(80, true);
    const back = JSON.parse(JSON.stringify(s));
    return back.wounds.length === 1 && back.wounds[0].type === 'burn' &&
      back.wounds[0].severity === 80 && back.wounds[0].bandaged === true;
  })(), '');
check('save: a burn with NO severity stored (hand-made save) still works — drain 2/h, heal 100/72 per hour',
  (() => {
    const w = {
      id: 1, part: 'torso', type: 'burn', startMin: 0, heal: 0,
      bandaged: false, dirt: 0, disinfected: false, stitched: false,
      splinted: false, infection: 0,
    };
    return burnDrainPerHour(w) === 2 && approx(healRatePerHour({ ...w, bandaged: true }, 0, 1), 100 / 72);
  })(), '');
check('save: zone transfer carries medical wholesale, so burns survive a district hop',
  mapScene.includes('medical: JSON.parse(JSON.stringify(this.medical))') &&
  mapScene.includes('this.medical = tr.medical;'), '');
check('save: an old save (no burn wounds at all) still loads — freshMedical has no burns',
  freshMedical().wounds.length === 0 && !('burns' in freshMedical()), '');

console.log(fail === 0 ? `\nALL BURNS CHECKS PASSED (${total} asserts)` : `\nBURNS CHECKS FAILED: ${fail}/${total}`);
process.exit(fail === 0 ? 0 : 1);
