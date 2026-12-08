// Sét đánh bén lửa 3D (đợt 4 — vòng lặp tính năng) — pure module,
// không THREE/DOM, để node-check được như fire3d.ts / cold3d.ts.
//
// Nối tiếp lửa lan đợt 3 (fire3d.ts — header của nó ghi "sét đánh
// bén lửa chưa làm"): sét trong ngày siêu bão giờ không chỉ chớp
// sáng + dọa zombie bỏ chạy nữa, mà còn để lại hậu quả thật.
//
// Theo LOGIC THẬT của Project Zomboid (B41/B42): sét đánh có thể
// bén lửa vào nhà/cây (nguyên nhân cháy nhà trong vanilla), sét
// đánh trúng người ngoài trời thì sát thương nặng (có thể chết),
// zombie trúng sét thì chết. 3D thu gọn theo trừu tượng đã có:
// nhà là 1 polygon (bIdx), cây là điểm (CityTreeSpot x/z) — lửa
// cây là danh sách riêng, nhẹ hơn lửa nhà.
//
// Cơ chế (số liệu cân bằng riêng cho 3D, ghi rõ từng số):
// - Sét đánh: block 'lightning' (weather3d) vẫn 35%/giờ ngày bão;
//   8% số cú sét là sét đánh GẦN (6–15m quanh người chơi thay vì
//   40–90m — xác định theo hash (ngày, giờ) như lịch sét cũ, cùng
//   giờ cùng lịch). Sét gần mới đe dọa được người chơi.
// - Người chơi: đứng ngoài trời trong 10m quanh điểm sét thì bị
//   giật −30 máu (nặng, có thể chết nếu đã yếu — như vanilla);
//   ở trong nhà (currentBuilding >= 0) thì mái che, không sao.
// - Zombie: trong 10m quanh điểm sét thì chết ngay (combat.damage
//   999 — để lại xác lục được + trừ meta như mọi cái chết khác);
//   trong 25m vẫn hoảng loạn bỏ chạy như cũ (block lightning).
// - Nhà: điểm sét trong 6m tường nhà → 50% bén lửa (×0,25 khi
//   mưa — dùng chung FIRE3D.rainIgniteMult; ngày bão luôn mưa nên
//   hiệu dụng ~12,5%/cú sét gần nhà). Bén thì vào đúng danh sách
//   `houseFires` của fire3d (độ cháy khởi đầu 30, lan/cháy rụi/
//   dập theo luật lửa cũ — không bịa luật mới).
// - Cây: điểm sét trong 8m cây → 50% bén (×0,25 khi mưa). Cây
//   cháy là danh sách riêng `treeFires`: cháy 3 giờ game rồi tắt
//   (thành tro, không lưu lại); mỗi giờ 12% lan sang cây trong
//   8m (×0,25 khi mưa — bão cả ngày mưa nên lan rất chậm, không
//   cháy cả rừng trong 1 đêm); cây cháy kéo zombie trong 15m.
// - Biết nguy hiểm: chớp sáng đã có; sét đánh gần (≤15m) thì toast
//   cảnh báo; sét bén nhà/cây trong 150m quanh người chơi thì toast
//   báo vị trí (xa hơn thì im — người chơi không biết được, như
//   vanilla); HUD dòng môi trường báo số cây đang cháy.
//
// Tick: cây cháy tick theo giờ ở block riêng 'treefire' trong clock
// registry (sau 'fire', trước 'zombiepop'; block 'carparts' đứng
// sau zombiepop). Sét bén nhà/cây xảy ra ngay trong block 'lightning' (đầu giờ) qua
// hook onLightningStrike trên SkyHourlyHost; nhà vừa bén được block
// 'fire' tick luôn trong cùng giờ đó.
// Save: field optional `treeFires` qua save registry S8, không bump
// v5; save cũ thiếu field thì không có cây cháy. Nhà cháy dùng lại
// field `houseFires` cũ, không thêm field.

import { onHour, type HourlyCtx } from './clock3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { FIRE3D, tryIgniteHouse, type HouseFire3D } from './fire3d';

