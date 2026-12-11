// Chỉ số cảm xúc kiểu Project Zomboid B41/B42 (đợt 16): Buồn bã / Chán /
// Stress 0–100, moodle 4 mức mỗi stat, phạt XP ×0,75 / hồi máu ×0,5 ở
// buồn 100, bắn ×0,70 ở stress 100; chán tăng khi đứng yên (trong nhà
// nhanh hơn), buồn tăng khi đứng yên trong nhà / mưa dài / đói-khát kéo
// dài / chán ≥ 50; stress tăng khi zombie gần / máu thấp / đêm; đọc
// sách/báo, nghe radio, xem TV giảm chán/buồn; rượu −5 stress/buồn,
// thuốc lá −5 stress, chống trầm cảm −25 buồn (không còn ánh xạ sang
// panic), ngủ xả stress một nửa; [E] xem TV (priority 94) khi có điện,
// 30 phút 1 chương trình, xong +15 XP. Lưu save fragment 'moodstats'
// (field optional, không bump v5).
// Run: node scripts/check_moodstats3d.mjs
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

const out = join(tmpdir(), 'check-moodstats3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-moodstats3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const moodSrc = readFileSync('src/renderer3d/moodstats3d.ts', 'utf8');
const moodlesSrc = readFileSync('src/renderer3d/moodles3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('moodstats3d: no three import', !/from\s+['"]three['"]/.test(moodSrc), 'imports three');
check('moodstats3d: no document usage', !/\bdocument\./.test(moodSrc), 'touches document');
check('moodstats3d: no window usage', !/\bwindow\./.test(moodSrc), 'touches window');

// --- 1. Hằng số ------------------------------------------------------------
check('MOODSTATS3D: ngưỡng 25/50/75/90',
  m.MOODSTATS3D.mildAt === 25 && m.MOODSTATS3D.moderateAt === 50 && m.MOODSTATS3D.severeAt === 75 && m.MOODSTATS3D.extremeAt === 90, JSON.stringify(m.MOODSTATS3D));
check('MOODSTATS3D: bán kính stress 8/20/25m',
  m.MOODSTATS3D.closeRadiusM === 8 && m.MOODSTATS3D.farRadiusM === 20 && m.MOODSTATS3D.safeRadiusM === 25, '');
check('MOODSTATS3D: chán đứng yên +0,5 trong nhà / +0,2 ngoài trời, làm gì −0,5; chán ≥ 50 đẩy buồn +0,2',
  m.MOODSTATS3D.boredomIdleIndoorPerMin === 0.5 && m.MOODSTATS3D.boredomIdleOutdoorPerMin === 0.2
  && m.MOODSTATS3D.boredomActiveDecayPerMin === 0.5 && m.MOODSTATS3D.boredomPushUnhappyAt === 50
  && m.MOODSTATS3D.boredomPushUnhappyPerMin === 0.2, '');
check('MOODSTATS3D: buồn đứng yên trong nhà +0,15, mưa +0,15, đói/khát +0,1, không nguồn tăng −0,2',
  m.MOODSTATS3D.unhappyIdleIndoorPerMin === 0.15 && m.MOODSTATS3D.unhappyRainPerMin === 0.15
  && m.MOODSTATS3D.unhappyHungryPerMin === 0.1 && m.MOODSTATS3D.unhappyThirstyPerMin === 0.1
  && m.MOODSTATS3D.unhappyDecayPerMin === 0.2 && m.MOODSTATS3D.hungryAt === 30 && m.MOODSTATS3D.thirstyAt === 30, '');
check('MOODSTATS3D: stress gần +1,5/xa +0,5 trần 6, máu thấp +0,5, đêm +0,2; an toàn −2 / xa −0,5',
  m.MOODSTATS3D.stressClosePerMin === 1.5 && m.MOODSTATS3D.stressMidPerMin === 0.5 && m.MOODSTATS3D.stressRiseCapPerMin === 6
  && m.MOODSTATS3D.stressLowHpAt === 25 && m.MOODSTATS3D.stressLowHpPerMin === 0.5 && m.MOODSTATS3D.stressNightPerMin === 0.2
  && m.MOODSTATS3D.stressDecaySafePerMin === 2.0 && m.MOODSTATS3D.stressDecayNearPerMin === 0.5, '');
