// Xuất/nhập save ở menu Tạm dừng kiểu Project Zomboid (UI đợt 12):
// modal pause có nút ⬇ Xuất save / ⬆ Nhập save tái dùng ĐÚNG
// exportSaveSlot + importSaveFileText của màn Load (đợt 10), không
// viết lại logic validate/ghi. Xuất: lưu tay trước để file chứa
// tiến trình mới nhất rồi xuất đúng ô đang chơi; lưu lỗi thì dừng
// (toast "Không lưu được" đã báo), không xuất file cũ mèm. Nhập:
// ghi vào ô trống đầu tiên, KHÔNG BAO GIỜ ghi đè ô đang chơi; 3 ô
// đầy / file rác thì từ chối + toast; nhập xong chỉ toast báo ô mấy,
// không tự load ô đó; pause vẫn mở sau xuất/nhập. Không đổi logic
// save, không bump v5.
// Fail-on-old: FAILS on master 870c62d (no #pause-export).
// Run: node scripts/check_pausesave3d.mjs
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

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 1. HTML: 2 nút + input file ẩn trong modal pause ----------------------
check('index.html: modal pause có nút ⬇ Xuất save / ⬆ Nhập save + input file ẩn, 3d.html byte-identical',
  indexHtml.includes('id="pause-export"') && indexHtml.includes('⬇ Xuất save')
  && indexHtml.includes('id="pause-import"') && indexHtml.includes('⬆ Nhập save')
  && indexHtml.includes('id="pause-import-file"') && indexHtml.includes('accept=".json,application/json"')
  && indexHtml === html3d, '');
check('index.html: 2 nút mới nằm trong #modal-pause, sau nút Lưu tiến trình, trước nút Về Menu chính',
  indexHtml.indexOf('id="pause-export"') > indexHtml.indexOf('id="pause-save"')
  && indexHtml.indexOf('id="pause-import"') > indexHtml.indexOf('id="pause-export"')
  && indexHtml.indexOf('id="pause-menu"') > indexHtml.indexOf('id="pause-import"')
  && indexHtml.indexOf('id="pause-export"') > indexHtml.indexOf('id="modal-pause"'), '');
check('index.html: nút Lưu tiến trình + Về Menu chính giữ nguyên',
  indexHtml.includes('id="pause-save"') && indexHtml.includes('💾 Lưu tiến trình')
  && indexHtml.includes('id="pause-menu"') && indexHtml.includes('🏠 Về Menu chính'), '');

// --- 2. Wiring main3d: xuất --------------------------------------------------
check('export: bấm ⬇ Xuất thì lưu tay trước rồi xuất đúng ô đang chơi',
  main3d.includes("document.getElementById('pause-export')?.addEventListener('click'")
  && main3d.includes('saveGame(false);\n  if (lastSaveFailed) return;\n  exportSaveSlot(currentSaveSlot);'), '');
check('export: lưu lỗi thì dừng, không xuất file cũ mèm (lastSaveFailed đã toast "Không lưu được")',
  main3d.includes('if (lastSaveFailed) return;'), '');
check('export: xuất xong không đóng modal pause (không closeAllModals trong handler xuất)',
  (() => {
    const i = main3d.indexOf("document.getElementById('pause-export')?.addEventListener('click'");
    const j = main3d.indexOf("document.getElementById('pause-import')?.addEventListener('click'");
    return i !== -1 && j !== -1 && !main3d.slice(i, j).includes('closeAllModals');
  })(), '');

// --- 3. Wiring main3d: nhập --------------------------------------------------
check('import: bấm ⬆ Nhập thì mở input file ẩn, change đọc file rồi gọi import (guard ?. cho HTML cũ lệch cache)',
  main3d.includes("document.getElementById('pause-import')?.addEventListener('click'")
  && main3d.includes("document.getElementById('pause-import-file')?.addEventListener('change'")
  && main3d.includes('const text = await file.text();')
  && main3d.includes('importSaveFileText(text);'), '');
check('import: tái dùng đúng importSaveFileText của màn Load — validate rồi ghi ô trống đầu tiên, không ghi đè ô đang chơi',
  main3d.includes('function importSaveFileText(text: string): number | null')
  && main3d.includes('const v = validateSaveFileText(text);')
  && main3d.includes('const slot = firstEmptySlot(listSaveSlotMetas());')
  && main3d.includes('localStorage.setItem(saveKeyForSlot(slot), text);'), '');
check('import: 3 ô đầy thì từ chối bằng toast, không ghi đè ô nào',
  main3d.includes('Cả 3 ô save đều đầy'), '');
check('import: không tự load ô vừa nhập (không continueFromSlot trong importSaveFileText)',
  (() => {
    const i = main3d.indexOf('function importSaveFileText(text: string): number | null');
    const j = main3d.indexOf('function refreshMenuContinue()');
    return i !== -1 && j !== -1 && !main3d.slice(i, j).includes('continueFromSlot');
  })(), '');

// --- 4. Autotest pausesave (thứ 78) -----------------------------------------
check('autotest: có test pausesave (NAMES + dispatch + method)',
  autoSrc.includes("'pausesave'") && autoSrc.includes('pausesave: () => this.autotestPausesave()')
  && autoSrc.includes('async autotestPausesave()'), '');
check('autotest: test kiểm xuất đúng file v5 ô đang chơi + pause vẫn mở + nhập vào ô trống, ô đang chơi không đổi + 3 ô đầy từ chối + file rác từ chối',
  autoSrc.includes('xuất từ pause ra file JSON v5 đúng tên/ngày ô đang chơi, pause vẫn mở')
  && autoSrc.includes('nhập từ pause vào ô trống đầu tiên, ô đang chơi không đổi')
  && autoSrc.includes('3 ô đầy thì từ chối + toast')
  && autoSrc.includes('file rác bị từ chối, không ô nào đổi'), '');
check('wiring: check_autotest3d pin 102 test (pausesave là test thứ 78)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'pausesave'"), '');

// --- 5. Đăng ký check_all ---------------------------------------------------
check('check_all: đăng ký check_pausesave3d sau check_dragqty3d',
  checkAll.includes('check_pausesave3d.mjs')
  && checkAll.indexOf('check_pausesave3d.mjs') > checkAll.indexOf('check_dragqty3d.mjs'), '');

console.log(`\npausesave3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
