// Self-check A4-HUD — khoa 12 fix mang A (HUD) cua audit 4.
// Run: npx tsx scripts/check_audit4_hud.ts
// (Khong noi vao chuoi `npm run check` o package.json — parent noi luc merge.)
// A12 KHONG co assert (can user chot bang nhan theo gio hay theo cuong do nang).
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const read = (p: string) => readFileSync(`${ROOT}${p}`, 'utf8');
const html = read('index.html');
const css = read('src/style.css');
const hud = read('src/hud_style.css');
const game = read('src/game.ts');
const ui = read('src/ui.ts');
const particles = read('src/particles.ts');

const failures: string[] = [];
let n = 0;
function check(name: string, cond: boolean): void {
  n++;
  if (!cond) failures.push(name);
  else console.log(`  OK ${name}`);
}

// A1: chat man thap dock trai-duoi, cao 200px, khong can giua man hinh.
check('A1 chat 844 docked 200px', /\.chat-box\.chat-open \{[^}]*bottom: 132px;[^}]*height: 200px;/s.test(css));
check('A1 khong con top:50% tren chat', !/\.chat-box\.chat-open \{[^}]*top: 50%;/s.test(css));
// A2: che do xay an skills/rightcol/note; chat thuoc B10 (khong trung o day).
check('A2 build-mode an skills/rightcol/note', /body\.build-mode #skills,\s*body\.build-mode #rightcol,\s*body\.build-mode #intermissionBar,\s*body\.build-mode \.note-card \{/.test(hud));
check('A2 khong trung rule an chat cua B10', !/body\.build-mode \.chat-box/.test(hud));
// A3: panel nhiem vu siet theo viewport, thang rule 38vh cu.
// Audit6-fix-ui (R-D#4): cap tru them 25px pill hint (hint doi tu absolute
// sang footer in-flow) — 65px/694px thay cho 90px/669px cu, tong chieu cao
// panel giu nguyen.
check('A3 quest body cap 65px/694px', /#rightcol \.quest-menu-body \{\s*max-height: max\(65px, calc\(100vh - 694px\)\);/.test(hud));
// A4: Esc dong bang phim truoc khi mo pause.
// QA N1 (2026-12-03): thu tu Esc la keyhelp -> ban do (M) -> pause; check cu
// chi assert keyhelp -> pause thang nen cap nhat theo thu tu moi.
check('A4 Esc dong keyhelp/map truoc pause', /if \(this\.ui\.isControlsHelpOpen\(\)\) \{\s*this\.ui\.toggleControlsHelp\(\);\s*return;\s*\}[\s\S]*?if \(this\.bigMap\) \{\s*this\.bigMap = false;\s*document\.body\.classList\.remove\('big-map-open'\);\s*return;\s*\}[\s\S]*?this\.openPauseMenu\(\);/.test(game));
// A5: pauseDialog co phan tu scroll-hint (logic refreshScrollHint cua B se bat).
const pauseBlock = html.slice(html.indexOf('id="pauseDialog"'), html.indexOf('id="pauseDialog"') + 2500);
check('A5 pause co scroll-hint element', pauseBlock.includes('class="scroll-hint"'));
// A6: bang phim cuon o man thap.
// Audit6-fix-ui (R-D#4): panel gio la flex column (overflow hidden), vung
// cuon that la .controls-list — van cuon duoc o man thap, hint la footer
// in-flow ngoai vung cuon nen khong de hang o scrollTop=0.
check('A6 controls-panel max-height + list cuon', /\.controls-panel \{[^}]*max-height: calc\(100vh - 160px\);[^}]*display: flex;/s.test(css) && /\.controls-panel \.controls-list \{[^}]*overflow-y: auto;/s.test(css));
// A7: ban do lon gioi han theo viewport, chu thich trong mep duoi.
check('A7 bigMapRect cap theo viewHeight', /private bigMapRect\(unit: number\)[\s\S]*?Math\.max\(120, this\.viewHeight - 206\)/.test(game));
check('A7 caption trong mep duoi ban do', /o\.text\('BẢN ĐỒ · M để đóng', this\.viewWidth \/ 2, Math\.round\(r\.y0 \+ r\.Hm - o\.unit \* 9\)/.test(game));
// A8: cap-fire co nen pill + z-index.
check('A8 cap z-index 2', /\.bigWrap \.cap \{[^}]*z-index: 2;/s.test(hud));
check('A8 cap-fire nen pill mo', /\.bigWrap \.cap \.cap-fire \{[^}]*background: rgba\(8, 7, 6, 0\.85\);/s.test(hud));
// A9: chu noi dong 2 lech 26.
check('A9 float offset 26', /y - Math\.min\(visibleInCluster, 1\) \* 26/.test(particles));
// A10: the Meo trai-duoi vitals + keyframes khong con -50%.
check('A10 note-card trai-duoi vitals', /\.note-card \{[^}]*left: 16px;[^}]*top: 132px;/s.test(css));
check('A10 note-in chi truot doc', /@keyframes note-in \{\s*\/\*[\s\S]*?from \{ opacity: 0; transform: translateY\(12px\); \}/.test(css));
// A11: dong FPS o man thap nam DUOI panel vitals (Audit 5 E#4 — y=96 cu nam
// trong panel o 844, bottom ~116, nen nua trai bi che).
check('A11 FPS duoi panel vitals khi viewHeight<=500', /fpsY = this\.fpsVitalsBottom \+ 12;/.test(game) && /getElementById\('vitals'\)\?\.getBoundingClientRect\(\)/.test(game));
// A13: tab chat trong co dong trang thai + CSS + trim giu placeholder.
check('A13 applyChatFilter co chat-empty', /className = 'chat-empty'/.test(ui) && /Chưa có tin thưởng nào\./.test(ui));
check('A13 CSS chat-empty', /\.chat-empty \{/.test(hud));
check('A13 trim giu placeholder', /trim 60 tin nhung giu lai dong trang thai trong/.test(ui));

console.log(`check_audit4_hud: ${n - failures.length}/${n} OK`);
if (failures.length > 0) {
  console.error(`FAIL: ${failures.join(' | ')}`);
  process.exit(1);
}
