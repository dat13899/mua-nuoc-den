// Inventory 2-pane kiểu Project Zomboid check: modal [I] thành 2 pane
// (trái = túi người chơi, phải = container đang mở), mỗi pane có ô
// tìm kiếm + tab lọc theo loại + weight bar; chuyển đồ bằng nút
// Lấy/Cất hoặc double-click hàng (không kéo-thả, không menu chuột
// phải — game chưa từng có menu chuột phải); pane phải nhúng đúng
// container đang mở (chụp activeLootTarget trước khi closeAllModals
// null nó), đóng [I] thì pane phải mất — không chuyển đồ từ xa.
// Lấy/Cất dùng đúng hàm hiện có: lấy = takeLootItemFrom /
// takeAllLootFrom (chung với modal loot [E]), cất = removeItem +
// gộp vào containerLootCache (không stamp đã lục, không roll lại).
// Modal loot [E] giữ nguyên làm mặt lục tủ (autotest + check
// lootmodal pin nó). Mobile: 2 pane xếp dọc.
// Fail-on-old: FAILS on master 8758f67 (no inv2 panes).
// Run: node scripts/check_inventory2pane3d.mjs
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

const html = readFileSync('index.html', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 1. HTML: 2 pane + chrome ------------------------------------------------
check('CSS: block riêng có marker UI đợt 1', html.includes('/* UI đợt 1 — inventory 2-pane kiểu Zomboid */'), '');
check('CSS: .inv2-modal rộng 2 pane + flex-column để list cuộn trong card', html.includes('.inv2-modal { width: min(980px, 94vw); max-height: 88vh; display: flex; flex-direction: column; }'), '');
check('CSS đợt 37 dspolish: modal-card + barter/vehicle/inv2 có dvh fallback sau vh (audit đợt 35 HUD §5/modal §8 — mobile thanh công cụ động thì vh vượt chiều cao nhìn thấy)', html.includes('.modal-card { max-height: 82dvh; }') && html.includes('#modal-barter .modal-card, #modal-vehicle .modal-card { max-height: 88dvh; }') && html.includes('.inv2-modal { max-height: 88dvh; }') && html.includes('@media (max-width: 720px) { .inv2-modal { max-height: 92dvh; } }'), '');
check('CSS đợt 37 dspolish: dvh đứng SAU vh gốc (không sửa dòng vh — pin barter/trunk/inv2pane còn nguyên)', html.indexOf('.modal-card { max-height: 82dvh; }') > html.indexOf('#modal-vehicle .modal-card { max-height: 88vh; }'), '');
check('CSS: .inv2-panes flex ngang', html.includes('.inv2-panes { display: flex; gap: 12px;'), '');
check('CSS: list cuộn trong card (weight + Lấy tất cả luôn thấy)', html.includes('.inv2-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; }'), '');
check('CSS: nút trong pane không vỡ chữ ở màn hẹp', html.includes('.inv2-pane .sm-btn { white-space: nowrap; }'), '');
check('CSS: mobile xếp dọc', html.includes('@media (max-width: 720px)') && html.includes('.inv2-panes { flex-direction: column; }'), '');
check('HTML: modal-inv giữ id cũ + nút Đóng [I]', html.includes('id="modal-inv"') && html.includes('Đóng [I]'), '');
check('HTML: 2 pane player + loot', html.includes('id="inv2-pane-player"') && html.includes('id="inv2-pane-loot"'), '');
check('HTML: 2 list inv-list + inv2-loot-list', html.includes('id="inv-list"') && html.includes('id="inv2-loot-list"'), '');
check('HTML: ô tìm kiếm 2 pane', html.includes('id="inv2-search-player"') && html.includes('id="inv2-search-loot"'), '');
check('HTML: tab container 2 pane', html.includes('id="inv2-tabs-player"') && html.includes('id="inv2-tabs-loot"'), '');
check('HTML: weight bar túi + cân container', html.includes('id="inv2-weight-fill"') && html.includes('id="inv-sub"') && html.includes('id="inv2-loot-weight"'), '');
check('HTML: nút Lấy tất cả pane phải', html.includes('id="inv2-loot-all"') && html.includes('Lấy tất cả [E]'), '');

// --- 2. Mở [I] mang loot sang pane phải ---------------------------------------
check('main3d: invLootTarget riêng (không dùng activeLootTarget)', main3d.includes('let invLootTarget:'), '');
check('main3d: openInventoryModal chụp loot trước closeAllModals',
  section(main3d, 'function openInventoryModal(): void {', '\n}\n').includes('const loot = activeLootTarget;')
  && section(main3d, 'function openInventoryModal(): void {', '\n}\n').includes('invLootTarget = loot;'), '');
check('main3d: không còn toggleModal(modalInv) trực tiếp', !main3d.includes('toggleModal(modalInv, renderInventoryModal)'), '');
check('main3d: nút 🎒 + phím [I] + hook molotov mở qua openInventoryModal',
  main3d.includes("addEventListener('click', () => openInventoryModal())")
  && main3d.includes("if (e.code === kb().inventory && !typingInField) { openInventoryModal(); return; }")
  && main3d.includes('onMolotov: () => openInventoryModal(),'), '');
check('main3d: nhân vật mới clear invLootTarget', main3d.includes('invLootTarget = null; // UI đợt 1'), '');

// --- 3. Lấy đồ dùng chung với modal loot --------------------------------------
// UI đợt 2: signature rộng ra { key, bIdx?, fIdx? } để hàm dọn
// (cleanupEmptiedContainer) biết tủ nào cần đánh dấu đã lục.
check('main3d: takeLootItemFrom tồn tại', main3d.includes('function takeLootItemFrom(target: { key: string; bIdx?: number; fIdx?: number }, idx: number): boolean'), '');
check('main3d: modal loot [E] lấy qua takeLootItemFrom',
  section(main3d, "list.querySelectorAll('button[data-take]')", '});').includes('takeLootItemFrom(activeLootTarget, idx)'), '');
check('main3d: pane phải [I] lấy qua takeLootItemFrom',
  main3d.includes("takeLootItemFrom(invLootTarget, Number(b.getAttribute('data-take2')))"), '');
check('main3d: takeLootItemFrom giữ luật cũ (stamp + save ngay + mùa nồm)',
  section(main3d, 'function takeLootItemFrom', '\n}\n').includes('stampContainerLooted(lootedContainers, target.key, state.day)')
  && section(main3d, 'function takeLootItemFrom', '\n}\n').includes('saveGame(true)')
  && section(main3d, 'function takeLootItemFrom', '\n}\n').includes('noteAcquired3D(cookingSpoil, it.id, state.day - 1)'), '');
check('main3d: takeAllLootFrom tồn tại + modal loot dùng lại',
  main3d.includes('function takeAllLootFrom(target: { key: string; bIdx?: number; fIdx?: number })')
  && main3d.includes('takeAllLootFrom(activeLootTarget)'), '');
check('main3d: pane phải Lấy tất cả qua takeAllFromInvPane',
  main3d.includes('function takeAllFromInvPane(): void')
  && main3d.includes("addEventListener('click', () => takeAllFromInvPane())"), '');
check('main3d: phím [E] trong modal [I] = Lấy tất cả pane phải',
  main3d.includes("if (modalInv.style.display === 'flex' && e.code === kb().interact && !typingInField) { takeAllFromInvPane(); return; }"), '');

// --- 4. Cất đồ vào container ---------------------------------------------------
check('main3d: storeItemIntoContainer tồn tại (qty = 1 mặc định, UI đợt 5 thêm Cất một nửa/tất cả)', main3d.includes('function storeItemIntoContainer(id: string, qty = 1): boolean'), '');
check('main3d: cất = removeItem + gộp vào cache tủ',
  section(main3d, 'function storeItemIntoContainer', '\n}\n').includes('removeItem(id, qty)')
  && section(main3d, 'function storeItemIntoContainer', '\n}\n').includes('containerLootCache.set(invLootTarget.key, items)'), '');
check('main3d: cất KHÔNG stamp đã lục / không roll lại',
  !section(main3d, 'function storeItemIntoContainer', '\n}\n').includes('stampContainerLooted')
  && !section(main3d, 'function storeItemIntoContainer', '\n}\n').includes('openContainerLoot'), '');
check('main3d: cất cấm khi nhà cháy rụi',
  section(main3d, 'function storeItemIntoContainer', '\n}\n').includes('isHouseBurnt(houseFires, state.zoneSlug, invLootTarget.bIdx)'), '');
check('main3d: hàng túi có nút Cất khi có container',
  main3d.includes("data-store=\"${st.id}\">◀ Cất</button>"), '');
check('main3d: hàng container có nút Lấy',
  main3d.includes("data-take2=\"${idx}\">Lấy ▶</button>"), '');

// --- 5. Render 2 pane: lọc + weight bar + món hỏng + double-click ------------
check('main3d: INV2_CATS đủ 9 tab',
  (() => {
    const blk = section(main3d, 'const INV2_CATS', '];');
    return (blk.match(/id: '/g) || []).length === 9
      && ['Tất cả', 'Vũ khí', 'Đồ ăn', 'Nước', 'Thuốc', 'Đạn', 'Sách', 'Vật liệu', 'Khác'].every((l) => blk.includes(l));
  })(), '');
check('main3d: inv2Match lọc theo tab + tên',
  section(main3d, 'function inv2Match', '\n}\n').includes("inv2CatOf(id) !== f.cat")
  && section(main3d, 'function inv2Match', '\n}\n').includes('.toLowerCase().includes(q)'), '');
check('main3d: renderInventoryModal render cả 2 pane',
  section(main3d, 'function renderInventoryModal(): void {', '\n}\n').includes('renderInv2Tabs(\'player\')')
  && main3d.includes('renderInv2LootPane();'), '');
check('main3d: weight bar X / Y kg + đỏ khi quá tải',
  main3d.includes('Trọng lượng: ${w.toFixed(1)} / ${state.maxWeight.toFixed(1)} kg')
  && main3d.includes("fill.classList.toggle('over', over)"), '');
check('main3d: pane phải hiện số món + cân container X / CAP kg (đợt 7, có giới hạn)',
  main3d.includes('`${items.length} món · ${totalW.toFixed(1)} / ${cap} kg')
  && main3d.includes('containerCapacityKg(t.lootKind)')
  && !main3d.includes('không giới hạn cân'), '');
check('main3d: pane phải trống hiện gợi ý mở tủ bằng [E]',
  main3d.includes('Không có container nào đang mở — đứng cạnh tủ/thùng/xác, bấm [E] mở loot rồi bấm [I]'), '');
check('main3d: pane phải lấy tên tủ thật + tầng',
  main3d.includes('FURN_LABEL_VI[t.lootKind] ?? t.title') && main3d.includes('floorOfContainerKey(t.key)'), '');
check('main3d: món hỏng tô class inv2-spoiled 2 pane + modal loot [E] (UI đợt 5 thống nhất)',
  (main3d.match(/inv2-spoiled/g) || []).length === 3 && html.includes('.inv-row.inv2-spoiled b'), String((main3d.match(/inv2-spoiled/g) || []).length));
check('main3d: double-click 2 chiều (túi cất / container lấy)',
  (main3d.match(/addEventListener\('dblclick'/g) || []).length === 2
  && main3d.includes("storeItemIntoContainer(row.getAttribute('data-row-id')!)")
  && main3d.includes("takeLootItemFrom(invLootTarget, Number(row.getAttribute('data-row-idx')))"), '');
// UI đợt 3 — menu chuột phải kiểu Zomboid: canvas (world) + delegation
// trên cả 3 list (túi/loot); menu chỉ gọi lại nút cũ qua click giả,
// không viết logic hành động mới (xem check_ctxmenu3d.mjs).
check('main3d: menu chuột phải (canvas world + delegation 3 list túi/loot + hotbar)',
  (main3d.match(/addEventListener\('contextmenu'/g) || []).length === 3
  && main3d.includes("for (const listId of ['inv-list', 'inv2-loot-list', 'loot-list'])"), '');
check('main3d: hàng túi giữ nguyên nút hành động cũ',
  main3d.includes("data-use=\"${st.id}\"") && main3d.includes("data-drop=\"${st.id}\"")
  && main3d.includes("data-repair=\"${CLOTHING3D[st.id].slot}\""), '');

// --- 6. Modal loot [E] giữ nguyên ----------------------------------------------
check('main3d: openLootModal vẫn mở modal-loot', main3d.includes("modalLoot.style.display = 'flex';"), '');
check('main3d: nút Lấy tất cả modal loot còn nguyên', main3d.includes("document.getElementById('btn-loot-all')!"), '');

// --- 7. Autotest + wiring -------------------------------------------------------
check('autotest: inventory2pane trong AUTOTEST_NAMES', autoSrc.includes("'inventory2pane',"), '');
check('autotest: dispatch inventory2pane', autoSrc.includes('inventory2pane: () => this.autotestInventory2pane(),'), '');
check('autotest: test mở [I] bằng phím thật + kiểm 2 pane',
  section(autoSrc, 'async autotestInventory2pane()', '\n  }\n').includes("new KeyboardEvent('keydown', { code: 'KeyI' })")
  && section(autoSrc, 'async autotestInventory2pane()', '\n  }\n').includes('#inv2-loot-list .inv-row'), '');
check('autotest: test Lấy + Cất + double-click + tìm kiếm',
  section(autoSrc, 'async autotestInventory2pane()', '\n  }\n').includes('button[data-take2]')
  && section(autoSrc, 'async autotestInventory2pane()', '\n  }\n').includes('button[data-store="plank"]')
  && section(autoSrc, 'async autotestInventory2pane()', '\n  }\n').includes("new MouseEvent('dblclick'")
  && section(autoSrc, 'async autotestInventory2pane()', '\n  }\n').includes("search.value = 'băng'"), '');
check('wiring: check_all đăng ký check_inventory2pane3d', checkAll.includes('check_inventory2pane3d.mjs'), '');

console.log(`\ninventory2pane3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
