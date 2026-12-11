// Loot đồ nhỏ trong nhà (đợt 23 interiorloot): đồ nhỏ (sách / bát đĩa /
// đèn bàn / chậu cây / cốc) đã bày trên mặt đồ kê từ đợt 16 nhưng CHỈ
// trang trí — nhìn được mà không lấy được. Việc này nối đồ nhỏ vào
// luật loot: entry [E] mới 'interiorprop' (priority 47, TRONG band
// container/cửa — đợt 24 đưa vào band, xem check_propband3d.mjs)
// tìm đồ nhỏ gần nhất trong 2,5m + lấy thẳng vào túi
// (1 món/đồ, không modal) + rebuild mesh của riêng nhà đó (plan trừ
// món đã lấy) + save món đã lấy theo nhà (fragment 'lootedProps'
// riêng, key tag zone như lootedContainers, không refill).
// Bảng kind→item (chỉ id thật trong catalog, không bịa item): books
// -> sách kỹ năng (60% sách theo kỹ năng / 40% sách thường, cùng tỉ
// lệ nhánh sách tủ kệ), plant -> 'seed_herbs', mug -> 'coffee';
// dishes -> roll 50/50 'bowl'/'plate', lamp -> 'bulb' (đợt 26 —
// catalog đã có 3 item mới, 5/5 loại loot được).
// Fail-on-old: FAILS on master dd653527 (no interiorloot3d.ts).
// Run: node scripts/check_interiorloot3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';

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

