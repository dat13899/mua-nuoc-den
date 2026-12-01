// Self-check: H8 2.1 — chu noi xep hang theo cum neo (toi da 2 dong hien
// cung luc, dong thu 3 tro di cho theo luot, tat ca deu duoc hien roi bien).
// Chay: npx tsx scripts/check_floating_text.ts
// (Parent se noi vao chuoi `npm run check` sau khi merge.)
import assert from 'node:assert/strict';
import { ParticleSystem } from '../src/particles.ts';

const ps = new ParticleSystem(2400, 1800);
const visible = () => ps.floatingTexts.filter((t) => t.delay <= 0 && t.alpha > 0);

// 5 dong cung cum neo (nhu dau dem): chi 2 dong hien ngay.
for (let i = 0; i < 5; i++) ps.spawnFloatingText(`dong ${i}`, 1000, 900, '#ffffff', 12);
assert.equal(ps.floatingTexts.length, 5, 'du 5 dong trong hang cho');
assert.equal(visible().length, 2, 'toi da 2 dong hien cung luc luc moi spawn');
// 2 dong hien lech nhau theo chieu doc (slot).
const ys = ps.floatingTexts.filter((t) => t.delay <= 0).map((t) => t.y);
assert.equal(new Set(ys).size, 2, '2 dong hien phai o 2 muc y khac nhau');
assert.ok(Math.abs(ys[0] - ys[1]) >= 18, '2 dong lech nhau it nhat 18 don vi');
// Chay thoi gian: moi dong deu duoc hien roi bien mat, khong dong nao ket.
const everVisible = new Set<number>();
for (let s = 0; s < 60; s++) {
  ps.update(0.1);
  for (const t of ps.floatingTexts) if (t.delay <= 0 && t.alpha > 0) everVisible.add(t.id);
}
assert.equal(everVisible.size, 5, 'ca 5 dong deu duoc hien trong 6s');
assert.equal(ps.floatingTexts.length, 0, 'sau 6s khong con chu noi nao');
// Cum khac khong bi xep hang: 1 dong o xa van hien ngay.
ps.spawnFloatingText('xa', 100, 100, '#ffffff', 12);
assert.equal(visible().length, 1, 'chu o cum khac hien ngay, khong cho');

console.log('floating_text OK');
