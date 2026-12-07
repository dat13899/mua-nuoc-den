import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// FLOAT PROMPT self-check (node, no browser): floating interaction
// prompts anchored to the world object (replacing the fixed
// "Tương tác" circle + 2-3 fixed pills), right-click menu door
// actions (barricade / unweld / weld / unbarricade) + menu dedupe.
// Fail-on-old: on master 73836f6 this FAILS (no floatprompt module,
// fixed interact circle + interact2/3 pills still exist, menu only
// shows the door's own "Mở cửa" entry).
// Run: node scripts/check_floatprompt.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'floatprompt-bundle.mjs');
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
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const floatSrc = readFileSync('src/floatprompt.ts', 'utf8');

// Fail-on-old: the pure helpers this feature adds do not exist on old code.
if (!M.floatPromptSlots || !M.floatPromptText || !M.doorMenuActions || !M.promptHitRect ||
    !M.placeFloatPrompt || !M.floatPromptHasLabel || !M.nearestPointOnPolys) {
  console.log('FAIL  float-prompt pure helpers missing (old code has no floatprompt module)');
  console.log(`\n1 FLOAT-PROMPT CHECKS FAILED (of 1)`);
  process.exit(1);
}
const { floatPromptSlots, floatPromptText, clampPromptPos, promptHitRect,
  pointInPromptRect, doorMenuActions, DOOR_MENU_ACTION_LABEL,
  FLOAT_PROMPT_MAX, FLOAT_PROMPT_MIN_TOUCH_PX, placeFloatPrompt,
  floatPromptHasLabel, FLOAT_PROMPT_NO_LABEL_KINDS, nearestPointOnPolys,
  // fix-floatprompt2 §10: pill Tập/Ngủ (cảm ứng)
  contextButtons, TOUCH_ACTION_LABEL, TOUCH_ACTION_HELD, TOUCH_ACTION_KEY,
  canExercise, EXERCISE, canSleep, SLEEP } = M;

// --- 1. Slot selection (pure) ---------------------------------------------
const t1 = [{ kind: 'door', label: 'Mở cửa', dist: 1.2 }];
const t3 = [
  { kind: 'door', label: 'Mở cửa', dist: 1.2 },
  { kind: 'container', label: 'Lục tủ lạnh', dist: 2.1 },
  { kind: 'ground', label: 'Nhặt Bánh mì', dist: 2.8 },
];
const t5 = [...t3, { kind: 'corpse', label: 'Lục xác', dist: 3.0 }, { kind: 'car', label: 'Xe con', dist: 3.5 }];
check('slots: PC shows only the nearest (1 prompt, right-click menu lists the rest)',
  eq(floatPromptSlots(t3, false).map((s) => s.kind), ['door']) &&
  floatPromptSlots(t3, false)[0].primary === true,
  JSON.stringify(floatPromptSlots(t3, false)));
check('slots: touch shows up to 3 prompts (nearest primary, rest secondary)',
  eq(floatPromptSlots(t3, true).map((s) => s.kind), ['door', 'container', 'ground']) &&
  floatPromptSlots(t3, true)[0].primary === true &&
  floatPromptSlots(t3, true)[1].primary === false &&
  floatPromptSlots(t3, true)[2].primary === false,
  JSON.stringify(floatPromptSlots(t3, true)));
check('slots: touch caps at 3 even with 5 nearby interactions',
  floatPromptSlots(t5, true).length === FLOAT_PROMPT_MAX,
  String(floatPromptSlots(t5, true).length));
check('slots: nothing nearby -> no prompts',
  eq(floatPromptSlots([], true), []) && eq(floatPromptSlots([], false), []),
  JSON.stringify(floatPromptSlots([], true)));
check('slots: single target -> 1 primary slot on both PC and touch',
  floatPromptSlots(t1, true).length === 1 && floatPromptSlots(t1, false).length === 1 &&
  floatPromptSlots(t1, true)[0].primary === true,
  JSON.stringify(floatPromptSlots(t1, true)));

// --- 2. Prompt text (pure) --------------------------------------------------
check('prompt text: PC shows the short verb + [E] hint',
  floatPromptText('door', 'Mở cửa', true) === 'Mở cửa [E]' &&
  floatPromptText('corpse', 'Lục xác', true) === 'Lục xác [E]' &&
  floatPromptText('container', 'Lục tủ lạnh', true) === 'Lục đồ [E]',
  `${floatPromptText('door', 'Mở cửa', true)} / ${floatPromptText('corpse', 'Lục xác', true)}`);
