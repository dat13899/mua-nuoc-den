// Self-check H9 — khung khoa layout HUD (plan-hud-audit3.md, muc H9).
// Run: npx tsx scripts/check_hud_layout.ts
// (Khong noi vao chuoi `npm run check` o package.json — parent noi luc merge.)
//
// TRANG THAI H9 (rebase len master b66fb73): D1 (H0–H5), D2 (H6+H7), C
// (P7+P8), H8, mot-map DA merge het. 17 muc SKIP cua H9prep da bat thanh
// check that o commit H9 dau tien; check phai exit 0 voi 0 skipped.
// 2 dieu chinh so voi huong dan kich hoat goc cua H9prep (ly do trong comment
// tung muc): (1) id waveTitle/waveFill/waveRemaining duoc H3 TAI DUNG trong 2
// pill moi nen assert theo panel cu (#wavePanel), khong theo id; (2) D1 H5
// GIU LAI weapon-dock co chu y (dock len hang 2) nen no khong nam trong danh
// sach class cu phai bien mat; (3) quest tracker D1 chot id #questMenuPanel.
import { readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const HOME = process.env.HOME ?? '/home/hatch';
const read = (p: string) => readFileSync(`${ROOT}${p}`, 'utf8');
const html = read('index.html');
const css = read('src/style.css');
const hudCss = read('src/hud_style.css');
const uiTs = read('src/ui.ts');
const mockup = readFileSync(`${HOME}/workspace/pilot-previews/hud-mockup.html`, 'utf8');

let active = 0;
let skipped = 0;
const failures: string[] = [];

function check(name: string, cond: boolean): void {
  active++;
  if (!cond) failures.push(name);
}
function skip(name: string, reason: string): void {
  skipped++;
  console.log(`SKIP: ${name} — ${reason}`);
}

const hasId = (id: string) => new RegExp(`id="${id}"`).test(html);
const hasHtml = (s: string) => html.includes(s);
const hasCss = (s: string) => css.includes(s);

// ---------------------------------------------------------------- (c) Mockup v5
// Da sua (parent verify): "C XAY" thay "B XAY", "Q MIN" thay "Q BUA",
// "BEN DAU NGUON / CHUONG 1" thay "SONG HAU". Trong file mockup, phim va
// nhan tach rieng 2 span (vd <b>C</b> XAY) nen assert theo token roi.
check('mockup: khong con "B XAY"', !mockup.includes('B XÂY'));
check('mockup: khong con "Q BUA"', !mockup.includes('Q BÙA'));
check('mockup: khong con "SONG HAU"', !mockup.includes('SÔNG HẬU'));
check('mockup: co "BEN DAU NGUON"', mockup.includes('BẾN ĐẦU NGUỒN'));
check('mockup: co nhan "XAY" (hotbar C XAY)', mockup.includes('XÂY'));
check('mockup: co nhan "MIN" (skills Q MIN)', mockup.includes('MÌN'));
check('mockup: co id HUD moi (hearts/hotbar/skills/expbar/daypill/wavepill)',
  ['hearts', 'hotbar', 'skills', 'expbar', 'daypill', 'wavepill', 'vitals', 'topcenter', 'rightcol']
    .every((id) => mockup.includes(`id="${id}"`)));

// ------------------------------------------------- (b) phan da co tren master
// Chat giu nguyen qua H1–H5 (plan 4.6); minimapCanvas duoc tai dung (D1 do box).
check('chatBox ton tai (giu qua H1-H5)', hasId('chatBox'));
check('minimapCanvas ton tai (tai dung)', hasId('minimapCanvas'));
// Pill $/Hon/Cap lang (H2 doi vi tri/style, giu DOM + so lieu).
check('pill $/Hon/Cap lang giu DOM (cashValue/honValue/villageLevelValue)',
  hasId('cashValue') && hasId('honValue') && hasId('villageLevelValue'));

// ------------------------------------------------- (a) kich hoat H9
// Panel dot cu da bo: khong con #wavePanel. Cac id waveTitle/waveFill/
// waveRemaining duoc H3 TAI DUNG ben trong 2 pill moi (daypill/wavepill) de
// syncHUD cu chay tiep — assert theo panel, khong theo id.
// Class HUD cu: assert theo element (class="..."), khong theo substring —
// comment o index.html:213 van nhac ten cac class cu de ghi chu lich su.
check('khong con #wavePanel cu', !hasId('wavePanel'));
check('khong con element class HUD cu (.vitals-panel/.wave-panel/.gear-panel/.score-panel)',
  !/class="[^"]*(vitals-panel|wave-panel|gear-panel|score-panel)/.test(html));
