// Big update Lang Song + Dem Sinh Tu — tang du lieu luu tru (giai doan 1).
// Chi dinh nghia + mac dinh + chuan hoa; khong co luat choi hay UI o day.
// MetaManager.load() goi normalize* de save cu (thieu 2 khoi) ve mac dinh
// va save hong (loai la, so am, trung lap) ve gia tri hop le.
import type {
  RogueCharmId,
  RogueDogId,
  RogueGunId,
  RogueMetaData,
  VillageSaveData,
  VillageStructure,
  VillageStructureKind,
  VillagerRole,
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
export const ROGUE_GUN_IDS: RogueGunId[] = ['SUNG_SAN', 'SUNG_TRUONG', 'LUC_DOI', 'NO_LIEN_THANH'];
export const ROGUE_CHARM_IDS: RogueCharmId[] = ['BUA_SAT', 'BUA_GIO', 'BUA_DA', 'BUA_LANG', 'BUA_MAY', 'BUA_SANG'];
export const ROGUE_DOG_IDS: RogueDogId[] = ['MUC_CAN_MANH', 'MUC_CHAY_NHANH', 'MUC_DANH_HOI', 'MUC_CANH_GIOI', 'MUC_GIU_NHA'];

export const VILLAGE_MAX_LEVEL = 3;
export const FOLK_MAX_LEVEL = 3;
export const STRUCTURE_MAX_LEVEL = 3;
export const MAX_EQUIPPED_CHARMS = 3;
export const MAX_CHAPTERS_DONE = 3;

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

function intOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : fallback;
}

function clampInt(v: number, lo: number, hi: number): number {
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
  return { hon: 0, danger: 0, guns: [], charms: [], equippedCharms: [], dog: [], bestNight: 0, chaptersDone: 0 };
}

/** Cong trinh moi xay: day HP, cap 1 */
export function makeVillageStructure(id: number, kind: VillageStructureKind, x: number, y: number): VillageStructure {
  const maxHp = VILLAGE_STRUCTURE_MAX_HP[kind];
  return { id, kind, x: Math.round(x), y: Math.round(y), hp: maxHp, maxHp, level: 1 };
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
      d.structures.push({
        id,
        kind,
        x: intOr(s.x, 0),
        y: intOr(s.y, 0),
        hp: clampInt(intOr(s.hp, maxHp), 0, maxHp),
        maxHp,
        level: clampInt(intOr(s.level, 1), 1, STRUCTURE_MAX_LEVEL),
      });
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
      d.folk.push({
        id,
        role: f.role as VillagerRole,
        level: clampInt(intOr(f.level, 1), 1, FOLK_MAX_LEVEL),
        postId: postId >= 0 && d.structures.some((s) => s.id === postId) ? postId : null,
      });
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
  d.equippedCharms = uniqKnown(raw.equippedCharms, ROGUE_CHARM_IDS)
    .filter((c) => d.charms.includes(c))
    .slice(0, MAX_EQUIPPED_CHARMS);
  d.bestNight = Math.max(0, intOr(raw.bestNight, 0));
  d.chaptersDone = clampInt(intOr(raw.chaptersDone, 0), 0, MAX_CHAPTERS_DONE);
  return d;
}
