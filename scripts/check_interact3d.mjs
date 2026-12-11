// S4 interact-registry check (node, no browser): runtime test of
// the pure module src/renderer3d/interact3d.ts (bundled with
// esbuild, same pattern as check_cooking3d) + static wiring
// asserts on src/renderer3d/main3d.ts (main3d touches
// document/THREE/WebGL at top level, so the DOM wiring itself is
// asserted statically; the eye-check after deploy covers the real
// behaviour).
//
// What it pins (plan-refactor.md §3.2, S4):
// - registerInteract throws on duplicate id or duplicate priority
//   (a priority clash is a config error, not a silent coin flip).
// - resolveInteract picks the lowest-priority entry whose find()
//   returns a target AND canAct() is true; entries with no target
//   or canAct() false are skipped.
// - Band container/door (priority 40–50, tieBreak 'nearest'): the
//   doorFirst rule from old tryInteractE — door wins when nearest
//   (tied counts as door, nearestWins), else container, else
//   crate, else door. NOT plain "smallest dist wins": container
//   beats a nearer crate when the door is not nearest.
// - interactPrompt resolves ONCE (same resolve as the handler)
//   and returns the winner's prompt; a null prompt means no
//   prompt. Exception: while fishing, the cast-progress prompt
//   overrides everything (old animate behaviour).
// - Wiring: tryInteractE and the animate prompt chain both go
//   through resolveInteract/interactPrompt — no second chain, no
//   farmPromptText left.
// Fail-on-old: FAILS on master f13f6cc (no interact3d.ts — the
// esbuild bundle step fails).
// Run: node scripts/check_interact3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

// --- bundle the pure module (fail-on-old: missing on master f13f6cc) ---
const out = join(tmpdir(), 'check-interact3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-interact3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: interact3d module missing/unbundlable (old code has no registry): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.registerInteract !== 'function' || typeof M.resolveInteract !== 'function' || typeof M.interactPrompt !== 'function') {
  console.log('FAIL: interact3d exports missing (registerInteract / resolveInteract / interactPrompt)');
  process.exit(1);
}
const { clearInteracts, interactEntries, interactPrompt, registerInteract, resolveInteract } = M;

// --- runtime helpers -------------------------------------------------------
const mkCtx = (over = {}) => ({
  px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 9 * 60, nowMs: 100000,
  fishing: null, shiftHeld: false, countItem: () => 0, ...over,
});
const mkEntry = (id, priority, opts = {}) => ({
  id, priority, group: 'terrain', radius: 1,
  find: () => ({ id, dist: 1 }),
  prompt: () => `[E] ${id}`,
  canAct: () => true,
  act: () => {},
  ...opts,
});
const bandEntry = (id, priority, dist) => mkEntry(id, priority, {
  group: id === 'door' ? 'door' : 'container',
  find: () => ({ id, dist }),
  tieBreak: 'nearest',
});

// --- 1) registration guards -------------------------------------------------
clearInteracts();
registerInteract(mkEntry('a', 10));
check('registry: registers one entry', interactEntries().length === 1, interactEntries().length);
let threw = false;
try { registerInteract(mkEntry('a', 20)); } catch (e) { threw = /trùng id/.test(e.message); }
check('registry: throws on duplicate id', threw, 'no throw');
threw = false;
try { registerInteract(mkEntry('b', 10)); } catch (e) { threw = /trùng priority/.test(e.message); }
check('registry: throws on duplicate priority', threw, 'no throw');
check('registry: refused entries were not added', interactEntries().length === 1, interactEntries().length);

// --- 2) resolve order --------------------------------------------------------
clearInteracts();
const acted = [];
registerInteract(mkEntry('low', 30, { act: () => acted.push('low') }));
registerInteract(mkEntry('high', 10, { find: () => null, act: () => acted.push('high') }));
registerInteract(mkEntry('mid', 20, { canAct: () => false, act: () => acted.push('mid') }));
registerInteract(mkEntry('first', 5, { act: () => acted.push('first') }));
check('resolve: entries are kept sorted by priority', interactEntries().map((e) => e.id).join(',') === 'first,high,mid,low', interactEntries().map((e) => e.id).join(','));
const r1 = resolveInteract(mkCtx());
check('resolve: lowest-priority matching entry wins', r1 !== null && r1.entry.id === 'first', r1?.entry.id);
r1.entry.act(r1.target, mkCtx());
check('resolve: act() runs on the resolved entry', acted.join(',') === 'first', acted.join(','));
clearInteracts();
registerInteract(mkEntry('only-null', 10, { find: () => null }));
registerInteract(mkEntry('only-blocked', 20, { canAct: () => false }));
check('resolve: null when nothing matches', resolveInteract(mkCtx()) === null, 'not null');
check('prompt: empty string when nothing matches', interactPrompt(mkCtx()) === '', JSON.stringify(interactPrompt(mkCtx())));

