// V0: khoa muc tieu leo thang vo tan (M1-M3) + do tin cay cua sim.
// Sim la trong tai: so cuoi cung chot bang sim_vo_tan.ts, khong chot bang tinh tay.
// V1 se mo rong check nay: khoa hang so game code (spawner/bigupdate/rogue_night)
// phai khop PROPOSED_PARAMS; V2/V3 them khoa vung map + roster.
import fs from 'node:fs';
import { nightCountMult, nightHpMult } from '../src/rogue_night';
import { endlessDmgCost, endlessDmgMult } from '../src/bigupdate';
import {
  BASELINE_PARAMS, PROPOSED_PARAMS, PROFILES, voTanPool, voTanSim,
  WAVE_TARGET_GOOD, WAVE_TARGET_GOOD_STRETCH, WAVE_TARGET_FAIR, POOL_GROWTH_MAX,
  RATIO_MIN_GOOD, RATIO_MIN_GOOD_W20, RATIO_MIN_FAIR,
} from './sim_vo_tan';

const fails: string[] = [];
function ok(cond: boolean, msg: string): void { if (!cond) fails.push(msg); }
function close(a: number, b: number, tol: number): boolean { return Math.abs(a - b) <= b * tol; }

// --- 1. Sim tai hien dung bang baseline cua plan §1.1 (so that, khong doan) ---
ok(close(voTanPool(10, BASELINE_PARAMS), 286096, 0.01), `baseline pool wave10=${voTanPool(10, BASELINE_PARAMS)}, muon ~286096`);
ok(close(voTanPool(12, BASELINE_PARAMS), 527489, 0.01), `baseline pool wave12=${voTanPool(12, BASELINE_PARAMS)}, muon ~527489`);
ok(close(voTanPool(15, BASELINE_PARAMS), 1075303, 0.01), `baseline pool wave15=${voTanPool(15, BASELINE_PARAMS)}, muon ~1075303`);
{
  const rows = voTanSim(PROFILES[1], BASELINE_PARAMS); // gioi
  const wall = rows.find((r) => r.ratio < 1)?.wave ?? -1;
  ok(wall === 12, `baseline tuong (gioi) o wave ${wall}, muon 12`);
  const r12 = rows.find((r) => r.wave === 12)!;
  ok(close(r12.ratio, 0.78, 0.03), `baseline ti le wave12 (gioi)=${r12.ratio.toFixed(2)}, muon ~0,78`);
}

// --- 2. So de xuat chot V0 (sim la trong tai) ---
ok(PROPOSED_PARAMS.countStepAfter10 === 5, `(a) countStepAfter10=${PROPOSED_PARAMS.countStepAfter10}, muon 5`);
ok(PROPOSED_PARAMS.hpFreezeWave === 10, `(b) hpFreezeWave=${PROPOSED_PARAMS.hpFreezeWave}, muon 10`);
ok(PROPOSED_PARAMS.forgeStepAfter8 === 0.10, `(c) forgeStepAfter8=${PROPOSED_PARAMS.forgeStepAfter8}, muon 0,10`);
ok(PROPOSED_PARAMS.forgeCostStepAfter8 === 50, `(c) forgeCostStepAfter8=${PROPOSED_PARAMS.forgeCostStepAfter8}, muon 50`);
ok(PROPOSED_PARAMS.nightGrowthAfter10 === 0.15, `(d) nightGrowthAfter10=${PROPOSED_PARAMS.nightGrowthAfter10}, muon 0,15`);

// --- 3. Muc tieu M1/M2/M3 voi so de xuat ---
{
  const good = voTanSim(PROFILES[1], PROPOSED_PARAMS);
  const fair = voTanSim(PROFILES[0], PROPOSED_PARAMS);
  const r15 = good.find((r) => r.wave === WAVE_TARGET_GOOD)!;
  const r20 = good.find((r) => r.wave === WAVE_TARGET_GOOD_STRETCH)!;
  const r12f = fair.find((r) => r.wave === WAVE_TARGET_FAIR)!;
  ok(r15.ratio >= RATIO_MIN_GOOD, `M1: gioi wave15 ti le ${r15.ratio.toFixed(2)} < ${RATIO_MIN_GOOD}`);
  ok(r20.ratio >= RATIO_MIN_GOOD_W20, `M1 mo rong: gioi wave20 ti le ${r20.ratio.toFixed(2)} < ${RATIO_MIN_GOOD_W20}`);
  ok(r12f.ratio >= RATIO_MIN_FAIR, `M2: kha wave12 ti le ${r12f.ratio.toFixed(2)} < ${RATIO_MIN_FAIR}`);
  const maxGrowth = Math.max(...good.filter((r) => r.wave > 10).map((r) => r.growth ?? 0));
  ok(maxGrowth <= POOL_GROWTH_MAX, `M3: pool tang lon nhat sau w10 +${(maxGrowth * 100).toFixed(1)}% > +${POOL_GROWTH_MAX * 100}%`);
  const avgGrowth = Math.pow(r15.pool / good[0].pool, 1 / 5) - 1;
  ok(avgGrowth <= POOL_GROWTH_MAX, `M3: pool tang tb wave10->15 +${(avgGrowth * 100).toFixed(1)}% > +${POOL_GROWTH_MAX * 100}%`);
  console.log(`check_vo_tan: OK (gioi w15 ${r15.ratio.toFixed(2)}, w20 ${r20.ratio.toFixed(2)}; kha w12 ${r12f.ratio.toFixed(2)}; pool tang lon nhat +${(maxGrowth * 100).toFixed(1)}%, tb +${(avgGrowth * 100).toFixed(1)}%)`);
}

