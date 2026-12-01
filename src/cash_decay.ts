// V4-M6: tien roi tu quai suy giam theo dem (che do Vo Tan).
// Van de: thu nhap dem tang theo so quai (~763 con/dem 15) trong khi sink chi
// $800 mot lan — nguoi gioi thang du +$157.613 o dem 20 (sim cu, chua tinh tui
// bac). Giam phang NIGHT_CASH_MULT se pha kinh te dau run (dem 1-5 can tien
// xay lang/mua do), nen giam theo dem:
//   - dem <= 5: giu nguyen (f = 1) — kinh te dau run khong doi;
//   - dem > 5: f = (5/dem)^2.75 — dem 6 con 61%, dem 10 con 15%, dem 15 con
//     4,9%, dem 20 con 2,2%, dem 30 con 0,7%.
// Sim (scripts/sim_vo_tan_money.ts) import dung ham nay — khong tu bia so.
// Ap dung cho ca thuong giet quai (game.ts) lan tui bac (hasPurse).
export function cashDropDecay(night: number): number {
  if (night <= 5) return 1;
  return Math.pow(5 / night, 2.75);
}