check('prompt text: touch shows the verb only (no [E] — tap the label)',
  floatPromptText('door', 'Mở cửa', false) === 'Mở cửa' &&
  floatPromptText('butcher', 'Xẻ thịt thỏ', false) === 'Xẻ thịt',
  floatPromptText('door', 'Mở cửa', false));

// --- 3. Clamping + hit rect (pure) ------------------------------------------
check('clamp: label inside the viewport stays where it is',
  eq(clampPromptPos(400, 300, 100, 24, 800, 600), { x: 400, y: 300 }),
  JSON.stringify(clampPromptPos(400, 300, 100, 24, 800, 600)));
check('clamp: label near the right/bottom edge is pulled inside (8px margin)',
  eq(clampPromptPos(790, 595, 100, 24, 800, 600), { x: 742, y: 580 }),
  JSON.stringify(clampPromptPos(790, 595, 100, 24, 800, 600)));
check('clamp: label near the left/top edge is pulled inside (8px margin)',
  eq(clampPromptPos(5, 5, 100, 24, 800, 600), { x: 58, y: 20 }),
  JSON.stringify(clampPromptPos(5, 5, 100, 24, 800, 600)));
check('hit rect: small label expands to the 44px minimum touch target',
  eq(promptHitRect(100, 100, 30, 20), { x: 78, y: 78, w: 44, h: 44 }) &&
  FLOAT_PROMPT_MIN_TOUCH_PX === 44,
  JSON.stringify(promptHitRect(100, 100, 30, 20)));
check('hit rect: big label keeps its own width, height still honours the 44px minimum',
  eq(promptHitRect(100, 100, 120, 30), { x: 40, y: 78, w: 120, h: 44 }),
  JSON.stringify(promptHitRect(100, 100, 120, 30)));
check('hit test: point inside / outside the rect',
  pointInPromptRect(100, 100, { x: 78, y: 78, w: 44, h: 44 }) === true &&
  pointInPromptRect(50, 50, { x: 78, y: 78, w: 44, h: 44 }) === false,
  '');

// --- 4. Door actions in the right-click menu (pure) -------------------------
check('door menu: intact unbarricaded door -> barricade + weld only',
  eq(doorMenuActions({ broken: false, planks: 0, metal: 0, maxPlanks: 4, maxMetal: 2 }),
    ['barricadeDoor', 'weldDoor']),
  JSON.stringify(doorMenuActions({ broken: false, planks: 0, metal: 0, maxPlanks: 4, maxMetal: 2 })));
check('door menu: fully planked door -> no barricade, still weld',
  eq(doorMenuActions({ broken: false, planks: 4, metal: 0, maxPlanks: 4, maxMetal: 2 }),
    ['unbarricadeDoor', 'weldDoor']),
  JSON.stringify(doorMenuActions({ broken: false, planks: 4, metal: 0, maxPlanks: 4, maxMetal: 2 })));
check('door menu: planks + 1 steel plate -> barricade + 2nd plate + unweld (unbarricade hidden under steel)',
  eq(doorMenuActions({ broken: false, planks: 2, metal: 1, maxPlanks: 4, maxMetal: 2 }),
    ['barricadeDoor', 'weldDoor', 'unweldDoor']),
  JSON.stringify(doorMenuActions({ broken: false, planks: 2, metal: 1, maxPlanks: 4, maxMetal: 2 })));
check('door menu: fully plated door -> only unweld',
  eq(doorMenuActions({ broken: false, planks: 4, metal: 2, maxPlanks: 4, maxMetal: 2 }),
    ['unweldDoor']),
  JSON.stringify(doorMenuActions({ broken: false, planks: 4, metal: 2, maxPlanks: 4, maxMetal: 2 })));
check('door menu: broken door -> no actions at all',
  eq(doorMenuActions({ broken: true, planks: 0, metal: 0, maxPlanks: 4, maxMetal: 2 }), []),
  JSON.stringify(doorMenuActions({ broken: true, planks: 0, metal: 0, maxPlanks: 4, maxMetal: 2 })));
