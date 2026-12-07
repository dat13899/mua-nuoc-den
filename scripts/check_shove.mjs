// fix-shove self-check (node, no browser): Space (Xô) phải hiện ra ngoài —
// trong bảng phím (src/controls.ts, 43 -> 44 hàng), trong hint bar
// (src/uilayout.ts), và nút Xô trên cảm ứng (src/touch.ts, qua phím ảo
// Space — KHÔNG sửa MapScene.ts). Hành vi xô sẵn có (tỉ lệ ngã, thời
// gian ngã, giẫm kết liễu) giữ nguyên. Fail-on-old: FAIL trên master
// 63694bf (không có dòng Space, không có nút Xô). Run: node scripts/check_shove.mjs
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'shove-bundle.mjs');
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const {
  PC_CONTROL_ROWS, TOUCH_CONTROL_ROWS, controlLines, controlLineCount,
  hintBarText, estimateTextWidth, fitFontSize,
  TOUCH_ACTION_KEY, TOUCH_ACTION_LABEL, TOUCH_ACTION_HELD,
  VirtualInput, touchLayout, touchExclusionZones,
  thumbReachFor, thumbReachDistance,
  shoveOutcome, stompDamage,
} = M;

const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const controlsSrc = readFileSync('src/controls.ts', 'utf8');

// --- 1. Bảng phím: Space trong controls.ts (41 -> 42 hàng) ---------------
const spaceRow = PC_CONTROL_ROWS.find((r) => r.codes.includes('SPACE'));
check('controls: PC table has 44 rows (43 on master + Space)',
  PC_CONTROL_ROWS.length === 44, String(PC_CONTROL_ROWS.length));
check('controls: Space row is in group Chiến đấu, action Xô ngã zombie',
  !!spaceRow && spaceRow.group === 'Chiến đấu' && spaceRow.action === 'Xô ngã zombie' &&
  spaceRow.key === 'Space' && spaceRow.ctx === 'world',
  JSON.stringify(spaceRow));
check('controls: Space is used exactly once (no code sharing to declare)',
  PC_CONTROL_ROWS.filter((r) => r.codes.includes('SPACE')).length === 1, '');
check('controls: R row is reload-only (fix-interact-loot changed it after fix-shove)',
  PC_CONTROL_ROWS.some((r) => r.key === 'R' && r.action === 'Nạp đạn / Thông nòng'),
  'R row is not reload-only');
check('controls: Controls/Help render Space from the table (no hard-code)',
  controlLines(true).some((l) => l === 'Space — Xô ngã zombie') &&
  controlLineCount(true) === PC_CONTROL_ROWS.length + 6 + 1 + TOUCH_CONTROL_ROWS.length,
  controlLines(true).filter((l) => l.includes('Space')).join(' | '));
check('controls: touch tab lists the Xô button',
  TOUCH_CONTROL_ROWS.some((r) => r.key === 'Xô' && r.action.includes('Space')),
  JSON.stringify(TOUCH_CONTROL_ROWS.filter((r) => r.key === 'Xô')));
check('controls: Space row source line is the only Space addition in controls.ts',
  (controlsSrc.match(/codes: \['SPACE'\]/g) || []).length === 1, '');

// --- 2. Hint bar: Space xô + Click phải ngắm ------------------------------
const hintFootFull = hintBarText(false, false, 1396);
const hintFootCompact = hintBarText(false, false, 844);
const hintGunFull = hintBarText(false, true, 1396);
const hintGunCompact = hintBarText(false, true, 844);
const hintDriving = hintBarText(true, false, 1396);
check('hint: full on-foot line contains "Space xô"',
  hintFootFull.includes('Space xô'), hintFootFull);
check('hint: compact on-foot line contains "Space xô"',
  hintFootCompact.includes('Space xô'), hintFootCompact);
check('hint: full gun line contains "Space xô"',
  hintGunFull.includes('Space xô'), hintGunFull);
