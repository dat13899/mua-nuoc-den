// loop10-feedback check (node, no browser): loạt thông báo /
// feedback sai gom từ kiểm mắt đợt 6 — chỉ sửa text / điều kiện
// hiển thị, KHÔNG đụng logic gameplay.
//
// (a) Nút chế / toast chế đồ phải nói ĐÚNG lý do kẹt: thiếu món
//     nào (kèm số còn thiếu + số đang có) hay thiếu cấp kỹ năng
//     nào (kèm cấp hiện tại → cấp cần). Bug gốc: thùng mưa đủ đồ
//     mà thiếu Chế tạo 3 vẫn báo "Thiếu đồ" / "Không đủ nguyên
//     liệu". Áp chung cho mọi công thức có yêu cầu cấp (chế tạo +
//     da/gân/xương + nấu ăn).
// (b) Modal loot: tiêu đề phải là TÊN TỦ THẬT theo loại container
//     (tủ lạnh / tủ bếp / tủ quần áo / kệ hàng / quầy bếp / bàn
//     làm việc — từ FURN_LABEL_VI, không hardcode), tủ trống phải
//     báo rõ bằng tên tủ, bấm "Lấy tất cả" trên tủ trống phải có
//     toast. KHÔNG chạm logic loot (openLootModal / renderLootModal
//     ngoài phần tiêu đề / empty-state / toast — xem
//     check_lootmodal3d.mjs cho phần P0).
// (c) Cảnh báo "Túi quá nặng (8.6/12.0 kg)!" hiện cả khi chưa quá
//     giới hạn: toast addItem() phải hiện SỐ KG SẼ CÓ sau khi nhặt
//     (vượt trần thật), và vừa đúng giới hạn vẫn nhặt được (kể cả
//     bao da +4 kg → trần 16 kg).
// (d) Debug "Cho đồ" quá nặng thì im lặng: phải toast rõ món nào
//     + nặng bao nhiêu + túi còn trống bao nhiêu.
//
// Runtime test của pure module src/renderer3d/craftFeedback3d.ts
// (bundle trực tiếp bằng esbuild, như check_hidecraft3d.mjs) +
// static wiring asserts trên src/renderer3d/main3d.ts, index.html
// và src/renderer3d/interior3d.ts.
// Fail-on-old: FAILS on master 9a62ec7 (no craftFeedback3d.ts,
// nút chế vẫn 'Thiếu đồ', tiêu đề modal vẫn tĩnh "Lục tủ đồ",
// addItem toast vẫn hiện số kg hiện tại, debugGiveItem không có
// pre-check fitsWeight).
// Run: node scripts/check_feedback10.mjs
//   (optional: node scripts/check_feedback10.mjs --main3d <path>
//    --html <path> để check một bản main3d/index.html khác, vd
//    bản pre-fix cho fail-on-old run)
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { buildSyncCached } from './check-bundle-cache.mjs';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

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

const argVal = (flag) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : null;
};
const main3dPath = argVal('--main3d') ?? 'src/renderer3d/main3d.ts';
const htmlPath = argVal('--html') ?? 'index.html';

