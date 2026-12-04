// Big update Lang Song + Dem Sinh Tu — tang du lieu luu tru (giai doan 1).
// Chi dinh nghia + mac dinh + chuan hoa; khong co luat choi hay UI o day.
// MetaManager.load() goi normalize* de save cu (thieu 2 khoi) ve mac dinh
// va save hong (loai la, so am, trung lap) ve gia tri hop le.
import { FOLK_MAX_XP } from './folk_roles';
import { normalizeFarmSave } from './farm';
import { NIGHT_BLESSING_IDS } from './rogue_night';
import type {
  BridgeQuestId,
  FolkPlacement,
  PoiPlot,
  PoiPlotKind,
  RogueCharmId,
  RogueCatId,
  RogueDogId,
  RogueGunId,
  RogueMetaData,
  UnlockQuestId,
  VillageFolk,
  VillageSaveData,
  VillageStructure,
  VillageStructureKind,
  VillagerRole,
  WeaponType,
} from './types';

export const VILLAGE_STRUCTURE_KINDS: VillageStructureKind[] = [
  'TUONG_GO',
  'TUONG_DA',
  'BAY_CHONG',
  'BAY_NO',
  'THAP_CANH',
  'NHA_DAN',
  'KHO',
  'VUON_LANG',
  'GIENG',
  'DEN_LONG',
];
export const VILLAGER_ROLES: VillagerRole[] = ['CANH_GAC', 'NONG_DAN', 'THO', 'BUON_BAN', 'DAN_THUONG'];
/** Id quest mo khoa NPC/POI (chuoi U0..U10) — dung thu tu nay khi grant/luu */
export const UNLOCK_QUEST_IDS: UnlockQuestId[] = ['U0', 'U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7', 'U8', 'U9', 'U10'];

/** Id quest xay cau go ra ben (chuoi C0..C4, idea-bridge). */
export const BRIDGE_QUEST_IDS: BridgeQuestId[] = ['C0', 'C1', 'C2', 'C3', 'C4'];
/** POI di dong dat duoc vao o grid */
export const POI_PLOT_KINDS: PoiPlotKind[] = ['HEALER', 'LAMPWRIGHT', 'STALL'];
export const ROGUE_GUN_IDS: RogueGunId[] = ['SUNG_SAN', 'SUNG_TRUONG', 'LUC_DOI', 'NO_LIEN_THANH', 'SUNG_COI', 'VOI_RONG', 'SUNG_LUOI'];
export const ROGUE_CHARM_IDS: RogueCharmId[] = ['BUA_SAT', 'BUA_GIO', 'BUA_DA', 'BUA_LANG', 'BUA_MAY', 'BUA_SANG'];
export const ROGUE_DOG_IDS: RogueDogId[] = ['MUC_CAN_MANH', 'MUC_CHAY_NHANH', 'MUC_DANH_HOI', 'MUC_CANH_GIOI', 'MUC_GIU_NHA', 'MUC_CAN_GIU', 'MUC_DAO_BOI', 'MUC_TRUY_DAU'];

export const VILLAGE_MAX_LEVEL = 3;
export const FOLK_MAX_LEVEL = 3;
export const STRUCTURE_MAX_LEVEL = 3;
export const MAX_EQUIPPED_CHARMS = 3;

/** HP toi da moi loai cong trinh (ke hoach muc 2.1). Voi bay: HP = so lan dung con lai. */
export const VILLAGE_STRUCTURE_MAX_HP: Record<VillageStructureKind, number> = {
  TUONG_GO: 100,
  TUONG_DA: 300,
  BAY_CHONG: 3,
  BAY_NO: 1,
  THAP_CANH: 150,
  NHA_DAN: 200,
  KHO: 120,
  VUON_LANG: 80,
  GIENG: 120,
  DEN_LONG: 50,
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function intOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : fallback;
}

export function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Loc mang ve cac id hop le, bo id la + trung lap, giu nguyen thu tu */
function uniqKnown<T extends string>(arr: unknown, known: readonly T[]): T[] {
  if (!Array.isArray(arr)) return [];
  const out: T[] = [];
  for (const v of arr) {
    if (typeof v === 'string' && (known as readonly string[]).includes(v) && !out.includes(v as T)) out.push(v as T);
  }
  return out;
}

/** Lang moi: cap 1, chua co cong trinh/dan, khong go/da */
export function defaultVillageSave(): VillageSaveData {
  return { level: 1, wood: 0, stone: 0, structures: [], folk: [], stored: [], nextId: 1 };
}

/** Meta moi: 0 Hon, cap hiem 0, chua mo khoa gi */
export function defaultRogueMeta(): RogueMetaData {
  return { hon: 0, danger: 0, guns: [], charms: [], equippedCharms: [], dog: [], cat: [], bestNight: 0, offeredBlessing: null, titles: [], dmgBonus: 0, milestone30Shown: false, unlockedFrames: [], permanentMods: [] };
}

/** Cong trinh moi xay: day HP, cap 1 */
export function makeVillageStructure(
  id: number,
  kind: VillageStructureKind,
  x: number,
  y: number,
  build?: PersistentBuildKind,
  rot?: boolean
): VillageStructure {
  const maxHp = VILLAGE_STRUCTURE_MAX_HP[kind];
  const rec: VillageStructure = { id, kind, x: Math.round(x), y: Math.round(y), hp: maxHp, maxHp, level: 1 };
  if (build) rec.build = build;
  if (rot) rec.rot = true;
  return rec;
}

