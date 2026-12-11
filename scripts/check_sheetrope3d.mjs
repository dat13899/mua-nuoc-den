// Sheet rope 3D check: dây thừng ga + leo cửa sổ tầng trên, theo
// chuẩn Project Zomboid B42 (1 Sheet -> 1 Sheet Rope; gắn cần Búa +
// 1 Đinh ở cửa sổ tầng trên không chắn ván; 1 dây/tầng; zombie
// không leo dây được). Module thuần sheetrope3d.ts — entry [E]
// 'sheet-rope' (priority 54), save field `sheetRopes` optional.
// Pure-module tests via esbuild bundle (mẫu check_worldsim3d.mjs),
// drive cả entry registry thật bằng mock host.
// Run: node scripts/check_sheetrope3d.mjs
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

const src = readFileSync('src/renderer3d/sheetrope3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const hideSrc = readFileSync('src/renderer3d/hidecraft3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');

// --- 0. Tĩnh: module thuần + nối dây main3d -------------------------------
check('sheetrope3d: no three import', !/from\s+['"]three['"]/.test(src), 'imports three');
check('sheetrope3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('sheetrope3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('sheetrope3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('sheetrope3d: exports trySheetRopeInteract3D + register fns',
  src.includes('export function trySheetRopeInteract3D') && src.includes('export function registerSheetRopeInteracts')
  && src.includes('export function registerSheetRopeSave'), 'missing export');
check('main3d: imports sheetrope3d', main3d.includes("from './sheetrope3d'"), 'no import');
check('main3d: holds sheetRopes store', main3d.includes('let sheetRopes: SheetRopeAttachment[] = [];'), 'no store');
check('main3d: binds sheetRopeHost + adds to ctx',
  main3d.includes('const sheetRopeHost: SheetRopeInteractHost') && main3d.includes('sheetRope: sheetRopeHost,'), 'no host');
check('main3d: registers sheet-rope entry at boot', main3d.includes('registerSheetRopeInteracts();'), 'no register');
check('main3d: registers sheetRopes save fragment', main3d.includes('registerSheetRopeSave();'), 'no save register');
check('main3d: ITEMS has sheet_rope (0.5 kg)',
  main3d.includes("sheet_rope: { id: 'sheet_rope'") && main3d.includes('weight: 0.5'), 'no item');
check('hidecraft: sheet_rope recipe is 1 cloth, skill 1, xp 15',
  hideSrc.includes("id: 'sheet_rope'") && hideSrc.includes("ingredients: [[{ id: 'cloth', qty: 1 }]]")
  && hideSrc.includes('skillLevel: 1') && hideSrc.includes('xp: 15'), 'no recipe');
check('autotest: sheetrope test registered',
  autoSrc.includes("'sheetrope'") && autoSrc.includes('sheetrope: () => this.autotestSheetrope()')
  && autoSrc.includes('async autotestSheetrope('), 'no autotest');

// --- 1. Bundle + mock world -------------------------------------------------
const outDir = tmpdir();
const outFile = join(outDir, `sheetrope-check-${process.pid}.mjs`);
buildSync({
  entryPoints: ['scripts/check-sheetrope3d-entry.ts'],
  bundle: true, format: 'esm', platform: 'node', outfile: outFile, logLevel: 'silent',
});
const m = await import(pathToFileURL(outFile).href);

const SQUARE = [[0, 0], [10, 0], [10, 10], [0, 10]];

/** Mock world: nhà vuông 10x10, người chơi (5,5), cửa sổ đã vỡ. */
function mkWorld(o = {}) {
  const inv = new Map(Object.entries(o.inv ?? {}));
  const ropes = (o.ropes ?? []).map((r) => ({ ...r }));
  // Vị trí: trong nhà (5,5) mặc định; inside: false -> đứng ngoài
  // tường nam (5,-2). isInsideBuilding TÍNH TỪ VỊ TRÍ như game thật
  // (không phải cờ) — leo xuống phải đổi sang ngoài trời.
  const pos = o.inside === false ? { x: 5, z: -2 } : { x: 5, z: 5 };
  let floor = o.floor ?? 1;
  const toasts = [];
  const wounds = [];
  const house = {
    blocked: () => false,
    nearestWindow: () => ({ bIdx: 0, dist: 1 }),
    nearestStairwell: () => (o.stairwell ? { bIdx: 0, stair: { maxFloors: 2 }, d: 1 } : null),
    windowBars: () => o.bars ?? 0,
    windowSmashed: () => o.smashed ?? true,
    isInsideBuilding: () => pos.x > 0 && pos.x < 10 && pos.z > 0 && pos.z < 10,
    buildingPoly: () => SQUARE,
    isBlocked: () => false,
    setPlayerPos: (x, z) => { pos.x = x; pos.z = z; },
    emitNoise: () => {},
    toast: (s) => { toasts.push(s); },
    persist: () => {},
    syncHud: () => {},
    shardsCleared: () => o.cleared ?? true,
    addScratchWound: (p) => { wounds.push(p); },
    playHurt: () => {},
  };
  const sheetRope = {
    zoneSlug: () => 'hoang-cau',
    ropes: () => ropes,
    setRopes: (r) => { ropes.length = 0; ropes.push(...r); },
    applyFloor: (f) => { floor = f; },
    enterBuildingFloor: (bIdx, f, x, z) => {
      pos.x = x; pos.z = z; floor = f;
    },
    addItem: (id, q) => { inv.set(id, (inv.get(id) ?? 0) + q); return true; },
    removeItem: (id, q) => {
      const cur = inv.get(id) ?? 0;
      if (cur < q) return false;
      inv.set(id, cur - q);
      return true;
    },
  };
  const ctx = () => ({
    px: pos.x, pz: pos.z, floor, day: 1, gameMinutes: 540, nowMs: 0, fishing: null,
    shiftHeld: o.shift ?? false,
    countItem: (id) => inv.get(id) ?? 0,
    house, sheetRope,
  });
  return {
    inv, ropes, pos, toasts, wounds,
    get floor() { return floor; },
    set floor(f) { floor = f; },
    get inside() { return pos.x > 0 && pos.x < 10 && pos.z > 0 && pos.z < 10; },
    ctx,
  };
}

// --- 2. Pure helpers ---------------------------------------------------------
check('ropesNeededForFloor: tầng 2 cần 1, tầng 3 cần 2',
  m.ropesNeededForFloor(1) === 1 && m.ropesNeededForFloor(2) === 2, '');
check('ropeAt finds by zone+bIdx+floor',
  m.ropeAt([{ zone: 'hoang-cau', bIdx: 3, floor: 1, count: 1 }], 'hoang-cau', 3, 1)?.count === 1
  && m.ropeAt([{ zone: 'hoang-cau', bIdx: 3, floor: 1, count: 1 }], 'pho-co', 3, 1) === undefined, '');
check('highestReachableFloor: đủ dây mới tính (tầng 2 cần 2 dây)',
  m.highestReachableFloor([
    { zone: 'hoang-cau', bIdx: 0, floor: 1, count: 1 },
    { zone: 'hoang-cau', bIdx: 0, floor: 2, count: 1 },
  ], 'hoang-cau', 0) === 1
  && m.highestReachableFloor([
    { zone: 'hoang-cau', bIdx: 0, floor: 2, count: 2 },
  ], 'hoang-cau', 0) === 2
  && m.highestReachableFloor([], 'hoang-cau', 0) === 0, '');
check('mergeRopeSave: giữ hợp lệ, bỏ xấu/trùng/tầng ngoài 1..2/count 0',
  JSON.stringify(m.mergeRopeSave([], [
    { zone: 'hoang-cau', bIdx: 1, floor: 1, count: 1 },
    { zone: 'hoang-cau', bIdx: 1, floor: 1, count: 2 },
    { zone: 'hoang-cau', bIdx: 2, floor: 0, count: 1 },
    { zone: 'hoang-cau', bIdx: 3, floor: 3, count: 1 },
    { zone: 'hoang-cau', bIdx: 4, floor: 2, count: 0 },
    { zone: '', bIdx: 5, floor: 2, count: 2 },
    { bIdx: 'x', floor: 1, count: 1 },
  ], 'pho-co')) === JSON.stringify([
    { zone: 'hoang-cau', bIdx: 1, floor: 1, count: 1 },
    { zone: 'pho-co', bIdx: 5, floor: 2, count: 2 },
  ]), '');
check('mergeRopeSave: save cũ thiếu field giữ nguyên store',
  m.mergeRopeSave([{ zone: 'hoang-cau', bIdx: 1, floor: 1, count: 1 }], undefined, 'pho-co').length === 1, '');

// --- 3. Registry: entry thật qua mock ctx ------------------------------------
m.clearInteracts();
m.registerSheetRopeInteracts();
check('registry: 1 entry sheet-rope priority 54 group door radius 2.5',
  m.interactEntries().length === 1 && m.interactEntries()[0].id === 'sheet-rope'
  && m.interactEntries()[0].priority === 54 && m.interactEntries()[0].group === 'door'
  && m.interactEntries()[0].radius === 2.5, JSON.stringify(m.interactEntries().map((e) => e.id)));
{
  // Tầng trệt trong nhà: dây không làm gì (leo trệt thuộc entry cửa sổ).
  const w = mkWorld({ floor: 0, inv: { sheet_rope: 1, hammer: 1, nails: 2 } });
  check('ground floor inside: no rope action', m.resolveInteract(w.ctx()) === null
    && m.interactPrompt(w.ctx()) === '', '');
  // Tầng 2, không có dây trong túi, chưa gắn: không làm gì.
  const w2 = mkWorld({ floor: 1, inv: {} });
  check('floor 2, no rope in bag, none attached: null', m.resolveInteract(w2.ctx()) === null, '');
  // Tầng 2, có dây + búa + đinh: prompt gắn, [E] gắn tốn 1 dây + 1 đinh.
  const w3 = mkWorld({ floor: 1, inv: { sheet_rope: 2, hammer: 1, nails: 2 } });
  const p3 = m.interactPrompt(w3.ctx());
  check('floor 2 with rope+hammer+nails: attach prompt',
    p3.includes('Gắn dây thừng ga') && p3.includes('tầng 2'), p3);
  check('attach consumes 1 rope + 1 nail, creates attachment count 1',
    m.trySheetRopeInteract3D(w3.ctx()) === true && w3.ropes.length === 1
    && w3.ropes[0].count === 1 && w3.ropes[0].floor === 1
    && (w3.inv.get('sheet_rope') ?? 0) === 1 && (w3.inv.get('nails') ?? 0) === 1
    && w3.toasts.some((t) => t.includes('đủ 1/1 dây')), w3.toasts.join('|'));
  // Đủ dây (1/1): [E] leo xuống, KHÔNG gắn thêm — dây thừa ở tầng 2
  // vô nghĩa (đã đủ dài); gắn thêm chỉ có nghĩa khi chưa đủ (tầng 3,
  // xem block dưới).
  // Đủ dây: prompt leo xuống, [E] leo xuống đất (tầng 0, ngoài nhà).
  const p4 = m.interactPrompt(w3.ctx());
  check('enough rope: climb-down prompt', p4.includes('Leo dây thừng xuống đất'), p4);
  check('climb-down lands outside at floor 0',
    m.trySheetRopeInteract3D(w3.ctx()) === true && w3.floor === 0
    && (Math.abs(w3.pos.x - 5) > 1 || Math.abs(w3.pos.z - 5) > 1)
    && w3.toasts.some((t) => t.includes('xuống đất an toàn')), w3.toasts.join('|'));
  // Ngoài trời, dây đủ dài: prompt leo lên, [E] leo lên tầng 2 trong nhà.
  const p5 = m.interactPrompt(w3.ctx());
  check('outside with rope: climb-up prompt', p5.includes('Leo dây thừng lên tầng 2'), p5);
  check('climb-up returns inside at floor 1',
    m.trySheetRopeInteract3D(w3.ctx()) === true && w3.floor === 1 && w3.inside === true, '');
  // Shift+[E] trong nhà: thu dây về túi (cả 2 dây).
  const w4 = mkWorld({ floor: 1, shift: true, inv: {}, ropes: [{ zone: 'hoang-cau', bIdx: 0, floor: 1, count: 2 }] });
  check('shift+E inside: take-back prompt', m.interactPrompt(w4.ctx()).includes('Thu dây thừng ga (2 dây)'), m.interactPrompt(w4.ctx()));
  check('take-back returns 2 ropes, removes attachment',
    m.trySheetRopeInteract3D(w4.ctx()) === true && w4.ropes.length === 0
    && (w4.inv.get('sheet_rope') ?? 0) === 2, '');
}
{
  // Tầng 3 (floor 2) với 1 dây: chưa đủ — prompt gắn thêm, KHÔNG leo xuống.
  const w = mkWorld({ floor: 2, inv: { sheet_rope: 1, hammer: 1, nails: 1 },
    ropes: [{ zone: 'hoang-cau', bIdx: 0, floor: 2, count: 1 }] });
  const p = m.interactPrompt(w.ctx());
  check('floor 3 with 1/2 ropes: attach-more, not climb-down',
    p.includes('Gắn dây thừng ga') && p.includes('1/2 dây') && !p.includes('Leo dây thừng xuống'), p);
  check('floor 3 with 1/2 ropes: [E] attaches 2nd rope',
    m.trySheetRopeInteract3D(w.ctx()) === true && w.ropes[0].count === 2, '');
  check('floor 3 with 2/2 ropes: climb-down prompt now',
    m.interactPrompt(w.ctx()).includes('Leo dây thừng xuống đất'), '');
  // Ngoài trời, dây tầng 3 chỉ có 1: không leo lên được.
  const w2 = mkWorld({ floor: 0, inside: false, inv: {},
    ropes: [{ zone: 'hoang-cau', bIdx: 0, floor: 2, count: 1 }] });
  check('outside, floor-3 rope too short (1/2): no climb-up', m.resolveInteract(w2.ctx()) === null, '');
}
{
  // Gắn thiếu Búa: prompt báo thiếu, [E] toast mà không tốn dây/đinh.
  const w = mkWorld({ floor: 1, inv: { sheet_rope: 1, nails: 2 } });
  const p = m.interactPrompt(w.ctx());
  check('attach without hammer: prompt names the missing hammer',
    p.includes('Cần Búa trong túi'), p);
  check('attach without hammer: no rope/nail consumed',
    m.trySheetRopeInteract3D(w.ctx()) === true && w.ropes.length === 0
    && (w.inv.get('sheet_rope') ?? 0) === 1 && (w.inv.get('nails') ?? 0) === 2, '');
  // Gắn thiếu Đinh: tương tự.
  const w2 = mkWorld({ floor: 1, inv: { sheet_rope: 1, hammer: 1 } });
  check('attach without nails: prompt names the missing nail',
    m.interactPrompt(w2.ctx()).includes('Cần 1 Đinh trong túi'), '');
  // Cửa sổ có ván / kính chưa vỡ / đứng ở cầu thang: null (nhường entry khác).
  const w3 = mkWorld({ floor: 1, bars: 1, inv: { sheet_rope: 1, hammer: 1, nails: 1 } });
  check('barricaded window: no rope action', m.resolveInteract(w3.ctx()) === null, '');
  const w4 = mkWorld({ floor: 1, smashed: false, inv: { sheet_rope: 1, hammer: 1, nails: 1 } });
  check('unbroken glass: no rope action (smash first)', m.resolveInteract(w4.ctx()) === null, '');
  const w5 = mkWorld({ floor: 1, stairwell: true, inv: { sheet_rope: 1, hammer: 1, nails: 1 } });
  check('at stairwell: no rope action (stairs own [E])', m.resolveInteract(w5.ctx()) === null, '');
  // Shift+[E] ngoài trời: null (nhường entry cửa sổ leo qua tầng trệt).
  const w6 = mkWorld({ floor: 0, inside: false, shift: true, inv: {},
    ropes: [{ zone: 'hoang-cau', bIdx: 0, floor: 1, count: 1 }] });
  check('shift+E outside: null (window entry owns ground climb)', m.resolveInteract(w6.ctx()) === null, '');
}
{
  // Cứa tay khi leo kính vỡ chưa dọn (stub Math.random: 0.01 -> cứa, 0.99 -> không).
  const realRandom = Math.random;
  const w = mkWorld({ floor: 1, cleared: false, inv: { sheet_rope: 1, hammer: 1, nails: 1 },
    ropes: [{ zone: 'hoang-cau', bIdx: 0, floor: 1, count: 1 }] });
  Math.random = () => 0.01;
  m.trySheetRopeInteract3D(w.ctx());
  check('climb through uncleared shards can cut (rnd 0.01)', w.wounds.length === 1, String(w.wounds.length));
  Math.random = () => 0.99;
  const w2 = mkWorld({ floor: 1, cleared: false, inv: { sheet_rope: 1, hammer: 1, nails: 1 },
    ropes: [{ zone: 'hoang-cau', bIdx: 0, floor: 1, count: 1 }] });
  m.trySheetRopeInteract3D(w2.ctx());
  check('climb through uncleared shards safe at rnd 0.99', w2.wounds.length === 0, String(w2.wounds.length));
  Math.random = realRandom;
}

// --- 4. Save fragment round-trip ----------------------------------------------
{
  m.registerSheetRopeSave();
  check('save registry: sheetRopes fragment registered',
    m.saveFragmentIds().includes('sheetRopes') && m.saveFragmentKeys().includes('sheetRopes'),
    JSON.stringify(m.saveFragmentIds()));
  let store = [
    { zone: 'hoang-cau', bIdx: 7, floor: 2, count: 2 },
  ];
  const ctx = {
    zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 3, nowAbsMin: 5000,
    sheetRopes: { ropes: () => store, setRopes: (r) => { store = r; } },
  };
  const saved = m.assembleSave(ctx);
  check('save writes sheetRopes field',
    Array.isArray(saved.sheetRopes) && saved.sheetRopes.length === 1, JSON.stringify(saved.sheetRopes));
  store = [];
  m.restoreSave({ sheetRopes: saved.sheetRopes }, ctx, 'main');
  check('restore brings the rope back',
    store.length === 1 && store[0].bIdx === 7 && store[0].floor === 2 && store[0].count === 2, JSON.stringify(store));
  store = [{ zone: 'hoang-cau', bIdx: 7, floor: 2, count: 2 }];
  m.restoreSave({}, ctx, 'main');
  check('old save without sheetRopes keeps the store', store.length === 1, '');
}

console.log(`\nsheetrope3d: ${total - fail}/${total} checks passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
