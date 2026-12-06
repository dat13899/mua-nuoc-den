// GĐ36 — Cloudflare Worker + Durable Object for 2–4 player Co-op rooms.
// Wraps the pure CoopRoom state machine (../src/coopRoom.ts) over WebSockets.
// Deploy separately with: npx wrangler deploy -c worker/wrangler.coop.jsonc
// (kept separate from root static wrangler.jsonc so static deploys never break
// if Durable Objects is not yet enabled on the Cloudflare account).

import { CoopRoom } from '../../src/coopRoom';
import {
  decodeClient,
  encodeServer,
  isValidRoomCode,
  normalizeRoomCode,
} from '../../src/netProtocol';

export interface Env {
  COOP_ROOMS: DurableObjectNamespace;
}

export class SurvivalRoomDO {
  private room: CoopRoom | null = null;
  private sockets = new Map<number, WebSocket>();

  constructor(_state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const code = normalizeRoomCode(url.pathname.split('/').pop() ?? '');
    if (!isValidRoomCode(code)) {
      return new Response('Invalid room code', { status: 400 });
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response(JSON.stringify({ ok: true, code, players: this.room?.size ?? 0 }), {
        headers: { 'content-type': 'application/json' },
      });
    }
    if (!this.room) this.room = new CoopRoom(code);

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    const joined = this.room.join('Người chơi', Date.now());
    if (!joined) {
      server.send(encodeServer({ t: 'error', reason: 'full' }));
      server.close(1013, 'Room full');
      return new Response(null, { status: 101, webSocket: client });
    }

    const myId = joined.id;
    this.sockets.set(myId, server);
    this.dispatch(joined.out);

    server.addEventListener('message', (ev) => {
      if (!this.room || typeof ev.data !== 'string') return;
      const msg = decodeClient(ev.data);
      if (!msg) {
        server.send(encodeServer({ t: 'error', reason: 'bad_msg' }));
        return;
      }
      const out = this.room.handle(myId, msg, Date.now());
      this.dispatch(out);
    });

    const cleanup = (): void => {
      this.sockets.delete(myId);
      if (this.room) {
        const out = this.room.leave(myId);
        this.dispatch(out);
      }
    };
    server.addEventListener('close', cleanup);
    server.addEventListener('error', cleanup);

    return new Response(null, { status: 101, webSocket: client });
  }

  private dispatch(out: ReturnType<CoopRoom['handle']>): void {
    for (const item of out) {
      const payload = encodeServer(item.msg);
      if (item.to === 'all') {
        for (const ws of this.sockets.values()) {
          try { ws.send(payload); } catch { /* ignore dead socket */ }
        }
      } else if (item.to === 'others') {
        for (const [id, ws] of this.sockets.entries()) {
          if (id === item.from) continue;
          try { ws.send(payload); } catch { /* ignore */ }
        }
      } else {
        const ws = this.sockets.get(item.to);
        if (ws) {
          try { ws.send(payload); } catch { /* ignore */ }
        }
      }
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/room/')) {
      const code = normalizeRoomCode(url.pathname.slice('/api/room/'.length));
      if (!isValidRoomCode(code)) {
        return new Response('Bad room code', { status: 400 });
      }
      const id = env.COOP_ROOMS.idFromName(code);
      return env.COOP_ROOMS.get(id).fetch(request);
    }
    return new Response('Zomboid Hanoi 1993 Co-op Worker OK', { status: 200 });
  },
};