check('hint: compact gun line contains "Space xô"',
  hintGunCompact.includes('Space xô'), hintGunCompact);
check('hint: full lines contain "Click phải ngắm" (aim with right mouse)',
  hintFootFull.includes('Click phải ngắm') && hintGunFull.includes('Click phải ngắm'),
  `${hintFootFull} // ${hintGunFull}`);
check('hint: driving line unchanged (no shove while driving)',
  hintDriving === 'W ga · S phanh/lùi · A/D lái · E xuống xe · L đèn pha · F đổ xăng · I túi đồ',
  hintDriving);
check('hint: full on-foot line fits a >=1280px screen (<=1200px at 14px)',
  estimateTextWidth(hintFootFull, 14) <= 1200, `${estimateTextWidth(hintFootFull, 14).toFixed(0)}px`);
check('hint: full gun line fits a 1396px screen (<=1370px at 14px)',
  estimateTextWidth(hintGunFull, 14) <= 1370, `${estimateTextWidth(hintGunFull, 14).toFixed(0)}px`);
check('hint: compact on-foot line fits an 844px phone screen (<=820px at 14px)',
  estimateTextWidth(hintFootCompact, 14) <= 820, `${estimateTextWidth(hintFootCompact, 14).toFixed(0)}px`);
check('hint: compact gun line fits an 844px phone screen (<=820px at 14px)',
  estimateTextWidth(hintGunCompact, 14) <= 820, `${estimateTextWidth(hintGunCompact, 14).toFixed(0)}px`);

// --- 3. Nút Xô cảm ứng: map phím ảo + nhãn + nhấn cạnh --------------------
check('touch: shove maps to virtual SPACE (same key MapScene already reads)',
  TOUCH_ACTION_KEY.shove === 'SPACE', String(TOUCH_ACTION_KEY.shove));
check('touch: shove label is "Xô" and fits its button at every size',
  TOUCH_ACTION_LABEL.shove === 'Xô' &&
  ['S', 'M', 'L'].every((sz) => {
    const r = 32 * (sz === 'S' ? 0.875 : sz === 'M' ? 1 : 1.15);
    return fitFontSize('Xô', 13 * (r / 26), 2 * r - 6) >= 9;
  }), JSON.stringify(TOUCH_ACTION_LABEL.shove));
check('touch: shove is edge-press (not held) — one shove per tap',
  TOUCH_ACTION_HELD.shove === false, String(TOUCH_ACTION_HELD.shove));
check('touch: overlay draws the shove button + adds its screen-space hit',
  touchSrc.includes('shoveBtn') && touchSrc.includes('shoveLabel') &&
  touchSrc.includes("action: 'shove'") &&
  touchSrc.includes("if (action === 'shove') return this.shoveBtn;"),
  'overlay wiring missing');
check('touch: overlay does NOT add a raw MapScene shove call (virtual key only)',
  !touchSrc.includes('this.shove(') && !touchSrc.includes('.shove()'), '');

