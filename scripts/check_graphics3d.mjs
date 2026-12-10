// Tùy chọn đồ họa / fullscreen trong Cài đặt kiểu Project Zomboid
// (UI đợt 11): mục "Đồ họa" với 3 mức (Cao: pixelRatio cap 1.25 +
// shadow PCFSoft bật — như cũ / Trung bình: cap 1.0 + shadow bật /
// Thấp: cap 0.75 + shadow tắt) áp ngay khi đổi, lưu GameSettings
// (localStorage, không động save game, không bump v5) + nút bật/tắt
// toàn màn hình (requestFullscreen/exitFullscreen, từ chối thì toast
// chứ không throw). Đổi shadowMap.enabled lúc chạy thì vật liệu phải
// needsUpdate + shadow map needsUpdate để vẽ lại (autoUpdate=false).
// CHỈ đổi hiển thị: không đổi logic game, không đổi độ phân giải
// render mặc định khi chưa chỉnh (mặc định vẫn Cao).
// Run: node scripts/check_graphics3d.mjs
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
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-graphics3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-graphics3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const gfxSrc = readFileSync('src/renderer3d/graphics3d.ts', 'utf8');
const setSrc = readFileSync('src/renderer3d/settings3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
const gfxSrcCode = gfxSrc.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
check('graphics3d: no three import', !/from\s+['"]three['"]/.test(gfxSrcCode), 'imports three');
check('graphics3d: no document usage', !/\bdocument\./.test(gfxSrcCode), 'touches document');
check('graphics3d: no window usage', !/\bwindow\./.test(gfxSrcCode), 'touches window');
check('graphics3d: no direct localStorage (cài đặt lưu qua settings3d)', !/\blocalStorage\b/.test(gfxSrcCode), 'touches localStorage');
check('graphics3d: exports đủ 3 mức + presets + sanitize + getters',
  m.GRAPHICS_QUALITIES.length === 3 && m.GRAPHICS_QUALITIES.includes('high')
  && m.GRAPHICS_QUALITIES.includes('medium') && m.GRAPHICS_QUALITIES.includes('low')
  && typeof m.sanitizeGraphicsQuality === 'function'
  && typeof m.graphicsPixelRatioCap === 'function'
  && typeof m.graphicsShadowsEnabled === 'function'
  && typeof m.graphicsQualityLabel === 'function'
  && m.DEFAULT_GRAPHICS_QUALITY === 'high', '');

// --- 1. Preset + sanitize (chạy thật qua bundle) -------------------------
check('preset: Cao cap 1.25 + shadow bật (đúng mặc định cũ)',
  m.GRAPHICS_PRESETS.high.pixelRatioCap === 1.25 && m.GRAPHICS_PRESETS.high.shadows === true
  && m.GRAPHICS_PRESETS.high.label === 'Cao', JSON.stringify(m.GRAPHICS_PRESETS.high));
check('preset: Trung bình cap 1.0 + shadow bật',
  m.GRAPHICS_PRESETS.medium.pixelRatioCap === 1.0 && m.GRAPHICS_PRESETS.medium.shadows === true
  && m.GRAPHICS_PRESETS.medium.label === 'Trung bình', JSON.stringify(m.GRAPHICS_PRESETS.medium));
check('preset: Thấp cap 0.75 + shadow tắt',
  m.GRAPHICS_PRESETS.low.pixelRatioCap === 0.75 && m.GRAPHICS_PRESETS.low.shadows === false
  && m.GRAPHICS_PRESETS.low.label === 'Thấp', JSON.stringify(m.GRAPHICS_PRESETS.low));
check('sanitize: rác / thiếu / sai kiểu -> high, đúng mức thì giữ',
  m.sanitizeGraphicsQuality('low') === 'low' && m.sanitizeGraphicsQuality('medium') === 'medium'
  && m.sanitizeGraphicsQuality('high') === 'high' && m.sanitizeGraphicsQuality('ultra') === 'high'
  && m.sanitizeGraphicsQuality(undefined) === 'high' && m.sanitizeGraphicsQuality(2) === 'high', '');
check('getters: cap + shadow + label theo đúng mức đã sanitize',
  m.graphicsPixelRatioCap('low') === 0.75 && m.graphicsPixelRatioCap('medium') === 1.0
  && m.graphicsPixelRatioCap('high') === 1.25 && m.graphicsPixelRatioCap('rác') === 1.25
  && m.graphicsShadowsEnabled('low') === false && m.graphicsShadowsEnabled('medium') === true
  && m.graphicsShadowsEnabled('high') === true && m.graphicsQualityLabel('low') === 'Thấp', '');

// --- 2. GameSettings: field + mặc định + round-trip ------------------------
check('settings3d: GameSettings có field graphicsQuality',
  setSrc.includes('graphicsQuality: GraphicsQuality'), 'no field');
check('settings3d: mặc định Cao (không đổi độ phân giải render mặc định)',
  m.DEFAULT_SETTINGS.graphicsQuality === 'high', String(m.DEFAULT_SETTINGS.graphicsQuality));
check('settings3d: sanitize rác -> high, low thì giữ low',
  m.sanitizeSettings({ graphicsQuality: 'low' }).graphicsQuality === 'low'
  && m.sanitizeSettings({ graphicsQuality: 'ultra' }).graphicsQuality === 'high'
  && m.sanitizeSettings({}).graphicsQuality === 'high', '');
check('settings3d: save/load round-trip giữ low (qua fake storage)',
  (() => {
    const map = new Map();
    m.saveSettings((k, v) => { map.set(k, v); }, { ...m.DEFAULT_SETTINGS, graphicsQuality: 'low' });
    return m.loadSettings((k) => map.get(k) ?? null).graphicsQuality === 'low';
  })(), '');
check('settings3d: không chạm save game (không field save mới)',
  !setSrc.includes('saveGame') && !setSrc.includes('registerSave'), '');

// --- 3. Wiring trong main3d -----------------------------------------------
check('wiring: main3d import graphics3d (không sửa import settings3d đã pin)',
  main3d.includes("import { graphicsPixelRatioCap, graphicsShadowsEnabled, sanitizeGraphicsQuality } from './graphics3d';")
  && main3d.includes("import { DEFAULT_SETTINGS, loadSettings, saveSettings, type GameSettings } from './settings3d';"), '');
check('wiring: applyGraphicsQuality setPixelRatio theo cap + bật/tắt shadowMap',
  main3d.includes('function applyGraphicsQuality(): void')
  && main3d.includes('renderer.setPixelRatio(Math.min(window.devicePixelRatio, graphicsPixelRatioCap(settings.graphicsQuality)))')
  && main3d.includes('renderer.shadowMap.enabled = shadows'), '');
check('wiring: đổi shadowMap.enabled thì vật liệu needsUpdate + shadow map needsUpdate',
  main3d.includes('m.needsUpdate = true') && main3d.includes('mat.needsUpdate = true')
  && count(main3d, 'renderer.shadowMap.needsUpdate = true') >= 3, `needsUpdate uses: ${count(main3d, 'renderer.shadowMap.needsUpdate = true')}`);
check('wiring: applySettings gọi applyGraphicsQuality (boot + reset đều áp)',
  main3d.includes('function applySettings(): void') && main3d.includes('  applyGraphicsQuality();\n'), '');
check('wiring: renderer tạo mới dùng preset theo cài đặt đã lưu (không hardcode 1.25/true)',
  main3d.includes('renderer.setPixelRatio(Math.min(window.devicePixelRatio, graphicsPixelRatioCap(settings.graphicsQuality)))')
  && main3d.includes('renderer.shadowMap.enabled = graphicsShadowsEnabled(settings.graphicsQuality);'), '');
check('wiring: fullscreen toggle có cả requestFullscreen + exitFullscreen + toast khi bị từ chối',
  main3d.includes('async function toggleFullscreen(): Promise<void>')
  && main3d.includes('await document.documentElement.requestFullscreen()')
  && main3d.includes('await document.exitFullscreen()')
  && main3d.includes("showToast('⚠️ Không bật được toàn màn hình trên trình duyệt này')"), '');
check('wiring: nhãn nút fullscreen đồng bộ qua fullscreenchange + khi mở modal',
  main3d.includes("document.addEventListener('fullscreenchange', syncFullscreenButton)")
  && main3d.includes('function syncFullscreenButton(): void')
  && main3d.includes("document.fullscreenElement ? '⛶ Thoát toàn màn hình' : '⛶ Toàn màn hình'"), '');
check('wiring: listener đổi mức đồ họa (sanitize + apply + save) + bấm nút fullscreen',
  main3d.includes("document.getElementById('set-graphics-quality')!.addEventListener('change'")
  && main3d.includes("settings.graphicsQuality = sanitizeGraphicsQuality((e.target as HTMLSelectElement).value)")
  && main3d.includes("document.getElementById('set-fullscreen')!.addEventListener('click', () => { void toggleFullscreen(); });"), '');
check('wiring: renderSettingsModal đồng bộ select mức đồ họa + nhãn fullscreen',
  main3d.includes("(document.getElementById('set-graphics-quality') as HTMLSelectElement).value = settings.graphicsQuality;")
  && main3d.includes('  syncFullscreenButton();\n  renderKeybindRows();'), '');

// --- 4. HTML (index.html và 3d.html giống hệt) ------------------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: mục Đồ họa trong modal Cài đặt (sau Hiển thị, trước Phím tắt)`,
    html.indexOf('<div class="set-sec">🎮 Đồ họa</div>') > html.indexOf('<div class="set-sec">👁️ Hiển thị</div>')
    && html.indexOf('<div class="set-sec">🎮 Đồ họa</div>') < html.indexOf('<div class="set-sec">⌨️ Phím tắt'), 'wrong order');
  check(`${label}: select mức đồ họa đủ 3 option Cao/Trung bình/Thấp`,
    html.includes('<select class="inv2-sort" id="set-graphics-quality" aria-label="Mức đồ họa">')
    && html.includes('<option value="high">Cao</option>')
    && html.includes('<option value="medium">Trung bình</option>')
    && html.includes('<option value="low">Thấp</option>'), 'missing options');
  check(`${label}: nút fullscreen có id set-fullscreen`,
    html.includes('<button class="sm-btn" id="set-fullscreen" type="button">⛶ Toàn màn hình</button>'), 'missing button');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 5. Autotest + đăng ký ---------------------------------------------------
check('autotest: có test graphics (NAMES + dispatch + method)',
  autoSrc.includes("'graphics',") && autoSrc.includes('graphics: () => this.autotestGraphics()')
  && autoSrc.includes('async autotestGraphics()'), '');
check('autotest: graphics kiểm đủ 3 mức (cap + shadow + lưu) + fullscreen gọi API',
  autoSrc.slice(autoSrc.indexOf('async autotestGraphics')).includes("set-graphics-quality")
  && autoSrc.slice(autoSrc.indexOf('async autotestGraphics')).includes('renderer.getPixelRatio()')
  && autoSrc.slice(autoSrc.indexOf('async autotestGraphics')).includes('renderer.shadowMap.enabled')
  && autoSrc.slice(autoSrc.indexOf('async autotestGraphics')).includes("graphicsQuality")
  && autoSrc.slice(autoSrc.indexOf('async autotestGraphics')).includes('requestFullscreen')
  && autoSrc.slice(autoSrc.indexOf('async autotestGraphics')).includes("set-fullscreen"), '');
check('wiring: check_autotest3d pin 100 test (graphics là test thứ 75)',
  checkAutotest.includes('length === 100') && checkAutotest.includes("'graphics'"), '');
check('wiring: check_all đăng ký check_graphics3d.mjs', checkAll.includes('check_graphics3d.mjs'), 'not registered');
check('README: có mục tùy chọn đồ họa / fullscreen', readme.includes('Đồ họa') && readme.includes('check_graphics3d.mjs'), 'README not updated');

console.log(`\ngraphics3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
