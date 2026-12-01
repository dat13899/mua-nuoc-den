// V0: khoa muc tieu leo thang vo tan (M1-M3) + do tin cay cua sim.
// Sim la trong tai: so cuoi cung chot bang sim_vo_tan.ts, khong chot bang tinh tay.
// V1 mo rong: khoa hang so game code (spawner/bigupdate/rogue_night) phai khop
// PROPOSED_PARAMS; V2-1 them khoa vung map (dinh nghia + placer + noi day);
// V3 them khoa roster.
import fs from 'node:fs';
import { nightCountMult, nightHpMult, dangerHpMult } from '../src/rogue_night';
import { endlessDmgCost, endlessDmgMult } from '../src/bigupdate';
import {
  BASELINE_PARAMS, PROPOSED_PARAMS, PROFILES, voTanPool, voTanSim,
  WAVE_TARGET_GOOD, WAVE_TARGET_GOOD_STRETCH, WAVE_TARGET_FAIR, POOL_GROWTH_MAX,
  RATIO_MIN_GOOD, RATIO_MIN_GOOD_W20, RATIO_MIN_FAIR,
} from './sim_vo_tan';
import { voTanMoney, LOC_PER_LEVEL } from './sim_vo_tan_money';
import {
  SECTOR_DEFS, SECTOR_ZONE_LEVEL, SECTOR_ZONE_R, placeSectors, sectorFloodZones, pickWetPointInRect, pickPointInRect,
  type SectorRect, type SectorWorldInfo,
} from '../src/sectors';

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

