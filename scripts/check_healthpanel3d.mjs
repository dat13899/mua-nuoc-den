// Health panel kiểu Project Zomboid (UI đợt 1) check: sơ đồ cơ thể
// 6 bộ phận (đầu/thân/tay trái/tay phải/chân trái/chân phải) vẽ bằng
// div/CSS, màu theo mức thương (xanh/vàng/cam/đỏ/xám); 7 thanh trạng
// thái (Máu/Đói/Khát/Mệt/Thể lực/Thân nhiệt/Ướt) có số + màu theo
// mức; dòng Knox khi nhiễm; vết thương map đúng bộ phận (part lạ ->
// Thân + ghi rõ); nút chữa vẫn dùng đúng logic medical3d cũ.
// Runtime test qua esbuild bundle (pattern check_herbal3d.mjs) +
// static wiring asserts trên main3d.ts / index.html / autotest3d.ts.
// Fail-on-old: FAILS on master 8758f67 (no healthpanel3d.ts).
// Run: node scripts/check_healthpanel3d.mjs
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

const out = join(tmpdir(), 'check-healthpanel3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-healthpanel3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const hpSrc = readFileSync('src/renderer3d/healthpanel3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('healthpanel3d: no three import', !/from\s+['"]three['"]/.test(hpSrc), 'imports three');
check('healthpanel3d: no document usage', !/\bdocument\./.test(hpSrc), 'touches document');
check('healthpanel3d: no window usage', !/\bwindow\./.test(hpSrc), 'touches window');
check('healthpanel3d: no main3d import', !hpSrc.includes("from './main3d'"), 'imports main3d');
check('healthpanel3d: header ghi rõ đầu không có vết thương + part lạ về Thân',
  hpSrc.includes('KHÔNG có vết thương ở đầu') && hpSrc.includes('tính vào Thân'), '');
check('healthpanel3d: exports đủ hàm (parts/severity/bars/knox)',
  hpSrc.includes('export const HEALTH_BODY_PARTS') && hpSrc.includes('export function partSeverity')
  && hpSrc.includes('export function healthBarDefs') && hpSrc.includes('export function knoxLine')
  && hpSrc.includes('export function woundPartOf') && hpSrc.includes('export function woundPartUnknown'), 'missing export');

// --- 1. Sơ đồ cơ thể: đủ 6 bộ phận -----------------------------------------
check('parts: đúng 6 bộ phận theo thứ tự đầu/thân/tay trái/tay phải/chân trái/chân phải',
  JSON.stringify(m.HEALTH_PART_IDS) === JSON.stringify(['head', 'torso', 'armL', 'armR', 'legL', 'legR']), JSON.stringify(m.HEALTH_PART_IDS));
check('parts: đầu không map vết thương (woundPart null), 5 bộ phận còn lại map đúng',
  m.HEALTH_BODY_PARTS.find((p) => p.id === 'head').woundPart === null
  && m.HEALTH_BODY_PARTS.find((p) => p.id === 'torso').woundPart === 'torso'
  && m.HEALTH_BODY_PARTS.find((p) => p.id === 'armL').woundPart === 'armL'
  && m.HEALTH_BODY_PARTS.find((p) => p.id === 'armR').woundPart === 'armR'
  && m.HEALTH_BODY_PARTS.find((p) => p.id === 'legL').woundPart === 'legL'
  && m.HEALTH_BODY_PARTS.find((p) => p.id === 'legR').woundPart === 'legR', '');
check('parts: slot quần áo map đúng (đầu/torso/tay/chân)',
  m.HEALTH_BODY_PARTS.find((p) => p.id === 'head').clothingSlot === 'head'
  && m.HEALTH_BODY_PARTS.find((p) => p.id === 'torso').clothingSlot === 'torso'
  && m.HEALTH_BODY_PARTS.find((p) => p.id === 'armL').clothingSlot === 'hands'
  && m.HEALTH_BODY_PARTS.find((p) => p.id === 'legL').clothingSlot === 'feet', '');
check('parts: class CSS đủ 5 mức (ok/scratch/hurt/bleeding/bandaged)',
  m.PART_SEVERITY_CLASS.ok === 'hp-ok' && m.PART_SEVERITY_CLASS.scratch === 'hp-scratch'
  && m.PART_SEVERITY_CLASS.hurt === 'hp-hurt' && m.PART_SEVERITY_CLASS.bleeding === 'hp-bleeding'
  && m.PART_SEVERITY_CLASS.bandaged === 'hp-bandaged', JSON.stringify(m.PART_SEVERITY_CLASS));

// --- 2. Màu theo mức thương (dùng vết thương thật qua medical3d) ----------
const med = m.freshMedical3d();
const noKnox = () => 0.99;
const biteArmL = m.addWound3d(med, 'bite', 'armL', 0).wound;
const scrArmR = m.addWound3d(med, 'scratch', 'armR', 0, noKnox).wound;
const scrTorso = m.addWound3d(med, 'scratch', 'torso', 0, noKnox).wound;
const lacLegL = m.addWound3d(med, 'laceration', 'legL', 0, noKnox).wound;
const lacLegR = m.addWound3d(med, 'laceration', 'legR', 0, noKnox).wound;
check('severity: cắn chưa băng -> bleeding (đỏ, điểm 4)',
  m.woundSeverityScore(biteArmL) === 4 && m.partSeverity(med.wounds, 'armL') === 'bleeding', '');
check('severity: trầy chưa băng -> scratch (vàng, điểm 2)',
  m.woundSeverityScore(scrArmR) === 2 && m.partSeverity(med.wounds, 'armR') === 'scratch', '');
check('severity: trầy đã băng -> bandaged (xám, điểm 1)',
  m.bandageWound(med, scrTorso.id) && m.woundSeverityScore(scrTorso) === 1
  && m.partSeverity(med.wounds, 'torso') === 'bandaged', '');
check('severity: rách đã băng -> hurt (cam, điểm 3)',
  m.bandageWound(med, lacLegR.id) && m.woundSeverityScore(lacLegR) === 3
  && m.partSeverity(med.wounds, 'legR') === 'hurt', '');
check('severity: nhiễm trùng trên vết đã băng -> hurt (cam, điểm 3)',
  m.bandageWound(med, lacLegL.id) && ((lacLegL.infection = 60), true)
  && m.woundSeverityScore(lacLegL) === 3 && m.partSeverity(med.wounds, 'legL') === 'hurt', '');
check('severity: đầu luôn ok (game không roll vết thương ở đầu)',
  m.partSeverity(med.wounds, null) === 'ok', '');
check('severity: bộ phận không có vết thương -> ok',
  m.partSeverity([], 'torso') === 'ok', '');
check('severity: mức nặng nhất toàn thân = bleeding khi còn vết cắn chưa băng',
  m.worstSeverity(med.wounds) === 'bleeding', '');
check('severity: score 0/1/2/3/4 -> ok/bandaged/scratch/hurt/bleeding',
  m.severityFromScore(0) === 'ok' && m.severityFromScore(1) === 'bandaged'
  && m.severityFromScore(2) === 'scratch' && m.severityFromScore(3) === 'hurt'
  && m.severityFromScore(4) === 'bleeding', '');
check('mapping: vết thương part lạ (save cũ) -> Thân + flagged',
  m.woundPartOf({ part: 'neck' }) === 'torso' && m.woundPartUnknown({ part: 'neck' }) === true
  && m.woundPartOf({ part: 'armL' }) === 'armL' && m.woundPartUnknown({ part: 'armL' }) === false, '');
check('mapping: vết thương part lạ tính vào Thân trong partSeverity',
  m.partSeverity([{ part: 'neck', type: 'bite', bandaged: false, infection: 0 }], 'torso') === 'bleeding', '');

// --- 3. Thanh trạng thái: đủ 7 chỉ số + số + màu ---------------------------
const bars = m.healthBarDefs({
  hp: 55, maxHp: 100, food: 40, water: 30, fatigue: 65,
  stamina: 60, staminaMax: 100, tempC: 38.2, wetness: 45,
});
check('bars: đúng 7 thanh theo thứ tự Máu/Đói/Khát/Mệt/Thể lực/Thân nhiệt/Ướt',
  JSON.stringify(bars.map((b) => b.label)) === JSON.stringify(['Máu', 'Đói', 'Khát', 'Mệt', 'Thể lực', 'Thân nhiệt', 'Ướt']), JSON.stringify(bars.map((b) => b.label)));
check('bars: số đúng (Máu 55/100, Thể lực 60/100, Thân nhiệt 38.2°C, Mệt 65%, Ướt 45%)',
  bars[0].valueText === '55/100' && bars[4].valueText === '60/100'
  && bars[5].valueText === '38.2°C' && bars[3].valueText === '65%' && bars[6].valueText === '45%', JSON.stringify(bars.map((b) => b.valueText)));
check('bars: % đầy đúng (Máu 55, Đói 40, Khát 30, Thể lực 60)',
  bars[0].pct === 55 && bars[1].pct === 40 && bars[2].pct === 30 && bars[4].pct === 60, JSON.stringify(bars.map((b) => b.pct)));
check('bars: màu theo mức (Máu 55 xanh, Đói 40 vàng, Khát 30 vàng, Mệt 65 đỏ, Ướt 45 vàng, Thân nhiệt 38.2 vàng)',
  bars[0].color === '#2ecc71' && bars[1].color === '#f7d117' && bars[2].color === '#f7d117'
  && bars[3].color === '#e74c3c' && bars[6].color === '#f7d117' && bars[5].color === '#f7d117',
  JSON.stringify(bars.map((b) => b.color)));
check('bars: ngưỡng màu tốt (≥50 xanh, 25–50 vàng, <25 đỏ)',
  m.colorForGoodPct(100) === '#2ecc71' && m.colorForGoodPct(50) === '#2ecc71'
  && m.colorForGoodPct(49) === '#f7d117' && m.colorForGoodPct(25) === '#f7d117'
  && m.colorForGoodPct(24) === '#e74c3c' && m.colorForGoodPct(0) === '#e74c3c', '');
check('bars: ngưỡng màu xấu (mệt/ướt: <25 xanh, 25–50 vàng, ≥50 đỏ)',
  m.colorForBadPct(0) === '#2ecc71' && m.colorForBadPct(24) === '#2ecc71'
  && m.colorForBadPct(25) === '#f7d117' && m.colorForBadPct(49) === '#f7d117'
  && m.colorForBadPct(50) === '#e74c3c', '');
check('bars: ngưỡng thân nhiệt (37 xanh, 38.2 vàng, 40 đỏ, 36 vàng, 35 đỏ)',
  m.colorForTemp(37) === '#2ecc71' && m.colorForTemp(38.2) === '#f7d117'
  && m.colorForTemp(40) === '#e74c3c' && m.colorForTemp(36) === '#f7d117'
  && m.colorForTemp(35) === '#e74c3c', '');
check('bars: clamp % (hp > max -> 100, âm -> 0)',
  m.healthBarDefs({ hp: 150, maxHp: 100, food: -5, water: 0, fatigue: 0, stamina: 0, staminaMax: 100, tempC: 37, wetness: 0 })[0].pct === 100
  && m.healthBarDefs({ hp: 150, maxHp: 100, food: -5, water: 0, fatigue: 0, stamina: 0, staminaMax: 100, tempC: 37, wetness: 0 })[1].pct === 0, '');

// --- 4. Dòng Knox ------------------------------------------------------------
check('knox: chưa nhiễm -> null',
  m.knoxLine(m.freshMedical3d()) === null && m.knoxStageLabel(m.freshMedical3d()) === 'Không nhiễm', '');
check('knox: cắn -> nhiễm, stage Ủ bệnh, còn giờ > 0',
  med.knox !== null && m.knoxLine(med) !== null && m.knoxLine(med).stage === 'incubation'
  && m.knoxLine(med).hoursLeft > 0 && m.knoxStageLabel(med) === 'Ủ bệnh', JSON.stringify(m.knoxLine(med)));

// --- 5. Wiring: main3d render + CSS + phím/nút + autotest --------------------
check('wiring: main3d renderHealthModal dùng healthpanel (sơ đồ + thanh + Knox)',
  main3d.includes('healthBarDefs({') && main3d.includes('partSeverity(med3d.wounds')
  && main3d.includes('data-hp-part=') && main3d.includes('worstSeverity(med3d.wounds)')
  && main3d.includes('knoxLine(med3d)') && main3d.includes("from './healthpanel3d'"), '');
check('wiring: main3d renderHealthModal giữ nút chữa cũ (băng bó/thay băng/kháng sinh/huyết thanh)',
  main3d.includes('data-bandage-wound=') && main3d.includes('data-rebandage-wound=')
  && main3d.includes("id=\"hl-med\"") && main3d.includes("id=\"hl-serum\""), '');
check('wiring: main3d renderHealthModal ghi rõ part lạ -> Thân',
  main3d.includes('vị trí không rõ → tính vào Thân'), '');
check('wiring: index.html có block CSS marker UI đợt 1 + đủ class hp-*',
  indexHtml.includes('/* UI đợt 1 — health panel kiểu Zomboid */')
  && indexHtml.includes('.hp-diagram') && indexHtml.includes('.hp-part')
  && indexHtml.includes('.hp-bleeding') && indexHtml.includes('.hp-bandaged')
  && indexHtml.includes('.hp-knox') && indexHtml.includes('@media (max-width: 560px)'), '');
check('wiring: modal-health vẫn mở bằng [H] + nút btn-health như cũ',
  main3d.includes("document.getElementById('btn-health')") && main3d.includes("e.code === kb().health"), '');
check('wiring: autotest healthpanel đăng ký tên + dispatch + mở panel thật',
  autoSrc.includes("'healthpanel'") && autoSrc.includes('healthpanel: () => this.autotestHealthpanel()')
  && autoSrc.includes('async autotestHealthpanel()') && autoSrc.includes('openHealthModal()')
  && autoSrc.includes("modalHealth"), '');
check('wiring: check_all đăng ký check_healthpanel3d',
  checkAll.includes('check_healthpanel3d.mjs'), 'not registered');
check('pins: check_autotest3d pin 102 test',
  checkAutotest.includes('length === 102'), '');console.log(`\nhealthpanel3d: ${total - fail}/${total} checks passed, ${fail} failed`);if (fail > 0) process.exit(1);
