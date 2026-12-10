// Tooltip món đồ khi hover, kiểu Project Zomboid (UI đợt 3): hover
// hàng đồ trong modal [I] 2-pane (cả 2 pane), modal loot [E], modal
// xe (cốp), modal trader/barter thì hiện tooltip nổi đầy đủ thông
// tin lấy từ dữ liệu đã có — tên + loại, mô tả, cân nặng (tổng
// stack); vũ khí → sát thương/tầm/đạn/tốc độ; quần áo → vị trí/chặn/
// độ bền; sách → tiến độ đọc; món hỏng → trạng thái + ngày hỏng +
// cảnh báo ngộ độc; radio → trạng thái nghe + giờ pin còn lại.
// Tooltip theo chuột (hover) hoặc neo vào hàng (tap mobile), kẹp
// trong viewport. Game KHÔNG có độ bền vũ khí nên tooltip không bịa
// dòng độ bền cho vũ khí.
// Fail-on-old: FAILS on master f7c9e2b (no itemtip3d.ts).
// Run: node scripts/check_itemtip3d.mjs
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
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-itemtip3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-itemtip3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const tipSrc = readFileSync('src/renderer3d/itemtip3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('itemtip3d: no three import', !/from\s+['"]three['"]/.test(tipSrc), 'imports three');
check('itemtip3d: no document usage', !/\bdocument\./.test(tipSrc), 'touches document');
check('itemtip3d: no window usage', !/\bwindow\./.test(tipSrc), 'touches window');
check('itemtip3d: exports buildItemTipHtml + ITEMTIP_KIND_LABEL',
  typeof m.buildItemTipHtml === 'function' && m.ITEMTIP_KIND_LABEL?.weapon === 'Vũ khí', '');

// --- 1. Nội dung tooltip theo loại (dữ liệu thật, không bịa số) -----------
const katana = m.buildItemTipHtml({ id: 'katana', name: '🗡️ Katana', kind: 'weapon', desc: 'Kiếm Nhật sắc bén, sát thương cao (70 DMG)', weight: 1.4, qty: 1, weapon: { dmg: 70, range: 3.4, cd: 0.5, melee: true } });
check('weapon melee: dmg + tầm + tốc độ, không có dòng Đạn',
  katana.includes('Sát thương: 70') && katana.includes('Tầm: 3.4 m') && katana.includes('Tốc độ: 0.5 s/đòn') && !katana.includes('Đạn:'), katana);
const pistol = m.buildItemTipHtml({ id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: 'Đạn 9mm', pellets: 1 } });
check('weapon ranged: dmg + tầm + tên đạn (1 viên/lần không ghi thừa)',
  pistol.includes('Sát thương: 44') && pistol.includes('Tầm: 34 m') && pistol.includes('Đạn: Đạn 9mm') && !pistol.includes('viên/lần'), pistol);
const shotgun = m.buildItemTipHtml({ id: 'shotgun', name: '💥 Súng Shotgun', kind: 'weapon', desc: 'Bắn 5 viên tỏa cực mạnh', weight: 3.2, qty: 1, weapon: { dmg: 34, range: 22, cd: 0.78, melee: false, ammoName: 'Đạn Shotgun', pellets: 5 } });
check('weapon shotgun: 5 viên/lần',
  shotgun.includes('Đạn: Đạn Shotgun · 5 viên/lần'), shotgun);
// Đợt 15 — băng đạn: tooltip súng hiện "Đạn trong băng: X/Y" (+ cảnh
// báo kẹt); súng chưa có state (không có ammoInMag) thì không bịa dòng.
const pistolMag = m.buildItemTipHtml({ id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: 'Đạn 9mm', pellets: 1, ammoInBag: 30, ammoInMag: 7, magSize: 15 } });
check('weapon gun mag: hiện "Đạn trong băng: 7/15" + đạn trong túi',
  pistolMag.includes('Đạn trong băng: 7/15') && pistolMag.includes('Đạn 9mm trong túi: 30'), pistolMag);
const pistolJammed = m.buildItemTipHtml({ id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: 'Đạn 9mm', pellets: 1, ammoInBag: 30, ammoInMag: 7, magSize: 15, jammed: true } });
check('weapon gun jammed: cảnh báo kẹt + bấm [R] gỡ kẹt',
  pistolJammed.includes('Đạn trong băng: 7/15') && pistolJammed.includes('🔧 Đang kẹt, bấm [R] để gỡ kẹt'), pistolJammed);
