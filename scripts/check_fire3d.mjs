// Lửa lan + cháy nhà 3D check: lửa trại bén vào nhà sát tường,
// molotov bén nhà, lan nhà→nhà, cháy rụi sau 6h+2h/tầng, khói ngạt,
// lửa kéo zombie 40m, nổ máy phát trong 6m, dập bằng chai nước
// ([E] 87), mưa bão nén/dập lửa, save `houseFires` (nhà cháy rụi
// giữ lại — loot vẫn tro, không hồi như mới).
// Runtime test qua esbuild bundle (pattern check_cold3d.mjs) +
// static wiring asserts trên main3d.ts / clock3d / save3d / interact3d.
// Fail-on-old: FAILS on master 13ecfb8 (no fire3d.ts).
// Run: node scripts/check_fire3d.mjs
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

const out = join(tmpdir(), 'check-fire3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-fire3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const src = readFileSync('src/renderer3d/fire3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const clockSrc = readFileSync('src/renderer3d/clock3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
const weatherSrc = readFileSync('src/renderer3d/weather3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkClock = readFileSync('scripts/check_clock3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('fire3d: no three import', !/from\s+['"]three['"]/.test(src), 'imports three');
check('fire3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('fire3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('fire3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('fire3d: exports tick + hourly + interact + save + parse',
  src.includes('export function tickFireHourly') && src.includes('export function registerFireHourly')
  && src.includes('export function registerFireInteracts') && src.includes('export function registerFireSave')
  && src.includes('export function parseHouseFires') && src.includes('export function tryIgniteHouse')
  && src.includes('export function applyDouse') && src.includes('export function fireHudText'), 'missing export');

// --- 1. Hằng số cân bằng --------------------------------------------------
check('consts: safeDist 8 / igniteDist 4 / igniteChance 0.25',
  m.FIRE3D.safeDist === 8 && m.FIRE3D.igniteDist === 4 && m.FIRE3D.igniteChancePerHour === 0.25, JSON.stringify(m.FIRE3D));
check('consts: molotov 0.6 / spread 22m 0.20 / burningAt 60',
  m.FIRE3D.molotovIgniteChance === 0.6 && m.FIRE3D.spreadCenterDist === 22
  && m.FIRE3D.spreadChancePerHour === 0.2 && m.FIRE3D.burningAt === 60, '');
check('consts: mưa ×0.25 / bão ×0.1 / douse 50 / douseReach 4',
  m.FIRE3D.rainIgniteMult === 0.25 && m.FIRE3D.stormIgniteMult === 0.1
  && m.FIRE3D.dousePerBottle === 50 && m.FIRE3D.douseReach === 4, '');
check('consts: khói 2 / 0,5 máu-giờ / ồn 40m / nổ 6m 60m',
  m.FIRE3D.smokeHpDrainBurning === 2 && m.FIRE3D.smokeHpDrainSmolder === 0.5
  && m.FIRE3D.noiseRadius === 40 && m.FIRE3D.explodeRadius === 6 && m.FIRE3D.explodeNoise === 60, '');

// --- 2. Bén lửa + thời gian cháy rụi ---------------------------------------
check('burnDuration: 1 tầng 6h / 2 tầng 8h / 3 tầng 10h',
  m.burnDurationHours(1) === 6 && m.burnDurationHours(2) === 8 && m.burnDurationHours(3) === 10, '');
{
  const fires = [];
  const f = m.tryIgniteHouse(fires, 'hoang-cau', 0, 1, 1, 0);
  check('ignite: mới bén = smolder, độ cháy 30', f !== null && f.stage === 'smolder' && f.intensity === 30, JSON.stringify(f));
  check('ignite: nhà đang cháy không bén lại', m.tryIgniteHouse(fires, 'hoang-cau', 0, 1, 1, 0) === null, '');
  f.stage = 'burnt';
  check('ignite: nhà cháy rụi không bén lại', m.tryIgniteHouse(fires, 'hoang-cau', 0, 1, 1, 0) === null, '');
  check('isHouseBurnt / isHouseBurning', m.isHouseBurnt(fires, 'hoang-cau', 0) && !m.isHouseBurning(fires, 'hoang-cau', 0), '');
  check('findHouseFire: quận khác không thấy', m.findHouseFire(fires, 'bach-mai', 0) === undefined, '');
}

// --- 3. Dập lửa -------------------------------------------------------------
check('bottlesToDouse: 30->1 / 50->1 / 51->2 / 90->2 / 100->2',
  m.bottlesToDouse({ intensity: 30 }) === 1 && m.bottlesToDouse({ intensity: 50 }) === 1
  && m.bottlesToDouse({ intensity: 51 }) === 2 && m.bottlesToDouse({ intensity: 90 }) === 2
  && m.bottlesToDouse({ intensity: 100 }) === 2, '');
{
  const f = m.newHouseFire3D('hoang-cau', 0, 1, 1, 0, 90);
  f.stage = 'burning';
  check('douse: 90 -50 = 40, chưa tắt, về smolder', m.applyDouse(f) === false && f.intensity === 40 && f.stage === 'smolder', `${f.intensity} ${f.stage}`);
  check('douse: 40 -50 -> tắt hẳn', m.applyDouse(f) === true && f.intensity === 0, String(f.intensity));
}

// --- Mock host cho tick -----------------------------------------------------
// Nhà: 0 tại (0,0) 1 tầng, 1 tại (15,0) 2 tầng (tâm cách 15m < 22m
// lan được), 2 tại (100,0) xa. Tường = vòng tròn r=5 quanh tâm.
const mkFireWorld = (over = {}) => {
  const houses = [
    { bIdx: 0, x: 0, z: 0, floors: 1 },
    { bIdx: 1, x: 15, z: 0, floors: 2 },
    { bIdx: 2, x: 100, z: 0, floors: 1 },
  ];
  const w = {
    fires: [],
    campfires: [{ x: 3, z: 0 }], // 3m tâm nhà 0 -> 0m tường (trong vòng r=5)
    raining: false, storm: false,
    inside: -1,
    generators: [],
    alerts: [], hp: 0, destroyed: [], burntOut: [],
    ...over,
  };
  const host = {
    fires: () => w.fires,
    zone: () => 'hoang-cau',
    raining: () => w.raining,
    stormToday: () => w.storm,
    litCampfires: () => w.campfires,
    houses: () => houses,
    nearestHouseDist: (x, z) => {
      let best = null;
      for (const h of houses) {
        const d = Math.max(0, Math.hypot(x - h.x, z - h.z) - 5);
        if (!best || d < best.dist) best = { bIdx: h.bIdx, dist: d };
      }
      return best;
    },
    playerInsideBIdx: () => w.inside,
    generators: () => w.generators,
    alert: (x, z, r) => w.alerts.push({ x, z, r }),
    addHp: (d) => { w.hp += d; },
    destroyGenerator: (x, z) => { w.destroyed.push({ x, z }); w.generators = w.generators.filter((g) => !(g.x === x && g.z === z)); },
    onBurntOut: (zone, bIdx) => w.burntOut.push(bIdx),
  };
  return { w, host };
};

// --- 4. Bén từ lửa trại ------------------------------------------------------
{
  const { w, host } = mkFireWorld();
  const r = m.tickFireHourly(host, 1, 60, () => 0); // rng 0 = luôn bén
  check('tick: lửa trại sát tường bén nhà 0 (rng 0)', r.ignited.includes(0) && w.fires.length === 1, JSON.stringify(r.ignited));
  check('tick: nhà mới bén lớn ngay trong giờ đó: 30+20=50', w.fires[0].intensity === 50 && w.fires[0].stage === 'smolder', `${w.fires[0].intensity}`);
  const { w: w2, host: h2 } = mkFireWorld();
  const r2 = m.tickFireHourly(h2, 1, 60, () => 1); // rng 1 = không bén
  check('tick: rng 1 thì không bén', r2.ignited.length === 0 && w2.fires.length === 0, JSON.stringify(r2.ignited));
  const { w: w3, host: h3 } = mkFireWorld({ campfires: [{ x: 0, z: 10 }] }); // 5m tường nhà 0, xa nhà 1 -> ngoài 4m
  const r3 = m.tickFireHourly(h3, 1, 60, () => 0);
  check('tick: lửa trại 5m tường thì KHÔNG bén (ngoài igniteDist 4)', r3.ignited.length === 0, JSON.stringify(r3.ignited));
  const { w: w4, host: h4 } = mkFireWorld({ raining: true });
  const r4 = m.tickFireHourly(h4, 1, 60, () => 0.1); // mưa: 0,25×0,25=0,0625; 0,1 không bén
  check('tick: mưa nhân xác suất ×0,25 (rng 0,1 không bén)', r4.ignited.length === 0, JSON.stringify(r4.ignited));
  const r5 = m.tickFireHourly(h4, 1, 60, () => 0.05); // 0,05 < 0,0625 bén
  check('tick: mưa vẫn bén khi rng nhỏ (0,05 < 0,0625)', r5.ignited.includes(0), JSON.stringify(r5.ignited));
}

// --- 5. Lớn dần + cháy rụi ---------------------------------------------------
{
  const { w, host } = mkFireWorld({ campfires: [] });
  m.tryIgniteHouse(w.fires, 'hoang-cau', 0, 1, 1, 0);
  m.tickFireHourly(host, 1, 60, () => 1);
  check('growth: 30 -> 50 sau 1h khô', w.fires[0].intensity === 50, String(w.fires[0].intensity));
  m.tickFireHourly(host, 1, 120, () => 1);
  check('growth: 50 -> 70 = cháy lớn (stage burning)', w.fires[0].intensity === 70 && w.fires[0].stage === 'burning', `${w.fires[0].intensity} ${w.fires[0].stage}`);
  // 2h nữa lên 100 rồi 6h cháy rụi (1 tầng): tổng 2 + 6 = 8 tick nữa
  for (let i = 0; i < 8; i++) m.tickFireHourly(host, 1, 180 + i * 60, () => 1);
  check('burnt: nhà 1 tầng cháy rụi sau 6h ở 100 (tổng 9 tick)', w.fires[0].stage === 'burnt' && w.fires[0].intensity === 0, `${w.fires[0].stage}`);
  check('burnt: onBurntOut gọi đúng nhà', w.burntOut.includes(0), JSON.stringify(w.burntOut));
  const { w: w2, host: h2 } = mkFireWorld({ campfires: [] });
  m.tryIgniteHouse(w2.fires, 'hoang-cau', 1, 2, 1, 0); // 2 tầng: 8h ở 100
  for (let i = 0; i < 10; i++) m.tickFireHourly(h2, 1, 60 + i * 60, () => 1);
  check('burnt: nhà 2 tầng chưa rụi sau 10 tick (cần 4 lên 100 + 8h = 11)', w2.fires[0].stage !== 'burnt', w2.fires[0].stage);
  m.tickFireHourly(h2, 1, 800, () => 1);
  check('burnt: nhà 2 tầng rụi sau 11 tick', w2.fires[0].stage === 'burnt', w2.fires[0].stage);
  // Mưa làm chậm lớn dần: 30 +5 = 35
  const { w: w3, host: h3 } = mkFireWorld({ campfires: [], raining: true });
  m.tryIgniteHouse(w3.fires, 'hoang-cau', 0, 1, 1, 0);
  m.tickFireHourly(h3, 1, 60, () => 1);
  check('growth: mưa chỉ +5/giờ (30 -> 35)', w3.fires[0].intensity === 35, String(w3.fires[0].intensity));
}

// --- 6. Bão dập lửa âm ỉ ------------------------------------------------------
{
  const { w, host } = mkFireWorld({ campfires: [], storm: true });
  m.tryIgniteHouse(w.fires, 'hoang-cau', 0, 1, 1, 0); // 30
  const r = m.tickFireHourly(host, 1, 60, () => 1);
  check('storm: bão −30 dập lửa âm ỉ (30 -> 0, gỡ khỏi list)', r.stormDoused === 1 && w.fires.length === 0, `${r.stormDoused} ${w.fires.length}`);
  const { w: w2, host: h2 } = mkFireWorld({ campfires: [], storm: true });
  const f = m.tryIgniteHouse(w2.fires, 'hoang-cau', 0, 1, 1, 0);
  f.intensity = 100; f.stage = 'burning';
  const r2 = m.tickFireHourly(h2, 1, 60, () => 1);
  check('storm: bão KHÔNG dập được nhà cháy lớn (100 -> 70, vẫn burning)', w2.fires[0].intensity === 70 && w2.fires[0].stage === 'burning' && r2.stormDoused === 0, `${w2.fires[0].intensity}`);
}

// --- 7. Lan nhà→nhà -----------------------------------------------------------
{
  const { w, host } = mkFireWorld({ campfires: [] });
  const f = m.tryIgniteHouse(w.fires, 'hoang-cau', 0, 1, 1, 0);
  f.intensity = 80; f.stage = 'burning';
  const r = m.tickFireHourly(host, 1, 60, () => 0); // lan: 0,2×0,8=0,16 > 0
  check('spread: nhà cháy lớn lan sang nhà 15m (rng 0)', r.spreadTo.includes(1) && w.fires.length === 2, JSON.stringify(r.spreadTo));
  const { w: w2, host: h2 } = mkFireWorld({ campfires: [] });
  const f2 = m.tryIgniteHouse(w2.fires, 'hoang-cau', 0, 1, 1, 0);
  f2.intensity = 80; f2.stage = 'burning';
  const r2 = m.tickFireHourly(h2, 1, 60, () => 1);
  check('spread: rng 1 thì không lan', r2.spreadTo.length === 0 && w2.fires.length === 1, JSON.stringify(r2.spreadTo));
  const { w: w3, host: h3 } = mkFireWorld({ campfires: [] });
  m.tryIgniteHouse(w3.fires, 'hoang-cau', 0, 1, 1, 0); // âm ỉ 30
  const r3 = m.tickFireHourly(h3, 1, 60, () => 0);
  check('spread: lửa âm ỉ KHÔNG lan (chỉ cháy lớn lan)', r3.spreadTo.length === 0, JSON.stringify(r3.spreadTo));
  check('spread: nhà xa 100m không bao giờ lan', !r.spreadTo.includes(2), JSON.stringify(r.spreadTo));
}

// --- 8. Khói + tiếng ồn --------------------------------------------------------
{
  const { w, host } = mkFireWorld({ campfires: [], inside: 0 });
  const f = m.tryIgniteHouse(w.fires, 'hoang-cau', 0, 1, 1, 0);
  f.intensity = 80; f.stage = 'burning';
  const r = m.tickFireHourly(host, 1, 60, () => 1);
  check('smoke: trong nhà cháy lớn ngạt −2 máu/giờ', w.hp === -2 && r.smokeHp === -2 && r.smoking === true, String(w.hp));
  check('noise: nhà cháy lớn kéo zombie 40m', w.alerts.some((a) => a.r === 40 && a.x === 0 && a.z === 0), JSON.stringify(w.alerts));
  const { w: w2, host: h2 } = mkFireWorld({ campfires: [], inside: 0 });
  m.tryIgniteHouse(w2.fires, 'hoang-cau', 0, 1, 1, 0); // âm ỉ
  const r2 = m.tickFireHourly(h2, 1, 60, () => 1);
  check('smoke: trong nhà âm ỉ ngạt −0,5 máu/giờ', w2.hp === -0.5 && r2.smoking === true, String(w2.hp));
  const { w: w3, host: h3 } = mkFireWorld({ campfires: [], inside: -1 });
  const f3 = m.tryIgniteHouse(w3.fires, 'hoang-cau', 0, 1, 1, 0);
  f3.intensity = 80; f3.stage = 'burning';
  const r3 = m.tickFireHourly(h3, 1, 60, () => 1);
  check('smoke: ngoài trời không ngạt', w3.hp === 0 && r3.smoking === false, String(w3.hp));
}

// --- 9. Nổ máy phát -------------------------------------------------------------
{
  const { w, host } = mkFireWorld({ campfires: [], generators: [{ x: 4, z: 0, running: true }] });
  const f = m.tryIgniteHouse(w.fires, 'hoang-cau', 0, 1, 1, 0);
  f.intensity = 60; f.stage = 'burning';
  const r = m.tickFireHourly(host, 1, 60, () => 1);
  check('explode: máy phát chạy trong 6m tâm nhà cháy thì nổ', r.exploded === 1 && w.destroyed.length === 1, `${r.exploded}`);
  check('explode: vụ nổ ồn 60m', w.alerts.some((a) => a.r === 60), JSON.stringify(w.alerts));
  check('explode: lửa mạnh thêm (+20: 60+20 lớn dần=80 rồi +20=100)', w.fires[0].intensity === 100, String(w.fires[0].intensity));
  const { w: w2, host: h2 } = mkFireWorld({ campfires: [], generators: [{ x: 10, z: 0, running: true }] });
  const f2 = m.tryIgniteHouse(w2.fires, 'hoang-cau', 0, 1, 1, 0);
  f2.intensity = 80; f2.stage = 'burning';
  const r2 = m.tickFireHourly(h2, 1, 60, () => 1);
  check('explode: máy phát 10m thì an toàn', r2.exploded === 0 && w2.destroyed.length === 0, `${r2.exploded}`);
  const { w: w3, host: h3 } = mkFireWorld({ campfires: [], generators: [{ x: 4, z: 0, running: false }] });
  const f3 = m.tryIgniteHouse(w3.fires, 'hoang-cau', 0, 1, 1, 0);
  f3.intensity = 80; f3.stage = 'burning';
  const r3 = m.tickFireHourly(h3, 1, 60, () => 1);
  check('explode: máy phát tắt thì không nổ', r3.exploded === 0, `${r3.exploded}`);
}

// --- 10. HUD + wording -----------------------------------------------------------
check('hud: không cháy -> rỗng', m.fireHudText([], 'hoang-cau') === '', '');
check('hud: 1 nhà cháy', m.fireHudText([m.newHouseFire3D('hoang-cau', 0, 1, 1, 0)], 'hoang-cau') === '🔥 Nhà đang cháy!', '');
check('hud: nhà cháy rụi không tính', m.fireHudText([{ ...m.newHouseFire3D('hoang-cau', 0, 1, 1, 0), stage: 'burnt' }], 'hoang-cau') === '', '');
check('hud: quận khác không tính', m.fireHudText([m.newHouseFire3D('bach-mai', 0, 1, 1, 0)], 'hoang-cau') === '', '');
check('toast ignite: nhắc bén lửa + dập bằng nước + lan', m.fireIgniteToast().includes('bén lửa') && m.fireIgniteToast().includes('Dập') && m.fireIgniteToast().includes('lan'), '');
check('toast molotov: nhắc molotov bén nhà', m.fireMolotovToast().includes('Molotov') && m.fireMolotovToast().includes('bén lửa'), '');
check('toast burnt: nhắc cháy rụi + đồ thành tro', m.fireBurntToast().includes('cháy rụi') && m.fireBurntToast().includes('thành tro'), '');
check('toast explode: nhắc PHÁT NỔ', m.fireExplodeToast().includes('PHÁT NỔ'), '');
check('toast smoke: nhắc ngạt + ra ngoài', m.fireSmokeToast().includes('ngạt') && m.fireSmokeToast().includes('Ra ngoài'), '');
check('toast campfire warn: nhắc khoảng cách + 8m an toàn', m.fireCampfireWarnToast(5).includes('5 m') && m.fireCampfireWarnToast(5).includes('8'), '');

// --- 11. Save round-trip ------------------------------------------------------------
{
  const fires = [
    m.newHouseFire3D('hoang-cau', 0, 1, 1, 0),
    { ...m.newHouseFire3D('bach-mai', 7, 2, 3, 3000), stage: 'burnt', intensity: 0, fullHours: 8 },
  ];
  fires[0].intensity = 70; fires[0].stage = 'burning'; fires[0].fullHours = 2;
  const back = m.parseHouseFires(m.serializeHouseFires(fires));
  check('save: round-trip giữ nguyên (cả nhà cháy rụi)', JSON.stringify(back) === JSON.stringify(fires), JSON.stringify(back));
  check('save: thiếu field -> không cháy', JSON.stringify(m.parseHouseFires(undefined)) === '[]', '');
  check('save: null -> không cháy', JSON.stringify(m.parseHouseFires(null)) === '[]', '');
  const clamped = m.parseHouseFires([{ zone: 'hoang-cau', bIdx: 2.7, stage: 'inferno', intensity: 150, fullHours: -1, floors: 0, startedDay: 0, startedAbsMin: -9 }, { zone: '', bIdx: 1 }, 'rác', null]);
  check('save: kẹp intensity 150->100, stage lạ->smolder, bIdx 2.7->2, entry rác bỏ',
    clamped.length === 1 && clamped[0].intensity === 100 && clamped[0].stage === 'smolder' && clamped[0].bIdx === 2 && clamped[0].floors === 1, JSON.stringify(clamped));
  // fragment đăng ký qua registry: assemble có key 'houseFires', restore đọc lại được
  m.registerColdSave();
  m.registerFuelSave();
  m.registerFireSave();
  const sample = [m.newHouseFire3D('hoang-cau', 3, 1, 5, 7200)];
  const assembled = m.assembleSave({
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 5, nowAbsMin: 7200,
    cold: { cold: () => ({ exposure: 0, stage: 'none', stageStartMin: 0, sickHours: 0, coughSuppressUntilMin: 0 }), setCold: () => {} },
    fuelStations: { tanks: () => [], setTanks: () => {} },
    fires: { fires: () => sample, setFires: () => {} },
  });
  check('save: assemble có key houseFires', Array.isArray(assembled.houseFires) && assembled.houseFires.length === 1 && assembled.houseFires[0].bIdx === 3, JSON.stringify(assembled.houseFires));
  let restored = null;
  m.restoreSave({ houseFires: [{ zone: 'hoang-cau', bIdx: 9, stage: 'burnt', intensity: 0, fullHours: 6, floors: 1, startedDay: 2, startedAbsMin: 2000 }] }, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 5, nowAbsMin: 7200,
    cold: { cold: () => ({}), setCold: () => {} },
    fuelStations: { tanks: () => [], setTanks: () => {} },
    fires: { fires: () => sample, setFires: (v) => { restored = v; } },
  }, 'main');
  check('save: restore đọc lại nhà cháy rụi', restored !== null && restored.length === 1 && restored[0].stage === 'burnt' && restored[0].bIdx === 9, JSON.stringify(restored));
  const ids = m.saveFragmentIds();
  check('save: fragment houseFires đăng ký sau fuelStations', ids[ids.length - 2] === 'fuelStations' && ids[ids.length - 1] === 'houseFires', JSON.stringify(ids));
  const keys = m.saveFragmentKeys();
  check('save: key houseFires cuối', keys[keys.length - 1] === 'houseFires', JSON.stringify(keys));
}

// --- 12. [E] dập lửa (registry thật + mock host) -----------------------------------
{
  m.clearInteracts();
  m.registerFireInteracts();
  check('interact: chỉ 1 entry fire-douse, priority 87',
    m.interactEntries().length === 1 && m.interactEntries()[0].id === 'fire-douse' && m.interactEntries()[0].priority === 87,
    JSON.stringify(m.interactEntries().map((e) => [e.id, e.priority])));
  const bag = new Map([['water_bottle', 2]]);
  const fires = [m.newHouseFire3D('hoang-cau', 0, 1, 1, 0)];
  fires[0].intensity = 90; fires[0].stage = 'burning';
  const toasts = [];
  const fireHost = {
    nearestBurningHouse: () => (fires.length > 0 ? { bIdx: fires[0].bIdx, dist: 2, intensity: fires[0].intensity, stage: fires[0].stage } : null),
    douse: (bIdx) => {
      const f = fires[0];
      const out = m.applyDouse(f);
      if (out) fires.length = 0;
      return { out, intensity: f.intensity };
    },
    removeItem: (id, qty) => { bag.set(id, (bag.get(id) ?? 0) - qty); return true; },
    toast: (t) => toasts.push(t),
    persist: () => {},
  };
  const ctx = {
    px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0, fishing: null, shiftHeld: false,
    countItem: (id) => bag.get(id) ?? 0,
    fire: fireHost,
  };
  const resolved = m.resolveInteract(ctx);
  check('interact: resolve fire-douse gần nhà cháy', resolved !== null && resolved.entry.id === 'fire-douse' && resolved.target.id === 'fire-douse:0', JSON.stringify(resolved?.target));
  const prompt = m.interactPrompt(ctx);
  check('interact: prompt Dập lửa + 90% + 2 chai', prompt.includes('Dập lửa') && prompt.includes('90%') && prompt.includes('2 chai'), prompt);
  resolved.entry.act(resolved.target, ctx);
  check('interact: [E] lần 1 tốn 1 chai, lửa 90 -> 40', bag.get('water_bottle') === 1 && fires[0].intensity === 40, `${bag.get('water_bottle')} ${fires[0]?.intensity}`);
  check('interact: [E] lần 1 toast yếu đi', toasts.some((t) => t.includes('yếu đi') && t.includes('40%')), JSON.stringify(toasts));
  const resolved2 = m.resolveInteract(ctx);
  resolved2.entry.act(resolved2.target, ctx);
  check('interact: [E] lần 2 tốn chai cuối, lửa tắt hẳn', bag.get('water_bottle') === 0 && fires.length === 0, `${bag.get('water_bottle')} ${fires.length}`);
  check('interact: [E] lần 2 toast dập tắt', toasts.some((t) => t.includes('dập tắt')), JSON.stringify(toasts));
  check('interact: lửa tắt thì không còn entry', m.resolveInteract(ctx) === null, '');
  // Không có nước -> toast cần chai, không trừ đồ
  const fires2 = [m.newHouseFire3D('hoang-cau', 0, 1, 1, 0)];
  const toasts2 = [];
  const ctxNoWater = {
    ...ctx,
    countItem: () => 0,
    fire: {
      nearestBurningHouse: () => ({ bIdx: 0, dist: 2, intensity: 30, stage: 'smolder' }),
      douse: () => ({ out: false, intensity: 30 }),
      removeItem: () => false,
      toast: (t) => toasts2.push(t),
      persist: () => {},
    },
  };
  check('interact: không nước thì prompt nhắc cần Chai nước suối',
    m.interactPrompt(ctxNoWater).includes('cần Chai nước suối'), m.interactPrompt(ctxNoWater));
  const rNoWater = m.resolveInteract(ctxNoWater);
  rNoWater.entry.act(rNoWater.target, ctxNoWater);
  check('interact: không nước thì toast cần chai, lửa vẫn cháy', toasts2.some((t) => t.includes('Cần Chai nước suối')) && fires2.length === 1, JSON.stringify(toasts2));
  // Không có host fire -> entry không khớp
  check('interact: thiếu host fire thì không resolve', m.resolveInteract({ ...ctx, fire: undefined }) === null, '');
  // Đăng ký lại trùng id/priority phải throw (registry bảo vệ)
  let threw = false;
  try { m.registerFireInteracts(); } catch { threw = true; }
  check('interact: đăng ký trùng fire-douse phải throw', threw, '');
}

// --- 13. Hourly wiring (mock host + dispatcher thật) ------------------------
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
  m.registerZombiePopHourly();
  check('hourly: thứ tự fire sau cold, trước zombiepop',
    JSON.stringify(m.hourlyEntryIds()) === JSON.stringify(['sky', 'lightning', 'siege', 'helicopter', 'escape', 'dog', 'radio', 'power', 'cold', 'fire', 'zombiepop']),
    JSON.stringify(m.hourlyEntryIds()));
  const { w, host } = mkFireWorld();
  const toasts = [];
  const ctx = {
    day: 10, hour: 12, prevAbsMin: 10 * 1440 + 11 * 60, nowAbsMin: 10 * 1440 + 12 * 60,
    zoneSlug: 'hoang-cau', px: 0, pz: 0,
    countItem: () => 0, removeItem: () => {}, itemName: () => undefined,
    toast: (t) => toasts.push(t), save: () => {},
    fire: host,
  };
  const origRandom = Math.random;
  Math.random = () => 0; // luôn bén để pin đường lửa trại xác định
  try {
    m.runHourlyCallbacks(ctx);
  } finally {
    Math.random = origRandom;
  }
  check('hourly: 1h lửa trại sát nhà -> bén lửa + toast', w.fires.length === 1 && toasts.some((t) => t.includes('bén lửa')), `${w.fires.length} ${JSON.stringify(toasts)}`);
  const ctxNoHost = { ...ctx, fire: undefined };
  let threw = false;
  try { m.runHourlyCallbacks(ctxNoHost); } catch { threw = true; }
  check('hourly: thiếu host fire thì bỏ qua (không crash)', !threw, '');
}

// --- 14. Tĩnh: wiring vào main3d / clock / save / interact / check_all -----
check('wiring: main3d import fire3d', main3d.includes("from './fire3d'"), '');
check('wiring: registerFireHourly trong registerHourlyCallbacks (sau Cold, trước ZombiePop)',
  (() => {
    const i = main3d.indexOf('function registerHourlyCallbacks(): void {');
    const block = main3d.slice(i, main3d.indexOf('registerHourlyCallbacks();', i));
    return block.indexOf('registerColdHourly();') < block.indexOf('registerFireHourly();')
      && block.indexOf('registerFireHourly();') < block.indexOf('registerZombiePopHourly();');
  })(), '');
check('wiring: buildHourlyCtx gắn fire host', main3d.includes('fire: fireHourlyHost'), '');
check('wiring: registerFireSave trong registerAllSaveFragments (sau Fuel)',
  (() => {
    const i = main3d.indexOf('function registerAllSaveFragments(): void {');
    const block = main3d.slice(i, main3d.indexOf('registerAllSaveFragments();', i));
    return block.indexOf('registerFuelSave();') < block.indexOf('registerFireSave();');
  })(), '');
check('wiring: buildSaveCtx gắn fires host', main3d.includes('fires: fireSaveHost'), '');
check('wiring: registerFireInteracts sau registerCampfireInteracts',
  main3d.indexOf('registerCampfireInteracts();') < main3d.indexOf('registerFireInteracts();'), '');
check('wiring: placeCampfire cảnh báo khi < 8m tường nhà', main3d.includes('fireCampfireWarnToast') && main3d.includes('FIRE3D.safeDist'), '');
check('wiring: molotov hook bén lửa ngay lúc ném', main3d.includes('igniteFromFirePool') && main3d.includes('spawnFirePool: (x, z, r, dur) => { fxMgr.spawnFirePool(x, z, r, dur); igniteFromFirePool(x, z, r); }'), '');
check('wiring: loot nhà cháy rụi thành tro', main3d.includes('isHouseBurnt(houseFires, state.zoneSlug, bIdx)') && main3d.includes('Tủ đã cháy rụi'), '');
check('wiring: nhà cháy rụi dọn ván chắn + phá cửa', main3d.includes('onHouseBurntOut') && main3d.includes('interiorMgr.brokenDoors.add(bIdx)') && main3d.includes('barricadeStore.filter((b) => !(b.zone === zone && b.bIdx === bIdx))'), '');
check('wiring: máy phát nổ thì gỡ khỏi fx + store', main3d.includes('fxMgr.removeGeneratorAt(x, z)') && main3d.includes('placedGenerators.filter((g) => !(g.zone === state.zoneSlug && g.x === x && g.z === z))'), '');
check('wiring: visual nhà cháy refresh ở loadZone (3 chỗ)', main3d.split('refreshHouseFireVisuals();').length - 1 >= 3, String(main3d.split('refreshHouseFireVisuals();').length - 1));
check('wiring: syncHud hiện cảnh báo nhà cháy', main3d.includes('fireHudText(houseFires, state.zoneSlug)'), '');
check('wiring: weather3d có removeGeneratorAt', weatherSrc.includes('removeGeneratorAt(x: number, z: number): boolean'), '');
check('wiring: clock3d HourlyCtx có fire host', clockSrc.includes('fire?: FireHourlyHost'), '');
check('wiring: save3d SaveCtx có fires host', saveSrc.includes('fires?: FireSaveHost'), '');
check('wiring: interact3d InteractCtx có fire host', interactSrc.includes('fire?: FireInteractHost'), '');
check('wiring: check_all đăng ký check_fire3d', checkAll.includes('check_fire3d.mjs'), '');
check('wiring: check_clock3d pin thứ tự có fire', checkClock.includes("'power', 'cold', 'fire', 'treefire', 'market', 'blackmarket', 'preserve', 'zombiepop', 'carparts'"), '');
check('wiring: check_save3d EXPECTED_IDS có houseFires cuối', checkSave.includes("'sheetRopes', 'cold', 'fuelStations', 'survivor', 'exercise', 'houseFires'"), '');
check('wiring: check_save3d EXPECTED_KEYS có houseFires cuối', checkSave.includes("'sheetRopes', 'cold', 'fuelStations', 'survivor', 'exercise', 'houseFires'"), '');

console.log(`\nfire3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