// --- 3b. R-A#2: danger — thue mau tang dan theo wave + assert khoa danger ---
// Truoc R-A#2: danger 10 mo tuong o wave 10 cho ca kha (0,79) lan gioi
// (0,91) trong khi danger 0 kha khong co tuong toi wave 20, va check nay
// co 0 dong nhac "danger". Sau ramp wave/15: gioi danger 10 het tuong toi
// wave 20, kha danger 10 wave 12 = 0,91 (>= 0,9), wave 10 mem tu 0,79 -> 0,89
// (van mo tuong o wave 10 cho kha — xoa han can thue mau wave 10 <= +6%,
// tuc danger gan nhu khong co tac dung nua, nen khong ep; ghi nhan o day).
{
  ok(close(dangerHpMult(10, 10), 1 + 0.5 * (10 / 15), 0.001), `R-A#2 danger 10 wave 10 = ${dangerHpMult(10, 10).toFixed(3)}, muon ~1,333 (ramp 10/15)`);
  ok(close(dangerHpMult(10, 12), 1.32, 0.001), `R-A#2 danger 10 wave 12 = ${dangerHpMult(10, 12).toFixed(3)}, muon 1,32 (ramp 0,8 x ham 0,8)`);
  ok(close(dangerHpMult(10, 15), 1.25, 0.001), `R-A#2 danger 10 wave 15 = ${dangerHpMult(10, 15).toFixed(3)}, muon 1,25 (san 50% nhu cu)`);
  ok(close(dangerHpMult(10, 20), 1.25, 0.001), `R-A#2 danger 10 wave 20 = ${dangerHpMult(10, 20).toFixed(3)}, muon 1,25`);
  ok(close(dangerHpMult(2, 10), 1 + 0.1 * (10 / 15), 0.001), `R-A#2 danger 2 wave 10 = ${dangerHpMult(2, 10).toFixed(3)}, muon ~1,067 (ramp 10/15)`);
  ok(close(dangerHpMult(10, 5), 1 + 0.5 * (5 / 15), 0.001), `R-A#2 danger 10 wave 5 = ${dangerHpMult(10, 5).toFixed(3)}, muon ~1,167 (ramp 5/15)`);
  const good10 = voTanSim(PROFILES[1], PROPOSED_PARAMS, 20, 10);
  const fair10 = voTanSim(PROFILES[0], PROPOSED_PARAMS, 20, 10);
  const good5 = voTanSim(PROFILES[1], PROPOSED_PARAMS, 20, 5);
  const fair5 = voTanSim(PROFILES[0], PROPOSED_PARAMS, 20, 5);
  const wall = (rows: { wave: number; ratio: number }[]): number => rows.find((r) => r.ratio < 1)?.wave ?? -1;
  const at = (rows: { wave: number; ratio: number }[], w: number): number => rows.find((r) => r.wave === w)!.ratio;
  ok(at(good10, 15) >= 1.0, `R-A#2 gioi danger 10 wave 15 ti le ${at(good10, 15).toFixed(2)} < 1,0`);
  ok(at(fair10, 12) >= 0.9, `R-A#2 kha danger 10 wave 12 ti le ${at(fair10, 12).toFixed(2)} < 0,9`);
  ok(wall(good10) === -1, `R-A#2 gioi danger 10 van mo tuong o wave ${wall(good10)} (truoc: wave 10)`);
  ok(at(fair10, 10) >= 0.85, `R-A#2 kha danger 10 wave 10 ti le ${at(fair10, 10).toFixed(2)} < 0,85 (truoc 0,79)`);
  ok(at(fair5, 12) >= 0.9, `R-A#2 kha danger 5 wave 12 ti le ${at(fair5, 12).toFixed(2)} < 0,9`);
  ok(wall(good5) === -1, `R-A#2 gioi danger 5 van mo tuong o wave ${wall(good5)} (truoc: wave 10)`);
  console.log(`check_vo_tan: R-A#2 danger OK (d10 gioi wall=${wall(good10) === -1 ? 'khong co' : wall(good10)}, w15 ${at(good10, 15).toFixed(2)}; d10 kha w10 ${at(fair10, 10).toFixed(2)}, w12 ${at(fair10, 12).toFixed(2)}; d5 kha w12 ${at(fair5, 12).toFixed(2)})`);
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

// --- 5. V2-1: dinh nghia 5 vung + luoi flood zone phu kin rect ---
{
  ok(SECTOR_DEFS.length === 5, `so vung=${SECTOR_DEFS.length}, muon 5`);
  const nights = SECTOR_DEFS.map((d) => d.unlockNight);
  ok(JSON.stringify(nights) === JSON.stringify([5, 10, 15, 20, 30]), `moc mo=${nights.join('/')}, muon 5/10/15/20/30`);
  ok(new Set(SECTOR_DEFS.map((d) => d.id)).size === 5, 'id vung trung nhau');
  ok(SECTOR_DEFS.every((d) => d.name.length > 0 && d.blurb.length > 0), 'vung thieu ten/blurb');
  // Muc zone phai ngap ca go cao nhat tren map (~0.95): do sau toi thieu > 0.12.
  ok(SECTOR_ZONE_LEVEL - 0.95 > 0.12, `zone level ${SECTOR_ZONE_LEVEL} khong du ngap go 0.95`);
  let totalZones = 0;
  for (const d of SECTOR_DEFS) {
    const rect: SectorRect = { x: 0, y: 0, w: d.w, h: d.h };
    const zones = sectorFloodZones(rect);
    totalZones += zones.length;
    // Diem xa tam zone nhat trong rect la goc rect: cach tam gan nhat
    // 0.5*sqrt(sx^2+sy^2) (sx,sy <= 300) -> phai <= 0.545*r de boost day.
    const nx = Math.max(1, Math.ceil(d.w / 300));
    const ny = Math.max(1, Math.ceil(d.h / 300));
    const worst = 0.5 * Math.hypot(d.w / nx, d.h / ny);
    ok(worst <= 0.545 * SECTOR_ZONE_R, `vung ${d.id}: goc rect cach tam zone ${worst.toFixed(0)} > ${(0.545 * SECTOR_ZONE_R).toFixed(0)} (boost khong day)`);
  }
  ok(totalZones <= 60, `tong zone=${totalZones} > 60 (nang rebuild nuoc)`);
}

// --- 6. V2-1: placer vung ben vung qua 200 the gioi gia (lang ngau nhien) ---
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
{
  const W = 4800;
  const H = 3600;
  const VR = 1056;
  let minDry = 1;
  let shrunk = 0;
  let placedTotal = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const rnd = mulberry32(seed);
    const village = {
      x: 1296 + rnd() * (3504 - 1296),
      y: 1476 + rnd() * (2304 - 1476),
      r: VR,
    };
    const lake = { x: 600 + rnd() * 3600, y: 400 + rnd() * 2800 };
    // Phan bo that: nha cum quanh go lang (tren go, trong r+200); POI quan
    // trong rai rac (SHRINE/GAUGE/BOAT/BENCH/SURVIVOR...). POI nho
    // (NOTE/CACHE/LANTERN) khong co trong the gioi gia vi chung khong chan
    // dat vung (xem rectBlocked o game.ts + khoa §7).
    const critPois: { x: number; y: number }[] = [];
    for (let i = 0; i < 7; i++) {
      let px = 0;
      let py = 0;
      do { px = 100 + rnd() * 4600; py = 100 + rnd() * 3400; } while (Math.hypot(px - village.x, py - village.y) < 400);
      critPois.push({ x: px, y: py });
    }
    const houses: SectorRect[] = [];
    for (let i = 0; i < 20; i++) {
      const a = rnd() * Math.PI * 2;
      const d = (0.45 + rnd() * 0.55) * (village.r + 200);
      houses.push({ x: village.x + Math.cos(a) * d, y: village.y + Math.sin(a) * d, w: 120, h: 90 });
    }
    const isDry = (x: number, y: number): boolean => {
      const riverY = 2200 + 150 * Math.sin(x * 0.001);
      if (y > riverY && y < riverY + 420) return false;
      if (Math.hypot(x - lake.x, y - lake.y) < 300) return false;
      return true;
    };
    const info: SectorWorldInfo = {
      worldW: W,
      worldH: H,
      village,
      isDry,
      rectBlocked: (r) => {
        const cx = Math.max(r.x, Math.min(village.x, r.x + r.w));
        const cy = Math.max(r.y, Math.min(village.y, r.y + r.h));
        if (Math.hypot(cx - village.x, cy - village.y) < village.r + 120) return true;
        if (critPois.some((q) => q.x > r.x - 80 && q.x < r.x + r.w + 80 && q.y > r.y - 80 && q.y < r.y + r.h + 80)) return true;
        if (houses.some((hs) => hs.x < r.x + r.w + 40 && hs.x + hs.w > r.x - 40 && hs.y < r.y + r.h + 40 && hs.y + hs.h > r.y - 40)) return true;
        return false;
      },
    };
    const placed = placeSectors(info);
    placedTotal += placed.length;
    ok(placed.length === 5, `seed ${seed}: chi dat duoc ${placed.length}/5 vung`);
    for (let i = 0; i < placed.length; i++) {
      const r = placed[i].rect;
      ok(r.x >= 60 && r.y >= 60 && r.x + r.w <= W - 60 && r.y + r.h <= H - 60, `seed ${seed}: vung ${placed[i].def.id} ra ngoai bien`);
      const cx = Math.max(r.x, Math.min(village.x, r.x + r.w));
      const cy = Math.max(r.y, Math.min(village.y, r.y + r.h));
      ok(Math.hypot(cx - village.x, cy - village.y) >= village.r + 120, `seed ${seed}: vung ${placed[i].def.id} chong go lang`);
      for (let j = i + 1; j < placed.length; j++) {
        const b = placed[j].rect;
        const overlap = r.x < b.x + b.w + 80 && r.x + r.w + 80 > b.x && r.y < b.y + b.h + 80 && r.y + r.h + 80 > b.y;
        ok(!overlap, `seed ${seed}: vung ${placed[i].def.id} chong ${placed[j].def.id}`);
      }
      let dry = 0;
      let n = 0;
      for (let y = r.y + 60; y < r.y + r.h; y += 120) for (let x = r.x + 60; x < r.x + r.w; x += 120) { n++; if (isDry(x, y)) dry++; }
      const dryFrac = n ? dry / n : 0;
      if (dryFrac < minDry) minDry = dryFrac;
      ok(dryFrac >= 0.3, `seed ${seed}: vung ${placed[i].def.id} kho chi ${(dryFrac * 100).toFixed(0)}% < 30%`);
      if (r.w < placed[i].def.w) shrunk++;
    }
  }
  ok(placedTotal === 1000, `tong vung dat 200 seed = ${placedTotal}, muon 1000`);
  console.log(`check_vo_tan: vung dat 200 seed OK (dat ${placedTotal}/1000, kho thap nhat ${(minDry * 100).toFixed(0)}%, thu nho ${shrunk} vung)`);
}

