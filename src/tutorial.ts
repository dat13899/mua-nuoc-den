// tutorial.ts — Nhiệm vụ mở đầu 5 bước cho người mới (B5).
// Pure TypeScript (không kéo Phaser runtime) để check Node đọc được.
//
// Vấn đề: game trước đây không có hướng dẫn tân thủ — chỉ 1 dòng
// hint bar; milestones (src/metaEvents.ts) chỉ là thành tích, không
// hướng dẫn làm gì đầu tiên. Module này chỉ giữ TRẠNG THÁI bước +
// điều kiện xong từng bước; MapScene nối các sự kiện game thật vào
// (mở cửa / lấy đồ / ăn / chắn ván / ngủ) — không viết lại logic game.
//
// Luật thứ tự: chỉ bước HIỆN TẠI mới tick được; làm trước bước sau
// (vd ăn trước khi mở cửa) thì sự kiện đó bị bỏ qua, phải làm lại
// khi tới bước. Xong cả 5 → completed, panel ẩn hẳn, không hiện lại.

export type TutorialStepId = 'open_door' | 'loot' | 'eat' | 'barricade' | 'sleep';

export interface TutorialStepDef {
  id: TutorialStepId;
  /** Tiêu đề ngắn hiện trên panel. */
  title: string;
  /** Mã phím mặc định gợi ý (MapScene đổi sang nhãn phím đã rebind). */
  keyCodes: string[];
  /** Gợi ý 1 dòng cho bước hiện tại. */
  hint: string;
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'open_door',
    title: 'Mở cửa nhà gần nhất',
    keyCodes: ['E'],
    hint: 'Đi tới cửa nhà rồi bấm E để mở cửa vào trong.',
  },
  {
    id: 'loot',
    title: 'Lục tủ, lấy đồ',
    keyCodes: ['E', 'ENTER'],
    hint: 'Bấm E trước tủ đồ để mở, rồi Enter để lấy đồ vào túi.',
  },
  {
    id: 'eat',
    title: 'Ăn đồ trong túi',
    keyCodes: ['ONE'],
    hint: 'Bấm 1 để ăn nhanh khi đói — đừng để đói cạn máu.',
  },
  {
    id: 'barricade',
    title: 'Đóng ván chắn cửa',
    keyCodes: ['Z'],
    hint: 'Đứng gần cửa, cần búa + ván + đinh, bấm Z để đóng ván.',
  },
  {
    id: 'sleep',
    title: 'Ngủ khi mệt',
    keyCodes: [],
    hint: 'Khi mệt, tới gần giường rồi bấm E để ngủ qua đêm.',
  },
];

/** Trạng thái tutorial của 1 run — lưu trong save (RunSave.tutorial). */
export interface TutorialState {
  /** Các bước đã xong, theo đúng thứ tự TUTORIAL_STEPS. */
  done: TutorialStepId[];
  /** true khi đã xong cả 5 (panel ẩn hẳn) hoặc run không dùng tutorial. */
  completed: boolean;
  /** false = không hiện panel (save cũ / đã xong). */
  active: boolean;
}

/** Run mới: tutorial bật, chưa xong bước nào. */
export function freshTutorialState(): TutorialState {
  return { done: [], completed: false, active: true };
}

/** Run đã xong / không dùng tutorial: không hiện panel bao giờ nữa. */
export function finishedTutorialState(): TutorialState {
  return { done: [...TUTORIAL_STEPS.map((s) => s.id)], completed: true, active: false };
}

/** Bước hiện tại cần làm, hoặc null khi đã xong / không active. */
export function tutorialCurrentStep(state: TutorialState): TutorialStepDef | null {
  if (!state.active || state.completed) return null;
  return TUTORIAL_STEPS[state.done.length] ?? null;
}

/**
 * Đánh dấu 1 bước xong — CHỈ khi đó đúng là bước hiện tại (xem luật
 * thứ tự ở đầu file). Trả về state mới (không mutate state cũ).
 * Xong bước cuối thì completed = true, active = false (ẩn hẳn).
 */
export function completeTutorialStep(state: TutorialState, id: TutorialStepId): TutorialState {
  const cur = tutorialCurrentStep(state);
  if (!cur || cur.id !== id) return state;
  const done = [...state.done, id];
  const completed = done.length >= TUTORIAL_STEPS.length;
  return { done, completed, active: !completed };
}

/** Bước này đã tick chưa (để vẽ dấu ✓). */
export function isTutorialStepDone(state: TutorialState, id: TutorialStepId): boolean {
  return state.done.includes(id);
}

/** Số bước đã xong (0–5) — để hiện "2/5" trên panel. */
export function tutorialProgress(state: TutorialState): number {
  return state.done.length;
}

/** Dữ liệu lưu vào save: chỉ done + completed (active suy ra lại). */
export function tutorialSaveData(state: TutorialState): { done: TutorialStepId[]; completed: boolean } {
  return { done: [...state.done], completed: state.completed };
}

/**
 * Khôi phục từ save. Save CŨ (không có trường tutorial) → coi như
 * run đã qua giai đoạn tân thủ: KHÔNG hiện tutorial (finished),
 * đúng yêu cầu "không hiện lại khi load save cũ đã qua bước".
 * Save mới có trường tutorial thì khôi phục đúng tiến độ dở dang.
 */
export function tutorialFromSave(
  saved: { done?: string[]; completed?: boolean } | undefined,
): TutorialState {
  if (!saved) return finishedTutorialState();
  const done = (saved.done ?? []).filter((id): id is TutorialStepId =>
    TUTORIAL_STEPS.some((s) => s.id === id),
  );
  // Chỉ giữ tiền tố đúng thứ tự (save tay sửa / lỗi không làm lệch bước).
  const prefix: TutorialStepId[] = [];
  for (const step of TUTORIAL_STEPS) {
    if (done.includes(step.id)) prefix.push(step.id);
    else break;
  }
  const completed = saved.completed === true || prefix.length >= TUTORIAL_STEPS.length;
  return { done: prefix, completed, active: !completed };
}

// ---------------------------------------------------------------------------
// Gợi ý nghề cho người mới (màn tạo nhân vật)
// ---------------------------------------------------------------------------

/**
 * Nghề dễ sống nhất cho người mới, theo số liệu nghề hiện có
 * (src/skills.ts OCCUPATIONS):
 * - Cảnh sát: TỔNG 5 điểm kỹ năng khởi đầu (cao nhất — các nghề khác
 *   chỉ 3), DUY NHẤT có Ngắm bắn 1 + Nạp đạn 1, lại có gậy; mọi nhân
 *   vật mới đều bắt đầu với súng lục 9mm (GĐ82) nên kỹ năng súng này
 *   dùng được ngay từ phút đầu — giao tranh đầu game là nguyên nhân
 *   chết sớm nhất.
 * - Thợ mộc: Mộc 3 + búa + cưa sẵn — nghề DUY NHẤT bắt đầu đã có búa,
 *   tức làm được ngay bước 4 tutorial (đóng ván chắn cửa, cần búa).
 */
export const BEGINNER_OCCUPATION_IDS = ['police', 'carpenter'] as const;

export const BEGINNER_OCCUPATION_TIP =
  'Người mới nên chọn: Cảnh sát (Ngắm bắn/Nạp đạn 1, có súng lục + gậy) hoặc Thợ mộc (Mộc 3 + búa, đóng ván sớm).';
