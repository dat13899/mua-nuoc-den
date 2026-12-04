// Nong trai day du — du lieu + logic thuan (plan-nong-trai-day-du.md).
// Module thuan nhu folk_roles.ts / plaza_grid.ts: khong cham DOM/canvas/
// game, check Node import duoc. Game (game.ts, P2-P5) goi cac ham nay.
//
// QUY UOC NGAY (quan trong, P2-P5 phai theo dung):
// - farmDay = tong so dem da choi, tang 1 o moi dawnRebuild, KHONG reset
//   theo run. Moi moc thoi gian farm (plantedDay/wateredDay/stockedDay/
//   fedDay/scaredDay) deu la gia tri farmDay; -1 nghia la "chua bao gio".
// - Cay/ca "lon" khong luu tuoi rieng: tuoi = farmDay - plantedDay
//   (hoac - stockedDay). Ngay nao khong lon duoc (khong tuoi / khong cho
//   an / bi hoang) thi dich plantedDay/stockedDay +1 o binh minh, nen tuoi
//   dung yen — khong can them truong growth vao save.
// - Moi hieu o binh minh tinh theo NGAY HOM QUA (farmDay truoc khi tang):
//   tuoi hom qua, cho an hom qua, thi "hom qua" = farmDay cu.
//
// AO_CA (bay ao cu) vs AO_NUOI (ao farm) — da do P1 (2026-12-04):
// - AO_CA GIU HO AO qua run, MAT CA qua run. Chung cu: AO_CA co trong
//   PERSISTENT_BUILD_COSTS ($50 + 5 go, bigupdate.ts:325), map ve
//   VUON_LANG, duoc khoi phuc moi run qua restorePersistentStructures()
//   (game.ts:10254) -> spawnPersistentStructure() -> addTrap('AO_CA')
//   voi life 1e9 (PERSISTENT_RUNTIME_MAX). Nhung KHONG co trang thai ca
//   nao duoc luu: Trap chi co co `fed?: boolean` chay theo run
//   (village.ts:91), moi binh minh moi ao cho fed?3:1 CA vao pantry
//   (game.ts:2831) roi fed=false; pantry reset moi run. Village.reset()
//   xoa het traps moi run, chi ban ghi VillageStructure la con. Them
//   nua: moi dem moi ao AO_CA co 25% moc 1 WALKER tu ao (game.ts:2414).
// - AO_NUOI KHAC O 3 DIEM: (1) ca la dan nuoi co loai + so con + ngay
//   tha, luu trong FarmSaveData.ponds nen GIU QUA RUN; (2) ca lon theo
//   ngay (3-6 ngay tuy loai), cho an theo loai, thu hoach thanh thit CA
//   nau an; (3) khong moc zombie, chi HOANG (mat ngay lon) khi zombie
//   toi gan. AO_NUOI khong phai trap, khong di qua village.traps.
// - Lu ca loc / lu ca ro cu giu nguyen 100% (plan muc 3.8, quyet dinh
//   2C): lu ban song lay tien, ao nuoi thit de nau — 2 gia khac nhau
//   cho cung loai la co tinh, giai thich trong mo ta ao/lu + codex.

import type {
  FarmCoop,
  FarmCoopKind,
  FarmCropId,
  FarmFishId,
  FarmPlot,
  FarmPond,
  FarmSaveData,
  FarmUnlockId,
} from './types';

// ------------------------------------------------------------------ id mo khoa
export const FARM_UNLOCK_IDS: FarmUnlockId[] = ['N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9'];
export const FARM_KINDS = ['RUONG', 'AO_NUOI', 'CHUONG_GA', 'CHUONG_VIT', 'CHUONG_TRAU', 'BEP_NAU'] as const;
export const FARM_CROP_IDS: FarmCropId[] = ['LUA', 'RAU', 'CU', 'OT', 'BI'];
export const FARM_FISH_IDS: FarmFishId[] = ['RO', 'TRA', 'TRE', 'LOC'];
export const FARM_COOP_KINDS: FarmCoopKind[] = ['GA', 'VIT', 'TRAU'];

// ------------------------------------------------------------------ gia xay (plan muc 9.1a + quyet dinh 11.1 #4/#5)
// $ + go meta (VillageSaveData.wood), KHONG leo gia +10%/cai.
export interface FarmBuildCost {
  cash: number;
  wood: number;
}
export const FARM_BUILD_COSTS: Record<string, FarmBuildCost> = {
  RUONG: { cash: 20, wood: 4 },
  CHUONG_GA: { cash: 40, wood: 6 },
  CHUONG_VIT: { cash: 40, wood: 6 },
  CHUONG_TRAU: { cash: 80, wood: 10 },
  AO_NUOI: { cash: 50, wood: 8 },
  BEP_NAU: { cash: 30, wood: 6 },
};
/** Tong gia farm du (8 ruong + 3 chuong + 3 ao + 1 bep): $500 + 84 go. */
export function totalFarmBuildCost(): FarmBuildCost {
  return { cash: 8 * 20 + 40 + 40 + 80 + 3 * 50 + 30, wood: 8 * 4 + 6 + 6 + 10 + 3 * 8 + 6 };
}

// ------------------------------------------------------------------ tran cung
export const MAX_FARM_PLOTS = 8;
export const MAX_FARM_PONDS = 3;
export const MAX_FARM_KITCHEN = 1;
export const MAX_CHICKENS = 6;
export const MAX_DUCKS = 6;
export const MAX_BUFFALO = 2;
export const MAX_FISH_PER_POND = 5;
export const COOP_MAX_HP = 30;
export const COOP_REPAIR_WOOD = 2;
export const BUFFALO_MEALS_TO_ADULT = 5;
export const MAX_DISHES_TO_SELL_PER_DAY = 3;
export const FARMER_PLOTS_PER_DAY = 2;
export const DUCK_ALARM_RANGE = 200;
export const POND_SCARE_RANGE = 150;

