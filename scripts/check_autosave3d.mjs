// check_autosave3d.mjs — Autosave 3D (loop10-autosave): tick định kỳ +
// lưu khi ẩn/đóng tab + chỉ báo HUD giờ lưu gần nhất, không phá save
// tay, không đổi key/version, không hồi sinh save sau chết/chơi mới.
// Static wiring asserts trên main3d.ts / index.html / autotest3d.ts /
// check_all.mjs (phần chạy thật nằm trong autotest `autosave`).
// Fail-on-old: FAILS on master 9a62ec7 (không có AUTOSAVE3D,
// autosaveTick/autosaveOnTabHidden, listener ẩn/đóng tab, hud-save,
// autotest autosave).
// Run: node scripts/check_autosave3d.mjs
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const count = (src, sub) => src.split(sub).length - 1;
// sliceBetween: cắt từ marker bắt đầu tới marker kết thúc (hàm kế tiếp)
// — phủ đúng thân hàm dù hàm có phình thêm, không sợ cửa sổ cố định
// hết hạn như slice(idx, idx + N). Hết marker kết thúc thì cắt tới
// cuối file (mẫu check_prompt3d.mjs / check_animals3d.mjs).
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const html = readFileSync('index.html', 'utf8');
const autotest = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 1) chu kỳ + ngưỡng giật -------------------------------------------------
assert(main.includes('const AUTOSAVE3D = { intervalMs: 20000, maxWriteMs: 50 }'), 'AUTOSAVE3D must pin intervalMs 20000 + maxWriteMs 50 (chu kỳ đã có từ launch 3D, giữ nguyên vì ghi chỉ vài ms)');
assert(main.includes('function autosaveTick'), 'main3d must define autosaveTick (named interval callback, autotest calls it directly instead of waiting 20s)');
assert(main.includes('setInterval(autosaveTick, AUTOSAVE3D.intervalMs)'), 'interval must call autosaveTick with AUTOSAVE3D.intervalMs');
assert(!main.includes('setInterval(() => saveGame(true), 20000)'), 'bare anonymous 20s interval must be gone (replaced by the named autosaveTick)');

// --- 2) lưu khi ẩn/đóng tab ---------------------------------------------------
assert(main.includes('function autosaveOnTabHidden'), 'main3d must define autosaveOnTabHidden (shared hide/unload save path)');
assert(main.includes("document.addEventListener('visibilitychange'"), 'must listen for visibilitychange (background-tab timers are throttled to ~1/min, interval alone loses minutes)');
assert(main.includes('if (document.hidden) autosaveOnTabHidden()'), 'visibilitychange handler must save only when the tab becomes hidden');
assert(main.includes("window.addEventListener('beforeunload'"), 'must listen for beforeunload (last chance to write before the tab closes)');
assert(main.includes("window.addEventListener('pagehide'"), 'must listen for pagehide (mobile Safari does not reliably fire beforeunload)');
assert(count(main, 'autosaveOnTabHidden()') >= 3, 'all three hide/close listeners must call autosaveOnTabHidden');

// --- 3) đo chi phí ghi + chỉ báo HUD ------------------------------------------
assert(main.includes('lastSaveStats = { ms:'), 'saveGame must record lastSaveStats (ms + bytes of the write)');
assert(autotest.includes('M5 save:'), 'M5: autotest autosave must print the real save ms/bytes + zombieMeta share into #autotest-result (formatAutotestLine swallows PASS detail)');
assert(main.includes('performance.now()'), 'saveGame must measure the write with performance.now()');
assert(main.includes('const payload = JSON.stringify({'), 'saveGame must build the payload once so the measured write covers stringify + setItem');
assert(html.includes('id="hud-save"'), 'index.html HUD must carry the #hud-save indicator span');
assert(main.includes("const hudSave = document.getElementById('hud-save')!"), 'main3d must grab #hud-save');
assert(main.includes('hudSave.textContent = `💾 ${new Date().toLocaleTimeString'), 'saveGame must update the HUD indicator with the real time of the last successful write');
assert(main.includes("if (!silent) showToast('💾 Đã lưu tiến trình!')"), 'manual save toast must stay gated on !silent (autosave calls saveGame(true) so it never toasts)');

// --- 4) không đổi key/version save ---------------------------------------------
assert(main.includes("const SAVE_KEY = 'hanoi_2026_3d_zomboid_v1'"), 'SAVE_KEY must stay hanoi_2026_3d_zomboid_v1');
assert(main.includes('v: 5,') && main.includes('...assembleSave(buildSaveCtx(state.zoneSlug, null))'), 'saveGame payload must stay version 5 (assembled via registry; field list pinned in check_save3d)');
assert(main.includes('p.v === 5'), 'readSave must still accept only v5 saves');

// --- 5) đổi quận đã lưu (đường cổng [E] có sẵn — pin, không thêm trigger) ------
// S6c1: tryPortalInteract3D moved to weather3d.ts (registerPortalInteracts);
// the zone-switch pin now reads the moved [E] handler + the
// portalHost.travel callback in main3d (which still saves first).
{
  const weatherSrc = readFileSync('src/renderer3d/weather3d.ts', 'utf8');
  assert(weatherSrc.includes('export function tryPortalInteract3D') &&
    weatherSrc.includes('host.travel(p)'),
    'tryPortalInteract3D (weather3d.ts) must call host.travel(p) for a nearby portal');
  assert(weatherSrc.includes('host.nearestPortal(ctx.px, ctx.pz)'),
    'tryPortalInteract3D must find the nearest portal via the host');
  assert(main.includes('registerPortalInteracts();'),
    'main3d must call registerPortalInteracts() at boot');
  const travelIdx = main.indexOf('travel: (p) => {');
  const travelBody = travelIdx > 0 ? main.slice(travelIdx, travelIdx + 300) : '';
  assert(travelBody.includes('saveGame(true)'), 'portal travel must save before switching zones');
  assert(travelBody.indexOf('saveGame(true)') < travelBody.indexOf('loadZone(p.slug'), 'portal save must run BEFORE loadZone (otherwise the old zone state is lost)');
}

