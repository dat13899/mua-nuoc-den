// Đợt 11 loop11-npcmarkers — Dấu map cho NPC đã chiêu mộ + thương
// nhân (khả năng tìm: kiểm mắt đợt 5–6 cho thấy NPC barter và thương
// nhân lang thang khó tìm, không có dấu trên map M; user từng yêu cầu
// chấm đỏ zombie trên map M — làm theo cùng tinh thần).
// - NPC đã chiêu mộ: dấu XANH LÁ #2ecc71, hình THOI (vuông xoay 45°)
//   — đúng màu áo + vòng halo của NPC trong world3d.ts, phân biệt
//   với chấm tròn đỏ zombie (#ff2222) cả màu lẫn hình.
// - Thương nhân: dấu CAM #ff8c1a, hình VUÔNG — phân biệt với chấm
//   tròn vàng thùng tiếp tế (#f7d117) cả màu lẫn hình.
// - Chỉ hiện ở quận hiện tại: NPC vốn chỉ spawn theo quận hiện tại
//   (loadZone clear + spawn lại), NPC chưa chiêu mộ không có dấu;
//   traderAnchor đã null khi thương nhân ở quận khác
//   (refreshTraderVisual kiểm tra zoneSlug trước khi resolve).
// - Chỉ là dấu hiển thị, KHÔNG teleport tới, KHÔNG đổi lịch spot /
//   trade logic / NPC logic. Dấu tính lại mỗi frame khi map M mở,
//   cùng cơ chế refresh như chấm đỏ zombie — KHÔNG cache kết quả null
//   (bài học fix trader đợt 9).
// Runtime test qua esbuild bundle (pattern check_supplydrop3d.mjs) +
// static wiring asserts trên main3d.ts / index.html / world3d.ts.
// Fail-on-old: FAILS on master ec6cb87 (no npc-dots / trader-dots).
// Run: node scripts/check_npcmarkers3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-npcmarkers3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-npcmarkers3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.projectDots !== 'function' || typeof m.projectZombieDots !== 'function') {
  console.log('FAIL: projectDots/projectZombieDots missing from src/renderer3d/mapDots.ts (shared map-dot projector not implemented)');
  process.exit(1);
}
const { projectDots, projectZombieDots } = m;

const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const html = readFileSync('index.html', 'utf8');
const world = readFileSync('src/renderer3d/world3d.ts', 'utf8');

// --- 1) dấu NPC / thương nhân dùng chung hệ chấm đỏ zombie -------------
{
  const W = 800, H = 600;
  const camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 1600);
  camera.position.set(0, 390, 0.01);
  camera.lookAt(0, 1.5, 0);
  camera.updateMatrixWorld();
  // NPC chiêu mộ ở giữa map phải hiện gần giữa màn hình.
  const r = projectDots([{ x: 0, z: 0, alive: true }], 1, camera, W, H);
  assert(r[0].visible && Math.abs(r[0].sx - 400) < 30 && Math.abs(r[0].sy - 300) < 30, 'recruited NPC dot at map centre must project visible near screen centre');
  // Thương nhân ở giữa map cũng hiện qua cùng projector.
  const t = projectDots([{ x: 10, z: -10, alive: true }], 1, camera, W, H);
  assert(t[0].visible, 'trader dot near map centre must project visible');
  // Ngoài tầm nhìn thì không dấu (không hiện dấu quận khác / xa map).
  const far = projectDots([{ x: 1500, z: 0, alive: true }], 1, camera, W, H);
  assert(!far[0].visible, 'dot far outside the frustum must be invisible');
  // alive=false = không dấu: NPC chưa chiêu mộ / thương nhân không ở
  // quận này không có chấm.
  const off = projectDots([{ x: 0, z: 0, alive: false }], 1, camera, W, H);
  assert(!off[0].visible, 'unrecruited NPC / absent trader (alive=false) must have no map dot');
  // Slot trống trong pool (chưa chiêu mộ đủ 3 NPC) cũng không dấu.
  const pool = projectDots([{ x: 0, z: 0, alive: true }, undefined, undefined], 3, camera, W, H);
  assert(pool[0].visible && !pool[1].visible && !pool[2].visible, 'empty NPC pool slots must stay invisible (only recruited NPCs get dots)');
  // projectZombieDots vẫn là cùng 1 hàm (delegate) — không phá chấm đỏ cũ.
  const zr = projectZombieDots([{ x: 0, z: 0, alive: true }], 1, camera, W, H);
  assert(zr[0].visible, 'projectZombieDots must still work through the shared projector');
}