// --- 3) band container/door (doorFirst rule) ---------------------------------
const bandCtx = mkCtx();
const bandCase = (name, dists, want) => {
  clearInteracts();
  if (dists.door !== undefined) registerInteract(bandEntry('door', 50, dists.door));
  if (dists.container !== undefined) registerInteract(bandEntry('container', 40, dists.container));
  if (dists.crate !== undefined) registerInteract(bandEntry('supply-crate', 45, dists.crate));
  const r = resolveInteract(bandCtx);
  check(`band: ${name}`, r !== null && r.entry.id === want, r?.entry.id);
};
bandCase('door nearest wins', { door: 1.0, container: 2.0, crate: 1.5 }, 'door');
bandCase('door tied with container wins (exit priority)', { door: 2.0, container: 2.0, crate: 3.0 }, 'door');
bandCase('door tied with crate wins', { door: 1.5, container: 3.0, crate: 1.5 }, 'door');
bandCase('container beats a nearer crate when door is not nearest', { door: 3.0, container: 2.0, crate: 1.0 }, 'container');
bandCase('crate wins when door is farther and no container', { door: 3.0, crate: 1.0 }, 'supply-crate');
bandCase('door alone wins', { door: 2.0 }, 'door');
bandCase('container alone wins', { container: 2.0 }, 'container');
bandCase('crate alone wins', { crate: 2.0 }, 'supply-crate');
clearInteracts();
registerInteract(bandEntry('container', 40, 1.0));
registerInteract(mkEntry('vehicle', 70, { find: () => ({ id: 'vehicle', dist: 1 }) }));
check('band: a pre-band entry still wins over the band', resolveInteract(bandCtx).entry.id === 'container', resolveInteract(bandCtx)?.entry.id);
clearInteracts();
registerInteract(mkEntry('trader', 0, { find: () => ({ id: 'trader', dist: 1 }) }));
registerInteract(bandEntry('door', 50, 1.0));
registerInteract(bandEntry('container', 40, 2.0));
check('band: an entry before the band beats the whole band', resolveInteract(bandCtx).entry.id === 'trader', resolveInteract(bandCtx)?.entry.id);
clearInteracts();
registerInteract(bandEntry('door', 50, 1.0));
registerInteract(bandEntry('container', 40, 2.0));
registerInteract(mkEntry('vehicle', 70, { find: () => ({ id: 'vehicle', dist: 1 }) }));
check('band: the band winner beats entries after the band', resolveInteract(bandCtx).entry.id === 'door', resolveInteract(bandCtx)?.entry.id);

// --- 4) prompt: same resolve as the handler ----------------------------------
clearInteracts();
registerInteract(mkEntry('trader', 0, { prompt: () => '💰 [E] Trade' }));
registerInteract(mkEntry('npc', 10, { prompt: () => '🤝 [E] Talk' }));
check('prompt: winner prompt text is returned', interactPrompt(mkCtx()) === '💰 [E] Trade', interactPrompt(mkCtx()));
clearInteracts();
registerInteract(mkEntry('fish', 100, { prompt: () => null }));
check('prompt: null prompt means no prompt shown', interactPrompt(mkCtx()) === '', JSON.stringify(interactPrompt(mkCtx())));
// Fishing override: progress prompt wins over every other entry.
clearInteracts();
registerInteract(mkEntry('trader', 0, { prompt: () => '💰 [E] Trade' }));
const fishCtx = mkCtx({ fishing: { startedAt: 90000, waitMs: 20000 }, nowMs: 100000 });
check('prompt: fishing progress overrides all entries (50%)', interactPrompt(fishCtx) === '🎣 Đang câu... 50% — đứng yên!', interactPrompt(fishCtx));
const fishLate = mkCtx({ fishing: { startedAt: 0, waitMs: 1000 }, nowMs: 999999 });
check('prompt: fishing progress clamps at 99%', interactPrompt(fishLate) === '🎣 Đang câu... 99% — đứng yên!', interactPrompt(fishLate));
check('resolve: handler still follows slot order while fishing (reel at 60, not prompt override)',
  (() => {
    clearInteracts();
    registerInteract(mkEntry('trader', 0, { find: () => ({ id: 'trader', dist: 1 }) }));
    registerInteract(mkEntry('fishing-reel', 60, { find: (c) => (c.fishing ? { id: 'fishing-reel', dist: 0 } : null) }));
    return resolveInteract(fishCtx).entry.id === 'trader';
  })(), 'reel beat trader');

