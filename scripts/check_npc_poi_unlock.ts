// P3+P4 check — NPC/POI mo dan: chuoi quest U0-U10 (thuan) + bonus binh minh (thuan).
// Kiem: dinh nghia chuoi, dieu kien giao, sim het chuoi 11 buoc (ke ca duong
// vong: cuu som, da dat du, thieu thap), bonus vi tri theo plan muc 3.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_npc_poi_unlock.ts
import {
  UNLOCK_QUEST_DEFS,
  nextUnlockId,
  unlockQuestReady,
  type UnlockQuestCtx,
  type UnlockQuestDef,
} from '../src/requests.ts';
import {
  computePlacementBonuses,
  type BonusAnchors,
  type PlacementBonusInput,
} from '../src/plaza_grid.ts';
import { VendorSystem, type VendorCtx } from '../src/vendors.ts';
import { YardGameSystem, type YardGameCtx } from '../src/yard_games.ts';

let fails = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) console.log('  ok  ' + name + (detail ? ' — ' + detail : ''));
  else {
    fails++;
    console.log('  FAIL ' + name + (detail ? ' — ' + detail : ''));
  }
}
const byId = (id: string): UnlockQuestDef => UNLOCK_QUEST_DEFS.find((d) => d.id === id)!;
const richCtx = (night: number): UnlockQuestCtx => ({ night, hasTower: true, hasGardenOrPaddy: true, hasDamagedStructure: true, cash: 100 });
const bareCtx = (night: number): UnlockQuestCtx => ({ night, hasTower: false, hasGardenOrPaddy: false, hasDamagedStructure: false, cash: 0 });

// --- 1. Dinh nghia chuoi --------------------------------------------------
check('1a 11 buoc U0-U10 dung thu tu', UNLOCK_QUEST_DEFS.map((d) => d.id).join(',') === 'U0,U1,U2,U3,U4,U5,U6,U7,U8,U9,U10');
check('1b moi buoc goal > 0', UNLOCK_QUEST_DEFS.every((d) => d.goal > 0));
check('1c kind deu hop le', UNLOCK_QUEST_DEFS.every((d) => ['TALK', 'USE', 'ASSIGN', 'HARVEST', 'REPAIR', 'MARKET', 'VISIT', 'PRAY', 'PLACE'].includes(d.kind)));
check('1d chi U10 co bua hiem', UNLOCK_QUEST_DEFS.filter((d) => d.rewardCharm).map((d) => d.id).join(',') === 'U10');
check('1e U4 gat 2 o lua (tai dung HARVEST)', byId('U4').kind === 'HARVEST' && byId('U4').goal === 2);
check('1f U5 sua 25 HP', byId('U5').kind === 'REPAIR' && byId('U5').goal === 25);
check('1g U6 MARKET 2 mon', byId('U6').kind === 'MARKET' && byId('U6').goal === 2);
check('1h U7/U8 VISIT dung survivor', byId('U7').survivor === 'HEALER' && byId('U8').survivor === 'LAMPWRIGHT');
check('1i U3 can thap, U6 can $50 + dem 2, U9 dem 5', byId('U3').needs === 'tower' && byId('U6').needs === 'cash' && byId('U6').minNight === 2 && byId('U9').minNight === 5);
check('1j U0 dem 0: giao ngay ngay 1 (nightNumber = 0 luc vao lang, chi tang len 1 khi dem xuong)', byId('U0').minNight === 0);

// --- 2. nextUnlockId -------------------------------------------------------
check('2a chua gi -> U0', nextUnlockId([]) === 'U0');
check('2b xong U0 -> U1', nextUnlockId(['U0']) === 'U1');
check('2c xong het -> null', nextUnlockId(['U0', 'U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7', 'U8', 'U9', 'U10']) === null);
check('2d lech thu tu van tra buoc dau tien thieu', nextUnlockId(['U1', 'U2']) === 'U0');