check('door menu: every action has a Vietnamese label',
  DOOR_MENU_ACTION_LABEL.barricadeDoor === 'Chắn cửa (đóng ván)' &&
  DOOR_MENU_ACTION_LABEL.unbarricadeDoor === 'Gỡ ván chắn cửa' &&
  DOOR_MENU_ACTION_LABEL.weldDoor === 'Hàn tấm thép lên cửa' &&
  DOOR_MENU_ACTION_LABEL.unweldDoor === 'Gỡ tấm thép khỏi cửa',
  JSON.stringify(DOOR_MENU_ACTION_LABEL));

// --- 5. Wiring in MapScene (source) ------------------------------------------
check('scene: consider dedupes the same target by interactKey (menu "Mở cửa" x2 fix)',
  scene.includes('if (all.some((x) => this.interactKey(x) === this.interactKey(c))) return;'),
  'consider has no dedupe');
check('scene: updateFloatPrompts runs every frame from update()',
  scene.includes('this.updateFloatPrompts();'),
  'updateFloatPrompts never called');
check('scene: floating prompt labels are screen-space (scrollFactor 0, above world, below the menu)',
  scene.includes('.setScrollFactor(0)') && scene.includes('.setDepth(1500)'),
  'prompt texts are not screen-space');
check('scene: prompt tap is checked in pointerdown before drag/attack',
  scene.includes('if (this.tapFloatPrompt(pointer.x, pointer.y)) return;'),
  'tapFloatPrompt not wired into pointerdown');
check('scene: prompt anchor covers door / window / car / corpse / ground / furniture + tree / water edge',
  scene.includes("case 'door':") && scene.includes("case 'window':") &&
  scene.includes("case 'car':") && scene.includes("case 'corpse':") &&
  scene.includes("case 'ground':") && scene.includes("case 'container':") &&
  scene.includes("case 'leaves':") &&
  scene.includes('treesNear(this.player.x, this.player.y, COMPOST.leavesRadiusM)') &&
  scene.includes('nearestPointOnPolys(this.player.x, this.player.y, this.map.water.map((w) => w.poly))'),
  'interactAnchor missing kinds / tree+water anchors');
check('scene: prompt hides when a panel / the context menu is open or while driving/sleeping',
  scene.includes('!this.anyPanelOpen()') && scene.includes('!this.contextMenuOpen') &&
  scene.includes('this.driving === null') && scene.includes('!this.sleeping'),
  'prompt visibility gates missing');
check('scene: prompt does not cover the player / a nearby zombie (placeFloatPrompt, not the old nudge loop)',
  scene.includes('placeFloatPrompt(sx, sy, w, h, W, H, blockers, dy)') &&
  scene.includes('y: osy - 36, w: 36, h: 36') &&
  !scene.includes('cy -= h + 6') && !scene.includes('overlaps(this.player.x, this.player.y)'),
  'old nudge loop still present / placeFloatPrompt not wired');
check('scene: menu appends the door actions + dedupes the final list',
  scene.includes('for (const a of doorMenuActions({') &&
  scene.includes("const seen = new Set<string>();"),
  'door actions not appended in openContextMenuAt');
check('scene: interact() handles the 4 door-action kinds via tryBarricade* with an explicit building',
  scene.includes("t.kind === 'barricadeDoor'") && scene.includes('this.tryBarricade(t.building)') &&
  scene.includes('this.tryBarricadeMetal(t.building)') && scene.includes('this.tryUnbarricade(t.building)'),
  'door-action branches missing in interact()');
check('scene: tryBarricade / tryBarricadeMetal / tryUnbarricade take an explicit building',
  scene.includes('private tryBarricade(bIdx?: number)') &&
  scene.includes('private tryBarricadeMetal(bIdx?: number)') &&
  scene.includes('private tryUnbarricade(bIdx?: number)'),
  'tryBarricade* have no bIdx param');
check('scene: isStillNear validates door actions by door reach (they are not in nearInteracts)',
  scene.includes("if (t.kind === 'barricadeDoor' || t.kind === 'weldDoor'") &&
  scene.includes('distToDoorOpening(this.player.x, this.player.y, this.getDoor(t.building)) < DOOR_REACH'),
  'isStillNear has no door-action branch');

