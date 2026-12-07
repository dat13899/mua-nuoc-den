import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// fix-tutorial-rebind check (node, no browser): B5 nhiệm vụ mở đầu
// 5 bước + gợi ý nghề, A9 đổi phím + panel Sức khỏe màn 390px.
//  - Tutorial (src/tutorial.ts, thuần): đúng 5 bước theo thứ tự;
//    chỉ bước hiện tại mới tick (làm trước bị bỏ qua); xong cả 5 thì
//    completed + ẩn hẳn; save cũ (không có trường tutorial) thì
//    không hiện; save dở dang khôi phục đúng tiền tố.
//  - Gợi ý nghề: CreationScene có dòng BEGINNER_OCCUPATION_TIP,
//    đúng 2 nghề dễ sống nhất theo số liệu (Cảnh sát / Thợ mộc).
//  - Rebind (src/controls.ts, thuần): 13 phím đổi được; đổi được +
//    lưu localStorage (fake storage) + tải lại vẫn nhớ; trùng phím
//    báo holder, không gán đè lén (kể cả trùng theo ngữ cảnh);
//    phím không gán được (Enter/Esc/mũi tên) báo invalid; phím mới
//    đúng ngữ cảnh khác (J -> K, chỉ dùng trong bảng Sức khỏe) thì
//    được; đặt lại mặc định; MapScene đọc phím qua resolveKeyCode.
//  - Panel Sức khỏe 390px (src/uilayout.ts): 3 dòng trạng thái +
//    3 vết thương thấy đủ 3 hàng (bản compact); desktop không đổi.
//  - Nối MapScene: 5 hook sự kiện thật (mở cửa / lấy đồ / ăn / chắn
//    ván / ngủ), tutorial lưu vào save, panel build theo uiWorldRect.
// Fail-on-old: code cũ chưa có src/tutorial.ts (bundle import lỗi)
// thì check này phải FAIL rõ ràng, không crash khó đọc.
// Run: node scripts/check_tutorial.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'tutorial-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL  tutorial bundle failed (old code has no src/tutorial.ts): ${String(e).split('\n')[0]}`);
  console.log('\n1 TUTORIAL CHECKS FAILED (of 1)');
  process.exit(1);
}
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.TUTORIAL_STEPS || !M.completeTutorialStep || !M.tutorialFromSave ||
  !M.tryRebind || !M.loadKeymap || !M.saveKeymap || !M.resolveKeyCode ||
  !M.healthPanelLayout || !M.browserCodeToPhaserCode) {
  console.log('FAIL  tutorial module missing (old code has no src/tutorial.ts / rebind in src/controls.ts)');
  console.log('\n1 TUTORIAL CHECKS FAILED (of 1)');
  process.exit(1);
}
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const {
  TUTORIAL_STEPS, freshTutorialState, finishedTutorialState, tutorialCurrentStep,
  completeTutorialStep, isTutorialStepDone, tutorialProgress, tutorialSaveData, tutorialFromSave,
  BEGINNER_OCCUPATION_TIP, BEGINNER_OCCUPATION_IDS,
  REBINDABLE_ACTIONS, DEFAULT_KEYMAP, KEYMAP_STORAGE_KEY, KEYMAP_ADDKEYS, ALLOWED_BIND_CODES,
  defaultKeymap, tryRebind, findKeyConflict, loadKeymap, saveKeymap, resolveKeyCode,
  keyLabel, browserCodeToPhaserCode, healthPanelLayout,
} = M;

