import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ32 check (node, no browser): Hanoi 1993 NPC survivors, barter economy,
// AI state decisions, offer item validation, and MapScene wiring.
// Run: node scripts/check_gd32_npcs_barter.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd32-bundle.mjs');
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
if (!M.spawnHanoiNpcs || !M.validateNpcOffers || !M.decideNpcAi || !M.barterValue) {
  console.log('FAIL  GĐ32 module missing (old code has no src/npcs.ts)');
  console.log('\n1 GĐ32 CHECKS FAILED (of 1)');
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

const { spawnHanoiNpcs, validateNpcOffers, decideNpcAi, barterValue, insideAnyWater, pointInPoly } = M;
const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

const npcs = spawnHanoiNpcs(map, 19930709, 8);
check('npcs: spawns 8 deterministic Hanoi 1993 NPCs across Hoàng Cầu', npcs.length === 8, npcs.length);
check('npcs: deterministic for same seed', JSON.stringify(npcs) === JSON.stringify(spawnHanoiNpcs(map, 19930709, 8)));
check('npcs: no NPC spawns in water or inside buildings',
  npcs.every((n) => !insideAnyWater(map, n.x, n.y) && !map.buildings.some((b) => pointInPoly(n.x, n.y, b.poly))),
);
check('npcs: includes medic, mechanic, scavenger & bandit roles',
  ['medic', 'mechanic', 'scavenger', 'bandit'].every((r) => npcs.some((n) => n.role === r)),
);
check('npcs: every barter offer item ID exists in ITEM_DEFS', validateNpcOffers(npcs));
check('barter: gasoline & antibiotics worth more than chips', barterValue('gasoline') > barterValue('chips') && barterValue('antibiotics') > barterValue('chips'));

const bandit = npcs.find((n) => n.role === 'bandit');
const medic = npcs.find((n) => n.role === 'medic');
check('ai: bandit stays passive before Day 7, engages on Day 7+',
  decideNpcAi(bandit, 3, 20, 8) === 'patrol' && decideNpcAi(bandit, 8, 20, 8) === 'combat',
);
check('ai: friendly NPC flees when low HP, fights close zombies, follows when recruited',
  decideNpcAi({ ...medic, hp: 15 }, 2, 5, 10) === 'flee' &&
  decideNpcAi({ ...medic, hp: 100 }, 2, 5, 10) === 'combat' &&
  decideNpcAi({ ...medic, hp: 100, recruited: true }, 2, 30, 5) === 'follow',
);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene spawns, updates, renders & interacts with Hanoi 1993 NPCs',
  scene.includes("from '../npcs'") &&
  scene.includes('spawnHanoiNpcs(') &&
  scene.includes('openNpcDialog(') &&
  scene.includes('updateNpcs('),
);

console.log(fail ? `\n${fail} GĐ32 CHECK(S) FAILED (of ${total})` : `\nALL GĐ32 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
