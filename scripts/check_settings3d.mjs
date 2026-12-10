// Menu Cài đặt kiểu Project Zomboid (UI đợt 4): nút "Cài đặt" trong
// modal pause mở modal #modal-settings — âm thanh (bật/tắt + âm
// lượng qua master gain sfx3d, áp dụng ngay), độ nhạy xoay camera,
// tốc độ zoom con lăn, hiện/ẩn FPS + tên đường, bảng phím tắt thật,
// Khôi phục mặc định; lưu localStorage, load lại khi boot.
// Fail-on-old: FAILS on master c2ca3b0 (no settings3d.ts).
// Run: node scripts/check_settings3d.mjs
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

const out = join(tmpdir(), 'check-settings3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-settings3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const setSrc = readFileSync('src/renderer3d/settings3d.ts', 'utf8');
const kbSrc = readFileSync('src/renderer3d/keybind3d.ts', 'utf8');
const sfxSrc = readFileSync('src/renderer3d/sfx3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('settings3d: no three import', !/from\s+['"]three['"]/.test(setSrc), 'imports three');
check('settings3d: no document usage', !/\bdocument\./.test(setSrc), 'touches document');
check('settings3d: no window usage', !/\bwindow\./.test(setSrc), 'touches window');
// Chỉ soi code thật (bỏ comment): tên localStorage chỉ xuất hiện
// trong comment giải thích storage tiêm vào, không phải code chạm nó.
const setSrcCode = setSrc.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
check('settings3d: no direct localStorage (storage tiêm vào)',
  !/\blocalStorage\b/.test(setSrcCode), 'touches localStorage directly');
check('settings3d: exports DEFAULT_SETTINGS + SETTINGS_KEY + load/save/sanitize',
  typeof m.loadSettings === 'function' && typeof m.saveSettings === 'function'
  && typeof m.sanitizeSettings === 'function' && m.SETTINGS_KEY === 'hanoi_2026_3d_settings_v1'
  && m.DEFAULT_SETTINGS.sfxVolume === 80 && m.DEFAULT_SETTINGS.mouseSens === 100
  && m.DEFAULT_SETTINGS.zoomSpeed === 100 && m.DEFAULT_SETTINGS.showFps === true
  && m.DEFAULT_SETTINGS.showStreet === true && m.DEFAULT_SETTINGS.sfxMuted === false, '');

// --- 1. sanitize: rác vào thì về mặc định / kẹp biên ----------------------
check('sanitize: null / mảng / chuỗi -> mặc định nguyên',
  JSON.stringify(m.sanitizeSettings(null)) === JSON.stringify(m.DEFAULT_SETTINGS)
  && JSON.stringify(m.sanitizeSettings([])) === JSON.stringify(m.DEFAULT_SETTINGS)
  && JSON.stringify(m.sanitizeSettings('x')) === JSON.stringify(m.DEFAULT_SETTINGS), '');
const clamped = m.sanitizeSettings({ sfxVolume: 150, mouseSens: 10, zoomSpeed: 500, sfxMuted: 'yes', showFps: 0 });
check('sanitize: kẹp biên 0..100 / 50..200, sai kiểu -> mặc định từng mục',
  clamped.sfxVolume === 100 && clamped.mouseSens === 50 && clamped.zoomSpeed === 200
  && clamped.sfxMuted === false && clamped.showFps === true, JSON.stringify(clamped));
const partial = m.sanitizeSettings({ sfxVolume: 30, showStreet: false });
check('sanitize: object thiếu mục thì giữ mặc định cho mục thiếu',
  partial.sfxVolume === 30 && partial.showStreet === false && partial.mouseSens === 100, JSON.stringify(partial));

// --- 2. load/save qua fake storage ----------------------------------------
const fakeStore = () => {
  const map = new Map();
  return {
    get: (k) => (map.has(k) ? map.get(k) : null),
    set: (k, v) => { map.set(k, v); },
    map,
  };
};
const st1 = fakeStore();
check('load: chưa lưu -> mặc định',
  JSON.stringify(m.loadSettings(st1.get)) === JSON.stringify(m.DEFAULT_SETTINGS), '');
