// Đợt 6 — map marks check (node, no browser): đánh dấu bản đồ [M] —
// waypoint/marker do người chơi đặt tại vị trí bất kỳ (tối đa 8,
// mọi quận cộng lại), 4 loại (🏠 Nhà xanh lá / 📦 Loot vàng / ⚠️ Nguy
// hiểm đỏ / 🤝 Gặp mặt xanh dương), tên ngắn (mặc định theo tên đường
// gần nhất, không có thì tên quận), chấm hiện trên map [M] + tên khi
// zoom gần (cam.dist ≤ 200), la bàn mini ở HUD chỉ hướng + khoảng
// cách tới marker đích đang chọn (bấm để đổi đích, xoay vòng theo
// khoảng cách tăng dần), xóa/đổi tên được, lưu qua save (field
// optional mới, không bump save v5; save cũ thiếu field bắt đầu từ
// 0). Marker KHÔNG kéo zombie, KHÔNG teleport, KHÔNG đổi logic game
// nào khác — chỉ là dấu hiển thị + la bàn. Không có đối chiếu vanilla
// Zomboid (B42 chỉ có map annotations vẽ tay).
// Runtime test of the pure module src/renderer3d/mapmark3d.ts
// (bundled with esbuild, same pattern as check_chicken3d.mjs) +
// static wiring asserts on src/renderer3d/main3d.ts / index.html /
// autotest3d.ts / save3d.ts (main3d touches document/THREE/WebGL at
// top level, so the DOM wiring itself is asserted statically; the
// in-game autotest `mapmark` covers the real behaviour).
//
// What it pins:
// - 4 kinds, 4 distinct colours (green #2ecc71 = NPC dot colour,
//   yellow #f7d117 = supply-crate dot colour — same hues as the
//   things they mean, but the marker dot is a bigger 18px circle
//   with an emoji, so it never reads as a zombie (red circle) /
//   NPC (green diamond) / trader (orange square) / crate (yellow
//   circle) dot);
// - max 8 markers total (all zones); 9th add returns {ok:false};
// - name ≤ 24 chars (trim + truncate); empty rename keeps the old
//   name; default name = nearest street, zone name when the street
//   fallback is 'Phố nội đô Hà Nội';
// - compass: 0° = North (−z), 90° = East (+x); 8 arrows ↑↗→↘↓↙←↖
//   + labels B/ĐB/Đ/ĐN/N/TN/T/TB; distance rounded to whole metres;
//   same point → bearing 0, dist 0;
// - cycleTarget: nearest first, wraps around, null when the zone
//   has no markers; compassTarget: chosen target wins while it is
//   still in the zone, otherwise nearest in the zone, null when none;
// - save: merge validates (bad rows dropped), dedupes by id, unknown
//   kind → 'home', caps at 8, old saves (no field) → []; fragment
//   id 'mapmarks', key 'mapMarks', phase 'main', registered AFTER
//   carParts (last) in registerAllSaveFragments;
// - map [M] only renders the current zone's markers; dots + labels
//   are pooled (8), labels show only when cam.dist ≤ 200.
// Fail-on-old: FAILS on master f91fbed (no mapmark3d.ts at all).
// Run: node scripts/check_mapmark3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// --- bundle the pure module (fail-on-old: missing on master f91fbed) ---
const out = join(tmpdir(), 'check-mapmark3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-mapmark3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: mapmark3d module missing/unbundlable (old code has no map marks): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);

// --- 1) kinds ---------------------------------------------------------------
check('4 marker kinds', M.MAPMARK_KIND_ORDER.length === 4 && ['home', 'loot', 'danger', 'meet'].every((k) => M.MAPMARK_KIND_ORDER.includes(k)), JSON.stringify(M.MAPMARK_KIND_ORDER));
check('kind colours distinct', new Set(Object.values(M.MAPMARK_KINDS).map((k) => k.color)).size === 4, JSON.stringify(M.MAPMARK_KINDS));
check('home is green #2ecc71 (same as NPC dot — a home base, like an NPC ally)', M.MAPMARK_KINDS.home.color === '#2ecc71', M.MAPMARK_KINDS.home.color);
check('loot is yellow #f7d117 (same as supply-crate dot)', M.MAPMARK_KINDS.loot.color === '#f7d117', M.MAPMARK_KINDS.loot.color);
check('danger is red #e74c3c, meet is blue #3498db', M.MAPMARK_KINDS.danger.color === '#e74c3c' && M.MAPMARK_KINDS.meet.color === '#3498db', `${M.MAPMARK_KINDS.danger.color}/${M.MAPMARK_KINDS.meet.color}`);
check('no kind uses zombie red #ff2222', !Object.values(M.MAPMARK_KINDS).some((k) => k.color === '#ff2222'), JSON.stringify(M.MAPMARK_KINDS));
check('each kind has icon + label', Object.values(M.MAPMARK_KINDS).every((k) => typeof k.icon === 'string' && k.icon.length > 0 && typeof k.label === 'string' && k.label.length > 0), JSON.stringify(M.MAPMARK_KINDS));
check('maxMarks is 8', M.MAPMARK3D.maxMarks === 8, String(M.MAPMARK3D.maxMarks));
check('nameMaxLen is 24', M.MAPMARK3D.nameMaxLen === 24, String(M.MAPMARK3D.nameMaxLen));
check('labelZoomDist is 200', M.MAPMARK3D.labelZoomDist === 200, String(M.MAPMARK3D.labelZoomDist));

// --- 2) add / rename / setKind / delete ------------------------------------
const marks = [];
const r1 = M.addMapMark3D(marks, M.newMapMark3D(1, 10, 20, 'hoang_cau', 'Nhà A', 'home'));
check('add first marker ok', r1.ok === true && marks.length === 1, JSON.stringify(r1));
check('newMapMark3D keeps fields', marks[0].id === 1 && marks[0].x === 10 && marks[0].z === 20 && marks[0].zone === 'hoang_cau' && marks[0].name === 'Nhà A' && marks[0].kind === 'home', JSON.stringify(marks[0]));
const dup = M.addMapMark3D(marks, M.newMapMark3D(1, 30, 40, 'hoang_cau', 'Trùng id', 'loot'));
check('duplicate id rejected', dup.ok === false && marks.length === 1, JSON.stringify(dup));
M.renameMapMark3D(marks, 1, '  Nhà mới  ');
check('rename trims', marks[0].name === 'Nhà mới', marks[0].name);
M.renameMapMark3D(marks, 1, '   ');
check('empty rename keeps old name', marks[0].name === 'Nhà mới', marks[0].name);
M.renameMapMark3D(marks, 1, 'x'.repeat(40));
check('long name truncated to 24', marks[0].name.length === 24, `${marks[0].name.length}`);
M.setMarkKind3D(marks, 1, 'danger');
check('setKind danger', marks[0].kind === 'danger', marks[0].kind);
check('delete removes', M.deleteMapMark3D(marks, 1) === true && marks.length === 0, String(marks.length));
check('delete missing id is false', M.deleteMapMark3D(marks, 99) === false, 'true');
check('rename missing id is false', M.renameMapMark3D(marks, 99, 'x') === false, 'true');
check('setKind missing id is false', M.setMarkKind3D(marks, 99, 'home') === false, 'true');

// --- 3) cap 8 ----------------------------------------------------------------
const full = [];
for (let i = 1; i <= 8; i++) M.addMapMark3D(full, M.newMapMark3D(i, i * 10, 0, 'hoang_cau', `M${i}`, 'home'));
const r9 = M.addMapMark3D(full, M.newMapMark3D(9, 90, 0, 'hoang_cau', 'M9', 'home'));
check('8 markers added', full.length === 8, String(full.length));
check('9th marker rejected', r9.ok === false && typeof r9.reason === 'string' && full.length === 8, JSON.stringify(r9));

// --- 4) default name + sanitize ---------------------------------------------
check('sanitize trims + truncates', M.sanitizeMarkName3D('  ' + 'y'.repeat(30) + '  ', 'Mặc định') === 'y'.repeat(24), M.sanitizeMarkName3D('  ' + 'y'.repeat(30) + '  ', 'Mặc định'));
check('sanitize empty falls back to default', M.sanitizeMarkName3D('', 'Phố Hàng Đào') === 'Phố Hàng Đào', M.sanitizeMarkName3D('', 'Phố Hàng Đào'));
check('default name is the street when known', M.defaultMarkName3D('Phố Hàng Đào', 'Phố Cổ') === 'Phố Hàng Đào', M.defaultMarkName3D('Phố Hàng Đào', 'Phố Cổ'));
check('default name falls back to zone when street is the fallback', M.defaultMarkName3D('Phố nội đô Hà Nội', 'Hồ Hoàng Cầu') === 'Hồ Hoàng Cầu', M.defaultMarkName3D('Phố nội đô Hà Nội', 'Hồ Hoàng Cầu'));
check('unnamedStreet is the nearestStreetName fallback', M.MAPMARK3D.unnamedStreet === 'Phố nội đô Hà Nội', M.MAPMARK3D.unnamedStreet);

// --- 5) zone scoping + nearest ----------------------------------------------
const mixed = [
  M.newMapMark3D(1, 0, 0, 'hoang_cau', 'A', 'home'),
  M.newMapMark3D(2, 100, 0, 'pho_co', 'B', 'loot'),
  M.newMapMark3D(3, 30, 0, 'hoang_cau', 'C', 'danger'),
];
check('marksInZone filters by zone', M.marksInZone3D(mixed, 'hoang_cau').length === 2 && M.marksInZone3D(mixed, 'pho_co').length === 1, JSON.stringify(M.marksInZone3D(mixed, 'hoang_cau').map((m) => m.id)));
check('nearestMark picks closest in zone', M.nearestMark3D(mixed, 'hoang_cau', 25, 0)?.mark.id === 3 && M.nearestMark3D(mixed, 'hoang_cau', 25, 0)?.dist === 5, JSON.stringify(M.nearestMark3D(mixed, 'hoang_cau', 25, 0)));
check('nearestMark null when zone empty', M.nearestMark3D(mixed, 'ga_ha_noi', 0, 0) === null, 'not null');

// --- 6) compass ---------------------------------------------------------------
check('compass north: 0m east, −100m z → arrow ↑, dir B, 100m', (() => { const c = M.compassFor3D(0, 0, 0, -100); return c.arrow === '↑' && c.dir === 'B' && c.dist === 100 && approx(c.bearingDeg, 0); })(), JSON.stringify(M.compassFor3D(0, 0, 0, -100)));
check('compass east: +100m x → arrow →, dir Đ, 100m', (() => { const c = M.compassFor3D(0, 0, 100, 0); return c.arrow === '→' && c.dir === 'Đ' && c.dist === 100 && approx(c.bearingDeg, 90); })(), JSON.stringify(M.compassFor3D(0, 0, 100, 0)));
check('compass south: +100m z → arrow ↓, dir N, 100m', (() => { const c = M.compassFor3D(0, 0, 0, 100); return c.arrow === '↓' && c.dir === 'N' && approx(c.bearingDeg, 180); })(), JSON.stringify(M.compassFor3D(0, 0, 0, 100)));
check('compass west: −100m x → arrow ←, dir T, 100m', (() => { const c = M.compassFor3D(0, 0, -100, 0); return c.arrow === '←' && c.dir === 'T' && approx(c.bearingDeg, 270); })(), JSON.stringify(M.compassFor3D(0, 0, -100, 0)));
check('compass NE diagonal: +100/+100 → arrow ↗, dir ĐB', (() => { const c = M.compassFor3D(0, 0, 100, -100); return c.arrow === '↗' && c.dir === 'ĐB' && c.dist === 141; })(), JSON.stringify(M.compassFor3D(0, 0, 100, -100)));
check('compass dist rounds to whole metres', M.compassFor3D(0, 0, 30, 0).dist === 30 && M.compassFor3D(0, 0, 3.6, 0).dist === 4, JSON.stringify(M.compassFor3D(0, 0, 3.6, 0)));
check('compass same point → bearing 0, dist 0', (() => { const c = M.compassFor3D(5, 5, 5, 5); return c.bearingDeg === 0 && c.dist === 0; })(), JSON.stringify(M.compassFor3D(5, 5, 5, 5)));
check('compassArrow covers all 8 directions', [0, 45, 90, 135, 180, 225, 270, 315].map((b) => M.compassArrow3D(b)).join('') === '↑↗→↘↓↙←↖', [0, 45, 90, 135, 180, 225, 270, 315].map((b) => M.compassArrow3D(b)).join(''));
check('compassDirLabel covers all 8 labels', [0, 45, 90, 135, 180, 225, 270, 315].map((b) => M.compassDirLabel3D(b)).join(',') === 'B,ĐB,Đ,ĐN,N,TN,T,TB', [0, 45, 90, 135, 180, 225, 270, 315].map((b) => M.compassDirLabel3D(b)).join(','));

// --- 7) cycleTarget / compassTarget ------------------------------------------
const cyc = [
  M.newMapMark3D(1, 100, 0, 'hoang_cau', 'Xa', 'home'),
  M.newMapMark3D(2, 10, 0, 'hoang_cau', 'Gần', 'loot'),
  M.newMapMark3D(3, 50, 0, 'hoang_cau', 'Giữa', 'danger'),
];
check('cycleTarget from null → nearest', M.cycleTarget3D(cyc, 'hoang_cau', null, 0, 0) === 2, String(M.cycleTarget3D(cyc, 'hoang_cau', null, 0, 0)));
check('cycleTarget nearest → next farther', M.cycleTarget3D(cyc, 'hoang_cau', 2, 0, 0) === 3, String(M.cycleTarget3D(cyc, 'hoang_cau', 2, 0, 0)));
check('cycleTarget farthest wraps to nearest', M.cycleTarget3D(cyc, 'hoang_cau', 1, 0, 0) === 2, String(M.cycleTarget3D(cyc, 'hoang_cau', 1, 0, 0)));
check('cycleTarget null when zone empty', M.cycleTarget3D(cyc, 'ga_ha_noi', null, 0, 0) === null, 'not null');
check('cycleTarget unknown current id → nearest', M.cycleTarget3D(cyc, 'hoang_cau', 999, 0, 0) === 2, String(M.cycleTarget3D(cyc, 'hoang_cau', 999, 0, 0)));
check('compassTarget keeps chosen target in zone', M.compassTarget3D(cyc, 'hoang_cau', 1, 0, 0)?.id === 1, String(M.compassTarget3D(cyc, 'hoang_cau', 1, 0, 0)?.id));
check('compassTarget falls back to nearest when chosen is in another zone', M.compassTarget3D([...cyc, M.newMapMark3D(4, 5, 0, 'pho_co', 'Khác quận', 'home')], 'hoang_cau', 4, 0, 0)?.id === 2, String(M.compassTarget3D([...cyc, M.newMapMark3D(4, 5, 0, 'pho_co', 'Khác quận', 'home')], 'hoang_cau', 4, 0, 0)?.id));
check('compassTarget null when zone empty', M.compassTarget3D(cyc, 'ga_ha_noi', null, 0, 0) === null, 'not null');

// --- 8) save merge ------------------------------------------------------------
check('merge old save (no field) → []', JSON.stringify(M.mergeMapMarkSave(undefined, 'hoang_cau')) === '[]', JSON.stringify(M.mergeMapMarkSave(undefined, 'hoang_cau')));
check('merge null → []', JSON.stringify(M.mergeMapMarkSave(null, 'hoang_cau')) === '[]', JSON.stringify(M.mergeMapMarkSave(null, 'hoang_cau')));
check('merge non-array → []', JSON.stringify(M.mergeMapMarkSave('x', 'hoang_cau')) === '[]', JSON.stringify(M.mergeMapMarkSave('x', 'hoang_cau')));
const merged = M.mergeMapMarkSave([
  { id: 1, name: 'A', kind: 'home', x: 1, z: 2, zone: 'hoang_cau' },
  { id: 1, name: 'A trùng', kind: 'loot', x: 9, z: 9, zone: 'hoang_cau' },
  { id: 2, name: 'B', kind: 'kiểu lạ', x: 3, z: 4, zone: 'pho_co' },
  { id: 3, name: '   ', kind: 'danger', x: 5, z: 6, zone: 'ga_ha_noi' },
  { id: 'x', name: 'C', kind: 'home', x: 7, z: 8, zone: 'bach_mai' },
  { id: 4, name: 'D', kind: 'home', x: 'không phải số', z: 8, zone: 'bach_mai' },
  { id: 5, name: 'E', kind: 'meet', x: 1.234, z: 2.345 },
], 'hoang_cau');
check('merge dedupes by id (first wins)', merged.length === 4 && merged[0].name === 'A' && merged[0].x === 1, JSON.stringify(merged));
check('merge unknown kind → home', merged.find((m) => m.id === 2)?.kind === 'home', JSON.stringify(merged));
check('merge empty name → fallback 📍 Marker', merged.find((m) => m.id === 3)?.name === '📍 Marker', JSON.stringify(merged));
check('merge missing zone → fallbackZone', merged.find((m) => m.id === 5)?.zone === 'hoang_cau', JSON.stringify(merged));
check('merge rounds coords to 2 decimals', merged.find((m) => m.id === 5)?.x === 1.23 && merged.find((m) => m.id === 5)?.z === 2.35, JSON.stringify(merged));
check('merge keeps valid meet kind', merged.find((m) => m.id === 5)?.kind === 'meet', JSON.stringify(merged));
const mergedCap = M.mergeMapMarkSave(Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `M${i + 1}`, kind: 'home', x: i, z: 0, zone: 'hoang_cau' })), 'hoang_cau');
check('merge caps at 8', mergedCap.length === 8, String(mergedCap.length));

