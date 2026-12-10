// Tooltip so sánh vũ khí/quần áo + số đạn trong túi, kiểu Project
// Zomboid (UI đợt 7): hover/tap 1 món vũ khí thì tooltip tự so với
// vũ khí đang cầm (2 cột: Sát thương/Tầm/Độ ồn/Tốc độ, số tốt hơn
// tô xanh); hover/tap 1 món quần áo thì so với món cùng slot đang
// mặc (Chặn/Độ bền/Giữ ấm). Không có món đang cầm/mặc tương ứng thì
// tooltip 1 cột như cũ. Tooltip súng + hàng vũ khí trong [I] hiện
// số đạn tương thích còn trong túi. Game không có băng đạn/nạp đạn
// nên tooltip chỉ hiện đạn trong túi, không hiện đạn đã nạp.
// Fail-on-old: FAILS on master 08632ac (no compare in itemtip3d.ts).
// Run: node scripts/check_itemcompare3d.mjs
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

const out = join(tmpdir(), 'check-itemcompare3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-itemcompare3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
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

// --- 1. So sánh vũ khí: 2 cột, đúng số thật, số tốt hơn tô xanh --------
const katana = { dmg: 70, range: 3.4, cd: 0.5, melee: true, noise: 6 };
const axeVsKatana = m.buildItemTipHtml({ id: 'axe', name: '🪓 Rìu cứu hỏa', kind: 'weapon', desc: 'Sát thương cao, quét rộng (55 DMG)', weight: 2.6, qty: 1, weapon: { dmg: 55, range: 3.6, cd: 0.62, melee: true, noise: 10 }, compare: { name: '🗡️ Katana', weapon: katana } });
check('weapon compare: bảng 2 cột Món này / Đang cầm, đủ 4 hàng chỉ số',
  axeVsKatana.includes('item-tip-compare') && axeVsKatana.includes('Món này') && axeVsKatana.includes('Đang cầm')
  && axeVsKatana.includes('Sát thương') && axeVsKatana.includes('Tầm') && axeVsKatana.includes('Độ ồn') && axeVsKatana.includes('Tốc độ'), axeVsKatana);
check('weapon compare: đúng số rìu 55 / 3.6 m / 10 m / 0.62 vs katana 70 / 3.4 m / 6 m / 0.5',
  axeVsKatana.includes('>55<') && axeVsKatana.includes('>70<') && axeVsKatana.includes('3.6 m') && axeVsKatana.includes('3.4 m')
  && axeVsKatana.includes('10 m') && axeVsKatana.includes('6 m') && axeVsKatana.includes('0.62 s/đòn') && axeVsKatana.includes('0.5 s/đòn'), axeVsKatana);
check('weapon compare: số tốt hơn tô xanh (dmg katana, tầm rìu, ồn katana, tốc độ katana)',
  axeVsKatana.includes('<td class="item-tip-better">70</td>') && axeVsKatana.includes('<td class="item-tip-better">3.6 m</td>')
  && axeVsKatana.includes('<td class="item-tip-better">6 m</td>') && axeVsKatana.includes('<td class="item-tip-better">0.5 s/đòn</td>'), axeVsKatana);
check('weapon compare: không bịa độ bền cho vũ khí',
  !axeVsKatana.includes('Độ bền'), axeVsKatana);
check('weapon compare: số bằng nhau thì không tô xanh, thiếu số thì —',
  (() => {
    const h = m.buildItemTipHtml({ id: 'bat', name: '🏏 Gậy bóng chày', kind: 'weapon', desc: '', weight: 1.5, qty: 1, weapon: { dmg: 32, range: 3.1, cd: 0.44, melee: true }, compare: { name: '🏏 Gậy bóng chày', weapon: { dmg: 32, range: 3.1, cd: 0.44, melee: true, noise: 8 } } });
    return !h.includes('<td class="item-tip-better">32</td>') && h.includes('>—<');
  })(), '');
const pistolAmmo = m.buildItemTipHtml({ id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: '🔸 Đạn 9mm', pellets: 1, noise: 48, ammoInBag: 30 } });
check('gun tooltip: số đạn tương thích trong túi (30)',
  pistolAmmo.includes('🔸 Đạn 9mm trong túi: 30'), pistolAmmo);