// --- 6) autosave không hồi sinh save sau chết/thắng/chơi mới ------------------
{
  const sgIdx = main.indexOf('function saveGame(');
  const sgBody = sgIdx > 0 ? main.slice(sgIdx, sgIdx + 400) : '';
  assert(sgBody.includes('state.dead'), 'saveGame must refuse to write when dead');
  assert(sgBody.includes('gameWon'), 'saveGame must refuse to write after winning');
  assert(sgBody.includes("gamePhase !== 'playing'"), 'saveGame must refuse to write outside playing');
}
assert(count(main, 'localStorage.removeItem(SAVE_KEY)') >= 3, 'death + win + new game must all delete the save (autosave must never resurrect it)');
{
  const goIdx = main.indexOf('function triggerGameOver(');
  const goBody = goIdx > 0 ? main.slice(goIdx, goIdx + 500) : '';
  assert(goBody.includes('localStorage.removeItem(SAVE_KEY)'), 'triggerGameOver must delete the save');
}
{
  const winIdx = main.indexOf('function triggerWin(');
  const winBody = winIdx > 0 ? main.slice(winIdx, winIdx + 500) : '';
  assert(winBody.includes('localStorage.removeItem(SAVE_KEY)'), 'triggerWin must delete the save');
}
{
  // Q9 (plan-optimize): cửa sổ cố định 7000 ký tự đã ở 91%
  // (removeItem ở +6342) — thêm ~660 ký tự vào startNewCharacterRun
  // trước dòng đó là vỡ. Dùng sliceBetween tới hàm kế tiếp
  // (toggleFlashlight) thay vì nới cửa sổ: nới chỉ hoãn vỡ
  // (loop12-A3 đã nới 6000 → 7000 vì reset quần áo chèn ~170 ký
  // tự trước removeItem), còn sliceBetween miễn nhiễm với độ dài
  // hàm. Guard marker kết thúc để slice không chạy lặng tới cuối
  // file nếu hàm kế tiếp bị đổi tên/xóa.
  const ngStart = main.indexOf('async function startNewCharacterRun(');
  assert(ngStart > 0 && main.indexOf('function toggleFlashlight', ngStart) > ngStart, 'startNewCharacterRun must be followed by toggleFlashlight (sliceBetween end marker must exist)');
  const ngBody = sliceBetween(main, 'async function startNewCharacterRun(', 'function toggleFlashlight');
  assert(ngBody.includes('localStorage.removeItem(SAVE_KEY)'), 'startNewCharacterRun must delete the old character save');
  assert(ngBody.includes('state.dead = false'), 'startNewCharacterRun must clear state.dead');
}

// --- 7) cờ zoneLoading: tick giữa loadZone không ghi save dở dang --------
assert(main.includes('let zoneLoading = false'), 'main3d must declare the zoneLoading guard flag');
assert(main.includes('zoneLoading = true;\n  loadingEl.style.display'), 'loadZone must raise zoneLoading at entry (before the map fetch)');
assert(main.includes("loadingEl.style.display = 'none';\n  zoneLoading = false;"), 'loadZone must lower zoneLoading at the end (after the loading overlay hides)');
{
  const sgIdx = main.indexOf('function saveGame(');
  const sgBody = sgIdx > 0 ? main.slice(sgIdx, sgIdx + 400) : '';
  assert(sgBody.includes('zoneLoading'), 'saveGame must refuse to write while zoneLoading (tick landing mid-loadZone would save the new zoneSlug with the old zone world state)');
}
assert(autotest.includes('zoneLoading = true;\n    this.h.addItem'), 'autotest autosave must prove a tick with zoneLoading raised does not change the save');

// --- 8) load lại đúng vị trí kể cả tọa độ 0 ----------------------------------
assert(!main.includes('player.x = Number(restore.x) || player.x'), 'restore must NOT use Number(x) || player.x — saved x=0 is a valid position near the map centre, not a missing value');
assert(main.includes('if (Number.isFinite(rx)) player.x = rx'), 'restore must accept finite 0 for player.x (Number.isFinite check)');
assert(main.includes('if (Number.isFinite(rz)) player.z = rz'), 'restore must accept finite 0 for player.z (Number.isFinite check)');

// --- 8) autotest autosave -------------------------------------------------------
assert(autotest.includes("'autosave'"), 'AUTOTEST_NAMES in autotest3d.ts must include autosave');
assert(autotest.includes('async autotestAutosave('), 'autotest3d.ts must define autotestAutosave (S11)');
assert(autotest.includes('autosave: () => this.autotestAutosave()'), 'tests record must register autosave (S11)');
assert(autotest.includes('autosaveTick()'), 'autosave test must drive the real interval callback');
assert(autotest.includes('autosaveOnTabHidden()'), 'autosave test must drive the real tab-hidden handler');
assert(autotest.includes("triggerGameOver('test autosave')"), 'autosave test must prove a dead character autosave does not recreate the save');
assert(autotest.includes('hudSave.textContent.includes'), 'autosave test must assert the HUD indicator updated');
assert(autotest.includes("loadZone((sv.state as { zoneSlug: string }).zoneSlug, sv, false)"), 'autosave test must round-trip save -> load through the real Continue path (loadZone with the save object)');
assert(checkAll.includes('check_autosave3d.mjs'), 'check_all.mjs must register check_autosave3d.mjs');

console.log(`\nautosave3d: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
