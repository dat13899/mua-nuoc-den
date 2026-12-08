// loop8-lootmodal check (node, no browser): the 3D loot modal
// MUST show its items and "Lấy tất cả" MUST take them.
//
// The P0 bug: openLootModal() in src/renderer3d/main3d.ts used to
// run `activeLootTarget = {...}` BEFORE `closeAllModals()` — and
// closeAllModals() nulls activeLootTarget (correct behaviour when
// really closing a modal). So the target was wiped the instant it
// was set, renderLootModal() early-returned on `if
// (!activeLootTarget) return`, the modal only ever showed its
// static empty HTML from index.html (#loot-list empty), and the
// "Lấy tất cả" handler early-returned too (took=0, no
// lootedContainers stamp, no crate.opened for supply drops). Loot
// 3D never worked once, since the 3D launch commit 3ac8323 — the
// roll tables (rollContainerLoot, safety net) were always fine,
// only the render/take path was broken. That is also why the
// loop5 eye-check saw "5/5 tủ mở ra trống" and why autotest
// lootrespawn + supplydrop FAILed live.
//
// What it pins (static wiring asserts on main3d.ts — main3d
// touches document/THREE/WebGL at top level, so the DOM wiring
// itself is asserted statically; the eye-check / autotest after
// deploy covers the real behaviour):
// - inside openLootModal, the closeAllModals() call comes BEFORE
//   the activeLootTarget assignment (so the target survives).
// - closeAllModals() still nulls activeLootTarget (that nulling is
//   intended when really closing — do NOT "fix" it by removing it).
// - renderLootModal() still guards on `if (!activeLootTarget)`.
// - there is exactly ONE `activeLootTarget = {` assignment in
//   main3d.ts, so no other set-target-then-close pattern exists.
// Fail-on-old: FAILS on master f6395bd (assignment before close).
// Run: node scripts/check_lootmodal3d.mjs
//   (optional: node scripts/check_lootmodal3d.mjs --file <path>
//    to check another copy of main3d.ts, e.g. the pre-fix file
//    for the fail-on-old run)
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

const fileArg = process.argv.indexOf('--file');
const srcPath = fileArg >= 0 ? process.argv[fileArg + 1] : 'src/renderer3d/main3d.ts';
const src = readFileSync(srcPath, 'utf8');
const lines = src.split('\n');

// --- locate openLootModal body (from its signature to the next top-level function) ---
const sigIdx = lines.findIndex((l) => l.startsWith('function openLootModal('));
check('openLootModal exists', sigIdx >= 0, `sigIdx=${sigIdx}`);
const bodyEnd = lines.findIndex((l, i) => i > sigIdx && l.startsWith('function renderLootModal('));
check('renderLootModal follows openLootModal', bodyEnd > sigIdx, `bodyEnd=${bodyEnd}`);
const body = lines.slice(sigIdx, bodyEnd);

const closeIdx = body.findIndex((l) => l.includes('closeAllModals()'));
const assignIdx = body.findIndex((l) => l.includes('activeLootTarget = {'));
check('openLootModal calls closeAllModals()', closeIdx >= 0, `closeIdx=${closeIdx}`);
check('openLootModal assigns activeLootTarget', assignIdx >= 0, `assignIdx=${assignIdx}`);
// THE pin: close must run BEFORE the assignment, or the target is wiped.
check(
  'closeAllModals() runs BEFORE activeLootTarget assignment in openLootModal',
  closeIdx >= 0 && assignIdx >= 0 && closeIdx < assignIdx,
  `close line ${closeIdx}, assign line ${assignIdx} (relative to openLootModal)`,
);
check(
  'modal is shown and rendered after the assignment',
  assignIdx >= 0
    && body.findIndex((l, i) => i > assignIdx && l.includes("modalLoot.style.display = 'flex'")) > assignIdx
    && body.findIndex((l, i) => i > assignIdx && l.includes('renderLootModal()')) > assignIdx,
  'show/render after assign not found',
);

// --- closeAllModals still nulls the target (intended on real close) ---
const closeFnIdx = lines.findIndex((l) => l.startsWith('function closeAllModals('));
const closeFnBody = lines.slice(closeFnIdx, closeFnIdx + 6).join('\n');
check(
  'closeAllModals() still nulls activeLootTarget (intended on real close)',
  closeFnBody.includes('activeLootTarget = null'),
  closeFnBody,
);

// --- renderLootModal still guards on a null target ---
const renderIdx = lines.findIndex((l) => l.startsWith('function renderLootModal('));
const renderHead = lines.slice(renderIdx, renderIdx + 3).join('\n');
check(
  'renderLootModal() still early-returns when activeLootTarget is null',
  renderHead.includes('if (!activeLootTarget) return'),
  renderHead,
);

// --- exactly one target assignment in the whole file: no other set-then-close pattern ---
const assigns = lines.filter((l) => l.includes('activeLootTarget = {'));
check('exactly one activeLootTarget = { assignment in main3d.ts', assigns.length === 1, `found ${assigns.length}`);

console.log(`\n${total - fail}/${total} lootmodal3d checks passed`);
if (fail > 0) {
  console.log('FAIL: check_lootmodal3d.mjs');
  process.exit(1);
}
console.log('PASS: check_lootmodal3d.mjs');
