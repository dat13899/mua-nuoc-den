// P3 farm chan nuoi — logic thuan cho chuong ga/vit/trau
// (plan-nong-trai-day-du.md muc 2). Module thuan nhu farm.ts: khong cham
// DOM/canvas/game; game.ts goi cac ham nay, scripts/check_farm.ts kiem.
//
// Dung dung API farm.ts (FarmSaveData/FarmCoop, advanceFarmDay, damageCoop,
// takeCoopEggs, plowPlot, BUFFALO_MEALS_TO_ADULT, COOP_MAX_HP,
// COOP_REPAIR_WOOD, ANIMAL_BUY_PRICE, EGG_SELL_PRICE,
// LIVE_CHICKEN_SELL_PRICE, ADULT_BUFFALO_SELL_PRICE, CHICKEN_MEAT_YIELD,
// MAX_CHICKENS/MAX_DUCKS/MAX_BUFFALO) — khong viet lai luat de/trung/lon.
//
// MO HINH TRAU (chi dung 2 truong FarmCoop san co: count + meals):
// - count = so trau trong chuong (0..2); meals = so bua cua NGHE hien co.
// - Bat bien: count==2 => co it nhat 1 trau truong thanh (con nghe la con
//   thu 2, meals<5). count==1 => truong thanh iff meals>=5.
// - adults(coop) = count==2 ? (meals>=5 ? 2 : 1) : (meals>=5 ? 1 : 0);
//   calves(coop) = count - adults(coop). Chi duoc mua nghe khi calves==0
//   (toi da 1 nghe/luc); ban trau chi khi adults>0.
// - advanceFarmDay (farm.ts) tang meals khi nghe duoc cho an hom qua —
//   dung nguyen, khong can sua: nghe du 5 bua thi meals==5 => thanh trau.

import {
  ADULT_BUFFALO_SELL_PRICE,
  ANIMAL_BUY_PRICE,
  BUFFALO_MEALS_TO_ADULT,
  CHICKEN_MEAT_YIELD,
  COOP_MAX_HP,
  COOP_REPAIR_WOOD,
  EGG_SELL_PRICE,
  LIVE_CHICKEN_SELL_PRICE,
  MAX_BUFFALO,
  MAX_CHICKENS,
  MAX_DUCKS,
  cropStage,
  isCoopBroken,
  takeCoopEggs,
} from './farm';
import type { FarmCoop, FarmCoopKind, FarmKind, FarmPlot, FarmSaveData } from './types';

export { COOP_MAX_HP, COOP_REPAIR_WOOD };

// ------------------------------------------------------------------ ten loai
export function coopFarmKind(kind: FarmCoopKind): FarmKind {
  return kind === 'GA' ? 'CHUONG_GA' : kind === 'VIT' ? 'CHUONG_VIT' : 'CHUONG_TRAU';
}
/** FarmKind -> loai chuong, null neu khong phai chuong (RUONG/AO_NUOI/BEP_NAU
 *  do P2/P4 — chuong chi co 3 loai nay). */
export function farmKindToCoopKind(fk: FarmKind): FarmCoopKind | null {
  if (fk === 'CHUONG_GA') return 'GA';
  if (fk === 'CHUONG_VIT') return 'VIT';
  if (fk === 'CHUONG_TRAU') return 'TRAU';
  return null;
}
export function coopCap(kind: FarmCoopKind): number {
  return kind === 'GA' ? MAX_CHICKENS : kind === 'VIT' ? MAX_DUCKS : MAX_BUFFALO;
}
export function coopLabel(kind: FarmCoopKind): string {
  return kind === 'GA' ? 'Chuồng gà' : kind === 'VIT' ? 'Chuồng vịt' : 'Chuồng trâu';
}
export function coopAnimalName(kind: FarmCoopKind): string {
  return kind === 'GA' ? 'gà' : kind === 'VIT' ? 'vịt' : 'trâu';
}
export function findCoop(farm: FarmSaveData, kind: FarmCoopKind): FarmCoop | undefined {
  return (farm.coops ?? []).find((c) => c.kind === kind);
}
function replaceCoop(farm: FarmSaveData, next: FarmCoop): FarmSaveData {
  return { ...farm, coops: (farm.coops ?? []).map((c) => (c.kind === next.kind ? next : c)) };
}

// ------------------------------------------------------------------ mua giong
/** Mua 1 con giong (chua tru tien — game tru cash theo `cost` tra ve).
 *  Dieu kien: da co chuong, con cho trong, du tien. Trau: chi mua nghe khi
 *  chua co nghe (toi da 1 nghe/luc — xem mo hinh trau o dau file). */