// --- 7. V2-1: game.ts noi day vung (text lock) ---
{
  const root = new URL('..', import.meta.url).pathname;
  const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
  ok(gameSrc.includes("from './sectors'"), 'game.ts chua import sectors');
  ok(gameSrc.includes('this.sectors = placeSectors({'), 'game.ts chua dat vung luc setup run');
  ok(gameSrc.includes('delta.floodZones.push(...zs)'), 'game.ts chua nap zone ngap cua vung');
  ok(gameSrc.includes('this.checkSectorUnlocks();'), 'game.ts chua goi mo vung o chieu toi');
  ok(gameSrc.includes('d.waterDirty = true;'), 'mo vung chua danh dau waterDirty (nuoc khong rut)');
  ok(gameSrc.includes('mở đêm'), 'tin chan vung khoa chua co ten vung + dem mo');
  ok(gameSrc.includes("this.sectorZones.has(sc.def.id)"), 'minimap chua ve vung khoa');
  ok(gameSrc.includes("q.kind === 'SHRINE'"), 'rectBlocked phai chi chan POI quan trong (SHRINE/GAUGE/BOAT/SKIFF/BENCH/SURVIVOR), khong chan NOTE/CACHE/LANTERN');
}

// --- 8. V2-2: diem spawn uot trong rect + noi day POI/spawn ---
{
  const rect: SectorRect = { x: 1000, y: 2000, w: 1200, h: 600 };
  // Song chay ngang giua rect: uot khi y trong [2200, 2400]
  const isWet = (x: number, y: number): boolean => y >= 2200 && y <= 2400;
  const rnd = mulberry32(7);
  let n = 0;
  for (let i = 0; i < 200; i++) {
    const p = pickWetPointInRect(rect, isWet, 1000, 1500, 520, rnd);
    if (!p) continue;
    n++;
    ok(p.x >= rect.x && p.x < rect.x + rect.w && p.y >= rect.y && p.y < rect.y + rect.h, `diem spawn ra ngoai rect (${p.x},${p.y})`);
    ok(isWet(p.x, p.y), `diem spawn (${p.x},${p.y}) khong uot`);
    ok(Math.hypot(p.x - 1000, p.y - 1500) >= 520, `diem spawn cach nguoi choi < 520`);
  }
  ok(n > 100, `chi chon duoc ${n}/200 diem spawn uot (song rong 200px trong rect 600px)`);
  ok(pickWetPointInRect(rect, () => false, 1000, 1500, 520, mulberry32(1)) === null, 'khong co nuoc ma van tra diem spawn');
  const small: SectorRect = { x: 1400, y: 2100, w: 400, h: 400 };
  ok(pickWetPointInRect(small, isWet, 1600, 2300, 520, mulberry32(2)) === null, 'nguoi choi giua song, moi diem uot deu < 520 ma van tra diem');
  // Fallback diem kho: trong rect + cach nguoi choi; null khi rect qua nho so voi minDist
  {
    const rnd2 = mulberry32(11);
    let m = 0;
    for (let i = 0; i < 200; i++) {
      const p = pickPointInRect(rect, 1000, 1500, 520, rnd2);
      if (!p) continue;
      m++;
      ok(p.x >= rect.x && p.x < rect.x + rect.w && p.y >= rect.y && p.y < rect.y + rect.h, 'diem kho fallback ra ngoai rect');
      ok(Math.hypot(p.x - 1000, p.y - 1500) >= 520, 'diem kho fallback cach nguoi choi < 520');
    }
    ok(m > 150, `fallback chi chon duoc ${m}/200 diem`);
    ok(pickPointInRect(small, 1600, 2300, 520, mulberry32(3)) === null, 'rect nho hon minDist ma van tra diem');
  }
  const root = new URL('..', import.meta.url).pathname;
  const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
  const spawnerSrc = fs.readFileSync(root + 'src/spawner.ts', 'utf8');
  const chaptersSrc = fs.readFileSync(root + 'src/delta_chapters.ts', 'utf8');
  const renderSrc = fs.readFileSync(root + 'src/delta_render.ts', 'utf8');
  ok(gameSrc.includes('this.pickSectorSpawnPoint(p)'), 'spawnPicker chua boc huong spawn vung moi');
  ok(gameSrc.includes('this.spawnSectorContents(sc)'), 'mo vung chua sinh POI + tai nguyen');
  ok(gameSrc.includes("'baican-wreck'"), 'Bai Can chua co xac ghe (CACHE)');
  ok(gameSrc.includes("'hoden-cache'"), 'Ho Den chua co ruong den (BIG_CACHE)');
  ok(gameSrc.includes("kind: 'BIG_CACHE'"), 'game.ts chua dung kind BIG_CACHE');
  ok(gameSrc.includes('parallax.trees.push'), 'cay moi trong vung chua them vao parallax.trees (se khong ve)');
  ok(spawnerSrc.includes('get bossStillPending'), 'spawner.ts chua co getter bossStillPending');
  ok(chaptersSrc.includes("'BIG_CACHE'"), 'PoiKind chua co BIG_CACHE');
  ok(renderSrc.includes("case 'BIG_CACHE'"), 'renderPoi chua ve BIG_CACHE');
}