/** Chuan hoa khoi village doc tu save: thieu/hong -> mac dinh hop le, khong bao gio throw */
export function normalizeVillageSave(raw: unknown): VillageSaveData {
  const d = defaultVillageSave();
  if (!isRecord(raw)) return d;
  d.level = clampInt(intOr(raw.level, 1), 1, VILLAGE_MAX_LEVEL);
  d.wood = Math.max(0, intOr(raw.wood, 0));
  d.stone = Math.max(0, intOr(raw.stone, 0));
  const seenIds = new Set<number>();
  if (Array.isArray(raw.structures)) {
    for (const s of raw.structures) {
      if (!isRecord(s)) continue;
      if (typeof s.kind !== 'string' || !(VILLAGE_STRUCTURE_KINDS as readonly string[]).includes(s.kind)) continue;
      const id = intOr(s.id, -1);
      if (id < 0 || seenIds.has(id)) continue;
      seenIds.add(id);
      const kind = s.kind as VillageStructureKind;
      const maxHp = VILLAGE_STRUCTURE_MAX_HP[kind];
      // build la (loai khong khop -> ve mac dinh); ban ghi cu thieu build thi lay mac dinh
      const rawBuild =
        typeof s.build === 'string' && (PERSISTENT_BUILD_KINDS as readonly string[]).includes(s.build)
          ? (s.build as PersistentBuildKind)
          : null;
      const build = rawBuild && BUILD_KIND_TO_STRUCTURE_KIND[rawBuild] === kind ? rawBuild : DEFAULT_BUILD_FOR_KIND[kind];
      const rec: VillageStructure = {
        id,
        kind,
        x: intOr(s.x, 0),
        y: intOr(s.y, 0),
        hp: clampInt(intOr(s.hp, maxHp), 0, maxHp),
        maxHp,
        level: clampInt(intOr(s.level, 1), 1, STRUCTURE_MAX_LEVEL),
        build,
      };
      if (s.rot === true) rec.rot = true;
      d.structures.push(rec);
    }
  }
  if (Array.isArray(raw.folk)) {
    for (const f of raw.folk) {
      if (!isRecord(f)) continue;
      if (typeof f.role !== 'string' || !(VILLAGER_ROLES as readonly string[]).includes(f.role)) continue;
      const id = intOr(f.id, -1);
      if (id < 0 || seenIds.has(id)) continue;
      seenIds.add(id);
      const postId = intOr(f.postId, -1);
      const rec: VillageFolk = {
        id,
        role: f.role as VillagerRole,
        level: clampInt(intOr(f.level, 1), 1, FOLK_MAX_LEVEL),
        xp: clampInt(intOr(f.xp, 0), 0, FOLK_MAX_XP),
        postId: postId >= 0 && d.structures.some((s) => s.id === postId) ? postId : null,
      };
      // NPC-fix C1: giu lookSeed neu save cu da co (khong gan key undefined —
      // deepEqual round-trip o check_bigupdate_save phan biet co/khong key).
      if (typeof f.lookSeed === 'number' && Number.isFinite(f.lookSeed)) rec.lookSeed = f.lookSeed;
      d.folk.push(rec);
    }
  }
  if (Array.isArray(raw.stored)) {
    const byId = new Map<string, number>();
    for (const it of raw.stored) {
      if (!isRecord(it) || typeof it.id !== 'string' || it.id === '') continue;
      const n = Math.max(0, intOr(it.n, 0));
      if (n <= 0) continue;
      byId.set(it.id, (byId.get(it.id) ?? 0) + n);
    }
    d.stored = [...byId.entries()].map(([id, n]) => ({ id, n }));
  }
  const maxUsed = Math.max(0, ...d.structures.map((s) => s.id), ...d.folk.map((f) => f.id));
  d.nextId = Math.max(1, intOr(raw.nextId, 1), maxUsed + 1);
  // NPC/POI mo dan — unlocks/placements/poiPlots (chi gan key khi co gia tri hop
  // le, theo mau lookSeed: deepEqual round-trip phan biet co/khong key).
  // Save da co tinh nang (co key unlocks, ke ca []) thi chi loc id hop le.
  // Save cu (khong co key) thi grant theo phuong an 1: giu vai tro da mo (U3-U6
  // theo role dan dang co) + POI bep/gieg/da mai/den tu mo (U0/U1/U2/U9) neu
  // nguoi choi da co lich su (dan/cong trinh/cap/tai nguyen); U7/U8 (moi Ba Tu/
  // Chu Sau) va U10 (dat du 6 thuc the) KHONG bao gio tu grant.
  if (Array.isArray(raw.unlocks)) {
    d.unlocks = uniqKnown(raw.unlocks, UNLOCK_QUEST_IDS);
  } else {
    const hasHistory = d.folk.length > 0 || d.structures.length > 0 || d.level > 1 || d.wood > 0 || d.stone > 0;
    if (hasHistory) {
      const granted = new Set<UnlockQuestId>(['U0', 'U1', 'U2', 'U9']);
      for (const f of d.folk) {
        if (f.role === 'CANH_GAC') granted.add('U3');
        if (f.role === 'NONG_DAN') granted.add('U4');
        if (f.role === 'THO') granted.add('U5');
        if (f.role === 'BUON_BAN') granted.add('U6');
      }
      d.unlocks = UNLOCK_QUEST_IDS.filter((u) => granted.has(u));
    }
  }
  // IDEA-BRIDGE — quest cau C0..C4 + giai doan cau: chi gan key khi save da
  // co (theo mau unlocks). Save cu khong co key -> cau gay (stage 0), chuoi
  // chua lam gi, KHONG grant tu dong.
  if (Array.isArray(raw.bridgeUnlocks)) {
    d.bridgeUnlocks = uniqKnown(raw.bridgeUnlocks, BRIDGE_QUEST_IDS);
  }
  if (typeof raw.bridgeStage === 'number' && Number.isFinite(raw.bridgeStage)) {
    d.bridgeStage = clampInt(Math.floor(raw.bridgeStage), 0, 2) as 0 | 1 | 2;
  }
  if (Array.isArray(raw.placements)) {
    const seenFolk = new Set<number>();
    const kept: FolkPlacement[] = [];
    for (const p of raw.placements) {
      if (!isRecord(p)) continue;
      const folkId = intOr(p.folkId, -1);
      if (folkId < 0 || seenFolk.has(folkId)) continue;
      // chi giu vi tri cua dan con ton tai trong save
      if (!d.folk.some((f) => f.id === folkId)) continue;
      if (typeof p.x !== 'number' || !Number.isFinite(p.x) || typeof p.y !== 'number' || !Number.isFinite(p.y)) continue;
      const cell = intOr(p.cell, -1);
      if (cell < 0) continue;
      seenFolk.add(folkId);
      kept.push({ folkId, x: p.x, y: p.y, cell });
    }
    if (kept.length > 0) d.placements = kept;
  }
  if (Array.isArray(raw.poiPlots)) {
    const seenPoi = new Set<PoiPlotKind>();
    const kept: PoiPlot[] = [];
    for (const p of raw.poiPlots) {
      if (!isRecord(p)) continue;
      if (typeof p.poi !== 'string' || !(POI_PLOT_KINDS as readonly string[]).includes(p.poi)) continue;
      const poi = p.poi as PoiPlotKind;
      if (seenPoi.has(poi)) continue;
      if (typeof p.x !== 'number' || !Number.isFinite(p.x) || typeof p.y !== 'number' || !Number.isFinite(p.y)) continue;
      const cell = intOr(p.cell, -1);
      if (cell < 0) continue;
      seenPoi.add(poi);
      kept.push({ poi, x: p.x, y: p.y, cell });
    }
    if (kept.length > 0) d.poiPlots = kept;
  }
  // Nong trai (plan-nong-trai-day-du.md muc 7.2) — chi gan key khi save da
  // co farm (theo mau placements/poiPlots). Save cu khong co key -> khong
  // co key farm (farm trong, khong grant tu dong); save co farm thi
  // chuan hoa tung truong (id la / trung cell / so am bi loc).
  if (isRecord(raw.farm)) {
    d.farm = normalizeFarmSave(raw.farm);
  }
  return d;
}