check('weapon gun no-mag-state: không có ammoInMag thì không hiện dòng đạn trong băng',
  !pistol.includes('Đạn trong băng:'), pistol);
// Đợt 17 — jamsignal: độ bền súng (condition 0–100, chỉ súng có băng;
// cận chiến không có condition nên vẫn không hiện dòng độ bền).
const pistolWorn = m.buildItemTipHtml({ id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: 'Đạn 9mm', pellets: 1, ammoInBag: 30, ammoInMag: 7, magSize: 15, condition: 25 } });
check('weapon gun worn: condition 25 -> "Độ bền: 25%"',
  pistolWorn.includes('Độ bền: 25%'), pistolWorn);
const pistolWornCmp = m.buildItemTipHtml({ id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: 'Đạn 9mm', pellets: 1, ammoInBag: 30, ammoInMag: 7, magSize: 15, condition: 25 }, compare: { name: '🔫 Súng lục 9mm', weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: 'Đạn 9mm', pellets: 1, ammoInMag: 10, magSize: 15, condition: 80 } } });
check('weapon gun worn compare: "Đang cầm — độ bền: 80%"',
  pistolWornCmp.includes('Độ bền: 25%') && pistolWornCmp.includes('Đang cầm — độ bền: 80%'), pistolWornCmp);
check('weapon: không có condition thì không bịa dòng độ bền (chỉ súng có băng mới có)',
  !katana.includes('Độ bền') && !pistol.includes('Độ bền') && !shotgun.includes('Độ bền'), '');
const food = m.buildItemTipHtml({ id: 'canned_food', name: '🥫 Đồ hộp', kind: 'food', desc: '+38 Đói, +6 Máu', weight: 0.6, qty: 3 });
check('food stack: loại + mô tả hồi đói + cân nặng tổng (0.6 kg × 3)',
  food.includes('Đồ ăn') && food.includes('+38 Đói, +6 Máu') && food.includes('Cân nặng: 1.8 kg (0.6 kg × 3)'), food);
const food1 = m.buildItemTipHtml({ id: 'canned_food', name: '🥫 Đồ hộp', kind: 'food', desc: '+38 Đói, +6 Máu', weight: 0.6, qty: 1 });
check('food 1 cái: cân nặng không ghi thừa (× 1)',
  food1.includes('Cân nặng: 0.6 kg') && !food1.includes('× 1'), food1);
const helmetWorn = m.buildItemTipHtml({ id: 'moto_helmet', name: '🪖 Mũ bảo hiểm', kind: 'mat', desc: 'Mũ xe máy', weight: 0.8, qty: 1, clothing: { slotLabel: 'Đầu', block: 0.15, durabilityMax: 100, wornDurability: 45 } });
check('clothing đang mặc: vị trí + chặn + độ bền hiện tại',
  helmetWorn.includes('Vị trí: Đầu') && helmetWorn.includes('Chặn sát thương: 15%') && helmetWorn.includes('Độ bền: 45/100'), helmetWorn);
const helmetNew = m.buildItemTipHtml({ id: 'moto_helmet', name: '🪖 Mũ bảo hiểm', kind: 'mat', desc: 'Mũ xe máy', weight: 0.8, qty: 1, clothing: { slotLabel: 'Đầu', block: 0.15, durabilityMax: 100 } });
check('clothing chưa mặc: chỉ độ bền tối đa',
  helmetNew.includes('Độ bền tối đa: 100') && !helmetNew.includes('Độ bền: 45'), helmetNew);
const beanie = m.buildItemTipHtml({ id: 'winter_beanie', name: '🧢 Mũ len', kind: 'mat', desc: 'Ấm đầu', weight: 0.2, qty: 1, clothing: { slotLabel: 'Đầu', block: 0, durabilityMax: 60 } });
check('clothing block 0: không ghi dòng chặn 0%',
  !beanie.includes('Chặn sát thương'), beanie);
const book = m.buildItemTipHtml({ id: 'book_melee_1', name: '📖 Sách Cận chiến 1', kind: 'book', desc: 'Đọc để lên Cận chiến', weight: 0.4, qty: 1, bookLabel: 'Đã đọc 30/60 phút' });
check('book: tiến độ đọc',
  book.includes('Đã đọc 30/60 phút'), book);
