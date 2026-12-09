// Entry point for the UI-đợt-8 toastlog node self-check: re-exports only
// what check_toastlog3d.mjs needs (toastlog3d.ts is pure — no THREE/DOM;
// the live context + modal wiring live in main3d.ts).
export {
  CRITICAL_TOAST_PATTERNS,
  TOAST_CRITICAL_MS,
  TOAST_FADE_OUT_MS,
  TOAST_HINT_MS,
  TOAST_LEVEL_CLASS,
  TOAST_LEVEL_LABEL,
  TOAST_LOG_MAX,
  TOAST_LOW_HP_BELOW,
  TOAST_LOW_HP_RESET_AT,
  TOAST_MAX_VISIBLE,
  TOAST_NORMAL_MS,
  classifyToast,
  formatToastLogStamp,
  pushToastLog,
  toastLifetimeMs,
} from '../src/renderer3d/toastlog3d';
export type { ToastLevel, ToastLogEntry } from '../src/renderer3d/toastlog3d';