// --- 6. Fixed interact button / pills are gone (source) ----------------------
check('touch: contextButtons no longer pushes interact2/interact3 pills',
  !touchSrc.includes("out.push('interact2')") && !touchSrc.includes("out.push('interact3')"),
  'interact2/3 pills still pushed');
check('touch: the round interact button is driving-only (horn) — no hit or label on foot',
  touchSrc.includes('...(driving') && touchSrc.includes("action: 'horn'") &&
  touchSrc.includes('const showInt = ctx.driving;') &&
  !touchSrc.includes("action: driving ? 'horn' : 'interact'"),
  'interact circle still active on foot');
check('touch: layout keeps the interact slot (horn spot while driving, no layout shift)',
  touchSrc.includes('interact: { ...L.interact'),
  'interact layout slot removed');

// --- 7. Kind không có vật -> không có nhãn nổi (sửa lỗi kiểm mắt 14:16) ----
check('no-label: only exercise + sleepFloor are excluded (both player-anchored, no object)',
  eq([...FLOAT_PROMPT_NO_LABEL_KINDS].sort(), ['exercise', 'sleepFloor']),
  JSON.stringify(FLOAT_PROMPT_NO_LABEL_KINDS));
check('no-label: exercise / sleepFloor have no label, door / forage / fish / leaves / wash keep theirs',
  floatPromptHasLabel('exercise') === false && floatPromptHasLabel('sleepFloor') === false &&
  floatPromptHasLabel('door') === true && floatPromptHasLabel('forage') === true &&
  floatPromptHasLabel('fish') === true && floatPromptHasLabel('leaves') === true &&
  floatPromptHasLabel('wash') === true && floatPromptHasLabel('bed') === true,
  '');
check('no-label: spawn with nothing nearby -> exercise alone makes NO prompt (no "Tập" name tag)',
  eq(floatPromptSlots([{ kind: 'exercise', label: 'Tập thể dục', dist: 999 }], true), []) &&
  eq(floatPromptSlots([{ kind: 'exercise', label: 'Tập thể dục', dist: 999 }], false), []) &&
  eq(floatPromptSlots([{ kind: 'sleepFloor', label: 'Ngủ (sàn nhà)', dist: 998 }], true), []),
  JSON.stringify(floatPromptSlots([{ kind: 'exercise', label: 'Tập thể dục', dist: 999 }], true)));
check('no-label: exercise next to a door -> only the door gets a prompt (primary)',
  eq(floatPromptSlots([
    { kind: 'door', label: 'Mở cửa', dist: 1.2 },
    { kind: 'exercise', label: 'Tập thể dục', dist: 999 },
  ], true).map((s) => s.kind), ['door']),
  '');
check('no-label: sleepFloor filtered out of a 3-target touch list, order of the rest kept',
  eq(floatPromptSlots([
    { kind: 'door', label: 'Mở cửa', dist: 1.2 },
    { kind: 'forage', label: 'Hái lượm (cỏ dại)', dist: 1.6 },
    { kind: 'sleepFloor', label: 'Ngủ (sàn nhà)', dist: 998 },
  ], true).map((s) => s.kind), ['door', 'forage']),
  '');

// --- 8. Prompt placement never covers the player / a zombie (pure) --------
const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const promptRect = (cx, cy, w, h) => ({ x: cx - w / 2, y: cy - h / 2, w, h });
const inBounds = (cx, cy, w, h, vw, vh, m = 8) => {
  const r = promptRect(cx, cy, w, h);
  return r.x >= m && r.y >= m && r.x + r.w <= vw - m && r.y + r.h <= vh - m;
};
// người chơi đứng ở (400, 300): thân cao 36px từ chân lên -> rect y 264..300.
const playerAt400_300 = { x: 382, y: 264, w: 36, h: 36 };
check('place: no blocker -> label sits above the object (dy -46 primary)',
  eq(placeFloatPrompt(400, 300, 80, 24, 800, 600, [], -46), { x: 400, y: 254 }),
  JSON.stringify(placeFloatPrompt(400, 300, 80, 24, 800, 600, [], -46)));
check('place: label overlapping the player head by 2px (the 14:16 "Cửa sổ" case) is pushed up clear',
  (() => {
    const p = placeFloatPrompt(400, 300, 80, 24, 800, 600, [playerAt400_300], -46);
    return !rectsOverlap(promptRect(p.x, p.y, 80, 24), playerAt400_300) &&
      inBounds(p.x, p.y, 80, 24, 800, 600) && p.x === 400 && p.y === 224;
  })(),
  JSON.stringify(placeFloatPrompt(400, 300, 80, 24, 800, 600, [playerAt400_300], -46)));
