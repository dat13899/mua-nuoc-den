// Chip môi trường trên màn hẹp kiểu Project Zomboid (UI đợt 13 —
// hudenv): dòng #hud-env đầy đủ (Ướt · Thân nhiệt · Điện · Nước ·
// cảm lạnh / đau cơ / cháy nhà / cháy cây / giá phơi) bị ẩn hẳn ở 2
// breakpoint màn hẹp (max-width 640px + max-height 500px) nên người
// chơi mobile không còn cách nào xem Điện/Nước CẮT trên HUD. Trên
// màn hẹp chỉ hiện chip gọn KHI BẤT THƯỜNG, bình thường thì không
// chiếm chỗ: Ướt ≥ 1% / thân nhiệt < 36.0°C hoặc > 37.8°C / Điện
// CẮT / Nước CẮT / text cảm lạnh / đau cơ / cháy / giá phơi (tái
// dùng đúng text helper đã có). Chỉ đổi hiển thị, không đổi logic
// game, không động save, không bump v5.
// Run: node scripts/check_hudenv3d.mjs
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

const out = join(tmpdir(), 'check-hudenv3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-hudenv3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const hudSrc = readFileSync('src/renderer3d/hudenv3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const hudlayout2 = readFileSync('scripts/check_hudlayout23d.mjs', 'utf8');

const normal = {
  wetness: 0, tempC: 37.0, powerCut: false, waterCut: false,
  coldText: '', soreText: '', fireText: '', treeFireText: '', preserveText: '',
};

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('hudenv3d: no three import', !/from\s+['"]three['"]/.test(hudSrc), 'imports three');
check('hudenv3d: no document usage', !/\bdocument\./.test(hudSrc), 'touches document');
check('hudenv3d: no window usage', !/\bwindow\./.test(hudSrc), 'touches window');
check('hudenv3d: không chạm save (không field mới, không bump v5)',
  !hudSrc.includes('saveGame') && !hudSrc.includes('save3d') && !hudSrc.includes('registerSave'), '');

// --- 1. Ngưỡng + gom chip (biên) ------------------------------------------
check('envAlertChips: bình thường -> []',
  m.envAlertChips(normal).length === 0, '');
check('envAlertChips: ướt 0 không chip, ướt 1 có chip "💦 Ướt 1%"',
  m.envAlertChips({ ...normal, wetness: 0 }).length === 0
  && JSON.stringify(m.envAlertChips({ ...normal, wetness: 1 })) === JSON.stringify(['💦 Ướt 1%']), '');
check('envAlertChips: ướt 45 làm tròn đúng ("💦 Ướt 45%")',
  m.envAlertChips({ ...normal, wetness: 45 }).includes('💦 Ướt 45%')
  && m.envAlertChips({ ...normal, wetness: 44.6 }).includes('💦 Ướt 45%'), '');
check('envAlertChips: thân nhiệt 36.0/37.8 không chip (biên trong), 35.9/37.9 có chip',
  m.envAlertChips({ ...normal, tempC: 36.0 }).length === 0
  && m.envAlertChips({ ...normal, tempC: 37.8 }).length === 0
  && m.envAlertChips({ ...normal, tempC: 35.9 }).includes('🌡 35.9°C')
  && m.envAlertChips({ ...normal, tempC: 37.9 }).includes('🌡 37.9°C'), '');
check('envAlertChips: Điện CẮT + Nước CẮT -> đúng 2 chip đúng text',
  JSON.stringify(m.envAlertChips({ ...normal, powerCut: true, waterCut: true }))
  === JSON.stringify(['⚡ Điện CẮT', '💧 Nước CẮT']), '');
check('envAlertChips: text helper (cảm/đau cơ/cháy/phơi) gom nguyên văn, đúng thứ tự',
  JSON.stringify(m.envAlertChips({
    ...normal, coldText: '🤧 Cảm lạnh', soreText: '🥵 Đau cơ',
    fireText: '🔥 Nhà đang cháy!', treeFireText: '🔥 1 cây đang cháy!',
    preserveText: '🌞 Giá phơi: 2 món đang khô',
  })) === JSON.stringify(['🤧 Cảm lạnh', '🥵 Đau cơ', '🔥 Nhà đang cháy!', '🔥 1 cây đang cháy!', '🌞 Giá phơi: 2 món đang khô']), '');
check('envAlertChips: đủ 4 bất thường -> đủ 4 chip đúng thứ tự (ướt, nhiệt, điện, nước)',
  JSON.stringify(m.envAlertChips({ ...normal, wetness: 45, tempC: 38.2, powerCut: true, waterCut: true }))
  === JSON.stringify(['💦 Ướt 45%', '🌡 38.2°C', '⚡ Điện CẮT', '💧 Nước CẮT']), '');
check('hudenv3d: ngưỡng thân nhiệt 36.0/37.8 có chú thích theo targetTemp survival3d',
  hudSrc.includes('36.0') && hudSrc.includes('37.8') && hudSrc.includes('survival3d'), '');

// --- 2. Nối dây trong main3d (renderEnvAlertChips) ------------------------
check('main3d: import hudenv3d (envAlertChips)',
  main3d.includes("from './hudenv3d'") && main3d.includes('envAlertChips'), '');
check('main3d: có element #hud-env-alert + hàm renderEnvAlertChips',
  main3d.includes("getElementById('hud-env-alert')") && main3d.includes('function renderEnvAlertChips()'), '');
check('main3d: renderEnvAlertChips dùng đúng nguồn (deep.powerOn/waterGridOn/wetness/tempC + 5 text helper)',
  main3d.includes('powerCut: !deep.powerOn') && main3d.includes('waterCut: !deep.waterGridOn')
  && main3d.includes('wetness: deep.wetness') && main3d.includes('tempC: deep.tempC')
  && main3d.includes('coldHudText(coldState)') && main3d.includes('soreHudText(exerciseState')
  && main3d.includes('fireHudText(houseFires, state.zoneSlug)')
  && main3d.includes('treeFireHudText(treeFires, state.zoneSlug)')
  && main3d.includes('preserveHudText(dryingRacks, state.zoneSlug)'), '');
check('main3d: sig-cache như renderPetChips (không churn DOM mỗi khung hình)',
  main3d.includes('lastEnvAlertSig') && main3d.includes("if (sig === lastEnvAlertSig) return;"), '');
check('main3d: chỉ bật class has-alert, KHÔNG set style.display trực tiếp (để media query còn hiệu lực)',
  main3d.includes("classList.toggle('has-alert'") && !/hudEnvAlert\.style\.display/.test(main3d), '');
check('main3d: syncHud gọi renderEnvAlertChips cùng nhịp renderPetChips',
  main3d.includes('renderPetChips();') && main3d.includes('renderEnvAlertChips();')
  && main3d.indexOf('renderEnvAlertChips();') > main3d.indexOf('renderPetChips();'), '');
check('main3d: dòng #hud-env đầy đủ giữ nguyên (không đụng textContent cũ)',
  main3d.includes("hudEnv.textContent = `Ướt ${Math.round(deep.wetness)}%"), '');

// --- 3. CSS + HTML (index.html và 3d.html giống hệt) -----------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có marker block CSS hudenv`,
    html.includes('/* UI đợt 13 — chip môi trường màn hẹp'), 'no marker');
  check(`${label}: có div #hud-env-alert trong #hud-tr, sau #moodles (lên đầu panel nhờ order:-1)`,
    html.includes('id="hud-env-alert"') && html.indexOf('id="hud-env-alert"') > html.indexOf('id="moodles"')
    && html.indexOf('id="hud-env-alert"') < html.indexOf('<div id="hud-bot">'), 'missing div');
  check(`${label}: base .hud-env-alert display none + chip viền vàng`,
    html.includes('.hud-env-alert { display: none; flex-wrap: wrap; gap: 4px; }')
    && html.includes('.hud-env-alert .env-chip') && html.includes('border: 1px solid #8a6d1f')
    && html.includes('color: #e6c87a'), 'missing');
  check(`${label}: màn hẹp (640px + 500px) chỉ hiện chip khi has-alert + order:-1 lên đầu panel`,
    html.includes('#hud-tr #hud-env-alert.has-alert { display: flex; order: -1; }')
    && (html.match(/#hud-tr #hud-env-alert\.has-alert \{ display: flex; order: -1; \}/g) ?? []).length === 2, 'missing');
  check(`${label}: dòng #hud-env đầy đủ VẪN ẩn ở màn hẹp (rule cũ giữ nguyên)`,
    (html.match(/#hud-tr #hud-env \{ display: none; \}/g) ?? []).length === 2, 'rule cũ mất');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');
check('check_hudlayout23d cũ còn pin rule ẩn #hud-env (không phá check cũ)',
  hudlayout2.includes("#hud-tr #hud-env { display: none; }"), '');

// --- 4. Autotest + wiring ---------------------------------------------------
check('autotest: có test hudenv (NAMES + dispatch + method)',
  autoSrc.includes("'hudenv'") && autoSrc.includes('hudenv: () => this.autotestHudenv()')
  && autoSrc.includes('async autotestHudenv()'), '');
check('autotest: hudenv kiểm bình thường không chip, biên ướt 0-1, biên nhiệt 36.0/37.8 trong + 35.9/37.9 ngoài',
  autoSrc.slice(autoSrc.indexOf('async autotestHudenv')).includes('h.deep.wetness = 1')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudenv')).includes('h.deep.tempC = 36.0')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudenv')).includes('h.deep.tempC = 37.8')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudenv')).includes('h.deep.tempC = 35.9')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudenv')).includes('h.deep.tempC = 37.9'), '');
check('autotest: hudenv kiểm đủ 4 chip đặt tay + ngày cắt giữ 60s còn 2 chip Điện/Nước',
  autoSrc.slice(autoSrc.indexOf('async autotestHudenv')).includes("'⚡ Điện CẮT'")
  && autoSrc.slice(autoSrc.indexOf('async autotestHudenv')).includes("'💧 Nước CẮT'")
  && autoSrc.slice(autoSrc.indexOf('async autotestHudenv')).includes('debugSetDay(blackoutDay)')
  && autoSrc.slice(autoSrc.indexOf('async autotestHudenv')).includes('autotestSleep(60000)'), '');
check('wiring: check_autotest3d pin 100 test (hudenv là test thứ 84)',
  checkAutotest.includes('length === 100') && checkAutotest.includes("'hudenv'"), '');
check('wiring: check_all đăng ký check_hudenv3d.mjs',
  checkAll.includes('check_hudenv3d.mjs'), 'not registered');
check('README: có mục chip môi trường màn hẹp',
  readme.includes('Chip môi trường trên màn hẹp') && readme.includes('check_hudenv3d.mjs'), 'README not updated');

console.log(`\nhudenv3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
