// eye-fix11 self-check (node, no browser): the 3 leftover bugs from the
// đợt 6 eye-check (backlog). Pure source + real map-data asserts.
// Run: node scripts/check_eyefix11.mjs
// Fail-on-old: FAILS on master ec6cb87 (preset still (-262, 238), no
// refreshStreetLabel anywhere, menu-new never resets the picks).
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = (msg) => { checks++; console.log(`ok: ${msg}`); };
const assert = (cond, msg) => { if (cond) ok(msg); else fail(msg); };

const src = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const dbg = readFileSync('src/renderer3d/debug3d.ts', 'utf8'); // S11: DEBUG_PRESETS + debugTeleport sống ở đây
const bm = JSON.parse(readFileSync('public/maps/bach-mai.json', 'utf8'));

const dist = (x1, y1, x2, y2) => Math.hypot(x1 - x2, y1 - y2);
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function nearestRoadDist(x, y, nameMatch = null) {
  let best = Infinity; let bestName = '';
  for (const r of bm.roads) {
    if (nameMatch && !(r.name || '').includes(nameMatch)) continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const d = distToSegment(x, y, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]);
      if (d < best) { best = d; bestName = r.name || ''; }
    }
  }
  return { d: best, name: bestName };
}
// Slice of src between two markers (first occurrence of `from`, first
// occurrence of `to` after it); '' when a marker is missing.
function sliceBetween(from, to) {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
}
// S11: same helper on the debug module source.
function sliceBetweenDbg(from, to) {
  const a = dbg.indexOf(from);
  if (a < 0) return '';
  const b = to ? dbg.indexOf(to, a + from.length) : dbg.length;
  return dbg.slice(a, b < 0 ? dbg.length : b);
}

