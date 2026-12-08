// Lửa lan + cháy nhà 3D (đợt 3 — vòng lặp tính năng) — pure module,
// không THREE/DOM, để node-check được như cold3d.ts / power3d.ts.
//
// Theo LOGIC THẬT của Project Zomboid (B41/B42): lửa lan từ ô này
// sang ô khác; vật dễ cháy (sàn gỗ, đồ gỗ, rèm) bén lửa; lửa cháy
// tới khi hết vật cháy thì nhà thành tro; khói làm ngạt; lửa thu
// hút zombie bằng ánh sáng + tiếng động; mưa làm chậm lan, mưa bão
// dập được lửa nhỏ; máy phát / can xăng gần lửa thì nổ (vanilla:
// lửa + nhiên liệu = nổ). 3D thu gọn theo trừu tượng nhà đã có:
// nhà là 1 polygon (bIdx), không có lưới ô sàn — lửa gắn vào NHÀ
// (bIdx + quận), lan theo khoảng cách tâm nhà, cháy theo giờ.
//
// Cơ chế (số liệu cân bằng riêng cho 3D, ghi rõ từng số):
// - Bén lửa: lửa trại đang cháy trong 4m tường nhà → 25%/giờ (mưa
//   ×0,25, bão ×0,1); molotov nổ trong (bán kính vũng + 2m) tường
//   nhà → 60% bén ngay; nhà đang cháy lan sang nhà tâm cách < 22m
//   → 20%/giờ × (độ cháy/100) (mưa ×0,25, bão ×0,1). Lửa trại đặt
//   trong 8m tường nhà thì toast cảnh báo lúc đặt (vẫn cho đặt —
//   người chơi tự chịu, như vanilla cho đặt lửa gần đồ gỗ).
// - Cháy: intensity 0..100; mới bén = 30 (âm ỉ). Khô +20/giờ, mưa
//   +5/giờ, bão −30/giờ (bão dập được lửa âm ỉ). ≥60 = cháy lớn
//   (kéo zombie 40m mỗi giờ + khói ngạt); =100 thì đếm giờ cháy
//   rụi: 6h + 2h mỗi tầng trên (nhà 1 tầng 6h, 2 tầng 8h, 3 tầng
//   10h) rồi thành 'burnt' — đồ trong nhà thành tro, ván chắn +
//   cửa hỏng, không bén lại được.
// - Khói: đứng trong nhà đang cháy thì ngạt −2 máu/giờ (cháy lớn),
//   −0,5 máu/giờ (âm ỉ) — tick theo giờ như cảm lạnh.
// - Dập lửa: [E] gần tường nhà cháy, mỗi Chai nước suối −50 độ
//   cháy (âm ỉ 1 chai là tắt, cháy lớn cần 2 chai). Mưa bão dập
//   lửa âm ỉ, không dập được nhà cháy lớn.
// - Nổ: máy phát đang chạy trong 6m tâm nhà cháy → nổ 1 lần: máy
//   phát biến mất, ồn 60m kéo zombie, lửa mạnh thêm (+20 độ cháy).
// - Chỉ tick lửa ở quận hiện tại (như lửa trại: lửa quận khác
//   đóng băng tới khi người chơi quay lại).
//
// Tick: block giờ 'fire' trong clock registry (sau 'cold', trước
// 'zombiepop'; block 'carparts' đứng sau zombiepop). Save: field optional
// `houseFires` qua save registry S8, không bump v5; save cũ thiếu
// field thì không có nhà cháy. Nhà cháy rụi LƯU LẠI (đồ vẫn tro,
// không hồi như mới).

import { onHour, type HourlyCtx } from './clock3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