/** Chuan hoa khoi meta doc tu save: thieu/hong -> mac dinh hop le, khong bao gio throw */
export function normalizeRogueMeta(raw: unknown): RogueMetaData {
  const d = defaultRogueMeta();
  if (!isRecord(raw)) return d;
  d.hon = Math.max(0, intOr(raw.hon, 0));
  d.danger = Math.max(0, intOr(raw.danger, 0));
  d.guns = uniqKnown(raw.guns, ROGUE_GUN_IDS);
  d.charms = uniqKnown(raw.charms, ROGUE_CHARM_IDS);
  d.dog = uniqKnown(raw.dog, ROGUE_DOG_IDS);
  d.cat = uniqKnown(raw.cat, ROGUE_CAT_IDS);
  d.equippedCharms = uniqKnown(raw.equippedCharms, ROGUE_CHARM_IDS)
    .filter((c) => d.charms.includes(c))
    .slice(0, MAX_EQUIPPED_CHARMS);
  d.bestNight = Math.max(0, intOr(raw.bestNight, 0));
  d.offeredBlessing = typeof raw.offeredBlessing === 'string' && (NIGHT_BLESSING_IDS as readonly string[]).includes(raw.offeredBlessing) ? raw.offeredBlessing : null;
  d.titles = Array.isArray(raw.titles) ? raw.titles.filter((t): t is string => typeof t === 'string') : [];
  d.dmgBonus = Math.max(0, intOr(raw.dmgBonus, 0));
  d.milestone30Shown = raw.milestone30Shown === true;
  // Huong C phase 1 (save v4): khung Hon da mo. Map 1:1 tu guns cu — phai
  // HOP NHAT ca 2 nguon: save v3 khong co unlockedFrames (suy ra tu guns),
  // save v4 co ca 2 (guns giu de tuong thich nguoc). Ban do nay la
  // ban sao cua ROGUE_GUN_TO_FRAME o weapon_frames.ts (khong import value
  // tu do de tranh vong tron + giu bigupdate.ts load duoc o check strip-only);
  // check_weapon_c_save.ts khang dinh 2 ban do khop nhau.
  // Y tuong 7 (2026-12-05): SUA LOI THAT cua Y tuong 3 — ban do cu chi co
  // 4 muc (thieu SUNG_COI/VOI_RONG) nen normalizeRogueMeta ROT 'COI'/'VOI'
  // khoi unlockedFrames moi lan load save (test: guns giu SUNG_COI nhung
  // unlockedFrames chi con ['SAN']) — nguoi choi mua Coi/Voi xong, load
  // lai save thi draft khong bao gio moi 2 khung do nua. Them du 7 muc.
  const ROGUE_GUN_TO_FRAME_V4: Record<string, string> = {
    SUNG_SAN: 'SAN',
    SUNG_TRUONG: 'TIA',
    LUC_DOI: 'LUC_DOI',
    NO_LIEN_THANH: 'NO',
    SUNG_COI: 'COI',
    VOI_RONG: 'VOI',
    SUNG_LUOI: 'LUOI',
  };
  const fromGuns = d.guns
    .map((g) => ROGUE_GUN_TO_FRAME_V4[g])
    .filter((f): f is string => typeof f === 'string');
  const listed = Array.isArray(raw.unlockedFrames)
    ? raw.unlockedFrames.filter((f): f is string => typeof f === 'string' && Object.values(ROGUE_GUN_TO_FRAME_V4).includes(f))
    : [];
  const seenFrames = new Set<string>();
  d.unlockedFrames = [...fromGuns, ...listed].filter((f) => {
    if (seenFrames.has(f)) return false;
    seenFrames.add(f);
    return true;
  }) as RogueMetaData['unlockedFrames'];
  // Mod vinh vien mo dau (Huong C phase 4): chi giu id da biet trong
  // PERMANENT_MOD_DEFS, bo id la + trung lap; mac dinh [].
  d.permanentMods = Array.isArray(raw.permanentMods)
    ? [...new Set(raw.permanentMods.filter((m): m is string => typeof m === 'string' && (PERMANENT_MOD_IDS as readonly string[]).includes(m)))]
    : [];
  return d;
}

// ------------------------------------------------------------------ GĐ2: xây làng
// Logic thuần (không chạm DOM/canvas) để check Node import được. Game (game.ts,
// village.ts, terrain.ts) gọi các hàm này; mọi số đều theo kế hoạch mục 2.1/4,
// trừ chỗ ghi rõ là giữ thang cũ của game (HP barricade/bẫy).
// QUY ƯỚC QUAN TRỌNG: VillageStructure.x/y KHÔNG phải tọa độ world tuyệt đối mà
// là OFFSET so với tâm làng (delta.village) — vị trí làng đổi theo seed mỗi run,
// nên lúc khôi phục phải cộng offset với tâm làng của run hiện tại rồi kiểm tra lại.

/** 13 blueprint được giữ lại qua các lần chơi: 9 loại cũ gộp + 4 loại mới. */
export type PersistentBuildKind =
  | 'RAO' | 'TUONG' | 'CHONG' | 'PHAO' | 'THAP' | 'CHOI' | 'DEN' | 'AO_CA' | 'TO_ONG'
  | 'TUONG_DA' | 'NHA_DAN' | 'KHO' | 'GIENG';

export const PERSISTENT_BUILD_KINDS: readonly PersistentBuildKind[] = [
  'RAO', 'TUONG', 'CHONG', 'PHAO', 'THAP', 'CHOI', 'DEN', 'AO_CA', 'TO_ONG',
  'TUONG_DA', 'NHA_DAN', 'KHO', 'GIENG',
];

export interface PersistentBuildCost {
  cash: number;
  wood: number;
  stone: number;
}

/**
 * Giá xây công trình vĩnh viễn: $ + gỗ/đá (kế hoạch mục 2.1). RAO/CHOI rẻ hơn
 * TUONG/THAP cùng họ vì yếu hơn (rào tre 320 HP so với tường đất 960 HP).
 */
export const PERSISTENT_BUILD_COSTS: Record<PersistentBuildKind, PersistentBuildCost> = {
  RAO: { cash: 25, wood: 5, stone: 0 },
  TUONG: { cash: 40, wood: 6, stone: 0 },
  CHONG: { cash: 25, wood: 5, stone: 0 },
  PHAO: { cash: 80, wood: 5, stone: 0 },
  THAP: { cash: 150, wood: 15, stone: 0 },
  CHOI: { cash: 100, wood: 15, stone: 0 },
  DEN: { cash: 20, wood: 2, stone: 0 },
  AO_CA: { cash: 50, wood: 5, stone: 0 },
  TO_ONG: { cash: 50, wood: 5, stone: 0 },
  TUONG_DA: { cash: 120, wood: 20, stone: 10 },
  NHA_DAN: { cash: 100, wood: 10, stone: 0 },
  KHO: { cash: 60, wood: 10, stone: 0 },
  GIENG: { cash: 70, wood: 0, stone: 10 },
};