// --- 4. V1: game code phai cai dung so de xuat (so that, khong chi sim noi) ---
{
  const root = new URL('..', import.meta.url).pathname;
  const spawnerSrc = fs.readFileSync(root + 'src/spawner.ts', 'utf8');
  const rogueSrc = fs.readFileSync(root + 'src/rogue_night.ts', 'utf8');
  const bigSrc = fs.readFileSync(root + 'src/bigupdate.ts', 'utf8');
  ok(spawnerSrc.includes('46 + 7 * 20 + (this.currentWave - 10) * 5'), '(a) spawner.ts thieu cong thuc count sau wave 10 (+5/wave)');
  ok(spawnerSrc.includes('Math.min(Math.max(0, this.currentWave - 3), 7) * 0.1'), '(b) spawner.ts thieu dong bang he so mau o wave 10');
  ok(/LATE_WAVE_START = 10/.test(rogueSrc), '(d) rogue_night.ts thieu LATE_WAVE_START = 10');
  ok(/LATE_WAVE_GROWTH = 0\.15/.test(rogueSrc), '(d) rogue_night.ts thieu LATE_WAVE_GROWTH = 0.15');
  ok(/ENDLESS_DMG_PER_STEP_AFTER_8 = 0\.10/.test(bigSrc), '(c) bigupdate.ts thieu ENDLESS_DMG_PER_STEP_AFTER_8 = 0.10');
  ok(/ENDLESS_DMG_COST_STEP_AFTER_8 = 50/.test(bigSrc), '(c) bigupdate.ts thieu ENDLESS_DMG_COST_STEP_AFTER_8 = 50');
  // So that bang ham that: dem 1-10 giu nguyen, sau wave 10 giam toc.
  ok(nightCountMult(3) === 1.5 && close(nightHpMult(3), 1.3, 0.001), `dem 3 doi: count=${nightCountMult(3)}, hp=${nightHpMult(3)}`);
  ok(close(nightCountMult(10), 3.25, 0.001) && close(nightHpMult(10), 2.35, 0.001), `dem 10 doi: count=${nightCountMult(10)}, hp=${nightHpMult(10)}`);
  ok(close(nightCountMult(15), 3.4375, 0.001) && close(nightHpMult(15), 2.4625, 0.001), `dem 15 sai: count=${nightCountMult(15)}, hp=${nightHpMult(15)}`);
  ok(close(nightCountMult(20), 3.625, 0.001) && close(nightHpMult(20), 2.575, 0.001), `dem 20 sai: count=${nightCountMult(20)}, hp=${nightHpMult(20)}`);
  ok(endlessDmgCost({ dmgBonus: 8 } as never) === 1300, `gia ren lan 9 (da ren 8) = ${endlessDmgCost({ dmgBonus: 8 } as never)}, muon 1300`);
  ok(endlessDmgCost({ dmgBonus: 9 } as never) === 1350, `gia ren lan 10 (da ren 9) = ${endlessDmgCost({ dmgBonus: 9 } as never)}, muon 1350`);
  ok(close(endlessDmgMult({ dmgBonus: 9 } as never), 1.74, 0.001), `nhan ren x9 = ${endlessDmgMult({ dmgBonus: 9 } as never)}, muon 1,74`);
  ok(close(endlessDmgMult({ dmgBonus: 12 } as never), 2.04, 0.001), `nhan ren x12 = ${endlessDmgMult({ dmgBonus: 12 } as never)}, muon 2,04`);
}

if (fails.length) { console.error('check_vo_tan: FAIL\n- ' + fails.join('\n- ')); process.exit(1); }
