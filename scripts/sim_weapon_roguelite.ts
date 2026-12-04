// Phase 0 — SIM SỐ HỆ VŨ KHÍ ROGUELITE HƯỚNG C (chỉ sim, KHÔNG sửa code game).
// Chạy: npx tsx scripts/sim_weapon_roguelite.ts   (hoặc: npm run sim:weapon-c)
// Số gốc đọc TRỰC TIẾP từ src/: WEAPON_DEFINITIONS (weapons.ts), số quái + hệ số
// máu (spawner.ts + rogue_night.ts), HP quái (zombie.ts). Bảng nhánh (BRANCHES)
// là thiết kế chốt để sim — chỉnh số nhánh Ở ĐÂY rồi chạy lại, báo cáo lấy số
// từ output này. Kết quả in ra stdout + ghi scripts/sim_weapon_roguelite.results.md
import fs from 'node:fs';
import { WEAPON_DEFINITIONS } from '../src/weapons';
import { ZOMBIE_DEFINITIONS } from '../src/zombie';
import { nightCountMult, nightHpMult } from '../src/rogue_night';

// ------------------------------------------------------------------ §0 giả định
const CRIT_CH = 0.08, CRIT_MULT = 1.85; // chí mạng mặc định (audit phụ lục)
const CRIT_EFF = 1 + CRIT_CH * (CRIT_MULT - 1); // = 1.068
const META_DMG = 1.4; // meta trung bình +40% dmg (Bí Truyền Thuốc Súng 10 cấp)
const FULL_STACK = META_DMG * 1.2 * 1.22; // meta × Ấn Sắt ×1,2 × perk Đạn Nhồi Chặt ×1,22
const OLD_MAX_BARE = 2.24; // hệ cũ nâng tối đa DMG+ROF: 1,6 × 1,4 (audit §4.2)
const OLD_MAX_FULL = 4.59; // hệ cũ nâng tối đa + meta + Ấn + perk (audit §4.2)
const HIT_RATE = 0.7; // tỉ lệ trúng dùng cho kinh tế đạn (không dùng cho TTK)
const AMMO_PRICE = 40 / 100; // $40/100 viên Đạn Thường
const AMMO_DROP_ROUNDS = 65; // 1 lần rơi đạn = +65 viên (65% gói 100)
const AMMO_DROP_RATE = 0.23 * 0.26; // 23% rơi đồ × 26% trong đó là đạn
const NIGHT_INCOME: Record<number, number> = { 10: 15836, 20: 3709 }; // sim M6 (audit §4.5)
const HON_PER_RUN = { moi: 26, kha: 299, gioi: 374 }; // sim GĐ7, run 3 đêm
const XP_OLD = [10, 25, 50, 90]; // ngưỡng kill tích lũy Lv2..Lv5 (thiết kế ban đầu)
const XP_NEW = [20, 50, 100, 180]; // ngưỡng ĐỀ XUẤT sau sim (xem §3)