const st2 = fakeStore();
st2.set(m.SETTINGS_KEY, JSON.stringify({ sfxVolume: 30, showFps: false, mouseSens: 150 }));
const loaded = m.loadSettings(st2.get);
check('load: JSON đã lưu -> đúng giá trị + mặc định cho mục thiếu',
  loaded.sfxVolume === 30 && loaded.showFps === false && loaded.mouseSens === 150 && loaded.zoomSpeed === 100, JSON.stringify(loaded));
const st3 = fakeStore();
st3.set(m.SETTINGS_KEY, '{json hỏng');
check('load: JSON hỏng -> mặc định, không throw',
  JSON.stringify(m.loadSettings(st3.get)) === JSON.stringify(m.DEFAULT_SETTINGS), '');
const st4 = fakeStore();
check('load: get throw -> mặc định, không throw',
  JSON.stringify(m.loadSettings(() => { throw new Error('blocked'); })) === JSON.stringify(m.DEFAULT_SETTINGS), '');
const st5 = fakeStore();
m.saveSettings(st5.set, { ...m.DEFAULT_SETTINGS, sfxVolume: 45, zoomSpeed: 130 });
check('save: round-trip qua storage (ghi + đọc lại đúng)',
  JSON.parse(st5.map.get(m.SETTINGS_KEY)).sfxVolume === 45
  && JSON.parse(st5.map.get(m.SETTINGS_KEY)).zoomSpeed === 130, String(st5.map.get(m.SETTINGS_KEY)));
const st6 = fakeStore();
m.saveSettings(st6.set, { ...m.DEFAULT_SETTINGS, sfxVolume: 999 });
check('save: sanitize trước khi ghi (999 -> 100)',
  JSON.parse(st6.map.get(m.SETTINGS_KEY)).sfxVolume === 100, String(st6.map.get(m.SETTINGS_KEY)));
check('save: set throw -> lặng, không throw',
  (() => { try { m.saveSettings(() => { throw new Error('full'); }, m.DEFAULT_SETTINGS); return true; } catch { return false; } })(), '');

// --- 3. sfx3d: master gain + volume/mute ----------------------------------
check('sfx: exports setSfxVolume/setSfxMuted/getSfxVolume/isSfxMuted',
  sfxSrc.includes('export function setSfxVolume(v: number)') && sfxSrc.includes('export function setSfxMuted(m: boolean)')
  && sfxSrc.includes('export function getSfxVolume()') && sfxSrc.includes('export function isSfxMuted()'), '');
check('sfx: 1 master gain duy nhất, nối ra destination 1 lần',
  count(sfxSrc, 'sfxMaster = c.createGain()') === 1 && count(sfxSrc, 'sfxMaster.connect(c.destination)') === 1, '');
check('sfx: cả 8 tiếng cũ đều qua sfxDest (không còn nối thẳng destination)',
  count(sfxSrc, '.connect(sfxDest(c))') >= 8 && count(sfxSrc, '.connect(c.destination)') === 1, `sfxDest=${count(sfxSrc, '.connect(sfxDest(c))')} direct=${count(sfxSrc, '.connect(c.destination)')}`);
check('sfx: setSfxVolume kẹp 0..1, mute về 0',
  sfxSrc.includes('sfxVolume = Math.max(0, Math.min(1, v))') && sfxSrc.includes('sfxMaster.gain.value = m ? 0 : sfxVolume'), '');
check('sfx: volume/mute đổi trước khi có tiếng đầu thì master tạo lười vẫn nhận đúng',
  sfxSrc.includes('sfxMaster.gain.value = sfxMuted ? 0 : sfxVolume'), '');