export const FIRE3D = {
  /** Đặt lửa trại trong khoảng này tới tường nhà thì toast cảnh báo. */
  safeDist: 8,
  /** Lửa trại đang cháy trong khoảng này tới tường nhà thì có thể bén. */
  igniteDist: 4,
  /** Xác suất bén lửa /giờ khi lửa trại sát nhà (khô). */
  igniteChancePerHour: 0.25,
  /** Xác suất bén lửa khi vũng lửa molotov chạm tường nhà. */
  molotovIgniteChance: 0.6,
  /** Vũng molotov bén nhà khi tâm vũng trong (bán kính + số này) tới tường. */
  molotovIgniteMargin: 2,
  /** Lan: tâm 2 nhà cách nhau dưới khoảng này thì có thể lan. */
  spreadCenterDist: 22,
  /** Xác suất lan /giờ (nhân với độ cháy/100 của nhà nguồn, khô). */
  spreadChancePerHour: 0.2,
  /** Mưa nhân xác suất bén/lan với hệ số này. */
  rainIgniteMult: 0.25,
  /** Bão nhân xác suất bén/lan với hệ số này. */
  stormIgniteMult: 0.1,
  /** Độ cháy lúc mới bén lửa. */
  igniteIntensity: 30,
  /** Độ cháy tăng /giờ khi khô. */
  intensityGainDry: 20,
  /** Độ cháy tăng /giờ khi mưa (lửa vẫn lớn dần, chậm hơn). */
  intensityGainRain: 5,
  /** Độ cháy giảm /giờ khi bão (bão dập được lửa âm ỉ). */
  intensityLossStorm: 30,
  /** Độ cháy từ ngưỡng này là cháy lớn (kéo zombie + khói nặng). */
  burningAt: 60,
  /** Giờ cháy rụi ở độ cháy tối đa: nhà 1 tầng (mỗi tầng trên +2h). */
  burnHoursBase: 6,
  burnHoursPerFloor: 2,
  /** Khói: máu rút /giờ khi đứng trong nhà cháy lớn / âm ỉ. */
  smokeHpDrainBurning: 2,
  smokeHpDrainSmolder: 0.5,
  /** Nhà cháy lớn kéo zombie trong bán kính này (mỗi giờ). */
  noiseRadius: 40,
  /** Mỗi chai nước dập bấy nhiêu độ cháy. */
  dousePerBottle: 50,
  /** Tầm đứng [E] dập lửa (tới tường nhà cháy). */
  douseReach: 4,
  /** Máy phát đang chạy trong khoảng này tới tâm nhà cháy thì nổ. */
  explodeRadius: 6,
  /** Vụ nổ kéo zombie trong bán kính này. */
  explodeNoise: 60,
  /** Vụ nổ làm lửa mạnh thêm bấy nhiêu độ cháy. */
  explodeIntensityBoost: 20,
} as const;

export type HouseFireStage = 'smolder' | 'burning' | 'burnt';

/** Một nhà đang / đã cháy (quận + bIdx là khóa; nhà cháy rụi giữ
 *  lại trong danh sách để loot vẫn tro + không bén lại). */
export interface HouseFire3D {
  zone: string;
  bIdx: number;
  stage: HouseFireStage;
  /** 0..100 — <60 âm ỉ, ≥60 cháy lớn, =100 cháy rụi dần. */
  intensity: number;
  /** Số giờ đã ở độ cháy tối đa (đủ burnDurationHours thì rụi). */
  fullHours: number;
  /** Số tầng lúc bén lửa (quyết định thời gian cháy rụi). */
  floors: number;
  startedDay: number;
  startedAbsMin: number;
}

export function burnDurationHours(floors: number): number {
  return FIRE3D.burnHoursBase + FIRE3D.burnHoursPerFloor * Math.max(0, Math.floor(floors) - 1);
}

/** Nhà mới bén lửa (độ cháy lúc bén = 30, âm ỉ). */
export function newHouseFire3D(
  zone: string, bIdx: number, floors: number, day: number, nowAbsMin: number,
  intensity: number = FIRE3D.igniteIntensity,
): HouseFire3D {
  return {
    zone, bIdx,
    stage: 'smolder',
    intensity: Math.max(0, Math.min(100, intensity)),
    fullHours: 0,
    floors: Math.max(1, Math.floor(floors)),
    startedDay: day,
    startedAbsMin: nowAbsMin,
  };
}

