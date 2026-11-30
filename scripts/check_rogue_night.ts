// Self-check GĐ5: sự kiện đêm roguelite + phước/nguyền đầu đêm + cấp hiểm +
// khó dần theo đêm (module thuần src/rogue_night.ts + nối vào night_omens).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_rogue_night.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  NIGHT_EVENT_EFFECTS,
  NIGHT_BLESSING_IDS,
  NIGHT_BLESSING_DEFS,
  pickBlessings,
  nightCountMult,
  nightHpMult,
  nightSpeedMult,
  dangerHpMult,
  dangerDmgMult,
  dangerHonMult,
  honForKill,
  rogueZombieDamage,
} from '../src/rogue_night';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);

// 1. Bảng hiệu quả sự kiện đêm: đủ 8 sự kiện (7 cũ + DEM_YEN mới).
assert.equal(Object.keys(NIGHT_EVENT_EFFECTS).length, 8, 'phai co 8 su kien dem');
assert.equal(NIGHT_EVENT_EFFECTS.TRANG_MAU.countMult, 1.5, 'trang mau: quai +50%');
assert.equal(NIGHT_EVENT_EFFECTS.TRANG_MAU.honMult, 2, 'trang mau: Hon gap doi');
assert.equal(NIGHT_EVENT_EFFECTS.SUONG.visionMult, 0.7, 'suong mu: tam nhin -30%');
assert.equal(NIGHT_EVENT_EFFECTS.SUONG.sightRange, 300, 'suong mu: quai nhin gan hon (440 -> 300)');
assert.equal(NIGHT_EVENT_EFFECTS.TRIEU_CUONG.swimSpeedMult, 1.15, 'trieu cuong: quai boi nhanh hon 15%');
assert.equal(NIGHT_EVENT_EFFECTS.DEM_YEN.countMult, 0.7, 'dem yen: quai -30%');
assert.equal(NIGHT_EVENT_EFFECTS.NONE.countMult, 1, 'dem thuong: khong doi so quai');
for (const ev of Object.keys(NIGHT_EVENT_EFFECTS)) {
  const e = NIGHT_EVENT_EFFECTS[ev as keyof typeof NIGHT_EVENT_EFFECTS];
  assert.ok(e.countMult > 0 && e.honMult > 0 && e.visionMult > 0 && e.sightRange > 0 && e.swimSpeedMult > 0, `${ev}: he so phai duong`);
}

// 2. Phước/nguyền: đúng 12, mỗi cái có 1 lợi + 1 hại (ít nhất 1 cần gạt > 1/bonus > 0 và 1 cần gạt < 1).
assert.equal(NIGHT_BLESSING_IDS.length, 12, 'phai co 12 phuoc/nguyen');
for (const id of NIGHT_BLESSING_IDS) {
  const d = NIGHT_BLESSING_DEFS[id];
  assert.ok(d.name && d.tag && d.desc, `${id}: thieu ten/tag/mo ta`);
  const e = d.effects;
  const benefit =
    e.damageMult > 1 || e.fireRateMult > 1 || e.moveSpeedMult > 1 || e.maxHpBonus > 0 || e.maxHpMult > 1 ||
    e.visionMult > 1 || e.fearMult < 1 || e.honMult > 1 || e.dmgTakenMult < 1;
  const drawback =
    e.damageMult < 1 || e.fireRateMult < 1 || e.moveSpeedMult < 1 || e.maxHpMult < 1 ||
    e.zombieCountMult > 1 || e.zombieDmgMult > 1 || e.zombieSpeedMult > 1 || e.zombieHpMult > 1 || e.dmgTakenMult > 1;
  assert.ok(benefit, `${id}: phuoc phai co loi`);
  assert.ok(drawback, `${id}: phuoc phai co hai`);
  assert.ok(!Object.values(e).some((v) => typeof v !== 'number' || !Number.isFinite(v)), `${id}: he so phai la so huu han`);
}
// Chọn 3 khác nhau; rand gieo hạt cho kết quả ổn định.
const three = pickBlessings(3, () => 0.5);
assert.equal(three.length, 3, 'chon 3 phuoc');
assert.equal(new Set(three).size, 3, '3 phuoc phai khac nhau');
const seeded = pickBlessings(3, () => 0.25);
assert.deepEqual(pickBlessings(3, () => 0.25), seeded, 'cung hat giong thi cung ket qua');
assert.equal(pickBlessings(99, () => 0.5).length, 12, 'xin nhieu hon 12 thi chi tra 12');

