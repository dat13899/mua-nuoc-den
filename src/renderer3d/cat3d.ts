// Mèo hoang thuần hóa 3D (đợt 3 — thú cưng thứ hai, song song với
// chó). Pure TypeScript (no three.js, no DOM) so node checks can
// bundle it directly — same pattern as dog3d.ts. The live meshes +
// per-frame step call live in main3d.ts / worldSim3d.ts (cats MUST
// live in main3d's plain `cats` array, NOT in worldMgr: clearAll()
// on every loadZone would wipe them, exactly like dogs).
//
// Số liệu KHÔNG phải vanilla — ý tưởng mới, tự cân bằng, ghi rõ:
// - 2 mèo hoang/quận; thuần bằng Cá tươi (ưa thích) hoặc Thịt tươi,
//   30% lần cho ăn đầu, +20%/lần sau (50/70/90%), tối đa 4 lần cho
//   ăn — cho ăn đủ 4 lần mà vẫn trượt thì mèo ăn no chạy đi chơi,
//   đếm lại từ đầu (không khóa vĩnh viễn), như chó.
// - Mèo thuần KÊU khi zombie trong 15m: báo động cho người chơi
//   NHƯNG KHÔNG kéo zombie tới (khác chó sủa kéo zombie 30m — đây
//   là lợi thế của mèo: cảnh báo lặng). Kêu 1 lần rồi nghỉ 30 giây.
// - Mèo thuần bắt chuột/chim: mỗi 1–3 giờ game thử 1 lần, 60% bắt
//   được → mang về 1 Thịt tươi cho người chơi (túi đầy thì mèo tự
//   ăn luôn, không rơi đồ xuống đất).
// - Mèo đi theo LỎNG HƠN chó: không dính sát 1 slot cố định mà
//   lượn quanh người chơi trong ~3–6m (góc prowl đổi dần), nhưng
//   vẫn theo qua đổi quận và LEO ĐƯỢC TẦNG TRÊN (khác chó chờ ở
//   chân cầu thang — mèo leo trèo giỏi, theo người lên tầng).
// - HP 20 (2 phát cắn zombie 10 dmg là chết); đói −6/giờ (mèo ăn
//   ít hơn chó −8/giờ); đói 0 thì mèo BỎ ĐI: thành mèo hoang lại
//   (tamed=false, đếm cho ăn về 0, đói hồi 50) ở ngay quận hiện
//   tại — không biến mất hẳn, cho ăn lại được. Cho ăn Cá/Thịt tươi
//   hồi +25 Đói (cả lúc thuần lẫn sau khi đã thuần, qua modal mèo).
// - Tốc độ đi theo 5,0 m/s, lang thang 1,5 m/s, chạy trốn 6,5 m/s
//   (mèo chạy nhanh hơn chó 6,0); mèo hoang bỏ chạy khi zombie lại
//   gần 8m (chó: 10m).
// - Vanilla B42 không có mèo thuần hóa được (chỉ có thú hoang)
//   nên toàn bộ số liệu trên là của riêng game này, không đối
//   chiếu vanilla được — ghi rõ để đợt sau khỏi nhầm là "sai
//   vanilla".

import type { SpatialIndex } from './spatial3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { onHour } from './clock3d';

/** One cat as plain data (the scene's mesh in main3d.ts carries
 *  exactly these fields + THREE bookkeeping). */
export interface CatState {
  id: number;
  name: string;
  x: number;
  z: number;
  /** following the player (true) or a wild stray (false) */
  tamed: boolean;
  /** feeds given in the current taming round (0–4) */
  feeds: number;
  /** 0–100; a tamed cat loses 6/hour and leaves at 0 */
  hunger: number;
  /** 0–20; a zombie bite deals 10 */
  hp: number;
  alive: boolean;
  /** zone slug the cat belongs to (wild cats) / is currently in
   *  (tamed cats travel with the player — updated on loadZone) */
  zone: string;
  /** movement state: follow the player (loose prowl orbit) /
   *  wander / flee a zombie */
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
  /** seconds the tamed cat has made no progress toward the player
   *  while far away (stuck rescue — see tickCat3D) */
  stuckT?: number;
  /** distance to the follow slot on the previous tick (stuck rescue) */
  lastD?: number;
  /** seconds until the cat may meow again */
  meowCd: number;
  /** seconds until a zombie may bite the cat again */
  hurtCd: number;
  /** orbit angle around the player while prowling (radians) —
   *  drifts so the cat does not stick to one slot like a dog */
  prowlAng: number;
  /** absolute game minute of the next catch attempt (0 = not
   *  scheduled yet — tickCat3D schedules lazily on first tamed
   *  tick). Saved, so a catch is not re-rolled on load. */
  catchAtAbsMin: number;
}