// --- 9) save registry round-trip -------------------------------------------
{
  const hostMarks = [M.newMapMark3D(1, 10, 20, 'hoang_cau', 'Nhà A', 'home')];
  let nextId = 2;
  const host = {
    mapMarks: () => hostMarks,
    setMapMarks: (v) => { hostMarks.length = 0; hostMarks.push(...v); },
    setNextMarkId: (v) => { nextId = v; },
  };
  M.registerMapMarkSave();
  check('fragment registered as mapmarks', M.saveFragmentIds().includes('mapmarks'), JSON.stringify(M.saveFragmentIds()));
  check('fragment key is mapMarks', M.saveFragmentKeys().includes('mapMarks'), JSON.stringify(M.saveFragmentKeys()));
  const payload = M.assembleSave({ mapMarks: host });
  check('assembleSave carries mapMarks', Array.isArray(payload.mapMarks) && payload.mapMarks.length === 1 && payload.mapMarks[0].name === 'Nhà A', JSON.stringify(payload.mapMarks));
  const fresh = [];
  let freshNextId = 1;
  const freshCtx = { mapMarks: { mapMarks: () => fresh, setMapMarks: (v) => { fresh.length = 0; fresh.push(...v); }, setNextMarkId: (v) => { freshNextId = v; } } };
  M.restoreSave({ mapMarks: [{ id: 5, name: 'Khôi phục', kind: 'meet', x: 7, z: 8, zone: 'pho_co' }] }, freshCtx, 'main');
  check('restoreSave restores markers', fresh.length === 1 && fresh[0].name === 'Khôi phục' && fresh[0].kind === 'meet', JSON.stringify(fresh));
  check('restoreSave sets nextMarkId to max id + 1', freshNextId === 6, String(freshNextId));
  M.restoreSave({}, freshCtx, 'main');
  check('restoreSave with old save (no field) clears to []', fresh.length === 0, JSON.stringify(fresh));
  check('restoreSave with old save resets nextMarkId to 1', freshNextId === 1, String(freshNextId));
}

