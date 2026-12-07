import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// fix-interact-loot (A4 + A5 + B6) self-check (node, no browser):
// right-click context menu listing ALL nearby interactions, R reload-only
// (car repair moves to the menu / 'Sửa xe' pill), touch shows 2-3
// nearest interactions as pills, "Lấy tất cả" loot-all respecting
// carry capacity, Shift-click quick transfer. Fail-on-old: on master
// 63694bf (no menu, R repairs near a car, no loot-all) this FAILS.
// Run: node scripts/check_interactloot.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'interactloot-bundle.mjs');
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
const controlsSrc = readFileSync('src/controls.ts', 'utf8');

// Fail-on-old: the pure helpers this feature adds do not exist on old code.
if (!M.contextMenuLabel || !M.contextButtons || !M.shortInteractLabel) {
  console.log('FAIL  interact-loot pure helpers missing (old code has no contextMenuLabel / contextButtons interact options)');
  console.log(`\n1 INTERACT-LOOT CHECKS FAILED (of 1)`);
  process.exit(1);
}
const { contextButtons, shortInteractLabel, contextMenuLabel, Inventory, makeItem, itemDef,
  TOUCH_ACTION_KEY, TOUCH_ACTION_LABEL, TouchOverlay, VirtualInput, touchLayout } = M;

// --- 1. Menu label cleaning (pure) -----------------------------------------
check('menu label: car label drops the other-key hints, keeps the verb',
  contextMenuLabel('Xe khóa (Xe con) — [E] đập kính · [M] câu dây · [T] cốp · [F] hút xăng') === 'Xe khóa (Xe con) — đập kính',
  contextMenuLabel('Xe khóa (Xe con) — [E] đập kính · [M] câu dây · [T] cốp · [F] hút xăng'));
check('menu label: "E: lấy" suffix becomes a plain verb',
  contextMenuLabel('Thùng ủ phân: có 3 phân compost — E: lấy') === 'Thùng ủ phân: có 3 phân compost — lấy',
  contextMenuLabel('Thùng ủ phân: có 3 phân compost — E: lấy'));
check('menu label: generator / campfire verbs survive',
  contextMenuLabel('Máy phát điện: ĐANG CHẠY (xăng 4.0/10, tình trạng 80%) — E: tắt') === 'Máy phát điện: ĐANG CHẠY (xăng 4.0/10, tình trạng 80%) — tắt' &&
  contextMenuLabel('Lửa trại — E: nấu ăn') === 'Lửa trại — nấu ăn',
  '');
check('menu label: plain labels pass through unchanged',
  contextMenuLabel('Mở cửa') === 'Mở cửa' &&
  contextMenuLabel('Nhặt Bánh mì') === 'Nhặt Bánh mì' &&
  contextMenuLabel('Cửa đã chắn (2 ván — N: gỡ)') === 'Cửa đã chắn (2 ván — N: gỡ)',
  '');
check('menu label: pump label keeps its verb, drops the [E]',
  contextMenuLabel('Trạm xăng (còn 12L) — [E] lấy xăng vào can') === 'Trạm xăng (còn 12L) — lấy xăng vào can',
  contextMenuLabel('Trạm xăng (còn 12L) — [E] lấy xăng vào can'));

// --- 2. Touch: 2-3 nearest interactions as pills ---------------------------
const baseCtx = {
  driving: false, paused: false, gameOver: false, sleeping: false,
  panelOpen: false, placing: false, sneaking: false,
  interactKind: null, interactLabel: null, doorPlanks: null, doorMetal: null,
  canDigPlot: false, canDigWorms: false, canDismantle: false,
  nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false,
};
const opts2 = [
  { kind: 'door', label: 'Mở cửa' },
  { kind: 'container', label: 'Lục tủ lạnh' },
];
const opts3 = [...opts2, { kind: 'ground', label: 'Nhặt Bánh mì' }];
check('touch pills: FLOAT PROMPT — 2 nearby interactions -> NO fixed pill (floating prompt shows #2)',
  eq(contextButtons({ ...baseCtx, interactOptions: opts2 }), []),
  JSON.stringify(contextButtons({ ...baseCtx, interactOptions: opts2 })));
check('touch pills: FLOAT PROMPT — 3 nearby interactions -> NO fixed pill (floating prompts show #2/#3)',
  eq(contextButtons({ ...baseCtx, interactOptions: opts3 }), []),
  JSON.stringify(contextButtons({ ...baseCtx, interactOptions: opts3 })));
check('touch pills: 1 interaction -> no extra pill (circle only)',
  eq(contextButtons({ ...baseCtx, interactOptions: [opts2[0]] }), []),
  JSON.stringify(contextButtons({ ...baseCtx, interactOptions: [opts2[0]] })));