export const CAT3D = {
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
  /** a tamed cat meows when a zombie comes this close (metres) */
  meowRadius: 15,
  /** seconds between meows (one quiet warning, then quiet) */
  meowCooldownSec: 30,
  /** cat HP (2 zombie bites of 10 dmg kill it) */
  hpMax: 20,
  /** hunger scale */
  hungerMax: 100,
  /** hunger lost per game hour (tamed cats only) */
  hungerPerHour: 6,
  /** hunger restored by one fish / raw_meat feed */
  hungerFeedRestore: 25,
  /** hunger a cat that walked away keeps (so it can be re-tamed) */
  hungerAfterLeaving: 50,
  /** [E] reach for feeding / opening the cat modal (metres) */
  interactReach: 2.8,
  /** loose follow orbit radius around the player (metres) */
  prowlRadius: 3.2,
  /** follow speed (m/s) */
  followSpeed: 5.0,
  /** wander speed (m/s) */
  wanderSpeed: 1.5,
  /** flee speed (m/s) */
  fleeSpeed: 6.5,
  /** a wild cat flees a zombie this close (metres) */
  fleeRadius: 8,
  /** damage one zombie bite deals to a cat */
  zombieBiteDmg: 10,
  /** seconds between zombie bites on the same cat */
  zombieBiteCd: 1.1,
  /** wild cats spawn at least this far from the player (metres) */
  spawnMinPlayerDist: 30,
  /** a tamed cat farther than this from the player counts as
   *  possibly stuck (rescue check below) */
  stuckRescueDist: 12,
  /** seconds with no progress toward the player before the
   *  stuck rescue teleports the cat to a walkable spot nearby */
  stuckRescueSec: 5,
  /** catch attempt: earliest next attempt after the last one
   *  (game minutes) — 1–3 game hours between attempts */
  catchMinGapMin: 60,
  catchMaxGapMin: 180,
  /** chance one catch attempt succeeds */
  catchChance: 0.6,
  /** what a successful catch brings home */
  catchItemId: 'raw_meat',
} as const;

/** Stray names — a cat keeps its name for life (tamed or wild). */
export const CAT_NAMES_3D = ['Mít', 'Mun', 'Tôm', 'Gạo', 'Bơ', 'Sữa', 'Milo', 'Cam'] as const;

/** Name for a cat id (stable across loads — derived from the id). */
export function catNameForId3D(id: number): string {
  return CAT_NAMES_3D[((id % CAT_NAMES_3D.length) + CAT_NAMES_3D.length) % CAT_NAMES_3D.length];
}

/** Tame chance for the feed that just happened: `feeds` is the
 *  count AFTER this feed (1 → 30%, 2 → 50%, 3 → 70%, 4 → 90%). */
export function tameChance3D(feeds: number): number {
  if (feeds < 1) return CAT3D.tameBase;
  return Math.min(CAT3D.tameChanceCap, CAT3D.tameBase + CAT3D.tameBonusPerFeed * (feeds - 1));
}

/** Fresh cat (spawn). Wild cats start with full hunger; a tamed
 *  cat's hunger is the hourly tick's business, not spawn's. */
export function newCat3D(id: number, x: number, z: number, zone: string, rng: () => number): CatState {
  return {
    id, name: catNameForId3D(id), x, z,
    tamed: false, feeds: 0, hunger: CAT3D.hungerMax, hp: CAT3D.hpMax, alive: true,
    zone,
    state: 'wander', tx: x, tz: z, retarget: 2 + rng() * 4,
    phase: rng() * 6.28, seed: rng() * 100, vx: 0, vz: 0,
    meowCd: 0, hurtCd: 0, prowlAng: rng() * Math.PI * 2, catchAtAbsMin: 0,
  };
}

