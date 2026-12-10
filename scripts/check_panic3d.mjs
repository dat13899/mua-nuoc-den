// Hoảng loạn kiểu Project Zomboid B41/B42 (đợt 15): state panic 0–100,
// tăng khi zombie gần / máu thấp / đêm / bị vây, xả dần khi an toàn,
// thuốc chẹn beta có tác dụng thật (−20 ngay + xả −6/phút trong 4 giờ),
// rượu −8, ngủ xả một nửa, moodle 4 mức, phạt cận chiến −40% / bắn
// −30% ở panic 100, Brave ×0,5 / Cowardly ×1,5 (tăng + phạt),
// Hemophobic +30 khi tự chữa thương / +15 khi bị thương mới, panic
// cao lúc đi ngủ thì hay ác mộng hơn. Lưu save fragment 'panic'
// (field optional, không bump v5).
// Run: node scripts/check_panic3d.mjs
import { buildSync } from 'esbuild';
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

const out = join(tmpdir(), 'check-panic3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-panic3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const panicSrc = readFileSync('src/renderer3d/panic3d.ts', 'utf8');
const moodSrc = readFileSync('src/renderer3d/moodles3d.ts', 'utf8');
const sleepSrc = readFileSync('src/renderer3d/sleep3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const combatSrc = readFileSync('src/renderer3d/combat3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const skillsSrc = readFileSync('src/skills.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('panic3d: no three import', !/from\s+['"]three['"]/.test(panicSrc), 'imports three');
check('panic3d: no document usage', !/\bdocument\./.test(panicSrc), 'touches document');
check('panic3d: no window usage', !/\bwindow\./.test(panicSrc), 'touches window');

// --- 1. Hằng số ------------------------------------------------------------
check('PANIC3D: ngưỡng 25/50/75/90',
  m.PANIC3D.mildAt === 25 && m.PANIC3D.moderateAt === 50 && m.PANIC3D.severeAt === 75 && m.PANIC3D.extremeAt === 90, JSON.stringify(m.PANIC3D));
check('PANIC3D: bán kính 8/20/25m',
  m.PANIC3D.closeRadiusM === 8 && m.PANIC3D.farRadiusM === 20 && m.PANIC3D.safeRadiusM === 25, '');
check('PANIC3D: tăng 2,0/0,8 trần 6, máu thấp +1, đêm +0,5, vây +1',
  m.PANIC3D.riseClosePerMin === 2.0 && m.PANIC3D.riseFarPerMin === 0.8 && m.PANIC3D.riseCapPerMin === 6
  && m.PANIC3D.lowHpAt === 25 && m.PANIC3D.riseLowHpPerMin === 1.0 && m.PANIC3D.riseNightPerMin === 0.5
  && m.PANIC3D.surroundedMin === 5 && m.PANIC3D.riseSurroundedPerMin === 1.0, '');
check('PANIC3D: xả −4 an toàn / −0,5 xa, beta −20 + −6/phút × 240 phút',
  m.PANIC3D.decaySafePerMin === 4.0 && m.PANIC3D.decayNearPerMin === 0.5
  && m.PANIC3D.betaImmediateDrop === 20 && m.PANIC3D.betaDrainPerMin === 6.0 && m.PANIC3D.betaDurationMin === 240, '');
check('PANIC3D: rượu −8, chống trầm cảm −10, ngủ giữ 1/2, Sợ máu +30/+15',
  m.PANIC3D.alcoholDrop === 8 && m.PANIC3D.antidepressantDrop === 10 && m.PANIC3D.sleepKeep === 0.5
  && m.PANIC3D.hemoSelfTreatSpike === 30 && m.PANIC3D.hemoWoundedSpike === 15, '');
check('PANIC3D: phạt tối đa cận chiến 0,4 / bắn 0,3; Brave ×0,5 / Cowardly ×1,5',
  m.PANIC3D.meleePenaltyMax === 0.4 && m.PANIC3D.aimPenaltyMax === 0.3
  && m.PANIC3D.braveRiseMult === 0.5 && m.PANIC3D.cowardlyRiseMult === 1.5
  && m.PANIC3D.bravePenaltyMult === 0.5 && m.PANIC3D.cowardlyPenaltyMult === 1.5, '');

// --- 2. Mức + moodle (biên) -------------------------------------------------
check('panicLevelOf: biên 24/25/49/50/74/75/89/90/100',
  m.panicLevelOf(0) === 'none' && m.panicLevelOf(24) === 'none' && m.panicLevelOf(25) === 'mild'
  && m.panicLevelOf(49) === 'mild' && m.panicLevelOf(50) === 'moderate' && m.panicLevelOf(74) === 'moderate'
  && m.panicLevelOf(75) === 'severe' && m.panicLevelOf(89) === 'severe' && m.panicLevelOf(90) === 'extreme'
  && m.panicLevelOf(100) === 'extreme', '');
check('panicLevelNameVi: 4 tên tiếng Việt',
  m.panicLevelNameVi('mild') === 'Hoảng sợ nhẹ' && m.panicLevelNameVi('moderate') === 'Hoảng sợ'
  && m.panicLevelNameVi('severe') === 'Hoảng loạn nặng' && m.panicLevelNameVi('extreme') === 'Hoảng loạn cực độ', '');
check('panicSev: 0 null, 25/50 warn, 75/90 bad',
  m.panicSev(0) === null && m.panicSev(25) === 'warn' && m.panicSev(50) === 'warn'
  && m.panicSev(75) === 'bad' && m.panicSev(90) === 'bad', '');
check('panicCritical: chỉ >= 90 mới critical',
  !m.panicCritical(89) && m.panicCritical(90) && m.panicCritical(100), '');
check('clampPanic: kẹp 0–100, NaN -> 0',
  m.clampPanic(-5) === 0 && m.clampPanic(150) === 100 && m.clampPanic(50) === 50 && m.clampPanic(NaN) === 0, '');

// --- 3. Tick theo phút game --------------------------------------------------
const tick = (o) => m.panicTickPerMin({ close: 0, mid: 0, near: 0, hp: 100, night: false, betaActive: false, brave: false, cowardly: false, ...o });
check('tick: 1 con gần +2,0/phút', approx(tick({ close: 1, near: 1 }), 2.0), String(tick({ close: 1, near: 1 })));
check('tick: 1 con xa +0,8/phút', approx(tick({ mid: 1, near: 1 }), 0.8), String(tick({ mid: 1, near: 1 })));
check('tick: 3 con gần trần 6/phút', approx(tick({ close: 3, near: 3 }), 6), String(tick({ close: 3, near: 3 })));
check('tick: 5 con gần trần 6 + vây 1 = 7/phút', approx(tick({ close: 5, near: 5 }), 7), String(tick({ close: 5, near: 5 })));
check('tick: an toàn tuyệt đối −4/phút', approx(tick({}), -4), String(tick({})));
check('tick: chỉ còn zombie xa (20–25m) −0,5/phút', approx(tick({ near: 1 }), -0.5), String(tick({ near: 1 })));
check('tick: máu thấp +1 (1 con gần + máu 20 = 3)', approx(tick({ close: 1, near: 1, hp: 20 }), 3), String(tick({ close: 1, near: 1, hp: 20 })));
check('tick: đêm +0,5 (1 con gần + đêm = 2,5)', approx(tick({ close: 1, near: 1, night: true }), 2.5), String(tick({ close: 1, near: 1, night: true })));
check('tick: beta xả −6 (1 con gần + beta = −4; an toàn + beta = −10)',
  approx(tick({ close: 1, near: 1, betaActive: true }), -4) && approx(tick({ betaActive: true }), -10), '');
check('tick: Brave ×0,5 (1 con gần = 1,0; 5 con gần = 3 + 1 vây = 4)',
  approx(tick({ close: 1, near: 1, brave: true }), 1.0) && approx(tick({ close: 5, near: 5, brave: true }), 4), '');
check('tick: Cowardly ×1,5 (1 con gần = 3,0; 5 con gần = 9 + 1 vây = 10)',
  approx(tick({ close: 1, near: 1, cowardly: true }), 3.0) && approx(tick({ close: 5, near: 5, cowardly: true }), 10), '');

// --- 4. Phạt sát thương -------------------------------------------------------
check('panicMeleeMult: 0 -> 1, 50 -> 0,8, 100 -> 0,6',
  approx(m.panicMeleeMult(0, []), 1) && approx(m.panicMeleeMult(50, []), 0.8) && approx(m.panicMeleeMult(100, []), 0.6), '');
check('panicAimMult: 0 -> 1, 50 -> 0,85, 100 -> 0,7',
  approx(m.panicAimMult(0, []), 1) && approx(m.panicAimMult(50, []), 0.85) && approx(m.panicAimMult(100, []), 0.7), '');
check('phạt theo trait: Brave 100 cận chiến 0,8 / bắn 0,85; Cowardly 100 cận chiến 0,4 / bắn 0,55',
  approx(m.panicMeleeMult(100, ['brave']), 0.8) && approx(m.panicAimMult(100, ['brave']), 0.85)
  && approx(m.panicMeleeMult(100, ['cowardly']), 0.4) && approx(m.panicAimMult(100, ['cowardly']), 0.55), '');
check('phạt theo trait: Cowardly 50 cận chiến 0,7',
  approx(m.panicMeleeMult(50, ['cowardly']), 0.7), String(m.panicMeleeMult(50, ['cowardly'])));

// --- 5. Thuốc / ngủ / Sợ máu --------------------------------------------------
check('panicAfterBeta: 80 -> 60, 10 -> 0', m.panicAfterBeta(80) === 60 && m.panicAfterBeta(10) === 0, '');
check('panicAfterAlcohol: 50 -> 42, 5 -> 0', m.panicAfterAlcohol(50) === 42 && m.panicAfterAlcohol(5) === 0, '');
check('panicAfterAntidepressant: 50 -> 40', m.panicAfterAntidepressant(50) === 40, '');
check('panicAfterSleep: 80 -> 40, 0 -> 0', m.panicAfterSleep(80) === 40 && m.panicAfterSleep(0) === 0, '');
check('panicAfterSelfTreatment: Sợ máu 50 -> 80, không thì 50; 90 Sợ máu -> 100',
  m.panicAfterSelfTreatment(50, true) === 80 && m.panicAfterSelfTreatment(50, false) === 50
  && m.panicAfterSelfTreatment(90, true) === 100, '');
check('panicAfterWounded: Sợ máu 50 -> 65, không thì 50',
  m.panicAfterWounded(50, true) === 65 && m.panicAfterWounded(50, false) === 50, '');

// --- 6. Save: sanitize + fragment round-trip ----------------------------------
check('freshPanicSave3D: panic 0, beta null',
  JSON.stringify(m.freshPanicSave3D()) === JSON.stringify({ panic: 0, betaUntilAbsMin: null }), '');
check('panicSaveFromSave: thiếu -> 0/null; 150 -> 100; beta chữ -> null',
  JSON.stringify(m.panicSaveFromSave(undefined)) === JSON.stringify({ panic: 0, betaUntilAbsMin: null })
  && JSON.stringify(m.panicSaveFromSave({ panic: 150, betaUntilAbsMin: 'x' })) === JSON.stringify({ panic: 100, betaUntilAbsMin: null })
  && JSON.stringify(m.panicSaveFromSave({ panic: 42, betaUntilAbsMin: 12345 })) === JSON.stringify({ panic: 42, betaUntilAbsMin: 12345 }), '');
{
  let st = m.freshPanicSave3D();
  const ctx = { panic: { state: () => st, setState: (s) => { st = s; } } };
  const frag = m.createPanicSaveFragment();
  check('fragment: id panic, keys [panic], phase main',
    frag.id === 'panic' && JSON.stringify(frag.keys) === JSON.stringify(['panic']) && frag.phase === 'main', '');
  st = { panic: 42, betaUntilAbsMin: 12345 };
  check('fragment save: ghi đúng state đang có',
    JSON.stringify(frag.save(ctx)) === JSON.stringify({ panic: { panic: 42, betaUntilAbsMin: 12345 } }), JSON.stringify(frag.save(ctx)));
  frag.restore({ panic: { panic: 150, betaUntilAbsMin: 'x' } }, ctx);
  check('fragment restore: sanitize 150 -> 100, beta chữ -> null',
    st.panic === 100 && st.betaUntilAbsMin === null, JSON.stringify(st));
  frag.restore({}, ctx);
  check('fragment restore: thiếu field -> về 0/null (save cũ)',
    st.panic === 0 && st.betaUntilAbsMin === null, JSON.stringify(st));
  m.registerPanicSave();
  check('registerPanicSave: registry có id panic + key panic',
    m.saveFragmentIds().includes('panic') && m.saveFragmentKeys().includes('panic'), '');
}

// --- 7. Ác mộng dùng panic thật (sleep3d) ---------------------------------------
check('NIGHTMARE3D: panic 0,3, trần 0,5',
  m.NIGHTMARE3D.panic === 0.3 && m.NIGHTMARE3D.cap === 0.5, JSON.stringify(m.NIGHTMARE3D));
const calm = { knox: false, bleeding: false, infectedWound: false, fatigue: 10, heardBangRecently: false };
check('nightmare: panic 100 một mình -> 0,30',
  approx(m.nightmareChance3D({ ...calm, panic: 100 }), 0.3), String(m.nightmareChance3D({ ...calm, panic: 100 })));
check('nightmare: panic 50 -> 0,15; không truyền panic -> 0 (caller cũ)',
  approx(m.nightmareChance3D({ ...calm, panic: 50 }), 0.15) && m.nightmareChance3D(calm) === 0, '');
check('nightmare: đủ mọi yếu tố + panic 100 -> trần 0,5',
  m.nightmareChance3D({ knox: true, bleeding: true, infectedWound: true, fatigue: 99, heardBangRecently: true, panic: 100 }) === m.NIGHTMARE3D.cap, '');
check('sleep3d: không còn khẳng định 3D không có panic',
  !sleepSrc.includes('3D KHÔNG có state panic'), '');

// --- 8. Moodle + wiring ---------------------------------------------------------
check('MOODLE_IDS: có panic, đủ 30 id duy nhất',
  m.MOODLE_IDS.includes('panic') && m.MOODLE_IDS.length === 30
  && new Set(m.MOODLE_IDS).size === 30, String(m.MOODLE_IDS.length));
check('moodles3d: comment đếm 30 id', moodSrc.includes('(30)'), '');
check('main3d: moodle panic qua panicSev + icon theo mức panicIconForLevel + critical ở cực độ',
  main3d.includes("pushMoodle(psev, 'panic', panicIconForLevel(lvl), 'Hoảng loạn',") && main3d.includes('panicSev(panicSave.panic)')
  && main3d.includes('panicCritical(panicSave.panic)'), '');
check('main3d: tick panic theo phút game trong animate (đóng băng time thì đứng yên)',
  main3d.includes('panicTickPerMin({') && main3d.includes('}) * clockDt') && main3d.includes('zombieIndex.queryRadius(player.x, player.z, PANIC3D.closeRadiusM)'), '');
check('main3d: phạt cận chiến qua getMeleeMult (panicMeleeMult)',
  main3d.includes('panicMeleeMult(panicSave.panic, state.traits)'), '');
check('combat3d: súng × getPanicAimMult ở cả 2 chỗ (zombie + thú)',
  combatSrc.includes('getPanicAimMult(): number') && (combatSrc.match(/h\.getPanicAimMult\(\)/g) || []).length === 2, '');
check('main3d: combat host có getPanicAimMult',
  main3d.includes('getPanicAimMult: () => panicAimMult(panicSave.panic, state.traits)'), '');
check('main3d: dùng chẹn beta (giảm −20 + mốc 240 phút), thuốc ngủ (+35 Mệt), chống trầm cảm (Buồn bã −25, không còn ánh xạ sang panic — xem moodstats3d)',
  main3d.includes("} else if (id === 'betablockers') {") && main3d.includes('panicAfterBeta(panicSave.panic)')
  && main3d.includes('PANIC3D.betaDurationMin') && main3d.includes("} else if (id === 'sleeping_pills') {")
  && main3d.includes('deep.fatigue = Math.min(100, deep.fatigue + 35)') && main3d.includes("} else if (id === 'antidepressants') {")
  && main3d.includes('moodAfterAntidepressant(moodSave)') && !main3d.includes('panicAfterAntidepressant(panicSave.panic)'), '');
check('main3d: bia bớt hoảng loạn −8',
  main3d.includes('panicAfterAlcohol(panicSave.panic)'), '');
check('main3d: Sợ máu +30 khi tự chữa (băng gạc + cồn + băng thảo dược + nút [H])',
  main3d.includes('hemoSelfTreatmentSpike()') && (main3d.match(/hemoSelfTreatmentSpike\(\)/g) || []).length >= 4, '');
check('main3d: Sợ máu +15 khi bị thương mới (đếm vết thương mỗi frame)',
  main3d.includes('panicAfterWounded(panicSave.panic, state.traits.includes(\'hemophobic\'))'), '');
check('main3d: ngủ truyền panic thật + xả một nửa khi dậy',
  main3d.includes('...nightmareCtxNow(),') && main3d.includes('panicAfterSleep(panicSave.panic)'), '');
check('main3d: trait Hemophobic (+5) + Brave/Cowardly ghi rõ hệ panic trong mô tả',
  main3d.includes("{ id: 'hemophobic', name: 'Sợ máu', cost: +5,") && main3d.includes('hoảng sợ chậm hơn một nửa') && main3d.includes('hoảng sợ nhanh gấp rưỡi'), '');
check('main3d: 3 thuốc tâm thần có trong catalog 3D (kind med)',
  main3d.includes("betablockers: { id: 'betablockers'") && main3d.includes("sleeping_pills: { id: 'sleeping_pills'")
  && main3d.includes("antidepressants: { id: 'antidepressants'"), '');
check('loot3d: tủ thuốc có chẹn beta / thuốc ngủ / chống trầm cảm',
  lootSrc.includes("push('betablockers', 1)") && lootSrc.includes("push('sleeping_pills', 1)") && lootSrc.includes("push('antidepressants', 1)"), '');
check('skills.ts: không còn khẳng định sai GĐ7 đã nối panic / blood.ts',
  !skillsSrc.includes('already wired in GĐ7') && !skillsSrc.includes('blood.ts (GĐ60)'), '');
check('main3d: fragment panic đăng ký sau onboard + host trong buildSaveCtx',
  main3d.includes('registerPanicSave();') && main3d.includes('panic: panicSaveHost,'), '');
check('check_save3d: EXPECTED_IDS/KEYS có panic cuối',
  checkSave.includes("'appearance', 'onboard', 'panic'") || (checkSave.includes("'onboard'") && checkSave.includes("'panic'")), '');
check('autotest: có test panic (NAMES + dispatch + method)',
  autoSrc.includes("'panic'") && autoSrc.includes('panic: () => this.autotestPanic()')
  && autoSrc.includes('async autotestPanic()'), '');
check('autotest: panic kiểm biên moodle, phạt tỉ lệ, tăng khi vây, xả khi an toàn, chẹn beta, ác mộng',
  autoSrc.slice(autoSrc.indexOf('async autotestPanic')).includes('h.panic().panic = 24')
  && autoSrc.slice(autoSrc.indexOf('async autotestPanic')).includes('h.panic().panic = 25')
  && autoSrc.slice(autoSrc.indexOf('async autotestPanic')).includes('panicMults()')
  && autoSrc.slice(autoSrc.indexOf('async autotestPanic')).includes('clockSpeed = 10')
  && autoSrc.slice(autoSrc.indexOf('async autotestPanic')).includes("addItem('betablockers', 1)")
  && autoSrc.slice(autoSrc.indexOf('async autotestPanic')).includes('nightmareChance()')
  && autoSrc.slice(autoSrc.indexOf('async autotestPanic')).includes('autotestSleep(15000)'), '');
check('wiring: check_autotest3d pin 100 test (panic là test thứ 90)',
  checkAutotest.includes('length === 100') && checkAutotest.includes("'panic'"), '');
check('wiring: check_all đăng ký check_panic3d.mjs', checkAll.includes('check_panic3d.mjs'), 'not registered');
check('README: có mục hoảng loạn', readme.includes('Hoảng loạn') && readme.includes('check_panic3d.mjs'), 'README not updated');

console.log(`\npanic3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