export function findHouseFire(fires: readonly HouseFire3D[], zone: string, bIdx: number): HouseFire3D | undefined {
  return fires.find((f) => f.zone === zone && f.bIdx === bIdx);
}

/** Nhà đã cháy rụi (đồ thành tro, không bén lại được). */
export function isHouseBurnt(fires: readonly HouseFire3D[], zone: string, bIdx: number): boolean {
  return findHouseFire(fires, zone, bIdx)?.stage === 'burnt';
}

/** Nhà đang cháy (âm ỉ hoặc cháy lớn). */
export function isHouseBurning(fires: readonly HouseFire3D[], zone: string, bIdx: number): boolean {
  const f = findHouseFire(fires, zone, bIdx);
  return !!f && f.stage !== 'burnt';
}

/** Bén lửa cho nhà chưa có trong danh sách (đã cháy/cháy rụi thì
 *  không bén lại). Trả về nhà vừa bén, hoặc null khi đã có.
 *  `intensity` mặc định 30 (lửa trại bén); sét đánh truyền 100 —
 *  nguồn nhiệt cực mạnh nên lửa phải đủ lớn để sống qua giờ bão
 *  đầu tiên (bão −30 độ cháy/giờ, nhà bén ở 30 sẽ bị dập tắt ngay
 *  trong cùng giờ, sét bén nhà thành vô nghĩa). */
export function tryIgniteHouse(
  fires: HouseFire3D[], zone: string, bIdx: number, floors: number, day: number, nowAbsMin: number,
  intensity: number = FIRE3D.igniteIntensity,
): HouseFire3D | null {
  if (findHouseFire(fires, zone, bIdx)) return null;
  const f = newHouseFire3D(zone, bIdx, floors, day, nowAbsMin, intensity);
  fires.push(f);
  return f;
}

/** Số chai nước cần để dập tắt hẳn 1 nhà (làm tròn lên). */
export function bottlesToDouse(f: HouseFire3D): number {
  return Math.max(1, Math.ceil(f.intensity / FIRE3D.dousePerBottle));
}

/** Dội 1 chai nước lên nhà cháy: −50 độ cháy. Trả true khi lửa
 *  tắt hẳn (độ cháy về 0 — caller gỡ khỏi danh sách). */
export function applyDouse(f: HouseFire3D): boolean {
  f.intensity = Math.max(0, f.intensity - FIRE3D.dousePerBottle);
  if (f.intensity <= 0) return true;
  if (f.intensity < FIRE3D.burningAt) f.stage = 'smolder';
  return false;
}

/** Text HUD khi có nhà đang cháy ở quận hiện tại (syncHud gắn vào
 *  dòng môi trường). Trả '' khi không có nhà nào đang cháy. */
export function fireHudText(fires: readonly HouseFire3D[], zone: string): string {
  const n = fires.filter((f) => f.zone === zone && f.stage !== 'burnt').length;
  if (n <= 0) return '';
  return n === 1 ? '🔥 Nhà đang cháy!' : `🔥 ${n} nhà đang cháy!`;
}

// --- Toast texts (wording pin ở check) --------------------------------------

export function fireIgniteToast(): string {
  return '🔥 Nhà gần lửa trại đã bén lửa! Dập ngay bằng nước hoặc nó sẽ lan sang nhà bên!';
}

export function fireMolotovToast(): string {
  return '🔥 Molotov đã bén lửa vào nhà! Nhà sẽ cháy lan nếu không dập ngay!';
}

export function fireSpreadToast(): string {
  return '🔥🔥 Lửa đã lan sang nhà bên!';
}

export function fireBurntToast(): string {
  return '🏚️ Một căn nhà đã cháy rụi — đồ đạc bên trong thành tro, ván chắn và cửa đều hỏng!';
}