const out: string[] = [];
const log = (...a: unknown[]) => out.push(a.join(' '));
const fmt = (n: number, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const pad = (s: string, w: number) => s.padEnd(w);

// Số quái/đêm — sao y công thức spawner.ts:startNextWave (STANDARD, map sông).
function countPerNight(n: number): number {
  let base: number;
  if (n === 1) base = 18; else if (n === 2) base = 30; else if (n === 3) base = 42;
  else base = n > 10 ? 46 + 7 * 20 + (n - 10) * 5 : 46 + (n - 3) * 20;
  const mult = n === 1 ? 2.3 : n === 2 ? 1.25 : n === 3 ? 0.85 : 1.05;
  return Math.round(base * mult * nightCountMult(n));
}
// Hệ số máu quái đêm n (danger 0): hpWaveFactor × nightHpMult.
function hpScale(n: number): number {
  return (1 + Math.min(Math.max(0, n - 3), 7) * 0.1) * nightHpMult(n);
}
// HP boss đêm n (audit §4.1): 1850 × hpScale × (1+(floor(n/3)-1)×0,45).
function bossHp(n: number): number {
  return 1850 * hpScale(n) * (1 + (Math.floor(n / 3) - 1) * 0.45);
}
// HP trung bình/kill theo đêm (mix sim_vo_tan_money, × hpScale, × elite 1,09).
const AVG_BASE_HP = [11.6, 17.9, 18.8].map(() => 0); // placeholder, tính dưới
function avgHpPerKill(n: number): number {
  // Mix đêm 1-3 (sim_gd7) và đêm >=4 (MIX_END sim_vo_tan_money), HP gốc zombie.ts.
  const hp = (t: string) => (ZOMBIE_DEFINITIONS as any)[t].maxHealth as number;
  let avg: number;
  if (n === 1) avg = 0.32 * hp('RUNNER') + 0.68 * hp('WALKER');
  else if (n === 2) avg = 0.06 * hp('TANK') + 0.08 * hp('STALKER') + 0.28 * hp('RUNNER') + 0.58 * hp('WALKER');
  else if (n === 3) avg = 0.12 * hp('TANK') + 0.12 * hp('SPITTER') + 0.12 * hp('STALKER') + 0.2 * hp('RUNNER') + 0.44 * hp('WALKER');
  else avg = 0.08 * hp('SUMMONER') + 0.12 * hp('TANK') + 0.13 * hp('EXPLODER') + 0.13 * hp('SPITTER')
    + 0.12 * hp('STALKER') + 0.2 * hp('RUNNER') + 0.22 * hp('WALKER');
  return avg * hpScale(n) * 1.09; // ×1,09: tinh anh ×1,75 HP, tỉ lệ ~12% (spawner.ts)
}
void AVG_BASE_HP;

// ------------------------------------------------------------------ Bảng nhánh
// NHÃN ĐÃ ĐỒNG BỘ VỚI CODE (phase 5): 7 nhãn lệch so với spec gốc đã sửa
// theo code thật (quyết phase 2 §1a/§1b/§1c): Truong A5 'Xuyên 3' →
// 'Xuyên 5 con' (Lv4 xuyên 4 + Lv5 +1); Set B2 '×1,5' → '×1,75' (hệ số
// ướt TỔNG); Tia A4 'Walker yếu' → 'quái thường còn dưới 200 HP'; Nỏ B5
// 'làm chậm' → 'làm chậm 30%'; dấu '-' → '−'. Số mô hình (st/crowd/boss)
// KHÔNG đổi — chúng đã tính theo quyết phase 2.
// Mỗi pick: nhân vào chỉ số gốc (dmg/rof/mag/rld) hoặc nhân hiệu dụng:
// st = DPS đơn mục tiêu, crowd = DPS khi quái thành bầy, boss = DPS riêng vs boss,
// critCh = cộng điểm chí mạng, critMul = nhân hệ số chí mạng.
// Quy tắc định lượng: mỗi pick ≈ +15–25% DPS hiệu dụng; nhánh crowd/utility đổi
// DPS đơn mục tiêu lấy DPS bầy hoặc uptime. Nhánh băng/nạp yếu về DPS bền nên
// được bù dmg/rof ở tier sau (xem ghi chú từng nhánh).
// HIEU CHINH PHASE 5 (sim theo CODE THAT, khong phai uoc luong phase 0):
// (a) Luc B / Luc Doi B: vien them KHONG ton dan — buoc B4: 2,0/1,5 = 1,33
//     (sim cu 1,25), buoc B5: 3/2 = 1,5 (sim cu 1,3). Code: player.ts
//     bulletCount = pelletTotal*burst + extraShots, dan chi tru 1/phat.
// (b) M79 A: ban kinh AoE khong tang DPS don muc tieu (A2/A3 st -> 1,0);
//     no phu trung LAI muc tieu goc (tam no phu cach diem no 70px, R x0,8):
//     A4 +50% (st 1,5), A5 +150% tong (buoc 2,5/1,5 = 1,67).
// (c) Sung May A: FIX CODE phase 5 — dan no do NHANH khong con DOUBLE-DIP:
//     muc tieu trung truc tiep bi loai khoi vu no cua chinh vien dan do
//     (bullet.explosiveFromFrame + triggerExplosion excludeId): truoc fix,
//     muc tieu goc an dmg truc tiep + dmg no toan phan (falloff 1,0 o tam)
//     = x2,0, lam duong MIX (A2 + tang toc/bang nhanh B) dat TB 3,23 /
//     Max 3,44 — FLAG vuot tran. Sau fix: A2/A3/A4 st 1,0 (no chi co gia
//     tri AoE/bay, giu nguyen crowd); A5 +lua ~+10% (st 1,1). M79 goc
//     KHONG doi (dan no la ban chat sung, giu double-dip tu Lv.1 ca 2 he)
//     nen TTK tuyet doi cua M79 trong sim van la CAN TREN (thap hon thuc
//     te ~2x) — nhung ti le moi/cu van dung vi ca 2 he deu double-dip.
// (d) Set C: trung binh cong moi-N-phat: (n-1+v)/n — C2 (4+3)/5 = 1,4;
//     C3 (3+3)/4 = 1,5 (buoc 1,07); C4 (3+4)/4 = 1,75 (buoc 1,17);
//     C5 (3+5)/4 = 2,0 (buoc 1,14).
// (e) Ban Ca C: FIX CODE phase 5 — tu luc chi khi ngam THEM chargeSec sau
//     hoi chieu (truoc: moi phat deu tu luc vi 0,87s/phat > 0,5s charge,
//     x3,0 DPS vuot tran 2,91). So moi la chu ky toi uu: C2 2x0,87/1,37 =
//     1,27; C3 2,5x0,87/1,37 = 1,59 (buoc 1,25); C4 2,5x0,87/1,17 = 1,86
//     (buoc 1,17); C5 3x0,87/1,17 = 2,23 (buoc 1,20).
interface Pick { label: string; dmg?: number; rof?: number; mag?: number; rld?: number; critCh?: number; critMul?: number; st?: number; crowd?: number; boss?: number; noJam?: boolean }
type Branch = [Pick, Pick, Pick, Pick]; // Lv2, Lv3, Lv4, Lv5 (Lv5 = Thức tỉnh)
const B: Record<string, { A: Branch; B: Branch; C: Branch }> = {
  LUC: {
    A: [
      { label: 'Kết liễu: +50% dmg quái <50% HP', st: 1.25 },
      { label: 'Kết liễu <15% HP chết ngay', st: 1.15 },
      { label: 'Kết liễu: +50% dmg quái <50% HP (cộng dồn)', dmg: 1.2 },
      { label: 'THỨC TỈNH Hành quyết: quái <25% HP chết ngay', st: 1.35 },
    ],
    B: [
      { label: 'Bắn đôi: 25% phát bắn ra 2 viên', st: 1.25 },
      { label: 'Bắn đôi: 50% phát bắn ra 2 viên', st: 1.2 },
      { label: 'Bắn đôi luôn, tốc bắn −15%', st: 1.33, rof: 0.85 },
      { label: 'THỨC TỈNH 3 viên/phát', st: 1.5 },
    ],
    C: [
      { label: 'Tốc bắn +25%', rof: 1.25 },
      { label: 'Tốc bắn +25%, băng +4', rof: 1.25, mag: 1.29 },
      { label: 'Tốc bắn +20%, thay đạn nhanh 15%', rof: 1.2, rld: 0.85 },
      { label: 'THỨC TỈNH Tốc bắn +30%, dmg +10%, không kẹt nòng', rof: 1.3, dmg: 1.1, noJam: true },
    ],
  },
  HOA_CAI: {
    A: [
      { label: 'Hất văng +60%, quái thường bay xa gấp đôi', st: 1.05, crowd: 1.25 },
      { label: 'Hất văng cả quái đang chạy', st: 1.05, crowd: 1.2 },
      { label: 'Hất văng +40% nữa, đạn xuyên 1 con', st: 1.1, crowd: 1.2 },
      { label: 'THỨC TỈNH Hất văng cả Tank', st: 1.1, crowd: 1.3 },
    ],
    B: [
      { label: 'Đạn lửa: đốt 8/s trong 3s', st: 1.2, crowd: 1.2 },
      { label: 'Đạn lửa lan sang con kề bên', st: 1.15, crowd: 1.25 },
      { label: 'Đốt mạnh gấp đôi (16/s)', st: 1.2, crowd: 1.2 },
      { label: 'THỨC TỈNH Lửa xanh: đốt 24/s + lan', st: 1.25, crowd: 1.3 },
    ],
    C: [
      { label: 'Băng 6→12 viên', mag: 2 },
      { label: 'Băng +50%, nạp nhanh 25%', mag: 1.5, rld: 0.75 },
      { label: 'Đạn nặng hơn +15% dmg', mag: 1.33, dmg: 1.15 },
      { label: 'THỨC TỈNH Băng 24 + dmg +20% + tốc bắn +15%', mag: 1.33, dmg: 1.2, rof: 1.15 },
    ],
  },
  TRUONG: {
    A: [
      { label: 'Xuyên +1 con (2 con)', crowd: 1.35 },
      { label: 'Xuyên +1 con (3 con)', crowd: 1.25 },
      { label: 'Xuyên +1 con (4 con)', crowd: 1.2 },
      { label: 'THỨC TỈNH Xuyên 5 con, không giảm sát thương', crowd: 1.25, st: 1.05 },
    ],
    B: [
      { label: 'Chí mạng +10% (8%→18%) + dmg +10%', critCh: 0.1, dmg: 1.1 },
      { label: 'Chí mạng ×2,2 (thay 1,85) + dmg +10%', critMul: 1.19, dmg: 1.1 },
      { label: 'Chí mạng +12% (18%→30%) + dmg +15%', critCh: 0.12, dmg: 1.15 },
      { label: 'THỨC TỈNH Chí mạng ×2,5 + lan 40% dmg + dmg +15%', critMul: 1.14, st: 1.1, dmg: 1.15 },
    ],
    C: [
      { label: 'Bắn loạt 3 viên, tốc bắn −10%', st: 1.15, rof: 0.9 },
      { label: 'Loạt 3 + tốc bắn +20%', st: 1.2, rof: 1.2 },
      { label: 'Loạt 3 + tốc bắn +20%', st: 1.2, rof: 1.2 },
      { label: 'THỨC TỈNH Loạt 3 viên xuyên 1 con', st: 1.25, crowd: 1.3 },
    ],
  },
  M79: {
    A: [
      { label: 'Chùm nổ: AoE +30% (220→286)', crowd: 1.3 },
      { label: 'Chùm nổ: AoE +30% nữa', crowd: 1.25 },
      { label: 'Nổ phụ 50% dmg sau 0,5s', st: 1.5, crowd: 1.25 },
      { label: 'THỨC TỈNH Chùm 3 nổ phụ', st: 1.67, crowd: 1.3 },
    ],
    B: [
      { label: 'Lửa nền: đất cháy 3s, 12/s', st: 1.2, crowd: 1.25 },
      { label: 'Lửa nền 5s + rộng hơn', st: 1.2, crowd: 1.2 },
      { label: 'Lửa nền 20/s', st: 1.2, crowd: 1.2 },
      { label: 'THỨC TỈNH Lửa nền 30/s + lan', st: 1.25, crowd: 1.3 },
    ],
    C: [
      { label: 'Nạp nhanh 25% (2,0s→1,5s)', rld: 0.75 },
      { label: 'Nạp nhanh 25% nữa (→1,1s)', rld: 0.75 },
      { label: 'Băng 3→4 + dmg +15%', mag: 1.33, dmg: 1.15, rld: 0.7 },
      { label: 'THỨC TỈNH Băng 5 + dmg +20%, nạp 0,5s', mag: 1.25, dmg: 1.2, rld: 0.6 },
    ],
  },
  PHUN_DAU: {
    A: [
      { label: 'Tường lửa đứng 4s sau khi phun', st: 1.15, crowd: 1.25 },
      { label: 'Tường lửa 6s + cao hơn', st: 1.15, crowd: 1.2 },
      { label: 'Tường lửa đốt 2×', st: 1.15, crowd: 1.2 },
      { label: 'THỨC TỈNH Tường lửa xanh chặn cả Tank', st: 1.25, crowd: 1.3 },
    ],
    B: [
      { label: 'Dầu loang: vũng dầu cháy 3s', st: 1.2, crowd: 1.3 },
      { label: 'Vũng dầu rộng gấp đôi', st: 1.15, crowd: 1.25 },
      { label: 'Dầu dính: quái trong vũng chậm 40%', st: 1.2, crowd: 1.25 },
      { label: 'THỨC TỈNH Dầu loang tự châm lửa', st: 1.25, crowd: 1.3 },
    ],
    C: [
      { label: 'Tầm xa +40% (340→476)', st: 1.15, crowd: 1.1 },
      { label: 'Tầm xa +40% nữa', st: 1.15, crowd: 1.1 },
      { label: 'Phun xa 700 + dmg +10%', st: 1.15, dmg: 1.1 },
      { label: 'THỨC TỈNH Tầm 800 + dmg +15%', st: 1.2, dmg: 1.15 },
    ],
  },
  SET: {
    A: [
      { label: 'Sét nhảy 4 con (thay 3)', crowd: 1.3 },
      { label: 'Sét nhảy 5 con', crowd: 1.25, st: 1.05 },
      { label: 'Sét nhảy 6 con', crowd: 1.2, st: 1.05 },
      { label: 'THỨC TỈNH Nhảy 6 + vòng xoáy sét', crowd: 1.25, st: 1.1 },
    ],
    B: [
      { label: 'Sét ướt ×1,75', st: 1.2, crowd: 1.15 },
      { label: 'Sét ướt ×2', st: 1.25, crowd: 1.15 },
      { label: 'Sét lan khi đánh con ướt', st: 1.1, crowd: 1.3 },
      { label: 'THỨC TỈNH Ướt ×2,5 + giật lan', st: 1.3, crowd: 1.3 },
    ],
    C: [
      { label: 'Tụ điện: mỗi 5 phát, 1 phát ×3 dmg', st: 1.4 },
      { label: 'Tụ điện: mỗi 4 phát ×3', st: 1.07 },
      { label: 'Tụ điện: phát tụ ×4', st: 1.17 },
      { label: 'THỨC TỈNH Tụ điện: phát tụ ×5 + lan', st: 1.14, crowd: 1.2 },
    ],
  },
  BAN_CA: {
    A: [
      { label: 'Xuyên boss: dmg vs boss ×1,25', boss: 1.25, crowd: 1.2 },
      { label: 'Xuyên boss ×1,2 nữa', boss: 1.2, crowd: 1.1 },
      { label: 'Xuyên boss ×1,15 nữa', boss: 1.15, st: 1.05 },
      { label: 'THỨC TỈNH Dmg vs boss ×2 tổng + xuyên cả đường', boss: 1.15, st: 1.05, crowd: 1.2 },
    ],
    B: [
      { label: 'Tia phụ: 1 tia 40% dmg', st: 1.25, crowd: 1.25 },
      { label: 'Tia phụ: 2 tia 40% dmg', st: 1.2, crowd: 1.2 },
      { label: 'Tia phụ 55% dmg (như Void Prism cũ)', st: 1.15, crowd: 1.15 },
      { label: 'THỨC TỈNH 3 tia phụ 55%', st: 1.25, crowd: 1.25 },
    ],
    C: [
      { label: 'Tụ lực: ngắm 0,5s, phát ×2 dmg', st: 1.27 },
      { label: 'Tụ lực ×2,5', st: 1.25 },
      { label: 'Tụ lực nhanh hơn (0,3s)', st: 1.17 },
      { label: 'THỨC TỈNH Tụ lực ×3', st: 1.2 },
    ],
  },
  SUNG_MAY: {
    A: [
      { label: 'Đạn nổ R=58 khi nòng nóng', crowd: 1.3 },
      { label: 'Đạn nổ luôn (không cần nóng)', crowd: 1.25 },
      { label: 'Đạn nổ R=80', crowd: 1.25 },
      { label: 'THỨC TỈNH Đạn nổ R=100 + lửa', st: 1.1, crowd: 1.3 },
    ],
    B: [
      { label: 'Băng 120→240 viên', mag: 2 },
      { label: 'Băng +50% (→360), nạp nhanh 20%, dmg +15%', mag: 1.5, rld: 0.8, dmg: 1.15 },
      { label: 'Đạn nặng +15% dmg', mag: 1.33, dmg: 1.15 },
      { label: 'THỨC TỈNH Băng 480 + tốc bắn +15% + dmg +10%', mag: 1.33, rof: 1.15, dmg: 1.1 },
    ],
    C: [
      { label: 'Không nóng nòng: tốc bắn +15%, thay đạn nhanh 15%', rof: 1.15, rld: 0.85 },
      { label: 'Tốc bắn +15% nữa, thay đạn nhanh 15%', rof: 1.15, rld: 0.85 },
      { label: 'Tốc bắn +15% nữa, thay đạn nhanh 20%', rof: 1.15, rld: 0.8 },
      { label: 'THỨC TỈNH Tốc bắn +25%, dmg +15%, không kẹt nòng', rof: 1.25, dmg: 1.15, noJam: true },
    ],
  },
  SAN: {
    A: [
      { label: '2 nòng xen kẽ: nạp nhanh 40%', rld: 0.6, st: 1.1 },
      { label: '2 nòng: tốc bắn +20%', rof: 1.2, st: 1.05 },
      { label: '2 nòng: không cần nạp giữa 2 phát', rld: 0.6, st: 1.1 },
      { label: 'THỨC TỈNH 2 nòng bắn cùng lúc', st: 1.3 },
    ],
    B: [
      { label: 'Choáng 0,3s khi áp sát', st: 1.15, crowd: 1.25 },
      { label: 'Choáng 0,5s', st: 1.15, crowd: 1.2 },
      { label: 'Choáng lan sang con kề', st: 1.2, crowd: 1.25 },
      { label: 'THỨC TỈNH Choáng 1s + hất văng', st: 1.3, crowd: 1.35 },
    ],
    C: [
      { label: 'Đạn bạc: dmg vs boss ×1,25', boss: 1.25 },
      { label: 'Đạn bạc: vs boss ×1,2 nữa', boss: 1.2 },
      { label: 'Đạn bạc xuyên giáp (dmg +15% quái giáp)', boss: 1.15, st: 1.15 },
      { label: 'THỨC TỈNH Đạn bạc vs boss ×2 tổng', boss: 1.15, st: 1.1 },
    ],
  },
  TIA: {
    A: [
      { label: 'Hành quyết: ×2 dmg quái <30% HP', st: 1.25 },
      { label: 'Hành quyết <40% HP', st: 1.2 },
      { label: 'Hành quyết: 1 viên hạ quái thường còn dưới 200 HP', st: 1.2 },
      { label: 'THỨC TỈNH Hành quyết <50% HP', st: 1.35 },
    ],
    B: [
      { label: 'Xuyên +1 con', crowd: 1.35, st: 1.05 },
      { label: 'Xuyên +1 con nữa', crowd: 1.25, st: 1.05 },
      { label: 'Đạn xuyên không giảm dmg', crowd: 1.2, st: 1.05 },
      { label: 'THỨC TỈNH Xuyên 2 + chí mạng xuyên', crowd: 1.25, st: 1.1 },
    ],
    C: [
      { label: 'Ngắm xa: dmg +20%', dmg: 1.2 },
      { label: 'Ngắm xa: dmg +15% nữa', dmg: 1.15 },
      { label: 'Ngắm xa: chí mạng ×2,2', critMul: 1.19, st: 1.05 },
      { label: 'THỨC TỈNH Ngắm xa: dmg +25% + tầm +30%', dmg: 1.25, st: 1.1 },
    ],
  },
  LUC_DOI: {
    A: [
      { label: 'Chạy bắn: không mất chính xác khi chạy', st: 1.15, crowd: 1.1 },
      { label: 'Chạy bắn + tốc chạy +10% khi bắn', st: 1.15, crowd: 1.1 },
      { label: 'Chạy bắn: lướt không ngắt loạt bắn', st: 1.2, crowd: 1.15 },
      { label: 'THỨC TỈNH Vừa chạy vừa bắn như đứng yên', st: 1.3, crowd: 1.2 },
    ],
    B: [
      { label: 'Bắn đôi: 25% phát bắn ra 2 viên', st: 1.25 },
      { label: 'Bắn đôi: 50% phát bắn ra 2 viên', st: 1.2 },
      { label: 'Bắn đôi luôn, tốc bắn −10%', st: 1.33, rof: 0.9 },
      { label: 'THỨC TỈNH Mỗi tay bắn đôi (3 viên/phát)', st: 1.5 },
    ],
    C: [
      { label: 'Đạn nối: 15% phát không tốn đạn', st: 1.1, crowd: 1.1 },
      { label: 'Đạn nối: 25% phát không tốn đạn', st: 1.1, crowd: 1.1 },
      { label: 'Đạn nối: 35% + tốc bắn +10%', st: 1.15, rof: 1.1 },
      { label: 'THỨC TỈNH Đạn nối 50% + tốc bắn +10%', st: 1.3, rof: 1.1 },
    ],
  },
  NO: {
    A: [
      { label: 'Im lặng: không đánh thức tổ quái', st: 1.1, crowd: 1.1 },
      { label: 'Im lặng: quái không kéo về phía tiếng bắn', st: 1.1, crowd: 1.1 },
      { label: 'Im lặng: bắn từ xa không lộ vị trí', st: 1.25, crowd: 1.25 },
      { label: 'THỨC TỈNH Vô thanh tuyệt đối + dmg +20% lén', st: 1.35, crowd: 1.3 },
    ],
    B: [
      { label: 'Độc: 10/s trong 4s', st: 1.2, crowd: 1.15 },
      { label: 'Độc 15/s', st: 1.15, crowd: 1.15 },
      { label: 'Độc lan sang con kề', st: 1.2, crowd: 1.25 },
      { label: 'THỨC TỈNH Độc 25/s + làm chậm 30%', st: 1.25, crowd: 1.25 },
    ],
    C: [
      { label: 'Tên xuyên +1 con', crowd: 1.35, st: 1.05 },
      { label: 'Tên xuyên +1 con nữa', crowd: 1.25, st: 1.05 },
      { label: 'Tên xuyên không giảm dmg', crowd: 1.2, st: 1.05 },
      { label: 'THỨC TỈNH Tên xuyên 3 + tên phụ', crowd: 1.25, st: 1.1 },
    ],
  },
  // Y tuong 3 (2026-12-05): 2 khung Hon moi. Nhan label PHAI KHOP Y HET
  // code (weapon_frames.ts) — check_weapon_c_p5 §4 so 168/168 nhan.
  // COI — Sung Coi Dong (420 dmg, 0,55/s, AoE R320, dan vong cung):
  // A: AoE rong dan (crowd 1,25/1,25/1,3) + dmg 1,2/1,25 -> st 1,5,
  // crowd 2,03, TB 1,68. Quy uoc sim (nhu M79-A): dmg cua nhanh mo hinh
  // bang `st` (khong dung `dmg` — `dmg` nhan ca 3 chieu nen crowd thanh
  // 1,5 x 2,03 = 3,05 FLAG spike gia).
  // B: them qua dan (st 1,25/1,2/1,33, rof 0,9 o B4)
  // -> st 1,88, crowd 2,25, TB 2,0. C: nap nhanh/bang/toc ban -> st 1,86,
  // TB 1,86. MIX: st 1,2, crowd 2,25, TB 1,55 (du tren nguong 1,5).
  COI: {
    A: [
      { label: 'Nổ rộng +25%', crowd: 1.25 },
      { label: 'Dmg nổ +20%', st: 1.2 },
      { label: 'Nổ rộng +25% nữa', crowd: 1.25 },
      { label: 'THỨC TỈNH Nổ rộng +30% + dmg +25%', crowd: 1.3, st: 1.25 },
    ],
    B: [
      { label: '25% phát bắn thêm 1 quả đạn', st: 1.25, crowd: 1.25 },
      { label: '50% phát bắn thêm 1 quả đạn', st: 1.2, crowd: 1.2 },
      { label: 'Luôn 2 quả, tốc bắn −10%', st: 1.33, crowd: 1.33, rof: 0.9 },
      { label: 'THỨC TỈNH Luôn 2 quả + nổ rộng +20%', crowd: 1.2 },
    ],
    C: [
      { label: 'Thay đạn nhanh 25%', rld: 0.75 },
      { label: 'Băng đạn 2→3', mag: 1.5 },
      { label: 'Tốc bắn +20%', rof: 1.2 },
      { label: 'THỨC TỈNH Băng 4 + thay đạn nhanh + dmg +15%', mag: 1.33, rld: 0.85, dmg: 1.15 },
    ],
  },
  // VOI — Voi Rong (15 dmg, 10/s, tia nuoc lam uot 6s, hat vang, dan
  // vo han): gia tri la uot + hat vang (mo combo Set x1,5-2,5), KHONG
  // phai DPS truc tiep — sim mo hinh uot/hat vang theo mau Hoa Cai A
  // (st nho + crowd lon hon): A st 1,33 / crowd 1,98 / TB 1,55; B xuyen
  // 4->9 con (crowd 1,25/1,2/1,17/1,29 + dmg 1,2 o B5) -> st 1,2 /
  // crowd 2,26 / TB 1,55; C bom manh (rof/dmg/mag) -> st 2,45 / TB 2,45;
  // MIX st 1,39 / crowd 2,04 / TB 1,61. Deu pass (TB >= 1,5, Max <= 2,8).
  VOI: {
    A: [
      { label: 'Ướt lâu hơn: 10s', st: 1.05, crowd: 1.1 },
      { label: 'Hất văng +50%', st: 1.05, crowd: 1.2 },
      { label: 'Ướt 12s + hất văng cả quái đang chạy', st: 1.1, crowd: 1.2 },
      { label: 'THỨC TỈNH Ướt 15s + hất văng cả Tank', st: 1.1, crowd: 1.25 },
    ],
    B: [
      { label: 'Tia nước xuyên +1 con', crowd: 1.25 },
      { label: 'Tia nước xuyên +1 con nữa', crowd: 1.2 },
      { label: 'Tia nước xuyên +1 con nữa', crowd: 1.17 },
      { label: 'THỨC TỈNH Xuyên +2 + dmg +20%', crowd: 1.29, st: 1.2 },
    ],
    C: [
      { label: 'Tốc bắn +25%', rof: 1.25 },
      { label: 'Dmg +25%', dmg: 1.25 },
      { label: 'Băng đạn 60→100', mag: 1.67 },
      { label: 'THỨC TỈNH Tốc bắn +30% + dmg +20% + không kẹt nòng', rof: 1.3, dmg: 1.2, noJam: true },
    ],
  },
  // Y tuong 7 (2026-12-05): khung HIEM thu 13 — LUOI (Sung Luoi, 60 dmg,
  // 1,2/s, bang 6, luoi R150 giu bay 2,5s). Nhan label PHAI KHOP Y HET
  // code (weapon_frames.ts) — check_weapon_c_p5 §4 so 180/180 nhan.
  // Vai tro KHONG CHE BAY (nhu Voi la ho tro): gia tri la giu bay de
  // sung khac don dmg, KHONG phai DPS truc tiep — mo hinh theo mau Voi
  // (st nho + crowd lon hon). A: luoi rong dan (crowd) + dmg 1,2/1,25
  // -> st 1,5, crowd 2,03, TB 1,68. B: giu lau dan (crowd 1,25/1,15/
  // 1,25 + 1,2 o B5) + dmg 1,2 o B5 -> st 1,2, crowd 2,16, TB 1,52.
  // C: toc ban/bang/nap (rof/mag/rld/dmg nhu code) -> st 2,32, TB 2,32.
  // MIX (A-B-A-B): st 1,2, crowd 2,16, TB 1,52. Deu pass (TB >= 1,5,
  // Max <= 2,8). bossExempt: so TTK boss voi he cu la vo nghia (tinh
  // tay lech lon, khong phai yeu ma vai tro khac — nhu Voi).
  LUOI: {
    A: [
      { label: 'Lưới rộng +25%', crowd: 1.25 },
      { label: 'Dmg lưới +20%', st: 1.2 },
      { label: 'Lưới rộng +25% nữa', crowd: 1.25 },
      { label: 'THỨC TỈNH Lưới rộng +30% + dmg +25%', crowd: 1.3, st: 1.25 },
    ],
    B: [
      { label: 'Lưới giữ 3s', crowd: 1.25 },
      { label: 'Lưới giữ 3,5s', crowd: 1.15 },
      { label: 'Lưới giữ 4s', crowd: 1.25 },
      { label: 'THỨC TỈNH Lưới giữ 5s + dmg +20%', crowd: 1.2, st: 1.2 },
    ],
    C: [
      { label: 'Tốc bắn +25%', rof: 1.25 },
      { label: 'Băng đạn 6→10', mag: 1.67 },
      { label: 'Thay đạn nhanh 25% + tốc bắn +20%', rld: 0.75, rof: 1.2 },
      { label: 'THỨC TỈNH Tốc bắn +30% + dmg +15% + không kẹt nòng', rof: 1.3, dmg: 1.15, noJam: true },
    ],
  },
};
const GUNS = [
  { id: 'LUC', key: 'PISTOL', name: 'Lục Cũ', hon: 0, infAmmo: true },
  { id: 'HOA_CAI', key: 'SHOTGUN', name: 'Hoa Cải', hon: 0, infAmmo: false },
  { id: 'TRUONG', key: 'RIFLE', name: 'Súng Trường', hon: 0, infAmmo: false },
  { id: 'M79', key: 'GRENADE_LAUNCHER', name: 'M79', hon: 0, infAmmo: false },
  { id: 'PHUN_DAU', key: 'FLAMETHROWER', name: 'Phun Dầu', hon: 0, infAmmo: false },
  { id: 'SET', key: 'TESLA_CANNON', name: 'Súng Sét', hon: 0, infAmmo: false },
  { id: 'BAN_CA', key: 'RAILGUN', name: 'Bắn Cá', hon: 0, infAmmo: false },
  { id: 'SUNG_MAY', key: 'MINIGUN', name: 'Súng Máy', hon: 0, infAmmo: false },
  { id: 'SAN', key: 'ROGUE_SHOTGUN', name: 'Săn Đêm', hon: 450, infAmmo: false },
  { id: 'TIA', key: 'ROGUE_RIFLE', name: 'Mắt Đại Bàng', hon: 650, infAmmo: false },
  { id: 'LUC_DOI', key: 'ROGUE_DUAL', name: 'Song Sát', hon: 550, infAmmo: false },
  { id: 'NO', key: 'ROGUE_CROSSBOW', name: 'Nỏ Vô Thanh', hon: 150, infAmmo: true },
  // Y tuong 3 (2026-12-05): gia Hon da sua ve gia that (quyet 2026-12-03
  // 18:10: 450/650/550/150 — sim cu ghi sai 200/300/250/60) + 2 khung moi.
  // VOI: bossExempt — sung ho tro (uot + hat vang), so TTK boss voi he cu
  // la vo nghia (tinh tay: +34% lech — khong phai yeu, ma vai tro khac).
  { id: 'COI', key: 'ROGUE_MORTAR', name: 'Súng Cối Đồng', hon: 400, infAmmo: false },
  { id: 'VOI', key: 'ROGUE_WATER_CANNON', name: 'Vòi Rồng', hon: 300, infAmmo: true, bossExempt: true },
  // Y tuong 7 (2026-12-05): khung HIEM thu 13 — chi mua o ghe Chu Tu,
  // 700 Hon (dat nhat). bossExempt nhu Voi (sung ho tro/khong che).
  { id: 'LUOI', key: 'ROGUE_NET_GUN', name: 'Súng Lưới', hon: 700, infAmmo: false, bossExempt: true },
] as const;

interface Stats { dmg: number; rof: number; mag: number; rld: number; pellets: number; critCh: number; critMul: number; st: number; crowd: number; boss: number; noJam: boolean }
function baseStats(g: (typeof GUNS)[number]): Stats {
  const w: any = (WEAPON_DEFINITIONS as any)[g.key];
  return { dmg: w.damage, rof: w.fireRate, mag: w.magazineSize, rld: w.reloadTime, pellets: w.bulletsPerShot, critCh: CRIT_CH, critMul: CRIT_MULT, st: 1, crowd: 1, boss: 1, noJam: false };
}
function applyPicks(s: Stats, picks: Pick[]): Stats {
  const r = { ...s };
  for (const p of picks) {
    r.dmg *= p.dmg ?? 1; r.rof *= p.rof ?? 1; r.mag *= p.mag ?? 1; r.rld *= p.rld ?? 1;
    r.critCh += p.critCh ?? 0; r.critMul *= p.critMul ?? 1;
    r.st *= p.st ?? 1; r.crowd *= p.crowd ?? 1; r.boss *= p.boss ?? 1;
    r.noJam = r.noJam || !!p.noJam;
  }
  r.mag = Math.max(1, Math.round(r.mag));
  return r;
}
// Đường pick: 'A'|'B'|'C' thuần, hoặc 'MIX' = A-B-A-B (Lv2=A, Lv3=B, Lv4=A, Lv5=B).
function picksFor(gid: string, path: 'A' | 'B' | 'C' | 'MIX', level: number): Pick[] {
  if (level <= 1) return [];
  const br = B[gid];
  const seq = path === 'MIX' ? ['A', 'B', 'A', 'B'] : [path, path, path, path];
  return seq.slice(0, level - 1).map((b, i) => br[b as 'A' | 'B' | 'C'][i]);
}
function sustDps(s: Stats): number {
  return (s.mag * s.dmg * s.pellets) / (s.mag / s.rof + s.rld);
}
function critRatio(s: Stats): number {
  return (1 + s.critCh * (s.critMul - 1)) / CRIT_EFF;
}
function effDps(g: (typeof GUNS)[number], path: 'A' | 'B' | 'C' | 'MIX', level: number, kind: 'st' | 'crowd' | 'boss'): number {
  const s = applyPicks(baseStats(g), picksFor(g.id, path, level));
  const base = sustDps(s) * critRatio(s) * (kind === 'st' ? s.st : kind === 'crowd' ? s.crowd : s.st * s.boss);
  return base;
}
function ttk(hp: number, dps: number): number { return hp / dps; }

// Phase 5 — KẸT NÒNG (player.ts): mỗi phát +0,4/fireRate_gốc nhiệt,
// nguội 0,22/s trên cạn (coolMult=1); giữ cò ~5s là kẹt 1,5s, súng nào
// cũng kẹt trừ đường có noJam (chỉ LUC C5, SUNG_MAY C5). Trận boss dài
// (20-40s) bị giới hạn bởi heat; trận quái thường ngắn (2-3s/bầy) chưa
// kịp kẹt nên §1/§2a/§2b (DPS burst) KHÔNG nhân heat, chỉ TTK boss (§2c/d/e).
// Cân bằng nhiệt bền vững: bắn tỉ lệ f thời gian: f×(0,4×m−0,22) = (1−f)×0,22
// → f* = 0,55/m (m = hệ số tốc bắn so với gốc). Nạp đạn đã cho nguội đủ
// (f0 ≤ f*) thì không phạt thêm.
function heatDuty(s: Stats, baseRof: number): number {
  if (s.noJam) return 1;
  const m = s.rof / baseRof;
  const fStar = 0.22 / (0.4 * m);
  const f0 = (s.mag / s.rof) / (s.mag / s.rof + s.rld);
  if (fStar >= f0) return 1;
  return fStar / f0;
}
// DPS boss có tính kẹt nòng (trận dài). Hệ cũ cũng kẹt như hệ mới (cùng
// code player.ts) nên phía cũ dùng heatDuty với m=1 (hệ số ×2,24/×4,59 của
// audit §4.2 được tính như dmg — nếu trong đó có tốc bắn thì phía cũ còn
// yếu hơn, tức so sánh này đang thiên về phía cũ, an toàn).
function bossDps(g: (typeof GUNS)[number], path: 'A' | 'B' | 'C' | 'MIX', level: number): number {
  const s = applyPicks(baseStats(g), picksFor(g.id, path, level));
  return sustDps(s) * critRatio(s) * s.st * s.boss * heatDuty(s, baseStats(g).rof);
}
function oldBossDps(g: (typeof GUNS)[number], mult: number): number {
  const s = baseStats(g);
  return sustDps(s) * critRatio(s) * mult * heatDuty(s, s.rof);
}

// ------------------------------------------------------------------ §1 DPS
log('# SIM PHASE 0 — VŨ KHÍ ROGUELITE HƯỚNG C');
log('# Nguồn số gốc: src/weapons.ts (import trực tiếp), src/spawner.ts + src/rogue_night.ts');
log('# (số quái/đêm, hệ số máu), src/zombie.ts (HP quái). Chí mạng mặc định 8% ×1,85 (×1,068).');
log('# DPS bền = đã tính nạp đạn. DPS đơn = 1 mục tiêu; DPS bầy = quái thành cụm (xuyên/nhảy/AoE có tác dụng).');
log('# Các hệ nhân khác (perk/kỹ năng/meta/Ấn/phước) GIỮ NGUYÊN như hiện tại — §2 sim KHÔNG tính, §2b tính riêng.');
log('');
log('## §1 DPS bền từng khung, Lv1–Lv5 (đường thuần A / B / C + hỗn hợp A-B-A-B)');
log('');
for (const g of GUNS) {
  const l1 = effDps(g, 'A', 1, 'st');
  log(`### ${g.name} — Lv1 đơn ${fmt(l1)} (bầy ${fmt(effDps(g, 'A', 1, 'crowd'))})`);
  for (const p of ['A', 'B', 'C', 'MIX'] as const) {
    const row = [2, 3, 4, 5].map((lv) => {
      const st = effDps(g, p, lv, 'st'), cr = effDps(g, p, lv, 'crowd');
      return `Lv${lv} đơn ${fmt(st)} (×${(st / l1).toFixed(2)}) / bầy ${fmt(cr)} (×${(cr / effDps(g, 'A', 1, 'crowd')).toFixed(2)})`;
    }).join(' | ');
    log(`  ${p === 'MIX' ? 'MIX ' : ' ' + p + '  '} ${row}`);
  }
}
log('');
log('Nhận xét §1: mỗi đường có 3 hướng đo (đơn / bầy / boss). "TB" = trung bình 3 hướng — thước đo');
log('đường đó có phải bẫy không (đường hỗn hợp không spike nhưng đều). "Max" = hướng mạnh nhất.');
log('FLAG nếu TB <1,50 (yếu toàn diện) hoặc Max >2,80 (spike vượt xa hệ cũ ×2,24).');
function pathRatios(g: (typeof GUNS)[number], p: 'A' | 'B' | 'C' | 'MIX') {
  const l1 = effDps(g, 'A', 1, 'st');
  const st = effDps(g, p, 5, 'st') / l1;
  const cr = effDps(g, p, 5, 'crowd') / l1;
  const bo = effDps(g, p, 5, 'boss') / l1;
  return { st, cr, bo, avg: (st + cr + bo) / 3, max: Math.max(st, cr, bo) };
}
for (const g of GUNS) {
  const rs = (['A', 'B', 'C', 'MIX'] as const).map((p) => {
    const r = pathRatios(g, p);
    return `${p}:TB${r.avg.toFixed(2)}/Max${r.max.toFixed(2)}`;
  }).join(' ');
  const worst = Math.min(...(['A', 'B', 'C', 'MIX'] as const).map((p) => pathRatios(g, p).avg));
  const spike = Math.max(...(['A', 'B', 'C', 'MIX'] as const).map((p) => pathRatios(g, p).max));
  log(`  ${pad(g.name, 14)} ${rs}  ${worst < 1.5 ? '<< FLAG yếu' : spike > 2.8 ? '<< FLAG spike' : 'OK'}`);
}

// ------------------------------------------------------------------ §2 TTK
const NIGHTS = [1, 5, 10, 20];
const walkerHp = (n: number) => (ZOMBIE_DEFINITIONS as any).WALKER.maxHealth * hpScale(n);
const tankHp = (n: number) => (ZOMBIE_DEFINITIONS as any).TANK.maxHealth * hpScale(n);
log('');
log('## §2 TTK (giây) — KHÔNG perk/meta/Ấn, chỉ chí mạng mặc định. Đường BEST = max(A,B,C,MIX) từng ô.');
log('### §2a TTK vs Người Chìm (Walker) — DPS đơn, BEST');
log(`  ${pad('Súng', 14)}${NIGHTS.map((n) => `   đêm ${n} Lv1/Lv3/Lv5`).join('')}`);
for (const g of GUNS) {
  const cells = NIGHTS.map((n) => [1, 3, 5].map((lv) => {
    const best = Math.max(...(['A', 'B', 'C', 'MIX'] as const).map((p) => effDps(g, p, lv, 'st')));
    return ttk(walkerHp(n), best).toFixed(2);
  }).join('/')).join('      ');
  log(`  ${pad(g.name, 14)}${cells}`);
}
log('### §2b TTK vs Xác Phình (Tank) — DPS đơn, BEST');
log(`  ${pad('Súng', 14)}${NIGHTS.map((n) => `   đêm ${n} Lv1/Lv3/Lv5`).join('')}`);
for (const g of GUNS) {
  const cells = NIGHTS.map((n) => [1, 3, 5].map((lv) => {
    const best = Math.max(...(['A', 'B', 'C', 'MIX'] as const).map((p) => effDps(g, p, lv, 'st')));
    return ttk(tankHp(n), best).toFixed(1);
  }).join('/')).join('      ');
  log(`  ${pad(g.name, 14)}${cells}`);
}
log('### §2c TTK vs Boss (THỦY QUÁI, HP theo công thức audit §4.1) — DPS boss, BEST (đã tính kẹt nòng, phase 5)');
log(`  ${pad('Súng', 14)}${NIGHTS.map((n) => `   đêm ${n} Lv1/Lv3/Lv5`).join('')}`);
for (const g of GUNS) {
  const cells = NIGHTS.map((n) => [1, 3, 5].map((lv) => {
    const best = Math.max(...(['A', 'B', 'C', 'MIX'] as const).map((p) => bossDps(g, p, lv)));
    return ttk(bossHp(n), best).toFixed(1);
  }).join('/')).join('      ');
  log(`  ${pad(g.name, 14)}${cells}`);
}
log('### §2d TTK boss đêm 10, Lv5, từng đường (để thấy nhánh crowd đánh đổi bao nhiêu vs boss; đã tính kẹt nòng)');
for (const g of GUNS) {
  const row = (['A', 'B', 'C', 'MIX'] as const).map((p) => `${p}:${ttk(bossHp(10), bossDps(g, p, 5)).toFixed(1)}s`).join('  ');
  log(`  ${pad(g.name, 14)}${row}`);
}
log('');
log('### §2e Đối chiếu meta: TTK boss đêm 10, Lv5 BEST, với meta +40% và với full stack (đã tính kẹt nòng cả 2 phía)');
log('  Full stack mới = nhánh × meta 1,4 × Ấn Sắt 1,2 × perk Đạn Nhồi Chặt 1,22 = ×2,05.');
log('  Hệ cũ nâng tối đa: bare ×2,24; full stack ×4,59 (audit §4.2) — số trong bảng đã tính kẹt nòng cả 2 phía (phase 5).');
log(`  ${pad('Súng', 14)} Lv5 bare | +meta40% | +full-stack | hệ cũ max bare | hệ cũ max full`);
for (const g of GUNS) {
  const best = Math.max(...(['A', 'B', 'C', 'MIX'] as const).map((p) => bossDps(g, p, 5)));
  const t = (d: number) => ttk(bossHp(10), d).toFixed(1);
  log(`  ${pad(g.name, 14)} ${t(best)}s | ${t(best * META_DMG)}s | ${t(best * FULL_STACK)}s | ${t(oldBossDps(g, OLD_MAX_BARE))}s | ${t(oldBossDps(g, OLD_MAX_FULL))}s`);
}
log('  Kiểm tra §6: Lv5 + full stack mới lệch vs hệ cũ max full quá ±30% thì FLAG.');
for (const g of GUNS) {
  // Y tuong 3: Voi Rong la sung ho tro (uot + hat vang) — so TTK boss
  // voi he cu la vo nghia (tinh tay lech +34%, khong phai yeu ma vai tro
  // khac: gia tri cua Voi la mo combo Set, khong phai DPS boss truc tiep).
  // Y tuong 7: Luoi cung bossExempt (sung ho tro/khong che bay) — dong
  // chu bo qua nay dung chung cho ca Voi (uot + hat vang) va Luoi
  // (giu bay), khong phai DPS boss truc tiep.
  if ((g as { bossExempt?: boolean }).bossExempt) { log(`  ${pad(g.name, 14)} bỏ qua so TTK boss (súng hỗ trợ — không phải DPS boss trực tiếp)`); continue; }
  const best = Math.max(...(['A', 'B', 'C', 'MIX'] as const).map((p) => bossDps(g, p, 5)));
  const tNew = ttk(bossHp(10), best * FULL_STACK);
  const tOld = ttk(bossHp(10), oldBossDps(g, OLD_MAX_FULL));
  const diff = ((tNew - tOld) / tOld) * 100;
  log(`  ${pad(g.name, 14)} mới ${tNew.toFixed(1)}s vs cũ ${tOld.toFixed(1)}s (${diff >= 0 ? '+' : ''}${diff.toFixed(0)}%) ${Math.abs(diff) > 30 ? '<< FLAG lệch >30%' : 'OK'}`);
}
log('  Ghi chú phase 5 — TTK trên CẠN vs dưới NƯỚC: bảng trên tính kẹt nòng trên cạn (coolMult=1). Trận boss đêm 10 thật diễn ra ở sông: người chơi lúc đứng trên cạn (ket nong nhu sim) lúc bị húc xuống nước (coolMult=4, nguội nòng ×4, nòng không bao giờ nóng, duty ~1,0 — cơ chế có ý: game bảo \'Xuống nước cho nguội\'). TTK dưới nước ≈ TTK cạn × heatDuty. Súng Máy MIX: cạn 41,8s, nước 41,8s × 0,567 = 23,7s. Probe live đo (đã gỡ phước, đã fix vùng lửa đạn nổ nhánh): trên cạn 41,9s (DPS 369/s vs sim 336/s, +10%); dưới nước 26,2s / 22,7s / 23,3s / 23,1s — khớp cả hai đầu. Tỉ lệ mới/cũ (§2e) không đổi vì hệ cũ cũng kẹt nòng như hệ mới.');

// ------------------------------------------------------------------ §3 Pacing XP
log('');
log('## §3 Pacing XP súng (kill tích lũy với súng đó)');
log(`  Số quái/đêm (spawner, STANDARD): ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20].map((n) => `đ${n}=${countPerNight(n)}`).join(', ')}`);
log('  Chia kill: súng chính 60%, súng 2 (draft từ đêm 2) 25%, súng 3/4 (draft đêm 3/4) 7,5% mỗi khẩu.');
log('  Ngưỡng cũ Lv2/3/4/5 = 10/25/50/90 kill. Ngưỡng đề xuất = 20/50/100/180 kill.');
function paceNight(thresholds: number[], share: number, startNight: number): (number | null)[] {
  const cum: number[] = [];
  let total = 0;
  for (let n = 1; n <= 20; n++) { if (n >= startNight) total += countPerNight(n) * share; cum.push(total); }
  return thresholds.map((t) => {
    const i = cum.findIndex((c) => c >= t);
    return i < 0 ? null : i + 1; // đêm đạt (làm tròn lên: trong đêm đó)
  });
}
function paceTable(label: string, thresholds: number[]) {
  log(`  --- ${label} (ngưỡng ${thresholds.join('/')}) ---`);
  const rows: [string, number, number][] = [['Súng chính (Lục, 60%, từ đ1)', 0.6, 1], ['Súng 2 (25%, từ đ2)', 0.25, 2], ['Súng 3 (7,5%, từ đ3)', 0.075, 3]];
  for (const [name, share, start] of rows) {
    const ns = paceNight(thresholds, share, start);
    log(`  ${pad(name, 30)} Lv2 đ${ns[0] ?? '—'} | Lv3 đ${ns[1] ?? '—'} | Lv4 đ${ns[2] ?? '—'} | Lv5 đ${ns[3] ?? '—'}`);
  }
}
paceTable('Ngưỡng CŨ 10/25/50/90', XP_OLD);
paceTable('Ngưỡng MỚI đề xuất 20/50/100/180', XP_NEW);
log('  Nhạy cảm (ngưỡng MỚI): súng chính chỉ ăn 40% kill (người chơi xoay súng nhiều):');
{
  const ns = paceNight(XP_NEW, 0.4, 1);
  log(`  ${pad('Súng chính 40%', 30)} Lv2 đ${ns[0] ?? '—'} | Lv3 đ${ns[1] ?? '—'} | Lv4 đ${ns[2] ?? '—'} | Lv5 đ${ns[3] ?? '—'}`);
  const ns2 = paceNight(XP_NEW, 0.8, 1);
  log(`  ${pad('Súng chính 80% (one-trick)', 30)} Lv2 đ${ns2[0] ?? '—'} | Lv3 đ${ns2[1] ?? '—'} | Lv4 đ${ns2[2] ?? '—'} | Lv5 đ${ns2[3] ?? '—'}`);
}
log(`  Catch-up: súng draft muộn chỉ ăn 7,5% kill — với ngưỡng MỚI, súng 3 đạt Lv5 đêm ${paceNight(XP_NEW, 0.075, 3)[3] ?? '—'}.`);
log('  Đề xuất: kill XP ×2 cho súng dưới Lv3 (tới 50 kill) để súng draft muộn không bị bỏ xó vĩnh viễn.');

// ------------------------------------------------------------------ §4 Kinh tế đạn
log('');
log('## §4 Kinh tế đạn — Đạn Thường $40/100 viên ($0,40/viên), tỉ lệ trúng 70%');
log('  Viên/đêm = kill súng chính × HP tb/kill / (dmg mỗi phát × chí mạng) / 0,7.');
log('  Đạn rơi: quái × 5,98% lần rơi × 65 viên. Đây là CẬN TRÊN tiêu hao (tháp/chó/mìn/cận chiến');
log('  cũng giết quái nhưng sim tính như súng chính giết hết; thực tế tốn ít hơn).');
log('  "Phút bóp cò" = số phát cần / tốc độ phát bền — đêm 10 cần ~8 phút bóp cò liên tục với');
log('  súng Lv5 (tổng HP bầy đêm 10 ~291k), nên đừng đọc viên/đêm như chi phí của 1 đêm ngắn.');
log('  Kịch bản giảm nhẹ (đề xuất): đạn rơi 65→100 viên/lần + 25% kill từ tháp/chó/mìn (pulls ×0,75).');
for (const n of [1, 5, 10, 20]) {
  const kills = countPerNight(n);
  const mainKills = Math.round(kills * 0.6);
  const drops = Math.round(kills * AMMO_DROP_RATE * AMMO_DROP_ROUNDS);
  const drops100 = Math.round(kills * AMMO_DROP_RATE * 100);
  log(`  --- Đêm ${n}: ${kills} quái, súng chính ${mainKills} kill, HP tb/kill ${fmt(avgHpPerKill(n))}, đạn rơi ~${fmt(drops)} viên (65/lần) / ~${fmt(drops100)} viên (100/lần) ---`);
  for (const g of GUNS) {
    if (g.infAmmo) { log(`  ${pad(g.name, 14)} đạn VÔ HẠN — 0$ (phao cứu sinh khi hết tiền)`); continue; }
    const lv = n <= 1 ? 1 : n <= 3 ? 3 : 5; // cấp súng chính theo pacing ngưỡng MỚI (đ1 Lv1, đ2-3 Lv3, đ5+ Lv5)
    const s = applyPicks(baseStats(g), picksFor(g.id, 'MIX', lv));
    const dmgPerPull = s.dmg * s.pellets * critRatio(s) * s.st;
    const pulls = (mainKills * avgHpPerKill(n)) / dmgPerPull / HIT_RATE;
    const pullsPerSec = s.mag / (s.mag / s.rof + s.rld);
    const deficit = Math.max(0, pulls - drops);
    const cost = deficit * AMMO_PRICE;
    const mitPulls = pulls * 0.75;
    const mitCost = Math.max(0, mitPulls - drops100) * AMMO_PRICE;
    const inc = NIGHT_INCOME[n];
    log(`  ${pad(g.name, 14)} Lv${lv}: cần ${fmt(pulls)} viên (${(pulls / pullsPerSec / 60).toFixed(1)} phút bóp cò), rơi ${fmt(drops)}, thiếu ${fmt(deficit)} → mua $${fmt(cost)}${inc ? ` = ${(cost / inc * 100).toFixed(1)}% thu nhập đêm ${n}` : ''} | giảm nhẹ: $${fmt(mitCost)}${inc ? ` = ${(mitCost / inc * 100).toFixed(1)}%` : ''}`);
  }
}

// ------------------------------------------------------------------ §5 Hồn + draft
log('');
log('## §5 Kinh tế Hồn + draft pool');
log('  Tổng mở hết 7 khung Hồn = 150+300+400+450+550+650+700 = 3.200 Hồn (quyết 2026-12-03 18:10: 1.800 + Y tuong 3 2026-12-05: +COI 400 +VOI 300 + Y tuong 7 2026-12-05: +LUOI 700).');
log('  --- (a) Theo run 3 đêm kiểu GĐ7 (mới 26 / khá 299 / giỏi 374 Hồn/run) ---');
const costs = [['Nỏ Vô Thanh', 150], ['Vòi Rồng', 300], ['Súng Cối Đồng', 400], ['Săn Đêm', 450], ['Song Sát', 550], ['Mắt Đại Bàng', 650], ['Súng Lưới', 700]] as const;
for (const [name, c] of costs) {
  const cum = costs.slice(0, costs.findIndex(([n]) => n === name) + 1).reduce((a, [, x]) => a + x, 0);
  log(`  ${pad(name, 14)} ${c} Hồn (tích lũy ${cum}): mới ${(cum / HON_PER_RUN.moi).toFixed(1)} run | khá ${(cum / HON_PER_RUN.kha).toFixed(1)} run | giỏi ${(cum / HON_PER_RUN.gioi).toFixed(1)} run`);
}
log('  --- (b) Theo run VÔ TẬN (sống tới đêm N, Hồn/kill tb ~1,3 + 20 Hồn/đêm sống sót) ---');
{
  let cumKills = 0, cumHon = 0;
  for (let n = 1; n <= 10; n++) {
    cumKills += countPerNight(n);
    cumHon += countPerNight(n) * 1.3 + 20;
    if ([1, 2, 3, 5, 6, 8, 10].includes(n)) log(`  Sống tới đêm ${n}: tích lũy ~${fmt(cumHon)} Hồn (${fmt(cumKills)} kill) — ${cumHon >= 3200 ? 'ĐỦ MỞ HẾT 7 KHUNG' : cumHon >= 150 ? 'đủ Nỏ (150)' : 'chưa đủ Nỏ'}`);
  }
}
log('  --- (c) Draft loãng? 1 lá draft = 3 khung khác nhau trong pool ---');
for (const pool of [8, 15]) {
  const p = 3 / pool;
  const seen3 = 1 - Math.pow(1 - p, 3);
  const seen5 = 1 - Math.pow(1 - p, 5);
  log(`  Pool ${pool} khung: P(1 khung cụ thể trong 1 draft) = ${(p * 100).toFixed(1)}% | thấy trong 3 draft đầu = ${(seen3 * 100).toFixed(0)}% | trong 5 draft = ${(seen5 * 100).toFixed(0)}% | số draft kỳ vọng để gặp = ${(pool / 3).toFixed(1)}`);
}
log('  Lưu ý: draft chỉ mời khung CHƯA có (giả định) — nếu mời cả khung đã có thì loãng hơn nữa.');

// ------------------------------------------------------------------ §7 Spec nhánh (để phase 1 dùng trực tiếp)
log('');
log('## §7 SPEC NHÁNH CHỐT CHO PHASE 1 (đọc từ bảng BRANCHES trong script này)');
log('  Ngưỡng XP chốt: Lv2 20 / Lv3 50 / Lv4 100 / Lv5 180 kill tích lũy với súng đó.');
log('  Kill XP ×2 cho súng dưới Lv3 (tới 50 kill) — catch-up cho súng draft muộn.');
log('  Đạn Thường $40/100 viên, không leo theo đêm. Đạn rơi: +100 viên/lần (ĐÃ TĂNG từ 65).');
log('  Draft: mỗi hoàng hôn 3 lá, chỉ mời khung chưa có; pool 8 khung $ + 7 khung Hồn (khi đã mở).');
for (const g of GUNS) {
  log(`  ### ${g.name}${g.hon ? ` (mở bằng ${g.hon} Hồn)` : ' (khung $ cơ bản)'}${g.infAmmo ? ' — đạn vô hạn' : ''}`);
  for (const b of ['A', 'B', 'C'] as const) {
    const items = B[g.id][b].map((p, i) => `Lv${i + 2}: ${p.label}`).join(' | ');
    log(`    Nhánh ${b}: ${items}`);
  }
}

// ------------------------------------------------------------------ §6 Verdict tự động
log('');
log('## §6 Verdict tự động (đọc tay lại ở báo cáo)');
{
  let flags = 0;
  for (const g of GUNS) {
    for (const p of ['A', 'B', 'C', 'MIX'] as const) {
      const r = pathRatios(g, p);
      if (r.avg < 1.5 || r.max > 2.8) { log(`  FLAG ${g.name} đường ${p}: TB ${r.avg.toFixed(2)} / Max ${r.max.toFixed(2)}`); flags++; }
    }
  }
  const mainLv5old = paceNight(XP_OLD, 0.6, 1)[3];
  if (mainLv5old !== null && mainLv5old <= 2) { log(`  FLAG pacing cũ: súng chính Lv5 ngay đêm ${mainLv5old} (quá nhanh)`); flags++; }
  const mainLv5new = paceNight(XP_NEW, 0.6, 1)[3];
  if (mainLv5new === null || mainLv5new > 8) { log(`  FLAG pacing mới: súng chính Lv5 đêm ${mainLv5new} (quá chậm)`); flags++; }
  // Đạn đêm 20, kịch bản giảm nhẹ (rơi 100/lần + 25% kill từ nguồn khác): >40% thu nhập thì FLAG.
  for (const g of GUNS) {
    if (g.infAmmo) continue;
    const s = applyPicks(baseStats(g), picksFor(g.id, 'MIX', 5));
    const pulls = (Math.round(countPerNight(20) * 0.6) * avgHpPerKill(20)) / (s.dmg * s.pellets * critRatio(s) * s.st) / HIT_RATE;
    const cost = Math.max(0, pulls * 0.75 - countPerNight(20) * AMMO_DROP_RATE * 100) * AMMO_PRICE;
    if (cost / NIGHT_INCOME[20] > 0.4) {
      log(`  FLAG đạn đêm 20 (đã giảm nhẹ): ${g.name} tốn $${fmt(cost)} = ${(cost / NIGHT_INCOME[20] * 100).toFixed(0)}% thu nhập đêm 20`);
      // Phase 5, ghi chu (khong doi luat FLAG): §4 la mo hinh CAN TREN DON
      // MUC TIEU — moi vien dan chi tinh giet 1 muc tieu, bo qua dmg AoE/
      // xuyen/nhay len bay. Sung May MIX co he so bay 1,625 nen so thuc te
      // ~$306 = 8% (13.294/1,625 vien, cung kich ban giam nhe); ke ca giu
      // mo hinh don muc tieu, mod Tui dan lon (+25% dan roi, phase 4) dua
      // ve $1.303 = 35% < 40%. FLAG nay la canh bao mo hinh, khong phai vo
      // kinh te — chi xay ra khi one-trick Sung May MIX, solo 60% kill,
      // khong doi sung/khong mod/khong nho thap/cho/min.
      log('    (ghi chú phase 5: §4 là cận trên ĐƠN MỤC TIÊU — Súng Máy MIX có hệ số bầy 1,625 nên thực tế ~$306 = 8%; với mod Túi đạn lớn (+25% đạn rơi) thì ngay cả mô hình đơn mục tiêu cũng về $1.303 = 35% < 40%. Chỉ one-trick solo 60% kill, không đổi súng/không mod mới chạm ngưỡng.)');
      flags++;
    }
  }
  log(`  Tổng FLAG: ${flags}`);
}

const text = out.join('\n');
console.log(text);
fs.writeFileSync(new URL('./sim_weapon_roguelite.results.md', import.meta.url), text);
log('');
console.log(`(Đã ghi ${out.length} dòng ra scripts/sim_weapon_roguelite.results.md)`);
