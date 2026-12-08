// GĐ32 — Hệ thống NPC Người sống sót, Trao đổi (Barter), Đồng hành & Nhóm cướp Hà Nội 1993.
// Pure TypeScript so it can be unit-checked from node.

import { ITEM_DEFS } from './items';

export type NpcRole = 'medic' | 'mechanic' | 'scavenger' | 'bandit';
export type NpcAiState = 'patrol' | 'follow' | 'guard' | 'combat' | 'flee' | 'dead';

export interface BarterOffer {
  /** Item defId the NPC gives to the player. */
  giveId: string;
  giveQty: number;
  /** Item defId the NPC asks for in return. */
  wantId: string;
  wantQty: number;
}

export interface NpcState {
  id: number;
  name: string;
  role: NpcRole;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  faceX: number;
  faceY: number;
  hp: number;
  maxHp: number;
  hostile: boolean;
  recruited: boolean;
  ai: NpcAiState;
  attackCd: number;
  walkPhase: number;
  shirtTint: number;
  offers: BarterOffer[];
  sharedIntel: boolean;
}

/** Intrinsic barter score of an item in 1993 Hanoi apocalypse economy. */
export function barterValue(defId: string): number {
  const table: Record<string, number> = {
    gasoline: 30,
    antibiotics: 28,
    annotated_map: 26,
    ammo_9mm: 24,
    car_parts: 24,
    canned_food: 15,
    mi_miliket: 12,
    alcohol: 14,
    bandage: 10,
    water: 10,
    painkillers: 14,
    cao_sao_vang: 12,
    chips: 8,
    pen: 8,
  };
  if (table[defId] !== undefined) return table[defId];
  const def = ITEM_DEFS[defId];
  if (!def) return 5;
  if (def.isGun) return 80;
  if (def.kind === 'weapon') return 25;
  if (def.kind === 'medical') return 16;
  return 10;
}
