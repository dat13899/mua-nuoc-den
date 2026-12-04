// Self-check Huong C phase 5 — CAN BANG + KIEM CHUNG CUOI.
// 1. GO het hieu ung Thuc tinh CU (mo lai khi khung len Lv.5 o phase 4):
//    Luc ban doi x2 / Hoa Cai lua xanh / Truong nay dan / M79 +25% no +
//    chum no phu / Set nhay 5 + vong xoay / Ban Ca Void Prism / Sung May
//    dan no R58. Nhanh Lv.5 moi da thay the — hieu ung cu chi cong don
//    (Luc B5: 4 vien thay 3; Ban Ca B5: 5 tia thay 3) hoac tang mien phi
//    cho nhanh A/C, hoac GHI DE lam yeu (Sung May A5: R100 -> R58).
//    Phun Dau "Blue Napalm" + 4 sung Hon chi co TEN cu, khong co code.
// 2. DPS don muc tieu tinh TU CODE (computeFrameStats + chi so goc):
//    moi duong pick thuan A/B/C (45 duong) khong yeu hon Lv.1 (ty le
//    >= 0,9 — dot/crowd/utility khong nam trong cong thuc nay, sim
//    mo hinh rieng) va khong vuot he cu toi da +30% (<= 2,91 = 2,24 x 1,3).
//    Sim thiet ke (npm run sim:weapon-c) van giu verdict 0 FLAG.
// 3. Sim dong bo nhan voi code (180/180 nhan giong nhau).
// 4. Mod vinh vien hien tom tat 1 dong o man tam dung.
// Chay: npx tsx scripts/check_weapon_c_p5.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { computeFrameStats } = await import('../src/frame_effects.ts');
const { WEAPON_FRAMES } = await import('../src/weapon_frames.ts');
const { WEAPON_DEFINITIONS } = await import('../src/weapons.ts');
const { FRAME_TO_WEAPON } = await import('../src/weapon_frames.ts');

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const gameSrc = read('src/game.ts');
const playerSrc = read('src/player.ts');
const bulletSrc = read('src/bullet.ts');
const weaponsSrc = read('src/weapons.ts');
const uiSrc = read('src/ui.ts');
const htmlSrc = read('index.html');
const simSrc = read('scripts/sim_weapon_roguelite.ts');
const framesSrc = read('src/weapon_frames.ts');

// --- 1. Hieu ung Thuc tinh cu: khong con code nao chay ---
{
  assert.ok(!playerSrc.includes('isAwakened'), 'player.ts: het moi ve isAwakened (ban doi / +25% no / lua xanh / nay dan / dan no cu)');
  assert.ok(!playerSrc.includes('isDragonBreath'), 'player.ts: het set isDragonBreath (Hoa Cai lua xanh cu)');
  assert.ok(!playerSrc.includes('bouncesLeft = 1'), 'player.ts: het set bouncesLeft (Truong nay dan cu)');
  assert.ok(!playerSrc.includes('explosiveRadius = 58'), 'player.ts: het dan no R58 cu (ghi de Sung May A5 R100)');
  assert.ok(!bulletSrc.includes('isDragonBreath'), 'bullet.ts: het field isDragonBreath');
  assert.ok(!gameSrc.includes('isAwakened'), 'game.ts: het moi ve isAwakened (Void Prism / Set nhay 5 / M79 chum no phu cu)');
  assert.ok(!gameSrc.includes('let prisms'), 'game.ts: het vong lap tia phu Void Prism (Ban Ca cu)');
  assert.ok(!gameSrc.includes('splitDmg'), 'game.ts: het dmg tach tia Void Prism (Ban Ca cu)');
  assert.ok(!gameSrc.includes('firstHit'), 'game.ts: het bien firstHit (chi phuc vu Void Prism)');
  assert.ok(!gameSrc.includes('isDragonBreath'), 'game.ts: het ve isDragonBreath (hitKind + dot lua cu)');
  assert.ok(!gameSrc.includes('chainTargets ?? ('), 'game.ts: het fallback nhay set cu (mac dinh phai la 3)');
  assert.ok(gameSrc.includes('frame?.chainTargets ?? 3'), 'game.ts: Set mac dinh nhay 3 con khi chua pick nhanh A');
  assert.ok(gameSrc.includes('frame?.chainVortex ?? false'), 'game.ts: vong xoay set chi tu Set A5');
  // Phase 5: dan no do nhanh khong double-dip (loai muc tieu truc tiep
  // khoi vu no cua chinh no) — M79 giu nguyen.
  assert.ok(bulletSrc.includes('explosiveFromFrame'), 'bullet.ts: phai co co explosiveFromFrame');
  assert.ok(playerSrc.includes('bullet.explosiveFromFrame = true'), 'player.ts: dan no nhanh (Sung May A / Set C5) phai set co');
  assert.ok(gameSrc.includes('excludeId'), 'game.ts: triggerExplosion phai co excludeId');
  assert.ok(gameSrc.includes('b.explosiveFromFrame ? zh.z.id : null'), 'game.ts: dan trung dich truyen excludeId khi la dan no nhanh');
  // isAwakened getter con lai o weapons.ts CHI la co danh dau Lv.5 (check p4
  // van assert), khong co hieu ung nao cua rieng no.
  assert.ok(weaponsSrc.includes('get isAwakened()'), 'weapons.ts: giu getter isAwakened lam co Lv.5');
  assert.ok(weaponsSrc.includes('GO HET o phase 5'), 'weapons.ts: comment ghi ro hieu ung cu da go');
}

