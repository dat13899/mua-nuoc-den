// Chip thú đồng hành trên HUD kiểu Project Zomboid (UI đợt 9):
// mỗi thú đã thuần 1 chip nhỏ (icon + tên + số Đói/Khát thấp nhất),
// vàng khi đói < 30, đỏ nhấp nháy khi đói < 15 / bệnh / thương
// nặng; chó/mèo mỗi con 1 chip, gà gộp theo chuồng (1 chip/chuồng);
// bấm chip mở đúng modal thú. CHỈ đổi hiển thị: không đổi logic
// đói/bỏ đi/chết của thú, không thêm field save, không bump v5.
// Run: node scripts/check_petchips3d.mjs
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

const out = join(tmpdir(), 'check-petchips3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-petchips3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const petSrc = readFileSync('src/renderer3d/petchips3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('petchips3d: no three import', !/from\s+['"]three['"]/.test(petSrc), 'imports three');
check('petchips3d: no document usage', !/\bdocument\./.test(petSrc), 'touches document');
check('petchips3d: no window usage', !/\bwindow\./.test(petSrc), 'touches window');
check('petchips3d: no save usage (không field mới, không bump v5)',
  !petSrc.includes('saveGame') && !petSrc.includes('save3d') && !petSrc.includes('registerSave'), '');

// --- 1. Ngưỡng mức chip (biên) --------------------------------------------
check('PETCHIP_WARN_BELOW = 30, PETCHIP_CRIT_BELOW = 15, PETCHIP_HURT_RATIO = 0.25',
  m.PETCHIP_WARN_BELOW === 30 && m.PETCHIP_CRIT_BELOW === 15 && m.PETCHIP_HURT_RATIO === 0.25, '');
check('petChipLevel: 100/30 -> ok, 29 -> warn, 15 -> warn, 14/0 -> crit',
  m.petChipLevel(100) === 'ok' && m.petChipLevel(30) === 'ok'
  && m.petChipLevel(29) === 'warn' && m.petChipLevel(15) === 'warn'
  && m.petChipLevel(14) === 'crit' && m.petChipLevel(0) === 'crit', '');
check('petChipLevel: bệnh -> crit dù no 100', m.petChipLevel(100, true) === 'crit', '');
check('petChipLevel: thương nặng -> crit dù no 100', m.petChipLevel(100, false, true) === 'crit', '');
check('petChipLevel: bệnh + thương vẫn crit khi đói 0', m.petChipLevel(0, true, true) === 'crit', '');

// --- 2. buildPetChips: chó/mèo từng con ------------------------------------
const dog = (over = {}) => ({ kind: 'dog', id: 3, name: 'Mực', hunger: 80, thirst: 100, sick: false, hp: 40, hpMax: 40, coopId: null, tamed: true, alive: true, ...over });
const cat = (over = {}) => ({ kind: 'cat', id: 5, name: 'Miu', hunger: 55, thirst: 100, sick: false, hp: 20, hpMax: 20, coopId: null, tamed: true, alive: true, ...over });
const chicken = (over = {}) => ({ kind: 'chicken', id: 7, name: 'Gà mái', hunger: 70, thirst: 60, sick: false, hp: 10, hpMax: 10, coopId: null, tamed: true, alive: true, ...over });
{
  const defs = m.buildPetChips([dog(), cat()]);
  check('buildPetChips: chó + mèo -> 2 chip, đúng thứ tự chó trước mèo',
    defs.length === 2 && defs[0].key === 'dog:3' && defs[1].key === 'cat:5', JSON.stringify(defs.map((d) => d.key)));
  check('buildPetChips: chip chó icon 🐕, số = Đói, level ok, title có Đói + Máu',
    defs[0].icon === '🐕' && defs[0].value === 80 && defs[0].level === 'ok'
    && defs[0].title.includes('Đói 80') && defs[0].title.includes('Máu 40/40'), defs[0].title);
  check('buildPetChips: chip mèo icon 🐈, label = tên',
    defs[1].icon === '🐈' && defs[1].label === 'Miu' && defs[1].value === 55, '');
  check('buildPetChips: đói 29 -> warn, 14 -> crit, thương nặng (hp 10/40) -> crit',
    m.buildPetChips([dog({ hunger: 29 })])[0].level === 'warn'
    && m.buildPetChips([dog({ hunger: 14 })])[0].level === 'crit'
    && m.buildPetChips([dog({ hp: 10 })])[0].level === 'crit'
    && m.buildPetChips([dog({ hp: 11 })])[0].level === 'ok', '');
}
check('buildPetChips: thú hoang (tamed=false) không có chip',
  m.buildPetChips([dog({ tamed: false }), cat({ tamed: false })]).length === 0, '');
check('buildPetChips: thú đã chết (alive=false) không có chip',
  m.buildPetChips([dog({ alive: false })]).length === 0, '');
check('buildPetChips: không có thú nào -> []',
  m.buildPetChips([]).length === 0, '');

// --- 3. buildPetChips: gà lẻ + gộp theo chuồng ------------------------------
{
  const defs = m.buildPetChips([
    chicken({ id: 7, hunger: 70, thirst: 60 }),
    chicken({ id: 8, name: 'Gà trống', hunger: 40, thirst: 90, coopId: 2 }),
    chicken({ id: 9, name: 'Gà mái 2', hunger: 20, thirst: 50, coopId: 2 }),
    chicken({ id: 10, name: 'Gà mái 3', hunger: 90, thirst: 95, coopId: 2, sick: true }),
    chicken({ id: 11, name: 'Gà mái 4', hunger: 90, thirst: 95, coopId: 5 }),
  ]);
  check('buildPetChips: gà lẻ 1 chip + chuồng 2 (3 gà) 1 chip + chuồng 5 (1 gà) 1 chip = 3 chip',
    defs.length === 3 && defs[0].key === 'chicken:7' && defs[1].key === 'coop:2' && defs[2].key === 'coop:5',
    JSON.stringify(defs.map((d) => d.key)));
  check('buildPetChips: gà lẻ số = min(Đói, Khát) = 60',
    defs[0].value === 60 && defs[0].level === 'ok', `${defs[0].value}/${defs[0].level}`);
  check('buildPetChips: chip chuồng 2 số = min tệ nhất (20), nhãn "Chuồng 2 · ×3"',
    defs[1].value === 20 && defs[1].label === 'Chuồng 2 · ×3', `${defs[1].value} / ${defs[1].label}`);
  check('buildPetChips: chuồng 2 có gà bệnh -> crit, tooltip đếm 1 gà bệnh',
    defs[1].level === 'crit' && defs[1].title.includes('1 gà bệnh'), `${defs[1].level} / ${defs[1].title}`);
  check('buildPetChips: chuồng 5 no đủ -> ok',
    defs[2].level === 'ok' && defs[2].value === 90, `${defs[2].level}/${defs[2].value}`);
}
check('buildPetChips: gà hoang trong chuồng không tính vào chip chuồng',
  m.buildPetChips([chicken({ id: 8, coopId: 2, tamed: false })]).length === 0, '');
check('buildPetChips: gà chết trong chuồng không tính vào chip chuồng',
  m.buildPetChips([chicken({ id: 8, coopId: 2, alive: false })]).length === 0, '');

// --- 4. petChipHtml -----------------------------------------------------------
{
  const html = m.petChipHtml({ key: 'dog:3', kind: 'dog', refId: 3, icon: '🐕', label: 'Mực', value: 80, level: 'warn', title: 'Mực — Đói 80/100' });
  check('petChipHtml: button.pet-chip.pet-warn + data-pet/data-ref + icon + tên + số',
    html.includes('class="pet-chip pet-warn"') && html.includes('data-pet="dog"') && html.includes('data-ref="3"')
    && html.includes('🐕') && html.includes('Mực') && html.includes('<b>80</b>'), html);
  check('petChipHtml: crit -> class pet-crit',
    m.petChipHtml({ key: 'dog:3', kind: 'dog', refId: 3, icon: '🐕', label: 'Mực', value: 10, level: 'crit', title: 'x' }).includes('pet-crit'), '');
  check('petChipHtml: tên có ký tự đặc biệt được escape (không vỡ HTML)',
    !m.petChipHtml({ key: 'dog:3', kind: 'dog', refId: 3, icon: '🐕', label: 'Mực <b>', value: 80, level: 'ok', title: 'x' }).includes('Mực <b>'), '');
}

// --- 5. Wiring main3d ----------------------------------------------------------
check('main3d: import petchips3d (buildPetChips + petChipHtml)',
  main3d.includes("from './petchips3d'") && main3d.includes('buildPetChips') && main3d.includes('petChipHtml'), '');
check('main3d: renderPetChips có sig-cache (lastPetChipsSig)',
  main3d.includes('lastPetChipsSig') && main3d.includes('function renderPetChips()'), '');
check('main3d: syncHud gọi renderPetChips sau moodles',
  main3d.indexOf('renderPetChips()') > main3d.indexOf('syncMoodleTip()'), '');
check('main3d: renderPetChips đọc đủ 3 đàn (dogs/cats/chickens) + chỉ thú đã thuần',
  main3d.includes('for (const d of dogs)') && main3d.includes('for (const c of cats)') && main3d.includes('for (const c of chickens)'), '');
check('main3d: click chip mở đúng modal (dog/cat/chicken/coop)',
  main3d.includes("petChipsEl.addEventListener('click'") && main3d.includes('openDogModal(d)')
  && main3d.includes('openCatModal(c)') && main3d.includes('openChickenModal(c)') && main3d.includes('openCoopModal(k)'), '');
check('main3d: host expose petChipsEl cho autotest',
  main3d.includes('petChipsEl,'), '');
check('autotest3d: host type có petChipsEl',
  autoSrc.includes('petChipsEl: HTMLElement'), '');

// --- 6. HTML + CSS (index.html và 3d.html giống hệt) ---------------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có div #pet-chips trước #moodles`,
    html.includes('<div id="pet-chips"') && html.indexOf('id="pet-chips"') < html.indexOf('id="moodles"'), 'missing');
  check(`${label}: có marker block CSS petchips`,
    html.includes('/* UI đợt 9 — chip thú đồng hành'), 'no marker');
  check(`${label}: CSS .pet-chip + 3 mức màu + keyframes nhấp nháy crit`,
    html.includes('.pet-chip') && html.includes('.pet-chip.pet-warn') && html.includes('.pet-chip.pet-crit')
    && html.includes('@keyframes pet-chip-blink'), 'missing');
  check(`${label}: mobile portrait chips lên đầu panel cùng moodles (order:-1)`,
    html.includes('#pet-chips { order: -1; }'), 'missing');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 7. Autotest + wiring -------------------------------------------------------
check('autotest: có test petchips (NAMES + dispatch + method)',
  autoSrc.includes("'petchips'") && autoSrc.includes('petchips: () => this.autotestPetchips()')
  && autoSrc.includes('async autotestPetchips()'), '');
check('autotest: petchips kiểm ẩn khi chưa thuần + thuần chó + ngưỡng 29/14/100 + bấm chip mở modal',
  autoSrc.slice(autoSrc.indexOf('async autotestPetchips')).includes("style.display !== 'none'")
  && autoSrc.slice(autoSrc.indexOf('async autotestPetchips')).includes('pet-ok')
  && autoSrc.slice(autoSrc.indexOf('async autotestPetchips')).includes('pet-warn')
  && autoSrc.slice(autoSrc.indexOf('async autotestPetchips')).includes('pet-crit')
  && autoSrc.slice(autoSrc.indexOf('async autotestPetchips')).includes("modalDog.style.display !== 'flex'")
  && autoSrc.slice(autoSrc.indexOf('async autotestPetchips')).includes('.click()'), '');
check('wiring: check_autotest3d pin 101 test (petchips là test thứ 66)',
  checkAutotest.includes('length === 101') && checkAutotest.includes("'petchips'"), '');
check('wiring: check_all đăng ký check_petchips3d.mjs', checkAll.includes('check_petchips3d.mjs'), 'not registered');
check('README: có mục chip thú đồng hành', readme.includes('Chip thú đồng hành') && readme.includes('check_petchips3d.mjs'), 'README not updated');

console.log(`\npetchips3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
