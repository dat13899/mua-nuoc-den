// Chó đồng hành 3D (loop10-dog) — chó hoang thuần hóa bằng Thịt tươi,
// đi theo người chơi qua đổi quận, sủa báo zombie, mang hộ đồ nhẹ.
// Pure TypeScript (no three.js, no DOM) so node checks can bundle it
// directly — same pattern as animals3d.ts / forage3d.ts. The live
// meshes + per-frame step call live in main3d.ts (dogs MUST live
// there, NOT in worldMgr: clearAll() on every loadZone would wipe
// them, exactly like the loop3-gen-vanish lesson — the plain `dogs`
// array in main3d is the store, like forageTraps).
//
// Số liệu KHÔNG phải vanilla — ý tưởng mới, tự cân bằng, ghi rõ:
// - 2 chó hoang/quận; thuần 30% lần cho ăn đầu, +20%/lần sau
//   (50/70/90%), tối đa 4 lần cho ăn — cho ăn đủ 4 lần mà vẫn trượt
//   thì chó ăn no chạy đi chơi, đếm lại từ đầu (không khóa vĩnh viễn).
// - Chó thuần sủa khi zombie trong 18m: báo động cho người chơi NHƯNG
//   tiếng sủa kéo zombie trong 30m tới chỗ chó — đánh đổi có chủ ý:
//   sủa 1 lần rồi nghỉ 20 giây (không sủa liên tục), người chơi nghe
//   sủa thì biết có zombie gần mà chưa thấy, nhưng cũng phải chuẩn
//   bị đón bầy kéo tới. Chó hoang KHÔNG sủa (chỉ bỏ chạy khi zombie
//   lại gần 10m) — nếu không người chơi chưa thuần đã bị sủa dụ
//   zombie tới oan.
// - Túi chó 4 kg (chỉ đồ nhẹ: đồ hộp, nước, băng... — không mang
//   được máy phát hay ván gỗ nặng); HP 40 (4 phát cắn zombie 10 dmg
//   là chết — chó chết có toast rõ, không chết lặng).
// - Đói −8/giờ (đói 100 → 0 sau 12,5 giờ không cho ăn); đói 0 thì
//   chó BỎ ĐI: thành chó hoang lại (tamed=false, đếm cho ăn về 0,
//   đói hồi 50) ở ngay quận hiện tại — không biến mất hẳn, cho ăn
//   lại được. Cho ăn Thịt tươi hồi +25 Đói (cả lúc thuần lẫn sau
//   khi đã thuần, qua modal chó).
// - Tốc độ đi theo 5,5 m/s (đuổi kịp người chạy nước rút 6,5 m/s thì
//   không — chó tụt lại rồi chạy tắt đón đầu ở điểm hẹn cạnh người
//   chơi, như NPC follow); lang thang 1,2 m/s.
// - Vanilla B42 không có chó đồng hành thuần hóa được (chỉ có chó
//   hoang trong mod) nên toàn bộ số liệu trên là của riêng game này,
//   không đối chiếu vanilla được — ghi rõ để đợt sau khỏi nhầm là
//   "sai vanilla".

export interface DogBagStack {
  id: string;
  qty: number;
}

import type { SpatialIndex } from './spatial3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { onHour } from './clock3d';

/** One dog as plain data (the scene's mesh in main3d.ts carries
 *  exactly these fields + THREE bookkeeping). */
export interface DogState {
  id: number;
  name: string;
  x: number;
  z: number;
  /** following the player (true) or a wild stray (false) */
  tamed: boolean;
  /** feeds given in the current taming round (0–4) */
  feeds: number;
  /** 0–100; a tamed dog loses 8/hour and leaves at 0 */
  hunger: number;
  /** 0–40; a zombie bite deals 10 */
  hp: number;
  alive: boolean;
  /** zone slug the dog belongs to (wild dogs) / is currently in
   *  (tamed dogs travel with the player — updated on loadZone) */
  zone: string;
  /** what the dog carries for the player (cap 4 kg total) */
  bag: DogBagStack[];
  /** seconds until the dog may bark again */
  barkCd: number;
  /** seconds until a zombie may bite the dog again */
  hurtCd: number;
  /** movement state: follow the player / wander / flee a zombie */
  state: 'follow' | 'wander' | 'flee';
  /** current movement target (world metres) */
  tx: number;
  tz: number;
  /** seconds until a new wander target is picked */
  retarget: number;
  /** hop phase (drives the draw bob) */
  phase: number;
  seed: number;
  vx: number;
  vz: number;
  /** seconds the tamed dog has made no progress toward the player
   *  while far away (stuck rescue — see tickDog3D) */
  stuckT?: number;
  /** distance to the follow slot on the previous tick (stuck rescue) */
  lastD?: number;
}

