import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ40 check (node, no browser): Red Alert Siege Nights (Day 7, 14, 21...), 3 Hanoi
// special infected mutations (riot_armored, screamer, hazmat_bloater), frontal armor vs
// backstab damage, toxic cloud inhalation & MapScene wiring.
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd40-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.SPECIAL_INFECTED_DEFS || !M.isSiegeNight || !M.damageAgainstSpecial) {
  console.log('FAIL  GĐ40 module missing (old code has no src/siege.ts)');
  process.exit(1);
}
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const {
  SPECIAL_INFECTED_DEFS,
  freshSiegeState,
  isSiegeNight,
  siegeNumberForDay,
  siegeWaveBudget,
  rollSpecialInfected,
  damageAgainstSpecial,
  spawnToxicCloud,
  tickGasClouds,
} = M;

check('specials: all 3 Hanoi special infected defined',
  Object.keys(SPECIAL_INFECTED_DEFS).sort().join() === 'hazmat_bloater,riot_armored,screamer');

check('siege schedule: active from 21:00 on Day 7/14 until 05:00 dawn next day, off on normal days',
  !isSiegeNight(6, 22) &&
  isSiegeNight(7, 21) &&
  isSiegeNight(8, 3) &&
  !isSiegeNight(8, 6) &&
  isSiegeNight(14, 23) &&
  siegeNumberForDay(15, 2) === 2);

check('siege waves: scale count & include hazmat bloater from Siege #2',
  siegeWaveBudget(1).count < siegeWaveBudget(2).count &&
  siegeWaveBudget(2).specials.includes('hazmat_bloater'));

check('riot armor: blocks frontal attacks (armoredBlock=true) & takes heavy damage from behind / stomp',
  damageAgainstSpecial('riot_armored', 40, false, false).armoredBlock === true &&
  damageAgainstSpecial('riot_armored', 40, false, false).dmg <= 12 &&
  damageAgainstSpecial('riot_armored', 40, true, false).dmg >= 70 &&
  damageAgainstSpecial('riot_armored', 40, false, true).dmg >= 70);

check('special roll: assigns hazmat_bloater near hospital & riot_armored near police',
  rollSpecialInfected(1, true, false, 0.05) === 'hazmat_bloater' &&
  rollSpecialInfected(1, false, true, 0.05) === 'riot_armored');

const s = freshSiegeState();
spawnToxicCloud(s.gasClouds, 10, 10);
const gIn = tickGasClouds(s.gasClouds, 12, 10, 1);
const gOut = tickGasClouds(s.gasClouds, 30, 30, 12);
check('toxic cloud: triggers inhalation inside radius and expires cleanly after 12s',
  gIn.inhaled === true && gOut.inhaled === false && s.gasClouds.length === 0);

const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates isSiegeNight, damageAgainstSpecial, spawnToxicCloud & screamer',
  mapSrc.includes('isSiegeNight(') &&
  mapSrc.includes('damageAgainstSpecial(') &&
  mapSrc.includes('spawnToxicCloud(') &&
  mapSrc.includes("screamer"));

console.log(fail ? `\n${fail} GĐ40 CHECK(S) FAILED (of ${total})` : `\nALL GĐ40 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
