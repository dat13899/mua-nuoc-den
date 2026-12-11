// Interact registry (refactor S4) — THUẦN: không import 'three',
// không chạm DOM, không import main3d.ts. Prompt nổi và handler
// [E] dùng chung 1 lần resolve (xem plan-refactor.md §3.2), thay
// cho 2 chuỗi song song trong main3d.ts (tryInteractE + prompt
// chain trong animate) vốn lệch nhau ở các edge — vd pillar2 đặt
// xác/báo động SAU xe trong prompt nhưng SAU nông trại/hái lượm
// trong handler (prompt nói "Lục xác" mà [E] lại hái lượm).
import { nearestWins } from './build3d';
import type { TrapInteractHost } from './forage3d';
import type { ContainerInteractHost } from './loot3d';
import type { HouseInteractHost } from './build3d';
import type { StairInteractHost } from './multifloor3d';
import type { NpcInteractHost } from './barter3d';
import type { DogInteractHost } from './dog3d';
import type { CatInteractHost } from './cat3d';
import type { ChickenInteractHost, CoopInteractHost } from './chicken3d';
import type { VehicleInteractHost } from './vehicles3d';
import type { TraderInteractHost } from './trader3d';
import type { QuestInteractHost } from './radioquest3d';
import type { EscapeInteractHost } from './escape3d';
import type { BunkerInteractHost } from './world3d';
import type { PoliceRadioInteractHost } from './radio3d';
import type { PortalInteractHost } from './weather3d';
import type { GeneratorInteractHost } from './generator3d';
import type { SupplyCrateInteractHost } from './supplydrop3d';
import type { FishingInteractHost, FarmInteractHost } from './farming3d';
import type { ForageInteractHost } from './forage3d';
import type { RainBarrelInteractHost } from './rainbarrel3d';
import type { ButcherInteractHost } from './animals3d';
import type { CampfireInteractHost } from './cooking3d';
import type { CorpseInteractHost, AlarmInteractHost } from './pillar2_3d';
import type { SheetRopeInteractHost } from './sheetrope3d';
import type { FuelInteractHost } from './fuel3d';
import type { SurvivorInteractHost } from './survivor3d';
import type { FireInteractHost } from './fire3d';
import type { MarketInteractHost } from './market3d';
import type { BlackMarketInteractHost } from './blackmarket3d';
import type { BoilWaterInteractHost } from './boilwater3d';
import type { PreserveInteractHost } from './preserve3d';
import type { Traps2InteractHost } from './traps23d';
import type { TvInteractHost } from './moodstats3d';
import type { TrunkInteractHost } from './trunkloot3d';
import type { TrashInteractHost } from './trashloot3d';
import type { InteriorPropInteractHost } from './interiorloot3d';
//
// Thứ tự thật (xác nhận trên master f13f6cc, xem
// registerAllInteracts() trong main3d.ts): priority = vị trí
// thật × 10. Corpse (slot 11) và alarm (slot 12) KHÔNG ở 110/120:
// trong tryInteractE chúng đứng SAU hái lượm 9b và TRƯỚC quăng
// cần 10, nên priority là 96 / 97 — KHÔNG dùng 46 như ví dụ
// trong plan (ví dụ đó viết trước khi pillar2 chọn slot 11/12).

export interface InteractTarget {
  /** id ổn định của ứng viên (vd `container:0:3`, crate id, bIdx). */
  id: string;
  /** Khoảng cách thật (m) từ người chơi — band container/door so
   *  bằng số này (nearest-wins), không so priority. */
  dist: number;
  label?: string;
  /** Dữ liệu gốc cho act()/prompt() (furn, crate, NPC, ...). */
  data?: unknown;
}

