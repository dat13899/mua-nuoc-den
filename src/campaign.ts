// GĐ33 — Chế độ Chiến dịch "Thoát khỏi Hà Nội" (Endgame Extraction) & 4 Chế độ Thử thách.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { GameMap } from './mapData';
import type { WeatherKind } from './weather';
import { polyCentroid } from './iso';

export type ChallengeModeId = 'standard' | 'storm_blackout' | 'wounded_market' | 'bicycle_courier';

export interface ChallengeModeSpec {
  id: ChallengeModeId;
  name: string;
  shortName: string;
  desc: string;
  startHour: number;
  forcedWeather: WeatherKind | null;
  powerOffAtStart: boolean;
  startWound: boolean;
  noCars: boolean;
  extraItems: string[];
}

export const CHALLENGE_MODES: Record<ChallengeModeId, ChallengeModeSpec> = {
  standard: {
    id: 'standard',
    name: 'Sinh tồn Tự do + Chiến dịch Thoát hiểm',
    shortName: 'Sinh tồn',
    desc: 'Khởi đầu chuẩn 09:00 ngày 9/7/1993, có thể sống tự do hoặc sửa đài gọi trực thăng sơ tán.',
    startHour: 9,
    forcedWeather: null,
    powerOffAtStart: false,
    startWound: false,
    noCars: false,
    extraItems: [],
  },
  storm_blackout: {
    id: 'storm_blackout',
    name: 'Đêm Bão Mất Điện',
    shortName: 'Bão Đêm',
    desc: 'Bắt đầu lúc 21:00 trong mưa bão, điện lưới đã cắt sẵn — mang theo đèn pin và áo mưa.',
    startHour: 21,
    forcedWeather: 'rain_heavy',
    powerOffAtStart: true,
    startWound: false,
    noCars: false,
    extraItems: ['flashlight', 'ao_mua', 'battery'],
  },
  wounded_market: {
    id: 'wounded_market',
    name: 'Bị Thương Giữa Phố',
    shortName: 'Bị Thương',
    desc: 'Bắt đầu với 1 vết rách đang chảy máu, cần sơ cứu ngay và tìm kháng sinh.',
    startHour: 11,
    forcedWeather: 'cloudy',
    powerOffAtStart: false,
    startWound: true,
    noCars: false,
    extraItems: ['bandage', 'cao_sao_vang'],
  },
  bicycle_courier: {
    id: 'bicycle_courier',
    name: 'Giao Liên Xe Đạp 1993',
    shortName: 'Xe Đạp',
    desc: 'Không có ô tô hoạt động — chỉ dùng xe đạp Phượng Hoàng / xe máy vượt qua Hoàng Cầu.',
    startHour: 7,
    forcedWeather: 'clear',
    powerOffAtStart: false,
    startWound: false,
    noCars: true,
    extraItems: ['mi_miliket', 'phich_rang_dong', 'annotated_map'],
  },
};

export const CHALLENGE_MODE_IDS: ChallengeModeId[] = [
  'standard',
  'storm_blackout',
  'wounded_market',
  'bicycle_courier',
];

export function nextChallengeMode(id: ChallengeModeId): ChallengeModeId {
  const idx = CHALLENGE_MODE_IDS.indexOf(id);
  return CHALLENGE_MODE_IDS[(idx + 1) % CHALLENGE_MODE_IDS.length];
}

// --- Endgame Extraction Campaign ("Thoát khỏi Hà Nội") -----------------------
export type ExtractionStage = 'find_freq' | 'repair_radio' | 'call_heli' | 'defend_lz' | 'escaped';

export interface ExtractionState {
  stage: ExtractionStage;
  intelCount: number;
  intelNeeded: number;
  radioX: number;
  radioY: number;
  radioName: string;
  lzX: number;
  lzY: number;
  lzName: string;
  /** Seconds remaining until rescue helicopter lands at LZ during defend_lz. */
  countdownSec: number;
  hordeWaveTick: number;
}

