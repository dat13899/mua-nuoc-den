// Đồ nhỏ trong nhà vào band [E] — "gần nhất thắng" (đợt 24 propband).
//
// Vấn đề (audit đợt 24 mục 1.1, MỚI do đợt 23 để lại): entry
// 'interiorprop' (priority 52, sau band container/cửa) bị band che
// khuất gần như luôn — resolveInteract cho band thắng tuyệt đối
// mọi entry sau nó, mà container radius 2,8m lớn hơn reach đồ nhỏ
// 2,5m; trong nhà tủ dày đặc nên sách trên bàn gần như không lấy
// được trừ khi đứng chỗ không có tủ trong tầm.
// Sửa: priority 52 -> 47 (TRONG band 40–50, liền kề crate 45 /
// door 50; 46/47/48/49 đều trống — 52 cũ không vào band được vì
// fuel-pump 51 đứng giữa sẽ đóng band lại) + tieBreak 'nearest';
// pickBandWinner giữ nguyên luật doorFirst giữa 3 entry cũ (cửa
// gần nhất thắng, không thì tủ, không thì thùng), đồ nhỏ thách
// đấu người thắng đó bằng khoảng cách thật — gần hơn thì thắng,
// ngang nhau thì người thắng cũ giữ. Không đổi priority registry,
// không đổi reach các entry, không có đồ nhỏ trong tầm thì hành vi
// cũ nguyên vẹn. Không thêm mesh (+0 draw call).
// Fail-on-old: FAILS on master d346f6e9 (interiorprop không có
// tieBreak, priority 52 — các case band có prop đều đỏ).
// Run: node scripts/check_propband3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';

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