check('MOODSTATS3D: stress ≥ 50 đẩy panic +0,5/phút',
  m.MOODSTATS3D.stressPanicPushAt === 50 && m.MOODSTATS3D.stressPanicPushPerMin === 0.5, '');
check('MOODSTATS3D: rượu stress/buồn −5, thuốc lá stress −5/buồn −2/chán −2, chống trầm cảm buồn −25',
  m.MOODSTATS3D.alcoholStressDrop === 5 && m.MOODSTATS3D.alcoholUnhappyDrop === 5
  && m.MOODSTATS3D.cigaretteStressDrop === 5 && m.MOODSTATS3D.cigaretteUnhappyDrop === 2 && m.MOODSTATS3D.cigaretteBoredomDrop === 2
  && m.MOODSTATS3D.antidepressantUnhappyDrop === 25, '');
check('MOODSTATS3D: đọc 0,25 chán + 0,13 buồn / phút; báo −15/−10; radio −0,3/−0,1; TV −0,8/−0,3, 30 phút +15 XP',
  m.MOODSTATS3D.readBoredomPerMin === 0.25 && m.MOODSTATS3D.readUnhappyPerMin === 0.13
  && m.MOODSTATS3D.pressBoredomDrop === 15 && m.MOODSTATS3D.pressUnhappyDrop === 10
  && m.MOODSTATS3D.radioBoredomPerMin === 0.3 && m.MOODSTATS3D.radioUnhappyPerMin === 0.1
  && m.MOODSTATS3D.tvBoredomPerMin === 0.8 && m.MOODSTATS3D.tvUnhappyPerMin === 0.3
  && m.MOODSTATS3D.tvShowMinutes === 30 && m.MOODSTATS3D.tvShowXp === 15, '');
check('MOODSTATS3D: ngủ stress ×0,5 + buồn −10; phạt tối đa XP 0,25 / hồi máu 0,5 / bắn 0,3',
  m.MOODSTATS3D.sleepStressKeep === 0.5 && m.MOODSTATS3D.sleepUnhappyDrop === 10
  && m.MOODSTATS3D.xpPenaltyMax === 0.25 && m.MOODSTATS3D.healPenaltyMax === 0.5 && m.MOODSTATS3D.aimPenaltyMax === 0.3, '');
check('MOODSTATS3D: TV priority 94, reach 2,8m, rời xa 2,5m dừng xem',
  m.MOODSTATS3D.tvPriority === 94 && m.MOODSTATS3D.tvReachM === 2.8 && m.MOODSTATS3D.tvLeaveDistM === 2.5, '');

// --- 2. Mức + moodle (biên) -------------------------------------------------
check('moodLevelOf: biên 24/25/49/50/74/75/89/90/100',
  m.moodLevelOf(0) === 'none' && m.moodLevelOf(24) === 'none' && m.moodLevelOf(25) === 'mild'
  && m.moodLevelOf(49) === 'mild' && m.moodLevelOf(50) === 'moderate' && m.moodLevelOf(74) === 'moderate'
  && m.moodLevelOf(75) === 'severe' && m.moodLevelOf(89) === 'severe' && m.moodLevelOf(90) === 'extreme'
  && m.moodLevelOf(100) === 'extreme', '');
