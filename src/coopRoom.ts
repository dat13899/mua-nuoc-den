// GĐ36 (2/3) — Logic phòng Co-op (host-authoritative nhẹ). Pure TypeScript:
// Durable Object chỉ là lớp vỏ socket quanh `CoopRoom`; toàn bộ luật nằm ở đây
// nên test được bằng Node mà không cần Cloudflare.

import {
  MAX_PLAYERS,
  type ClientMsg,
  type PlayerView,
  type ServerMsg,
} from './netProtocol';

export interface Outgoing {
  /** Recipient: one player id, everyone, or everyone except the sender. */
  to: number | 'all' | 'others';
  from: number;
  msg: ServerMsg;
}

interface Slot extends PlayerView {
  lastPosMs: number;
  lastChatMs: number;
}

/** Max believable speed (m/s) incl. driving; faster jumps are clamped (anti-teleport). */
export const MAX_SPEED_MPS = 32;
export const CHAT_COOLDOWN_MS = 1500;
export const HEAL_REACH_M = 4;
export const POS_MIN_INTERVAL_MS = 30;

export class CoopRoom {
  readonly code: string;
  private players = new Map<number, Slot>();
  private hostId = -1;
  private nextId = 1;

  constructor(code: string) {
    this.code = code;
  }

  get size(): number {
    return this.players.size;
  }

  get host(): number {
    return this.hostId;
  }

  views(): PlayerView[] {
    return [...this.players.values()].map(toView);
  }

  /** Add a player. Returns the new id, or null when the room is full. */
  join(name: string, now: number): { id: number; out: Outgoing[] } | null {
    if (this.players.size >= MAX_PLAYERS) return null;
    const id = this.nextId++;
    const slot: Slot = {
      id, name, x: 0, y: 0, fx: 0, fy: 1, hp: 100, moving: false, lastPosMs: now, lastChatMs: -1e9,
    };
    this.players.set(id, slot);
    if (this.hostId < 0) this.hostId = id;
    const out: Outgoing[] = [
      { to: id, from: id, msg: { t: 'welcome', you: id, host: this.hostId, code: this.code, players: this.views() } },
      { to: 'others', from: id, msg: { t: 'joined', player: toView(slot) } },
    ];
    return { id, out };
  }

  /** Remove a player; migrates host to the lowest remaining id. */
  leave(id: number): Outgoing[] {
    if (!this.players.delete(id)) return [];
    const out: Outgoing[] = [{ to: 'all', from: id, msg: { t: 'left', id } }];
    if (id === this.hostId) {
      const next = [...this.players.keys()].sort((a, b) => a - b)[0];
      this.hostId = next ?? -1;
      if (next !== undefined) out.push({ to: 'all', from: next, msg: { t: 'host', id: next } });
    }
    return out;
  }

  handle(id: number, msg: ClientMsg, now: number): Outgoing[] {
    const me = this.players.get(id);
    if (!me) return [];
    switch (msg.t) {
      case 'hello':
        me.name = msg.name;
        return [];
      case 'pos': {
        const dt = Math.max(0, (now - me.lastPosMs) / 1000);
        if (now - me.lastPosMs < POS_MIN_INTERVAL_MS) return []; // flood guard
        const reach = MAX_SPEED_MPS * dt + 2;
        const dx = msg.x - me.x;
        const dy = msg.y - me.y;
        const d = Math.hypot(dx, dy);
        if (me.lastPosMs > 0 && d > reach && (me.x !== 0 || me.y !== 0)) {
          me.x += (dx / d) * reach;
          me.y += (dy / d) * reach;
        } else {
          me.x = msg.x;
          me.y = msg.y;
        }
        me.fx = msg.fx;
        me.fy = msg.fy;
        me.hp = msg.hp;
        me.moving = msg.moving;
        me.lastPosMs = now;
        return [{ to: 'others', from: id, msg: { t: 'state', players: [toView(me)] } }];
      }
      case 'chat':
        if (now - me.lastChatMs < CHAT_COOLDOWN_MS) return [];
        me.lastChatMs = now;
        return [{ to: 'all', from: id, msg: { t: 'chat', from: id, id: msg.id } }];
      case 'heal': {
        const tgt = this.players.get(msg.target);
        if (!tgt || tgt.id === id) return [];
        if (Math.hypot(tgt.x - me.x, tgt.y - me.y) > HEAL_REACH_M) return [];
        return [{ to: 'all', from: id, msg: { t: 'heal', from: id, to: tgt.id } }];
      }
      case 'snap':
        // only the host may broadcast authoritative simulation state
        if (id !== this.hostId) return [];
        return [{ to: 'others', from: id, msg: { t: 'snap', data: msg.data } }];
      case 'act':
        // peers' actions go to the host only (host applies them)
        if (id === this.hostId || this.hostId < 0) return [];
        return [{ to: this.hostId, from: id, msg: { t: 'act', from: id, data: msg.data } }];
    }
  }
}

function toView(s: Slot): PlayerView {
  return { id: s.id, name: s.name, x: s.x, y: s.y, fx: s.fx, fy: s.fy, hp: s.hp, moving: s.moving };
}
