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

// Audit 4.9: o xay to hon, icon to hon + doi len tren, nen o toi dac.
// Fix text: o rong 38bu (truoc 30u) + don vi toi thieu bu=2.8 de gia doc duoc
// o moi co man, ke ca landscape (u=1.44).
assert.ok(game.includes('const bu = Math.max(o.unit, 2.8);'), 'Fix text: thanh xay co don vi toi thieu bu 2.8');
assert.ok(game.includes('const sw = Math.round(bu * 38);'), 'Fix text: o xay rong 38bu (truoc 30u)');
assert.ok(game.includes('const sh = Math.round(bu * 38);'), 'Fix text: o xay cao 38bu');
assert.ok(game.includes("ctx.fillStyle = sel ? 'rgba(242, 179, 90, 0.3)' : 'rgba(8, 7, 6, 0.85)';"), '4.9: nen o toi dac 0.85 (truoc 0.6)');
assert.ok(game.includes('ctx.translate(x + sw / 2, by + sh * 0.44);'), '4.9: icon doi len tren (0.44 thay 0.52) de gia o day khong de len icon');
assert.ok(game.includes('ctx.scale(bu / 2.7, bu / 2.7);'), 'Fix text: icon scale theo bu (truoc u/2.7)');
assert.ok(game.includes('const arrowW = Math.round(bu * 3) + 8;'), 'Betaui-palette: tru cho 2 mui ten truot (moi ben bu*3 + 8px khe) khi tinh cols');
assert.ok(game.includes('const cols = Math.max(3, Math.min(10, Math.floor((this.viewWidth - 32 - 2 * arrowW) / sw)));'), 'Fix text: min 3 cot (truoc 4) de portrait vua het man hinh, mui ten truot khong roi khoi man hinh');

// Fix text: gia trong o toi thieu 15px (truoc 11px), icon go/da to theo bu,
// icon bay can giua theo cy (truoc day tran khoi o o landscape).
assert.ok(!game.includes('Math.max(11, Math.round(u * 4.5))'), 'Fix text: khong con co gia 11px cu');
assert.ok(game.includes('Math.max(15, Math.round(bu * 5.5))'), 'Fix text: co gia toi thieu 15px, theo bu*5.5');
assert.ok(game.includes('drawResIcon(ctx, r, cx, cy - 4 * ipx, ipx);'), 'Fix text: icon bay can giua theo cy');

// Audit 4.13: an dong FPS khi mo menu xay (dong FPS de len o xay so 8).
assert.ok(game.includes('if (this.village.buildMode) return;'), '4.13: renderFpsLine phai an FPS khi buildMode mo');

console.log('build_bar OK');