// Audit 2.12: da het sink sau khi xay xong cong trinh vinh vien — sua cong trinh
// da (TUONG_DA/GIENG) ton them da = 50% gia xay (5 da), lap lai moi khi tuong
// bi pha dem truoc. Cong trinh khong dung da thi chi phi da = 0.
export function persistentRepairStone(build: PersistentBuildKind): number {
  return Math.floor(PERSISTENT_BUILD_COSTS[build].stone / 2);
}

/**
 * GĐ7: giá $ của công trình thứ (owned + 1) cùng loại: tăng +10% mỗi cái đã
 * xây cùng loại (kế hoạch mục 4, chống spam một loại). Chỉ tăng tiền $,
 * gỗ/đá giữ nguyên; hoàn tháo dỡ + sửa chữa vẫn tính theo giá gốc.
 * Vd: tường gỗ $40 -> cái thứ 2 $44, thứ 3 $48, thứ 6 $60.
 */
export function escalatedBuildCash(baseCash: number, ownedSameKind: number): number {
  return Math.round(baseCash * (1 + 0.1 * Math.max(0, ownedSameKind)));
}

/** Tien $ giu lai qua lan choi (ke hoach 2.3): 50% tien luc run ket thuc, lam tron xuong, khong am. */
export function cashKeptFor(cash: number): number {
  return Math.max(0, Math.floor(cash / 2));
}

/** Tien khoi dau run moi: san $60 (+$35 moi cap nang cap cashRank) hoac tien da giu, lay so lon hon. */
export function startCashFor(cashKept: number, cashRank: number): number {
  return Math.max(60 + cashRank * 35, Math.floor(cashKept));
}

/** Blueprint cũ -> loại công trình lưu vĩnh viễn (GĐ1). */
export const BUILD_KIND_TO_STRUCTURE_KIND: Record<PersistentBuildKind, VillageStructureKind> = {
  RAO: 'TUONG_GO',
  TUONG: 'TUONG_GO',
  CHONG: 'BAY_CHONG',
  PHAO: 'BAY_NO',
  THAP: 'THAP_CANH',
  CHOI: 'THAP_CANH',
  DEN: 'DEN_LONG',
  AO_CA: 'VUON_LANG',
  TO_ONG: 'VUON_LANG',
  TUONG_DA: 'TUONG_DA',
  NHA_DAN: 'NHA_DAN',
  KHO: 'KHO',
  GIENG: 'GIENG',
};

/** Cấp làng tối thiểu để mở từng loại (kế hoạch mục 2.1). */
export const STRUCTURE_MIN_LEVEL: Record<VillageStructureKind, number> = {
  TUONG_GO: 1,
  TUONG_DA: 2,
  BAY_CHONG: 1,
  BAY_NO: 2,
  THAP_CANH: 2,
  NHA_DAN: 1,
  KHO: 3,
  VUON_LANG: 3,
  GIENG: 3,
  DEN_LONG: 1,
};

/** Blueprint mặc định khi bản ghi cũ không lưu build (RAO/TUONG -> TUONG, THAP/CHOI -> THAP, AO_CA/TO_ONG -> AO_CA). */
export const DEFAULT_BUILD_FOR_KIND: Record<VillageStructureKind, PersistentBuildKind> = {
  TUONG_GO: 'TUONG',
  TUONG_DA: 'TUONG_DA',
  BAY_CHONG: 'CHONG',
  BAY_NO: 'PHAO',
  THAP_CANH: 'THAP',
  NHA_DAN: 'NHA_DAN',
  KHO: 'KHO',
  VUON_LANG: 'AO_CA',
  GIENG: 'GIENG',
  DEN_LONG: 'DEN',
};

/** Số lượng tối đa mỗi loại theo cấp làng [cấp 1, cấp 2, cấp 3]. */
export const STRUCTURE_CAPS: Record<VillageStructureKind, [number, number, number]> = {
  TUONG_GO: [6, 12, 20],
  TUONG_DA: [0, 6, 12],
  BAY_CHONG: [8, 14, 20],
  BAY_NO: [0, 6, 10],
  THAP_CANH: [0, 3, 5],
  NHA_DAN: [3, 5, 8],
  KHO: [0, 0, 2],
  VUON_LANG: [0, 0, 3],
  GIENG: [0, 0, 2],
  DEN_LONG: [6, 10, 14],
};

/**
 * Ngưỡng tổng giá trị $ công trình vĩnh viễn để lên cấp làng — GĐ7: cấp 2
 * $300 -> $200 (sim: ngưỡng cũ + tháp 25 gỗ đẩy tháp canh tới ngày 10-11,
 * mục tiêu sau ~3 đêm); cấp 3 giữ $900. Chỉ tính giá $ (không tính gỗ/đá)
 * cho đơn giản; dân làng (kế hoạch: "giá trị công trình + số dân") cộng vào ở GĐ3.
 */
export const VILLAGE_LEVEL_VALUES = [0, 200, 900];
export function villageLevelForValue(value: number): number {
  if (value >= VILLAGE_LEVEL_VALUES[2]) return 3;
  if (value >= VILLAGE_LEVEL_VALUES[1]) return 2;
  return 1;
}

/**
 * Giá trị tối đa runtime của từng blueprint vĩnh viễn, theo thang cũ của game:
 * barricade health (rào 320, tường đất 960 — xem terrain.addBarricade ở tryBuild),
 * bẫy life (hố chông 22 giây đâm, phao 1 lần, chòi 30), tháp/đèn/ao/ong không hao
 * (tháp: lifeTime 9999 như tháp có dân gác; đèn/ao/ong: life 1e9).
 * Tường đá mới: 1500 — phải cứng hơn tường đất 960 (kế hoạch ghi HP 300 theo thang
 * khác, không dùng được chung với thang barricade). Nhà 600, kho/giếng 400.
 */
export const PERSISTENT_RUNTIME_MAX: Record<PersistentBuildKind, number> = {
  RAO: 320,
  TUONG: 960,
  TUONG_DA: 1500,
  NHA_DAN: 600,
  KHO: 400,
  GIENG: 400,
  CHONG: 22,
  PHAO: 1,
  THAP: 9999,
  CHOI: 30,
  DEN: 1e9,
  AO_CA: 1e9,
  TO_ONG: 1e9,
};

/** Đổi giá trị runtime (máu/thời gian sống) sang HP lưu (0..maxHp của loại). */
export function runtimeToSavedHp(kind: VillageStructureKind, runtime: number, runtimeMax: number): number {
  const maxHp = VILLAGE_STRUCTURE_MAX_HP[kind];
  if (runtime <= 0) return 0;
  if (runtime >= runtimeMax) return maxHp;
  return Math.max(1, Math.ceil((runtime / runtimeMax) * maxHp));
}

