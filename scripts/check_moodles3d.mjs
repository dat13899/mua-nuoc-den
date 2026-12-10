// Moodles kiểu Project Zomboid B41/B42 (UI đợt 1): mỗi trạng thái là
// 1 ô vuông nhỏ chỉ có icon, xếp thành hàng ở góc phải trên (trong
// #hud-tr), tối đa 2 hàng, màu theo mức độ (xanh lá tốt / xanh dương
// thông tin / vàng cảnh báo / đỏ nguy hiểm), ô nặng xếp trước, ô tốt
// nhỏ hơn + mờ hơn. Tooltip: title (hover) + #moodle-tip (tap mobile).
// CHỈ đổi cách hiển thị — mọi điều kiện trigger giữ nguyên trong
// syncHud (main3d.ts), không thêm/bớt trạng thái.
// Run: node scripts/check_moodles3d.mjs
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

const out = join(tmpdir(), 'check-moodles3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-moodles3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const moodSrc = readFileSync('src/renderer3d/moodles3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('moodles3d: no three import', !/from\s+['"]three['"]/.test(moodSrc), 'imports three');
check('moodles3d: no document usage', !/\bdocument\./.test(moodSrc), 'touches document');
check('moodles3d: no window usage', !/\bwindow\./.test(moodSrc), 'touches window');

// --- 1. Mức độ từng trạng thái (ngưỡng biên) ------------------------------
check('hungerSev: 5 -> bad, 10 -> warn, 29 -> warn, 30 -> null',
  m.hungerSev(5) === 'bad' && m.hungerSev(10) === 'warn' && m.hungerSev(29) === 'warn' && m.hungerSev(30) === null, '');
check('thirstSev: 5 -> bad, 10 -> warn, 29 -> warn, 30 -> null',
  m.thirstSev(5) === 'bad' && m.thirstSev(10) === 'warn' && m.thirstSev(29) === 'warn' && m.thirstSev(30) === null, '');
check('fatigueSev: 95 -> bad, 90 -> bad, 80 -> warn, 70 -> null',
  m.fatigueSev(95) === 'bad' && m.fatigueSev(90) === 'bad' && m.fatigueSev(80) === 'warn' && m.fatigueSev(70) === null, '');
check('poisonSev: 40 -> bad, 30 -> bad, 20 -> warn, 5 -> null',
  m.poisonSev(40) === 'bad' && m.poisonSev(30) === 'bad' && m.poisonSev(20) === 'warn' && m.poisonSev(5) === null, '');
check('wetSev: 90 -> warn, 85 -> warn, 60 -> info, 50 -> null',
  m.wetSev(90) === 'warn' && m.wetSev(85) === 'warn' && m.wetSev(60) === 'info' && m.wetSev(50) === null, '');
check('knoxSev: nausea -> warn, fever/terminal -> bad, none/incubation/null -> null',
  m.knoxSev('nausea') === 'warn' && m.knoxSev('fever') === 'bad' && m.knoxSev('terminal') === 'bad'
  && m.knoxSev('none') === null && m.knoxSev('incubation') === null && m.knoxSev(null) === null, '');
check('MOODLE_SEV_RANK: bad < warn < info < good',
  m.MOODLE_SEV_RANK.bad < m.MOODLE_SEV_RANK.warn && m.MOODLE_SEV_RANK.warn < m.MOODLE_SEV_RANK.info
  && m.MOODLE_SEV_RANK.info < m.MOODLE_SEV_RANK.good, '');
check('MOODLE_SEV_LABEL: đủ 4 nhãn tiếng Việt',
  m.MOODLE_SEV_LABEL.bad === 'Nguy hiểm' && m.MOODLE_SEV_LABEL.warn === 'Cảnh báo'
  && m.MOODLE_SEV_LABEL.info === 'Thông tin' && m.MOODLE_SEV_LABEL.good === 'Tốt', '');

// --- 2. moodleCellHtml: icon-only, tooltip đủ nội dung ---------------------
const sample = m.moodleCellHtml({ id: 'hunger', icon: '🍖', name: 'Đói nặng', desc: 'Đói nặng (5) — ăn ngay!', sev: 'bad' });
check('cell: class moodle-cell sev-bad + data-moodle',
  sample.includes('class="moodle-cell sev-bad"') && sample.includes('data-moodle="hunger"'), sample);
check('cell: data-name/data-desc/data-sev cho tooltip tap',
  sample.includes('data-name="Đói nặng"') && sample.includes('data-desc="Đói nặng (5) — ăn ngay!"') && sample.includes('data-sev="bad"'), sample);
check('cell: title = tên + mô tả + mức độ',
  sample.includes('title="Đói nặng: Đói nặng (5) — ăn ngay! [Nguy hiểm]"'), sample);
check('cell: nội dung chỉ có icon, không còn chữ dài',
  sample.replace(/<[^>]*>/g, '') === '🍖', sample);
const esc = m.moodleCellHtml({ id: 'worn', icon: '👕', name: 'Đang mặc', desc: 'Áo "da" <x> & y', sev: 'good' });
check('cell: escape " < > & trong name/desc',
  esc.includes('&quot;') && esc.includes('&lt;') && esc.includes('&amp;') && !esc.includes('"da"'), esc);
const crit = m.moodleCellHtml({ id: 'knox-terminal', icon: '☠️', name: 'Hấp hối', desc: 'Giai đoạn cuối', sev: 'bad', critical: true });
check('cell: critical thêm class moodle-critical',
  crit.includes('moodle-critical'), crit);
check('moodleTipText: tên + mô tả + [mức độ]',
  m.moodleTipText({ id: 'x', icon: '💧', name: 'Khát', desc: 'Uống nước đi', sev: 'warn' }) === 'Khát: Uống nước đi [Cảnh báo]', '');

// --- 3. Đủ 30 id, main3d dùng đủ, không còn span chữ dài ------------------
// UI đợt 7: 3 moodle xe (vehicle / vehicle-damaged / vehicle-engineoff)
// đã bỏ hẳn vì trùng 100% car-dash — còn 22 id; UI đợt 8 thêm low-hp → 23 id; UI đợt 9 thêm overload → 24 id; đợt 15 thêm panic → 25 id; đợt 16 thêm unhappy/bored/stressed → 28 id; đợt 17 thêm overweight/underweight → 30 id.
check('MOODLE_IDS: 30 id duy nhất',
  m.MOODLE_IDS.length === 30 && new Set(m.MOODLE_IDS).size === 30, String(m.MOODLE_IDS.length));
for (const id of m.MOODLE_IDS) {
  check(`main3d: dùng moodle id '${id}'`, main3d.includes(`'${id}',`), 'missing');
}
check('main3d: không còn span .moodle chữ dài', !main3d.includes('<span class="moodle'), 'still has .moodle span');
check('main3d: import moodles3d + dùng moodleCellHtml',
  main3d.includes("from './moodles3d'") && main3d.includes('moodleCellHtml('), '');
check('main3d: dùng helper mức độ thay vì hardcode ngưỡng',
  main3d.includes('hungerSev(state.food)') && main3d.includes('thirstSev(state.water)')
  && main3d.includes('fatigueSev(deep.fatigue)') && main3d.includes('poisonSev(deep.poison)')
  && main3d.includes('wetSev(deep.wetness)') && main3d.includes('knoxSev('), '');
check('main3d: xếp nặng trước tốt sau + vẽ lại tooltip sau sync',
  main3d.includes('MOODLE_SEV_RANK[a.sev] - MOODLE_SEV_RANK[b.sev]') && main3d.includes('syncMoodleTip()'), '');
check('main3d: trigger cũ còn nguyên (chảy máu / Knox / ngộ độc / ướt / đói / khát / mệt)',
  main3d.includes('isBleeding(med3d)') && main3d.includes("knoxStage(med3d)")
  && main3d.includes('poisonSev(deep.poison)') && main3d.includes('wetSev(deep.wetness)')
  && main3d.includes('hungerSev(state.food)') && main3d.includes('thirstSev(state.water)') && main3d.includes('fatigueSev(deep.fatigue)'), '');
check('main3d: tap tooltip — listener trên #moodles + #moodle-tip + show/hide',
  main3d.includes("moodlesEl.addEventListener('click'") && main3d.includes('showMoodleTip(cell)')
  && main3d.includes('hideMoodleTip()') && main3d.includes("getElementById('moodle-tip')"), '');

// --- 4. CSS + HTML (index.html và 3d.html giống hệt) -----------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có marker block CSS moodles Zomboid`,
    html.includes('/* UI đợt 1 — moodles kiểu Zomboid'), 'no marker');
  check(`${label}: .moodle-cell 32px + 4 class mức độ`,
    html.includes('.moodle-cell {') && html.includes('.moodle-cell.sev-good')
    && html.includes('.moodle-cell.sev-info') && html.includes('.moodle-cell.sev-warn')
    && html.includes('.moodle-cell.sev-bad'), 'missing sev classes');
  check(`${label}: ô good nhỏ hơn + mờ hơn`,
    html.includes('.moodle-cell.sev-good { border-color: #2ecc71;') && html.includes('opacity: 0.72'), '');
  check(`${label}: #moodles tối đa 2 hàng (max-height 68px + overflow hidden)`,
    html.includes('#moodles { display: flex;') && html.includes('max-height: 68px') && html.includes('overflow: hidden'), '');
  check(`${label}: CSS #moodle-tip + class mức độ tooltip`,
    html.includes('#moodle-tip {') && html.includes('.moodle-tip-sev.sev-bad'), '');
  check(`${label}: có div #moodle-tip`,
    html.includes('<div id="moodle-tip" role="tooltip"></div>'), 'no tip div');
  check(`${label}: #moodle-tip là con trực tiếp của body, KHÔNG nằm trong #hud-tr (backdrop-filter của .panel làm #hud-tr thành containing block cho position:fixed → tooltip bị dời + bóp hẹp)`,
    !html.includes('<div id="moodles"></div>\n      <div id="moodle-tip"')
    && html.indexOf('id="moodle-tip"') > html.indexOf('id="hud-bot"'), 'tip div inside #hud-tr');
  check(`${label}: không còn CSS .moodle kiểu cũ`,
    !html.includes('.moodle {') && !html.includes('.moodle.warn') && !html.includes('.moodle.ok'), 'old css left');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 5. Autotest + wiring ---------------------------------------------------
check('autotest: có test moodles (NAMES + dispatch + method)',
  autoSrc.includes("'moodles'") && autoSrc.includes('moodles: () => this.autotestMoodles()')
  && autoSrc.includes('async autotestMoodles()'), '');
check('autotest: bicycle đọc tốc độ từ car-dash (moodle xe đã bỏ, đợt 7)',
  autoSrc.slice(autoSrc.indexOf('async autotestBicycle'), autoSrc.indexOf('async autotestBarter')).includes("getElementById('car-dash-kmh')"), '');
check('wiring: check_all đăng ký check_moodles3d.mjs', checkAll.includes('check_moodles3d.mjs'), 'not registered');
check('wiring: check_autotest3d pin 101 test (moodles là test thứ 39)',
  checkAutotest.includes('length === 101') && checkAutotest.includes("'moodles'"), '');check('README: có mục moodles kiểu Zomboid',  readme.includes('Moodles kiểu Zomboid') && readme.includes('check_moodles3d.mjs'), 'README not updated');
console.log(`\nmoodles3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
