// Mô hình calo / cân nặng / dinh dưỡng kiểu Project Zomboid B41/B42
// (đợt 17): calo từng món ăn, cân nặng khởi đầu 75 kg (Béo 95 / Gầy
// 60), nhu cầu ngày 2200 kcal ở 75 kg tỉ lệ theo cân nặng, ăn vượt
// nhu cầu thì tăng cân dần / đói kéo dài thì giảm cân dần (1 kg mỡ
// ≈ 7700 kcal), quá cân giảm tốc độ chạy + thể lực tối đa, quá gầy
// giảm Sức mạnh/cận chiến + hồi máu; moodle Thừa cân/Gầy (≥90 warn,
// ≥110 bad; <60 warn, <50 bad); trait Béo/Gầy +6 điểm. Lưu save
// fragment 'calories' (field optional, không bump v5).
// Run: node scripts/check_calories3d.mjs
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
const approx = (a, b) => Math.abs(a - b) < 0.001;

const out = join(tmpdir(), 'check-calories3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-calories3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const calSrc = readFileSync('src/renderer3d/calories3d.ts', 'utf8');
const moodlesSrc = readFileSync('src/renderer3d/moodles3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const cookingSrc = readFileSync('src/renderer3d/cooking3d.ts', 'utf8');
const preserveSrc = readFileSync('src/renderer3d/preserve3d.ts', 'utf8');
const itemtipSrc = readFileSync('src/renderer3d/itemtip3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('calories3d: no three import', !/from\s+['"]three['"]/.test(calSrc), 'imports three');
check('calories3d: no document usage', !/\bdocument\./.test(calSrc), 'touches document');
check('calories3d: no window usage', !/\bwindow\./.test(calSrc), 'touches window');

// --- 1. Hằng số ------------------------------------------------------------
check('CALORIES3D: khởi đầu 75 kg, Béo 95 / Gầy 60, 7700 kcal/kg, nhu cầu 2200 kcal',
  m.CALORIES3D.startWeightKg === 75 && m.CALORIES3D.fatStartKg === 95 && m.CALORIES3D.thinStartKg === 60
  && m.CALORIES3D.kcalPerKg === 7700 && m.CALORIES3D.dailyNeedKcalBase === 2200, JSON.stringify(m.CALORIES3D));
check('CALORIES3D: ngưỡng thừa cân 90/110, quá gầy 60/50, kẹp cân 40–150',
  m.CALORIES3D.overweightAt === 90 && m.CALORIES3D.obeseAt === 110
  && m.CALORIES3D.underweightAt === 60 && m.CALORIES3D.severeThinAt === 50
  && m.CALORIES3D.minWeightKg === 40 && m.CALORIES3D.maxWeightKg === 150, '');
check('CALORIES3D: chạy −1%/kg sàn ×0,85; thể lực −0,5%/kg sàn ×0,80 (quá gầy −0,3% sàn ×0,90); cận chiến −1%/kg sàn ×0,85; hồi máu −0,5%/kg sàn ×0,85',
  m.CALORIES3D.speedPerKgOver === 0.01 && m.CALORIES3D.speedFloor === 0.85
  && m.CALORIES3D.staminaPerKgOver === 0.005 && m.CALORIES3D.staminaFloorOver === 0.80
  && m.CALORIES3D.staminaPerKgUnder === 0.003 && m.CALORIES3D.staminaFloorUnder === 0.90
  && m.CALORIES3D.strengthPerKgUnder === 0.01 && m.CALORIES3D.strengthFloor === 0.85
  && m.CALORIES3D.healPerKgUnder === 0.005 && m.CALORIES3D.healFloor === 0.85, '');
check('CALORIES3D: chạy nước rút +10 kcal/phút game; Béo đói ×1,15 / Gầy ×0,9; tầng hỏng tươi/ôi/thiu ×1/×0,5/×0,25',
  m.CALORIES3D.sprintBurnPerMin === 10 && m.CALORIES3D.foodDrainFatMult === 1.15 && m.CALORIES3D.foodDrainThinMult === 0.9
  && m.CALORIES3D.stageCalorieMult.fresh === 1 && m.CALORIES3D.stageCalorieMult.stale === 0.5 && m.CALORIES3D.stageCalorieMult.rotten === 0.25, '');

// --- 2. Bảng calo ----------------------------------------------------------
check('CALORIES_KCAL: đồ hộp 340, cơm rang 550, phở 480, bánh chưng 500, mứt Tết 180, bia 150, cà-phê 5, nước 0',
  m.CALORIES_KCAL.canned_food === 340 && m.CALORIES_KCAL.fried_rice === 550 && m.CALORIES_KCAL.pho_ga === 480
  && m.CALORIES_KCAL.banh_chung === 500 && m.CALORIES_KCAL.mut_tet === 180 && m.CALORIES_KCAL.beer === 150
  && m.CALORIES_KCAL.coffee === 5 && m.CALORIES_KCAL.water_bottle === 0, JSON.stringify(m.CALORIES_KCAL));
{
  // Bao phủ: mọi id ăn/uống được trong catalog 3D (ITEMS kind
  // food/water + COOKING_ITEMS + DRIED_EAT_3D + sả chanh ăn kèm)
  // phải có mặt trong bảng calo — món mới thêm vào catalog mà quên
  // bảng thì check này bắt.
  const ids = new Set();
  const re = /^  (\w+): \{ id: '\1',[^}]*kind: '(?:food|water)',/gm;
  for (const src of [main3d, cookingSrc]) for (const mm of src.matchAll(re)) ids.add(mm[1]);
  for (const mm of preserveSrc.matchAll(/^  (dried_\w+): \{ food:/gm)) ids.add(mm[1]);
  ids.add('lemongrass');
  const missing = [...ids].filter((id) => !(id in m.CALORIES_KCAL));
  check(`CALORIES_KCAL: bao phủ đủ ${ids.size} id ăn/uống được trong catalog 3D`,
    missing.length === 0, missing.length ? `thiếu: ${missing.join(', ')}` : '');
  check('CALORIES_KCAL: mọi giá trị là số >= 0', Object.values(m.CALORIES_KCAL).every((v) => typeof v === 'number' && v >= 0), '');
}

// --- 3. Calo từng lần ăn ---------------------------------------------------
check('caloriesForEat: tươi ×1, ôi ×0,5, thiu ×0,25; món lạ = 0',
  m.caloriesForEat('fried_rice', 'fresh') === 550 && m.caloriesForEat('fried_rice', 'stale') === 275
  && m.caloriesForEat('fried_rice', 'rotten') === 138 && m.caloriesForEat('katana', 'fresh') === 0, '');
check('caloriesAfterEat: ăn 10 cơm rang thì đã ăn 5500 kcal (không đổi field khác)',
  (() => {
    const s = m.freshCaloriesSave3D(75);
    let n = s;
    for (let i = 0; i < 10; i++) n = m.caloriesAfterEat(n, 'fried_rice', 'fresh');
    return n.calEatenToday === 5500 && n.weightKg === 75 && n.calBurnedToday === 0;
  })(), '');
check('dailyNeedKcal: 75 kg -> 2200, 150 kg -> 4400, 60 kg -> 1760',
  m.dailyNeedKcal(75) === 2200 && m.dailyNeedKcal(150) === 4400 && m.dailyNeedKcal(60) === 1760, '');

// --- 4. Tick theo phút game + chốt sổ --------------------------------------
check('tickCaloriesPerMin: 1 phút game ở 75 kg đốt ~1,53 kcal (2200/1440); chạy nước rút thêm 10 kcal/phút',
  (() => {
    const s = m.freshCaloriesSave3D(75);
    const a = m.tickCaloriesPerMin(s, 1, 1, false);
    const b = m.tickCaloriesPerMin(s, 1, 1, true);
    return approx(a.calBurnedToday, 2200 / 1440) && approx(b.calBurnedToday, 2200 / 1440 + 10);
  })(), '');
check('tickCaloriesPerMin: cùng ngày không chốt sổ (cân giữ nguyên)',
  (() => {
    const s = { weightKg: 75, calEatenToday: 5000, calBurnedToday: 2200, dayCounted: 3 };
    return m.tickCaloriesPerMin(s, 1, 3, false).weightKg === 75;
  })(), '');
check('tickCaloriesPerMin: đổi ngày thì chốt sổ — ăn 5000/đốt 2200 -> +2800/7700 kg, reset counter',
  (() => {
    const s = { weightKg: 75, calEatenToday: 5000, calBurnedToday: 2200, dayCounted: 3 };
    const n = m.tickCaloriesPerMin(s, 1, 4, false);
    return approx(n.weightKg, 75 + 2800 / 7700) && n.calEatenToday === 0 && n.dayCounted === 4;
  })(), '');
check('tickCaloriesPerMin: nhịn đói (ăn 0/đốt 2200) -> −2200/7700 kg; cân kẹp 40–150',
  (() => {
    const s = { weightKg: 75, calEatenToday: 0, calBurnedToday: 2200, dayCounted: 3 };
    const n = m.tickCaloriesPerMin(s, 1, 4, false);
    const hi = m.tickCaloriesPerMin({ weightKg: 149, calEatenToday: 77000, calBurnedToday: 0, dayCounted: 1 }, 0, 2, false);
    const lo = m.tickCaloriesPerMin({ weightKg: 41, calEatenToday: 0, calBurnedToday: 77000, dayCounted: 1 }, 0, 2, false);
    return approx(n.weightKg, 75 - 2200 / 7700) && hi.weightKg === 150 && lo.weightKg === 40;
  })(), '');
check('clampWeightKg: kẹp 40–150, NaN -> 75',
  m.clampWeightKg(200) === 150 && m.clampWeightKg(10) === 40 && m.clampWeightKg(NaN) === 75 && m.clampWeightKg(82.5) === 82.5, '');
check('caloriesSaveFromSave: save cũ không có fragment thì 75 kg / ngày 1; số xấu thì sanitize',
  (() => {
    const a = m.caloriesSaveFromSave(undefined);
    const b = m.caloriesSaveFromSave({ weightKg: 'nặng', calEatenToday: -5, dayCounted: 0 });
    return a.weightKg === 75 && a.dayCounted === 1 && b.weightKg === 75 && b.calEatenToday === 0 && b.dayCounted === 1;
  })(), '');
check('startWeightKgForTraits / foodDrainMultForTraits: Béo 95 kg + đói ×1,15; Gầy 60 kg + đói ×0,9; thường 75 kg ×1',
  m.startWeightKgForTraits(['fat']) === 95 && m.startWeightKgForTraits(['thin']) === 60
  && m.startWeightKgForTraits([]) === 75 && m.startWeightKgForTraits(['brave']) === 75
  && m.foodDrainMultForTraits(['fat']) === 1.15 && m.foodDrainMultForTraits(['thin']) === 0.9
  && m.foodDrainMultForTraits([]) === 1, '');

// --- 5. Hệ số phạt + moodle -------------------------------------------------
check('weightSpeedMult: 75/90 -> 1; 100 -> 0,90; 110 -> 0,85 (sàn); 120 -> 0,85',
  approx(m.weightSpeedMult(75), 1) && approx(m.weightSpeedMult(90), 1)
  && approx(m.weightSpeedMult(100), 0.9) && approx(m.weightSpeedMult(110), 0.85)
  && approx(m.weightSpeedMult(120), 0.85), '');
check('weightStaminaMult: 75/90 -> 1; 100 -> 0,95; 110 -> 0,90; 130 -> 0,80 (sàn); 50 -> 0,97; 40 -> 0,94',
  approx(m.weightStaminaMult(75), 1) && approx(m.weightStaminaMult(90), 1)
  && approx(m.weightStaminaMult(100), 0.95) && approx(m.weightStaminaMult(110), 0.9)
  && approx(m.weightStaminaMult(130), 0.8) && approx(m.weightStaminaMult(50), 0.97)
  && approx(m.weightStaminaMult(40), 0.94), '');
check('weightStrengthMult / weightHealMult: 75/60 -> 1; 50 -> 0,90/0,95; 45 -> 0,85/0,925 (sàn hồi máu 0,85 chỉ tới ở 30 kg, dưới kẹp 40 kg)',
  approx(m.weightStrengthMult(75), 1) && approx(m.weightStrengthMult(60), 1)
  && approx(m.weightStrengthMult(50), 0.9) && approx(m.weightStrengthMult(45), 0.85)
  && approx(m.weightHealMult(50), 0.95) && approx(m.weightHealMult(45), 0.925), '');
check('weightSev: biên 89/60 null, 90/59 warn, 110/49 bad',
  m.weightSev(89) === null && m.weightSev(60) === null && m.weightSev(90) === 'warn'
  && m.weightSev(59) === 'warn' && m.weightSev(110) === 'bad' && m.weightSev(49) === 'bad'
  && m.weightSev(75) === null, '');
check('weightStatusLabel: 75 Bình thường, 95 Thừa cân, 115 Béo phì, 55 Gầy, 45 Gầy nặng',
  m.weightStatusLabel(75) === 'Bình thường' && m.weightStatusLabel(95) === 'Thừa cân'
  && m.weightStatusLabel(115) === 'Béo phì' && m.weightStatusLabel(55) === 'Gầy'
  && m.weightStatusLabel(45) === 'Gầy nặng', '');
check('weightStatusText: 100 kg ghi chạy ×0,90 + thể lực ×0,95; 50 kg ghi cận chiến ×0,90 + hồi máu ×0,95',
  m.weightStatusText(100).includes('chạy ×0.90') && m.weightStatusText(100).includes('thể lực tối đa ×0.95')
  && m.weightStatusText(50).includes('cận chiến ×0.90') && m.weightStatusText(50).includes('hồi máu ×0.95'), '');

// --- 6. Moodle + save fragment ----------------------------------------------
check('MOODLE_IDS: có overweight/underweight, đủ 30 id duy nhất',
  m.MOODLE_IDS.includes('overweight') && m.MOODLE_IDS.includes('underweight')
  && m.MOODLE_IDS.length === 30 && new Set(m.MOODLE_IDS).size === 30, String(m.MOODLE_IDS.length));
check('moodles3d: comment đếm 30 id', moodlesSrc.includes('(30)'), '');
check('save fragment: id calories + key calories, round-trip qua mock ctx',
  (() => {
    const f = m.createCaloriesSaveFragment();
    if (f.id !== 'calories' || JSON.stringify(f.keys) !== JSON.stringify(['calories'])) return false;
    let st = { weightKg: 82.5, calEatenToday: 1500, calBurnedToday: 800, dayCounted: 10 };
    const ctx = { calories: { state: () => st, setState: (s) => { st = s; } } };
    const saved = f.save(ctx);
    if (JSON.stringify(saved.calories) !== JSON.stringify(st)) return false;
    f.restore({ calories: { weightKg: 90, calEatenToday: 0, calBurnedToday: 0, dayCounted: 11 } }, ctx);
    return st.weightKg === 90 && st.dayCounted === 11;
  })(), '');
check('save fragment: đăng ký 1 lần thì saveFragmentIds/Keys có calories cuối',
  (() => {
    m.registerCaloriesSave();
    return m.saveFragmentIds().at(-1) === 'calories' && m.saveFragmentKeys().at(-1) === 'calories';
  })(), '');
check('itemtip: món có calo hiện dòng kcal, món không calo thì không',
  m.buildItemTipHtml({ id: 'fried_rice', name: '🍚 Cơm rang', kind: 'food', desc: '', weight: 0.5, qty: 1, calories: 550 }).includes('550 kcal')
  && !m.buildItemTipHtml({ id: 'katana', name: 'Katana', kind: 'weapon', desc: '', weight: 1.5, qty: 1 }).includes('kcal'), '');
check('itemtip3d: ItemTipInput có field calories', itemtipSrc.includes('calories?: number'), '');

// --- 7. Nối dây main3d -------------------------------------------------------
check('wiring: main3d import calories3d + khai báo calorieSave + đăng ký fragment',
  main3d.includes("from './calories3d'") && main3d.includes('let calorieSave: CalorieSave3D = freshCaloriesSave3D();')
  && main3d.includes('registerCaloriesSave();'), '');
check('wiring: SaveCtx có host calories (buildSaveCtx + caloriesSaveHost)',
  main3d.includes('calories: CaloriesSaveHost') || main3d.includes('calories?: CaloriesSaveHost')
  || (main3d.includes('const caloriesSaveHost: CaloriesSaveHost') && main3d.includes('calories: caloriesSaveHost')), '');
check('wiring: ăn cộng calo — nhánh food + bia + sả chanh',
  main3d.includes("calorieSave = caloriesAfterEat(calorieSave, id, stage);")
  && main3d.includes("calorieSave = caloriesAfterEat(calorieSave, 'beer', 'fresh');")
  && main3d.includes("calorieSave = caloriesAfterEat(calorieSave, 'lemongrass', 'fresh');"), '');
check('wiring: tick calo theo phút game trong animate (chung clockDt, cổng freezeTime)',
  main3d.includes('calorieSave = tickCaloriesPerMin(calorieSave, clockDt, state.day, sprinting);'), '');
check('wiring: phạt cân nặng — tốc độ chạy, thể lực tối đa, cận chiến, hồi máu',
  main3d.includes('* weightSpeedMult(calorieSave.weightKg)')
  && main3d.includes('* weightStaminaMult(calorieSave.weightKg)')
  && main3d.includes('* weightStrengthMult(calorieSave.weightKg)')
  && main3d.includes('* weightHealMult(calorieSave.weightKg)'), '');
check('wiring: đói theo trait Béo/Gầy + nhân vật mới reset cân theo trait',
  main3d.includes('* foodDrainMultForTraits(state.traits)')
  && main3d.includes('calorieSave = freshCaloriesSave3D(startWeightKgForTraits(state.traits));'), '');
check('wiring: moodle cân nặng trong syncHud (overweight/underweight, icon ⚖️)',
  main3d.includes("pushMoodle(wsev, 'overweight', '⚖️', 'Thừa cân',") && main3d.includes("pushMoodle(wsev, 'underweight', '⚖️', 'Gầy',"), '');
check('wiring: panel [K] hiện cân nặng + tooltip thanh Đói có kcal/cân',
  main3d.includes('Cân nặng: <b>${calorieSave.weightKg.toFixed(1)} kg</b>')
  && main3d.includes("barFood.closest('.bar-row')?.setAttribute('title'"), '');
check('wiring: trait Béo/Gầy trong TRAITS (+6 điểm, khởi đầu 95/60 kg)',
  main3d.includes("{ id: 'fat', name: 'Béo', cost: +6") && main3d.includes("{ id: 'thin', name: 'Gầy', cost: +6"), '');
check('wiring: tooltip món ăn truyền calo tươi (caloriesForEat)',
  main3d.includes("const kc = caloriesForEat(id, 'fresh');") && main3d.includes('if (kc > 0) input.calories = kc;'), '');
check('wiring: AutotestHost main3d có calories + calorieMults',
  main3d.includes('calories: () => calorieSave,')
  && main3d.includes('calorieMults: () => ({ speed: weightSpeedMult(calorieSave.weightKg)'), '');

// --- 8. Autotest -------------------------------------------------------------
check('autotest: có test calories (NAMES + dispatch + method)',
  autoSrc.includes("'calories',") && autoSrc.includes('calories: () => this.autotestCalories()')
  && autoSrc.includes('async autotestCalories()'), '');
check('autotest: calories kiểm biên moodle, phạt tỉ lệ, ăn 10 cơm rang, chốt sổ 2 chiều, panel [K], giữ khung 30s',
  (() => {
    const body = autoSrc.slice(autoSrc.indexOf('async autotestCalories'));
    return body.includes("setW(89)") && body.includes("setW(110)") && body.includes('calorieMults()')
      && body.includes("addItem('fried_rice', 10)") && body.includes('5500')
      && body.includes('dayCounted = h.state.day - 1') && body.includes('82.5 kg')
      && body.includes('autotestSleep(30000)');
  })(), '');
check('wiring: check_save3d pin fragment calories cuối', checkSave.includes("'panic', 'reload', 'moodstats', 'calories'") && checkSave.includes("'panic', 'gunMags', 'moodstats', 'calories'"), '');
check('wiring: check_all đăng ký check_calories3d.mjs', checkAll.includes('check_calories3d.mjs'), 'not registered');
check('README: có mục calo/cân nặng', readme.includes('calo') && readme.includes('check_calories3d.mjs'), 'README not updated');

console.log(`\ncalories3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
