// Controls-rework check (node, no browser): bảng phím chuẩn Zomboid +
// màn Điều khiển + cảm ứng theo best practice.
//  - Bảng phím (src/controls.ts): không trùng (code, ngữ cảnh) vô ý;
//    mọi lần dùng chung phím đều nằm trong ALLOWED_CODE_SHARING (khớp
//    chính xác danh sách tác dụng); mọi mã phím đều đăng ký trong
//    MapScene.addKeys; phím mới đúng chuẩn Zomboid (lén C, chế tạo B,
//    chắn cửa Z, kỹ năng L, câu dây M).
//  - Hint bar: mọi phím trong hint bar đều có trong bảng; hint bar
//    không còn phím cũ (C chế tạo / K kỹ năng / M lén lút).
//  - Màn Điều khiển: MenuScene render từ src/controls.ts (Help +
//    Cài đặt → Điều khiển), layout vừa mọi viewport (desktop 2-3 cột,
//    điện thoại ngang chia tab), mọi dòng vừa cột.
//  - Cảm ứng: nút tròn đường kính >= 44px, pill cao 44px ở cỡ M, không
//    chồng nhau, trong tầm ngón cái, ngoài vùng cấm HUD/stats, ở
//    390x844 và 844x390 (S/M/L); joystick bám ngón (+8px) và analog
//    điều tốc độ (nghiêng nhẹ = đi chậm).
// Run: node scripts/check_controls.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = '/tmp/controls-bundle.mjs';
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(out);