export const DOG3D = {
  /** wild strays per zone */
  perZone: 2,
  /** tame chance on the 1st feed */
  tameBase: 0.3,
  /** extra tame chance per feed after the 1st */
  tameBonusPerFeed: 0.2,
  /** feeds in one taming round (30/50/70/90% — never 100%) */
  maxFeeds: 4,
  /** hard cap on the tame roll (the 4th feed is 90%, not 100%) */
  tameChanceCap: 0.9,
  /** a tamed dog barks when a zombie comes this close (metres) */
  barkRadius: 18,
  /** the bark pulls zombies within this radius to the dog (metres) */
  barkPullRadius: 30,
  /** seconds between barks (one warning, then quiet) */
  barkCooldownSec: 20,
  /** what the dog can carry (kg) */
  bagCapKg: 4,
  /** dog HP (4 zombie bites of 10 dmg kill it) */
  hpMax: 40,
  /** hunger scale */
  hungerMax: 100,
  /** hunger lost per game hour (tamed dogs only) */
  hungerPerHour: 8,
  /** hunger restored by one raw_meat feed */
  hungerFeedRestore: 25,
  /** hunger a dog that walked away keeps (so it can be re-tamed) */
  hungerAfterLeaving: 50,
  /** [E] reach for feeding / opening the dog modal (metres) */
  interactReach: 2.8,
  /** a tamed dog's slot next to the player (metres) */
  followOffset: 2.6,
  /** follow speed (m/s) */
  followSpeed: 5.5,
  /** wander speed (m/s) */
  wanderSpeed: 1.2,
  /** flee speed (m/s) */
  fleeSpeed: 6.0,
  /** a wild dog flees a zombie this close (metres) */
  fleeRadius: 10,
  /** damage one zombie bite deals to a dog */
  zombieBiteDmg: 10,
  /** seconds between zombie bites on the same dog */
  zombieBiteCd: 1.1,
  /** wild dogs spawn at least this far from the player (metres) */
  spawnMinPlayerDist: 30,
  /** a tamed dog farther than this from the player counts as
   *  possibly stuck (rescue check below) */
  stuckRescueDist: 12,
  /** seconds with no progress toward the player before the
   *  stuck rescue teleports the dog to a walkable spot nearby */
  stuckRescueSec: 5,
} as const;

/** Stray names — a dog keeps its name for life (tamed or wild). */
export const DOG_NAMES_3D = ['Mực', 'Vàng', 'Đốm', 'Bông', 'Lu', 'Bắp', 'Milo', 'Cún'] as const;

/** Name for a dog id (stable across loads — derived from the id). */
export function dogNameForId3D(id: number): string {
  return DOG_NAMES_3D[((id % DOG_NAMES_3D.length) + DOG_NAMES_3D.length) % DOG_NAMES_3D.length];
}

/** Tame chance for the feed that just happened: `feeds` is the
 *  count AFTER this feed (1 → 30%, 2 → 50%, 3 → 70%, 4 → 90%). */
export function tameChance3D(feeds: number): number {
  if (feeds < 1) return DOG3D.tameBase;
  return Math.min(DOG3D.tameChanceCap, DOG3D.tameBase + DOG3D.tameBonusPerFeed * (feeds - 1));
}

/** Fresh dog (spawn). Wild dogs start with full hunger; a tamed
 *  dog's hunger is the hourly tick's business, not spawn's. */
export function newDog3D(id: number, x: number, z: number, zone: string, rng: () => number): DogState {
  return {
    id, name: dogNameForId3D(id), x, z,
    tamed: false, feeds: 0, hunger: DOG3D.hungerMax, hp: DOG3D.hpMax, alive: true,
    zone, bag: [], barkCd: 0, hurtCd: 0,
    state: 'wander', tx: x, tz: z, retarget: 2 + rng() * 4,
    phase: rng() * 6.28, seed: rng() * 100, vx: 0, vz: 0,
  };
}

