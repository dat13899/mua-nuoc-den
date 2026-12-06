// GĐ49 self-check (node, no browser): 2 small UI bugs + 1 key-table
// verification from the 2026-12-06 eye-check.
// (1) Paper-map Close button: the old code ALREADY had a pointerdown
//     handler and `.setInteractive({ useHandCursor: true })`, and
//     closeWorldMap() itself is correct (destroys the panel). No other
//     interactive object sits over the button: the map `hit` rect starts
//     at py+74 (button top py+10, padded bottom py+44 at most), the icon
//     row starts at py+42, the touch overlay is a manual hit-test (not
//     interactive), and every other overlay is closed when the map opens.
//     So a click dead-centre on the label should have worked — the most
//     likely failure is the tiny target (~72x22px): a click a few px low
//     lands on an icon button, whose handler closes AND re-opens the map
//     immediately (looks exactly like "Close does nothing"), and a click
//     a few px elsewhere lands on dead panel background. The fix gives
//     the button an explicit 12px-padded hit area (~96x46px target);
//     the padding overlapping the icon row still belongs to the icons
//     (they are added later, so topOnly sends those clicks to them).
// (2) Narrow landscape walking layout: check_mobile only swept
//     844x390+ viewports, so 500-778x390 walking layouts were never
//     checked — at 500x390 Uống overlapped CHẠY in every size. The fix
//     (touch.ts) gives the panel row a real 4px gap from CHẠY, hides
//     row buttons that cannot fit (still reachable via keyboard /
//     inventory), and moves Ăn/Uống to the bottom band only when they
//     fit. This sweep re-checks those widths while WALKING (driving at
//     these widths is owned by check_carexit, incl. its grid-case floor
//     of 56px for the driving pair — check_mobile's 73px L floor does
//     not apply there, so it is NOT re-applied here).
// (3) Key table: the eye-check reported the menu saying "M: Bản đồ"
//     while P opens the map. controls.ts is the single source of truth:
//     P = Bản đồ giấy & Ghi chú, M = Câu dây xe khóa. The check asserts
//     that and that no "M: Bản đồ" string exists anywhere in the
//     key-table sources or the scenes.
// Run: node scripts/check_uifix49.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';

const out = __checkJoin(__checkTmpdir(), 'uifix49-bundle.mjs');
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

const { touchLayout, touchExclusionZones, estimateTextWidth, TOUCH_ACTION_LABEL } = M;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const inBounds = (c, W, H) => c.x - c.r >= -0.5 && c.x + c.r <= W + 0.5 && c.y - c.r >= -0.5 && c.y + c.r <= H + 0.5;

