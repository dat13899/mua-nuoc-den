// GĐ1 logic self-check (node, no browser): bundles src/survival.ts with
// esbuild and asserts the pure helpers + tuning math. Run: node scripts/check_phase1.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync } from 'node:fs';

const out = '/tmp/phase1-survival.mjs';
buildSync({
  entryPoints: ['src/survival.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const S = await import(out);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const { SURVIVAL, darknessAt, isNight, clockParts, clockLabel } = S;

// --- clock ---
check('start is Day 1 09:00', JSON.stringify(clockParts(540)) === '{"day":1,"hour":9,"minute":0}', JSON.stringify(clockParts(540)));
check('1440 min later is Day 2 09:00', JSON.stringify(clockParts(1980)) === '{"day":2,"hour":9,"minute":0}', JSON.stringify(clockParts(1980)));
check('label Day 1 09:00', clockLabel(540) === 'Ngày 1 | 09:00 ☀ Ban ngày', clockLabel(540));
check('label Day 1 23:30 night', clockLabel(1410) === 'Ngày 1 | 23:30 ☾ Đêm', clockLabel(1410));
check('isNight 22 true / 12 false', isNight(22) === true && isNight(12) === false, `${isNight(22)}/${isNight(12)}`);

// --- darkness curve ---
check('darkness noon = 0', darknessAt(12) === 0, darknessAt(12));
check('darkness midnight = 0.55', darknessAt(0) === 0.55, darknessAt(0));
check('darkness 03:00 = 0.55', darknessAt(3) === 0.55, darknessAt(3));
check('darkness 19:30 ~= 0.275', approx(darknessAt(19.5), 0.275), darknessAt(19.5));
check('darkness 05:30 ~= 0.275', approx(darknessAt(5.5), 0.275), darknessAt(5.5));
check('darkness 06:00 = 0', darknessAt(6) === 0, darknessAt(6));

// --- drains (per real second = per in-game minute) ---
const hungerSecs = 100 / SURVIVAL.hungerDrain; // ~840s = 14 game-hours
const thirstSecs = 100 / SURVIVAL.thirstDrain; // ~600s = 10 game-hours
const fatigueSecs = 100 / SURVIVAL.fatigueDrain; // ~960s = 16 game-hours
check('hunger lasts ~14 game-hours (840s)', approx(hungerSecs, 840, 1), hungerSecs);
check('thirst lasts ~10 game-hours (600s)', approx(thirstSecs, 600, 1), thirstSecs);
check('fatigue lasts ~16 game-hours (960s)', approx(fatigueSecs, 960, 1), fatigueSecs);
check('one empty stat kills in ~33 real min (2000s)', approx(100 / SURVIVAL.starveHealthDrain, 2000, 1), 100 / SURVIVAL.starveHealthDrain);

// --- combat ---
check('katana kills a zombie in 2 hits (50/25)', SURVIVAL.zombieHp / SURVIVAL.attackDamage === 2, SURVIVAL.zombieHp / SURVIVAL.attackDamage);
check('zombie bites 10 dmg / 1.2s => ~8.3 dps', approx(SURVIVAL.zombieAttackDamage / SURVIVAL.zombieAttackCooldown, 8.333, 0.01), SURVIVAL.zombieAttackDamage / SURVIVAL.zombieAttackCooldown);
check('player outruns shambler (4.2 walk > 2.2 chase)', SURVIVAL.walkSpeed > SURVIVAL.zombieChaseSpeed, `${SURVIVAL.walkSpeed} vs ${SURVIVAL.zombieChaseSpeed}`);
check('night chase 2.2*1.18 ~= 2.6', approx(SURVIVAL.zombieChaseSpeed * SURVIVAL.zombieNightSpeedMult, 2.596, 0.01), SURVIVAL.zombieChaseSpeed * SURVIVAL.zombieNightSpeedMult);
check('run 6.5 > night chase 2.6', SURVIVAL.runSpeed > SURVIVAL.zombieChaseSpeed * SURVIVAL.zombieNightSpeedMult, SURVIVAL.runSpeed);

// --- pickups / counts ---
check('40 zombies + 12 food + 12 water', SURVIVAL.zombieCount === 40 && SURVIVAL.foodCount === 12 && SURVIVAL.waterCount === 12, `${SURVIVAL.zombieCount}/${SURVIVAL.foodCount}/${SURVIVAL.waterCount}`);
check('food +30 hunger, water +40 thirst', SURVIVAL.foodRestore === 30 && SURVIVAL.waterRestore === 40, `${SURVIVAL.foodRestore}/${SURVIVAL.waterRestore}`);

unlinkSync(out);
console.log(fail === 0 ? '\nALL OK' : `\n${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
