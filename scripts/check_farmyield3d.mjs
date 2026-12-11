// Farm nhường [E] (đợt 23 farmyield, việc 4/4): farm (90) được xét
// trước spike-pit (92) / electric-fence (93) / corpse (96) nên trên
// đất đào được hố gai/rào điện chỉ đặt được trên cỏ hoang (nơi farm
// đã nhường cho forage), và xác zombie nằm trên đất đào được không
// lục được (prompt hiện "Đào luống" thay vì "Lục xác"). Việc này:
// farm find() trả null khi (a) đang cầm spike_pit/electric_fence,
// (b) có xác còn đồ trong tầm lục 2.2m (nearestCorpse đã lọc xác
// hết hạn + hết đồ). Không đổi priority registry, không đổi entry
// nào khác, +0 draw call, +0 tris.
// Đợt 24 smallfixes: farm chỉ nhường nhánh ĐÀO luống mới — luống
// đã có sẵn thì farm thắng để chăm luống (xem 2 pin "có luống gần"
// dưới); đợt 23 nhường cả nhánh chăm nên cầm hố trong túi là không
// chăm được luống nào.
// Test 123 (đợt 23, gộp đầu tiên) — farmyield chèn ngay sau lampcone trong EXPECTED_AUTOTESTS.
// Fail-on-old: FAILS on master dd653527 (farm find() không nhường).
// Run: node scripts/check_farmyield3d.mjs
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

