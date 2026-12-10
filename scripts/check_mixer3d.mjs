// Mixer âm thanh kiểu Project Zomboid (UI đợt 12): thanh trượt
// riêng cho nhạc nền + ambient trong mục Âm thanh của Cài đặt —
// nhạc = 0,06 × musicVolume (nhạc 50% thì gain thật 0,03), ambient
// = ambientVolume (mưa/gió/rên đi qua gain node ambient nên nhân
// chung theo mức này; ambient 0% thì im dù checkbox vẫn bật).
// Mặc định cả hai 100% = đúng mức cũ; đổi là áp ngay + lưu
// GameSettings (localStorage), không động save game, không bump v5.
// Hàng trượt mờ đi (opacity 0,45) khi checkbox tương ứng tắt —
// chỉ mờ, không disable, vẫn kéo được để đặt trước rồi bật lại.
// Run: node scripts/check_mixer3d.mjs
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

const out = join(tmpdir(), 'check-mixer3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-mixer3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const sfxSrc = readFileSync('src/renderer3d/sfx3d.ts', 'utf8');
const setSrc = readFileSync('src/renderer3d/settings3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const save3d = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: sfx3d vẫn thuần Web Audio, không THREE/DOM -------------
const sfxSrcCode = sfxSrc.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
check('sfx3d: no three import', !/from\s+['"]three['"]/.test(sfxSrcCode), 'imports three');
check('sfx3d: no document usage', !/\bdocument\./.test(sfxSrcCode), 'touches document');
check('sfx3d: no direct localStorage (âm lượng lưu qua settings3d)', !/\blocalStorage\b/.test(sfxSrcCode), 'touches localStorage');
check('sfx3d: exports đủ setter/getter volume nhạc/ambient',
  typeof m.setMusicVolume === 'function' && typeof m.getMusicVolume === 'function'
  && typeof m.setAmbientVolume === 'function' && typeof m.getAmbientVolume === 'function'
  && typeof m.setMusicEnabled === 'function' && typeof m.setAmbientEnabled === 'function', '');
check('sfx3d: gain mục tiêu đi qua 1 helper mỗi loại (không còn hardcode 0,06 / 1 ở từng chỗ)',
  sfxSrc.includes('function musicTargetGain(): number') && sfxSrc.includes('function ambientTargetGain(): number')
  && count(sfxSrc, 'musicTargetGain()') >= 4 && count(sfxSrc, 'ambientTargetGain()') >= 4
  && !sfxSrc.includes('musicOn ? AMBIENCE3D.musicGain : 0') && !sfxSrc.includes('ambientOn ? 1 : 0'),
  `musicTargetGain uses: ${count(sfxSrc, 'musicTargetGain()')}, ambientTargetGain uses: ${count(sfxSrc, 'ambientTargetGain()')}`);

// --- 1. Gain hiệu dụng (chạy thật qua bundle, không cần AudioContext) ---
check('gain mặc định: nhạc 0,06 / ambient 1 (đúng mức cũ)',
  Math.abs(m.ambienceState().musicGain - 0.06) < 1e-9 && Math.abs(m.ambienceState().ambientGain - 1) < 1e-9,
  JSON.stringify(m.ambienceState()));
m.setMusicVolume(0.5);
check('nhạc 50% -> gain thật 0,03',
  Math.abs(m.ambienceState().musicGain - 0.03) < 1e-9, String(m.ambienceState().musicGain));
m.setAmbientVolume(0);
check('ambient 0% -> gain 0 (im dù checkbox vẫn bật)',
  m.ambienceState().ambientGain === 0, String(m.ambienceState().ambientGain));
m.setMusicVolume(0);
check('nhạc 0% -> gain 0',
  m.ambienceState().musicGain === 0, String(m.ambienceState().musicGain));
m.setMusicVolume(2);
check('nhạc 200% -> kẹp về 1 (gain 0,06)',
  Math.abs(m.ambienceState().musicGain - 0.06) < 1e-9 && m.getMusicVolume() === 1, String(m.ambienceState().musicGain));
m.setAmbientVolume(-0.5);
check('ambient -50% -> kẹp về 0 (gain 0)',
  m.ambienceState().ambientGain === 0 && m.getAmbientVolume() === 0, String(m.ambienceState().ambientGain));
m.setMusicVolume(1);
m.setAmbientVolume(1);
m.setMusicEnabled(false);
check('tắt nhạc (checkbox) -> gain 0 dù volume 100',
  m.ambienceState().musicGain === 0, String(m.ambienceState().musicGain));
m.setAmbientEnabled(false);
check('tắt ambient (checkbox) -> gain 0 dù volume 100',
  m.ambienceState().ambientGain === 0, String(m.ambienceState().ambientGain));
m.setMusicEnabled(true);
m.setAmbientEnabled(true);
check('bật lại cả hai -> gain về đúng mức cũ 0,06 / 1',
  Math.abs(m.ambienceState().musicGain - 0.06) < 1e-9 && Math.abs(m.ambienceState().ambientGain - 1) < 1e-9,
  JSON.stringify(m.ambienceState()));
check('state có field musicGain/ambientGain để autotest đọc gain thật',
  typeof m.ambienceState().musicGain === 'number' && typeof m.ambienceState().ambientGain === 'number', '');

// --- 2. GameSettings: field + mặc định + round-trip ------------------------
check('settings3d: GameSettings có field musicVolume/ambientVolume',
  setSrc.includes('musicVolume: number') && setSrc.includes('ambientVolume: number'), 'no field');
check('settings3d: mặc định cả hai 100 (đúng mức cũ)',
  m.DEFAULT_SETTINGS.musicVolume === 100 && m.DEFAULT_SETTINGS.ambientVolume === 100,
  `${m.DEFAULT_SETTINGS.musicVolume}/${m.DEFAULT_SETTINGS.ambientVolume}`);
check('settings3d: sanitize kẹp 0..100, rác/sai kiểu -> 100, thiếu -> 100',
  m.sanitizeSettings({ musicVolume: 150, ambientVolume: -20 }).musicVolume === 100
  && m.sanitizeSettings({ musicVolume: 150, ambientVolume: -20 }).ambientVolume === 0
  && m.sanitizeSettings({ musicVolume: 'to', ambientVolume: null }).musicVolume === 100
  && m.sanitizeSettings({ musicVolume: 'to', ambientVolume: null }).ambientVolume === 100
  && m.sanitizeSettings({}).musicVolume === 100 && m.sanitizeSettings({}).ambientVolume === 100, '');
check('settings3d: giữ đúng giá trị hợp lệ (50 / 0)',
  m.sanitizeSettings({ musicVolume: 50, ambientVolume: 0 }).musicVolume === 50
  && m.sanitizeSettings({ musicVolume: 50, ambientVolume: 0 }).ambientVolume === 0, '');
check('settings3d: save/load round-trip giữ 50 / 0 (qua fake storage)',
  (() => {
    const map = new Map();
    m.saveSettings((k, v) => { map.set(k, v); }, { ...m.DEFAULT_SETTINGS, musicVolume: 50, ambientVolume: 0 });
    const back = m.loadSettings((k) => map.get(k) ?? null);
    return back.musicVolume === 50 && back.ambientVolume === 0;
  })(), '');
check('settings3d: không chạm save game (không field save mới)',
  !/musicVolume|ambientVolume/.test(save3d), 'save3d mentions volume');

// --- 3. Wiring trong main3d -----------------------------------------------
check('wiring: main3d import setMusicVolume/setAmbientVolume từ sfx3d',
  /import \{[^}]*setMusicVolume[^}]*\} from '\.\/sfx3d'/.test(main3d)
  && /import \{[^}]*setAmbientVolume[^}]*\} from '\.\/sfx3d'/.test(main3d), '');