const out = join(tmpdir(), 'check-interiorloot3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-interiorloot3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/interiorloot3d.ts', 'utf8');
const interiorSrc = readFileSync('src/renderer3d/interior3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkInteract = readFileSync('scripts/check_interact3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

// --- 0. Tĩnh: module thuần, không mesh mới -------------------------------
check('interiorloot3d: no three import', !/from\s+['"]three['"]/.test(lootSrc), 'imports three');
check('interiorloot3d: no document usage', !/\bdocument\./.test(lootSrc), 'touches document');
check('interiorloot3d: no window usage', !/\bwindow\./.test(lootSrc), 'touches window');
check('interiorloot3d: no mesh creation (no THREE. / scene.add — +0 draw call)',
  !/THREE\./.test(lootSrc) && !/scene\.add/.test(lootSrc), '');
check("interiorloot3d: entry VÀO band container/door (tieBreak: 'nearest' — đợt 24, xem check_propband3d.mjs)",
  /tieBreak:\s*'nearest'/.test(lootSrc), 'no tieBreak nearest');
const hostFn = sliceBetween(main3d, 'function findNearestInteriorProp', '\n}\n');
check('main3d findNearestInteriorProp: đọc plan từ interior đang active (act.props), không tính lại plan mỗi frame',
  hostFn.includes('interiorMgr.getActive()') && hostFn.includes('act.props') && !hostFn.includes('planInteriorProps'), '');
check('main3d findNearestInteriorProp: chỉ loại loot được + chưa lấy + trong tầm 2,5m',
  hostFn.includes('isLootablePropKind(prop.kind)') && hostFn.includes('lootedProps.has(') && hostFn.includes('INTERIOR_PROP_LOOT_REACH_M'), '');

// --- 1. Key + RNG gieo theo đồ -------------------------------------------
check("interiorPropKey('hoang-cau', 3, 0, 5) = 'hoang-cau:prop:3:0:5'",
  m.interiorPropKey('hoang-cau', 3, 0, 5) === 'hoang-cau:prop:3:0:5', m.interiorPropKey('hoang-cau', 3, 0, 5));
check('key 2 quận không đụng nhau',
  m.interiorPropKey('hoang-cau', 3, 0, 5) !== m.interiorPropKey('pho-co', 3, 0, 5), '');
check('key 2 tầng không đụng nhau',
  m.interiorPropKey('hoang-cau', 3, 0, 5) !== m.interiorPropKey('hoang-cau', 3, 1, 5), '');
check('key 2 đồ trong nhà không đụng nhau',
  m.interiorPropKey('hoang-cau', 3, 0, 5) !== m.interiorPropKey('hoang-cau', 3, 0, 6), '');
const draws = (key, n) => {
  const r = m.propRngForKey(key);
  const out = [];
  for (let i = 0; i < n; i++) out.push(r());
  return out;
};
const dA = draws('hoang-cau:prop:3:0:5', 10);
const dB = draws('hoang-cau:prop:3:0:5', 10);
const dC = draws('hoang-cau:prop:3:0:6', 10);
check('rng: cùng đồ -> cùng dãy (sách trên cùng 1 chồng luôn là cùng 1 quyển)',
  JSON.stringify(dA) === JSON.stringify(dB), '');
check('rng: đồ khác -> dãy khác (mỗi đồ roll riêng)', JSON.stringify(dA) !== JSON.stringify(dC), '');
check('rng: giá trị trong [0, 1)', dA.every((v) => v >= 0 && v < 1), '');

// --- 2. Bảng kind→item ----------------------------------------------------
check("books rnd 0.9 -> 'skill_book' (40% sách thường)",
  m.propItemId('books', () => 0.9) === 'skill_book', String(m.propItemId('books', () => 0.9)));
{
  const id = m.propItemId('books', () => 0.0);
  check("books rnd 0.0 -> sách theo kỹ năng (60% nhánh sách, id book_<skill>_<tier>)",
    typeof id === 'string' && id.startsWith('book_') && m.isSkillBookId(id), String(id));
}
check("plant -> 'seed_herbs'", m.propItemId('plant', () => 0.5) === 'seed_herbs', String(m.propItemId('plant', () => 0.5)));
check("mug -> 'coffee'", m.propItemId('mug', () => 0.5) === 'coffee', String(m.propItemId('mug', () => 0.5)));
check("dishes rnd 0.2 -> 'bowl' (50% bát)",
  m.propItemId('dishes', () => 0.2) === 'bowl', String(m.propItemId('dishes', () => 0.2)));
check("dishes rnd 0.8 -> 'plate' (50% đĩa)",
  m.propItemId('dishes', () => 0.8) === 'plate', String(m.propItemId('dishes', () => 0.8)));
check("lamp -> 'bulb' (đợt 26 port từ catalog 2D cũ — bóng đèn gia dụng, khác 'headlight_bulb' phụ tùng xe)",
  m.propItemId('lamp', () => 0.5) === 'bulb', String(m.propItemId('lamp', () => 0.5)));
check('isLootablePropKind: 5/5 loại loot được (đợt 26 — dishes/lamp vào sau khi catalog có bowl/plate/bulb)',
  m.isLootablePropKind('books') && m.isLootablePropKind('plant') && m.isLootablePropKind('mug')
  && m.isLootablePropKind('dishes') && m.isLootablePropKind('lamp'), '');
check("prompt books: '📖 [E] Lấy sách'", m.propPromptLabel('books') === '📖 [E] Lấy sách', String(m.propPromptLabel('books')));
check("prompt plant: '🌱 [E] Lấy hạt giống'", m.propPromptLabel('plant') === '🌱 [E] Lấy hạt giống', String(m.propPromptLabel('plant')));
check("prompt mug: '☕ [E] Lấy cốc cà-phê'", m.propPromptLabel('mug') === '☕ [E] Lấy cốc cà-phê', String(m.propPromptLabel('mug')));
check("prompt dishes: '🍽️ [E] Lấy bát đĩa'", m.propPromptLabel('dishes') === '🍽️ [E] Lấy bát đĩa', String(m.propPromptLabel('dishes')));
check("prompt lamp: '💡 [E] Lấy bóng đèn'", m.propPromptLabel('lamp') === '💡 [E] Lấy bóng đèn', String(m.propPromptLabel('lamp')));
// Monte Carlo: sách 60% theo kỹ năng / 40% sách thường.
{
  let skill = 0;
  const N = 2000;
  for (let i = 0; i < N; i++) {
    const id = m.propItemId('books', m.propRngForKey(`mc:books:${i}`));
    if (typeof id === 'string' && id.startsWith('book_')) skill++;
  }
  const r = skill / N;
  check(`books: ~60% sách theo kỹ năng (got ${(r * 100).toFixed(1)}%)`, r >= 0.55 && r <= 0.65, String(r));
}
// Determinism theo key: cùng key -> cùng item; 20 key khác nhau không ra cùng 1 quyển.
{
  const k = 'hoang-cau:prop:3:0:5';
  const a = m.propItemId('books', m.propRngForKey(k));
  const b = m.propItemId('books', m.propRngForKey(k));
  check('books: cùng key -> cùng item', a === b, `${a} vs ${b}`);
  const ids = new Set();
  for (let i = 0; i < 20; i++) ids.add(m.propItemId('books', m.propRngForKey(`det:books:${i}`)));
  check('books: 20 key khác nhau không ra cùng 1 quyển', ids.size > 1, `distinct=${ids.size}`);
}

// --- 3. buildInteriorPropsMesh: lọc món đã lấy ----------------------------
const boxPart = (x, z, kind = 'books') => ({ kind, x, z, dy: 0.02, rot: 0, w: 0.28, h: 0.045, d: 0.2, color: 0x8a3b2e });
const cylPart = (x, z, kind = 'dishes') => ({ kind, x, z, dy: 0.01, rot: 0, w: 0.26, h: 0.02, d: 0.26, r: 0.13, color: 0xe8e2d4 });
const vertsOf = (mesh) => (mesh ? mesh.geometry.getAttribute('position').count : 0);
{
  const oneBox = m.buildInteriorPropsMesh(
    [{ kind: 'books', on: 'f0', onKind: 'table', parts: [boxPart(0, 0)] }],
    new Set(), () => 'k0',
  );
  check('mesh 1 part hộp = 36 đỉnh (BoxGeometry non-indexed: 12 tri × 3)',
    vertsOf(oneBox) === 36, String(vertsOf(oneBox)));
  const oneCyl = m.buildInteriorPropsMesh(
    [{ kind: 'dishes', on: 'f0', onKind: 'table', parts: [cylPart(0, 0)] }],
    new Set(), () => 'k0',
  );
  check('mesh 1 part trụ 8 cạnh = 96 đỉnh (thân 48 + 2 nắp 48)',
    vertsOf(oneCyl) === 96, String(vertsOf(oneCyl)));
  check("mesh có tên 'interior-props'", oneBox?.name === 'interior-props', String(oneBox?.name));
}
{
  // 3 đồ: books (1 hộp = 36) + plant (3 part: 1 trụ 96 + 2 hộp 72) + mug (1 trụ 96) = 300 đỉnh.
  const plan = [
    { kind: 'books', on: 'f0', onKind: 'table', parts: [boxPart(0, 0, 'books')] },
    { kind: 'plant', on: 'f1', onKind: 'desk', parts: [cylPart(1, 0, 'plant'), boxPart(1, 0, 'plant'), boxPart(1, 0, 'plant')] },
    { kind: 'mug', on: 'f2', onKind: 'table', parts: [cylPart(2, 0, 'mug')] },
  ];
  const all = m.buildInteriorPropsMesh(plan, new Set(), (i) => `k${i}`);
  check('mesh 3 đồ = 300 đỉnh', vertsOf(all) === 300, String(vertsOf(all)));
  const noPlant = m.buildInteriorPropsMesh(plan, new Set(['k1']), (i) => `k${i}`);
  check('lấy chậu cây (168 đỉnh) -> mesh còn 132 đỉnh', vertsOf(noPlant) === 132, String(vertsOf(noPlant)));
  check("lấy hết 3 đồ -> mesh null (không còn đồ nào, không để lại mesh rỗng)",
    m.buildInteriorPropsMesh(plan, new Set(['k0', 'k1', 'k2']), (i) => `k${i}`) === null, '');
  check('plan rỗng -> mesh null', m.buildInteriorPropsMesh([], new Set(), () => 'k0') === null, '');
}

// --- 4. Manager: vào nhà + lấy đồ + vào lại (nhà tối thiểu) ---------------
{
  const mkMap = (n) => {
    const buildings = [];
    for (let i = 0; i < n; i++) {
      const x0 = (i % 6) * 30, z0 = Math.floor(i / 6) * 30;
      buildings.push({
        poly: [[x0, z0], [x0 + 12, z0], [x0 + 12, z0 + 9], [x0, z0 + 9], [x0, z0]],
        h: 6, cat: 'residential', type: 'house', name: '',
      });
    }
    return { buildings, roads: [] };
  };
  const map = mkMap(24);
  const mgr = new m.Interior3DManager(new THREE.Scene());
  // Tìm nhà có đồ loot được trên bàn/giường (không phải tủ — để
  // [E] không bị entry container cướp trong autotest).
  let target = null;
  for (let i = 0; i < map.buildings.length && !target; i++) {
    const furn = mgr.getInterior(map, i, 0).furniture;
    const props = m.planInteriorProps(furn, m.interiorSeedForFloor(i, 0));
    for (let pi = 0; pi < props.length; pi++) {
      const p = props[pi];
      if (!m.isLootablePropKind(p.kind)) continue;
      if (p.onKind !== 'table' && p.onKind !== 'bed') continue;
      target = { bIdx: i, propIdx: pi, kind: p.kind };
      break;
    }
  }
  check('tìm được nhà có đồ loot được trên bàn/giường (nhà tối thiểu 24 nhà)',
    target !== null, String(target && `${target.bIdx}:${target.propIdx}:${target.kind}`));
  if (target) {
    const { bIdx, propIdx, kind } = target;
    mgr.setActiveBuilding(map, bIdx, 0, 'hoang-cau');
    const act = mgr.getActive();
    check('vào nhà: active đúng bIdx + plan đồ lưu trên ActiveInterior3D',
      !!act && act.bIdx === bIdx && Array.isArray(act.props) && act.props.length > 0, String(act?.bIdx));
    const meshVerts = () => {
      const a = mgr.getActive();
      if (!a) return -1;
      let mesh = null;
      a.group.traverse((o) => { if (o.name === 'interior-props') mesh = o; });
      return mesh ? mesh.geometry.getAttribute('position').count : 0;
    };
    const meshCount = () => {
      const a = mgr.getActive();
      if (!a) return -1;
      let n = 0;
      a.group.traverse((o) => { if (o.name === 'interior-props') n++; });
      return n;
    };
    const vBefore = meshVerts();
    check('vào nhà: có đúng 1 mesh interior-props, có đỉnh', meshCount() === 1 && vBefore > 0, `${meshCount()} mesh, ${vBefore} verts`);
    const key = m.interiorPropKey('hoang-cau', bIdx, 0, propIdx);
    mgr.markPropLooted(key);
    check('markPropLooted: key vào lootedProps', mgr.lootedProps.has(key), '');
    const vAfter = meshVerts();
    check('lấy 1 đồ: mesh nhà đó vơi đỉnh (rebuild chỉ nhà này)',
      vAfter > 0 && vAfter < vBefore, `${vBefore} -> ${vAfter}`);
    check('lấy 1 đồ: vẫn đúng 1 mesh interior-props (không nhân mesh)', meshCount() === 1, String(meshCount()));
    // Vào lại nhà (null rồi vào lại): đồ đã lấy vẫn mất.
    mgr.setActiveBuilding(map, null);
    check('ra khỏi nhà: active null', mgr.getActive() === null, '');
    mgr.setActiveBuilding(map, bIdx, 0, 'hoang-cau');
    check('vào lại nhà: mesh vẫn vơi như sau khi lấy (tôn trọng lootedProps)',
      meshVerts() === vAfter, String(meshVerts()));
    // Tầng khác không bị ảnh hưởng: key tầng 1 khác tầng 0.
    check('key tầng 1 khác tầng 0 (đồ tầng trên không mất theo)',
      m.interiorPropKey('hoang-cau', bIdx, 1, propIdx) !== key, '');
    // reset(true) xóa lootedProps (nhân vật mới); reset(false) giữ.
    mgr.reset(false);
    check('reset(false): giữ lootedProps', mgr.lootedProps.has(key), '');
    mgr.reset(true);
    check('reset(true): xóa lootedProps (nhân vật mới)', !mgr.lootedProps.has(key), '');
    mgr.setActiveBuilding(map, bIdx, 0, 'hoang-cau');
    check('sau reset(true) + vào lại: mesh đầy lại như ban đầu',
      meshVerts() === vBefore, `${meshVerts()} vs ${vBefore}`);
  }
}

// --- 5. Save fragment 'lootedProps': round-trip qua registry ---------------
{
  m.registerLootedPropsSave();
  check("fragment 'lootedProps' đã đăng ký", m.saveFragmentIds().includes('lootedProps'), JSON.stringify(m.saveFragmentIds()));
  const hostA = { keys: new Set(['hoang-cau:prop:3:0:5', 'pho-co:prop:1:0:0']), all() { return [...this.keys]; }, add(k) { this.keys.add(k); } };
  const ctxA = { zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 1, nowAbsMin: 0, lootedProps: hostA };
  const payload = m.assembleSave(ctxA);
  check("assembleSave: payload có lootedProps = 2 key",
    Array.isArray(payload.lootedProps) && payload.lootedProps.length === 2
    && payload.lootedProps.includes('hoang-cau:prop:3:0:5'), JSON.stringify(payload.lootedProps));
  const hostB = { keys: new Set(), all() { return [...this.keys]; }, add(k) { this.keys.add(k); } };
  const ctxB = { zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 1, nowAbsMin: 0, lootedProps: hostB };
  m.restoreSave(payload, ctxB, 'main');
  check('restoreSave: host mới nhận đủ 2 key',
    hostB.keys.has('hoang-cau:prop:3:0:5') && hostB.keys.has('pho-co:prop:1:0:0'), JSON.stringify([...hostB.keys]));
  // Save cũ (không có field) -> rỗng, không crash; junk bị loại.
  const hostC = { keys: new Set(), all() { return [...this.keys]; }, add(k) { this.keys.add(k); } };
  m.restoreSave({}, { zoneSlug: 'hoang-cau', saveZone: 'hoang-cau', day: 1, nowAbsMin: 0, lootedProps: hostC }, 'main');
  check('save cũ (không có lootedProps): restore rỗng, không crash', hostC.keys.size === 0, String(hostC.keys.size));
  check('parseLootedProps: loại junk (số, rỗng, null) chỉ giữ chuỗi hợp lệ',
    JSON.stringify(m.parseLootedProps(['a:b', 42, '', null, 'c:d'])) === JSON.stringify(['a:b', 'c:d']),
    JSON.stringify(m.parseLootedProps(['a:b', 42, '', null, 'c:d'])));

  check("parseLootedProps: không phải array -> []",
    JSON.stringify(m.parseLootedProps('nope')) === '[]' && JSON.stringify(m.parseLootedProps(undefined)) === '[]', '');
}

// --- 6. Registry [E]: priority 52 trống, wiring ---------------------------
const allSrc = readdirSync('src/renderer3d').filter((f) => f.endsWith('.ts'))
  .map((f) => readFileSync(`src/renderer3d/${f}`, 'utf8')).join('\n');
const priLiterals = [...allSrc.matchAll(/priority:\s*(\d+)/g)].map((x) => Number(x[1]));
const pri47literal = priLiterals.filter((p) => p === 47).length;
check('priority 47 không bị entry nào khác dùng literal (chỉ interiorprop qua const INTERIOR_PROP_LOOT_PRIORITY = 47)',
  pri47literal === 0 && /export const INTERIOR_PROP_LOOT_PRIORITY = 47/.test(lootSrc) && lootSrc.includes('priority: INTERIOR_PROP_LOOT_PRIORITY'), String(pri47literal));
check("entry 'interiorprop': id + group 'container' + radius 2.5",
  lootSrc.includes("id: 'interiorprop'") && lootSrc.includes("group: 'container'") && lootSrc.includes('radius: INTERIOR_PROP_LOOT_REACH_M'), '');
check('interiorloot3d: INTERIOR_PROP_LOOT_REACH_M = 2.5', m.INTERIOR_PROP_LOOT_REACH_M === 2.5, String(m.INTERIOR_PROP_LOOT_REACH_M));
check('interact3d: InteractCtx có host prop', interactSrc.includes('prop?: InteriorPropInteractHost'), '');
check('main3d: registerInteriorPropInteracts() ngay sau registerSupplyCrateInteracts(), trước registerDoorInteracts() (thứ tự đăng ký theo priority 45 -> 47 -> 50, trong band)',
  main3d.indexOf('registerInteriorPropInteracts();') > main3d.indexOf('registerSupplyCrateInteracts();') &&
  main3d.indexOf('registerInteriorPropInteracts();') < main3d.indexOf('registerDoorInteracts();'), '');
check('main3d: buildInteractCtx gắn prop host', main3d.includes('prop: propHost,'), '');
check('main3d: registerLootedPropsSave() ngay sau registerSearchedFurnSave()',
  main3d.indexOf('registerLootedPropsSave();') > main3d.indexOf('registerSearchedFurnSave();') &&
  main3d.indexOf('registerLootedPropsSave();') < main3d.indexOf('registerLootSave();'), '');
check('main3d: buildSaveCtx gắn lootedProps host', main3d.includes('lootedProps: lootedPropsSaveHost,'), '');
check('main3d: cả 3 chỗ setActiveBuilding đều truyền zone (key đồ không lệch quận)',
  (main3d.match(/setActiveBuilding\(currentMap, bIdx, 0, state\.zoneSlug\)/g) || []).length === 1 &&
  (main3d.match(/setActiveBuilding\(map, inB0, 0, state\.zoneSlug\)/g) || []).length === 1 &&
  (main3d.match(/setActiveBuilding\(currentMap, inB >= 0 \? inB : null, 0, state\.zoneSlug\)/g) || []).length === 1, '');
check('main3d: takeProp túi đầy thì trả null, không đánh dấu (addItem false -> return null)',
  sliceBetween(main3d, 'takeProp: (prop)', '\n  },\n};').includes('if (!addItem(itemId, 1)) return null;'), '');
check('interior3d: setActiveBuilding lưu plan đồ lên ActiveInterior3D (props)',
  interiorSrc.includes('props: InteriorProp[]') && interiorSrc.includes('this.active = { bIdx, floor: f, interior, group, furnMeshes, props };'), '');
check('interior3d: rebuildPropsMesh chỉ gỡ + dựng lại mesh interior-props của nhà đang hiện',
  interiorSrc.includes('rebuildPropsMesh()') && interiorSrc.includes("name === 'interior-props'"), '');
check('interior3d: reset(true) xóa lootedProps, reset(false) giữ',
  interiorSrc.includes('this.lootedProps.clear();'), '');

// --- 7. Wiring: check + autotest + README ----------------------------------
// Pin số script tự nhất quán (bài học gộp trunkloot: pin cứng stale khi
// thêm check mới — header phải bằng đúng số entry trong CHECKS).
const checksBlock = sliceBetween(checkAll, 'const CHECKS = [', '];');
const checksCount = (checksBlock.match(/'check_[^']+\.mjs'/g) || []).length;
const headerCount = Number((checkAll.match(/— (\d+) script,/) ?? [])[1]);
check('check_all đăng ký check_interiorloot3d.mjs', checkAll.includes('check_interiorloot3d.mjs'), 'not registered');
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerCount === checksCount && checksCount > 0, `header=${headerCount} checks=${checksCount}`);
check('check_autotest3d liệt kê interiorloot (test 124 — gộp thứ hai đợt 23, sau farmyield 123)',
  checkAutotest.includes("'interiorloot'"), '');
check('autotest interiorloot: AUTOTEST_NAMES có interiorloot (membership, không pin thứ tự đuôi)', autoSrc.includes("  'interiorloot',"), '');
check('autotest interiorloot: dispatch có interiorloot', autoSrc.includes('interiorloot: () => this.autotestInteriorloot()'), '');
check('autotest interiorloot: assert lấy đồ + mesh vơi + vào lại vẫn mất + drawCalls +0',
  autoSrc.includes('async autotestInteriorloot') && autoSrc.includes('lootedProps.has(key)') && autoSrc.includes('vertsAfter') && autoSrc.includes('drawCallsEst !== dcBefore'), '');
check('check_interact3d cập nhật danh sách register (có registerInteriorPropInteracts)',
  checkInteract.includes('registerInteriorPropInteracts();'), 'not updated');
check('README: có mục loot đồ nhỏ trong nhà', readme.includes('interiorloot') && readme.includes('check_interiorloot3d.mjs'), 'README not updated');

console.log(`\ninteriorloot3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