check('moodLevelNameVi: 3 stat × 4 tên tiếng Việt',
  m.moodLevelNameVi('unhappy', 'mild') === 'Buồn nhẹ' && m.moodLevelNameVi('unhappy', 'moderate') === 'Buồn bã'
  && m.moodLevelNameVi('unhappy', 'severe') === 'Buồn nặng' && m.moodLevelNameVi('unhappy', 'extreme') === 'Trầm cảm'
  && m.moodLevelNameVi('bored', 'mild') === 'Chán nhẹ' && m.moodLevelNameVi('bored', 'moderate') === 'Chán'
  && m.moodLevelNameVi('bored', 'severe') === 'Chán nặng' && m.moodLevelNameVi('bored', 'extreme') === 'Chán cực độ'
  && m.moodLevelNameVi('stressed', 'mild') === 'Căng thẳng nhẹ' && m.moodLevelNameVi('stressed', 'moderate') === 'Căng thẳng'
  && m.moodLevelNameVi('stressed', 'severe') === 'Căng thẳng nặng' && m.moodLevelNameVi('stressed', 'extreme') === 'Căng thẳng cực độ', '');
check('moodSev: 0 null, 25/50 warn, 75/90 bad',
  m.moodSev(0) === null && m.moodSev(25) === 'warn' && m.moodSev(50) === 'warn'
  && m.moodSev(75) === 'bad' && m.moodSev(90) === 'bad', '');
check('moodCritical: chỉ >= 90 mới critical',
  !m.moodCritical(89) && m.moodCritical(90) && m.moodCritical(100), '');
check('clampMood: kẹp 0–100, NaN -> 0',
  m.clampMood(-5) === 0 && m.clampMood(150) === 100 && m.clampMood(50) === 50 && m.clampMood(NaN) === 0, '');

// --- 3. Tick theo phút game --------------------------------------------------
const tick = (o) => m.moodTickPerMin({ idle: false, indoors: false, raining: false, food: 100, water: 100, boredom: 0, close: 0, mid: 0, near: 0, hp: 100, night: false, listeningRadio: false, watchingTv: false, ...o });
check('tick chán: đứng yên trong nhà +0,5, ngoài trời +0,2, làm gì −0,5',
  approx(tick({ idle: true, indoors: true }).boredom, 0.5) && approx(tick({ idle: true }).boredom, 0.2)
  && approx(tick({}).boredom, -0.5), '');
check('tick chán: nghe radio −0,3 thêm, xem TV −0,8 thêm (đứng yên trong nhà + nghe + xem = −0,6)',
  approx(tick({ idle: true, indoors: true, listeningRadio: true }).boredom, 0.2)
  && approx(tick({ idle: true, indoors: true, watchingTv: true }).boredom, -0.3)
  && approx(tick({ idle: true, indoors: true, listeningRadio: true, watchingTv: true }).boredom, -0.6), '');
check('tick buồn: đứng yên trong nhà +0,15; mưa ngoài trời +0,15; đói +0,1; khát +0,1; chán 50 +0,2',
  approx(tick({ idle: true, indoors: true }).unhappy, 0.15) && approx(tick({ raining: true }).unhappy, 0.15)
  && approx(tick({ food: 20 }).unhappy, 0.1) && approx(tick({ water: 20 }).unhappy, 0.1)
  && approx(tick({ boredom: 50 }).unhappy, 0.2), '');
check('tick buồn: không nguồn tăng thì −0,2; mưa trong nhà không tăng',
  approx(tick({}).unhappy, -0.2) && approx(tick({ raining: true, indoors: true }).unhappy, -0.2), '');
check('tick buồn: nghe radio −0,1 thêm, xem TV −0,3 thêm',
  approx(tick({ listeningRadio: true }).unhappy, -0.3) && approx(tick({ watchingTv: true }).unhappy, -0.5), '');
check('tick stress: 1 con gần +1,5, 1 con xa +0,5, 4 con gần trần 6',
  approx(tick({ close: 1, near: 1 }).stress, 1.5) && approx(tick({ mid: 1, near: 1 }).stress, 0.5)
  && approx(tick({ close: 4, near: 4 }).stress, 6), '');
check('tick stress: an toàn −2, chỉ còn zombie xa −0,5, máu thấp +0,5, đêm +0,2',
  approx(tick({}).stress, -2) && approx(tick({ near: 1 }).stress, -0.5)
  && approx(tick({ close: 1, near: 1, hp: 20 }).stress, 2.0) && approx(tick({ close: 1, near: 1, night: true }).stress, 1.7), '');