export function fireExplodeToast(): string {
  return '💥 Máy phát điện gần nhà cháy đã PHÁT NỔ! Lửa càng mạnh thêm!';
}

export function fireStormToast(): string {
  return '🌧️ Mưa bão đã dập tắt đám cháy đang âm ỉ!';
}

export function fireSmokeToast(): string {
  return '😷 Khói dày đặc — bạn đang ngạt trong nhà cháy! Ra ngoài hoặc dập lửa ngay!';
}

export function fireCampfireWarnToast(distM: number): string {
  return `⚠️ Lửa trại chỉ cách nhà ${distM} m — có thể bén lửa vào nhà! Đặt xa hơn ${FIRE3D.safeDist} m thì an toàn.`;
}

// --- Hourly tick ------------------------------------------------------------

/** Nhà trong quận hiện tại (tâm + số tầng) để tính lan. */
export interface FireTickHouse {
  bIdx: number;
  x: number;
  z: number;
  floors: number;
}

/** Những gì tick lửa theo giờ cần từ thế giới game. */
export interface FireHourlyHost {
  /** Danh sách lửa sống (đối tượng giữ tham chiếu, tick sửa tại chỗ). */
  fires(): HouseFire3D[];
  zone(): string;
  raining(): boolean;
  stormToday(): boolean;
  /** Lửa trại đang cháy ở quận hiện tại. */
  litCampfires(): { x: number; z: number }[];
  /** Mọi nhà ở quận hiện tại (tâm + số tầng). */
  houses(): FireTickHouse[];
  /** Nhà có tường gần điểm (x, z) nhất + khoảng cách tới tường. */
  nearestHouseDist(x: number, z: number): { bIdx: number; dist: number } | null;
  /** Nhà người chơi đang đứng trong (bIdx, -1 khi ngoài trời). */
  playerInsideBIdx(): number;
  /** Máy phát đang đặt (chỉ cần vị trí + đang chạy). */
  generators(): { x: number; z: number; running: boolean }[];
  /** Tiếng ồn kéo zombie (combat.alert). */
  alert(x: number, z: number, radius: number): void;
  /** Áp máu thay đổi (khói ngạt rút máu). */
  addHp(delta: number): void;
  /** Gỡ máy phát khỏi game (nổ). */
  destroyGenerator(x: number, z: number): void;
  /** Nhà vừa cháy rụi: host dọn ván chắn/cửa (main3d). */
  onBurntOut(zone: string, bIdx: number): void;
  /** Chạy cuối mỗi nhịp giờ (sau tick) — host refresh visual lửa. */
  afterTick?: () => void;
}

export interface FireTickResult {
  /** bIdx vừa bén lửa từ lửa trại. */
  ignited: number[];
  /** bIdx vừa bén lửa do lan từ nhà bên. */
  spreadTo: number[];
  /** bIdx vừa cháy rụi. */
  burntOut: number[];
  /** Số máy phát vừa nổ. */
  exploded: number;
  /** Số đám cháy âm ỉ vừa bị bão dập. */
  stormDoused: number;
  /** Máu đã mất vì khói trong nhịp này (âm hoặc 0). */
  smokeHp: number;
  /** true = người chơi đang ngạt khói trong nhà cháy (để toast). */
  smoking: boolean;
}

/** Tiến lửa thêm 1 giờ game: bén từ lửa trại, lan nhà→nhà, lớn
 *  dần / yếu dần theo mưa bão, cháy rụi, kéo zombie, ngạt khói,
 *  nổ máy phát. Chỉ tick lửa ở quận hiện tại. */