// --- 4. Wiring trong main3d -----------------------------------------------
check('wiring: main3d import settings3d (load/save/DEFAULT)',
  main3d.includes("import { DEFAULT_SETTINGS, loadSettings, saveSettings, type GameSettings } from './settings3d';"), '');
check('wiring: main3d import setSfxMuted/setSfxVolume từ sfx3d',
  /import \{[^}]*setSfxMuted[^}]*setSfxVolume[^}]*\} from '\.\/sfx3d'/.test(main3d), '');
check('wiring: settings load 1 lần lúc boot từ localStorage',
  main3d.includes('loadSettings((k) => {') && main3d.includes('localStorage.getItem(k)'), '');
check('wiring: modalSettings element + trong ALL_MODALS',
  main3d.includes("const modalSettings = document.getElementById('modal-settings')!;")
  && main3d.includes('modalSleep, modalPause, modalSettings, modalGameOver'), '');
check('wiring: applySettings áp dụng tiếng + ẩn/hiện FPS + tên đường',
  main3d.includes('function applySettings(): void') && main3d.includes('setSfxMuted(settings.sfxMuted)')
  && main3d.includes('setSfxVolume(settings.sfxVolume / 100)')
  && main3d.includes("fpsLine.style.display = settings.showFps ? '' : 'none'")
  && main3d.includes("hudStreet.style.display = settings.showStreet ? '' : 'none'"), '');
check('wiring: applySettings gọi 1 lần lúc boot',
  main3d.includes('// UI đợt 4 — áp dụng cài đặt đã lưu ngay khi boot (trước frame đầu).\napplySettings();'), '');
check('wiring: nút Cài đặt trong pause mở modal qua openSettings(pause)',
  main3d.includes("document.getElementById('pause-settings')!.addEventListener('click', () => openSettings('pause'));"), '');
// UI đợt 5 — Esc / Quay lại trong cài đặt giờ về đúng nơi đã mở
// (pause hoặc menu chính) qua closeSettingsBack, không hardcode pause.
check('wiring: Esc trong cài đặt về đúng nơi mở qua closeSettingsBack',
  main3d.includes("if (e.code === 'Escape' && modalSettings.style.display === 'flex') { closeSettingsBack(); return; }"), '');
check('wiring: nút Quay lại trong cài đặt dùng closeSettingsBack',
  main3d.includes("document.getElementById('settings-back')!.addEventListener('click', () => closeSettingsBack());"), '');
check('wiring: nút Khôi phục mặc định (assign DEFAULT + apply + save + render)',
  main3d.includes("Object.assign(settings, DEFAULT_SETTINGS); applySettings(); saveSettingsNow(); renderSettingsModal();"), '');
check('wiring: renderSettingsModal đồng bộ đủ 8 control (+ nhãn %)',
  main3d.includes('function renderSettingsModal(): void')
  && main3d.includes("getElementById('set-sfx-on')") && main3d.includes("getElementById('set-sfx-volume')")
  && main3d.includes("getElementById('set-music-on')") && main3d.includes("getElementById('set-ambient-on')")
  && main3d.includes("getElementById('set-mouse-sens')") && main3d.includes("getElementById('set-zoom-speed')")
  && main3d.includes("getElementById('set-show-fps')") && main3d.includes("getElementById('set-show-street')"), '');
check('wiring: checkbox Bật âm thanh là ngược sfxMuted (tick = có tiếng)',
  main3d.includes("checked = !settings.sfxMuted") && main3d.includes('settings.sfxMuted = !(e.target as HTMLInputElement).checked'), '');
check('wiring: độ nhạy chuột nhân vào cả theta (0.006) lẫn phi (0.005)',
  main3d.includes('cam.theta -= dx * 0.006 * (settings.mouseSens / 100)')
  && main3d.includes('cam.phi - dy * 0.005 * (settings.mouseSens / 100)'), '');
