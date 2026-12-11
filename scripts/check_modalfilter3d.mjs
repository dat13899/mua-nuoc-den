// Lọc + sắp xếp modal kiểu Project Zomboid (UI đợt 18): chip lọc
// nhật ký đài theo loại (12 loại + Tất cả, kèm số lượng), chip lọc
// tab Thông báo [J] theo mức độ (3 mức + Tất cả, kèm số lượng),
// dropdown Sắp xếp modal Chế tạo [C] / Nấu ăn [K] (Mặc định / Tên
// A–Z / XP cao → thấp), prompt xem TV hiện số phút còn lại + toast
// bắt đầu xem dặn đúng luật rời xa TV 2,5 m. Nhớ theo phiên, không
// lưu save, không bump v5. Không đổi logic phát sóng / nhiệm vụ /
// chế tạo / nấu ăn / xem TV, không đổi thứ tự gốc khi sort Mặc định.
// Fail-on-old: FAILS on master c83a364e (no filterRadioLogEntries,
// no filterToastLogEntries, no sortRecipeRows).
// Run: node scripts/check_modalfilter3d.mjs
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

const out = join(tmpdir(), 'check-modalfilter3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-modalfilter3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const radioSrc = readFileSync('src/renderer3d/radio3d.ts', 'utf8');
const toastSrc = readFileSync('src/renderer3d/toastlog3d.ts', 'utf8');
const craftSrc = readFileSync('src/renderer3d/craftsearch3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const moodSrc = readFileSync('src/renderer3d/moodstats3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('radio3d: no three import', !/from\s+['"]three['"]/.test(radioSrc), 'imports three');
check('radio3d: no document/window usage', !/\bdocument\./.test(radioSrc) && !/\bwindow\./.test(radioSrc), 'touches document/window');
check('toastlog3d: no three import', !/from\s+['"]three['"]/.test(toastSrc), 'imports three');
check('toastlog3d: no document/window usage', !/\bdocument\./.test(toastSrc) && !/\bwindow\./.test(toastSrc), 'touches document/window');
check('craftsearch3d: no three import', !/from\s+['"]three['"]/.test(craftSrc), 'imports three');
check('craftsearch3d: no document/window usage', !/\bdocument\./.test(craftSrc) && !/\bwindow\./.test(craftSrc), 'touches document/window');
check('exports: filterRadioLogEntries + RADIO_FILTER_ORDER (13) + RADIO_KIND_LABEL',
  typeof m.filterRadioLogEntries === 'function'
  && m.RADIO_FILTER_ORDER.length === 13 && m.RADIO_FILTER_ORDER[0] === 'all'
  && m.RADIO_KIND_LABEL.weather === 'Thời tiết' && m.RADIO_KIND_LABEL.quest === 'Nhiệm vụ'
  && m.RADIO_KIND_LABEL.survivor === 'Người sống sót' && m.RADIO_KIND_LABEL.heli === 'Trực thăng', '');
check('exports: filterToastLogEntries + TOAST_FILTER_ORDER + TOAST_LEVEL_LABEL',
  typeof m.filterToastLogEntries === 'function'
  && JSON.stringify(m.TOAST_FILTER_ORDER) === JSON.stringify(['all', 'normal', 'critical', 'hint'])
  && m.TOAST_LEVEL_LABEL.normal === 'Thường' && m.TOAST_LEVEL_LABEL.critical === 'Nghiêm trọng'
  && m.TOAST_LEVEL_LABEL.hint === 'Gợi ý', '');
check('exports: CRAFT_SORTS (3) + craftSortNameKey + sortRecipeRows',
  typeof m.sortRecipeRows === 'function' && typeof m.craftSortNameKey === 'function'
  && JSON.stringify(m.CRAFT_SORTS.map((s) => s.id)) === JSON.stringify(['default', 'name', 'xp'])
  && JSON.stringify(m.CRAFT_SORTS.map((s) => s.label)) === JSON.stringify(['Mặc định', 'Tên A–Z', 'XP cao → thấp']), '');

// --- 1. Lọc nhật ký đài theo loại -----------------------------------------
const radioLog = [
  { day: 1, hour: 6, kind: 'weather', text: 'Mưa' },
  { day: 1, hour: 6, kind: 'quest', text: 'Nhiệm vụ 1' },
  { day: 1, hour: 12, kind: 'weather', text: 'Nắng' },
  { day: 1, hour: 12, kind: 'survivor', text: 'Người sống sót' },
  { day: 1, hour: 18, kind: 'quest', text: 'Nhiệm vụ 2' },
  { day: 1, hour: 18, kind: 'heli', text: 'Trực thăng' },
  { day: 1, hour: 18, kind: 'weather', text: 'Mưa to' },
];
check("filter radio 'all': trả nguyên 7 mục, cùng tham chiếu",
  m.filterRadioLogEntries(radioLog, 'all').length === 7
  && m.filterRadioLogEntries(radioLog, 'all') === radioLog, '');
check("filter radio 'weather': 3 mục, giữ thứ tự log (6h, 12h, 18h)",
  m.filterRadioLogEntries(radioLog, 'weather').length === 3
  && m.filterRadioLogEntries(radioLog, 'weather').map((e) => e.hour).join(',') === '6,12,18', '');
check("filter radio 'quest': 2 mục nhiệm vụ",
  m.filterRadioLogEntries(radioLog, 'quest').length === 2
  && m.filterRadioLogEntries(radioLog, 'quest').map((e) => e.text).join(',') === 'Nhiệm vụ 1,Nhiệm vụ 2', '');
check("filter radio 'survivor'/'heli': mỗi loại 1 mục",
  m.filterRadioLogEntries(radioLog, 'survivor').length === 1
  && m.filterRadioLogEntries(radioLog, 'heli').length === 1, '');
check("filter radio 'siege'/'storm'/'power': 0 mục (không có loại đó)",
  m.filterRadioLogEntries(radioLog, 'siege').length === 0
  && m.filterRadioLogEntries(radioLog, 'storm').length === 0
  && m.filterRadioLogEntries(radioLog, 'power').length === 0, '');
check('filter radio không đổi gốc: log vẫn 7 mục, đúng thứ tự sau khi lọc đủ loại',
  (() => {
    m.RADIO_FILTER_ORDER.forEach((f) => m.filterRadioLogEntries(radioLog, f));
    return radioLog.length === 7 && radioLog.map((e) => e.kind).join(',') === 'weather,quest,weather,survivor,quest,heli,weather';
  })(), radioLog.map((e) => e.kind).join(','));
check('filter radio danh sách rỗng: all + quest đều 0 mục',
  m.filterRadioLogEntries([], 'all').length === 0 && m.filterRadioLogEntries([], 'quest').length === 0, '');

// --- 2. Lọc tab Thông báo theo mức độ -------------------------------------
const toastLog = [
  { msg: 'A', level: 'normal', day: 1, hour: 8, minute: 0 },
  { msg: 'B', level: 'critical', day: 1, hour: 9, minute: 0 },
  { msg: 'C', level: 'hint', day: 1, hour: 10, minute: 0 },
  { msg: 'D', level: 'critical', day: 1, hour: 11, minute: 0 },
  { msg: 'E', level: 'normal', day: 1, hour: 12, minute: 0 },
];
check("filter toast 'all': trả nguyên 5 mục, cùng tham chiếu",
  m.filterToastLogEntries(toastLog, 'all').length === 5
  && m.filterToastLogEntries(toastLog, 'all') === toastLog, '');
check("filter toast 'critical': 2 mục B + D, giữ thứ tự log",
  m.filterToastLogEntries(toastLog, 'critical').length === 2
  && m.filterToastLogEntries(toastLog, 'critical').map((t) => t.msg).join(',') === 'B,D', '');
check("filter toast 'normal': 2 mục A + E; 'hint': 1 mục C",
  m.filterToastLogEntries(toastLog, 'normal').length === 2
  && m.filterToastLogEntries(toastLog, 'normal').map((t) => t.msg).join(',') === 'A,E'
  && m.filterToastLogEntries(toastLog, 'hint').length === 1
  && m.filterToastLogEntries(toastLog, 'hint')[0].msg === 'C', '');
check('filter toast không đổi gốc: log vẫn 5 mục, đúng thứ tự sau khi lọc đủ mức',
  (() => {
    m.TOAST_FILTER_ORDER.forEach((f) => m.filterToastLogEntries(toastLog, f));
    return toastLog.length === 5 && toastLog.map((t) => t.msg).join(',') === 'A,B,C,D,E';
  })(), toastLog.map((t) => t.msg).join(','));

// --- 3. Sắp xếp chế tạo / nấu ăn -------------------------------------------
check("craftSortNameKey: bỏ emoji đầu + bỏ dấu ('🩹 Băng gạc sạch (×2)' -> 'bang gac sach (×2)', '🪤 Bẫy thỏ' -> 'bay tho')",
  m.craftSortNameKey('🩹 Băng gạc sạch (×2)') === 'bang gac sach (×2)'
  && m.craftSortNameKey('🪤 Bẫy thỏ') === 'bay tho'
  && m.craftSortNameKey('Đèn pin') === 'den pin', '');
const rows = [
  { name: '🪤 Bẫy thỏ', xp: 8 },
  { name: '🩹 Băng gạc sạch (×2)', xp: 10 },
  { name: '🔪 Dao găm', xp: 5 },
  { name: '🩹 Băng keo y tế', xp: 12 },
];
check("sort 'default': giữ đúng thứ tự gốc, trả bản copy (không cùng tham chiếu)",
  JSON.stringify(m.sortRecipeRows(rows, 'default').map((r) => r.name)) === JSON.stringify(['🪤 Bẫy thỏ', '🩹 Băng gạc sạch (×2)', '🔪 Dao găm', '🩹 Băng keo y tế'])
  && m.sortRecipeRows(rows, 'default') !== rows, '');
check("sort 'name': Tên A–Z (Băng gạc, Băng keo, Bẫy thỏ, Dao găm)",
  JSON.stringify(m.sortRecipeRows(rows, 'name').map((r) => r.name)) === JSON.stringify(['🩹 Băng gạc sạch (×2)', '🩹 Băng keo y tế', '🪤 Bẫy thỏ', '🔪 Dao găm']), '');
check("sort 'xp': XP cao → thấp (12, 10, 8, 5)",
  JSON.stringify(m.sortRecipeRows(rows, 'xp').map((r) => r.xp)) === JSON.stringify([12, 10, 8, 5]), '');
check("sort 'xp': hòa XP thì tên A–Z trước",
  JSON.stringify(m.sortRecipeRows([{ name: '🪤 Bẫy thỏ', xp: 10 }, { name: '🩹 Băng gạc sạch (×2)', xp: 10 }], 'xp').map((r) => r.name)) === JSON.stringify(['🩹 Băng gạc sạch (×2)', '🪤 Bẫy thỏ']), '');
check('sort không đổi gốc: rows vẫn 4 mục, đúng thứ tự sau khi sort đủ 3 kiểu',
  (() => {
    ['default', 'name', 'xp'].forEach((s) => m.sortRecipeRows(rows, s));
    return rows.length === 4 && rows.map((r) => r.name).join(',') === '🪤 Bẫy thỏ,🩹 Băng gạc sạch (×2),🔪 Dao găm,🩹 Băng keo y tế';
  })(), rows.map((r) => r.name).join(','));
check("sort danh sách rỗng: 'name' + 'xp' đều 0 mục",
  m.sortRecipeRows([], 'name').length === 0 && m.sortRecipeRows([], 'xp').length === 0, '');

// --- 4. Wiring trong main3d ----------------------------------------------
check('wiring: main3d import filterRadioLogEntries + RADIO_FILTER_ORDER/LABEL từ ./radio3d',
  main3d.includes('filterRadioLogEntries') && main3d.includes('RADIO_FILTER_ORDER')
  && main3d.includes('RADIO_KIND_LABEL') && main3d.includes("from './radio3d'"), '');
check('wiring: main3d import filterToastLogEntries + TOAST_FILTER_ORDER từ ./toastlog3d',
  main3d.includes('filterToastLogEntries') && main3d.includes('TOAST_FILTER_ORDER')
  && main3d.includes("from './toastlog3d'"), '');
check('wiring: main3d import sortRecipeRows + CRAFT_SORTS + CraftSortId từ ./craftsearch3d',
  main3d.includes('sortRecipeRows') && main3d.includes('CRAFT_SORTS')
  && main3d.includes('CraftSortId') && main3d.includes("from './craftsearch3d'"), '');
check('wiring: state radioFilter/toastFilter mặc định all (nhớ theo phiên, không lưu save)',
  /let radioFilter: RadioLogFilter = 'all'/.test(main3d)
  && /let toastFilter: ToastLogFilter = 'all'/.test(main3d), '');
check('wiring: craftFilter/cookFilter mặc định sort default',
  main3d.includes("onlyOk: false, sort: 'default'") && main3d.includes("cat: 'all', sort: 'default'"), '');
check('wiring: renderRadioModal lọc qua filterRadioLogEntries + chip data-radio-filter kèm số lượng',
  main3d.includes('filterRadioLogEntries(entries, radioFilter)')
  && main3d.includes('data-radio-filter') && main3d.includes("radioFilter = b.getAttribute('data-radio-filter')!")
  && main3d.includes('class="radio-log-row"'), '');
check('wiring: lọc đài ra 0 mục thì hiện dòng báo trống',
  main3d.includes('Không có bản tin nào ở loại này'), '');
check('wiring: renderQuestModal lọc toast qua filterToastLogEntries + chip data-toast-filter',
  main3d.includes('filterToastLogEntries(toastLog, toastFilter)')
  && main3d.includes('data-toast-filter') && main3d.includes("toastFilter = b.getAttribute('data-toast-filter')!"), '');
check('wiring: hàng chip lọc Thông báo chỉ hiện ở tab Thông báo (quest-filter ẩn ngược lại)',
  main3d.includes("toastFilterEl.style.display = questTab === 'toasts' ? '' : 'none'"), '');
check('wiring: lọc Thông báo ra 0 mục thì hiện dòng báo trống',
  main3d.includes('Không có thông báo nào ở mức độ này'), '');
check('wiring: renderCraftModal/renderCookModal gọi renderCraftSort/renderCookSort + sortRecipeRows',
  main3d.includes('renderCraftSort()') && main3d.includes('renderCookSort()')
  && main3d.includes('sortRecipeRows(filterCraftRecipes(')
  && main3d.includes('sortRecipeRows(COOK_RECIPES_3D.filter('), '');
check('wiring: đổi dropdown sort thì đổi filter rồi render lại modal',
  main3d.includes('craftFilter.sort = sel.value as CraftSortId')
  && main3d.includes('cookFilter.sort = sel.value as CraftSortId'), '');
check('wiring: toast bắt đầu xem TV dặn đúng luật rời xa 2,5 m (không còn "đứng yên")',
  main3d.includes('rời xa TV quá') && main3d.includes('tvLeaveDistM')
  && !main3d.includes('đứng yên, rời xa TV sẽ dừng'), '');
check('wiring: không lưu radioFilter/toastFilter vào save',
  !/radioFilter|toastFilter/.test(saveSrc), 'save3d.ts nhắc radioFilter/toastFilter');

// --- 5. Prompt TV trong moodstats3d ----------------------------------------
check('TV prompt: hiện "còn X phút" tính từ untilAbsMin trừ thời gian hiện tại',
  moodSrc.includes('còn ${leftMin} phút')
  && moodSrc.includes('w.untilAbsMin - absoluteGameMinutes(ctx.day, ctx.gameMinutes)'), '');
check('TV prompt: import absoluteGameMinutes từ ./medical3d',
  moodSrc.includes('absoluteGameMinutes') && moodSrc.includes("from './medical3d'"), '');

// --- 6. HTML ---------------------------------------------------------------
check('HTML: container #radio-filter trong modal #modal-radio, trước #radio-log',
  indexHtml.includes('id="radio-filter"')
  && indexHtml.indexOf('id="radio-filter"') > indexHtml.indexOf('id="modal-radio"')
  && indexHtml.indexOf('id="radio-filter"') < indexHtml.indexOf('id="radio-log"'), '');
check('HTML: container #toastlog-filter sau #quest-filter, trước #quest-list',
  indexHtml.includes('id="toastlog-filter"')
  && indexHtml.indexOf('id="toastlog-filter"') > indexHtml.indexOf('id="quest-filter"')
  && indexHtml.indexOf('id="toastlog-filter"') < indexHtml.indexOf('id="quest-list"'), '');
check('HTML: select #craft-sort trong modal #modal-craft, trước #craft-tabs',
  indexHtml.includes('id="craft-sort"')
  && indexHtml.indexOf('id="craft-sort"') > indexHtml.indexOf('id="modal-craft"')
  && indexHtml.indexOf('id="craft-sort"') < indexHtml.indexOf('id="craft-tabs"')
  && indexHtml.includes('aria-label="Sắp xếp công thức"'), '');
check('HTML: select #cook-sort trong modal #modal-cook, trước #cook-tabs',
  indexHtml.includes('id="cook-sort"')
  && indexHtml.indexOf('id="cook-sort"') > indexHtml.indexOf('id="modal-cook"')
  && indexHtml.indexOf('id="cook-sort"') < indexHtml.indexOf('id="cook-tabs"')
  && indexHtml.includes('aria-label="Sắp xếp món ăn"'), '');
check('HTML: 3d.html giống hệt index.html (container + select sort)',
  indexHtml === html3d, '3d.html khác index.html');

// --- 7. Autotest + đăng ký --------------------------------------------------
check('autotest: có test modalfilter (NAMES + dispatch + method, là test thứ 105)',
  autoSrc.includes("'modalfilter'") && autoSrc.includes('modalfilter: () => this.autotestModalfilter()')
  && autoSrc.includes('async autotestModalfilter()'), '');
check('autotest: modalfilter assert chip lọc đài (quest/weather/siege/all) + chip lọc Thông báo (critical/hint/all)',
  autoSrc.includes("clickRadioChip('quest')") && autoSrc.includes("clickRadioChip('weather')")
  && autoSrc.includes("clickRadioChip('siege')") && autoSrc.includes("clickRadioChip('all')")
  && autoSrc.includes("clickToastChip('critical')") && autoSrc.includes("clickToastChip('hint')")
  && autoSrc.includes("clickToastChip('all')"), '');
check('autotest: modalfilter assert sort chế tạo/nấu ăn (name/xp/default) + prompt TV "còn 30 phút" + toast "rời xa TV quá 2,5 m"',
  autoSrc.includes("setCraftSort('name')") && autoSrc.includes("setCraftSort('xp')")
  && autoSrc.includes("setCraftSort('default')") && autoSrc.includes("setCookSort('name')")
  && autoSrc.includes("setCookSort('xp')") && autoSrc.includes("còn 30 phút")
  && autoSrc.includes("rời xa TV quá 2,5 m"), '');
check('wiring: check_autotest3d liệt kê modalfilter (test thứ 105, sau hudoverlap)',
  checkAutotest.includes("'modalfilter'"), '');
check('wiring: check_all đăng ký check_modalfilter3d', checkAll.includes('check_modalfilter3d.mjs'), 'not registered');
console.log(`\nmodalfilter3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