const stale = m.buildItemTipHtml({ id: 'raw_meat', name: '🥩 Thịt sống', kind: 'food', desc: 'Thịt tươi', weight: 0.5, qty: 1, spoil: { stageLabel: 'Ôi', turnedDay: 5, severe: false } });
check('spoil Ôi: trạng thái + ngày hỏng + cảnh báo ngộ độc',
  stale.includes('Trạng thái: Ôi (từ ngày 5) — ăn vào ngộ độc'), stale);
const rotten = m.buildItemTipHtml({ id: 'raw_meat', name: '🥩 Thịt sống', kind: 'food', desc: 'Thịt tươi', weight: 0.5, qty: 1, spoil: { stageLabel: 'Thiu', turnedDay: 9, severe: true } });
check('spoil Thiu: ngộ độc nặng',
  rotten.includes('Trạng thái: Thiu (từ ngày 9) — ngộ độc nặng'), rotten);
const radioOn = m.buildItemTipHtml({ id: 'radio', name: '📻 Radio', kind: 'mat', desc: 'Nghe đài Knox', weight: 0.5, qty: 1, radio: { listening: true, hoursLeft: 5 } });
check('radio đang nghe: trạng thái + giờ pin',
  radioOn.includes('Đang nghe — còn ~5 giờ pin'), radioOn);
const radioOff = m.buildItemTipHtml({ id: 'radio', name: '📻 Radio', kind: 'mat', desc: 'Nghe đài Knox', weight: 0.5, qty: 1, radio: { listening: false, hoursLeft: 0 } });
check('radio tắt: báo đang tắt, không ghi giờ pin',
  radioOff.includes('Radio đang tắt') && !radioOff.includes('giờ pin'), radioOff);
const esc = m.buildItemTipHtml({ id: 'x', name: 'Món "lạ" <x> & y', kind: 'mat', desc: 'Mô tả "a" <b> & c', weight: 1, qty: 1 });
check('escape " < > & trong tên/mô tả',
  esc.includes('&quot;') && esc.includes('&lt;') && esc.includes('&amp;') && !esc.includes('"lạ"'), esc);
check('kind labels: đủ 8 loại + lạ -> Khác',
  m.ITEMTIP_KIND_LABEL.weapon === 'Vũ khí' && m.ITEMTIP_KIND_LABEL.food === 'Đồ ăn'
  && m.ITEMTIP_KIND_LABEL.water === 'Nước' && m.ITEMTIP_KIND_LABEL.med === 'Thuốc'
  && m.ITEMTIP_KIND_LABEL.ammo === 'Đạn' && m.ITEMTIP_KIND_LABEL.book === 'Sách'
  && m.ITEMTIP_KIND_LABEL.mat === 'Vật liệu' && m.ITEMTIP_KIND_LABEL.throwable === 'Khác'
  && m.buildItemTipHtml({ id: 'x', name: 'X', kind: 'weird', desc: '', weight: 1, qty: 1 }).includes('Khác'), '');

// --- 2. Wiring trong main3d ------------------------------------------------
check('wiring: main3d import buildItemTipHtml từ ./itemtip3d',
  main3d.includes("import { buildItemTipHtml, type ItemTipInput } from './itemtip3d';"), '');
check('wiring: #item-tip element trong main3d',
  main3d.includes("document.getElementById('item-tip')!"), '');
check('wiring: context lấy dmg/tầm/đạn từ ItemDef',
  main3d.includes('ammoName: d.ammoId ? ITEMS[d.ammoId]?.name : undefined'), '');
check('wiring: context lấy độ bền từ đồ đang mặc',
  main3d.includes('wornDurability: worn?.id === id ? worn.durability : undefined'), '');
check('wiring: context lấy tiến độ sách',
  main3d.includes('skillBookProgressLabel(skillBooksState, id)'), '');
check('wiring: context tính ngày hỏng từ spoilStage3D + SPOIL_DAYS_3D',
  main3d.includes('spoilStage3D(id, cookingSpoil[id], state.day)')
  && main3d.includes('SPOIL_STAGE_NAME[stage]') && main3d.includes('SPOIL_DAYS_3D[id]'), '');
check('wiring: radio dùng helper giờ pin chung với hàng trong túi',
  main3d.includes('function radioHoursLeft(): number') && main3d.includes('radioHoursLeft()'), '');
check('wiring: 8 điểm render đều gắn data-itemtip + data-tipqty',
  count(main3d, 'data-itemtip="${') === 8, `got ${count(main3d, 'data-itemtip="${')}`);
