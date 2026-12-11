// Phơi khô / muối thực phẩm 3D check: giá phơi [C] (4 ván + 2 dây,
// Chế tạo 1), ướp muối [C] (thịt/cá tươi + muối, hạn ×2), phơi theo
// giờ nắng (rau/quả/nấm 24h, cá muối 48h, thịt muối 72h), mưa ướt
// lại -5%/giờ, 03:00 thú/zombie phá giá, đồ khô không hỏng + ăn
// sống an toàn, save `dryingRacks` qua registry S8 (save cũ thiếu
// field -> không giá). Runtime test qua esbuild bundle (pattern
// check_boilwater3d.mjs) + static wiring asserts trên main3d.ts /
// cooking3d / loot3d / trader3d / market3d / clock3d / save3d / README.
// Fail-on-old: FAILS on master 898a475 (no preserve3d.ts).
// Run: node scripts/check_preserve3d.mjs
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

const out = join(tmpdir(), 'check-preserve3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-preserve3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const pvSrc = readFileSync('src/renderer3d/preserve3d.ts', 'utf8');
const cookingSrc = readFileSync('src/renderer3d/cooking3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const traderSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8');
const marketSrc = readFileSync('src/renderer3d/market3d.ts', 'utf8');
const clockSrc = readFileSync('src/renderer3d/clock3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const simSrc = readFileSync('src/renderer3d/sim3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const checkClock = readFileSync('scripts/check_clock3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const checkPrompt = readFileSync('scripts/check_prompt3d.mjs', 'utf8');
const checkContent = readFileSync('scripts/check_content3d.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần + lệch vanilla ghi rõ ---------------------------
check('preserve3d: no three import', !/from\s+['"]three['"]/.test(pvSrc), 'imports three');
check('preserve3d: no document usage', !/\bdocument\./.test(pvSrc), 'touches document');
check('preserve3d: no window usage', !/\bwindow\./.test(pvSrc), 'touches window');
check('preserve3d: no main3d import', !pvSrc.includes("from './main3d'"), 'imports main3d');
check('preserve3d: exports rack + dry + salt + raid + register',
  pvSrc.includes('export function tickRackHour') && pvSrc.includes('export function tickPreserveHourly')
  && pvSrc.includes('export function hangItem') && pvSrc.includes('export function collectFinished')
  && pvSrc.includes('export function raidRack') && pvSrc.includes('export function saltedEat3D')
  && pvSrc.includes('export function registerPreserveHourly') && pvSrc.includes('export function registerPreserveInteracts')
  && pvSrc.includes('export function registerPreserveSave') && pvSrc.includes('export function tryRackInteract3D'), 'missing export');
check('preserve3d: header ghi rõ lệch vanilla (B42 chỉ phơi cây, jerky chỉ loot, muối đóng lọ)',
  pvSrc.includes('vanilla B42') && pvSrc.includes('jerky') && pvSrc.includes('Food Drying')
  && pvSrc.includes('LỆCH VANILLA CÓ CHỦ Ý'), '');
check('preserve3d: chỉ import type từ cooking3d (không cycle runtime)',
  pvSrc.includes("import type { SpoilStage, SpoiledEat3D } from './cooking3d'") && !/import \{[^}]*\} from '\.\/cooking3d'/.test(pvSrc), '');

// --- 1. Hằng số cân bằng -----------------------------------------------------
check('consts: giá 4 ván + 2 dây, Mộc 1, +25 XP, 4 ô, tầm 2,8m',
  m.PRESERVE3D.craftPlanks === 4 && m.PRESERVE3D.craftRope === 2 && m.PRESERVE3D.craftLevel === 1
  && m.PRESERVE3D.craftXp === 25 && m.PRESERVE3D.rackSlots === 4 && m.PRESERVE3D.rackReach === 2.8, JSON.stringify(m.PRESERVE3D));
check('consts: nắng 06-20, mưa -5%/giờ, phá 03:00 8%/16% trong 30m, ướp +15 XP',
  m.PRESERVE3D.sunStartHour === 6 && m.PRESERVE3D.sunEndHour === 20 && m.PRESERVE3D.rewetPerHour === 5
  && m.PRESERVE3D.raidHour === 3 && m.PRESERVE3D.raidChance === 0.08 && m.PRESERVE3D.raidChanceNearZombie === 0.16
  && m.PRESERVE3D.raidZombieRadius === 30 && m.PRESERVE3D.saltXp === 15, '');

// --- 2. Bảng món phơi được ----------------------------------------------------
check('dryable: thịt muối 72h / cá muối 48h / rau-quả-nấm 24h',
  m.DRYABLE3D.salted_meat.sunnyHours === 72 && m.DRYABLE3D.salted_meat.out === 'dried_meat'
  && m.DRYABLE3D.salted_fish.sunnyHours === 48 && m.DRYABLE3D.salted_fish.out === 'dried_fish'
  && m.DRYABLE3D.cabbage.sunnyHours === 24 && m.DRYABLE3D.cabbage.out === 'dried_veg'
  && m.DRYABLE3D.carrot.out === 'dried_veg' && m.DRYABLE3D.potato.out === 'dried_veg'
  && m.DRYABLE3D.tomato.out === 'dried_veg' && m.DRYABLE3D.berries.out === 'dried_berries'
  && m.DRYABLE3D.mushroom.out === 'dried_mushroom', JSON.stringify(m.DRYABLE3D));
check('dryable: thịt/cá TƯƠI không phơi thẳng được (bắt buộc ướp muối trước)',
  m.DRYABLE3D.raw_meat === undefined && m.DRYABLE3D.fish === undefined, '');
check('dryable: muối là nguyên liệu ướp, không phải món phơi',
  m.SALTED_FROM_3D.raw_meat === 'salted_meat' && m.SALTED_FROM_3D.fish === 'salted_fish', '');
check('dryable: đồ khô không hỏng (không có trong SPOIL_DAYS_3D)',
  m.SPOIL_DAYS_3D.dried_meat === undefined && m.SPOIL_DAYS_3D.dried_fish === undefined
  && m.SPOIL_DAYS_3D.dried_veg === undefined && m.SPOIL_DAYS_3D.dried_berries === undefined
  && m.SPOIL_DAYS_3D.dried_mushroom === undefined, '');
check('spoil: thịt/cá đã muối hạn 4 ngày (gấp đôi tươi 2 ngày)',
  m.SPOIL_DAYS_3D.salted_meat === 4 && m.SPOIL_DAYS_3D.salted_fish === 4
  && m.SPOIL_DAYS_3D.raw_meat === 2 && m.SPOIL_DAYS_3D.fish === 2, '');

// --- 3. Nắng + tốc độ khô ------------------------------------------------------
check('sunny: 06-19 nắng, 05/20 đêm, mưa thì không nắng',
  m.isSunnyHour(6, false) && m.isSunnyHour(12, false) && m.isSunnyHour(19, false)
  && !m.isSunnyHour(5, false) && !m.isSunnyHour(20, false) && !m.isSunnyHour(12, true) && !m.isSunnyHour(0, false), '');
check('rate: rau 100/24, cá muối 100/48, thịt muối 100/72',
  Math.abs(m.dryRatePerHour('cabbage') - 100 / 24) < 1e-9
  && Math.abs(m.dryRatePerHour('salted_fish') - 100 / 48) < 1e-9
  && Math.abs(m.dryRatePerHour('salted_meat') - 100 / 72) < 1e-9
  && m.dryRatePerHour('raw_meat') === 0, '');

// --- 4. Tick giờ: khô / ướt lại / ban đêm --------------------------------------
{
  const rack = m.newDryingRack3D(0, 0, 'hoang-cau');
  rack.slots.push({ foodId: 'cabbage', progress: 0 }, { foodId: 'salted_meat', progress: 0 });
  const f1 = m.tickRackHour(rack, 12, false);
  check('tick: 1 giờ nắng rau +100/24, thịt +100/72, chưa xong món nào',
    Math.abs(rack.slots[0].progress - 100 / 24) < 1e-9 && Math.abs(rack.slots[1].progress - 100 / 72) < 1e-9 && f1.length === 0,
    JSON.stringify(rack.slots.map((s) => s.progress)));
  const f2 = m.tickRackHour(rack, 2, false);
  check('tick: 02:00 ban đêm không khô thêm', Math.abs(rack.slots[0].progress - 100 / 24) < 1e-9 && f2.length === 0, '');
  rack.slots[0].progress = 50;
  m.tickRackHour(rack, 12, true);
  check('tick: 1 giờ mưa ướt lại -5% (rau 50 -> 45, thịt kẹp >= 0)',
    rack.slots[0].progress === 45 && rack.slots[1].progress >= 0, JSON.stringify(rack.slots.map((s) => s.progress)));
  rack.slots[0].progress = 99;
  const f3 = m.tickRackHour(rack, 12, false);
  check('tick: vượt 100 kẹp 100 + báo vừa khô xong 1 lần',
    rack.slots[0].progress === 100 && f3.length === 1 && f3[0] === 'cabbage', JSON.stringify(f3));
  const f4 = m.tickRackHour(rack, 13, false);
  check('tick: món đã khô xong không báo lại giờ sau', f4.length === 0, JSON.stringify(f4));
  const racks = [m.newDryingRack3D(0, 0, 'hoang-cau'), m.newDryingRack3D(5, 5, 'pho-co')];
  racks[0].slots.push({ foodId: 'berries', progress: 99 });
  racks[1].slots.push({ foodId: 'berries', progress: 99 });
  const r = m.tickRacksHour(racks, 'hoang-cau', 12, false);
  check('tickRacksHour: chỉ tick giá cùng quận',
    r.finished.length === 1 && racks[0].slots[0].progress === 100 && racks[1].slots[0].progress === 99, JSON.stringify(r));
}

// --- 5. Treo / thu hoạch / ưu tiên ----------------------------------------------
{
  const rack = m.newDryingRack3D(0, 0, 'hoang-cau');
  check('hang: giá mới trống', rack.slots.length === 0 && rack.zone === 'hoang-cau', '');
  check('hang: treo thịt tươi thẳng -> từ chối', m.hangItem(rack, 'raw_meat') === false && rack.slots.length === 0, '');
  check('hang: treo thịt muối được', m.hangItem(rack, 'salted_meat') === true && rack.slots[0].progress === 0, '');
  const bag = new Map([['cabbage', 1], ['salted_fish', 1], ['berries', 2]]);
  check('pickHangable: ưu tiên cá muối trước rau/quả',
    m.pickHangable((id) => bag.get(id) ?? 0) === 'salted_fish', '');
  bag.delete('salted_fish');
  check('pickHangable: hết cá muối thì tới bắp cải',
    m.pickHangable((id) => bag.get(id) ?? 0) === 'cabbage', '');
  check('pickHangable: túi không có món phơi được -> null',
    m.pickHangable(() => 0) === null, '');
  for (const id of ['cabbage', 'carrot', 'potato']) m.hangItem(rack, id);
  check('hang: giá đầy 4 ô thì từ chối món thứ 5',
    rack.slots.length === 4 && m.hangItem(rack, 'berries') === false, String(rack.slots.length));
  rack.slots[0].progress = 100;
  rack.slots[2].progress = 100;
  const got = m.collectFinished(rack);
  check('collect: chỉ thu món khô xong (2 món), món chưa khô ở lại',
    JSON.stringify(got) === JSON.stringify(['dried_meat', 'dried_veg']) && rack.slots.length === 2
    && rack.slots[0].foodId === 'cabbage' && rack.slots[1].foodId === 'potato', JSON.stringify(got));
  check('collect: giá không còn món khô thì thu được rỗng',
    m.collectFinished(rack).length === 0, '');
}

// --- 6. Phá phách ---------------------------------------------------------------
{
  const rack = m.newDryingRack3D(0, 0, 'hoang-cau');
  check('raid: giá trống -> null', m.raidRack(rack, () => 0) === null, '');
  rack.slots.push({ foodId: 'salted_meat', progress: 50 }, { foodId: 'cabbage', progress: 100 });
  check('raid: rng 0 lấy trộm ô đầu (thịt muối), còn 1 ô',
    m.raidRack(rack, () => 0) === 'salted_meat' && rack.slots.length === 1 && rack.slots[0].foodId === 'cabbage', '');
  // tickPreserveHourly: khô + phá (rng inject qua host).
  const host = {
    racks: () => [rack],
    zone: () => 'hoang-cau',
    raining: () => false,
    zombiesNear: () => 0,
    rng: () => 0.5,
  };
  const r1 = m.tickPreserveHourly(host, 1, 12);
  check('hourly: 12:00 nắng, rng 0,5 không phá (8%)',
    r1.finished.length === 0 && r1.raided.length === 0, JSON.stringify(r1));
  const r2 = m.tickPreserveHourly({ ...host, rng: () => 0.05 }, 1, 3);
  check('hourly: 03:00 rng 0,05 < 8% -> phá 1 món',
    r2.raided.length === 1 && r2.raided[0] === 'cabbage' && rack.slots.length === 0, JSON.stringify(r2));
  const rack2 = m.newDryingRack3D(0, 0, 'hoang-cau');
  rack2.slots.push({ foodId: 'berries', progress: 10 });
  const r3 = m.tickPreserveHourly({
    racks: () => [rack2], zone: () => 'hoang-cau', raining: () => false,
    zombiesNear: () => 2, rng: () => 0.1,
  }, 1, 3);
  check('hourly: có zombie gần (16%) thì rng 0,1 vẫn phá',
    r3.raided.length === 1 && rack2.slots.length === 0, JSON.stringify(r3));
  const r4 = m.tickPreserveHourly({
    racks: () => [rack2], zone: () => 'hoang-cau', raining: () => false,
    zombiesNear: () => 0, rng: () => 0.1,
  }, 1, 3);
  check('hourly: giá trống lúc 03:00 thì không phá', r4.raided.length === 0, JSON.stringify(r4));
  check('toast: khô xong nhắc về giá thu hoạch',
    m.preserveFinishedToast(['cabbage'], (id) => id).includes('khô xong') && m.preserveFinishedToast(['cabbage'], (id) => id).includes('[E]'), '');
  check('toast: bị phá nhắc thú/zombie + món mất',
    m.preserveRaidToast(['salted_meat'], (id) => id).includes('lấy mất') && m.preserveRaidToast(['salted_meat'], (id) => id).includes('salted_meat'), '');
}

// --- 7. Ăn đồ muối / đồ khô -------------------------------------------------------
check('eat: đồ khô thịt/cá +30/+4, rau +20/+3, quả +12/+2, nấm +15/+3',
  m.DRIED_EAT_3D.dried_meat.food === 30 && m.DRIED_EAT_3D.dried_meat.hp === 4
  && m.DRIED_EAT_3D.dried_fish.food === 30 && m.DRIED_EAT_3D.dried_veg.food === 20
  && m.DRIED_EAT_3D.dried_berries.food === 12 && m.DRIED_EAT_3D.dried_mushroom.food === 15, '');
check('eat: thịt muối tươi +15/+2, không độc',
  (() => { const r = m.saltedEat3D('fresh', () => 0); return r.food === 15 && r.hp === 2 && !r.poisoned; })(), '');
check('eat: thịt muối ôi nửa đói + 25% độc (rng 0 -> +25, rng 0,25 -> không)',
  m.saltedEat3D('stale', () => 0).poisoned && m.saltedEat3D('stale', () => 0).poison === 25
  && m.saltedEat3D('stale', () => 0).food === 8 && !m.saltedEat3D('stale', () => 0.25).poisoned, '');
check('eat: thịt muối thiu +5 và ngộ độc chắc +50',
  (() => { const r = m.saltedEat3D('rotten', () => 0.99); return r.food === 5 && r.poisoned && r.poison === 50; })(), '');

// --- 8. Đặt giá + chế giá ----------------------------------------------------------
{
  const world = {
    inBounds: () => true, isWater: () => false, isInsideBuilding: () => false,
    roadEdgeDist: () => 5, builtNear: () => false, barrelNear: () => false, rackNear: () => false,
  };
  check('place: đất trống ngoài trời -> ok', m.canPlaceRackAt3D(0, 0, world).ok, '');
  check('place: trong nhà -> từ chối (cần nắng)',
    !m.canPlaceRackAt3D(0, 0, { ...world, isInsideBuilding: () => true }).ok
    && m.canPlaceRackAt3D(0, 0, { ...world, isInsideBuilding: () => true }).reason.includes('ngoài trời'), '');
  check('place: trên nước -> từ chối', !m.canPlaceRackAt3D(0, 0, { ...world, isWater: () => true }).ok, '');
  check('place: trên đường -> từ chối', !m.canPlaceRackAt3D(0, 0, { ...world, roadEdgeDist: () => 0 }).ok, '');
  check('place: sát giá khác -> từ chối', !m.canPlaceRackAt3D(0, 0, { ...world, rackNear: () => true }).ok, '');
  check('place: sát thùng mưa -> từ chối', !m.canPlaceRackAt3D(0, 0, { ...world, barrelNear: () => true }).ok, '');
  check('craft: đủ 4 ván + 2 dây + Mộc 1 -> ok',
    m.canCraftDryingRack(4, 2, 1).ok && m.canCraftDryingRack(9, 9, 5).ok, '');
  check('craft: thiếu cấp -> báo đúng cấp',
    !m.canCraftDryingRack(4, 2, 0).ok && m.canCraftDryingRack(4, 2, 0).reason.includes('Mộc 1'), '');
  check('craft: thiếu ván/dây -> báo đúng món thiếu',
    m.canCraftDryingRack(3, 2, 1).reason.includes('Ván gỗ') && m.canCraftDryingRack(4, 1, 1).reason.includes('Dây thừng'), '');
  check('craft: blocker trả đúng lý do', m.rackCraftBlocker(0, 0, 0).includes('Mộc 1'), '');
}

// --- 9. Nhãn / HUD ------------------------------------------------------------------
{
  const nm = (id) => ({ salted_meat: 'Thịt đã muối', cabbage: 'Bắp cải', dried_veg: 'Rau củ khô' }[id] ?? id);
  const rack = m.newDryingRack3D(0, 0, 'hoang-cau');
  check('label: giá trống + không có món treo được -> báo cần đồ',
    m.rackLabel(rack, () => 0).includes('Giá phơi trống'), m.rackLabel(rack, () => 0));
  check('label: giá trống + có thịt muối -> gợi ý treo',
    m.rackLabel(rack, (id) => (id === 'salted_meat' ? 1 : 0)).includes('Treo đồ'), '');
  rack.slots.push({ foodId: 'salted_meat', progress: 35 });
  check('label: đang phơi hiện tên + % khô',
    m.rackLabel(rack, () => 0, nm).includes('Thịt đã muối 35%'), m.rackLabel(rack, () => 0, nm));
  rack.slots.push({ foodId: 'cabbage', progress: 100 });
  check('label: món khô xong hiện "đã khô xong"',
    m.rackLabel(rack, () => 0, nm).includes('Rau củ khô đã khô xong'), m.rackLabel(rack, () => 0, nm));
  check('rackListLine: trống + vị trí',
    m.rackListLine(m.newDryingRack3D(3, 4, 'hoang-cau'), 0, 0, 'hoang-cau').includes('trống')
    && m.rackListLine(m.newDryingRack3D(3, 4, 'hoang-cau'), 0, 0, 'hoang-cau').includes('cách ~5 m'), '');
  check('rackListLine: quận khác hiện tên quận',
    m.rackListLine(m.newDryingRack3D(3, 4, 'pho-co'), 0, 0, 'hoang-cau').includes('pho-co'), '');
  check('hud: không giá -> rỗng', m.preserveHudText([], 'hoang-cau') === '', '');
  const racks = [m.newDryingRack3D(0, 0, 'hoang-cau'), m.newDryingRack3D(0, 0, 'pho-co')];
  racks[0].slots.push({ foodId: 'cabbage', progress: 50 }, { foodId: 'berries', progress: 100 });
  racks[1].slots.push({ foodId: 'cabbage', progress: 50 });
  check('hud: chỉ đếm giá cùng quận (1 đang khô + 1 khô xong)',
    m.preserveHudText(racks, 'hoang-cau') === '🌞 Giá phơi: 1 món đang khô · 1 món khô xong', m.preserveHudText(racks, 'hoang-cau'));
  check('slotColor: mỗi món một màu khác nhau',
    new Set(['salted_meat', 'salted_fish', 'cabbage', 'carrot', 'potato', 'tomato', 'berries', 'mushroom'].map((id) => m.rackSlotColor(id))).size === 8, '');
}

// --- 10. Save round-trip ------------------------------------------------------------
{
  const sample = [m.newDryingRack3D(1, 2, 'hoang-cau'), m.newDryingRack3D(3, 4, 'pho-co')];
  sample[0].slots.push({ foodId: 'salted_meat', progress: 34.72 }, { foodId: 'cabbage', progress: 100 });
  const ser = m.serializeDryingRacks(sample);
  check('save: serialize giữ món + % khô (làm tròn 1 số lẻ)',
    ser[0].slots[0].progress === 34.7 && ser[0].slots[1].progress === 100 && ser[1].slots.length === 0, JSON.stringify(ser));
  const back = m.deserializeDryingRacks(ser);
  check('save: deserialize round-trip',
    back.length === 2 && back[0].slots.length === 2 && back[0].slots[0].foodId === 'salted_meat'
    && back[0].slots[0].progress === 34.7 && back[0].zone === 'hoang-cau', JSON.stringify(back));
  check('save: deserialize lọc món lạ + kẹp % khô + kẹp 4 ô',
    (() => {
      const d = m.deserializeDryingRacks([{ x: 0, z: 0, zone: 'hoang-cau', slots: [
        { foodId: 'raw_meat', progress: 50 }, { foodId: 'cabbage', progress: 150 },
        { foodId: 'carrot', progress: -5 }, { foodId: 'potato', progress: 10 },
        { foodId: 'tomato', progress: 10 }, { foodId: 'berries', progress: 10 },
      ] }]);
      return d.length === 1 && d[0].slots.length === 4 && d[0].slots[0].foodId === 'cabbage'
        && d[0].slots[0].progress === 100 && d[0].slots[1].progress === 0;
    })(), '');
  check('save: deserialize đầu vào hỏng -> []',
    m.deserializeDryingRacks(null).length === 0 && m.deserializeDryingRacks({}).length === 0
    && m.deserializeDryingRacks([{ x: 'a', z: 0, zone: 'hoang-cau' }]).length === 0, '');
  m.registerPreserveSave();
  const assembled = m.assembleSave({
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 5, nowAbsMin: 7200,
    preserve: { racks: () => sample, setRacks: () => {} },
  });
  check('save: assemble dryingRacks giữ món + % khô',
    Array.isArray(assembled.dryingRacks) && assembled.dryingRacks.length === 2
    && assembled.dryingRacks[0].slots.length === 2 && assembled.dryingRacks[0].slots[0].progress === 34.7,
    JSON.stringify(assembled.dryingRacks));
  let restored = null;
  m.restoreSave({ dryingRacks: [{ x: 1, z: 2, zone: 'hoang-cau', slots: [{ foodId: 'cabbage', progress: 100 }] }] }, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 5, nowAbsMin: 7200,
    preserve: { racks: () => [], setRacks: (v) => { restored = v; } },
  }, 'main');
  check('save: restore đọc lại giá + món khô xong',
    restored !== null && restored.length === 1 && restored[0].slots.length === 1
    && restored[0].slots[0].foodId === 'cabbage' && restored[0].slots[0].progress === 100, JSON.stringify(restored));
  let restoredOld = null;
  m.restoreSave({}, {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 5, nowAbsMin: 7200,
    preserve: { racks: () => [], setRacks: (v) => { restoredOld = v; } },
  }, 'main');
  check('save: save cũ thiếu dryingRacks -> bắt đầu từ 0 giá',
    restoredOld !== null && restoredOld.length === 0, JSON.stringify(restoredOld));
  check('save: fragment id preserve + key dryingRacks',
    m.saveFragmentIds().includes('preserve') && m.saveFragmentKeys().includes('dryingRacks'), '');
}

// --- 11. Hourly registry (thật) ------------------------------------------------------
{
  m.registerPreserveHourly();
  check('hourly: registry có block preserve', m.hourlyEntryIds().includes('preserve'), JSON.stringify(m.hourlyEntryIds()));
  // Chạy block thật qua dispatcher với mock host: 12:00 nắng khô
  // rau 99 -> 100 (toast khô xong), 03:00 rng 0 phá giá.
  const rack = m.newDryingRack3D(0, 0, 'hoang-cau');
  rack.slots.push({ foodId: 'cabbage', progress: 99 });
  const toasts = [];
  const host = {
    racks: () => [rack], zone: () => 'hoang-cau', raining: () => false,
    zombiesNear: () => 0, rng: () => 0.5,
  };
  const base = { day: 1, hour: 12, prevAbsMin: 720, nowAbsMin: 780, zoneSlug: 'hoang-cau', px: 0, pz: 0,
    countItem: () => 0, removeItem: () => {}, itemName: (id) => id, toast: (t) => toasts.push(t), save: () => {}, preserve: host };
  m.runHourlyCallbacks(base);
  check('hourly: dispatcher 12:00 khô xong bắp cải + toast',
    rack.slots[0].progress === 100 && toasts.some((t) => t.includes('khô xong')), JSON.stringify(toasts));
  rack.slots[0].progress = 50;
  const host2 = { ...host, rng: () => 0 };
  m.runHourlyCallbacks({ ...base, hour: 3, prevAbsMin: 120, nowAbsMin: 180, preserve: host2 });
  check('hourly: dispatcher 03:00 rng 0 phá mất bắp cải + toast',
    rack.slots.length === 0 && toasts.some((t) => t.includes('lấy mất')), JSON.stringify(toasts));
}

// --- 12. [E] registry thật + mock host -----------------------------------------------
{
  m.clearInteracts();
  m.registerPreserveInteracts();
  check('interact: 1 entry drying-rack priority 86',
    m.interactEntries().length === 1 && m.interactEntries()[0].id === 'drying-rack'
    && m.interactEntries()[0].priority === 86 && m.interactEntries()[0].group === 'placed',
    JSON.stringify(m.interactEntries().map((e) => [e.id, e.priority])));
  const mkHost = (rack, bag) => {
    const w = { bag, toasts: [], changed: 0, xp: 0, placed: [] };
    return {
      w,
      host: {
        nearestRack: () => rack,
        digSpot: () => ({ x: 1, z: 1 }),
        placeCheck: () => ({ ok: true }),
        placeRack: (x, z) => { w.placed.push([x, z]); },
        rackChanged: () => { w.changed++; },
        itemName: (id) => id,
        removeItem: (id, qty) => { const n = w.bag.get(id) ?? 0; if (n < qty) return false; w.bag.set(id, n - qty); return true; },
        addItem: (id, qty) => { w.bag.set(id, (w.bag.get(id) ?? 0) + qty); return true; },
        addSurvivalXp: (n) => { w.xp += n; },
        chime: () => {},
        toast: (t) => w.toasts.push(t),
        persist: () => {},
        blocked: () => false,
        zoneSlug: () => 'hoang-cau',
      },
    };
  };
  const baseCtx = { px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0, fishing: null, shiftHeld: false, countItem: () => 0 };
  // Không có giá + không cầm giá -> không khớp.
  {
    const { host } = mkHost(null, new Map());
    check('interact: không giá, không cầm giá -> không khớp',
      m.resolveInteract({ ...baseCtx, preserve: host }) === null, '');
  }
  // Cầm giá -> khớp đặt giá, [E] đặt xuống.
  {
    const { w, host } = mkHost(null, new Map([['drying_rack', 1]]));
    const ctx = { ...baseCtx, countItem: (id) => w.bag.get(id) ?? 0, preserve: host };
    const resolved = m.resolveInteract(ctx);
    check('interact: cầm giá -> drying-rack-place', resolved !== null && resolved.target.id === 'drying-rack-place', JSON.stringify(resolved?.target));
    check('interact: prompt đặt giá ngoài trời', m.interactPrompt(ctx).includes('Đặt giá phơi'), m.interactPrompt(ctx));
    resolved.entry.act(resolved.target, ctx);
    check('interact: [E] đặt giá -> trừ 1 giá khỏi túi, gọi placeRack, +10 XP',
      w.bag.get('drying_rack') === 0 && w.placed.length === 1 && w.xp === 10, JSON.stringify(w));
  }
  // Đặt giá hỏng (trong nhà) -> toast lý do, không trừ giá.
  {
    const { w, host } = mkHost(null, new Map([['drying_rack', 1]]));
    host.placeCheck = () => ({ ok: false, reason: 'Giá phơi phải đặt ngoài trời mới có nắng!' });
    const ctx = { ...baseCtx, countItem: (id) => w.bag.get(id) ?? 0, preserve: host };
    const resolved = m.resolveInteract(ctx);
    resolved.entry.act(resolved.target, ctx);
    check('interact: đặt giá trong nhà -> toast lý do, túi giữ nguyên 1 giá',
      w.bag.get('drying_rack') === 1 && w.placed.length === 0 && w.toasts.some((t) => t.includes('ngoài trời')), JSON.stringify(w.toasts));
  }
  // Treo thịt muối lên giá trống.
  {
    const rack = m.newDryingRack3D(0, 0, 'hoang-cau');
    const { w, host } = mkHost(rack, new Map([['salted_meat', 1]]));
    const ctx = { ...baseCtx, countItem: (id) => w.bag.get(id) ?? 0, preserve: host };
    const resolved = m.resolveInteract(ctx);
    check('interact: có giá gần -> drying-rack', resolved !== null && resolved.entry.id === 'drying-rack', JSON.stringify(resolved?.target));
    check('interact: prompt hiện món đang phơi / gợi ý treo', m.interactPrompt(ctx).includes('Treo đồ'), m.interactPrompt(ctx));
    resolved.entry.act(resolved.target, ctx);
    check('interact: [E] treo thịt muối -> túi hết, giá 1 ô 0%',
      w.bag.get('salted_meat') === 0 && rack.slots.length === 1 && rack.slots[0].progress === 0, JSON.stringify(rack.slots));
  }
  // Thu hoạch món khô xong (túi đủ chỗ) + treo thêm cùng 1 lần [E].
  {
    const rack = m.newDryingRack3D(0, 0, 'hoang-cau');
    rack.slots.push({ foodId: 'cabbage', progress: 100 }, { foodId: 'salted_meat', progress: 40 });
    const { w, host } = mkHost(rack, new Map([['berries', 1]]));
    const ctx = { ...baseCtx, countItem: (id) => w.bag.get(id) ?? 0, preserve: host };
    const resolved = m.resolveInteract(ctx);
    resolved.entry.act(resolved.target, ctx);
    check('interact: [E] thu rau khô + treo quả dại cùng lúc',
      w.bag.get('dried_veg') === 1 && w.bag.get('berries') === 0 && rack.slots.length === 2
      && rack.slots[0].foodId === 'salted_meat' && rack.slots[1].foodId === 'berries', JSON.stringify(rack.slots));
  }
  // Túi đầy khi thu hoạch -> đồ khô hoàn lại giá, toast báo đầy.
  {
    const rack = m.newDryingRack3D(0, 0, 'hoang-cau');
    rack.slots.push({ foodId: 'cabbage', progress: 100 });
    const { w, host } = mkHost(rack, new Map());
    host.addItem = () => false;
    const ctx = { ...baseCtx, countItem: () => 0, preserve: host };
    const resolved = m.resolveInteract(ctx);
    resolved.entry.act(resolved.target, ctx);
    check('interact: túi đầy -> món khô hoàn lại giá (100%), toast báo túi quá nặng',
      rack.slots.length === 1 && rack.slots[0].progress === 100 && w.toasts.some((t) => t.includes('Túi quá nặng')), JSON.stringify(w.toasts));
  }
  // Giá đầy 4 món chưa khô + túi không có món treo -> toast báo đầy.
  {
    const rack = m.newDryingRack3D(0, 0, 'hoang-cau');
    for (const id of ['cabbage', 'carrot', 'potato', 'tomato']) rack.slots.push({ foodId: id, progress: 10 });
    const { w, host } = mkHost(rack, new Map());
    const ctx = { ...baseCtx, countItem: () => 0, preserve: host };
    const resolved = m.resolveInteract(ctx);
    resolved.entry.act(resolved.target, ctx);
    check('interact: giá đầy 4 món chưa khô -> toast báo đầy',
      rack.slots.length === 4 && w.toasts.some((t) => t.includes('đã đầy 4 món')), JSON.stringify(w.toasts));
  }
  // Thiếu host -> không resolve; đăng ký trùng phải throw.
  check('interact: thiếu host preserve thì không resolve', m.resolveInteract({ ...baseCtx }) === null, '');
  let threw = false;
  try { m.registerPreserveInteracts(); } catch { threw = true; }
  check('interact: đăng ký trùng drying-rack phải throw', threw, '');
}

// --- 13. Tĩnh: wiring vào main3d / cooking / loot / trader / market / README --------
check('wiring: main3d import preserve3d', main3d.includes("from './preserve3d'"), '');
check('wiring: main3d ITEMS có đủ 9 món mới (muối, giá, 2 muối, 5 khô)',
  main3d.includes("salt: { id: 'salt'") && main3d.includes("drying_rack: { id: 'drying_rack'")
  && main3d.includes("salted_meat: { id: 'salted_meat'") && main3d.includes("salted_fish: { id: 'salted_fish'")
  && main3d.includes("dried_meat: { id: 'dried_meat'") && main3d.includes("dried_fish: { id: 'dried_fish'")
  && main3d.includes("dried_veg: { id: 'dried_veg'") && main3d.includes("dried_berries: { id: 'dried_berries'")
  && main3d.includes("dried_mushroom: { id: 'dried_mushroom'"), '');
check('wiring: main3d ăn thịt/cá muối qua saltedEat3D + ăn đồ khô qua DRIED_EAT_3D',
  main3d.includes("saltedEat3D(stage, Math.random)") && main3d.includes("id in DRIED_EAT_3D"), '');
check('wiring: main3d có state dryingRacks + rackVersion + refreshRackVisuals',
  main3d.includes('let dryingRacks: DryingRack3D[] = []') && main3d.includes('let rackVersion = 0')
  && main3d.includes('function refreshRackVisuals()') && main3d.includes('refreshRackVisuals();'), '');
check('wiring: main3d Sim gắn dryingRacks + rackVersion',
  main3d.includes('get dryingRacks() { return dryingRacks; }') && main3d.includes('get rackVersion() { return rackVersion; }'), '');
check('wiring: main3d placementWorld có rackNear', main3d.includes('rackNear: (x, z, r) => dryingRacks.some'), '');
check('wiring: main3d preserveHost + buildInteractCtx gắn preserve',
  main3d.includes('const preserveHost: PreserveInteractHost') && main3d.includes('preserve: preserveHost'), '');
check('wiring: main3d registerPreserveInteracts sau registerBoilWaterInteracts',
  main3d.indexOf('registerBoilWaterInteracts();') < main3d.indexOf('registerPreserveInteracts();'), '');
check('wiring: main3d registerPreserveHourly sau registerMarketHourly',
  main3d.indexOf('registerMarketHourly();') < main3d.indexOf('registerPreserveHourly();'), '');
check('wiring: main3d registerPreserveSave sau registerMarketSave',
  main3d.indexOf('registerMarketSave();') < main3d.indexOf('registerPreserveSave();'), '');
check('wiring: main3d buildHourlyCtx gắn preserve host',
  main3d.includes('preserve: preserveHourlyHost'), '');
check('wiring: main3d buildSaveCtx gắn preserve host',
  main3d.includes('preserve: preserveSaveHost'), '');
check('wiring: main3d [C] có 3 công thức giá/ướp muối + danh sách giá',
  main3d.includes("id: 'drying_rack', name: '☀️ Giá phơi'") && main3d.includes("id: 'salted_meat', name: '🧂 Ướp muối Thịt tươi'")
  && main3d.includes("id: 'salted_fish', name: '🧂 Ướp muối Cá tươi'") && main3d.includes('rackListHtml'), '');
check('wiring: main3d [C] click chế giá/ướp muối trừ đúng nguyên liệu',
  main3d.includes("id === 'drying_rack' && canCraftDryingRack") && main3d.includes("id === 'salted_meat' && countItem('raw_meat') >= 1")
  && main3d.includes("id === 'salted_fish' && countItem('fish') >= 1"), '');
check('wiring: main3d HUD env có preserveHudText', main3d.includes('preserveHudText(dryingRacks, state.zoneSlug)'), '');
check('wiring: main3d loadZone refresh giá + new game reset giá',
  main3d.includes('refreshRackVisuals();') && main3d.includes('dryingRacks = [];'), '');
check('wiring: cooking3d SPOIL salted 4 ngày', cookingSrc.includes('salted_meat: 4') && cookingSrc.includes('salted_fish: 4'), '');
check('wiring: loot3d bếp có muối 12%', lootSrc.includes("if (hit(0.12)) push('salt', 1);"), '');
check('wiring: trader3d stock có muối + giá muối/đồ muối/đồ khô',
  traderSrc.includes("salt: { min: 1, max: 3, step: 1 }") && traderSrc.includes('salt: 4')
  && traderSrc.includes('salted_meat: 12') && traderSrc.includes('dried_meat: 20'), '');
check('wiring: market3d stock có muối', marketSrc.includes("salt: { min: 2, max: 4, step: 1 }"), '');
check('wiring: clock3d HourlyCtx có preserve host', clockSrc.includes('preserve?: PreserveHourlyHost'), '');
check('wiring: save3d SaveCtx có preserve host', saveSrc.includes('preserve?: PreserveSaveHost'), '');
check('wiring: sim3d Sim có dryingRacks + rackVersion',
  simSrc.includes('readonly dryingRacks: DryingRack3D[]') && simSrc.includes('rackVersion: number'), '');
check('wiring: interact3d InteractCtx có preserve host', interactSrc.includes('preserve?: PreserveInteractHost'), '');
check('wiring: check_all đăng ký check_preserve3d', checkAll.includes('check_preserve3d.mjs'), '');
check('wiring: check_clock3d pin preserve sau blackmarket, trước zombiepop',
  checkClock.includes("'market', 'blackmarket', 'preserve', 'zombiepop'") || checkClock.includes("'Market', 'BlackMarket', 'Preserve', 'ZombiePop'"), '');
check('wiring: check_save3d pin preserve cuối fragment',
  checkSave.includes("'skillbooks', 'market', 'blackmarket', 'preserve'") || checkSave.includes("'market', 'blackmarket', 'preserve'"), '');
check('wiring: check_prompt3d có drying-rack 86', checkPrompt.includes("['drying-rack', 86]"), '');
check('wiring: check_content3d pin 207 món', checkContent.includes('207'), '');
check('wiring: check_autotest3d pin 30 test', checkAutotest.includes('30'), '');
check('wiring: README 207 món + 38 công thức + mục phơi khô',
  readme.includes('207 món') && readme.includes('38 công thức') && readme.includes('phơi khô'), '');

console.log(`\npreserve3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