// weapon-dock GIU LAI co chu y (D1 H5: dock len hang 2, bam chuot duoc).
check('weapon-dock van con (giu theo D1 H5)', hasHtml('weapon-dock'));
check('khong con src/touch_controls.ts', !existsSync(`${ROOT}src/touch_controls.ts`));
check('khong con CSS .touch-*', !hasCss('.touch-'));

// ------------------------------------------------- (b) kich hoat H9
// Id HUD moi theo plan 4.x + script do box cua D1 (hud-boxes.cjs).
const NEW_IDS: Array<[string, string]> = [
  ['vitals', 'H2 (khoi vitals: tim + 3 thanh nho)'],
  ['hearts', 'H2 (tim mau trong #vitals)'],
  ['topcenter', 'H3 (cum giua tren)'],
  ['daypill', 'H3 (pill ngay/gio)'],
  ['wavepill', 'H3 (pill dot)'],
  ['rightcol', 'H4 (cot phai: minimap + quest tracker)'],
  ['hudBottom', 'H5 (cum duoi)'],
  ['expbar', 'H6 (thanh EXP, hop dong syncExpBar)'],
  ['hotbar', 'H1/H5 (hotbar phim)'],
  ['skills', 'H5 (banh skill)'],
];
for (const [id, phase] of NEW_IDS) {
  check(`HUD moi co #${id}`, hasId(id));
}
// Quest tracker luon hien (plan 1.9): D1 chot id #questMenuPanel o H4
// (header co pips + summary, mo menu CHINH/PHU cu).
check('quest tracker luon hien (#questMenuPanel — id D1 chot o H4)',
  hasId('questMenuPanel'));
// Hop dong #expbar H6 (D2): con <i> fill + <span> nhan trong #expbar,
// syncExpBar() guard null (game.ts: guard `if (!bar || !this.character)`).
check('hop dong #expbar H6 (fill <i> + nhan <span> trong #expbar)',
  hasId('expFill') && hasId('expLabel'));
check('syncExpBar guard null (game.ts)',
  read('src/game.ts').includes("if (!bar || !this.character) return;"));

// ------------------------------------------------- (d) H9: hint nghi ban ngay
// Thanh hint nghi (intermissionBar) hien ca ngay nen o 844 no lan vung giua
// (y 83–177, vach tren vung giua y 97.5). Nut nghi chi co tac dung 1 lan/ngay
// (skipToDusk chi chay khi time01 < 0.49) — sau khi nghi, an luon thanh hint;
// sang hom sau (nightNumber tang) hien lai. Khoa bang assert:
check('hint nghi an sau khi nghi 1 lan/ngay (restedNight gate)',
  read('src/game.ts').includes('this.restedNight === this.nightNumber')
  && read('src/game.ts').includes('private restedNight = -1;')
  && read('src/game.ts').includes('this.restedNight = this.nightNumber;'));
