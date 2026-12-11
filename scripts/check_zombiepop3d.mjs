// Zombie meta-population 3D check (refactor S9 — zombie x5): thế giới
// 900 con (normal), chỉ ~250 con gần là entity thật chạy AI; còn lại
// chỉ là con số theo cell 300×300m (mô hình đếm — meta.count BAO GỒM
// cả zombie live; materialize không trừ meta, giết mới trừ).
// Runtime test qua esbuild bundle (pattern check_zombieindex3d.mjs) +
// static wiring asserts trên main3d.ts / zombieAi3d.ts / autotest3d.ts.
// Fail-on-old: FAILS on master 73b3114 (no zombiePop3d.ts).
// Run: node scripts/check_zombiepop3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const sameSet = (a, b) => {
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
};

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const aiSrc = readFileSync('src/renderer3d/zombieAi3d.ts', 'utf8');
const popSrc = readFileSync('src/renderer3d/zombiePop3d.ts', 'utf8');
const simSrc = readFileSync('src/renderer3d/zombieSim3d.ts', 'utf8'); // S10c: sim zombie lives here
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const count = (src, sub) => src.split(sub).length - 1;

// --- 0. Tĩnh: module thuần + wiring trong main3d -------------------------
check('zombiepop: no three import', !/from\s+['"]three['"]/.test(popSrc) && !popSrc.includes("require('three')"), 'imports three');
check('zombiepop: no document usage', !/\bdocument\./.test(popSrc), 'touches document');
check('zombiepop: no window usage', !/\bwindow\./.test(popSrc), 'touches window');
check('zombiepop: exports init/materialize/dematerialize/noteKill', popSrc.includes('export function initZombiePop') && popSrc.includes('export function materialize') && popSrc.includes('export function dematerialize') && popSrc.includes('export function noteKill'), 'missing export');
check('zombiepop: exports migrate/respawn/serialize/deserialize', popSrc.includes('export function migrateMeta') && popSrc.includes('export function respawnMeta') && popSrc.includes('export function serializeZombiePop') && popSrc.includes('export function deserializeZombiePop'), 'missing export');
check('zombiepop: MAX_ZOMBIES = ZOMBIE_SLOTS (256)', main3d.includes('const MAX_ZOMBIES = ZOMBIE_SLOTS;'), 'MAX_ZOMBIES not ZOMBIE_SLOTS');
check('zombiepop: liveCap 250 + slots 256', popSrc.includes('export const LIVE_CAP = 250') && popSrc.includes('export const ZOMBIE_SLOTS = 256'), 'caps wrong');
check('zombiepop: world 900 = 225/zone', popSrc.includes('export const WORLD_PER_ZONE = 225'), 'WORLD_PER_ZONE wrong');
check('zombiepop: new run init pop', main3d.includes('zombiePop = initZombiePop(state.difficulty)'), 'no init in startNewCharacterRun');
check('zombiepop: loadZone restore meta from save', main3d.includes("restoreSave(restore, buildSaveCtx(fileSlug, restore), 'pre-spawn')") && popSrc.includes('deserializeZombiePop(data.zombieMeta'), 'no deserialize in loadZone');
check('zombiepop: save writes zombieMeta', popSrc.includes('zombieMeta: p ? serializeZombiePop(p) : undefined'), 'no zombieMeta in saveGame');
check('zombiepop: kill subtracts meta', main3d.includes('noteKill(zombiePop, state.zoneSlug, zb.x, zb.z, zb.kind as PopKind, zb.metaCell)'), 'no noteKill in damageZombie');
check('zombiepop: hourly migrate + respawn', popSrc.includes('migrateMeta(pop, ctx.zoneSlug') && popSrc.includes('respawnMeta(pop, ctx.zoneSlug'), 'no hourly migrate/respawn');
check('zombiepop: tick 1/s in animate (S10c: through sim; S11: debugFlags)', main3d.includes('if (aiFrameNo % 60 === 0 && !debugFlags.freezeZombies) zombieSim.tickPop();'), 'no tickPop call');
check('zombiepop: tier gating in zombie sim (S10c)', simSrc.includes('const distSq = dx * dx + dz * dz;') && simSrc.includes('const tier = zombieTierForSq(distSq);') && simSrc.includes('const stepped = shouldStepTier(tier, f.frameNo, i);') && simSrc.includes('if (!f.frozen && stepped) {') && !simSrc.includes('Math.hypot(p.x - zb.x, p.z - zb.z)'), 'no tier gating');
check('zombiepop: tier 0 only may bang (S10c)', simSrc.includes('}, h.zombies(), h.index(), tier === 0);'), 'allowBang not tier-gated');
check('zombiepop: separation tier 0-1 (S10c)', simSrc.includes('if (tier <= 1) {') && simSrc.includes('separationPush(zb.x, zb.z, o.x, o.z, this.sepPushScratch, SEPARATION_DIST)'), 'no separation');
check('zombiepop: tier 2 far mesh hidden', main3d.includes('if (r.tier === 2 && r.distSq > RENDER_HIDE_DIST_SQ) {'), 'no tier-2 render hide');
check('zombiepop: Q7 world closures hoisted (S10c: passed as stepFrame.world)', main3d.includes('const zombieStepWorld: Pick<AiWorld,') && main3d.includes('world: zombieStepWorld,') && simSrc.includes('...f.world,') && count(main3d, 'doorPlanks: (bIdx) => interiorMgr.barricades.get(bIdx)') === 1 && count(main3d, 'windowPlanks: (bIdx) => interiorMgr.windowBarricades.get(bIdx)') === 1, 'closures still inline in step call');
check('zombiepop: tickZombiePop 300m by squared dist (S10c)', simSrc.includes('distSq > TIER2_DIST_SQ') && simSrc.includes('distSq <= TIER2_DIST_SQ'), 'tickZombiePop still hypot');
check('zombiepop: Q13 tickZombiePop 1 vòng duy nhất (gom far + đếm live) (S10c)', simSrc.includes('if (zb.fromMeta && !zb.siege && distSq > TIER2_DIST_SQ) { far.push(i); continue; }'), 'tickZombiePop still two loops');
check('zombiepop: siege zombies flagged siege (S10c)', count(simSrc, 'siege: true') >= 2, String(count(simSrc, 'siege: true')));
check('zombiepop: autotest registered', autotestSrc.includes('zombiepop: () => this.autotestZombiepop()') && autotestSrc.includes("'zombiepop'"), 'zombiepop autotest not registered');
check('zombiepop: check_all registers it', checkAll.includes('check_zombiepop3d.mjs'), 'not in check_all.mjs');
check('zombiepop: allowBang param in zombieAi3d', aiSrc.includes('allowBang = true') && aiSrc.includes('if (!allowBang && (s.state === \'bangDoor\' || s.state === \'bangWindow\'))'), 'allowBang missing');

// --- Bundle + import -------------------------------------------------------
let m;
{
  const out = join(tmpdir(), 'check-zombiepop3d-bundle.mjs');
  try {
    buildSync({ entryPoints: ['scripts/check-zombiepop3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL  zombiepop: bundle failed: ${e.message}`);
    process.exit(1);
  }
  m = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
}
check('zombiepop: bundle exports initZombiePop', typeof m.initZombiePop === 'function' && typeof m.materialize === 'function' && typeof m.ZombieAi3D === 'function');

// --- 1. Tổng dân số theo độ khó --------------------------------------------
{
  const pN = m.initZombiePop('normal');
  const pH = m.initZombiePop('hard');
  const pA = m.initZombiePop('apocalypse');
  check('pop: normal total 900', m.totalZombies(pN) === 900 && pN.worldTarget === 900, String(m.totalZombies(pN)));
  check('pop: hard total 1080 (×1.2)', m.totalZombies(pH) === 1080 && pH.worldTarget === 1080, String(m.totalZombies(pH)));
  check('pop: apocalypse total 1260 (×1.4)', m.totalZombies(pA) === 1260 && pA.worldTarget === 1260, String(m.totalZombies(pA)));
  for (const z of ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai']) {
    check(`pop: zone ${z} = 225 (normal)`, m.zoneTotal(pN, z) === 225, String(m.zoneTotal(pN, z)));
  }
  check('pop: liveCap 250', pN.liveCap === 250, String(pN.liveCap));
  check('pop: 271 cell meta', pN.meta.size === 271, String(pN.meta.size));
  // Loại zombie theo chu kỳ 12: cell 4 con = 1 brute + 2 runner + 1 walker.
  const c00 = pN.meta.get('hoang-cau:0,0');
  check('pop: cell 0,0 hoang-cau có 4 con (1 brute, 2 runner)', c00.count === 4 && c00.brutes === 1 && c00.runners === 2, JSON.stringify(c00));
}

// --- 2. Cell có người ở khớp map JSON (regen map → check nhắc cập nhật) ---
{
  const expected = { 'hoang-cau': 57, 'pho-co': 62, 'ga-hanoi': 67, 'bach-mai': 85 };
  for (const [zone, n] of Object.entries(expected)) {
    const map = JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
    const cells = new Set();
    for (const r of map.roads ?? []) for (const [x, z] of r.pts) cells.add(`${Math.floor(x / 300)},${Math.floor(z / 300)}`);
    for (const b of map.buildings ?? []) for (const [x, z] of b.poly) cells.add(`${Math.floor(x / 300)},${Math.floor(z / 300)}`);
    check(`pop: ${zone} có ${n} cell (map JSON)`, cells.size === n, String(cells.size));
    check(`pop: zoneCellKeys(${zone}) khớp map JSON`, sameSet(m.zoneCellKeys(zone), [...cells]), 'mismatch — map regen? cập nhật ZONE_CELLS');
  }
}

// --- 3. materialize: rải đều, không vượt availability ----------------------
{
  const pop = m.initZombiePop('normal');
  const zone = 'hoang-cau';
  // Người chơi ở (0,0): 3×3 cell quanh, mỗi cell 3–4 con.
  const plans = m.materialize(pop, zone, 0, 0, 10, new Map());
  check('materialize: budget 10 → đúng 10', plans.length === 10, String(plans.length));
  const in3x3 = plans.every((p) => {
    const [, cxcz] = p.key.split(':');
    const [cx, cz] = cxcz.split(',').map(Number);
    return Math.abs(cx) <= 1 && Math.abs(cz) <= 1 && p.key.startsWith(`${zone}:`);
  });
  check('materialize: chỉ cell trong 3×3 quanh người chơi', in3x3);
  const perCell = {};
  for (const p of plans) perCell[p.key] = (perCell[p.key] ?? 0) + 1;
  const roundRobin = Object.values(perCell).every((n) => n <= 2);
  check('materialize: rải đều (mỗi cell ≤2 trong 10 con đầu)', roundRobin, JSON.stringify(perCell));
  const kindsOk = plans.every((p) => ['walker', 'runner', 'brute'].includes(p.kind));
  check('materialize: kind hợp lệ', kindsOk);
  // Live đã đầy 1 cell thì cell đó không cho thêm.
  const liveByCell = new Map();
  for (const p of plans) {
    const e = liveByCell.get(p.key) ?? { count: 0, runners: 0, brutes: 0 };
    e.count++;
    if (p.kind === 'runner') e.runners++;
    else if (p.kind === 'brute') e.brutes++;
    liveByCell.set(p.key, e);
  }
  const cell00 = pop.meta.get('hoang-cau:0,0');
  liveByCell.set('hoang-cau:0,0', { count: cell00.count, runners: cell00.runners, brutes: cell00.brutes });
  const plans2 = m.materialize(pop, zone, 0, 0, 10, liveByCell);
  check('materialize: cell đã đầy không cho thêm', !plans2.some((p) => p.key === 'hoang-cau:0,0'), plans2.map((p) => p.key).join(','));
  check('materialize: không vượt availability', plans2.every((p) => {
    const live = liveByCell.get(p.key);
    return !live || live.count < pop.meta.get(p.key).count;
  }));
  check('materialize: budget 0 → rỗng', m.materialize(pop, zone, 0, 0, 0, new Map()).length === 0);
}

// --- 4. Giết 10 con gần → meta giảm đúng 10, đúng cell --------------------
{
  const pop = m.initZombiePop('normal');
  const zone = 'hoang-cau';
  const total0 = m.totalZombies(pop);
  const cellKey = 'hoang-cau:0,0';
  const before = pop.meta.get(cellKey).count; // 4
  // Giết cả 4 con trong cell (2 walker + 1 runner + 1 brute, đúng loại).
  const cell = pop.meta.get(cellKey);
  const kinds = [];
  for (let j = 0; j < cell.count; j++) kinds.push(j % 12 === 0 ? 'brute' : j % 12 <= 2 ? 'runner' : 'walker');
  for (const k of kinds) check(`kill: noteKill ${k} trong cell 0,0 trả true`, m.noteKill(pop, zone, 150, 150, k, cellKey));
  check('kill: cell 0,0 về 0 sau khi giết 4', pop.meta.get(cellKey).count === 0, String(pop.meta.get(cellKey).count));
  check('kill: tổng giảm đúng 4', m.totalZombies(pop) === total0 - 4, String(m.totalZombies(pop)));
  check('kill: giết thêm ở cell rỗng trả false, không âm', m.noteKill(pop, zone, 150, 150, 'walker', cellKey) === false && pop.meta.get(cellKey).count === 0);
  // Giết 6 con nữa ở 2 cell kề (mỗi cell normal chỉ 4 con): tổng giảm đúng 10.
  for (let j = 0; j < 4; j++) m.noteKill(pop, zone, 150, 450, 'walker', 'hoang-cau:0,1');
  for (let j = 0; j < 2; j++) m.noteKill(pop, zone, 150, 750, 'walker', 'hoang-cau:0,2');
  check('kill: 10 con gần → tổng giảm đúng 10', m.totalZombies(pop) === total0 - 10, String(total0 - m.totalZombies(pop)));
  check('kill: cell 0,1 về 0 sau khi giết 4', pop.meta.get('hoang-cau:0,1').count === 0, String(pop.meta.get('hoang-cau:0,1').count));
  check('kill: cell 0,2 giảm đúng 2', pop.meta.get('hoang-cau:0,2').count === 2, String(pop.meta.get('hoang-cau:0,2').count));
  // noteKill không có originCell thì trừ cell tại vị trí chết.
  const pop2 = m.initZombiePop('normal');
  const t0 = m.totalZombies(pop2);
  m.noteKill(pop2, zone, 150, 150, 'walker');
  check('kill: không originCell → trừ cell tại vị trí', pop2.meta.get('hoang-cau:0,0').count === 3 && m.totalZombies(pop2) === t0 - 1);
}

// --- 5. Dematerialize không đổi meta; quay lại materialize lại đúng số ----
{
  const pop = m.initZombiePop('normal');
  const zone = 'hoang-cau';
  const total0 = m.totalZombies(pop);
  const key = m.dematerialize(pop, zone, { x: 150, z: 150, kind: 'walker' });
  check('dematerialize: trả đúng key cell', key === 'hoang-cau:0,0', key);
  check('dematerialize: tổng meta không đổi', m.totalZombies(pop) === total0, String(m.totalZombies(pop)));
  // Mô phỏng tick: live trong cell 0,0 đang đầy (4/4) → không
  // materialize thêm; dematerialize 1 con (caller bỏ khỏi
  // liveByCell, còn 3/4) → materialize lại đúng 1 con đó.
  const liveByCell = new Map([['hoang-cau:0,0', { count: 4, runners: 2, brutes: 1 }]]);
  const before = m.materialize(pop, zone, 0, 0, 10, liveByCell).filter((p) => p.key === 'hoang-cau:0,0').length;
  liveByCell.set('hoang-cau:0,0', { count: 3, runners: 2, brutes: 1 });
  const after = m.materialize(pop, zone, 0, 0, 10, liveByCell).filter((p) => p.key === 'hoang-cau:0,0').length;
  check('dematerialize→materialize: quay lại cho lại đúng số', before === 0 && after === 1, `${before} → ${after}`);
}

// --- 6. Respawn Zomboid B42: 10% mục tiêu / 72h, chỉ cell unseen ≥16h -----
{
  const zone = 'hoang-cau';
  const now = 10000; // phút tuyệt đối: lastSeen/lastRespawn ban đầu = 0
  const pop = m.initZombiePop('normal');
  const killCell = (p, key) => {
    // Giết đúng loại theo chu kỳ 12 để bộ đếm loại không lệch.
    // Chốt số lượng trước (noteKill giảm count trong lúc lặp).
    const c = p.meta.get(key);
    const n = c.count;
    for (let j = 0; j < n; j++) m.noteKill(p, zone, 150, 150, j % 12 === 0 ? 'brute' : j % 12 <= 2 ? 'runner' : 'walker', key);
  };
  killCell(pop, 'hoang-cau:0,0');
  check('respawn: cell 0,0 về 0 trước khi hồi', pop.meta.get('hoang-cau:0,0').count === 0);
  const added = m.respawnMeta(pop, zone, now);
  check('respawn: hồi ít nhất 1 con (10% của target 4 → floor 0 → max 1)', added >= 1 && pop.meta.get('hoang-cau:0,0').count === 1, `added=${added} count=${pop.meta.get('hoang-cau:0,0').count}`);
  check('respawn: không hồi vượt target', [...pop.meta.values()].every((c) => c.count <= c.target));
  // Cell vừa thấy (unseen < 16h) thì không hồi.
  const pop2 = m.initZombiePop('normal');
  killCell(pop2, 'hoang-cau:0,0');
  m.touchCellsNear(pop2, zone, 150, 150, now); // vừa thấy ở now
  m.respawnMeta(pop2, zone, now + 100); // chỉ 100 phút sau (< 16h)
  check('respawn: cell vừa thấy (<16h) không hồi', pop2.meta.get('hoang-cau:0,0').count === 0, String(pop2.meta.get('hoang-cau:0,0').count));
  // Cell hồi gần đây (< 72h) thì không hồi tiếp.
  const pop3 = m.initZombiePop('normal');
  killCell(pop3, 'hoang-cau:0,0');
  pop3.meta.get('hoang-cau:0,0').lastRespawnAbsMin = now;
  m.respawnMeta(pop3, zone, now + 1000); // unseen đủ, nhưng mới hồi 1000 phút trước
  check('respawn: mới hồi <72h không hồi tiếp', pop3.meta.get('hoang-cau:0,0').count === 0, String(pop3.meta.get('hoang-cau:0,0').count));
  // touchCellsNear chỉ đánh dấu cell trong 300m.
  const pop4 = m.initZombiePop('normal');
  m.touchCellsNear(pop4, zone, 150, 150, 5000);
  check('touchCellsNear: cell gần được đánh dấu', pop4.meta.get('hoang-cau:0,0').lastSeenAbsMin === 5000, String(pop4.meta.get('hoang-cau:0,0').lastSeenAbsMin));
  check('touchCellsNear: cell xa (>300m) không đổi', pop4.meta.get('hoang-cau:3,3').lastSeenAbsMin === 0, String(pop4.meta.get('hoang-cau:3,3').lastSeenAbsMin));
}

// --- 7. Migrate: tổng giữ nguyên, cell gần tiếng động tăng -----------------
{
  const pop = m.initZombiePop('normal');
  const zone = 'hoang-cau';
  const total0 = m.totalZombies(pop);
  const noiseCellBefore = pop.meta.get('hoang-cau:0,0').count;
  const moved = m.migrateMeta(pop, zone, [{ x: 150, z: 150, r: 600 }]);
  check('migrate: có zombie di cư về phía tiếng động (cell 3–4 con vẫn di cư ≥1)', moved > 0, String(moved));
  check('migrate: tổng toàn thế giới giữ nguyên', m.totalZombies(pop) === total0, String(m.totalZombies(pop)));
  check('migrate: cell chứa tiếng động tăng', pop.meta.get('hoang-cau:0,0').count > noiseCellBefore, `${noiseCellBefore} → ${pop.meta.get('hoang-cau:0,0').count}`);
  check('migrate: không cell nào âm', [...pop.meta.values()].every((c) => c.count >= 0 && c.runners >= 0 && c.brutes >= 0));
  check('migrate: không tiếng động → không di cư', m.migrateMeta(m.initZombiePop('normal'), zone, []) === 0);
  // Quận khác không bị ảnh hưởng.
  const pop2 = m.initZombiePop('normal');
  const phoBefore = m.zoneTotal(pop2, 'pho-co');
  m.migrateMeta(pop2, zone, [{ x: 150, z: 150, r: 600 }]);
  check('migrate: chỉ di cư trong quận có tiếng động', m.zoneTotal(pop2, 'pho-co') === phoBefore, String(m.zoneTotal(pop2, 'pho-co')));
}

// --- 8. Tier AI + separation -------------------------------------------------
{
  check('tier: 0m→0, 40m→0, 41m→1', m.zombieTierFor(0) === 0 && m.zombieTierFor(40) === 0 && m.zombieTierFor(41) === 1);
  check('tier: 120m→1, 121m→2', m.zombieTierFor(120) === 1 && m.zombieTierFor(121) === 2);
  check('tier: 300m→2, 301m→3', m.zombieTierFor(300) === 2 && m.zombieTierFor(301) === 3);
  check('tierSq: 0→0, 1600→0, 1601→1', m.zombieTierForSq(0) === 0 && m.zombieTierForSq(1600) === 0 && m.zombieTierForSq(1601) === 1);
  check('tierSq: 14400→1, 14401→2', m.zombieTierForSq(14400) === 1 && m.zombieTierForSq(14401) === 2);
  check('tierSq: 90000→2, 90001→3', m.zombieTierForSq(90000) === 2 && m.zombieTierForSq(90001) === 3);
  check('tierSq: khớp zombieTierFor trên mọi mét 0–400', [0, 1, 39, 40, 41, 119, 120, 121, 299, 300, 301, 400].every((d) => m.zombieTierFor(d) === m.zombieTierForSq(d * d)));
  check('tier: tier 0 step mọi frame', [0, 1, 2, 3].every((f) => m.shouldStepTier(0, f, 0)));
  let t1 = 0; for (let f = 0; f < 4; f++) if (m.shouldStepTier(1, f, 0)) t1++;
  check('tier: tier 1 step đúng 1/4 frame', t1 === 1, String(t1));
  let t1s = 0; for (let f = 0; f < 4; f++) if (m.shouldStepTier(1, f, 1)) t1s++;
  check('tier: tier 1 lệch pha theo slot', t1s === 1 && !m.shouldStepTier(1, 0, 1) && m.shouldStepTier(1, 3, 1), 'phase wrong');
  let t2 = 0; for (let f = 0; f < 60; f++) if (m.shouldStepTier(2, f, 0)) t2++;
  check('tier: tier 2 step đúng 1/60 frame', t2 === 1, String(t2));
  check('tier: tier 2 lệch pha theo slot', m.shouldStepTier(2, 7, 7) && !m.shouldStepTier(2, 0, 7));
  check('tier: tier 3 không bao giờ step', [0, 1, 59, 60, 1000].every((f) => !m.shouldStepTier(3, f, 0)));
  // Q12: separationPush ghi vào out tái dùng, trả void (không cấp
  // phát object {dx,dz} mới mỗi neighbour).
  const sepOut = { dx: 0, dz: 0 };
  check('separation: ghi vào out, trả void', m.separationPush(0, 0, 0.5, 0, sepOut) === undefined, 'returns a value');
  check('separation: 0.5m → đẩy ra 0.15m mỗi bên', Math.abs(sepOut.dx - (-0.15)) < 1e-9 && sepOut.dz === 0, JSON.stringify(sepOut));
  m.separationPush(0, 0, 5, 0, sepOut);
  check('separation: đủ xa → không đẩy', sepOut.dx === 0 && sepOut.dz === 0);
  m.separationPush(0, 0, 0, 0, sepOut);
  check('separation: trùng vị trí → đẩy +X 0.4m', sepOut.dx === 0.4 && sepOut.dz === 0);
  m.separationPush(0, 0, 0.8, 0, sepOut);
  check('separation: đúng biên 0.8m → không đẩy', sepOut.dx === 0);
  check('tier: RENDER_HIDE_DIST 150 trong tier 2', m.RENDER_HIDE_DIST === 150, String(m.RENDER_HIDE_DIST));
}

// --- 9. Serialize / deserialize ---------------------------------------------
{
  const pop = m.initZombiePop('hard');
  m.noteKill(pop, 'hoang-cau', 150, 150, 'walker', 'hoang-cau:0,0');
  const rows = m.serializeZombiePop(pop);
  const pop2 = m.deserializeZombiePop(rows, 'hard');
  check('serialize: round-trip giữ tổng + độ khó', m.totalZombies(pop2) === m.totalZombies(pop) && pop2.worldTarget === 1080, String(m.totalZombies(pop2)));
  check('serialize: cell đã giết giữ nguyên sau round-trip', pop2.meta.get('hoang-cau:0,0').count === pop.meta.get('hoang-cau:0,0').count);
  const pop3 = m.deserializeZombiePop(undefined, 'normal');
  check('deserialize: save cũ (không có field) → init mới 900', m.totalZombies(pop3) === 900, String(m.totalZombies(pop3)));
  const bad = m.deserializeZombiePop([['hoang-cau:0,0', { count: -5, runners: 99, brutes: 99, target: 4, lastSeenAbsMin: 0, lastRespawnAbsMin: 0 }], ['khong-biet:9,9', { count: 50, runners: 0, brutes: 0, target: 50, lastSeenAbsMin: 0, lastRespawnAbsMin: 0 }]], 'normal');
  check('deserialize: số âm kẹp 0, loại kẹp ≤ count', bad.meta.get('hoang-cau:0,0').count === 0 && bad.meta.get('hoang-cau:0,0').runners === 0, JSON.stringify(bad.meta.get('hoang-cau:0,0')));
  check('deserialize: key lạ bị bỏ', !bad.meta.has('khong-biet:9,9') && m.totalZombies(bad) < 900, String(m.totalZombies(bad)));
}

// --- 10. Siege không đếm trong meta (tĩnh — xem §0) -----------------------

console.log(fail === 0 ? `\nPASS check_zombiepop3d (${total} checks)` : `\nFAIL check_zombiepop3d (${fail}/${total} failed)`);
process.exit(fail === 0 ? 0 : 1);
