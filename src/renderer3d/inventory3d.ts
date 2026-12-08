// Túi đồ 3D (S10a — bước con đầu tiên của S10 Sim context).
// Thuần (không THREE/DOM, không Math.random): mảng stack + 5 hàm
// countItem/addItem/removeItem/totalWeight/recalcMaxWeight + bộ đồ
// khởi đầu, dời nguyên vẹn từ main3d.ts. Mọi thứ thuộc về thế giới
// game (state.equippedId/maxWeight/traits, spoil clock, radio,
// quần áo đang mặc) đi qua InventoryHost — module không import
// main3d, main3d giữ 1 instance + 5 wrapper mỏng cùng tên cho mọi
// call site cũ (258 chỗ gọi không đổi).
import { effMaxWeightKg, LEATHER_POUCH_BONUS_KG } from './hidecraft3d';

export interface InvStack { id: string; qty: number; }

/** Định nghĩa món tối thiểu túi đồ cần: cân nặng + loại + tên.
 *  ITEMS trong main3d.ts thỏa interface này (ItemDef có đủ 3 field). */
export interface InventoryItemDef {
  weight: number;
  kind?: string;
  name: string;
}

/** Những gì túi đồ cần từ thế giới game. Getter phải đọc state
 *  sống lúc gọi (host tạo 1 lần ở boot, gọi xuyên suốt ván chơi). */
export interface InventoryHost {
  /** Catalog món (ITEMS). */
  items: Record<string, InventoryItemDef>;
  getMaxWeight(): number;
  setMaxWeight(kg: number): void;
  hasStrong(): boolean;
  hasWeak(): boolean;
  /** Cấp Sức mạnh — sức chứa +1 kg / cấp trên 1 (đợt 3, exercise3d). */
  strengthLevel(): number;
  getEquippedId(): string | null;
  setEquippedId(id: string | null): void;
  /** Món vừa vào túi lần đầu — spoil clock (cooking3d). */
  onAcquire(id: string): void;
  /** Món cuối cùng rời túi — xóa spoil clock, tắt radio, tháo
   *  quần áo đang mặc nếu là món đó. */
  onLastRemoved(id: string): void;
  /** Nhặt vượt trần — toast số kg sẽ có sau khi nhặt. */
  onOverweight(name: string, qty: number, weight: number, currentKg: number, cap: number): void;
}

export class Inventory3D {
  readonly stacks: InvStack[] = [];

  constructor(private readonly host: InventoryHost) {}

  count(id: string): number {
    return this.stacks.find((s) => s.id === id)?.qty ?? 0;
  }

  totalWeight(): number {
    return this.stacks.reduce((s, st) => s + (this.host.items[st.id]?.weight ?? 0.2) * st.qty, 0);
  }

  /** loop9-hidecraft: sức chứa tối đa hiệu dụng — cơ bản 12 kg +
   *  trait Khỏe mạnh +4 / Thể trạng yếu −2 + bao da +4 khi mang
   *  trong túi (chỉ 1 bao có tác dụng). Gọi lại sau mỗi lần túi
   *  đổi đồ, vì bao da có thể được chế ra, nhặt lên hay dùng hết
   *  bất cứ lúc nào. */
  recalcMaxWeight(): void {
    this.host.setMaxWeight(effMaxWeightKg(
      this.host.hasStrong(),
      this.host.hasWeak(),
      this.count('leather_pouch') > 0,
      this.host.strengthLevel(),
    ));
  }

  add(id: string, qty = 1): boolean {
    const def = this.host.items[id];
    if (!def || qty <= 0) return false;
    // loop9-hidecraft: bao da đầu tiên tự nâng sức chứa (+4 kg) nên
    // được tính vào trần TRƯỚC khi kiểm nặng — túi đang 12/12 kg vẫn
    // nhặt được bao da (12,4 kg <= 16 kg), bao thứ hai thì không.
    const cap = id === 'leather_pouch' && this.count('leather_pouch') === 0
      ? this.host.getMaxWeight() + LEATHER_POUCH_BONUS_KG : this.host.getMaxWeight();
    if (this.totalWeight() + def.weight * qty > cap + 0.01) {
      // loop10-feedback (c): toast hiện SỐ KG SẼ CÓ sau khi nhặt món
      // này — con số đó vượt trần thật (vd 12.6/12.0 kg), không còn
      // hiện số kg hiện tại (vd 8.6/12.0 kg) khiến cảnh báo trông như
      // hiện cả khi chưa quá giới hạn. Điều kiện chặn không đổi:
      // vừa đúng giới hạn (<= cap + 0.01) vẫn nhặt được.
      this.host.onOverweight(def.name, qty, def.weight, this.totalWeight(), cap);
      return false;
    }
    const ex = this.stacks.find((s) => s.id === id);
    if (ex) ex.qty += qty;
    else this.stacks.push({ id, qty });
    // loop2-cooking: spoil clock starts the day a perishable first
    // lands in the bag (stack merges keep the oldest day).
    this.host.onAcquire(id);
    if (def.kind === 'weapon' && !this.host.getEquippedId()) this.host.setEquippedId(id);
    this.recalcMaxWeight();
    return true;
  }