const pistolNoAmmo = m.buildItemTipHtml({ id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: '🔸 Đạn 9mm', pellets: 1 } });
check('gun tooltip: không có ammoInBag thì không ghi dòng trong túi',
  !pistolNoAmmo.includes('trong túi'), pistolNoAmmo);
const pistolVsShotgun = m.buildItemTipHtml({ id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: '', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: '🔸 Đạn 9mm', pellets: 1, noise: 48, ammoInBag: 30 }, compare: { name: '💥 Súng Shotgun', weapon: { dmg: 34, range: 22, cd: 0.78, melee: false, ammoName: '🔴 Đạn Shotgun', pellets: 5, noise: 72, ammoInBag: 12 } } });
check('gun compare: hiện đạn trong túi của cả 2 súng khi khác loại đạn',
  pistolVsShotgun.includes('🔸 Đạn 9mm trong túi: 30') && pistolVsShotgun.includes('🔴 Đạn Shotgun trong túi: 12'), pistolVsShotgun);

// --- 2. So sánh quần áo: chặn/độ bền/giữ ấm ------------------------------
const jacketVsLeather = m.buildItemTipHtml({ id: 'winter_jacket', name: '🧥 Áo khoác mùa đông', kind: 'mat', desc: 'Áo ấm', weight: 1.1, qty: 1, clothing: { slotLabel: 'Thân', block: 0.25, durabilityMax: 80, warmC: 4 }, compare: { name: '🧥 Áo da', clothing: { slotLabel: 'Thân', block: 0.35, durabilityMax: 100, wornDurability: 45, warmC: 2 } } });
check('clothing compare: vị trí + bảng 2 cột Món này / Đang mặc, đủ 3 hàng',
  jacketVsLeather.includes('Vị trí: Thân') && jacketVsLeather.includes('item-tip-compare')
  && jacketVsLeather.includes('Đang mặc') && jacketVsLeather.includes('Chặn sát thương')
  && jacketVsLeather.includes('Độ bền') && jacketVsLeather.includes('Giữ ấm'), jacketVsLeather);
check('clothing compare: đúng số (chặn 25% vs 35%, bền 80/80 vs 45/100, ấm +4°C vs +2°C)',
  jacketVsLeather.includes('25%') && jacketVsLeather.includes('35%')
  && jacketVsLeather.includes('80/80') && jacketVsLeather.includes('45/100')
  && jacketVsLeather.includes('+4°C') && jacketVsLeather.includes('+2°C'), jacketVsLeather);
check('clothing compare: số tốt hơn tô xanh (chặn áo da, bền áo mới, ấm áo đông)',
  jacketVsLeather.includes('<td class="item-tip-better">35%</td>') && jacketVsLeather.includes('<td class="item-tip-better">80/80</td>')
  && jacketVsLeather.includes('<td class="item-tip-better">+4°C</td>'), jacketVsLeather);

// --- 3. Không có đối chiếu: tooltip 1 cột như cũ --------------------------
const katanaAlone = m.buildItemTipHtml({ id: 'katana', name: '🗡️ Katana', kind: 'weapon', desc: 'Kiếm Nhật sắc bén, sát thương cao (70 DMG)', weight: 1.4, qty: 1, weapon: { dmg: 70, range: 3.4, cd: 0.5, melee: true } });
check('no compare: vũ khí không đối chiếu thì 1 cột như cũ, không có bảng',
  katanaAlone.includes('Sát thương: 70') && !katanaAlone.includes('item-tip-compare'), katanaAlone);