// --- feeding / taming -----------------------------------------------------

export interface FeedDogResult3D {
  /** true when this feed tamed the dog */
  tamed: boolean;
  /** the chance this feed rolled against (30/50/70/90%) */
  chance: number;
  /** true when the round is spent (4 failed feeds): the counter
   *  reset to 0 and the player must start a new round */
  reset: boolean;
}

/** Feed one raw_meat to a wild dog: feeds++, hunger +25, roll
 *  against tameChance3D(feeds). A tamed dog is fed through the
 *  modal instead (feedTamedDog3D) — this function refuses a dog
 *  that is already tamed. Mutates `dog` in place. */
export function feedDog3D(dog: DogState, roll: number): FeedDogResult3D {
  if (dog.tamed) return { tamed: true, chance: 1, reset: false };
  dog.feeds = Math.min(DOG3D.maxFeeds, dog.feeds + 1);
  dog.hunger = Math.min(DOG3D.hungerMax, dog.hunger + DOG3D.hungerFeedRestore);
  const chance = tameChance3D(dog.feeds);
  if (roll < chance) {
    dog.tamed = true;
    dog.feeds = 0;
    dog.state = 'follow';
    return { tamed: true, chance, reset: false };
  }
  if (dog.feeds >= DOG3D.maxFeeds) {
    dog.feeds = 0;
    return { tamed: false, chance, reset: true };
  }
  return { tamed: false, chance, reset: false };
}

/** Feed one raw_meat to an ALREADY tamed dog (modal button):
 *  hunger +25, no tame roll. Returns false when the dog is not
 *  tamed (wild dogs go through feedDog3D). */
export function feedTamedDog3D(dog: DogState): boolean {
  if (!dog.tamed) return false;
  dog.hunger = Math.min(DOG3D.hungerMax, dog.hunger + DOG3D.hungerFeedRestore);
  return true;
}

/** Release a tamed dog back to the wild (modal button): it stays
 *  in the current zone as a stray with an empty bag — the bag's
 *  contents go back to the player first (the caller moves them;
 *  this only flips the flags). Returns false when not tamed. */
export function releaseDog3D(dog: DogState): boolean {
  if (!dog.tamed) return false;
  dog.tamed = false;
  dog.feeds = 0;
  dog.hunger = DOG3D.hungerAfterLeaving;
  dog.state = 'wander';
  dog.bag = [];
  return true;
}

// --- the dog's bag (4 kg) ---------------------------------------------------

/** Total weight of the dog's bag (kg). */
export function dogBagWeightKg3D(bag: DogBagStack[], weightOf: (id: string) => number): number {
  let s = 0;
  for (const st of bag) s += weightOf(st.id) * st.qty;
  return s;
}

/** Add to the dog's bag when the 4 kg cap allows it (whole stack
 *  or nothing — no partial loads). Returns false when it would
 *  exceed the cap. Mutates `bag` in place. */
export function dogBagAdd3D(bag: DogBagStack[], id: string, qty: number, weightOf: (id: string) => number): boolean {
  if (qty <= 0) return false;
  if (dogBagWeightKg3D(bag, weightOf) + weightOf(id) * qty > DOG3D.bagCapKg + 1e-9) return false;
  const st = bag.find((s) => s.id === id);
  if (st) st.qty += qty;
  else bag.push({ id, qty });
  return true;
}

/** Remove up to `qty` from the dog's bag; returns how many were
 *  actually removed (0 when the dog does not carry the item). */
export function dogBagRemove3D(bag: DogBagStack[], id: string, qty: number): number {
  const st = bag.find((s) => s.id === id);
  if (!st || qty <= 0) return 0;
  const n = Math.min(st.qty, qty);
  st.qty -= n;
  if (st.qty <= 0) bag.splice(bag.indexOf(st), 1);
  return n;
}

// --- hourly hunger ----------------------------------------------------------

/** One game-hour hunger tick for a tamed dog: −8 hunger. At 0 the
 *  dog WALKS AWAY — back to a wild stray in the current zone
 *  (tamed=false, feeds=0, hunger=50, bag KEPT: the caller moves the
 *  bag back to the player before/after — the dog does not run off
 *  with the player's loot). Returns 'left' exactly on the walk-away,
 *  else null. Wild dogs never starve (they forage). */
