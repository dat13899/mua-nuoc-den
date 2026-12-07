// Unified screen-space UI layout (uiux-hud).
//
// THE PROBLEM
// -----------
// Every HUD/panel element is a scrollFactor(0) object, but the camera zoom
// STILL scales it about the viewport centre (screen = zoom*(P-centre)+
// centre). The old code fixed POSITIONS through screenToUiPoint, but the
// SIZES stayed zoom-scaled: at the default zoom 0.75 every panel rendered
// 25% smaller than its rect (and the skills panel, whose children sit at
// absolute screen coords, also drifted). Panels were "fixed" with
// fitPanelRect, which shrinks text below the 14px readability floor on
// short screens instead of reflowing content. And the top-left HUD grew
// one giant block (~600px wide weather line) that broke the touch
// exclusion zones in src/touch.ts (top-left zone is 360px wide).
//
// THE SYSTEM (one source of truth, pure — no Phaser import)
// ---------------------------------------------------------
// 1. A UI scale from the screen size, anchored on the design target
//    1396x881 (the user's real viewport). The scale drives FREE-FLOATING
//    text (HUD / hint / notice) and margins — never below the 14px
//    readability floor, never above 1.25x. It deliberately does NOT
//    scale fixed-width containers: a 360px stats panel or a 720px
//    inventory panel already fits every landscape width, and shrinking
//    them would shrink their 14px text. Instead, heights adapt by
//    CONTENT REFLOW: fewer visible rows (inventory), pixel scroll
//    (craft / health wounds), two columns (skills), vertical scroll
//    (creation screen).
// 2. The HUD is split into clusters, Zomboid-style:
//    - world cluster (top-left): location+clock, street, weather,
//      wetness/body-temp, power/water, radio, gun, driving. Every line
//      is short by construction (<= 340px of text at 15px) so the
//      cluster stays inside the 360px touch zone.
//    - survival cluster (top-right): the 4 bars + info lines, with a
//      severity colour when a stat is critical.
//    - context strip (bottom-centre, above the hint bar, desktop only):
//      the `> E:` / `> F:` / barricade / placing / inside / sneak /
//      panic lines that used to bloat the top-left block. Touch hides
//      it — the pills ARE the touch prompts.
//    - hint bar (bottom-centre): full on wide screens, a compact
//      variant under 1100px so it never clips.
// 3. Zoom independence: every screen-space object is placed at
//    screenToUiPoint(S) with scale 1/zoom (the transform is mirrored
//    here as uiRenderPos/screenToUiPoint so the check can prove the
//    rendered rect equals the intended screen rect at any zoom).
//    MapScene applies it centrally in layoutDimOverlays() every frame.
//
// Pure module: no Phaser runtime import, so the node self-check can
// bundle it via scripts/check-entry.ts. Run: node scripts/check_uiux.mjs
import { SKILLS_ROW_H, UI_MIN_FONT_PX, estimateTextWidth } from './ui';
import { OCCUPATIONS, TRAITS, PANIC } from './skills';
// GĐ83: rust label + HUD threshold for the driving lines.
import { RUST_HUD_SHOW_AT, rustLabel } from './carrust';

/** Design target — the viewport the UI was laid out for. */
export const UI_REF_W = 1396;
export const UI_REF_H = 881;
/** UI scale clamps: below 0.7 the layout would crush text; above 1.25
 *  it would bloat. Phones land on the 0.7 floor (their short side is
 *  ~44% of the reference), desktops sit at 1.0-1.14. */
export const UI_SCALE_MIN = 0.7;
export const UI_SCALE_MAX = 1.25;

/** Layout scale for a screen: proportional to the smaller axis vs the
 *  reference, clamped. 1396x881 -> 1.0, 1920x1000 -> ~1.14, 844x390
 *  and 390x844 -> 0.7 (the floor). */
export function uiScaleFor(W: number, H: number): number {
  return Math.min(UI_SCALE_MAX, Math.max(UI_SCALE_MIN, Math.min(W / UI_REF_W, H / UI_REF_H)));
}

/** Font size for free-floating UI text: scales with the screen, but
 *  never below the 14px readability floor (the standing rule). */
export function uiFontPx(basePx: number, scale: number): number {
  return Math.max(UI_MIN_FONT_PX, Math.round(basePx * scale));
}