// --- 4. Layout nút Xô: hiện khi đi bộ, ẩn khi lái / khi không vừa --------
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function shoveOk(W, H, size, leftHanded, driving, ctxCount) {
  const L = touchLayout(W, H, size, leftHanded, driving, ctxCount);
  const problems = [];
  if (driving) {
    if (L.shove !== null) problems.push('shove shown while driving');
    return problems;
  }
  if (!L.shove) return ['shove missing while on foot'];
  const s = L.shove;
  if (s.x - s.r < -0.5 || s.x + s.r > W + 0.5 || s.y - s.r < -0.5 || s.y + s.r > H + 0.5) problems.push('shove oob');
  const circles = [L.joystick, L.run, L.attack, L.interact,
    ...[...L.quickRow, ...L.panelRow].map((b) => ({ x: b.x, y: b.y, r: b.r }))];
  if (L.headlights) circles.push(L.headlights);
  if (L.refuel) circles.push(L.refuel);
  for (const c of circles) {
    if (dist(s, c) < s.r + c.r + 4 - 0.5) problems.push(`shove overlaps (${c.x.toFixed(0)},${c.y.toFixed(0)})`);
  }
  for (const z of touchExclusionZones(W)) {
    const nx = Math.max(z.x, Math.min(s.x, z.x + z.w));
    const ny = Math.max(z.y, Math.min(s.y, z.y + z.h));
    if (Math.hypot(s.x - nx, s.y - ny) < s.r - 0.5) problems.push('shove overlaps HUD/stats zone');
  }
  for (const p of L.contextPills) {
    const nx = Math.max(p.x, Math.min(s.x, p.x + p.w));
    const ny = Math.max(p.y, Math.min(s.y, p.y + p.h));
    if (Math.hypot(s.x - nx, s.y - ny) < s.r - 0.5) problems.push('shove overlaps a context pill');
  }
  // Thumb reach on phones (same rule as check_mobile layoutOk).
  const isPhone = (W === 844 && H === 390) || (W === 390 && H === 844);
  if (isPhone && thumbReachDistance(s.x, s.y, W, H) > thumbReachFor(L.portrait)) {
    problems.push('shove out of thumb reach');
  }
  if (2 * s.r < 56 - 0.5) problems.push(`shove diameter ${(2 * s.r).toFixed(1)}px < 56px thumb minimum`);
  return problems;
}
const L_isPortrait = (W, H) => H > W;
for (const [W, H, name] of [[844, 390, 'phone landscape'], [390, 844, 'phone portrait'], [1396, 881, 'desktop'], [1920, 1000, 'desktop wide']]) {
  for (const size of ['S', 'M', 'L']) {
    for (const lh of [false, true]) {
      // 844x390 size L landscape has no free >=56px spot (HUD bottom 210
      // vs run top ~266 = 55.6px window; brute-forced) — shove hides
      // there by design; every other combo must show it.
      const expectHidden = W === 844 && H === 390 && size === 'L' && !L_isPortrait(W, H);
      const L = touchLayout(W, H, size, lh, false, 6);
      const problems = expectHidden
        ? (L.shove === null ? [] : ['shove should hide at 844x390 L landscape'])
        : shoveOk(W, H, size, lh, false, 6);
      check(`layout ${name} ${W}x${H} ${size} ${lh ? 'left' : 'right'}-handed on foot ctx6: shove ${expectHidden ? 'hidden by design' : 'placed, no overlap'}`,
        problems.length === 0, problems.join('; '));
    }
  }
}
check('layout: shove hidden while driving (all sizes, phone landscape)',
  ['S', 'M', 'L'].every((sz) => touchLayout(844, 390, sz, false, true, 0).shove === null),
  'shove shown while driving');
check('layout: shove hidden while driving (portrait)',
  ['S', 'M', 'L'].every((sz) => touchLayout(390, 844, sz, false, true, 0).shove === null),
  'shove shown while driving');
check('layout: landscape shove sits above CHẠY (same x, on top)',
  (() => {
    const L = touchLayout(844, 390, 'M', false, false, 0);
    return !!L.shove && approx(L.shove.x, L.run.x) && L.shove.y + L.shove.r <= L.run.y - L.run.r;
  })(), JSON.stringify(touchLayout(844, 390, 'M', false, false, 0).shove));
check('layout: portrait shove sits left of TƯƠNG TÁC (same y)',
  (() => {
    const L = touchLayout(390, 844, 'M', false, false, 0);
    return !!L.shove && approx(L.shove.y, L.interact.y) && L.shove.x + L.shove.r <= L.interact.x - L.interact.r;
  })(), JSON.stringify(touchLayout(390, 844, 'M', false, false, 0).shove));