export function tickDogHunger3D(dog: DogState): 'left' | null {
  if (!dog.tamed || !dog.alive) return null;
  dog.hunger = Math.max(0, dog.hunger - DOG3D.hungerPerHour);
  if (dog.hunger <= 0) {
    dog.tamed = false;
    dog.feeds = 0;
    dog.hunger = DOG3D.hungerAfterLeaving;
    dog.state = 'wander';
    return 'left';
  }
  return null;
}

// --- the step ---------------------------------------------------------------

// Scratch tái dùng cho queryRadius trong tickDog3D — queryRadius tự
// reset `out.length = 0`, dùng chung 1 mảng cho mọi chó trong frame
// để không alloc mỗi lần gọi (JS đơn luồng, dùng xong ngay trong call).
const nearScratch: number[] = [];

export interface TickDogCtx3D {
  px: number;
  pz: number;
  zombies: { x: number; z: number; alive?: boolean; scale?: number }[];
  /** O2a: zombie index (S3, id = slot trong `zombies[]`) — có thì
   *  tìm zombie gần nhất qua ô thay vì quét toàn mảng; không có thì
   *  quét cũ (fallback, như emitNoise / O1a). */
  zombieIndex?: SpatialIndex | null;
  isBlocked: (x: number, z: number) => boolean;
}

export interface TickDogEvents3D {
  /** the dog barked (caller plays the bark + pulls zombies) */
  bark: boolean;
  /** the dog died (caller shows the death feedback + removes it) */
  died: boolean;
}

/**
 * One dog step (pure apart from mutating `dog` in place, like the
 * animal step). Tamed dogs follow the player (slot angle from the
 * seed, so two dogs do not stack); wild dogs wander and flee
 * zombies within 10 m. A tamed dog barks once per 20 s when a
 * zombie is within 18 m. A zombie within bite range deals 10 dmg
 * per 1.1 s — at 0 HP the dog dies.
 *
 * Movement is axis-separated so a dog slides along walls instead
 * of teleporting through them (same as animals).
 */