// --- 4. Phạt gameplay ---------------------------------------------------------
check('unhappyXpMult: 0 -> 1, 50 -> 0,875, 100 -> 0,75',
  approx(m.unhappyXpMult(0), 1) && approx(m.unhappyXpMult(50), 0.875) && approx(m.unhappyXpMult(100), 0.75), '');
check('unhappyHealMult: 0 -> 1, 50 -> 0,75, 100 -> 0,5',
  approx(m.unhappyHealMult(0), 1) && approx(m.unhappyHealMult(50), 0.75) && approx(m.unhappyHealMult(100), 0.5), '');
check('stressAimMult: 0 -> 1, 50 -> 0,85, 100 -> 0,7',
  approx(m.stressAimMult(0), 1) && approx(m.stressAimMult(50), 0.85) && approx(m.stressAimMult(100), 0.7), '');

// --- 5. Thuốc / rượu / đọc / ngủ ----------------------------------------------
check('moodAfterAlcohol: stress 50/buồn 40 -> 45/35, chán giữ nguyên',
  JSON.stringify(m.moodAfterAlcohol({ unhappy: 40, boredom: 30, stress: 50 })) === JSON.stringify({ unhappy: 35, boredom: 30, stress: 45 }), '');
check('moodAfterCigarette: stress/buồn/chán 30/60/40 -> 25/58/38',
  JSON.stringify(m.moodAfterCigarette({ unhappy: 60, boredom: 40, stress: 30 })) === JSON.stringify({ unhappy: 58, boredom: 38, stress: 25 }), '');
check('moodAfterAntidepressant: buồn 80 -> 55, stress/chán giữ nguyên',
  JSON.stringify(m.moodAfterAntidepressant({ unhappy: 80, boredom: 30, stress: 50 })) === JSON.stringify({ unhappy: 55, boredom: 30, stress: 50 }), '');
check('moodAfterReading 60 phút: chán 50/buồn 40 -> 35/32,2',
  approx(m.moodAfterReading({ unhappy: 40, boredom: 50, stress: 0 }, 60).boredom, 35)
  && approx(m.moodAfterReading({ unhappy: 40, boredom: 50, stress: 0 }, 60).unhappy, 32.2), '');
check('moodAfterPress: chán 50/buồn 40 -> 35/30',
  JSON.stringify(m.moodAfterPress({ unhappy: 40, boredom: 50, stress: 0 })) === JSON.stringify({ unhappy: 30, boredom: 35, stress: 0 }), '');
check('moodAfterSleep: stress 80 -> 40, buồn 40 -> 30, chán giữ nguyên',
  JSON.stringify(m.moodAfterSleep({ unhappy: 40, boredom: 30, stress: 80 })) === JSON.stringify({ unhappy: 30, boredom: 30, stress: 40 }), '');