// --- 9. V2-3: Ben Phu xay + 2 thuong nhan (text lock) ---
{
  const root9 = new URL('..', import.meta.url).pathname;
  const gameSrc = fs.readFileSync(root9 + 'src/game.ts', 'utf8');
  const renderSrc = fs.readFileSync(root9 + 'src/delta_render.ts', 'utf8');
  ok(gameSrc.includes('benPhuBuilt'), 'game.ts chua co co benPhuBuilt');
  ok(gameSrc.includes('benPhuVendors'), 'game.ts chua co danh sach sap benPhuVendors');
  ok(gameSrc.includes('tryBenPhuBuild'), 'game.ts chua co tryBenPhuBuild');
  ok(gameSrc.includes('placeBenPhuVendors'), 'game.ts chua co placeBenPhuVendors');
  ok(gameSrc.includes('this.player.cash < 300 || v.wood < 10'), 'gia xay Ben Phu khong dung $300 + 10 go');
  ok(gameSrc.includes('this.player.cash -= 300'), 'xay Ben Phu chua tru $300');
  ok(gameSrc.includes('v.wood -= 10'), 'xay Ben Phu chua tru 10 go');
  ok(gameSrc.includes("v.vendorKind === 'TRE' ? 10 : 13"), 'gia sap khong dung tre $10 / dau $13');
  ok(gameSrc.includes('XÂY BẾN PHỤ ($300 + 10 GỖ)'), 'thieu prompt xay Ben Phu');
  ok(gameSrc.includes('MUA BÓ TRE $10'), 'thieu prompt mua tre Ben Phu');
  ok(gameSrc.includes('MUA CAN DẦU $13'), 'thieu prompt mua dau Ben Phu');
  ok(renderSrc.includes("role === 'VENDOR'"), 'drawVillager chua co role VENDOR');
  ok(gameSrc.includes('vendorKind'), 'render case 46 chua phan biet sap VENDOR');
  ok(gameSrc.includes('this.benPhuBuilt = false'), 'startNewRun chua reset benPhuBuilt');
  ok(gameSrc.includes('this.benPhuVendors = null'), 'startNewRun chua reset benPhuVendors');
  ok(gameSrc.includes("dot(v.x, v.y, '#f0c040', s)"), 'minimap chua ve dot sap Ben Phu');
}

