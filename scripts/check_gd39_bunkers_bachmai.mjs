import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ39 check (node, no browser): 1972 B52 wartime shelters, paired underground sewer
// hatches, Bio-Lab Epidemiology Vault & Knox Suppressant Serum golden-window cure / extension.
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd39-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.spawnHanoiBunkers || !M.applyKnoxSerum) {
  console.log('FAIL  GĐ39 module missing (old code has no src/bunkers.ts)');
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
  freshMedical,
  spawnHanoiBunkers,
  linkedSewerExit,
  nearestBunker,
  applyKnoxSerum,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const bunkers = spawnHanoiBunkers(map, 1993);

const shelters = bunkers.filter((b) => b.kind === 'b52_shelter');
const sewers = bunkers.filter((b) => b.kind === 'sewer_hatch');
const vaults = bunkers.filter((b) => b.kind === 'biolab_vault');

check('bunkers: spawns 1972 B52 shelters, 2 paired sewer hatches & 1 Bio-Lab vault',
  shelters.length >= 2 && sewers.length === 2 && vaults.length === 1);

check('sewer link: paired hatches link to each other across >= 200m of Hanoi',
  linkedSewerExit(bunkers, sewers[0])?.id === sewers[1].id &&
  linkedSewerExit(bunkers, sewers[1])?.id === sewers[0].id &&
  Math.hypot(sewers[0].x - sewers[1].x, sewers[0].y - sewers[1].y) >= 200);

check('nearestBunker: detects bunker within 3.5m',
  nearestBunker(bunkers, vaults[0].x + 1, vaults[0].y, 3.5)?.id === vaults[0].id);

check('item: knox_serum registered as medical item in ITEM_DEFS',
  ITEM_DEFS.knox_serum?.kind === 'medical' && ITEM_DEFS.knox_serum?.name === 'Huyết thanh Knox');

// Golden 6-hour window cure
const medEarly = freshMedical();
medEarly.knox = { startMin: 1000, deathMin: 4000 };
const earlyRes = applyKnoxSerum(medEarly, 1200);
check('knox serum: cures Knox completely when injected within 6 game-hours',
  earlyRes.cured && medEarly.knox === null);

// Late suppression (+36 game-hours)
const medLate = freshMedical();
medLate.knox = { startMin: 1000, deathMin: 4000 };
const lateRes = applyKnoxSerum(medLate, 2000);
check('knox serum: extends Knox survival by +36 game-hours after 6-hour window',
  !lateRes.cured && lateRes.extendedHours === 36 && medLate.knox?.deathMin === 4000 + 36 * 60);

const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates spawnHanoiBunkers, interactWartimeBunker & applyKnoxSerum',
  mapSrc.includes('spawnHanoiBunkers(') &&
  mapSrc.includes('interactWartimeBunker(') &&
  mapSrc.includes('applyKnoxSerum('));

console.log(fail ? `\n${fail} GĐ39 CHECK(S) FAILED (of ${total})` : `\nALL GĐ39 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
