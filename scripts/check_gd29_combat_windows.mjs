import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ29 check (node, no browser): shove knockdown, ground stomp damage, weapon multi-hit
// & stealth backstab profiles, zombie window smashing/climbing, and MapScene wiring.
// Run: node scripts/check_gd29_combat_windows.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd29-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.shoveOutcome || !M.stompDamage || !M.weaponCombatProfile || !M.zombieAttackWindow) {
  console.log('FAIL  GĐ29 module missing (old code has no src/combat.ts)');
  console.log('\n1 GĐ29 CHECKS FAILED (of 1)');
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

const { shoveOutcome, stompDamage, weaponCombatProfile, isBehindZombie, zombieAttackWindow } = M;

const sh = shoveOutcome(5, 'shambler', () => 0.2);
check('shove: knocks down shambler and computes positive pushback',
  sh.knockedDown && sh.knockdownSec >= 2.6 && sh.pushDistM >= 1.2,
);
check('stomp: heavy damage scales with strength', stompDamage(5) > stompDamage(0) && stompDamage(0) >= 35);
check('weapons: axe/bat multi-hit 2 targets, spear adds reach, knife gets 2.5x backstab',
  weaponCombatProfile('axe').maxTargets === 2 &&
  weaponCombatProfile('spear').rangeBonusM > 0 &&
  weaponCombatProfile('knife').stealthBackstabMult >= 2.5,
);
check('backstab geometry: player behind zombie returns true, in front returns false',
  isBehindZombie(-2, 0, 0, 0, 1, 0) && !isBehindZombie(2, 0, 0, 0, 1, 0),
);

const win = { glass: 'closed', locked: true, curtain: false, planks: 1, plankHp: 10 };
const r1 = zombieAttackWindow(win, 12);
const r2 = zombieAttackWindow(win, 12);
const r3 = zombieAttackWindow(win, 12);
check('zombie windows: breaks plank -> smashes glass -> climbs through',
  r1.action === 'damaged_plank' && win.planks === 0 &&
  r2.action === 'smashed_glass' && win.glass === 'smashed' &&
  r3.action === 'climbed',
);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates shove knockdown, ground stomp, multi-hit & zombie window attacks',
  scene.includes("from '../combat'") &&
  scene.includes('shoveOutcome(') &&
  scene.includes('stompDamage(') &&
  scene.includes('weaponCombatProfile(') &&
  scene.includes('zombieAttackWindow('),
);

console.log(fail ? `\n${fail} GĐ29 CHECK(S) FAILED (of ${total})` : `\nALL GĐ29 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