export interface InteractCtx {
  px: number;
  pz: number;
  /** Tầng hiện tại của người chơi (0 = mặt đất). */
  floor: number;
  day: number;
  gameMinutes: number;
  /** Date.now() lúc resolve — để prompt tiến độ câu tính % mà
   *  không cần gọi Date trong module thuần. */
  nowMs: number;
  /** Đang câu (line đã quăng) hay không — prompt luôn hiện tiến
   *  độ câu khi đang câu (hành vi cũ trong animate ghi đè mọi
   *  prompt khác). */
  fishing: { startedAt: number; waitMs: number } | null;
  /** Shift đang giữ — cửa sổ kính vỡ: Shift+[E] = dọn mảnh kính. */
  shiftHeld: boolean;
  countItem(id: string): number;
  /** Trap [E] host (forage3d.ts, S5) — chỉ entry 'trap' dùng:
   *  mọi thứ logic bẫy cần từ thế giới game (bẫy đã đặt, túi đồ,
   *  visual, save...). Các entry khác không chạm field này. */
  trap?: TrapInteractHost;
  /** Container [E] host (loot3d.ts, S6a) — chỉ entry 'container'
   *  dùng: tủ trong nhà gần nhất + trạng thái loot + mở modal. */
  container?: ContainerInteractHost;
  /** Door/window [E] host (build3d.ts, S6a) — chỉ entry 'door' /
   *  'window-unboard' dùng: cửa/cửa sổ gần nhất, ván chắn, kính
   *  vỡ, leo cửa sổ, tiếng động, báo động nhà. */
  house?: HouseInteractHost;
  /** Stairs [E] host (multifloor3d.ts, S6a) — chỉ entry 'stairs'
   *  dùng: cầu thang gần nhất + đổi tầng. */
  stairs?: StairInteractHost;
  /** NPC [E] host (barter3d.ts, S6b) — chỉ entry 'npc' dùng:
   *  NPC trong tầm + trạng thái barter + mở modal trao đổi. */
  npc?: NpcInteractHost;
  /** Dog [E] host (dog3d.ts, S6b) — chỉ entry 'dog' dùng: chó
   *  trong tầm + cho ăn/thuần + mở modal chó. */
  dog?: DogInteractHost;
  /** Cat [E] host (cat3d.ts, đợt 3) — chỉ entry 'cat' dùng: mèo
   *  trong tầm + cho ăn/thuần + mở modal mèo. */
  cat?: CatInteractHost;
  /** Chicken [E] host (chicken3d.ts, đợt 5) — chỉ entry 'chicken'
   *  dùng: gà trong tầm + cho ăn/thuần + mở modal gà. */
  chicken?: ChickenInteractHost;
  /** Coop [E] host (chicken3d.ts, đợt 5) — chỉ entry 'chicken-coop'
   *  dùng: chuồng gần nhất + đặt chuồng / mở modal chuồng. */
  coop?: CoopInteractHost;
  /** Vehicle [E] host (vehicles3d.ts, S6b) — chỉ entry 'vehicle'
   *  dùng: xe trong tầm + kích điện + mở menu xe. */
  vehicle?: VehicleInteractHost;
  /** Trader [E] host (trader3d.ts, S6c1) — chỉ entry 'trader'
   *  dùng: anchor thương nhân hôm nay + mở modal giao dịch. */
  trader?: TraderInteractHost;
  /** Radio-quest [E] host (radioquest3d.ts, S6c1) — chỉ entry
   *  'radioquest' dùng: anchor người nhờ giúp + state nhiệm vụ +
   *  giao đồ + tên món. */
  quest?: QuestInteractHost;
  /** Escape [E] host (escape3d.ts, S6c1) — chỉ entry 'escape'
   *  dùng: anchor điểm hẹn + state chiến dịch + lên máy bay /
   *  bàn giao hành trang. */
  escape?: EscapeInteractHost;
  /** Bunker [E] host (world3d.ts, S6c1) — chỉ entry 'bunker'
   *  dùng: hầm chưa lục gần nhất + huyết thanh + radio hầm. */
  bunker?: BunkerInteractHost;
  /** Police-radio [E] host (radio3d.ts, S6c1) — chỉ entry
   *  'police-radio' dùng: điểm radio đồn + cờ đã lấy. */
  policeRadio?: PoliceRadioInteractHost;
  /** Portal [E] host (weather3d.ts, S6c1) — chỉ entry 'portal'
   *  dùng: cổng chuyển quận gần nhất + chuyển quận. */
  portal?: PortalInteractHost;
  /** Generator [E] host (generator3d.ts, S6c1) — chỉ entry
   *  'generator' dùng: máy phát gần nhất + châm xăng + visual. */
  generator?: GeneratorInteractHost;
  /** Supply-crate [E] host (supplydrop3d.ts, S6c2) — chỉ entry
   *  'supply-crate' dùng: thùng chưa mở gần nhất + mở modal loot.
   *  Entry này nằm trong band container/door (tieBreak 'nearest'). */
  supplyCrate?: SupplyCrateInteractHost;
  /** Fishing [E] host (farming3d.ts, S6c2) — chỉ entry
   *  'fishing-reel' / 'fishing-cast' dùng: trạng thái cần câu +
   *  bờ nước + quăng/thu/resolve. (Tên 'fish' để khỏi đụng field
   *  'fishing' ở trên — trạng thái cần câu đang quăng.) */
  fish?: FishingInteractHost;
  /** Farm [E] host (farming3d.ts, S6c2) — chỉ entry 'farm' dùng:
   *  luống gần nhất + đào/gieo/tưới/thu hoạch. */
  farm?: FarmInteractHost;
  /** Forage [E] host (forage3d.ts, S6c2) — chỉ entry 'forage'
   *  dùng: đất hái lượm + đồng hồ + medical tick. */
  forage?: ForageInteractHost;
  /** Rain-barrel [E] host (rainbarrel3d.ts, S6c2) — chỉ entry
   *  'rain-barrel' dùng: thùng gần nhất + uống/tưới/đặt thùng. */
  barrel?: RainBarrelInteractHost;
  /** Butcher [E] host (animals3d.ts, S6c2) — chỉ entry 'butcher'
   *  dùng: xác thú gần nhất + xẻ thịt. */
  butcher?: ButcherInteractHost;
  /** Campfire [E] host (cooking3d.ts, S6c2) — chỉ entry 'campfire'
   *  dùng: lửa trại gần nhất + châm xăng/vải. */
  campfire?: CampfireInteractHost;
  /** Corpse [E] host (pillar2_3d.ts, S6c2) — chỉ entry 'corpse'
   *  dùng: xác zombie trong quận + mở modal loot. */
  corpse?: CorpseInteractHost;
  /** Alarm [E] host (pillar2_3d.ts, S6c2) — chỉ entry 'alarm'
   *  dùng: báo động đang hú trong nhà + tắt báo động. */
  alarm?: AlarmInteractHost;
  /** Sheet-rope [E] host (sheetrope3d.ts) — chỉ entry 'sheet-rope'
   *  dùng: dây thừng ga đã gắn + đổi tầng + vào nhà ở tầng trên. */
  sheetRope?: SheetRopeInteractHost;
  /** Fuel-pump [E] host (fuel3d.ts) — chỉ entry 'fuel-pump' dùng:
   *  trạm xăng quận hiện tại + bể còn lại + điện để bơm. */
  fuel?: FuelInteractHost;
  /** Survivor [E] host (survivor3d.ts) — chỉ entry 'survivor'
   *  dùng: điểm hẹn đổi đồ của nhóm người sống sót + đổi đồ. */
  survivor?: SurvivorInteractHost;
  /** Fire-douse [E] host (fire3d.ts) — chỉ entry 'fire-douse'
   *  dùng: nhà đang cháy gần nhất + dội nước dập lửa. */
  fire?: FireInteractHost;
  /** Market [E] host (market3d.ts, đợt 4) — chỉ entry 'market'
   *  dùng: chợ phiên cuối tuần ở Hồ Gươm + nhiệm vụ chợ. */
  market?: MarketInteractHost;
  /** Black-market [E] host (blackmarket3d.ts, đợt 5) — chỉ entry
   *  'blackmarket' dùng: chợ đen ban đêm ở Ga Hà Nội + chặn đường. */
  blackmarket?: BlackMarketInteractHost;
  /** Boil-water [E] host (boilwater3d.ts) — chỉ entry 'barrel-fill'
   *  + 'scoop-water' dùng: múc chai nước từ thùng / múc nước hồ. */
  boilWater?: BoilWaterInteractHost;
  /** Preserve [E] host (preserve3d.ts) — chỉ entry 'drying-rack'
   *  dùng: đặt giá phơi / treo đồ / thu hoạch đồ khô. */
  preserve?: PreserveInteractHost;
  /** Traps2 [E] host (traps23d.ts, đợt 6) — chỉ entry 'spike-pit'
   *  + 'electric-fence' dùng: đặt hố gai / hàng rào điện + báo
   *  trạng thái (độ bền hố, có điện/mất điện của rào). */
  traps2?: Traps2InteractHost;
  /** TV [E] host (moodstats3d.ts, đợt 16) — chỉ entry 'tv' dùng:
   *  tivi gần nhất + phiên xem đang chạy. */
  tv?: TvInteractHost;
  /** Trunk [E] host (trunkloot3d.ts, đợt 22) — chỉ entry 'trunkloot'
   *  dùng: xe đỗ gần nhất + mở modal loot cốp. */
  trunk?: TrunkInteractHost;
  /** Trash-bin [E] host (trashloot3d.ts, đợt 25) — chỉ entry
   *  'trashloot' dùng: thùng rác gần nhất + mở modal loot thùng. */
  trash?: TrashInteractHost;
  /** Interior-prop [E] host (interiorloot3d.ts, đợt 23) — chỉ entry
   *  'interiorprop' dùng: đồ nhỏ loot được gần nhất trong nhà đang
   *  đứng + lấy đồ + rebuild mesh nhà đó. */
  prop?: InteriorPropInteractHost;
}