check('place: tall blocker (all up-steps still overlap) -> label shifts sideways, still in bounds',
  (() => {
    const tall = { x: 360, y: 40, w: 80, h: 160 };
    const p = placeFloatPrompt(400, 200, 80, 24, 800, 600, [tall], -46);
    return !rectsOverlap(promptRect(p.x, p.y, 80, 24), tall) &&
      inBounds(p.x, p.y, 80, 24, 800, 600) && p.x === 312 && p.y === 154;
  })(),
  JSON.stringify(placeFloatPrompt(400, 200, 80, 24, 800, 600, [{ x: 360, y: 40, w: 80, h: 160 }], -46)));
check('place: anchor near the top edge + blocker on top -> label goes below the object',
  (() => {
    const top = { x: 360, y: 0, w: 80, h: 60 };
    const p = placeFloatPrompt(400, 40, 80, 24, 800, 600, [top], -46);
    return !rectsOverlap(promptRect(p.x, p.y, 80, 24), top) &&
      inBounds(p.x, p.y, 80, 24, 800, 600) && p.x === 400 && p.y === 86;
  })(),
  JSON.stringify(placeFloatPrompt(400, 40, 80, 24, 800, 600, [{ x: 360, y: 0, w: 80, h: 60 }], -46)));
check('place: blocker covers the whole viewport -> falls back to the clamped default (still visible)',
  eq(placeFloatPrompt(400, 300, 80, 24, 800, 600, [{ x: 0, y: 0, w: 800, h: 600 }], -46),
    { x: 400, y: 254 }),
  JSON.stringify(placeFloatPrompt(400, 300, 80, 24, 800, 600, [{ x: 0, y: 0, w: 800, h: 600 }], -46)));
check('place: 3 labels near the same player (door + window + container) — none covers the player',
  (() => {
    const anchors = [[400, 300], [430, 310], [370, 295]];
    return anchors.every(([ax, ay]) => {
      const p = placeFloatPrompt(ax, ay, 80, 24, 800, 600, [playerAt400_300], -46);
      return !rectsOverlap(promptRect(p.x, p.y, 80, 24), playerAt400_300) &&
        inBounds(p.x, p.y, 80, 24, 800, 600);
    });
  })(),
  '');
check('place: zombie blocker also avoided (zombie at the same spot as the player)',
  (() => {
    const zb = { x: 420, y: 270, w: 36, h: 36 };
    const p = placeFloatPrompt(430, 300, 80, 24, 800, 600, [playerAt400_300, zb], -46);
    return !rectsOverlap(promptRect(p.x, p.y, 80, 24), playerAt400_300) &&
      !rectsOverlap(promptRect(p.x, p.y, 80, 24), zb) &&
      inBounds(p.x, p.y, 80, 24, 800, 600);
  })(),
  '');

// --- 9. Nearest water point + right-click menu audit locks ------------------
check('water point: closest point on a segment (perpendicular drop)',
  eq(nearestPointOnPolys(5, 3, [[[0, 0], [10, 0]]]), { x: 5, y: 0 }),
  JSON.stringify(nearestPointOnPolys(5, 3, [[[0, 0], [10, 0]]])));
check('water point: beyond a segment end -> the end vertex',
  eq(nearestPointOnPolys(15, 0, [[[0, 0], [10, 0]]]), { x: 10, y: 0 }),
  JSON.stringify(nearestPointOnPolys(15, 0, [[[0, 0], [10, 0]]])));
check('water point: nearest of two water bodies wins',
  eq(nearestPointOnPolys(25, 25, [[[0, 0], [10, 0]], [[20, 20], [30, 20]]]), { x: 25, y: 20 }),
  JSON.stringify(nearestPointOnPolys(25, 25, [[[0, 0], [10, 0]], [[20, 20], [30, 20]]])));
check('water point: no water at all -> null (caller falls back to the player)',
  nearestPointOnPolys(5, 5, []) === null && nearestPointOnPolys(5, 5, [[]]) === null,
  String(nearestPointOnPolys(5, 5, [])));