export function buyAnimal(
  farm: FarmSaveData,
  kind: FarmCoopKind,
  cash: number,
): { farm: FarmSaveData; cost: number } | null {
  const coop = findCoop(farm, kind);
  if (!coop) return null;
  const cost = ANIMAL_BUY_PRICE[kind];
  if (cash < cost) return null;
  if (kind === 'TRAU') {
    if (buffaloCalves(coop) > 0 || coop.count >= MAX_BUFFALO) return null;
    // Nghe moi: dem bua ve 0 (trau truong thanh neu co van la trau cay).
    return { farm: replaceCoop(farm, { ...coop, count: coop.count + 1, meals: 0 }), cost };
  }
  if (coop.count >= coopCap(kind)) return null;
  return { farm: replaceCoop(farm, { ...coop, count: coop.count + 1 }), cost };
}

// ------------------------------------------------------------------ cho an
/** Ghi ngay cho an (fedDay = farmDay hien tai). Dieu kien: co chuong, chuong
 *  chua hong, co con trong chuong, chua cho an hom nay. Game tru RAU truoc
 *  (nguoi choi: pantry; nong dan: kho lang) roi goi ham nay. */
export function markCoopFed(
  farm: FarmSaveData,
  kind: FarmCoopKind,
  farmDay: number,
): { farm: FarmSaveData } | null {
  const coop = findCoop(farm, kind);
  if (!coop || coop.count <= 0 || coop.hp <= 0 || coop.fedDay === farmDay) return null;
  return { farm: replaceCoop(farm, { ...coop, fedDay: farmDay }) };
}

// ------------------------------------------------------------------ trung
/** Ban trung chua thu NGAY TAI CHUONG (truoc khi vao pantry — giu 2 gia
 *  ga $4/vit $5 vi 1 key TRUNG khong chua duoc 2 gia, plan muc 2.2). */
export function sellCoopEggs(
  farm: FarmSaveData,
  kind: FarmCoopKind,
): { farm: FarmSaveData; eggs: number; cash: number } | null {
  const coop = findCoop(farm, kind);
  if (!coop || coop.kind === 'TRAU' || coop.eggs <= 0) return null;
  const eggs = coop.eggs;
  const price = kind === 'VIT' ? EGG_SELL_PRICE.VIT : EGG_SELL_PRICE.GA;
  return { farm: replaceCoop(farm, { ...coop, eggs: 0 }), eggs, cash: eggs * price };
}
/** Thu trung vao pantry TRUNG (chi nau, khong ban le sau do) — tai dung
 *  takeCoopEggs cua farm.ts. */
export function collectCoopEggs(farm: FarmSaveData, kind: FarmCoopKind) {
  const coop = findCoop(farm, kind);
  if (!coop || coop.kind === 'TRAU' || coop.eggs <= 0) return null;
  const r = takeCoopEggs(coop);
  return { farm: replaceCoop(farm, r.coop), eggs: r.eggs };
}

// ------------------------------------------------------------------ ga: ban / lam thit
/** Ban ga song: $12/con, ga roi khoi chuong. */
export function sellChicken(farm: FarmSaveData): { farm: FarmSaveData; cash: number } | null {
  const coop = findCoop(farm, 'GA');
  if (!coop || coop.count <= 0) return null;
  return { farm: replaceCoop(farm, { ...coop, count: coop.count - 1 }), cash: LIVE_CHICKEN_SELL_PRICE };
}
/** Lam thit 1 ga -> 2 THIT_GA (chi nau Com ga, khong ban le). Thit vao kho
 *  lang (stored) — P5 noi pantry literal + ingredientHave/takeIngredients;
 *  P3 chi tra so luong, game tu cat vao stored. */
export function butcherChicken(farm: FarmSaveData): { farm: FarmSaveData; meat: number } | null {
  const coop = findCoop(farm, 'GA');
  if (!coop || coop.count <= 0) return null;
  return { farm: replaceCoop(farm, { ...coop, count: coop.count - 1 }), meat: CHICKEN_MEAT_YIELD };
}

// ------------------------------------------------------------------ trau
/** So trau truong thanh trong chuong (xem mo hinh trau o dau file). */
export function buffaloAdults(coop: FarmCoop): number {
  if (coop.kind !== 'TRAU') return 0;
  if (coop.count >= 2) return coop.meals >= BUFFALO_MEALS_TO_ADULT ? 2 : 1;
  return coop.meals >= BUFFALO_MEALS_TO_ADULT ? 1 : 0;
}
/** So nghe (chua du 5 bua) trong chuong. */
export function buffaloCalves(coop: FarmCoop): number {
  if (coop.kind !== 'TRAU') return 0;
  return Math.max(0, coop.count - buffaloAdults(coop));
}
/** Co trau cay duoc khong (co it nhat 1 trau truong thanh). */
export function hasAdultBuffalo(coop: FarmCoop): boolean {
  return buffaloAdults(coop) > 0;
}
/** Ban trau truong thanh: $120/con. Ban xong nghe (neu co) o lai, giu nguyen
 *  so bua da an; ban con cuoi cung thi meals ve 0. */
