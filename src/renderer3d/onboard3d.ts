// Onboarding theo ngữ cảnh kiểu Project Zomboid (UI đợt 10) —
// gợi ý 1 câu khi lần đầu gặp 1 tính năng, hiện qua toast mức
// 'hint' (5s, viền vàng) + ghi vào nhật ký [J] như mọi toast khác.
// CHỈ đổi hiển thị: không đổi logic game của 10 tính năng, không
// thêm hệ UI mới. Mỗi hint hiện đúng 1 lần mỗi nhân vật: cờ lưu
// save qua fragment 'onboard' (field optional `hintsShown`, không
// bump v5 — save cũ không có thì hiện lại đủ 10 hint).
// Module thuần, không THREE/DOM. Thời gian sống của toast lấy từ
// toastlog3d (TOAST_HINT_MS) để 1 chỗ quyết.
import { registerSaveFragment, type SaveCtx } from './save3d';
import { TOAST_HINT_MS } from './toastlog3d';

/** 10 gợi ý lần đầu — đúng thứ tự hiện trong registry. */
export type OnboardHintId =
  | 'vehicle'
  | 'gun'
  | 'radio'
  | 'market'
  | 'cold'
  | 'generator'
  | 'animal'
  | 'horde'
  | 'craft'
  | 'fishing';

export const ONBOARD_HINT_IDS: readonly OnboardHintId[] = [
  'vehicle',
  'gun',
  'radio',
  'market',
  'cold',
  'generator',
  'animal',
  'horde',
  'craft',
  'fishing',
];

/** Câu gợi ý từng hint — 1 câu ngắn tiếng Việt, đọc được trong 5s
 *  (tối đa ~110 ký tự), bắt đầu bằng 💡 để nhận ra ngay là gợi ý
 *  chứ không phải cảnh báo. Nội dung theo đúng cơ chế game thật
 *  (không bịa số liệu ngoài code): chợ phiên cuối tuần 07:00–17:00
 *  giá −10% (market3d), đài phát 06:00/18:00 (radio3d), máy phát
 *  cấp điện khi lưới cắt (power3d), giun đào được từ đất ruộng/vườn
 *  (farming3d), ho kéo zombie + trà hạ sốt chữa cảm (cold3d). */
export const ONBOARD_HINTS: Record<OnboardHintId, string> = {
  vehicle: '💡 Lần đầu gặp xe — đứng sát xe bấm [E]: lái xe, mở cốp, đổ xăng. Hết xăng giữa đường thì xe chết máy.',
  gun: '💡 Lần đầu cầm súng — tiếng nổ kéo zombie từ xa, bắn từng phát tiết kiệm đạn; hết đạn/kẹt thì bấm [R].',
  radio: '💡 Đài radio — nghe lúc 06:00 và 18:00 để biết dự báo thời tiết và nhiệm vụ cứu trợ; pin hết thì thay pin.',
  market: '💡 Chợ phiên Hồ Gươm — chỉ mở cuối tuần 07:00–17:00, giá rẻ hơn 10%, có nhiệm vụ của Bà Hai.',
  cold: '💡 Bị cảm lạnh — ho sẽ kéo zombie tới; uống trà hạ sốt cho khỏi, giữ ấm và tránh mưa.',
  generator: '💡 Máy phát điện — đặt gần nhà, đổ xăng để có điện khi lưới cắt; máy phát ồn, kéo zombie tới.',
  animal: '💡 Thú hoang — cho đồ ăn để thuần làm bạn đồng hành; thú thuần đói dần sẽ bỏ đi, nhớ cho ăn.',
  horde: '💡 Bầy zombie đông — đừng đánh trực diện khi bị vây; chạy, lén lút hoặc dụ chúng đi chỗ khác.',
  craft: '💡 Chế tạo [C] — xem công thức theo nguyên liệu trong túi; chế đồ cần cấp Chế tạo đủ cao.',
  fishing: '💡 Câu cá — đứng sát bờ hồ bấm [E] để quăng cần; cần Giun làm mồi, đào đất ruộng/vườn để kiếm giun.',
};

/** Đợt 18 — text gợi ý theo thiết bị: chỉ hint súng nhắc phím [R]
 *  nên cảm ứng cần câu khác (không có phím [R] để bấm); các hint khác
 *  không nhắc phím nên giữ nguyên. Câu cảm ứng cũng ≤110 ký tự, bắt
 *  đầu bằng 💡 như mọi hint (xem check_onboard3d). */