export type InteractGroup =
  | 'outdoor-spot'
  | 'companion'
  | 'shelter'
  | 'container'
  | 'door'
  | 'placed'
  | 'terrain';

export interface InteractEntry {
  id: string;
  /** Thứ tự ưu tiên: số càng nhỏ càng thắng. Slot cũ × 10 để
   *  chèn entry mới giữa 2 slot cũ mà không cần đánh số lại. */
  priority: number;
  group: InteractGroup;
  /** Bán kính tương tác (m) — thông tin cho check/debug; find()
   *  vẫn là nơi quyết định ứng viên có trong tầm hay không. */
  radius: number;
  /** Ứng viên gần nhất trong tầm, null nếu không có. Không được
   *  có side effect (resolve chạy mỗi frame cho prompt). */
  find(ctx: InteractCtx): InteractTarget | null;
  /** Text prompt cho ứng viên — null = không hiện prompt (vd
   *  quăng cần khi không gần nước: [E] vẫn toast, prompt trống). */
  prompt(t: InteractTarget, ctx: InteractCtx): string | null;
  /** [E] có xử lý được ứng viên này không (vd: cửa sổ không ván
   *  mà có cầu thang gần thì [E] thuộc về cầu thang). */
  canAct(t: InteractTarget, ctx: InteractCtx): boolean;
  /** Thực hiện hành động (mở modal / đổi state / toast). Nhận ctx
   *  chứa callback đã bind từ main3d — không import main3d. */
  act(t: InteractTarget, ctx: InteractCtx): void;
  /** Chỉ dùng cho band container/door (xem pickBandWinner): các
   *  entry trong band được đánh giá cùng lúc, so dist thật. */
  tieBreak?: 'nearest';
}

