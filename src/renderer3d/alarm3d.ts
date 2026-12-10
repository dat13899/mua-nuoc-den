// Đồng hồ báo thức (đánh thức lúc ngủ) kiểu Project Zomboid —
// dời y nguyên từ src/press.ts (GĐ62) sang module 3D để bundle 3D
// không còn kéo press.ts (và qua đó items.ts) vào nữa. Logic + số
// liệu giữ nguyên 100%, không đổi luật game.
// Pure TypeScript (không THREE, không DOM) để node-check được.
//
// Zomboid grounding (B42, projectzom.com/alarms, B42.22): alarm
// clocks and digital watches have a settable alarm, and "The alarm
// also wakes you." Người chơi chọn giờ dậy 04:00–10:00 lúc đi ngủ
// và dậy đúng giờ đó kể cả khi còn mệt. Chuông kêu là noise 15m —
// zombie nghe thấy. Zomboid sleep bounds: never less than 3 hours,
// never more than 16 hours asleep.

/** Alarm clock: settable wake-hour range (brief; default = the game's 07:00 wakeHour). */
export const ALARM_HOUR_MIN = 4;
export const ALARM_HOUR_MAX = 10;

/** Zomboid sleep bounds: never < 3h, never > 16h asleep. */
export const ALARM_MIN_SLEEP_MIN = 3 * 60;
export const ALARM_MAX_SLEEP_MIN = 16 * 60;

/**
 * Absolute in-game minutes to wake at when sleeping at night with an
 * alarm set to `alarmHour` (04:00–10:00, clamped). The next occurrence
 * of that hour, pushed to the following day if it is less than 3h away
 * and clamped to 16h away (Zomboid's sleep bounds — see header).
 * Daytime naps ignore the alarm (the scene falls back to sleepWakeAt).
 */
export function alarmWakeAt(clockMin: number, alarmHour: number): number {
  const h = Math.max(ALARM_HOUR_MIN, Math.min(ALARM_HOUR_MAX, Math.floor(alarmHour)));
  const day = Math.floor(clockMin / 1440);
  let target = day * 1440 + h * 60;
  if (target <= clockMin) target += 1440;
  if (target - clockMin < ALARM_MIN_SLEEP_MIN) target += 1440;
  if (target - clockMin > ALARM_MAX_SLEEP_MIN) target = clockMin + ALARM_MAX_SLEEP_MIN;
  return target;
}