// --- 3. unlockQuestReady ---------------------------------------------------
check('3a U0 dem 0 san (ngay 1), U1/U2 chua san (can dem 1)', unlockQuestReady(byId('U0'), bareCtx(0)) && !unlockQuestReady(byId('U1'), bareCtx(0)) && !unlockQuestReady(byId('U2'), bareCtx(0)));
check('3b U3 chua co thap -> cho', !unlockQuestReady(byId('U3'), bareCtx(9)));
check('3c U3 co thap -> giao', unlockQuestReady(byId('U3'), richCtx(9)));
check('3d U4 chua vuon/ruong -> cho', !unlockQuestReady(byId('U4'), bareCtx(9)));
check('3e U5 chua co cong trinh hong -> cho', !unlockQuestReady(byId('U5'), bareCtx(9)));
check('3f U6 dem 1 -> cho (can dem 2)', !unlockQuestReady(byId('U6'), richCtx(1)));
check('3g U6 dem 2 nhung $49 -> cho', !unlockQuestReady(byId('U6'), { ...richCtx(2), cash: 49 }));
check('3h U6 dem 2 + $50 -> giao', unlockQuestReady(byId('U6'), { ...richCtx(2), cash: 50 }));
check('3i U7 dem 2 -> cho', !unlockQuestReady(byId('U7'), richCtx(2)));
check('3j U9 dem 4 -> cho, dem 5 -> giao', !unlockQuestReady(byId('U9'), richCtx(4)) && unlockQuestReady(byId('U9'), richCtx(5)));

// --- 4. Sim het chuoi 11 buoc (mo phong dung luat game.ts: vong dau la luc vao
// lang (dem 0, giao U0), cac vong sau la binh minh (dem tang) — 1 buoc/vong) ---
function simChain(opts: { rescueEarly?: boolean; placedAtU10?: number; noTowerUntilNight?: number }): { unlocks: string[]; dawns: number; stuckAt: string | null } {
  const unlocks: string[] = [];
  let night = 0;
  let dawns = 0;
  let active: UnlockQuestDef | null = null;
  let progress = 0;
  const placed = () => (active?.id === 'U10' ? (opts.placedAtU10 ?? 0) : 0);
  while (dawns < 30) {
    dawns++;
    // Giao buoc ke (lap nhu game.ts: buoc tu xong thi grant ngay).
    while (!active) {
      const id = nextUnlockId(unlocks);
      if (!id) break;
      const def = byId(id);
      const ctx: UnlockQuestCtx = {
        night,
        hasTower: opts.noTowerUntilNight == null || night >= opts.noTowerUntilNight,
        hasGardenOrPaddy: true,
        hasDamagedStructure: true,
        cash: 100,
      };
      if (!unlockQuestReady(def, ctx)) break;
      if (def.survivor && opts.rescueEarly) {
        unlocks.push(id);
        continue;
      }
      active = def;
      progress = def.id === 'U10' ? placed() : 0;
      if (progress >= def.goal) {
        unlocks.push(id);
        active = null;
      }
    }
    if (!active) {
      if (nextUnlockId(unlocks) === null) break;
      night++;
      continue;
    }
    // Lam xong buoc trong ngay (U10: dat them cho du 6).
    if (active.id === 'U10') progress = 6;
    else progress = active.goal;
    if (progress >= active.goal) {
      unlocks.push(active.id);
      active = null;
    }
    night++;
  }
  return { unlocks, dawns, stuckAt: nextUnlockId(unlocks) };
}
const full = simChain({});
check('4a sim du dieu kien: mo het 11 buoc', full.unlocks.length === 11 && full.stuckAt === null, full.unlocks.join(','));
check('4b sim du dieu kien: xong trong <= 12 binh minh', full.dawns <= 12, 'dawns=' + full.dawns);
const noTower = simChain({ noTowerUntilNight: 99 });
check('4c thieu thap: ket o U3 (khong ket cung chuoi)', noTower.stuckAt === 'U3' && noTower.unlocks.join(',') === 'U0,U1,U2', 'stuck=' + noTower.stuckAt);
const towerLate = simChain({ noTowerUntilNight: 6 });
check('4d thap ve dem 6: chuoi chay tiep het', towerLate.stuckAt === null && towerLate.unlocks.length === 11, 'dawns=' + towerLate.dawns);
const early = simChain({ rescueEarly: true });
check('4e cuu som Ba Tu/Chu Sau: U7/U8 tu xong luc giao', early.unlocks.length === 11 && early.stuckAt === null, early.unlocks.join(','));
const placed4 = simChain({ placedAtU10: 4 });
check('4f U10 da dat 4: progress khoi dong 4 roi dat them 2 la xong', placed4.unlocks.length === 11 && placed4.stuckAt === null);
const placed6 = simChain({ placedAtU10: 6 });
check('4g U10 da dat du 6: xong ngay luc giao', placed6.unlocks.length === 11 && placed6.stuckAt === null);