export function tickDog3D(dog: DogState, dt: number, ctx: TickDogCtx3D): TickDogEvents3D {
  const ev: TickDogEvents3D = { bark: false, died: false };
  if (!dog.alive) return ev;
  if (dog.barkCd > 0) dog.barkCd -= dt;
  if (dog.hurtCd > 0) dog.hurtCd -= dt;
  if (dog.retarget === undefined) dog.retarget = 0;

  // Nearest live zombie (for bark / flee / bite). O2a: tra index
  // thay vì quét toàn mảng — `nearZ` chỉ được dùng trong 3 ngưỡng
  // (sủa 18m / chạy 10m / cắn ~1,2m) nên query đúng bán kính lớn
  // nhất DOG3D.barkRadius là đủ: zombie gần nhất mà ở ngoài 18m
  // thì cả 3 nhánh đều trượt y như khi nearZ được set từ quét cũ.
  // Query trả `<= radius` nên zombie đúng biên 18m vẫn vào danh
  // sách, và sủa dùng `<= barkRadius` (bao hàm) — giữ y biên cũ.
  // Không lọc lại khoảng cách: ứng viên gần nhất trong query CHÍNH
  // là zombie gần nhất toàn cục khi nó trong 18m; ngoài 18m thì
  // nearZ = null cho cùng kết quả ở cả 3 nhánh. Guard `alive`
  // giữ lại cho entry chết sót trong index (như O1a).
  let nearZ: { x: number; z: number; scale: number } | null = null;
  let nearZd = Infinity;
  if (ctx.zombieIndex) {
    for (const id of ctx.zombieIndex.queryRadius(dog.x, dog.z, DOG3D.barkRadius, nearScratch)) {
      const z = ctx.zombies[id];
      if (!z || z.alive === false) continue;
      const d = Math.hypot(z.x - dog.x, z.z - dog.z);
      if (d < nearZd) {
        nearZd = d;
        nearZ = { x: z.x, z: z.z, scale: z.scale ?? 1 };
      }
    }
  } else {
    for (const z of ctx.zombies) {
      if (z.alive === false) continue;
      const d = Math.hypot(z.x - dog.x, z.z - dog.z);
      if (d < nearZd) {
        nearZd = d;
        nearZ = { x: z.x, z: z.z, scale: z.scale ?? 1 };
      }
    }
  }

  // Bark: tamed dogs only, zombie within 18 m, cooldown elapsed.
  if (dog.tamed && dog.barkCd <= 0 && nearZ && nearZd <= DOG3D.barkRadius) {
    dog.barkCd = DOG3D.barkCooldownSec;
    ev.bark = true;
  }

  // Zombie bite: any live zombie in bite range hits the dog.
  if (nearZ && nearZd < 1.2 * nearZ.scale && dog.hurtCd <= 0) {
    dog.hurtCd = DOG3D.zombieBiteCd;
    dog.hp -= DOG3D.zombieBiteDmg;
    if (dog.hp <= 0) {
      dog.hp = 0;
      dog.alive = false;
      ev.died = true;
      dog.vx = 0;
      dog.vz = 0;
      return ev;
    }
  }

  // Movement.
  if (dog.tamed) {
    // Follow slot next to the player (seed angle — two dogs take
    // different sides instead of stacking on one spot).
    const ang = dog.seed;
    const tx = ctx.px + Math.cos(ang) * DOG3D.followOffset;
    const tz = ctx.pz + Math.sin(ang) * DOG3D.followOffset;
    const dx = tx - dog.x;
    const dz = tz - dog.z;
    const d = Math.hypot(dx, dz);
    dog.state = 'follow';
    // Cứu kẹt: chó đi thẳng + trượt dọc tường (không pathfinding)
    // nên có thể kẹt vĩnh viễn trong hốc nhà chữ U — đường thẳng
    // tới người chơi xuyên tường, cả hai trục đều bị chặn. Xa
    // > 12m mà 5 giây không tiến gần hơn thì dịch chó tới điểm
    // đứng được gần người chơi (thử 8 hướng quanh người chơi, chỗ
    // nào không bị chặn thì đặt ở đó) — chó cưng không bao giờ
    // lạc mất hẳn. (Cũng cứu trường hợp người chơi chạy nhanh hơn
    // chó 5,5 m/s trong 5 giây.)
    if (d > DOG3D.stuckRescueDist) {
      if (dog.lastD === undefined || d > dog.lastD - 0.05) dog.stuckT = (dog.stuckT ?? 0) + dt;
      else dog.stuckT = 0;
      dog.lastD = d;
      if ((dog.stuckT ?? 0) > DOG3D.stuckRescueSec) {
        for (let k = 0; k < 8; k++) {
          const a = dog.seed + (k * Math.PI) / 4;
          const cx = ctx.px + Math.cos(a) * DOG3D.followOffset;
          const cz = ctx.pz + Math.sin(a) * DOG3D.followOffset;
          if (!ctx.isBlocked(cx, cz)) { dog.x = cx; dog.z = cz; break; }
        }
        dog.stuckT = 0;
        dog.lastD = undefined;
        return ev;
      }
    } else {
      dog.stuckT = 0;
      dog.lastD = undefined;
    }
    if (d > 0.6) {
      const sp = DOG3D.followSpeed;
      const stepX = (dx / d) * sp * dt;
      const stepZ = (dz / d) * sp * dt;
      const nx = dog.x + stepX;
      if (!ctx.isBlocked(nx, dog.z)) dog.x = nx;
      const nz = dog.z + stepZ;
      if (!ctx.isBlocked(dog.x, nz)) dog.z = nz;
      dog.vx = (dx / d) * sp;
      dog.vz = (dz / d) * sp;
    } else {
      dog.vx = 0;
      dog.vz = 0;
    }
    dog.tx = tx;
    dog.tz = tz;
    return ev;
  }

  // Wild: flee a close zombie, else wander.
  if (nearZ && nearZd <= DOG3D.fleeRadius) {
    dog.state = 'flee';
    const dx = dog.x - nearZ.x;
    const dz = dog.z - nearZ.z;
    const d = Math.hypot(dx, dz) || 1;
    dog.tx = dog.x + (dx / d) * 4;
    dog.tz = dog.z + (dz / d) * 4;
    dog.retarget = 1;
  } else if (dog.state === 'flee') {
    dog.state = 'wander';
    dog.retarget = 0;
  }
  if (dog.state === 'wander') {
    dog.retarget -= dt;
    const dx = dog.tx - dog.x;
    const dz = dog.tz - dog.z;
    if (Math.hypot(dx, dz) < 0.5 || dog.retarget <= 0) {
      const ang = (dog.seed + dog.retarget * 1.7 + dog.phase) % (Math.PI * 2);
      const r = 4 + ((dog.seed * 13.7) % 1) * 6;
      dog.tx = dog.x + Math.cos(ang) * r;
      dog.tz = dog.z + Math.sin(ang) * r;
      dog.retarget = 3 + ((dog.seed * 7.3) % 1) * 4;
    }
  }
  const speed = dog.state === 'flee' ? DOG3D.fleeSpeed : DOG3D.wanderSpeed;
  const dx = dog.tx - dog.x;
  const dz = dog.tz - dog.z;
  const d = Math.hypot(dx, dz);
  if (d > 0.05) {
    const stepX = (dx / d) * speed * dt;
    const stepZ = (dz / d) * speed * dt;
    const nx = dog.x + stepX;
    if (!ctx.isBlocked(nx, dog.z)) dog.x = nx;
    const nz = dog.z + stepZ;
    if (!ctx.isBlocked(dog.x, nz)) dog.z = nz;
    dog.vx = (dx / d) * speed;
    dog.vz = (dz / d) * speed;
  } else {
    dog.vx = 0;
    dog.vz = 0;
  }
  return ev;
}

