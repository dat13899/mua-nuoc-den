// Loot theo POI gần nhất (đợt 20 poiloot): tủ trong vòng 40m quanh
// 1 POI thì roll thêm đồ theo kind POI (bệnh viện → thuốc/băng,
// hiệu thuốc → thuốc, quán ăn → đồ ăn...) + nhánh buildingCat
// 'hospital' (tòa nhà hospital tự là bệnh viện). Trước đây roll tủ
// chỉ nhận lootKind + buildingCat (chỉ school/industrial/
// commercial có tác dụng; 129 nhà hospital roll y hệt nhà dân);
// grep `nearestPoi` = 0 hit, các kind pharmacy/restaurant/
// supermarket/cafe/atm = 0 hit gameplay. Đợt 19 mới chỉ hiện dấu
// POI lên bản đồ [M], chưa nối loot.
// Fail-on-old: FAILS on master a9cac2db (no poiloot3d / poiKind).
// Run: node scripts/check_poiloot3d.mjs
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

const out = join(tmpdir(), 'check-poiloot3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-poiloot3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const poilootSrc = readFileSync('src/renderer3d/poiloot3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};
// LCG có seed (như các check khác) cho Monte Carlo ổn định.
const seededRnd = (seed) => {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
};
// Rnd luôn ~1: mọi hit() đều trượt, chỉ còn tối thiểu theo chủ đề
// (chọn bằng rnd() trực tiếp) — roll xác định để assert chính xác.
const rnd999 = () => 0.999;

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('poiloot3d: no three import', !/from\s+['"]three['"]/.test(poilootSrc), 'imports three');
check('poiloot3d: no document usage', !/\bdocument\./.test(poilootSrc), 'touches document');
check('poiloot3d: no window usage', !/\bwindow\./.test(poilootSrc), 'touches window');
check('loot3d imports poiLootBoost từ poiloot3d', /from '\.\/poiloot3d'/.test(lootSrc) && lootSrc.includes('poiLootBoost'), '');
check('POI_LOOT_RADIUS_M = 40', m.POI_LOOT_RADIUS_M === 40, String(m.POI_LOOT_RADIUS_M));

// --- 1. Bảng ánh xạ -------------------------------------------------------
const KINDS = Object.keys(m.POI_LOOT_BOOSTS);
check('bảng có 10 kind (9 theo parent + marketplace)', KINDS.length === 10
  && ['hospital', 'pharmacy', 'restaurant', 'cafe', 'supermarket', 'school', 'fuel', 'police', 'market', 'marketplace'].every((k) => KINDS.includes(k)),
  KINDS.join(','));
check("kind 'atm' KHÔNG trong bảng (catalog 3D không có item tiền)", !KINDS.includes('atm') && m.poiLootBoost('atm') === null, '');
check("kind lạ -> null (không boost)", m.poiLootBoost('bench') === null && m.poiLootBoost('') === null, '');
check("market và marketplace cùng nhóm hỗn hợp", JSON.stringify(m.POI_LOOT_BOOSTS.market) === JSON.stringify(m.POI_LOOT_BOOSTS.marketplace), '');
// Mọi id trong bảng phải có trong catalog 3D: literal ITEMS (199
// id) + các bảng merge lúc boot (TRADER_ITEMS có cigarettes,
// COOKING_ITEMS, RADIO_ITEMS, SUPPLYDROP_ITEMS).
const itemsBlock = sliceBetween(main3d, 'const ITEMS: Record<string, ItemDef> = {', '\n};');
const catalog = new Set([...itemsBlock.matchAll(/id: '([a-z0-9_]+)'/g)].map((x) => x[1]));
for (const [file, marker] of [
  ['src/renderer3d/trader3d.ts', 'TRADER_ITEMS'],
  ['src/renderer3d/cooking3d.ts', 'COOKING_ITEMS'],
  ['src/renderer3d/radio3d.ts', 'RADIO_ITEMS'],
  ['src/renderer3d/supplydrop3d.ts', 'SUPPLYDROP_ITEMS'],
]) {
  const src = readFileSync(file, 'utf8');
  const block = sliceBetween(src, marker, '\n};');
  for (const x of block.matchAll(/id: '([a-z0-9_]+)'/g)) catalog.add(x[1]);
}
check('catalog trích được ≥ 199 id', catalog.size >= 199, String(catalog.size));
const tableIds = new Set();
for (const k of KINDS) {
  for (const g of m.POI_LOOT_BOOSTS[k].guaranteed) tableIds.add(g.id);
  for (const e of m.POI_LOOT_BOOSTS[k].extra) tableIds.add(e.id);
}
const missingIds = [...tableIds].filter((id) => !catalog.has(id));
check(`mọi id trong bảng (${tableIds.size}) đều có trong catalog 3D`, missingIds.length === 0, missingIds.join(','));
for (const k of KINDS) {
  const b = m.POI_LOOT_BOOSTS[k];
  check(`nhóm ${k}: guaranteed ≥ 1 món, extra tỉ lệ trong (0,1]`,
    b.guaranteed.length >= 1 && b.extra.length >= 1 && b.extra.every((e) => e.p > 0 && e.p <= 1 && e.qty >= 1),
    '');
}
check('police: súng tỉ lệ nhỏ (pistol ≤ 0.05, shotgun ≤ 0.03)',
  m.POI_LOOT_BOOSTS.police.extra.find((e) => e.id === 'pistol')?.p === 0.04
  && m.POI_LOOT_BOOSTS.police.extra.find((e) => e.id === 'shotgun')?.p === 0.02, '');

// --- 2. nearestPoiKind: luật thuần ---------------------------------------
const P = [
  { x: 0, y: 0, kind: 'hospital', name: 'BV A' },
  { x: 100, y: 0, kind: 'pharmacy', name: 'Thuốc B' },
  { x: 10, y: 0, kind: 'atm', name: 'ATM C' },
  { x: 200, y: 0, kind: 'restaurant', name: 'Quán D' },
];
check('gần hospital nhất -> hospital', m.nearestPoiKind(P, 5, 0) === 'hospital', m.nearestPoiKind(P, 5, 0));
check('gần pharmacy nhất -> pharmacy', m.nearestPoiKind(P, 90, 0) === 'pharmacy', m.nearestPoiKind(P, 90, 0));
check('chỉ có ATM gần -> "" (atm không trong bảng)', m.nearestPoiKind(P, 10, 0, 5) === '', m.nearestPoiKind(P, 10, 0, 5));
check('ATM gần nhưng hospital trong 40m -> hospital (bỏ qua atm)', m.nearestPoiKind(P, 10, 0) === 'hospital', m.nearestPoiKind(P, 10, 0));
check('xa mọi POI -> ""', m.nearestPoiKind(P, 500, 500) === '', '');
check('đúng 40m vẫn tính (bán kính <=)', m.nearestPoiKind(P, 40, 0) === 'hospital', m.nearestPoiKind(P, 40, 0));
check('41m thì ngoài (bán kính 40)', m.nearestPoiKind(P, 41, 0) === '', m.nearestPoiKind(P, 41, 0));
check('hòa khoảng cách: POI trước trong JSON thắng', m.nearestPoiKind([{ x: -10, y: 0, kind: 'cafe' }, { x: 10, y: 0, kind: 'school' }], 0, 0) === 'cafe', '');
check('pois null/undefined/rỗng -> ""', m.nearestPoiKind(null, 0, 0) === '' && m.nearestPoiKind(undefined, 0, 0) === '' && m.nearestPoiKind([], 0, 0) === '', '');
check('radius <= 0 -> ""', m.nearestPoiKind(P, 0, 0, 0) === '' && m.nearestPoiKind(P, 0, 0, -5) === '', '');

// --- 3. Đối chiếu map JSON thật ------------------------------------------
// Hoàng Cầu: 3 POI hospital, 0 pharmacy; nhà bIdx 125 (cat
// hospital) cách Bệnh viện Nội tiết Trung ương 10.1m.
const hc = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const hcHosp = hc.pois.filter((p) => p.kind === 'hospital');
check('Hoàng Cầu có POI hospital', hcHosp.length === 3, String(hcHosp.length));
const centerOf = (poly) => {
  let x = 0, y = 0;
  for (const p of poly) { x += p[0]; y += p[1]; }
  return { x: x / poly.length, y: y / poly.length };
};
const hcNearHosp = [];
for (let i = 0; i < hc.buildings.length; i++) {
  const c = centerOf(hc.buildings[i].poly);
  if (m.nearestPoiKind(hc.pois, c.x, c.y) === 'hospital') hcNearHosp.push(i);
}
check('Hoàng Cầu có nhà trong 40m của POI hospital', hcNearHosp.length === 21, String(hcNearHosp.length));
check('nhà bIdx 125 (hospital) trong 40m của POI hospital', hcNearHosp.includes(125), hcNearHosp.slice(0, 5).join(','));
const pc = JSON.parse(readFileSync('public/maps/pho-co.json', 'utf8'));
let pcPharm = 0;
for (let i = 0; i < pc.buildings.length; i++) {
  const c = centerOf(pc.buildings[i].poly);
  if (m.nearestPoiKind(pc.pois, c.x, c.y) === 'pharmacy') pcPharm++;
}
check('Phố Cổ có nhà trong 40m của hiệu thuốc', pcPharm > 100, String(pcPharm));
check("map không có kind 'market' (chợ thật là 'marketplace')",
  !['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'].some((z) => JSON.parse(readFileSync(`public/maps/${z}.json`, 'utf8')).pois.some((p) => p.kind === 'market'))
  && ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'].some((z) => JSON.parse(readFileSync(`public/maps/${z}.json`, 'utf8')).pois.some((p) => p.kind === 'marketplace')), '');
const bm = JSON.parse(readFileSync('public/maps/bach-mai.json', 'utf8'));
const bmMarket = bm.pois.find((p) => p.kind === 'marketplace');
check("nearestPoiKind tại POI marketplace -> 'marketplace'", !!bmMarket && m.nearestPoiKind(bm.pois, bmMarket.x, bmMarket.y) === 'marketplace', '');

// --- 4. Roll xác định (rnd luôn 0.999: mọi hit() trượt) -------------------
// Tủ 'shelf' + rnd 0.999: tối thiểu kệ = 'skill_book' (r=0.999 vượt
// cloth/plank, không school, rnd<0.6 sai), mọi hit() trượt, báo/tạp
// chí/thuốc lá không ra — roll trần đúng ['skill_book'].
const idsOf = (stacks) => stacks.map((s) => `${s.id}×${s.qty}`);
const base = m.rollContainerLoot('shelf', false, rnd999, 1, 1, true, '', '');
check("roll trần (poiKind '') = ['skill_book×1']", JSON.stringify(idsOf(base)) === JSON.stringify(['skill_book×1']), idsOf(base).join(','));
const hosp = m.rollContainerLoot('shelf', false, rnd999, 1, 1, true, '', 'hospital');
check("roll hospital = skill_book + đúng 1 thuốc (rnd 0.999 -> vitamins)", JSON.stringify(idsOf(hosp)) === JSON.stringify(['skill_book×1', 'vitamins×1']), idsOf(hosp).join(','));
const hospCat = m.rollContainerLoot('shelf', false, rnd999, 1, 1, true, 'hospital', '');
check("nhánh buildingCat 'hospital' (không poiKind) = như kề POI hospital", JSON.stringify(idsOf(hospCat)) === JSON.stringify(['skill_book×1', 'vitamins×1']), idsOf(hospCat).join(','));
const pharm = m.rollContainerLoot('shelf', false, rnd999, 1, 1, true, 'hospital', 'pharmacy');
check("poiKind thắng buildingCat (pharmacy > hospital, rnd 0.999 -> antidepressants)", JSON.stringify(idsOf(pharm)) === JSON.stringify(['skill_book×1', 'antidepressants×1']), idsOf(pharm).join(','));
const atmRoll = m.rollContainerLoot('shelf', false, rnd999, 1, 1, true, '', 'atm');
check("poiKind 'atm' = roll trần (không boost)", JSON.stringify(idsOf(atmRoll)) === JSON.stringify(['skill_book×1']), idsOf(atmRoll).join(','));
const schoolRoll = m.rollContainerLoot('shelf', false, rnd999, 1, 1, true, 'school', 'school');
check("school POI + buildingCat school: có 'skill_book' (tối thiểu POI) + 1 sách theo kỹ năng (tối thiểu kệ trường, rollSkillBookId)",
  schoolRoll.some((s) => s.id === 'skill_book') && schoolRoll.some((s) => s.id.startsWith('book_')) && schoolRoll.length === 2, idsOf(schoolRoll).join(','));
const trunkRoll = m.rollContainerLoot('trunk', false, rnd999, 1, 1, true, '', 'hospital');
check("cốp xe kề hospital vẫn có thuốc (boost theo POI, không theo loại tủ)", trunkRoll.some((s) => ['bandage', 'painkillers', 'antibiotic', 'alcohol', 'vitamins'].includes(s.id)), idsOf(trunkRoll).join(','));

// --- 5. Monte Carlo: boost đổi tỉ lệ thật ---------------------------------
const MED = ['bandage', 'painkillers', 'vitamins', 'antibiotic', 'alcohol', 'betablockers', 'sleeping_pills', 'antidepressants', 'herbal_painkiller', 'herbal_bandage'];
const rateWithMed = (kind, n, seed) => {
  const rnd = seededRnd(seed);
  let hitMed = 0;
  for (let i = 0; i < n; i++) {
    if (m.rollContainerLoot('shelf', false, rnd, 1, 1, true, '', kind).some((s) => MED.includes(s.id))) hitMed++;
  }
  return hitMed / n;
};
const rHosp = rateWithMed('hospital', 500, 4242);
check('hospital: 100% tủ có ≥ 1 thuốc (tối thiểu bảo đảm)', rHosp >= 0.99, String(rHosp));
const rBase = rateWithMed('', 500, 4242);
check('trần: tỉ lệ tủ có thuốc < 95% (boost hospital đổi thật)', rBase < 0.95, String(rBase));
const ratePistol = (kind, n, seed) => {
  const rnd = seededRnd(seed);
  let nP = 0;
  for (let i = 0; i < n; i++) {
    if (m.rollContainerLoot('shelf', false, rnd, 1, 1, true, '', kind).some((s) => s.id === 'pistol')) nP++;
  }
  return nP / n;
};
const rPol = ratePistol('police', 2000, 777);
check('police: tỉ lệ lục 8–20% (trần 10% + extra 4%)', rPol > 0.08 && rPol < 0.2, String(rPol));
const rateFood = (kind, n, seed) => {
  const rnd = seededRnd(seed);
  let nF = 0;
  for (let i = 0; i < n; i++) {
    if (m.rollContainerLoot('wardrobe', false, rnd, 1, 1, true, '', kind).some((s) => ['canned_food', 'water_bottle', 'rice', 'noodles', 'coffee', 'beer', 'bread'].includes(s.id))) nF++;
  }
  return nF / n;
};
check('restaurant: 100% tủ quần áo có ≥ 1 đồ ăn/uống (tối thiểu bảo đảm)', rateFood('restaurant', 300, 99) >= 0.99, '');

// --- 6. Refill 7 ngày giữ boost -------------------------------------------
check('LOOT_RESPAWN_DAYS_3D vẫn 7', m.LOOT_RESPAWN_DAYS_3D === 7, String(m.LOOT_RESPAWN_DAYS_3D));
{
  const contents = new Map();
  const days = new Map();
  const fresh = m.openContainerLoot(contents, days, 'hc:125:0', 'shelf', false, 1, rnd999, true, '', 'hospital');
  check("mở mới kề hospital: outcome 'fresh' + có thuốc", fresh.outcome === 'fresh' && fresh.items.some((s) => ['bandage', 'painkillers', 'antibiotic', 'alcohol', 'vitamins'].includes(s.id)), `${fresh.outcome} ${idsOf(fresh.items).join(',')}`);
  m.stampContainerLooted(days, 'hc:125:0', 1);
  // Lấy hết đồ (cache rỗng) thì tủ mới vào trạng thái waiting —
  // còn đồ thừa thì mở lại vẫn là 'leftovers' (xem loot3d).
  contents.set('hc:125:0', []);
  const waiting = m.openContainerLoot(contents, days, 'hc:125:0', 'shelf', false, 3, rnd999, true, '', 'hospital');
  check('ngày 3: waiting, trống, không roll lại', waiting.outcome === 'waiting' && waiting.items.length === 0 && waiting.daysLeft === 5, `${waiting.outcome} ${waiting.daysLeft}`);
  const refill = m.openContainerLoot(contents, days, 'hc:125:0', 'shelf', false, 8, rnd999, true, '', 'hospital');
  check("ngày 8 (đủ 7 ngày): refill + tối thiểu POI vẫn giữ (có thuốc)", refill.outcome === 'refill' && refill.items.some((s) => ['bandage', 'painkillers', 'antibiotic', 'alcohol', 'vitamins'].includes(s.id)), `${refill.outcome} ${idsOf(refill.items).join(',')}`);
}

// --- 7. Wiring ---------------------------------------------------------------
check('rollContainerLoot có tham số poiKind', lootSrc.includes('poiKind =') && lootSrc.includes("buildingCat === 'hospital' ? 'hospital'"), '');
check('rollContainerLootRefill + openContainerLoot truyền poiKind', lootSrc.includes('buildingCat, poiKind)') && (lootSrc.match(/poiKind/g) || []).length >= 6, '');
check('main3d openLootModal: tính poiKind bằng nearestPoiKind từ centroid nhà', main3d.includes('nearestPoiKind(currentMap.pois') && main3d.includes('houseCenter(currentMap.buildings[bIdx].poly)'), '');
check('main3d openLootModal: truyền poiKind vào openContainerLoot', /openContainerLoot\(containerLootCache, lootedContainers, key, lootKind, [\s\S]*?bCat, poiKind\)/.test(main3d), '');
check('main3d import nearestPoiKind từ poiloot3d', /import \{ nearestPoiKind \} from '\.\/poiloot3d'/.test(main3d), '');
check('autotest poiloot: AUTOTEST_NAMES có poiloot (membership, không pin thứ tự đuôi)', autoSrc.includes("  'poiloot',"), '');
check('autotest poiloot: dispatch có poiloot', autoSrc.includes('poiloot: () => this.autotestPoiloot()'), '');
check('autotest poiloot: assert tủ gần hospital có thuốc/băng', autoSrc.includes('async autotestPoiloot') && autoSrc.includes("poiLootBoost('hospital')"), '');
check('check_all đăng ký check_poiloot3d.mjs', checkAll.includes('check_poiloot3d.mjs'), 'not registered');
check('check_autotest3d liệt kê poiloot (test 111)', checkAutotest.includes("'poiloot'"), '');
check('README: có mục loot theo POI', readme.includes('poiloot') && readme.includes('check_poiloot3d.mjs'), 'README not updated');

console.log(`\npoiloot3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