// --- 5. Bonus binh minh (plan muc 3) ---------------------------------------
const anchors: BonusAnchors = {
  towers: [{ x: 100, y: 100 }],
  gardens: [{ x: 500, y: 500 }],
  paddies: [{ x: 400, y: 400, w: 100, h: 50 }],
  sheds: [{ x: 800, y: 800 }],
  piers: [{ x: 0, y: 0 }],
  fire: { x: 300, y: 300 },
  gates: [{ x: 100, y: 100 }],
};
const bonus = (input: PlacementBonusInput) => computePlacementBonuses(input, anchors);
check('5a gac gan thap -> ban nhanh +10%', bonus({ folk: [{ id: 1, role: 'CANH_GAC', x: 110, y: 110 }], healer: null, lampwright: null }).guardIds.join(',') === '1');
check('5b gac xa thap -> khong bonus', bonus({ folk: [{ id: 1, role: 'CANH_GAC', x: 900, y: 100 }], healer: null, lampwright: null }).guardIds.length === 0);
check('5c nong dan gan vuon -> +1 rau', bonus({ folk: [{ id: 2, role: 'NONG_DAN', x: 510, y: 510 }], healer: null, lampwright: null }).extraRau === 1);
check('5d nong dan gan ruong -> +1 rau', bonus({ folk: [{ id: 2, role: 'NONG_DAN', x: 450, y: 425 }], healer: null, lampwright: null }).extraRau === 1);
check('5e tho gan kho -> sua nhanh', bonus({ folk: [{ id: 3, role: 'THO', x: 810, y: 810 }], healer: null, lampwright: null }).repairIds.join(',') === '3');
check('5f buon ban gan ben -> +$5', bonus({ folk: [{ id: 4, role: 'BUON_BAN', x: 10, y: 10 }], healer: null, lampwright: null }).extraCash === 5);
check('5g 1 dan thuong quanh bep -> chua du (can >=2)', !bonus({ folk: [{ id: 5, role: 'DAN_THUONG', x: 310, y: 310 }], healer: null, lampwright: null }).deedBonus);
check('5h 2 dan thuong quanh bep -> +1 viec tot', bonus({ folk: [{ id: 5, role: 'DAN_THUONG', x: 310, y: 310 }, { id: 6, role: 'DAN_THUONG', x: 290, y: 290 }], healer: null, lampwright: null }).deedBonus);
check('5i Ba Tu gan bep -> bang bo +10 max HP/ngay (P4: bang bo sang da hoi day)', bonus({ folk: [], healer: { x: 310, y: 310 }, lampwright: null }).healerBonus);
check('5j Chu Sau gan bep -> den +10%', bonus({ folk: [], healer: null, lampwright: { x: 310, y: 310 } }).lampBonus);
check('5k Ba Tu xa bep -> khong bonus', !bonus({ folk: [], healer: { x: 900, y: 900 }, lampwright: null }).healerBonus);
const typical = bonus({
  folk: [
    { id: 1, role: 'CANH_GAC', x: 110, y: 110 },
    { id: 2, role: 'NONG_DAN', x: 510, y: 510 },
    { id: 3, role: 'THO', x: 810, y: 810 },
    { id: 4, role: 'BUON_BAN', x: 10, y: 10 },
    { id: 5, role: 'DAN_THUONG', x: 310, y: 310 },
    { id: 6, role: 'DAN_THUONG', x: 290, y: 290 },
  ],
  healer: { x: 310, y: 310 },
  lampwright: { x: 310, y: 310 },
});
check('5l lang dien hinh: +1 rau, +$5, +1 viec tot, du 3 bonus phu', typical.extraRau === 1 && typical.extraCash === 5 && typical.deedBonus && typical.guardIds.length === 1 && typical.healerBonus && typical.lampBonus, typical.lines.join(' · '));
check('5m dong tom tat du ca 7 loai bonus', typical.lines.length === 7, typical.lines.join(' · '));
check('5n 2 buon ban gan ben -> +$10 (moi nguoi +rieng, ghi chu plan muc 3)', bonus({ folk: [{ id: 4, role: 'BUON_BAN', x: 10, y: 10 }, { id: 7, role: 'BUON_BAN', x: 20, y: 20 }], healer: null, lampwright: null }).extraCash === 10);