// ------------------------------------------------------------------ gia mua/ban vat nuoi + ca giong
export const ANIMAL_BUY_PRICE = { GA: 15, VIT: 20, TRAU: 80 } as const;
export const LIVE_CHICKEN_SELL_PRICE = 12;
export const ADULT_BUFFALO_SELL_PRICE = 120;
/** Lam thit 1 ga -> 2 THIT_GA (chi nau, khong ban le). */
export const CHICKEN_MEAT_YIELD = 2;
export const EGG_SELL_PRICE = { GA: 4, VIT: 5 } as const;
/** Gia ban le qua sap Buon ban (menu ban moi, quyet dinh 1A). CA $10 la
 *  gia tri doi chieu theo mam (3 CA -> $30); CU $8 theo sweetPotato.sell. */
export const FARM_MARKET_PRICES: Record<string, number> = {
  GAO: 4, RAU: 3, CU: 8, OT: 5, TRUNG_GA: 4, TRUNG_VIT: 5, CA: 10,
};

// ------------------------------------------------------------------ P4: giong ca + menu ban o sap
/** 1 don vi giong trong kho lang (stored) = 1 lua 5 con cung loai. Mua o
 *  ghe ca giong (cho noi, MarketKind CA_GIONG), tha xuong ao trong bang E.
 *  Giong nam trong stored (giu qua run, co suc chua) chu khong phai pantry
 *  (reset moi run) — mua giong chieu nay, mai tha van con. */
export const POND_SEED_BATCH = 5;
export const FISH_SEED_STORED_ID: Record<FarmFishId, string> = {
  RO: 'GIONG_RO', TRA: 'GIONG_TRA', TRE: 'GIONG_TRE', LOC: 'GIONG_LOC',
};
/** Gia 1 lua giong (5 con) = 5 x gia giong/con (plan muc 3.2). */
export function seedBatchPrice(fish: FarmFishId): number {
  return POND_SEED_BATCH * FISH_DEFS[fish].seedPrice;
}

/** Hang ban o sap Buon ban (menu ban moi P4, quyet dinh 1A).
 *  source 'stored' = kho lang (giu qua run), 'pantry' = kho bep theo run.
 *  LUAT GIA CA (P4, lech plan muc 3.2 — ghi ro de khoi ban lai):
 *  - Thit ca CA ban GIA PHANG $10/thit, KHONG theo gia tung loai ($6/$8/
 *    $9/$15 o bang 3.2). Vi thu hoach do CA vao kho chung (1 key CA cho
 *    ca 4 loai, nhu DISHES dung CA chung) nen luc ban khong biet thit cua
 *    loai nao. Gia $10 la trung binh co trong so: ro $6/thit re hon, tra
 *    $8 gan dung, tre $9 gan dung, loc $15 dat hon — loc loi nhat khi NAU
 *    (1 CA nau Canh chua $40 / Ca kho $30) chu khong phai khi ban song.
 *  - TRUNG ban $4/quả (gia trung ga). Trung vit $5 CHI ban duoc tai
 *    chuong truoc khi vao pantry (P0.4: 1 key TRUNG chung khong chua
 *    duoc 2 gia); trung da vao pantry thi ban $4 qua sap. */
export interface FarmSellGood {
  key: string;
  label: string;
  price: number;
  source: 'stored' | 'pantry';
}
export const FARM_SELL_GOODS: FarmSellGood[] = [
  { key: 'GAO', label: 'Gạo', price: 4, source: 'stored' },
  { key: 'RAU', label: 'Rau muống', price: 3, source: 'stored' },
  { key: 'CU', label: 'Khoai lang', price: 8, source: 'stored' },
  { key: 'OT', label: 'Ớt hiểm', price: 5, source: 'stored' },
  { key: 'BI', label: 'Bí đỏ', price: 14, source: 'stored' },
  { key: 'CA', label: 'Thịt cá', price: 10, source: 'stored' },
  { key: 'TRUNG', label: 'Trứng', price: 4, source: 'pantry' },
];
/** Du tru CA toi thieu truoc khi ban (muc 3.3 + P0.3 #5): ca loc an 1 CA/
 *  ngay, mon ca can CA, mam cung can CA — ban het CA lam ca loc chet doi
 *  (sim P0: 15 con chet/30 ngay khi du tru chi 1). Menu ban chi ban phan
 *  CA tren muc du tru nay; cho ca an luon uu tien truoc khi ban. */
export const CA_RESERVE_FOR_FEED = 6;
/** So CA duoc phep ban = phan tren du tru (0 neu duoi du tru). */
export function farmSellableCa(totalCa: number): number {
  return Math.max(0, totalCa - CA_RESERVE_FOR_FEED);
}

// ------------------------------------------------------------------ bang cay (plan muc 1.2)
// yieldKey = key kho lang (stored) / pantry nhan duoc khi thu hoach.
export interface CropDef {
  id: FarmCropId;
  name: string;
  days: number;
  yield: number;
  yieldKey: string;
  sellPrice: number;
  needsWater: boolean;
  /** Ten ham bake trong farm_sprites.ts (nhan stage 0|1|2). */
  spriteFn: string;
}
export const CROP_DEFS: Record<FarmCropId, CropDef> = {
  LUA: { id: 'LUA', name: 'Lúa', days: 3, yield: 4, yieldKey: 'GAO', sellPrice: 4, needsWater: false, spriteFn: 'bakeCropRice' },
  RAU: { id: 'RAU', name: 'Rau muống', days: 2, yield: 3, yieldKey: 'RAU', sellPrice: 3, needsWater: true, spriteFn: 'bakeCropRau' },
  CU: { id: 'CU', name: 'Khoai lang', days: 3, yield: 3, yieldKey: 'CU', sellPrice: 8, needsWater: true, spriteFn: 'bakeCropKhoai' },
  OT: { id: 'OT', name: 'Ớt hiểm', days: 4, yield: 4, yieldKey: 'OT', sellPrice: 5, needsWater: true, spriteFn: 'bakeCropOt' },
  // IDEA-MERCHANT — Bi do: hat giong hiem chi mua o thuong nhan lang thang
  // ($250, mo vinh vien qua co biUnlocked, khong qua quest N). 5 ngay, 2
  // trai x $14 = $28/vu/o (~$5,6/ngay — ngang OT/LUA, duoi CU, khong pha
  // kinh te vi tranh o ruong voi 4 cay cu).
  BI: { id: 'BI', name: 'Bí đỏ', days: 5, yield: 2, yieldKey: 'BI', sellPrice: 14, needsWater: true, spriteFn: 'bakeCropBi' },
};