export const LIGHTNINGFIRE3D = {
  /** Người chơi trong khoảng này quanh điểm sét thì bị giật. */
  playerShockRadius: 10,
  /** Máu mất khi bị sét đánh trúng (nặng — có thể chết nếu đã yếu). */
  playerShockDamage: 30,
  /** Zombie trong khoảng này quanh điểm sét thì chết ngay. */
  zombieKillRadius: 10,
  /** Sát thương sét lên zombie (999 = chết chắc, qua combat.damage). */
  zombieKillDamage: 999,
  /** Điểm sét trong khoảng này tới tường nhà thì có thể bén lửa. */
  houseIgniteDist: 6,
  /** Xác suất bén nhà khi sét đánh sát tường (× rainIgniteMult khi mưa). */
  houseIgniteChance: 0.5,
  /** Độ cháy khởi đầu của nhà bị sét đánh (100 — lửa lớn): sét là
   *  nguồn nhiệt cực mạnh; bão dập −30 độ cháy/giờ nên bén ở 30
   *  (mức lửa trại) sẽ tắt ngay trong cùng giờ. Ở 100, nhà cháy
   *  lớn vài giờ rồi rụi dần theo luật bão cũ. */
  houseIgniteIntensity: 100,
  /** Điểm sét trong khoảng này tới cây thì có thể bén lửa. */
  treeIgniteDist: 8,
  /** Xác suất bén cây khi sét đánh sát cây (× rainIgniteMult khi mưa). */
  treeIgniteChance: 0.5,
  /** Cây cháy trong bấy nhiêu giờ game rồi tắt hẳn. */
  treeBurnHours: 3,
  /** Cây cháy lan sang cây trong khoảng này. */
  treeSpreadDist: 8,
  /** Xác suất lan /giờ /cây gần (× rainIgniteMult khi mưa). */
  treeSpreadChancePerHour: 0.12,
  /** Cây cháy kéo zombie trong bán kính này (mỗi giờ). */
  treeNoiseRadius: 15,
  /** Sét bén nhà/cây trong khoảng này quanh người chơi thì toast báo. */
  nearToastDist: 150,
} as const;

/** Một cây đang cháy (quận + tọa độ là khóa; cháy hết giờ thì gỡ
 *  khỏi danh sách, không lưu lại như nhà cháy rụi). */
export interface TreeFire3D {
  zone: string;
  x: number;
  z: number;
  /** Số giờ game còn cháy (hết thì tắt). */
  hoursLeft: number;
  startedDay: number;
  startedAbsMin: number;
}

export function newTreeFire3D(
  zone: string, x: number, z: number, day: number, nowAbsMin: number,
  hoursLeft: number = LIGHTNINGFIRE3D.treeBurnHours,
): TreeFire3D {
  return {
    zone, x, z,
    hoursLeft: Math.max(1, Math.floor(hoursLeft)),
    startedDay: day,
    startedAbsMin: nowAbsMin,
  };
}

/** Cây đang cháy tại đúng điểm (x, z) — so theo khoảng cách < 1m
 *  vì tọa độ cây là số thực từ CityTreeSpot. */
export function findTreeFire(fires: readonly TreeFire3D[], zone: string, x: number, z: number): TreeFire3D | undefined {
  return fires.find((f) => f.zone === zone && Math.hypot(f.x - x, f.z - z) < 1);
}

export function isTreeBurning(fires: readonly TreeFire3D[], zone: string, x: number, z: number): boolean {
  return !!findTreeFire(fires, zone, x, z);
}

/** Bén lửa cho cây chưa cháy (đã cháy thì không bén lại). Trả về
 *  cây vừa bén, hoặc null khi đã có. */
export function tryIgniteTree(
  fires: TreeFire3D[], zone: string, x: number, z: number, day: number, nowAbsMin: number,
): TreeFire3D | null {
  if (findTreeFire(fires, zone, x, z)) return null;
  const f = newTreeFire3D(zone, x, z, day, nowAbsMin);
  fires.push(f);
  return f;
}

/** Cây gần điểm (x, z) nhất + khoảng cách (cây trong quận hiện tại). */
export function nearestTree(
  trees: readonly { x: number; z: number }[], x: number, z: number,
): { x: number; z: number; dist: number } | null {
  let best: { x: number; z: number; dist: number } | null = null;
  for (const t of trees) {
    const d = Math.hypot(t.x - x, t.z - z);
    if (!best || d < best.dist) best = { x: t.x, z: t.z, dist: d };
  }
  return best;
}

// --- Toast texts (wording pin ở check) --------------------------------------

