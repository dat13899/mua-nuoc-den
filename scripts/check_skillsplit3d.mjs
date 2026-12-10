// Tách kỹ năng theo vanilla B41 (đợt 16): 9 kỹ năng gộp → 17 kỹ năng
// (thêm Mộc, Nấu ăn, Nông nghiệp, Câu cá, Sơ cứu, Lén lút, Chạy
// nhanh, Bước nhẹ); công thức/cơ chế chuyển sang skill mới cho đúng
// (đồ gỗ → Mộc, ướp muối → Nấu ăn, băng bó/khử trùng → Sơ cứu, nấu
// ăn [K] → Nấu ăn, câu cá → Câu cá, trồng trọt → Nông nghiệp); XP
// sống thật Lén lút/Chạy nhanh/Bước nhẹ qua di chuyển (movexp3d.ts:
// lén gần zombie ngoài tầm nhìn → Lén lút, chạy sprint → Chạy nhanh,
// đi/lén êm ngoài bán kính ồn → Bước nhẹ; chunk 10 giây); nghề cho
// cấp kỹ năng khởi đầu theo vanilla (Thợ mộc Mộc 3, Đầu bếp Nấu ăn
// 3, Nông dân Nông nghiệp 3, Bác sĩ Sơ cứu 3...); sách 17 kỹ năng ×
// 5 cấp = 85 quyển; panel [K] hiện đủ 17 kỹ năng; save cũ thiếu key
// mới thì mặc định Lv.1 (merge sẵn có, không bump v5). KHÔNG làm
// tách vũ khí theo loại của B42 — ngoài phạm vi việc này.
// Runtime test qua esbuild bundle (pattern check_exercise3d.mjs)
// + static wiring asserts trên main3d.ts / autotest3d.ts.
// Fail-on-old: FAILS on master cd2a49aa (9 kỹ năng, không có
// movexp3d.ts / OCC_START_SKILLS / carpentry).
// Run: node scripts/check_skillsplit3d.mjs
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