check('wiring: tốc độ zoom nhân vào wheel (0.001), clamp 20–540 giữ nguyên',
  main3d.includes('cam.dist * (1 + e.deltaY * 0.001 * (settings.zoomSpeed / 100))')
  && count(main3d, 'Math.max(20, Math.min(540, cam.dist') === 3, `clamp uses: ${count(main3d, 'Math.max(20, Math.min(540, cam.dist')}`);

// --- 5. HTML + CSS ----------------------------------------------------------
check('html: #modal-settings trong index.html + 3d.html',
  indexHtml.includes('<div class="modal-backdrop" id="modal-settings">') && html3d.includes('<div class="modal-backdrop" id="modal-settings">'), '');
check('html: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');
check('html: nút Cài đặt trong modal pause (sau Tiếp tục, trước Lưu)',
  indexHtml.indexOf('id="pause-settings"') > indexHtml.indexOf('id="pause-resume"')
  && indexHtml.indexOf('id="pause-settings"') < indexHtml.indexOf('id="pause-save"'), '');
check('html: đủ 6 control cài đặt + 2 nút reset/quay lại',
  ['set-sfx-on', 'set-sfx-volume', 'set-music-on', 'set-ambient-on', 'set-mouse-sens', 'set-zoom-speed', 'set-show-fps', 'set-show-street', 'settings-reset', 'settings-back'].every((id) => indexHtml.includes(`id="${id}"`)), '');
check('html: range âm lượng 0..100, nhạy/zoom 50..200',
  indexHtml.includes('id="set-sfx-volume" min="0" max="100"') && indexHtml.includes('id="set-mouse-sens" min="50" max="200"')
  && indexHtml.includes('id="set-zoom-speed" min="50" max="200"'), '');
check('html: dòng FPS có id hud-fps-line để toggle',
  indexHtml.includes('<div id="hud-fps-line"') && html3d.includes('<div id="hud-fps-line"'), '');
check('html: bảng phím tắt vẽ động từ KEY_ACTIONS (đúng phím thật trong code)',
  indexHtml.includes('<div class="set-keys" id="set-keys"></div>')
  && main3d.includes('KEY_ACTIONS.filter((a) => keybindSearchMatch(a, keybindSearchQ))')
  && main3d.includes('for (const a of shown)')
  && kbSrc.includes("id: 'inventory'") && kbSrc.includes("id: 'quest'")
  && kbSrc.includes("id: 'health'") && kbSrc.includes("id: 'timespeed'")
  && kbSrc.includes("id: 'hotbar1'") && kbSrc.includes("id: 'hotbar5'"), '');
check('css: block riêng có marker UI đợt 4',
  indexHtml.includes('/* UI đợt 4 — cài đặt kiểu Zomboid'), '');
check('css: .set-row/.set-range/.set-keys có đủ',
  indexHtml.includes('.set-row {') && indexHtml.includes('.set-range {') && indexHtml.includes('.set-keys {'), '');

// --- 6. Autotest + đăng ký --------------------------------------------------
check('autotest: có test settings (NAMES + dispatch + method)',
  autoSrc.includes("'settings',") && autoSrc.includes('settings: () => this.autotestSettings()')
  && autoSrc.includes('async autotestSettings()'), '');
check('autotest: settings kiểm lưu localStorage + ẩn/hiện + reset + Esc về pause',
  autoSrc.includes("localStorage.getItem('hanoi_2026_3d_settings_v1')")
  && autoSrc.includes("document.getElementById('settings-reset')!.click()")
  && autoSrc.includes("code: 'Escape'"), '');
check('wiring: check_autotest3d pin 100 test (settings là test thứ 47)',
  checkAutotest.includes('length === 100') && checkAutotest.includes("'settings'"), '');check('wiring: check_all đăng ký check_settings3d',  checkAll.includes("console.log('\\n=== check_settings3d.mjs ===');")  && checkAll.includes("spawnSync(process.execPath, ['scripts/check_settings3d.mjs']"), '');

console.log(`\nsettings3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