export function tickFireHourly(
  h: FireHourlyHost,
  day: number,
  nowAbsMin: number,
  rng: () => number = Math.random,
): FireTickResult {
  const result: FireTickResult = {
    ignited: [], spreadTo: [], burntOut: [], exploded: 0, stormDoused: 0, smokeHp: 0, smoking: false,
  };
  const zone = h.zone();
  const fires = h.fires().filter((f) => f.zone === zone);
  const storm = h.stormToday();
  const raining = h.raining();
  const weatherMult = storm ? FIRE3D.stormIgniteMult : raining ? FIRE3D.rainIgniteMult : 1;

  // --- 1) lửa trại bén vào nhà sát tường ---
  for (const cf of h.litCampfires()) {
    const near = h.nearestHouseDist(cf.x, cf.z);
    if (!near || near.dist >= FIRE3D.igniteDist) continue;
    if (findHouseFire(fires, zone, near.bIdx)) continue;
    if (rng() >= FIRE3D.igniteChancePerHour * weatherMult) continue;
    const house = h.houses().find((hh) => hh.bIdx === near.bIdx);
    const f = tryIgniteHouse(fires, zone, near.bIdx, house?.floors ?? 1, day, nowAbsMin);
    // tryIgniteHouse push vào `fires` (bản lọc) — phải push cả vào
    // danh sách sống của host; host trả cùng tham chiếu mảng nên
    // push vào h.fires() mới giữ được. (fires là filter copy.)
    if (f) {
      const live = h.fires();
      if (!live.includes(f)) live.push(f);
      result.ignited.push(near.bIdx);
    }
  }

  // --- 2) lan nhà → nhà (chỉ nhà cháy lớn mới lan được) ---
  const houses = h.houses();
  const centerOf = (bIdx: number): FireTickHouse | undefined => houses.find((hh) => hh.bIdx === bIdx);
  for (const f of [...fires]) {
    if (f.stage !== 'burning') continue;
    const c = centerOf(f.bIdx);
    if (!c) continue;
    for (const nb of houses) {
      if (nb.bIdx === f.bIdx) continue;
      if (findHouseFire(fires, zone, nb.bIdx)) continue;
      if (Math.hypot(nb.x - c.x, nb.z - c.z) >= FIRE3D.spreadCenterDist) continue;
      const chance = FIRE3D.spreadChancePerHour * (f.intensity / 100) * weatherMult;
      if (rng() >= chance) continue;
      const nf = tryIgniteHouse(fires, zone, nb.bIdx, nb.floors, day, nowAbsMin);
      if (nf) {
        const live = h.fires();
        if (!live.includes(nf)) live.push(nf);
        result.spreadTo.push(nb.bIdx);
      }
    }
  }

  // --- 3) lớn dần / yếu dần + cháy rụi ---
  const out: HouseFire3D[] = [];
  for (const f of [...h.fires().filter((x) => x.zone === zone)]) {
    if (f.stage === 'burnt') continue;
    if (storm) f.intensity = Math.max(0, f.intensity - FIRE3D.intensityLossStorm);
    else f.intensity = Math.min(100, f.intensity + (raining ? FIRE3D.intensityGainRain : FIRE3D.intensityGainDry));
    if (f.intensity <= 0) {
      // Bão dập lửa âm ỉ (nhà cháy lớn đã ≥60, bão −30 không về 0
      // trong 1 giờ — chỉ lửa mới bén / vừa dập dở mới tắt hẳn).
      out.push(f);
      result.stormDoused += 1;
      continue;
    }
    f.stage = f.intensity >= FIRE3D.burningAt ? 'burning' : 'smolder';
    if (f.intensity >= 100) {
      f.fullHours += 1;
      if (f.fullHours >= burnDurationHours(f.floors)) {
        f.stage = 'burnt';
        f.intensity = 0;
        result.burntOut.push(f.bIdx);
        h.onBurntOut(zone, f.bIdx);
      }
    }
  }
  if (out.length > 0) {
    const live = h.fires();
    for (const f of out) {
      const i = live.indexOf(f);
      if (i >= 0) live.splice(i, 1);
    }
  }

  // --- 4) nhà cháy lớn: kéo zombie + nổ máy phát gần đó ---
  for (const f of h.fires().filter((x) => x.zone === zone && x.stage === 'burning')) {
    const c = centerOf(f.bIdx);
    if (!c) continue;
    h.alert(c.x, c.z, FIRE3D.noiseRadius);
    for (const g of h.generators()) {
      if (!g.running) continue;
      if (Math.hypot(g.x - c.x, g.z - c.z) >= FIRE3D.explodeRadius) continue;
      h.destroyGenerator(g.x, g.z);
      h.alert(c.x, c.z, FIRE3D.explodeNoise);
      f.intensity = Math.min(100, f.intensity + FIRE3D.explodeIntensityBoost);
      result.exploded += 1;
    }
  }

  // --- 5) khói: người chơi đứng trong nhà đang cháy thì ngạt ---
  const inside = h.playerInsideBIdx();
  if (inside >= 0) {
    const f = findHouseFire(h.fires(), zone, inside);
    if (f && f.stage !== 'burnt') {
      const drain = f.stage === 'burning' ? FIRE3D.smokeHpDrainBurning : FIRE3D.smokeHpDrainSmolder;
      h.addHp(-drain);
      result.smokeHp = -drain;
      result.smoking = true;
    }
  }
  return result;
}

