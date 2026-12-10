// Tìm kiếm + sắp xếp modal barter NPC kiểu Project Zomboid
// (UI đợt 13): mỗi phía (túi của bạn / đồ NPC) có ô tìm kiếm +
// dropdown Sắp xếp riêng, tái dùng INV_SORTS + comparator của loot
// đợt 10 và inv2Match (tìm theo tên/id, không phân biệt hoa thường)
// — cùng mẫu trader đợt 12; phía NPC thường ngắn nhưng làm cả 2
// cho nhất quán với trader; sort chỉ đổi cách hiển thị,
// inv.stacks / bs.stock gốc không đổi; tìm kiếm + sort nhớ theo
// phiên, không lưu save, không bump v5. Không đổi logic giá/barter,
// không đổi kho NPC.
// Fail-on-old: FAILS on master c0f0d84 (no #barter-search-player).
// Run: node scripts/check_bartersearch3d.mjs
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

const out = join(tmpdir(), 'check-bartersearch3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-invpolish3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const barterModal = section(main3d, 'function renderBarterModal', 'function doBarterTrade');
const barterSortFn = section(main3d, 'function renderBarterSort', 'function renderBarterModal');

// --- 0. Tĩnh: dùng chung INV_SORTS + inv2Match + compareInvStacks -------
check('INV_SORTS: 4 lựa chọn dùng chung (Thứ tự nhặt đầu tiên)',
  m.INV_SORTS.map((s) => s.id).join(',') === 'added,name,weight,kind', JSON.stringify(m.INV_SORTS));
check('renderBarterSort: nạp option từ INV_SORTS (không hard-code list riêng)',
  barterSortFn.includes('INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`)'), '');
check('renderBarterSort: 2 phía riêng (player/npc), không dùng chung 1 select',
  barterSortFn.includes("side === 'player' ? 'barter-sort-player' : 'barter-sort-npc'"), '');

// --- 1. HTML: ô tìm kiếm + dropdown sort 2 phía trong modal barter ------
for (const [side, qId, sId] of [['player', 'barter-search-player', 'barter-sort-player'], ['npc', 'barter-search-npc', 'barter-sort-npc']]) {
  check(`HTML: modal barter có input #${qId}`,
    indexHtml.includes(`id="${qId}"`), '');
  check(`HTML: #${qId} nằm trong #modal-barter, trước list phía ${side}`,
    indexHtml.indexOf(`id="${qId}"`) > indexHtml.indexOf('id="modal-barter"')
    && indexHtml.indexOf(`id="${qId}"`) < indexHtml.indexOf(side === 'player' ? 'id="barter-player-list"' : 'id="barter-npc-list"'), '');
  check(`HTML: #${qId} dùng class .inv2-search như trader đợt 12`,
    indexHtml.includes(`class="inv2-search" id="${qId}"`), '');
  check(`HTML: modal barter có select #${sId}`,
    indexHtml.includes(`id="${sId}"`), '');
  check(`HTML: #${sId} nằm trong #modal-barter, trước list phía ${side}`,
    indexHtml.indexOf(`id="${sId}"`) > indexHtml.indexOf('id="modal-barter"')
    && indexHtml.indexOf(`id="${sId}"`) < indexHtml.indexOf(side === 'player' ? 'id="barter-player-list"' : 'id="barter-npc-list"'), '');
  check(`HTML: #${sId} dùng class .inv2-sort như 2 pane [I]`,
    indexHtml.includes(`class="inv2-sort" id="${sId}"`), '');
}
check('HTML: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');
check('CSS: modal barter nới max-height 88vh (nút Trao đổi hiện trọn khi túi đầy)',
  indexHtml.includes('#modal-barter .modal-card { max-height: 88vh; }'), '');

// --- 2. Wiring: renderBarterSort + lọc/sort danh sách hiển thị -----------
check('wiring: renderBarterModal gọi renderBarterSort cả 2 phía',
  barterModal.includes("renderBarterSort('player');") && barterModal.includes("renderBarterSort('npc');"), '');
check('wiring: đổi sort 1 phía gán barterSort[side] rồi render lại modal',
  barterSortFn.includes('barterSort[side] = sel.value as InvSortId') && barterSortFn.includes('renderBarterModal();'), '');
check('wiring: renderBarterSort đồng bộ value theo barterSort[side] (nhớ theo phiên)',
  barterSortFn.includes('sel.value = barterSort[side];'), '');
check('wiring: túi lọc bằng inv2Match với barterFilter.player',
  barterModal.includes('inv2Match(st.id, barterFilter.player)'), '');
check('wiring: đồ NPC lọc bằng inv2Match với barterFilter.npc',
  barterModal.includes('inv2Match(st.id, barterFilter.npc)'), '');
check('wiring: túi sort bằng compareInvStacks + barterSort.player',
  barterModal.includes('compareInvStacks(a, b, barterSort.player, ITEMS)'), '');
check('wiring: đồ NPC sort bằng compareInvStacks + barterSort.npc',
  barterModal.includes('compareInvStacks(a, b, barterSort.npc, ITEMS)'), '');
check('wiring: Thứ tự nhặt giữ nguyên thứ tự túi / roll kho NPC (chỉ sort khi khác added)',
  barterModal.includes("if (barterSort.player !== 'added')") && barterModal.includes("if (barterSort.npc !== 'added')"), '');
check('wiring: sort KHÔNG đổi inv.stacks / bs.stock gốc (không sort trực tiếp)',
  !barterModal.includes('inv.stacks.sort(') && !barterModal.includes('bs.stock.sort('), '');
check('wiring: tìm không khớp túi có dòng báo rõ',
  barterModal.includes('Không món nào khớp'), '');
check('wiring: túi trống (không tìm) vẫn báo đúng câu cũ',
  barterModal.includes('Túi của bạn đang trống.'), '');
check('wiring: NPC hết đồ (không tìm) vẫn báo đúng câu cũ',
  barterModal.includes('NPC đã hết đồ để đổi.'), '');
check('wiring: gõ tìm kiếm túi gán barterFilter.player.q rồi render lại',
  main3d.includes('barterFilter.player.q = barterSearchPlayer.value') && main3d.includes('renderBarterModal();'), '');
check('wiring: gõ tìm kiếm NPC gán barterFilter.npc.q rồi render lại',
  main3d.includes('barterFilter.npc.q = barterSearchNpc.value'), '');
check('wiring: nút +/- vẫn dùng đúng data-barter-plus/minus sau lọc/sort (id món, không idx)',
  barterModal.includes('data-barter-plus="${side}:${st.id}"') && barterModal.includes('data-barter-minus="${side}:${st.id}"'), '');

// --- 3. Autotest bartersearch (thứ 85) ------------------------------------
check('autotest: có test bartersearch (NAMES + dispatch + method)',
  autoSrc.includes("'bartersearch'") && autoSrc.includes('bartersearch: () => this.autotestBartersearch()')
  && autoSrc.includes('async autotestBartersearch()'), '');
check('autotest: test mở modal bằng E thật cạnh NPC đã chiêu mộ + kho NPC preset xác định',
  autoSrc.includes('npc.recruited') && autoSrc.includes('h.npcBarter[ni].stock = ['), '');
check('autotest: test kiểm đủ 4 lựa chọn sort cả 2 phía + mặc định Thứ tự nhặt',
  autoSrc.includes("'barter-sort-player'") && autoSrc.includes("'barter-sort-npc'")
  && autoSrc.includes("opts !== 'added,name,weight,kind'"), '');
check('autotest: test kiểm tìm túi "bia" chỉ còn bia, phía NPC không đổi',
  autoSrc.includes("setSearch('barter-search-player', 'bia')") && autoSrc.includes("tìm túi mà phía NPC cũng đổi"), '');
check('autotest: test kiểm sort túi Nặng nhất đúng thứ tự cân giảm dần',
  autoSrc.includes("'beer,scrap,noodles,canned_food,rice,cigarettes'"), '');
check('autotest: test kiểm sort túi Tên đúng thứ tự',
  autoSrc.includes("'rice,noodles,beer,scrap,canned_food,cigarettes'"), '');
check('autotest: test kiểm sort NPC Nặng nhất đúng thứ tự cân giảm dần',
  autoSrc.includes("'canned_food,plank,katana,bandage,ammo9'"), '');
check('autotest: test kiểm sort chỉ đổi hiển thị, inv.stacks gốc giữ nguyên',
  autoSrc.includes('sort làm đổi cả inv.stacks gốc'), '');
check('autotest: test kiểm nút +/- vẫn chạy sau khi lọc/sort',
  autoSrc.includes('data-barter-plus="npc:katana"') && autoSrc.includes("bấm + katana mà lựa chọn NPC"), '');
check('autotest: test kiểm đóng/mở lại vẫn giữ tìm kiếm + sort (nhớ theo phiên)',
  autoSrc.includes("đóng/mở lại mà mất từ tìm túi") && autoSrc.includes("đóng/mở lại mà mất sort túi Nặng nhất"), '');

// --- 4. Đăng ký check_all + pin cũ ---------------------------------------
check('check_all: đăng ký check_bartersearch3d sau check_tradesearch3d',
  checkAll.includes('check_bartersearch3d.mjs')
  && checkAll.indexOf('check_bartersearch3d.mjs') > checkAll.indexOf('check_tradesearch3d.mjs'), '');
check('wiring: check_autotest3d pin 100 test (bartersearch là test thứ 85)',
  checkAutotest.includes('length === 100') && checkAutotest.includes("'bartersearch'"), '');

console.log(`\nbartersearch3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