// ------------------------------------------------------------------ bang ca (plan muc 3.2)
// feedEvery: so ngay giua 2 lan cho an (TRE an thua: 2 ngay/lan van lon deu).
// pricePerFish = gia ban theo loai (thit x gia/thit); seed = gia giong/con.
export interface FishDef {
  id: FarmFishId;
  name: string;
  days: number;
  feedKey: string;
  feedAmount: number;
  feedEvery: number;
  meatPerFish: number;
  sellPerMeat: number;
  pricePerFish: number;
  seedPrice: number;
  spriteFn: string;
}
export const FISH_DEFS: Record<FarmFishId, FishDef> = {
  RO: { id: 'RO', name: 'Cá rô', days: 3, feedKey: 'RAU', feedAmount: 1, feedEvery: 1, meatPerFish: 2, sellPerMeat: 6, pricePerFish: 12, seedPrice: 8, spriteFn: 'bakeFishCaRo' },
  TRA: { id: 'TRA', name: 'Cá tra', days: 4, feedKey: 'GAO', feedAmount: 1, feedEvery: 1, meatPerFish: 3, sellPerMeat: 8, pricePerFish: 24, seedPrice: 10, spriteFn: 'bakeFishCaTra' },
  TRE: { id: 'TRE', name: 'Cá trê', days: 5, feedKey: 'RAU', feedAmount: 1, feedEvery: 2, meatPerFish: 3, sellPerMeat: 9, pricePerFish: 27, seedPrice: 12, spriteFn: 'bakeFishCaTre' },
  LOC: { id: 'LOC', name: 'Cá lóc', days: 6, feedKey: 'CA', feedAmount: 1, feedEvery: 1, meatPerFish: 2, sellPerMeat: 15, pricePerFish: 30, seedPrice: 15, spriteFn: 'bakeFishCaLoc' },
};

// ------------------------------------------------------------------ cong thuc farm (plan muc 4.2)
// 4 mon MOI them vao DISHES o P5 + 2 mon CU mo qua quest (khong them dong).
// buff: buff dem theo dishBuffFor — CANH (fear30) va CA KHO (damage) dung
// tien to ten nen co san; 'Cơm gà'/'Cơm trứng' CAN SUA dishBuffFor o P5
// (hien tra null vi khong khop tien to nao). Gia Ca kho nghe: plan khong
// ghi rieng — lay cung gia Ca kho ot hiem (cung 1 CA + 1 gia vi, cung
// +20 HP); P5 chot lai khi mo menu ban.
export type FarmDishBuff = 'damage' | 'fear30' | 'hon20' | null;
export interface FarmDishDef {
  name: string;
  use: Partial<Record<string, number>>;
  hp: number;
  buff: FarmDishBuff;
  sellPrice: number;
  isNew: boolean;
  buffNote: string;
}
export const FARM_DISH_DEFS: FarmDishDef[] = [
  { name: 'Canh chua cá đồng', use: { CA: 1, RAU: 1 }, hp: 50, buff: 'fear30', sellPrice: 40, isNew: true, buffNote: 'Canh -> khang so 30% (dishBuffFor co san)' },
  { name: 'Cơm trứng', use: { GAO: 1, TRUNG: 2 }, hp: 35, buff: 'hon20', sellPrice: 30, isNew: true, buffNote: 'CAN SUA dishBuffFor o P5 (ten Com khong khop nhom Goi)' },
  { name: 'Cá kho ớt hiểm', use: { CA: 1, OT: 1 }, hp: 20, buff: 'damage', sellPrice: 30, isNew: false, buffNote: 'Mon cu trong DISHES, mo qua quest N8; Ca kho -> +10% dmg' },
  { name: 'Canh rau', use: { RAU: 2 }, hp: 25, buff: 'fear30', sellPrice: 15, isNew: true, buffNote: 'Canh -> khang so 30% (plan cu ghi 20% la sai, P0.4)' },
  { name: 'Cá kho nghệ', use: { CA: 1, NGH: 1 }, hp: 20, buff: 'damage', sellPrice: 30, isNew: false, buffNote: 'Mon cu trong DISHES, mo qua quest N8; Ca kho -> +10% dmg' },
  { name: 'Cơm gà', use: { GAO: 1, THIT_GA: 1 }, hp: 40, buff: 'damage', sellPrice: 25, isNew: true, buffNote: 'CAN SUA dishBuffFor o P5; gia $25 (da ha tu $35 vi 1 ga -> 2 Com ga loi hon ban song $50, P0.3 #6)' },
];
/** Thu tu uu tien nau de ban (theo margin, nhu sim P0): mon dat truoc. */
export const FARM_DISH_SELL_ORDER: string[] = [
  'Canh chua cá đồng', 'Cơm trứng', 'Cá kho ớt hiểm', 'Canh rau',
];
export const FARM_DISH_NAMES: string[] = FARM_DISH_DEFS.map((d) => d.name);
export function farmDishDef(name: string): FarmDishDef | undefined {
  return FARM_DISH_DEFS.find((d) => d.name === name);
}

// ------------------------------------------------------------------ P5: mon nau de ban + quest N9
/** Id kho lang cho mon nau san (nau de ban o bep -> vao kho -> ban o sap).
 *  1 id/mon, khong dung chung voi nguyen lieu (CA/GAO/...) de sap biet gia. */