const updateInteractSrc = scene.slice(
  scene.indexOf('private updateInteract(): void {'),
  scene.indexOf('private interactAnchor'),
);
check('menu audit: door actions never enter nearInteracts (only the menu appends them)',
  !updateInteractSrc.includes('barricadeDoor') && !updateInteractSrc.includes('weldDoor') &&
  !updateInteractSrc.includes('unbarricadeDoor') && !updateInteractSrc.includes('unweldDoor'),
  'updateInteract considers a door-action kind');
check('menu audit: menu broken condition is the same field as isDoorBroken (doorHp <= 0)',
  scene.includes('broken: s.doorHp <= 0') &&
  scene.includes('return this.barricadeOf(bIdx).doorHp <= 0;'),
  'broken conditions differ');
check('menu audit: interact() routes all 4 door-action kinds (unweld goes through tryUnbarricade, steel-first)',
  scene.includes("t.kind === 'barricadeDoor' || t.kind === 'weldDoor' || t.kind === 'unbarricadeDoor' || t.kind === 'unweldDoor'") &&
  scene.includes('this.tryUnbarricade(t.building)'),
  'door-action routing incomplete');
check('menu audit: toggleDoor refuses a planked / plated door with a notice (menu "Mở cửa" cannot bypass it)',
  scene.includes('Cửa đã chắn thép — gỡ tấm thép') && scene.includes('Cửa đã chắn ván — gỡ ván'),
  'toggleDoor does not refuse barricaded doors');

// --- 10. Pill Tập / Ngủ trên cảm ứng (khôi phục sau khi bỏ nhãn nổi) ---
// Sau fix-floatprompt2 §7, exercise/sleepFloor không còn nhãn nổi (không
// có vật để neo) và cũng không còn đường bấm nào trên cảm ứng (không có
// pill Ngủ/Tập nào tồn tại; E / menu chuột phải / phím 3 chỉ có trên PC).
// 2 pill ngữ cảnh này là đường bấm DUY NHẤT còn lại — gate đúng bằng
// gate của tryExercise / trySleep, ẩn khi panel mở / lái xe / đang bận.
check('pill: labels are short Vietnamese (Tập / Ngủ), edge-press (not held)',
  TOUCH_ACTION_LABEL.exercise === 'Tập' && TOUCH_ACTION_LABEL.sleepFloor === 'Ngủ' &&
  TOUCH_ACTION_HELD.exercise === false && TOUCH_ACTION_HELD.sleepFloor === false,
  `${TOUCH_ACTION_LABEL.exercise} / ${TOUCH_ACTION_LABEL.sleepFloor}`);
check('pill: no PC key for Tập/Ngủ (handled via onAction like repair) — key map stays 32',
  !('exercise' in TOUCH_ACTION_KEY) && !('sleepFloor' in TOUCH_ACTION_KEY) &&
  Object.keys(TOUCH_ACTION_KEY).length === 32,
  String(Object.keys(TOUCH_ACTION_KEY).length));
const pillCtx = {
  driving: false, paused: false, gameOver: false, sleeping: false,
  portrait: false, panelOpen: false, placing: false, sneaking: false,
  interactKind: null, interactLabel: null, doorPlanks: null, doorMetal: null,
  canDigPlot: false, canDigWorms: false, canDismantle: false,
  nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false,
  canExercise: false, canSleepFloor: false, timed: false,
};
check('pill: Tập shows when the exercise gate passes, hidden when it fails',
  eq(contextButtons({ ...pillCtx, canExercise: true }), ['exercise']) &&
  eq(contextButtons({ ...pillCtx, canExercise: false }), []),
  JSON.stringify(contextButtons({ ...pillCtx, canExercise: true })));
check('pill: Ngủ shows when tired + no bed nearby, hidden otherwise',
  eq(contextButtons({ ...pillCtx, canSleepFloor: true }), ['sleepFloor']) &&
  eq(contextButtons({ ...pillCtx, canSleepFloor: false }), []),
  JSON.stringify(contextButtons({ ...pillCtx, canSleepFloor: true })));
check('pill: both show together, after the door group (before car/ground pills)',
  eq(contextButtons({ ...pillCtx, doorPlanks: 0, canExercise: true, canSleepFloor: true }),
    ['barricade', 'exercise', 'sleepFloor']),
  JSON.stringify(contextButtons({ ...pillCtx, doorPlanks: 0, canExercise: true, canSleepFloor: true })));
