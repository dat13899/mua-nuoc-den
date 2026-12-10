// Container có giới hạn cân kiểu Project Zomboid (UI đợt 7): tủ /
// thùng / xác có sức chứa theo loại (như cốp xe đã có) thay vì vô
// hạn; cất quá thì chỉ cất vừa chỗ còn trống, hết chỗ thì chặn +
// toast báo; pane [I] + modal loot [E] hiện dùng/tổng kg; đồ quá
// tải từ save cũ vẫn đọc được, chỉ chặn cất thêm.
// Fail-on-old: FAILS on master 08632ac (no containercap3d.ts).
// Run: node scripts/check_containercap3d.mjs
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

const out = join(tmpdir(), 'check-containercap3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-containercap3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const ccSrc = readFileSync('src/renderer3d/containercap3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const itemsSrc = readFileSync('src/items.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkInv2Pane = readFileSync('scripts/check_inventory2pane3d.mjs', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const store = section(main3d, 'function storeItemIntoContainer', 'function takeLootItemQtyFrom');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('containercap3d: no three import', !/from\s+['"]three['"]/.test(ccSrc), 'imports three');
check('containercap3d: no document usage', !/\bdocument\./.test(ccSrc), 'touches document');
check('containercap3d: no window usage', !/\bwindow\./.test(ccSrc), 'touches window');
check('containercap3d: exports capacity table + 4 helpers',
  typeof m.containerCapacityKg === 'function' && typeof m.containerWeight === 'function'
  && typeof m.containerFreeKg === 'function' && typeof m.containerFittingQty === 'function'
  && typeof m.CONTAINER_CAPACITY_KG === 'object' && typeof m.CONTAINER_DEFAULT_CAP_KG === 'number', '');

// --- 1. Bảng sức chứa ------------------------------------------------------
check('table: tủ lạnh 60 / tủ quần áo 50 / tủ bếp 40 / thùng tiếp tế 40 / kệ 30 / rương 30 / quầy 25 / bàn 20 / xác 20',
  m.CONTAINER_CAPACITY_KG.fridge === 60 && m.CONTAINER_CAPACITY_KG.wardrobe === 50
  && m.CONTAINER_CAPACITY_KG.cupboard === 40 && m.CONTAINER_CAPACITY_KG.supplydrop === 40
  && m.CONTAINER_CAPACITY_KG.shelf === 30 && m.CONTAINER_CAPACITY_KG.trunk === 30
  && m.CONTAINER_CAPACITY_KG.counter === 25 && m.CONTAINER_CAPACITY_KG.desk === 20
  && m.CONTAINER_CAPACITY_KG.corpse === 20, JSON.stringify(m.CONTAINER_CAPACITY_KG));
check('table: loại lạ fallback 30 (không bao giờ vô hạn)',
  m.containerCapacityKg('rocket') === 30 && m.CONTAINER_DEFAULT_CAP_KG === 30, '');
check('table: đủ 7 loại ContainerType trong items.ts (fridge/cupboard/wardrobe/shelf/counter/desk/trunk)',
  ['fridge', 'cupboard', 'wardrobe', 'shelf', 'counter', 'desk', 'trunk']
    .every((k) => m.CONTAINER_CAPACITY_KG[k] > 0)
  && itemsSrc.includes("export type ContainerType = 'fridge' | 'cupboard' | 'wardrobe' | 'shelf' | 'counter' | 'desk' | 'trunk'"), '');

// --- 2. Logic thuần --------------------------------------------------------
const wOf = (id) => ({ plank: 1, bandage: 0.1 })[id] ?? 0;
check('containerWeight: 2 ván + 3 băng = 2,3 kg',
  m.containerWeight([{ id: 'plank', qty: 2 }, { id: 'bandage', qty: 3 }], wOf) === 2.3, '');
check('containerFreeKg: bàn 20 kg đã có 18 kg ván thì còn 2 kg',
  m.containerFreeKg('desk', [{ id: 'plank', qty: 18 }], wOf) === 2, '');
check('containerFittingQty: vừa hết (bàn trống, 5 ván → 5)',
  m.containerFittingQty('desk', [], wOf, 'plank', 5) === 5, '');
check('containerFittingQty: một phần (bàn còn 2 kg, cất 5 ván → 2)',
  m.containerFittingQty('desk', [{ id: 'plank', qty: 18 }], wOf, 'plank', 5) === 2, '');