// --- feeding / taming -----------------------------------------------------

export interface FeedCatResult3D {
  /** true when this feed tamed the cat */
  tamed: boolean;
  /** the chance this feed rolled against (30/50/70/90%) */
  chance: number;
  /** true when the round is spent (4 failed feeds): the counter
   *  reset to 0 and the player must start a new round */
  reset: boolean;
}

/** Feed one fish / raw_meat to a wild cat: feeds++, hunger +25,
 *  roll against tameChance3D(feeds). A tamed cat is fed through
 *  the modal instead (feedTamedCat3D) — this function refuses a
 *  cat that is already tamed. Mutates `cat` in place. */
export function feedCat3D(cat: CatState, roll: number): FeedCatResult3D {
  if (cat.tamed) return { tamed: true, chance: 1, reset: false };
  cat.feeds = Math.min(CAT3D.maxFeeds, cat.feeds + 1);
  cat.hunger = Math.min(CAT3D.hungerMax, cat.hunger + CAT3D.hungerFeedRestore);
  const chance = tameChance3D(cat.feeds);
  if (roll < chance) {
    cat.tamed = true;
    cat.feeds = 0;
    cat.state = 'follow';
    return { tamed: true, chance, reset: false };
  }
  if (cat.feeds >= CAT3D.maxFeeds) {
    cat.feeds = 0;
    return { tamed: false, chance, reset: true };
  }
  return { tamed: false, chance, reset: false };
}

/** Feed one fish / raw_meat to an ALREADY tamed cat (modal
 *  button): hunger +25, no tame roll. Returns false when the cat
 *  is not tamed (wild cats go through feedCat3D). */
export function feedTamedCat3D(cat: CatState): boolean {
  if (!cat.tamed) return false;
  cat.hunger = Math.min(CAT3D.hungerMax, cat.hunger + CAT3D.hungerFeedRestore);
  return true;
}

/** Release a tamed cat back to the wild (modal button): it stays
 *  in the current zone as a stray. Returns false when not tamed. */
export function releaseCat3D(cat: CatState): boolean {
  if (!cat.tamed) return false;
  cat.tamed = false;
  cat.feeds = 0;
  cat.hunger = CAT3D.hungerAfterLeaving;
  cat.state = 'wander';
  cat.catchAtAbsMin = 0;
  return true;
}

// --- hourly hunger ----------------------------------------------------------

/** One game-hour hunger tick for a tamed cat: −6 hunger. At 0 the
 *  cat WALKS AWAY — back to a wild stray in the current zone
 *  (tamed=false, feeds=0, hunger=50). Returns 'left' exactly on
 *  the walk-away, else null. Wild cats never starve (they hunt). */
export function tickCatHunger3D(cat: CatState): 'left' | null {
  if (!cat.tamed || !cat.alive) return null;
  cat.hunger = Math.max(0, cat.hunger - CAT3D.hungerPerHour);
  if (cat.hunger <= 0) {
    cat.tamed = false;
    cat.feeds = 0;
    cat.hunger = CAT3D.hungerAfterLeaving;
    cat.state = 'wander';
    cat.catchAtAbsMin = 0;
    return 'left';
  }
  return null;
}

// --- the step ---------------------------------------------------------------

// Scratch tái dùng cho queryRadius trong tickCat3D — queryRadius tự
// reset `out.length = 0`, dùng chung 1 mảng cho mọi mèo trong frame
// để không alloc mỗi lần gọi (JS đơn luồng, dùng xong ngay trong call).
const nearScratch: number[] = [];

export interface TickCatCtx3D {
  px: number;
  pz: number;
  zombies: { x: number; z: number; alive?: boolean; scale?: number }[];
  /** O2a: zombie index (S3, id = slot trong `zombies[]`) — có thì
   *  tìm zombie gần nhất qua ô thay vì quét toàn mảng; không có thì
   *  quét cũ (fallback, như emitNoise / O1a). */
  zombieIndex?: SpatialIndex | null;
  isBlocked: (x: number, z: number) => boolean;
  /** Phút game tuyệt đối (nowAbsMin ở main3d) — lịch bắt chuột. */
  nowAbsMin: number;
  /** Nguồn ngẫu nhiên (Math.random trong game, seed trong check). */
  rand: () => number;
  /** Giao món mèo bắt được cho người chơi: 'player' = vào túi
   *  người, 'full' = túi đầy, mèo tự ăn luôn. */
  deliverCatch(cat: CatState): 'player' | 'full';
  toast(msg: string): void;
}