/** Đăng ký block giờ 'fire': 1 nhịp/giờ game, sau 'cold', trước
 *  'zombiepop' (block 'carparts' đứng sau zombiepop). */
export function registerFireHourly(): void {
  onHour((ctx: HourlyCtx) => {
    const h = ctx.fire;
    if (!h) return;
    const r = tickFireHourly(h, ctx.day, ctx.nowAbsMin);
    if (r.ignited.length > 0) ctx.toast(fireIgniteToast());
    if (r.spreadTo.length > 0) ctx.toast(fireSpreadToast());
    if (r.burntOut.length > 0) ctx.toast(fireBurntToast());
    if (r.exploded > 0) ctx.toast(fireExplodeToast());
    if (r.stormDoused > 0) ctx.toast(fireStormToast());
    if (r.smoking) ctx.toast(fireSmokeToast());
    h.afterTick?.();
  }, { id: 'fire' });
}

// --- [E] dập lửa ------------------------------------------------------------

/** Những gì logic dập lửa cần từ thế giới game. */
export interface FireInteractHost {
  /** Nhà đang cháy có tường gần người chơi nhất trong tầm dập. */
  nearestBurningHouse(): { bIdx: number; dist: number; intensity: number; stage: HouseFireStage } | null;
  /** Dội 1 chai nước lên nhà cháy (đã trừ độ cháy, gỡ khỏi danh
   *  sách nếu tắt hẳn). Trả { out, intensity } sau khi dội. */
  douse(bIdx: number): { out: boolean; intensity: number };
  removeItem(id: string, qty: number): boolean;
  toast(msg: string): void;
  /** Cập nhật HUD + autosave (sau khi dập tắt / yếu lửa). */
  persist(): void;
}

/** Hành động [E] dập lửa: cần Chai nước suối trong túi; mỗi lần
 *  bấm dội 1 chai (−50 độ cháy). Trả true khi đã xử lý phím. */
export function tryDouseInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.fire;
  if (!host) return false;
  const near = host.nearestBurningHouse();
  if (!near) return false;
  if (ctx.countItem('water_bottle') <= 0) {
    host.toast('💧 Cần Chai nước suối để dập lửa! (đứng gần thùng mưa [E] uống/tưới không dập được — phải có chai)');
    return true;
  }
  host.removeItem('water_bottle', 1);
  const res = host.douse(near.bIdx);
  if (res.out) {
    host.toast('💧 Đã dập tắt đám cháy! Nhà thoát nạn — nhưng đồ đạc cháy dở vẫn hư hại.');
  } else {
    host.toast(`💧 Dội nước — lửa yếu đi (còn ${Math.round(res.intensity)}% — cần thêm ${Math.max(1, Math.ceil(res.intensity / FIRE3D.dousePerBottle))} chai nữa)`);
  }
  host.persist();
  return true;
}