check('containerFittingQty: đầy (bàn đủ 20 kg, cất 1 ván → 0)',
  m.containerFittingQty('desk', [{ id: 'plank', qty: 20 }], wOf, 'plank', 1) === 0, '');
check('containerFittingQty: quá tải sẵn (bàn 25 kg, cất 1 ván → 0)',
  m.containerFittingQty('desk', [{ id: 'plank', qty: 25 }], wOf, 'plank', 1) === 0, '');
check('containerFittingQty: món 0 kg luôn vừa hết',
  m.containerFittingQty('desk', [{ id: 'plank', qty: 20 }], () => 0, 'ghost', 7) === 7, '');
check('containerFittingQty: qty 0 → 0',
  m.containerFittingQty('desk', [], wOf, 'plank', 0) === 0, '');

// --- 3. Wiring main3d ------------------------------------------------------
check('main3d: import containercap3d (capacity + fitting + weight)',
  main3d.includes("import { containerCapacityKg, containerFittingQty, containerWeight } from './containercap3d';"), '');
check('store: chặn cất khi hết chỗ (fitting <= 0 → toast đã đầy + return false)',
  store.includes('containerFittingQty(invLootTarget.lootKind')
  && store.includes('if (fitting <= 0)')
  && store.includes('đã đầy') && store.includes('không cất thêm được.'), '');
check('store: cất một phần khi vừa chỗ (fitting < qty → toast chỉ còn chỗ cho + qty = fitting)',
  store.includes('if (fitting < qty)')
  && store.includes('chỉ còn chỗ cho')
  && store.includes('qty = fitting'), '');
check('store: vẫn removeItem(id, qty) + gộp vào cache (pin cũ giữ nguyên)',
  store.includes('removeItem(id, qty)') && store.includes('containerLootCache.set(invLootTarget.key, items)'), '');
check('store: không stamp đã lục / không dọn container khi cất',
  !store.includes('stampContainerLooted') && !store.includes('cleanupEmptiedContainer'), '');
check('pane [I]: hiện dùng/tổng kg theo loại + báo quá tải từ save cũ',
  main3d.includes('containerCapacityKg(t.lootKind)')
  && main3d.includes('`${items.length} món · ${totalW.toFixed(1)} / ${cap} kg')
  && main3d.includes('(quá tải — chỉ cất thêm khi nhẹ hơn)')
  && !main3d.includes('không giới hạn cân'), '');
check('modal loot [E]: loot-sub hiện dùng/tổng kg như pane [I]',
  main3d.includes("document.getElementById('loot-sub')!")
  && main3d.includes('`${items.length} món · ${lootW.toFixed(1)} / ${lootCap} kg'), '');
check('index.html: modal loot có id loot-sub; 3d.html byte-identical',
  indexHtml.includes('<div class="modal-sub" id="loot-sub">') && indexHtml === html3d, '');

// --- 4. Autotest containercap (thứ 58) --------------------------------------
check('autotest: có test containercap (NAMES + dispatch + method)',
  autoSrc.includes("'containercap'") && autoSrc.includes('containercap: () => this.autotestContainercap()')
  && autoSrc.includes('async autotestContainercap()'), '');
check('autotest: test kiểm chặn khi đầy + cất một phần + save quá tải đọc lại được',
  autoSrc.includes('cất vào tủ đầy mà vẫn nhận đồ')
  && autoSrc.includes('chỉ còn chỗ cho')
  && autoSrc.includes('load lại từ save mà tủ quá tải bị cắt bớt'), '');
check('wiring: check_autotest3d pin 101 test (containercap là test thứ 58)',
  checkAutotest.includes('length === 101') && checkAutotest.includes("'containercap'"), '');

// --- 5. Đăng ký check_all + pin cũ -------------------------------------------
check('check_all: đăng ký check_containercap3d sau check_cardash3d',
  checkAll.includes('check_containercap3d.mjs')
  && checkAll.indexOf('check_containercap3d.mjs') > checkAll.indexOf('check_cardash3d.mjs'), '');
check('stale pin: check_inventory2pane3d không còn pin nhãn không giới hạn',
  !checkInv2Pane.includes('(container không giới hạn cân)'), '');

console.log(`\ncontainercap3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