// --- 2. Frame stats Lv.5: nhanh moi dung so, khong con hieu ung cu tron lan ---
{
  const pure = (id: string, branch: 'A' | 'B' | 'C') =>
    computeFrameStats(id as never, [1, 2, 3, 4].map((t) => `${id}-${branch}${t + 1}`));
  // Luc B5: 3 vien/phat (khong con x2 vien cu cong don thanh 4).
  assert.deepEqual(pure('LUC', 'B').extraShots, { chance: 1, count: 2 }, 'Luc B5: extraShots 3 vien/phat');
  assert.equal(pure('LUC', 'A').extraShots, null, 'Luc A5: khong co vien them mien phi');
  assert.equal(pure('LUC', 'C').extraShots, null, 'Luc C5: khong co vien them mien phi');
  // Sung May A5: dan no R100 + lua (khong con R58 cu ghi de); B5/C5: khong dan no.
  assert.equal(pure('SUNG_MAY', 'A').explosiveRounds?.radius, 100, 'Sung May A5: dan no R100');
  assert.equal(pure('SUNG_MAY', 'A').explosiveRounds?.fire, true, 'Sung May A5: dan no co lua');
  assert.equal(pure('SUNG_MAY', 'B').explosiveRounds, null, 'Sung May B5: khong dan no mien phi');
  assert.equal(pure('SUNG_MAY', 'C').explosiveRounds, null, 'Sung May C5: khong dan no mien phi');
  // Set: chi nhanh A moi nhay nhieu + vong xoay; B5/C5 khong co nhay 5 mien phi.
  assert.equal(pure('SET', 'A').chainTargets, 6, 'Set A5: nhay 6 con');
  assert.equal(pure('SET', 'A').chainVortex, true, 'Set A5: vong xoay set');
  assert.equal(pure('SET', 'B').chainTargets, null, 'Set B5: khong nhay them mien phi');
  assert.equal(pure('SET', 'B').chainVortex, false, 'Set B5: khong vong xoay mien phi');
  assert.equal(pure('SET', 'C').chainTargets, null, 'Set C5: khong nhay them mien phi');
  // Ban Ca: chi nhanh B moi co tia phu; A5/C5 khong co Void Prism mien phi.
  assert.deepEqual(pure('BAN_CA', 'B').sideBeam, { count: 3, dmgMult: 0.55 }, 'Ban Ca B5: 3 tia phu 55%');
  assert.equal(pure('BAN_CA', 'A').sideBeam, null, 'Ban Ca A5: khong tia phu mien phi');
  assert.equal(pure('BAN_CA', 'C').sideBeam, null, 'Ban Ca C5: khong tia phu mien phi');
  assert.equal(pure('BAN_CA', 'A').bossDmgMult, 2, 'Ban Ca A5: dmg vs boss x2 tong');
  // M79 A5: 3 no phu hen gio (tu nhanh) — khong con chum no phu cu cong don.
  assert.equal(pure('M79', 'A').secondaryExplosion?.count, 3, 'M79 A5: chum 3 no phu');
  assert.equal(pure('M79', 'B').secondaryExplosion, null, 'M79 B5: khong no phu mien phi');
  // Hoa Cai B5: dot 24/s (lua xanh moi) — khong con dot +20% cu.
  assert.equal(pure('HOA_CAI', 'B').dot.fire?.dps, 24, 'Hoa Cai B5: dot lua 24/s');
  // Truong A5: xuyen 4 (nhanh) + 1 goc = 5 con (khong con nay dan).
  assert.equal(pure('TRUONG', 'A').pierce, 4, 'Truong A5: pierce nhanh +4');
  // San C5 / Tia: bossDmg tong x2.
  assert.equal(pure('SAN', 'C').bossDmgMult, 2, 'San C5: dan bac vs boss x2 tong');
  // Y tuong 3 (2026-12-05): Coi B5 luon 2 qua + AoE x1,2; Voi A5 uot 15s;
  // Voi B5 xuyen +5 tong (1+1+1+2); Voi C5 khong ket nong.
  assert.deepEqual(pure('COI', 'B').extraShots, { chance: 1, count: 1 }, 'Coi B5: luon 2 qua/phat');
  assert.equal(pure('COI', 'B').aoeRadiusMult, 1.2, 'Coi B5: no rong x1,2');
  assert.equal(pure('VOI', 'A').wetDurationSec, 15, 'Voi A5: uot 15s');
  assert.equal(pure('VOI', 'B').pierce, 5, 'Voi B5: xuyen +5 (1+1+1+2)');
  assert.equal(pure('VOI', 'C').noJam, true, 'Voi C5: khong ket nong');
  // Y tuong 7 — Luoi: A rong luoi (aoeRadiusMult tich luy 1,25^2 x 1,3),
  // B giu lau (stun last-wins 5s o B5 + dmg 1,2), C toc ban/bang/nap.
  assert.equal(pure('LUOI', 'A').aoeRadiusMult, 1.25 * 1.25 * 1.3, 'Luoi A5: luoi rong x2,03');
  assert.equal(pure('LUOI', 'B').stun?.durationSec, 5, 'Luoi B5: giu 5s');
  assert.equal(pure('LUOI', 'B').dmgMult, 1.2, 'Luoi B5: dmg x1,2');
  assert.equal(pure('LUOI', 'C').noJam, true, 'Luoi C5: khong ket nong');
}

