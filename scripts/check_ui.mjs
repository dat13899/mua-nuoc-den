import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// UI/HUD readability self-check (node, no browser): bundles src/ui.ts
// and src/skills.ts / src/items.ts with esbuild and asserts the UI
// polish fixes — sans font with proper Vietnamese diacritics, minimum
// 14px text everywhere, no panel overflow (skills / stats / inventory /
// health), debug lines hidden by default (F9), HUD anchored to the
// corner, bottom hint bar, creation-screen swatch spacing + 2x preview,
// menu sizes/contrast, player scale + default zoom. Run: node scripts/check_ui.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'ui-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const {
  UI_FONT,
  UI_MIN_FONT_PX,
  HUD_FONT_PX,
  HUD_BG,
  HINT_FONT_PX,
  STATS_PANEL_W,
  STATS_BAR_W,
  STATS_BAR_H,
  STATS_ROW_H,
  STATS_FONT_PX,
  SKILLS_PANEL_W,
  SKILLS_ROW_H,
  SKILLS_FONT_PX,
  SKILLS_BAR_W,
  SKILLS_BAR_H,
  INV_PANEL_W,
  HEALTH_PANEL_W,
  PANEL_ROW_H,
  DEFAULT_ZOOM,
  PLAYER_DRAW_SCALE,
  ITEM_DEFS,
  SKILL_NAME,
} = M;

const mapScene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const creation = readFileSync('src/scenes/CreationScene.ts', 'utf8');
const menu = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const scenes = [mapScene, creation, menu];
// uiux-hud: the HUD line builders moved to src/uilayout.ts (the scene
// passes data, the module formats the lines) — the gameplay strings
// live there now, so diacritics / hint checks search both sources.
const uiLayout = readFileSync('src/uilayout.ts', 'utf8');
const hudSrc = mapScene + uiLayout;

// Conservative width estimate for 14px sans text: 7.5px per char
// (real average is ~6.8px, so this leaves margin).
const estW = (s) => s.length * 7.5;