check('pill: Tập/Ngủ hidden while a timed action runs — other pills stay',
  eq(contextButtons({ ...pillCtx, doorPlanks: 0, canExercise: true, canSleepFloor: true, timed: true }),
    ['barricade']),
  JSON.stringify(contextButtons({ ...pillCtx, doorPlanks: 0, canExercise: true, canSleepFloor: true, timed: true })));
check('pill: Tập/Ngủ hidden when a panel is open / driving / paused / dead / sleeping',
  eq(contextButtons({ ...pillCtx, panelOpen: true, canExercise: true, canSleepFloor: true }), []) &&
  eq(contextButtons({ ...pillCtx, driving: true, canExercise: true, canSleepFloor: true }), []) &&
  eq(contextButtons({ ...pillCtx, paused: true, canExercise: true, canSleepFloor: true }), []) &&
  eq(contextButtons({ ...pillCtx, gameOver: true, canExercise: true, canSleepFloor: true }), []) &&
  eq(contextButtons({ ...pillCtx, sleeping: true, canExercise: true, canSleepFloor: true }), []),
  '');
check('pill: exercise gate blocks a chase within 20m (zombie đuổi) and exhaustion (mệt < 20)',
  EXERCISE.minFatigueToStart === 20 &&
  canExercise({ fatigue: 50, driving: false, inWater: false, severelyWounded: false, chased: true }).ok === false &&
  canExercise({ fatigue: 19, driving: false, inWater: false, severelyWounded: false, chased: false }).ok === false &&
  canExercise({ fatigue: 20, driving: false, inWater: false, severelyWounded: false, chased: false }).ok === true,
  '');
check('pill: sleep threshold is fatigue ≤ 50 (canSleep / SLEEP.tiredThreshold)',
  SLEEP.tiredThreshold === 50 && canSleep(50) === true && canSleep(51) === false,
  String(SLEEP.tiredThreshold));
const touchCtxSrc = scene.slice(
  scene.indexOf('private getTouchContext()'),
  scene.indexOf('private handleTouchAction'),
);
check('scene: getTouchContext computes canExercise / canSleepFloor / timed',
  touchCtxSrc.includes('canExercise: this.exerciseGate().ok') &&
  touchCtxSrc.includes('canSleepFloor:') &&
  touchCtxSrc.includes('canSleep(this.fatigue)') &&
  touchCtxSrc.includes('!this.nearBedFurniture()') &&
  touchCtxSrc.includes('timed: this.timed !== null'),
  'getTouchContext wiring missing');
const gateSrc = scene.slice(
  scene.indexOf('private exerciseGate()'),
  scene.indexOf('private tryExercise()'),
);
check('scene: exerciseGate passes the same five facts to canExercise (chase 20m / driving+bike / water / severelyWounded / fatigue)',
  gateSrc.includes('canExercise({') && gateSrc.includes("z.state !== 'chase'") &&
  gateSrc.includes('<= 20') && gateSrc.includes('this.driving !== null || this.ridingBike !== null') &&
  gateSrc.includes('pointInPoly(this.player.x, this.player.y, w.poly)') &&
  gateSrc.includes('isBleeding(this.medical)') && gateSrc.includes('fatigue: this.fatigue'),
  'exerciseGate inputs differ from tryExercise');
check('scene: pill presses go through handleTouchAction to tryExercise / trySleep (not a PC key)',
  scene.includes("action === 'exercise'") && scene.includes("action === 'sleepFloor'") &&
  scene.includes('this.tryExercise()') && scene.includes('this.trySleep()'),
  'handleTouchAction routing missing');
check('scene: sleep pill hides near a bed — nearBedFurniture is the same 2m reach as the bed interact',
  scene.includes("if (f.kind === 'bed' && d < 2)") &&
  scene.includes('Math.hypot(f.x - this.player.x, f.y - this.player.y) < 2'),
  'bed reach mismatch');

console.log(fail === 0 ? `\nALL ${total} FLOAT-PROMPT CHECKS PASSED` : `\n${fail} FLOAT-PROMPT CHECKS FAILED (of ${total})`);
process.exit(fail === 0 ? 0 : 1);