check('touch pills: no interactOptions (old ctx) -> unchanged behaviour',
  eq(contextButtons(baseCtx), []) &&
  eq(contextButtons({ ...baseCtx, nearCar: true }), ['trunk', 'repair', 'siphon']),
  JSON.stringify(contextButtons({ ...baseCtx, nearCar: true })));
check('touch pills: FLOAT PROMPT — near car + 3 interactions -> only car pills (no interact pills)',
  eq(contextButtons({ ...baseCtx, interactOptions: opts3, nearCar: true }),
    ['trunk', 'repair', 'siphon']),
  JSON.stringify(contextButtons({ ...baseCtx, interactOptions: opts3, nearCar: true })));
check('touch pills: hidden while driving / panel open even with options',
  eq(contextButtons({ ...baseCtx, interactOptions: opts3, driving: true }), []) &&
  eq(contextButtons({ ...baseCtx, interactOptions: opts3, panelOpen: true }), []),
  '');
check('touch pills: interact2/3 have no PC key (32 mapped keys: 31 + shove, fix-shove)',
  Object.keys(TOUCH_ACTION_KEY).length === 32 && !('interact2' in TOUCH_ACTION_KEY) &&
  !('interact3' in TOUCH_ACTION_KEY),
  String(Object.keys(TOUCH_ACTION_KEY).length));
check('touch pills: interact2/3 still have a (fallback) label + held=false',
  typeof TOUCH_ACTION_LABEL.interact2 === 'string' && TOUCH_ACTION_LABEL.interact2.length > 0 &&
  typeof TOUCH_ACTION_LABEL.interact3 === 'string' && TOUCH_ACTION_LABEL.interact3.length > 0,
  `${TOUCH_ACTION_LABEL.interact2} / ${TOUCH_ACTION_LABEL.interact3}`);
check('touch pills: short labels for the new kinds (corpse / butcher / window / wash / NPC...)',
  shortInteractLabel('corpse', 'Lục xác') === 'Lục xác' &&
  shortInteractLabel('butcher', 'Xẻ thịt thỏ') === 'Xẻ thịt' &&
  shortInteractLabel('butcherDeer', 'Xẻ thịt hươu') === 'Xẻ thịt' &&
  shortInteractLabel('window', 'Mở cửa sổ') === 'Cửa sổ' &&
  shortInteractLabel('wash', 'Rửa máu (sông/hồ)') === 'Rửa máu' &&
  shortInteractLabel('npc', 'Nói chuyện / Đổi đồ: An') === 'Nói' &&
  shortInteractLabel('campfire', 'Lửa trại — E: nấu ăn') === 'Lửa trại' &&
  shortInteractLabel('repairCar', 'Sửa xe') === 'Sửa xe' &&
  shortInteractLabel('trap', 'Bẫy: có thỏ — E: lấy thịt') === 'Bẫy',
  '');
check('touch pills: old short labels unchanged (regression)',
  shortInteractLabel('door', 'Mở cửa') === 'Mở cửa' &&
  shortInteractLabel('container', 'Lục tủ lạnh') === 'Lục đồ' &&
  shortInteractLabel('car', 'Xe đã khóa — cần chìa') === 'Xe khóa' &&
  shortInteractLabel('unknown-kind', '???') === 'Tương tác',
  '');
check('touch pills: dynamic interact labels fit the narrowest pill at the 10px floor',
  (() => {
    // pill hẹp nhất ở cỡ L là 62px (xem check_mobile §8); nhãn pill tự
    // nhỏ chữ nhưng không dưới 10px — mọi nhãn động phải vừa 62-4px.
    const labels = ['corpse', 'butcher', 'butcherDeer', 'butcherFawn', 'window', 'stairs',
      'rope', 'bike', 'npc', 'wash', 'leaves', 'composter', 'sleepFloor', 'exercise',
      'radio_station', 'zone_portal', 'coop_heal', 'wartime_bunker', 'removeWindow',
      'installWindow', 'repairCar', 'burnCorpse', 'trap', 'campfire'].map(
      (k) => shortInteractLabel(k, 'x'));
    const { estimateTextWidth } = M;
    return labels.every((l) => estimateTextWidth(l, 10) <= 62 - 4 + 0.5);
  })(), '');