// ---------- (a) preset "Cổng Bạch Mai" ----------
// S11: DEBUG_PRESETS sống trong debug3d.ts, entry gọi d.debugTeleport.
const preset = dbg.match(/label: '🚪 Cổng Bạch Mai', run: \(d\) => \{ void d\.debugTeleport\('bach-mai', (-?[\d.]+), (-?[\d.]+), 'Cổng Bạch Mai'\)/);
assert(preset !== null, '(a) preset Cổng Bạch Mai exists in DEBUG_PRESETS');
const px = preset ? Number(preset[1]) : NaN;
const pz = preset ? Number(preset[2]) : NaN;
assert(preset && px === -80 && pz === 200, `(a) preset is (-80, 200), the real gate (got (${px}, ${pz}))`);
assert(!(px === -262 && pz === 238), '(a) preset is no longer the old (-262, 238) hospital centroid');
const hospPoi = bm.pois.find((p) => p.name === 'Bệnh viện Bạch Mai');
assert(!!hospPoi, '(a) map data has a Bệnh viện Bạch Mai POI to check against');
if (hospPoi) {
  // The OLD coords were the POI node itself (centroid deep inside the
  // grounds, ~205 m east of Giải Phóng) — that is why the old preset
  // landed inside the hospital complex, not at any gate.
  assert(dist(-262, 238, hospPoi.x, hospPoi.y) < 5,
    `(a) old (-262, 238) is the hospital POI node (${hospPoi.x}, ${hospPoi.y}) — centroid, not a gate`);
  assert(dist(px, pz, hospPoi.x, hospPoi.y) > 150,
    `(a) new preset is ${dist(px, pz, hospPoi.x, hospPoi.y).toFixed(0)} m from the POI centroid (a gate, not the centroid)`);
}
{
  // The new point sits ON Đường Giải Phóng (the hospital's street,
  // 78 Giải Phóng) at the mouth of the hospital's own driveway
  // (w=3.5 road (-238, 199) → (-81, 200)).
  const gp = nearestRoadDist(px, pz, 'Giải Phóng');
  assert(gp.d < 5, `(a) preset is ${gp.d.toFixed(1)} m from Đường Giải Phóng (nearest: ${gp.name})`);
  const any = nearestRoadDist(px, pz);
  assert(any.d < 5, `(a) preset is ${any.d.toFixed(1)} m from the nearest road of any kind`);
  const driveway = bm.roads.some((r) => {
    const pts = r.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      if (distToSegment(-81, 200, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < 6) return true;
    }
    return false;
  });
  assert(driveway, '(a) a road (hospital driveway) passes within 6 m of (-81, 200), the gate mouth');
}

// ---------- (b) street label refreshes on every teleport ----------
// The label's only writer used to be the 1.2 s throttle in animate();
// syncHud() never touched it, so after a teleport the old district's
// street stayed until the next tick (and a tick mid-load could write a
// name from the new map at old coords). The fix is a synchronous
// refreshStreetLabel() called on every repositioning path.
assert(src.includes('function refreshStreetLabel(): void'),
  '(b) refreshStreetLabel() helper exists');
{
  const helper = sliceBetween('function refreshStreetLabel(): void {', '\n}');
  assert(helper.includes('hudStreet.textContent = `Đường: ${nearestStreetName(currentMap, player.x, player.z)}`'),
    '(b) refreshStreetLabel() writes the label from currentMap + player pos');
}
{
  // loadZone (portal / cross-zone debug teleport / spawn / continue /
  // new game all funnel through here): refresh before the loading
  // screen lifts, i.e. after the final player position is set.
  const lz = sliceBetween('async function loadZone(', '\n// --- Menu & Character Creation UI Wiring');
  assert(lz.includes('refreshStreetLabel();'), '(b) loadZone() calls refreshStreetLabel()');
  assert(lz.indexOf('refreshStreetLabel();') > lz.lastIndexOf('player.x = rx') || lz.indexOf('refreshStreetLabel();') > lz.indexOf('state.zoneSlug = fileSlug'),
    '(b) loadZone() refreshes after the zone/player position is final');
  assert(lz.indexOf('refreshStreetLabel();') > 0 && lz.indexOf('refreshStreetLabel();') < lz.indexOf("loadingEl.style.display = 'none'"),
    '(b) loadZone() refreshes before the loading screen is hidden');
}
{
  // Same-zone debug teleport has no loadZone, so it refreshes itself.
  // S11: debugTeleport là method trong debug3d.ts, gọi qua host.
  const dt = sliceBetweenDbg('async debugTeleport(', 'async debugTeleportSpawn(');
  assert(dt.includes('this.h.refreshStreetLabel();'), '(b) debugTeleport() (same-zone path) calls refreshStreetLabel()');
  assert(dt.indexOf('this.h.refreshStreetLabel();') > dt.indexOf('this.h.player.x = spot.x'),
    '(b) debugTeleport() refreshes after the player is moved to the walkable spot');
}
{
  // Walking behaviour untouched: the 1.2 s throttle still refreshes
  // (now via the helper) instead of being removed or shortened.
  assert(src.includes('if (streetAcc >= 1.2 && currentMap) { refreshStreetLabel(); streetAcc = 0; }'),
    '(b) animate() 1.2 s walking throttle still refreshes the label via the helper');
}

// ---------- (c) 2nd character creation resets the occupation ----------
// selectedOcc/selectedDiff/selectedTraits are module-level and used to
// survive into the next character, so the 2nd creation screen opened
// with the previous occupation (e.g. Nông dân) pre-selected.
{
  const handler = sliceBetween("document.getElementById('menu-new')!", 'menuContinueBtn.addEventListener');
  assert(handler.includes("selectedOcc = 'unemployed'"), "(c) menu-new resets selectedOcc to 'unemployed' (Người dân Hà Nội)");
  assert(handler.includes("selectedDiff = 'normal'"), "(c) menu-new resets selectedDiff to 'normal'");
  assert(handler.includes('selectedTraits.clear()'), '(c) menu-new clears selectedTraits');
  assert(handler.includes("x.getAttribute('data-diff') === 'normal'"),
    "(c) menu-new restores the diff-button highlight to 'normal' (Sinh tồn)");
  assert(handler.includes('renderCreationUI();'), '(c) menu-new still renders the creation UI after the reset (1st-character flow intact)');
}
assert(src.includes("let selectedOcc = 'unemployed';"),
  "(c) module default is still 'unemployed' (Người dân Hà Nội)");

console.log(failures === 0 ? `\nEYE-FIX11: ${checks} OK` : `\nEYE-FIX11: ${failures}/${checks} FAILED`);
process.exit(failures === 0 ? 0 : 1);
