// GĐ36 (3/3) — Client Co-op: lớp bọc WebSocket mỏng, KHÔNG bao giờ ném lỗi ra ngoài
// (mất mạng / server chưa deploy => chuyển trạng thái 'error', game vẫn chơi đơn bình thường).
// WebSocket được inject để test bằng Node.

import {
  decodeClient,
  decodeServer,
  encodeClient,
  encodeServer,
  isValidRoomCode,
  normalizeRoomCode,
  type ClientMsg,
  type PlayerView,
  type ServerMsg,
} from './netProtocol';
import { CoopRoom } from './coopRoom';

export type NetState = 'idle' | 'connecting' | 'open' | 'closed' | 'error';

export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}
export type SocketFactory = (url: string) => SocketLike;

export const POS_SEND_HZ = 15;

/** Local same-browser multi-tab fallback via BroadcastChannel when no Worker WS endpoint is deployed yet. */
function makeLocalBroadcastSocket(code: string): SocketLike | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  const chan = new BroadcastChannel(`zomboid-hanoi-coop-v1:${code}`);
  const room = new CoopRoom(code);
  const tabId = Math.floor(Math.random() * 1e9);
  let myRoomId: number | null = null;
  const peerMap = new Map<number, number>(); // remoteTabId -> local room player id

  const sock: SocketLike = {
    readyState: 0,
    send: (raw: string) => {
      const msg = decodeClient(raw);
      if (!msg) return;
      if (msg.t === 'hello' && myRoomId === null) {
        const joined = room.join(msg.name, Date.now());
        if (!joined) return;
        myRoomId = joined.id;
        setTimeout(() => {
          for (const o of joined.out) {
            if (o.to === joined.id || o.to === 'all') {
              sock.onmessage?.({ data: encodeServer(o.msg) });
            }
          }
        }, 0);
      } else if (myRoomId !== null) {
        const outs = room.handle(myRoomId, msg, Date.now());
        for (const o of outs) {
          if (o.to === 'all') sock.onmessage?.({ data: encodeServer(o.msg) });
        }
      }
      chan.postMessage({ fromTab: tabId, raw });
    },
    close: () => {
      if (sock.readyState === 3) return;
      sock.readyState = 3;
      try {
        chan.postMessage({ fromTab: tabId, leave: true });
        chan.close();
      } catch {
        /* ignore */
      }
      sock.onclose?.();
    },
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
  };

  chan.onmessage = (ev) => {
    const d = ev.data as { fromTab?: number; raw?: string; leave?: boolean } | null;
    if (!d || typeof d.fromTab !== 'number' || d.fromTab === tabId) return;
    if (d.leave) {
      const pid = peerMap.get(d.fromTab);
      if (pid !== undefined) {
        peerMap.delete(d.fromTab);
        for (const out of room.leave(pid)) {
          sock.onmessage?.({ data: encodeServer(out.msg) });
        }
      }
      return;
    }
    if (typeof d.raw !== 'string') return;
    const msg = decodeClient(d.raw);
    if (!msg) return;
    let pid = peerMap.get(d.fromTab);
    if (pid === undefined) {
      const joined = room.join(msg.t === 'hello' ? msg.name : 'Đồng đội', Date.now());
      if (!joined) return;
      pid = joined.id;
      peerMap.set(d.fromTab, pid);
      for (const o of joined.out) {
        if (o.to === 'others' || o.to === 'all') {
          sock.onmessage?.({ data: encodeServer(o.msg) });
        }
      }
      if (msg.t === 'hello') {
        // Re-announce our current position/name so a newly opened tab discovers us too
        const me = myRoomId !== null ? room.views().find((v) => v.id === myRoomId) : null;
        if (me) {
          chan.postMessage({ fromTab: tabId, raw: encodeClient({ t: 'hello', name: me.name }) });
          chan.postMessage({
            fromTab: tabId,
            raw: encodeClient({ t: 'pos', x: me.x, y: me.y, fx: me.fx, fy: me.fy, hp: me.hp, moving: me.moving }),
          });
        }
        return;
      }
    }
    const outs = room.handle(pid, msg, Date.now());
    for (const o of outs) {
      sock.onmessage?.({ data: encodeServer(o.msg) });
    }
    if (msg.t === 'pos') {
      sock.onmessage?.({ data: encodeServer({ t: 'state', players: room.views() }) });
    }
  };

  setTimeout(() => {
    if (sock.readyState === 0) {
      sock.readyState = 1;
      sock.onopen?.();
    }
  }, 0);
  return sock;
}

/**
 * Default browser socket factory: attempts WebSocket to `url`; if the host is
 * purely static (no `/api/room/` Worker deployed yet) and `BroadcastChannel` is
 * available, falls back to a local multi-tab BroadcastChannel room so players
 * can test 2–4 tab Co-op immediately without any backend setup.
 */
