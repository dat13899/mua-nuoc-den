import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ34 check (node, no browser): Visual Paper-Doll clothing/backpack resolver,
// Hanoi 1993 zombie professions & loot drops, Stereo 3D spatial audio math, and wiring.
// Run: node scripts/check_gd34_paperdoll_spatial_audio.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd34-bundle.mjs');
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
if (!M.resolvePaperDoll || !M.pickZombieRoleAt || !M.spatialPan || !M.spatialGain) {
  console.log('FAIL  GĐ34 modules missing (old code has no src/paperDoll.ts or spatial audio helpers)');
  console.log('\n1 GĐ34 CHECKS FAILED (of 1)');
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

const { resolvePaperDoll, ZOMBIE_ROLES, pickZombieRoleAt, spatialPan, spatialGain, SoundFX, ITEM_DEFS } = M;
const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

const pdRain = resolvePaperDoll('ao_mua', 'backpack_hiking');
const pdBare = resolvePaperDoll(null, null);
check('paper-doll: áo mưa cánh dơi sets cape & blue tint + hiking backpack tint',
  pdRain.isCape && pdRain.outerColor !== null && pdRain.backpackColor !== null &&
  pdBare.outerColor === null && pdBare.backpackColor === null,
);

check('zombie roles: all 5 Hanoi 1993 roles defined & bonus drop IDs exist in ITEM_DEFS',
  Object.keys(ZOMBIE_ROLES).length === 5 &&
  Object.values(ZOMBIE_ROLES).every((r) => r.bonusDropId === null || Boolean(ITEM_DEFS[r.bonusDropId])),
);

const policePoi = map.pois.find((p) => p.kind === 'police');
const hospPoi = map.pois.find((p) => p.kind === 'hospital');
check('zombie roles: assigns police near police stations & doctor near hospitals',
  Boolean(policePoi) && pickZombieRoleAt(map, policePoi.x + 5, policePoi.y, 0.2) === 'police' &&
  Boolean(hospPoi) && pickZombieRoleAt(map, hospPoi.x + 5, hospPoi.y, 0.2) === 'doctor',
);

check('spatial audio: pan left < 0, center == 0, right > 0, gain attenuates cleanly',
  spatialPan(-15, 0, 0, 0, 22) < -0.5 &&
  spatialPan(0, 0, 0, 0, 22) === 0 &&
  spatialPan(15, 0, 0, 0, 22) > 0.5 &&
  spatialGain(0, 30) === 1 &&
  spatialGain(15, 30) > 0.2 &&
  spatialGain(40, 30) === 0,
);

const sfx = new SoundFX();
let noThrow = true;
try {
  sfx.groanAt(-0.6, 0.7);
  sfx.setIndoorAcoustics(true, 6);
} catch {
  noThrow = false;
}
check('spatial audio: SoundFX.groanAt & setIndoorAcoustics are safe no-ops without AudioContext', noThrow);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates Paper-Doll overlay, zombie professions & spatial audio',
  scene.includes("from '../paperDoll'") &&
  scene.includes('resolvePaperDoll(') &&
  scene.includes('pickZombieRoleAt(') &&
  scene.includes('spatialPan(') &&
  scene.includes('setIndoorAcoustics('),
);

console.log(fail ? `\n${fail} GĐ34 CHECK(S) FAILED (of ${total})` : `\nALL GĐ34 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
