import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ1 logic self-check (node, no browser): bundles src/survival.ts with
// esbuild and asserts the pure helpers + tuning math. Run: node scripts/check_phase1.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { writeFileSync, unlinkSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'phase1-survival.mjs');
buildSync({
  entryPoints: ['src/survival.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const S = await import(__checkFileURL(out).href);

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
check('label Day 1 09:00', clockLabel(540) === 'Ngày 1 | 09:00 Ban ngày', clockLabel(540));
check('label Day 1 23:30 night', clockLabel(1410) === 'Ngày 1 | 23:30 Đêm', clockLabel(1410));
check('no sun/moon/block glyphs in labels', !/[☀☾█░]/.test(clockLabel(540) + clockLabel(1410)), clockLabel(540));
check('isNight 22 true / 12 false', isNight(22) === true && isNight(12) === false, `${isNight(22)}/${isNight(12)}`);

// --- darkness curve ---
check('darkness noon = 0', darknessAt(12) === 0, darknessAt(12));
check('darkness midnight = 0.55', darknessAt(0) === 0.55, darknessAt(0));
check('darkness 03:00 = 0.55', darknessAt(3) === 0.55, darknessAt(3));
check('darkness 19:30 ~= 0.275', approx(darknessAt(19.5), 0.275), darknessAt(19.5));
check('darkness 05:30 ~= 0.275', approx(darknessAt(5.5), 0.275), darknessAt(5.5));
check('darkness 06:00 = 0', darknessAt(6) === 0, darknessAt(6));

// --- day length (GĐ2: Zomboid default 1 real hour = 1 game day) ---
check('1 real second = 0.4 game-minutes', approx(SURVIVAL.minPerRealSec, 0.4), SURVIVAL.minPerRealSec);
check('day length = 3600 real seconds', SURVIVAL.dayLengthRealSec === 3600, SURVIVAL.dayLengthRealSec);
check('1440 game-min / 0.4 = 3600 real sec per day', approx(SURVIVAL.minutesPerDay / SURVIVAL.minPerRealSec, 3600), SURVIVAL.minutesPerDay / SURVIVAL.minPerRealSec);

// --- drains (per GAME minute; real seconds = game-min / 0.4) ---
const hungerGameMin = 100 / SURVIVAL.hungerDrainPerMin; // 1440 game-min = 24 game-hours (fix-balance: was 840 = 14h)
const thirstGameMin = 100 / SURVIVAL.thirstDrainPerMin; // 1920 = 32 game-hours (fix-balance: was 600 = 10h)
const fatigueGameMin = 100 / SURVIVAL.fatigueDrainPerMin; // 960 = 16 game-hours
check('hunger lasts 24 game-hours (1440 game-min)', approx(hungerGameMin, 1440, 1), hungerGameMin);
check('thirst lasts 32 game-hours (1920 game-min)', approx(thirstGameMin, 1920, 1), thirstGameMin);
check('fatigue lasts 16 game-hours (960 game-min)', approx(fatigueGameMin, 960, 1), fatigueGameMin);
check('hunger lasts 3600 real sec at 0.4 min/s', approx(hungerGameMin / SURVIVAL.minPerRealSec, 3600, 1), hungerGameMin / SURVIVAL.minPerRealSec);
check('thirst lasts 4800 real sec', approx(thirstGameMin / SURVIVAL.minPerRealSec, 4800, 1), thirstGameMin / SURVIVAL.minPerRealSec);
check('one empty stat kills in ~33.3 game-hours (5000 real s)', approx(100 / (SURVIVAL.starveHpPerHour / 60) / SURVIVAL.minPerRealSec, 5000, 1), 100 / (SURVIVAL.starveHpPerHour / 60) / SURVIVAL.minPerRealSec);

// --- combat ---
check('katana kills a zombie in 2 hits (50/25)', SURVIVAL.zombieHp / SURVIVAL.attackDamage === 2, SURVIVAL.zombieHp / SURVIVAL.attackDamage);
check('zombie bites 10 dmg / 1.2s => ~8.3 dps', approx(SURVIVAL.zombieAttackDamage / SURVIVAL.zombieAttackCooldown, 8.333, 0.01), SURVIVAL.zombieAttackDamage / SURVIVAL.zombieAttackCooldown);
check('player outruns shambler (4.2 walk > 2.2 chase)', SURVIVAL.walkSpeed > SURVIVAL.zombieChaseSpeed, `${SURVIVAL.walkSpeed} vs ${SURVIVAL.zombieChaseSpeed}`);
check('night chase 2.2*1.18 ~= 2.6', approx(SURVIVAL.zombieChaseSpeed * SURVIVAL.zombieNightSpeedMult, 2.596, 0.01), SURVIVAL.zombieChaseSpeed * SURVIVAL.zombieNightSpeedMult);
check('run 6.5 > night chase 2.6', SURVIVAL.runSpeed > SURVIVAL.zombieChaseSpeed * SURVIVAL.zombieNightSpeedMult, SURVIVAL.runSpeed);

// --- pickups / counts ---
check('200 zombies + 12 food + 12 water', SURVIVAL.zombieCount === 200 && SURVIVAL.foodCount === 12 && SURVIVAL.waterCount === 12, `${SURVIVAL.zombieCount}/${SURVIVAL.foodCount}/${SURVIVAL.waterCount}`);
check('food +30 hunger, water +40 thirst', SURVIVAL.foodRestore === 30 && SURVIVAL.waterRestore === 40, `${SURVIVAL.foodRestore}/${SURVIVAL.waterRestore}`);

unlinkSync(out);
console.log(fail === 0 ? '\nALL OK' : `\n${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