check('wiring: applySettings áp volume riêng (chia 100) ngay sau bật/tắt',
  main3d.includes('setMusicEnabled(settings.musicOn)') && main3d.includes('setAmbientEnabled(settings.ambientOn)')
  && main3d.includes('setMusicVolume(settings.musicVolume / 100)')
  && main3d.includes('setAmbientVolume(settings.ambientVolume / 100)'), '');
check('wiring: renderSettingsModal đồng bộ 2 thanh trượt + nhãn % + mờ hàng',
  main3d.includes("getElementById('set-music-volume')") && main3d.includes("getElementById('set-ambient-volume')")
  && main3d.includes("getElementById('set-music-volume-val')") && main3d.includes("getElementById('set-ambient-volume-val')")
  && main3d.includes('  syncMixerRows();\n'), '');
check('wiring: syncMixerRows mờ 0.45 khi checkbox tắt, rõ khi bật',
  main3d.includes('function syncMixerRows(): void')
  && main3d.includes("document.getElementById('set-music-volume-row')!.style.opacity = settings.musicOn ? '' : '0.45';")
  && main3d.includes("document.getElementById('set-ambient-volume-row')!.style.opacity = settings.ambientOn ? '' : '0.45';"), '');
check('wiring: listener trượt nhạc/ambient (input + nhãn % + apply + save)',
  main3d.includes("document.getElementById('set-music-volume')!.addEventListener('input'")
  && main3d.includes('settings.musicVolume = Number((e.target as HTMLInputElement).value)')
  && main3d.includes("document.getElementById('set-ambient-volume')!.addEventListener('input'")
  && main3d.includes('settings.ambientVolume = Number((e.target as HTMLInputElement).value)'), '');
