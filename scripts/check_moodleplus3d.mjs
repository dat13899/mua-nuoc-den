// Đợt 17 — moodleplus (UI thuần, không đổi logic moodle/combat):
// 1) Chip "+N" cuối hàng khi moodle tràn khỏi #moodles (2 hàng
// desktop / 1 hàng màn ngắn, ô 32px + gap 4px — tính theo rộng thật
// của container); bấm chip thì #moodle-tip hiện danh sách moodle
// đang ẩn (icon + tên + mức độ), bấm lại thì ẩn.
// 2) Icon theo mức cho panic (😨/😰/😱/🥵) và 3 stat cảm xúc
// (Buồn 😞/😟/😢/😭, Chán 🥱/😑/😪/😴, Căng thẳng 😬/😓/😰/🤯)
// để mức độ đọc được ngay trên ô, không cần hover tooltip.
// 3) Ô hotbar súng hiện đạn trong băng "(X/Y)" dưới tên + đạn/kẹt
// vào chữ ký re-render để bắn/nạp thì vẽ lại.
// 4) #moodles có sig-cache như chip thú / chip môi trường (trước đây
// vẽ lại innerHTML mỗi khung hình).
// Run: node scripts/check_moodleplus3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const out = join(tmpdir(), 'check-moodleplus3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-moodleplus3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const panicSrc = readFileSync('src/renderer3d/panic3d.ts', 'utf8');
const moodSrc = readFileSync('src/renderer3d/moodstats3d.ts', 'utf8');
const hotbarSrc = readFileSync('src/renderer3d/hotbar3d.ts', 'utf8');
const moodlesSrc = readFileSync('src/renderer3d/moodles3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('panic3d: no three import', !/from\s+['"]three['"]/.test(panicSrc), 'imports three');
check('moodstats3d: no three import', !/from\s+['"]three['"]/.test(moodSrc), 'imports three');
check('hotbar3d: no three import', !/from\s+['"]three['"]/.test(hotbarSrc), 'imports three');
check('moodles3d: no three import', !/from\s+['"]three['"]/.test(moodlesSrc), 'imports three');
check('moodles3d: no document usage', !/\bdocument\./.test(moodlesSrc), 'touches document');
check('moodles3d: no window usage', !/\bwindow\./.test(moodlesSrc), 'touches window');

// --- 1. Icon theo mức ------------------------------------------------------
check('panicIconForLevel: nhẹ 😨, vừa 😰, nặng 😱, cực độ 🥵',
  m.panicIconForLevel('mild') === '😨' && m.panicIconForLevel('moderate') === '😰'
  && m.panicIconForLevel('severe') === '😱' && m.panicIconForLevel('extreme') === '🥵'
  && m.panicIconForLevel('none') === '😨', '');
check('moodIconForLevel unhappy: 😞/😟/😢/😭, 4 mức khác nhau',
  m.moodIconForLevel('unhappy', 'mild') === '😞' && m.moodIconForLevel('unhappy', 'moderate') === '😟'
  && m.moodIconForLevel('unhappy', 'severe') === '😢' && m.moodIconForLevel('unhappy', 'extreme') === '😭'
  && new Set(['mild', 'moderate', 'severe', 'extreme'].map((l) => m.moodIconForLevel('unhappy', l))).size === 4, '');
check('moodIconForLevel bored: 🥱/😑/😪/😴, 4 mức khác nhau',
  m.moodIconForLevel('bored', 'mild') === '🥱' && m.moodIconForLevel('bored', 'moderate') === '😑'
  && m.moodIconForLevel('bored', 'severe') === '😪' && m.moodIconForLevel('bored', 'extreme') === '😴'
  && new Set(['mild', 'moderate', 'severe', 'extreme'].map((l) => m.moodIconForLevel('bored', l))).size === 4, '');
check('moodIconForLevel stressed: 😬/😓/😰/🤯, 4 mức khác nhau',
  m.moodIconForLevel('stressed', 'mild') === '😬' && m.moodIconForLevel('stressed', 'moderate') === '😓'
  && m.moodIconForLevel('stressed', 'severe') === '😰' && m.moodIconForLevel('stressed', 'extreme') === '🤯'
  && new Set(['mild', 'moderate', 'severe', 'extreme'].map((l) => m.moodIconForLevel('stressed', l))).size === 4, '');
check('icon panic + 3 stat: không trùng icon nhau ở cùng mức (trừ stressed vừa = panic vừa 😰, mức khác vẫn phân biệt bằng tooltip)',
  m.panicIconForLevel('mild') !== m.moodIconForLevel('unhappy', 'mild')
  && m.panicIconForLevel('severe') !== m.moodIconForLevel('bored', 'severe')
  && m.panicIconForLevel('extreme') !== m.moodIconForLevel('unhappy', 'extreme'), '');

// --- 2. Toán tràn moodle ----------------------------------------------------
check('MOODLE_CELL_W/GAP: ô 32px + gap 4px',
  m.MOODLE_CELL_W === 32 && m.MOODLE_CELL_GAP === 4, '');
check('moodleRowsForViewport: <= 500 -> 1 hàng, 501+ -> 2 hàng (khớp CSS #moodles)',
  m.moodleRowsForViewport(390) === 1 && m.moodleRowsForViewport(500) === 1
  && m.moodleRowsForViewport(501) === 2 && m.moodleRowsForViewport(881) === 2, '');
check('moodleVisibleMax: #hud-tr 248px desktop 2 hàng = 14 ô; 220px màn ngắn 1 hàng = 6 ô (đợt 18 hudoverlap thu panel từ 232px, vẫn 6 ô)',
  m.moodleVisibleMax(248, 2) === 14 && m.moodleVisibleMax(220, 1) === 6, '');
check('moodleVisibleMax: rộng 0 -> tối thiểu 1 ô/hàng; 68px 1 hàng = 2 ô',
  m.moodleVisibleMax(0, 2) === 2 && m.moodleVisibleMax(68, 1) === 2, '');
check('moodleHiddenCount: 17 tổng - 14 vừa = 3 ẩn; vừa đủ -> 0; ít hơn -> 0',
  m.moodleHiddenCount(17, 14) === 3 && m.moodleHiddenCount(14, 14) === 0 && m.moodleHiddenCount(5, 14) === 0, '');
check('moodleShownMax: tràn thì chừa 1 ô cho chip +N (17/14 -> 13 ô + chip, 7/6 -> 5 ô + chip); không tràn thì hiện hết',
  m.moodleShownMax(17, 14) === 13 && m.moodleShownMax(7, 6) === 5 && m.moodleShownMax(14, 14) === 14
  && m.moodleShownMax(5, 14) === 5 && m.moodleShownMax(1, 1) === 1 && m.moodleShownMax(2, 1) === 0, '');
check('moodleMoreLabel: +N đúng số ẩn',
  m.moodleMoreLabel(3) === '+3' && m.moodleMoreLabel(11) === '+11', '');

// --- 3. Nhãn đạn hotbar ------------------------------------------------------
check('hotbarAmmoLabel: không magSize -> rỗng; (7,15) -> "(7/15)"; ammo thiếu -> 0',
  m.hotbarAmmoLabel(undefined, undefined) === '' && m.hotbarAmmoLabel(15, 7) === '(7/15)'
  && m.hotbarAmmoLabel(15, undefined) === '(0/15)' && m.hotbarAmmoLabel(6, 6) === '(6/6)', '');

// --- 4. Wiring main3d --------------------------------------------------------
check('main3d: panic dùng panicIconForLevel(lvl) thay emoji literal',
  main3d.includes("pushMoodle(psev, 'panic', panicIconForLevel(lvl), 'Hoảng loạn',")
  && !main3d.includes("pushMoodle(psev, 'panic', '😱', 'Hoảng loạn',"), '');
check('main3d: 3 stat cảm xúc dùng moodIconForLevel theo mức',
  main3d.includes("moodIconForLevel('unhappy', moodLevelOf(moodSave.unhappy))")
  && main3d.includes("moodIconForLevel('bored', moodLevelOf(moodSave.boredom))")
  && main3d.includes("moodIconForLevel('stressed', moodLevelOf(moodSave.stress))"), '');
check('main3d: chip +N (class hud-more-chip, không dùng class moodle- để không phá check_moodles3d)',
  main3d.includes('<span class="hud-more-chip"') && main3d.includes('moodleMoreLabel(hiddenCount)')
  && main3d.includes('moodleVisibleMax(moodleWidth, moodleRows)') && main3d.includes('moodleShownMax(badges.length, moodleVisible)')
  && main3d.includes('badges.slice(0, shownCount)') && main3d.includes('badges.slice(shownCount)')
  && !main3d.includes('<span class="moodle-more'), '');
check('main3d: tip danh sách ẩn (showHiddenMoodlesTip + cờ hiddenMoodlesTipOpen + lastHiddenMoodles)',
  main3d.includes('function showHiddenMoodlesTip(chip: HTMLElement)') && main3d.includes('hiddenMoodlesTipOpen = true')
  && main3d.includes('lastHiddenMoodles = hiddenBadges.map((b) => b.def)')
  && main3d.includes("moodlesEl.querySelector<HTMLElement>('.hud-more-chip')")
  && main3d.includes('Còn ${lastHiddenMoodles.length} trạng thái đang ẩn'), '');
check('main3d: click chip +N toggle tip danh sách, click ô moodle vẫn tooltip riêng',
  main3d.includes("closest?.('.hud-more-chip')") && main3d.includes('showHiddenMoodlesTip(more)')
  && main3d.includes('hideHiddenMoodlesTip()'), '');
check('main3d: #moodles có sig-cache (lastMoodlesSig) như chip thú / chip môi trường',
  main3d.includes('let lastMoodlesSig') && main3d.includes('if (moodlesHtml !== lastMoodlesSig)')
  && main3d.includes('lastMoodlesSig = moodlesHtml;'), '');
check('main3d: renderHotbar hiện (X/Y) dưới tên + title ghi đạn trong băng',
  main3d.includes('<span class="hb-ammo">${ammoLabel}</span>') && main3d.includes('hotbarAmmoLabel(d.magSize, gunMags[id]?.ammo)')
  && main3d.includes('đạn trong băng: ${ammoLabel}'), '');
check('main3d: chữ ký hotbar gồm đạn trong băng + kẹt súng',
  main3d.includes("gunMags[id]?.ammo ?? 0") && main3d.includes("gunMags[id]?.jammed ? 1 : 0"), '');
check('main3d: vẫn giữ chữ ký hotbar cũ (lastHotbarSig + return sớm)',
  main3d.includes('let lastHotbarSig') && main3d.includes('if (sig === lastHotbarSig) return;'), '');

// --- 5. CSS (cả 2 file HTML giống hệt) ---------------------------------------
check('index.html: có CSS .hud-more-chip 32px + viền dashed vàng + chữ +N đậm',
  indexHtml.includes('.hud-more-chip') && indexHtml.includes('width: 32px; height: 32px;')
  && indexHtml.includes('border: 2px dashed #f7d117') && indexHtml.includes('font-weight: 800;'), '');
check('index.html: có CSS .hb-ammo 10px vàng dưới tên',
  indexHtml.includes('.hb-ammo') && indexHtml.includes('font-size: 10px; color: #d8b25c;'), '');
check('index.html và 3d.html giống hệt nhau (đã sync sau khi sửa CSS)',
  indexHtml === html3d, '');
check('3d.html: có CSS .hud-more-chip + .hb-ammo',
  html3d.includes('.hud-more-chip') && html3d.includes('.hb-ammo'), '');

// --- 6. Autotest + pin ---------------------------------------------------------
check('autotest: có test moodleplus (NAMES + dispatch + method)',
  autoSrc.includes("'moodleplus'") && autoSrc.includes('moodleplus: () => this.autotestMoodleplus()')
  && autoSrc.includes('async autotestMoodleplus()'), '');
check('autotest: moodleplus ép tràn 17 moodle, kiểm chip +N, icon 4 mức, hotbar (X/Y) đổi khi bắn',
  autoSrc.slice(autoSrc.indexOf('async autotestMoodleplus')).includes('hud-more-chip')
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodleplus')).includes("setGunMag('pistol', 7, false)")
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodleplus')).includes('(7/15)')
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodleplus')).includes("h.panic()")
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodleplus')).includes('autotestSleep(30000)'), '');
// Pin membership (không pin thứ tự đuôi): thứ tự đầy đủ chỉ pin ở check_autotest3d.mjs
// (EXPECTED_AUTOTESTS); thêm test mới vào cuối AUTOTEST_NAMES không được làm pin này stale.
check('wiring: check_autotest3d liệt kê moodleplus (moodleplus là test thứ 100) + các test sau nó có mặt trong AUTOTEST_NAMES (membership, không pin thứ tự đuôi)',
  ['streetlife', 'calories', 'jamsignal', 'moodleplus', 'playerrig', 'lootqty', 'deadcode', 'hudoverlap', 'modalfilter', 'mobilereload', 'modalgrid', 'poimap', 'radioquest', 'moodlefix', 'charpanel', 'safezone', 'toastfix', 'warmhanoi', 'herostand', 'wildcull'].every((n) => autoSrc.includes(`'${n}',`)), '');check('wiring: check_all đăng ký check_moodleplus3d.mjs', checkAll.includes('check_moodleplus3d.mjs'), 'not registered');check('README: có mục moodleplus', readme.includes('moodleplus') && readme.includes('check_moodleplus3d.mjs'), 'README not updated');
console.log(`\nmoodleplus3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