// --- font: diacritics-safe sans stack, no monospace anywhere -------------
check('ui: font is a sans stack (Segoe UI / Roboto / Arial)', /Segoe UI/.test(UI_FONT) && /Roboto/.test(UI_FONT) && /Arial/.test(UI_FONT), UI_FONT);
check('ui: font has no monospace/Courier', !/monospace|Courier/i.test(UI_FONT), UI_FONT);
check('ui: minimum font size is 14px', UI_MIN_FONT_PX === 14, UI_MIN_FONT_PX);
for (const [name, src] of [['MapScene', mapScene], ['CreationScene', creation], ['MenuScene', menu]]) {
  check(`ui: no monospace fontFamily left in ${name}`, !/fontFamily:\s*['"]monospace['"]/.test(src) && !/Courier/.test(src), '');
  const sizes = [...src.matchAll(/fontSize:\s*'(\d+)px'/g)].map((m) => Number(m[1]));
  check(`ui: every fontSize in ${name} is >= 14px (${sizes.length} sites)`, sizes.length > 0 && sizes.every((s) => s >= 14), `min ${Math.min(...sizes)}`);
}

// --- top-left HUD: no debug by default, anchored, hint bar ----------------
check('hud: font >= 14px', HUD_FONT_PX >= 14, HUD_FONT_PX);
check('hud: backing is near-opaque (>= 0.85)', /rgba\(8,10,8,0\.9[0-9]\)/.test(HUD_BG), HUD_BG);
check('hud: debug overlay exists behind F9', mapScene.includes("keydown-F9") && mapScene.includes('this.debugHud'), '');
check('hud: debug lines only inside the debug block', (() => {
  const i = mapScene.indexOf('if (this.debugHud)');
  if (i < 0) return false;
  const before = mapScene.slice(0, i);
  // the default HUD lines are built before the debug block; strip
  // comments first (the explanatory comment above the block mentions FPS)
  const hudStart = before.lastIndexOf('const lines = [');
  const defBlock = before.slice(hudStart).replace(/\/\/.*/g, '');
  return !/FPS|Vị trí:|Nhà:/.test(defBlock) && /FPS/.test(mapScene.slice(i, i + 600));
})(), '');
check('hud: anchored to the true corner every frame',
  // Anchor fix: the container is placed through screenToUiPoint (the
  // camera zoom scales sf=0 objects about the viewport centre, so a
  // naive setPosition(HUD_X, HUD_Y) drifted to ~(247,132) at zoom 0.75).
  mapScene.includes('this.hud.setPosition(hudPt.x, hudPt.y)') &&
  mapScene.includes('screenToUiPoint(HUD_X, HUD_Y)'), '');
check('hud: gameplay lines carry diacritics', hudSrc.includes('Hồ Hoàng Cầu, Hà Nội') && hudSrc.includes('Đường:') && hudSrc.includes('Thời tiết:') && hudSrc.includes('Thân nhiệt'), '');
check('hud: bottom hint bar exists (on foot + driving)', mapScene.includes('this.hintText') && hudSrc.includes('WASD di chuyển') && hudSrc.includes('W ga · S phanh/lùi'), '');
check('hud: hint bar fits 1396px', estW('WASD di chuyển · Shift chạy · J chém · 1 ăn · 2 uống · E tương tác · I túi đồ · B chế tạo · H sức khỏe · L kỹ năng · C lén lút · Lăn chuột zoom') < 1396, '');
check('hud: hint bar font >= 14px', HINT_FONT_PX >= 14, HINT_FONT_PX);

// --- top-right stats panel: wide, left-aligned, height from content ------
check('stats: panel width >= 320px', STATS_PANEL_W >= 320, STATS_PANEL_W);
check('stats: bars >= 160x14px', STATS_BAR_W >= 160 && STATS_BAR_H >= 14, `${STATS_BAR_W}x${STATS_BAR_H}`);
check('stats: row height >= 24px, font >= 14px', STATS_ROW_H >= 24 && STATS_FONT_PX >= 14, `${STATS_ROW_H}/${STATS_FONT_PX}`);
check('stats: info text is left-aligned (no right-origin)', mapScene.includes('screenToUiPoint(px + 12, py + 12 + stats.length * STATS_ROW_H + 8)') && !/statsInfo[\s\S]{0,200}setOrigin\(1, 0\)/.test(mapScene), '');
check('stats: panel height computed from the real info lines', mapScene.includes('info.length * infoLineH'), '');
check('stats: longest info line fits the panel (worst counts)', (() => {
  const lines = [
    'Lính cứu hỏa  •  Nghề mộc cấp 10',
    'Đồ ăn: 99   Nước: 99',
    'Ván: 99 Đinh: 99 Phụ tùng: 99 Lốp dự: 99',
    'Túi: 37.0/37.0 kg  (NẶNG)   Xăng: 99 can',
    'Zombie giết: 999',
    'Zombie còn: 80/80',
    'Hạt: 99   Luống: 99',
    'Vết thương: 9 (CHẢY MÁU!)',
    'NHIỄM TRÙNG ZOMBIE!',
  ];
  const worst = Math.max(...lines.map(estW));
  return worst < STATS_PANEL_W - 24;
})(), '');

// --- skills panel: wide, wrapped descriptions, real close button ----------
check('skills: panel width >= 700px', SKILLS_PANEL_W >= 700, SKILLS_PANEL_W);
check('skills: rows 30px, font 14px, bars 140x14', SKILLS_ROW_H === 30 && SKILLS_FONT_PX === 14 && SKILLS_BAR_W === 140 && SKILLS_BAR_H === 14, `${SKILLS_ROW_H}/${SKILLS_FONT_PX}/${SKILLS_BAR_W}x${SKILLS_BAR_H}`);
check('skills: description column uses wordWrap', /wordWrap: \{ width: W - \(SKILLS_BAR_W \+ 10\) - 220 - 16 \}/.test(mapScene), '');
check('skills: real close button (not a bare X)', mapScene.includes("'Đóng [L]'") && !/this\.add\.text\(x0 \+ W - 12, y0 \+ 8, 'X'/.test(mapScene), '');
check('skills: footer is wrapped inside the panel', /wordWrap: \{ width: W - 32 \}/.test(mapScene), '');
check('skills: longest level-10 effect fits one line', (() => {
  // the fitness effect is the longest description in the panel
  const s = 'chạy mệt ít hơn 50%, hồi mệt nhanh 100%';
  return estW(s) < SKILLS_PANEL_W - 370 - 16;
})(), estW('chạy mệt ít hơn 50%, hồi mệt nhanh 100%'));
check('skills: all 17 skill names are real (no misread row; GĐ11 adds Aiming + Reloading, GĐ14 adds Electrical + Metalworking + Tailoring, GĐ15 adds Trapping)', Object.keys(SKILL_NAME).length === 17 && SKILL_NAME.lightfooted === 'Bước nhẹ' && SKILL_NAME.aiming === 'Ngắm bắn' && SKILL_NAME.reloading === 'Nạp đạn' && SKILL_NAME.electrical === 'Điện' && SKILL_NAME.metalworking === 'Kim khí' && SKILL_NAME.tailoring === 'May vá' && SKILL_NAME.trapping === 'Bẫy thú', JSON.stringify(SKILL_NAME));

// --- inventory / health panels --------------------------------------------
check('inv: panel width >= 680px', INV_PANEL_W >= 680, INV_PANEL_W);
check('health: panel width >= 680px', HEALTH_PANEL_W >= 680, HEALTH_PANEL_W);
check('inv: no English "Container" string left', !/'Container'/.test(mapScene) && mapScene.includes('Tủ chứa đồ'), '');
check('inv: row height 26px', PANEL_ROW_H === 26, PANEL_ROW_H);
// GĐ51: the Health panel now draws a weight line in the status area,
// so the layout call counts max(1, statuses) + 1 rows — the formula
// itself (204 + statusH + wounds*26) is unchanged.
// GĐ63: the panel grew a third medicine button row (beta / sleep /
// antidepressant), so the formula is now 234 + statusH + wounds*26,
// and the layout call counts the active-drug lines too
// (+ medLines.length).
// GĐ66: +1 more row for the always-shown clothing totals line
// ("Giữ ấm: X — Chống nước: Y%").
check('health: height fits content (no fixed 440)', !/const W = HEALTH_PANEL_W;\n\s*const H = 440/.test(mapScene) && mapScene.includes('healthPanelLayout(this.scale.height, Math.max(1, statuses.length) + 1 + 1 + (wLine ? 1 : 0) + (bLine ? 1 : 0) + (dLine ? 1 : 0) + medLines.length, wounds.length)') && uiLayout.includes('const fullH = 234 + statusH + Math.max(1, woundCount) * 26'), '');
check('health: footer split in two lines', mapScene.includes("'P giảm đau, T kháng sinh'") && !/Chuột: chọn vết thương.*P giảm đau, T kháng sinh/.test(mapScene), '');
check('inv: longest item label fits its 330px column', (() => {
  // worst case per item kind, mirroring itemLabel() exactly:
  // - guns show mag + jam OR condition when worn, never both (GĐ69:
  //   a jam only rolls below 50% condition, so (KẸT!) already says
  //   "worn"; the jammed form is the longer of the two) — no
  //   [Đang dùng] on guns (the HUD gun line carries that)
  // - other weapons show (100%) + [Đang dùng]; ammo shows its stack
  // - guns show mag + jam OR condition when worn, never both (GĐ82:
  //   the repair count is NOT on the label — the longest gun label
  //   already fills 38 of the 43 characters the 330px column fits)
  let worst = '';
  for (const def of Object.values(ITEM_DEFS)) {
    let s = `${def.name}  ${def.weight.toFixed(1)}kg`;
    if (def.stackable) s += '  (×99)';
    if (def.isGun) {
      s += `  (0/${def.magSize})  (KẸT!)`; // jammed form — longer than the worn (49%) form
    } else {
      if (def.kind === 'weapon') s += '  (100%)';
      if (def.shelfLifeMin) s += '  (Hơi ôi)';
      if (def.waterCap) s += '  (Nước 4/4)';
      // GĐ70: a worn rod shows its condition % (worst case 1%).
      if (def.id === 'fishing_rod') s += '  (1%)';
      // GĐ69: [Đang dùng] only ever appears on a melee weapon
      // (equippedWeapon is always a weapon — see equipSelected); the
      // old mirror added it to every non-gun def, which over-counted
      // food / books / misc items.
      if (def.kind === 'weapon') s += '  [Đang dùng]';
    }
    if (s.length > worst.length) worst = s;
  }
  return estW(worst) < 330;
})(), '');
check('inv: craft/cook/plot rows are 14px too', !/fontSize: '1[0-3]px'/.test(mapScene), '');

// --- character creation ----------------------------------------------------
check('creation: swatches 84px apart (labels cannot touch)', creation.includes('idx * 84') && !creation.includes('idx * 64'), '');
check('creation: colour labels centred under swatches', /setOrigin\(0\.5, 0\)/.test(creation), '');
check('creation: preview is 2x (was ~56px tall)', creation.includes('const PS = 2'), '');
check('creation: occupation descriptions wrap inside the column', creation.includes('wordWrap: { width: colW - 10 }'), '');
check('creation: trait descriptions are 14px', /t\.desc, \{\s*fontSize: '14px'/.test(creation), '');

// --- main menu --------------------------------------------------------------
check('menu: subtitle is 16px', /Sinh tồn zombie kiểu Project Zomboid — bản đồ thật Hồ Hoàng Cầu, Hà Nội', \{\s*fontSize: '16px'/.test(menu), '');
check('menu: footer note is 16px', /Chết là hết — lưu tự động mỗi giờ trong game; chết thì mất luôn bản lưu\.', \{\s*fontSize: '16px'/.test(menu), '');
check('menu: difficulty description is 14px', /difficultyById\(this\.difficulty\)\.desc, \{ fontSize: '14px'/.test(menu), '');
check('menu: unselected difficulty has a lighter backing', menu.includes("backgroundColor: sel ? '#3a5a7a' : '#3d3d3d'"), '');
check('menu: content column is ~800px wide, centred (colW/colX + fixed-size buttons)',
  // Menu-width fix: buttons are Text objects, so cx-200 only shifted the
  // column — the column is now colW = min(800, W-40) with setFixedSize.
  menu.includes('const colW = Math.min(800, W - 40);') &&
  menu.includes('const colX = Math.floor((W - colW) / 2);') &&
  menu.includes('b.setFixedSize(colW, 0);') && !menu.includes('cx - 200'), '');
check('menu: settings panel sits beside the column when there is room, else centred overlay (placePanel); help/controls use the shared Controls panel (renderControlsPanel, always a centred overlay with ✕ Đóng)',
  menu.includes('const placePanel = (panelW: number)') &&
  menu.includes('closeBtn(sx + panelW - 70, sy - 4, sp.side)') &&
  menu.includes('renderControlsPanel(c, mkText, false)') &&
  menu.includes('renderControlsPanel(c, mkText, true)') &&
  menu.includes("'✕ Đóng'"), '');

// --- player visibility ------------------------------------------------------
check('player: default zoom >= 0.7', DEFAULT_ZOOM >= 0.7, DEFAULT_ZOOM);
check('player: hero drawn larger than world scale (>= 1.2x)', PLAYER_DRAW_SCALE >= 1.2, PLAYER_DRAW_SCALE);
check('player: drawPlayer uses the scale', mapScene.includes('const S = PLAYER_DRAW_SCALE'), '');
check('player: on-screen height at default zoom is >= 24px', 28 * PLAYER_DRAW_SCALE * DEFAULT_ZOOM >= 24, `${28 * PLAYER_DRAW_SCALE * DEFAULT_ZOOM}px`);
check('player: zoom reset uses the same default', mapScene.includes('this.zoom = DEFAULT_ZOOM') && mapScene.includes('setZoom(DEFAULT_ZOOM)'), '');

unlinkSync(out);
console.log(fail === 0 ? '\nUI CHECK ALL OK' : `\nUI CHECK FAILED (${fail} failures)`);
process.exit(fail === 0 ? 0 : 1);