export function lightningHouseToast(): string {
  return '⚡ Sét đánh trúng nhà gần đây — nhà đã bén lửa! Dập ngay bằng nước hoặc nó sẽ lan sang nhà bên!';
}

export function lightningTreeToast(): string {
  return '⚡ Sét đánh trúng cây gần đây — cây đang cháy! Cây cháy có thể lan sang cây bên cạnh.';
}

export function lightningShockToast(): string {
  return '⚡ BẠN BỊ SÉT ĐÁNH TRÚNG! −30 máu — tránh đứng ngoài trời trống trong bão, vào nhà ngay!';
}

export function lightningCloseToast(): string {
  return '⚡ Sét đánh gần bạn! Đứng ngoài trời trống trong bão rất nguy hiểm — vào nhà ngay!';
}

export function lightningKillToast(killed: number, fled: number): string {
  if (killed > 0 && fled > 0) return `⚡ Sét đánh gần! ${killed} zombie bị sét đánh chết, ${fled} con hoảng loạn bỏ chạy.`;
  if (killed > 0) return `⚡ Sét đánh gần! ${killed} zombie bị sét đánh chết.`;
  return `⚡ Sét đánh gần! ${fled} zombie hoảng loạn bỏ chạy khỏi điểm sét.`;
}

export function treeFireSpreadToast(): string {
  return '🔥 Lửa đã lan sang cây bên cạnh!';
}

/** Text HUD khi có cây đang cháy ở quận hiện tại (syncHud gắn vào
 *  dòng môi trường, sau text nhà cháy). Trả '' khi không có cây nào. */
export function treeFireHudText(fires: readonly TreeFire3D[], zone: string): string {
  const n = fires.filter((f) => f.zone === zone).length;
  if (n <= 0) return '';
  return n === 1 ? '🔥 1 cây đang cháy!' : `🔥 ${n} cây đang cháy!`;
}

// --- Sét đánh: hậu quả ngay lúc sét giáng xuống ------------------------------

/** Những gì logic sét bén lửa cần từ thế giới game. */
export interface LightningFireHost {
  zone(): string;
  raining(): boolean;
  /** Danh sách lửa nhà sống (đối tượng giữ tham chiếu). */
  fires(): HouseFire3D[];
  /** Số tầng của nhà bIdx (để bén lửa đúng thời gian cháy rụi). */
  houseFloors(bIdx: number): number;
  /** Nhà có tường gần điểm (x, z) nhất + khoảng cách tới tường. */
  nearestHouseDist(x: number, z: number): { bIdx: number; dist: number } | null;
  /** Cây ở quận hiện tại (CityTreeSpot x/z). */
  trees(): { x: number; z: number }[];
  /** Danh sách cây cháy sống (đối tượng giữ tham chiếu). */
  treeFires(): TreeFire3D[];
  px(): number;
  pz(): number;
  /** Nhà người chơi đang đứng trong (bIdx, -1 khi ngoài trời). */
  playerInsideBIdx(): number;
  /** Áp máu thay đổi (người chơi bị sét đánh). */
  addHp(delta: number): void;
  /** Zombie sống lúc gọi (host trả mảng live của main3d). */
  zombies(): ReadonlyArray<{ alive: boolean; x: number; z: number }>;
  /** Gây sát thương lên zombie i (qua combat.damage — chết thì để
   *  xác + trừ meta như mọi cái chết khác). */
  damageZombie(i: number, dmg: number): void;
  /** Tiếng ồn kéo zombie (combat.alert). */
  alert(x: number, z: number, radius: number): void;
}

export interface LightningStrikeResult {
  /** bIdx nhà vừa bén lửa (null khi không bén nhà nào). */
  houseIgnited: number | null;
  /** Tọa độ cây vừa bén lửa (null khi không bén cây nào). */
  treeIgnited: { x: number; z: number } | null;
  /** true = người chơi bị sét đánh trúng (trong 10m, ngoài trời). */
  playerHit: boolean;
  /** Số zombie bị sét đánh chết (trong 10m quanh điểm sét). */
  zombiesKilled: number;
}

/** Giải quyết 1 cú sét tại (sx, sz): giết zombie gần điểm sét,
 *  giật người chơi ngoài trời gần đó, bén nhà/cây sát điểm sét.
 *  Gọi từ block 'lightning' (weather3d) ngay sau chớp sáng, TRƯỚC
 *  vòng zombie hoảng loạn bỏ chạy (zombie chết rồi thì không chạy). */