// 3. Khó dần theo đêm: tuyến tính, đêm 1 hệ số 1, đêm sau cộng thêm.
assert.equal(nightCountMult(1), 1, 'dem 1: so quai x1');
assert.equal(nightCountMult(2), 1.25, 'dem 2: so quai +25%');
assert.equal(nightCountMult(3), 1.5, 'dem 3: so quai +50%');
assert.equal(nightHpMult(2), 1.15, 'dem 2: mau quai +15%');
assert.equal(nightHpMult(3), 1.3, 'dem 3: mau quai +30%');
assert.equal(nightSpeedMult(2), 1.05, 'dem 2: toc quai +5%');
assert.equal(nightSpeedMult(3), 1.1, 'dem 3: toc quai +10%');
assert.equal(nightCountMult(0), 1, 'wave <= 0 kep ve 1');

// 4. Cấp hiểm: +5% máu/sát thương, +10% Hồn mỗi cấp.
assert.equal(dangerHpMult(0), 1, 'cap hiem 0: khong doi');
assert.equal(dangerHpMult(2), 1.1, 'cap hiem 2: mau +10%');
assert.equal(dangerDmgMult(3), 1.15, 'cap hiem 3: sat thuong +15%');
assert.equal(dangerHonMult(3), 1.3, 'cap hiem 3: Hon +30%');

// 5. Hồn rơi: gốc × cấp hiểm × trăng máu × phước, tối thiểu 1.
assert.equal(honForKill(1, 0, false), 1, 'quai thuong dem thuong: 1 Hon');
assert.equal(honForKill(1, 0, true), 2, 'quai thuong dem trang mau: 2 Hon');
assert.equal(honForKill(5, 2, true, 1.25), 15, 'quai manh, cap hiem 2, trang mau, phuoc san hon: 5*1.2*2*1.25=15');
assert.equal(honForKill(20, 1, false), 22, 'boss cap hiem 1: 20*1.1=22');
assert.equal(honForKill(1, 0, false, 0.5), 1, 'Hon toi thieu 1');

// 6. Sát thương quái gây ra: gốc × cấp hiểm × phước, tối thiểu 1.
assert.equal(rogueZombieDamage(14, 0), 14, 'sat thuong goc khong doi khi cap hiem 0');
assert.equal(rogueZombieDamage(14, 2), 15, 'cap hiem 2: 14*1.1=15.4 lam tron 15');
assert.equal(rogueZombieDamage(14, 0, 1.1, 1.15), 18, 'phuoc long gan + mau lieu: 14*1.1*1.15=17.71 lam tron 18');
assert.equal(rogueZombieDamage(14, 0, 1, 0.85), 12, 'phuoc da sat: 14*0.85=11.9 lam tron 12');
assert.equal(rogueZombieDamage(1, 0, 1, 0.1), 1, 'sat thuong toi thieu 1');

// 7. Nối type: DEM_YEN phải có trong NightEvent + nhãn ở night_omens.ts.
const omens = read('src/night_omens.ts');
must(omens, /'DEM_YEN'/, 'night_omens.ts thieu DEM_YEN trong NightEvent');
must(omens, /DEM_YEN: 'ĐÊM YÊN'/, 'night_omens.ts thieu nhan DEM_YEN');

console.log('rogue_night OK');
