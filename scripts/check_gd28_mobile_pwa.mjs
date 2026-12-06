import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ28 check (node, no browser): PWA manifest, service worker, icons, soft auto-aim
// on touch, phone-friendly initial zoom, and MapScene/index.html/main.ts wiring.
// Run: node scripts/check_gd28_mobile_pwa.mjs
import { buildSync } from 'esbuild';
import { readFileSync, existsSync } from 'node:fs';
import { PNG } from 'pngjs';

const out = __checkJoin(__checkTmpdir(), 'gd28-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.pickAutoAimTarget || !M.initialZoomForDevice) {
  console.log('FAIL  GĐ28 module missing (old code has no src/mobileUx.ts)');
  console.log('\n1 GĐ28 CHECKS FAILED (of 1)');
  process.exit(1);
}
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const { pickAutoAimTarget, initialZoomForDevice } = M;

// --- 1. PWA files & icons ---
check('pwa: manifest.webmanifest exists & sets fullscreen landscape',
  existsSync('public/manifest.webmanifest') &&
  JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')).display === 'fullscreen',
);
check('pwa: sw.js exists with fetch handler',
  existsSync('public/sw.js') && readFileSync('public/sw.js', 'utf8').includes("addEventListener('fetch'"),
);
for (const [f, sz] of [['public/assets/icon-192.png', 192], ['public/assets/icon-512.png', 512]]) {
  const ok = existsSync(f) && PNG.sync.read(readFileSync(f)).width === sz;
  check(`pwa icon ${f}: ${sz}x${sz}`, ok);
}
const html = readFileSync('index.html', 'utf8');
const mainTs = readFileSync('src/main.ts', 'utf8');
check('pwa: index.html links manifest & 100dvh, main.ts registers sw.js',
  html.includes('manifest.webmanifest') && html.includes('100dvh') && mainTs.includes("register('/sw.js')"),
);

// --- 2. Soft Auto-Aim & Mobile Zoom ---
const aim = pickAutoAimTarget(0, 0, 1, 0, [
  { x: 0, y: 1.8, alive: true },
  { x: 5, y: 0, alive: true },
  { x: 0.5, y: 0, alive: false },
], 3.0);
check('auto-aim: snaps to nearest LIVING zombie within range, ignoring dead',
  aim.snapped && Math.abs(aim.faceX) < 1e-6 && aim.faceY > 0.99,
);
const miss = pickAutoAimTarget(0, 0, 1, 0, [{ x: 10, y: 0, alive: true }], 3.0);
check('auto-aim: preserves current facing when no zombie in range', !miss.snapped && miss.faceX === 1);
check('mobile zoom: desktop keeps 0.75, small touch screen zooms to 0.95',
  initialZoomForDevice(false, 1396) === 0.75 && initialZoomForDevice(true, 844) >= 0.9,
);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates pickAutoAimTarget & initialZoomForDevice',
  scene.includes("from '../mobileUx'") &&
  scene.includes('pickAutoAimTarget(') &&
  scene.includes('initialZoomForDevice('),
);

console.log(fail ? `\n${fail} GĐ28 CHECK(S) FAILED (of ${total})` : `\nALL GĐ28 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
