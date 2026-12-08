// loop7-build — Xây dựng bền vững: tường gỗ per-zone + chắn cửa/cửa sổ sâu.
// Pure TypeScript (no three.js, no DOM) so node can unit-check it from
// scripts/check_build3d.mjs, like generator3d.ts / newgame3d.ts.
//
// PHẦN 1 — TƯỜNG GỖ PER-ZONE (fix bug thật, mẫu loop3-gen-vanish):
// tường đặt (fxMgr.walls) là live THREE object, bị clearAll() wipe
// mỗi loadZone — y hệt máy phát trước đợt 3. Save cũ lưu phẳng
// `walls: fxMgr.walls.map(...)` (không zone), restore cũng không lọc
// zone: đặt tường ở Hoàng Cầu, teleport sang Phố Cổ rồi quay lại thì
// tường biến mất, autosave 20s sau đó ghi đè save bằng danh sách
// trống (mất vĩnh viễn). Store plain-data này là source of truth:
// snapshot tường quận đang rời TRƯỚC clearAll(), đặt lại tường quận
// mới trên cả hai đường (portal/teleport + restore), save lưu mọi
// quận kèm `zone`; save cũ không `zone` thì thuộc quận của save.
// Chơi mới thì KHÔNG snapshot (xem prepareWallStoreForLoad trong
// newgame3d.ts) — dọn sạch như máy phát đợt 6.
//
// PHẦN 2 — CHẮN CỬA/CỬA SỔ SÂU (vanilla B41, thu gọn cho nhịp 3D):
// vanilla: mỗi ván chắn cần 1 Ván gỗ + 2 Đinh, phải có Búa trong
// túi (không cần Rìu — B41 dùng búa đóng ván), đóng ván là hành
// động Mộc (Carpentry) nên cho XP Mộc; tối đa 4 ván/cửa và 4 ván/
// cửa sổ trong vanilla — 3D thu gọn: cửa giữ 3 ván như cũ, cửa sổ
// 2 ván/nhà (3D không có vị trí cửa sổ riêng — zombie đập kính vốn
// đã trừu tượng theo tường nhà, xem zombieWallTarget — nên ván cửa
// sổ key theo nhà bIdx, không theo từng ô cửa sổ). Gỡ ván thu lại
// được ván, KHÔNG thu lại đinh (đã đóng gãy — vanilla cũng mất
// đinh khi gỡ ván). Đóng đinh vẫn gây tiếng động kéo zombie 20m
// (NOISE_RADIUS_3D.dismantle, như cũ).
// HP ván: 30 HP/ván, giữ nguyên số đợt 1 đã đặt cho ván chắn cửa
// trong zombieAi3d (ZAI.plankHp = 30, walker 10 dmg/cú → 3 cú vỡ
// 1 ván; cửa 100 HP). Ván cửa sổ dùng chung 30 HP đó.
// XP: +10 XP Chế tạo / Mộc mỗi ván — cùng thang XP sẵn có
// (xpForNextLevel(1) = 140; chế giáo +40, đuốc +30, băng gạc +25):
// vanilla cho XP Carpentry mỗi ván đóng, 3D lấy +10 cho vừa nhịp.

/** Số liệu chắn cửa/cửa sổ — vanilla B41, thu gọn cho 3D (xem trên). */
export const BARRICADE3D = {
  /** Tối đa ván trên 1 cửa (giữ như cũ; vanilla 4). */
  doorMaxPlanks: 3,
  /** Tối đa ván trên bộ cửa sổ 1 nhà (vanilla 4/cửa sổ; 3D trừu
   *  tượng theo nhà nên thu gọn còn 2). */
  windowMaxPlanks: 2,
  /** Đinh mỗi ván (vanilla B41: 2 đinh/ván). */
  nailsPerPlank: 2,
  /** XP Chế tạo / Mộc (Carpentry) mỗi ván đóng. */
  xpPerPlank: 10,
  /** HP mỗi ván — PHẢI bằng ZAI.plankHp trong zombieAi3d.ts (30). */
  plankHp: 30,
  /** Tầm đứng để đóng ván cửa sổ: đứng sát tường nhà (không phải
   *  cửa) trong tầm này thì [B] đóng ván cửa sổ. */
  windowReach: 2.5,
} as const;