// --- 3. Touch overlay routing: repair / interact2/3 bypass the R key ------
{
  // Hollow overlay như check_controls §9 (không cần Phaser thật).
  const makeHollow = (onAction) => {
    const v = new VirtualInput();
    const o = Object.create(TouchOverlay.prototype);
    o.p = {
      vinput: v,
      settings: () => ({ mode: 'on', size: 'M', leftHanded: false }),
      getContext: () => baseCtx,
      hasTouch: () => true,
      toWorld: (sx, sy) => ({ x: sx, y: sy }),
      worldScale: () => 1,
      onAction,
    };
    o.activePresses = new Map();
    o.rowBtns = [];
    o.lastCtx = baseCtx;
    return { o, v };
  };
  const calls = [];
  const { o, v } = makeHollow((a, phase) => {
    calls.push(`${a}:${phase}`);
    // scene-side: repair + interact2/3 handled directly, reload goes via R
    return a === 'repair' || a === 'interact2' || a === 'interact3';
  });
  o.pressButton('repair');
  check('overlay routing: repair pill does NOT press R (scene handles it via onAction)',
    calls.includes('repair:press') && !v.justPressed('R'),
    calls.join(','));
  o.pressButton('interact2');
  check('overlay routing: interact2 pill does NOT press a key (scene handles it)',
    calls.includes('interact2:press') && !v.justPressed('R') && !v.justPressed('E'),
    calls.join(','));
  o.pressButton('reload');
  check('overlay routing: reload pill still goes through R (onAction consulted, returns false)',
    calls.includes('reload:press') && v.justPressed('R'),
    calls.join(','));
  o.releaseButton('repair');
  check('overlay routing: releasing the repair pill is swallowed (no double action)',
    calls.includes('repair:release') && calls.filter((c) => c === 'repair:press').length === 1,
    calls.join(','));
  const { o: o2, v: v2 } = makeHollow(undefined);
  o2.pressButton('interact2');
  check('overlay routing: no onAction (old scene) -> interact2 is a safe no-op, never crashes',
    !v2.justPressed('R') && !v2.justPressed('E'),
    '');
}

// --- 4. Loot-all capacity primitives (the loop in transferAll relies on
// Inventory.add returning false past capacity) -------------------------------
{
  const inv = new Inventory(); // 12 kg default
  check('loot-all primitive: 3 shotguns (9kg) + 100x 9mm (1kg) fit',
    inv.add(makeItem('shotgun_12g')) && inv.add(makeItem('shotgun_12g')) &&
    inv.add(makeItem('shotgun_12g')) && inv.add(makeItem('ammo_9mm', 0, 100)) &&
    Math.abs(inv.weight - 10) < 1e-9, String(inv.weight));
  check('loot-all primitive: one more shotgun (13kg) does NOT fit',
    !inv.add(makeItem('shotgun_12g')) && inv.items.length === 4, String(inv.items.length));
  check('loot-all primitive: 100x 9mm more (11kg) fit, then 1 round (12.01kg) does not',
    inv.add(makeItem('ammo_9mm', 0, 100)) && Math.abs(inv.weight - 11) < 1e-9 &&
    !inv.add(makeItem('ammo_9mm', 0, 101)) && inv.add(makeItem('ammo_9mm', 0, 100)) &&
    Math.abs(inv.weight - 12) < 1e-9 && !inv.add(makeItem('ammo_9mm')),
    String(inv.weight));
}

// --- 5. MapScene source: right-click menu lists ALL nearby interactions ---
check('menu (source): updateInteract keeps ALL candidates, sorted by distance',
  scene.includes('const all: Interactable[] = [];') &&
  scene.includes('this.nearInteracts = all.sort((a, b) => a.dist - b.dist);'),
  '');
check('menu (source): E still takes the nearest (fallback unchanged)',
  scene.includes('private interact(t: Interactable | null = null)') &&
  scene.includes('t = t ?? this.nearestInteract;'),
  '');
check('menu (source): right-click on the map opens the menu at the click point',
  scene.includes('if (pointer.rightButtonDown())') &&
  scene.includes('this.openContextMenuAt(pointer.x, pointer.y);'),
  '');
check('menu (source): menu items come from nearInteracts (not just the nearest)',
  scene.includes('const items = [...this.nearInteracts];'),
  '');
check('menu (source): clicking a row runs that exact interaction',
  scene.includes('this.interact(item);'),
  '');
check('menu (source): row labels are cleaned for the menu (no [E]/[M]/[T]/[F] hints)',
  scene.includes('contextMenuLabel(item.label)'),
  '');
check('menu (source): click outside the menu closes it and swallows the click',
  scene.includes('if (this.pointerInContextMenu(pointer.x, pointer.y)) return;') &&
  scene.includes('this.closeContextMenu();'),
  '');
check('menu (source): Esc closes the menu instead of pausing',
  scene.includes("if (esc && this.contextMenuOpen) this.closeContextMenu();") &&
  scene.includes('!this.contextMenuOpen &&'),
  '');
check('menu (source): E closes an open menu instead of interacting',
  scene.includes("if (this.contextMenuOpen) this.closeContextMenu();"),
  '');
check('menu (source): menu does NOT open while driving / timed / panel open / placing',
  scene.includes('this.driving === null') &&
  scene.includes('!this.timed') &&
  scene.includes('!this.anyPanelOpen()') &&
  scene.includes('!this.placing'),
  '');