// --- 2) wiring tĩnh: pool dot + nguồn đúng quận trong main3d.ts --------
{
  // Pool: NPC 3 chấm, thương nhân 1 chấm, tạo 1 lần lúc boot như pool
  // zombie / thùng (không tạo div mỗi frame).
  assert(main.includes('MAX_NPC_DOTS = 3'), 'MAX_NPC_DOTS must be 3 (one per NPC in the zone)');
  assert(main.includes('MAX_TRADER_DOTS = 1'), 'MAX_TRADER_DOTS must be 1 (a single trader)');
  assert(main.includes("el.className = 'npc-dot'") && main.includes('npcDotEls'), 'main3d must pool .npc-dot divs (npcDotEls)');
  assert(main.includes("el.className = 'trader-dot'") && main.includes('traderDotEls'), 'main3d must pool .trader-dot divs (traderDotEls)');
  assert(main.includes("document.getElementById('npc-dots')") && main.includes("document.getElementById('trader-dots')"), 'dot pools must attach to #npc-dots / #trader-dots layers');
  // Nguồn NPC: CHỈ NPC đã chiêu mộ — NPC chưa chiêu mộ không có dấu.
  assert(main.includes('worldMgr.npcs.filter((n) => n.recruited)'), 'NPC dot sources must be worldMgr.npcs filtered to recruited only');
  assert(!/npcSources = worldMgr\.npcs\.map/.test(main), 'NPC dot sources must NOT include unrecruited NPCs (no plain worldMgr.npcs.map source)');
  // Nguồn thương nhân: traderAnchor (đã null khi ở quận khác) — dấu tự
  // biến mất khi sang quận khác / đổi ngày đổi chỗ, không cần lọc thêm.
  assert(main.includes('traderAnchor ? [{ x: traderAnchor.x, z: traderAnchor.z, alive: true }]'), 'trader dot source must come from traderAnchor (null when the trader is in another zone)');
  // Cả hai đều qua projector chung, trong nhánh map mở, sau chấm thùng.
  const crateIdx = main.indexOf('projectDots(crateSources');
  const npcIdx = main.indexOf('projectDots(npcSources');
  const traderIdx = main.indexOf('projectDots(traderSources');
  const shownIdx = main.indexOf('dotsShown = true;');
  assert(crateIdx > 0 && npcIdx > crateIdx && traderIdx > npcIdx && shownIdx > traderIdx, 'NPC/trader dots must render inside the map-open branch, after the crate dots, before dotsShown is set');
  // Đóng map thì ẩn hết — không dấu nào trôi ngoài map.
  const hideStart = main.indexOf('} else if (dotsShown) {');
  const hideBody = hideStart > 0 ? main.slice(hideStart, hideStart + 500) : '';
  assert(hideBody.includes('npcDotEls') && hideBody.includes('traderDotEls'), 'closing the map must hide NPC + trader dots in the same pass as zombie/crate dots');
  // KHÔNG cache kết quả null: không có key-guard riêng cho dấu NPC /
  // thương nhân (dấu tính lại mỗi frame khi map mở — bài học fix
  // trader đợt 9: key ghi trước khi resolve null thì anchor kẹt null
  // vĩnh viễn; NPC đi theo người chơi nên cache càng sai).
  assert(!main.includes('npcDotKey') && !main.includes('traderDotKey') && !main.includes('npcDotsKey') && !main.includes('traderDotsKey'), 'NPC/trader dots must NOT use a key-guard cache (no npcDotKey/traderDotKey — recomputed every frame while the map is open)');
  // Chỉ là dấu hiển thị: khối dấu không teleport, không gọi [E].
  const dotStart = main.indexOf('projectDots(npcSources');
  const dotBlock = main.slice(dotStart, main.indexOf('dotsShown = true;', dotStart));
  assert(!dotBlock.includes('autotestTeleport') && !dotBlock.includes('tryInteractE'), 'map-dot block must be display-only (no teleport, no [E] interact)');
}