export const FARM_DISH_STORED_ID: Record<string, string> = {
  'Cơm gà': 'MON_COM_GA',
  'Canh rau': 'MON_CANH_RAU',
  'Canh chua cá đồng': 'MON_CANH_CHUA',
  'Cơm trứng': 'MON_COM_TRUNG',
  'Cá kho ớt hiểm': 'MON_CA_KHO_OT',
  'Cá kho nghệ': 'MON_CA_KHO_NGHE',
};
export function farmDishStoredId(name: string): string | undefined {
  return FARM_DISH_STORED_ID[name];
}
/** Quest mo khoa tung mon (de menu bep/bang Dan hien o khoa dung). */
export function farmDishUnlockQuest(name: string): FarmUnlockId {
  if (name === 'Canh rau' || name === 'Cơm trứng') return 'N4';
  if (name === 'Canh chua cá đồng' || name === 'Cá kho ớt hiểm' || name === 'Cá kho nghệ') return 'N8';
  return 'N9';
}
/** Quest mo khoa tung chuong (P3 thieu gate nay — chuong dung duoc ngay). */
export function coopUnlockQuest(kind: FarmCoopKind): FarmUnlockId {
  if (kind === 'GA') return 'N2';
  if (kind === 'VIT') return 'N6';
  return 'N5';
}
/** So mon nau de ban hom nay (dishSellDay = farmDay da nau, -1 = chua nau). */
export function dishesCookedToSellToday(farm: FarmSaveData, farmDay: number): number {
  return farm.dishSellDay === farmDay ? farm.dishSellCount ?? 0 : 0;
}
/** Hom nay con nau de ban duoc khong (tran 3 mon/ngay, plan muc 4.3). */
export function canCookDishToSell(farm: FarmSaveData, farmDay: number): boolean {
  return dishesCookedToSellToday(farm, farmDay) < MAX_DISHES_TO_SELL_PER_DAY;
}
/** Ghi 1 mon nau de ban (tang dem ngay do). */
export function recordCookedDishToSell(farm: FarmSaveData, farmDay: number): FarmSaveData {
  return { ...farm, dishSellDay: farmDay, dishSellCount: dishesCookedToSellToday(farm, farmDay) + 1 };
}
/** Tien do N9 (plan muc 5.2): 4 dieu kien trang thai — 4 o ruong + 2 chuong +
 *  2 ao + nau du 5 mon farm (khac nhau). Tra so dieu kien da dat (0..4). */
export function farmN9Progress(farm: FarmSaveData): number {
  let n = 0;
  if ((farm.plots ?? []).length >= 4) n++;
  if ((farm.coops ?? []).length >= 2) n++;
  if ((farm.ponds ?? []).length >= 2) n++;
  if ((farm.cooked ?? []).length >= 5) n++;
  return n;
}
export const FARM_N9_GOAL = 4;

// ------------------------------------------------------------------ sprite (farm_sprites.ts, de P2/P4 dung chung ten)
export const FARM_SPRITE_FNS = {
  crop: { LUA: 'bakeCropRice', RAU: 'bakeCropRau', CU: 'bakeCropKhoai', OT: 'bakeCropOt' } as Record<FarmCropId, string>,
  fish: { RO: 'bakeFishCaRo', TRA: 'bakeFishCaTra', TRE: 'bakeFishCaTre', LOC: 'bakeFishCaLoc' } as Record<FarmFishId, string>,
  coop: { GA: 'bakePenGa', VIT: 'bakePenVit', TRAU: 'bakePenTrau' } as Record<FarmCoopKind, string>,
  pond: 'bakePond',
  kitchen: 'bakeBepNau',
  fieldEmpty: 'bakeFieldEmpty',
  icons: { water: 'bakeIconWater', egg: 'bakeIconEgg', alert: 'bakeIconAlert', feed: 'bakeIconFeed', smoke: 'bakeIconSmoke' },
} as const;

// ------------------------------------------------------------------ mo khoa theo quest N0-N9 (plan muc 5.2)
export function maxPlotsForUnlocks(unlocks: readonly FarmUnlockId[]): number {
  if (unlocks.includes('N9')) return 8;
  if (unlocks.includes('N4')) return 6;
  if (unlocks.includes('N1')) return 4;
  if (unlocks.includes('N0')) return 2;
  return 0;
}
/** Cay nao duoc gieo theo quest da xong (P2 — plan muc 5.2 chi ghi ro
 *  LUA <- N0, RAU <- N1; CU la cay co ban nen mo cung dot RAU (N1), OT la
 *  gia vi nau ca kho nen mo cung bep nau (N4). P5 dieu chinh neu quest
 *  chot khac — chi sua 1 cho nay). */
export function cropUnlocked(crop: FarmCropId, unlocks: readonly FarmUnlockId[]): boolean {
  if (crop === 'LUA') return unlocks.includes('N0');
  if (crop === 'RAU' || crop === 'CU') return unlocks.includes('N1');
  // IDEA-MERCHANT — BI mo qua co biUnlocked (game.ts farmUnlocksOpen tu
  // them 'NBI' vao danh sach luc chay, khong luu vao unlocks).
  if (crop === 'BI') return unlocks.includes('NBI');
  return unlocks.includes('N4');
}
export function unlockedCrops(unlocks: readonly FarmUnlockId[]): FarmCropId[] {
  return FARM_CROP_IDS.filter((c) => cropUnlocked(c, unlocks));
}
export function cropUnlockQuest(crop: FarmCropId): FarmUnlockId {
  if (crop === 'LUA') return 'N0';
  if (crop === 'RAU' || crop === 'CU') return 'N1';
  if (crop === 'BI') return 'NBI';
  return 'N4';
}
export function coopUnlocked(kind: FarmCoopKind, unlocks: readonly FarmUnlockId[]): boolean {
  if (kind === 'GA') return unlocks.includes('N2');
  if (kind === 'VIT') return unlocks.includes('N6');
  return unlocks.includes('N5');
}
export function pondSlotsForUnlocks(unlocks: readonly FarmUnlockId[]): number {
  if (unlocks.includes('N8')) return 3;
  if (unlocks.includes('N7')) return 2;
  if (unlocks.includes('N3')) return 1;
  return 0;
}
export function fishUnlocked(fish: FarmFishId, unlocks: readonly FarmUnlockId[]): boolean {
  if (fish === 'RO') return unlocks.includes('N3');
  if (fish === 'TRA' || fish === 'TRE') return unlocks.includes('N7');
  return unlocks.includes('N8');
}
export function kitchenUnlocked(unlocks: readonly FarmUnlockId[]): boolean {
  return unlocks.includes('N4');
}
/** Ten mon mo theo quest: N4 -> Canh rau + Com trung; N8 -> Canh chua ca
 *  dong + Ca kho ot hiem + Ca kho nghe; N9 -> Com ga. */
