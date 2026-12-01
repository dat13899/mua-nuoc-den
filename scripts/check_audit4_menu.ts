// Self-check sua loi audit 4 mang B (Menu + panel): khoa hoi quy — co che hint
// cuon do ca vung cuon con, phan tu .scroll-hint day du, footer Cai dat co dinh,
// an chat khi xay, an panel HUD khi mo ban do lon, tin chap toi tu mo chat.
// Chay: npx tsx scripts/check_audit4_menu.ts (chua noi vao npm run check — parent noi luc merge).
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);

const ui = read('src/ui.ts');
const game = read('src/game.ts');
const css = read('src/style.css');
const html = read('index.html');

// (1) Goc hint cuon: do ca vung cuon con, khong chi .modal-card.
must(ui, /private scrollableDescendants\(root: HTMLElement\): HTMLElement\[\]/, 'ui.ts phai co scrollableDescendants');
must(ui, /private hasMoreBelow\(el: HTMLElement\): boolean/, 'ui.ts phai co hasMoreBelow');
must(ui, /this\.scrollableDescendants\(card\)\.some\(\(el\) => this\.hasMoreBelow\(el\)\)/, 'refreshScrollHint phai do ca vung cuon con');
must(ui, /d\.addEventListener\('scroll', \(\) => this\.refreshScrollHint\(d\), \{ capture: true, passive: true \}\)/, 'openDialog phai lang nghe scroll capture tren dialog');
must(ui, /this\.refreshScrollHint\(this\.armoryDialog\);/, 'armory render phai cap nhat hint sau moi lan render');
must(ui, /show-lobby-scroll-hint/, 'openStartDialog phai co logic hint cuon lobby (.lobby-shell)');

// (2) Phan tu .scroll-hint: settings, armory, game-over, lobby (pause thuoc agent HUD).
const dialogBlock = (id: string) => {
  const i = html.indexOf(`id="${id}"`);
  assert.ok(i >= 0, `index.html phai co dialog ${id}`);
  return html.slice(i, html.indexOf('</dialog>', i));
};
must(dialogBlock('settingsDialog'), /class="scroll-hint"/, 'settingsDialog phai co .scroll-hint');
must(dialogBlock('settingsDialog'), /class="settings-scroll"/, 'settingsDialog phai co wrapper .settings-scroll');
must(dialogBlock('armoryDialog'), /class="scroll-hint"/, 'armoryDialog phai co .scroll-hint');
must(dialogBlock('gameOverDialog'), /class="scroll-hint"/, 'gameOverDialog phai co .scroll-hint');
must(dialogBlock('startDialog'), /lobby-scroll-hint/, 'startDialog phai co .lobby-scroll-hint');

// (3) CSS: footer Cai dat co dinh, an chat khi xay, an panel khi mo ban do lon.
must(css, /#settingsDialog \.modal-card \{ display: flex; flex-direction: column; overflow: hidden; \}/, 'CSS phai co settings flex column');
must(css, /#settingsDialog \.settings-scroll \{ flex: 1 1 auto; min-height: 0; overflow-y: auto;/, 'CSS phai co .settings-scroll');
must(css, /body\.build-mode \.chat-box \{ display: none !important; \}/, 'CSS phai an chat khi build-mode');
must(css, /body\.big-map-open \.intermission-bar,/, 'CSS phai an intermission-bar khi big-map-open');
must(css, /body\.big-map-open #questMenuPanel,/, 'CSS phai an questMenuPanel khi big-map-open');
must(css, /body\.big-map-open \.minimap-frame \{ display: none !important; \}/, 'CSS phai an minimap-frame khi big-map-open');
must(css, /#armoryDialog \.bag-body \{ padding-bottom: 16px; \}/, 'CSS phai co padding-bottom cho .bag-body (loi B9)');
must(css, /#pauseDialog \.controls-list \{ display: grid; grid-template-columns: repeat\(3, 1fr\);/, 'CSS phai xep luoi 3 cot, moi cap phim 1 o cho danh sach phim pause (loi D#10 — thay 2 cot cua B12: 2 cot van nhoi 2-4 cap/li nen chu chay lom chom)');
must(css, /@media \(max-height: 520px\) \{[\s\S]*#rogueDialog \.modal-subtitle \{ display: none; \}/, 'CSS phai co compact mode cho rogue o man thap (loi B14)');

// (4) game.ts: toggle class big-map + tin chap toi mo chat.
must(game, /document\.body\.classList\.toggle\('big-map-open', this\.bigMap\)/, 'game.ts phai toggle class big-map-open khi bam M');
must(game, /omen\.text \? 6500 : 4200,\n        true\n      \)/, 'game.ts phai truyen openChat=true o call site chap toi');

console.log('check_audit4_menu: OK (hint cuon do luoi con + 4 phan tu hint + footer Cai dat + an chat khi xay + an panel khi mo ban do + compact rogue + chap toi mo chat)');
