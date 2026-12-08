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