export function resolveLightningStrike(
  h: LightningFireHost,
  day: number,
  nowAbsMin: number,
  sx: number,
  sz: number,
  rng: () => number = Math.random,
): LightningStrikeResult {
  const result: LightningStrikeResult = {
    houseIgnited: null, treeIgnited: null, playerHit: false, zombiesKilled: 0,
  };
  const zone = h.zone();
  const raining = h.raining();
  const weatherMult = raining ? FIRE3D.rainIgniteMult : 1;

  // --- 1) zombie trong 10m quanh điểm sét thì chết ngay ---
  const zombies = h.zombies();
  for (let i = 0; i < zombies.length; i++) {
    const zb = zombies[i];
    if (!zb?.alive) continue;
    if (Math.hypot(zb.x - sx, zb.z - sz) > LIGHTNINGFIRE3D.zombieKillRadius) continue;
    h.damageZombie(i, LIGHTNINGFIRE3D.zombieKillDamage);
    result.zombiesKilled += 1;
  }

  // --- 2) người chơi ngoài trời trong 10m thì bị giật −30 máu ---
  // Trong nhà (mái che) thì không sao — như vanilla sét chỉ đánh
  // người ngoài trời trống.
  if (h.playerInsideBIdx() < 0 && Math.hypot(h.px() - sx, h.pz() - sz) <= LIGHTNINGFIRE3D.playerShockRadius) {
    h.addHp(-LIGHTNINGFIRE3D.playerShockDamage);
    result.playerHit = true;
  }

  // --- 3) nhà sát điểm sét thì bén lửa (vào đúng houseFires) ---
  const near = h.nearestHouseDist(sx, sz);
  if (near && near.dist <= LIGHTNINGFIRE3D.houseIgniteDist
    && rng() < LIGHTNINGFIRE3D.houseIgniteChance * weatherMult) {
    const f = tryIgniteHouse(h.fires(), zone, near.bIdx, h.houseFloors(near.bIdx), day, nowAbsMin, LIGHTNINGFIRE3D.houseIgniteIntensity);
    if (f) result.houseIgnited = near.bIdx;
  }

  // --- 4) cây sát điểm sét thì bén lửa ---
  const tree = nearestTree(h.trees(), sx, sz);
  if (tree && tree.dist <= LIGHTNINGFIRE3D.treeIgniteDist
    && rng() < LIGHTNINGFIRE3D.treeIgniteChance * weatherMult) {
    const tf = tryIgniteTree(h.treeFires(), zone, tree.x, tree.z, day, nowAbsMin);
    if (tf) result.treeIgnited = { x: tree.x, z: tree.z };
  }
  return result;
}

// --- Tick cây cháy theo giờ --------------------------------------------------

/** Những gì tick cây cháy theo giờ cần từ thế giới game. */
export interface TreeFireHourlyHost {
  zone(): string;
  raining(): boolean;
  /** Cây ở quận hiện tại (CityTreeSpot x/z). */
  trees(): { x: number; z: number }[];
  /** Danh sách cây cháy sống (đối tượng giữ tham chiếu). */
  treeFires(): TreeFire3D[];
  /** Tiếng ồn kéo zombie (combat.alert). */
  alert(x: number, z: number, radius: number): void;
  /** Chạy cuối mỗi nhịp giờ (sau tick) — host refresh visual cây cháy. */
  afterTick?: () => void;
}

export interface TreeFireTickResult {
  /** Số cây vừa bén lửa do lan từ cây bên. */
  spreadTo: number;
  /** Số cây vừa cháy hết (tắt hẳn). */
  burntOut: number;
}

/** Tiến lửa cây thêm 1 giờ game: cây cháy bớt 1 giờ (hết thì tắt),
 *  lan sang cây gần, kéo zombie trong 15m. Chỉ tick cây ở quận
 *  hiện tại. */
