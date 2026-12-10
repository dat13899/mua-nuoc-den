// Lọc nhật ký nhiệm vụ [J] theo trạng thái kiểu Project Zomboid
// (UI đợt 13): hàng chip "Tất cả" + 6 trạng thái kèm số lượng trong
// tab Nhiệm vụ của modal [J]; bấm chip chỉ hiện mục có status đó,
// chip 0 mục thì hiện dòng báo trống; hàng chip ẩn cùng tab Nhiệm vụ
// khi sang tab Thông báo. Nhớ theo phiên, không lưu save, không bump
// v5. Không đổi logic nhiệm vụ, không đổi thứ tự build entries.
// Fail-on-old: FAILS on master c0f0d84 (no filterQuestLogEntries).
// Run: node scripts/check_questfilter3d.mjs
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

const out = join(tmpdir(), 'check-questfilter3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-questfilter3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const logSrc = readFileSync('src/renderer3d/questlog3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('questlog3d: no three import', !/from\s+['"]three['"]/.test(logSrc), 'imports three');
check('questlog3d: no document usage', !/\bdocument\./.test(logSrc), 'touches document');
check('questlog3d: no window usage', !/\bwindow\./.test(logSrc), 'touches window');
check('questlog3d: exports filterQuestLogEntries + QUEST_FILTER_LABEL/ORDER',
  typeof m.filterQuestLogEntries === 'function'
  && m.QUEST_FILTER_LABEL.all === 'Tất cả'
  && m.QUEST_FILTER_LABEL.overdue === 'Quá hạn'
  && m.QUEST_FILTER_LABEL.done === 'Đã xong'
  && JSON.stringify(m.QUEST_FILTER_ORDER) === JSON.stringify(['all', 'active', 'soon', 'overdue', 'done', 'waiting', 'info']), '');

// --- 1. Kịch bản ngày 10: 4 mục, 4 trạng thái khác nhau -------------------
// Tái dùng đúng kịch bản của check_questlog3d (ngày 10 thứ Bảy 09:00)
// nhưng đổi trạng thái: radio quá hạn, survivor + market đã xong,
// escape chưa bắt đầu -> overdue 1, done 2, info 1, active/soon/waiting 0.
const names = { bandage: 'Băng gạc', rice: 'Gạo', canned_food: 'Đồ hộp', fuel: 'Can xăng', antibiotic: 'Kháng sinh', ammo9: 'Đạn 9mm' };
const counts = { bandage: 1, rice: 2, canned_food: 6, fuel: 2, antibiotic: 0, ammo9: 0 };
const base = {
  day: 10, hour: 9,
  radio: { status: 'open', dayIssued: 10, lastIssueDay: 10, spotIdx: 0, itemId: 'bandage', qty: 2, deadlineDay: 9, rewardTier: 1, reward: [], announcedDay: 10, expireAnnounced: false, expiredDay: 0, completedCount: 0 },
  survivor: { lastSlotKey: -1, heardDay: -1, staticWarnedDay: -1, meetupDay: 10, meetupSpotIdx: 0, wantId: 'rice', wantQty: 2, offer: [{ id: 'ammo9', qty: 2 }], meetupAnnounced: true, tradedDay: 10 },
  market: { weekKey: 1, stock: [], questDoneWeek: 1 },
  escape: { status: 'idle', activatedDay: 5, announcedDay: 5, flightRemindedDay: -1, handedDay: 0, missedCount: 0, lastMissedDay: 0, hordeSpawnedDay: -1, wonDay: 0 },
  itemName: (id) => names[id] ?? id,
  countItem: (id) => counts[id] ?? 0,
};
const entries = m.buildQuestLogEntries(base);
check('kịch bản lọc: đủ 4 mục, trạng thái overdue/done/done/info',
  entries.length === 4 && entries.map((e) => e.status).join(',') === 'overdue,done,done,info',
  entries.map((e) => e.status).join(','));

// --- 2. Hàm lọc thuần ------------------------------------------------------
check("filter 'all': trả nguyên 4 mục, đúng thứ tự radio/survivor/market/escape",
  m.filterQuestLogEntries(entries, 'all').length === 4
  && m.filterQuestLogEntries(entries, 'all').map((e) => e.kind).join(',') === 'radio,survivor,market,escape', '');
check("filter 'overdue': chỉ 1 mục radio quá hạn",
  m.filterQuestLogEntries(entries, 'overdue').length === 1
  && m.filterQuestLogEntries(entries, 'overdue')[0].kind === 'radio', '');
check("filter 'done': 2 mục survivor + market, giữ thứ tự build",
  m.filterQuestLogEntries(entries, 'done').length === 2
  && m.filterQuestLogEntries(entries, 'done').map((e) => e.kind).join(',') === 'survivor,market', '');
check("filter 'info': chỉ 1 mục escape chưa bắt đầu",
  m.filterQuestLogEntries(entries, 'info').length === 1
  && m.filterQuestLogEntries(entries, 'info')[0].kind === 'escape', '');
check("filter 'active'/'soon'/'waiting': 0 mục (không có trạng thái đó)",
  m.filterQuestLogEntries(entries, 'active').length === 0
  && m.filterQuestLogEntries(entries, 'soon').length === 0
  && m.filterQuestLogEntries(entries, 'waiting').length === 0, '');
check('lọc không đổi gốc: entries vẫn 4 mục, đúng thứ tự sau khi lọc đủ trạng thái',
  (() => {
    ['all', 'active', 'soon', 'overdue', 'done', 'waiting', 'info'].forEach((f) => m.filterQuestLogEntries(entries, f));
    return entries.length === 4 && entries.map((e) => e.kind).join(',') === 'radio,survivor,market,escape';
  })(), entries.map((e) => e.kind).join(','));
check('lọc danh sách rỗng: all + overdue đều 0 mục',
  m.filterQuestLogEntries([], 'all').length === 0 && m.filterQuestLogEntries([], 'overdue').length === 0, '');

// --- 3. Wiring trong main3d ----------------------------------------------
check('wiring: main3d import filterQuestLogEntries + QUEST_FILTER_LABEL/ORDER từ ./questlog3d',
  main3d.includes('filterQuestLogEntries') && main3d.includes('QUEST_FILTER_LABEL')
  && main3d.includes('QUEST_FILTER_ORDER') && main3d.includes("from './questlog3d'"), '');
check('wiring: state questFilter mặc định all (nhớ theo phiên, không lưu save)',
  /let questFilter: QuestLogFilter = 'all'/.test(main3d), '');
check('wiring: renderQuestModal lọc entries qua filterQuestLogEntries',
  main3d.includes('filterQuestLogEntries(entries, questFilter)'), '');
check('wiring: render chip lọc kèm số lượng + data-quest-filter + active',
  main3d.includes('data-quest-filter') && main3d.includes('quest-chip')
  && main3d.includes("questFilter === f ? ' active' : ''"), '');
check('wiring: bấm chip đổi questFilter rồi render lại',
  main3d.includes("questFilter = b.getAttribute('data-quest-filter')!") && main3d.includes('renderQuestModal();'), '');
check('wiring: sub báo số đã lọc/tổng khi lọc (vd 1/4 nhiệm vụ)',
  main3d.includes('${shown.length}/${entries.length} nhiệm vụ'), '');
check('wiring: lọc ra 0 mục thì hiện dòng báo trống',
  main3d.includes('Không có nhiệm vụ nào ở trạng thái này'), '');
check('wiring: hàng chip lọc ẩn cùng tab Nhiệm vụ khi sang tab Thông báo',
  main3d.includes("filterEl.style.display = questTab === 'quests' ? '' : 'none'"), '');
check('wiring: không lưu questFilter vào save (không có field filter trong save fragment)',
  !/questFilter/.test(readFileSync('src/renderer3d/save3d.ts', 'utf8')), 'save3d.ts nhắc questFilter');

// --- 4. HTML + CSS ---------------------------------------------------------
check('HTML: container #quest-filter trong modal #modal-quest, sau .quest-tabs',
  indexHtml.includes('id="quest-filter"')
  && indexHtml.indexOf('id="quest-filter"') > indexHtml.indexOf('id="quest-tab-toasts"')
  && indexHtml.indexOf('id="quest-filter"') < indexHtml.indexOf('id="quest-list"'), '');
check('HTML: 3d.html giống hệt index.html (container + CSS)',
  indexHtml === html3d, '3d.html khác index.html');
check('CSS: block riêng marker UI đợt 13 + .quest-filter + .quest-chip.active',
  indexHtml.includes('UI đợt 13 — lọc nhật ký nhiệm vụ [J] theo trạng thái')
  && indexHtml.includes('.quest-filter') && indexHtml.includes('.quest-chip.active'), '');

// --- 5. Autotest + đăng ký --------------------------------------------------
check('autotest: có test questfilter (NAMES + dispatch + method)',
  autoSrc.includes("'questfilter'") && autoSrc.includes('questfilter: () => this.autotestQuestfilter()')
  && autoSrc.includes('async autotestQuestfilter()'), '');
check('autotest: questfilter assert đủ 7 chip + lọc overdue/done/active/info/all + ẩn cùng tab Thông báo',
  autoSrc.includes("['Tất cả (4)', 'Đang làm (1)', 'Sắp hết hạn (0)', 'Quá hạn (1)', 'Đã xong (2)', 'Chờ mở (0)', 'Thông tin (0)']")
  && autoSrc.includes("clickChip('overdue')") && autoSrc.includes("clickChip('done')")
  && autoSrc.includes("clickChip('active')") && autoSrc.includes("clickChip('info')")
  && autoSrc.includes("clickChip('all')") && autoSrc.includes('quest-tab-toasts'), '');
check('wiring: check_autotest3d pin 101 test (questfilter là test thứ 83)',
  checkAutotest.includes('length === 101') && checkAutotest.includes("'questfilter'"), '');
check('wiring: check_all đăng ký check_questfilter3d', checkAll.includes('check_questfilter3d.mjs'), 'not registered');
console.log(`\nquestfilter3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