/** Kết quả kiểm điều kiện đóng 1 ván: đủ thì ok, thiếu thì nêu
 *  đúng thứ thiếu (để prompt/HUD báo đúng, không báo chung chung). */
export type BarricadeMissing = 'plank' | 'nails' | 'hammer' | 'max';
export type BarricadeCheck =
  | { ok: true }
  | { ok: false; missing: BarricadeMissing };

/** Đủ điều kiện đóng thêm 1 ván không? Thứ tự kiểm: đủ ván rồi →
 *  hết ván → hết đinh → không có búa (báo đúng thứ thiếu đầu tiên). */
export function barricadeCheck(inv: { planks: number; nails: number; hammer: boolean }, cur: number, max: number): BarricadeCheck {
  if (cur >= max) return { ok: false, missing: 'max' };
  if (inv.planks < 1) return { ok: false, missing: 'plank' };
  if (inv.nails < BARRICADE3D.nailsPerPlank) return { ok: false, missing: 'nails' };
  if (!inv.hammer) return { ok: false, missing: 'hammer' };
  return { ok: true };
}

/** Vật nào thắng khi người chơi đứng gần cả cửa lẫn tủ: vật GẦN
 *  NHẤT thắng (cửa thắng khi ngang khoảng cách — cửa là lối thoát,
 *  ưu tiên hơn tủ khi đứng giữa hai vật). Dùng chung cho prompt
 *  lẫn handler [E] để hai bên không bao giờ lệch nhau (bẫy quen
 *  thuộc: đợt 6 prompt xẻ thịt đứng trước bẫy/thùng trong khi
 *  handler làm bẫy/thùng trước). */
export function nearestWins(doorDist: number, containerDist: number): 'door' | 'container' {
  return doorDist <= containerDist ? 'door' : 'container';
}

// --- Per-zone placed-wall store (mẫu loop3-gen-vanish) ----------------------

/** One placed wall as plain save data. `zone` is the zone slug it
 *  was placed in; old saves omit it and the loader treats it as
 *  the save's zone (same convention as generators / campfires). */
export interface PlacedWallSave {
  x: number;
  z: number;
  yaw: number;
  zone: string;
}

/** Snapshot the live walls of one zone into the store, replacing
 *  that zone's stored entries. Returns the new store (the input
 *  array is not mutated). */
export function snapshotWallStore(
  store: PlacedWallSave[],
  zone: string,
  live: { x: number; z: number; yaw: number }[],
): PlacedWallSave[] {
  const kept = store.filter((w) => w.zone !== zone);
  for (const w of live) {
    kept.push({ x: +w.x.toFixed(1), z: +w.z.toFixed(1), yaw: +w.yaw.toFixed(2), zone });
  }
  return kept;
}

/** Walls stored for one zone — what loadZone re-places there. */
export function wallsForZone(store: PlacedWallSave[], zone: string): PlacedWallSave[] {
  return store.filter((w) => w.zone === zone);
}

/** Merge a save's wall list into the store. An entry already
 *  present (same zone, < 0.6 m away) keeps the store entry — a save
 *  is never fresher than the live snapshot taken when the player
 *  left the zone; missing entries are added, with old saves'
 *  zone-less entries belonging to the save's zone. Returns the new
 *  store (the input array is not mutated). */
export function mergeWallSave(
  store: PlacedWallSave[],
  list: unknown,
  fallbackZone: string,
): PlacedWallSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as { x?: unknown; z?: unknown; yaw?: unknown; zone?: unknown }[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z) || !Number.isFinite(e.yaw)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((w) => w.zone === zone && Math.hypot(w.x - (e.x as number), w.z - (e.z as number)) < 0.6)) continue;
    out.push({ x: +(e.x as number).toFixed(1), z: +(e.z as number).toFixed(1), yaw: +(e.yaw as number).toFixed(2), zone });
  }
  return out;
}

