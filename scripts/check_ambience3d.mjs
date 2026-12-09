// Nhạc nền + ambient procedural bằng Web Audio, kiểu Project Zomboid
// (UI đợt 9 — ambience): pad hợp âm chậm Am–F–Dm–E qua oscillator,
// noise mưa/gió loop + zombie rên xa theo khoảng cách; 2 gain riêng
// (music/ambient) dưới master gain chung nên mute/volume chung tắt
// là cả hai im. Chỉ tổng hợp bằng Web Audio — KHÔNG tải file nhạc
// ngoài, KHÔNG dùng nhạc có bản quyền. Cài đặt thêm 2 mục bật/tắt
// nhạc/ambient (mặc định bật, lưu localStorage cùng cài đặt).
// Run: node scripts/check_ambience3d.mjs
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

const out = join(tmpdir(), 'check-ambience3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-ambience3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const ambSrc = readFileSync('src/renderer3d/ambience3d.ts', 'utf8');
const sfxSrc = readFileSync('src/renderer3d/sfx3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkSettings = readFileSync('scripts/check_settings3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần, không nhạc ngoài --------------------------
check('ambience3d: no three import', !/from\s+['"]three['"]/.test(ambSrc), 'imports three');
check('ambience3d: no document usage', !/\bdocument\./.test(ambSrc), 'touches document');
check('ambience3d: no window usage', !/\bwindow\./.test(ambSrc), 'touches window');
check('ambience3d: no AudioContext usage', !/AudioContext/.test(ambSrc), 'touches AudioContext');
check('sfx3d: không tải file nhạc ngoài (no fetch/new Audio/mp3/ogg/wav)',
  !/fetch\s*\(/.test(sfxSrc) && !/new Audio\(/.test(sfxSrc) && !/\.mp3/.test(sfxSrc)
  && !/\.ogg/.test(sfxSrc) && !/\.wav/.test(sfxSrc), 'tải nhạc ngoài');

// --- 1. Hằng số mức âm --------------------------------------------------
check('AMBIENCE3D: mọi gain trong (0, 1)', ['musicGain', 'rainGain', 'stormRainGain', 'windGain', 'stormWindGain', 'groanGainNear', 'groanGainFar']
  .every((k) => m.AMBIENCE3D[k] > 0 && m.AMBIENCE3D[k] < 1), JSON.stringify(m.AMBIENCE3D));
check('AMBIENCE3D: nhạc pad 0,06 — nhỏ hơn hiệu ứng (0,14–0,34)',
  m.AMBIENCE3D.musicGain === 0.06, String(m.AMBIENCE3D.musicGain));
check('AMBIENCE3D: mưa bão to hơn mưa thường (0,18 > 0,12), gió bão to hơn gió quang (0,07 > 0,03)',
  m.AMBIENCE3D.stormRainGain === 0.18 && m.AMBIENCE3D.rainGain === 0.12
  && m.AMBIENCE3D.stormWindGain === 0.07 && m.AMBIENCE3D.windGain === 0.03, '');
check('AMBIENCE3D: rên gần to hơn rên xa (0,14 > 0,02), bán kính 30m, rên cách 5–10s, hợp âm 8s',
  m.AMBIENCE3D.groanGainNear === 0.14 && m.AMBIENCE3D.groanGainFar === 0.02
  && m.AMBIENCE3D.groanRadiusM === 30 && m.AMBIENCE3D.groanMinMs === 5000
  && m.AMBIENCE3D.groanMaxMs === 10000 && m.AMBIENCE3D.chordSec === 8, '');

// --- 2. Hợp âm pad -------------------------------------------------------
check('AMBIENCE_CHORDS: 4 hợp âm Am–F–Dm–E, mỗi hợp 3 nốt, tần số 80–300Hz (quãng trầm, không chói)',
  m.AMBIENCE_CHORDS.length === 4 && m.AMBIENCE_CHORDS.every((c) => c.length === 3)
  && m.AMBIENCE_CHORDS.flat().every((f) => f >= 80 && f <= 300),
  JSON.stringify(m.AMBIENCE_CHORDS));
check('AMBIENCE_CHORDS: Am = A2+C3+E3 (110/130,81/164,81), F = F2+A2+C3',
  Math.abs(m.AMBIENCE_CHORDS[0][0] - 110) < 0.01 && Math.abs(m.AMBIENCE_CHORDS[0][1] - 130.81) < 0.01
  && Math.abs(m.AMBIENCE_CHORDS[0][2] - 164.81) < 0.01 && Math.abs(m.AMBIENCE_CHORDS[1][0] - 87.31) < 0.01, '');
check('chordAt: quay vòng Am–F–Dm–E (step 0 == step 4, step 1 == step 5)',
  JSON.stringify(m.chordAt(0)) === JSON.stringify(m.chordAt(4))
  && JSON.stringify(m.chordAt(1)) === JSON.stringify(m.chordAt(5))
  && JSON.stringify(m.chordAt(3)) === JSON.stringify(m.AMBIENCE_CHORDS[3]), '');

// --- 3. Mức ambient theo môi trường ---------------------------------------
check('rainLevel: quang 0, mưa thường 0,12, mưa bão 0,18',
  m.rainLevel(false, false) === 0 && m.rainLevel(false, true) === 0
  && m.rainLevel(true, false) === 0.12 && m.rainLevel(true, true) === 0.18, '');
check('windLevel: quang 0,03, mưa thường chìm còn 0,015, bão 0,07',
  m.windLevel(false, false) === 0.03 && m.windLevel(true, false) === 0.015
  && m.windLevel(true, true) === 0.07 && m.windLevel(false, true) === 0.07, '');
check('groanLevel: ngoài 30m = 0, sát người 0,14, càng gần càng to (5m > 15m > 25m > 0)',
  m.groanLevel(31) === 0 && m.groanLevel(30) === 0 && m.groanLevel(0) === 0.14
  && m.groanLevel(5) > m.groanLevel(15) && m.groanLevel(15) > m.groanLevel(25) && m.groanLevel(25) > 0, '');
check('groanLevel: Infinity/NaN = 0 (không có zombie)',
  m.groanLevel(Infinity) === 0 && m.groanLevel(NaN) === 0, '');
check('nextGroanDelayMs: trong 5–10s',
  m.nextGroanDelayMs() >= 5000 && m.nextGroanDelayMs() <= 10000, '');

// --- 4. Cài đặt: 2 mục nhạc/ambient ---------------------------------------
check('DEFAULT_SETTINGS: nhạc + ambient mặc định bật',
  m.DEFAULT_SETTINGS.musicOn === true && m.DEFAULT_SETTINGS.ambientOn === true, '');
check('sanitize: tắt nhạc/ambient giữ false, sai kiểu về true',
  m.sanitizeSettings({ musicOn: false, ambientOn: false }).musicOn === false
  && m.sanitizeSettings({ musicOn: false, ambientOn: false }).ambientOn === false
  && m.sanitizeSettings({ musicOn: 'yes', ambientOn: 0 }).musicOn === true
  && m.sanitizeSettings({ musicOn: 'yes', ambientOn: 0 }).ambientOn === true, '');
check('sanitize: thiếu 2 mục mới thì về mặc định (save cài đặt cũ vẫn đọc được)',
  m.sanitizeSettings({ sfxVolume: 30 }).musicOn === true
  && m.sanitizeSettings({ sfxVolume: 30 }).ambientOn === true
  && m.sanitizeSettings({ sfxVolume: 30 }).sfxVolume === 30, '');
const st1 = (() => { const map = new Map(); return { get: (k) => map.get(k) ?? null, set: (k, v) => map.set(k, v), map }; })();
m.saveSettings(st1.set, { ...m.DEFAULT_SETTINGS, musicOn: false, ambientOn: false });
check('save/load: tắt nhạc/ambient lưu + đọc lại đúng',
  m.loadSettings(st1.get).musicOn === false && m.loadSettings(st1.get).ambientOn === false, '');

// --- 5. Engine sfx3d: gain riêng dưới master gain --------------------------
check('sfx3d: exports setMusicEnabled/setAmbientEnabled + is* + tickAmbience + ambienceState',
  /export function setMusicEnabled/.test(sfxSrc) && /export function setAmbientEnabled/.test(sfxSrc)
  && /export function isMusicEnabled/.test(sfxSrc) && /export function isAmbientEnabled/.test(sfxSrc)
  && /export function tickAmbience/.test(sfxSrc) && /export function ambienceState/.test(sfxSrc), '');
check('sfx3d: music/ambient gain nối vào sfxDest (dưới master gain chung, mute/volume chung tắt là im)',
  sfxSrc.includes('musicGainNode.connect(sfxDest(c))') && sfxSrc.includes('ambientGainNode.connect(sfxDest(c))'), '');
check('sfx3d: nhạc pad qua lowpass 650Hz, hợp âm từ chordAt, mỗi hợp 8s',
  sfxSrc.includes('frequency.value = 650') && sfxSrc.includes('chordAt(chordStep)')
  && sfxSrc.includes('AMBIENCE3D.chordSec'), '');
check('sfx3d: noise mưa/gió loop qua lowpass (mưa 1200Hz, gió 300Hz)',
  sfxSrc.includes('startNoiseLoop(c, 1200)') && sfxSrc.includes('startNoiseLoop(c, 300)')
  && sfxSrc.includes('src.loop = true'), '');
check('sfx3d: tickAmbience dùng rainLevel/windLevel/groanLevel + rên theo bán kính 30m',
  sfxSrc.includes('rainLevel(env.raining, env.storm)') && sfxSrc.includes('windLevel(env.raining, env.storm)')
  && sfxSrc.includes('groanLevel(env.nearestZombieM)') && sfxSrc.includes('AMBIENCE3D.groanRadiusM'), '');
check('sfx3d: ambienceState báo musicRunning/ambientRunning + audible + mức rain/wind/groan',
  sfxSrc.includes('musicRunning:') && sfxSrc.includes('ambientRunning:')
  && sfxSrc.includes('musicAudible:') && sfxSrc.includes('ambientAudible:')
  && sfxSrc.includes('rain: curRain') && sfxSrc.includes('wind: curWind') && sfxSrc.includes('groan: curGroan'), '');

// --- 6. Wiring main3d -------------------------------------------------------
check('main3d: applySettings áp nhạc/ambient theo cài đặt',
  main3d.includes('setMusicEnabled(settings.musicOn)') && main3d.includes('setAmbientEnabled(settings.ambientOn)'), '');
check('main3d: renderSettingsModal đồng bộ checkbox nhạc/ambient',
  main3d.includes("getElementById('set-music-on')") && main3d.includes("getElementById('set-ambient-on')"), '');
check('main3d: listener đổi checkbox nhạc/ambient áp dụng ngay + lưu',
  main3d.includes("settings.musicOn = (e.target as HTMLInputElement).checked")
  && main3d.includes("settings.ambientOn = (e.target as HTMLInputElement).checked"), '');
const tickSlice = main3d.slice(main3d.indexOf('tickAmbience({'));
check('main3d: animate tick nhạc/ambient 2 lần/giây theo đồng hồ tường, dùng zombie gần nhất + mưa + bão',
  main3d.includes('tickAmbience({') && main3d.includes('lastAmbienceTickMs')
  && main3d.includes('nowMs - lastAmbienceTickMs >= 500')
  && main3d.includes('nearestLiveZombieWithin(AMBIENCE3D.groanRadiusM)')
  && tickSlice.includes('stormWillHappen(state.day)') && tickSlice.includes('fxMgr.raining'), '');
check('main3d: host expose ambience() cho autotest',
  main3d.includes('ambience: () => ambienceState()'), '');
check('main3d: không bump save v5 (cài đặt nhạc/ambient lưu localStorage, không động save game)',
  !/musicOn|ambientOn/.test(readFileSync('src/renderer3d/save3d.ts', 'utf8')), '');

// --- 7. HTML ----------------------------------------------------------------
check('index.html: có checkbox nhạc nền + ambient trong mục Âm thanh',
  indexHtml.includes('id="set-music-on"') && indexHtml.includes('id="set-ambient-on"')
  && indexHtml.indexOf('id="set-music-on"') > indexHtml.indexOf('🔊 Âm thanh'), '');
check('index.html và 3d.html byte-identical', indexHtml === html3d, 'khác nhau');
check('check_settings3d: pin đủ 8 id control cài đặt (gồm nhạc/ambient mới)',
  checkSettings.includes("'set-music-on'") && checkSettings.includes("'set-ambient-on'"), '');

// --- 8. Autotest --------------------------------------------------------------
check('autotest: AUTOTEST_NAMES có ambience cuối (test thứ 68)',
  autoSrc.includes("'ambience',") && autoSrc.indexOf("'ambience',") > autoSrc.indexOf("'charlook',"), '');
check('autotest: dispatch ambience',
  autoSrc.includes('ambience: () => this.autotestAmbience()') && autoSrc.includes('async autotestAmbience()'), '');
const atSlice = autoSrc.slice(autoSrc.indexOf('async autotestAmbience'));
check('autotest: ambience kiểm mưa 0,12 / gió 0,03, zombie rên, tắt nhạc/ambient, mute chung',
  atSlice.includes('0.12') && atSlice.includes('0.03') && atSlice.includes('debugSetWeather')
  && atSlice.includes('debugSpawnZombieNear') && atSlice.includes('set-music-on')
  && atSlice.includes('set-ambient-on') && atSlice.includes('musicRunning')
  && atSlice.includes('groan') && atSlice.includes('settings-reset'), '');
check('autotest: host interface có ambience()',
  autoSrc.includes('ambience(): AmbienceState;'), '');
check('wiring: check_autotest3d pin 68 test (ambience là test thứ 68, cuối danh sách)',
  m.AUTOTEST_NAMES.length === 68 && m.AUTOTEST_NAMES[m.AUTOTEST_NAMES.length - 1] === 'ambience'
  && checkAutotest.includes('length === 68'), '');
check('wiring: check_all đăng ký check_ambience3d.mjs', checkAll.includes('check_ambience3d.mjs'), 'not registered');
check('README: có mục nhạc nền + ambient', readme.includes('Nhạc nền') && readme.includes('check_ambience3d.mjs'), 'README not updated');

console.log(`\nambience3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