check('layout: left-handed mirrors the shove button',
  (() => {
    for (const [W, H] of [[844, 390], [390, 844], [1920, 1000]]) {
      for (const size of ['S', 'M', 'L']) {
        const a = touchLayout(W, H, size, false, false, 0);
        const b = touchLayout(W, H, size, true, false, 0);
        if ((a.shove === null) !== (b.shove === null)) return false;
        if (a.shove && b.shove &&
          (!approx(a.shove.x + b.shove.x, W) || !approx(a.shove.y, b.shove.y) || !approx(a.shove.r, b.shove.r))) return false;
      }
    }
    return true;
  })(), '');

// --- 5. Đường đi thật: tap Xô -> phím ảo Space -> MapScene đọc được ------
check('wiring: a tap on the shove button presses virtual SPACE once (edge)',
  (() => {
    const v = new VirtualInput();
    const L = touchLayout(844, 390, 'M', false, false, 0);
    if (!L.shove) return false;
    // Press/release exactly like TouchOverlay.pressButton/releaseButton.
    v.pressKey(TOUCH_ACTION_KEY.shove);
    const edge = v.justPressed('SPACE');
    const edgeAgain = v.justPressed('SPACE');
    v.releaseKey(TOUCH_ACTION_KEY.shove);
    return edge === true && edgeAgain === false && v.isHeld('SPACE') === false;
  })(), '');
check('wiring: MapScene still triggers shove() on keyJustDown SPACE',
  mapSceneSrc.includes("keyJustDown('SPACE')") && mapSceneSrc.includes('this.shove()'),
  'SPACE trigger missing in MapScene');
check('wiring: MapScene still registers SPACE in addKeys',
  (mapSceneSrc.match(/addKeys\(\s*'([^']+)'/) || [])[1]?.split(',').includes('SPACE') === true,
  'SPACE not in addKeys');
check('wiring: touch.ts never calls a shove method directly (virtual key only)',
  !touchSrc.includes('this.shove(') && !touchSrc.includes('.shove('),
  'direct shove call in touch.ts');

// --- 6. Hành vi xô giữ nguyên (tỉ lệ ngã / thời gian ngã / giẫm) -----------
check('shove: shambler base knockdown is still 68% (str 0)',
  shoveOutcome(0, 'shambler', () => 0.67).knockedDown === true &&
  shoveOutcome(0, 'shambler', () => 0.68).knockedDown === false &&
  shoveOutcome(0, 'shambler', () => 0.679).knockedDown === true,
  'knockdown chance changed');
check('shove: crawler 95% / runner 52% base unchanged (str 0)',
  shoveOutcome(0, 'crawler', () => 0.94).knockedDown === true &&
  shoveOutcome(0, 'crawler', () => 0.95).knockedDown === false &&
  shoveOutcome(0, 'runner', () => 0.51).knockedDown === true &&
  shoveOutcome(0, 'runner', () => 0.52).knockedDown === false,
  'type chances changed');
check('shove: knockdown is still 2.6s at str 0',
  shoveOutcome(0, 'shambler', () => 0).knockdownSec === 2.6,
  String(shoveOutcome(0, 'shambler', () => 0).knockdownSec));
check('shove: ground stomp is still 38+ dmg at str 0 (zero weapon wear)',
  stompDamage(0) === 38, String(stompDamage(0)));
check('shove: MapScene shove() still caps 2 zombies, 1.85m, 0.55s cooldown',
  mapSceneSrc.includes('if (shoved >= 2) break') &&
  mapSceneSrc.includes('if (d > 1.85) continue') &&
  mapSceneSrc.includes('this.attackCd = 0.55'),
  'shove() body changed');

unlinkSync(out);
console.log(`\n${total - fail}/${total} shove asserts passed`);
if (fail > 0) {
  console.log('ALL SHOVE CHECKS FAILED');
  process.exit(1);
}
console.log('ALL SHOVE CHECKS PASSED');