export function recipesUnlocked(unlocks: readonly FarmUnlockId[]): string[] {
  const out: string[] = [];
  if (unlocks.includes('N4')) out.push('Canh rau', 'Cơm trứng');
  if (unlocks.includes('N8')) out.push('Canh chua cá đồng', 'Cá kho ớt hiểm', 'Cá kho nghệ');
  if (unlocks.includes('N9')) out.push('Cơm gà');
  return out;
}

// ------------------------------------------------------------------ save: mac dinh + chuan hoa
export function defaultFarmSave(): FarmSaveData {
  return { unlocks: [], plots: [], coops: [], ponds: [], kitchen: null, recipes: [], cooked: [], dishSellDay: -1, dishSellCount: 0, farmDay: 0 };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function intOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : fallback;
}
function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
function uniqKnown<T extends string>(arr: unknown, known: readonly T[]): T[] {
  if (!Array.isArray(arr)) return [];
  const out: T[] = [];
  for (const v of arr) {
    if (typeof v === 'string' && (known as readonly string[]).includes(v) && !out.includes(v as T)) out.push(v as T);
  }
  return out;
}

/** Chuan hoa farm doc tu save: thieu/hong -> mac dinh hop le, khong throw.
 *  Luon tra ve object DAY DU cac truong (de P2-P5 dung `farm.plots` truc
 *  tiep); bigupdate.ts chi gan key `farm` khi save cu da co key nay. */
export function normalizeFarmSave(raw: unknown): FarmSaveData {
  const d = defaultFarmSave();
  if (!isRecord(raw)) return d;
  d.unlocks = uniqKnown(raw.unlocks, FARM_UNLOCK_IDS);
  // IDEA-MERCHANT — co mo hat bi do (luu rieng, khong qua unlocks). Chi ghi
  // khi true de save cu khong co co nay round-trip nguyen ven (khong them
  // field false thua).
  if (raw.biUnlocked === true) d.biUnlocked = true;
  if (Array.isArray(raw.plots)) {
    const seenCells = new Set<number>();
    for (const p of raw.plots) {
      if (!isRecord(p)) continue;
      const cell = intOr(p.cell, -1);
      if (cell < 0 || seenCells.has(cell)) continue;
      if (typeof p.x !== 'number' || !Number.isFinite(p.x) || typeof p.y !== 'number' || !Number.isFinite(p.y)) continue;
      const crop = typeof p.crop === 'string' && (FARM_CROP_IDS as readonly string[]).includes(p.crop)
        ? (p.crop as FarmCropId) : null;
      seenCells.add(cell);
      d.plots!.push({
        x: p.x, y: p.y, cell, crop,
        plantedDay: Math.max(0, intOr(p.plantedDay, 0)),
        wateredDay: Math.max(-1, intOr(p.wateredDay, -1)),
      });
    }
  }
  if (Array.isArray(raw.coops)) {
    const seenKinds = new Set<FarmCoopKind>();
    for (const c of raw.coops) {
      if (!isRecord(c)) continue;
      if (typeof c.kind !== 'string' || !(FARM_COOP_KINDS as readonly string[]).includes(c.kind)) continue;
      const kind = c.kind as FarmCoopKind;
      if (seenKinds.has(kind)) continue;
      const cell = intOr(c.cell, -1);
      if (cell < 0) continue;
      if (typeof c.x !== 'number' || !Number.isFinite(c.x) || typeof c.y !== 'number' || !Number.isFinite(c.y)) continue;
      const cap = kind === 'GA' ? MAX_CHICKENS : kind === 'VIT' ? MAX_DUCKS : MAX_BUFFALO;
      seenKinds.add(kind);
      d.coops!.push({
        kind, x: c.x, y: c.y, cell,
        count: clampInt(intOr(c.count, 0), 0, cap),
        fedDay: Math.max(-1, intOr(c.fedDay, -1)),
        meals: clampInt(intOr(c.meals, 0), 0, BUFFALO_MEALS_TO_ADULT),
        eggs: Math.max(0, intOr(c.eggs, 0)),
        hp: clampInt(intOr(c.hp, COOP_MAX_HP), 0, COOP_MAX_HP),
      });
    }
  }
  if (Array.isArray(raw.ponds)) {
    const seenCells = new Set<number>();
    for (const p of raw.ponds) {
      if (!isRecord(p)) continue;
      const cell = intOr(p.cell, -1);
      if (cell < 0 || seenCells.has(cell)) continue;
      if (typeof p.x !== 'number' || !Number.isFinite(p.x) || typeof p.y !== 'number' || !Number.isFinite(p.y)) continue;
      const fish = typeof p.fish === 'string' && (FARM_FISH_IDS as readonly string[]).includes(p.fish)
        ? (p.fish as FarmFishId) : null;
      const count = clampInt(intOr(p.count, 0), 0, MAX_FISH_PER_POND);
      const stockedDay = Math.max(0, intOr(p.stockedDay, 0));
      seenCells.add(cell);
      d.ponds!.push({
        x: p.x, y: p.y, cell,
        fish: count > 0 ? fish : null,
        count,
        stockedDay,
        // Ao vua tha giong coi nhu da cho an ngay tha (khong thi ca chet
        // doi ngay binh minh dau tien vi fedDay = -1).
        fedDay: fish && count > 0 ? Math.max(stockedDay, intOr(p.fedDay, stockedDay)) : Math.max(-1, intOr(p.fedDay, -1)),
        scaredDay: Math.max(-1, intOr(p.scaredDay, -1)),
      });
    }
  }
  if (isRecord(raw.kitchen)) {
    const cell = intOr(raw.kitchen.cell, -1);
    if (cell >= 0 && typeof raw.kitchen.x === 'number' && Number.isFinite(raw.kitchen.x)
      && typeof raw.kitchen.y === 'number' && Number.isFinite(raw.kitchen.y)) {
      d.kitchen = { x: raw.kitchen.x, y: raw.kitchen.y, cell };
    }
  } else if (raw.kitchen === null) {
    d.kitchen = null;
  }
  d.recipes = uniqKnown(raw.recipes, FARM_DISH_NAMES);
  d.cooked = uniqKnown(raw.cooked, FARM_DISH_NAMES);
  d.dishSellDay = Math.max(-1, intOr(raw.dishSellDay, -1));
  d.dishSellCount = Math.max(0, intOr(raw.dishSellCount, 0));
  d.farmDay = Math.max(0, intOr(raw.farmDay, 0));
  return d;
}

