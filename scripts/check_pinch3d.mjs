// Pinch-zoom check (node, no browser): chụm 2 ngón trên mobile để zoom
// camera 3D (M10 — khôi phục tính năng bản 2D cũ, bản 3D chưa từng có).
// Zoom là cam.dist, dùng chung giới hạn với wheel (20–540). Ngón touch
// thứ 2 trở đi thì bắt đầu pinch: không tấn công, không xoay/lia camera
// (pinch đặt dragBtn = -1 nên handler pointermove chính dừng lại). Khi
// 1 ngón nhấc lên thì trả lại hành vi kéo 1 ngón cho ngón còn lại.
// Canvas cần touch-action: none để trình duyệt không cướp gesture pinch
// (zoom trang) và không bắn pointercancel giữa chừng. Static source
// asserts (main3d.ts chạm document/THREE/WebGL ở top level nên check
// runtime cần browser; test tay trên Android thật là bắt buộc).
// Fail-on-old: FAILS on master a46f316 (no pinch code at all).
// Run: node scripts/check_pinch3d.mjs
import { readFileSync } from 'node:fs';

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');

let fail = 0;
const check = (name, cond, got = '') => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const count = (src, sub) => src.split(sub).length - 1;
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

// --- pinch state: track touch pointers by pointerId ---
check(
  'pinch: pinchPointers map keyed by pointerId',
  main3d.includes('const pinchPointers = new Map<number, { x: number; y: number; button: number }>();'),
  'pinchPointers map missing',
);
check(
  'pinch: only touch pointers are tracked (mouse keeps 1 pointerId)',
  main3d.includes("e.pointerType === 'touch'"),
  'no pointerType touch filter',
);

// --- 2nd finger starts pinch: no attack, no drag ---
const pdBody = sliceBetween(
  main3d,
  "renderer.domElement.addEventListener('pointerdown'",
  "window.addEventListener('pointerup'",
);
check(
  'pinch: 2nd finger starts pinch before any attack (size check precedes combat.attack, with return) (S10b)',
  pdBody.indexOf('pinchPointers.size >= 2') > 0
    && pdBody.indexOf('pinchPointers.size >= 2') < pdBody.indexOf('combat.attack(false)')
    && pdBody.slice(pdBody.indexOf('pinchPointers.size >= 2'), pdBody.indexOf('combat.attack(false)')).includes('return;'),
  'pinch branch does not return before combat.attack',
);
check(
  'pinch: starting a pinch cancels the drag (dragBtn = -1, so the move handler stops rotate/pan)',
  pdBody.includes('dragBtn = -1;') && main3d.includes('if (gamePhase !== \'playing\' || dragBtn < 0) return;'),
  'pinch does not cancel drag',
);

// --- zoom by finger-distance ratio, same clamp as wheel ---
check(
  'pinch: cam.dist scales by prevDist / newDist (spread = zoom in, pinch = zoom out)',
  main3d.includes('cam.dist * (pinchPrevDist / d)'),
  'ratio formula missing',
);
check(
  'pinch: zoom clamp 20–540 shared with wheel (exactly 3 uses of the clamp: wheel + pinch + map zoom buttons)',
  count(main3d, 'Math.max(20, Math.min(540, cam.dist') === 3,
  `clamp uses: ${count(main3d, 'Math.max(20, Math.min(540, cam.dist')}`,
);
check(
  'pinch: zoom only while playing with no modal open',
  count(main3d, "if (gamePhase !== 'playing' || anyModalOpen()) return;") >= 2
    && sliceBetween(main3d, 'const pp = pinchPointers.get(e.pointerId);', "renderer.domElement.addEventListener('wheel'").includes("if (gamePhase !== 'playing' || anyModalOpen()) return;"),
  'pinch move handler lacks the playing/no-modal guard',
);

// --- lift / cancel: state cleanup + single-finger restore ---
check(
  'pinch: pointerup and pointercancel both end the pointer (no stuck pinch state)',
  main3d.includes("window.addEventListener('pointerup', pinchEndPointer);")
    && main3d.includes("window.addEventListener('pointercancel', pinchEndPointer);"),
  'pointerup/pointercancel handlers missing',
);
check(
  'pinch: lifting to 1 finger restores single-finger drag for the remaining finger',
  main3d.includes('if (pinchPointers.size === 1)') && main3d.includes('dragBtn = p.button; lastX = p.x; lastY = p.y;'),
  'no single-finger restore',
);
check(
  'pinch: pinchPrevDist resets when fewer than 2 pointers remain',
  main3d.includes('if (pinchPointers.size < 2) pinchPrevDist = 0;'),
  'pinchPrevDist reset missing',
);

// --- CSS: canvas must not let the browser claim the gesture ---
check(
  'pinch: canvas has touch-action: none in index.html (else the browser takes over the pinch)',
  /canvas \{[^}]*touch-action: none;[^}]*\}/.test(indexHtml),
  'canvas touch-action missing in index.html',
);
check(
  'pinch: canvas has touch-action: none in 3d.html (kept identical to index.html)',
  /canvas \{[^}]*touch-action: none;[^}]*\}/.test(html3d),
  'canvas touch-action missing in 3d.html',
);

console.log(fail === 0 ? '\nALL OK' : `\n${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