// Badge M tren minimap phai neo vao khung tron (#rightcol .minimap-frame
// position:relative); thieu no badge roi xuong day cot phai, de len dong
// "PHU: 0/2 viec" cua quest tracker (mat that, anh h9-layout-1280).
check('badge M minimap neo vao khung tron (position:relative)',
  /#rightcol \.minimap-frame\s*\{[^}]*position:\s*relative/.test(read('src/hud_style.css')));

// ------------------------------------------------- (e) H9: chong lan phu de
// (a) Phu de narrator vs chat: game da bat/tat body.narrator-showing moi
// khung (ui.ts setNarratorShowing) nhung truoc H9 khong co rule CSS nao
// dung no — o 844 pill chat thu gon de len nua trai phu de, o 1280 phu de
// dai chay duoi panel chat mo. Khoa: CSS phai an hop chat khi class bat.
check('chat an khi phu de narrator hien (body.narrator-showing)',
  /body\.narrator-showing\s+\.chat-box\s*\{[^}]*display:\s*none/.test(read('src/hud_style.css')));
// Prompt E canvas thi H8 1.8 da an san khi narrator hien (game.ts showPrompt
// gate !narrator.current()) — khoa de khoi hoi quy:
check('prompt E an khi phu de narrator hien (H8 1.8, showPrompt gate)',
  read('src/game.ts').includes('!this.narrator.current()')
  && /showPrompt = .*&& !this\.narrator\.current\(\)/.test(read('src/game.ts')));
// (b) Chu noi vs phu de: chu noi neo theo vi tri the gioi, co the roi dung
// dai y cua phu de — quyet DOI PHU DE LEN TREN (chu noi giu nguyen vi la
// tin hieu thuong). Khoa: code phu de phai co vong doi dua tren
// floatingTexts + worldToScreen.
check('phu de doi len khi chu noi chong dai y (H9 dodge)',
  read('src/game.ts').includes('H9 (chong lan b)')
  && read('src/game.ts').includes('this.particles.floatingTexts')
  && /y = Math\.min\(y, s\.y - ftHalf/.test(read('src/game.ts')));

// ------------------------------------------------- (f) Audit5-fix-ui (D#1–D#11 + F#9)
// D#1: quest mo rong an banh skill + cap ten sung (cap nam trong #skills).
// Lo hong cu: check chi do luc quest THU GON nen A#3 lot lai thanh D#1.
check('D#1 quest mo an banh skill (body.quest-open #skills display:none)',
  /body\.quest-open\s+#skills\s*\{[^}]*display:\s*none/.test(hudCss));
check('D#1 ui.ts danh dau body.quest-open khi menu mo',
  uiTs.includes("document.body.classList.toggle('quest-open', this.questMenuOpen)"));
check('D#1 hint cuon cho body menu nhiem vu (#questScrollHint)',
  hasId('questScrollHint') && uiTs.includes('updateQuestScrollHint'));
// D#2/D#4: hop nghi phai an khi xay / bang phim mo. Goc: rule overlay-open
// thua specificity cua #topcenter .intermission-bar (inline-flex).
check('D#2/D#4 hop nghi an khi overlay mo (body.overlay-open .intermission-bar !important)',
  /body\.overlay-open\s+\.intermission-bar\s*\{[^}]*display:\s*none\s*!important/.test(css));
check('D#2 hop nghi trong danh sach an cua body.build-mode',
  /body\.build-mode\s+#intermissionBar/.test(hudCss));
// D#5: the Meo an khi bat ky overlay nao mo.
check('D#5 the Meo an khi overlay mo (body.overlay-open .note-card)',
  /body\.overlay-open\s+\.note-card\s*\{[^}]*display:\s*none/.test(css));
// D#3: dong O khong tran panel — rut gon chu (GIU nowrap theo audit 4.11
// / check_gd6_ui: khong wrap hang phim) + panel width co dinh.
check('D#3 dong O rut gon (chu O)',
  html.includes('Đổi thứ tương tác (chữ O)'));
check('D#3 dong R rut gon (bam lan 2: nap nhanh)',
  html.includes('Nạp đạn (bấm lần 2: nạp nhanh)'));
check('D#3 hang phim giu nowrap (audit 4.11 / check_gd6_ui)',
  /\.controls-panel\s+\.controls-list\s+li\s*\{[^}]*white-space:\s*nowrap/.test(css));
check('D#3 panel phim width co dinh (khong shrink-to-fit khi wrap)',
  /\.controls-panel\s*\{[^}]*width:\s*min\(820px/.test(css));
// D#6: hint cuon cho bang phim.
check('D#6 hint cuon bang phim (#controlsScrollHint + update)',
  hasId('controlsScrollHint') && uiTs.includes('updateControlsScrollHint'));
// D#7: footer DONG bang dan co dinh — the flex, chi list cuon.
check('D#7 bang dan the flex, footer co dinh (#folkDialog .modal-card)',
  /#folkDialog\s+\.modal-card\s*\{[^}]*display:\s*flex/.test(css)
  && /#folkDialog\s+\.folk-list\s*\{[^}]*flex:\s*1 1 auto/.test(css));
// D#10: danh sach phim pause moi cap 1 o, luoi 3 cot.
check('D#10 danh sach phim pause luoi 3 cot',
  /#pauseDialog\s+\.controls-list\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*1fr\)/.test(css));
// D#11: dong ky luc lobby co nen duc (sprite nen khong lot qua chu).
check('D#11 dong ky luc lobby nen duc (.lobby-progress background)',
  /\.lobby-progress\s*\{[^}]*background:\s*rgba\(8,\s*7,\s*6,\s*0\.88\)/.test(css));
// F#9: seed hien o pause + nhap o lobby, luon vao generateMap.
check('F#9 o nhap seed o lobby (#seedInput)',
  hasId('seedInput'));
check('F#9 dong seed o pause (#pauseSeedLine)',
  hasId('pauseSeedLine'));
check('F#9 terrain luu + dung mapSeed (generateMap(seed))',
  read('src/terrain.ts').includes('mapSeed = 0')
  && /generateMap\(seed/.test(read('src/terrain.ts'))
  && read('src/terrain.ts').includes('generateChapter(CHAPTERS.BEN_DAU_NGUON, W, H, this.mapSeed)'));
check('F#9 startNewRun nhan seed + truyen cho generateMap',
  /startNewRun\(\s*opId[\s\S]*?seed\?: number/.test(read('src/game.ts'))
  && read('src/game.ts').includes('this.terrain.generateMap(seed);'));

// ------------------------------------------------- (g) Rescan-fix-ui round 2 (R-D#1–R-D#5)
// R-D#1: toggle Giam chop sang + hang Thoi tiet o dau danh sach Cai dat
// (hang 2-3) de toggle thay duoc khong can cuon o ca 2 co — truoc day
// toggle nam cuoi, duoi fold ca 2 co (1280: day y806).
check('R-D#1 hang Giam chop sang ke ngay sau Thoi tiet, truoc GlPostFx',
  html.indexOf('id="setWeather"') < html.indexOf('id="setReduceFlash"')
  && html.indexOf('id="setReduceFlash"') < html.indexOf('id="setGlPostFx"'));
// R-D#2: the Meo an khi chat mo — applyChatState danh dau body.chat-open
// (chat mo khong phai overlay nen rule overlay-open cua D#5 khong an the;
// khong doi z-index vi do thuc te mau thuan CSS ghi do stacking context).
check('R-D#2 ui.ts danh dau body.chat-open khi chat mo',
  uiTs.includes("document.body.classList.toggle('chat-open', this.chatOpen)"));
check('R-D#2 the Meo an khi chat mo (body.chat-open .note-card)',
  /body\.chat-open\s+\.note-card\s*\{[^}]*display:\s*none/.test(css));
// R-D#3: chat mo day o man thap che dong text dau hop nghi (844:
// overlap 142x94) — day hop nghi sang phai khi chat mo, chi man thap.
check('R-D#3 hop nghi doi sang phai khi chat mo o man thap',
  /body\.chat-open\s+#topcenter\s+\.intermission-bar\s*\{[^}]*transform:\s*translateX\(/.test(hudCss));
// Audit6-fix-ui (R-D#4 HOI QUY): pill hint cuon phai la FOOTER in-flow
// ngoai vung cuon (khong absolute/sticky de len noi dung o scrollTop=0).
// Dem padding/margin cua round 2 (padding-bottom 34px / margin-top 26px /
// margin 38px) chi bao ve dong cuoi khi cuon day nen hoi quy lot luoi.
// Do overlap that bang getBoundingClientRect o check_hud_layout_live.cjs
// (wire ngay sau check nay trong `npm run check`); day khoa co che bang
// assert tinh de ai doi lai sticky/absolute se vo check ngay.
check('R-D#4 quest hint la footer in-flow, khong absolute (hud_style.css)',
  /\.quest-scroll-hint\s*\{[^}]*position:\s*static/.test(hudCss)
  && !/\.quest-scroll-hint\s*\{[^}]*position:\s*absolute/.test(hudCss));
check('R-D#4 quest body tru chieu cao hint khoi max-height (panel khong cao them)',
  /#rightcol\s+\.quest-menu-body\s*\{[^}]*max-height:\s*max\(65px,\s*calc\(100vh - 694px\)\)/.test(hudCss));
check('R-D#4 keyhelp panel flex column, chi list cuon',
  /\.controls-panel\s*\{[^}]*display:\s*flex/.test(css)
  && /\.controls-panel\s*\{[^}]*overflow:\s*hidden/.test(css)
  && /\.controls-panel\s+\.controls-list\s*\{[^}]*overflow-y:\s*auto/.test(css));
check('R-D#4 keyhelp hint la footer in-flow, khong sticky',
  /\.controls-scroll-hint\s*\{[^}]*position:\s*static/.test(css)
  && !/\.controls-scroll-hint\s*\{[^}]*position:\s*sticky/.test(css));
check('R-D#4 .controls-panel[hidden] display:none (display:flex de mat [hidden])',
  /\.controls-panel\[hidden\]\s*\{[^}]*display:\s*none/.test(css));
check('R-D#4 keyhelp ui.ts do hint tren .controls-list (vung cuon that)',
  uiTs.includes('this.controlsList = this.controlsPanel.querySelector')
  && uiTs.includes('const p = this.controlsList;'));
check('R-D#4 modal-card lab/codex/armory/pause/gameover flex column + .modal-scroll cuon rieng',
  ['labDialog', 'codexDialog', 'armoryDialog', 'pauseDialog', 'gameOverDialog'].every((d) => new RegExp(`#${d}\\s+\\.modal-card\\s*[,{][^}]*display:\\s*flex`).test(css))
  && ['labDialog', 'codexDialog', 'armoryDialog', 'pauseDialog', 'gameOverDialog'].every((d) => new RegExp(`#${d}\\s+\\.modal-scroll\\s*[,{][^}]*overflow-y:\\s*auto`).test(css)));
check('R-D#4 .scroll-hint la footer in-flow, khong sticky',
  /\.scroll-hint\s*\{[^}]*position:\s*static/.test(css)
  && !/\.scroll-hint\s*\{[^}]*position:\s*sticky/.test(css));
check('R-D#4 HTML: 5 dialog co .modal-scroll, hint nam sau modal-actions (ngoai vung cuon)',
  ['labDialog', 'codexDialog', 'armoryDialog', 'pauseDialog', 'gameOverDialog'].every((d) => {
    const i = html.indexOf(`id="${d}"`);
    const seg = html.slice(i, html.indexOf('</dialog>', i));
    return seg.includes('class="modal-scroll"')
      && seg.indexOf('modal-scroll') < seg.indexOf('scroll-hint')
      && seg.indexOf('scroll-hint') > seg.lastIndexOf('modal-actions');
  }));
check('R-D#4 settings hint nam ngoai .settings-scroll (footer the)',
  (() => {
    const i = html.indexOf('id="settingsDialog"');
    const seg = html.slice(i, html.indexOf('</dialog>', i));
    // Hint phai dung ngay sau comment Audit6-fix-ui + mo the <div> — tuc
    // la nam ngoai .settings-scroll (truoc day hint nam trong settings-
    // scroll, ngay sau <p class="modal-subtitle">Save tu sao luu...).
    return /-->\s*<div class="$/.test(seg.slice(0, seg.indexOf('scroll-hint')));
  })());
// A6-D#1: lobby hint chi hien khi thua HON 1 dong (~28px) — o 1280 chi
// thua 20px ma pill de nut HUONG DAN 143x25px.
check('A6-D#1 lobby hint an khi thua <= 1 dong (overflow > 28)',
  uiTs.includes('const overflow = lobbyShell.scrollHeight - lobbyShell.clientHeight;')
  && uiTs.includes('overflow > 28'));
// A6-D#2: rogue pane du cho 1 hang day o man thap — the 92vh + tia
// chrome B14 (pane 69px -> ~117px: tieu de SUNG 36px + 1 hang 67px).
check('A6-D#2 rogue card 92vh o man thap (B14)',
  /@media\s*\(max-height:\s*520px\)[\s\S]*?#rogueDialog\s+\.rogue-card\s*\{[^}]*max-height:\s*92vh/.test(css));
check('A6-D#2 rogue tabpane dem duoi 22px (bang hint) o man thap',
  /@media\s*\(max-height:\s*520px\)[\s\S]*?#rogueDialog\s+\.rogue-tabpane\s*\{[^}]*padding-bottom:\s*22px/.test(css));
// R-D#5: o kim cuong sung xoay 45 do tran ~16px khoi khung #skills nen
// right:16px cho bien thuc 0px o 1280 — tang len 32px (desktop) / 28px
// (man thap, o lon 54px tran ~11px).
check('R-D#5 #skills right 32px (bien thuc ~16px o 1280)',
  /#skills\s*\{[^}]*right:\s*32px/.test(hudCss));
check('R-D#5 #skills right 28px o man thap (bien thuc ~17px o 844)',
  /#skills\s*\{[^}]*right:\s*28px/.test(hudCss));

// BETAUI panels (Chrome Beta 2026-12-02, viewport >390 & <800):
// chat pin-day + scrollbar 12px, bang dan hang 72px, codex can theo hang
// nguyen. Do live that o scripts/check_betaui_panels_live.cjs.
// B1: thanh cuon chat 12px vang (truoc day mac dinh mong, khong co style).
check('BETAUI chat scrollbar 12px vang',
  /\.chat-log::-webkit-scrollbar\s*\{\s*width:\s*12px/.test(css)
  && /\.chat-log::-webkit-scrollbar-thumb\s*\{[^}]*background:\s*#e8b45a/.test(css)
  && /\.chat-log\s*\{[^}]*scrollbar-color:\s*#e8b45a/.test(css));
// B1: pinChatLog ton tai va duoc goi khi chat thay doi / mo / dong phu de.
check('BETAUI pinChatLog ton tai + duoc goi',
  /private pinChatLog\(\): void/.test(uiTs)
  && (uiTs.match(/this\.pinChatLog\(\);/g) || []).length >= 3);
// B2: hang dan 72px (padding 7px thay 10px) — 5 hang vua o 720, 6 hang o 800.
check('BETAUI .folk-row padding 7px (hang 72px)',
  /\.folk-row\s*\{[^}]*padding:\s*7px 12px/.test(css));
// B3: the codex padding 7px (chi trong #codexContent, khong dong armory chung).
check('BETAUI #codexContent .armory-item padding 7px',
  /#codexContent\s+\.armory-item\s*\{\s*padding:\s*7px 12px/.test(css));
// B3: alignCodexGridToWholeRows ton tai va duoc goi khi render tab + mo dialog.
check('BETAUI alignCodexGridToWholeRows ton tai + duoc goi',
  /private alignCodexGridToWholeRows\(\): void/.test(uiTs)
  && (uiTs.match(/this\.alignCodexGridToWholeRows\(\);/g) || []).length >= 2);

// ----------------------------------------------------------------- tong ket
if (failures.length > 0) {
  console.error(`check_hud_layout: FAIL (${failures.length}/${active} active)`);
  for (const f of failures) console.error(`  FAIL: ${f}`);
  process.exit(1);
}
if (skipped > 0) {
  console.error(`check_hud_layout: FAIL — con ${skipped} skipped, H9 yeu cau 0 skipped`);
  process.exit(1);
}
console.log(`check_hud_layout: OK (${active} active, 0 skipped)`);

// DA KICH HOAT o H9 (commit dau tien): 17 muc SKIP cua H9prep thanh check
// that. 3 dieu chinh so voi huong dan goc (ghi o header file): assert panel cu
// theo #wavePanel (id wave* tai dung trong pill moi), weapon-dock giu lai
// theo D1 H5, quest tracker id #questMenuPanel do D1 chot.
