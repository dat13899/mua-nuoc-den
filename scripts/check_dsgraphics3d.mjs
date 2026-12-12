// check_dsgraphics3d.mjs — đợt 30 việc 1/4: gộp hệ đồ họa lai 2D kiểu
// Don't Starve (cây billboard + tường/decal + nội thất sprite) vào
// master sau cờ; đợt 35 đổi thành mặc định BẬT (?dstree=0/?dshouse=0
// mới tắt, về look 3D cũ).
// - Mặc định bật: 5 mẫu cây billboard trụ (lá rộng 40% / phượng 20% /
//   cau 15% / thông 15% / đa 10%), sway ±0,05 rad, bóng blob, chìm gốc
//   tắt mặc định (?sink=1 mới bật chìm −0,25m).
// - Mặc định bật: texture vữa vàng nổi khối seamless lát mặt hộp nhà thật
//   (h ≤ 15m) + decal phẳng cửa sổ/cửa/lan can/biển đặt đúng vị trí thật
//   + nội thất 11/11 kind thành sprite billboard trụ (TV/bàn/bếp/
//   kệ đợt 38 + giường/tủ lạnh/tủ chén/tủ áo/quầy/bàn làm việc/bồn
//   rửa đợt 40, art đã duyệt).
//   Đợt 31: 3 tile tường xen kẽ theo hash nhà (đỡ lộ lặp) + cửa sổ
//   v2 tương phản cao (chớp teal đậm + khung sáng, đọc được ở 10–15m).
// - PLACEHOLDER: toàn bộ texture là ảnh AI làm mẫu test tạm — art cuối
//   vẽ lại bằng tay/Aseprite sau (ghi ở đầu dstree3d.ts / dshouse3d.ts
//   và README); check này chỉ pin wiring + kích thước, không pin art.
// Pure-logic self-check (node, no browser): cờ mặc định BẬT ở trình
// duyệt (bundle node không có window nên vẫn false), hàm tạo tồn tại,
// kích thước decal/sprite theo đồ thật, decal đặt đúng vị trí thật.
// Run: node scripts/check_dsgraphics3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master 75d38754
// (không có dstree3d.ts / dshouse3d.ts, không có cờ ?dstree/?dshouse).
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const approx = (a, b) => Math.abs(a - b) < 1e-9;

const out = join(tmpdir(), 'check-dsgraphics3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dsgraphics3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (dstree3d/dshouse3d missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const {
  DSTREE_ENABLED, DSTREE_SINK_ENABLED, DSTREE_TREE_HEIGHT,
  DSHOUSE_ENABLED, DSHOUSE_MAX_H, DSHOUSE_DECAL_OFF, DSHOUSE_DOOR_DECAL_OFF,
  DS_DECAL_DEFS, DS_FURN_SPRITES,
  DS_WALL_TILE_FILES, dsWallTileVariant,
  dsWinDecalSize, dsDoorDecalSize, dsRailingDecalSize, dsSignDecalSize,
  dsSignTextRect,
  dsFurnSpriteSize,
} = m;