export interface TickCatEvents3D {
  /** the cat meowed (caller plays the meow — NO zombie pull) */
  meow: boolean;
  /** the cat died (caller shows the death feedback + removes it) */
  died: boolean;
  /** the cat caught something this tick (caller saves right away) */
  caught: boolean;
}

/**
 * One cat step (pure apart from mutating `cat` in place, like the
 * dog step). Tamed cats prowl around the player (loose orbit at
 * CAT3D.prowlRadius, angle drifts — they do NOT stick to one slot
 * like dogs); wild cats wander and flee zombies within 8 m. A
 * tamed cat meows once per 30 s when a zombie is within 15 m —
 * a quiet warning, it does NOT pull zombies. A zombie within bite
 * range deals 10 dmg per 1.1 s — at 0 HP the cat dies. Every 1–3
 * game hours a tamed cat tries to catch a mouse/bird: 60% it
 * brings home 1 raw_meat.
 *
 * Movement is axis-separated so a cat slides along walls instead
 * of teleporting through them (same as dogs / animals). Cats
 * CLIMB: unlike dogs they follow the player upstairs (the caller
 * passes the player's real position as px/pz — no stairwell wait).
 */
export function tickCat3D(cat: CatState, dt: number, ctx: TickCatCtx3D): TickCatEvents3D {
  const ev: TickCatEvents3D = { meow: false, died: false, caught: false };
  if (!cat.alive) return ev;
  if (cat.meowCd > 0) cat.meowCd -= dt;
  if (cat.hurtCd > 0) cat.hurtCd -= dt;
  if (cat.retarget === undefined) cat.retarget = 0;

  // Nearest live zombie (for meow / flee / bite). Same index-first
  // lookup as dogs: query CAT3D.meowRadius (the largest radius
  // nearZ is ever used for) and use the same nearest result in all
  // three branches.
  let nearZ: { x: number; z: number; scale: number } | null = null;
  let nearZd = Infinity;
  if (ctx.zombieIndex) {
    for (const id of ctx.zombieIndex.queryRadius(cat.x, cat.z, CAT3D.meowRadius, nearScratch)) {
      const z = ctx.zombies[id];
      if (!z || z.alive === false) continue;
      const d = Math.hypot(z.x - cat.x, z.z - cat.z);
      if (d < nearZd) {
        nearZd = d;
        nearZ = { x: z.x, z: z.z, scale: z.scale ?? 1 };
      }
    }
  } else {
    for (const z of ctx.zombies) {
      if (z.alive === false) continue;
      const d = Math.hypot(z.x - cat.x, z.z - cat.z);
      if (d < nearZd) {
        nearZd = d;
        nearZ = { x: z.x, z: z.z, scale: z.scale ?? 1 };
      }
    }
  }

  // Meow: tamed cats only, zombie within 15 m, cooldown elapsed.
  // KHÔNG kéo zombie tới — mèo kêu là cảnh báo lặng, khác chó sủa.
  if (cat.tamed && cat.meowCd <= 0 && nearZ && nearZd <= CAT3D.meowRadius) {
    cat.meowCd = CAT3D.meowCooldownSec;
    ev.meow = true;
  }

  // Zombie bite: any live zombie in bite range hits the cat.
  if (nearZ && nearZd < 1.2 * nearZ.scale && cat.hurtCd <= 0) {
    cat.hurtCd = CAT3D.zombieBiteCd;
    cat.hp -= CAT3D.zombieBiteDmg;
    if (cat.hp <= 0) {
      cat.hp = 0;
      cat.alive = false;
      ev.died = true;
      cat.vx = 0;
      cat.vz = 0;
      return ev;
    }
  }

  // Catch: tamed cats only. First tamed tick schedules the next
  // attempt 1–3 game hours out; on the attempt, 60% brings home
  // 1 raw_meat (host delivers — full bag means the cat eats it).
  if (cat.tamed) {
    if (cat.catchAtAbsMin <= 0) {
      cat.catchAtAbsMin = ctx.nowAbsMin + CAT3D.catchMinGapMin
        + Math.floor(ctx.rand() * (CAT3D.catchMaxGapMin - CAT3D.catchMinGapMin));
    } else if (ctx.nowAbsMin >= cat.catchAtAbsMin) {
      cat.catchAtAbsMin = ctx.nowAbsMin + CAT3D.catchMinGapMin
        + Math.floor(ctx.rand() * (CAT3D.catchMaxGapMin - CAT3D.catchMinGapMin));
      if (ctx.rand() < CAT3D.catchChance) {
        const res = ctx.deliverCatch(cat);
        ev.caught = true;
        if (res === 'player') ctx.toast(`🐱 ${cat.name} bắt được chuột, mang về 1 Thịt tươi cho bạn!`);
        else ctx.toast(`🐱 ${cat.name} bắt được chuột nhưng túi bạn đầy nên nó tự ăn luôn.`);
      }
    }
  }

  // Movement.
  if (cat.tamed) {
    // Prowl slot: orbit around the player at prowlRadius, angle
    // drifts when the cat arrives (loose follow, not a fixed slot).
    const tx = ctx.px + Math.cos(cat.prowlAng) * CAT3D.prowlRadius;
    const tz = ctx.pz + Math.sin(cat.prowlAng) * CAT3D.prowlRadius;
    const dx = tx - cat.x;
    const dz = tz - cat.z;
    const d = Math.hypot(dx, dz);
    cat.state = 'follow';
    // Cứu kẹt: như chó (đường thẳng xuyên tường, 12m + 5 giây
    // không tiến gần hơn thì dịch tới điểm đứng được gần người).
    if (d > CAT3D.stuckRescueDist) {
      if (cat.lastD === undefined || d > cat.lastD - 0.05) cat.stuckT = (cat.stuckT ?? 0) + dt;
      else cat.stuckT = 0;
      cat.lastD = d;
      if ((cat.stuckT ?? 0) > CAT3D.stuckRescueSec) {
        for (let k = 0; k < 8; k++) {
          const a = cat.prowlAng + (k * Math.PI) / 4;
          const cx = ctx.px + Math.cos(a) * CAT3D.prowlRadius;
          const cz = ctx.pz + Math.sin(a) * CAT3D.prowlRadius;
          if (!ctx.isBlocked(cx, cz)) { cat.x = cx; cat.z = cz; break; }
        }
        cat.stuckT = 0;
        cat.lastD = undefined;
        return ev;
      }
    } else {
      cat.stuckT = 0;
      cat.lastD = undefined;
    }
    if (d > 0.6) {
      const sp = CAT3D.followSpeed;
      const stepX = (dx / d) * sp * dt;
      const stepZ = (dz / d) * sp * dt;
      const nx = cat.x + stepX;
      if (!ctx.isBlocked(nx, cat.z)) cat.x = nx;
      const nz = cat.z + stepZ;
      if (!ctx.isBlocked(cat.x, nz)) cat.z = nz;
      cat.vx = (dx / d) * sp;
      cat.vz = (dz / d) * sp;
    } else {
      cat.vx = 0;
      cat.vz = 0;
      // Tới slot rồi thì đổi góc lượn (mèo không đứng yên 1 chỗ).
      cat.prowlAng += (ctx.rand() - 0.5) * 2.4;
    }
    cat.tx = tx;
    cat.tz = tz;
    return ev;
  }

  // Wild: flee a close zombie, else wander.
  if (nearZ && nearZd <= CAT3D.fleeRadius) {
    cat.state = 'flee';
    const dx = cat.x - nearZ.x;
    const dz = cat.z - nearZ.z;
    const dd = Math.hypot(dx, dz) || 1;
    cat.tx = cat.x + (dx / dd) * 4;
    cat.tz = cat.z + (dz / dd) * 4;
    cat.retarget = 1;
  } else if (cat.state === 'flee') {
    cat.state = 'wander';
    cat.retarget = 0;
  }
  if (cat.state === 'wander') {
    cat.retarget -= dt;
    const dx = cat.tx - cat.x;
    const dz = cat.tz - cat.z;
    if (Math.hypot(dx, dz) < 0.5 || cat.retarget <= 0) {
      const ang = (cat.seed + cat.retarget * 1.7 + cat.phase) % (Math.PI * 2);
      const r = 3 + ((cat.seed * 13.7) % 1) * 5;
      cat.tx = cat.x + Math.cos(ang) * r;
      cat.tz = cat.z + Math.sin(ang) * r;
      cat.retarget = 3 + ((cat.seed * 7.3) % 1) * 4;
    }
  }
  const speed = cat.state === 'flee' ? CAT3D.fleeSpeed : CAT3D.wanderSpeed;
  const dx = cat.tx - cat.x;
  const dz = cat.tz - cat.z;
  const d = Math.hypot(dx, dz);
  if (d > 0.05) {
    const stepX = (dx / d) * speed * dt;
    const stepZ = (dz / d) * speed * dt;
    const nx = cat.x + stepX;
    if (!ctx.isBlocked(nx, cat.z)) cat.x = nx;
    const nz = cat.z + stepZ;
    if (!ctx.isBlocked(cat.x, nz)) cat.z = nz;
    cat.vx = (dx / d) * speed;
    cat.vz = (dz / d) * speed;
  } else {
    cat.vx = 0;
    cat.vz = 0;
  }
  return ev;
}

