// check_map_zombies.mjs — map view (M) shows living zombies as red
// dots. Runtime test of the pure projection in src/renderer3d/mapDots.ts
// (real THREE camera posed like the in-game map camera) + static wiring
// asserts on index.html / src/renderer3d/main3d.ts (the game module
// touches document/THREE/WebGL at top level, so the DOM wiring itself
// is asserted statically; the eye-check after deploy covers the real
// behaviour). The 2D build must not gain zombie dots.
// Fail-on-old: FAILS on master d0f6cfd (no mapDots, no #zombie-dots).
// Run: node scripts/check_map_zombies.mjs
import { buildSync } from 'esbuild';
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

// --- bundle the pure helper (same esbuild pattern as check_3d_city) ---
const out = join(tmpdir(), 'check-map-zombies-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-map-zombies-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.projectZombieDots !== 'function') {
  console.log('FAIL: projectZombieDots missing from src/renderer3d/mapDots.ts (map zombie dots not implemented)');
  process.exit(1);
}
const { projectZombieDots } = m;

// --- map-like camera: same pose as animate() in map mode (dist 390,
// phi 0.64, theta 0, fov 46, looking at the lake centre) ---
const W = 1920, H = 1000;
const camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 1600);
const dist = 390, phi = 0.64, theta = 0;
camera.position.set(
  dist * Math.sin(phi) * Math.sin(theta),
  dist * Math.cos(phi),
  dist * Math.sin(phi) * Math.cos(theta),
);
camera.lookAt(0, 1.5, 0);
camera.updateMatrixWorld();

const alive = (x, z) => ({ x, z, alive: true });
const dead = (x, z) => ({ x, z, alive: false });

// --- runtime: visibility + position ---
let r = projectZombieDots([alive(0, 0)], 1, camera, W, H);
assert(r.length === 1, 'project: returns exactly count entries');
assert(r[0].visible, 'project: living zombie at map centre is visible');
assert(Math.abs(r[0].sx - W / 2) < 5, `project: centre zombie sx ~ screen centre (got ${r[0].sx.toFixed(1)})`);
assert(Math.abs(r[0].sy - H / 2) < 40, `project: centre zombie sy ~ screen centre (got ${r[0].sy.toFixed(1)})`);

r = projectZombieDots([alive(200, 0)], 1, camera, W, H);
assert(r[0].visible, 'project: zombie 200m from centre is visible');

r = projectZombieDots([alive(1500, 0)], 1, camera, W, H);
assert(!r[0].visible, 'project: zombie 1500m away is off-screen (no dot)');

r = projectZombieDots([alive(0, 500)], 1, camera, W, H);
assert(!r[0].visible, 'project: zombie behind the camera gets no dot');

r = projectZombieDots([dead(0, 0)], 1, camera, W, H);
assert(!r[0].visible, 'project: dead zombie (corpse) gets no dot');

r = projectZombieDots([undefined], 1, camera, W, H);
assert(!r[0].visible, 'project: unspawned slot gets no dot');

// --- runtime: dots track zombie movement ---
const before = projectZombieDots([alive(0, 0)], 1, camera, W, H)[0];
const after = projectZombieDots([alive(100, 0)], 1, camera, W, H)[0];
assert(before.visible && after.visible, 'project: both positions visible for tracking test');
assert(after.sx > before.sx, `project: dot moves right when the zombie moves +x (sx ${before.sx.toFixed(1)} -> ${after.sx.toFixed(1)})`);
const afterZ = projectZombieDots([alive(0, 100)], 1, camera, W, H)[0];
assert(afterZ.sy !== before.sy, `project: dot moves vertically when the zombie moves +z (sy ${before.sy.toFixed(1)} -> ${afterZ.sy.toFixed(1)})`);

// --- runtime: count cap + mixed input ---
const five = [alive(0, 0), alive(10, 0), dead(0, 0), alive(-50, 30), alive(1500, 0)];
r = projectZombieDots(five, 3, camera, W, H);
assert(r.length === 3, 'project: count caps the returned entries');
assert(r[0].visible && r[1].visible && !r[2].visible, 'project: mixed alive/dead in one call');
r = projectZombieDots(five, 5, camera, W, H);
assert(r.filter((d) => d.visible).length === 3, 'project: 3 of 5 visible (2 dead/far get no dot)');

// --- static: DOM wiring in index.html ---
const indexHtml = readFileSync('index.html', 'utf8');
assert(indexHtml.includes('<div id="zombie-dots"></div>'), 'html: #zombie-dots container exists');
assert(/#zombie-dots \{[^}]*pointer-events: none/.test(indexHtml), 'html: #zombie-dots is a non-interactive full-screen layer');
assert(indexHtml.includes('background: #ff2222'), 'html: .z-dot is red (#ff2222)');
assert(/\.z-dot \{[^}]*border-radius: 50%/.test(indexHtml), 'html: .z-dot is round');

// --- static: wiring in main3d.ts ---
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
assert(main3d.includes("import { projectZombieDots } from './mapDots';"), 'main3d: imports projectZombieDots');
assert(/for \(let i = 0; i < MAX_ZOMBIES; i\+\+\) \{\s*const el = document\.createElement\('div'\);\s*el\.className = 'z-dot';/.test(main3d), 'main3d: pools one .z-dot div per zombie slot (MAX_ZOMBIES)');
assert(main3d.includes("zombieDotsEl.appendChild(el)"), 'main3d: dot divs appended to the zombie-dots container');
assert(main3d.includes("if (camMode === 'map' && !state.dead && !anyModalOpen())"), 'main3d: dots only update while the map view is open (alive, no modal)');
assert(main3d.includes('projectZombieDots(zombies, MAX_ZOMBIES, camera, w, h)'), 'main3d: dot positions come from the live zombie array + camera');
assert(/else if \(dotsShown\) \{\s*for \(const el of zombieDotEls\) el\.style\.display = 'none';/.test(main3d), 'main3d: closing the map hides every dot in one pass');

// --- static: 2D build untouched ---
const main2d = readFileSync('src/main.ts', 'utf8');
assert(!main2d.includes('z-dot') && !main2d.includes('zombie-dots'), '2d: no zombie-dot code in the 2D build');

console.log(failures === 0 ? `check_map_zombies: PASSED (${checks} checks)` : `check_map_zombies: ${failures} FAILURES (${checks} passed)`);
process.exit(failures === 0 ? 0 : 1);