export interface ResolvedInteract {
  entry: InteractEntry;
  target: InteractTarget;
}

const ENTRIES: InteractEntry[] = [];

/** Đăng ký 1 entry. Throw khi trùng id hoặc trùng priority —
 *  trùng priority là lỗi cấu hình (2 vật cùng tranh [E] mà
 *  không có thứ tự rõ ràng), phải sửa lúc viết code, không được
 *  lặng lẽ lấy 1 trong 2. */
export function registerInteract(e: InteractEntry): void {
  const dupId = ENTRIES.find((x) => x.id === e.id);
  if (dupId) throw new Error(`interact3d: trùng id '${e.id}'`);
  const dupPri = ENTRIES.find((x) => x.priority === e.priority);
  if (dupPri) throw new Error(`interact3d: trùng priority ${e.priority} ('${e.id}' vs '${dupPri.id}')`);
  ENTRIES.push(e);
  ENTRIES.sort((a, b) => a.priority - b.priority);
}

/** Bảng entry hiện tại, đã sắp theo priority tăng dần. */
export function interactEntries(): readonly InteractEntry[] {
  return ENTRIES;
}

/** Chỉ dùng cho test (check_interact3d.mjs): dọn bảng để mỗi
 *  scenario đăng ký lại từ đầu. Không gọi trong game. */
export function clearInteracts(): void {
  ENTRIES.length = 0;
}

