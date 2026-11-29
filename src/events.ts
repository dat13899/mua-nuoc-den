// Event bus: the one decoupling seam between Game and its systems.
//
// Game emits gameplay events; systems (and Game's own cross-cutting handlers)
// subscribe instead of calling each other directly. Handlers run synchronously
// in subscription order, so emitting at the same point where the old direct
// call sat preserves behaviour exactly. Keep the event list small and
// coarse-grained: one event per fact that more than one place cares about.

import type { Zombie } from './zombie';

export interface GameEvents {
  /** A drowned died (any cause). Emitted from Game.onZombieKilled. */
  'zombie-killed': { zombie: Zombie; fromBarrel: boolean };
  /** A night just ended (dawn crossed). Payload is the night that ended. */
  dawn: { night: number };
  /** A night just began (dusk crossed). Payload is the night starting. */
  dusk: { night: number };
}

export type GameEventName = keyof GameEvents;

export class EventBus {
  private handlers = new Map<GameEventName, Set<(payload: never) => void>>();

  /** Subscribe; returns an unsubscribe function. */
  on<K extends GameEventName>(event: K, handler: (payload: GameEvents[K]) => void): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    const fn = handler as (payload: never) => void;
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }

  emit<K extends GameEventName>(event: K, payload: GameEvents[K]): void {
    const set = this.handlers.get(event);
    if (!set || set.size === 0) return;
    // Copy: a handler may subscribe/unsubscribe while emitting.
    for (const h of [...set]) (h as (payload: GameEvents[K]) => void)(payload);
  }
}