/** Đổi HP lưu sang giá trị runtime. */
export function savedHpToRuntime(kind: VillageStructureKind, hp: number, runtimeMax: number): number {
  const maxHp = VILLAGE_STRUCTURE_MAX_HP[kind];
  if (hp <= 0) return 0;
  if (hp >= maxHp) return runtimeMax;
  return (hp / maxHp) * runtimeMax;
}

/**
 * Kiểm tra vòng tường có bịt kín làng không. Lấy mẫu 24 điểm trên 3 vòng tròn
 * (0.5r, 0.7r, 0.95r — làng là ellipse dẹt, y nhân 0.8 như code game); một điểm
 * bị chặn nếu nằm trong/gần (30 world) một hình chữ nhật tường. Bịt kín = có
 * một vòng mà mọi điểm đều bị chặn. Rects phải gồm cả tường sắp đặt.
 */
export function villageRingSealed(
  rects: { x: number; y: number; w: number; h: number }[],
  cx: number,
  cy: number,
  r: number
): boolean {
  const N = 24;
  for (const frac of [0.5, 0.7, 0.95]) {
    const R = r * frac;
    let allBlocked = true;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const px = cx + Math.cos(a) * R;
      const py = cy + Math.sin(a) * R * 0.8;
      let blocked = false;
      for (const rc of rects) {
        if (px > rc.x - 30 && px < rc.x + rc.w + 30 && py > rc.y - 30 && py < rc.y + rc.h + 30) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        allBlocked = false;
        break;
      }
    }
    if (allBlocked) return true;
  }
  return false;
}

/**
 * Giá trị $ đại diện của mỗi loại công trình (để tính cấp làng từ tổng giá trị).
 * RAO/TUONG chung loại TUONG_GO nên lấy giá TUONG ($40); THAP/CHOI chung THAP_CANH lấy giá THAP ($150).
 */
export const STRUCTURE_VALUE: Record<VillageStructureKind, number> = {
  TUONG_GO: 40,
  TUONG_DA: 120,
  BAY_CHONG: 25,
  BAY_NO: 80,
  THAP_CANH: 150,
  NHA_DAN: 100,
  KHO: 60,
  VUON_LANG: 50,
  GIENG: 70,
  DEN_LONG: 20,
};

/** Tên hiển thị của mỗi loại công trình (cho thông báo giới hạn số lượng). */
export const STRUCTURE_KIND_NAME: Record<VillageStructureKind, string> = {
  TUONG_GO: 'tường gỗ',
  TUONG_DA: 'tường đá',
  BAY_CHONG: 'bẫy chông',
  BAY_NO: 'bẫy nổ',
  THAP_CANH: 'tháp canh',
  NHA_DAN: 'nhà dân',
  KHO: 'kho',
  VUON_LANG: 'vườn làng',
  GIENG: 'giếng',
  DEN_LONG: 'đèn lồng',
};

/** Ten hien thi cho lam viec theo blueprint (build) — audit 10.6: bang duy nhat
 * cho postLabel(); truoc day switch-case o folk_roles.ts song song voi
 * VillageStructureKind, them 1 loai cong trinh phai sua 2 file. */
export const BUILD_POST_NAME: Partial<Record<PersistentBuildKind, string>> = {
  THAP: 'Tháp súng',
  CHOI: 'Chòi canh',
  AO_CA: 'Ao cá',
  TO_ONG: 'Thùng ong',
  TUONG_DA: 'Tường đá',
  NHA_DAN: 'Nhà dân',
  KHO: 'Kho làng',
  GIENG: 'Giếng',
};

/** Ten hien thi cua 1 cong trinh lam cho lam viec (bang dan, phim I). */
export function postLabel(s: VillageStructure): string {
  const name = s.build ? BUILD_POST_NAME[s.build] : undefined;
  return `${name ?? 'Công trình'} #${s.id}`;
}

// Audit 1.5: lan keo ve thu 2 (vet seo thu 2) phai co gia that — 1 cong trinh
// vinh vien ngau nhien bi pha (neu lang chua co cong trinh nao thi mat them
// 25% tien mang theo). Chi chon cong trinh con HP (> 0).
export function pickStructureToSacrifice(structures: VillageStructure[]): VillageStructure | null {
  const alive = structures.filter((s) => s.hp > 0);
  if (!alive.length) return null;
  return alive[Math.floor(Math.random() * alive.length)];
}

// ------------------------------------------------------------------ GĐ4: mở khóa roguelite
// Hồn + 4 súng + 6 bùa roguelite + 8 nâng cấp chó Mực (5 GĐ4 + 3 ý tưởng 6).
// LƯU Ý TÁCH HỌ BÙA/ẤN: 6 ấn này (RogueCharmId, lưu trong meta.charms/equippedCharms,
// mở bằng Hồn, đeo tối đa 3 — ten hien thi "Ấn ..." de phan biet) KHÁC HẲN 8 bùa cũ trong village.ts (CharmId, lưu trong
// village.charms, lượm trong lúc chơi, tối đa 4). Không gộp, không đổi tên/hiệu quả bùa cũ.

/** Giá Hồn mở súng — user chốt 2026-12-03 18:10: TĂNG ×2–3 so với giá cũ,
 * tổng 810 -> 1.800 Hồn (Nỏ 150 / Săn 450 / Song Sát 550 / Tỉa 650).
 * Lịch sử: GĐ7 cân bằng lại (gốc kế hoạch mục 3.1 x5: sim cho thấy
 * 1 run cho 26-314 Hồn nên giá cũ 30-60 về ngay run 1; mục tiêu súng đầu tiên
 * sau ~2-3 lần chơi). Audit 2.3: Nỏ Liên Thanh 150 -> 60 Hồn để người mới
 * mở được súng đầu sau ~2-3 run. Quyết định 18:10 đảo lại: súng Hồn là
 * mục tiêu dài hạn, mở chậm hơn — súng rẻ nhất về run 2 cho người đang lên,
 * súng đắt nhất về trong 3 run cho người giỏi, tổng 1.800. */
export const ROGUE_GUN_COSTS: Record<RogueGunId, number> = {
  SUNG_SAN: 450,
  SUNG_TRUONG: 650,
  LUC_DOI: 550,
  NO_LIEN_THANH: 150,
  /** Y tuong 3 (2026-12-05): Coi 400 (giua No 150 va San 450 — manh bay,
   *  yeu don muc tieu) + Voi 300 (ho tro re, mo combo Set). Tong 6 khung
   *  Hon = 2.500 (them 700 so voi 1.800 cu). */
  SUNG_COI: 400,
  VOI_RONG: 300,
  /** Y tuong 7 (2026-12-05): Luoi 700 — dat nhat trong 7 khung Hon
   *  (tren Tia 650). Ly do: khung HIEM chi mua o ghe Chu Tu (khong ban
   *  o man Mo khoa), phai cho Chu Tu ghe (2-3 dem 1 lan) + tich du Hon.
   *  ~4-5 Dem Boss (160 Hon/dem) hoac ~17 dem thuong (40 Hon/dem) —
   *  muc tieu dai han, khong pha vo mo khung 2.500 cu. Tong 7 khung
   *  Hon = 3.200. */
  SUNG_LUOI: 700,
};