// --- 10. V2-4: 2 mieu (text lock) ---
{
  const root10 = new URL('..', import.meta.url).pathname;
  const gameSrc = fs.readFileSync(root10 + 'src/game.ts', 'utf8');
  const renderSrc = fs.readFileSync(root10 + 'src/delta_render.ts', 'utf8');
  const chaptersSrc = fs.readFileSync(root10 + 'src/delta_chapters.ts', 'utf8');
  const worldSrc = fs.readFileSync(root10 + 'src/delta_world.ts', 'utf8');
  ok(chaptersSrc.includes("'RUINED_SHRINE'"), 'PoiKind chua co RUINED_SHRINE');
  ok(chaptersSrc.includes("'GROVE_SHRINE'"), 'PoiKind chua co GROVE_SHRINE');
  ok(worldSrc.includes("poi.kind !== 'RUINED_SHRINE'"), 'findInteractable chua giu mieu da trung tu tuong tac duoc');
  ok(gameSrc.includes('shrineBuff'), 'game.ts chua co shrineBuff');
  ok(gameSrc.includes('shrineBuffNight'), 'game.ts chua co shrineBuffNight');
  ok(gameSrc.includes('mieuOfferNight'), 'game.ts chua co mieuOfferNight');
  ok(gameSrc.includes('groveOfferNight'), 'game.ts chua co groveOfferNight');
  ok(gameSrc.includes('damageMult: 1.1'), 'phuoc mieu nho khong dung danh manh +10%');
  ok(gameSrc.includes("'rungduoc-shrine'"), 'Rung Duoc chua co mieu nho');
  ok(gameSrc.includes("'mieuhoang-shrine'"), 'Mieu Hoang chua co mieu do');
  ok(gameSrc.includes('TRÙNG TU MIẾU ($500 + 10 GỖ)'), 'thieu prompt trung tu mieu');
  ok(gameSrc.includes('CÚNG MIẾU (10 HỒN → $60)'), 'thieu prompt cung mieu Hoang');
  ok(gameSrc.includes('CÚNG MIẾU NHỎ (5 HỒN → ĐÁNH MẠNH +10% ĐÊM NAY)'), 'thieu prompt cung mieu nho');
  ok(gameSrc.includes('this.player.cash < 500 || v.wood < 10'), 'gia trung tu mieu khong dung $500 + 10 go');
  ok(gameSrc.includes('this.meta.data.meta.hon -= 10'), 'cung mieu Hoang chua tru 10 Hon');
  ok(gameSrc.includes('this.player.cash += 60'), 'cung mieu Hoang chua cong $60');
  ok(gameSrc.includes('this.meta.data.meta.hon -= 5'), 'cung mieu nho chua tru 5 Hon');
  ok(gameSrc.includes('this.shrineBuffNight = this.nightNumber'), 'cung mieu nho chua ghi dem phuoc');
  ok(gameSrc.includes('this.groveOfferNight = this.nightNumber'), 'cung mieu nho chua chot 1 lan/ngay');
  ok(gameSrc.includes('this.mieuOfferNight = this.nightNumber'), 'cung mieu Hoang chua chot 1 lan/ngay');
  ok(renderSrc.includes("case 'RUINED_SHRINE'"), 'renderPoi chua ve RUINED_SHRINE');
  ok(renderSrc.includes("case 'GROVE_SHRINE'"), 'renderPoi chua ve GROVE_SHRINE');
  ok(gameSrc.includes('c.shrine === shrine'), 'cache nightBlessingEffects chua tinh shrineBuff');
  ok(gameSrc.includes('this.shrineBuff = null'), 'startNewRun chua reset shrineBuff');
}