// --- store (main3d's plain `dogs` array IS the store) ---------------------
// Dogs live in main3d.ts, not in worldMgr — loadZone's clearAll()
// never touches them, so no per-zone snapshot dance is needed (the
// forageTraps pattern, not the generator pattern). These helpers
// only cover save/load merging, like mergeTrapSave.

/** Wild dogs stored for one zone (tamed dogs travel — their `zone`
 *  is rewritten to the current zone on every loadZone). */
export function dogsForZone(dogs: DogState[], zone: string): DogState[] {
  return dogs.filter((d) => (d.zone ?? zone) === zone);
}

/** Live wild dogs in one zone (spawn top-up counts these). */
export function wildDogCountForZone(dogs: DogState[], zone: string): number {
  let n = 0;
  for (const d of dogs) {
    if (d.alive && !d.tamed && (d.zone ?? zone) === zone) n++;
  }
  return n;
}

/** Merge a save's dog list into the store (same dedup rule as
 *  mergeAnimalSave: same zone, < 0.6 m away keeps the store
 *  entry). Old saves have no `dogs` field at all: they load with
 *  fresh spawns (no crash, no version bump), exactly like traps.
 *  Dead / malformed entries are dropped; a tamed dog's bag is kept
 *  only for items the catalog knows (unknown ids are dropped). */
export function mergeDogSave(
  store: DogState[],
  list: unknown,
  fallbackZone: string,
  knownItem?: (id: string) => boolean,
): DogState[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as Partial<DogState>[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    if (e.alive === false) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((d) => (d.zone ?? fallbackZone) === zone && Math.hypot(d.x - (e.x as number), d.z - (e.z as number)) < 0.6)) continue;
    const id = typeof e.id === 'number' ? e.id : Date.now() + out.length;
    const bag: DogBagStack[] = [];
    if (Array.isArray(e.bag)) {
      for (const st of e.bag as Partial<DogBagStack>[]) {
        if (!st || typeof st.id !== 'string' || typeof st.qty !== 'number' || st.qty <= 0) continue;
        if (knownItem && !knownItem(st.id)) continue;
        bag.push({ id: st.id, qty: Math.floor(st.qty) });
      }
    }
    out.push({
      id,
      name: typeof e.name === 'string' && e.name ? e.name : dogNameForId3D(id),
      x: +(e.x as number).toFixed(1),
      z: +(e.z as number).toFixed(1),
      tamed: e.tamed === true,
      feeds: typeof e.feeds === 'number' && Number.isFinite(e.feeds) ? Math.max(0, Math.min(DOG3D.maxFeeds, Math.floor(e.feeds))) : 0,
      hunger: typeof e.hunger === 'number' && Number.isFinite(e.hunger) ? Math.max(0, Math.min(DOG3D.hungerMax, e.hunger)) : DOG3D.hungerMax,
      hp: typeof e.hp === 'number' && Number.isFinite(e.hp) ? Math.max(1, Math.min(DOG3D.hpMax, e.hp)) : DOG3D.hpMax,
      alive: true, // dead entries were dropped above (e.alive === false)
      zone,
      bag,
      barkCd: 0,
      hurtCd: 0,
      state: e.tamed === true ? 'follow' : 'wander',
      tx: +(e.x as number).toFixed(1),
      tz: +(e.z as number).toFixed(1),
      retarget: 0,
      phase: typeof e.phase === 'number' ? e.phase : 0,
      seed: typeof e.seed === 'number' ? e.seed : Math.random() * 100,
      vx: 0,
      vz: 0,
    });
  }
  return out;
}

