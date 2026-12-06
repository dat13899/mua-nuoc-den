import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ33 check (node, no browser): Escape from Hanoi 4-stage extraction campaign,
// 4 challenge modes, victory ranking, and MenuScene + MapScene wiring.
// Run: node scripts/check_gd33_campaign_challenges.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd33-bundle.mjs');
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
if (!M.CHALLENGE_MODES || !M.initExtractionState || !M.addExtractionIntel) {
  console.log('FAIL  GĐ33 module missing (old code has no src/campaign.ts)');
  console.log('\n1 GĐ33 CHECKS FAILED (of 1)');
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
  CHALLENGE_MODES,
  CHALLENGE_MODE_IDS,
  nextChallengeMode,
  initExtractionState,
  addExtractionIntel,
  extractionObjectiveText,
  victoryRank,
  ITEM_DEFS,
} = M;
const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

check('challenges: 4 modes defined & cycle cleanly',
  CHALLENGE_MODE_IDS.length === 4 &&
  nextChallengeMode('bicycle_courier') === 'standard',
);
check('challenges: every extra starting item ID exists in ITEM_DEFS',
  CHALLENGE_MODE_IDS.every((id) => CHALLENGE_MODES[id].extraItems.every((it) => Boolean(ITEM_DEFS[it]))),
);

const ex = initExtractionState(map);
check('extraction: picks valid Radio Station & Lakeside LZ on real Hoàng Cầu map',
  ex.stage === 'find_freq' && Number.isFinite(ex.radioX) && Number.isFinite(ex.lzX) && ex.countdownSec === 180,
);
check('extraction: 2 intel pieces advance stage find_freq -> repair_radio',
  !addExtractionIntel(ex) && ex.stage === 'find_freq' &&
  addExtractionIntel(ex) && ex.stage === 'repair_radio',
);
check('extraction: objective text & victory rank work cleanly',
  extractionObjectiveText(ex).includes('2/4') &&
  victoryRank(15, 60) === 'S' && victoryRank(1, 2) === 'C',
);

const menuSrc = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MenuScene exposes Challenge Mode selector & MapScene wires Extraction + Victory',
  menuSrc.includes("from '../campaign'") &&
  menuSrc.includes('challengeMode') &&
  mapSrc.includes("from '../campaign'") &&
  mapSrc.includes('initExtractionState(') &&
  mapSrc.includes('showVictoryScreen('),
);

console.log(fail ? `\n${fail} GĐ33 CHECK(S) FAILED (of ${total})` : `\nALL GĐ33 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