check('menu (source): menu auto-closes when it stops being valid (update loop)',
  scene.includes('if (this.contextMenuOpen && !this.contextMenuCanOpen()) this.closeContextMenu();'),
  '');
check('menu (source): a stale pick (walked away) is refused with a notice, not run',
  scene.includes('if (!this.isStillNear(item))') &&
  scene.includes("'Đã đi xa — không còn trong tầm tương tác'"),
  '');
check('menu (source): menu renders above panels (depth 1600) and clamps inside the viewport',
  scene.includes('.setDepth(1600)') && scene.includes('Math.min(sx, W - menuW - 4)'),
  '');

// --- 6. MapScene source: R is reload-only; repair moved to menu / pill ----
check('R (source): R ALWAYS reloads — no car branch on the R key anymore',
  scene.includes("if (this.keyJustDown('R')) this.tryReload();") &&
  !scene.includes("if (this.nearestCarIdx() !== null) this.tryRepair();"),
  '');
check('R (source): health panel R still removes a bandage (unchanged)',
  scene.includes("if (this.keyJustDown('R')) this.treatSelected('removeBandage')"),
  '');
check('R (source): car labels no longer promise "[R] sửa"',
  !scene.includes('[R] sửa'),
  '');
check('R (source): tryReload with no gun points at the menu / pill instead of the old repair hint',
  (() => {
    // 'Đứng gần xe để sửa' vẫn còn trong tryRepair (gọi từ menu/pill
    // khi lọt khỏi tầm xe) — chỉ tryReload mới phải hết gợi ý sửa xe.
    const i = scene.indexOf('private tryReload(): void');
    const body = scene.slice(i, i + 1200);
    return !body.includes('Đứng gần xe để sửa') &&
      body.includes('sửa xe bằng menu chuột phải / pill "Sửa xe"');
  })(),
  '');
check('R (source): repair lives in the menu as a "Sửa xe" entry (kind repairCar)',
  scene.includes("kind: 'repairCar', label: 'Sửa xe'") &&
  scene.includes("t.kind === 'repairCar'") &&
  scene.includes("if (action === 'repair') this.tryRepair();"),
  '');
check('R (source): touch passes interact options (3 nearest) + onAction to the overlay',
  scene.includes('interactOptions: this.nearInteracts.slice(0, 3)') &&
  scene.includes('onAction: (action, phase) => this.handleTouchAction(action, phase)'),
  '');
check('R (source): controls table says "Nạp đạn / Thông nòng" (no "Sửa")',
  controlsSrc.includes("action: 'Nạp đạn / Thông nòng'") &&
  controlsSrc.includes("R: ['Nạp đạn / Thông nòng', 'Gỡ băng (bảng Sức khỏe)']") &&
  !controlsSrc.includes('Nạp đạn / Sửa'),
  '');

// --- 7. MapScene source: loot-all + Shift-click -----------------------------
check('loot (source): "Lấy tất cả" button exists, only when the container is not empty',
  scene.includes("mkBtn(leftX + 118, 'Lấy tất cả', () => this.transferAll());") &&
  scene.includes('if (contItems.length > 0) mkBtn(leftX + 118'),
  '');
check('loot (source): transferAll loops the container and respects carry capacity',
  scene.includes('private transferAll(): void') &&
  scene.includes('for (const inst of [...contItems])') &&
  scene.includes('if (this.inventory.add(inst))') &&
  scene.includes('skipped++'),
  '');
check('loot (source): transferAll reports taken + skipped-too-heavy, and marks the container looted',
  scene.includes("`Đã lấy tất cả (${taken} món)`") &&
  scene.includes('món quá nặng, túi đầy') &&
  scene.includes('this.markContainerLooted(this.openContainer.building, this.openContainer.furn);'),
  '');
check('loot (source): Shift-click on a row transfers that item immediately',
  scene.includes('shiftKey') && scene.includes('this.transferSelected();'),
  '');
check('loot (source): footer documents Shift+click quick transfer',
  scene.includes('Shift+click: chuyển nhanh'),
  '');
check('loot (source): single-item transfer (Enter / click) is untouched',
  scene.includes('private transferSelected(): void') &&
  scene.includes("if (this.keyJustDown('ENTER')) this.transferSelected();"),
  '');
check('loot (source): world is NOT frozen while the panel is open (no pause on invOpen)',
  !/if \(this\.invOpen\) \{\s*return;/.test(scene) &&
  !scene.includes('this.paused = true; // inventory'),
  '');

console.log(fail === 0 ? `\nALL INTERACT-LOOT CHECKS PASSED (${total} asserts)` : `\n${fail} INTERACT-LOOT CHECKS FAILED (of ${total})`);
process.exit(fail === 0 ? 0 : 1);