export function tickTreeFiresHourly(
  h: TreeFireHourlyHost,
  _day: number,
  _nowAbsMin: number,
  rng: () => number = Math.random,
): TreeFireTickResult {
  const result: TreeFireTickResult = { spreadTo: 0, burntOut: 0 };
  const zone = h.zone();
  const raining = h.raining();
  const weatherMult = raining ? FIRE3D.rainIgniteMult : 1;
  const trees = h.trees();
  const live = h.treeFires();
  const here = live.filter((f) => f.zone === zone);
  if (here.length === 0) return result;

  // --- 1) lan sang cây gần (chỉ cây đang cháy mới lan; cây vừa
  // bén trong nhịp này không lan tiếp — duyệt snapshot) ---
  for (const f of [...here]) {
    for (const t of trees) {
      if (findTreeFire(live, zone, t.x, t.z)) continue;
      if (Math.hypot(t.x - f.x, t.z - f.z) > LIGHTNINGFIRE3D.treeSpreadDist) continue;
      if (rng() >= LIGHTNINGFIRE3D.treeSpreadChancePerHour * weatherMult) continue;
      const nf = tryIgniteTree(live, zone, t.x, t.z, _day, _nowAbsMin);
      if (nf) result.spreadTo += 1;
    }
  }

  // --- 2) bớt 1 giờ cháy + kéo zombie; hết giờ thì tắt hẳn ---
  const out: TreeFire3D[] = [];
  for (const f of [...live.filter((x) => x.zone === zone)]) {
    f.hoursLeft -= 1;
    if (f.hoursLeft <= 0) {
      out.push(f);
      result.burntOut += 1;
      continue;
    }
    h.alert(f.x, f.z, LIGHTNINGFIRE3D.treeNoiseRadius);
  }
  if (out.length > 0) {
    for (const f of out) {
      const i = live.indexOf(f);
      if (i >= 0) live.splice(i, 1);
    }
  }
  return result;
}

/** Đăng ký block giờ 'treefire': 1 nhịp/giờ game, sau 'fire',
 *  trước 'zombiepop' (block 'carparts' đứng sau zombiepop). */
export function registerTreeFireHourly(): void {
  onHour((ctx: HourlyCtx) => {
    const h = ctx.treefire;
    if (!h) return;
    const r = tickTreeFiresHourly(h, ctx.day, ctx.nowAbsMin);
    if (r.spreadTo > 0) ctx.toast(treeFireSpreadToast());
    h.afterTick?.();
  }, { id: 'treefire' });
}

// --- Save fragment (S8) -----------------------------------------------------

export function serializeTreeFires(fires: readonly TreeFire3D[]): TreeFire3D[] {
  return fires.map((f) => ({
    zone: f.zone, x: f.x, z: f.z, hoursLeft: f.hoursLeft,
    startedDay: f.startedDay, startedAbsMin: f.startedAbsMin,
  }));
}

/** Parse field `treeFires` của save cũ/mới: entry rác thì bỏ;
 *  cây cháy hết giờ thì không lưu (cháy 3 giờ rồi tắt — save cũ
 *  thiếu field thì không có cây cháy). */
export function parseTreeFires(data: unknown): TreeFire3D[] {
  if (!Array.isArray(data)) return [];
  const out: TreeFire3D[] = [];
  for (const e of data as unknown[]) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
    const v = e as Partial<TreeFire3D>;
    if (typeof v.zone !== 'string' || !v.zone) continue;
    if (typeof v.x !== 'number' || !Number.isFinite(v.x)) continue;
    if (typeof v.z !== 'number' || !Number.isFinite(v.z)) continue;
    out.push({
      zone: v.zone,
      x: v.x,
      z: v.z,
      hoursLeft: typeof v.hoursLeft === 'number' && Number.isFinite(v.hoursLeft)
        ? Math.max(1, Math.floor(v.hoursLeft)) : LIGHTNINGFIRE3D.treeBurnHours,
      startedDay: typeof v.startedDay === 'number' && Number.isFinite(v.startedDay)
        ? Math.max(1, Math.floor(v.startedDay)) : 1,
      startedAbsMin: typeof v.startedAbsMin === 'number' && Number.isFinite(v.startedAbsMin)
        ? Math.max(0, Math.floor(v.startedAbsMin)) : 0,
    });
  }
  return out;
}

export interface TreeFireSaveHost {
  fires(): TreeFire3D[];
  setFires(f: TreeFire3D[]): void;
}

export function registerTreeFireSave(): void {
  registerSaveFragment({
    id: 'treeFires', keys: ['treeFires'], phase: 'main',
    save: (ctx: SaveCtx) => ({ treeFires: serializeTreeFires(ctx.treeFires!.fires()) }),
    restore: (data, ctx) => {
      const h = ctx.treeFires!;
      h.setFires(parseTreeFires(data.treeFires));
    },
  });
}