// --- store (main3d's plain `cats` array IS the store) ---------------------
// Cats live in main3d.ts, not in worldMgr — loadZone's clearAll()
// never touches them, so no per-zone snapshot dance is needed (the
// forageTraps pattern, not the generator pattern). These helpers
// only cover save/load merging, like mergeDogSave.

/** Wild cats stored for one zone (tamed cats travel — their `zone`
 *  is rewritten to the current zone on every loadZone). */
export function catsForZone(cats: CatState[], zone: string): CatState[] {
  return cats.filter((c) => (c.zone ?? zone) === zone);
}

/** Live wild cats in one zone (spawn top-up counts these). */
export function wildCatCountForZone(cats: CatState[], zone: string): number {
  let n = 0;
  for (const c of cats) {
    if (c.alive && !c.tamed && (c.zone ?? zone) === zone) n++;
  }
  return n;
}

/** Merge a save's cat list into the store (same dedup rule as
 *  mergeDogSave: same zone, < 0.6 m away keeps the store
 *  entry). Old saves have no `cats` field at all: they load with
 *  fresh spawns (no crash, no version bump), exactly like dogs.
 *  Dead / malformed entries are dropped. */
export function mergeCatSave(
  store: CatState[],
  list: unknown,
  fallbackZone: string,
): CatState[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as Partial<CatState>[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    if (e.alive === false) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((c) => (c.zone ?? fallbackZone) === zone && Math.hypot(c.x - (e.x as number), c.z - (e.z as number)) < 0.6)) continue;
    const id = typeof e.id === 'number' ? e.id : Date.now() + out.length;
    out.push({
      id,
      name: typeof e.name === 'string' && e.name ? e.name : catNameForId3D(id),
      x: +(e.x as number).toFixed(1),
      z: +(e.z as number).toFixed(1),
      tamed: e.tamed === true,
      feeds: typeof e.feeds === 'number' && Number.isFinite(e.feeds) ? Math.max(0, Math.min(CAT3D.maxFeeds, Math.floor(e.feeds))) : 0,
      hunger: typeof e.hunger === 'number' && Number.isFinite(e.hunger) ? Math.max(0, Math.min(CAT3D.hungerMax, e.hunger)) : CAT3D.hungerMax,
      hp: typeof e.hp === 'number' && Number.isFinite(e.hp) ? Math.max(1, Math.min(CAT3D.hpMax, e.hp)) : CAT3D.hpMax,
      alive: true, // dead entries were dropped above (e.alive === false)
      zone,
      state: e.tamed === true ? 'follow' : 'wander',
      tx: +(e.x as number).toFixed(1),
      tz: +(e.z as number).toFixed(1),
      retarget: 0,
      phase: typeof e.phase === 'number' ? e.phase : 0,
      seed: typeof e.seed === 'number' ? e.seed : Math.random() * 100,
      vx: 0,
      vz: 0,
      meowCd: 0,
      hurtCd: 0,
      prowlAng: typeof e.prowlAng === 'number' && Number.isFinite(e.prowlAng) ? e.prowlAng : Math.random() * Math.PI * 2,
      catchAtAbsMin: typeof e.catchAtAbsMin === 'number' && Number.isFinite(e.catchAtAbsMin) && e.catchAtAbsMin > 0
        ? Math.floor(e.catchAtAbsMin) : 0,
    });
  }
  return out;
}