// --- 3. DPS don muc tieu tu CODE: 45 duong thuan, trong [0,9 ; 2,91] ---
// Cong thuc DPS ben = (bang x dmg/vien x so vien trung binh) / (thoi gian
// ban het bang + nap). Dot cong thang (uptime 100%). Xuyen/nhay/AoE/hieu
// ung crowd & utility KHONG tinh o day — sim mo hinh rieng (TB/Max).
{
  function sustainedDps(frameId: string, picks: string[]): number {
    const base = WEAPON_DEFINITIONS[FRAME_TO_WEAPON[frameId as never]];
    const s = computeFrameStats(frameId as never, picks);
    const mag = s.magSet ?? Math.max(1, Math.round(base.magazineSize * s.magMult + s.magAdd));
    const reload = s.reloadSet ?? base.reloadTime * s.reloadMult;
    const rof = base.fireRate * s.fireRateMult;
    const critFactor = 1 + (0.08 + s.critChanceAdd) * ((s.critMult ?? 1.85) - 1);
    const bulletsPerTrigger =
      base.bulletsPerShot * s.burstCount * (s.dualBarrel ? 2 : 1) +
      (s.extraShots ? s.extraShots.chance * s.extraShots.count : 0);
    // Set C "tu dien": trung binh cong moi-N-phat ((n-1+v)/n).
    const nthMult = s.everyNthShot ? ((s.everyNthShot.every - 1) + s.everyNthShot.value) / s.everyNthShot.every : 1;
    // M79 A: no phu trung lai muc tieu goc (+count x dmgMult).
    const seMult = s.secondaryExplosion ? 1 + s.secondaryExplosion.count * s.secondaryExplosion.dmgMult : 1;
    // Ban Ca C "tu luc" (fix phase 5): phai ngam THEM chargeSec sau hoi
    // chieu — chu ky toi uu moi phat = 1/rof + chargeSec, dmg x value.
    const csMult = s.chargedShot ? s.chargedShot.value : 1;
    const timePerTrigger = s.chargedShot ? 1 / rof + s.chargedShot.chargeSec : 1 / rof;
    const dmgPerTrigger = bulletsPerTrigger * base.damage * s.dmgMult * critFactor * nthMult * seMult * csMult;
    const triggersPerMag = mag / s.burstCount;
    const fireTime = triggersPerMag * timePerTrigger;
    const dotDps = Math.max(0, ...Object.values(s.dot).map((d) => d?.dps ?? 0));
    // M79 B lua nen: muc tieu dung trong lua chiu dps (cong nhu dot).
    // Dan no nhanh (Sung May A / Set C5): KHONG x2 don muc tieu nua —
    // phase 5 loai muc tieu truc tiep khoi vu no cua chinh no.
    const groundDps = s.groundFire?.dps ?? 0;
    return (dmgPerTrigger * triggersPerMag) / (fireTime + reload) + dotDps + groundDps;
  }
  const rows: string[] = [];
  let worst = '';
  let worstRatio = 0;
  for (const id of Object.keys(WEAPON_FRAMES)) {
    const lv1 = sustainedDps(id, []);
    for (const b of ['A', 'B', 'C'] as const) {
      const picks = [2, 3, 4, 5].map((t) => `${id}-${b}${t}`);
      const ratio = sustainedDps(id, picks) / lv1;
      rows.push(`${id}-${b}: x${ratio.toFixed(2)}`);
      assert.ok(ratio >= 0.9, `${id} nhanh ${b}: DPS Lv.5 don muc tieu x${ratio.toFixed(2)} < 0,9 — yeu hon Lv.1 (bay)`);
      assert.ok(ratio <= 2.91, `${id} nhanh ${b}: DPS Lv.5 don muc tieu x${ratio.toFixed(2)} > 2,91 — vuot he cu toi da x2,24 +30%`);
      if (ratio > worstRatio) { worstRatio = ratio; worst = `${id}-${b}`; }
    }
  }
  console.log(`  DPS don muc tieu Lv.5/Lv.1 (45 duong, tu code): ${rows.join(' | ')}`);
  console.log(`  Cao nhat: ${worst} x${worstRatio.toFixed(2)} (nguong <= 2,91)`);
}