// --- 10) static wiring ---------------------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const html = readFileSync('index.html', 'utf8');
const autotest = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const save3d = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
check('main3d imports mapmark3d', main3d.includes("from './mapmark3d'"), 'no import');
check('main3d has mapMarks state + nextMarkId + targetMarkId', main3d.includes('let mapMarks: MapMark3D[] = []') && main3d.includes('let nextMarkId = 1') && main3d.includes('let targetMarkId: number | null = null'), 'state missing');
check('main3d registers mapmarks save fragment last (after carParts)', main3d.indexOf('registerMapMarkSave();') > main3d.indexOf('registerCarPartsSave();'), 'order wrong');
check('main3d modal consts + ALL_MODALS', main3d.includes("const modalMark = document.getElementById('modal-mark')!") && main3d.includes("const modalMarkList = document.getElementById('modal-marklist')!") && main3d.includes('modalMark,') && main3d.includes('modalMarkList,'), 'modal consts missing');
check('main3d opens modal on map click (≤6px, map mode, no modal)', main3d.includes('openMarkModalAt') && main3d.includes('mapDownX') && main3d.includes("camMode === 'map'"), 'click handler missing');
check('main3d click does not attack in map mode', main3d.includes("camMode === 'follow'"), 'attack guard missing');
check('main3d dot pool is 8 (maxMarks)', main3d.includes('MAX_MARK_DOTS = MAPMARK3D.maxMarks'), 'dot pool missing');
check('main3d compass refreshes in syncHud', main3d.includes('refreshCompass();'), 'no compass refresh');
check('main3d compass click cycles target', main3d.includes('cycleMarkTarget()'), 'no cycle handler');
check('main3d cycles from the EFFECTIVE compass target (not raw null)', main3d.includes('compassTarget3D(mapMarks, state.zoneSlug, targetMarkId, player.x, player.z)') && main3d.includes('cycleTarget3D(mapMarks, state.zoneSlug, cur?.id ?? null, player.x, player.z)'), 'first tap would re-select the nearest marker');
check('main3d list button opens mark list', main3d.includes("getElementById('btn-marks')"), 'no btn-marks handler');
check('cap branch opens the list unconditionally (not toggleModal)', main3d.includes("modalMarkList.style.display = 'flex'"), 'cap branch would close an already-open list');
check('main3d clears marks on new character', main3d.includes('mapMarks = [];') && main3d.includes('nextMarkId = 1;'), 'no fresh-char reset');
check('main3d host exposes mapmark hooks for autotest', main3d.includes('openMarkModalAt,') && main3d.includes('cycleMarkTarget,') && main3d.includes('refreshCompass,') && main3d.includes('markDotsShown,'), 'host missing');
check('save3d SaveCtx has mapMarks host', save3d.includes('mapMarks?: MapMarkSaveHost'), 'SaveCtx missing');
check('html has mark modals', html.includes('id="modal-mark"') && html.includes('id="modal-marklist"') && html.includes('id="mark-name"') && html.includes('id="btn-mark-save"') && html.includes('id="btn-mark-del"') && html.includes('id="marklist-body"'), 'modals missing');
check('html has 4 kind buttons', ['home', 'loot', 'danger', 'meet'].every((k) => html.includes(`data-kind="${k}"`)), 'kind buttons missing');
check('html has compass line + marks button + mark dots', html.includes('id="hud-compass"') && html.includes('id="btn-marks"') && html.includes('id="mark-dots"'), 'HUD/dots missing');
check('html mark name input capped at 24', html.includes('id="mark-name" maxlength="24"'), 'maxlength missing');
check('autotest has mapmark test', autotest.includes("'mapmark'") && autotest.includes('autotestMapmark()'), 'no autotest');
check('check_all registers check_mapmark3d', checkAll.includes('check_mapmark3d.mjs'), 'not registered');

console.log(`check_mapmark3d: ${total} checks, ${fail} failures`);
if (fail > 0) {
  console.log('check_mapmark3d FAILED');
  process.exit(1);
}
console.log('check_mapmark3d PASSED');
