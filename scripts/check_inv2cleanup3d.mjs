// Dọn container khi lục hết bằng pane [I] (UI đợt 2): việc dọn
// dẹp khi container rỗng (đánh dấu tủ đã lục + dọn xác + mở thùng
// tiếp tế) trước đây chỉ chạy trong renderLootModal (modal [E]) —
// lục hết bằng pane phải [I] thì xác/tủ vẫn còn tới khi mở lại
// bằng [E]. Giờ dọn dẹp tách thành hàm chung
// cleanupEmptiedContainer, gọi từ cả 2 đường lấy (takeLootItemFrom
// / takeAllLootFrom, dùng chung cho [E] và [I]) và từ renderLootModal
// khi mở lại tủ đã trống. Không đổi luật: chỉ dọn khi THẬT SỰ rỗng
// (lấy hết được), không dọn khi còn đồ nhưng nặng túi; không stamp
// sai ngày (stamp vẫn ở hàm lấy); cất đồ vào không trigger dọn, cất
// vào tủ vừa lục hết thì tủ có đồ trở lại, cất vào xác đã dọn /
// thùng đã mở thì bị từ chối (không mồ côi đồ).
// Fail-on-old: FAILS on master c200b81 (no cleanupEmptiedContainer).
// Run: node scripts/check_inv2cleanup3d.mjs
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
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

const cleanup = section(main3d, 'function cleanupEmptiedContainer', 'function takeLootItemFrom');
const takeOne = section(main3d, 'function takeLootItemFrom', 'function takeAllLootFrom');
const takeAll = section(main3d, 'function takeAllLootFrom', 'function storeItemIntoContainer');
const store = section(main3d, 'function storeItemIntoContainer', 'function takeLootItemQtyFrom');
const renderLoot = section(main3d, 'function renderLootModal', 'function openBarterModal');

// --- 1. Hàm chung cleanupEmptiedContainer ----------------------------------
check('shared: cleanupEmptiedContainer tồn tại, nhận target { key, bIdx?, fIdx? }',
  main3d.includes('function cleanupEmptiedContainer(target: { key: string; bIdx?: number; fIdx?: number }): void'), '');
check('shared: xóa cache key của container đã rỗng',
  cleanup.includes('containerLootCache.delete(target.key)'), '');
check('shared: tủ trong nhà thì đánh dấu đã lục (xám)',
  cleanup.includes('interiorMgr.markFurnitureSearched(target.bIdx, target.fIdx)'), '');
check('shared: thùng tiếp tế thì đánh dấu đã mở + tắt visual',
  cleanup.includes('openSupplyDrop(crate)') && cleanup.includes('refreshSupplyDropVisuals()'), '');
check('shared: thùng đã mở thì không mở lại (guard !crate.opened)',
  cleanup.includes('if (crate && !crate.opened)'), '');
check('shared: xác thì dọn khỏi thế giới + tắt visual',
  cleanup.includes('corpses.splice(ci, 1)') && cleanup.includes('refreshCorpseVisuals()'), '');
check('shared: không stamp ngày lục (stamp vẫn ở hàm lấy, không đổi timer 7 ngày)',
  !cleanup.includes('stampContainerLooted'), '');

// --- 2. Hai đường lấy gọi cleanup khi thật sự rỗng --------------------------
check('take-one: lấy 1 món thì dọn khi cache hết đồ',
  takeOne.includes('if (items!.length === 0) cleanupEmptiedContainer(target)'), '');
check('take-one: addItem chặn quá tải nên tới đây là lấy được thật (return false trước splice)',
  takeOne.includes('if (!it || !addItem(it.id, it.qty)) return false'), '');
check('take-all: chỉ dọn khi lấy được món VÀ hết đồ (took > 0 + items rỗng)',
  takeAll.includes('if (took > 0 && items.length === 0) cleanupEmptiedContainer(target)'), '');
check('take-all: còn đồ nhưng nặng túi thì không dọn (điều kiện có items.length === 0)',
  takeAll.includes('items.length === 0'), '');

// --- 3. Modal [E] dùng lại hàm chung (không nhân đôi code dọn) --------------
check('renderLootModal: nhánh tủ trống gọi hàm chung',
  renderLoot.includes('cleanupEmptiedContainer(activeLootTarget)'), '');
check('renderLootModal: không còn code dọn inline (mark/openSupplyDrop/splice xác)',
  !renderLoot.includes('markFurnitureSearched(activeLootTarget') && !renderLoot.includes('openSupplyDrop(crate)')
  && !renderLoot.includes('corpses.splice(ci, 1)'), '');

// --- 4. Cất đồ vào: không trigger dọn, guard xác/thùng đã dọn ---------------
check('store: không gọi cleanupEmptiedContainer',
  !store.includes('cleanupEmptiedContainer'), '');
check('store: xác đã dọn thì từ chối (không còn xác trong corpses)',
  store.includes("!corpses.some((c) => c.id === Number(corpseMatch[1]))"), '');
check('store: thùng đã mở thì từ chối (guard crate.opened)',
  store.includes('crate.opened'), '');
check('store: tủ trong nhà vẫn cất được (removeItem + gộp vào cache)',
  store.includes('removeItem(id, qty)') && store.includes('containerLootCache.set(invLootTarget.key, items)'), '');
check('store: cất không stamp ngày lục (không đánh dấu đã lục sai)',
  !store.includes('stampContainerLooted'), '');

// --- 5. Autotest + wiring ----------------------------------------------------
check('autotest: có test inv2cleanup (NAMES + dispatch + method)',
  autoSrc.includes("'inv2cleanup'") && autoSrc.includes('inv2cleanup: () => this.autotestInv2Cleanup()')
  && autoSrc.includes('async autotestInv2Cleanup()'), '');
check('autotest: test kiểm tủ (đánh dấu đã lục) + xác (biến mất) + cất lại + từ chối cất vào xác đã dọn',
  autoSrc.includes('searchedFurn.has(markKey)') && autoSrc.includes('corpses.length !== corpsesBefore')
  && autoSrc.includes('lootedContainers.get(key) !== stampDay'), '');
check('wiring: check_autotest3d pin 52 test (inv2cleanup là test thứ 42)',
  checkAutotest.includes('length === 52'), '');
check('wiring: check_all đăng ký check này (ngay sau inventory2pane)',
  checkAll.includes("check_inv2cleanup3d.mjs") && checkAll.indexOf('check_inv2cleanup3d.mjs') > checkAll.indexOf('check_inventory2pane3d.mjs'), '');

console.log(`\ninv2cleanup3d: ${total - fail}/${total} checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