/** Đăng ký entry 'fire-douse' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts). Priority 87, group 'placed', radius = tầm dập
 *  tới tường nhà — thắng lửa trại (89) khi đứng sát nhà cháy để
 *  người chơi dập được ngay, thua xẻ thịt (88) thì không: 87 < 88
 *  nên dập lửa thắng cả hai khi cùng lúc. */
export function registerFireInteracts(): void {
  registerInteract({
    id: 'fire-douse', priority: 87, group: 'placed', radius: FIRE3D.douseReach,
    find: (ctx) => {
      const host = ctx.fire;
      if (!host) return null;
      const near = host.nearestBurningHouse();
      if (!near) return null;
      return { id: `fire-douse:${near.bIdx}`, dist: near.dist, data: near };
    },
    prompt: (_t, ctx) => {
      const host = ctx.fire;
      if (!host) return null;
      const near = host.nearestBurningHouse();
      if (!near) return null;
      const need = Math.max(1, Math.ceil(near.intensity / FIRE3D.dousePerBottle));
      return ctx.countItem('water_bottle') > 0
        ? `🔥 [E] Dập lửa nhà cháy (còn ${Math.round(near.intensity)}% · cần ${need} chai nước)`
        : '🔥 [E] Dập lửa nhà cháy — cần Chai nước suối!';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryDouseInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------

/** Serialise để save (field `houseFires`, optional, không bump v5). */
export function serializeHouseFires(fires: readonly HouseFire3D[]): HouseFire3D[] {
  return fires.map((f) => ({
    zone: f.zone, bIdx: f.bIdx, stage: f.stage, intensity: f.intensity,
    fullHours: f.fullHours, floors: f.floors, startedDay: f.startedDay, startedAbsMin: f.startedAbsMin,
  }));
}

/** Parse field `houseFires` của save cũ/mới: entry rác thì bỏ;
 *  nhà cháy rụi vẫn giữ (loot vẫn tro); save cũ thiếu field thì
 *  không có nhà cháy. */
export function parseHouseFires(data: unknown): HouseFire3D[] {
  if (!Array.isArray(data)) return [];
  const out: HouseFire3D[] = [];
  for (const e of data as unknown[]) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
    const v = e as Partial<HouseFire3D>;
    if (typeof v.zone !== 'string' || !v.zone) continue;
    if (typeof v.bIdx !== 'number' || !Number.isFinite(v.bIdx)) continue;
    const stage: HouseFireStage = v.stage === 'burning' || v.stage === 'burnt' ? v.stage : 'smolder';
    out.push({
      zone: v.zone,
      bIdx: Math.floor(v.bIdx),
      stage,
      intensity: typeof v.intensity === 'number' && Number.isFinite(v.intensity)
        ? Math.max(0, Math.min(100, v.intensity)) : FIRE3D.igniteIntensity,
      fullHours: typeof v.fullHours === 'number' && Number.isFinite(v.fullHours)
        ? Math.max(0, Math.floor(v.fullHours)) : 0,
      floors: typeof v.floors === 'number' && Number.isFinite(v.floors)
        ? Math.max(1, Math.floor(v.floors)) : 1,
      startedDay: typeof v.startedDay === 'number' && Number.isFinite(v.startedDay)
        ? Math.max(1, Math.floor(v.startedDay)) : 1,
      startedAbsMin: typeof v.startedAbsMin === 'number' && Number.isFinite(v.startedAbsMin)
        ? Math.max(0, Math.floor(v.startedAbsMin)) : 0,
    });
  }
  return out;
}

export interface FireSaveHost {
  fires(): HouseFire3D[];
  setFires(f: HouseFire3D[]): void;
}

export function registerFireSave(): void {
  registerSaveFragment({
    id: 'houseFires', keys: ['houseFires'], phase: 'main',
    save: (ctx: SaveCtx) => ({ houseFires: serializeHouseFires(ctx.fires!.fires()) }),
    restore: (data, ctx) => {
      const h = ctx.fires!;
      h.setFires(parseHouseFires(data.houseFires));
    },
  });
}
