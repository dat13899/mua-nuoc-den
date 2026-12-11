// Gói 4 fix nhỏ (đợt 24 smallfixes, việc 4/4): (1) báo thức bị bỏ
// qua trong im lặng — cảnh báo trong modal ngủ khi giờ hẹn nằm
// ngoài giấc đã chọn + 1 dòng tóm tắt lúc dậy, KHÔNG đổi hành vi
// ngủ (vẫn dậy 10:00); (2) Burpees — bài tập thứ 4, không cần dụng
// cụ, XP chia 21/14 theo đúng tỉ lệ vanilla 60/40 (4,8:3,2/rep),
// cường độ Heavy; (3) doExercise render nhầm modal [K] — sửa thành
// renderExerciseModal; (4) farm chỉ nhường nhánh ĐÀO luống mới —
// luống đã có sẵn thì farm thắng để chăm luống.
// Test 128 (đợt 24, việc 4/4) — gộp thứ ba đợt 24, sau botbtns (126) và propband (127).
// Run: node scripts/check_smallfixes3d.mjs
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

const out = join(tmpdir(), 'check-smallfixes3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-smallfixes3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const sleepSrc = readFileSync('src/renderer3d/sleep3d.ts', 'utf8');
const farmingSrc = readFileSync('src/renderer3d/farming3d.ts', 'utf8');
const exerciseSrc = readFileSync('src/renderer3d/exercise3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 1. Báo thức: helper thuần alarmWarning3D ---------------------------
check('alarm: không đặt báo thức -> null (không cảnh báo)',
  m.alarmWarning3D(120, null, 8) === null, String(m.alarmWarning3D(120, null, 8)));
check('alarm: ngủ 02:00 + hẹn 04:00 + 8h -> cảnh báo nằm ngoài giấc 8 tiếng, dậy 10:00',
  (m.alarmWarning3D(120, 4, 8) ?? '').includes('04:00') && (m.alarmWarning3D(120, 4, 8) ?? '').includes('8 tiếng')
  && (m.alarmWarning3D(120, 4, 8) ?? '').includes('dậy 10:00'), String(m.alarmWarning3D(120, 4, 8)));
check('alarm: ngủ 02:00 + hẹn 04:00 + 4h -> cảnh báo 4 tiếng, dậy 06:00',
  (m.alarmWarning3D(120, 4, 4) ?? '').includes('4 tiếng') && (m.alarmWarning3D(120, 4, 4) ?? '').includes('dậy 06:00'),
  String(m.alarmWarning3D(120, 4, 4)));
// gameMinutes là số thực — startAbsMin lẻ phút vẫn phải ra giờ dậy
// tròn "10:00", không được "10:1.3999..." (bắt bằng mắt 2026-12-11).
check('alarm: startAbsMin lẻ 120.4 phút -> giờ dậy vẫn tròn 10:00',
  (m.alarmWarning3D(120.4, 4, 8) ?? '').includes('dậy 10:00') && !/\d:\d+\.\d+/.test(m.alarmWarning3D(120.4, 4, 8) ?? ''),
  String(m.alarmWarning3D(120.4, 4, 8)));
check('alarm: ngủ 01:00 + hẹn 06:00 + 8h -> null (reo được, 300 phút <= 8h)',
  m.alarmWarning3D(60, 6, 8) === null, String(m.alarmWarning3D(60, 6, 8)));
check('alarm: ngủ 22:00 + hẹn 04:00 + 8h -> null (reo 04:00, chỉ 6h sau)',
  m.alarmWarning3D(1320, 4, 8) === null, String(m.alarmWarning3D(1320, 4, 8)));
check('alarm: báo thức đúng cuối giấc (02:00 + hẹn 10:00 + 8h) -> null (reo đúng lúc dậy)',
  m.alarmWarning3D(120, 10, 8) === null, String(m.alarmWarning3D(120, 10, 8)));
check('alarm: helper sống trong sleep3d.ts (pure, node-check được)',
  sleepSrc.includes('export function alarmWarning3D'), 'thiếu export');
// Nhất quán với resolveSleep3D: trường hợp cảnh báo thì chuông thật
// sự không reo, trường hợp không cảnh báo thì reo (rng cố định để
// giấc xác định: không ác mộng, không zombie đập cửa).
{
  const rng = () => 0.5;
  const base = {
    spot: 'bed', fatigue: 50, drunk: false, knox: false, bleeding: false,
    infectedWound: false, heardBangRecently: false, zombiesNear: 0, roughNights: 0,
  };
  const dropped = m.resolveSleep3D({ ...base, plannedHours: 8, startAbsMin: 120, alarmHour: 4 }, rng);
  check('alarm: resolveSleep3D 02:00 + hẹn 04:00 + 8h -> không reo, ngủ đủ 8h, dậy 10:00',
    dropped.alarmRang === false && dropped.sleptHours === 8 && dropped.wakeAbsMin === 600,
    `alarmRang=${dropped.alarmRang} slept=${dropped.sleptHours} wake=${dropped.wakeAbsMin}`);
  const rang = m.resolveSleep3D({ ...base, plannedHours: 8, startAbsMin: 60, alarmHour: 6 }, rng);
  check('alarm: resolveSleep3D 01:00 + hẹn 06:00 + 8h -> reo, ngủ 5h',
    rang.alarmRang === true && rang.sleptHours === 5, `alarmRang=${rang.alarmRang} slept=${rang.sleptHours}`);
}
// --- 1b. Báo thức: UI trong main3d ----------------------------------------
check('alarm: renderSleepModal gọi alarmWarning3D + có span #sleep-alarm-warn',
  main3d.includes('alarmWarning3D(nowAbsMin(), sleepModalAlarm, sleepModalHours)')
  && main3d.includes('id="sleep-alarm-warn"'), 'thiếu cảnh báo trong modal');
check('alarm: đổi giờ báo thức thì vẽ lại modal để cảnh báo cập nhật',
  main3d.includes("sleepModalAlarm = v === '' ? null : parseInt(v, 10);")
  && main3d.slice(main3d.indexOf("sleepModalAlarm = v === '' ? null : parseInt(v, 10);"), main3d.indexOf("sleepModalAlarm = v === '' ? null : parseInt(v, 10);") + 400).includes('renderSleepModal(spot)'),
  'change handler không re-render');
check('alarm: tóm tắt lúc dậy có dòng báo thức nằm ngoài giấc nên không reo',
  main3d.includes('nằm ngoài giấc') && main3d.includes('nên không reo')
  && main3d.includes('alarmWarning3D(startAbs, sleepModalAlarm, sleepModalHours)'),
  'thiếu dòng tóm tắt');
check('alarm: hành vi ngủ không đổi — resolveSleep3D/alarmWakeAt không động luật kẹp 16h',
  main3d.includes('resolveSleep3D({') && !main3d.includes('alarmWarning3D(startAbs, sleepModalAlarm, sleepModalHours) ||'),
  'luật ngủ bị động');

// --- 2. Burpees --------------------------------------------------------------
check('burpees: EXERCISES có 4 bài (length 4)',
  m.EXERCISES.length === 4, String(m.EXERCISES.length));
{
  const bur = m.exerciseDef('burpees');
  check('burpees: id burpees, tên Burpees, 30 phút/buổi',
    bur.id === 'burpees' && bur.name.includes('Burpees') && bur.minutes === 30, bur.name);
  check('burpees: XP +21 Sức mạnh + 14 Thể lực (tỉ lệ vanilla 60/40), tốn 30 stamina / 14 mệt (Heavy)',
    bur.xp.length === 2 && bur.xp[0].key === 'strength' && bur.xp[0].amt === 21
    && bur.xp[1].key === 'fitness' && bur.xp[1].amt === 14 && bur.staminaCost === 30 && bur.fatigueCost === 14, JSON.stringify(bur.xp));
  check('burpees: không cần dụng cụ (không có field item/equipment)',
    !('item' in bur) && !('equipment' in bur) && !('needsItem' in bur), Object.keys(bur).join());
  const ex = m.freshExercise3d();
  const p = { stamina: 100, food: 100, water: 100, fatigue: 50, nearestZombieDistM: Infinity };
  const r1 = m.applyExerciseSession(ex, bur, p, 0);
  check('burpees: buổi 1 cho đủ XP 21/14 (chưa quá 3 buổi/ngày)',
    r1.xp[0].amt === 21 && r1.xp[1].amt === 14 && r1.halfXp === false, JSON.stringify(r1.xp));
  m.applyExerciseSession(ex, bur, p, 30);
  m.applyExerciseSession(ex, bur, p, 60);
  const r4 = m.applyExerciseSession(ex, bur, p, 90);
  check('burpees: buổi thứ 4 trong ngày chỉ nửa XP (10/7)',
    r4.halfXp === true && r4.xp[0].amt === 10 && r4.xp[1].amt === 7, JSON.stringify(r4.xp));
}
check('burpees: ExerciseId có burpees trong exercise3d.ts',
  exerciseSrc.includes("'burpees'"), 'thiếu burpees trong ExerciseId');

// --- 3. doExercise render đúng modal -----------------------------------------
{
  const start = main3d.indexOf('function doExercise(id: ExerciseId)');
  const body = main3d.slice(start, main3d.indexOf('\n}\n', start));
  check('doExercise: buổi tập xong vẽ lại modal TẬP (renderExerciseModal)',
    body.includes('renderExerciseModal();'), 'không gọi renderExerciseModal');
  check('doExercise: KHÔNG còn gọi renderSkillsModal (modal [K] đang ẩn)',
    !body.includes('renderSkillsModal'), 'vẫn gọi renderSkillsModal');
  check('doExercise: vẫn closeAllModals + syncHud + saveGame như cũ',
    body.includes('closeAllModals();') && body.includes('syncHud(); saveGame(true);'), 'thiếu bước cũ');
}

// --- 4. Farm chỉ nhường nhánh đào (registry thật + mock host) --------------
check('farm: find() xét luống gần TRƯỚC khi xét nhường hố/xác (chỉ nhường nhánh đào)',
  farmingSrc.indexOf('nearestPlot(2.8)') < farmingSrc.indexOf("ctx.countItem('spike_pit')"),
  'thứ tự find() sai');
{
  m.clearInteracts();
  m.registerFarmInteracts();
  m.registerTraps2Interacts();
  m.registerCorpseInteracts();
  const mkFarmHost = (plot) => ({
    nearestPlot: () => plot,
    digSpot: () => ({ x: 0, z: 0 }),
    isForageGround: () => false,
    placeCheck: () => ({ ok: true }),
  });
  const mkTrapsHost = () => ({
    nearestPit: () => null,
    nearestFence: () => null,
    digSpot: () => ({ x: 0, z: 0 }),
    placePitCheck: () => ({ ok: true }),
    placeFenceCheck: () => ({ ok: true }),
  });
  const mkCorpseHost = (corpses) => ({
    corpses: () => corpses,
    zoneSlug: () => 'hoang-cau',
    openCorpse: () => {},
    blocked: () => false,
  });
  const corpseAt = (x, z) => ({ id: 7, x, z, zone: 'hoang-cau', dayDied: 1, role: 'walker', loot: [{ id: 'bandage', qty: 1 }] });
  const baseCtx = (bag, farmHost, corpseHost) => ({
    px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0, fishing: null, shiftHeld: false,
    countItem: (id) => bag[id] ?? 0,
    farm: farmHost, traps2: mkTrapsHost(), corpse: corpseHost,
  });
  const resolveId = (ctx) => m.resolveInteract(ctx)?.entry.id ?? null;
  const resolveTarget = (ctx) => m.resolveInteract(ctx)?.target.id ?? null;
  const noCorpse = mkCorpseHost([]);
  const emptyBag = {};
  const plot = { x: 1, z: 0, crop: null, progress: 0, water: 50, dryDays: 0, dead: false, zone: 'hoang-cau' };
  check('farm: có luống gần + cầm hố gai -> farm chăm luống (không nhường nhánh chăm)',
    resolveId(baseCtx({ spike_pit: 1 }, mkFarmHost(plot), noCorpse)) === 'farm'
    && (resolveTarget(baseCtx({ spike_pit: 1 }, mkFarmHost(plot), noCorpse)) ?? '').startsWith('plot:'),
    String(resolveId(baseCtx({ spike_pit: 1 }, mkFarmHost(plot), noCorpse))));
  check('farm: có luống gần + xác gần -> farm chăm luống (không nhường nhánh chăm)',
    resolveId(baseCtx(emptyBag, mkFarmHost(plot), mkCorpseHost([corpseAt(1.2, 0)]))) === 'farm',
    String(resolveId(baseCtx(emptyBag, mkFarmHost(plot), mkCorpseHost([corpseAt(1.2, 0)])))));
  check('farm: KHÔNG luống + cầm hố gai -> spike-pit (vẫn nhường nhánh đào)',
    resolveId(baseCtx({ spike_pit: 1 }, mkFarmHost(null), noCorpse)) === 'spike-pit',
    String(resolveId(baseCtx({ spike_pit: 1 }, mkFarmHost(null), noCorpse))));
  check('farm: KHÔNG luống + xác gần -> corpse (vẫn nhường nhánh đào)',
    resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0)]))) === 'corpse',
    String(resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0)])))));
  check('farm: KHÔNG luống, túi trống, không xác -> farm đào luống (baseline không đổi)',
    resolveId(baseCtx(emptyBag, mkFarmHost(null), noCorpse)) === 'farm',
    String(resolveId(baseCtx(emptyBag, mkFarmHost(null), noCorpse))));
}