// --- 3) đúng quận: NPC spawn theo quận, trader null khi lệch quận -----
{
  // NPC: loadZone clear() xóa hết npcs rồi spawn lại theo quận hiện
  // tại — nên nguồn worldMgr.npcs vốn đã là "quận hiện tại".
  assert(world.includes('this.npcs = [];'), 'world clear() must reset npcs so each zone spawns its own NPCs (markers are current-zone only)');
  const npcNames = world.match(/const npcNames = \[([^\]]+)\]/);
  const npcCount = npcNames ? npcNames[1].split(',').length : -1;
  assert(npcCount === 3, `world3d must spawn 3 NPCs per zone (got ${npcCount}) to match MAX_NPC_DOTS = 3`);
  // Thương nhân: refreshTraderVisual null anchor khi spot ở quận khác.
  const rtStart = main.indexOf('function refreshTraderVisual');
  const rtBody = rtStart > 0 ? main.slice(rtStart, main.indexOf('function refreshQuestVisual', rtStart)) : '';
  assert(rtBody.includes('specZone !== state.zoneSlug') && rtBody.includes('traderAnchor = null'), 'refreshTraderVisual must null traderAnchor when the spot zone differs from the current zone (trader dot disappears in other zones)');
  assert(rtBody.includes('traderVisualKey = key;'), 'refreshTraderVisual must still only record its key after a successful resolve (loop9 fix kept)');
}

// --- 4) màu + hình phân biệt với zombie / thùng (index.html) ------------
{
  assert(html.includes('id="npc-dots"') && html.includes('id="trader-dots"'), 'index.html must have #npc-dots and #trader-dots layers');
  const npcCss = html.match(/\.npc-dot \{[^}]*\}/);
  const traderCss = html.match(/\.trader-dot \{[^}]*\}/);
  assert(!!npcCss && npcCss[0].includes('#2ecc71'), 'NPC dot must be green #2ecc71 (same green as the NPC body + halo in world3d.ts)');
  assert(!!npcCss && npcCss[0].includes('rotate(45deg)'), 'NPC dot must be a diamond (rotate 45deg) — distinct shape from the round zombie dot');
  assert(!!traderCss && traderCss[0].includes('#ff8c1a'), 'trader dot must be orange #ff8c1a');
  assert(!!traderCss && !traderCss[0].includes('border-radius: 50%') && !traderCss[0].includes('rotate(45deg)'), 'trader dot must be a square — distinct shape from the round crate dot and the diamond NPC dot');
  // 4 màu phải khác nhau từng đôi một: zombie đỏ, thùng vàng, NPC
  // xanh lá, thương nhân cam.
  const colors = ['#ff2222', '#f7d117', '#2ecc71', '#ff8c1a'];
  assert(new Set(colors).size === 4, 'zombie / crate / NPC / trader dot colours must all differ');
  for (const c of colors) assert(html.includes(c), `index.html must define dot colour ${c}`);
  assert(!/\.npc-dot \{[^}]*#ff2222/.test(html) && !/\.npc-dot \{[^}]*#f7d117/.test(html), 'NPC dot must not reuse zombie red or crate yellow');
  assert(!/\.trader-dot \{[^}]*#ff2222/.test(html) && !/\.trader-dot \{[^}]*#f7d117/.test(html), 'trader dot must not reuse zombie red or crate yellow');
}

console.log(`\nnpcmarkers3d: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