// --- 5) static wiring on main3d.ts --------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
check('wire: main3d imports the registry (resolve/prompt; S6c2: no inline registerInteract left — all entries register from their own modules)',
  main3d.includes("from './interact3d'") && !main3d.includes('registerInteract(') && main3d.includes('resolveInteract') && main3d.includes('interactPrompt'), '');
const tryE = (() => {
  const a = main3d.indexOf('function tryInteractE(): void {');
  const b = main3d.indexOf('let activeVehicle', a);
  return a >= 0 && b > a ? main3d.slice(a, b) : '';
})();
check('wire: tryInteractE resolves once and acts (no private chain)',
  tryE.includes('resolveInteract(ctx)') && tryE.includes('r.entry.act(r.target, ctx)'), tryE.slice(0, 200));
check('wire: tryInteractE has no leftover per-step if/return blocks',
  !/if \(try\w+Interact\(\)\) return;/.test(tryE) && !tryE.includes('tryFish();') && !tryE.includes('const nearFire'), 'leftover block');
check('wire: animate prompt goes through interactPrompt (one resolve)',
  main3d.includes("const promptText = anyModalOpen() ? '' : interactPrompt(buildInteractCtx());"), '');
check('wire: no farmPromptText function left (prompts live in entries)',
  !main3d.includes('function farmPromptText'), 'farmPromptText still defined');
check('wire: old prompt chain is gone (no nearTrader/nearF computation)',
  !main3d.includes('const nearTrader = (traderAnchor') && !main3d.includes('const nearF = (!nearNpc'), 'old chain still present');
