// Bảng "Đồ đang mặc" trong panel nhân vật [K] kiểu Project Zomboid
// (UI đợt 11): đủ 4 slot Đầu/Thân/Tay/Chân, tên món + độ bền x/y +
// nút Tháo (gọi đúng toggleClothing đã có) + nút Vá (gọi đúng
// repairClothing đã có, chỉ hiện khi hao độ bền và túi có Vải +
// Chỉ); bảng render lại mỗi lần mở [K] và sau Tháo/Vá. Không đổi
// logic quần áo, không thêm món, không bump save v5.
// Fail-on-old: FAILS on master 2132f23 (không có #skills-worn).
// Run: node scripts/check_wornpanel3d.mjs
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

const out = join(tmpdir(), 'check-wornpanel3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['src/renderer3d/clothing3d.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const C = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const skillsFn = section(main3d, 'function renderSkillsModal', 'function renderRadioModal');
const clothingSrc = readFileSync('src/renderer3d/clothing3d.ts', 'utf8');

// --- 0. Thuần: wornPanelRows — 4 slot cố định, Vá đúng luật ------------
const empty = { head: null, torso: null, hands: null, feet: null };
const rowsEmpty = C.wornPanelRows(empty, true, true);
check('wornPanelRows: túi trống → 4 hàng đúng thứ tự Đầu/Thân/Tay/Chân, id null, không Vá được',
  rowsEmpty.map((r) => r.slot).join(',') === 'head,torso,hands,feet'
  && rowsEmpty.every((r) => r.id === null && r.canRepair === false), JSON.stringify(rowsEmpty));
const full = {
  head: { id: 'moto_helmet', durability: 100 },
  torso: { id: 'winter_jacket', durability: 80 },
  hands: null,
  feet: { id: 'military_boots', durability: 100 },
};
const rowsFull = C.wornPanelRows(full, true, true);
check('wornPanelRows: độ bền đầy + đủ vật liệu → canRepair false, durabilityMax đúng món (100/80/100)',
  rowsFull[0].durabilityMax === 100 && rowsFull[1].durabilityMax === 80 && rowsFull[3].durabilityMax === 100
  && rowsFull.every((r) => r.canRepair === false), JSON.stringify(rowsFull));
const worn = {
  head: null,
  torso: { id: 'winter_jacket', durability: 40 },
  hands: null,
  feet: null,
};
check('wornPanelRows: hao độ bền + đủ Vải/Chỉ → canRepair true đúng slot Thân',
  C.wornPanelRows(worn, true, true)[1].canRepair === true
  && C.wornPanelRows(worn, true, true).filter((r) => r.canRepair).length === 1, '');
check('wornPanelRows: hao độ bền nhưng thiếu Vải → canRepair false',
  C.wornPanelRows(worn, false, true)[1].canRepair === false, '');
check('wornPanelRows: hao độ bền nhưng thiếu Chỉ → canRepair false',
  C.wornPanelRows(worn, true, false)[1].canRepair === false, '');
check('wornPanelRows: slot trống không bịa durabilityMax (0)',
  C.wornPanelRows(empty, true, true).every((r) => r.durabilityMax === 0 && r.durability === 0), '');

// --- 1. HTML: div #skills-worn trong modal [K] ---------------------------
check('HTML: modal [K] có div #skills-worn',
  indexHtml.includes('id="skills-worn"'), '');
check('HTML: #skills-worn nằm trong #modal-skills, sau #skills-char, trước #skills-list, trước hàng nút hành động (đợt 20: bảng đồ mặc lên trước kỹ năng)',
  indexHtml.indexOf('id="skills-worn"') > indexHtml.indexOf('id="modal-skills"')
  && indexHtml.indexOf('id="skills-worn"') > indexHtml.indexOf('id="skills-char"')
  && indexHtml.indexOf('id="skills-worn"') < indexHtml.indexOf('id="skills-list"')
  && indexHtml.indexOf('id="skills-worn"') < indexHtml.indexOf('id="act-sleep"'), '');
check('HTML: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');
check('CSS: có class .worn-row/.worn-slot/.worn-name + marker UI đợt 11',
  indexHtml.includes('.worn-row') && indexHtml.includes('.worn-slot') && indexHtml.includes('.worn-name')
  && indexHtml.includes('UI đợt 11 — bảng đồ đang mặc'), '');

// --- 2. Wiring: renderSkillsModal vẽ bảng, nút gọi đúng hàm đã có --------
check('wiring: renderSkillsModal vẽ #skills-worn bằng wornPanelRows + vật liệu túi thật',
  skillsFn.includes("document.getElementById('skills-worn')!")
  && skillsFn.includes("wornPanelRows(clothingWorn, countItem('cloth') >= 1, countItem('thread') >= 1)"), '');
check('wiring: hàng hiện tên món + độ bền x/y, slot trống hiện —',
  skillsFn.includes("ITEMS[r.id].name") && skillsFn.includes('${r.durability}/${r.durabilityMax}')
  && skillsFn.includes("const name = r.id ? ITEMS[r.id].name : '—'"), '');
check('wiring: nút Tháo gọi toggleClothing rồi render lại panel [K]',
  skillsFn.includes('data-worn-unwear') && skillsFn.includes('toggleClothing(b.getAttribute(\'data-worn-unwear\')!)')
  && skillsFn.includes('renderSkillsModal();'), '');
check('wiring: nút Vá gọi repairClothing rồi render lại panel [K]',
  skillsFn.includes('data-worn-repair') && skillsFn.includes('repairClothing(b.getAttribute(\'data-worn-repair\')! as ClothingSlot)'), '');
check('wiring: Vá chỉ hiện khi canRepair (không tự chế điều kiện riêng trong main3d)',
  skillsFn.includes('r.canRepair ? `<button class="sm-btn ok" data-worn-repair="${r.slot}">Vá (+35)</button>` : \'\'')
  && !skillsFn.includes("countItem('cloth') >= 1 && countItem('thread') >= 1"), '');
check('wiring: bảng [K] không tự viết lại logic mặc/tháo/vá (không wearClothing/unwearClothing/repairClothingItem trực tiếp)',
  !skillsFn.includes('wearClothing(') && !skillsFn.includes('unwearClothing(')
  && !skillsFn.includes('repairClothingItem(') && !skillsFn.includes('saveGame('), '');
check('wiring: logic quần áo không đổi — 7 món, không thêm món mới',
  (clothingSrc.match(/id: '(moto_helmet|winter_beanie|winter_jacket|leather_jacket|hide_armor|work_gloves|military_boots)', slot:/g) ?? []).length === 7, '');

// --- 3. Autotest wornpanel (thứ 76) ---------------------------------------
check('autotest: có test wornpanel (NAMES + dispatch + method)',
  autoSrc.includes("'wornpanel'") && autoSrc.includes('wornpanel: () => this.autotestWornpanel()')
  && autoSrc.includes('async autotestWornpanel()'), '');
check('autotest: test mở [K] bằng đúng phím K',
  autoSrc.includes("new KeyboardEvent('keydown', { code: 'KeyK' })"), '');
check('autotest: test kiểm đủ 4 slot + tên/độ bền 2 món mặc',
  autoSrc.includes("'Đầu,Thân,Tay,Chân'") && autoSrc.includes("includes('100/100')") && autoSrc.includes("includes('80/80')"), '');
check('autotest: test kiểm Vá chỉ hiện khi hao độ bền + vá thật +35 tốn Vải/Chỉ',
  autoSrc.includes('data-worn-repair="torso"') && autoSrc.includes('durability !== 75') && autoSrc.includes("countItem('cloth') !== 0"), '');
check('autotest: test kiểm Tháo từ [K] trả áo về túi + bảng cập nhật',
  autoSrc.includes('data-worn-unwear="winter_jacket"') && autoSrc.includes("countItem('winter_jacket') !== 1"), '');

// --- 4. Đăng ký check_all + pin cũ ---------------------------------------
check('check_all: đăng ký check_wornpanel3d sau check_saveio3d',
  checkAll.includes('check_wornpanel3d.mjs')
  && checkAll.indexOf('check_wornpanel3d.mjs') > checkAll.indexOf('check_saveio3d.mjs'), '');
check('wiring: check_autotest3d liệt kê wornpanel (wornpanel là test thứ 76)',
  checkAutotest.includes("'wornpanel'"), '');

console.log(`\nwornpanel3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