check('wiring: listener checkbox nhạc/ambient đồng bộ mờ hàng trượt',
  main3d.includes("settings.musicOn = (e.target as HTMLInputElement).checked; applySettings(); saveSettingsNow(); syncMixerRows();")
  && main3d.includes("settings.ambientOn = (e.target as HTMLInputElement).checked; applySettings(); saveSettingsNow(); syncMixerRows();"), '');

// --- 4. HTML (index.html và 3d.html giống hệt) ------------------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: 2 thanh trượt mixer trong mục Âm thanh (sau checkbox, trước Chuột & camera)`,
    html.indexOf('id="set-music-volume"') > html.indexOf('id="set-music-on"')
    && html.indexOf('id="set-ambient-volume"') > html.indexOf('id="set-ambient-on"')
    && html.indexOf('id="set-music-volume"') < html.indexOf('<div class="set-sec">🖱️ Chuột &amp; camera</div>')
    && html.indexOf('id="set-ambient-volume"') < html.indexOf('<div class="set-sec">🖱️ Chuột &amp; camera</div>'), 'wrong order');
  check(`${label}: range nhạc/ambient 0..100 step 5, mặc định 100 + nhãn %`,
    html.includes('id="set-music-volume" min="0" max="100" step="5" value="100"')
    && html.includes('id="set-ambient-volume" min="0" max="100" step="5" value="100"')
    && html.includes('<b id="set-music-volume-val">100%</b>')
    && html.includes('<b id="set-ambient-volume-val">100%</b>'), 'missing ranges');
  check(`${label}: hàng trượt có id row riêng để mờ khi checkbox tắt`,
    html.includes('id="set-music-volume-row"') && html.includes('id="set-ambient-volume-row"'), 'missing row ids');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 5. Autotest + đăng ký ---------------------------------------------------
check('autotest: có test mixer (NAMES + dispatch + method)',
  autoSrc.includes("'mixer',") && autoSrc.includes('mixer: () => this.autotestMixer()')
  && autoSrc.includes('async autotestMixer()'), '');
check('autotest: mixer kiểm nhạc 50 -> 0,03, ambient 0 -> gain 0, mờ hàng, reset về 100',
  autoSrc.slice(autoSrc.indexOf('async autotestMixer')).includes('0.03')
  && autoSrc.slice(autoSrc.indexOf('async autotestMixer')).includes("set-music-volume")
  && autoSrc.slice(autoSrc.indexOf('async autotestMixer')).includes("set-ambient-volume")
  && autoSrc.slice(autoSrc.indexOf('async autotestMixer')).includes("set-music-volume-row")
  && autoSrc.slice(autoSrc.indexOf('async autotestMixer')).includes("settings-reset")
  && autoSrc.slice(autoSrc.indexOf('async autotestMixer')).includes('musicVolume'), '');
check('wiring: check_autotest3d pin 100 test (mixer là test thứ 79)',
  checkAutotest.includes('length === 100') && checkAutotest.includes("'mixer'"), '');
check('wiring: check_all đăng ký check_mixer3d.mjs', checkAll.includes('check_mixer3d.mjs'), 'not registered');
check('README: có mục mixer âm thanh', readme.includes('Mixer') && readme.includes('check_mixer3d.mjs'), 'README not updated');

console.log(`\nmixer3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