// --- 6. TV: chương trình theo giờ ----------------------------------------------
check('tvShowForHour: 8h bản tin sáng (survival), 14h nấu ăn (cooking), 20h thời sự (survival), 23h phim khuya (không XP)',
  m.tvShowForHour(8).name === 'Bản tin sáng' && m.tvShowForHour(8).skill === 'survival'
  && m.tvShowForHour(14).name === 'Dạy nấu ăn Hà Nội' && m.tvShowForHour(14).skill === 'cooking'
  && m.tvShowForHour(20).name === 'Thời sự tối' && m.tvShowForHour(20).skill === 'survival'
  && m.tvShowForHour(23).name === 'Phim khuya' && m.tvShowForHour(23).skill === null, '');
{
  m.clearInteracts();
  m.registerTvInteracts();
  const entries = m.interactEntries();
  check('[E] tv: đăng ký đúng 1 entry, id tv, priority 94, group shelter, radius 2,8',
    entries.length === 1 && entries[0].id === 'tv' && entries[0].priority === 94
    && entries[0].group === 'shelter' && entries[0].radius === 2.8, JSON.stringify(entries.map((e) => [e.id, e.priority])));
  const e = entries[0];
  const mkCtx = (tv, watching) => ({
    px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 8 * 60, nowMs: 0, fishing: null, shiftHeld: false,
    countItem: () => 0, tv: { nearestTv: () => tv, watchingTv: () => watching, startWatching: () => {}, stopWatching: () => {} },
  });
  check('[E] tv: find null khi không có TV, có TV thì dist đúng',
    e.find(mkCtx(null, null)) === null && e.find(mkCtx({ dist: 1.5, label: 'Tivi', powered: true, x: 1, z: 1 }, null))?.dist === 1.5, '');
  check('[E] tv: prompt hiện tên chương trình theo giờ (8h = Bản tin sáng)',
    (e.prompt({ id: 'tv:1:1', dist: 1.5, data: null }, mkCtx({ dist: 1.5, label: 'Tivi', powered: true, x: 1, z: 1 }, null)) ?? '').includes('Bản tin sáng'), '');
  check('[E] tv: mất điện thì prompt báo mất điện + canAct false',
    (e.prompt({ id: 'tv:1:1', dist: 1.5, data: null }, mkCtx({ dist: 1.5, label: 'Tivi', powered: false, x: 1, z: 1 }, null)) ?? '').includes('mất điện')
    && e.canAct({ id: 'tv:1:1', dist: 1.5, data: null }, mkCtx({ dist: 1.5, label: 'Tivi', powered: false, x: 1, z: 1 }, null)) === false, '');
  check('[E] tv: đang xem thì prompt "Đang xem" + canAct true (toggle dừng)',
    (e.prompt({ id: 'tv:1:1', dist: 1.5, data: null }, mkCtx({ dist: 1.5, label: 'Tivi', powered: true, x: 1, z: 1 }, { x: 1, z: 1, untilAbsMin: 999, showName: 'Bản tin sáng', skill: 'survival' })) ?? '').includes('Đang xem')
    && e.canAct({ id: 'tv:1:1', dist: 1.5, data: null }, mkCtx({ dist: 1.5, label: 'Tivi', powered: true, x: 1, z: 1 }, { x: 1, z: 1, untilAbsMin: 999, showName: 'Bản tin sáng', skill: 'survival' })) === true, '');
}

// --- 7. Save: sanitize + fragment round-trip ----------------------------------
check('freshMoodStatsSave3D: cả 3 stat 0',
  JSON.stringify(m.freshMoodStatsSave3D()) === JSON.stringify({ unhappy: 0, boredom: 0, stress: 0 }), '');
check('moodStatsSaveFromSave: thiếu -> 0; 150 -> 100; chữ -> 0',
  JSON.stringify(m.moodStatsSaveFromSave(undefined)) === JSON.stringify({ unhappy: 0, boredom: 0, stress: 0 })
  && JSON.stringify(m.moodStatsSaveFromSave({ unhappy: 150, boredom: 'x', stress: -5 })) === JSON.stringify({ unhappy: 100, boredom: 0, stress: 0 })
  && JSON.stringify(m.moodStatsSaveFromSave({ unhappy: 42, boredom: 33, stress: 21 })) === JSON.stringify({ unhappy: 42, boredom: 33, stress: 21 }), '');
{
  let st = m.freshMoodStatsSave3D();
  const ctx = { moodstats: { state: () => st, setState: (s) => { st = s; } } };
  const frag = m.createMoodStatsSaveFragment();
  check('fragment: id moodstats, keys [moodstats], phase main',
    frag.id === 'moodstats' && JSON.stringify(frag.keys) === JSON.stringify(['moodstats']) && frag.phase === 'main', '');
  st = { unhappy: 42, boredom: 33, stress: 21 };
  check('fragment save: ghi đúng state đang có',
    JSON.stringify(frag.save(ctx)) === JSON.stringify({ moodstats: { unhappy: 42, boredom: 33, stress: 21 } }), JSON.stringify(frag.save(ctx)));
  frag.restore({ moodstats: { unhappy: 150, boredom: 'x', stress: -5 } }, ctx);
  check('fragment restore: sanitize 150 -> 100, chữ -> 0, âm -> 0',
    st.unhappy === 100 && st.boredom === 0 && st.stress === 0, JSON.stringify(st));
  frag.restore({}, ctx);
  check('fragment restore: thiếu field -> về 0 (save cũ)',
    st.unhappy === 0 && st.boredom === 0 && st.stress === 0, JSON.stringify(st));
  m.registerMoodStatsSave();
  check('registerMoodStatsSave: registry có id moodstats + key moodstats',
    m.saveFragmentIds().includes('moodstats') && m.saveFragmentKeys().includes('moodstats'), '');
}