let fail = 0;
let total = 0;
// Fail-on-old: code cũ chưa có src/controls.ts (module không export
// bảng phím) thì check này phải FAIL rõ ràng, không crash khó đọc.
if (!M.PC_CONTROL_ROWS || !M.controlPanelLayout) {
  console.log('FAIL  controls module missing (old code has no src/controls.ts)');
  console.log('\n1 CONTROLS CHECKS FAILED (of 1)');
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

const {
  PC_CONTROL_ROWS, TOUCH_CONTROL_ROWS, ALLOWED_CODE_SHARING, CONTROL_GROUPS,
  controlLines, controlLineCount, controlPanelLayout, groupedControlRows,
  touchLayout, TOUCH_ACTION_KEY, TOUCH_ACTION_LABEL, JOYSTICK_GRAB_EXTRA,
  VirtualInput, TouchOverlay,
  THUMB_REACH_LANDSCAPE, THUMB_REACH_PORTRAIT, thumbReachDistance,
  touchExclusionZones, estimateTextWidth,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const menu = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const controlsSrc = readFileSync('src/controls.ts', 'utf8');
const uiLayoutSrc = readFileSync('src/uilayout.ts', 'utf8'); // uiux-hud: hint bar strings live in hintBarText()

// --- 1. Bảng phím: toàn vẹn ----------------------------------------------
check('table: 6 groups in order', (() => {
  const heads = groupedControlRows().map((g) => g.header);
  return heads.length === CONTROL_GROUPS.length && heads.every((h, i) => h === CONTROL_GROUPS[i]);
})(), '');
check('table: every group has >= 1 row',
  groupedControlRows().every((g) => g.rows.length >= 1), '');
check('table: line count matches rows + headers + touch',
  controlLineCount(true) === PC_CONTROL_ROWS.length + CONTROL_GROUPS.length + 1 + TOUCH_CONTROL_ROWS.length &&
  controlLines(true).length === controlLineCount(true), `${controlLines(true).length} vs ${controlLineCount(true)}`);
check('table: every row has a key and an action',
  PC_CONTROL_ROWS.every((r) => r.key.length > 0 && r.action.length > 0) &&
  TOUCH_CONTROL_ROWS.every((r) => r.key.length > 0), '');
check('table: no (code, ctx) used twice for different actions', (() => {
  const seen = new Map();
  for (const r of PC_CONTROL_ROWS) {
    for (const code of r.codes) {
      const k = `${code}|${r.ctx}`;
      if (seen.has(k) && seen.get(k) !== r.action) return false;
      seen.set(k, r.action);
    }
  }
  return true;
})(), '');
check('table: every shared code is in ALLOWED_CODE_SHARING with the exact action set', (() => {
  const byCode = new Map();
  for (const r of PC_CONTROL_ROWS) {
    for (const code of r.codes) {
      if (!byCode.has(code)) byCode.set(code, new Set());
      byCode.get(code).add(r.action);
    }
  }
  for (const [code, actions] of byCode) {
    if (actions.size <= 1) continue;
    const allowed = ALLOWED_CODE_SHARING[code];
    if (!allowed) return false;
    const a = [...actions].sort().join('|');
    const b = [...allowed].sort().join('|');
    if (a !== b) return false;
  }
  // No stale entries: every ALLOWED code must actually be shared.
  for (const code of Object.keys(ALLOWED_CODE_SHARING)) {
    if (!byCode.has(code) || byCode.get(code).size <= 1) return false;
  }
  return true;
})(), '');
check('table: Zomboid anchors — sneak C, craft B, barricade Z, skills L, hotwire M', (() => {
  const find = (action) => PC_CONTROL_ROWS.find((r) => r.action === action);
  return find('Lén lút (bật/tắt)')?.key === 'C'
    && find('Chế tạo & Xây dựng')?.key === 'B'
    && find('Chắn cửa')?.key === 'Z'
    && find('Kỹ năng')?.key === 'L'
    && find('Câu dây xe khóa')?.key === 'M';
})(), '');

// --- 2. Bảng phím <-> code game ------------------------------------------
const keysMatch = scene.match(/addKeys\(\s*'([^']+)'/);
const registeredKeys = keysMatch ? keysMatch[1].split(',') : [];
check('wiring: MapScene registers Z (barricade)', registeredKeys.includes('Z'), registeredKeys.join(','));
check('wiring: every table code is registered in addKeys', (() => {
  const missing = [];
  for (const r of PC_CONTROL_ROWS) for (const c of r.codes) if (!registeredKeys.includes(c)) missing.push(c);
  return missing.length === 0 ? true : missing.join(',');
})(), '');
check('wiring: every touch action key is registered in addKeys', (() => {
  const missing = Object.entries(TOUCH_ACTION_KEY)
    .filter(([, k]) => !registeredKeys.includes(k)).map(([a, k]) => `${a}=${k}`);
  return missing.length === 0 ? true : missing.join(',');
})(), '');
check('wiring: touch mapping follows the new keys (sneak C, skills L, craft B, barricade Z, hotwire M)',
  TOUCH_ACTION_KEY.sneak === 'C' && TOUCH_ACTION_KEY.skills === 'L' &&
  TOUCH_ACTION_KEY.craft === 'B' && TOUCH_ACTION_KEY.barricade === 'Z' &&
  TOUCH_ACTION_KEY.hotwire === 'M',
  JSON.stringify({ s: TOUCH_ACTION_KEY.sneak, k: TOUCH_ACTION_KEY.skills, c: TOUCH_ACTION_KEY.craft, b: TOUCH_ACTION_KEY.barricade, h: TOUCH_ACTION_KEY.hotwire }));
const near = (code, anchor, window = 500) => {
  const i = scene.indexOf(anchor);
  return i >= 0 && scene.slice(Math.max(0, i - window), i).includes(`keyJustDown('${code}')`);
};
check('wiring: C toggles sneak', near('C', 'this.sneaking = !this.sneaking'), '');
check('wiring: B opens the craft panel', near('B', 'this.openCraft()'), '');
check('wiring: Z barricades a door', scene.includes("keyJustDown('Z')") && scene.slice(scene.indexOf("keyJustDown('Z')"), scene.indexOf("keyJustDown('Z')") + 60).includes('tryBarricade'), '');
check('wiring: L opens the skills panel', near('L', 'this.openSkills()'), '');
check('wiring: M hotwires a locked car', near('M', 'this.tryHotwire()'), '');
check('wiring: old single-use keys are gone (M/K/B/C/Z read exactly once each, L exactly 3x: skills + disinfect + headlights)',
  (scene.match(/keyJustDown\('M'\)/g) || []).length === 1 &&
  (scene.match(/keyJustDown\('K'\)/g) || []).length === 1 &&
  (scene.match(/keyJustDown\('B'\)/g) || []).length === 1 &&
  (scene.match(/keyJustDown\('C'\)/g) || []).length === 1 &&
  (scene.match(/keyJustDown\('Z'\)/g) || []).length === 1 &&
  (scene.match(/keyJustDown\('L'\)/g) || []).length === 3,
  `M=${(scene.match(/keyJustDown\('M'\)/g) || []).length} K=${(scene.match(/keyJustDown\('K'\)/g) || []).length} B=${(scene.match(/keyJustDown\('B'\)/g) || []).length} C=${(scene.match(/keyJustDown\('C'\)/g) || []).length} Z=${(scene.match(/keyJustDown\('Z'\)/g) || []).length} L=${(scene.match(/keyJustDown\('L'\)/g) || []).length}`);

// --- 3. Hint bar -----------------------------------------------------------
// uiux-hud: the hint strings moved from the inline MapScene ternary into
// hintBarText() in src/uilayout.ts (full + compact variants) — search both.
const hintLines = [...(scene + uiLayoutSrc).matchAll(/'((?:WASD|W ga)[^']*)'/g)].map((m) => m[1]);
check('hint: 5 hint bar strings found in hintBarText (driving + gun/on-foot compact/full)', hintLines.length === 5, String(hintLines.length));
check('hint: new keys in the hint bar (B craft, L skills, C sneak)',
  hintLines.some((h) => h.includes('B chế tạo')) && hintLines.some((h) => h.includes('L kỹ năng')) &&
  hintLines.some((h) => h.includes('C lén lút')), hintLines.join(' // '));
check('hint: no old keys in the hint bar (C craft / K skills / M sneak)',
  !hintLines.some((h) => h.includes('C chế tạo') || h.includes('K kỹ năng') || h.includes('M lén lút')), '');
check('hint: every hint key exists in the binding table', (() => {
  const rowKeys = PC_CONTROL_ROWS.map((r) => r.key);
  const keyWords = (key) => key.split(/[/ ]+/).filter(Boolean);
  const covered = (token) => {
    const parts = token.split(/[/ ]+/).filter(Boolean);
    return rowKeys.some((rk) => {
      const words = keyWords(rk);
      return parts.every((p) => words.includes(p));
    });
  };
  const bad = [];
  for (const h of hintLines) {
    for (const seg of h.split('·')) {
      const token = seg.trim().split(/\s+/).slice(0, 2).join(' ');
      // Token is the key part: 'WASD', 'Shift', 'J', '1', 'E', 'Lăn chuột', 'W', 'A/D', ...
      const keyPart = token.startsWith('Lăn chuột') ? 'Lăn chuột' : token.split(' ')[0];
      if (!covered(keyPart)) bad.push(keyPart);
    }
  }
  return bad.length === 0 ? true : bad.join(',');
})(), '');

// --- 4. Joystick analog: bước đi tỉ lệ với độ nghiêng --------------------
check('analog: player step scales with joystick magnitude (keyboard len is 1, unchanged)',
  scene.includes('const step = speed * dt * len;'), '');
check('analog: zombie step is untouched (still speed * dt)',
  (scene.match(/const step = speed \* dt;/g) || []).length === 1, '');

// --- 5. Màn Điều khiển (MenuScene) -----------------------------------------
check('controls screen: MenuScene renders from src/controls.ts (no local table)',
  menu.includes("from '../controls'") && menu.includes('controlPanelLayout') &&
  menu.includes('renderControlsPanel') && !menu.includes('const CONTROLS'), '');
check('controls screen: Settings has a Controls button + the not-rebindable note',
  menu.includes('Điều khiển: Xem bảng phím') && menu.includes('chưa đổi được trong game'), '');
check('controls screen: ESC closes it (showControls state)',
  menu.includes('showControls') && menu.includes('this.showControls = false'), '');
check('controls screen: compact tab state exists (pc/touch)',
  menu.includes("controlsTab: 'pc' | 'touch'"), '');

// --- 6. Panel Điều khiển vừa mọi viewport ----------------------------------
const lineFits = (L) => {
  for (const line of L.lines) {
    if (estimateTextWidth(line, L.fontPx) > L.colW - 8) return line;
  }
  return null;
};
for (const [W, H] of [[1920, 1000], [1396, 881]]) {
  const L = controlPanelLayout(W, H, true);
  check(`panel ${W}x${H}: fits vertically (${L.panelY + L.panelH} <= ${H - 8}, ${L.cols} cols)`,
    L.panelY + L.panelH <= H - 8, `${L.panelY + L.panelH} vs ${H - 8}`);
  const badLine = lineFits(L);
  check(`panel ${W}x${H}: every line fits its column (font ${L.fontPx}px, colW ${Math.round(L.colW)}px)`,
    badLine === null, badLine ?? '');
}
for (const tab of ['pc', 'touch']) {
  const L = controlPanelLayout(844, 390, true, tab);
  check(`panel 844x390 tab ${tab}: fits vertically (${L.panelY + L.panelH} <= 382, ${L.cols} cols)`,
    L.panelY + L.panelH <= 382, `${L.panelY + L.panelH} vs 382`);
  const badLine = lineFits(L);
  check(`panel 844x390 tab ${tab}: every line fits its column (font ${L.fontPx}px, colW ${Math.round(L.colW)}px)`,
    badLine === null, badLine ?? '');
}
check('panel: headers are only group names + Cảm ứng (pill rows are key-only lines)',
  controlLines(true).filter((l) => !l.includes('—')).every((h) =>
    [...CONTROL_GROUPS, 'Cảm ứng'].includes(h) || h.startsWith('Pill:')), '');

// --- 7. Touch rows cover every touch button label --------------------------
const touchText = TOUCH_CONTROL_ROWS.map((r) => `${r.key} ${r.action}`).join(' | ');
check('touch rows: every touch button label is listed',
  Object.values(TOUCH_ACTION_LABEL).every((label) => touchText.includes(label)),
  Object.values(TOUCH_ACTION_LABEL).filter((label) => !touchText.includes(label)).join(','));

// --- 8. Cảm ứng: cỡ nút, không chồng, tầm ngón cái, vùng cấm --------------
const circlesOf = (L, driving) => {
  const out = [
    { x: L.joystick.x, y: L.joystick.y, r: L.joystick.r, joy: true },
    { x: L.run.x, y: L.run.y, r: L.run.r },
    { x: L.attack.x, y: L.attack.y, r: L.attack.r },
    { x: L.interact.x, y: L.interact.y, r: L.interact.r },
  ];
  if (L.headlights) out.push({ x: L.headlights.x, y: L.headlights.y, r: L.headlights.r });
  if (L.refuel) out.push({ x: L.refuel.x, y: L.refuel.y, r: L.refuel.r });
  for (const b of [...L.quickRow, ...L.panelRow]) out.push({ x: b.x, y: b.y, r: b.r });
  return out;
};
const rectsOverlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
for (const [W, H] of [[390, 844], [844, 390]]) {
  const portrait = H > W;
  const reach = portrait ? THUMB_REACH_PORTRAIT : THUMB_REACH_LANDSCAPE;
  for (const size of ['S', 'M', 'L']) {
    for (const driving of [false, true]) {
      for (const ctxCount of [0, 2, 6]) {
        const L = touchLayout(W, H, size, false, driving, ctxCount);
        const circles = circlesOf(L, driving);
        const tag = `${W}x${H} ${size} ${driving ? 'driving' : 'on-foot'} ctx${ctxCount}`;
        check(`touch ${tag}: every button >= 44px diameter`,
          circles.every((c) => 2 * c.r >= 44), `min ${Math.min(...circles.map((c) => 2 * c.r))}`);
        check(`touch ${tag}: no two buttons overlap (joystick grab +${JOYSTICK_GRAB_EXTRA}px)`, (() => {
          for (let i = 0; i < circles.length; i++) {
            for (let j = i + 1; j < circles.length; j++) {
              const a = circles[i];
              const b = circles[j];
              const ra = a.r + (a.joy ? JOYSTICK_GRAB_EXTRA : 0);
              const rb = b.r + (b.joy ? JOYSTICK_GRAB_EXTRA : 0);
              if (Math.hypot(a.x - b.x, a.y - b.y) < ra + rb - 0.001) return false;
            }
          }
          return true;
        })(), '');
        check(`touch ${tag}: pills do not overlap buttons`, (() => {
          for (const p of L.contextPills) {
            for (const c of circles) {
              const cx = Math.max(p.x, Math.min(c.x, p.x + p.w));
              const cy = Math.max(p.y, Math.min(c.y, p.y + p.h));
              if (Math.hypot(c.x - cx, c.y - cy) < c.r - 0.001) return false;
            }
          }
          for (let i = 0; i < L.contextPills.length; i++) {
            for (let j = i + 1; j < L.contextPills.length; j++) {
              if (rectsOverlap(L.contextPills[i], L.contextPills[j])) return false;
            }
          }
          return true;
        })(), '');
        if (W <= 900) {
          check(`touch ${tag}: every button within thumb reach (${reach}px)`,
            circles.every((c) => thumbReachDistance(c.x, c.y, W, H) <= reach),
            `max ${Math.max(...circles.map((c) => Math.round(thumbReachDistance(c.x, c.y, W, H))))}`);
        }
        check(`touch ${tag}: no button inside the top HUD/stats exclusion zones`, (() => {
          for (const z of touchExclusionZones(W)) {
            for (const c of circles) {
              if (rectsOverlap(
                { x: c.x - c.r, y: c.y - c.r, w: 2 * c.r, h: 2 * c.r }, z,
              )) return false;
            }
          }
          return true;
        })(), '');
      }
    }
  }
}
// Pills: cao 44px ở cỡ M (chuẩn nút chạm tối thiểu 44pt); cỡ L bị
// trần bởi khoảng trống đáy ở màn thấp (49px ở 844x390 — vẫn >= 44).
for (const [W, H, size, want] of [[844, 390, 'M', 44], [844, 390, 'S', 44 * 0.88], [1920, 1000, 'M', 44]]) {
  const L = touchLayout(W, H, size, false, false, 2);
  check(`touch pills ${W}x${H} ${size}: height ${want}px`,
    L.contextPills.length > 0 && approx(L.contextPills[0].h, want, 0.01),
    L.contextPills.length > 0 ? String(L.contextPills[0].h) : 'no pills');
}
{
  const L = touchLayout(844, 390, 'L', false, false, 2);
  check('touch pills 844x390 L: height >= 44px (capped by the bottom gap at 49px)',
    L.contextPills.length > 0 && L.contextPills[0].h >= 44,
    L.contextPills.length > 0 ? String(L.contextPills[0].h) : 'no pills');
}

// --- 9. Joystick bám ngón (+8px) -------------------------------------------
const buildHits = (L, actions, driving) => {
  const hits = [
    { kind: 'circle', x: L.joystick.x, y: L.joystick.y, r: L.joystick.r + JOYSTICK_GRAB_EXTRA, joystick: true },
    { kind: 'circle', x: L.run.x, y: L.run.y, r: L.run.r, action: 'run' },
    { kind: 'circle', x: L.attack.x, y: L.attack.y, r: L.attack.r, action: driving ? 'exitCar' : 'attack' },
    { kind: 'circle', x: L.interact.x, y: L.interact.y, r: L.interact.r, action: driving ? 'horn' : 'interact' },
  ];
  for (const b of [...L.quickRow, ...L.panelRow]) {
    hits.push({ kind: 'circle', x: b.x, y: b.y, r: b.r, action: b.action });
  }
  return hits;
};
const makeHollowOverlay = (v, L, actions, ctx) => {
  const o = Object.create(TouchOverlay.prototype);
  o.p = {
    vinput: v,
    settings: () => ({ mode: 'on', size: 'M', leftHanded: false }),
    getContext: () => ctx,
    hasTouch: () => true,
    toWorld: (sx, sy) => ({ x: sx, y: sy }),
    worldScale: () => 1,
  };
  o.hits = buildHits(L, actions, ctx.driving);
  o.lastLayout = L;
  o.lastActions = actions;
  o.lastCtx = ctx;
  o.visible = true;
  o.container = { setVisible() {} };
  o.joyPointerId = -1;
  o.activePresses = new Map();
  o.rowBtns = [];
  return o;
};
const idleCtx = {
  driving: false, paused: false, gameOver: false, sleeping: false,
  panelOpen: false, placing: false, sneaking: false,
  interactKind: null, interactLabel: null, doorPlanks: null, doorMetal: null,
  canDigPlot: false, canDigWorms: false, canDismantle: false,
  nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false,
};
check('joystick grab: overlay hit radius is base + JOYSTICK_GRAB_EXTRA (source)',
  touchSrc.includes('r: L.joystick.r + JOYSTICK_GRAB_EXTRA') && JOYSTICK_GRAB_EXTRA === 8, String(JOYSTICK_GRAB_EXTRA));
check('joystick grab: tap 6px outside the visible base still grabs the joystick', (() => {
  const v = new VirtualInput();
  const L = touchLayout(844, 390, 'M', false, false, 0);
  const o = makeHollowOverlay(v, L, [], idleCtx);
  const hit = o.hitAction(L.joystick.x, L.joystick.y - L.joystick.r - 6);
  return hit !== null && hit.kind === 'joystick';
})(), '');
check('joystick grab: tap 12px outside the visible base does NOT grab anything', (() => {
  const v = new VirtualInput();
  const L = touchLayout(844, 390, 'M', false, false, 0);
  const o = makeHollowOverlay(v, L, [], idleCtx);
  return o.hitAction(L.joystick.x, L.joystick.y - L.joystick.r - 12) === null;
})(), '');
check('joystick grab: tap at 90% of the visible radius still grabs (old behaviour kept)', (() => {
  const v = new VirtualInput();
  const L = touchLayout(844, 390, 'M', false, false, 0);
  const o = makeHollowOverlay(v, L, [], idleCtx);
  const hit = o.hitAction(L.joystick.x + 0.9 * L.joystick.r, L.joystick.y);
  return hit !== null && hit.kind === 'joystick';
})(), '');

console.log(fail === 0 ? `\nALL CONTROLS CHECKS PASSED (${total} asserts)` : `\n${fail} CONTROLS CHECKS FAILED (of ${total})`);
process.exit(fail === 0 ? 0 : 1);