const out = join(tmpdir(), 'check-farmyield3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-farmyield3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const farmingSrc = readFileSync('src/renderer3d/farming3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkInteract = readFileSync('scripts/check_interact3d.mjs', 'utf8');

// --- 0. Tĩnh: cơ chế nhường + priority không đổi -------------------------
check('farming3d: find() nhường khi cầm spike_pit/electric_fence',
  farmingSrc.includes("ctx.countItem('spike_pit') > 0") && farmingSrc.includes("ctx.countItem('electric_fence') > 0"),
  'không có nhánh countItem hố/rào');
check('farming3d: find() nhường khi có xác trong tầm (nearestCorpse)',
  farmingSrc.includes('nearestCorpse(') && farmingSrc.includes('ctx.corpse'),
  'không có nhánh nearestCorpse');
check('farming3d: import nearestCorpse từ pillar2_3d (không cycle — pillar2_3d không import farming3d)',
  farmingSrc.includes("import { nearestCorpse } from './pillar2_3d'"),
  'thiếu import');
check('farming3d: entry farm vẫn priority 90, không đổi priority registry',
  farmingSrc.includes("id: 'farm', priority: 90"),
  'priority farm đổi');
check('farming3d: vẫn là module thuần (no three/DOM)',
  !/from\s+['"]three['"]/.test(farmingSrc) && !/\bdocument\./.test(farmingSrc),
  'chạm three/DOM');
check('main3d: vẫn đăng ký cả 3 entry farm/corpse/traps2',
  main3d.includes('registerFarmInteracts();') && main3d.includes('registerCorpseInteracts();')
  && main3d.includes('registerTraps2Interacts();'),
  'thiếu đăng ký entry');

// --- 1. Registry thật + mock host: resolve [E] -----------------------------
{
  m.clearInteracts();
  m.registerFarmInteracts();
  m.registerTraps2Interacts();
  m.registerCorpseInteracts();
  const entries = m.interactEntries().map((e) => [e.id, e.priority]);
  check('registry: 4 entry farm 90 / spike-pit 92 / electric-fence 93 / corpse 96 theo đúng thứ tự priority',
    JSON.stringify(entries) === JSON.stringify([['farm', 90], ['spike-pit', 92], ['electric-fence', 93], ['corpse', 96]]),
    JSON.stringify(entries));

  // Đất đào được: không phải đất hái lượm, placeCheck ok, chưa có luống.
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
  const corpseAt = (x, z, dayDied = 1, loot = [{ id: 'bandage', qty: 1 }], zone = 'hoang-cau') =>
    ({ id: 7, x, z, zone, dayDied, role: 'walker', loot });
  const baseCtx = (bag, farmHost, corpseHost) => ({
    px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0, fishing: null, shiftHeld: false,
    countItem: (id) => bag[id] ?? 0,
    farm: farmHost, traps2: mkTrapsHost(), corpse: corpseHost,
  });
  const resolveId = (ctx) => m.resolveInteract(ctx)?.entry.id ?? null;
  const resolveTarget = (ctx) => m.resolveInteract(ctx)?.target.id ?? null;
  const noCorpse = mkCorpseHost([]);
  const emptyBag = {};

  check('resolve: baseline đất đào được, túi trống, không xác -> farm (farm-dig)',
    resolveId(baseCtx(emptyBag, mkFarmHost(null), noCorpse)) === 'farm',
    String(resolveId(baseCtx(emptyBag, mkFarmHost(null), noCorpse))));
  check('resolve: baseline prompt là Đào luống trồng rau',
    m.interactPrompt(baseCtx(emptyBag, mkFarmHost(null), noCorpse)).includes('Đào luống trồng rau'),
    m.interactPrompt(baseCtx(emptyBag, mkFarmHost(null), noCorpse)));
  check('resolve: cầm 1 hố gai -> spike-pit thắng farm (farm nhường)',
    resolveId(baseCtx({ spike_pit: 1 }, mkFarmHost(null), noCorpse)) === 'spike-pit',
    String(resolveId(baseCtx({ spike_pit: 1 }, mkFarmHost(null), noCorpse))));
  check('resolve: cầm hố gai prompt là Đặt hố gai (không phải Đào luống)',
    m.interactPrompt(baseCtx({ spike_pit: 1 }, mkFarmHost(null), noCorpse)).includes('Đặt hố gai'),
    m.interactPrompt(baseCtx({ spike_pit: 1 }, mkFarmHost(null), noCorpse)));
  check('resolve: cầm 1 rào điện -> electric-fence thắng farm (farm nhường)',
    resolveId(baseCtx({ electric_fence: 1 }, mkFarmHost(null), noCorpse)) === 'electric-fence',
    String(resolveId(baseCtx({ electric_fence: 1 }, mkFarmHost(null), noCorpse))));
  check('resolve: cầm rào điện prompt là Đặt hàng rào điện',
    m.interactPrompt(baseCtx({ electric_fence: 1 }, mkFarmHost(null), noCorpse)).includes('Đặt hàng rào điện'),
    m.interactPrompt(baseCtx({ electric_fence: 1 }, mkFarmHost(null), noCorpse)));
  check('resolve: xác còn đồ cách 1.2m -> corpse thắng farm (farm nhường)',
    resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0)]))) === 'corpse',
    String(resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0)])))));
  check('resolve: xác gần prompt là Lục xác zombie',
    m.interactPrompt(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0)]))).includes('Lục xác zombie'),
    m.interactPrompt(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0)]))));
  check('resolve: xác đúng 2.2m (biên, d < reach mới tính) -> farm vẫn thắng',
    resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(2.2, 0)]))) === 'farm',
    String(resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(2.2, 0)])))));
  check('resolve: xác cách 3m (ngoài tầm) -> farm vẫn thắng',
    resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(3, 0)]))) === 'farm',
    String(resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(3, 0)])))));
  // Xác hết hạn phải xét với day=4 (ctx.day=1 thì xác ngày 1 chưa hết hạn).
  const ctxDay4 = (bag, farmHost, corpseHost) => ({ ...baseCtx(bag, farmHost, corpseHost), day: 4 });
  check('resolve: xác hết hạn (chết ngày 1, hôm nay ngày 4, expireDays 3) -> farm vẫn thắng',
    resolveId(ctxDay4(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0, 1)]))) === 'farm',
    String(resolveId(ctxDay4(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0, 1)])))));
  check('resolve: xác hết đồ (loot []) -> farm vẫn thắng',
    resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0, 1, [])]))) === 'farm',
    String(resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0, 1, [])])))));
  check('resolve: xác quận khác -> farm vẫn thắng',
    resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0, 1, [{ id: 'bandage', qty: 1 }], 'pho-co')]))) === 'farm',
    String(resolveId(baseCtx(emptyBag, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0, 1, [{ id: 'bandage', qty: 1 }], 'pho-co')])))));
