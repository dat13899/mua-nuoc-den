// Self-check: pass verify3 — kiem chung + va 3 wart nho (sau audit 2).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_verify3.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const uiSrc = fs.readFileSync(root + 'src/ui.ts', 'utf8');
const cssSrc = fs.readFileSync(root + 'src/style.css', 'utf8');

// H0: wart1 + wart2 da MOOT — dieu khien cam ung da xoa han (khong con
// joystick/cum nut cham de khung thoai/panel xay phai tranh).

// Wart3: the chuong tinh la overlay-open — banner su kien + panel muc tieu
// an trong luc the hien, hien lai khi the an han (khong chong len nhau).
assert.ok(uiSrc.includes('Fix verify3 wart3'), 'ui.ts thieu fix verify3 wart3 (the chuong la overlay)');
assert.ok(uiSrc.includes("!this.chapterCard.hasAttribute('hidden')"), 'wart3: refreshOverlayLayer phai tinh the chuong dang hien vao overlay-open');
assert.ok(uiSrc.includes("card.removeAttribute('hidden');\n    // Fix verify3 wart3"), 'wart3: showChapterCard phai bao overlay ngay khi the hien');

// Cash: thuong tien giet quai phai la so nguyen — truoc day la so thuc
// (NIGHT_CASH_MULT 0.5 x LOC) nen pill tien hien so thap phan neu khong lam tron.
assert.ok(gameSrc.includes('Fix verify3 cash'), 'game.ts thieu fix verify3 cash (tien giet quai so thuc)');
assert.ok(gameSrc.includes('Math.round(NIGHT_CASH_MULT'), 'cash: thuong tien giet quai phai lam tron Math.round o nguon');

console.log('check_verify3: OK');