check('wire: registerAllInteracts registers entries from feature modules only (0 inline — all live in feature modules)',
  (main3d.match(/registerInteract\(\{/g) || []).length === 0 &&
  main3d.includes('registerTrapInteracts();') &&
  main3d.includes('registerContainerInteracts();') &&
  main3d.includes('registerDoorInteracts();') &&
  main3d.includes('registerWindowInteracts();') &&
  main3d.includes('registerStairInteracts();') &&
  main3d.includes('registerNpcInteracts();') &&
  main3d.includes('registerDogInteracts();') &&
  main3d.includes('registerCatInteracts();') &&
  main3d.includes('registerVehicleInteracts();') &&
  main3d.includes('registerTrunkInteracts();') &&
  main3d.includes('registerTrashInteracts();') &&
  main3d.includes('registerStallInteracts();') &&
  main3d.includes('registerInteriorPropInteracts();') &&
  main3d.includes('registerTraderInteracts();') &&
  main3d.includes('registerQuestInteracts();') &&
  main3d.includes('registerEscapeInteracts();') &&
  main3d.includes('registerBunkerInteracts();') &&
  main3d.includes('registerPoliceRadioInteracts();') &&
  main3d.includes('registerPortalInteracts();') &&
  main3d.includes('registerGeneratorInteracts();') &&
  main3d.includes('registerSupplyCrateInteracts();') &&
  main3d.includes('registerFishingInteracts();') &&
  main3d.includes('registerButcherInteracts();') &&
  main3d.includes('registerCampfireInteracts();') &&
  main3d.includes('registerFarmInteracts();') &&
  main3d.includes('registerForageInteracts();') &&
  main3d.includes('registerCorpseInteracts();') &&
  main3d.includes('registerAlarmInteracts();') &&
  readFileSync('src/renderer3d/forage3d.ts', 'utf8').includes("id: 'trap', priority: 80") &&
  readFileSync('src/renderer3d/loot3d.ts', 'utf8').includes("id: 'container', priority: 40") &&
  readFileSync('src/renderer3d/build3d.ts', 'utf8').includes("id: 'door', priority: 50") &&
  readFileSync('src/renderer3d/build3d.ts', 'utf8').includes("id: 'window-unboard', priority: 55") &&
  readFileSync('src/renderer3d/multifloor3d.ts', 'utf8').includes("id: 'stairs', priority: 58") &&
  readFileSync('src/renderer3d/barter3d.ts', 'utf8').includes("id: 'npc', priority: 10") &&
  readFileSync('src/renderer3d/dog3d.ts', 'utf8').includes("id: 'dog-fetch', priority: 14") &&
  readFileSync('src/renderer3d/dog3d.ts', 'utf8').includes("id: 'dog', priority: 15") &&
  readFileSync('src/renderer3d/cat3d.ts', 'utf8').includes("id: 'cat', priority: 16") &&
  readFileSync('src/renderer3d/vehicles3d.ts', 'utf8').includes("id: 'vehicle', priority: 70") &&
  readFileSync('src/renderer3d/trunkloot3d.ts', 'utf8').includes("id: 'trunkloot', priority: TRUNKLOOT_PRIORITY") &&
  readFileSync('src/renderer3d/trunkloot3d.ts', 'utf8').includes('export const TRUNKLOOT_PRIORITY = 71') &&
  readFileSync('src/renderer3d/trashloot3d.ts', 'utf8').includes("id: 'trashloot', priority: TRASHLOOT_PRIORITY") &&
  readFileSync('src/renderer3d/trashloot3d.ts', 'utf8').includes('export const TRASHLOOT_PRIORITY = 72') &&
  readFileSync('src/renderer3d/stallloot3d.ts', 'utf8').includes("id: 'stallloot', priority: STALLLOOT_PRIORITY") &&
  readFileSync('src/renderer3d/stallloot3d.ts', 'utf8').includes('export const STALLLOOT_PRIORITY = 73') &&
  readFileSync('src/renderer3d/trader3d.ts', 'utf8').includes("id: 'trader', priority: 0") &&
  readFileSync('src/renderer3d/radioquest3d.ts', 'utf8').includes("id: 'radioquest', priority: 5") &&
  readFileSync('src/renderer3d/escape3d.ts', 'utf8').includes("id: 'escape', priority: 6") &&
  readFileSync('src/renderer3d/world3d.ts', 'utf8').includes("id: 'bunker', priority: 20") &&
  readFileSync('src/renderer3d/radio3d.ts', 'utf8').includes("id: 'police-radio', priority: 25") &&
  readFileSync('src/renderer3d/weather3d.ts', 'utf8').includes("id: 'portal', priority: 30") &&
  readFileSync('src/renderer3d/generator3d.ts', 'utf8').includes("id: 'generator', priority: 35") &&
  readFileSync('src/renderer3d/supplydrop3d.ts', 'utf8').includes("id: 'supply-crate', priority: 45") &&
  readFileSync('src/renderer3d/farming3d.ts', 'utf8').includes("id: 'fishing-reel', priority: 60") &&
  readFileSync('src/renderer3d/animals3d.ts', 'utf8').includes("id: 'butcher', priority: 88") &&
  readFileSync('src/renderer3d/cooking3d.ts', 'utf8').includes("id: 'campfire', priority: 89") &&
  readFileSync('src/renderer3d/farming3d.ts', 'utf8').includes("id: 'farm', priority: 90") &&
  readFileSync('src/renderer3d/forage3d.ts', 'utf8').includes("id: 'forage', priority: 95") &&
  readFileSync('src/renderer3d/pillar2_3d.ts', 'utf8').includes("id: 'corpse', priority: 96") &&
  readFileSync('src/renderer3d/pillar2_3d.ts', 'utf8').includes("id: 'alarm', priority: 97") &&
  readFileSync('src/renderer3d/farming3d.ts', 'utf8').includes("id: 'fishing-cast', priority: 100"),
  (main3d.match(/registerInteract\(\{/g) || []).length);
check('wire: registry is built once at boot',
  main3d.includes('registerAllInteracts();') && main3d.indexOf('registerAllInteracts();') > main3d.indexOf('function registerAllInteracts'), '');

console.log(fail === 0 ? `ALL OK (${total} checks)` : `${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
