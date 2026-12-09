// UI đợt 2 — map [M] lấy tâm người chơi (chuẩn Project Zomboid):
// mở map là người chơi ở giữa khung, không còn tâm hồ quận (người
// chơi có thể đứng xa hồ tới cả km, dấu NPC/thương nhân/thùng quanh
// mình lúc mới mở đều ngoài khung). Pan/zoom tay vẫn như cũ; đóng
// rồi mở lại thì về lại người chơi (không giữ tâm đã pan); đổi quận
// rồi mở map thì tâm là người chơi ở quận mới (lúc nào cũng đọc
// player.x/z, không phụ thuộc quận). Không đổi logic loadZone/save.
// Static wiring asserts trên src/renderer3d/main3d.ts / autotest3d.ts
// (main3d chạm document/THREE/WebGL ở top level nên wiring DOM assert
// tĩnh; autotest `mapcenter` chạy hành vi thật trong browser).
// Fail-on-old: FAILS on master c200b81 (toggleMapOverview lấy tâm lakeCenter).
// Run: node scripts/check_mapcenter3d.mjs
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
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 1. toggleMapOverview lấy tâm người chơi, không còn hồ quận ------
const toggle = sliceBetween(main3d, 'function toggleMapOverview', 'function saveGame');
check('toggle: mở map lấy tâm người chơi (targetX/Z = player.x/z)',
  toggle.includes('cam.targetX = player.x;') && toggle.includes('cam.targetZ = player.z;'), '');
check('toggle: mở map không còn trỏ về hồ quận (lakeCenter)',
  !toggle.includes('lakeCenter'), '');
check('toggle: mở map vẫn zoom overview (dist 390, phi 0.64)',
  toggle.includes('cam.dist = 390;') && toggle.includes('cam.phi = 0.64;'), '');
check('toggle: đóng map về lại người chơi + zoom gần (dist 42)',
  toggle.includes('cam.dist = 42;'), '');
check('toggle: mở map không cần cityResult (tâm đọc thẳng player)',
  !toggle.includes('cityResult.') && !toggle.includes('&& cityResult'), '');

// --- 2. Pan/zoom tay vẫn hoạt động -------------------------------------
check('pan: kéo chuột ở map mode lia tâm camera',
  main3d.includes("dragBtn === 0 && camMode === 'map'") && main3d.includes('cam.targetX += (-dx * cosT - dy * sinT) * s;'), '');
check('zoom: wheel đổi cam.dist, kẹp 20–540',
  // UI đợt 4 — wheel nhân thêm tốc độ zoom trong Cài đặt (mặc định
  // 100% nên công thức cũ không đổi); kẹp 20–540 giữ nguyên.
  main3d.includes('cam.dist * (1 + e.deltaY * 0.001 * (settings.zoomSpeed / 100))') && main3d.includes('Math.max(20, Math.min(540, cam.dist'), '');
check('dots: chấm zombie/thùng/marker chiếu qua camera nên theo tâm mới',
  main3d.includes('projectZombieDots(zombies, MAX_ZOMBIES, camera, w, h)'), '');

// --- 3. Autotest mapcenter (thứ 40) ------------------------------------
check('autotest: có test mapcenter (NAMES + dispatch + method)',
  autoSrc.includes("'mapcenter'") && autoSrc.includes('mapcenter: () => this.autotestMapcenter()')
  && autoSrc.includes('async autotestMapcenter()'), '');
check('autotest: host lộ camMode cho test (getter)',
  main3d.includes('get camMode() { return camMode; }') && autoSrc.includes("camMode: 'follow' | 'map';"), '');
check('wiring: check_autotest3d pin 48 test (mapcenter là test thứ 40)',
  checkAutotest.includes('length === 48') && checkAutotest.includes("'mapcenter'"), '');

console.log(`\nmapcenter3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
