// Sét đánh bén lửa 3D check: sét gần (hash ngày-giờ) giết zombie /
// giật người chơi ngoài trời / bén nhà (vào houseFires) / bén cây
// (treeFires 3 giờ, lan cây gần, kéo zombie 15m), save `treeFires`,
// block giờ 'treefire' sau 'fire' trước 'zombiepop'.
// Runtime test qua esbuild bundle (pattern check_fire3d.mjs) +
// static wiring asserts trên main3d.ts / clock3d / save3d / weather3d.
// Fail-on-old: FAILS on master 113dd81 (no lightningfire3d.ts).
// Run: node scripts/check_lightningfire3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

const out = join(tmpdir(), 'check-lightningfire3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-lightningfire3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const src = readFileSync('src/renderer3d/lightningfire3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const clockSrc = readFileSync('src/renderer3d/clock3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const weatherSrc = readFileSync('src/renderer3d/weather3d.ts', 'utf8');
const siegeSrc = readFileSync('src/renderer3d/siege3d.ts', 'utf8');
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkClock = readFileSync('scripts/check_clock3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('lightningfire3d: no three import', !/from\s+['"]three['"]/.test(src), 'imports three');
check('lightningfire3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('lightningfire3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('lightningfire3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('lightningfire3d: exports resolve + tick + hourly + save + parse',
  src.includes('export function resolveLightningStrike') && src.includes('export function tickTreeFiresHourly')
  && src.includes('export function registerTreeFireHourly') && src.includes('export function registerTreeFireSave')
  && src.includes('export function parseTreeFires') && src.includes('export function tryIgniteTree')
  && src.includes('export function nearestTree') && src.includes('export function treeFireHudText'), 'missing export');

// --- 1. Hằng số cân bằng --------------------------------------------------
check('consts: shock 10m -30 máu / kill 10m 999 dmg',
  m.LIGHTNINGFIRE3D.playerShockRadius === 10 && m.LIGHTNINGFIRE3D.playerShockDamage === 30
  && m.LIGHTNINGFIRE3D.zombieKillRadius === 10 && m.LIGHTNINGFIRE3D.zombieKillDamage === 999, '');
check('consts: bén nhà 6m 0.5 / bén cây 8m 0.5 (× mưa 0.25) / nhà sét bén ở độ cháy 100',
  m.LIGHTNINGFIRE3D.houseIgniteDist === 6 && m.LIGHTNINGFIRE3D.houseIgniteChance === 0.5
  && m.LIGHTNINGFIRE3D.houseIgniteIntensity === 100
  && m.LIGHTNINGFIRE3D.treeIgniteDist === 8 && m.LIGHTNINGFIRE3D.treeIgniteChance === 0.5, '');
check('consts: cây cháy 3h / lan 8m 0.12 / ồn 15m / toast gần 150m',
  m.LIGHTNINGFIRE3D.treeBurnHours === 3 && m.LIGHTNINGFIRE3D.treeSpreadDist === 8
  && m.LIGHTNINGFIRE3D.treeSpreadChancePerHour === 0.12 && m.LIGHTNINGFIRE3D.treeNoiseRadius === 15
  && m.LIGHTNINGFIRE3D.nearToastDist === 150, '');
check('consts: sét gần 8% (6–15m) — STORM3D',
  m.STORM3D.lightningCloseChance === 0.08 && m.STORM3D.lightningCloseDistMin === 6
  && m.STORM3D.lightningCloseDistMax === 15 && m.STORM3D.lightningCloseSalt === 45, '');

// --- 2. Sét gần xác định theo (ngày, giờ) ---------------------------------
// Giờ sét đầu tiên trong mùa là ngày 34 giờ 1 (scan động của
// check_clock3d cũng ra giờ này) — KHÔNG phải sét gần, nên test
// sét cũ vẫn xanh; giờ sét gần đầu tiên là ngày 74 giờ 5.
check('close: ngày 34 giờ 1 không gần (fixture sét cũ)',
  m.lightningStrikesThisHour(34, 1) && !m.lightningIsCloseStrike(34, 1), '');
check('close: ngày 74 giờ 5 là sét gần đầu mùa',
  m.lightningStrikesThisHour(74, 5) && m.lightningIsCloseStrike(74, 5), '');
{
  let strikeHours = 0, closeHours = 0;
  for (let d = 30; d <= 120; d++) {
    for (let h = 0; h < 24; h++) {
      if (!m.lightningStrikesThisHour(d, h)) continue;
      strikeHours++;
      if (m.lightningIsCloseStrike(d, h)) closeHours++;
    }
  }
  check('close: ~8% số giờ sét trong mùa là sét gần (5/64)',
    strikeHours === 64 && closeHours === 5, `${strikeHours} giờ sét, ${closeHours} gần`);
}

// --- 3. Cây cháy: helper ----------------------------------------------------
{
  const fires = [];
  const f = m.tryIgniteTree(fires, 'hoang-cau', 20, 0, 32, 3000);
  check('tree: mới bén = 3 giờ còn cháy', f !== null && f.hoursLeft === 3 && f.zone === 'hoang-cau' && f.x === 20, JSON.stringify(f));
  check('tree: cây đang cháy không bén lại', m.tryIgniteTree(fires, 'hoang-cau', 20, 0, 32, 3000) === null, '');
  check('tree: isTreeBurning / findTreeFire theo khoảng cách < 1m',
    m.isTreeBurning(fires, 'hoang-cau', 20.4, 0.2) && m.findTreeFire(fires, 'bach-mai', 20, 0) === undefined, '');
  check('tree: nearestTree tìm cây gần nhất',
    (() => {
      const n = m.nearestTree([{ x: 100, z: 0 }, { x: 20, z: 0 }, { x: 26, z: 0 }], 21, 0);
      return n !== null && n.x === 20 && n.dist === 1;
    })(), '');
  check('tree: nearestTree rỗng -> null', m.nearestTree([], 0, 0) === null, '');
}

// --- Mock host cho resolve + tick -------------------------------------------
// Nhà: 0 tại (0,0) 1 tầng (tường = vòng r=5 quanh tâm), 1 tại (100,0).
// Cây: (20,0), (26,0) cách nhau 6m (< 8m lan được), (100,0) xa.
// Người chơi mặc định tại (50,50) ngoài trời.
const mkStrikeWorld = (over = {}) => {
  const houses = [
    { bIdx: 0, x: 0, z: 0, floors: 1 },
    { bIdx: 1, x: 100, z: 0, floors: 1 },
  ];
  const trees = [{ x: 20, z: 0 }, { x: 26, z: 0 }, { x: 100, z: 0 }];
  const w = {
    fires: [], treeFires: [],
    px: 50, pz: 50, inside: -1,
    zombies: [],
    hp: 0, damaged: [], alerts: [],
    ...over,
  };
  const host = {
    zone: () => 'hoang-cau',
    fires: () => w.fires,
    houseFloors: (bIdx) => houses.find((h) => h.bIdx === bIdx)?.floors ?? 1,
    nearestHouseDist: (x, z) => {
      let best = null;
      for (const h of houses) {
        const d = Math.max(0, Math.hypot(x - h.x, z - h.z) - 5);
        if (!best || d < best.dist) best = { bIdx: h.bIdx, dist: d };
      }
      return best;
    },
    trees: () => trees,
    treeFires: () => w.treeFires,
    px: () => w.px,
    pz: () => w.pz,
    playerInsideBIdx: () => w.inside,
    addHp: (d) => { w.hp += d; },
    zombies: () => w.zombies,
    damageZombie: (i, dmg) => {
      const zb = w.zombies[i];
      if (!zb?.alive) return;
      w.damaged.push({ i, dmg });
      zb.hp -= dmg;
      if (zb.hp <= 0) zb.alive = false;
    },
    alert: (x, z, r) => w.alerts.push({ x, z, r }),
  };
  return { w, host };
};
const rng0 = () => 0; // luôn trúng roll
const rng1 = () => 0.999; // luôn trượt roll

// --- 4. Sét bén nhà ----------------------------------------------------------
{
  const { w, host } = mkStrikeWorld();
  const r = m.resolveLightningStrike(host, 32, 3000, 3, 0, rng0); // sát tường nhà 0 (dist 0)
  check('strike: sét sát nhà -> bén nhà 0 (độ cháy 100, cháy lớn — sống qua giờ bão đầu)',
    r.houseIgnited === 0 && w.fires.length === 1 && w.fires[0].intensity === 100 && w.fires[0].stage === 'smolder',
    JSON.stringify(r));
  check('strike: nhà đã cháy thì sét không bén lại',
    m.resolveLightningStrike(host, 32, 3000, 3, 0, rng0).houseIgnited === null && w.fires.length === 1, '');
}
{
  const { w, host } = mkStrikeWorld();
  const r = m.resolveLightningStrike(host, 32, 3000, 3, 0, () => 0.6); // bén nhà 50%, roll 0.6 trượt
  check('strike: sét bén nhà 50% (roll 0.6 > 0.5 thì không bén)', r.houseIgnited === null && w.fires.length === 0, JSON.stringify(r));
  const r2 = m.resolveLightningStrike(host, 32, 3000, 3, 0, () => 0.4); // roll 0.4 < 0.5 -> bén
  check('strike: sét bén nhà 50% (roll 0.4 < 0.5 thì bén)', r2.houseIgnited === 0, JSON.stringify(r2));
}
{
  const { w, host } = mkStrikeWorld();
  const r = m.resolveLightningStrike(host, 32, 3000, 50, 50, rng0); // xa nhà (dist 45m)
  check('strike: sét xa nhà thì không bén', r.houseIgnited === null && w.fires.length === 0, JSON.stringify(r));
}

// --- 5. Sét bén cây ------------------------------------------------------------
{
  const { w, host } = mkStrikeWorld();
  const r = m.resolveLightningStrike(host, 32, 3000, 20, 0, rng0); // đúng gốc cây (20,0)
  check('strike: sét sát cây -> bén cây (20,0)',
    r.treeIgnited !== null && r.treeIgnited.x === 20 && w.treeFires.length === 1 && w.treeFires[0].hoursLeft === 3,
    JSON.stringify(r));
  check('strike: cây đã cháy thì sét không bén lại',
    m.resolveLightningStrike(host, 32, 3000, 20, 0, rng0).treeIgnited === null && w.treeFires.length === 1, '');
}
{
  const { w, host } = mkStrikeWorld();
  const r = m.resolveLightningStrike(host, 32, 3000, 20, 0, () => 0.6); // bén cây 50%, roll 0.6 trượt
  check('strike: sét bén cây 50% (roll 0.6 > 0.5 thì không bén)', r.treeIgnited === null && w.treeFires.length === 0, JSON.stringify(r));
  const r2 = m.resolveLightningStrike(host, 32, 3000, 20, 0, () => 0.4); // roll 0.4 < 0.5 -> bén
  check('strike: sét bén cây 50% (roll 0.4 < 0.5 thì bén)', r2.treeIgnited !== null && r2.treeIgnited.x === 20, JSON.stringify(r2));
}

// --- 6. Sét giật người + giết zombie -------------------------------------------
{
  const { w, host } = mkStrikeWorld({ px: 5, pz: 0, zombies: [{ alive: true, hp: 100, x: 3, z: 0 }, { alive: true, hp: 100, x: 14, z: 0 }, { alive: false, hp: 0, x: 3, z: 0 }] });
  const r = m.resolveLightningStrike(host, 32, 3000, 3, 0, rng1); // roll trượt -> không bén nhà/cây
  check('strike: người ngoài trời trong 10m thì bị giật -30 máu',
    r.playerHit === true && w.hp === -30, JSON.stringify(r));
  check('strike: zombie trong 10m điểm sét thì chết (999 dmg), ngoài 10m sống, xác không đánh lại',
    r.zombiesKilled === 1 && w.damaged.length === 1 && w.damaged[0].dmg === 999
    && w.zombies[0].alive === false && w.zombies[1].alive === true, JSON.stringify(w.damaged));
}
{
  const { w, host } = mkStrikeWorld({ px: 5, pz: 0, inside: 0, zombies: [] });
  const r = m.resolveLightningStrike(host, 32, 3000, 3, 0, rng1);
  check('strike: người trong nhà thì sét không giật (mái che)',
    r.playerHit === false && w.hp === 0, JSON.stringify(r));
}
{
  const { w, host } = mkStrikeWorld({ px: 30, pz: 0, zombies: [] });
  const r = m.resolveLightningStrike(host, 32, 3000, 3, 0, rng1);
  check('strike: người ngoài 10m thì không bị giật', r.playerHit === false && w.hp === 0, JSON.stringify(r));
}

// --- 7. Tick cây cháy: giờ / lan / tắt -----------------------------------------
const mkTreeWorld = (over = {}) => {
  const trees = [{ x: 20, z: 0 }, { x: 26, z: 0 }, { x: 100, z: 0 }];
  const w = { treeFires: [], alerts: [], ...over };
  const host = {
    zone: () => 'hoang-cau',
    trees: () => trees,
    treeFires: () => w.treeFires,
    alert: (x, z, r) => w.alerts.push({ x, z, r }),
  };
  return { w, host };
};
{
  const { w, host } = mkTreeWorld();
  w.treeFires.push(m.newTreeFire3D('hoang-cau', 20, 0, 32, 3000));
  const r = m.tickTreeFiresHourly(host, 32, 3060, rng1); // roll trượt -> không lan
  check('tick: cây cháy bớt 1 giờ (3 -> 2) + kéo zombie 15m',
    r.spreadTo === 0 && r.burntOut === 0 && w.treeFires.length === 1 && w.treeFires[0].hoursLeft === 2
    && w.alerts.length === 1 && w.alerts[0].r === 15, JSON.stringify(r));
}
{
  const { w, host } = mkTreeWorld();
  w.treeFires.push(m.newTreeFire3D('hoang-cau', 20, 0, 32, 3000));
  const r = m.tickTreeFiresHourly(host, 32, 3060, rng0); // roll trúng -> lan sang cây (26,0) cách 6m
  check('tick: cây cháy lan sang cây gần (26,0) khi roll trúng (cây mới bén 3h rồi trừ 1h cùng tick)',
    r.spreadTo === 1 && w.treeFires.length === 2 && w.treeFires[1].x === 26 && w.treeFires[1].hoursLeft === 2,
    JSON.stringify(w.treeFires));
}
{
  const { w, host } = mkTreeWorld();
  w.treeFires.push(m.newTreeFire3D('hoang-cau', 20, 0, 32, 3000));
  const r = m.tickTreeFiresHourly(host, 32, 3060, () => 0.2); // lan cây 12%, roll 0.2 trượt
  check('tick: lan cây 12% (roll 0.2 > 0.12 thì không lan)', r.spreadTo === 0 && w.treeFires.length === 1, JSON.stringify(r));
}
{
  const { w, host } = mkTreeWorld();
  w.treeFires.push(m.newTreeFire3D('hoang-cau', 20, 0, 32, 3000));
  const r = m.tickTreeFiresHourly(host, 32, 3060, () => 0.05); // roll 0.05 < 0.12 -> lan
  check('tick: lan cây 12% (roll 0.05 < 0.12 thì lan)', r.spreadTo === 1 && w.treeFires.length === 2, JSON.stringify(r));
}
{
  const { w, host } = mkTreeWorld();
  w.treeFires.push(m.newTreeFire3D('hoang-cau', 20, 0, 32, 3000));
  w.treeFires[0].hoursLeft = 1;
  const r = m.tickTreeFiresHourly(host, 32, 3060, rng1);
  check('tick: cây hết giờ thì tắt hẳn (gỡ khỏi danh sách)',
    r.burntOut === 1 && w.treeFires.length === 0, JSON.stringify(r));
}
{
  const { w, host } = mkTreeWorld();
  w.treeFires.push(m.newTreeFire3D('bach-mai', 20, 0, 32, 3000)); // quận khác
  const r = m.tickTreeFiresHourly(host, 32, 3060, rng0);
  check('tick: cây quận khác không tick (không lan, không bớt giờ)',
    r.spreadTo === 0 && r.burntOut === 0 && w.treeFires[0].hoursLeft === 3, JSON.stringify(r));
}
{
  const { w, host } = mkTreeWorld();
  const r = m.tickTreeFiresHourly(host, 32, 3060, rng0);
  check('tick: không có cây cháy thì không làm gì (không alert)',
    r.spreadTo === 0 && r.burntOut === 0 && w.alerts.length === 0, JSON.stringify(r));
}

// --- 8. HUD + wording -----------------------------------------------------------
check('hud: 0 cây -> rỗng, 1 cây -> "1 cây đang cháy!", 2 cây -> số nhiều',
  m.treeFireHudText([], 'hoang-cau') === ''
  && m.treeFireHudText([m.newTreeFire3D('hoang-cau', 20, 0, 32, 0)], 'hoang-cau') === '🔥 1 cây đang cháy!'
  && m.treeFireHudText([m.newTreeFire3D('hoang-cau', 20, 0, 32, 0), m.newTreeFire3D('hoang-cau', 26, 0, 32, 0)], 'hoang-cau') === '🔥 2 cây đang cháy!', '');
check('hud: cây quận khác không đếm',
  m.treeFireHudText([m.newTreeFire3D('bach-mai', 20, 0, 32, 0)], 'hoang-cau') === '', '');
check('wording: toast sét bén nhà/cây/giật/gần/giết có đủ từ khóa',
  m.lightningHouseToast().includes('Sét đánh trúng nhà') && m.lightningHouseToast().includes('bén lửa')
  && m.lightningTreeToast().includes('Sét đánh trúng cây')
  && m.lightningShockToast().includes('BỊ SÉT ĐÁNH TRÚNG') && m.lightningShockToast().includes('−30 máu')
  && m.lightningCloseToast().includes('Sét đánh gần bạn')
  && m.lightningKillToast(2, 3).includes('2 zombie bị sét đánh chết') && m.lightningKillToast(2, 3).includes('3 con hoảng loạn')
  && m.lightningKillToast(0, 2).includes('2 zombie hoảng loạn bỏ chạy'), '');

// --- 9. Save round-trip ------------------------------------------------------------
{
  const fires = [
    m.newTreeFire3D('hoang-cau', 20, 0, 32, 3000),
    { ...m.newTreeFire3D('bach-mai', 26, 0, 40, 5000), hoursLeft: 1 },
  ];
  const back = m.parseTreeFires(m.serializeTreeFires(fires));
  check('save: round-trip giữ nguyên', JSON.stringify(back) === JSON.stringify(fires), JSON.stringify(back));
  check('save: thiếu field -> không cháy', JSON.stringify(m.parseTreeFires(undefined)) === '[]', '');
  check('save: null -> không cháy', JSON.stringify(m.parseTreeFires(null)) === '[]', '');
  const clamped = m.parseTreeFires([{ zone: 'hoang-cau', x: 20.4, z: 0, hoursLeft: 0, startedDay: 0, startedAbsMin: -5 }, { zone: '', x: 1, z: 2 }, 'rác', null]);
  check('save: kẹp hoursLeft 0->1, entry rác bỏ',
    clamped.length === 1 && clamped[0].hoursLeft === 1 && clamped[0].x === 20.4, JSON.stringify(clamped));
  // fragment đăng ký qua registry: assemble có key 'treeFires', restore đọc lại được
  m.registerColdSave();
  m.registerFuelSave();
  m.registerFireSave();
  m.registerTreeFireSave();
  const sample = [m.newTreeFire3D('hoang-cau', 20, 0, 32, 3000)];
  const assembled = m.assembleSave({
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 32, nowAbsMin: 3000,
    cold: { cold: () => ({ exposure: 0, stage: 'none', stageStartMin: 0, sickHours: 0, coughSuppressUntilMin: 0 }), setCold: () => {} },
    fuelStations: { tanks: () => [], setTanks: () => {} },
    fires: { fires: () => [], setFires: () => {} },
    treeFires: { fires: () => sample, setFires: () => {} },
  });
  check('save: assemble có key treeFires', Array.isArray(assembled.treeFires) && assembled.treeFires.length === 1 && assembled.treeFires[0].x === 20, JSON.stringify(assembled.treeFires));
  let restored = null;
  m.restoreSave({ treeFires: [{ zone: 'hoang-cau', x: 26, z: 0, hoursLeft: 2, startedDay: 32, startedAbsMin: 3000 }] }, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 32, nowAbsMin: 3000,
    cold: { cold: () => ({}), setCold: () => {} },
    fuelStations: { tanks: () => [], setTanks: () => {} },
    fires: { fires: () => [], setFires: () => {} },
    treeFires: { fires: () => sample, setFires: (v) => { restored = v; } },
  }, 'main');
  check('save: restore đọc lại cây cháy', restored !== null && restored.length === 1 && restored[0].x === 26 && restored[0].hoursLeft === 2, JSON.stringify(restored));
  const ids = m.saveFragmentIds();
  check('save: fragment treeFires đăng ký sau houseFires', ids[ids.length - 2] === 'houseFires' && ids[ids.length - 1] === 'treeFires', JSON.stringify(ids));
  const keys = m.saveFragmentKeys();
  check('save: key treeFires cuối', keys[keys.length - 1] === 'treeFires', JSON.stringify(keys));
}

// --- 10. Hourly wiring: lightning block + treefire qua dispatcher thật -------------
{
  m.registerSkyHourly();
  m.registerLightningHourly();
  m.registerSiegeHourly();
  m.registerHelicopterHourly();
  m.registerEscapeHourly();
  m.registerDogHourly();
  m.registerRadioHourly();
  m.registerPowerHourly();
  m.registerColdHourly();
  m.registerFireHourly();
  m.registerTreeFireHourly();
  m.registerZombiePopHourly();
  check('hourly: thứ tự treefire sau fire, trước zombiepop',
    JSON.stringify(m.hourlyEntryIds()) === JSON.stringify(['sky', 'lightning', 'siege', 'helicopter', 'escape', 'dog', 'radio', 'power', 'cold', 'fire', 'treefire', 'zombiepop']),
    JSON.stringify(m.hourlyEntryIds()));
  // Fixture sét xa: ngày 34 giờ 1 (không gần) — Math.random stub 0.5
  // -> góc 180°, dist 40+0.5×50=65m; người chơi (100,100) -> điểm sét (35,100).
  const { w, host } = mkStrikeWorld({ px: 100, pz: 100 });
  // Đặt lại thế giới mock quanh điểm sét (35,100): nhà tường sát đó,
  // cây đúng đó, zombie đúng đó + 1 zombie xa.
  const strikeHost = {
    ...host,
    nearestHouseDist: () => ({ bIdx: 0, dist: 0 }),
    houseFloors: () => 1,
    trees: () => [{ x: 35, z: 100 }, { x: 100, z: 100 }],
    zombies: () => w.zombies,
  };
  w.zombies = [{ alive: true, hp: 100, x: 35, z: 100 }, { alive: true, hp: 100, x: 500, z: 500 }];
  const toasts = [];
  const flashes = [];
  let hookCalls = [];
  const sky = {
    setSky: () => {},
    flashLightning: (x, z) => flashes.push({ x, z }),
    zombies: () => w.zombies,
    redirectZombie: () => {},
    onLightningStrike: (sx, sz) => {
      hookCalls.push({ sx, sz });
      return m.resolveLightningStrike(strikeHost, 34, 34 * 1440 + 1 * 60, sx, sz, rng0);
    },
  };
  const fireHost = {
    fires: () => w.fires,
    zone: () => 'hoang-cau',
    stormToday: () => true,
    litCampfires: () => [],
    houses: () => [{ bIdx: 0, x: 35, z: 100, floors: 1 }],
    nearestHouseDist: () => ({ bIdx: 0, dist: 0 }),
    playerInsideBIdx: () => -1,
    generators: () => [],
    alert: (x, z, r) => w.alerts.push({ x, z, r }),
    addHp: (d) => { w.hp += d; },
    destroyGenerator: () => {},
    onBurntOut: () => {},
  };
  const treeHost = {
    zone: () => 'hoang-cau',
    trees: () => [{ x: 35, z: 100 }, { x: 100, z: 100 }],
    treeFires: () => w.treeFires,
    alert: (x, z, r) => w.alerts.push({ x, z, r }),
  };
  const ctx = {
    day: 34, hour: 1, prevAbsMin: 34 * 1440 + 0 * 60, nowAbsMin: 34 * 1440 + 1 * 60,
    zoneSlug: 'hoang-cau', px: 100, pz: 100,
    countItem: () => 0, removeItem: () => {}, itemName: () => undefined,
    toast: (t) => toasts.push(t), save: () => {},
    sky, fire: fireHost, treefire: treeHost,
  };
  const origRandom = Math.random;
  Math.random = () => 0.5; // góc 180° + dist 65m (sét xa, không gần)
  try {
    m.runHourlyCallbacks(ctx);
  } finally {
    Math.random = origRandom;
  }
  check('hourly: sét xa gọi hook đúng điểm sét (35,100) + chớp sáng',
    hookCalls.length === 1 && Math.abs(hookCalls[0].sx - 35) < 0.01 && Math.abs(hookCalls[0].sz - 100) < 0.01 && flashes.length === 1,
    JSON.stringify(hookCalls));
  check('hourly: sét giết zombie đúng điểm sét, zombie xa sống',
    w.zombies[0].alive === false && w.zombies[1].alive === true, JSON.stringify(w.zombies.map((z) => z.alive)));
  check('hourly: sét bén nhà sát điểm sét (vào houseFires, roll 0 bén)',
    w.fires.length === 1 && w.fires[0].bIdx === 0, JSON.stringify(w.fires));
  check('hourly: nhà sét bén sống qua giờ bão đầu (100 - 30 bão = 70, còn cháy lớn)',
    w.fires.length === 1 && w.fires[0].intensity === 70 && w.fires[0].stage === 'burning', JSON.stringify(w.fires));
  check('hourly: sét bén cây đúng điểm sét (vào treeFires)',
    w.treeFires.length === 1 && w.treeFires[0].x === 35 && w.treeFires[0].z === 100, JSON.stringify(w.treeFires));
  check('hourly: toast sét gần (giết) + bén nhà + bén cây (điểm sét < 150m)',
    toasts.some((t) => t.includes('Sét đánh gần') && t.includes('bị sét đánh chết'))
    && toasts.some((t) => t.includes('Sét đánh trúng nhà'))
    && toasts.some((t) => t.includes('Sét đánh trúng cây')), JSON.stringify(toasts));
  check('hourly: người chơi cách 65m thì không bị giật',
    w.hp === 0, String(w.hp));
  // Fixture sét gần: ngày 74 giờ 5 — Math.random stub 0 -> góc 0°,
  // dist 6m; người chơi (100,100) ngoài trời -> điểm sét (106,100).
  const w2 = { fires: [], treeFires: [], hp: 0, alerts: [], zombies: [{ alive: true, hp: 100, x: 106, z: 100 }] };
  const toasts2 = [];
  const sky2 = {
    setSky: () => {},
    flashLightning: () => {},
    zombies: () => w2.zombies,
    redirectZombie: () => {},
    onLightningStrike: (sx, sz) => m.resolveLightningStrike({
      zone: () => 'hoang-cau',
      fires: () => w2.fires,
      houseFloors: () => 1,
      nearestHouseDist: () => ({ bIdx: 0, dist: 100 }),
      trees: () => [],
      treeFires: () => w2.treeFires,
      px: () => 100, pz: () => 100,
      playerInsideBIdx: () => -1,
      addHp: (d) => { w2.hp += d; },
      zombies: () => w2.zombies,
      damageZombie: (i, dmg) => { const zb = w2.zombies[i]; if (zb?.alive) { zb.hp -= dmg; if (zb.hp <= 0) zb.alive = false; } },
      alert: () => {},
    }, 74, 74 * 1440 + 5 * 60, sx, sz, rng0),
  };
  const ctx2 = {
    day: 74, hour: 5, prevAbsMin: 74 * 1440 + 4 * 60, nowAbsMin: 74 * 1440 + 5 * 60,
    zoneSlug: 'hoang-cau', px: 100, pz: 100,
    countItem: () => 0, removeItem: () => {}, itemName: () => undefined,
    toast: (t) => toasts2.push(t), save: () => {},
    sky: sky2,
  };
  Math.random = () => 0; // góc 0° + dist 6m (sét gần)
  try {
    m.runHourlyCallbacks(ctx2);
  } finally {
    Math.random = origRandom;
  }
  check('hourly: sét gần giật người chơi ngoài trời -30 máu + toast bị sét đánh',
    w2.hp === -30 && toasts2.some((t) => t.includes('BỊ SÉT ĐÁNH TRÚNG')), `${w2.hp} ${JSON.stringify(toasts2)}`);
  check('hourly: sét gần giết zombie đúng điểm sét',
    w2.zombies[0].alive === false, JSON.stringify(w2.zombies.map((z) => z.alive)));
  // Thiếu host thì block bỏ qua, không crash
  const ctxNoHost = { ...ctx, sky: { setSky: () => {}, flashLightning: () => {}, zombies: () => [], redirectZombie: () => {} }, fire: undefined, treefire: undefined };
  let threw = false;
  try { m.runHourlyCallbacks(ctxNoHost); } catch { threw = true; }
  check('hourly: thiếu host sky/fire/treefire thì bỏ qua (không crash)', !threw, '');
}

// --- 11. Tĩnh: wiring vào main3d / clock / save / weather / check_all -----
check('wiring: main3d import lightningfire3d', main3d.includes("from './lightningfire3d'"), '');
check('wiring: registerTreeFireHourly trong registerHourlyCallbacks (sau Fire, trước ZombiePop)',
  (() => {
    const i = main3d.indexOf('function registerHourlyCallbacks(): void {');
    const block = main3d.slice(i, main3d.indexOf('registerHourlyCallbacks();', i));
    return block.indexOf('registerFireHourly();') < block.indexOf('registerTreeFireHourly();')
      && block.indexOf('registerTreeFireHourly();') < block.indexOf('registerZombiePopHourly();');
  })(), '');
check('wiring: buildHourlyCtx gắn treefire host', main3d.includes('treefire: treeFireHourlyHost'), '');
check('wiring: sky host gắn onLightningStrike', main3d.includes('onLightningStrike: (sx, sz) => {'), '');
check('wiring: registerTreeFireSave trong registerAllSaveFragments (sau Fire)',
  (() => {
    const i = main3d.indexOf('function registerAllSaveFragments(): void {');
    const block = main3d.slice(i, main3d.indexOf('registerAllSaveFragments();', i));
    return block.indexOf('registerFireSave();') < block.indexOf('registerTreeFireSave();');
  })(), '');
check('wiring: buildSaveCtx gắn treeFires host', main3d.includes('treeFires: treeFireSaveHost'), '');
check('wiring: main3d có state treeFires + visual cây cháy refresh ở loadZone (≥3 chỗ)',
  main3d.includes('let treeFires: TreeFire3D[] = [];')
  && main3d.split('refreshTreeFireVisuals();').length - 1 >= 3,
  String(main3d.split('refreshTreeFireVisuals();').length - 1));
check('wiring: syncHud hiện cảnh báo cây cháy', main3d.includes('treeFireHudText(treeFires, state.zoneSlug)'), '');
check('wiring: cityMesh buildCity3D trả trees', citySrc.includes('trees: CityTreeSpot[]') && citySrc.includes('    trees,\n    windows: details.windows,'), '');
check('wiring: weather3d hook onLightningStrike + sét gần', weatherSrc.includes('onLightningStrike?(x: number, z: number)') && weatherSrc.includes('lightningIsCloseStrike(day, curHr)'), '');
check('wiring: clock3d HourlyCtx có treefire host', clockSrc.includes('treefire?: TreeFireHourlyHost'), '');
check('wiring: save3d SaveCtx có treeFires host', saveSrc.includes('treeFires?: TreeFireSaveHost'), '');
check('wiring: siege3d có lightningIsCloseStrike', siegeSrc.includes('export function lightningIsCloseStrike'), '');
check('wiring: check_all đăng ký check_lightningfire3d', checkAll.includes('check_lightningfire3d.mjs'), '');
check('wiring: check_clock3d pin thứ tự có treefire', checkClock.includes("'cold', 'fire', 'treefire', 'market', 'blackmarket', 'preserve', 'zombiepop', 'carparts'"), '');
check('wiring: check_save3d EXPECTED_IDS có treeFires cuối', checkSave.includes("'survivor', 'exercise', 'houseFires', 'treeFires'"), '');
check('wiring: check_save3d EXPECTED_KEYS có treeFires cuối', checkSave.includes("'survivor', 'exercise', 'houseFires', 'treeFires'"), '');

console.log(`\nlightningfire3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
