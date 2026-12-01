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