// --- 6. Ganh rong khong nuot E khi ngoai gio / da mua (P3: U0 ke chuyen) ----
// Ganh ve so dung gan bep lua (~60 world tu tam lang); cua so ke chuyen
// [0.45, 0.52) dung luc ve so het gio (0.45). Neu tryInteract tra true khi
// ngoai gio, E o bep bi nuot, U0 khong bao gio xong duoc.
function vendorCtx(time01: number, cash: number, nightNumber: number, texts: string[]): VendorCtx {
  return {
    player: { x: 0, y: 0, cash } as unknown as VendorCtx['player'],
    isNight: false,
    time01,
    nightNumber,
    particles: { spawnFloatingText: (text: string) => { texts.push(text); } } as unknown as VendorCtx['particles'],
    sound: { playUIError: () => {}, playBuy: () => {} } as unknown as VendorCtx['sound'],
    eat: () => {}, heal: () => {}, addFear: () => {}, addHeat: () => {},
  };
}
{
  const v = new VendorSystem();
  v.pos.lotteryLady = { x: 0, y: 0 };
  const t1: string[] = [];
  check('6a ve so ngoai gio (0.47, cua so ke chuyen): tra false, van hien chu gio', !v.tryInteract(vendorCtx(0.47, 100, 0, t1)) && t1.some((s) => s.includes('buổi chiều')), t1.join(' | '));
  const t2: string[] = [];
  const ctx2 = vendorCtx(0.35, 100, 0, t2);
  check('6b ve so trong gio (0.35): tra true, tru $2', v.tryInteract(ctx2) && (ctx2.player as unknown as { cash: number }).cash === 98, 'cash=' + (ctx2.player as unknown as { cash: number }).cash);
  const t3: string[] = [];
  check('6c ve so da mua hom nay: tra false, hien chu da mua', !v.tryInteract(vendorCtx(0.35, 100, 0, t3)) && t3.some((s) => s.includes('mua vé rồi')), t3.join(' | '));
  const v2 = new VendorSystem();
  v2.pos.lotteryLady = { x: 0, y: 0 };
  const t4: string[] = [];
  check('6d ve so trong gio nhung thieu tien: tra true (that su tuong tac), hien chu thieu tien', v2.tryInteract(vendorCtx(0.35, 1, 0, t4)) && t4.some((s) => s.includes('không đủ tiền')), t4.join(' | '));
  const t5: string[] = [];
  check('6e ban dem: tra false, khong hien chu', !v2.tryInteract({ ...vendorCtx(0.35, 100, 0, t5), isNight: true }) && t5.length === 0);
}

// --- 7. Tro choi san khong nuot E khi ngoai gio / da choi (P3: U1 gieng) -----
// Ca kheo dat mac dinh cach tam lang 78 world, gan gieng; cua so choi
// [0.3, 0.45], uong gieng luc binh minh (0.95+) la ngoai gio cua no.
{
  const yg = new YardGameSystem();
  yg.set('caKheo', 0, 0);
  const mkCtx = (time01: number, cash: number, nightNumber: number, texts: string[]): YardGameCtx => ({
    player: { x: 0, y: 0, cash },
    isNight: false,
    time01,
    nightNumber,
    particles: { spawnFloatingText: (text: string) => { texts.push(text); } },
    sound: { playAchievement: () => {} },
    addFear: () => {},
  });
  const t1: string[] = [];
  check('7a ca kheo ngoai gio (0.95, luc uong gieng): tra false, van hien chu gio', !yg.tryInteract(mkCtx(0.95, 100, 1, t1)) && t1.some((s) => s.includes('buổi chiều')), t1.join(' | '));
  const t2: string[] = [];
  const ctx2 = mkCtx(0.35, 100, 1, t2);
  check('7b ca kheo trong gio (0.35): tra true (choi that)', yg.tryInteract(ctx2));
  const t3: string[] = [];
  check('7c ca kheo da choi hom nay: tra false, hien chu da choi', !yg.tryInteract(mkCtx(0.35, 100, 1, t3)) && t3.some((s) => s.includes('mai chơi tiếp')), t3.join(' | '));
  const t4: string[] = [];
  check('7d ban dem: tra false, khong hien chu', !yg.tryInteract({ ...mkCtx(0.35, 100, 1, t4), isNight: true }) && t4.length === 0);
}

if (fails) {
  console.log(`check_npc_poi_unlock FAIL (${fails} loi)`);
  process.exit(1);
}
console.log('check_npc_poi_unlock OK');