export function sellBuffalo(farm: FarmSaveData): { farm: FarmSaveData; cash: number } | null {
  const coop = findCoop(farm, 'TRAU');
  if (!coop || buffaloAdults(coop) <= 0) return null;
  const count = coop.count - 1;
  return {
    farm: replaceCoop(farm, { ...coop, count, meals: count <= 0 ? 0 : coop.meals }),
    cash: ADULT_BUFFALO_SELL_PRICE,
  };
}
/** Trau cay chon 1 o ruong de cay sang nay: o chua chin, chua cay hom nay,
 *  uu tien o lua (plan muc 2.4). Tra ve null neu khong co trau cay / khong
 *  co o can cay. Game ap plowPlot + ghi cell vao tap da cay. */
export function buffaloPlowTarget(
  farm: FarmSaveData,
  farmDay: number,
  plowedCells: ReadonlySet<number>,
): FarmPlot | null {
  const coop = findCoop(farm, 'TRAU');
  if (!coop || !hasAdultBuffalo(coop) || coop.hp <= 0) return null;
  const cands = (farm.plots ?? []).filter(
    (p) => p.crop && !plowedCells.has(p.cell) && cropStage(p, farmDay) < 2,
  );
  if (!cands.length) return null;
  return cands.find((p) => p.crop === 'LUA') ?? cands[0];
}

// ------------------------------------------------------------------ chuong HP / sua
export function coopNeedsRepair(coop: FarmCoop): boolean {
  return coop.hp < COOP_MAX_HP;
}
/** Sua chuong hong (2 go, game tru truoc): HP ve 30. Chi sua khi hp<30. */
export function repairCoop(farm: FarmSaveData, kind: FarmCoopKind): { farm: FarmSaveData } | null {
  const coop = findCoop(farm, kind);
  if (!coop || coop.hp >= COOP_MAX_HP) return null;
  return { farm: replaceCoop(farm, { ...coop, hp: COOP_MAX_HP }) };
}
/** Chuong vo (HP 0) thi mat 1 con/10 giay — trau KHONG chet duoc (plan 2.6). */
export function coopLosesAnimal(coop: FarmCoop): boolean {
  return isCoopBroken(coop) && coop.count > 0 && coop.kind !== 'TRAU';
}
/** Bo 1 con khoi chuong vo (zombie bat mat). Trau khong dung ham nay. */
export function loseCoopAnimal(farm: FarmSaveData, kind: FarmCoopKind): { farm: FarmSaveData } | null {
  const coop = findCoop(farm, kind);
  if (!coop || !coopLosesAnimal(coop)) return null;
  return { farm: replaceCoop(farm, { ...coop, count: coop.count - 1 }) };
}

// ------------------------------------------------------------------ vit bao dong
/** Vit keu khi: co vit, chuong chua hong, duoc cho an hom nay (vit doi
 *  khong keu), zombie trong vong 200 world quanh chuong (game kiem tra
 *  khoang cach roi truyen `zombieNear`). Keu khong duoi duoc zombie. */
export function duckAlarmShouldSound(coop: FarmCoop, farmDay: number, zombieNear: boolean): boolean {
  return coop.kind === 'VIT' && coop.count > 0 && coop.hp > 0 && coop.fedDay === farmDay && zombieNear;
}

// ------------------------------------------------------------------ kho lang
/** Tru n don vi khoi kho lang (stored {id, n}[]) — tra so tru duoc thuc te
 *  (0..n). Dung cho nong dan cho an ho (lay RAU trong kho) + sua chuong. */
export function takeFromStored(stored: { id: string; n: number }[], id: string, n: number): number {
  const it = stored.find((x) => x.id === id);
  if (!it || it.n <= 0) return 0;
  const take = Math.min(n, it.n);
  it.n -= take;
  if (it.n <= 0) stored.splice(stored.indexOf(it), 1);
  return take;
}

// ------------------------------------------------------------------ dong trang thai
/** Dong tom tat chuong (bang Dan + prompt E): so con / trung / bua / HP. */
export function coopSummary(coop: FarmCoop, farmDay: number): string {
  const kind = coop.kind;
  const hp = coop.hp <= 0 ? 'HỎNG' : coop.hp < COOP_MAX_HP ? `${coop.hp}/30 HP` : '';
  if (kind === 'TRAU') {
    const a = buffaloAdults(coop);
    const c = buffaloCalves(coop);
    const parts: string[] = [];
    if (a > 0) parts.push(`${a} trâu cày`);
    if (c > 0) parts.push(`1 nghé (${coop.meals}/5 bữa)`);
    if (!parts.length) parts.push('trống');
    if (hp) parts.push(hp);
    return parts.join(' · ');
  }
  const fed = coop.fedDay === farmDay ? 'đã ăn' : 'chưa ăn';
  const eggs = coop.eggs > 0 ? ` · ${coop.eggs} trứng` : '';
  const base = `${coop.count} ${kind === 'GA' ? 'gà' : 'vịt'} · ${fed}${eggs}`;
  return hp ? `${base} · ${hp}` : base;
}

/** Gia trung hien tai (de prompt/menu dung chung). */
export function coopEggPrice(kind: FarmCoopKind): number {
  return kind === 'VIT' ? EGG_SELL_PRICE.VIT : EGG_SELL_PRICE.GA;
}