check('wiring: pane trái [I] (playerRowHtml)',
  main3d.includes('data-row-id="${st.id}" data-itemtip="${st.id}" data-tipqty="${st.qty}"'), '');
check('wiring: pane phải [I] (container)',
  main3d.includes('data-row-idx="${idx}" data-itemtip="${st.id}" data-tipqty="${st.qty}"'), '');
check('wiring: modal loot [E]',
  main3d.includes('data-itemtip="${st.id}" data-tipqty="${st.qty}"><div><b>${d.name} ×${st.qty}')
  && main3d.includes('<small>${d.desc} · ${(d.weight * st.qty).toFixed(1)} kg</small></div><button class="sm-btn ok" data-take='), '');
check('wiring: modal barter (2 phía)',
  main3d.includes('data-itemtip="${st.id}" data-tipqty="${st.qty}"><div><b>${d.name} ×${st.qty}</b><small>${d.desc} · Giá ${barterValueOf(st.id)}'), '');
check('wiring: modal trader kho + phía trả',
  main3d.includes('data-itemtip="${s.id}" data-tipqty="${s.qty}"') && main3d.includes('data-itemtip="${p.id}" data-tipqty="${owned}"'), '');
check('wiring: modal xe cốp + túi cất',
  main3d.includes('data-itemtip="${st.id}" data-tipqty="${st.qty}"><div><b>${d ? d.name : st.id}')
  && main3d.includes('data-trunk-store="${st.id}">Cất</button></div>`;')
  && main3d.includes('data-itemtip="${st.id}" data-tipqty="${st.qty}"><div><b>${d.name} ×${st.qty}</b><small>${d.desc} · ${(d.weight * st.qty).toFixed(1)} kg</small></div><button class="sm-btn" data-trunk-store'), '');
check('wiring: delegation mouseover/mouseout trên document',
  main3d.includes("document.addEventListener('mouseover'") && main3d.includes("document.addEventListener('mouseout'"), '');
check('wiring: tap mobile qua pointerdown touch (neo vào hàng, tap lại ẩn)',
  main3d.includes("e.pointerType === 'touch'") && main3d.includes('showItemTipAtRow(row)'), '');
check('wiring: tooltip kẹp trong viewport (clamp theo innerWidth/innerHeight)',
  main3d.includes('window.innerWidth - w - 8') && main3d.includes('window.innerHeight - h - 8'), '');
check('wiring: tooltip theo chuột (lệch xuống-phải, lật khi hết chỗ)',
  main3d.includes('x + 16 + w > window.innerWidth - 8') && main3d.includes('x - w - 12'), '');
check('wiring: cuộn list thì ẩn tooltip',
  main3d.includes("document.addEventListener('scroll', () => hideItemTip(), true)"), '');
check('wiring: đóng modal thì ẩn tooltip',
  main3d.includes('hideItemTip();') && /function closeAllModals\(\): void \{[\s\S]*?hideItemTip\(\);/.test(main3d), '');
check('wiring: bấm nút trong hàng thì ẩn tooltip cũ (list render lại)',
  main3d.includes("if (row && t.closest('button')) hideItemTip();"), '');

// --- 3. HTML + CSS ----------------------------------------------------------
check('html: #item-tip là con trực tiếp của body (index.html + 3d.html)',
  indexHtml.includes('<div id="item-tip" role="tooltip"></div>') && html3d.includes('<div id="item-tip" role="tooltip"></div>'), '');
check('html: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');
check('css: block riêng có marker UI đợt 3',
  indexHtml.includes('/* UI đợt 3 — item tooltip kiểu Zomboid'), '');
check('css: #item-tip fixed + z-index trên modal + pointer-events none',
  indexHtml.includes('#item-tip { position: fixed; z-index: 70;') && indexHtml.includes('pointer-events: none;'), '');

// --- 4. Autotest + đăng ký --------------------------------------------------
check('autotest: có test itemtip (NAMES + dispatch + method)',
  autoSrc.includes("'itemtip',") && autoSrc.includes('itemtip: () => this.autotestItemtip()')
  && autoSrc.includes('async autotestItemtip()'), '');
check('wiring: check_autotest3d pin 102 test (itemtip là test thứ 45)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'itemtip'"), '');check('wiring: check_all đăng ký check_itemtip3d',  checkAll.includes("console.log('\\n=== check_itemtip3d.mjs ===');")  && checkAll.includes("spawnSync(process.execPath, ['scripts/check_itemtip3d.mjs']"), '');

console.log(`\nitemtip3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