const helmetAlone = m.buildItemTipHtml({ id: 'moto_helmet', name: '🪖 Mũ bảo hiểm', kind: 'mat', desc: 'Mũ xe máy', weight: 0.8, qty: 1, clothing: { slotLabel: 'Đầu', block: 0.15, durabilityMax: 100, wornDurability: 45 } });
check('no compare: quần áo không đối chiếu thì 1 cột như cũ',
  helmetAlone.includes('Độ bền: 45/100') && !helmetAlone.includes('item-tip-compare'), helmetAlone);

// --- 4. Wiring trong main3d ------------------------------------------------
check('wiring: context so sánh vũ khí đang cầm (khác món hover)',
  main3d.includes("if (state.equippedId && state.equippedId !== id)")
  && main3d.includes("input.compare = { name: eq.name, weapon: { dmg: eq.dmg, range: eq.range, cd: eq.cd, melee: eq.melee, ammoName: eq.ammoId ? ITEMS[eq.ammoId]?.name : undefined, pellets: eq.pellets, noise: eq.noise, ammoInBag: eq.ammoId ? countItem(eq.ammoId) : undefined, ammoInMag: eq.magSize !== undefined ? gunMags[state.equippedId]?.ammo : undefined, magSize: eq.magSize, jammed: gunMags[state.equippedId]?.jammed, condition: eq.magSize !== undefined ? gunMags[state.equippedId]?.condition : undefined } };"), '');
check('wiring: context truyền noise + đạn trong túi cho món hover',
  main3d.includes('noise: d.noise, ammoInBag: d.ammoId ? countItem(d.ammoId) : undefined'), '');
check('wiring: context so sánh quần áo cùng slot đang mặc (khác món hover)',
  main3d.includes('if (worn && worn.id !== id)')
  && main3d.includes("input.compare = { name: ITEMS[worn.id].name, clothing: { slotLabel: CLOTHING_SLOT_NAME[def.slot], block: wd.block, durabilityMax: wd.durabilityMax, wornDurability: worn.durability, warmC: wd.warmC } };"), '');
check('wiring: context truyền warmC cho quần áo',
  main3d.includes('warmC: def.warmC'), '');
check('wiring: tooltip so sánh thì nới rộng (item-tip-wide, cả hover lẫn tap)',
  count(main3d, "itemTipEl.classList.toggle('item-tip-wide', !!ctx.compare);") === 2, `got ${count(main3d, "itemTipEl.classList.toggle('item-tip-wide', !!ctx.compare);")}`);
check('wiring: hàng vũ khí trong [I] hiện số đạn tương thích trong túi',
  main3d.includes("const ammoLbl = d.kind === 'weapon' && d.ammoId && ITEMS[d.ammoId] ? ` · ${ITEMS[d.ammoId].name} trong túi: ${countItem(d.ammoId)}` : '';")
  && main3d.includes('${ammoLbl}'), '');

// --- 5. CSS + HTML ----------------------------------------------------------
check('css: bảng so sánh + số tốt hơn tô xanh + tooltip rộng (index.html)',
  indexHtml.includes('#item-tip.item-tip-wide { max-width: 380px; }')
  && indexHtml.includes('#item-tip .item-tip-compare table')
  && indexHtml.includes('#item-tip .item-tip-compare .item-tip-better'), '');
check('html: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');

// --- 6. Autotest + đăng ký --------------------------------------------------
check('autotest: có test itemcompare (NAMES + dispatch + method)',
  autoSrc.includes("'itemcompare',") && autoSrc.includes('itemcompare: () => this.autotestItemcompare()')
  && autoSrc.includes('async autotestItemcompare()'), '');
check('wiring: check_autotest3d pin 102 test (itemcompare là test thứ 58)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'itemcompare'"), '');
check('wiring: check_all đăng ký check_itemcompare3d',
  checkAll.includes("console.log('\\n=== check_itemcompare3d.mjs ===');")
  && checkAll.includes("spawnSync(process.execPath, ['scripts/check_itemcompare3d.mjs']"), '');

console.log(`\nitemcompare3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