const mapScene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const menuScene = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const creationScene = readFileSync('src/scenes/CreationScene.ts', 'utf8');
const controlsSrc = readFileSync('src/controls.ts', 'utf8');
const tutorialSrc = readFileSync('src/tutorial.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- 1. Tutorial: 5 bước, đúng thứ tự ------------------------------------
check('tutorial: exactly 5 steps in order (open_door/loot/eat/barricade/sleep)',
  TUTORIAL_STEPS.length === 5 &&
  TUTORIAL_STEPS.map((s) => s.id).join(',') === 'open_door,loot,eat,barricade,sleep',
  TUTORIAL_STEPS.map((s) => s.id).join(','));
check('tutorial: every step has a title + hint + keyCodes',
  TUTORIAL_STEPS.every((s) => s.title.length > 0 && s.hint.length > 0 && Array.isArray(s.keyCodes)), '');
check('tutorial: step keys match the current table (E / E+Enter / 1 / Z / sleep)',
  TUTORIAL_STEPS[0].keyCodes.join(',') === 'E' &&
  TUTORIAL_STEPS[1].keyCodes.join(',') === 'E,ENTER' &&
  TUTORIAL_STEPS[2].keyCodes.join(',') === 'ONE' &&
  TUTORIAL_STEPS[3].keyCodes.join(',') === 'Z' &&
  TUTORIAL_STEPS[4].keyCodes.length === 0,
  JSON.stringify(TUTORIAL_STEPS.map((s) => s.keyCodes)));

// --- 2. Tutorial: tick theo thứ tự, xong thì ẩn ---------------------------
{
  let st = freshTutorialState();
  check('tutorial: fresh run starts active, current step is open_door, progress 0',
    st.active === true && st.completed === false && tutorialCurrentStep(st)?.id === 'open_door' && tutorialProgress(st) === 0,
    JSON.stringify(st));
  // Làm trước bước sau (ăn trước khi mở cửa) thì bị bỏ qua.
  const skipped = completeTutorialStep(st, 'eat');
  check('tutorial: out-of-order event is ignored (eat before open_door)',
    skipped === st && tutorialProgress(skipped) === 0, JSON.stringify(skipped));
  st = completeTutorialStep(st, 'open_door');
  check('tutorial: open_door ticks, next step is loot',
    tutorialProgress(st) === 1 && isTutorialStepDone(st, 'open_door') && tutorialCurrentStep(st)?.id === 'loot',
    JSON.stringify(st));
  st = completeTutorialStep(st, 'loot');
  st = completeTutorialStep(st, 'eat');
  st = completeTutorialStep(st, 'barricade');
  check('tutorial: 4/5 done, current step is sleep',
    tutorialProgress(st) === 4 && tutorialCurrentStep(st)?.id === 'sleep', JSON.stringify(st));
  st = completeTutorialStep(st, 'sleep');
  check('tutorial: all 5 done -> completed, inactive (panel hides for good), no current step',
    st.completed === true && st.active === false && tutorialCurrentStep(st) === null,
    JSON.stringify(st));
  const after = completeTutorialStep(st, 'open_door');
  check('tutorial: no step ticks after completion',
    after === st, JSON.stringify(after));
  const fin = finishedTutorialState();
  check('tutorial: finished state is completed + inactive',
    fin.completed === true && fin.active === false && fin.done.length === 5, JSON.stringify(fin));
}

// --- 3. Tutorial: save/load -------------------------------------------------
check('tutorial: old save (no tutorial field) never shows the tutorial',
  (() => {
    const s = tutorialFromSave(undefined);
    return s.active === false && s.completed === true;
  })(), '');
check('tutorial: mid-run save restores the exact prefix (open_door+loot done)',
  (() => {
    const s = tutorialFromSave({ done: ['open_door', 'loot'], completed: false });
    return s.active === true && tutorialCurrentStep(s)?.id === 'eat' && tutorialProgress(s) === 2;
  })(), '');
check('tutorial: save round-trip preserves done + completed',
  (() => {
    let st = freshTutorialState();
    st = completeTutorialStep(st, 'open_door');
    st = completeTutorialStep(st, 'loot');
    const saved = tutorialSaveData(st);
    const back = tutorialFromSave(saved);
    return back.active === true && tutorialProgress(back) === 2 && tutorialCurrentStep(back)?.id === 'eat';
  })(), '');
check('tutorial: completed save stays completed on load',
  tutorialFromSave({ done: ['open_door', 'loot', 'eat', 'barricade', 'sleep'], completed: true }).active === false, '');
check('save: RunSave has optional tutorial field (done + completed)',
  /tutorial\?: \{ done: string\[\]; completed: boolean \};/.test(saveSrc), '');

// --- 4. Gợi ý nghề ----------------------------------------------------------
check('beginner tip: names Police (gun skills) + Carpenter (hammer for barricade)',
  BEGINNER_OCCUPATION_IDS.join(',') === 'police,carpenter' &&
  BEGINNER_OCCUPATION_TIP.includes('Cảnh sát') && BEGINNER_OCCUPATION_TIP.includes('Thợ mộc'),
  BEGINNER_OCCUPATION_TIP);
check('beginner tip: CreationScene renders BEGINNER_OCCUPATION_TIP under the subtitle',
  creationScene.includes("import { BEGINNER_OCCUPATION_TIP } from '../tutorial'") &&
  creationScene.includes('BEGINNER_OCCUPATION_TIP, { fontSize: ') &&
  tutorialSrc.includes('Người mới nên chọn'),
  '');
check('beginner tip: police really is the easiest by the numbers (5 starting skill levels, only gun skills)',
  (() => {
    // OCCUPATIONS comes from skills.ts via the bundle.
    const occs = M.OCCUPATIONS ?? [];
    const police = occs.find((o) => o.id === 'police');
    const carpenter = occs.find((o) => o.id === 'carpenter');
    if (!police || !carpenter) return false;
    const sum = (o) => Object.values(o.skills).reduce((a, b) => a + b, 0);
    const maxOther = Math.max(...occs.filter((o) => o.id !== 'police').map(sum));
    return sum(police) === 5 && sum(police) > maxOther &&
      police.skills.aiming === 1 && police.skills.reloading === 1 &&
      carpenter.items.some(([id]) => id === 'hammer');
  })(), '');

// --- 5. Rebind: phạm vi + đổi được + lưu -----------------------------------
check('rebind: 13 rebindable actions (WASD, J, E, Space, R, I, C, Shift, B, H)',
  REBINDABLE_ACTIONS.length === 13 &&
  REBINDABLE_ACTIONS.map((a) => a.id).join(',') === 'W,A,S,D,J,E,SPACE,R,I,C,SHIFT,B,H',
  REBINDABLE_ACTIONS.map((a) => a.id).join(','));
check('rebind: default keymap is identity (every action uses its own code)',
  (() => {
    const d = defaultKeymap();
    return REBINDABLE_ACTIONS.every((a) => d[a.id] === a.id);
  })(), '');
{
  // Fake localStorage (node has none).
  const store = new Map();
  const fake = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  const r1 = tryRebind(defaultKeymap(), 'J', 'K');
  check('rebind: J -> K succeeds (K is panel-health only, disjoint ctx)',
    r1.ok === true && r1.map.J === 'K' && r1.map.E === 'E', JSON.stringify(r1));
  const saved = saveKeymap(r1.map, fake);
  const loaded = loadKeymap(fake);
  check('rebind: save to localStorage + reload remembers the new key',
    saved === true && store.get(KEYMAP_STORAGE_KEY) === JSON.stringify(r1.map) && loaded.J === 'K',
    JSON.stringify(loaded));
  const r2 = tryRebind(loaded, 'J', 'E');
  check('rebind: J -> E is refused (E already used in world)',
    r2.ok === false && r2.reason === 'conflict' && typeof r2.holder === 'string' && r2.holder.length > 0,
    JSON.stringify(r2));
  const r3 = tryRebind(loaded, 'I', 'K');
  check('rebind: I -> K is refused (I is any-ctx, overlaps panel-health)',
    r3.ok === false && r3.reason === 'conflict', JSON.stringify(r3));
  const r4 = tryRebind(loaded, 'E', 'R');
  check('rebind: E -> R is refused (R reloads in world)',
    r4.ok === false && r4.reason === 'conflict', JSON.stringify(r4));
  const r5 = tryRebind(loaded, 'J', 'ENTER');
  check('rebind: J -> Enter is invalid (system key, not bindable)',
    r5.ok === false && r5.reason === 'invalid', JSON.stringify(r5));
  const r6 = tryRebind(loaded, 'J', 'ESC');
  check('rebind: J -> Esc is invalid (system key, not bindable)',
    r6.ok === false && r6.reason === 'invalid', JSON.stringify(r6));
  const r7 = tryRebind(loaded, 'J', 'UP');
  check('rebind: J -> Up is invalid (arrow, not bindable)',
    r7.ok === false && r7.reason === 'invalid', JSON.stringify(r7));
  const r8 = tryRebind(loaded, 'H', 'F1');
  check('rebind: H -> F1 succeeds (free function key)',
    r8.ok === true && r8.map.H === 'F1', JSON.stringify(r8));
  const r9 = tryRebind(loaded, 'J', 'FOUR');
  check('rebind: J -> 4 succeeds (free digit key)',
    r9.ok === true && r9.map.J === 'FOUR', JSON.stringify(r9));
  check('rebind: tryRebind does not mutate the input map',
    loaded.J === 'K', JSON.stringify(loaded));
  check('rebind: corrupt / duplicate saved keymap falls back to defaults',
    loadKeymap({ getItem: () => '{broken json' }).J === 'J' &&
    loadKeymap({ getItem: () => JSON.stringify({ ...defaultKeymap(), J: 'E', E: 'E' }) }).J === 'J' &&
    loadKeymap({ getItem: () => JSON.stringify({ ...defaultKeymap(), J: 'NOPE' }) }).J === 'J',
    '');
  check('rebind: reset to defaults restores every action',
    (() => {
      const d = defaultKeymap();
      return REBINDABLE_ACTIONS.every((a) => d[a.id] === a.id) && Object.keys(d).length === 13;
    })(), '');
  check('rebind: resolveKeyCode maps a rebound action, leaves the rest alone',
    resolveKeyCode(r1.map, 'J') === 'K' && resolveKeyCode(r1.map, 'E') === 'E' &&
    resolveKeyCode(r1.map, 'ONE') === 'ONE' && resolveKeyCode(defaultKeymap(), 'SPACE') === 'SPACE',
    '');
  check('rebind: keyLabel renders Space/Shift/digits for the UI',
    keyLabel('SPACE') === 'Space' && keyLabel('SHIFT') === 'Shift' && keyLabel('ONE') === '1' && keyLabel('J') === 'J',
    '');
  check('rebind: browserCodeToPhaserCode maps KeyJ/Digit1/Space/Shift/F1, rejects arrows/Enter',
    browserCodeToPhaserCode('KeyJ') === 'J' && browserCodeToPhaserCode('Digit1') === 'ONE' &&
    browserCodeToPhaserCode('Space') === 'SPACE' && browserCodeToPhaserCode('ShiftLeft') === 'SHIFT' &&
    browserCodeToPhaserCode('F1') === 'F1' && browserCodeToPhaserCode('ArrowUp') === null &&
    browserCodeToPhaserCode('Enter') === null && browserCodeToPhaserCode('Escape') === null,
    '');
  check('rebind: DEFAULT_KEYMAP export matches defaultKeymap()',
    JSON.stringify(DEFAULT_KEYMAP) === JSON.stringify(defaultKeymap()), '');
  void ALLOWED_BIND_CODES;
  void KEYMAP_ADDKEYS;
  void findKeyConflict;
}

// --- 6. Rebind: nối vào MapScene + MenuScene -------------------------------
{
  const keysMatch = mapScene.match(/addKeys\(\s*'([^']+)'/);
  const registered = keysMatch ? keysMatch[1].split(',') : [];
  check('wiring: MapScene addKeys is still a literal string (check_controls/check_mobile parse it)',
    keysMatch !== null, '');
  check('wiring: addKeys covers KEYMAP_ADDKEYS (all letters/digits/F1-F12 for rebind targets; extra keys like CTRL for aim mode are allowed)',
    keysMatch !== null && KEYMAP_ADDKEYS.split(',').every((c) => registered.includes(c)),
    keysMatch ? keysMatch[1] : '');
  check('wiring: every rebind target code is registered in addKeys',
    ['K', 'FOUR', 'F1'].every((c) => registered.includes(c)), registered.join(','));
  check('wiring: MapScene loads the saved keymap in create()',
    mapScene.includes('this.keymap = loadKeymap();'), '');
  check('wiring: keyDown/keyJustDown read through resolveKeyCode (rebind applies live)',
    (mapScene.match(/this\.keys\[resolveKeyCode\(this\.keymap, code\)\]/g) ?? []).length === 2, '');
  check('wiring: MenuScene has the rebind screen (capture + reset + save)',
    menuScene.includes('capturingRebind') && menuScene.includes('Đặt lại mặc định') &&
    menuScene.includes('tryRebind(this.keymap') && menuScene.includes('saveKeymap(this.keymap)') &&
    menuScene.includes('renderRebindPanel'), '');
  check('wiring: MenuScene no longer claims keys cannot be rebound',
    !menuScene.includes('chưa đổi được trong game'), '');
  check('wiring: controls.ts documents the minimum rebind scope (13 actions, not all 40+)',
    controlsSrc.includes('REBINDABLE_ACTIONS') && /13 phím dưới/.test(controlsSrc) &&
    /quá lớn so với lợi ích/.test(controlsSrc), '');
}

// --- 7. Panel Sức khỏe 390px -------------------------------------------------
{
  const L = healthPanelLayout(390, 5, 3);
  check('health 390px, 3 statuses + weight + clothing (5 rows) + 3 wounds: all 3 wounds visible, no scroll',
    L.panelH === 352 && L.visibleWounds === 3 && L.scrollable === false && L.compact === true,
    JSON.stringify(L));
  const L5 = healthPanelLayout(390, 5, 5);
  check('health 390px, 5 status rows + 5 wounds: panel capped at 374, 4 visible, scrollable',
    L5.panelH === 374 && L5.visibleWounds === 4 && L5.scrollable === true, JSON.stringify(L5));
  const L2 = healthPanelLayout(881, 3, 5);
  check('health 881px, 3 statuses + 5 wounds: UNCHANGED full 436px panel, all 5 visible, no scroll',
    L2.panelH === 436 && L2.visibleWounds === 5 && L2.scrollable === false && L2.compact === false,
    JSON.stringify(L2));
  const L3 = healthPanelLayout(390, 3, 5);
  check('health 390px, 3 statuses + 5 wounds: compact 352px panel, all 5 visible, no scroll',
    L3.panelH === 352 && L3.visibleWounds === 5 && L3.scrollable === false, JSON.stringify(L3));
  check('health: MapScene buildHealthPanel draws from the layout (compact row heights + 1-line footer)',
    mapScene.includes('let y = L.statusStartY;') && mapScene.includes('y += L.statusRowH;') &&
    mapScene.includes('y += L.woundGap;') && mapScene.includes('y += L.woundHeaderH;') &&
    mapScene.includes('const ROW_H = L.woundRowH;') && mapScene.includes('const btnY = y + L.btnGap;') &&
    mapScene.includes('L.footerLines === 1'), '');
}

// --- 8. Tutorial: nối vào MapScene ------------------------------------------
check('wiring: tutorial state inits in create() (fresh run vs loaded save)',
  mapScene.includes('this.tutorial = this.loadedSave') &&
  mapScene.includes('tutorialFromSave(this.loadedSave.run.tutorial)') &&
  mapScene.includes('freshTutorialState()'), '');
check('wiring: door open ticks step 1 (toggleDoor open branch)',
  /this\.onTutorialEvent\('open_door'\)/.test(mapScene) &&
  mapScene.indexOf("onTutorialEvent('open_door')") > mapScene.indexOf('Đã mở cửa'), '');
check('wiring: taking loot ticks step 2 (transferSelected container -> inventory)',
  /this\.onTutorialEvent\('loot'\)/.test(mapScene), '');
check('wiring: eating ticks step 3 (useItem food branch, after the item is consumed)',
  /if \(def\.kind === 'food'\) this\.onTutorialEvent\('eat'\)/.test(mapScene), '');
check('wiring: barricade ticks step 4 (timed finish + instant window barricade)',
  (mapScene.match(/this\.onTutorialEvent\('barricade'\)/g) ?? []).length === 2, '');
check('wiring: falling asleep ticks step 5 (startSleep)',
  /this\.onTutorialEvent\('sleep'\)/.test(mapScene), '');
check('wiring: tutorial progress is saved in collectSaveData',
  mapScene.includes('tutorial: tutorialSaveData(this.tutorial),'), '');
check('wiring: tutorial panel is built in create() and placed under the HUD cluster',
  mapScene.includes('this.buildTutorialPanel();') &&
  mapScene.includes('this.uiWorldRect.y + this.uiWorldRect.h + 8'), '');
check('wiring: completing all 5 shows a short congratulation, then hides',
  mapScene.includes('Chúc mừng! Bạn đã biết những việc đầu tiên cần làm'), '');
check('wiring: tutorial panel shows live (rebound) key labels',
  mapScene.includes('tutorialKeyLabel') && tutorialSrc.includes("keyCodes: ['E']"), '');

console.log(`\n${fail === 0 ? `${total} TUTORIAL CHECKS PASSED` : `${fail} TUTORIAL CHECKS FAILED (of ${total})`}`);
process.exit(fail === 0 ? 0 : 1);
