import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ30 check (node, no browser): Hanoi 1993 Meta Events (loa phường, gunfire, convoy...)
// & Survival Milestones evaluation + MapScene wiring.
// Run: node scripts/check_gd30_meta_milestones.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd30-bundle.mjs');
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
if (!M.rollMetaEvent || !M.evaluateMilestones || !M.SURVIVAL_MILESTONES) {
  console.log('FAIL  GĐ30 module missing (old code has no src/metaEvents.ts)');
  console.log('\n1 GĐ30 CHECKS FAILED (of 1)');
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

const { rollMetaEvent, SURVIVAL_MILESTONES, evaluateMilestones } = M;

const ev1 = rollMetaEvent(1993, 2, 1);
const ev2 = rollMetaEvent(1993, 2, 1);
check('meta events: deterministic per seed/day/slot with headline & noise radius',
  ev1.id === ev2.id && ev1.headline.length > 10 && ev1.noiseM >= 50,
);
const distinct = new Set(Array.from({ length: 24 }, (_, i) => rollMetaEvent(1993, i + 1, i % 4).id));
check('meta events: cycles across >= 4 distinct Hanoi 1993 event types', distinct.size >= 4, distinct.size);

check('milestones: 8 defined survival milestones', SURVIVAL_MILESTONES.length === 8);
const none = evaluateMilestones({ kills: 0, day: 1, rodeBike: false, revealedSafehouse: false, barricadedCount: 0, runningGenerator: false });
const all = evaluateMilestones({ kills: 60, day: 12, rodeBike: true, revealedSafehouse: true, barricadedCount: 2, runningGenerator: true });
check('milestones: evaluates 0 at start and 8/8 when all achieved', none.length === 0 && all.length === 8);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene ticks Hanoi 1993 meta events & tracks survival milestones',
  scene.includes("from '../metaEvents'") &&
  scene.includes('rollMetaEvent(') &&
  scene.includes('evaluateMilestones(') &&
  scene.includes('unlockedMilestones'),
);

console.log(fail ? `\n${fail} GĐ30 CHECK(S) FAILED (of ${total})` : `\nALL GĐ30 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
