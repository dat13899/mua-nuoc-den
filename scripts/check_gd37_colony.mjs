import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ37 check (node, no browser): Living Colony safehouse claiming, safe-zone respawn
// block, NPC colony jobs, perimeter traps (bamboo spikes, barbed wire, tin-can alarm) & MapScene wiring.
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd37-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.freshColonyState || !M.stepDefenseTraps) {
  console.log('FAIL  GĐ37 module missing (old code has no src/colony.ts)');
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
  ITEM_DEFS,
  DEFENSE_TRAP_DEFS,
  freshColonyState,
  claimBuildingAsSafehouse,
  isInsideColonySafeZone,
  assignNpcJob,
  getNpcJob,
  nextColonyJob,
  placeDefenseTrap,
  stepDefenseTraps,
  tickColonyHourly,
} = M;

const st = freshColonyState();
check('colony: starts unclaimed and safe zone returns false', !isInsideColonySafeZone(st, 0, 0));

claimBuildingAsSafehouse(st, 42, 100, -50, 'Thành trì Hoàng Cầu');
check('colony: claimed safehouse blocks respawns within 28m and allows outside',
  isInsideColonySafeZone(st, 110, -45) && !isInsideColonySafeZone(st, 150, -50));

check('colony: every defense trap ingredient exists in ITEM_DEFS',
  Object.values(DEFENSE_TRAP_DEFS).every((d) => d.cost.every(([id]) => Boolean(ITEM_DEFS[id]))));

placeDefenseTrap(st, 'bamboo_spikes', 10, 10);
placeDefenseTrap(st, 'tin_alarm', 20, 20);
const tick1 = stepDefenseTraps(
  st.traps,
  [
    { x: 10.5, y: 10.2, alive: true },
    { x: 20.5, y: 20.5, alive: true },
  ],
  0.1,
);
check('traps: bamboo spikes damage nearby zombie & tin alarm triggers warning',
  tick1.hits.length === 1 && tick1.hits[0].dmg === 22 && tick1.alarms.length === 1);

const tick2 = stepDefenseTraps(st.traps, [{ x: 20.5, y: 20.5, alive: true }], 0.1);
check('traps: tin alarm respects cooldown so it does not spam every frame', tick2.alarms.length === 0);

assignNpcJob(st, 1, 'farm');
assignNpcJob(st, 2, 'medic');
assignNpcJob(st, 3, 'repair');
assignNpcJob(st, 4, 'guard');
check('jobs: cycles cleanly across all 5 colony roles', nextColonyJob('follow') === 'guard' && getNpcJob(st, 2) === 'medic');

const hr = tickColonyHourly(st, [1, 2, 3, 4], 600, true);
check('hourly jobs: waters plots, repairs barricades, heals player in base & counts guards',
  Boolean(hr && hr.wateredPlots && hr.repairedBarricade && hr.healedPlayerHp === 15 && hr.guardCount === 1));

const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates openColonyPanel, claimBuildingAsSafehouse & isInsideColonySafeZone',
  mapSrc.includes('openColonyPanel(') &&
  mapSrc.includes('claimBuildingAsSafehouse(') &&
  mapSrc.includes('isInsideColonySafeZone('));

console.log(fail ? `\n${fail} GĐ37 CHECK(S) FAILED (of ${total})` : `\nALL GĐ37 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
