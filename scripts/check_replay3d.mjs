// Màn chết/thắng kiểu Project Zomboid (UI đợt 8): nút "Chơi lại ngay"
// + thời gian chơi thực (wall-clock, giờ:phút). Module thuần
// playtime3d.ts cộng dồn khi đang chơi, dừng khi Pause; lưu save
// field optional `playtimeSec` (không bump v5); màn chết/thắng hiện
// dòng thời gian chơi; màn Load hiện thêm thời gian chơi mỗi ô.
// Fail-on-old: FAILS on master 2a38dba (no playtime3d.ts).
// Run: node scripts/check_replay3d.mjs
import { buildSync } from 'esbuild';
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

const out = join(tmpdir(), 'check-replay3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-replay3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const playSrc = readFileSync('src/renderer3d/playtime3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const save3d = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('playtime3d: no three import', !/from\s+['"]three['"]/.test(playSrc), 'imports three');
check('playtime3d: no document usage', !/\bdocument\./.test(playSrc), 'touches document');
check('playtime3d: no window usage', !/\bwindow\./.test(playSrc), 'touches window');
check('playtime3d: exports format + parse + tick + save',
  typeof m.formatPlaytimeVi === 'function' && typeof m.parsePlaytimeSec === 'function'
  && typeof m.tickPlaytime === 'function' && typeof m.getPlaytimeSec === 'function'
  && typeof m.setPlaytimeSec === 'function' && typeof m.resetPlaytime === 'function'
  && typeof m.registerPlaytimeSave === 'function', '');

// --- 1. Định dạng + chuẩn hóa -------------------------------------------
check('formatPlaytimeVi: 8040s -> "2 giờ 14 phút"',
  m.formatPlaytimeVi(8040) === '2 giờ 14 phút', m.formatPlaytimeVi(8040));
check('formatPlaytimeVi: 3660s -> "1 giờ 1 phút", 2700s -> "45 phút", 0s -> "0 phút"',
  m.formatPlaytimeVi(3660) === '1 giờ 1 phút' && m.formatPlaytimeVi(2700) === '45 phút'
  && m.formatPlaytimeVi(0) === '0 phút' && m.formatPlaytimeVi(59) === '0 phút'
  && m.formatPlaytimeVi(3600) === '1 giờ 0 phút', '');
check('parsePlaytimeSec: lạ/thiếu/âm -> 0, 90.7 -> 90',
  m.parsePlaytimeSec(undefined) === 0 && m.parsePlaytimeSec('abc') === 0
  && m.parsePlaytimeSec(-5) === 0 && m.parsePlaytimeSec(90.7) === 90
  && m.parsePlaytimeSec(null) === 0, '');

// --- 2. Cộng dồn wall-clock ----------------------------------------------
m.setPlaytimeSec(100);
m.tickPlaytime(1000, false); // mốc đầu, chưa cộng
m.tickPlaytime(2000, false); // +1s
check('tickPlaytime: cộng dồn wall-clock khi đang chơi (100 -> 101)',
  Math.abs(m.getPlaytimeSec() - 101) < 1e-9, String(m.getPlaytimeSec()));
m.tickPlaytime(21000, false); // gap 19s -> kẹp 5s
check('tickPlaytime: một frame kẹp tối đa 5s (101 -> 106, không 120)',
  Math.abs(m.getPlaytimeSec() - 106) < 1e-9, String(m.getPlaytimeSec()));
m.tickPlaytime(22000, true); // pause: không cộng, xóa mốc
m.tickPlaytime(30000, false); // resume: chỉ lập mốc mới
m.tickPlaytime(31000, false); // +1s
check('tickPlaytime: pause không cộng + resume không ăn quãng pause (106 -> 107)',
  Math.abs(m.getPlaytimeSec() - 107) < 1e-9, String(m.getPlaytimeSec()));
m.resetPlaytime();
check('resetPlaytime: về 0', m.getPlaytimeSec() === 0, String(m.getPlaytimeSec()));

// --- 3. Fragment save (live, chỉ fragment playtime đăng ký ở đây) --------
m.registerPlaytimeSave();
check('save3d: fragment id playtime + key playtimeSec cuối registry',
  m.saveFragmentIds().at(-1) === 'playtime' && m.saveFragmentKeys().at(-1) === 'playtimeSec',
  `${JSON.stringify(m.saveFragmentIds())} / ${JSON.stringify(m.saveFragmentKeys())}`);
{
  const host = { getPlaytimeSec: () => m.getPlaytimeSec(), setPlaytimeSec: (s) => { m.setPlaytimeSec(s); } };
  m.setPlaytimeSec(5400);
  const payload = m.assembleSave({ playtime: host });
  check('fragment save: assembleSave ghi playtimeSec 5400',
    payload.playtimeSec === 5400, JSON.stringify(payload));
  m.setPlaytimeSec(0);
  m.restoreSave({ playtimeSec: 5400 }, { playtime: host }, 'main');
  check('fragment restore: đọc lại playtimeSec 5400', m.getPlaytimeSec() === 5400, String(m.getPlaytimeSec()));
  m.restoreSave({}, { playtime: host }, 'main');
  check('fragment restore: save cũ thiếu field -> 0, không throw', m.getPlaytimeSec() === 0, String(m.getPlaytimeSec()));
}

// --- 4. SaveSlotMeta: có field / thiếu field ------------------------------
{
  const base = { v: 5, state: { charName: 'Test', day: 3, gameMinutes: 540, difficulty: 'normal' }, savedAt: 1700000000000 };
  const withPt = m.saveSlotMeta(1, { ...base, playtimeSec: 5400 });
  const withoutPt = m.saveSlotMeta(2, base);
  check('saveSlotMeta: có playtimeSec -> 5400', withPt?.playtimeSec === 5400, JSON.stringify(withPt));
  check('saveSlotMeta: save cũ thiếu field -> playtimeSec undefined (màn Load hiện "—")',
    withoutPt?.playtimeSec === undefined, JSON.stringify(withoutPt));
  const badPt = m.saveSlotMeta(1, { ...base, playtimeSec: 'lạ' });
  check('saveSlotMeta: playtimeSec lạ -> undefined, không throw', badPt?.playtimeSec === undefined, JSON.stringify(badPt));
}

// --- 5. Wiring main3d ------------------------------------------------------
check('save3d: SaveCtx có host playtime',
  save3d.includes('playtime?: PlaytimeSaveHost'), '');
check('main3d: import playtime3d (format/get/reset/set/tick + save)',
  main3d.includes("from './playtime3d'") && main3d.includes('formatPlaytimeVi')
  && main3d.includes('tickPlaytime') && main3d.includes('resetPlaytime'), '');
check('main3d: đăng ký registerPlaytimeSave sau registerInvpolishSave',
  main3d.includes('registerPlaytimeSave()')
  && main3d.indexOf('registerPlaytimeSave()') > main3d.indexOf('registerInvpolishSave()'), '');
check('main3d: buildSaveCtx có playtime host',
  main3d.includes('playtime: playtimeSaveHost'), '');
check('main3d: animate cộng dồn playtime khi playing, dừng khi isSimPaused',
  main3d.includes('tickPlaytime(performance.now(), isSimPaused())'), '');
check('main3d: startNewCharacterRun reset playtime về 0',
  main3d.includes('resetPlaytime()'), '');
check('main3d: màn chết hiện thời gian chơi thực',
  main3d.includes('Thời gian chơi thực: <b>${formatPlaytimeVi(getPlaytimeSec())}</b>'), '');
check('main3d: màn thắng hiện thời gian chơi thực',
  main3d.indexOf('Thời gian chơi thực: <b>${formatPlaytimeVi(getPlaytimeSec())}</b>')
  !== main3d.lastIndexOf('Thời gian chơi thực: <b>${formatPlaytimeVi(getPlaytimeSec())}</b>'), '');
check('main3d: nút Chơi lại ngay gọi startNewCharacterRun (chết + thắng)',
  main3d.includes("getElementById('btn-replay')") && main3d.includes("getElementById('btn-win-replay')")
  && main3d.includes('void startNewCharacterRun()'), '');
check('main3d: màn Load hiện thời gian chơi mỗi ô, thiếu field -> "—"',
  main3d.includes('Thời gian chơi: ${meta.playtimeSec !== undefined ? formatPlaytimeVi(meta.playtimeSec) : \'—\'}'), '');
check('check_save3d: EXPECTED_IDS/KEYS có playtime/playtimeSec cuối danh sách',
  checkSave.includes("'invpolish', 'craftfilter', 'playtime'") && checkSave.includes("'favorites', 'favRecipes', 'playtimeSec'"), '');

// --- 6. HTML: 2 nút replay + CSS + byte-identical --------------------------
check('index.html: nút "🔄 Chơi lại ngay" ở màn chết (#btn-replay)',
  indexHtml.includes('id="btn-replay"') && indexHtml.includes('🔄 Chơi lại ngay'), '');
check('index.html: nút "🔄 Chơi lại ngay" ở màn thắng (#btn-win-replay)',
  indexHtml.includes('id="btn-win-replay"'), '');
check('index.html: nút Về Menu chính vẫn còn ở cả 2 màn',
  indexHtml.includes('id="btn-respawn"') && indexHtml.includes('id="btn-win-menu"'), '');
check('index.html: CSS block marker UI đợt 8 + .replay-btns',
  indexHtml.includes('/* UI đợt 8: replay */') && indexHtml.includes('.replay-btns'), '');
check('3d.html byte-identical với index.html', indexHtml === html3d, 'khác nhau');

// --- 7. Autotest replay (test thứ 63) --------------------------------------
check('autotest: có test replay (NAMES + dispatch + method)',
  autoSrc.includes("'replay'") && autoSrc.includes('replay: () => this.autotestReplay()')
  && autoSrc.includes('async autotestReplay()'), '');
check('wiring: check_autotest3d pin 100 test (replay là test thứ 63)',
  checkAutotest.includes('length === 100') && checkAutotest.includes("'replay'"), '');
check('autotest host: triggerWin + get/setPlaytimeSec cho test replay',
  autoSrc.includes('triggerWin(): void;') && autoSrc.includes('getPlaytimeSec(): number;')
  && autoSrc.includes('setPlaytimeSec(s: number): void;'), '');

// --- 8. Đăng ký check_all ---------------------------------------------------
check('check_all: đăng ký check_replay3d sau check_hudlayout23d',
  checkAll.includes('check_replay3d.mjs')
  && checkAll.indexOf('check_replay3d.mjs') > checkAll.indexOf('check_hudlayout23d.mjs'), '');

console.log(`\nreplay3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