// --- Dog [E] entry (S6b) -------------------------------------------------------
// S6b: entry 'dog' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerDogInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryDogInteract() cũ ở main3d.ts.
// Logic giữ nguyên từng nhánh: chó hoang + Thịt tươi → cho ăn +
// roll thuần; chó hoang không thịt → toast gợi ý; chó đã thuần
// → mở modal chó. Mọi thứ main3d sở hữu (chó trong quận, túi
// đồ, modal, XP) đi qua DogInteractHost gắn trên InteractCtx —
// module này vẫn thuần, không import main3d, không chạm DOM/THREE.

/** Những gì logic chó cần từ thế giới game — main3d bind 1 lần ở
 *  boot (dogHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryDogInteract3D mà không cần browser. */
export interface DogInteractHost {
  /** Chó gần (x, z) nhất trong tầm DOG3D.interactReach, cùng quận,
   *  còn sống (nearestDog ở main3d), null nếu không có. */
  nearestDog(x: number, z: number): DogState | null;
  /** Cho chó ăn 1 lần (feedDog3D + bump dogVersion). */
  feed(d: DogState): FeedDogResult3D;
  /** Cân nặng / tên hiển thị của 1 item (bảng ITEMS ở main3d). */
  itemWeight(id: string): number;
  /** Mở modal chó (openDogModal ở main3d). */
  openModal(d: DogState): void;
  removeItem(id: string, qty: number): boolean;
  addXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau mỗi hành động đổi state. */
  persist(): void;
}

/** Hành động [E] của chó — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã cho ăn / báo gợi
 *  ý / mở modal chó; false khi không có chó ở đây. */
export function tryDogInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.dog;
  if (!host) return false;
  const d = host.nearestDog(ctx.px, ctx.pz);
  if (!d) return false;
  if (!d.tamed) {
    if (ctx.countItem('raw_meat') <= 0) {
      host.toast(`🐕 ${d.name} là chó hoang — cần Thịt tươi để thuần hóa! Lần đầu 30%, mỗi lần sau +20% (tối đa 4 lần cho ăn).`);
      return true;
    }
    host.removeItem('raw_meat', 1);
    const r = host.feed(d);
    if (r.tamed) {
      host.addXp(25);
      host.chime();
      host.toast(`🐕 Đã thuần hóa ${d.name}! Nó sẽ đi theo bạn, sủa báo zombie trong ${DOG3D.barkRadius}m (tiếng sủa cũng kéo zombie trong ${DOG3D.barkPullRadius}m tới!) và mang hộ tối đa ${DOG3D.bagCapKg} kg. Nhớ cho ăn Thịt tươi kẻo nó đói bỏ đi!`);
    } else if (r.reset) {
      host.toast(`🐕 ${d.name} ăn no rồi chạy đi chơi — 4 lần cho ăn mà vẫn chưa theo. Cho ăn lại từ đầu nhé!`);
    } else {
      host.toast(`🐕 ${d.name} ăn thịt nhưng chưa theo bạn (${DOG3D.maxFeeds - d.feeds > 0 ? `đã cho ${d.feeds}/${DOG3D.maxFeeds} lần` : ''} — tỉ lệ lần sau ${Math.round(tameChance3D(d.feeds + 1) * 100)}%). Cho ăn tiếp!`);
    }
    host.persist();
    return true;
  }
  host.openModal(d);
  return true;
}