  remove(id: string, qty = 1): boolean {
    const idx = this.stacks.findIndex((s) => s.id === id);
    if (idx < 0 || this.stacks[idx].qty < qty) return false;
    this.stacks[idx].qty -= qty;
    if (this.stacks[idx].qty <= 0) {
      this.stacks.splice(idx, 1);
      if (this.host.getEquippedId() === id) this.host.setEquippedId(null);
      // loop2-cooking: last of a spoilable leaves the bag — its spoil
      // clock goes with it (a fresh stack starts fresh).
      // loop12-A3: vứt món quần áo cuối cùng đang mặc thì tự tháo
      // khỏi slot (không để slot trỏ tới món không còn trong túi).
      // loop4-radio-on: radio cuối cùng rời túi (vứt/cất cốp) thì đài
      // tắt theo — không để listening=true kẹt lại rồi tự bật khi
      // nhặt được radio khác (HUD/modal cũng hết lệch trạng thái).
      this.host.onLastRemoved(id);
    }
    // loop9-hidecraft: vứt/mất bao da thì sức chứa tụt lại ngay.
    this.recalcMaxWeight();
    return true;
  }

  /** Dọn sạch túi (nhân vật mới / setup autotest). */
  clear(): void {
    this.stacks.length = 0;
  }

  /** Thay toàn bộ túi bằng stack từ save (loadZone restore) — giữ
   *  nguyên tham chiếu mảng để mọi chỗ đang giữ `stacks` vẫn thấy. */
  replace(stacks: InvStack[]): void {
    this.stacks.length = 0;
    this.stacks.push(...stacks);
  }
}

// --- Bộ đồ khởi đầu (loop11-starter) ---------------------------------------
// BỘ ĐỒ KHỞI ĐẦU CHUNG (port 2D GĐ82, MapScene.ts create): MỌI nhân
// vật mới đều có bộ này TRÊN CÙNG kit nghề.
// Ánh xạ đạn: 2D có cơ chế băng đạn (pistol.ammo = 15 trong súng +
// 15 viên rời trong túi); 3D KHÔNG có băng đạn — mỗi phát bắn trừ
// 1 ammo9 trong túi — nên 15 + 15 gộp thành 30 viên ammo9 trong túi,
// cùng tổng 30 phát bắn.
// Trọng lượng (theo ITEMS 3D): katana 1,4 + pistol 1,2 + ammo9
// 30×0,03 = 0,9 + canned 0,6 + water 0,5 + flashlight 0,4 = 5,0 kg.
// Kit nghề nặng nhất là thợ cơ khí 4,4 kg nên tổng nặng nhất 9,4 kg
// < 10 kg (trần yếu nhất: Weak −2 kg) — add chặn vượt trần nên tổng
// vượt là mất đồ lúc tạo nhân vật (xem check_starter3d.mjs). Katana
// đứng ĐẦU để add tự cầm vũ khí đầu tiên (equippedId) — khớp 2D
// (equippedWeapon = katana).
export const UNIVERSAL_START: { id: string; qty: number }[] = [
  { id: 'katana', qty: 1 },
  { id: 'pistol', qty: 1 },
  { id: 'ammo9', qty: 30 },
  { id: 'canned_food', qty: 1 },
  { id: 'water_bottle', qty: 1 },
  { id: 'flashlight', qty: 1 },
];

/** Cấp đồ nhân vật mới: bộ chung TRƯỚC kit nghề — katana đứng đầu
 *  nên tự thành vũ khí đang cầm; kit nghề cộng thêm trên cùng
 *  (công an/thợ cơ khí đã gọn lại trong OCCUPATIONS để tổng không
 *  vượt trần Weak 10 kg). */
export function grantStarterKit(inv: Inventory3D, occStart: { id: string; qty: number }[]): void {
  for (const s of UNIVERSAL_START) inv.add(s.id, s.qty);
  for (const s of occStart) inv.add(s.id, s.qty);
}
