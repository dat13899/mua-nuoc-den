// Self-check: pass verify3 — kiem chung + va 3 wart nho (sau audit 2).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_verify3.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const uiSrc = fs.readFileSync(root + 'src/ui.ts', 'utf8');
const cssSrc = fs.readFileSync(root + 'src/style.css', 'utf8');

// Wart1: khung thoai Ba Ngoai doi len tren cum nut cham tren cam ung doc —
// khong de len joystick (trai) va cum nut phai (R/LUOT).
assert.ok(gameSrc.includes('// Fix verify3 wart1'), 'game.ts thieu fix verify3 wart1 (khung thoai doi len tren cum nut cham)');
assert.ok(gameSrc.includes("'.touch-joy'"), 'wart1: khung thoai phai do rect joystick (.touch-joy) de tranh');
assert.ok(gameSrc.includes("'.touch-act-reload'"), 'wart1: khung thoai phai do rect nut R (.touch-act-reload) de tranh');
assert.ok(gameSrc.includes("'.touch-act-dash'"), 'wart1: khung thoai phai do rect nut LUOT (.touch-act-dash) de tranh');
assert.ok(gameSrc.includes('sayBoxBottom'), 'wart1: phai tinh day khung thoai (sayBoxBottom) truoc khi doi len');
assert.ok(gameSrc.includes("tc.classList.contains('touch-visible')"), 'wart1: chi doi khung khi dieu khien cam ung dang hien');

// Wart2: khi dang xay tren cam ung doc, nut XAY doi sang mep phai (ngang tam
// nut BAN dang an) thay vi o goc trai-duoi de len o 1 cua hang o xay.
assert.ok(cssSrc.includes('Fix verify3 wart2'), 'style.css thieu fix verify3 wart2 (nut XAY khi dang xay)');
assert.ok(cssSrc.includes('body.build-mode #touchControls .touch-side'), 'wart2: phai doi cum nut phu (chi con XAY) khi build-mode');
assert.ok(cssSrc.includes('bottom: 246px'), 'wart2: cum XAY khi xay phai ngang tam nut BAN (bottom 246px)');

// Wart3: the chuong tinh la overlay-open — banner su kien + panel muc tieu
// an trong luc the hien, hien lai khi the an han (khong chong len nhau).
assert.ok(uiSrc.includes('Fix verify3 wart3'), 'ui.ts thieu fix verify3 wart3 (the chuong la overlay)');
assert.ok(uiSrc.includes("!this.chapterCard.hasAttribute('hidden')"), 'wart3: refreshOverlayLayer phai tinh the chuong dang hien vao overlay-open');
assert.ok(uiSrc.includes("card.removeAttribute('hidden');\n    // Fix verify3 wart3"), 'wart3: showChapterCard phai bao overlay ngay khi the hien');

// Cash: thuong tien giet quai phai la so nguyen — truoc day la so thuc
// (NIGHT_CASH_MULT 0.85 x LOC) nen pill tien hien "74.6625".
assert.ok(gameSrc.includes('Fix verify3 cash'), 'game.ts thieu fix verify3 cash (tien giet quai so thuc)');
assert.ok(gameSrc.includes('Math.round(NIGHT_CASH_MULT'), 'cash: thuong tien giet quai phai lam tron Math.round o nguon');

console.log('check_verify3: OK');