const dstreeSrc = readFileSync('src/renderer3d/dstree3d.ts', 'utf8');
const dshouseSrc = readFileSync('src/renderer3d/dshouse3d.ts', 'utf8');
const nightSrc = readFileSync('src/renderer3d/dsnight3d.ts', 'utf8');
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const interiorSrc = readFileSync('src/renderer3d/interior3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const expectedSrc = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Cờ tồn tại và MẶC ĐỊNH BẬT (đợt 35) ----------
// Trong node (không có window) cả 3 cờ đều false; ở trình duyệt cây +
// nhà 2D BẬT mặc định, chỉ tắt khi URL có ?dstree=0 / ?dshouse=0
// (opt-out, về look 3D cũ). ?sink=1 giữ nguyên opt-in (chìm gốc tắt
// mặc định theo quyết cũ của user).
assert(DSTREE_ENABLED === false, 'DSTREE_ENABLED must be false in node (no window; browser default is ON unless ?dstree=0)');
assert(DSHOUSE_ENABLED === false, 'DSHOUSE_ENABLED must be false in node (no window; browser default is ON unless ?dshouse=0)');
assert(DSTREE_SINK_ENABLED === false, 'DSTREE_SINK_ENABLED must be false in node (default no sink, no ?sink=1)');
assert(dstreeSrc.includes("get('dstree') !== '0'"), "dstree flag must read exactly get('dstree') !== '0' (default ON, opt-out with ?dstree=0)");
assert(dshouseSrc.includes("get('dshouse') !== '0'"), "dshouse flag must read exactly get('dshouse') !== '0' (default ON, opt-out with ?dshouse=0)");
assert(dstreeSrc.includes("get('sink') === '1'"), "sink flag must read exactly get('sink') === '1' (opt-in, unchanged)");
// Placeholder phải ghi rõ ở đầu file + README (art AI chỉ là mẫu test).
assert(dstreeSrc.startsWith('// PLACEHOLDER'), 'dstree3d.ts must start with the PLACEHOLDER note (AI art is a temp sample)');
assert(dshouseSrc.startsWith('// PLACEHOLDER'), 'dshouse3d.ts must start with the PLACEHOLDER note (AI art is a temp sample)');
assert(readFileSync('README.md', 'utf8').includes('PLACEHOLDER'), 'README must record the AI-art placeholder note');

// ---------- 2) Hàm tạo billboard / tường / decal tồn tại ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(dstreeSrc.includes('export function createDstreeBillboards'), 'createDstreeBillboards must exist in dstree3d.ts');
assert(dshouseSrc.includes('export function loadDshouseWallTexture'), 'loadDshouseWallTexture must exist in dshouse3d.ts');
assert(dshouseSrc.includes('export function createDshouseDecals'), 'createDshouseDecals must exist in dshouse3d.ts');
assert(dshouseSrc.includes('export function createDsFurnSprite'), 'createDsFurnSprite must exist in dshouse3d.ts');
assert(DSTREE_TREE_HEIGHT === 5.4, 'DSTREE_TREE_HEIGHT must be 5.4 (matches the 3D tree height it replaces)');
assert(DSHOUSE_MAX_H === 15, 'DSHOUSE_MAX_H must be 15 (only houses h <= 15m use the 2D wall)');
assert(DSHOUSE_DECAL_OFF === 0.05, 'DSHOUSE_DECAL_OFF must be 0.05 (outside the 3D window glass at 0.045m)');
assert(DSHOUSE_DOOR_DECAL_OFF === 0.16, 'DSHOUSE_DOOR_DECAL_OFF must be 0.16 (covers the closed door panel at 0.15m)');
// Billboard trụ xoay quanh Y (onBeforeCompile thay project_vertex) +
// bóng blob dưới gốc + alphaTest (không transparent, tránh lỗi sort).
assert(dstreeSrc.includes('onBeforeCompile'), 'billboard must use onBeforeCompile for the Y-axis billboard vertex shader');
assert(dstreeSrc.includes('alphaTest: 0.5'), 'billboard material must use alphaTest 0.5 (no transparent sorting issues)');
assert(dstreeSrc.includes("group.name = 'dstree-billboards'"), "billboard group must be named 'dstree-billboards' (autotest hook)");
// Đợt 32 treemap — nằm phẳng khi camera dốc (map mode kéo phi thấp):
// shader phải tính sinElev từ hướng đầy đủ tới camera và blend trục
// dọc quad từ Y sang -fwdV khi sinElev 0.85→0.95 (góc chơi thường
// phi 0.66 / sinElev ~0,79 và map mặc định phi 0.64 / ~0,80 không đổi).
assert(dstreeSrc.includes('float sinElev') && dstreeSrc.includes('smoothstep(0.85, 0.95, sinElev)'), 'billboard shader must flatten toward the ground when the camera looks steeply down (smoothstep(0.85, 0.95, sinElev))');
assert(dstreeSrc.includes('vec3 vertV = mix(vec3(0.0, 1.0, 0.0), -fwdV, flatF)'), 'billboard vertical axis must blend from Y to -fwdV so the flat quad faces up (FrontSide visible from above)');
assert(dstreeSrc.includes('mix(iscale.y, iscale.x, flatF)'), 'flat billboard length must shrink from sprite height to canopy width (round top-down blob, no long streak for narrow variants)');
// Đợt 34 treemapnear — cổng flatF theo khoảng cách: cây gần (dist 20m,
// phi 0,24–0,4) nằm bẹp đọc như cây đổ (mắt xác nhận, xem
// pilot-previews/treemapnear34) nên chỉ phẳng khi cây cách camera đủ
// xa (40→50m, đang xem map/overview); zoom gần giữ billboard đứng.
// Ngưỡng 40–50 vì ở dist 20m cây rìa khung đã cách camera 30–40m
// (cổng 25–35m vẫn để cây rìa nằm bẹp — đã thử).
assert(dstreeSrc.includes('flatF *= smoothstep(40.0, 50.0, length(toCamFull))'), 'billboard flatF must be distance-gated (smoothstep(40, 50, |toCamFull|)) so near trees stay standing instead of flattening into a fallen-tree look');
assert(dshouseSrc.includes('userData.dsSprite = true'), 'furniture sprite must be marked userData.dsSprite (autotest hook)');

// ---------- 3) Wiring: cityMesh / interior3d chỉ dùng DS khi cờ bật ----------
assert(citySrc.includes("from './dstree3d'") && citySrc.includes('DSTREE_ENABLED'), 'cityMesh must import DSTREE_ENABLED from dstree3d');
assert(citySrc.includes("from './dshouse3d'") && citySrc.includes('DSHOUSE_ENABLED'), 'cityMesh must import DSHOUSE_ENABLED from dshouse3d');
assert(citySrc.includes('createDstreeBillboards(treeSpots)'), 'cityMesh must build billboards from the real tree spots when ?dstree=1');
assert(citySrc.includes('createDshouseDecals(decalSpots, decalIndex)'), 'cityMesh must build decals from the real decal spots when ?dshouse=1');
assert(citySrc.includes('loadDshouseWallTexture(v)'), 'cityMesh must load one 2D wall texture per tile variant for the wall meshes');
assert(citySrc.includes('dsWallTileVariant(bIdx)'), 'cityMesh must pick the wall tile variant from the building index hash (dsWallTileVariant)');
assert(citySrc.includes('wallBuilders[wallVariant]'), 'cityMesh must route each 2D wall into its variant builder (wallBuilders[wallVariant])');
assert(citySrc.includes('const wall2dOn = DSHOUSE_ENABLED && h <= DSHOUSE_MAX_H'), '2D wall must be gated on DSHOUSE_ENABLED and house height (wall2dOn)');
assert(citySrc.includes('} else if (treeSpots.length > 0) {'), 'cityMesh must keep the 3D tree branch when ?dstree is off');
assert(citySrc.includes('CylinderGeometry(0.22, 0.34, 2.6, 5)'), '3D tree trunk geometry must still exist (opt-out path)');
assert(interiorSrc.includes('DSHOUSE_ENABLED') && interiorSrc.includes('createDsFurnSprite'), 'interior3d must gate furniture sprites on DSHOUSE_ENABLED and call createDsFurnSprite');
assert(interiorSrc.includes('DS_FURN_SPRITE_KINDS.has(f.kind)'), 'interior3d must only sprite furniture kinds that have a sprite (others stay 3D)');

// ---------- 4) Texture được tham chiếu + file tồn tại ----------
// Mỗi file texture mà code tham chiếu phải có thật trong public/textures.
// 3 file crop sẵn nhưng CHƯA map (bonsai/pans/sofa) thì ghi rõ ở dưới,
// không pin là "phải được tham chiếu" — chúng là placeholder chờ kind.
const texFiles = (src) => [
  // file: 'dstree-broadleaf.png' trong VARIANTS / DS_DECAL_DEFS /
  // DS_FURN_SPRITES + literal '/textures/dswall-....png' (wall tile
  // cũ) + entry trần 'dswall-tile-....png' trong DS_WALL_TILE_FILES
  // (đợt 31: 3 biến thể tile, loader đọc tên từ mảng, không còn
  // literal '/textures/...' trong loadDshouseWallTexture).
  ...[...src.matchAll(/file: '([a-z0-9\-]+\.png)'/g)].map((x) => x[1]),
  ...[...src.matchAll(/['"`]\/?textures\/([a-z0-9\-]+\.png)['"`]/g)].map((x) => x[1]),
  ...[...src.matchAll(/'(dswall-tile-[a-z0-9\-]+\.png)'/g)].map((x) => x[1]),
];
const referenced = new Set([
  ...texFiles(dstreeSrc),
  ...texFiles(dshouseSrc),
]);
assert(referenced.size === 23, `dstree/dshouse code must reference exactly 23 texture files (5 tree + 4 decal + 11 furn + 3 wall tile, got ${referenced.size}: ${[...referenced].sort().join(', ')})`);
for (const f of [...referenced].sort()) {
  assert(existsSync(`public/textures/${f}`), `referenced texture public/textures/${f} must exist on disk`);
  assert(dstreeSrc.includes(f) || dshouseSrc.includes(f), `texture ${f} must be referenced from dstree3d.ts or dshouse3d.ts`);
}
// 5 mẫu cây đúng tỉ lệ phân bổ trong task (lá rộng 40 / phượng 20 /
// cau 15 / thông 15 / đa 10) — đọc từ source, không pin thứ tự mảng.
for (const [file, share] of [
  ['dstree-broadleaf.png', 0.4], ['dstree-phuong.png', 0.2], ['dstree-cau.png', 0.15],
  ['dstree-evergreen.png', 0.15], ['dstree-da.png', 0.1],
]) {
  assert(dstreeSrc.includes(`file: '${file}'`), `tree variant ${file} must be defined in dstree3d.ts`);
  assert(dstreeSrc.includes(`share: ${share}`), `tree variant ${file} must have share ${share}`);
}
// Decal 4 loại + nội thất 11 loại (khớp DS_DECAL_DEFS / DS_FURN_SPRITES).
assert(JSON.stringify(Object.keys(DS_DECAL_DEFS).sort()) === JSON.stringify(['door', 'railing', 'sign', 'win']),
  'DS_DECAL_DEFS must define exactly win/door/railing/sign');
assert(JSON.stringify(Object.keys(DS_FURN_SPRITES).sort()) === JSON.stringify(['bed', 'counter', 'cupboard', 'desk', 'fridge', 'shelf', 'sink', 'stove', 'table', 'tv', 'wardrobe']),
  'DS_FURN_SPRITES must define exactly bed/counter/cupboard/desk/fridge/shelf/sink/stove/table/tv/wardrobe');
for (const kind of Object.keys(DS_DECAL_DEFS)) {
  assert(existsSync(`public/textures/${DS_DECAL_DEFS[kind].file}`), `decal texture ${DS_DECAL_DEFS[kind].file} must exist on disk`);
}
for (const kind of Object.keys(DS_FURN_SPRITES)) {
  assert(existsSync(`public/textures/${DS_FURN_SPRITES[kind].file}`), `furniture texture ${DS_FURN_SPRITES[kind].file} must exist on disk`);
}
assert(DS_WALL_TILE_FILES.length === 3, 'must define exactly 3 wall tile variants (original + 2 variants, đợt 31)');
for (const f of DS_WALL_TILE_FILES) {
  assert(existsSync(`public/textures/${f}`), `wall tile ${f} must exist on disk`);
}
// Đợt 31: hash biến thể phải phân bổ gần đều (không biến thể nào
// chiếm quá nửa nhà) và nhà kề nhau (bIdx liên tiếp) phần lớn khác
// tile — không thì xen kẽ không phá được lặp.
{
  const N = 3000;
  const counts = [0, 0, 0];
  let diffNeighbours = 0;
  let prev = dsWallTileVariant(0);
  counts[prev]++;
  for (let i = 1; i < N; i++) {
    const v = dsWallTileVariant(i);
    counts[v]++;
    if (v !== prev) diffNeighbours++;
    prev = v;
  }
  for (let v = 0; v < 3; v++) {
    assert(counts[v] > N * 0.25 && counts[v] < N * 0.42, `wall tile variant ${v} must cover 25–42% of houses (got ${counts[v]}/${N})`);
  }
  assert(diffNeighbours / (N - 1) > 0.5, `neighbouring houses must mostly differ in tile variant (diff rate ${diffNeighbours}/${N - 1})`);
}
// Đợt 31: cửa sổ là bản v2 tương phản cao (chớp teal đậm + khung sáng),
// cùng canvas 499×512 nên aspect không đổi.
// Đợt 35: đã thử v3 (chớp đậm hơn + khung sáng hơn + kính tối hơn +
// viền kem 3px) nhưng mắt nhìn ở 40m không khác v2 — giới hạn pixel
// (cửa sổ ~18px cao), giữ v2, không đổi art.
assert(DS_DECAL_DEFS.win.file === 'dswall-win-v2.png', "window decal must use the high-contrast v2 sprite (dswall-win-v2.png, đợt 31)");
// Crop sẵn nhưng chưa map — ghi rõ trạng thái, không fail nếu sau này
// có kind mới map thêm (chỉ pin là hiện tại KHÔNG được tham chiếu).
for (const f of ['dsfurn-bonsai.png', 'dsfurn-pans.png', 'dsfurn-sofa.png']) {
  assert(existsSync(`public/textures/${f}`), `cropped-but-unmapped texture public/textures/${f} must still exist on disk`);
  assert(!dshouseSrc.includes(f) && !interiorSrc.includes(f), `texture ${f} must currently be unreferenced (cropped, no game kind mapped yet)`);
}

// ---------- 5) Kích thước decal / sprite theo đồ thật ----------
{
  const w = dsWinDecalSize(1.25);
  assert(w.h === 1.25 && approx(w.w, 1.25 * 499 / 512), 'window decal must be 1.25m tall (real window height) and width = height x aspect');
  const d = dsDoorDecalSize(2.0);
  assert(d.h === 2.0 && approx(d.w, 2.0 * 433 / 512), 'door decal must keep the real door height and width = height x aspect');
  const r = dsRailingDecalSize(2.0);
  assert(approx(r.w, 2.0) && r.h === 0.9, 'railing decal must span the real balcony width and be 0.9m tall (old 3D railing height)');
  const s = dsSignDecalSize(1.0, 0.5);
  assert(approx(s.h, 0.5) && approx(s.w, 0.5 * (422 / 325)), 'sign decal must fit inside the old sign frame keeping the image aspect (height-bound here — new 422x325 sign with rope bracket, đợt 37)');
  // Đợt 37: chữ biển DS chỉ đặt trên tấm gỗ (dưới giá treo dây thừng),
  // không đè lên dây — khung chữ thấp hơn decal và tâm hạ xuống.
  const st = dsSignTextRect(2.4, 1.0);
  assert(approx(st.h, dsSignDecalSize(2.4, 1.0).h * (1 - 90 / 325)) && st.dy < 0 && approx(st.w, 2.4),
    'DS sign text rect must cover only the wooden board (height = 72% of decal, centre shifted down, width = old frame)');
  const tv = dsFurnSpriteSize('tv', { w: 1.2, h: 0.5 }, 0.86);
  assert(tv.h === 0.86 && approx(tv.w, 0.86 * 384 / 512), 'TV sprite must be as tall as the real TV (0.86m)');
  const sh = dsFurnSpriteSize('shelf', { w: 0.5, h: 1.5 }, 1.8);
  assert(sh.w === 1.5 && approx(sh.h, 1.5 / (512 / 285)), 'shelf sprite must scale by the LONG side of the real shelf');
  // Đợt 40: 7 món mới — cao = FURN_HEIGHT trong interior3d.ts, rộng =
  // cao × aspect PNG đã duyệt (bed 512/312, fridge 208/512, cupboard
  // 203/512, wardrobe 270/512, counter 512/271, desk 512/367, sink
  // 277/512). Bed 0,65m → rộng 1,07m (hẹp hơn giường thật 2m — art
  // vẽ giường chéo nên kiểm mắt chốt, xem dsfurn40-furn-eye).
  const bed = dsFurnSpriteSize('bed', { w: 2.0, h: 1.0 }, 0.65);
  assert(bed.h === 0.65 && approx(bed.w, 0.65 * 512 / 312), 'bed sprite must be 0.65m tall (FURN_HEIGHT) and width = height x aspect (512/312)');
  const fr = dsFurnSpriteSize('fridge', { w: 0.8, h: 0.8 }, 1.85);
  assert(fr.h === 1.85 && approx(fr.w, 1.85 * 208 / 512), 'fridge sprite must be 1.85m tall (FURN_HEIGHT) and width = height x aspect (208/512)');
  const cu = dsFurnSpriteSize('cupboard', { w: 1.0, h: 0.5 }, 1.5);
  assert(cu.h === 1.5 && approx(cu.w, 1.5 * 203 / 512), 'cupboard sprite must be 1.5m tall (FURN_HEIGHT) and width = height x aspect (203/512)');
  const wa = dsFurnSpriteSize('wardrobe', { w: 1.2, h: 0.6 }, 1.9);
  assert(wa.h === 1.9 && approx(wa.w, 1.9 * 270 / 512), 'wardrobe sprite must be 1.9m tall (FURN_HEIGHT) and width = height x aspect (270/512)');
  const co = dsFurnSpriteSize('counter', { w: 2.0, h: 0.6 }, 0.95);
  assert(co.h === 0.95 && approx(co.w, 0.95 * 512 / 271), 'counter sprite must be 0.95m tall (FURN_HEIGHT) and width = height x aspect (512/271)');
  const de = dsFurnSpriteSize('desk', { w: 1.2, h: 0.6 }, 0.85);
  assert(de.h === 0.85 && approx(de.w, 0.85 * 512 / 367), 'desk sprite must be 0.85m tall (FURN_HEIGHT) and width = height x aspect (512/367)');
  const si = dsFurnSpriteSize('sink', { w: 0.8, h: 0.5 }, 0.92);
  assert(si.h === 0.92 && approx(si.w, 0.92 * 277 / 512), 'sink sprite must be 0.92m tall (FURN_HEIGHT) and width = height x aspect (277/512)');
  const unk = dsFurnSpriteSize('chair', { w: 1.0, h: 2.0 }, 0.6);
  assert(unk.w === 1.0 && unk.h === 0.6, 'furniture without a sprite must fall back to its real size (stays 3D)');
}

// ---------- 6) Decal đặt đúng vị trí thật ----------
// Mỗi decal lấy đúng tọa độ/hướng/kích thước của chi tiết 3D cũ mà nó
// thay thế (details.windows / doors / balconies / signs của plan thật).
assert(citySrc.includes("kind: 'win', x: win.x, y: win.y, z: win.z"), 'window decal must use the real window position (win.x/y/z)');
assert(citySrc.includes('dsWinDecalSize(win.h)'), 'window decal size must derive from the real window height (win.h)');
assert(citySrc.includes("kind: 'door', x: dq.x, y: dq.y, z: dq.z"), 'door decal must use the real door position (dq.x/y/z)');
assert(citySrc.includes('dsDoorDecalSize(dq.h)'), 'door decal size must derive from the real door height (dq.h)');
assert(citySrc.includes('dsRailingDecalSize(bc.w)'), 'railing decal size must derive from the real balcony width (bc.w)');
assert(citySrc.includes('x: bc.x + bc.nx * bc.depth, y: bc.y + 0.45'), 'railing decal must sit on the outer edge of the real balcony slab');
assert(citySrc.includes("kind: 'sign', x: sg.x, y: sg.y, z: sg.z"), 'sign decal must use the real sign position (sg.x/y/z)');
assert(citySrc.includes('dsSignDecalSize(sg.w, sg.h)'), 'sign decal size must derive from the real sign size (sg.w/sg.h)');
// Đợt 37: chữ biển DS đặt theo tấm gỗ của decal biển mới (không đè dây treo).
assert(citySrc.includes('dsSignTextRect(s.w, s.h)'), 'DS shop-sign text must use the board-only rect (dsSignTextRect) so text does not overlap the rope bracket');
// Decal hướng theo pháp tuyến ngoài tường thật (nx/nz) + hướng dọc tường
// thật (ux/uz) — không đặt theo hướng cố định.
assert(citySrc.includes('ux: win.ux, uz: win.uz, nx: win.nx, nz: win.nz'), 'window decal must use the real wall normal + along-wall direction');
assert(citySrc.includes('ux: dq.ux, uz: dq.uz, nx: dq.nx, nz: dq.nz'), 'door decal must use the real wall normal + along-wall direction');

// ---------- 7) Autotest dsgraphics đăng ký đủ ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi danh sách)
assert(autotestSrc.includes("'dsgraphics'"), "AUTOTEST_NAMES must list 'dsgraphics'");
assert(autotestSrc.includes('dsgraphics: () => this.autotestDsgraphics()'),
  "dispatch map must route 'dsgraphics' to autotestDsgraphics");
assert(autotestSrc.includes('async autotestDsgraphics()'),
  'autotestDsgraphics method must exist');
assert(autotestSrc.includes("dstree-billboards"),
  'autotestDsgraphics must look for the dstree-billboards group in the scene');
assert(autotestSrc.includes('dsSprite'),
  'autotestDsgraphics must look for furniture sprites (userData.dsSprite) inside a house');
// Đợt 31 việc 3: khóa từng loại decal bằng mắt ở bIdx 61 — autotest
// phải đếm riêng lan can + biển (không chỉ đếm tổng decal).
assert(autotestSrc.includes('kinds.railing'), 'autotestDsgraphics must count railing decals separately (dswall-railing)');
assert(autotestSrc.includes('kinds.sign'), 'autotestDsgraphics must count sign decals separately (dswall-sign)');
assert(autotestSrc.includes('kinds.win') && autotestSrc.includes('kinds.door'),
  'autotestDsgraphics must count window + door decals separately');
assert(autotestSrc.includes('không thấy decal lan can nào'), 'autotestDsgraphics must fail when no railing decal is in the scene');
assert(autotestSrc.includes('không thấy decal biển nào'), 'autotestDsgraphics must fail when no sign decal is in the scene');
// Đợt 35 dsdefault: mặc định bật — autotest phải có nhánh opt-out
// (?dstree=0&dshouse=0 -> không mesh DS) và nhãn "mặc định (không cờ)"
// cho lần chạy không cờ (nhánh bật assert DS xuất hiện).
assert(autotestSrc.includes('opt-out'), "autotestDsgraphics must have an opt-out branch (?dstree=0&dshouse=0 -> no DS meshes, back to the old 3D look)");
assert(autotestSrc.includes('mặc định (không cờ)'), "autotestDsgraphics must label the no-flag run as 'mặc định (không cờ)' (DS is on by default since đợt 35)");
assert(autotestSrc.includes('DS bật mà không thấy billboard'), 'autotestDsgraphics must fail when DS is on (default or flagged) but no tree billboards are in the scene');
assert(expectedSrc.includes("'dsgraphics'"), "EXPECTED_AUTOTESTS must list 'dsgraphics'");

// ---------- 8) Trần drawCallsEst (đợt 35 dsdefault) ----------
// DS bật mặc định thêm child vào group thành phố nên trần cũ 23 đỏ:
// 23 + 3 = 3 mesh tường biến thể + 1 group decal + 1 group billboard
// cây − 2 mesh cây 3D (thân + tán) không còn build. Số đo thật bằng
// autotest nightwindows không cờ trên nhánh feat-dsdefault35 (fail cũ
// in "drawCallsEst 26 > 23"). Mọi test pin trần này phải dùng chung
// const để khỏi lệch nhau.
assert(autotestSrc.includes('const CITY_DRAW_CALLS_CAP = 26'), 'drawCallsEst cap must be the shared const CITY_DRAW_CALLS_CAP = 26 (measured by nightwindows with no flags: 23 + 3 DS children − 2 3D tree meshes)');
assert(!autotestSrc.includes('drawCallsEst > 23'), 'no autotest may still pin the old drawCallsEst cap 23 (DS is on by default now)');
assert(autotestSrc.includes('drawCallsEst > CITY_DRAW_CALLS_CAP'), 'capped autotests must compare drawCallsEst against CITY_DRAW_CALLS_CAP');

// ---------- 9) Test city/streetprops/streetpolish/bandall theo DS mặc định ----------
// DS bật mặc định đổi cả scene mà các test cũ pin theo look 3D:
// - bldMesh mất tường nhà ≤15m (sang 3 wall mesh) nên heuristic "mesh
//   Lambert lớn nhất = building mesh" vỡ (city) + dải 3D không còn
//   được build (streetpolish/bandall đo góc dải) + không còn 2 mesh
//   thân/tán cây 3D (streetprops đếm InstancedMesh cây).
assert(citySrc.includes("bldMesh.name = 'building-mesh'"), "cityMesh must name the building mesh 'building-mesh' (autotestCity finds it by name — the largest-Lambert heuristic breaks once DS walls leave bldGeo)");
assert(autotestSrc.includes("o.name === 'building-mesh'"), "autotestCity must find the building mesh by name 'building-mesh'");
assert(autotestSrc.includes('billboardTrees'), 'autotestStreetprops must count billboard tree instances when DS is on (no 2 InstancedMesh trunks/canopies in default mode)');
assert(autotestSrc.includes("dswall-sign.png"), 'autotestStreetpolish must probe sign decal positions when DS is on (no 3D ground-floor bands in default mode)');
assert(autotestSrc.includes('nearWallVert'), 'autotestBandall must probe facade-foot corners in the 2D wall meshes when DS is on (no 3D bands in default mode)');

// ---------- 10) Đợt 36 gradient tối dần về gốc cây ban đêm ----------
// Gốc tối hơn ngọn như bóng đổ tự nhiên: patchDsNightShader truyền
// vDsNightY = uv.y (0 chân → 1 ngọn, quad cây/nội thất đều translate
// y∈[0,1]) rồi nhân thêm mix(1, 0,55, nightAmt·(1−uv.y)); ban ngày
// nightAmt=0 nên không đổi. Áp chung cây + nội thất (cùng cơ chế,
// không thêm draw call). Cache key bump theo: cây v5, nội thất v2.
assert(nightSrc.includes('varying float vDsNightY'), 'dsnight patch must pass the vertical position to the fragment shader via varying vDsNightY');
assert(nightSrc.includes('vDsNightY = uv.y;'), 'dsnight patch must set vDsNightY from uv.y (0 at the base, 1 at the top)');
assert(nightSrc.includes('diffuseColor.rgb *= mix(1.0, 0.55, nightAmt * (1.0 - vDsNightY))'), 'night tint must darken toward the base (gradient root) so the base reads darker than the canopy at night');
assert(nightSrc.includes('float nightAmt = 1.0 - uNightTint.x;'), 'night gradient amount must derive from the night tint (0 by day, so daytime is unchanged)');
assert(dstreeSrc.includes("'dstree-billboard-v5'"), 'tree billboard program cache key must be bumped to v5 (night gradient added)');
assert(dshouseSrc.includes("'dshouse-furn-billboard-v2'"), 'furniture billboard program cache key must be bumped to v2 (night gradient added)');

// ---------- 11) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_dsgraphics3d.mjs'), 'check_all.mjs must register check_dsgraphics3d.mjs');

console.log(`dsgraphics checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