// --- Cat [E] entry (S6b pattern) -------------------------------------------
// Entry 'cat' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerCatInteracts) — theo mẫu entry 'dog' của dog3d.ts.
// Mèo hoang + Cá tươi (ưa thích) / Thịt tươi → cho ăn + roll
// thuần; mèo hoang không có đồ ăn → toast gợi ý; mèo đã thuần
// → mở modal mèo. Mọi thứ main3d sở hữu (mèo trong quận, modal,
// XP) đi qua CatInteractHost gắn trên InteractCtx — module này
// vẫn thuần, không import main3d, không chạm DOM/THREE.

/** Những gì logic mèo cần từ thế giới game — main3d bind 1 lần ở
 *  boot (catHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryCatInteract3D mà không cần browser. */
export interface CatInteractHost {
  /** Mèo gần (x, z) nhất trong tầm CAT3D.interactReach, cùng quận,
   *  còn sống (nearestCat ở main3d), null nếu không có. */
  nearestCat(x: number, z: number): CatState | null;
  /** Cho mèo ăn 1 lần (feedCat3D + bump catVersion). Trả kết quả
   *  roll thuần; `foodId` là món đã trừ khỏi túi ('fish' /
   *  'raw_meat'). */
  feed(c: CatState, foodId: 'fish' | 'raw_meat'): FeedCatResult3D;
  /** Mở modal mèo (openCatModal ở main3d). */
  openModal(c: CatState): void;
  removeItem(id: string, qty: number): boolean;
  addXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau mỗi hành động đổi state. */
  persist(): void;
}