// ------------------------------------------------------------------ tuoi / giai doan / chin
/** Giai doan lon 0|1|2 theo tuoi: 0 = moi gieo/tha, 2 = chin/thu duoc. */
export function growthStage(age: number, days: number): 0 | 1 | 2 {
  if (age <= 0) return 0;
  if (age >= days) return 2;
  return 1;
}
export function plotAgeDays(plot: FarmPlot, farmDay: number): number {
  return plot.crop ? farmDay - plot.plantedDay : 0;
}
export function cropStage(plot: FarmPlot, farmDay: number): 0 | 1 | 2 {
  if (!plot.crop) return 0;
  return growthStage(plotAgeDays(plot, farmDay), CROP_DEFS[plot.crop].days);
}
export function isCropRipe(plot: FarmPlot, farmDay: number): boolean {
  return !!plot.crop && plotAgeDays(plot, farmDay) >= CROP_DEFS[plot.crop].days;
}
export function pondAgeDays(pond: FarmPond, farmDay: number): number {
  return pond.fish ? farmDay - pond.stockedDay : 0;
}
export function fishStage(pond: FarmPond, farmDay: number): 0 | 1 | 2 {
  if (!pond.fish) return 0;
  return growthStage(pondAgeDays(pond, farmDay), FISH_DEFS[pond.fish].days);
}
export function isFishReady(pond: FarmPond, farmDay: number): boolean {
  return !!pond.fish && pond.count > 0 && pondAgeDays(pond, farmDay) >= FISH_DEFS[pond.fish].days;
}
/** Ca co den ky cho an chua (TRE: 2 ngay/lan). */
export function isFishFeedDue(pond: FarmPond, farmDay: number): boolean {
  if (!pond.fish) return false;
  return farmDay - pond.fedDay >= FISH_DEFS[pond.fish].feedEvery;
}
/** So chu ky an da bo lo (2 chu ky -> chet 1 con, muc 3.3). */
export function pondMissedFeedCycles(pond: FarmPond, farmDay: number): number {
  if (!pond.fish || pond.count <= 0) return 0;
  const yesterday = farmDay - 1;
  if (pond.fedDay >= yesterday) return 0;
  return Math.floor((yesterday - pond.fedDay) / FISH_DEFS[pond.fish].feedEvery);
}

// ------------------------------------------------------------------ thu hoach / thu trung (thuan, khong doi goc)
/** Gat o chin: tra san luong, o tro ve trong (gieo lai ngay duoc). */
export function harvestPlot(plot: FarmPlot, farmDay: number): { plot: FarmPlot; key: string; n: number } | null {
  if (!isCropRipe(plot, farmDay) || !plot.crop) return null;
  const def = CROP_DEFS[plot.crop];
  return { plot: { ...plot, crop: null, plantedDay: farmDay, wateredDay: -1 }, key: def.yieldKey, n: def.yield };
}
/** Thu ca du ngay: ca lua thanh thit CA vao kho, ao tro ve trong. */
export function harvestPond(pond: FarmPond, farmDay: number): { pond: FarmPond; meat: number } | null {
  if (!isFishReady(pond, farmDay) || !pond.fish) return null;
  const meat = pond.count * FISH_DEFS[pond.fish].meatPerFish;
  return {
    pond: { ...pond, fish: null, count: 0, stockedDay: farmDay, fedDay: -1, scaredDay: -1 },
    meat,
  };
}
/** Tha 1 lua giong (5 con) xuong ao trong: tra ao da tha, null neu ao da
 *  co ca. Ao vua tha coi nhu da cho an ngay tha (fedDay = stockedDay). */
export function stockPond(pond: FarmPond, fish: FarmFishId, farmDay: number): FarmPond | null {
  if (pond.fish || pond.count > 0) return null;
  return { ...pond, fish, count: MAX_FISH_PER_POND, stockedDay: farmDay, fedDay: farmDay, scaredDay: -1 };
}
/** Cho ca an 1 lan: tra ao da cap nhat fedDay, null neu chua den ky an
 *  (TRE 2 ngay/lan) hoac sang sau khi hoang (an khong tinh, muc 3.6). */
