import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ36 check (node, no browser): 2–4 player Co-op protocol validation, CoopRoom
// host election/migration, anti-teleport clamp, heal reach, CoopClient mock-socket
// round-trip & graceful offline error handling, plus MenuScene/MapScene/Worker wiring.
// Run: node scripts/check_gd36_coop_protocol.mjs
import { buildSync } from 'esbuild';
import { readFileSync, existsSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd36-bundle.mjs');
buildSync({ entryPoints: ['scripts/check-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
if (!M.CoopRoom || !M.CoopClient || !M.decodeClient || !M.randomRoomCode) {
  console.log('FAIL  GĐ36 modules missing (old code has no netProtocol / coopRoom / netClient)');
  console.log('\n1 GĐ36 CHECKS FAILED (of 1)');
  process.exit(1);
}
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const {
  randomRoomCode,
  isValidRoomCode,
  decodeClient,
  encodeServer,
  CoopRoom,
  CoopClient,
  MAX_PLAYERS,
} = M;

// --- 1. Room codes & strict message validation ---
const code = randomRoomCode(() => 0.42);
check('room code: 4 unambiguous uppercase chars, rejects I/O/0/1 & wrong length',
  isValidRoomCode(code) && !isValidRoomCode('IO01') && !isValidRoomCode('ABC'));
check('decodeClient: sanitizes HTML/control chars in name & rejects malformed pos/chat',
  decodeClient(JSON.stringify({ t: 'hello', name: '  <Nam>\n ' }))?.name === 'Nam' &&
  decodeClient('{bad json') === null &&
  decodeClient(JSON.stringify({ t: 'pos', x: NaN, y: 0, fx: 1, fy: 0, hp: 100 })) === null &&
  decodeClient(JSON.stringify({ t: 'chat', id: 'not_a_chat' })) === null);

// --- 2. CoopRoom state machine (join cap, host migration, anti-teleport, heal reach) ---
const room = new CoopRoom('HN93');
const j1 = room.join('An', 1000);
const j2 = room.join('Bình', 1000);
const j3 = room.join('Chi', 1000);
const j4 = room.join('Dũng', 1000);
const j5 = room.join('Thừa', 1000);
check(`room cap: admits ${MAX_PLAYERS} players and rejects the 5th`,
  Boolean(j1 && j2 && j3 && j4) && j5 === null && room.host === j1.id);

// Non-host cannot broadcast authoritative 'snap'
check('host authority: peer snap is ignored, host snap broadcasts to others',
  room.handle(j2.id, { t: 'snap', data: { tick: 1 } }, 1100).length === 0 &&
  room.handle(j1.id, { t: 'snap', data: { tick: 1 } }, 1100).length === 1);

// Anti-teleport clamp on sudden 900m jump in 0.1s
room.handle(j1.id, { t: 'pos', x: 10, y: 10, fx: 1, fy: 0, hp: 100, moving: true }, 1100);
room.handle(j1.id, { t: 'pos', x: 900, y: 900, fx: 1, fy: 0, hp: 100, moving: true }, 1200);
const p1View = room.views().find((v) => v.id === j1.id);
check('anti-teleport: clamps impossible position jump', p1View.x < 50 && p1View.y < 50, JSON.stringify(p1View));

// Heal reach check
room.handle(j2.id, { t: 'pos', x: p1View.x + 2, y: p1View.y, fx: 1, fy: 0, hp: 60, moving: false }, 1300);
const healNear = room.handle(j1.id, { t: 'heal', target: j2.id }, 1350);
const healFar = room.handle(j1.id, { t: 'heal', target: j3.id }, 1350);
check('co-op heal: succeeds within 4m reach, rejected when far away',
  healNear.length === 1 && healFar.length === 0);

// Host migration when host leaves
room.leave(j1.id);
check('host migration: promotes next lowest player when host disconnects', room.host === j2.id);

// --- 3. CoopClient end-to-end with mock socket + offline error resilience ---
let sent = [];
let mockSock = null;
const client = new CoopClient(() => {
  mockSock = {
    readyState: 1,
    send: (d) => sent.push(JSON.parse(d)),
    close: () => undefined,
    onopen: null, onmessage: null, onclose: null, onerror: null,
  };
  return mockSock;
});
check('client: connect validates code & sends hello on open',
  client.connect('wss://game.btdat.io.vn', 'hn93', 'Đạt') &&
  (mockSock.onopen(), sent[0]?.t === 'hello'));
mockSock.onmessage({
  data: encodeServer({
    t: 'welcome',
    you: 2,
    host: 1,
    code: 'HN93',
    players: [
      { id: 1, name: 'Host', x: 12, y: -8, fx: 1, fy: 0, hp: 95, moving: true },
      { id: 2, name: 'Đạt', x: 0, y: 0, fx: 0, fy: 1, hp: 100, moving: false },
    ],
  }),
});
check('client: tracks self vs teammates cleanly', !client.isHost && client.others().length === 1 && client.others()[0].name === 'Host');

const badClient = new CoopClient(() => { throw new Error('offline'); });
check('client: offline/failed socket sets error state without throwing',
  !badClient.connect('wss://offline.invalid', 'HN93', 'Test') && badClient.state === 'error');

// --- 4. Worker + Scene wiring ---
check('worker: isolated Durable Object worker & config exist without breaking static wrangler.jsonc',
  existsSync('worker/src/index.ts') &&
  existsSync('worker/wrangler.coop.jsonc') &&
  !readFileSync('wrangler.jsonc', 'utf8').includes('SurvivalRoomDO'));

const menuSrc = readFileSync('src/scenes/MenuScene.ts', 'utf8');
const mapSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MenuScene & MapScene wire Co-op room join/create, teammate rendering & quick chat',
  menuSrc.includes('coopCode') &&
  mapSrc.includes("from '../netClient'") &&
  mapSrc.includes('drawCoopPeers('));

console.log(fail ? `\n${fail} GĐ36 CHECK(S) FAILED (of ${total})` : `\nALL GĐ36 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