// --- Per-zone barricade/door store (loop9-barricade-zone) ------------------
// GỐC BUG: ván chắn cửa (`interiorMgr.barricades`) + ván cửa sổ
// (`interiorMgr.windowBarricades`) + tiến độ đập dở/HP cửa
// (`zombieAi` doors/windows) + cửa mở/vỡ (`openDoors`/`brokenDoors`)
// đều key theo `bIdx` TRẦN, mà `bIdx` đổi theo map mỗi quận —
// `interiorMgr.reset(true)` + `zombieAi.resetDoors()` trong loadZone
// xóa sạch mỗi lần đổi quận, đường portal/teleport (restore === null)
// không khôi phục lại, còn autosave 20s sau đó ghi đè save bằng
// danh sách trống (mất vĩnh viễn — y hệt máy phát trước đợt 3).
// Store plain-data này là source of truth, mẫu loop3-gen-vanish như
// tường gỗ: một entry/nhà có BẤT KỲ trạng thái cửa/ván nào, tag zone;
// snapshot quận đang rời TRƯỚC clearAll(), đặt lại quận mới ở cuối
// loadZone trên CẢ hai đường, save lưu mọi quận vào field `barricades`
// (ghi đè 6 field bIdx trần cũ — xem mergeLegacyBarricadeSave để
// đọc save cũ). Chơi mới thì KHÔNG snapshot (prepareBarricadeStore-
// ForLoad trong newgame3d.ts) — dọn sạch như máy phát/tường đợt 6.
// Luật vanilla B41 KHÔNG đổi (xem BARRICADE3D): 1 ván = 1 Ván gỗ +
// 2 Đinh + Búa, +10 XP/ván, ván 30 HP, cửa 3 ván / cửa sổ 2 ván/nhà,
// gỡ ván thu lại ván mất đinh, zombie đập vỡ từng ván rồi mới tới
// kính/cửa (100 HP).
// loop10-smashed-windows: KÍNH VỠ cũng nằm trong entry này
// (`smashed`) — trước đó nó chỉ sống trong `smashedWindows` của
// zombieAi3d (Set bIdx trần, resetDoors() xóa sạch mỗi lần đổi
// quận) nên kính "lành lại" khi quay về, và bIdx trần của quận
// khác là nhà khác. Kính vỡ không sửa được (vanilla B41 không có
// sửa kính — chỉ dọn mảnh vỡ), nên chỉ có 2 chuyển đổi: lành → vỡ
// (zombie đập xong) và vỡ → hết (chơi mới / nhân vật chết).
// `doorHp` 100 = cửa nguyên; 0 = cửa vỡ (không đóng/ván lại được).
// `doorPlankHp` / `windowPlankHp` là HP của ván NGOÀI CÙNG đang bị
// đập dở (30 khi nguyên; 0 khi không còn ván) — zombie bào mòn từng
// ván một nên chỉ cần giữ HP ván hiện tại, không cần mảng HP/ván.

/** One building's barricade/door state as plain save data. `zone`
 *  is the zone slug it was placed in; an entry with no planks, a
 *  full-HP closed door, no window planks and unbroken glass carries
 *  no state and is never stored. `smashed` (loop10) is the window
 *  glass: true once a zombie has smashed through it (after the
 *  planks, vanilla B41 order) — it survives zone changes like the
 *  planks, and an old save without the field loads as unbroken. */
export interface BarricadeSave {
  zone: string;
  bIdx: number;
  doorPlanks: number;
  doorPlankHp: number;
  doorHp: number;
  open: boolean;
  windowPlanks: number;
  windowPlankHp: number;
  smashed: boolean;
  /** loop12-pillar2: mảnh kính đã dọn chưa (chỉ có nghĩa khi smashed).
   *  Optional — save cũ không có thì mặc định chưa dọn. */
  shardsCleared?: boolean;
}

/** Live barricade/door state of one building (same fields as
 *  BarricadeSave minus the zone — the snapshot stamps the zone of
 *  the zone being left, like snapshotWallStore). */
export type BarricadeLive = Omit<BarricadeSave, 'zone'>;

/** HP cửa nguyên — PHẢI bằng ZAI.doorHp trong zombieAi3d.ts (100);
 *  check_build3d.mjs assert khớp số này. */
export const DOOR_HP_FULL = 100;

function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.floor(v)));
}

