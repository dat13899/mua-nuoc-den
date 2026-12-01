// V4-M6: tien roi tu quai suy giam theo dem (che do Vo Tan).
// Van de: thu nhap dem tang theo so quai (~763 con/dem 15) trong khi sink chi
// $800 mot lan — nguoi gioi thang du +$157.613 o dem 20 (sim cu, chua tinh tui
// bac). Giam phang NIGHT_CASH_MULT se pha kinh te dau run (dem 1-5 can tien
// xay lang/mua do), nen giam theo dem:
//   - dem <= 5: giu nguyen (f = 1) — kinh te dau run khong doi;
//   - dem > 5: f = (5/dem)^3.25 — dem 6 con 56%, dem 10 con 10,5%, dem 15 con
//     3,2%, dem 20 con 1,2%, dem 30 con 0,26%.
// Audit 5 (A#2/A#11): so mu cu 2,75 khong du khi tinh dung he so Loc
// (+6%/cap, toi da +90%) — thang du that dem 20 +$19.960 (Loc sau DPS) /
// +$29.236 (Loc truoc), dinh dem 10 +$14.233, deu vuot muc tieu +$10.000.
// Tang so mu len 3,25 + sink lap lai (gia dan + phi sua tang theo dem) de
// keo dem 20 ve duoi +$10.000; moc dem 10 van vuot (xem sim_vo_tan_money.ts
// + check_vo_tan.ts) — can user chot lai chu khong tu doi muc tieu.
// R-A#5: giam Loc xuong +5%/cap (toi da +75%) de duong Loc-truoc dem 20
// (+$12.662) ve duoi +$10.000 (+$9.843); duong Loc-sau dem 20 +$3.709 ->
// +$2.382 (van dat), dem 1-5 khong doi (+$6.234, LOC=0 o dem 5).
// Sim (scripts/sim_vo_tan_money.ts) import dung ham nay — khong tu bia so.
// Ap dung cho ca thuong giet quai (game.ts) lan tui bac (hasPurse) va
// thuong Vua Hoi Ma (kingBonus).
export function cashDropDecay(night: number): number {
  if (night <= 5) return 1;
  return Math.pow(5 / night, 3.25);
}