// --- 5. Wiring: check_all + autotest -----------------------------------------
check('wiring: check_all đăng ký check_smallfixes3d.mjs',
  checkAll.includes('check_smallfixes3d.mjs'), 'not registered');
// Pin số script tự nhất quán: header phải bằng đúng số entry trong
// CHECKS (không pin số cứng — mỗi việc gộp sau đều thêm 1 entry và
// làm pin cứng stale; ý nghĩa pin là header khớp thực tế).
{
  const headerCount = Number((checkAll.match(/— (\d+) script,/) ?? [])[1]);
  const checksBody = checkAll.slice(checkAll.indexOf('const CHECKS = ['), checkAll.indexOf('];', checkAll.indexOf('const CHECKS = [')));
  const checksCount = (checksBody.match(/'check_[^']+\.mjs',/g) ?? []).length;
  check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
    headerCount === checksCount && checksCount > 0, `header=${headerCount} checks=${checksCount}`);
}
check('wiring: EXPECTED_AUTOTESTS có smallfixes (membership, không pin thứ tự đuôi)',
  checkAutotest.includes("'smallfixes'"), 'thiếu smallfixes');
check('wiring: AUTOTEST_NAMES có smallfixes',
  autoSrc.includes("'smallfixes',"), 'thiếu smallfixes');
check('wiring: dispatch có smallfixes -> autotestSmallfixes',
  autoSrc.includes('smallfixes: () => this.autotestSmallfixes()'), 'thiếu dispatch');
check('wiring: autotestSmallfixes tồn tại',
  autoSrc.includes('async autotestSmallfixes()'), 'thiếu hàm test');

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