/** Y tuong 7 (2026-12-05): sung HIEM chi ban o ghe Chu Tu — man Mo khoa
 *  (ui.ts render ROGUE_GUN_IDS) BO QUA cac id nay; cach duy nhat mo la
 *  mua o menu ghe (game.ts openMerchantMenu). */
export const MERCHANT_ONLY_ROGUE_GUNS: ReadonlySet<RogueGunId> = new Set(['SUNG_LUOI']);

/** GĐ4: ánh xạ súng roguelite sang WeaponType để lấy tên/mô tả/icon từ WEAPON_DEFINITIONS.
 * Dùng string literal + cast (không import value enum) vì types.ts có enum, Node strip-only không load được. */
export const ROGUE_GUN_TO_WEAPON: Record<RogueGunId, WeaponType> = {
  SUNG_SAN: 'ROGUE_SHOTGUN' as WeaponType,
  SUNG_TRUONG: 'ROGUE_RIFLE' as WeaponType,
  LUC_DOI: 'ROGUE_DUAL' as WeaponType,
  NO_LIEN_THANH: 'ROGUE_CROSSBOW' as WeaponType,
  SUNG_COI: 'ROGUE_MORTAR' as WeaponType,
  VOI_RONG: 'ROGUE_WATER_CANNON' as WeaponType,
  SUNG_LUOI: 'ROGUE_NET_GUN' as WeaponType,
};

/** GĐ4: súng roguelite tương ứng của một WeaponType (undefined nếu là súng cổ điển). */
export function rogueGunIdForWeapon(type: WeaponType): RogueGunId | undefined {
  for (const id of ROGUE_GUN_IDS) if (ROGUE_GUN_TO_WEAPON[id] === type) return id;
  return undefined;
}

export interface RogueCharmDef {
  name: string;
  desc: string;
  cost: number;
}
export const ROGUE_CHARM_DEFS: Record<RogueCharmId, RogueCharmDef> = {
  BUA_SAT: { name: 'Ấn Sắt', desc: 'Sát thương +20%', cost: 75 },
  BUA_GIO: { name: 'Ấn Gió', desc: 'Tốc chạy +15%', cost: 75 },
  BUA_DA: { name: 'Ấn Đá', desc: 'Máu tối đa +30', cost: 90 },
  BUA_LANG: { name: 'Ấn Lặng', desc: 'Sợ tăng chậm hơn 30% + miễn ảo giác lúc sợ cao', cost: 60 },
  // Audit 2.11: +15 diem phan tram tuyet doi (23% -> 38%) thay vi +15% tuong doi
  // (23% -> 26,5%, gan nhu khong cam nhan duoc); gia giu 105 Hon.
  BUA_MAY: { name: 'Ấn May', desc: 'Tỉ lệ rơi đồ tốt +15 điểm phần trăm', cost: 105 },
  BUA_SANG: { name: 'Ấn Sáng', desc: 'Tầm nhìn đêm +20%', cost: 60 },
};

export interface RogueDogDef {
  name: string;
  desc: string;
  cost: number;
}
export const ROGUE_DOG_DEFS: Record<RogueDogId, RogueDogDef> = {
  MUC_CAN_MANH: { name: 'Mực Cắn Mạnh', desc: 'Sát thương cắn +50%', cost: 60 },
  MUC_CHAY_NHANH: { name: 'Mực Chạy Nhanh', desc: 'Tốc độ chó +25%', cost: 60 },
  MUC_DANH_HOI: { name: 'Mực Đánh Hơi', desc: 'Chó tự nhặt đồ rơi quanh bạn, mang về', cost: 90 },
  MUC_CANH_GIOI: { name: 'Mực Cảnh Giới', desc: 'Chó sủa báo trước khi quái tới gần', cost: 90 },
  MUC_GIU_NHA: { name: 'Mực Giữ Nhà', desc: 'Ban đêm chó ở lại làng, cắn quái tới gần tường', cost: 120 },
  // Y tuong 6 — Mo rong cho Muc (3 ky nang moi, tong cho Muc 420 -> 720 Hon):
  // Can Giu 90 + Dao Boi 90 + Truy Dau 120 = 300 Hon moi (~2 Dem Boss 160 Hon,
  // hoac ~7-8 dem thuong 40 Hon — tien trinh giua game, khong pha vo tich
  // Hon mo khung sung 2.500 Hon).
  MUC_CAN_GIU: { name: 'Mực Cắn Giữ', desc: 'Chó cắn giữ 1 quái tại chỗ 2,5s (hồi 8s)', cost: 90 },
  MUC_DAO_BOI: { name: 'Mực Đào Bới', desc: 'Ban ngày chó đào được đồ tốt hơn, 2 lần/ngày', cost: 90 },
  MUC_TRUY_DAU: { name: 'Mực Truy Dấu', desc: 'Chó đánh hơi Bóng Sương: hiện hình, hết né đạn', cost: 120 },
};

/** Audit 2.3: Hồn sàn mỗi đêm sống sót tới bình minh — qua đêm dù giết ít vẫn có
 * Hồn để mở khóa (người mới giết ít không còn trắng tay nhiều run liền). */
export const NIGHT_SURVIVAL_HON = 20;
/** IDEA-BOSS NIGHT (y tuong 5): thuong them khi qua Dem Boss ma ha het
 *  ca 3 trum (cong voi 20 Hon qua dem thuong + 30 Hon/trum Dem Boss).
 *  Can bang: 1 Dem Boss cho 3×30 + 50 + 20 = 160 Hon (gap 4 lan dem
 *  thuong 40 Hon) — dem kho gap 3 lan boss, chi 10 dem moi co 1 lan
 *  (dem 5/15/25/35...); toi dem 35 tong cong ~640 Hon, ~26% tong gia
 *  khung sung 2.500 Hon, khong pha vo tien trinh mo khung. */
export const BOSS_NIGHT_CLEAR_HON = 50;

/** Hồn rơi khi hạ 1 Người Chìm (kế hoạch mục 3.1): thường 1, mạnh 5, boss 20. */
export function rogueHonForKill(kind: 'normal' | 'strong' | 'boss'): number {
  return kind === 'boss' ? 20 : kind === 'strong' ? 5 : 1;
}