/** Normalise one entry; returns null when it carries no state (no
 *  planks, full-HP closed door, no window planks, unbroken glass)
 *  or the bIdx is invalid. Out-of-range numbers are clamped to the
 *  vanilla caps instead of dropping the entry. A smashed-only
 *  entry (glass broken, everything else intact) IS state — it must
 *  survive the snapshot, or the glass "heals" on zone change. */
function normalizeBarricadeEntry(
  zone: string,
  bIdx: number,
  p: {
    doorPlanks?: unknown; doorPlankHp?: unknown; doorHp?: unknown;
    open?: unknown; windowPlanks?: unknown; windowPlankHp?: unknown;
    smashed?: unknown; shardsCleared?: unknown;
  },
): BarricadeSave | null {
  if (!Number.isFinite(bIdx) || (bIdx as number) < 0) return null;
  const doorPlanks = Number.isFinite(p.doorPlanks)
    ? clampInt(p.doorPlanks as number, 0, BARRICADE3D.doorMaxPlanks) : 0;
  const windowPlanks = Number.isFinite(p.windowPlanks)
    ? clampInt(p.windowPlanks as number, 0, BARRICADE3D.windowMaxPlanks) : 0;
  const doorHp = Number.isFinite(p.doorHp)
    ? clampInt(p.doorHp as number, 0, DOOR_HP_FULL) : DOOR_HP_FULL;
  const doorPlankHp = doorPlanks > 0
    ? (Number.isFinite(p.doorPlankHp) ? clampInt(p.doorPlankHp as number, 0, BARRICADE3D.plankHp) : BARRICADE3D.plankHp)
    : 0;
  const windowPlankHp = windowPlanks > 0
    ? (Number.isFinite(p.windowPlankHp) ? clampInt(p.windowPlankHp as number, 0, BARRICADE3D.plankHp) : BARRICADE3D.plankHp)
    : 0;
  const open = p.open === true || doorHp <= 0;
  // loop10: save cũ / entry cũ không có field này → kính lành
  // (mặc định false, không bump version save v5).
  const smashed = p.smashed === true;
  // loop12-pillar2: mảnh kính đã dọn (save cũ thiếu -> chưa dọn);
  // entry chỉ có shardsCleared mà kính lành thì không phải state.
  const shardsCleared = p.shardsCleared === true;
  if (doorPlanks === 0 && windowPlanks === 0 && doorHp >= DOOR_HP_FULL && !open && !smashed) return null;
  return { zone, bIdx: Math.floor(bIdx as number), doorPlanks, doorPlankHp, doorHp, open, windowPlanks, windowPlankHp, smashed, ...(shardsCleared ? { shardsCleared: true } : {}) };
}

/** Snapshot the live barricades of one zone into the store,
 *  replacing that zone's stored entries. Returns the new store (the
 *  input array is not mutated). */
export function snapshotBarricadeStore(
  store: BarricadeSave[],
  zone: string,
  live: BarricadeLive[],
): BarricadeSave[] {
  const kept = store.filter((b) => b.zone !== zone);
  for (const e of live) {
    const n = normalizeBarricadeEntry(zone, e.bIdx, e);
    if (n) kept.push(n);
  }
  return kept;
}

/** Barricade/door entries stored for one zone — what loadZone
 *  re-applies there. */
export function barricadesForZone(store: BarricadeSave[], zone: string): BarricadeSave[] {
  return store.filter((b) => b.zone === zone);
}

/** Merge a save's NEW-format barricade list (BarricadeSave objects
 *  with `zone` + `bIdx`) into the store. An entry already present
 *  (same zone + bIdx) keeps the store entry — a save is never
 *  fresher than the live snapshot taken when the player left the
 *  zone. Old-format `[bIdx, planks]` arrays are skipped here — they
 *  belong to mergeLegacyBarricadeSave. Returns the new store (the
 *  input array is not mutated). */
export function mergeBarricadeSave(
  store: BarricadeSave[],
  list: unknown,
  fallbackZone: string,
): BarricadeSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as { bIdx?: unknown; zone?: unknown; doorPlanks?: unknown; doorPlankHp?: unknown; doorHp?: unknown; open?: unknown; windowPlanks?: unknown; windowPlankHp?: unknown; smashed?: unknown; shardsCleared?: unknown }[]) {
    if (!e || Array.isArray(e) || !Number.isFinite(e.bIdx)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((b) => b.zone === zone && b.bIdx === (e.bIdx as number))) continue;
    const n = normalizeBarricadeEntry(zone, e.bIdx as number, e);
    if (n) out.push(n);
  }
  return out;
}