// --- runtime: pure module --------------------------------------------
let F = null;
try {
  const out = join(tmpdir(), 'feedback10-bundle.mjs');
  buildSync({
    entryPoints: ['src/renderer3d/craftFeedback3d.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
  F = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
} catch (e) {
  console.log(`FAIL  craftFeedback3d: bundle failed: ${e.message}`);
  process.exit(1);
}
const {
  missingItemsBlocker, skillBlocker, hideCraftBlocker, rainBarrelBlocker,
  shortBlocker, fitsWeight, overweightAddText, debugGiveOverweightText,
} = F;
let H = null;
try {
  const outH = join(tmpdir(), 'feedback10-hidecraft-bundle.mjs');
  buildSyncCached({
    entryPoints: ['src/renderer3d/hidecraft3d.ts'],
    bundle: true,
    format: 'esm',
    outfile: outH,
    logLevel: 'silent',
  });
  H = await import(pathToFileURL(outH).href + `?v=${Date.now()}`);
} catch (e) {
  console.log(`FAIL  hidecraft3d: bundle failed: ${e.message}`);
  process.exit(1);
}
const { findHideCraftRecipe, effMaxWeightKg } = H;

// --- (a) missing-items blocker ------------------------------------------
const names = { plank: 'Ván gỗ', nails: 'Đinh', cloth: 'Vải', water_bottle: 'Nước suối', fuel: 'Can xăng' };
const nameOf = (id) => names[id] ?? id;
check('(a) missing: đủ đồ → null',
  missingItemsBlocker([{ id: 'plank', qty: 4 }], () => 4, nameOf) === null, '');
check('(a) missing: thiếu 2 ván (có 2/4) — kèm số còn thiếu + số đang có',
  missingItemsBlocker([{ id: 'plank', qty: 4 }], (id) => (id === 'plank' ? 2 : 9), nameOf)
    === 'Thiếu Ván gỗ ×2 (có 2/4)',
  missingItemsBlocker([{ id: 'plank', qty: 4 }], (id) => (id === 'plank' ? 2 : 9), nameOf) ?? '');
check('(a) missing: thiếu nhiều món thì liệt kê hết',
  missingItemsBlocker(
    [{ id: 'plank', qty: 4 }, { id: 'nails', qty: 4 }, { id: 'cloth', qty: 1 }],
    (id) => (id === 'plank' ? 2 : id === 'nails' ? 0 : 1), nameOf)
    === 'Thiếu Ván gỗ ×2 (có 2/4) + Đinh ×4 (có 0/4)',
  '');
check('(a) missing: vừa đúng số lượng thì không thiếu',
  missingItemsBlocker([{ id: 'plank', qty: 2 }, { id: 'nails', qty: 4 }], (id) => (id === 'plank' ? 2 : 4), nameOf) === null, '');

// --- (a) skill blocker ----------------------------------------------------
check('(a) skill: Chế tạo 0 < 3 → "Cần Chế tạo 3 (đang 0)"',
  skillBlocker('Chế tạo', 3, 0) === 'Cần Chế tạo 3 (đang 0)', skillBlocker('Chế tạo', 3, 0) ?? '');
check('(a) skill: đủ cấp → null',
  skillBlocker('Chế tạo', 3, 3) === null && skillBlocker('Chế tạo', 3, 5) === null, '');
check('(a) skill: cấp lẻ 2.9 làm tròn xuống 2 → vẫn thiếu',
  skillBlocker('Chế tạo', 3, 2.9) === 'Cần Chế tạo 3 (đang 2)', skillBlocker('Chế tạo', 3, 2.9) ?? '');

// --- (a) rain barrel: bug gốc ---------------------------------------------
check('(a) rain barrel: đủ đồ + Mộc 2 → báo THIẾU CẤP, không báo thiếu đồ',
  rainBarrelBlocker(4, 4, 1, 2) === 'Cần Mộc 3 (đang 2)', rainBarrelBlocker(4, 4, 1, 2) ?? '');
check('(a) rain barrel: đủ đồ + Mộc 3 → null (chế được)',
  rainBarrelBlocker(4, 4, 1, 3) === null, '');
check('(a) rain barrel: thiếu 2 ván + đủ cấp → báo thiếu ván, không báo thiếu cấp',
  rainBarrelBlocker(2, 4, 1, 5) === 'Thiếu Ván gỗ ×2 (có 2/4)', rainBarrelBlocker(2, 4, 1, 5) ?? '');
check('(a) rain barrel: vừa thiếu cấp vừa thiếu đồ → cấp báo trước',
  rainBarrelBlocker(0, 0, 0, 0) === 'Cần Mộc 3 (đang 0)', rainBarrelBlocker(0, 0, 0, 0) ?? '');

// --- (a) hide recipes -------------------------------------------------------
const hideNames = {
  deer_hide: 'Da hươu', rabbit_pelt: 'Da thỏ', thread: 'Chỉ',
  bone_glue: 'Keo xương', bone: 'Xương thú', sinew: 'Gân thú',
  plank: 'Ván gỗ', bowstring: 'Dây cung', cloth: 'Vải',
};
const hideNameOf = (id) => hideNames[id] ?? id;
const vest = findHideCraftRecipe('leather_vest');
const pouch = findHideCraftRecipe('leather_pouch');
const bow = findHideCraftRecipe('bow');
check('(a) hide: áo da đủ đồ + Chế tạo 2 (cần 3) → báo thiếu cấp',
  hideCraftBlocker(vest, () => 99, 2, hideNameOf) === 'Cần Chế tạo 3 (đang 2)',
  hideCraftBlocker(vest, () => 99, 2, hideNameOf) ?? '');
check('(a) hide: áo da đủ cấp + thiếu keo xương → báo thiếu keo',
  hideCraftBlocker(vest, (id) => (id === 'bone_glue' ? 0 : 99), 3, hideNameOf)
    === 'Thiếu Keo xương ×1 (có 0/1)',
  hideCraftBlocker(vest, (id) => (id === 'bone_glue' ? 0 : 99), 3, hideNameOf) ?? '');
check('(a) hide: bao da thiếu cả 2 phương án da → liệt kê "hoặc"',
  hideCraftBlocker(pouch, (id) => (id === 'rabbit_pelt' ? 1 : id === 'thread' ? 2 : 0), 2, hideNameOf)
    === 'Thiếu Da hươu ×1 (có 0/1) hoặc Da thỏ ×1 (có 1/2)',
  hideCraftBlocker(pouch, (id) => (id === 'rabbit_pelt' ? 1 : id === 'thread' ? 2 : 0), 2, hideNameOf) ?? '');
check('(a) hide: cung đủ đồ + đủ cấp → null',
  hideCraftBlocker(bow, () => 99, 2, hideNameOf) === null, '');
check('(a) shortBlocker: nút chỉ lấy món thiếu đầu tiên',
  shortBlocker('Thiếu Ván gỗ ×2 (có 2/4) + Đinh ×4 (có 0/4)') === 'Thiếu Ván gỗ ×2 (có 2/4)'
  && shortBlocker('Thiếu Da hươu ×1 (có 0/1) hoặc Da thỏ ×1 (có 1/2)') === 'Thiếu Da hươu ×1 (có 0/1)'
  && shortBlocker('Cần Chế tạo 3 (đang 0)') === 'Cần Chế tạo 3 (đang 0)', '');

// --- (c) overweight: vừa đúng giới hạn + bao da ----------------------------
check('(c) fits: 8.6 + 3.4 = 12.0 vừa đúng trần 12 → ĐƯỢC',
  fitsWeight(8.6, 3.4, 12) === true, '');
check('(c) fits: 8.6 + 3.5 = 12.1 vượt trần 12 (+0.01 dung sai) → KHÔNG',
  fitsWeight(8.6, 3.5, 12) === false, '');
check('(c) fits: túi rỗng + 12 kg vừa đúng trần → ĐƯỢC',
  fitsWeight(0, 12, 12) === true, '');
check('(c) fits: bao da +4 kg → trần 16: 12 + 4 = 16 vừa đúng → ĐƯỢC',
  effMaxWeightKg(false, false, true) === 16 && fitsWeight(12, 4, 16) === true, '');
check('(c) fits: bao da +4 kg: 12 + 4.1 = 16.1 vượt trần 16 → KHÔNG',
  fitsWeight(12, 4.1, 16) === false, '');
check('(c) toast: hiện SỐ KG SẼ CÓ (12.5/12.0), không hiện số kg hiện tại (11.5/12.0)',
  (() => {
    const t = overweightAddText('Ván gỗ', 1, 1.0, 11.5, 12);
    return t.includes('12.5/12.0') && !t.includes('11.5/12.0') && t.includes('Ván gỗ');
  })(), overweightAddText('Ván gỗ', 1, 1.0, 11.5, 12));
check('(c) toast: trường hợp bug gốc — đang 8.6 kg nhặt thêm 4 kg → hiện 12.6/12.0 (vượt thật)',
  overweightAddText('Ván gỗ', 4, 1.0, 8.6, 12).includes('12.6/12.0'),
  overweightAddText('Ván gỗ', 4, 1.0, 8.6, 12));

// --- (d) debug give ---------------------------------------------------------
check('(d) debug toast: món nào + nặng bao nhiêu + túi còn trống bao nhiêu',
  (() => {
    const t = debugGiveOverweightText('Ván gỗ', 4, 1.0, 8.6, 12);
    return t.includes('Ván gỗ') && t.includes('×4') && t.includes('4.0 kg')
      && t.includes('3.4 kg') && t.includes('8.6/12.0');
  })(), debugGiveOverweightText('Ván gỗ', 4, 1.0, 8.6, 12));

// --- static wiring: main3d.ts ----------------------------------------------
const main3d = readFileSync(main3dPath, 'utf8');
const dbg3d = readFileSync('src/renderer3d/debug3d.ts', 'utf8'); // S11: debugGiveItem sống ở đây
const invSrc = readFileSync('src/renderer3d/inventory3d.ts', 'utf8'); // S10a: addItem logic lives here
const html = readFileSync(htmlPath, 'utf8');
const interior3d = readFileSync('src/renderer3d/interior3d.ts', 'utf8');
const interior = readFileSync('src/interior.ts', 'utf8');

check('(a) wiring: main3d import blocker helpers từ craftFeedback3d',
  main3d.includes("from './craftFeedback3d'")
  && ['missingItemsBlocker', 'hideCraftBlocker', 'rainBarrelBlocker', 'shortBlocker']
    .every((f) => main3d.includes(f)), '');
check('(a) wiring: nút chế hiện shortBlocker(blocker), không còn "Thiếu đồ" làm nhãn nút chế',
  main3d.includes("shortBlocker(r.blocker ?? 'Thiếu đồ')")
  && !/data-craft="\$\{r\.id\}"\}>\$\{r\.ok \? 'Chế tạo' : 'Thiếu đồ'\}/.test(main3d), '');
check('(a) wiring: rain_barrel dùng rainBarrelBlocker, hide dùng hideCraftBlocker',
  main3d.includes('blocker: rainBarrelBlocker(countItem(')
  && main3d.includes('blocker: hideCraftBlocker(r, (id) => countItem(id), deep.skills.crafting.level, itemName)'), '');
check('(a) wiring: toast khi bấm nút chế kẹt lấy blockerById (không toast chung chung)',
  main3d.includes('blockerById.get(id) ?? ') && main3d.includes('const blockerById = new Map(recipes.map((r) => [r.id, r.blocker]));'), '');
check('(a) wiring: nút nấu cũng hiện shortBlocker(cookBlocker(r)) + toast cookBlocker',
  main3d.includes("shortBlocker(cookBlocker(r) ?? 'Thiếu đồ')")
  && main3d.includes('showToast(cookBlocker(r) ?? '), '');
check('(b) wiring: tiêu đề modal lấy tên thật từ FURN_LABEL_VI[lootKind]',
  main3d.includes('FURN_LABEL_VI[activeLootTarget.lootKind] ?? activeLootTarget.title'), '');
check('(b) wiring: activeLootTarget lưu lootKind',
  main3d.includes('lootKind: string; bIdx?') && main3d.includes('activeLootTarget = { key, title, lootKind, bIdx, fIdx }'), '');
check('(b) wiring: tủ trống báo bằng tên tủ thật ("${lootLabel} trống")',
  main3d.includes('${lootLabel} trống'), '');
check('(b) wiring: "Lấy tất cả" trên tủ trống toast tên tủ + "không có gì để lấy"',
  main3d.includes('trống, không có gì để lấy.'), '');
check('(b) wiring: index.html không còn tiêu đề chung "Lục tủ đồ"',
  !html.includes('Lục tủ đồ'), '');
check('(b) wiring: FURN_LABEL_VI phủ đủ mọi loại container trong src/interior.ts',
  (() => {
    const kinds = [...interior.matchAll(/container: '([a-z]+)'/g)].map((m) => m[1]);
    const uniq = [...new Set(kinds)];
    return uniq.length > 0 && uniq.every((k) => new RegExp(`^  ${k}: '`, 'm').test(interior3d));
  })(), '');
check('(c) wiring: addItem toast dùng overweightAddText (số kg sẽ có), không còn mẫu cũ hiện số kg hiện tại (S10a: logic add trong inventory3d, toast trong host main3d)',
  invSrc.includes('this.host.onOverweight(def.name, qty, def.weight, this.totalWeight(), cap);')
  && main3d.includes('showToast(overweightAddText(name, qty, weight, currentKg, cap));')
  && !main3d.includes("showToast(`⚠️ Túi quá nặng (${totalWeight().toFixed(1)}/${cap.toFixed(1)} kg)!`);")
  && !invSrc.includes('Túi quá nặng (${'), '');
check('(c) wiring: điều kiện chặn addItem vẫn là vượt trần + 0.01 (vừa đúng giới hạn vẫn được) (S10a)',
  invSrc.includes('if (this.totalWeight() + def.weight * qty > cap + 0.01) {'), '');
check('(d) wiring: debugGiveItem pre-check fitsWeight + toast chi tiết TRƯỚC addItem (S11: debug3d.ts)',
  (() => {
    const start = dbg3d.indexOf('debugGiveItem(id: string, qty: number)');
    const end = dbg3d.indexOf('debugBuildPanel()', start);
    const body = dbg3d.slice(start, end);
    return body.includes('fitsWeight(this.h.totalWeight(), def.weight * n, cap)')
      && body.includes('debugGiveOverweightText(def.name, n, def.weight, this.h.totalWeight(), cap)')
      && body.indexOf('fitsWeight(') < body.indexOf('addItem(id, Math.floor(qty))');
  })(), '');
check('(d) wiring: debugGiveItem vẫn gọi addItem(id, Math.floor(qty)) làm backstop (S11: debug3d.ts)',
  dbg3d.includes('addItem(id, Math.floor(qty))'), '');

console.log(fail === 0 ? `\nALL FEEDBACK10 CHECKS PASSED (${total} asserts)` : `\nFEEDBACK10 CHECKS FAILED: ${fail}/${total}`);
process.exit(fail === 0 ? 0 : 1);