// --- bundle the pure module (same entry as check_interact3d) -----------
const out = join(tmpdir(), 'check-propband3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-interact3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: interact3d module missing/unbundlable: ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
const { clearInteracts, registerInteract, resolveInteract } = M;

// --- runtime helpers (same shape as check_interact3d) --------------------
const mkCtx = (over = {}) => ({
  px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 9 * 60, nowMs: 100000,
  fishing: null, shiftHeld: false, countItem: () => 0, ...over,
});
const mkEntry = (id, priority, opts = {}) => ({
  id, priority, group: 'terrain', radius: 1,
  find: () => ({ id, dist: 1 }),
  prompt: () => `[E] ${id}`,
  canAct: () => true,
  act: () => {},
  ...opts,
});
const bandEntry = (id, priority, dist, opts = {}) => mkEntry(id, priority, {
  group: id === 'door' ? 'door' : 'container',
  find: () => ({ id, dist }),
  tieBreak: 'nearest',
  ...opts,
});

// --- 1) band: đồ nhỏ thách đấu người thắng doorFirst ----------------------
const bandCtx = mkCtx();
const bandCase = (name, dists, want, opts = {}) => {
  clearInteracts();
  if (dists.door !== undefined) registerInteract(bandEntry('door', 50, dists.door));
  if (dists.container !== undefined) registerInteract(bandEntry('container', 40, dists.container));
  if (dists.crate !== undefined) registerInteract(bandEntry('supply-crate', 45, dists.crate));
  if (dists.prop !== undefined) registerInteract(bandEntry('interiorprop', 47, dists.prop, opts.propOpts ?? {}));
  const r = resolveInteract(bandCtx);
  check(`band: ${name}`, r !== null && r.entry.id === want, r?.entry.id);
};
// Đồ nhỏ gần hơn thì thắng tủ/cửa/thùng.
bandCase('prop nearest wins', { prop: 1.0, container: 2.0, door: 3.0 }, 'interiorprop');
bandCase('prop alone wins', { prop: 1.0 }, 'interiorprop');
// Tủ/cửa gần hơn thì vẫn thắng đồ nhỏ.
bandCase('container nearer than prop wins', { prop: 2.0, container: 1.0 }, 'container');
bandCase('door nearest wins over nearer prop', { prop: 1.0, door: 0.8, container: 2.0 }, 'door');
// Ngang nhau thì người thắng cũ giữ (cửa ra ưu tiên).
bandCase('prop tied with door loses (exit priority)', { prop: 1.0, door: 1.0, container: 2.0 }, 'door');
bandCase('prop tied with container loses', { prop: 1.5, container: 1.5, door: 3.0 }, 'container');
bandCase('prop tied with crate loses', { door: 3.0, crate: 1.0, prop: 1.0 }, 'supply-crate');
// Đồ nhỏ thách đấu NGƯỜI THẮNG doorFirst, không thách đấu dist thô:
// tủ thắng thùng dù thùng gần hơn (luật cũ), nhưng đồ nhỏ gần hơn
// tủ thì thắng tủ.
bandCase('prop beats legacy winner (container beats nearer crate, prop nearer than container)',
  { door: 3.0, container: 2.0, crate: 1.0, prop: 1.5 }, 'interiorprop');
bandCase('crate keeps win when nearer than prop',
  { door: 3.0, crate: 1.0, prop: 2.0 }, 'supply-crate');
// Luật doorFirst giữa 3 entry cũ giữ nguyên khi không có đồ nhỏ.
bandCase('legacy unchanged without prop (door nearest)', { door: 1.0, container: 2.0, crate: 1.5 }, 'door');
bandCase('legacy unchanged without prop (container beats nearer crate)', { door: 3.0, container: 2.0, crate: 1.0 }, 'container');
// Band không phá thứ tự ngoài band.
clearInteracts();
registerInteract(mkEntry('vehicle', 70, { find: () => ({ id: 'vehicle', dist: 1 }) }));
check('band: no prop in range -> entry after band wins as before',
  resolveInteract(bandCtx)?.entry.id === 'vehicle', resolveInteract(bandCtx)?.entry.id);
clearInteracts();
registerInteract(mkEntry('trader', 0, { find: () => ({ id: 'trader', dist: 1 }) }));
registerInteract(bandEntry('interiorprop', 47, 0.5));
check('band: a pre-band entry still beats the band incl. prop',
  resolveInteract(bandCtx)?.entry.id === 'trader', resolveInteract(bandCtx)?.entry.id);
clearInteracts();
registerInteract(bandEntry('interiorprop', 47, 1.0));
registerInteract(mkEntry('vehicle', 70, { find: () => ({ id: 'vehicle', dist: 1 }) }));
check('band: the band winner incl. prop beats entries after the band',
  resolveInteract(bandCtx)?.entry.id === 'interiorprop', resolveInteract(bandCtx)?.entry.id);
clearInteracts();
registerInteract(bandEntry('interiorprop', 47, 0.5, { canAct: () => false }));
registerInteract(bandEntry('container', 40, 2.0));
check('band: prop with canAct false is skipped, container wins',
  resolveInteract(bandCtx)?.entry.id === 'container', resolveInteract(bandCtx)?.entry.id);

// --- 2) static wiring -------------------------------------------------------
const lootSrc = readFileSync('src/renderer3d/interiorloot3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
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

check("interiorloot3d: entry 'interiorprop' có tieBreak 'nearest'",
  lootSrc.includes("id: 'interiorprop'") && lootSrc.includes("tieBreak: 'nearest'"), '');
check('interiorloot3d: INTERIOR_PROP_LOOT_PRIORITY = 47 (trong band 40–50)',
  /export const INTERIOR_PROP_LOOT_PRIORITY = 47/.test(lootSrc) && lootSrc.includes('priority: INTERIOR_PROP_LOOT_PRIORITY'), '');
// Band phải liền nhau trong bảng priority: giữa 40 và 50 chỉ có
// 40/45/47/50 (không có entry ngoài band nào xen giữa — fuel-pump
// 51 đứng ngay sau band sẽ đóng band lại).
const allSrc = readdirSync('src/renderer3d').filter((f) => f.endsWith('.ts'))
  .map((f) => readFileSync(`src/renderer3d/${f}`, 'utf8')).join('\n');
const priLiterals = [...allSrc.matchAll(/priority:\s*(\d+)/g)].map((x) => Number(x[1]));
const bandPriors = [...new Set(priLiterals.filter((p) => p >= 40 && p <= 50))].sort((a, b) => a - b);
check('band liền nhau: priority 40–50 chỉ có container/crate/door literal (47 qua const)',
  JSON.stringify(bandPriors) === JSON.stringify([40, 45, 50]), JSON.stringify(bandPriors));
check('interact3d: pickBandWinner biết interiorprop + thách đấu bằng dist thật',
  interactSrc.includes("byId('interiorprop')") && interactSrc.includes('prop.target.dist < legacy.target.dist'), '');
check('interact3d: luật doorFirst giữa 3 entry cũ còn nguyên (door/cont/crate)',
  interactSrc.includes("byId('door')") && interactSrc.includes("byId('container')") && interactSrc.includes("byId('supply-crate')"), '');
check('main3d: registerInteriorPropInteracts() giữa registerSupplyCrateInteracts() và registerDoorInteracts() (khớp priority 45 -> 47 -> 50)',
  main3d.indexOf('registerInteriorPropInteracts();') > main3d.indexOf('registerSupplyCrateInteracts();') &&
  main3d.indexOf('registerInteriorPropInteracts();') < main3d.indexOf('registerDoorInteracts();'), '');

// --- 3. Wiring: check + autotest + README ----------------------------------
// Pin số script tự nhất quán (bài học gộp trunkloot: pin cứng stale khi
// thêm check mới — header phải bằng đúng số entry trong CHECKS).
const checksBlock = sliceBetween(checkAll, 'const CHECKS = [', '];');
const checksCount = (checksBlock.match(/'check_[^']+\.mjs'/g) || []).length;
const headerCount = Number((checkAll.match(/— (\d+) script,/) ?? [])[1]);
check('check_all đăng ký check_propband3d.mjs', checkAll.includes('check_propband3d.mjs'), 'not registered');
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerCount === checksCount && checksCount > 0, `header=${headerCount} checks=${checksCount}`);
check('check_autotest3d liệt kê propband (test 127 — gộp thứ hai đợt 24, sau việc 1; merge agent đánh lại nếu thứ tự gộp lệch)',
  checkAutotest.includes("'propband'"), '');
check('autotest propband: AUTOTEST_NAMES có propband (membership, không pin thứ tự đuôi)', autoSrc.includes("  'propband',"), '');
check('autotest propband: dispatch có propband', autoSrc.includes('propband: () => this.autotestPropband()'), '');
check('autotest propband: assert đồ nhỏ thắng khi gần hơn + tủ thắng khi gần hơn + [E] lấy được sách',
  autoSrc.includes('async autotestPropband') && autoSrc.includes('Đợt 24 — đồ nhỏ vào band (propband)') && autoSrc.includes("showcase = 'propband-prompt'"), '');
check('README: có mục đồ nhỏ vào band [E]', readme.includes('propband') && readme.includes('check_propband3d.mjs'), 'README not updated');

console.log(`\npropband3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