export function onboardHintText(id: OnboardHintId, isTouch: boolean): string {
  if (id === 'gun' && isTouch) return '💡 Lần đầu cầm súng — bắn từng phát tiết kiệm đạn; hết đạn/kẹt thì chạm giữ hàng súng để nạp đạn / gỡ kẹt.';
  return ONBOARD_HINTS[id];
}

/** Thời gian sống của toast gợi ý (ms) — lấy từ toastlog3d, 1 chỗ
 *  quyết, dài hơn toast thường 2450ms để đọc kịp 1 câu. */
export const ONBOARD_HINT_MS = TOAST_HINT_MS;

/** Bán kính kích hoạt gợi ý theo vị trí (mét): xe 6m (prompt [E]
 *  xe là 4,2m — gợi ý hiện sớm hơn 1 nhịp), máy phát 8m, thú hoang
 *  10m, chợ 30m (khu chợ rộng), bầy zombie đếm trong 30m. */
export const ONBOARD_VEHICLE_RADIUS_M = 6;
export const ONBOARD_GENERATOR_RADIUS_M = 8;
export const ONBOARD_ANIMAL_RADIUS_M = 10;
export const ONBOARD_MARKET_RADIUS_M = 30;
export const ONBOARD_HORDE_RADIUS_M = 30;
/** Bầy zombie = từ 5 con trở lên trong vòng 30m. */
export const ONBOARD_HORDE_MIN_COUNT = 5;
/** Kiểm tra gợi ý theo vị trí tối đa mỗi 1s (wall-clock) — syncHud
 *  chạy mỗi khung hình nên không throttle sẽ đếm zombie 250 con
 *  mỗi frame. */
export const ONBOARD_CHECK_THROTTLE_MS = 1000;

/** Validate cờ đã hiện từ save: chỉ giữ id hợp lệ, bỏ trùng, giữ
 *  thứ tự. Save cũ (không có field) và save hỏng đều về []. */
export function sanitizeHintsShown(raw: unknown): OnboardHintId[] {
  if (!Array.isArray(raw)) return [];
  const out: OnboardHintId[] = [];
  for (const v of raw) {
    if (typeof v === 'string' && (ONBOARD_HINT_IDS as readonly string[]).includes(v) && !out.includes(v as OnboardHintId)) {
      out.push(v as OnboardHintId);
    }
  }
  return out;
}

/** Hint đã hiện chưa? */
export function isHintShown(shown: readonly OnboardHintId[], id: OnboardHintId): boolean {
  return shown.includes(id);
}

/** Có nên hiện hint không = chưa hiện lần nào. */
export function shouldShowHint(shown: readonly OnboardHintId[], id: OnboardHintId): boolean {
  return !isHintShown(shown, id);
}

/** Đánh dấu hint đã hiện — trả mảng mới, không mutate đầu vào;
 *  hiện rồi thì trả nguyên mảng cũ (không nhân đôi). */
export function markHintShown(shown: readonly OnboardHintId[], id: OnboardHintId): OnboardHintId[] {
  return isHintShown(shown, id) ? [...shown] : [...shown, id];
}

/** Điểm (x, z) có trong vòng r mét quanh người chơi không? */
export function withinRadius(px: number, pz: number, x: number, z: number, r: number): boolean {
  const dx = x - px;
  const dz = z - pz;
  return dx * dx + dz * dz <= r * r;
}

/** Đếm có bao nhiêu điểm trong vòng r mét quanh người chơi. */
export function countWithinRadius(points: readonly { x: number; z: number }[], px: number, pz: number, r: number): number {
  let n = 0;
  for (const p of points) if (withinRadius(px, pz, p.x, p.z, r)) n++;
  return n;
}

/** Đủ đông để gọi là bầy zombie chưa? */
export function isHorde(countWithin30m: number): boolean {
  return countWithin30m >= ONBOARD_HORDE_MIN_COUNT;
}

/** Save host (main3d.ts binds cờ hiện tại). */
export interface OnboardSaveHost {
  hintsShown(): OnboardHintId[];
  setHintsShown(ids: OnboardHintId[]): void;
}

export function registerOnboardSave(): void {
  registerSaveFragment({
    id: 'onboard', keys: ['hintsShown'], phase: 'main',
    save: (ctx: SaveCtx) => ({ hintsShown: [...ctx.onboard!.hintsShown()] }),
    restore: (data, ctx) => {
      ctx.onboard!.setHintsShown(sanitizeHintsShown(data.hintsShown));
    },
  });
}