/** Screen margin (px) — grows slightly with the scale, never under 8. */
export function uiMargin(scale: number): number {
  return Math.max(8, Math.round(10 * scale));
}

/** Line height for a font size (Phaser Text measures ~1.2x for this
 *  sans stack; the overlap checks use the same factor so a rect is
 *  never drawn smaller than the text it holds). */
export function uiLineH(fontPx: number): number {
  return Math.ceil(fontPx * 1.2);
}

/** Top-zone budget (screen px): the world + stats clusters must end
 *  above this line so the touch button rows (touch.ts
 *  TOP_PANELS_BOTTOM) never sit on HUD text. Same value, one source. */
export const TOP_ZONE_BOTTOM = 210;
/** Max TEXT width (screen px) of the top-left world cluster: + 20px of
 *  padding it fills the 360px touch exclusion zone exactly. On wide
 *  screens (no touch zone) the cap loosens to 520 so the 40-char road
 *  name fits whole at 17px — the 108-char radio broadcast still
 *  truncates (its full text is shown as a notice when it arrives). */
export const WORLD_CLUSTER_MAX_TEXT_W = 340;
export const WORLD_CLUSTER_MAX_TEXT_W_WIDE = 520;

export function worldMaxTextW(W: number): number {
  return W < 1100 ? WORLD_CLUSTER_MAX_TEXT_W : WORLD_CLUSTER_MAX_TEXT_W_WIDE;
}
export const WORLD_CLUSTER_PAD_X = 10;
export const WORLD_CLUSTER_PAD_Y = 8;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function rectInside(r: Rect, W: number, H: number): boolean {
  return r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;
}

// ---------------------------------------------------------------------------
// Zoom transform (mirror of the Phaser sf=0 render path, see
// check_anchor.mjs): screen = zoom*(P-centre)+centre, so an object
// placed at P = screenToUiPoint(S) with scale 1/zoom renders at screen
// S at true size, at ANY zoom and ANY camera scroll.
// ---------------------------------------------------------------------------
export function uiRenderPos(P: number, zoom: number, size: number): number {
  return zoom * (P - size / 2) + size / 2;
}

export function screenToUiPoint(S: number, zoom: number, size: number): number {
  return (S - size / 2) / zoom + size / 2;
}

/** The screen rect an object renders at when placed at
 *  screenToUiPoint(rect) with scale 1/zoom: exactly rect (<= 1px). */