/** Fold a PRE-loop9 save's six bare-bIdx barricade fields into the
 *  per-zone store for the save's zone (`restore` is the whole save
 *  object): `barricades` [[bIdx, planks]], `windowBarricades`
 *  [[bIdx, planks]], `doorDamage` [[bIdx, planks, plankHp, doorHp]],
 *  `windowDamage` [[bIdx, planks, plankHp]], `openDoors` [bIdx],
 *  `brokenDoors` [bIdx]. `doorDamage` wins over the plain `barricades`
 *  pairs where both exist (it carries the partial-bang HP); a broken
 *  door loads as doorHp 0 + open (a smashed door stands open, as
 *  handleZombieAiEvent records it). New saves write none of these
 *  fields, so this is a no-op for them. Entries already in the store
 *  (same zone + bIdx) are kept — the live snapshot is fresher.
 *  loop10: no legacy field ever recorded smashed glass, so legacy
 *  entries load with `smashed: false` (glass intact by default) —
 *  the same no-bump rule as every other optional field.
 *  Returns the new store (the input array is not mutated). */
export function mergeLegacyBarricadeSave(
  store: BarricadeSave[],
  legacy: Record<string, unknown>,
  fallbackZone: string,
): BarricadeSave[] {
  const partial = new Map<number, {
    doorPlanks?: unknown; doorPlankHp?: unknown; doorHp?: unknown;
    open?: unknown; windowPlanks?: unknown; windowPlankHp?: unknown;
  }>();
  const at = (bIdx: unknown): { doorPlanks?: unknown; doorPlankHp?: unknown; doorHp?: unknown; open?: unknown; windowPlanks?: unknown; windowPlankHp?: unknown } | null => {
    const n = Number(bIdx);
    if (!Number.isFinite(n) || n < 0) return null;
    let p = partial.get(Math.floor(n));
    if (!p) { p = {}; partial.set(Math.floor(n), p); }
    return p;
  };
  if (Array.isArray(legacy.barricades)) {
    for (const e of legacy.barricades as unknown[]) {
      if (!Array.isArray(e) || e.length < 2) continue;
      const p = at(e[0]);
      if (p) p.doorPlanks = Number(e[1]);
    }
  }
  if (Array.isArray(legacy.doorDamage)) {
    for (const e of legacy.doorDamage as unknown[]) {
      if (!Array.isArray(e) || e.length < 4) continue;
      const p = at(e[0]);
      if (!p) continue;
      p.doorPlanks = Number(e[1]);
      p.doorPlankHp = Number(e[2]);
      p.doorHp = Number(e[3]);
    }
  }
  if (Array.isArray(legacy.windowBarricades)) {
    for (const e of legacy.windowBarricades as unknown[]) {
      if (!Array.isArray(e) || e.length < 2) continue;
      const p = at(e[0]);
      if (p) p.windowPlanks = Number(e[1]);
    }
  }
  if (Array.isArray(legacy.windowDamage)) {
    for (const e of legacy.windowDamage as unknown[]) {
      if (!Array.isArray(e) || e.length < 3) continue;
      const p = at(e[0]);
      if (!p) continue;
      p.windowPlanks = Number(e[1]);
      p.windowPlankHp = Number(e[2]);
    }
  }
  if (Array.isArray(legacy.openDoors)) {
    for (const id of legacy.openDoors as unknown[]) {
      const p = at(id);
      if (p) p.open = true;
    }
  }
  if (Array.isArray(legacy.brokenDoors)) {
    for (const id of legacy.brokenDoors as unknown[]) {
      const p = at(id);
      if (p) { p.doorHp = 0; p.open = true; }
    }
  }
  const out = [...store];
  for (const [bIdx, p] of partial) {
    if (out.some((b) => b.zone === fallbackZone && b.bIdx === bIdx)) continue;
    const n = normalizeBarricadeEntry(fallbackZone, bIdx, p);
    if (n) out.push(n);
  }
  return out;
}
