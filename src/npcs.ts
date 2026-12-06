// GĐ32 — Hệ thống NPC Người sống sót, Trao đổi (Barter), Đồng hành & Nhóm cướp Hà Nội 1993.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { GameMap } from './mapData';
import { ITEM_DEFS } from './items';
import { mulberry32, pointInPoly } from './iso';
import { insideAnyWater } from './zombies';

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

export const NPC_ROLE_LABEL: Record<NpcRole, string> = {
  medic: 'Bác sĩ',
  mechanic: 'Thợ cơ khí',
  scavenger: 'Người sống sót',
  bandit: 'Kẻ cướp',
};

export const NPC_ROLE_TINT: Record<NpcRole, number> = {
  medic: 0xd8ece8,
  mechanic: 0x7c9cb8,
  scavenger: 0xb4c298,
  bandit: 0xc8645c,
};

const HANOI_1993_NAMES: Record<NpcRole, string[]> = {
  medic: ['Bác sĩ Hùng', 'Y tá Lan', 'Bác sĩ Minh'],
  mechanic: ['Anh Tuấn Cơ Khí', 'Chú Sơn La Thành', 'Anh Dũng Sửa Xe'],
  scavenger: ['Chị Hoa Thái Hà', 'Anh Nam Hoàng Cầu', 'Cô Mai Thành Công', 'Anh Đức Ngõ Hào Nam'],
  bandit: ['Tên cướp Láng', 'Gã cướp Tây Sơn'],
};

const ROLE_OFFERS: Record<NpcRole, BarterOffer[]> = {
  medic: [
    { giveId: 'antibiotics', giveQty: 1, wantId: 'mi_miliket', wantQty: 2 },
    { giveId: 'bandage', giveQty: 2, wantId: 'water', wantQty: 1 },
    { giveId: 'painkillers', giveQty: 1, wantId: 'canned_food', wantQty: 1 },
  ],
  mechanic: [
    { giveId: 'gasoline', giveQty: 1, wantId: 'canned_food', wantQty: 2 },
    { giveId: 'car_parts', giveQty: 1, wantId: 'mi_miliket', wantQty: 2 },
    { giveId: 'annotated_map', giveQty: 1, wantId: 'alcohol', wantQty: 1 },
  ],
  scavenger: [
    { giveId: 'ammo_9mm', giveQty: 6, wantId: 'mi_miliket', wantQty: 2 },
    { giveId: 'pen', giveQty: 1, wantId: 'water', wantQty: 1 },
    { giveId: 'cao_sao_vang', giveQty: 1, wantId: 'chips', wantQty: 1 },
  ],
  bandit: [],
};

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

/** Deterministic spawn of Hanoi 1993 NPCs along real roads (never inside water or buildings). */
export function spawnHanoiNpcs(map: GameMap, seed: number, count = 8): NpcState[] {
  const rng = mulberry32((seed ^ 0x993a1f) >>> 0);
  const candidates: { x: number; y: number; k: number }[] = [];
  for (const r of map.roads) {
    if (r.type !== 'primary' && r.type !== 'secondary' && r.type !== 'tertiary' && r.type !== 'residential') continue;
    const mid = r.pts[Math.floor(r.pts.length / 2)];
    if (Math.hypot(mid[0], mid[1]) < 45) continue;
    if (insideAnyWater(map, mid[0], mid[1])) continue;
    if (map.buildings.some((b) => pointInPoly(mid[0], mid[1], b.poly))) continue;
    candidates.push({ x: mid[0], y: mid[1], k: rng() });
  }
  candidates.sort((a, b) => a.k - b.k);

  const roles: NpcRole[] = ['medic', 'mechanic', 'scavenger', 'scavenger', 'medic', 'mechanic', 'scavenger', 'bandit'];
  const out: NpcState[] = [];
  for (const cand of candidates) {
    if (out.length >= count) break;
    if (out.some((o) => Math.hypot(o.x - cand.x, o.y - cand.y) < 120)) continue;
    const idx = out.length;
    const role = roles[idx % roles.length];
    const pool = HANOI_1993_NAMES[role];
    const name = pool[idx % pool.length];
    out.push({
      id: idx + 1,
      name,
      role,
      x: cand.x,
      y: cand.y,
      homeX: cand.x,
      homeY: cand.y,
      faceX: 0,
      faceY: 1,
      hp: role === 'bandit' ? 95 : 100,
      maxHp: role === 'bandit' ? 95 : 100,
      hostile: role === 'bandit',
      recruited: false,
      ai: 'patrol',
      attackCd: 0,
      walkPhase: 0,
      shirtTint: NPC_ROLE_TINT[role],
      offers: ROLE_OFFERS[role].map((o) => ({ ...o })),
      sharedIntel: false,
    });
  }
  return out;
}

/** True if all offer item IDs exist in ITEM_DEFS (prevents undefined item crashes). */
export function validateNpcOffers(npcs: NpcState[]): boolean {
  return npcs.every((n) =>
    n.offers.every((o) => Boolean(ITEM_DEFS[o.giveId]) && Boolean(ITEM_DEFS[o.wantId]) && o.giveQty > 0 && o.wantQty > 0),
  );
}

/** Decide next AI state for a living NPC based on nearby threats & recruitment. */
export function decideNpcAi(
  npc: NpcState,
  day: number,
  nearestZombieDist: number,
  distToPlayer: number,
): NpcAiState {
  if (npc.hp <= 0) return 'dead';
  if (npc.hostile) {
    // Bandits stay dormant until Day 7 so early runs remain fair
    if (day < 7) return 'patrol';
    if (distToPlayer < 16) return 'combat';
    return 'patrol';
  }
  if (npc.hp < 25 && nearestZombieDist < 8) return 'flee';
  if (nearestZombieDist < 9) return 'combat';
  if (npc.recruited) return npc.ai === 'guard' ? 'guard' : 'follow';
  return 'patrol';
}