export function renderedRect(rect: Rect, zoom: number, W: number, H: number): Rect {
  return {
    x: uiRenderPos(screenToUiPoint(rect.x, zoom, W), zoom, W),
    y: uiRenderPos(screenToUiPoint(rect.y, zoom, H), zoom, H),
    w: rect.w,
    h: rect.h,
  };
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------
/** Truncate with '…' so the estimated width fits maxW at fontPx.
 *  Used for the street name (one OSM road is 40 chars) and the radio
 *  broadcast (the helicopter warning is 108 chars) — the full text is
 *  still shown as a notice when it arrives, so nothing is lost. */
export function truncateToWidth(text: string, fontPx: number, maxW: number): string {
  if (estimateTextWidth(text, fontPx) <= maxW) return text;
  let cut = text.length;
  while (cut > 1 && estimateTextWidth(text.slice(0, cut) + '…', fontPx) > maxW) cut--;
  return text.slice(0, cut) + '…';
}

// ---------------------------------------------------------------------------
// Survival-bar severity colours (Zomboid-style: the bar itself turns
// red when the stat is critical, so the danger reads at a glance).
// hunger/thirst drain to 0 (low = bad); fatigue fills to max (high =
// bad); health low = bad. Normal hues are the old per-stat colours.
// ---------------------------------------------------------------------------
export type StatId = 'health' | 'hunger' | 'thirst' | 'fatigue';

export const STAT_NORMAL_COLOR: Record<StatId, number> = {
  health: 0xe04a3a,
  hunger: 0xe08a2a,
  thirst: 0x3a8ad0,
  fatigue: 0x8a7ad0,
};

export function isStatCritical(id: StatId, frac: number): boolean {
  if (id === 'fatigue') return frac > 0.8;
  if (id === 'health') return frac < 0.25;
  return frac < 0.2; // hunger / thirst
}

/** Bar fill colour: the stat's normal hue, or signal red when critical
 *  (health's critical red is brighter than its normal red). */
export function statBarColor(id: StatId, frac: number): number {
  if (!isStatCritical(id, frac)) return STAT_NORMAL_COLOR[id];
  return id === 'health' ? 0xff2211 : 0xe02a1a;
}

// ---------------------------------------------------------------------------
// World cluster (top-left) — short lines by construction
// ---------------------------------------------------------------------------
export interface GunHudData {
  name: string;
  mag: number;
  magSize: number;
  cond: number; // 0..100
  jammed: boolean;
  reserve: number;
}

export interface DrivingHudData {
  name: string;
  kmh: number;
  started: boolean;
  fuel: number;
  fuelCap: number;
  engine: number; // 0..100
  body: number; // 0..100
  flatTires: number;
  // GĐ57: per-part condition — optional so old callers keep working.
  battery?: number; // 0..100 charge
  tireWear?: number; // 0..100 tread
  brakes?: number; // 0..100
  // GĐ72: smashed car window — optional so old callers keep working.
  windowBroken?: boolean;
  // GĐ83: body points lost to rust (0..90) — optional like the rest.
  rust?: number;
  lights: boolean;
}

export interface BikeHudData {
  name: string;
  kmh: number;
  isMotor: boolean;
  fuel: number;
  fuelCap: number;
  body: number; // 0..100
}

export interface WorldHudData {
  /** `Hồ Hoàng Cầu, Hà Nội · Ngày 1 | 09:00` (location + clock — the
   *  clockLabel 'Ban ngày/Đêm' suffix is dropped here: it does not
   *  fit the 340px zone at day 365, and day/night already reads from
   *  the screen itself). */
  locationClock: string;
  street: string; // '' when the player is not near a named road
  weather: string; // WEATHER_NAME
  tempC: number;
  season: string; // SEASON_NAME
  date: string; // `31/12` (no 'Ngày' prefix — it rides in parens on the wet/temp line)
  wetness: number; // 0..100
  bodyTemp: number;
  bodyLabel: string; // '' | 'Lạnh' | 'Hạ thân nhiệt!' | 'Nóng' | 'Say nắng!'
  power: boolean;
  water: boolean;
  radioOn: boolean;
  broadcast: string;
  gun: GunHudData | null;
  driving: DrivingHudData | null;
  /** GĐ19: active two-wheeler (bicycle / Cub 81 / Minsk). */
  bike?: BikeHudData | null;
  /** GĐ17: current building floor index (0 = ground, 1 = Tầng 2...). */
  floor?: number;
}

/** One gun line, compact enough for the 340px zone (the old line was
 *  ~585px when jammed). The name already starts with "Súng", so the
 *  "Súng: " prefix is dropped; when jammed the reserve count is dropped
 *  (you cannot shoot anyway) and the jam + its key take its place. */
export function gunLine(g: GunHudData): string {
  if (g.jammed) return `${g.name} — ${g.mag}/${g.magSize} (${Math.round(g.cond)}%) · KẸT! Bấm R`;
  return `${g.name} — ${g.mag}/${g.magSize} (${Math.round(g.cond)}%) · Dự trữ ${g.reserve}`;
}

/** Driving lines (2, or 3 when flat tires / lights / worn parts need
 * a line). The old single line was ~600px; the driving-keys line is
 * gone entirely (it duplicated the hint bar). */
export function drivingLines(d: DrivingHudData): string[] {
  const out = [
    `Xe: ${d.name} — ${d.kmh} km/h · ${d.started ? 'Máy nổ' : 'Máy tắt'}`,
    `Xăng ${Math.floor(d.fuel)}/${d.fuelCap}L · Động cơ ${Math.round(d.engine)}% · Thân ${Math.round(d.body)}%`,
  ];
  const extra: string[] = [];
  if (d.flatTires > 0) extra.push(`Lốp xì: ${d.flatTires}`);
  // GĐ57: worn parts only get a line when they need attention
  // (below 50%) — a healthy car keeps the 2-line HUD as before.
  if ((d.battery ?? 100) < 50) extra.push(`Ắc-quy ${Math.round(d.battery ?? 0)}%`);
  if ((d.tireWear ?? 100) < 50) extra.push(`Gai lốp ${Math.round(d.tireWear ?? 0)}%`);
  if ((d.brakes ?? 100) < 50) extra.push(`Phanh ${Math.round(d.brakes ?? 0)}%`);
  // GĐ72: a smashed window is always worth a line (rain leaks in,
  // zombies bite through it) — unlike worn parts it has no % to show.
  if (d.windowBroken) extra.push('Kính xe: VỠ');
  // GĐ83: rust gets a line once it is visible (>= 5, same "only when
  // it needs attention" rule as the GĐ57 parts) — label + % in one
  // consistent format, everywhere rust is shown as text.
  if ((d.rust ?? 0) >= RUST_HUD_SHOW_AT) {
    extra.push(`Rỉ: ${rustLabel(d.rust ?? 0)} (${Math.round(d.rust ?? 0)}%)`);
  }
  if (d.lights) extra.push('Đèn: BẬT');
  if (extra.length > 0) out.push(extra.join(' · '));
  return out;
}

/** The world cluster's lines. Line 1 merges location + clock (the old
 *  block had them on two lines). The street line is dropped while
 *  driving (the car lines need the room, and the street changes every
 *  second at speed). Every line is truncated to maxTextW as a safety
 *  net — the builders above keep them short, so truncation only ever
 *  bites the 40-char road name and the 108-char radio broadcast. */
export function bikeLines(b: BikeHudData): string[] {
  if (!b.isMotor) {
    return [
      `Xe: ${b.name} — ${b.kmh} km/h`,
      `Độ bền ${Math.round(b.body)}% · Xe đạp · E: xuống xe`,
    ];
  }
  return [
    `Xe: ${b.name} — ${b.kmh} km/h`,
    `Xăng ${b.fuel.toFixed(1)}/${b.fuelCap}L · Độ bền ${Math.round(b.body)}% · E: xuống`,
  ];
}

export function worldClusterLines(
  d: WorldHudData,
  fontPx: number,
  maxTextW: number = WORLD_CLUSTER_MAX_TEXT_W,
): string[] {
  const floorTag = d.floor && d.floor > 0 ? ` · Tầng ${d.floor + 1}` : '';
  const lines: string[] = [
    d.locationClock,
    ...(d.driving || d.bike ? [] : [`Đường: ${d.street || '—'}${floorTag}`]),
    `Thời tiết: ${d.weather} ${Math.round(d.tempC)}°C · ${d.season}`,
    `Ướt ${Math.round(d.wetness)}% · Thân nhiệt ${d.bodyTemp.toFixed(1)}°C (${d.date})`,
  ];
  if (d.bodyLabel) lines.push(`CẢNH BÁO: ${d.bodyLabel}`);
  lines.push(`Điện: ${d.power ? 'CÓ' : 'MẤT'} · Nước: ${d.water ? 'CÓ' : 'MẤT'}`);
  if (d.radioOn) lines.push(`Radio: BẬT — ${d.broadcast || 'đang phát'}`);
  if (d.gun) lines.push(gunLine(d.gun));
  if (d.driving) lines.push(...drivingLines(d.driving));
  else if (d.bike) lines.push(...bikeLines(d.bike));
  return lines.map((l) => truncateToWidth(l, fontPx, maxTextW));
}

/** Screen rect of the world cluster for its lines (top-left, margin). */
export function worldClusterRect(lines: string[], fontPx: number, margin: number): Rect {
  const w = Math.max(...lines.map((l) => estimateTextWidth(l, fontPx)), 0) + WORLD_CLUSTER_PAD_X * 2;
  return {
    x: margin,
    y: margin,
    w: Math.ceil(w),
    h: lines.length * uiLineH(fontPx) + WORLD_CLUSTER_PAD_Y * 2,
  };
}

// ---------------------------------------------------------------------------
// Context strip (bottom-centre, desktop only) — the prompts that used to
// bloat the top-left block. Touch hides it: the pills ARE the prompts.
// ---------------------------------------------------------------------------
export interface CtxHudData {
  alarm: boolean;
  interactLabel: string | null; // E prompt
  dismantleLabel: string | null; // F prompt
  /** Nearest door barricade state (null = no door in reach). */
  barricade: { planks: number; metal: number } | null;
  placingLabel: string | null; // buildKind label while placing
  inside: boolean;
  /** GĐ17: current building floor index (0 = ground, 1 = Tầng 2...). */
  floor?: number;
  sneaking: boolean;
  panic: number; // 0..100
}

export function barricadeLine(b: { planks: number; metal: number }): string {
  // GĐ14: steel is the outermost layer — N cuts it off first.
  if (b.metal > 0) return `> N: Gỡ thép (${b.metal} tấm)`;
  if (b.planks > 0) return `> N: Gỡ ván (${b.planks} ván)`;
  return '> Z: Chắn cửa (cần búa + ván + đinh)  |  O: Hàn cửa thép (Kim khí 1 + mỏ hàn + tấm kim loại + bình gas)';
}

export function contextStripLines(d: CtxHudData): string[] {
  const lines: string[] = [];
  if (d.alarm) lines.push('BÁO ĐỘNG! Còi báo động đang hú — zombie khắp khu phố đang kéo tới!');
  if (d.interactLabel) lines.push(`> E: ${d.interactLabel}`);
  if (d.dismantleLabel) lines.push(`> F: ${d.dismantleLabel}`);
  if (d.barricade) lines.push(barricadeLine(d.barricade));
  if (d.placingLabel) lines.push(`> Đang đặt: ${d.placingLabel} — Enter: xây, Esc: hủy`);
  if (d.inside) lines.push(d.floor && d.floor > 0 ? `Đang ở trong nhà · Tầng ${d.floor + 1}` : 'Đang ở trong nhà');
  if (d.sneaking) lines.push('Đang lén lút — di chuyển chậm, khó bị phát hiện');
  if (d.panic >= PANIC.showAt) lines.push(`HOẢNG SỢ (${Math.round(d.panic)}) — sát thương giảm`);
  else if (d.panic >= 1) lines.push(`Hoảng sợ: ${Math.round(d.panic)}`);
  return lines;
}

/** Screen rect of the context strip: centred, its bottom edge 6px above
 *  the hint bar's top edge. Empty lines -> a zero rect (hidden). */
export function contextStripRect(
  lines: string[],
  fontPx: number,
  W: number,
  hintTop: number,
  margin: number,
): Rect {
  if (lines.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  const w = Math.min(
    Math.max(...lines.map((l) => estimateTextWidth(l, fontPx)), 0) + 20,
    W - margin * 2,
  );
  const h = lines.length * uiLineH(fontPx) + 12;
  return { x: Math.round((W - w) / 2), y: Math.round(hintTop - 6 - h), w: Math.ceil(w), h };
}

// ---------------------------------------------------------------------------
// Hint bar — full on wide screens, compact under 1100px (the old single
// line is ~970px at 14px and clipped on an 844px screen).
// fix-shove: thêm 'Space xô' (cả 4 dòng đi bộ) + 'Click phải ngắm'
// (2 dòng full — ngắm chuột + rê camera bằng chuột phải, sửa cùng đợt);
// CẮT 'Lăn chuột zoom' khỏi 2 dòng full để dòng không dài thêm quá
// (~1170px đi bộ / ~1250px có súng ở 14px — vừa màn >=1280px; dòng
// súng vốn đã ~1150px trước đó). Zoom vẫn có trong bảng Điều khiển.
// ---------------------------------------------------------------------------
export function hintBarText(driving: boolean, gun: boolean, W: number): string {
  if (driving) return 'W ga · S phanh/lùi · A/D lái · E xuống xe · L đèn pha · F đổ xăng · I túi đồ';
  const compact = W < 1100;
  if (gun) {
    return compact
      ? 'WASD di chuyển · Shift chạy · J bắn · R nạp đạn · Space xô · 1 ăn · 2 uống · E tương tác · I túi đồ'
      : 'WASD di chuyển · Shift chạy · J bắn · R nạp đạn · Space xô · 1 ăn · 2 uống · E tương tác · I túi đồ · B chế tạo · H sức khỏe · L kỹ năng · C lén lút · Click phải ngắm';
  }
  return compact
    ? 'WASD di chuyển · Shift chạy · J chém · Space xô · 1 ăn · 2 uống · E tương tác · I túi đồ · B chế tạo'
    : 'WASD di chuyển · Shift chạy · J chém · Space xô · 1 ăn · 2 uống · E tương tác · I túi đồ · B chế tạo · H sức khỏe · L kỹ năng · C lén lút · Click phải ngắm';
}

/** Screen rect of the hint bar: centred, bottom edge 8px above the
 *  screen bottom (same anchor as before). */
export function hintBarRect(text: string, fontPx: number, W: number, H: number): Rect {
  const w = Math.ceil(estimateTextWidth(text, fontPx)) + 24;
  const h = uiLineH(fontPx) + 14;
  return { x: Math.round((W - w) / 2), y: H - 8 - h, w, h };
}

// ---------------------------------------------------------------------------
// Survival cluster (top-right) — fixed 360px design width (it already
// fits every landscape width; shrinking it would overflow the 14px
// info lines). Height follows the real info-line count, as before.
// ---------------------------------------------------------------------------
export function statsPanelRect(
  W: number,
  margin: number,
  panelW: number,
  infoLines: number,
): Rect {
  const h = 12 + 4 * 26 + 8 + infoLines * 20 + 12;
  return { x: W - margin - panelW, y: margin, w: panelW, h };
}

// ---------------------------------------------------------------------------
// Panels — content reflow, never text shrink
// ---------------------------------------------------------------------------
/** Inventory: panel height follows the screen; visible rows follow the
 *  height (footer at H-26, buttons at rowsY + VISIBLE*26 + 8, button
 *  bottom must clear the footer). 440px -> 12 rows (unchanged),
 *  374px (844x390) -> 9 rows. */
export function invPanelHeight(screenH: number): number {
  return Math.min(440, screenH - 16);
}

export function invVisibleRows(panelH: number): number {
  return Math.max(4, Math.min(12, Math.floor((panelH - 122) / 26)));
}

/** Craft: 22 recipes no longer fit a 440px panel (rows run to y=762 —
 *  the button, footer and the last 10 rows sit outside the panel).
 *  The list scrolls by pixels (wheel, like the inventory): content
 *  height vs the rows area between the header (y=48) and the button
 *  (btnY = H-64). */
export function craftPanelLayout(
  screenH: number,
  craftCount: number,
  buildCount: number,
): { panelW: number; panelH: number; contentH: number; viewH: number; maxScrollPx: number } {
  const panelW = 620;
  const panelH = Math.min(440, screenH - 16);
  const contentH = 24 + craftCount * 30 + 6 + 24 + buildCount * 30;
  const viewH = panelH - 64 - 8 - 48;
  return { panelW, panelH, contentH, viewH, maxScrollPx: Math.max(0, contentH - viewH) };
}

/** Cooking: same pixel scroll as crafting, one section (24px
 *  header + 30px per recipe). 8 recipes need 264px of content; the
 *  view is panelH-120, so at 881px (440px panel) nothing scrolls,
 *  at 390px (374px panel) the last row scrolls by 10px. The old
 *  fixed 440px panel fit-scaled to 0.85 on a 390px-tall screen and
 *  rendered its 14px text at 11.9px. */
export function cookPanelLayout(
  screenH: number,
  recipeCount: number,
): { panelH: number; contentH: number; viewH: number; maxScrollPx: number } {
  const panelH = Math.min(440, screenH - 16);
  const contentH = 24 + recipeCount * 30;
  const viewH = panelH - 120;
  return { panelH, contentH, viewH, maxScrollPx: Math.max(0, contentH - viewH) };
}

/** Health: wounds scroll by row (wheel) when there are more than fit.
 *  chrome = 204 (title + headers + 2 button rows + footers, see
 *  buildHealthPanel).
 *
 *  B5/A9-fix (panel Sức khỏe màn 390px): đo thật — ở màn 390px panel
 *  bị chặn ở 374px; chrome desktop 234px + 5 hàng trạng thái (3 dòng
 *  trạng thái + cân nặng + quần áo, mỗi hàng 24px = 120px) đã ăn
 *  354px, chỉ còn 20px cho vết thương → floor(20/26) = 0 → max(1, 0)
 *  = 1 hàng (check_uiux cũ đo với statusCount=3 thì ra 2 hàng — cả 2
 *  đều thiếu so với yêu cầu thấy đủ 3 hàng). Không thể nhét 3 hàng
 *  26px vào 20px còn lại nếu giữ nguyên chrome, nên màn thấp
 *  (screenH < 500) dùng bản COMPACT: hàng trạng thái 22px, hàng vết
 *  thương 22px, tiêu đề/status bắt đầu ở y=36, footer gộp 1 dòng,
 *  chrome 176px — 374 - 176 - 110 (5 hàng trạng thái) = 88px, vừa
 *  đúng 4 hàng 22px (3 hàng yêu cầu + dư 1 hàng). Desktop giữ nguyên
 *  số cũ (234 / 24 / 26) để không đổi layout đã kiểm mắt. */
export function healthPanelLayout(
  screenH: number,
  statusCount: number,
  woundCount: number,
): {
  panelH: number;
  visibleWounds: number;
  scrollable: boolean;
  /** true khi màn thấp — buildHealthPanel vẽ theo các số compact. */
  compact: boolean;
  statusRowH: number;
  woundRowH: number;
  /** y bắt đầu vẽ các dòng trạng thái (sau tiêu đề). */
  statusStartY: number;
  /** Khoảng trống trước tiêu đề "Vết thương:". */
  woundGap: number;
  /** Chiều cao dòng tiêu đề "Vết thương:". */
  woundHeaderH: number;
  /** Khoảng trống trước hàng nút đầu tiên. */
  btnGap: number;
  /** Khoảng cách giữa các hàng nút thuốc. */
  btnRowStep: number;
  /** Số dòng footer (2 desktop, 1 compact — gộp 1 dòng). */
  footerLines: 1 | 2;
} {
  // GĐ63: +30 for the third medicine button row (beta blockers /
  // sleeping pills / antidepressants, btnY3 = btnY + 60) — the footer
  // still clears it by the same 24px as the two-row layout did.
  const compact = screenH < 500;
  const statusRowH = compact ? 22 : 24;
  const woundRowH = compact ? 22 : 26;
  const statusH = Math.max(1, statusCount) * statusRowH;
  const fullH = 234 + statusH + Math.max(1, woundCount) * 26;
  // Compact: 36 (tiêu đề) + statusH + 4 (gap) + 22 (tiêu đề vết
  // thương) + wounds*22 + 8 (gap) + 56 (2 khoảng hàng nút 28px) +
  // 20 (cao nút) + 30 (footer 1 dòng + lề) = 176 + statusH + wounds*22.
  const compactH = 176 + statusH + Math.max(1, woundCount) * woundRowH;
  const panelH = Math.min(compact ? compactH : fullH, screenH - 16);
  // Desktop giữ nguyên công thức cũ (check_meds assert chuỗi này);
  // compact dùng chrome 176 / hàng 22px.
  const visibleWounds = compact
    ? Math.max(1, Math.floor((panelH - 176 - statusH) / 22))
    : Math.max(1, Math.floor((panelH - 234 - statusH) / 26));
  return {
    panelH,
    visibleWounds,
    scrollable: woundCount > visibleWounds,
    compact,
    statusRowH,
    woundRowH,
    statusStartY: compact ? 36 : 44,
    woundGap: compact ? 4 : 6,
    woundHeaderH: compact ? 22 : 24,
    btnGap: compact ? 8 : 10,
    btnRowStep: compact ? 28 : 30,
    footerLines: compact ? 1 : 2,
  };
}

/** Skills: 17 rows x 30px = 606px tall in one column — it overflows a
 *  390px-tall landscape phone (and its bottom rows were unreachable).
 *  On short-but-wide screens the panel reflows to TWO columns (9 + 8
 *  rows = 366px tall); the effect column stays dropped in 2-col mode
 *  (same rule as the narrow panel). The width stays the pinned 780px
 *  in both modes (buildSkillsPanel clamps to SKILLS_PANEL_W, see
 *  check_eyefix3) — the columns are 366px each, the XP bar ends at
 *  344px, so name / level / bar fit. Portrait keeps one column — the
 *  rotate prompt hides panels there anyway. */
export function skillsPanelLayout(
  screenW: number,
  screenH: number,
  skillCount: number,
): { cols: 1 | 2; rowsPerCol: number; W: number; H: number; x0: number; y0: number; narrow: boolean } {
  const oneColH = 44 + skillCount * SKILLS_ROW_H + 52;
  const cols: 1 | 2 = oneColH > screenH - 16 && screenW >= 760 ? 2 : 1;
  const rowsPerCol = cols === 2 ? Math.ceil(skillCount / 2) : skillCount;
  const W = Math.min(780, screenW - 16);
  const H = cols === 1 ? oneColH : 44 + rowsPerCol * SKILLS_ROW_H + 52;
  return {
    cols,
    rowsPerCol,
    W,
    H,
    x0: Math.max(8, Math.floor((screenW - W) / 2)),
    y0: Math.max(8, Math.floor((screenH - H) / 2)),
    narrow: W < 780 || cols === 2,
  };
}

// ---------------------------------------------------------------------------
// Menu (compact vertical budget) + creation (columns scroll)
// ---------------------------------------------------------------------------
/** Menu vertical budget: compact (H < 500, phones in landscape)
 *  tightens the steps and gaps so the whole column + footer fits.
 *  The buttons stay 46px tall in BOTH modes (18px text + 12px
 *  vertical padding — the 44px touch minimum; shrinking the padding
 *  to fit would have made 40px buttons). The space comes from the
 *  start (72, subtitle ends ~71), the 46px steps (0 gap, no
 *  overlap), and the difficulty gap (8px compact, 10px desktop).
 *  Returns the y the last button ends at, so the caller can check
 *  it clears the footer. */
export function menuLayout(H: number, hasSave: boolean): {
  compact: boolean;
  titleY: number;
  startY: number;
  btnStep: number;
  btnPadY: number;
  diffGap: number;
  endY: number;
  footerTop: number;
} {
  const compact = H < 500;
  const titleY = compact ? 16 : 40;
  const startY = compact ? 72 : 160;
  const btnStep = compact ? 46 : 52;
  const btnPadY = 12;
  const btnH = 46; // 18px button text + 2*12px padding (+ mkText padding)
  const diffGap = compact ? 8 : 10; // >=8px: the desc must clear the buttons (fix1-d)
  // Rows after startY: [save?] + difficulty label + difficulty
  // buttons (46 + gap) + desc + 2 menu buttons; endY is the bottom
  // of the LAST button (top + btnH), not the next row's top.
  let y = startY;
  if (hasSave) y += btnStep;
  y += compact ? 24 : 30; // 'Độ khó:' label
  y += 46 + diffGap; // difficulty buttons + gap (padding is 13px either way)
  y += compact ? 28 : 40; // description line
  y += 2 * btnStep; // 'Chơi mới' + 'Hướng dẫn'
  const endY = y + btnH; // bottom of 'Cài đặt'
  // Compact footer is bottom-anchored (origin 0.5,1 at H-8, 14px text
  // ~18px tall); desktop footer sits at H-30 (16px text).
  const footerTop = compact ? H - 26 : H - 30;
  return { compact, titleY, startY, btnStep, btnPadY, diffGap, endY, footerTop };
}

/** Creation screen: the three columns are taller than a landscape
 *  phone (traits end at y=856, occupations at 764) and the buttons +
 *  footer stay fixed — the columns scroll (wheel + drag) between
 *  topY=96 and the buttons (H-70). Content bottoms use the real row
 *  counts (11 occupations, 11 good + 10 bad traits). */
export const CREATION_TOP_Y = 96;
export const CREATION_BUTTONS_Y = 70; // buttons sit at H-70
export const CREATION_OCC_ROW_H = 58;
export const CREATION_TRAIT_ROW_H = 62;

export function creationScrollLayout(screenH: number): {
  contentBottom: number;
  viewTop: number;
  viewBottom: number;
  maxScroll: number;
} {
  const good = TRAITS.filter((t) => t.kind === 'good').length;
  const bad = TRAITS.filter((t) => t.kind === 'bad').length;
  const occBottom = CREATION_TOP_Y + 30 + OCCUPATIONS.length * CREATION_OCC_ROW_H;
  const traitBottom = CREATION_TOP_Y + 56 + 22 + Math.max(good, bad) * CREATION_TRAIT_ROW_H;
  // Right column: swatch rows + preview (py = ay+150) + summary lines
  // (Nghề / Kỹ năng / Đặc điểm + Cân nặng khởi đầu — GĐ59 added the
  // weight line inside the trait text object, so the summary can span
  // 3 lines ≈ 60px below the py+58 trait line).
  const rightBottom = CREATION_TOP_Y + 30 + 24 + 56 + 24 + 64 + 150 + 58 + 60;
  const contentBottom = Math.max(occBottom, traitBottom, rightBottom);
  const viewTop = CREATION_TOP_Y;
  const viewBottom = screenH - CREATION_BUTTONS_Y;
  return {
    contentBottom,
    viewTop,
    viewBottom,
    maxScroll: Math.max(0, contentBottom - viewBottom),
  };
}