/** Đăng ký entry 'dog' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 15, radius DOG3D.interactReach, group 'companion' —
 *  giữ nguyên thứ tự thật (sau npc 10, trước bunker 20). */
export function registerDogInteracts(): void {
  registerInteract({
    id: 'dog', priority: 15, group: 'companion', radius: DOG3D.interactReach,
    find: (ctx) => {
      const host = ctx.dog;
      if (!host) return null;
      const d = host.nearestDog(ctx.px, ctx.pz);
      if (!d) return null;
      return { id: `dog:${d.id}`, dist: Math.hypot(d.x - ctx.px, d.z - ctx.pz), data: d };
    },
    prompt: (_t, ctx) => {
      const host = ctx.dog;
      if (!host) return null;
      const nearDog = host.nearestDog(ctx.px, ctx.pz);
      if (!nearDog) return null;
      return nearDog.tamed
        ? `🐕 [E] ${nearDog.name} (Máu ${nearDog.hp}/${DOG3D.hpMax} · Đói ${Math.round(nearDog.hunger)} · Túi ${dogBagWeightKg3D(nearDog.bag, host.itemWeight).toFixed(1)}/${DOG3D.bagCapKg} kg)`
        : ctx.countItem('raw_meat') > 0
          ? `🐕 [E] Cho ${nearDog.name} ăn Thịt tươi để thuần hóa (${nearDog.feeds}/${DOG3D.maxFeeds} lần · tỉ lệ ${Math.round(tameChance3D(nearDog.feeds + 1) * 100)}%)`
          : `🐕 Chó hoang ${nearDog.name} — cần Thịt tươi để thuần hóa (30% lần đầu, +20%/lần)`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryDogInteract3D(ctx); },
  });
}

// --- Hourly (S7): chó thuần đói — block 6 của runHourlyTick ------------
// Chó thuần đói −8/giờ; đói 0 thì BỎ ĐI (thành chó hoang lại ngay
// quận hiện tại, mang theo túi đồ — thuần lại nó để lấy đồ về;
// chó hoang không đói). Chó chết không nằm ở đây (chết do zombie
// cắn trong tickDogs, có toast riêng).
export interface DogHourlyHost {
  /** Chó sống trong main3d (getter đọc lúc gọi). */
  dogs(): DogState[];
  /** Chó bỏ đi: bump version + refresh mesh (host làm, callback chỉ toast/save). */
  dogLeft(d: DogState): void;
}

export function registerDogHourly(): void {
  onHour((ctx) => {
    const h = ctx.dog; if (!h) return;
    for (const d of h.dogs()) {
      if (!d.alive || !d.tamed) continue;
      if (tickDogHunger3D(d) === 'left') {
        h.dogLeft(d);
        ctx.toast(`🐕 ${d.name} bỏ đi vì đói! Nó thành chó hoang lại ở quận này (mang theo túi đồ — cho ăn Thịt tươi để thuần lại). Nhớ cho chó ăn mỗi ngày!`);
        ctx.save();
      }
    }
  }, { id: 'dog' });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `dogs` (chó đồng hành, mọi quận) sống ở đây, đăng ký ở
// boot trong main3d.ts (registerDogSave) — thay cho payload inline
// trong saveGame + khối restore trong loadZone. Save cũ thiếu thì
// không chó nào (ensureDogsForZone ở cuối loadZone spawn chó hoang
// mới); chó thuần đi theo người chơi nên zone ghi lại ở đó.
export interface DogSaveHost {
  dogs(): DogState[];
  setDogs(d: DogState[]): void;
  setNextDogId(n: number): void;
  /** Item id có trong catalog không (lọc túi chó khỏi id lạ). */
  knownItem(id: string): boolean;
}
export function registerDogSave(): void {
  registerSaveFragment({
    id: 'dogs', keys: ['dogs'], phase: 'main',
    save: (ctx: SaveCtx) => ({ dogs: ctx.dogs!.dogs() }),
    restore: (data, ctx) => {
      const h = ctx.dogs!;
      if (Array.isArray(data.dogs)) {
        h.setDogs(mergeDogSave(h.dogs(), data.dogs, ctx.saveZone, (id) => h.knownItem(id)));
        h.setNextDogId(h.dogs().reduce((m, d) => Math.max(m, d.id), 0) + 1);
      }
    },
  });
}
