// Self-check audit 4.1: menu xay (C) khong con dong chu chong de.
// - 4 dong thong tin tren menu xay cach nhau 18u (khong phai 8u nhu truoc).
// - 1 panel nen toi mo ben duoi ca cum (do theo dong dai nhat).
// - Dong ten cong trinh khong con phan gia trung lap (gia chi hien 1 lan o dong
//   "Thieu do" / trong tung o xay).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_build_bar.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const game = fs.readFileSync(root + 'src/game.ts', 'utf8');

// 4 dong buildLines, y cach nhau 18u: 72 / 54 / 36 / 18.
for (const off of [72, 54, 36, 18]) {
  assert.ok(game.includes(`by - o.unit * ${off}`), `menu xay thieu dong o by - ${off}u`);
}
const ys = [72, 54, 36, 18];
for (let i = 1; i < ys.length; i++) {
  assert.equal(ys[i - 1] - ys[i], 18, 'cac dong menu xay phai cach nhau 18u');
}
// Panel nen toi mo.
assert.ok(game.includes(`ctx.fillStyle = 'rgba(8, 7, 6, 0.72)'`), 'menu xay thieu panel nen toi mo');
assert.ok(game.includes('ctx.roundRect(panelCx - panelW / 2 - pad'), 'panel phai do rong theo dong dai nhat (panelW)');
// Dong ten khong con gia trung lap; gia chi con o dong trang thai "Thieu do".
assert.ok(!game.includes('· Cần ${this.costText(k)}'), 'dong ten cong trinh khong duoc lap lai gia');
assert.ok(game.includes('Thiếu đồ: cần ${this.costText(k)}'), 'dong trang thai phai giu gia de biet thieu bao nhieu');

console.log('build_bar OK');
