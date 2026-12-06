// GĐ26 (1/2) — Biểu tượng vật phẩm (Item Icons) cho túi đồ, cốp xe & hotbar.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { ItemKind } from './items';

export interface ItemIconSpec {
  /** Short crisp icon badge (1-2 chars, crisp in UI_FONT at >= 14px). */
  badge: string;
  /** Accent hex color for the icon chip. */
  color: string;
}

const SPECIFIC_ICONS: Record<string, ItemIconSpec> = {
  pistol_9mm: { badge: '🔫', color: '#d8b468' },
  shotgun_12g: { badge: '🔫', color: '#d89458' },
  rifle_308: { badge: '🔫', color: '#c88450' },
  flashlight: { badge: '🔦', color: '#f0e088' },
  torch: { badge: '🔥', color: '#f0a040' },
  molotov: { badge: '🔥', color: '#e86838' },
  cao_sao_vang: { badge: '★', color: '#e8c448' },
  mi_miliket: { badge: '🍜', color: '#e8a858' },
  phich_rang_dong: { badge: '🫖', color: '#d86454' },
  ao_mua: { badge: '☂', color: '#5ca8d8' },
  pen: { badge: '✎', color: '#e8d878' },
  eraser: { badge: '▭', color: '#d8a8b8' },
  annotated_map: { badge: '🗺', color: '#d8c488' },
  gasoline: { badge: '⛽', color: '#e07848' },
  car_key: { badge: '🔑', color: '#e8d068' },
  sheet_rope: { badge: '🪢', color: '#c8b894' },
  radio: { badge: '📻', color: '#78b8d8' },
  generator: { badge: '⚡', color: '#e8c048' },
  alarm_clock: { badge: '⏰', color: '#e8d068' }, // GĐ62: alarm clock
};

const KIND_ICONS: Record<ItemKind, ItemIconSpec> = {
  weapon: { badge: '⚔', color: '#d89868' },
  food: { badge: '🍖', color: '#d8a858' },
  drink: { badge: '💧', color: '#5ca8e0' },
  medical: { badge: '✚', color: '#e05858' },
  tool: { badge: '🔧', color: '#a8b8c8' },
  backpack: { badge: '🎒', color: '#98b478' },
  clothing: { badge: '🧥', color: '#88a8c8' },
  book: { badge: '📖', color: '#b898d8' },
  vhs: { badge: '📼', color: '#78a8d8' }, // GĐ45: VHS skill tapes
  newspaper: { badge: '📰', color: '#c8b8a8' }, // GĐ62: newspapers
  magazine: { badge: '📗', color: '#a8c8d8' }, // GĐ62: skill magazines
  seed: { badge: '🌱', color: '#78b858' },
  misc: { badge: '▪', color: '#a8a898' },
};

export function itemIconSpec(defId: string, kind: ItemKind): ItemIconSpec {
  return SPECIFIC_ICONS[defId] ?? KIND_ICONS[kind] ?? { badge: '▪', color: '#a8a898' };
}
