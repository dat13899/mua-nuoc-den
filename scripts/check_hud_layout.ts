// Self-check H9prep — khung khoa layout HUD (plan-hud-audit3.md, muc H9).
// Run: npx tsx scripts/check_hud_layout.ts
// (Khong noi vao chuoi `npm run check` o package.json — parent noi luc merge.)
//
// TRANG THAI H9prep (base 5be587e): H1–H5 cua D1 (nhanh hud-h0h5) va H6 cua D2
// (nhanh hud-exp) CHUA merge vao master, nen phan (a)/(b) cua plan H9 phan lon
// chua assert duoc. Cac muc do viet san duoi dang SKIP co ly do ro rang;
// sau khi D1 merge + rebase, doi skip(...) thanh check(...) cho cac muc PENDING
// (xem HUONG DAN KICH HOAT o cuoi file). Check phai exit 0 tren master hien tai.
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

// ------------------------------------------------- (a) PENDING — cho D1 merge
// Wave panel cu van con tren master (H3 moi tach thanh 2 pill daypill/wavepill).
skip('khong con #waveTitle cu', 'H3 chua merge (wave panel cu van o index.html)');
skip('khong con #waveFill/#waveRemaining cu', 'H3 chua merge');
skip('khong con class HUD cu (.vitals-panel/.wave-panel/.gear-panel/.weapon-dock/.score-panel)',
  'H1 chua merge (H1 xoa/viet lai #hudLayer)');
// H0 xoa cam ung chua merge: touch_controls.ts + CSS .touch-* van con.
skip(`khong con src/touch_controls.ts (hien tai: ${existsSync(`${ROOT}src/touch_controls.ts`) ? 'van con' : 'da xoa'})`, 'H0 chua merge');
skip('khong con CSS .touch-*', 'H0 chua merge');

// ------------------------------------------------- (b) PENDING — cho D1 merge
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
  skip(`HUD moi co #${id}`, `${phase} chua merge — id chua co tren master`);
}
// Quest tracker luon hien (plan 1.9): id cuoi do D1 chot (#quest theo mockup
// hoac #questTracker); chap nhan 1 trong 2 khi kich hoat.
skip('quest tracker luon hien (#quest hoac #questTracker)',
  'H4 chua merge — id cuoi cho D1 chot');
// Hop dong #expbar H6 (D2): con <i> fill + <span> nhan trong #expbar,
// syncExpBar() guard null. Code H6 chua merge nen chi ghi nhan o day.
skip('hop dong #expbar H6 (fill <i> + nhan <span>, syncExpBar guard null)',
  'H6 chua merge (nhanh hud-exp)');

// ----------------------------------------------------------------- tong ket
if (failures.length > 0) {
  console.error(`check_hud_layout: FAIL (${failures.length}/${active} active)`);
  for (const f of failures) console.error(`  FAIL: ${f}`);
  process.exit(1);
}
console.log(
  `check_hud_layout: OK (${active} active, ${skipped} skipped — pending D1/H6 merge)`,
);

// HUONG DAN KICH HOAT (sau khi D1 merge + rebase nhanh nay):
//  1. Doi cac skip(...) o muc (a)/(b) thanh check(...) voi dieu kien tuong ung:
//     (a) check('khong con #waveTitle cu', !hasId('waveTitle'));
//         check('khong con #waveFill/#waveRemaining cu',
//           !hasId('waveFill') && !hasId('waveRemaining'));
//         check('khong con class HUD cu',
//           !['vitals-panel', 'wave-panel', 'gear-panel', 'weapon-dock', 'score-panel']
//             .some((c) => hasHtml(c)));
//         check('khong con src/touch_controls.ts', !existsSync(`${ROOT}src/touch_controls.ts`));
//         check('khong con CSS .touch-*', !hasCss('.touch-'));
//     (b) check(`HUD moi co #${id}`, hasId(id)) cho moi id trong NEW_IDS;
//         check('quest tracker luon hien', hasId('quest') || hasId('questTracker'));
//  2. Chay lai check: phai OK voi 0 skipped. Neu co muc nao van fail, nghia la
//     D1/H6 merge thieu id — bao parent, khong tu sua code game de check pass.