export function makeBrowserCoopSocket(url: string): SocketLike {
  const codeMatch = /\/api\/room\/([A-Z0-9]{4})$/i.exec(url);
  const code = codeMatch ? codeMatch[1].toUpperCase() : 'HN93';
  if (typeof WebSocket !== 'undefined' && /^wss?:\/\//i.test(url)) {
    const ws = new WebSocket(url);
    let opened = false;
    let fallback: SocketLike | null = null;
    const wrap: SocketLike = {
      get readyState() {
        return fallback ? fallback.readyState : ws.readyState;
      },
      send: (d: string) => {
        if (fallback) fallback.send(d);
        else ws.send(d);
      },
      close: () => {
        if (fallback) fallback.close();
        else ws.close();
      },
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
    };
    const tryFallback = (): boolean => {
      if (opened || fallback) return Boolean(fallback);
      const fb = makeLocalBroadcastSocket(code);
      if (!fb) return false;
      fallback = fb;
      fb.onopen = () => wrap.onopen?.();
      fb.onmessage = (ev) => wrap.onmessage?.(ev);
      fb.onclose = () => wrap.onclose?.();
      fb.onerror = () => wrap.onerror?.();
      return true;
    };
    ws.onopen = () => {
      opened = true;
      wrap.onopen?.();
    };
    ws.onmessage = (ev) => wrap.onmessage?.({ data: ev.data });
    ws.onclose = () => {
      if (!opened && tryFallback()) return;
      wrap.onclose?.();
    };
    ws.onerror = () => {
      if (!opened && tryFallback()) return;
      wrap.onerror?.();
    };
    return wrap;
  }
  const fb = makeLocalBroadcastSocket(code);
  if (fb) return fb;
  throw new Error('WebSocket unavailable');
}

export class CoopClient {
  state: NetState = 'idle';
  you = -1;
  host = -1;
  code = '';
  players = new Map<number, PlayerView>();
  onEvent: (msg: ServerMsg) => void = () => undefined;
  onState: (s: NetState) => void = () => undefined;

  private sock: SocketLike | null = null;
  private lastPosSent = -1e9;

  constructor(private readonly makeSocket: SocketFactory) {}

  /** `baseUrl` like wss://coop.example.workers.dev — no trailing slash needed. */
  connect(baseUrl: string, rawCode: string, name: string): boolean {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) {
      this.setState('error');
      return false;
    }
    try {
      this.setState('connecting');
      const url = `${baseUrl.replace(/\/+$/, '')}/api/room/${code}`;
      const s = this.makeSocket(url);
      this.sock = s;
      s.onopen = () => {
        this.setState('open');
        this.send({ t: 'hello', name });
      };
      s.onmessage = (ev) => this.receive(ev.data);
      s.onclose = () => {
        if (this.state !== 'error') this.setState('closed');
      };
      s.onerror = () => this.setState('error');
      return true;
    } catch {
      this.setState('error');
      return false;
    }
  }

  private receive(data: unknown): void {
    const msg = typeof data === 'string' ? decodeServer(data) : null;
    if (!msg) return;
    switch (msg.t) {
      case 'welcome':
        this.you = msg.you;
        this.host = msg.host;
        this.code = msg.code;
        this.players = new Map(msg.players.map((p) => [p.id, p]));
        break;
      case 'joined':
        this.players.set(msg.player.id, msg.player);
        break;
      case 'left':
        this.players.delete(msg.id);
        break;
      case 'host':
        this.host = msg.id;
        break;
      case 'state':
        for (const p of msg.players) this.players.set(p.id, p);
        break;
      default:
        break;
    }
    try {
      this.onEvent(msg);
    } catch {
      /* a UI handler bug must never kill the socket */
    }
  }

  get isHost(): boolean {
    return this.you >= 0 && this.you === this.host;
  }

  send(msg: ClientMsg): boolean {
    if (!this.sock || this.state !== 'open') return false;
    try {
      this.sock.send(encodeClient(msg));
      return true;
    } catch {
      return false;
    }
  }

  /** Throttled position upload (POS_SEND_HZ). Returns true when actually sent. */
  sendPos(nowMs: number, x: number, y: number, fx: number, fy: number, hp: number, moving: boolean): boolean {
    if (nowMs - this.lastPosSent < 1000 / POS_SEND_HZ) return false;
    this.lastPosSent = nowMs;
    return this.send({ t: 'pos', x, y, fx, fy, hp, moving });
  }

  /** Teammates only (excludes self). */
  others(): PlayerView[] {
    return [...this.players.values()].filter((p) => p.id !== this.you);
  }

  disconnect(): void {
    try {
      this.sock?.close();
    } catch {
      /* ignore */
    }
    this.sock = null;
    this.setState('closed');
  }

  private setState(s: NetState): void {
    if (this.state === s) return;
    this.state = s;
    try {
      this.onState(s);
    } catch {
      /* ignore */
    }
  }
}
