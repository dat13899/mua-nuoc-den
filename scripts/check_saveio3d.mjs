// Xuất/nhập save + báo lỗi khi ghi save kiểu Project Zomboid
// (UI đợt 10): màn Load có nút ⬇ Xuất từng ô (tải file JSON v5,
// tên file có tên nhân vật + ngày game) + nút ⬆ Nhập save từ file
// (validate v5 + mapFp + có state rồi ghi ô trống đầu tiên, file
// rác/sai version bị từ chối + toast rõ lý do); ghi save lỗi
// (localStorage đầy/bị chặn) thì HUD báo "Lỗi lưu" + toast, không
// còn catch im lặng. Không đổi format v5, không thêm field save.
// Fail-on-old: FAILS on master 767fb47 (no saveio3d.ts).
// Run: node scripts/check_saveio3d.mjs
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

const out = join(tmpdir(), 'check-saveio3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-saveio3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const ioSrc = readFileSync('src/renderer3d/saveio3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const MAP_FP = 'hc:ae3a993aec631c63|pc:89ee5eb62fd60903|gh:e8dc2873e59d0f32|bm:e381959f7fe01385';
const good = (over = {}) => JSON.stringify({ v: 5, mapFp: MAP_FP, savedAt: Date.now(), state: { charName: 'Anh Ba', day: 3, gameMinutes: 600, difficulty: 'normal' }, ...over });

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('saveio3d: no three import', !/from\s+['"]three['"]/.test(ioSrc), 'imports three');
check('saveio3d: no document usage', !/\bdocument\./.test(ioSrc), 'touches document');
check('saveio3d: no window usage', !/\bwindow\./.test(ioSrc), 'touches window');
check('saveio3d: no localStorage usage', !/\blocalStorage\b/.test(ioSrc), 'touches localStorage');
check('saveio3d: exports validate + filename + firstEmptySlot',
  typeof m.validateSaveFileText === 'function' && typeof m.saveExportFileName === 'function'
  && typeof m.sanitizeSaveFileNamePart === 'function' && typeof m.firstEmptySlot === 'function', '');

// --- 1. Luật thuần: validate ---------------------------------------------
check('validate: file v5 + mapFp đúng + có state thì ok',
  m.validateSaveFileText(good()).ok === true, '');
check('validate: không phải JSON thì từ chối + lý do JSON',
  (() => { const r = m.validateSaveFileText('khong phai json {{['); return !r.ok && r.reason.includes('JSON'); })(), '');
check('validate: JSON không phải object thì từ chối',
  (() => { const r = m.validateSaveFileText('[1,2,3]'); return !r.ok; })(), '');
check('validate: v4 thì từ chối + lý do nhắc v5',
  (() => { const r = m.validateSaveFileText(good({ v: 4 })); return !r.ok && r.reason.includes('v5'); })(), '');
check('validate: mapFp sai thì từ chối + lý do bản đồ cũ',
  (() => { const r = m.validateSaveFileText(good({ mapFp: 'hc:cu' })); return !r.ok && r.reason.includes('bản đồ cũ'); })(), '');
check('validate: thiếu state thì từ chối',
  (() => { const r = m.validateSaveFileText(JSON.stringify({ v: 5, mapFp: MAP_FP, savedAt: Date.now() })); return !r.ok && r.reason.includes('state'); })(), '');
check('validate: save cũ không có mapFp nhưng savedAt sau regen thì vẫn ok (grandfather như readSaveSlot)',
  m.validateSaveFileText(JSON.stringify({ v: 5, savedAt: 1796650405000, state: { charName: 'A', day: 1 } })).ok === true, '');
check('validate: save cũ không mapFp mà savedAt trước regen thì từ chối',
  m.validateSaveFileText(JSON.stringify({ v: 5, savedAt: 1000000000000, state: { charName: 'A', day: 1 } })).ok === false, '');

// --- 2. Luật thuần: tên file + ô trống ------------------------------------
check('filename: tên + ngày đúng dạng hanoi-zomboid-<tên>-ngay<N>.json',
  m.saveExportFileName('Anh Ba', 3) === 'hanoi-zomboid-anh-ba-ngay3.json'
  && m.saveExportFileName('Nguyễn Văn A', 12) === 'hanoi-zomboid-nguyen-van-a-ngay12.json', '');
check('filename: tên toàn ký tự lạ / ngày lạ thì về mặc định an toàn',
  m.saveExportFileName('!!!', 0) === 'hanoi-zomboid-nhan-vat-ngay1.json'
  && m.saveExportFileName('', -5) === 'hanoi-zomboid-nhan-vat-ngay1.json', '');
check('firstEmptySlot: ô trống đầu tiên, đầy thì null',
  m.firstEmptySlot([null, { slot: 2 }, null]) === 1
  && m.firstEmptySlot([{ slot: 1 }, null, { slot: 3 }]) === 2
  && m.firstEmptySlot([{ slot: 1 }, { slot: 2 }, { slot: 3 }]) === null
  && m.firstEmptySlot([null, null, null]) === 1, '');

// --- 3. Wiring main3d ------------------------------------------------------
check('main3d: import saveio3d (validate + filename + firstEmptySlot)',
  main3d.includes("import { firstEmptySlot, saveExportFileName, validateSaveFileText } from './saveio3d';"), '');
check('saveGame: catch lỗi ghi thì HUD báo "Lỗi lưu" + toast, không còn catch im lặng',
  main3d.includes("hudSave.textContent = '💾 Lỗi lưu'")
  && main3d.includes('Không lưu được tiến trình')
  && !main3d.includes('} catch { /* ignore */ }'), '');
check('saveGame: lưu tay lỗi thì toast mọi lần, autosave lỗi chỉ báo 1 lần cho tới khi ghi lại được',
  main3d.includes('if (!silent || !saveFailToastShown)')
  && main3d.includes('saveFailToastShown = false'), '');
check('saveGame: ghi thành công vẫn cập nhật giờ HUD như cũ + xóa cờ lỗi lần trước',
  main3d.includes("hudSave.textContent = `💾 ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`")
  && main3d.includes('lastSaveFailed = false;'), '');
check('export: đọc payload thô + tải file đúng tên (không serialize lại)',
  main3d.includes('function readSaveSlotRaw(slot: number): string | null')
  && main3d.includes('function exportSaveSlot(slot: number): void')
  && main3d.includes('downloadTextFile(saveExportFileName(meta.charName, meta.day), raw)')
  && main3d.includes("new Blob([text], { type: 'application/json' })")
  && main3d.includes('a.download = filename'), '');
check('export: nút ⬇ Xuất ở từng ô có save trên màn Load (data-export)',
  main3d.includes("expBtn.dataset.export = String(slot)")
  && main3d.includes("expBtn.textContent = '⬇ Xuất'")
  && main3d.includes("'[data-load],[data-del],[data-export]'")
  && main3d.includes('if (t.dataset.export) { exportSaveSlot(slot); return; }'), '');
check('import: validate rồi ghi nguyên text vào ô trống đầu tiên, render lại màn Load + menu',
  main3d.includes('function importSaveFileText(text: string): number | null')
  && main3d.includes('const v = validateSaveFileText(text);')
  && main3d.includes('const slot = firstEmptySlot(listSaveSlotMetas());')
  && main3d.includes('localStorage.setItem(saveKeyForSlot(slot), text);')
  && main3d.includes('renderLoadScreen();\n  refreshMenuContinue();'), '');
check('import: cả 3 ô đầy thì từ chối bằng toast, không ghi đè ô nào',
  main3d.includes('Cả 3 ô save đều đầy'), '');
check('import: nút Nhập mở input file ẩn, change đọc file rồi gọi import (guard ?. cho HTML cũ lệch cache)',
  main3d.includes("document.getElementById('load-import')?.addEventListener('click'")
  && main3d.includes("document.getElementById('load-import-file')?.addEventListener('change'")
  && main3d.includes('const text = await file.text();')
  && main3d.includes('importSaveFileText(text);'), '');

// --- 4. HTML/CSS -------------------------------------------------------------
check('index.html: nút Nhập + input file ẩn trong màn Load; 3d.html byte-identical',
  indexHtml.includes('id="load-import"') && indexHtml.includes('⬆ Nhập save từ file')
  && indexHtml.includes('id="load-import-file"') && indexHtml.includes('accept=".json,application/json"')
  && indexHtml === html3d, '');
check('index.html: CSS load-io-row (2 nút cạnh nhau dưới danh sách ô)',
  indexHtml.includes('.load-io-row { display: flex; gap: 8px; }')
  && indexHtml.includes('.load-io-row .menu-btn { margin: 0; flex: 1; }'), '');

// --- 5. Autotest saveio (thứ 73) ------------------------------------------
check('autotest: có test saveio (NAMES + dispatch + method)',
  autoSrc.includes("'saveio'") && autoSrc.includes('saveio: () => this.autotestSaveio()')
  && autoSrc.includes('async autotestSaveio()'), '');
check('autotest: test kiểm xuất đúng file v5 + nhập vào ô khác tải được + ghi lỗi toast/HUD + file rác/v4 bị từ chối',
  autoSrc.includes('xuất ô 1 ra file JSON v5 đúng tên/ngày')
  && autoSrc.includes('nhập file đó vào ô 2 rồi tải chơi được')
  && autoSrc.includes('ghi lỗi thì toast + HUD "Lỗi lưu"')
  && autoSrc.includes('nhập file rác + save v4 đều bị từ chối'), '');
check('wiring: check_autotest3d pin 102 test (saveio là test thứ 73)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'saveio'"), '');

// --- 6. Đăng ký check_all ---------------------------------------------------
check('check_all: đăng ký check_saveio3d sau check_dragdrop3d',
  checkAll.includes('check_saveio3d.mjs')
  && checkAll.indexOf('check_saveio3d.mjs') > checkAll.indexOf('check_dragdrop3d.mjs'), '');

console.log(`\nsaveio3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