/** Món mèo ăn lần này: Cá tươi nếu có, không thì Thịt tươi; null
 *  khi cả hai đều hết (host đã đếm qua countItem). */
export function catFeedFood(countItem: (id: string) => number): 'fish' | 'raw_meat' | null {
  if (countItem('fish') > 0) return 'fish';
  if (countItem('raw_meat') > 0) return 'raw_meat';
  return null;
}

/** Hành động [E] của mèo — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã cho ăn / báo gợi
 *  ý / mở modal mèo; false khi không có mèo ở đây. */
export function tryCatInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.cat;
  if (!host) return false;
  const c = host.nearestCat(ctx.px, ctx.pz);
  if (!c) return false;
  if (!c.tamed) {
    const food = catFeedFood(ctx.countItem);
    if (!food) {
      host.toast(`🐱 ${c.name} là mèo hoang — cần Cá tươi (hoặc Thịt tươi) để thuần hóa! Lần đầu 30%, mỗi lần sau +20% (tối đa 4 lần cho ăn).`);
      return true;
    }
    host.removeItem(food, 1);
    const r = host.feed(c, food);
    const foodName = food === 'fish' ? 'Cá tươi' : 'Thịt tươi';
    if (r.tamed) {
      host.addXp(25);
      host.chime();
      host.toast(`🐱 Đã thuần hóa ${c.name}! Nó sẽ lượn quanh bạn, kêu meo meo báo zombie trong ${CAT3D.meowRadius}m (kêu KHÔNG kéo zombie tới, khác chó sủa!) và thỉnh thoảng bắt chuột mang về. Mèo leo được tầng trên. Nhớ cho ăn Cá/Thịt tươi kẻo nó đói bỏ đi!`);
    } else if (r.reset) {
      host.toast(`🐱 ${c.name} ăn no rồi chạy đi chơi — 4 lần cho ăn mà vẫn chưa theo. Cho ăn lại từ đầu nhé!`);
    } else {
      host.toast(`🐱 ${c.name} ăn ${foodName} nhưng chưa theo bạn (đã cho ${c.feeds}/${CAT3D.maxFeeds} lần — tỉ lệ lần sau ${Math.round(tameChance3D(c.feeds + 1) * 100)}%). Cho ăn tiếp!`);
    }
    host.persist();
    return true;
  }
  host.openModal(c);
  return true;
}