// ---------------------------------------------------------------- (1) map Close button
const sceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const omStart = sceneSrc.indexOf('private openWorldMap');
const om = sceneSrc.slice(omStart, omStart + 4500);
const closeIdx = om.indexOf("'Đóng (P)'");
check(
  '(1) close button has an explicit padded hit area',
  closeIdx >= 0 &&
    /closeBtn\.setInteractive\(\{\s*hitArea: new Phaser\.Geom\.Rectangle\(-12, -12, closeBtn\.width \+ 24, closeBtn\.height \+ 24\),\s*hitAreaCallback: Phaser\.Geom\.Rectangle\.Contains/.test(
      om.slice(closeIdx, closeIdx + 1200),
    ),
  'no padded setInteractive after the close label',
);
check(
  '(1) close button pointerdown closes the map',
  /closeBtn\.on\('pointerdown', \(\) => this\.closeWorldMap\(\)\)/.test(om),
  'handler missing',
);
{
  // Geometry from the source constants: map `hit` rect top (py+74) must
  // stay below the close button's padded bottom (top py+10 + a generous
  // 30px button height + 12px padding = py+52).
  const mapRectY = Number((om.match(/const mapRect = \{ x: px \+ 14, y: py \+ (\d+)/) || [])[1]);
  const btnY = Number((om.match(/\.text\(px \+ pw - 14, py \+ (\d+), 'Đóng \(P\)'/) || [])[1]);
  const pad = Number((om.match(/Rectangle\(-(\d+), -(\d+), closeBtn\.width \+ 24/) || [])[1]);
  check(
    '(1) map hit rect starts below the padded close button',
    Number.isFinite(mapRectY) && Number.isFinite(btnY) && Number.isFinite(pad) &&
      mapRectY > btnY + 30 + pad,
    `mapRect y=py+${mapRectY}, button y=py+${btnY}, pad=${pad}`,
  );
}
{
  // The icon row is added AFTER the close button, so topOnly sends a
  // click on an icon to the icon (whose handler closes+reopens the map
  // — the trap that made a near-miss look like "Close does nothing").
  const iconIdx = om.indexOf('const pickIcons');
  check(
    '(1) icon row is added after the close button (topOnly order)',
    closeIdx >= 0 && iconIdx > closeIdx,
    `close@${closeIdx} icons@${iconIdx}`,
  );
  check(
    '(1) icon buttons close+reopen the map (documented trap)',
    /this\.closeWorldMap\(\);\s*this\.openWorldMap\(\);/.test(om.slice(iconIdx, iconIdx + 1200)),
    'icon handler does not close+reopen',
  );
}
check(
  '(1) P key toggles the paper map',
  /if \(this\.keyJustDown\('P'\)\) \{\s*if \(this\.worldMapOpen\) this\.closeWorldMap\(\);\s*else if \(!this\.anyPanelOpen\(\)\) this\.openWorldMap\(\);/.test(
    sceneSrc,
  ),
  'no P toggle in MapScene',
);

// ---------------------------------------------------------------- (2) narrow walking layout
// Same rules as check_mobile's layoutOk (4px clearance between every
// pair of round buttons, in bounds, minimum diameters, no overlap with
// the HUD/stats zones, pills in bounds + clearing every button/zone +
// label fitting, at least one pill when a context action exists).
const minDiam = {
  S: { joystick: 112, run: 56, attack: 84, interact: 73, row: 56 },
  M: { joystick: 128, run: 64, attack: 96, interact: 84, row: 64 },
  L: { joystick: 147, run: 73, attack: 110, interact: 96, row: 64 },
};
const pillActions = [
  'barricade', 'unbarricade', 'digPlot', 'digWorms', 'dismantle',
  'trunk', 'repair', 'hotwire', 'siphon', 'place', 'cancelPlace',
];
function layoutProblems(W, H, size, left, driving, ctxCount) {
  const L = touchLayout(W, H, size, left, driving, ctxCount);
  const problems = [];
  const circles = [
    ['joystick', L.joystick], ['run', L.run], ['attack', L.attack],
    ['interact', L.interact],
    ...[...L.quickRow, ...L.panelRow].map((b) => [b.action, b]),
  ];
  if (L.headlights) circles.push(['headlights', L.headlights]);
  if (L.refuel) circles.push(['refuel', L.refuel]);
  for (const [name, c] of circles) {
    if (!inBounds(c, W, H)) problems.push(`${name} out of bounds`);
    const kind =
      name === 'joystick' ? 'joystick' : name === 'run' ? 'run'
      : name === 'attack' ? 'attack' : name === 'interact' ? 'interact' : 'row';
    if (2 * c.r < minDiam[size][kind] - 0.5) {
      problems.push(`${name} diameter ${(2 * c.r).toFixed(1)}px < ${minDiam[size][kind]}px`);
    }
    for (const z of touchExclusionZones(W)) {
      const nx = Math.max(z.x, Math.min(c.x, z.x + z.w));
      const ny = Math.max(z.y, Math.min(c.y, z.y + z.h));
      if (Math.hypot(c.x - nx, c.y - ny) < c.r - 0.5) problems.push(`${name} overlaps HUD/stats zone`);
    }
  }
  for (let i = 0; i < circles.length; i++) {
    for (let j = i + 1; j < circles.length; j++) {
      const [na, a] = circles[i];
      const [nb, b] = circles[j];
      if (dist(a, b) < a.r + b.r + 4 - 0.5) {
        problems.push(`${na} overlaps ${nb} ${(a.r + b.r + 4 - dist(a, b)).toFixed(1)}px`);
      }
    }
  }
  for (const p of L.contextPills) {
    if (p.x < -0.5 || p.x + p.w > W + 0.5 || p.y < -0.5 || p.y + p.h > H + 0.5) {
      problems.push('pill out of bounds');
    }
    for (const [name, c] of circles) {
      const nx = Math.max(p.x, Math.min(c.x, p.x + p.w));
      const ny = Math.max(p.y, Math.min(c.y, p.y + p.h));
      if (Math.hypot(c.x - nx, c.y - ny) < c.r - 0.5) problems.push(`pill overlaps ${name}`);
    }
    for (const z of touchExclusionZones(W)) {
      if (p.x < z.x + z.w && p.x + p.w > z.x && p.y < z.y + z.h && p.y + p.h > z.y) {
        problems.push('pill overlaps HUD/stats zone');
      }
    }
    for (const a of pillActions) {
      const label = TOUCH_ACTION_LABEL[a];
      if (estimateTextWidth(label, 10) > p.w - 4 + 0.5) {
        problems.push(`pill label "${label}" (${estimateTextWidth(label, 10).toFixed(1)}px at 10px) wider than pill (${(p.w - 4).toFixed(1)}px)`);
        break;
      }
    }
  }
  for (let i = 0; i < L.contextPills.length; i++) {
    for (let j = i + 1; j < L.contextPills.length; j++) {
      const a = L.contextPills[i];
      const b = L.contextPills[j];
      if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) {
        problems.push('pill overlaps pill');
      }
    }
  }
  if (L.contextPills.length > ctxCount) problems.push('more pills than context actions');
  if (!driving && ctxCount > 0 && L.contextPills.length === 0) {
    problems.push('no pill for a context action');
  }
  return problems;
}
{
  // The reported bug, named: at 500x390 walking, Uống must never
  // overlap CHẠY (and Ăn must never overlap CHẠY / Tạm dừng) — whether
  // the quick button is placed or hidden.
  let bad = 0;
  let detail = '';
  for (const size of ['S', 'M', 'L']) {
    for (const left of [false, true]) {
      const L = touchLayout(500, 390, size, left, false, 0);
      const run = L.run;
      for (const b of L.quickRow) {
        if (b.action === 'eat' || b.action === 'drink') {
          if (dist(b, run) < b.r + run.r + 4 - 0.5) {
            bad++;
            if (!detail) detail = `500x390 ${size}${left ? ' LH' : ''}: ${b.action} overlaps run`;
          }
        }
      }
      for (const b of L.panelRow) {
        if (b.action === 'pause') {
          const eat = L.quickRow.find((q) => q.action === 'eat');
          if (eat && dist(eat, b) < eat.r + b.r + 4 - 0.5) {
            bad++;
            if (!detail) detail = `500x390 ${size}${left ? ' LH' : ''}: eat overlaps pause`;
          }
        }
      }
    }
  }
  check('(2) 500x390 walking: Uống/Ăn never overlap CHẠY/Tạm dừng', bad === 0, detail || `${bad} overlaps`);
}
{
  let sweepBad = 0;
  let sweepDetail = '';
  let sweepTotal = 0;
  for (const W of [500, 600, 650, 700, 778, 844]) {
    for (const size of ['S', 'M', 'L']) {
      for (const left of [false, true]) {
        for (const ctx of [0, 6]) {
          sweepTotal++;
          const problems = layoutProblems(W, 390, size, left, false, ctx);
          if (problems.length) {
            sweepBad++;
            if (!sweepDetail) {
              sweepDetail = `${W}x390 ${size}${left ? ' LH' : ''} ctx${ctx}: ${problems.join(' | ')}`;
            }
          }
        }
      }
    }
  }
  check(
    `(2) narrow walking sweep 500-844x390 S/M/L both hands ctx 0/6 clean`,
    sweepBad === 0,
    `${sweepBad}/${sweepTotal} bad (${sweepDetail})`,
  );
}

// ---------------------------------------------------------------- (3) key table
const controlsSrc = readFileSync('src/controls.ts', 'utf8');
const rows = [
  ...controlsSrc.matchAll(/key: '([A-Z])', codes: \[[^\]]*\], action: '([^']*)', ctx: '([^']*)'/g),
].map((m) => ({ key: m[1], action: m[2], ctx: m[3] }));
check('(3) controls.ts has a world-context P row', rows.some((r) => r.key === 'P' && r.ctx === 'world'), 'no world P row');
{
  const pWorld = rows.find((r) => r.key === 'P' && r.ctx === 'world');
  check(
    '(3) P = Bản đồ giấy (world context)',
    !!pWorld && pWorld.action.includes('Bản đồ'),
    pWorld ? pWorld.action : 'no row',
  );
  const mWorld = rows.find((r) => r.key === 'M' && r.ctx === 'world');
  check(
    '(3) M = Câu dây xe khóa (world context)',
    !!mWorld && mWorld.action.includes('Câu dây') && !mWorld.action.includes('Bản đồ'),
    mWorld ? mWorld.action : 'no row',
  );
  const mMap = rows.filter((r) => r.key === 'M' && r.action.includes('Bản đồ'));
  check('(3) no M row anywhere maps to Bản đồ', mMap.length === 0, `${mMap.length} M->map rows`);
}
for (const f of ['src/controls.ts', 'src/scenes/MenuScene.ts', 'src/scenes/MapScene.ts']) {
  const src = readFileSync(f, 'utf8');
  check(`(3) no literal "M: Bản đồ" in ${f}`, !src.includes('M: Bản đồ'), 'string present');
}

console.log(fail ? `\nUIFIX49 CHECKS FAILED (${fail}/${total})` : `\nALL UIFIX49 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