/** Phân loại quái để tính Hồn: boss = BOSS hoặc trùm dân gian; mạnh = TANK/SUMMONER hoặc có affix tinh anh.
 * Nhan string thuan (gia tri enum ZombieType/EliteAffix von la string o runtime) de check Node
 * strip-only load duoc (types.ts co enum, khong import value duoc — xem GĐ1).
 * Roster 3: 6 trum mini (31-36) cung loai 'boss' (20 Hon co so). */
export function rogueKillKind(type: string, affix: string, isFolkBoss: boolean): 'normal' | 'strong' | 'boss' {
  if (type === 'BOSS' || isFolkBoss) return 'boss';
  if (type === 'MUD_TYRANT' || type === 'RIVER_WITCH' || type === 'DROWNED_CROC' || type === 'GIANT' || type === 'WAILING_MAIDEN' || type === 'BLACKWATER_KING') return 'boss';
  if (type === 'TANK' || type === 'SUMMONER' || affix !== 'NONE') return 'strong';
  return 'normal';
}

export function hasRogueDog(meta: RogueMetaData, id: RogueDogId): boolean {
  return meta.dog.includes(id);
}

export interface RogueCatDef {
  name: string;
  desc: string;
  cost: number;
}
/** Y tuong 9 — 2 nang cap meo Mun (tong 150 Hon, nho hon cho 720 Hon vi
 * meo chi ho tro: khong can, khong giu quai. Tim Do 90 (2 lan/ngay, qua
 * yeu hon Dao Boi cua cho: $10-18 / 5 dan / 1 dua, khong co Hon); An Ui
 * 60 (vuot meo manh hon: -10 so + 5 mau thay vi -5 so). */
export const ROGUE_CAT_IDS: RogueCatId[] = ['MEO_TIM_DO', 'MEO_AN_UI'];
export const ROGUE_CAT_DEFS: Record<RogueCatId, RogueCatDef> = {
  MEO_TIM_DO: { name: 'Mun Tìm Đồ', desc: 'Ban ngày mèo tìm đồ ẩn 2 lần/ngày, ngồi chờ bạn tới nhặt', cost: 90 },
  MEO_AN_UI: { name: 'Mun An Ủi', desc: 'Vuốt mèo bớt 10 sợ + hồi 5 máu (thay vì bớt 5 sợ)', cost: 60 },
};

export function hasRogueCat(meta: RogueMetaData, id: RogueCatId): boolean {
  return meta.cat.includes(id);
}

/** Mua nâng cấp mèo bằng Hồn (cộng dồn, mua 1 lần) — giong buyRogueDog. */
export function buyRogueCat(meta: RogueMetaData, id: RogueCatId): boolean {
  if (meta.cat.includes(id)) return false;
  const cost = ROGUE_CAT_DEFS[id].cost;
  if (meta.hon < cost) return false;
  meta.hon -= cost;
  meta.cat.push(id);
  return true;
}
export function isRogueCharmEquipped(meta: RogueMetaData, id: RogueCharmId): boolean {
  return meta.equippedCharms.includes(id);
}

/** Mua súng bằng Hồn: chưa có + đủ Hồn thì trừ và thêm vào kho, trả true; không thì false.
 * Huong C phase 1: dong bo them khung moi vao unlockedFrames (map 1:1). */
export function buyRogueGun(meta: RogueMetaData, id: RogueGunId): boolean {
  if (meta.guns.includes(id)) return false;
  const cost = ROGUE_GUN_COSTS[id];
  if (meta.hon < cost) return false;
  meta.hon -= cost;
  meta.guns.push(id);
  const frame: Record<RogueGunId, RogueMetaData['unlockedFrames'][number]> = {
    SUNG_SAN: 'SAN',
    SUNG_TRUONG: 'TIA',
    LUC_DOI: 'LUC_DOI',
    NO_LIEN_THANH: 'NO',
    SUNG_COI: 'COI',
    VOI_RONG: 'VOI',
    SUNG_LUOI: 'LUOI',
  };
  const frameId = frame[id];
  // Phong thu: meta dung tay (khong qua default/normalize) co the thieu truong v4.
  if (!Array.isArray(meta.unlockedFrames)) meta.unlockedFrames = [];
  if (!meta.unlockedFrames.includes(frameId)) meta.unlockedFrames.push(frameId);
  return true;
}

/** Mua bùa bằng Hồn (chưa đeo — đeo/tháo riêng bằng toggleRogueCharm). */
export function buyRogueCharm(meta: RogueMetaData, id: RogueCharmId): boolean {
  if (meta.charms.includes(id)) return false;
  const cost = ROGUE_CHARM_DEFS[id].cost;
  if (meta.hon < cost) return false;
  meta.hon -= cost;
  meta.charms.push(id);
  return true;
}

/** Đeo/tháo bùa đã sở hữu: đeo tối đa 3 cái. Trả true nếu đổi trạng thái, false nếu đầy. */
export function toggleRogueCharm(meta: RogueMetaData, id: RogueCharmId): boolean {
  if (!meta.charms.includes(id)) return false;
  const i = meta.equippedCharms.indexOf(id);
  if (i >= 0) {
    meta.equippedCharms.splice(i, 1);
    return true;
  }
  if (meta.equippedCharms.length >= MAX_EQUIPPED_CHARMS) return false;
  meta.equippedCharms.push(id);
  return true;
}

// ------------------------------------------------------------------ Audit 2.5: sink Hon + moc vo tan
// Hon het gia tri sau ~7 run (mo het 1.785 Hon): hien 100 Hon de chon truoc 1 phuoc
// cho dem sau (lap lai duoc, dung bao nhieu cung duoc) + moc vo tan mo tuoc hieu.

/** Gia hien Hon cho 1 phuoc chon truoc (dem sau tu ap, khong can chon lai). */
export const OFFERING_HON_COST = 100;

/** Hien Hon chon truoc phuoc dem sau: tru 100 Hon, luu id; chi duoc hien 1 phuoc/lan. */
export function offerBlessing(meta: RogueMetaData, id: string): boolean {
  if (meta.offeredBlessing) return false;
  if (!(NIGHT_BLESSING_IDS as readonly string[]).includes(id)) return false;
  if (meta.hon < OFFERING_HON_COST) return false;
  meta.hon -= OFFERING_HON_COST;
  meta.offeredBlessing = id;
  return true;
}

/** Moc vo tan: tru du 15/25/50 dem thi mo tuoc hieu tuong ung. */
export const ENDLESS_MILESTONES: { night: number; title: string; desc: string }[] = [
  { night: 15, title: 'Người Canh Bến', desc: 'Trụ 15 đêm vô tận' },
  { night: 25, title: 'Kẻ Canh Sông Đen', desc: 'Trụ 25 đêm vô tận' },
  { night: 50, title: 'Huyền Thoại Bến Đầu Nguồn', desc: 'Trụ 50 đêm vô tận' },
];