/** Đăng ký entry 'cat' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts). Priority 16, radius CAT3D.interactReach, group
 *  'companion' — NGAY SAU chó (dog 15), trước bunker 20. */
export function registerCatInteracts(): void {
  registerInteract({
    id: 'cat', priority: 16, group: 'companion', radius: CAT3D.interactReach,
    find: (ctx) => {
      const host = ctx.cat;
      if (!host) return null;
      const c = host.nearestCat(ctx.px, ctx.pz);
      if (!c) return null;
      return { id: `cat:${c.id}`, dist: Math.hypot(c.x - ctx.px, c.z - ctx.pz), data: c };
    },
    prompt: (_t, ctx) => {
      const host = ctx.cat;
      if (!host) return null;
      const nearCat = host.nearestCat(ctx.px, ctx.pz);
      if (!nearCat) return null;
      return nearCat.tamed
        ? `🐱 [E] ${nearCat.name} (Máu ${nearCat.hp}/${CAT3D.hpMax} · Đói ${Math.round(nearCat.hunger)} · Kêu báo zombie ${CAT3D.meowRadius}m, không kéo zombie)`
        : catFeedFood(ctx.countItem)
          ? `🐱 [E] Cho ${nearCat.name} ăn ${catFeedFood(ctx.countItem) === 'fish' ? 'Cá tươi' : 'Thịt tươi'} để thuần hóa (${nearCat.feeds}/${CAT3D.maxFeeds} lần · tỉ lệ ${Math.round(tameChance3D(nearCat.feeds + 1) * 100)}%)`
          : `🐱 Mèo hoang ${nearCat.name} — cần Cá tươi (hoặc Thịt tươi) để thuần hóa (30% lần đầu, +20%/lần)`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryCatInteract3D(ctx); },
  });
}

// --- Hourly (S7): mèo thuần đói — block sau 'dog' --------------------------
// Mèo thuần đói −6/giờ; đói 0 thì BỎ ĐI (thành mèo hoang lại ngay
// quận hiện tại; mèo hoang không đói). Mèo chết không nằm ở đây
// (chết do zombie cắn trong tickCats, có toast riêng).
export interface CatHourlyHost {
  /** Mèo sống trong main3d (getter đọc lúc gọi). */
  cats(): CatState[];
  /** Mèo bỏ đi: bump version + refresh mesh (host làm, callback chỉ toast/save). */
  catLeft(c: CatState): void;
}

export function registerCatHourly(): void {
  onHour((ctx) => {
    const h = ctx.cat; if (!h) return;
    for (const c of h.cats()) {
      if (!c.alive || !c.tamed) continue;
      if (tickCatHunger3D(c) === 'left') {
        h.catLeft(c);
        ctx.toast(`🐱 ${c.name} bỏ đi vì đói! Nó thành mèo hoang lại ở quận này (cho ăn Cá tươi / Thịt tươi để thuần lại). Nhớ cho mèo ăn mỗi ngày!`);
        ctx.save();
      }
    }
  }, { id: 'cat' });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `cats` (mèo đồng hành, mọi quận) sống ở đây, đăng ký ở
// boot trong main3d.ts (registerCatSave) — thay cho payload inline
// trong saveGame + khối restore trong loadZone. Save cũ thiếu thì
// không mèo nào (ensureCatsForZone ở cuối loadZone spawn mèo hoang
// mới); mèo thuần đi theo người chơi nên zone ghi lại ở đó.
export interface CatSaveHost {
  cats(): CatState[];
  setCats(c: CatState[]): void;
  setNextCatId(n: number): void;
}
export function registerCatSave(): void {
  registerSaveFragment({
    id: 'cats', keys: ['cats'], phase: 'main',
    save: (ctx: SaveCtx) => ({ cats: ctx.cats!.cats() }),
    restore: (data, ctx) => {
      const h = ctx.cats!;
      if (Array.isArray(data.cats)) {
        h.setCats(mergeCatSave(h.cats(), data.cats, ctx.saveZone));
        h.setNextCatId(h.cats().reduce((m, c) => Math.max(m, c.id), 0) + 1);
      }
    },
  });
}