// --- 8. Moodle + wiring ---------------------------------------------------------
check('MOODLE_IDS: có unhappy/bored/stressed, đủ 30 id duy nhất',
  m.MOODLE_IDS.includes('unhappy') && m.MOODLE_IDS.includes('bored') && m.MOODLE_IDS.includes('stressed')
  && m.MOODLE_IDS.length === 30 && new Set(m.MOODLE_IDS).size === 30, String(m.MOODLE_IDS.length));
check('moodles3d: comment đếm 30 id', moodlesSrc.includes('(30)'), '');
check('main3d: moodle 3 stat qua moodSev + icon theo mức moodIconForLevel + critical ở cực độ',
  main3d.includes("pushMoodle(usev, 'unhappy', moodIconForLevel('unhappy', moodLevelOf(moodSave.unhappy)), 'Buồn bã',") && main3d.includes("pushMoodle(bsev, 'bored', moodIconForLevel('bored', moodLevelOf(moodSave.boredom)), 'Chán',")
  && main3d.includes("pushMoodle(ssev, 'stressed', moodIconForLevel('stressed', moodLevelOf(moodSave.stress)), 'Căng thẳng',") && main3d.includes('moodSev(moodSave.unhappy)')
  && main3d.includes('moodCritical(moodSave.unhappy)'), '');
check('main3d: tick moodstats theo phút game trong animate (chung đếm zombie với panic)',
  main3d.includes('moodTickPerMin({') && main3d.includes('}) * clockDt') && main3d.includes('listeningRadio: radio.listening, watchingTv: watchingTv !== null'), '');
check('main3d: stress ≥ 50 đẩy panic lên',
  main3d.includes('moodSave.stress >= MOODSTATS3D.stressPanicPushAt') && main3d.includes('MOODSTATS3D.stressPanicPushPerMin * clockDt'), '');
check('main3d: phạt XP trong addXp (unhappyXpMult), hồi máu trong advanceMedical (healMult), bắn × stressAimMult',
  main3d.includes('amt * unhappyXpMult(moodSave.unhappy)') && main3d.includes('healMult: unhappyHealMult(moodSave.unhappy)')
  && main3d.includes('panicAimMult(panicSave.panic, state.traits) * stressAimMult(moodSave.stress)'), '');
check('main3d: chống trầm cảm giảm Buồn bã thật (không còn ánh xạ sang panic)',
  main3d.includes("} else if (id === 'antidepressants') {") && main3d.includes('moodAfterAntidepressant(moodSave)')
  && !main3d.includes('panicAfterAntidepressant(panicSave.panic)') && main3d.includes('Buồn bã −25'), '');
check('main3d: bia giảm stress/buồn, thuốc lá giảm stress/buồn/chán, báo/tạp chí đọc giải trí',
  main3d.includes('moodAfterAlcohol(moodSave)') && main3d.includes("if (id === 'cigarettes') {")
  && main3d.includes('moodAfterCigarette(moodSave)') && main3d.includes("if (id === 'newspaper' || id === 'magazine') {")
  && main3d.includes('moodAfterPress(moodSave)'), '');