const out = join(tmpdir(), 'check-skillsplit3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-skillsplit3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// ---- 1) 17 kỹ năng: tên + Lv.1 0 XP + cap 10 + xpToReachLevel ----
const deep0 = m.createDeepSurvival();
const skillKeys = Object.keys(deep0.skills);
check('17 kỹ năng trong createDeepSurvival', skillKeys.length === 17, String(skillKeys.length));
const EXPECT_NAMES = {
  melee: 'Cận chiến', aiming: 'Bắn súng', crafting: 'Chế tạo', medical: 'Y tế',
  survival: 'Sinh tồn', mechanics: 'Cơ khí', strength: 'Sức mạnh', fitness: 'Thể lực',
  reloading: 'Nạp đạn', carpentry: 'Mộc', cooking: 'Nấu ăn', farming: 'Nông nghiệp',
  fishing: 'Câu cá', firstAid: 'Sơ cứu', sneaking: 'Lén lút', sprinting: 'Chạy nhanh',
  lightfooted: 'Bước nhẹ',
};
check('tên 17 kỹ năng đúng (8 mới: Mộc/Nấu ăn/Nông nghiệp/Câu cá/Sơ cứu/Lén lút/Chạy nhanh/Bước nhẹ)',
  Object.entries(EXPECT_NAMES).every(([k, n]) => deep0.skills[k]?.name === n),
  JSON.stringify(Object.fromEntries(Object.entries(deep0.skills).map(([k, s]) => [k, s.name]))));
check('mọi kỹ năng mới đều Lv.1 0 XP',
  ['carpentry', 'cooking', 'farming', 'fishing', 'firstAid', 'sneaking', 'sprinting', 'lightfooted']
    .every((k) => deep0.skills[k].level === 1 && deep0.skills[k].xp === 0), '');
check('xpToReachLevel: Lv.2 = 140, Lv.3 = 340, Lv.10 = 3420',
  m.xpToReachLevel(1) === 0 && m.xpToReachLevel(2) === 140 && m.xpToReachLevel(3) === 340 && m.xpToReachLevel(10) === 3420,
  `${m.xpToReachLevel(2)}/${m.xpToReachLevel(3)}/${m.xpToReachLevel(10)}`);
{
  const d = m.createDeepSurvival();
  m.grantSkillXp(d, 'carpentry', 99999);
  check('cap Lv.10: grant 99999 XP Mộc vẫn dừng Lv.10', d.skills.carpentry.level === 10, `Lv.${d.skills.carpentry.level}`);
}
check('SKILLBOOK_SKILL_NAMES đủ 17 key, khớp tên deep.skills',
  Object.keys(m.SKILLBOOK_SKILL_NAMES).length === 17
  && Object.entries(m.SKILLBOOK_SKILL_NAMES).every(([k, n]) => deep0.skills[k]?.name === n), '');
check('SKILL_ORDER đủ 17 key (9 cũ giữ thứ tự + 8 mới cuối)',
  m.SKILL_ORDER.length === 17 && m.SKILL_ORDER.slice(0, 9).join(',') === 'melee,aiming,crafting,medical,survival,mechanics,strength,fitness,reloading',
  m.SKILL_ORDER.join(','));
check('SKILLBOOKS đủ 85 quyển (17 kỹ năng × 5 cấp)',
  m.SKILLBOOKS.length === 85, String(m.SKILLBOOKS.length));
check('đủ id book_<skill>_[1-5] cho 8 kỹ năng mới',
  ['carpentry', 'cooking', 'farming', 'fishing', 'firstAid', 'sneaking', 'sprinting', 'lightfooted']
    .every((k) => [1, 2, 3, 4, 5].every((t) => m.SKILLBOOKS.some((b) => b.id === `book_${k}_${t}`))), '');

// ---- 2) tickMoveXp thuần (movexp3d.ts) ----
const runTicks = (input, seconds) => {
  const st = m.freshMoveXp();
  const grants = [];
  for (let t = 0; t < seconds; t += 0.05) grants.push(...m.tickMoveXp(st, 0.05, input));
  return grants;
};
const sum = (grants, key) => grants.filter((g) => g.key === key).reduce((a, g) => a + g.amt, 0);
{
  const g = runTicks({ moving: true, sneaking: true, sprinting: false, nearestZombieDistM: 18, night: false }, 10);
  check('lén 10s gần zombie 18m (ngày) → +5 Lén lút +3 Bước nhẹ',
    sum(g, 'sneaking') === 5 && sum(g, 'lightfooted') === 3 && sum(g, 'sprinting') === 0, JSON.stringify(g));
}
{
  const g = runTicks({ moving: true, sneaking: false, sprinting: true, nearestZombieDistM: Infinity, night: false }, 10);
  check('chạy sprint 10s (không zombie) → +5 Chạy nhanh, không Bước nhẹ',
    sum(g, 'sprinting') === 5 && sum(g, 'sneaking') === 0 && sum(g, 'lightfooted') === 0, JSON.stringify(g));
}
{
  const g = runTicks({ moving: true, sneaking: false, sprinting: false, nearestZombieDistM: 18, night: false }, 10);
  check('đi thường 10s gần zombie 18m → +3 Bước nhẹ, không Lén lút',
    sum(g, 'lightfooted') === 3 && sum(g, 'sneaking') === 0, JSON.stringify(g));
}
{
  const g = runTicks({ moving: false, sneaking: true, sprinting: false, nearestZombieDistM: 18, night: false }, 10);
  check('đứng yên 10s (dù lén, có zombie) → không XP nào', g.length === 0, JSON.stringify(g));
}
{
  const g = runTicks({ moving: true, sneaking: true, sprinting: false, nearestZombieDistM: Infinity, night: false }, 10);
  check('lén 10s mà không có zombie gần → không XP nào', g.length === 0, JSON.stringify(g));
}
{
  const g = runTicks({ moving: true, sneaking: true, sprinting: false, nearestZombieDistM: 10, night: false }, 10);
  check('lén 10s mà zombie trong tầm nhìn ngày (10m < 15,4m) → không Lén lút, vẫn +3 Bước nhẹ',
    sum(g, 'sneaking') === 0 && sum(g, 'lightfooted') === 3, JSON.stringify(g));
}
{
  const g = runTicks({ moving: true, sneaking: false, sprinting: true, nearestZombieDistM: 18, night: false }, 10);
  check('chạy sprint 10s gần zombie → chỉ +5 Chạy nhanh (không Bước nhẹ khi chạy)',
    sum(g, 'sprinting') === 5 && sum(g, 'lightfooted') === 0, JSON.stringify(g));
}
{
  const st = m.freshMoveXp();
  const g1 = m.tickMoveXp(st, 0.05, { moving: true, sneaking: true, sprinting: false, nearestZombieDistM: 18, night: false });
  const g2 = m.tickMoveXp(st, 5, { moving: true, sneaking: true, sprinting: false, nearestZombieDistM: 18, night: false });
  check('dt cap 0,05/frame: tick 5s một lần chỉ tích 0,05s (chưa đủ chunk)',
    g1.length === 0 && g2.length === 0, JSON.stringify([g1, g2]));
}
{
  const st = m.freshMoveXp();
  let g = [];
  for (let i = 0; i < 200; i++) g.push(...m.tickMoveXp(st, 0.05, { moving: true, sneaking: true, sprinting: false, nearestZombieDistM: 18, night: false }));
  check('tích lũy nửa chunk: 5s chưa cho XP, 5s nữa đủ 10s → +5/+3',
    sum(g, 'sneaking') === 5 && sum(g, 'lightfooted') === 3, JSON.stringify(g));
}
check('MOVEXP3D pin: gần 20m, chunk 10s, +5/+5/+3',
  m.MOVEXP3D.nearRadiusM === 20 && m.MOVEXP3D.intervalSec === 10
  && m.MOVEXP3D.sneakingXp === 5 && m.MOVEXP3D.sprintingXp === 5 && m.MOVEXP3D.lightfootedXp === 3,
  JSON.stringify(m.MOVEXP3D));

// ---- 3) Wiring main3d.ts ----
check('wiring: main3d import movexp3d + gọi tickMoveXp trong animate + reset khi tạo nhân vật mới',
  main3d.includes("from './movexp3d'") && main3d.includes('tickMoveXp(moveXpState, dt, {')
  && main3d.includes('moveXpState = freshMoveXp();'), '');
check('wiring: host expose moveXpAcc (test hook cho autotest skillsplit, đọc acc không cần chờ đủ chunk)',
  main3d.includes('moveXpAcc: () => ({ sneaking: moveXpState.sneak, sprinting: moveXpState.sprint, lightfooted: moveXpState.light })')
  && autotestSrc.includes('moveXpAcc: () => { sneaking: number; sprinting: number; lightfooted: number };')
  && autotestSrc.includes('this.h.moveXpAcc()'), '');
check('wiring: ITEMS đủ 40 sách mới (8 kỹ năng × 5 cấp)',
  (main3d.match(/book_(carpentry|cooking|farming|fishing|firstAid|sneaking|sprinting|lightfooted)_[1-5]: \{/g) ?? []).length === 40, '');
check('wiring: OCC_START_SKILLS đủ 9 nghề (Thợ mộc Mộc 3, Đầu bếp Nấu ăn 3, Nông dân Nông nghiệp 3, Bác sĩ Sơ cứu 3)',
  main3d.includes('carpenter: { carpentry: 3 }') && main3d.includes('chef: { cooking: 3 }')
  && main3d.includes('farmer: { farming: 3 }') && main3d.includes('doctor: { firstAid: 3 }')
  && main3d.includes('mechanic: { mechanics: 3 }') && main3d.includes('electrician: { mechanics: 2 }')
  && main3d.includes('firefighter: { melee: 1, strength: 1 }') && main3d.includes('police: { aiming: 1, reloading: 1 }')
  && main3d.includes('nurse: { firstAid: 1, lightfooted: 1 }'), '');
check('wiring: grant nghề bằng xpToReachLevel(lv) trong startNewCharacterRun',
  main3d.includes('grantSkillXp(deep, k as SkillKey, xpToReachLevel(lv))'), '');
check('wiring: nghề Thợ mộc mới trong OCCUPATIONS (kit 2 ván + 2 đinh)',
  main3d.includes("id: 'carpenter', name: 'Thợ mộc'") && main3d.includes("start: [{ id: 'plank', qty: 2 }, { id: 'nails', qty: 2 }]"), '');
const recipeXp = (id, skill) => new RegExp(`\\{ id: '${id}'[^\\n]*?xpSkill: '${skill}' \\}`).test(main3d);
check('wiring: công thức [C] đồ gỗ → xpSkill carpentry (tường/bảng đinh/thùng mưa/giá phơi/chuồng gà/hố gai/rào điện)',
  ['wall', 'nailboard', 'rain_barrel', 'drying_rack', 'chicken_coop', 'spike_pit', 'electric_fence'].every((id) => recipeXp(id, 'carpentry')), '');
check('wiring: công thức [C] băng gạc/băng keo/băng vải → xpSkill firstAid; ướp muối → cooking',
  ['bandage', 'tape_bandage', 'thread_bandage'].every((id) => recipeXp(id, 'firstAid'))
  && ['salted_meat', 'salted_fish'].every((id) => recipeXp(id, 'cooking')), '');
check('wiring: cổng cấp Mộc cho thùng mưa/giá phơi/chuồng gà/hố gai/rào điện (deep.skills.carpentry.level)',
  main3d.includes('canCraftRainBarrel(countItem(\'plank\'), countItem(\'nails\'), countItem(\'cloth\'), deep.skills.carpentry.level)')
  && main3d.includes('canCraftDryingRack(countItem(\'plank\'), countItem(\'rope\'), deep.skills.carpentry.level)')
  && main3d.includes('canCraftChickenCoop(countItem(\'plank\'), countItem(\'nails\'), deep.skills.carpentry.level)')
  && main3d.includes('canCraftSpikePit(countItem(\'plank\'), countItem(\'nails\'), deep.skills.carpentry.level)')
  && main3d.includes('canCraftElectricFence(countItem(\'rope\'), countItem(\'scrap\'), countItem(\'car_battery\'), deep.skills.carpentry.level'), '');
check('wiring: exec chế tạo — băng gạc firstAid 25, tường/bảng đinh carpentryXp 35, ướp muối cooking, đóng ván carpentry',
  main3d.includes("addItem('bandage', 2); addXp('firstAid', 25);")
  && main3d.includes('carpentryXp(35);') && main3d.includes("addXp('cooking', PRESERVE3D.saltXp);")
  && main3d.includes("addXp('carpentry', BARRICADE3D.xpPerPlank);"), '');
check('wiring: dùng băng gạc/bông cồn/băng thảo dược → firstAid; nấu ăn [K] → cooking',
  main3d.includes("addXp('firstAid', HERBAL3D.bandageUseXp);")
  && main3d.includes("addXp('cooking', r.xp);"), '');
check('wiring: host câu cá → fishing (effFishingLevel), host nông trại → farming (effFarmingLevel)',
  main3d.includes('survivalLevel: () => effFishingLevel(),') && main3d.includes("addSurvivalXp: (n) => addXp('fishing', n),")
  && main3d.includes('survivalLevel: () => effFarmingLevel(),') && main3d.includes("addSurvivalXp: (n) => addXp('farming', n),")
  && main3d.includes('function effFishingLevel(): number {') && main3d.includes('function effFarmingLevel(): number {'), '');
check('wiring: health panel băng bó/thay băng/khử trùng → firstAid',
  main3d.includes("addXp('firstAid', 25); showToast(`🩹 Đã băng") && main3d.includes("addXp('firstAid', 25); showToast('🩹 Đã thay băng bẩn")
  && main3d.includes("addXp('firstAid', 15); showToast(`🧴 Đã khử trùng"), '');
check('wiring: SKILL_DESCS đủ 8 kỹ năng mới (Mộc/Lén lút/Bước nhẹ...)',
  main3d.includes("carpentry: 'Đóng ván chắn cửa") && main3d.includes("sneaking: 'Lén lút khó bị")
  && main3d.includes("lightfooted: 'Bước chân êm hơn") && main3d.includes("firstAid: 'Băng bó hồi nhiều máu hơn"), '');
check('wiring: sách thường skill_book cho XP ngẫu nhiên đủ 17 kỹ năng',
  main3d.includes("'melee', 'aiming', 'crafting', 'medical', 'survival', 'mechanics', 'strength', 'fitness', 'reloading', 'carpentry', 'cooking', 'farming', 'fishing', 'firstAid', 'sneaking', 'sprinting', 'lightfooted'"), '');
check('wiring: save cũ thiếu key mới merge về Lv.1 (spread createDeepSurvival().skills)',
  main3d.includes('deep.skills = { ...createDeepSurvival().skills, ...(deep.skills as object) };'), '');

// ---- 4) Autotest + README + đăng ký ----
check('wiring: autotest skillsplit tồn tại + đăng ký AUTOTEST_NAMES + dispatch',
  autotestSrc.includes("'skillsplit',") && autotestSrc.includes('skillsplit: () => this.autotestSkillsplit(),')
  && autotestSrc.includes('async autotestSkillsplit(): Promise<AutotestOutcome>'), '');
check('wiring: check_autotest3d có skillsplit + 102 test',
  checkAutotest.includes("'skillsplit'") && checkAutotest.includes('102'), '');
check('wiring: check_all đăng ký check_skillsplit3d', checkAll.includes('check_skillsplit3d.mjs'), '');
check('wiring: README đếm 204 món / 85 sách / 10 nghề / 17 kỹ năng',
  readme.includes('204 món') && readme.includes('85 sách kỹ năng') && readme.includes('10 nghề') && readme.includes('17 kỹ năng'), '');

console.log(`\nskillsplit3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