export const EXTRACTION_COUNTDOWN_SEC = 180; // 3 real minutes of intense LZ defense
export const RADIO_REPAIR_PARTS = { radio_parts: 2, wire: 2, battery: 1 } as const;

/** Picks deterministic authentic Hanoi Radio Station & Rescue LZ spots from the real OSM map. */
export function initExtractionState(map: GameMap): ExtractionState {
  // Radio Station: prefer Bưu cục Đặng Tiến Đông or a hospital/police POI
  let radioPoi = map.pois.find((p) => p.kind === 'post_office');
  if (!radioPoi) radioPoi = map.pois.find((p) => p.kind === 'hospital' || p.kind === 'police');
  const radioX = radioPoi ? radioPoi.x : 180;
  const radioY = radioPoi ? radioPoi.y : 140;
  const radioName = radioPoi?.name || 'Trạm phát thanh Đống Đa';

  // LZ: open roadside point near Hồ Hoàng Cầu / Hố Đống Đa shoreline
  const lake = map.water.find((w) => w.name === 'Hố Đống Đa') ?? map.water[0];
  let lzX = 110;
  let lzY = -120;
  if (lake && lake.poly.length >= 3) {
    const c = polyCentroid(lake.poly);
    // Step slightly outward from the first lake edge onto the lakeside promenade
    const [ex, ey] = lake.poly[0];
    const ox = ex - c.x;
    const oy = ey - c.y;
    const len = Math.hypot(ox, oy) || 1;
    lzX = Math.round(ex + (ox / len) * 14);
    lzY = Math.round(ey + (oy / len) * 14);
  }

  return {
    stage: 'find_freq',
    intelCount: 0,
    intelNeeded: 2,
    radioX,
    radioY,
    radioName,
    lzX,
    lzY,
    lzName: 'Bãi đáp ven Hồ Hoàng Cầu',
    countdownSec: EXTRACTION_COUNTDOWN_SEC,
    hordeWaveTick: 0,
  };
}

/** Record an intel discovery (annotated map read or friendly NPC intel). */
export function addExtractionIntel(st: ExtractionState): boolean {
  if (st.stage !== 'find_freq') return false;
  st.intelCount = Math.min(st.intelNeeded, st.intelCount + 1);
  if (st.intelCount >= st.intelNeeded) {
    st.stage = 'repair_radio';
    return true;
  }
  return false;
}

/** Human-readable current objective text for HUD / Pause / Paper Map. */
export function extractionObjectiveText(st: ExtractionState): string {
  if (st.stage === 'find_freq') {
    return `Thoát hiểm (1/4): Thu thập mật mã tần số (${st.intelCount}/${st.intelNeeded} — đọc Bản đồ ghi chú hoặc hỏi NPC)`;
  }
  if (st.stage === 'repair_radio') {
    return `Thoát hiểm (2/4): Tới ${st.radioName} sửa đài (2 linh kiện radio, 2 dây điện, 1 pin)`;
  }
  if (st.stage === 'call_heli') {
    return `Thoát hiểm (3/4): Kích hoạt đài tại ${st.radioName} (E) để gọi trực thăng cứu hộ`;
  }
  if (st.stage === 'defend_lz') {
    const s = Math.max(0, Math.ceil(st.countdownSec));
    const mm = Math.floor(s / 60);
    const ss = String(s % 60).padStart(2, '0');
    return `Thoát hiểm (4/4): Cố thủ tại ${st.lzName} — Trực thăng tới sau ${mm}:${ss}!`;
  }
  return 'ĐÃ THOÁT KHỎI HÀ NỘI — Chế độ Sandbox tự do!';
}

export function victoryRank(daysSurvived: number, kills: number): 'S' | 'A' | 'B' | 'C' {
  const score = daysSurvived * 12 + kills * 2;
  if (score >= 160) return 'S';
  if (score >= 95) return 'A';
  if (score >= 45) return 'B';
  return 'C';
}