// --- 4. Sim dong bo nhan voi code (180/180) ---
{
  const simLabels = [...simSrc.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
  const codeLabels = [...framesSrc.matchAll(/\['([^']+)', \[/g)].map((m) => m[1]);
  assert.equal(simLabels.length, 180, 'sim phai co 180 nhan pick');
  assert.equal(codeLabels.length, 180, 'code phai co 180 nhan pick');
  const simOnly = simLabels.filter((l) => !codeLabels.includes(l));
  const codeOnly = codeLabels.filter((l) => !simLabels.includes(l));
  assert.deepEqual(simOnly, [], `nhan chi co o sim: ${simOnly.join(' / ')}`);
  assert.deepEqual(codeOnly, [], `nhan chi co o code: ${codeOnly.join(' / ')}`);
}

// --- 5. Mod vinh vien: tom tat 1 dong o man tam dung ---
{
  assert.ok(htmlSrc.includes('pauseModsLine'), 'index.html: phai co #pauseModsLine o pause dialog');
  assert.ok(uiSrc.includes('MOD VĨNH VIỄN:'), 'ui.ts: pause hien dong MOD VINH VIEN');
  assert.ok(uiSrc.includes('pauseModsLine'), 'ui.ts: openPauseDialog render pauseModsLine');
  assert.ok(gameSrc.includes('this.meta.data.meta.permanentMods'), 'game.ts: pause truyen permanentMods tu meta');
}

// --- 6. Don sach chuoi he cu con sot (nguoi choi doc duoc) ---
{
  assert.ok(!gameSrc.includes('mua súng, nâng chỉ số súng'), 'game.ts: tip tui do het chuoi mua sung/nang chi so cu');
  assert.ok(!gameSrc.includes('mua súng, bùa'), 'game.ts: tip Hon het chuoi mua sung cu (gio la mo khung sung)');
  assert.ok(!htmlSrc.includes('Tiền mua súng'), 'index.html: cash-pill het chuoi mua sung cu');
  assert.ok(!htmlSrc.includes('nâng cấp súng bậc'), 'index.html: pause het chuoi nang cap sung cu');
  assert.ok(!htmlSrc.includes('1–8</kbd> / <kbd>Cuộn</kbd> Đổi súng'), 'index.html: doi sung chi con 1-6 (toi da 6 khung, Digit7/8 da bo)');
  assert.ok(gameSrc.includes('Súng mới nhận qua draft mỗi hoàng hôn'), 'game.ts: tip tui do noi dung luat draft moi');
}

// --- 7. Dan no nhanh khong de lai vung lua nen (chong vung lua vo han) ---
// Probe chay 17: Sung May MIX ap sat boss, TTK 20,6s vs sim 41,8s (DPS
// 682/s vs 336/s) — moi vien dan no de lai 1 vung lua 48 dps, addFireZone
// khong gop vung trung nhau nen ~10 vien/s chong ~50 vung len boss. Sim
// chi tinh dan no la sat thuong bay (crowd), khong tinh lua nen. M79 (dan
// no goc, khong tu nhanh) giu nguyen vung lua.
{
  assert.ok(
    gameSrc.includes('!isMiniHe && !b.explosiveFromFrame'),
    'game.ts: cho trung dan, dan no nhanh (explosiveFromFrame) khong de lai vung lua nen',
  );
  assert.ok(
    gameSrc.includes('b.explosiveRadius, b.damage, false, !b.explosiveFromFrame, true, false, b.frameId'),
    'game.ts: cho dan no het tam, dan no nhanh khong de lai vung lua nen',
  );
  // M79 (dan no goc) van de lai vung lua: no phu hen gio giu leaveFire=true.
  assert.ok(
    gameSrc.includes('this.triggerExplosion(p.x, p.y, p.radius, p.damage, false, true, true, false, p.frameId)'),
    'game.ts: no phu M79 giu nguyen vung lua',
  );
}

console.log('weapon_c_p5 OK');