export function feedPond(pond: FarmPond, farmDay: number): FarmPond | null {
  if (!pond.fish || pond.count <= 0) return null;
  if (pond.scaredDay === farmDay) return null;
  if (!isFishFeedDue(pond, farmDay)) return null;
  return { ...pond, fedDay: farmDay };
}
/** Thu trung chua thu trong chuong (trung vao pantry TRUNG). */
export function takeCoopEggs(coop: FarmCoop): { coop: FarmCoop; eggs: number } {
  return { coop: { ...coop, eggs: 0 }, eggs: coop.eggs };
}
/** Trau cay 1 o: o do lon them 1 giai doan ngay (plantedDay -1). */
export function plowPlot(plot: FarmPlot): FarmPlot {
  if (!plot.crop) return plot;
  return { ...plot, plantedDay: plot.plantedDay - 1 };
}
/** Zombie dap chuong: tru HP, khong am. */
export function damageCoop(coop: FarmCoop, dmg: number): FarmCoop {
  return { ...coop, hp: Math.max(0, coop.hp - Math.max(0, dmg)) };
}
export function isCoopBroken(coop: FarmCoop): boolean {
  return coop.hp <= 0;
}

// ------------------------------------------------------------------ nong dan cham ho (plan muc 1.3, P2)
// Thuan: chon viec cho NONG_DAN lam moi sang — tuoi truoc, thu sau, toi
// da FARMER_PLOTS_PER_DAY o/nong dan. Game thi hanh (tuoi/thu vao kho)
// + cong XP. Luu y: khong tuoi o chin (phi viec), khong tuoi o lua
// (tu lon), khong tuoi o da tuoi hom nay.
export interface FarmerCareTask {
  plot: FarmPlot;
  kind: 'water' | 'harvest';
}
export function farmerCarePlan(plots: readonly FarmPlot[], farmDay: number, farmerCount: number): FarmerCareTask[] {
  const budget = Math.max(0, farmerCount) * FARMER_PLOTS_PER_DAY;
  const tasks: FarmerCareTask[] = [];
  for (const plot of plots) {
    if (tasks.length >= budget) break;
    if (!plot.crop) continue;
    if (isCropRipe(plot, farmDay)) continue;
    if (!CROP_DEFS[plot.crop].needsWater) continue;
    if (plot.wateredDay === farmDay) continue;
    tasks.push({ plot, kind: 'water' });
  }
  for (const plot of plots) {
    if (tasks.length >= budget) break;
    if (!plot.crop || !isCropRipe(plot, farmDay)) continue;
    tasks.push({ plot, kind: 'harvest' });
  }
  return tasks;
}

// ------------------------------------------------------------------ binh minh: lon theo ngay (tinh o dawnRebuild)
export interface FarmNightEvents {
  /** Cell o ruong bi zombie giam nat dem qua (moi zombie toi da 1 o/dem). */
  trampledCells?: number[];
  /** Cell ao bi ca hoang dem qua (toi da 1 lan/dem/ao). */
  scaredCells?: number[];
  /** Chuong bi dap: cell + sat thuong (moi zombie 5 HP/don, muc 2.6). */
  coopHits?: { cell: number; dmg: number }[];
}
export interface FarmDawnLog {
  plotsTrampled: number;
  plotsStalled: number;
  eggsLaid: number;
  buffaloMeals: number;
  fishDied: number;
  pondsScared: number;
  pondsStalled: number;
  notes: string[];
}

/** Buoc sang 1 ngay cua farm (goi o dawnRebuild, sau khi farmDay tang).
 *  Khong doi farm goc — tra ve ban sao + log de game hien chu noi.
 *  Luat (plan muc 1.3/2.2/3.3/3.6): lua tu lon; rau/cu/ot khong tuoi
 *  hom qua thi dung yen; ga/vit duoc cho an hom qua thi de 1 trung/con;
 *  nghe duoc cho an thi +1 bua; ca duoc cho an dung ky + khong hoang
 *  thi lon, khong thi dung yen; bo lo 2 chu ky an -> chet 1 con; ca
 *  hoang dem qua: mat 1 ngay lon + sang nay cho an khong tinh (an ngay
 *  hom nay bi bo qua o binh minh mai, tuc tong 2 ngay cham — doc theo
 *  dung chu muc 3.6; P4 sim lai neu user muon chi 1 ngay). */
