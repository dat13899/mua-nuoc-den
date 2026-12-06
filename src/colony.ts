// GĐ37 — Thành Trì Sống: chiếm nhà thật làm căn cứ, phân công việc cho NPC & bẫy phòng thủ quanh cổng.
// Pure TypeScript (no Phaser) so it can be unit-checked from Node.

export type ColonyJob = 'follow' | 'guard' | 'farm' | 'medic' | 'repair';

export const COLONY_JOBS: ColonyJob[] = ['follow', 'guard', 'farm', 'medic', 'repair'];

export const COLONY_JOB_LABEL: Record<ColonyJob, string> = {
  follow: 'Đi theo bảo vệ',
  guard: 'Canh gác căn cứ',
  farm: 'Chăm vườn & nước',
  medic: 'Trực Y tế',
  repair: 'Gia cố cửa ván',
};

export type DefenseTrapKind = 'bamboo_spikes' | 'barbed_wire' | 'tin_alarm';

export interface DefenseTrapDef {
  kind: DefenseTrapKind;
  name: string;
  cost: [string, number][];
  damage: number;
  slowMult: number;
  maxHp: number;
  radiusM: number;
  alarmCooldownSec: number;
}

export const DEFENSE_TRAP_DEFS: Record<DefenseTrapKind, DefenseTrapDef> = {
  bamboo_spikes: {
    kind: 'bamboo_spikes',
    name: 'Chông tre vót nhọn',
    cost: [
      ['stick', 2],
      ['plank', 1],
    ],
    damage: 22,
    slowMult: 0.6,
    maxHp: 60,
    radiusM: 1.4,
    alarmCooldownSec: 0,
  },
  barbed_wire: {
    kind: 'barbed_wire',
    name: 'Hàng rào kẽm gai',
    cost: [
      ['wire', 2],
      ['scrap_metal', 1],
    ],
    damage: 14,
    slowMult: 0.4,
    maxHp: 100,
    radiusM: 1.6,
    alarmCooldownSec: 0,
  },
  tin_alarm: {
    kind: 'tin_alarm',
    name: 'Chuông lon sữa Ông Thọ',
    cost: [
      ['wire', 1],
      ['scrap_metal', 1],
    ],
    damage: 0,
    slowMult: 1,
    maxHp: 40,
    radiusM: 2.6,
    alarmCooldownSec: 25,
  },
};

export interface DefenseTrap {
  id: number;
  kind: DefenseTrapKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  cdSec: number;
}

export interface ColonyState {
  claimedBuilding: number | null;
  name: string;
  centerX: number;
  centerY: number;
  safeRadiusM: number;
  jobs: Record<number, ColonyJob>;
  traps: DefenseTrap[];
  nextTrapId: number;
  lastJobHourKey: number;
}

export function freshColonyState(): ColonyState {
  return {
    claimedBuilding: null,
    name: '',
    centerX: 0,
    centerY: 0,
    safeRadiusM: 28,
    jobs: {},
    traps: [],
    nextTrapId: 1,
    lastJobHourKey: -1,
  };
}

export function claimBuildingAsSafehouse(
  state: ColonyState,
  bIdx: number,
  cx: number,
  cy: number,
  label = 'Thành trì Hà Nội',
): ColonyState {
  state.claimedBuilding = bIdx;
  state.centerX = cx;
  state.centerY = cy;
  state.name = label;
  state.safeRadiusM = 28;
  return state;
}

/** Prevents zombies from respawning inside a claimed safehouse perimeter. */
export function isInsideColonySafeZone(state: ColonyState, x: number, y: number): boolean {
  if (state.claimedBuilding === null) return false;
  return Math.hypot(x - state.centerX, y - state.centerY) <= state.safeRadiusM;
}

export function getNpcJob(state: ColonyState, npcId: number): ColonyJob {
  return state.jobs[npcId] ?? 'follow';
}

export function assignNpcJob(state: ColonyState, npcId: number, job: ColonyJob): ColonyJob {
  state.jobs[npcId] = job;
  return job;
}

export function nextColonyJob(current: ColonyJob): ColonyJob {
  const idx = COLONY_JOBS.indexOf(current);
  return COLONY_JOBS[(idx + 1) % COLONY_JOBS.length];
}

export function placeDefenseTrap(state: ColonyState, kind: DefenseTrapKind, x: number, y: number): DefenseTrap {
  const def = DEFENSE_TRAP_DEFS[kind];
  const trap: DefenseTrap = {
    id: state.nextTrapId++,
    kind,
    x,
    y,
    hp: def.maxHp,
    maxHp: def.maxHp,
    cdSec: 0,
  };
  state.traps.push(trap);
  return trap;
}

export interface TrapTickResult {
  hits: { zIdx: number; dmg: number; slowMult: number }[];
  alarms: { x: number; y: number }[];
  brokenCount: number;
}

/**
 * Pure per-frame step for perimeter defense traps against living zombies.
 * Applies wear to spikes/wire on hit and enforces cooldown on tin-can tripwire alarms.
 */
export function stepDefenseTraps(
  traps: DefenseTrap[],
  zombies: { x: number; y: number; alive: boolean }[],
  dt: number,
): TrapTickResult {
  const hits: { zIdx: number; dmg: number; slowMult: number }[] = [];
  const alarms: { x: number; y: number }[] = [];
  let brokenCount = 0;

  for (const t of traps) {
    if (t.cdSec > 0) t.cdSec = Math.max(0, t.cdSec - dt);
    if (t.hp <= 0) continue;
    const def = DEFENSE_TRAP_DEFS[t.kind];
    for (let zi = 0; zi < zombies.length; zi++) {
      const z = zombies[zi];
      if (!z.alive) continue;
      if (Math.hypot(z.x - t.x, z.y - t.y) > def.radiusM) continue;
      if (t.kind === 'tin_alarm') {
        if (t.cdSec <= 0) {
          alarms.push({ x: t.x, y: t.y });
          t.cdSec = def.alarmCooldownSec;
        }
      } else if (t.cdSec <= 0) {
        hits.push({ zIdx: zi, dmg: def.damage, slowMult: def.slowMult });
        t.hp = Math.max(0, t.hp - 8);
        t.cdSec = 0.85;
        if (t.hp <= 0) {
          brokenCount++;
          break;
        }
      }
    }
  }
  return { hits, alarms, brokenCount };
}

export interface ColonyHourlyEffect {
  wateredPlots: boolean;
  repairedBarricade: boolean;
  healedPlayerHp: number;
  guardCount: number;
}

/** Runs once per game-hour when the player has a claimed safehouse + recruited NPCs. */
export function tickColonyHourly(
  state: ColonyState,
  recruitedIds: number[],
  clockMin: number,
  playerInBase: boolean,
): ColonyHourlyEffect | null {
  if (state.claimedBuilding === null) return null;
  const hourKey = Math.floor(clockMin / 60);
  if (hourKey === state.lastJobHourKey) return null;
  state.lastJobHourKey = hourKey;

  let wateredPlots = false;
  let repairedBarricade = false;
  let healedPlayerHp = 0;
  let guardCount = 0;

  for (const id of recruitedIds) {
    const job = getNpcJob(state, id);
    if (job === 'farm') wateredPlots = true;
    else if (job === 'repair') repairedBarricade = true;
    else if (job === 'medic' && playerInBase) healedPlayerHp += 15;
    else if (job === 'guard') guardCount++;
  }
  return { wateredPlots, repairedBarricade, healedPlayerHp, guardCount };
}