check('main3d: đọc sách kỹ năng + sách thường đều giảm chán/buồn (doReadBook + generic)',
  main3d.includes('moodAfterReading(moodSave, r.minutes)') && main3d.includes('moodAfterReading(moodSave, MOODSTATS3D.readGenericMinutes)'), '');
check('main3d: ngủ xả stress một nửa (moodAfterSleep sau panicAfterSleep)',
  main3d.includes('moodAfterSleep(moodSave)') && main3d.includes('panicAfterSleep(panicSave.panic)'), '');
check('main3d: catalog có báo + tạp chí (kind book), nhân vật mới mood 0',
  main3d.includes("newspaper: { id: 'newspaper'") && main3d.includes("magazine: { id: 'magazine'")
  && main3d.includes('moodSave = freshMoodStatsSave3D();'), '');
check('main3d: entry tv đăng ký + host trong buildInteractCtx + fragment moodstats đăng ký sau reload',
  main3d.includes('registerTvInteracts();') && main3d.includes('tv: tvHost,') && main3d.includes('registerMoodStatsSave();')
  && main3d.includes('moodstats: moodStatsSaveHost,'), '');
check('loot3d: tủ/kệ/bàn có báo + tạp chí',
  lootSrc.includes("push('newspaper', 1)") && lootSrc.includes("push('magazine', 1)"), '');
check('check_save3d: EXPECTED_IDS/KEYS có moodstats cuối',
  checkSave.includes("'panic', 'reload', 'moodstats'") || (checkSave.includes("'reload'") && checkSave.includes("'moodstats'")), '');
check('autotest: có test moodstats (NAMES + dispatch + method)',
  autoSrc.includes("'moodstats'") && autoSrc.includes('moodstats: () => this.autotestMoodstats()')
  && autoSrc.includes('async autotestMoodstats()'), '');
check('autotest: moodstats kiểm biên moodle, phạt tỉ lệ, chán khi đứng yên, đọc báo, chống trầm cảm, bị vây, xem TV',
  autoSrc.slice(autoSrc.indexOf('async autotestMoodstats')).includes("h.moodstats()[k] = 24")
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodstats')).includes('moodMults()')
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodstats')).includes('clockSpeed = 60')
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodstats')).includes("addItem('newspaper', 1)")
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodstats')).includes("addItem('antidepressants', 1)")
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodstats')).includes("debugTeleport('hoang-cau', -440, -428, 'TV')")
  && autoSrc.slice(autoSrc.indexOf('async autotestMoodstats')).includes('autotestSleep(30000)'), '');
// Pin membership (không pin thứ tự đuôi): thứ tự đầy đủ chỉ pin ở check_autotest3d.mjs
// (EXPECTED_AUTOTESTS); thêm test mới vào cuối AUTOTEST_NAMES không được làm pin này stale.
check('wiring: check_autotest3d liệt kê moodstats (moodstats là test thứ 94) + các test sau nó có mặt trong AUTOTEST_NAMES (membership, không pin thứ tự đuôi)',
  ['moodstats', 'skillsplit', 'interior', 'streetlife', 'calories', 'jamsignal', 'moodleplus', 'playerrig', 'lootqty', 'deadcode', 'hudoverlap', 'modalfilter', 'mobilereload', 'modalgrid', 'poimap', 'radioquest', 'moodlefix', 'charpanel', 'safezone', 'toastfix', 'warmhanoi', 'herostand', 'wildcull'].every((n) => autoSrc.includes(`'${n}',`)) && autoSrc.indexOf("'moodstats'") > autoSrc.indexOf("'streetprops'"), '');check('wiring: check_all đăng ký check_moodstats3d.mjs', checkAll.includes('check_moodstats3d.mjs'), 'not registered');check('README: có mục chỉ số cảm xúc', readme.includes('Buồn bã') && readme.includes('check_moodstats3d.mjs'), 'README not updated');

console.log(`\nmoodstats3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
