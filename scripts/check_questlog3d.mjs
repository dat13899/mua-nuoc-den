// Nhật ký nhiệm vụ [J] kiểu Project Zomboid (UI đợt 4): 1 modal gom
// mọi nhiệm vụ có deadline — nhiệm vụ cứu trợ qua đài (radioquest),
// điểm hẹn đổi đồ người sống sót trong ngày (survivor), nhiệm vụ
// chợ phiên Bà Hai 1 lần/tuần (market), chiến dịch thoát (escape).
// Chỉ đọc state đã có, không đổi logic nhiệm vụ. Không có nhiệm vụ
// NPC riêng trong game (NPC chỉ đổi đồ + trust theo nhiệm vụ radio)
// nên nhật ký không bịa nhiệm vụ NPC.
// Fail-on-old: FAILS on master c2ca3b0 (no questlog3d.ts).
// Run: node scripts/check_questlog3d.mjs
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

const out = join(tmpdir(), 'check-questlog3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-questlog3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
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
check('questlog3d: exports buildQuestLogEntries + status maps',
  typeof m.buildQuestLogEntries === 'function'
  && m.QUEST_STATUS_LABEL.active === 'Đang làm'
  && m.QUEST_STATUS_LABEL.overdue === 'Quá hạn'
  && m.QUEST_STATUS_CLASS.overdue === 'quest-overdue', '');

// --- 1. Ngày/giờ + hạn chợ -------------------------------------------------
check('questDateText: ngày 1 = 1/1, ngày 48 = 17/2 (Tết)',
  m.questDateText(1) === '1/1' && m.questDateText(48) === '17/2', `${m.questDateText(1)} / ${m.questDateText(48)}`);
check('nextMarketDay: thứ 6 ngày 6 -> thứ 7 ngày 10; thứ 7 ngày 10 -> 10; chủ nhật 11 -> 11',
  m.nextMarketDay(6) === 10 && m.nextMarketDay(10) === 10 && m.nextMarketDay(11) === 11,
  `${m.nextMarketDay(6)} / ${m.nextMarketDay(10)} / ${m.nextMarketDay(11)}`);
check('marketSundayForDay: tuần ngày 10 (thứ 7) -> chủ nhật 11; ngày 6 (thứ 6) -> chủ nhật 11 (cuối tuần sắp tới)',
  m.marketSundayForDay(10) === 11 && m.marketSundayForDay(6) === 11,
  `${m.marketSundayForDay(10)} / ${m.marketSundayForDay(6)}`);
check('marketDeadlineText: ngày 10 -> hết hạn Chủ nhật ngày 11 (11/1), 17:00',
  m.marketDeadlineText(10) === 'Hết hạn Chủ nhật ngày 11 (11/1), 17:00', m.marketDeadlineText(10));

// --- 2. Kịch bản ngày 10 (thứ 7, chợ mở 09:00): đủ 4 mục ------------------
const names = { bandage: 'Băng gạc', rice: 'Gạo', canned_food: 'Đồ hộp', fuel: 'Can xăng', antibiotic: 'Kháng sinh', ammo9: 'Đạn 9mm' };
const counts = { bandage: 1, rice: 2, canned_food: 6, fuel: 2, antibiotic: 0, ammo9: 0 };
const base = {
  day: 10, hour: 9,
  radio: { status: 'open', dayIssued: 10, lastIssueDay: 10, spotIdx: 0, itemId: 'bandage', qty: 2, deadlineDay: 12, rewardTier: 1, reward: [], announcedDay: 10, expireAnnounced: false, expiredDay: 0, completedCount: 0 },
  survivor: { lastSlotKey: -1, heardDay: -1, staticWarnedDay: -1, meetupDay: 10, meetupSpotIdx: 0, wantId: 'rice', wantQty: 2, offer: [{ id: 'ammo9', qty: 2 }], meetupAnnounced: true, tradedDay: 0 },
  market: { weekKey: 1, stock: [], questDoneWeek: -1 },
  escape: { status: 'prep', activatedDay: 5, announcedDay: 5, flightRemindedDay: -1, handedDay: 0, missedCount: 0, lastMissedDay: 0, hordeSpawnedDay: -1, wonDay: 0 },
  itemName: (id) => names[id] ?? id,
  countItem: (id) => counts[id] ?? 0,
};
const entries = m.buildQuestLogEntries(base);
check('ngày 10: đủ 4 mục theo thứ tự radio -> survivor -> market -> escape',
  entries.length === 4 && entries.map((e) => e.kind).join(',') === 'radio,survivor,market,escape',
  entries.map((e) => e.kind).join(','));
const radio = entries[0];
check('radio mở: người giao + điểm hẹn đúng, tiến độ 1/2, còn 2 ngày',
  radio.giver === 'Bác Hòa' && radio.place === 'Chợ Thái Hà, Hoàng Cầu'
  && radio.task.includes('Mang 2× Băng gạc tới Bác Hòa')
  && radio.progress === 'Đã có 1/2 Băng gạc'
  && radio.deadlineText === 'Hạn ngày 12 (Thứ Hai, 12/1)'
  && radio.status === 'active' && radio.statusText === 'Còn 2 ngày',
  JSON.stringify(radio));
const surv = entries[1];
check('survivor hôm nay: đổi 2× Gạo lấy đạn, chỉ hôm nay, tiến độ đủ',
  surv.title === 'Điểm hẹn người sống sót'
  && surv.task.includes('Đổi 2× Gạo lấy 2× Đạn 9mm')
  && surv.progress === 'Đã có 2/2 Gạo'
  && surv.deadlineText === 'Chỉ hôm nay — hết ngày là hết hẹn'
  && surv.status === 'active' && surv.statusText === 'Chỉ hôm nay',
  JSON.stringify(surv));
const market = entries[2];
check('market thứ 7 09:00: Bà Hai, chợ đang mở, hạn Chủ nhật 11',
  market.giver === 'Bà Hai Hàng Đào' && market.place === 'Chợ phiên Hồ Gươm, Phố Cổ'
  && market.task.includes('Mang ') && market.task.includes('tới Bà Hai Hàng Đào')
  && market.deadlineText === 'Hết hạn Chủ nhật ngày 11 (11/1), 17:00'
  && market.status === 'active' && market.statusText === 'Chợ đang mở',
  JSON.stringify(market));
const esc = entries[3];
check('escape prep: hành trang 1/4 món đủ (chỉ Đồ hộp), chuyến bay ngày 11 14:00',
  esc.title.includes('Chiến dịch thoát')
  && esc.progress === 'Can xăng 2/4 · Đồ hộp 6/6 · Băng gạc 1/3 · Kháng sinh 0/2'
  && esc.statusText === 'Hành trang 1/4 món đủ'
  && esc.deadlineText === 'Chuyến bay ngày 11 (Chủ nhật, 11/1) lúc 14:00',
  JSON.stringify(esc));

// --- 3. Trạng thái biên ----------------------------------------------------
const radioOpenOverdue = m.buildQuestLogEntries({ ...base, radio: { ...base.radio, status: 'open', deadlineDay: 9 } });
check('radio mở nhưng hạn ngày 9 đã qua (ngày 10): overdue, không hiện "Hết hạn hôm nay"',
  radioOpenOverdue[0].status === 'overdue' && radioOpenOverdue[0].statusText === 'Quá hạn — không còn nhận đồ nữa',
  JSON.stringify(radioOpenOverdue[0]));
const expired = m.buildQuestLogEntries({ ...base, radio: { ...base.radio, status: 'expired', deadlineDay: 9 } });
check('radio quá hạn: status overdue, tô đỏ, deadline ngày 9',
  expired[0].status === 'overdue' && expired[0].statusText === 'Quá hạn — không còn nhận đồ nữa'
  && expired[0].deadlineText === 'Hạn ngày 9 (Thứ Sáu, 9/1)', JSON.stringify(expired[0]));
const dueToday = m.buildQuestLogEntries({ ...base, radio: { ...base.radio, deadlineDay: 10 } });
check('radio hạn hôm nay: soon + "Hết hạn hôm nay"',
  dueToday[0].status === 'soon' && dueToday[0].statusText === 'Hết hạn hôm nay', JSON.stringify(dueToday[0]));
const dueTomorrow = m.buildQuestLogEntries({ ...base, radio: { ...base.radio, deadlineDay: 11 } });
check('radio còn 1 ngày: soon + "Còn 1 ngày"',
  dueTomorrow[0].status === 'soon' && dueTomorrow[0].statusText === 'Còn 1 ngày', JSON.stringify(dueTomorrow[0]));
const doneRadio = m.buildQuestLogEntries({ ...base, radio: { ...base.radio, status: 'done', completedCount: 2 } });
check('radio đã xong: done + đếm tổng 2 nhiệm vụ',
  doneRadio[0].status === 'done' && doneRadio[0].progress === 'Đã hoàn thành 2 nhiệm vụ'
  && doneRadio[0].statusText === 'Đã hoàn thành — chờ nhiệm vụ mới', JSON.stringify(doneRadio[0]));
const noRadio = m.buildQuestLogEntries({ ...base, radio: { ...base.radio, status: 'none' } });
check('radio chưa có: bỏ qua mục radio, còn 3 mục',
  noRadio.length === 3 && noRadio.every((e) => e.kind !== 'radio'), noRadio.map((e) => e.kind).join(','));
const traded = m.buildQuestLogEntries({ ...base, survivor: { ...base.survivor, tradedDay: 10 } });
check('survivor đã đổi xong: done',
  traded[1].status === 'done' && traded[1].progress === 'Đã đổi xong hôm nay', JSON.stringify(traded[1]));
const noMeetup = m.buildQuestLogEntries({ ...base, survivor: { ...base.survivor, meetupAnnounced: false } });
check('survivor chưa rao hẹn: bỏ qua mục survivor',
  noMeetup.length === 3 && noMeetup.every((e) => e.kind !== 'survivor'), noMeetup.map((e) => e.kind).join(','));
const marketDone = m.buildQuestLogEntries({ ...base, market: { ...base.market, questDoneWeek: 1 } });
check('market đã giao xong tuần này: done',
  marketDone[2].status === 'done' && marketDone[2].statusText === 'Đã giao xong — cuối tuần sau quay lại', JSON.stringify(marketDone[2]));
const marketFriday = m.buildQuestLogEntries({ ...base, day: 6, hour: 9 });
const marketFridayEntry = marketFriday.find((e) => e.kind === 'market');
check('market thứ 6: waiting, chờ Thứ Bảy ngày 10, hạn Chủ nhật 11',
  marketFridayEntry?.status === 'waiting'
  && marketFridayEntry?.statusText === 'Chợ mở Thứ Bảy ngày 10 (10/1)'
  && marketFridayEntry?.deadlineText === 'Hết hạn Chủ nhật ngày 11 (11/1), 17:00',
  JSON.stringify(marketFridayEntry));
const marketEarly = m.buildQuestLogEntries({ ...base, hour: 6 });
check('market thứ 7 lúc 06:00 (chưa mở): soon, mở 07:00 hôm nay',
  marketEarly[2].status === 'soon' && marketEarly[2].statusText === 'Chợ mở 07:00 hôm nay', JSON.stringify(marketEarly[2]));
const escIdle = m.buildQuestLogEntries({ ...base, escape: { ...base.escape, status: 'idle' } });
check('escape chưa bắt đầu: info, kích hoạt ngày 5',
  escIdle[3].status === 'info' && escIdle[3].deadlineText === 'Kích hoạt ngày 5 (5/1)'
  && escIdle[3].statusText === 'Chưa bắt đầu', JSON.stringify(escIdle[3]));
const escReady = m.buildQuestLogEntries({ ...base, escape: { ...base.escape, status: 'ready' } });
check('escape đủ hành trang: soon, bàn giao trước 14:00',
  escReady[3].status === 'soon' && escReady[3].task.includes('tới điểm hẹn bàn giao [E]'), JSON.stringify(escReady[3]));
const escWait = m.buildQuestLogEntries({ ...base, escape: { ...base.escape, status: 'wait', missedCount: 2 } });
check('escape chờ bay: soon, đã lỡ 2 chuyến',
  escWait[3].status === 'soon' && escWait[3].progress === 'Đã lỡ 2 chuyến — đồ bàn giao vẫn còn', JSON.stringify(escWait[3]));
const escWon = m.buildQuestLogEntries({ ...base, escape: { ...base.escape, status: 'won', wonDay: 14 } });
check('escape đã thắng: done, thoát ngày 14',
  escWon[3].status === 'done' && escWon[3].deadlineText === 'Thoát ngày 14 (14/1)', JSON.stringify(escWon[3]));

// --- 4. Không bịa nhiệm vụ NPC ---------------------------------------------
check('không có entry kind npc: game không có hệ thống nhiệm vụ NPC riêng',
  !logSrc.includes("'npc'") && !entries.some((e) => e.kind === 'npc'), '');
check('không hardcode tên nhiệm vụ lạ ngoài 4 hệ thống (radio/survivor/market/escape)',
  logSrc.includes("kind: 'radio'") && logSrc.includes("kind: 'survivor'")
  && logSrc.includes("kind: 'market'") && logSrc.includes("kind: 'escape'"), '');

// --- 5. Wiring trong main3d + HTML ------------------------------------------
check('wiring: main3d import buildQuestLogEntries từ ./questlog3d',
  main3d.includes("buildQuestLogEntries") && main3d.includes("from './questlog3d'"), '');
check('wiring: modalQuest trong ALL_MODALS + toggleModal renderQuestModal',
  main3d.includes('modalQuest') && main3d.includes('toggleModal(modalQuest, renderQuestModal)'), '');
check('wiring: phím [J] mở nhật ký',
  main3d.includes("e.code === kb().quest") && main3d.includes('renderQuestModal'), '');
check('wiring: nút btn-quest mở nhật ký',
  main3d.includes("getElementById('btn-quest')"), '');
check('wiring: renderQuestModal đọc đủ 4 state + ngày/giờ thật',
  main3d.includes('buildQuestLogEntries({') && main3d.includes('day: state.day')
  && main3d.includes('radio: quest') && main3d.includes('survivor: survivor')
  && main3d.includes('market: market') && main3d.includes('escape: escape'), '');
check('wiring: modal trống thì hiện "Chưa có nhiệm vụ nào"',
  main3d.includes('Chưa có nhiệm vụ nào'), '');
check('HTML: modal #modal-quest + nút Đóng [J] + body #quest-list',
  indexHtml.includes('id="modal-quest"') && indexHtml.includes('data-close="modal-quest"')
  && indexHtml.includes('id="quest-list"'), '');
check('HTML: 3d.html giống hệt index.html (modal + nút + CSS)',
  indexHtml === html3d, '3d.html khác index.html');
check('HTML: nút Nhiệm vụ [J] trong #hud-bot',
  indexHtml.includes('id="btn-quest"') && indexHtml.slice(indexHtml.indexOf('id="hud-bot"')).includes('id="btn-quest"'), '');
check('CSS: block riêng marker UI đợt 4 + class trạng thái quá hạn đỏ',
  indexHtml.includes('UI đợt 4 — nhật ký nhiệm vụ kiểu Zomboid')
  && indexHtml.includes('.quest-overdue'), '');
check('CSS mobile: #mobile-touch chừa đủ hàng hotbar + 4 hàng nút bottom (226px + inset-bottom đợt 20 safezone)',
  indexHtml.includes('#mobile-touch { padding-bottom: calc(226px + env(safe-area-inset-bottom)); }'), '');

// --- 6. Autotest + đăng ký --------------------------------------------------
check('autotest: có test questlog (NAMES + dispatch + method)',
  autoSrc.includes("'questlog'") && autoSrc.includes('questlog: () => this.autotestQuestlog()')
  && autoSrc.includes('async autotestQuestlog()'), '');
check('autotest: host có modalQuest + openQuestModal + setter 4 state',
  autoSrc.includes('modalQuest: HTMLElement') && autoSrc.includes('openQuestModal(): void')
  && autoSrc.includes('setQuestState') && autoSrc.includes('setEscapeState')
  && autoSrc.includes('setSurvivorState') && autoSrc.includes('setMarketState'), '');
check('wiring: check_autotest3d liệt kê questlog (questlog là test thứ 46)',
  checkAutotest.includes("'questlog'"), '');check('wiring: check_all đăng ký check_questlog3d',  checkAll.includes('check_questlog3d.mjs'), 'not registered');
console.log(`\nquestlog3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