// ------------------------------------------------------------------ Audit 2.9: nang cap DPS vo han
// Quai vo tan manh len khong gioi han, DPS nguoi choi co tran (+60% nang cap +20%
// bua Sat): moi lan ren +8% sat thuong vinh vien (H7 3.3: sim_hud_h7.ts — +5% chi
// du toi wave 10, +8% du toi wave 11), gia khoi 500 Hon, moi lan sau
// +100 Hon — sink Hon lap lai duoc, duoi kip duong cong dem cao.

/** Gia ren lan khoi dau (Hon). */
export const ENDLESS_DMG_BASE_COST = 500;
/** Moi lan ren xong, lan sau dat them bao nhieu Hon. */
export const ENDLESS_DMG_COST_STEP = 100;
/** Moi lan ren tang bao nhieu sat thuong (vinh vien). */
export const ENDLESS_DMG_PER_STEP = 0.08; // H7 3.3: +5% -> +8%/lan (sim wave 10-15)
/** V1 (sim_vo_tan): tu lan ren thu 9 tro di, moi lan ren manh hon (+10%). */
export const ENDLESS_DMG_PER_STEP_AFTER_8 = 0.10;
/** V1 (sim_vo_tan): tu lan ren thu 9 tro di, gia tang cham lai (+50/lan). */
export const ENDLESS_DMG_COST_STEP_AFTER_8 = 50;

/** Gia ren lan tiep theo (Hon) theo so lan da ren. */
export function endlessDmgCost(meta: RogueMetaData): number {
  const n = Math.max(0, meta.dmgBonus);
  return ENDLESS_DMG_BASE_COST + ENDLESS_DMG_COST_STEP * Math.min(n, 8) + ENDLESS_DMG_COST_STEP_AFTER_8 * Math.max(0, n - 8);
}

/** Nhan sat thuong tu so lan da ren (1 = chua ren). */
export function endlessDmgMult(meta: RogueMetaData | undefined | null): number {
  const n = Math.max(0, meta?.dmgBonus ?? 0);
  return 1 + ENDLESS_DMG_PER_STEP * Math.min(n, 8) + ENDLESS_DMG_PER_STEP_AFTER_8 * Math.max(0, n - 8);
}

/** Ren suc manh: tru Hon theo gia lan nay, tang 1 lan ren. Tra false neu thieu Hon. */
export function buyEndlessDmg(meta: RogueMetaData): boolean {
  const cost = endlessDmgCost(meta);
  if (meta.hon < cost) return false;
  meta.hon -= cost;
  meta.dmgBonus++;
  return true;
}

/** Cap tuoc hieu cho cac moc da dat: tra danh sach tuoc hieu MOI mo (rong neu khong co). */
export function grantEndlessMilestones(meta: RogueMetaData, night: number): string[] {
  const newly: string[] = [];
  for (const m of ENDLESS_MILESTONES) {
    if (night >= m.night && !meta.titles.includes(m.title)) {
      meta.titles.push(m.title);
      newly.push(m.title);
    }
  }
  return newly;
}

/** Mua nâng cấp chó bằng Hồn (cộng dồn, mua 1 lần). */
export function buyRogueDog(meta: RogueMetaData, id: RogueDogId): boolean {
  if (meta.dog.includes(id)) return false;
  const cost = ROGUE_DOG_DEFS[id].cost;
  if (meta.hon < cost) return false;
  meta.hon -= cost;
  meta.dog.push(id);
  return true;
}

// ------------------------------------------------------------------ Huong C
// phase 4: MOD VINH VIEN MO DAU — mua 1 lan bang Hon (luu
// meta.permanentMods), ap dung MOI run tu dau (khong phai mua lai). Ban o
// muc "Mod vinh vien" trong tab HIEN & REN cua man Mo khoa (lo ren) —
// cung cho voi Ren suc manh. Sink Hon moi: gop phan giai quyet cau hoi
// sim0 §5 (gia khung Hon cu 810 la re mat trong vo tan — Hon sau dem 6 chi
// con de ren +8% dmg; tu 2026-12-03 18:10 gia khung la 1800 nen Hon sau
// dem 6 van can de mo khung — mod vinh vien van la sink Hon phu); 5 mod
// nay tong 770 Hon.
export type PermanentModId =
  | 'MOD_AMMO_STOCK'
  | 'MOD_SHARP_BARREL'
  | 'MOD_BIG_POUCH'
  | 'MOD_READY_BOAT'
  | 'MOD_FAST_HANDS';

export interface PermanentModDef {
  name: string;
  desc: string;
  cost: number;
}

export const PERMANENT_MOD_IDS: readonly PermanentModId[] = [
  'MOD_AMMO_STOCK',
  'MOD_SHARP_BARREL',
  'MOD_BIG_POUCH',
  'MOD_READY_BOAT',
  'MOD_FAST_HANDS',
];

export const PERMANENT_MOD_DEFS: Record<PermanentModId, PermanentModDef> = {
  MOD_AMMO_STOCK: { name: 'Băng đạn dự phòng', desc: 'Mỗi run bắt đầu +200 đạn thường (100 → 300)', cost: 100 },
  MOD_SHARP_BARREL: { name: 'Nòng đã mài', desc: 'Mọi súng +5% sát thương từ đầu run', cost: 150 },
  MOD_BIG_POUCH: { name: 'Túi đạn lớn', desc: 'Đạn rơi ngoài đồng +25% (100 → 125 viên/lần)', cost: 120 },
  MOD_READY_BOAT: { name: 'Ghe chở sẵn', desc: 'Mỗi run bắt đầu đã có thêm Súng Trường (ngoài Lục Cũ)', cost: 250 },
  MOD_FAST_HANDS: { name: 'Tay nạp nhanh', desc: 'Mọi súng nạp đạn nhanh 10% (tốc độ nạp ×1,1)', cost: 150 },
};

/** Da mua mod nay chua (meta co the thieu truong neu dung tay). */
export function hasPermanentMod(meta: RogueMetaData | undefined | null, id: PermanentModId): boolean {
  return Array.isArray(meta?.permanentMods) && meta.permanentMods.includes(id);
}

/** Mua mod vinh vien bang Hon (mua 1 lan, khong mua trung): tru Hon,
 *  them id vao meta.permanentMods, tra true; thieu Hon / da co / id la
 *  thi false. Pattern giong buyRogueGun. */
export function buyPermanentMod(meta: RogueMetaData, id: PermanentModId): boolean {
  if (!(PERMANENT_MOD_IDS as readonly string[]).includes(id)) return false;
  if (!Array.isArray(meta.permanentMods)) meta.permanentMods = [];
  if (meta.permanentMods.includes(id)) return false;
  const cost = PERMANENT_MOD_DEFS[id].cost;
  if (meta.hon < cost) return false;
  meta.hon -= cost;
  meta.permanentMods.push(id);
  return true;
}