// Luống đã có sẵn: farm THẮNG để chăm luống (đợt 24 smallfixes —
// farm chỉ nhường nhánh đào luống mới; đợt 23 nhường cả nhánh chăm
// nên cầm hố gai trong túi là không chăm được luống nào, dù hố/xác
// chỉ cần nhường khi đào luống mới). Người chơi đặt hố xong / lục
// xác xong thì túi hết hố / xác hết đồ, farm lại thắng cả nhánh đào.
  const plot = { x: 1, z: 0, crop: null, progress: 0, water: 50, dryDays: 0, dead: false, zone: 'hoang-cau' };
  check('resolve: có luống gần + cầm hố gai -> farm chăm luống (target plot:..., chỉ nhường nhánh đào)',
    (resolveTarget(baseCtx({ spike_pit: 1 }, mkFarmHost(plot), noCorpse)) ?? '').startsWith('plot:'),
    String(resolveTarget(baseCtx({ spike_pit: 1 }, mkFarmHost(plot), noCorpse))));
  check('resolve: có luống gần + xác gần -> farm chăm luống (target plot:..., chỉ nhường nhánh đào)',
    (resolveTarget(baseCtx(emptyBag, mkFarmHost(plot), mkCorpseHost([corpseAt(1.2, 0)]))) ?? '').startsWith('plot:'),
    String(resolveTarget(baseCtx(emptyBag, mkFarmHost(plot), mkCorpseHost([corpseAt(1.2, 0)])))));
  check('resolve: có luống gần, túi trống, không xác -> farm chăm luống (target plot:...)',
    (resolveTarget(baseCtx(emptyBag, mkFarmHost(plot), noCorpse)) ?? '').startsWith('plot:'),
    String(resolveTarget(baseCtx(emptyBag, mkFarmHost(plot), noCorpse))));
  check('resolve: cầm hố gai + xác gần -> spike-pit thắng corpse (92 < 96)',
    resolveId(baseCtx({ spike_pit: 1 }, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0)]))) === 'spike-pit',
    String(resolveId(baseCtx({ spike_pit: 1 }, mkFarmHost(null), mkCorpseHost([corpseAt(1.2, 0)])))));
  check('resolve: không có host farm -> không resolve farm (null, không crash)',
    m.resolveInteract({ ...baseCtx(emptyBag, mkFarmHost(null), noCorpse), farm: undefined }) === null,
    '');
  check('resolve: không có host corpse -> farm vẫn thắng khi cầm hố? (corpse host thiếu thì chỉ nhánh hố nhường)',
    resolveId({ ...baseCtx({ spike_pit: 1 }, mkFarmHost(null), noCorpse), corpse: undefined }) === 'spike-pit',
    String(resolveId({ ...baseCtx({ spike_pit: 1 }, mkFarmHost(null), noCorpse), corpse: undefined })));
}

// --- 2. Wiring: check_all + autotest -----------------------------------------
check('wiring: check_all đăng ký check_farmyield3d.mjs',
  checkAll.includes('check_farmyield3d.mjs'), 'not registered');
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
check('wiring: EXPECTED_AUTOTESTS có farmyield (membership, không pin thứ tự đuôi)',
  checkAutotest.includes("'farmyield'"), 'thiếu farmyield');
check('wiring: AUTOTEST_NAMES có farmyield',
  autoSrc.includes("'farmyield',"), 'thiếu farmyield');
check('wiring: dispatch có farmyield -> autotestFarmyield',
  autoSrc.includes('farmyield: () => this.autotestFarmyield()'), 'thiếu dispatch');
check('wiring: autotestFarmyield tồn tại',
  autoSrc.includes('async autotestFarmyield()'), 'thiếu hàm test');
check('wiring: check_interact3d vẫn pin farm priority 90 (không đổi registry)',
  checkInteract.includes("id: 'farm', priority: 90"), 'pin interact đổi');

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