// Band container/door — 4 entry duy nhất có tieBreak 'nearest':
// container (40), supply-crate (45), interiorprop (47), door (50).
// Luật chọn giữ đúng tryInteractE cũ (loop7-build, biến doorFirst):
//  - cửa thắng khi gần hơn tủ (ngang nhau cửa cũng thắng — lối
//    thoát ưu tiên, xem nearestWins) VÀ không xa hơn thùng;
//  - không thì tủ thắng (dù thùng có gần hơn tủ);
//  - không thì thùng thắng; còn lại cửa thắng.
// KHÔNG phải "dist nhỏ nhất thắng" thuần túy — tủ luôn thắng
// thùng khi cửa không phải gần nhất.
// Đợt 24: đồ nhỏ (interiorprop, 47) thách đấu người thắng cũ
// bằng khoảng cách thật — gần hơn thì thắng, ngang nhau thì người
// thắng cũ giữ (cửa ra ưu tiên). Luật doorFirst giữa 3 entry cũ
// giữ nguyên từng nhánh; đồ nhỏ chỉ so với người thắng của luật
// đó, không phá thứ tự tủ-thùng-cửa với nhau.
function pickBandWinner(band: ResolvedInteract[]): ResolvedInteract | null {
  if (band.length === 0) return null;
  const byId = (id: string): ResolvedInteract | undefined => band.find((b) => b.entry.id === id);
  const door = byId('door');
  const cont = byId('container');
  const crate = byId('supply-crate');
  const prop = byId('interiorprop');
  // Người thắng cũ theo luật doorFirst (giữ nguyên từng nhánh).
  let legacy: ResolvedInteract | null = null;
  if (door && (!cont || nearestWins(door.target.dist, cont.target.dist) === 'door') && (!crate || door.target.dist <= crate.target.dist)) {
    legacy = door;
  } else if (cont) {
    legacy = cont;
  } else if (crate) {
    legacy = crate;
  } else {
    legacy = door ?? null;
  }
  // Đồ nhỏ thách đấu bằng dist thật: gần hơn thì thắng, ngang
  // nhau thì người thắng cũ giữ. Không có người thắng cũ thì đồ
  // nhỏ thắng một mình.
  if (prop && legacy && prop.target.dist < legacy.target.dist) return prop;
  return legacy ?? prop ?? null;
}

/** Resolve 1 lần, dùng chung cho handler [E] và prompt nổi:
 *  entry đầu tiên (priority thấp nhất) có find() != null &&
 *  canAct() thì thắng. Ngoại lệ duy nhất: band container/door
 *  (priority 40–50) được đánh giá cùng lúc rồi chọn theo luật
 *  doorFirst ở trên — các entry trong band phải đứng liền nhau
 *  trong bảng priority (không có entry ngoài band xen giữa). */
export function resolveInteract(ctx: InteractCtx): ResolvedInteract | null {
  let band: ResolvedInteract[] = [];
  let inBand = false;
  for (const e of ENTRIES) {
    if (e.tieBreak === 'nearest') {
      inBand = true;
      const t = e.find(ctx);
      if (t && e.canAct(t, ctx)) band.push({ entry: e, target: t });
      continue;
    }
    if (inBand) {
      // Đã qua band: band thắng mọi entry sau nó (nó đứng trước
      // chúng); band trống thì tiếp tục như thường.
      const w = pickBandWinner(band);
      if (w) return w;
      inBand = false;
      band = [];
    }
    const t = e.find(ctx);
    if (t && e.canAct(t, ctx)) return { entry: e, target: t };
  }
  // Band ở cuối bảng (không còn entry nào sau nó).
  if (band.length > 0) return pickBandWinner(band);
  return null;
}

/** Prompt nổi: resolve 1 lần (cùng resolve với handler), trả
 *  text của entry thắng — null thì trả '' (không hiện prompt).
 *  Ngoại lệ duy nhất: đang câu thì luôn hiện tiến độ câu, ghi đè
 *  mọi prompt khác (hành vi cũ trong animate — prompt "Đang câu"
 *  thắng cả thương nhân/NPC đứng cạnh, còn handler thì [E] vẫn
 *  theo thứ tự slot 6). */
export function interactPrompt(ctx: InteractCtx): string {
  if (ctx.fishing) {
    const pct = Math.min(99, Math.floor(((ctx.nowMs - ctx.fishing.startedAt) / ctx.fishing.waitMs) * 100));
    return `🎣 Đang câu... ${pct}% — đứng yên!`;
  }
  const r = resolveInteract(ctx);
  if (!r) return '';
  return r.entry.prompt(r.target, ctx) ?? '';
}
