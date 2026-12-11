// Exercise 3D check: tập thể dục tăng Sức mạnh / Thể lực kiểu
// Project Zomboid (exercise3d.ts) — 3 bài tập (chống đẩy → Sức
// mạnh, gập bụng → Thể lực, squat → cả hai), mỗi buổi 30 phút
// game, tốn stamina/đói/khát/mệt; Sức mạnh +1 kg sức chứa/cấp,
// cận chiến ×(1+3%/cấp); Thể lực +5 thể lực tối đa/cấp; tập khi
// mệt ≥75 thì đau cơ 6 giờ (tốc độ ×0,9, hồi thể lực ×0,7); tập
// quá 3 buổi/ngày chỉ nửa XP; không tập được khi zombie <15 m,
// stamina <30, đói/khát <10, mệt ≥90. Save field `exercise`
// optional, không bump v5.
// Runtime test qua esbuild bundle (pattern check_cold3d.mjs) +
// static wiring asserts trên main3d.ts / save3d / survival3d.
// Fail-on-old: FAILS on master 13ecfb8 (no exercise3d.ts).
// Run: node scripts/check_exercise3d.mjs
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

const out = join(tmpdir(), 'check-exercise3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-exercise3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const src = readFileSync('src/renderer3d/exercise3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const survSrc = readFileSync('src/renderer3d/survival3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const hideSrc = readFileSync('src/renderer3d/hidecraft3d.ts', 'utf8');
const invSrc = readFileSync('src/renderer3d/inventory3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');

const mkPlayer = (over = {}) => ({
  stamina: 100, food: 100, water: 100, fatigue: 0,
  nearestZombieDistM: Infinity, ...over,
});

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('exercise3d: no three import', !/from\s+['"]three['"]/.test(src), 'imports three');
check('exercise3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('exercise3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('exercise3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('exercise3d: exports defs + session + save',
  src.includes('export function exerciseDef') && src.includes('export function exerciseBlocker')
  && src.includes('export function applyExerciseSession') && src.includes('export function registerExerciseSave')
  && src.includes('export function carryBonusKgForStrength') && src.includes('export function staminaMaxForFitness')
  && src.includes('export function meleeMultForStrength'), '');

// --- 1. Kỹ năng Sức mạnh / Thể lực trong hệ có sẵn ----------------------
{
  const ds = m.createDeepSurvival();
  const keys = Object.keys(ds.skills);
  check('skills: 17 kỹ năng (9 cũ + 8 tách đợt 16)', keys.length === 17
    && keys.includes('strength') && keys.includes('fitness') && keys.includes('reloading'), keys.join());
  check('skills: strength/fitness Lv.1, 0 XP, tên đúng',
    ds.skills.strength.level === 1 && ds.skills.strength.xp === 0 && ds.skills.strength.name === 'Sức mạnh'
    && ds.skills.fitness.level === 1 && ds.skills.fitness.xp === 0 && ds.skills.fitness.name === 'Thể lực', '');
  check('skills: reloading Lv.1, 0 XP, tên đúng (đợt 15 — băng đạn)',
    ds.skills.reloading.level === 1 && ds.skills.reloading.xp === 0 && ds.skills.reloading.name === 'Nạp đạn', '');
  check('skills: 6 kỹ năng cũ vẫn Lv.1',
    ['melee', 'aiming', 'crafting', 'medical', 'survival', 'mechanics'].every((k) => ds.skills[k].level === 1), '');
  // XP cùng thang cũ: 140 XP lên Lv.2 (80 + 60×1), cap 10.
  const msg = m.grantSkillXp(ds, 'strength', 140);
  check('skills: +140 XP strength lên Lv.2 + toast', ds.skills.strength.level === 2 && ds.skills.strength.xp === 0
    && typeof msg === 'string' && msg.includes('Sức mạnh'), String(msg));
  check('skills: xpForNextLevel không đổi (80 + 60×cấp)', m.xpForNextLevel(1) === 140 && m.xpForNextLevel(9) === 620, '');
  const ds2 = m.createDeepSurvival();
  ds2.skills.fitness.level = 10; ds2.skills.fitness.xp = 9999;
  m.grantSkillXp(ds2, 'fitness', 500);
  check('skills: cap 10 — Lv.10 không lên nữa', ds2.skills.fitness.level === 10, '');
  check('survival3d: SkillKey có strength/fitness', survSrc.includes("'strength' | 'fitness'"), '');
}

// --- 2. Chỉ số theo cấp ----------------------------------------------------
check('carry: +0/+1/+9 kg ở Lv.1/2/10',
  m.carryBonusKgForStrength(1) === 0 && m.carryBonusKgForStrength(2) === 1 && m.carryBonusKgForStrength(10) === 9, '');
check('staminaMax: 100/105/145 ở Lv.1/2/10',
  m.staminaMaxForFitness(1) === 100 && m.staminaMaxForFitness(2) === 105 && m.staminaMaxForFitness(10) === 145, '');
check('meleeMult: 1/1.03/1.27 ở Lv.1/2/10',
  m.meleeMultForStrength(1) === 1 && Math.abs(m.meleeMultForStrength(2) - 1.03) < 1e-9
  && Math.abs(m.meleeMultForStrength(10) - 1.27) < 1e-9, '');
check('effMaxWeightKg: sức mạnh cộng vào trần (12/13/21)',
  m.effMaxWeightKg(false, false, false, 1) === 12 && m.effMaxWeightKg(false, false, false, 2) === 13
  && m.effMaxWeightKg(false, false, false, 10) === 21 && m.effMaxWeightKg(true, false, true, 10) === 29, '');
check('effMaxWeightKg: mặc định strength 1 giữ hành vi cũ',
  m.effMaxWeightKg(false, false, false) === 12 && m.effMaxWeightKg(true, false, true) === 20, '');

// --- 3. Định nghĩa 4 bài tập (đợt 24 smallfixes: + Burpees) --------------
{
  check('defs: 4 bài, mỗi buổi 30 phút', m.EXERCISES.length === 4
    && m.EXERCISES.every((d) => d.minutes === 30), m.EXERCISES.map((d) => d.id).join());
  const push = m.exerciseDef('pushups');
  check('defs: chống đẩy → +35 XP Sức mạnh, tốn 25 stamina',
    push.xp.length === 1 && push.xp[0].key === 'strength' && push.xp[0].amt === 35 && push.staminaCost === 25, '');
  const sit = m.exerciseDef('situps');
  check('defs: gập bụng → +35 XP Thể lực, tốn 20 stamina',
    sit.xp.length === 1 && sit.xp[0].key === 'fitness' && sit.xp[0].amt === 35 && sit.staminaCost === 20, '');
  const sq = m.exerciseDef('squats');
  check('defs: squat → +25 Sức mạnh + 10 Thể lực',
    sq.xp.length === 2 && sq.xp[0].key === 'strength' && sq.xp[0].amt === 25
    && sq.xp[1].key === 'fitness' && sq.xp[1].amt === 10, '');
  // Burpees vanilla tính theo rep (Strength +4,8 + Fitness +3,2/rep,
  // cường độ Heavy); game tính theo buổi 30 phút / tổng 35 XP nên
  // chia 21/14 theo đúng tỉ lệ vanilla 60/40, tốn hơn squat.
  const bur = m.exerciseDef('burpees');
  check('defs: burpees → +21 Sức mạnh + 14 Thể lực, tốn 30 stamina (Heavy)',
    bur.xp.length === 2 && bur.xp[0].key === 'strength' && bur.xp[0].amt === 21
    && bur.xp[1].key === 'fitness' && bur.xp[1].amt === 14 && bur.staminaCost === 30
    && bur.minutes === 30 && bur.fatigueCost === 14, '');
}

// --- 4. Gate: không tập được khi nào ---------------------------------------
{
  const push = m.exerciseDef('pushups');
  const base = mkPlayer();
  check('gate: khỏe mạnh thì tập được', m.exerciseBlocker(push, base) === null, '');
  check('gate: zombie 14m chặn, 15m đúng biên thì được',
    m.exerciseBlocker(push, mkPlayer({ nearestZombieDistM: 14 })) !== null
    && m.exerciseBlocker(push, mkPlayer({ nearestZombieDistM: 15 })) === null, '');
  check('gate: mệt mỏi 90 chặn, 89 thì được',
    m.exerciseBlocker(push, mkPlayer({ fatigue: 90 })) !== null
    && m.exerciseBlocker(push, mkPlayer({ fatigue: 89 })) === null, '');
  check('gate: stamina 29 chặn, 30 đúng biên thì được',
    m.exerciseBlocker(push, mkPlayer({ stamina: 29 })) !== null
    && m.exerciseBlocker(push, mkPlayer({ stamina: 30 })) === null, '');
  check('gate: đói 9 chặn, khát 9 chặn, đúng 10 thì được',
    m.exerciseBlocker(push, mkPlayer({ food: 9 })) !== null
    && m.exerciseBlocker(push, mkPlayer({ water: 9 })) !== null
    && m.exerciseBlocker(push, mkPlayer({ food: 10, water: 10 })) === null, '');
  check('gate: zombie được kiểm trước kiệt sức',
    m.exerciseBlocker(push, mkPlayer({ nearestZombieDistM: 5, fatigue: 95 }))?.includes('zombie') ?? false, '');
}

// --- 5. Buổi tập: chi phí, XP, ngày, đau cơ -------------------------------
{
  const push = m.exerciseDef('pushups');
  const ex = m.freshExercise3d();
  const r = m.applyExerciseSession(ex, push, mkPlayer(), 0);
  check('session: tốn 25 stamina / 6 đói / 8 khát / +12 mệt, 30 phút',
    r.minutes === 30 && r.staminaDelta === -25 && r.foodDelta === -6 && r.waterDelta === -8 && r.fatigueDelta === 12, JSON.stringify(r));
  check('session: +35 XP Sức mạnh, không nửa XP, không đau cơ',
    r.xp.length === 1 && r.xp[0].amt === 35 && !r.halfXp && !r.soreApplied, JSON.stringify(r.xp));
  check('session: đếm buổi ngày 1', ex.sessionsDay === 1 && ex.sessionsToday === 1, JSON.stringify(ex));
  // Buổi 2, 3 cùng ngày vẫn đủ XP; buổi 4 nửa XP.
  m.applyExerciseSession(ex, push, mkPlayer(), 100);
  m.applyExerciseSession(ex, push, mkPlayer(), 200);
  const r4 = m.applyExerciseSession(ex, push, mkPlayer(), 300);
  check('session: buổi 4 cùng ngày nửa XP (35 -> 17)',
    r4.halfXp && r4.xp[0].amt === 17 && ex.sessionsToday === 4, JSON.stringify(r4));
  // Sang ngày 2: đếm lại từ 0, đủ XP trở lại.
  const rDay2 = m.applyExerciseSession(ex, push, mkPlayer(), 1440);
  check('session: sang ngày 2 đếm lại, đủ XP', ex.sessionsDay === 2 && ex.sessionsToday === 1 && !rDay2.halfXp, JSON.stringify(ex));
  // Đau cơ: mệt 75 lúc bắt đầu → đau 6 giờ; mệt 74 thì không.
  const ex2 = m.freshExercise3d();
  const rs = m.applyExerciseSession(ex2, push, mkPlayer({ fatigue: 75 }), 5000);
  check('session: mệt 75 → đau cơ tới +360 phút',
    rs.soreApplied && ex2.soreUntilMin === 5360, JSON.stringify(ex2));
  const ex3 = m.freshExercise3d();
  const rs2 = m.applyExerciseSession(ex3, push, mkPlayer({ fatigue: 74 }), 5000);
  check('session: mệt 74 → không đau cơ', !rs2.soreApplied && ex3.soreUntilMin === 0, '');
  // Squat chia XP, nửa XP chia từng phần (25->12, 10->5).
  const ex4 = m.freshExercise3d();
  const sq = m.exerciseDef('squats');
  m.applyExerciseSession(ex4, sq, mkPlayer(), 0);
  m.applyExerciseSession(ex4, sq, mkPlayer(), 100);
  m.applyExerciseSession(ex4, sq, mkPlayer(), 200);
  const rSq = m.applyExerciseSession(ex4, sq, mkPlayer(), 300);
  check('session: squat buổi 4 nửa XP từng phần (12 + 5)',
    rSq.halfXp && rSq.xp[0].amt === 12 && rSq.xp[1].amt === 5, JSON.stringify(rSq.xp));
}

// --- 6. Đau cơ: hết hạn, HUD ----------------------------------------------
{
  const ex = { soreUntilMin: 1000, sessionsDay: 1, sessionsToday: 1 };
  check('sore: đau trước mốc, hết sau mốc', m.isSore(ex, 999) && !m.isSore(ex, 1000) && !m.isSore(ex, 5000), '');
  check('sore: HUD hiện 🥵 khi đau, trống khi khỏe',
    m.soreHudText(ex, 999) === '🥵 Đau cơ' && m.soreHudText(ex, 1000) === '', '');
  check('sore: hệ số tốc độ 0,9 / hồi thể lực 0,7',
    m.EXERCISE3D.soreSpeedMult === 0.9 && m.EXERCISE3D.soreRegenMult === 0.7, '');
  check('sore: fresh không đau', !m.isSore(m.freshExercise3d(), 0) && m.freshExercise3d().soreUntilMin === 0, '');
}

// --- 7. Save round-trip ------------------------------------------------------
{
  const s = { soreUntilMin: 5000, sessionsDay: 3, sessionsToday: 2 };
  const back = m.parseExerciseSave(m.serializeExerciseSave(s));
  check('save: round-trip giữ nguyên', JSON.stringify(back) === JSON.stringify(s), JSON.stringify(back));
  check('save: thiếu field -> bắt đầu từ 0', JSON.stringify(m.parseExerciseSave(undefined)) === JSON.stringify(m.freshExercise3d()), '');
  check('save: null -> bắt đầu từ 0', JSON.stringify(m.parseExerciseSave(null)) === JSON.stringify(m.freshExercise3d()), '');
  const clamped = m.parseExerciseSave({ soreUntilMin: -5, sessionsDay: 2.5, sessionsToday: -1 });
  check('save: kẹp số âm, làm tròn ngày', clamped.soreUntilMin === 0 && clamped.sessionsDay === 2 && clamped.sessionsToday === 0, JSON.stringify(clamped));
  m.registerExerciseSave();
  const assembled = m.assembleSave({
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 10, nowAbsMin: 15000,
    exercise: { exercise: () => s, setExercise: () => {} },
  });
  check('save: assemble có key exercise', assembled.exercise !== undefined && assembled.exercise.sessionsToday === 2, JSON.stringify(assembled.exercise));
  let restored = null;
  m.restoreSave({ exercise: { soreUntilMin: 9000, sessionsDay: 5, sessionsToday: 1 } }, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 10, nowAbsMin: 15000,
    exercise: { exercise: () => s, setExercise: (v) => { restored = v; } },
  }, 'main');
  check('save: restore đọc lại trạng thái', restored !== null && restored.soreUntilMin === 9000 && restored.sessionsDay === 5, JSON.stringify(restored));
  const ids = m.saveFragmentIds();
  check('save: fragment exercise đăng ký cuối', ids[ids.length - 1] === 'exercise', JSON.stringify(ids));
}

// --- 8. Wiring tĩnh ----------------------------------------------------------
check('wiring: main3d import exercise3d', main3d.includes("from './exercise3d'"), '');
check('wiring: exerciseState khởi tạo freshExercise3d', main3d.includes('let exerciseState: ExerciseSave = freshExercise3d()'), '');
check('wiring: staminaMax() theo cấp Thể lực × hệ số cân nặng (calories)', main3d.includes('function staminaMax(): number { return staminaMaxForFitness(deep.skills.fitness.level) * weightStaminaMult(calorieSave.weightKg); }'), '');
check('wiring: không còn trần 100 cứng cho stamina', !/Math\.min\(100, state\.stamina/.test(main3d), '');
check('wiring: 9 chỗ hồi stamina dùng staminaMax()', (main3d.match(/Math\.min\(staminaMax\(\), state\.stamina/g) || []).length === 9, '');
check('wiring: hồi stamina nhân soreRegenMult (2 chỗ animate)',
  (main3d.match(/coldStaminaMult \* soreRegenMult\(\)/g) || []).length === 2, '');
check('wiring: tốc độ di chuyển nhân soreSpeedMult + phạt quá tải theo tỉ lệ túi/trần',
  main3d.includes('moveSpeed3d({ sneaking, sprinting, runnerTrait: state.traits.includes(\'runner\'), weightRatio: totalWeight() / state.maxWeight }) * soreSpeedMult()'), '');
check('wiring: HUD thanh stamina theo staminaMax()',
  main3d.includes('barStam.style.width = `${Math.max(0, (state.stamina / staminaMax()) * 100)}%`'), '');
check('wiring: HUD hiện 🥵 Đau cơ', main3d.includes('soreHudText(exerciseState, nowAbsMin())'), '');
check('wiring: combat host nhân meleeMultForStrength',
  main3d.includes('getMeleeMult: () => state.meleeMult * meleeMultForStrength(deep.skills.strength.level)'), '');
check('wiring: inventory host có strengthLevel',
  main3d.includes('strengthLevel: () => deep.skills.strength.level'), '');
check('wiring: inventory3d recalcMaxWeight truyền strengthLevel',
  invSrc.includes('this.host.strengthLevel()'), '');
check('wiring: hidecraft3d effMaxWeightKg nhận strengthLevel',
  hideSrc.includes('strengthLevel = 1'), '');
check('wiring: nút Tập mở modal tập (không còn stub +35 melee)',
  main3d.includes("toggleModal(modalExercise, renderExerciseModal)") && !main3d.includes("addXp('melee', 35); showToast('🏋️ Tập thể dục"), '');
check('wiring: renderExerciseModal + doExercise tồn tại',
  main3d.includes('function renderExerciseModal()') && main3d.includes('function doExercise(id: ExerciseId)'), '');
check('wiring: doExercise cộng 30 phút + advanceMedical',
  main3d.includes('state.gameMinutes += r.minutes;') && main3d.includes('if (advanceMedical(r.minutes))'), '');
check('wiring: doExercise kiểm gate qua exerciseBlocker',
  main3d.includes('const blocker = exerciseBlocker(def, pl);'), '');
check('wiring: modal-exercise khai báo trong main3d', main3d.includes("const modalExercise = document.getElementById('modal-exercise')!"), '');
check('wiring: ALL_MODALS có modalExercise (closeAllModals đóng được modal tập)',
  main3d.includes('modalCook, modalExercise, modalRadio'), '');
check('wiring: closeAllModals/anyModalOpen chịu được modal null (JS mới hơn HTML)',
  main3d.includes('for (const m of ALL_MODALS) if (m) m.style.display') && main3d.includes('ALL_MODALS.some((m) => m?.style.display'), '');
check('wiring: modal-exercise trong index.html', indexHtml.includes('id="modal-exercise"') && indexHtml.includes('id="exercise-list"') && indexHtml.includes('id="exercise-sub"'), '');
check('wiring: modal-exercise trong 3d.html', html3d.includes('id="modal-exercise"') && html3d.includes('id="exercise-list"') && html3d.includes('id="exercise-sub"'), '');
check('wiring: index.html và 3d.html đồng bộ modal tập',
  indexHtml.includes('id="modal-exercise"') === html3d.includes('id="modal-exercise"'), '');
check('wiring: registerExerciseSave trong registerAllSaveFragments (sau Fuel)',
  (() => {
    const i = main3d.indexOf('function registerAllSaveFragments(): void {');
    const block = main3d.slice(i, main3d.indexOf('registerAllSaveFragments();', i));
    return block.indexOf('registerFuelSave();') < block.indexOf('registerExerciseSave();');
  })(), '');
check('wiring: buildSaveCtx gắn exercise host', main3d.includes('exercise: exerciseSaveHost'), '');
check('wiring: core restore merge kỹ năng mới cho save cũ',
  main3d.includes('deep.skills = { ...createDeepSurvival().skills, ...(deep.skills as object) };'), '');
check('wiring: save3d SaveCtx có exercise host', saveSrc.includes('exercise?: ExerciseSaveHost'), '');
check('wiring: check_all đăng ký check_exercise3d', checkAll.includes('check_exercise3d.mjs'), '');
check('wiring: check_save3d EXPECTED_IDS có exercise cuối',
  checkSave.includes("'rainBarrels', 'sheetRopes', 'cold', 'fuelStations', 'survivor', 'exercise'"), '');
check('wiring: check_save3d EXPECTED_KEYS có exercise cuối',
  checkSave.includes("'animalCarcasses', 'dogs', 'cats', 'chickens', 'coops', 'rainBarrels', 'sheetRopes', 'cold', 'fuelStations', 'survivor', 'exercise'"), '');
check('wiring: README 17 kỹ năng', readme.includes('17 kỹ năng'), '');
check('wiring: README có mục tập thể dục', readme.includes('### Tập thể dục 3D'), '');

console.log(`\nexercise3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
