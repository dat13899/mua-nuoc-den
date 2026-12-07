// save-version-bump check (node, no browser): old saves are discarded,
// never migrated. The 3D commit (3ac8323) regenerated all map JSONs, so
// ~98% of stored building indices (bIdx) now point at different houses —
// a pre-regen save would load into silently corrupt world state
// (interiors, loot, barricades, safehouses keyed by bIdx). User decision
// 2026-12-07: wipe old saves, no migration. 2D SAVE_VERSION 1 -> 2 and
// LEGACY_WORLD_VERSION 1 -> 2; 3D save v3 -> v4 ("from the 3D build,
// everyone starts fresh"). Asserts:
//  - 2D SAVE_VERSION / LEGACY_WORLD_VERSION are 2 (imported values)
//  - validateSave rejects v1 (and any other non-current version)
//  - 2D discard path exists (discardBadSave + the menu notice)
//  - 3D saveGame writes v: 4, readSave accepts only v === 4, and the
//    3D discardBadSave + boot notice mirror the 2D path
// Fail-on-old: FAILS on master ae7c740 (versions 1/1/3, no 3D discard).
// Run: node scripts/check_save_version.mjs
import { buildSync } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const out = join(tmpdir(), 'save-version-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);
const { SAVE_VERSION, LEGACY_WORLD_VERSION, validateSave, discardBadSave } = M;

const menuScene = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const NOTICE = 'Lưu cũ không tương thích với bản này nên đã xóa — chơi mới nhé.';

let fail = 0;
const check = (name, cond, got = '') => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

// --- 2D: version constants ---
check('2d: SAVE_VERSION is 2', SAVE_VERSION === 2, SAVE_VERSION);
check('2d: LEGACY_WORLD_VERSION is 2', LEGACY_WORLD_VERSION === 2, LEGACY_WORLD_VERSION);

// --- 2D: the gate itself (functional, via the bundled validateSave) ---
check('2d: validateSave rejects a v1 save', validateSave({ version: 1 }) === null, 'accepted');
check('2d: validateSave rejects a future version', validateSave({ version: 99 }) === null, 'accepted');

// --- 2D: discard path + notice (same wording the menu shows) ---
check('2d: discardBadSave exists', typeof discardBadSave === 'function', typeof discardBadSave);
check('2d: menu shows the old-save notice', menuScene.includes(NOTICE), 'notice text missing');

// --- 3D: version bump ---
check('3d: saveGame writes v: 4', /v:\s*4,\s*state,\s*deep,\s*inventory/.test(main3d), 'v: 4 not found');
check('3d: saveGame no longer writes v: 3', !/v:\s*3,\s*state,\s*deep,\s*inventory/.test(main3d), 'v: 3 still written');
check('3d: readSave accepts only v === 4', /p\.v\s*===\s*4/.test(main3d), 'v === 4 check missing');
check('3d: readSave no longer accepts v === 3', !/p\.v\s*===\s*3/.test(main3d), 'v === 3 still accepted');

// --- 3D: discard path + boot notice (mirrors the 2D path) ---
check('3d: discardBadSave exists and removes SAVE_KEY',
  /function discardBadSave\(\)/.test(main3d) && /localStorage\.removeItem\(SAVE_KEY\)/.test(main3d),
  'discardBadSave missing');
check('3d: boot discards a bad save and shows the notice',
  /const badSaveDiscarded = discardBadSave\(\);/.test(main3d) &&
    main3d.includes(`showToast('${NOTICE}')`),
  'boot discard/notice missing');

console.log(fail === 0 ? 'ALL OK' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