// --- 11. V2-5: khoa cung vung chua mo + bat bien tien M6 (cau truc + muc tieu surplus) ---
{
  const root11 = new URL('..', import.meta.url).pathname;
  const gameSrc = fs.readFileSync(root11 + 'src/game.ts', 'utf8');
  // Khoa cung: chan BUOC VAO vung chua mo trong keepOutOfDeepWater, bat ke do sau
  // diem cu (lim = depthAt(diem cu) cho phep loi vao neu diem tiep can da ngap
  // do quang zone tran ra ngoai rect — probe V2-5 bat duoc 1 seed di lot).
  ok(gameSrc.includes('const secNew = sectorAt(this.sectors, p.x, p.y);'), 'thieu khoa cung secNew trong keepOutOfDeepWater');
  ok(gameSrc.includes("if (secNew && !sectorAt(this.sectors, x0, y0) && this.sectorZones.has(secNew.def.id))"), 'khoa cung chua chan dung buoc vao (diem cu ngoai, diem moi trong)');
  ok(gameSrc.includes('Nước còn sâu — ${secNew.def.name} mở đêm ${secNew.def.unlockNight}'), 'khoa cung chua bao ten vung + dem mo');
  // Xuong (hasSkiff) van duoc qua vung khoa (thiet ke §6.3): early return phai dung TRUOC secNew.
  const skiffIdx = gameSrc.indexOf('this.hasSkiff || this.raftT > 0');
  const secNewIdx = gameSrc.indexOf('const secNew = sectorAt(this.sectors, p.x, p.y);');
  ok(skiffIdx !== -1 && secNewIdx !== -1 && skiffIdx < secNewIdx, 'hasSkiff phai bypass truoc khoa cung');
  // Mo vung chay TRUOC startNextWave trong khoi chap toi (huong spawn moi ap dung ngay dem do).
  const duskIdx = gameSrc.indexOf('checkSectorUnlocks()');
  const waveIdx = gameSrc.indexOf('startNextWave()', duskIdx);
  ok(duskIdx !== -1 && waveIdx !== -1 && waveIdx > duskIdx, 'checkSectorUnlocks phai chay truoc startNextWave');
  // M6: sink/faucet theo dung moc dem + muc tieu surplus dem 20 <= +$10.000.
  // Audit 5 (A#2/A#11): sim cu bo qua Loc (+6%/cap, max +90%) nen so dem 20
  // +$8.107 la thieu — thang du that la +$19.960 (Loc sau DPS) / +$29.236
  // (Loc truoc). Sau khi dua Loc vao sim (mac dinh 'after'), siet decay
  // (5/dem)^2,75 -> ^3,25, them sink lap lai (gia dan +4%/dem tu dem 6, phi
  // sua tho +$10/dem sau dem 5) va dua kingBonus qua decay:
  // gioi dem 20 (co sink + cung mieu) = +$3.769 -> DAT muc tieu <= +$10.000.
  // Moc dem 10 moi: +$15.836, CHUA DAT muc +$10.000 — khoa tam o <= $16.000
  // (muc chat nhat dat duoc) de chong hoi quy, CHO USER CHOT LAI chu khong
  // tu doi muc tieu thanh 10000 khi chua dat.
  // R-A#5: giam Loc +6% -> +5%/cap (toi da +75%) — duong Loc 'before' dem 20
  // tu +$12.662 ve +$9.843 (DAT); duong 'after' dem 20 +$3.709 -> +$2.382
  // (van dat, van duong); dem 1-5 khong doi +$6.234 (LOC=0 o dem 5 duong
  // 'after'). Bien mong (+$157) — sim co dinh hat giong nen so nay on dinh,
  // neu doi tham so sim khac thi check se bao lai de quyet tiep.
  const base = { killRate: 1, withSinks: true, withMieuOffer: true, collectRate: 1 };
  ok(voTanMoney(3, base).sinks === 0, 'song toi dem 3 sink phai = $0');
  ok(voTanMoney(5, base).sinks === 300, 'song toi dem 5 sink phai = $300 (Ben Phu)');
  ok(voTanMoney(12, base).sinks === 300, 'song toi dem 12 sink phai = $300');
  ok(voTanMoney(20, base).sinks === 800, 'song toi dem 20 sink phai = $800 (Ben Phu + Mieu)');
  ok(voTanMoney(30, base).sinks === 800, 'song toi dem 30 sink phai = $800');
  ok(voTanMoney(19, base).faucet === 0, 'truoc dem 20 faucet mieu phai = $0');
  ok(voTanMoney(20, base).faucet === 60, 'dem 20 faucet mieu phai = $60');
  ok(voTanMoney(30, base).faucet === 660, 'dem 30 faucet mieu phai = $660 (11 ngay x $60)');
  ok(voTanMoney(20, { ...base, withSinks: false }).sinks === 0, 'tat sink thi sinks phai = $0');
  ok(voTanMoney(20, { ...base, withMieuOffer: false }).faucet === 0, 'tat cung mieu thi faucet phai = $0');
  ok(voTanMoney(20, base).surplus <= 10000, `M6: gioi dem 20 thang du phai <= +$10.000, do ${voTanMoney(20, base).surplus}`);
  // A#11: khoa them moc dem 10 — TAM o muc dat duoc (+$15.836 -> <= $16.000),
  // muc tieu +$10.000 CHUA DAT, cho user chot lai (xem comment M6 o tren).
  ok(voTanMoney(10, base).surplus <= 16000, `M6 dem 10: thang du tam khoa <= +$16.000 (muc tieu +$10.000 chua dat), do ${voTanMoney(10, base).surplus}`);
  ok(voTanMoney(5, base).surplus <= 7000, `M6: dem 1-5 khong duoc pha (thang du dem 5 ~+$6.234), do ${voTanMoney(5, base).surplus}`);
  // A#2: Loc phai anh huong sim — duong 'before' (max Loc som) thang du cao
  // hon han duong 'after' o dem 20 (kiem chung Loc co trong sim).
  ok(voTanMoney(20, { ...base, locMode: 'before' }).surplus > voTanMoney(20, { ...base, locMode: 'after' }).surplus, 'Loc phai co trong sim: duong before thang du phai cao hon after');
  ok(voTanMoney(20, { ...base, locMode: 'none' }).surplus < voTanMoney(20, { ...base, locMode: 'after' }).surplus, 'Loc phai co trong sim: khong Loc thang du phai thap hon co Loc');
  // R-A#5: khoa them duong Loc-truoc dem 20 <= +$10.000 (Loc +5%/cap) +
  // khoa dong bo game/sim/UI o 0,05. Duong 'after' dem 20 van duong
  // (+$2.382, truoc +$3.709) va dem 1-5 khong doi (+$6.234).
  ok(voTanMoney(20, { ...base, locMode: 'before' }).surplus <= 10000, `R-A#5 M6: gioi dem 20 duong Loc-truoc thang du phai <= +$10.000, do ${voTanMoney(20, { ...base, locMode: 'before' }).surplus}`);
  ok(voTanMoney(20, base).surplus > 0, `R-A#5 duong Loc-sau dem 20 khong duoc am sau khi siet Loc, do ${voTanMoney(20, base).surplus}`);
  ok(LOC_PER_LEVEL === 0.05, `R-A#5 LOC_PER_LEVEL sim = ${LOC_PER_LEVEL}, muon 0,05`);
  ok(gameSrc.includes('attrs.LOC * 0.05'), 'R-A#5 game.ts cashGain chua dung LOC * 0,05');
  const charSrc = fs.readFileSync(root11 + 'src/character.ts', 'utf8');
  ok(charSrc.includes("'+5% tiền nhặt được'"), 'R-A#5 mo ta Loc trong character.ts chua doi +5%');
}

if (fails.length) { console.error('check_vo_tan: FAIL\n- ' + fails.join('\n- ')); process.exit(1); }
