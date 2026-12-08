// 3D interact-prompt freeze check (node, no browser): the prompt
// (#interact-prompt) is only refreshed inside animate()'s playing
// gate (if currentMap && !state.dead && !gameWon && !anyModalOpen()),
// so dying next to an open door froze "🚪 [E] Đóng cửa · [B] Đóng ván" onto
// the game-over screen and the main menu — the gate never runs again
// once state.dead is true, and neither menu path cleared it.
// The fix adds hideInteractPrompt() and calls it on game over, on
// both ways back to the menu, and in an else branch after the gate.
// Static source asserts (main3d.ts is not a pure module — it touches
// document/THREE/WebGL at top level — so a runtime check needs a
// browser; the eye-check after deploy covers the real behaviour).
// Fail-on-old: FAILS on master f691312 (no hideInteractPrompt).
// Run: node scripts/check_prompt3d.mjs
import { readFileSync } from 'node:fs';

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');

let fail = 0;
const check = (name, cond, got = '') => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const count = (src, sub) => src.split(sub).length - 1;
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

// --- the helper exists, exactly once ---
check('prompt: hideInteractPrompt() helper is defined', /function hideInteractPrompt\(\): void \{ promptEl\.style\.display = 'none'; \}/.test(main3d), 'helper missing');

// --- game over clears the prompt ---
const gameOver = sliceBetween(main3d, 'function triggerGameOver', 'function syncHud');
check('prompt: triggerGameOver hides the prompt', gameOver.includes('hideInteractPrompt()'), 'no hide call in triggerGameOver');

// --- both ways back to the menu clear the prompt ---
const pauseMenu = sliceBetween(main3d, "getElementById('pause-menu')", "getElementById('btn-respawn')");
check('prompt: pause-menu handler hides the prompt', pauseMenu.includes('hideInteractPrompt()'), 'no hide call in pause-menu');
const respawn = sliceBetween(main3d, "getElementById('btn-respawn')", "btn-loot-all");
check('prompt: respawn handler hides the prompt', respawn.includes('hideInteractPrompt()'), 'no hide call in btn-respawn');

// --- the animate gate has an else branch that hides the prompt ---
// The gate's own close is the first 2-space "} else {" after it; the
// else body hides the prompt (with a comment explaining why).
// loop9-escape: the gate also blocks after winning (!gameWon — Esc
// closes the win modal via closeAllModals, so anyModalOpen alone
// cannot stop the game resuming after a win).
const gateIdx = main3d.indexOf('if (currentMap && !state.dead && !gameWon && !anyModalOpen())');
check('prompt: animate() gate blocks after winning (!gameWon)', gateIdx >= 0, 'gate must include !gameWon so Esc cannot resume play after the win screen');
const elseIdx = gateIdx >= 0 ? main3d.indexOf('\n  } else {', gateIdx) : -1;
const elseBody = elseIdx >= 0 ? main3d.slice(elseIdx, elseIdx + 600) : '';
check(
  'prompt: animate() gate has an else branch hiding the prompt',
  elseIdx >= 0 && elseBody.includes('hideInteractPrompt();'),
  elseIdx < 0 ? 'no else branch after the gate' : 'else branch does not hide the prompt',
);

// --- hygiene: the prompt is only ever SHOWN in one place, and every
// exit from gameplay hides it ---
check('prompt: shown in exactly one place (the gate)', count(main3d, "promptEl.style.display = promptText ? 'block' : 'none';") === 1, count(main3d, "promptEl.style.display = promptText ? 'block' : 'none';"));
check(
  'prompt: hidden on every exit from gameplay (game over + 2 menu paths + gate else)',
  count(main3d, 'hideInteractPrompt();') >= 4,
  count(main3d, 'hideInteractPrompt();'),
);

console.log(fail === 0 ? 'ALL OK' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