export function advanceFarmDay(farm: FarmSaveData, events: FarmNightEvents = {}): { farm: FarmSaveData; log: FarmDawnLog } {
  const next: FarmSaveData = {
    unlocks: [...(farm.unlocks ?? [])],
    plots: (farm.plots ?? []).map((p) => ({ ...p })),
    coops: (farm.coops ?? []).map((c) => ({ ...c })),
    ponds: (farm.ponds ?? []).map((p) => ({ ...p })),
    kitchen: farm.kitchen ? { ...farm.kitchen } : null,
    recipes: [...(farm.recipes ?? [])],
    cooked: [...(farm.cooked ?? [])],
    dishSellDay: farm.dishSellDay ?? -1,
    dishSellCount: farm.dishSellCount ?? 0,
    farmDay: (farm.farmDay ?? 0) + 1,
  };
  const yesterday = farm.farmDay ?? 0;
  const today = next.farmDay!;
  const log: FarmDawnLog = {
    plotsTrampled: 0, plotsStalled: 0, eggsLaid: 0, buffaloMeals: 0,
    fishDied: 0, pondsScared: 0, pondsStalled: 0, notes: [],
  };
  const trampled = new Set(events.trampledCells ?? []);
  const scared = new Set(events.scaredCells ?? []);
  const coopDmg = new Map<number, number>();
  for (const h of events.coopHits ?? []) coopDmg.set(h.cell, (coopDmg.get(h.cell) ?? 0) + h.dmg);

  for (const plot of next.plots!) {
    if (!plot.crop) continue;
    if (trampled.has(plot.cell)) {
      plot.crop = null;
      plot.plantedDay = today;
      plot.wateredDay = -1;
      log.plotsTrampled++;
      log.notes.push(`Ruộng ô ${plot.cell} bị giẫm nát đêm qua — gieo lại đi`);
      continue;
    }
    const def = CROP_DEFS[plot.crop];
    if (def.needsWater && plot.wateredDay !== yesterday) {
      plot.plantedDay += 1;
      log.plotsStalled++;
    }
  }

  for (const coop of next.coops!) {
    const dmg = coopDmg.get(coop.cell) ?? 0;
    if (dmg > 0) coop.hp = Math.max(0, coop.hp - dmg);
    if (coop.hp <= 0) continue; // chuong hong: khong de, nghe khong lon
    if (coop.fedDay !== yesterday) continue;
    if (coop.kind === 'GA' || coop.kind === 'VIT') {
      coop.eggs += coop.count;
      log.eggsLaid += coop.count;
    } else if (coop.kind === 'TRAU' && coop.meals < BUFFALO_MEALS_TO_ADULT) {
      coop.meals += 1;
      log.buffaloMeals += 1;
    }
  }

  for (const pond of next.ponds!) {
    if (!pond.fish || pond.count <= 0) continue;
    const def = FISH_DEFS[pond.fish];
    if (scared.has(pond.cell)) {
      pond.stockedDay += 1;
      pond.scaredDay = today;
      log.pondsScared++;
      log.notes.push(`Cá ở ao ô ${pond.cell} hoảng đêm qua — hôm nay cho ăn không tính`);
    } else {
      // Lon neu duoc cho an dung ky trong ngay hom qua, va hom qua khong
      // phai la sang sau khi hoang (an hom do khong tinh).
      const fedInCycle = pond.fedDay > yesterday - def.feedEvery;
      const feedingWasted = pond.scaredDay === yesterday;
      if (fedInCycle && !feedingWasted) {
        // lon binh thuong (tuoi tang theo farmDay)
      } else {
        pond.stockedDay += 1;
        log.pondsStalled++;
      }
    }
    // Doi: bo lo 2 chu ky an -> chet 1 con (con nho nhat chet truoc — cung
    // lua nen chi tru so luong). Sau khi chet, fedDay = hom qua de dem
    // lai tu dau (nhu sim P0: unfedStreak reset ve 0 khi chet 1 con).
    const missed = pondMissedFeedCycles({ ...pond, fedDay: pond.fedDay }, today);
    if (missed >= 2) {
      pond.count -= 1;
      pond.fedDay = yesterday;
      log.fishDied += 1;
      log.notes.push(`1 con ${def.name} chết đói ở ao ô ${pond.cell}`);
      if (pond.count <= 0) {
        pond.fish = null;
        pond.count = 0;
      }
    }
  }
  return { farm: next, log };
}

// ------------------------------------------------------------------ thu nhap uoc tinh (dieu kien ly tuong: tuoi/an day du, khong zombie)
// Mon nau de ban (toi da 3 mon/ngay) KHONG tinh o day vi phu thuoc ton
// kho phan bo — sim P0 do duoc ~$39,5/ngay rieng phan mon.
export interface FarmIncomeEstimate {
  cropsPerDay: number;
  eggsPerDay: number;
  fishPerDay: number;
  totalPerDay: number;
  note: string;
}
export function estimateDailyIncome(farm: FarmSaveData): FarmIncomeEstimate {
  let crops = 0;
  for (const plot of farm.plots ?? []) {
    if (!plot.crop) continue;
    const def = CROP_DEFS[plot.crop];
    crops += (def.yield * def.sellPrice) / def.days;
  }
  let eggs = 0;
  for (const coop of farm.coops ?? []) {
    if (coop.kind === 'GA') eggs += coop.count * EGG_SELL_PRICE.GA;
    if (coop.kind === 'VIT') eggs += coop.count * EGG_SELL_PRICE.VIT;
  }
  let fish = 0;
  for (const pond of farm.ponds ?? []) {
    if (!pond.fish || pond.count <= 0) continue;
    const def = FISH_DEFS[pond.fish];
    fish += (pond.count * (def.pricePerFish - def.seedPrice)) / def.days;
  }
  const total = crops + eggs + fish;
  return {
    cropsPerDay: crops,
    eggsPerDay: eggs,
    fishPerDay: fish,
    totalPerDay: total,
    note: 'Chua cong mon nau de ban (toi da 3 mon/ngay, sim P0 ~$39,5/ngay); gia ban le qua sap Buon ban.',
  };
}

/** Farm du chuan (8 o + 6 ga + 6 vit + 1 trau + 3 ao) de sim/check dung. */
export function makeFullFarm(farmDay = 0): FarmSaveData {
  const plots: FarmPlot[] = (['LUA', 'LUA', 'RAU', 'RAU', 'CU', 'CU', 'OT', 'OT'] as FarmCropId[]).map((crop, i) => ({
    x: 1000 + i * 96, y: 700, cell: i, crop, plantedDay: farmDay, wateredDay: farmDay,
  }));
  return {
    unlocks: ['N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9'],
    plots,
    coops: [
      { kind: 'GA', x: 1000, y: 800, cell: 10, count: 6, fedDay: farmDay, meals: 0, eggs: 0, hp: 30 },
      { kind: 'VIT', x: 1100, y: 800, cell: 11, count: 6, fedDay: farmDay, meals: 0, eggs: 0, hp: 30 },
      { kind: 'TRAU', x: 1200, y: 800, cell: 12, count: 1, fedDay: farmDay, meals: 5, eggs: 0, hp: 30 },
    ],
    ponds: [
      { x: 1000, y: 900, cell: 20, fish: 'RO', count: 5, stockedDay: farmDay, fedDay: farmDay, scaredDay: -1 },
      { x: 1100, y: 900, cell: 21, fish: 'TRA', count: 5, stockedDay: farmDay, fedDay: farmDay, scaredDay: -1 },
      { x: 1200, y: 900, cell: 22, fish: 'LOC', count: 5, stockedDay: farmDay, fedDay: farmDay, scaredDay: -1 },
    ],
    kitchen: { x: 1300, y: 800, cell: 13 },
    recipes: [...FARM_DISH_NAMES],
    cooked: [...FARM_DISH_NAMES],
    dishSellDay: -1,
    dishSellCount: 0,
    farmDay,
  };
}
