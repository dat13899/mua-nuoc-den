// Self-check P6 SpriteCook — cong thuc lam lanh ngay/dem (day_cycle.ts).
// Run: node --import ./scripts/ts-resolve.mjs scripts/check_sprite_cook_light.ts
import assert from 'node:assert/strict';
import { DayCycle, coolK, coolColor, shadowFactor, darknessAt, coolKAt } from '../src/day_cycle.ts';
import { cooledSkyAt } from '../src/river_backdrop.ts';

const eq = (a: readonly number[], b: readonly number[], msg: string) =>
  assert.deepEqual([...a], [...b], msg);

// --- Ham thuan tuy ---
assert.equal(coolK(0), 0, 'k=0 luc trua (darkness 0)');
assert.equal(coolK(0.08), 0, 'k=0 khi darkness <= 0.08');
assert.equal(coolK(0.64), 1, 'k=1 luc nua dem (darkness 0.64)');
assert.ok(coolK(0.3) > 0.3 && coolK(0.3) < 0.4, 'k hoang hon ~0.34 (moc 0.38 bai tuyet)');
assert.ok(coolK(0.2) < coolK(0.3) && coolK(0.3) < coolK(0.5), 'k don dieu tang theo darkness');
eq(coolColor([200, 100, 50], 0), [200, 100, 50], 'k=0: mau goc khong doi');
const approx = (a: readonly number[], b: readonly number[], msg: string) => {
  assert.equal(a.length, b.length, msg);
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${msg} [${i}]: ${v} != ${b[i]}`));
};
eq(shadowFactor(0), [0.56, 0.62, 0.74], 'shadow factor moc dau');
approx(shadowFactor(1), [0.66, 0.74, 0.92], 'shadow factor moc cuoi');
// Mau trang lam lanh toi da: van trang xanh, B > G > R.
{
  const c = coolColor([255, 255, 250], 1);
  assert.equal(c[2], 255, 'kenh B bao hoa o 255');
  assert.ok(c[2] > c[1] && c[1] > c[0], 'lanh xanh: B > G > R');
  assert.ok(c[0] >= 220 && c[0] <= 228, 'R sau lam lanh ~224');
}
assert.equal(darknessAt(0.25), 0, 'darknessAt trua = 0');
assert.equal(darknessAt(0.75), 0.64, 'darknessAt nua dem = 0.64');
assert.equal(darknessAt(0), 0.34, 'darknessAt binh minh = 0.34');
assert.equal(coolKAt(0.25), 0, 'coolKAt trua = 0');
assert.equal(coolKAt(0.75), 1, 'coolKAt nua dem = 1');

// --- State DayCycle: grade/amb cuoi = cong thuc tren keyframe ---
const d = new DayCycle(100, 0.25);
const at = (t: number) => {
  d.time01 = t;
  d.update(0);
  const s = d.state;
  return { grade: [s.gradeR, s.gradeG, s.gradeB], amb: [s.ambR, s.ambG, s.ambB], k: s.coolK, dark: s.darkness };
};
// Trua: pixel-perfect — grade bang dung keyframe goc.
{
  const s = at(0.25);
  eq(s.grade, [255, 255, 250], 'trua: grade = keyframe goc (k=0)');
  assert.equal(s.k, 0, 'trua: coolK = 0');
}
// Binh minh: bot do-nau so voi keyframe cu [255,205,178].
{
  const s = at(0);
  eq(s.grade, [236, 202, 192], 'binh minh: grade theo cong thuc');
  eq(s.amb, [31, 18, 36], 'binh minh: amb theo shadow ramp');
}
// Chieu: k=0 (darkness 0.08) nen grade khong doi.
{
  const s = at(0.42);
  eq(s.grade, [255, 222, 188], 'chieu: grade = keyframe goc (k=0)');
}
// Chap toi: bot do-nau so voi keyframe cu [255,208,170] (huong sua audit 1).
{
  const s = at(0.5);
  eq(s.grade, [240, 206, 182], 'chap toi: grade theo cong thuc');
  eq(s.amb, [30, 19, 35], 'chap toi: amb theo shadow ramp');
  assert.ok(s.grade[0] < 255 && s.grade[2] > 170, 'chap toi: bot do, tang xanh');
}
// Nua dem: lanh xanh do duoc (B > R ro), giu do toi cua dem.
{
  const s = at(0.75);
  eq(s.grade, [130, 152, 219], 'nua dem: grade theo cong thuc');
  eq(s.amb, [4, 9, 33], 'nua dem: amb theo shadow ramp');
  assert.ok(s.grade[2] - s.grade[0] >= 60, 'dem lanh xanh: B - R >= 60');
  assert.equal(s.k, 1, 'nua dem: coolK = 1');
}
// Quet ca ngay: gia tri huu han, trong khoang.
for (let i = 0; i <= 100; i++) {
  const s = at(i / 100);
  for (const v of [...s.grade, ...s.amb]) assert.ok(Number.isFinite(v) && v >= 0 && v <= 255);
  assert.ok(s.k >= 0 && s.k <= 1);
  assert.ok(s.dark >= 0 && s.dark <= 0.64);
}
// --- Backdrop dong bo: troi lam lanh theo cung k voi grade trong map ---
{
  // Trua k=0: troi bang dung SKY_KEYS goc.
  const [top, bot] = cooledSkyAt(0.25);
  eq(top, [79, 143, 216], 'troi trua: top = SKY_KEYS goc (k=0)');
  eq(bot, [196, 226, 240], 'troi trua: horizon = SKY_KEYS goc (k=0)');
  // Nua dem k=1: troi lanh hon (bot B-R van lon, giu lanh xanh).
  const [nt, nb] = cooledSkyAt(0.75);
  eq(nt, [11, 16, 41], 'troi dem: top theo cong thuc');
  eq(nb, [29, 40, 73], 'troi dem: horizon theo cong thuc');
  // Chap toi: horizon bot do-cam so voi SKY_KEYS goc [232,90,48].
  const [dt, db] = cooledSkyAt(0.5);
  eq(dt, [60, 41, 77], 'troi chap toi: top theo cong thuc');
  eq(db, [211, 93, 59], 'troi chap toi: horizon theo cong thuc');
  // Binh minh: horizon bot do-cam so voi SKY_KEYS goc [240,128,80].
  const [at, ab] = cooledSkyAt(0);
  eq(at, [73, 88, 136], 'troi binh minh: top theo cong thuc');
  eq(ab, [215, 129, 96], 'troi binh minh: horizon theo cong thuc');
}
console.log('check_sprite_cook_light: OK (grade theo cong thuc, trua pixel-perfect, dem lanh xanh B-R>=60)');
