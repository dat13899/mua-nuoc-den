// Ngoại hình nhân vật chính — dân thường Hà Nội kiểu Project
// Zomboid (charlook): chọn màu da/tóc/áo/quần ở màn tạo nhân vật
// (nút swatch, mặc định giữ đúng màu rig cũ), lưu save fragment
// 'appearance' (optional, không bump v5); vũ khí cận chiến đeo sau
// lưng khi không cầm (ưu tiên katana). Quần áo mặc ngoài giữ nguyên
// refreshPlayerClothing() — không thêm món, không đổi số liệu.
// Run: node scripts/check_charlook3d.mjs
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

const out = join(tmpdir(), 'check-charlook3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-charlook3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const lookSrc = readFileSync('src/renderer3d/charlook3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const save3d = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const clothingSrc = readFileSync('src/renderer3d/clothing3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('charlook3d: no three import', !/from\s+['"]three['"]/.test(lookSrc), 'imports three');
check('charlook3d: no document usage', !/\bdocument\./.test(lookSrc), 'touches document');
check('charlook3d: no window usage', !/\bwindow\./.test(lookSrc), 'touches window');

// --- 1. Bảng màu: mặc định = đúng màu rig cũ ----------------------------
check('APPEARANCE_DEFAULTS: da 0xf2cfa8, tóc 0x1e1a16, áo 0x2f68a8, quần 0x3a3f4a',
  m.APPEARANCE_DEFAULTS.skin === 0xf2cfa8 && m.APPEARANCE_DEFAULTS.hair === 0x1e1a16
  && m.APPEARANCE_DEFAULTS.shirt === 0x2f68a8 && m.APPEARANCE_DEFAULTS.pants === 0x3a3f4a,
  JSON.stringify(m.APPEARANCE_DEFAULTS));
check('APPEARANCE_OPTIONS: da 3, tóc 3, áo 5, quần 4 lựa chọn',
  m.APPEARANCE_OPTIONS.skin.length === 3 && m.APPEARANCE_OPTIONS.hair.length === 3
  && m.APPEARANCE_OPTIONS.shirt.length === 5 && m.APPEARANCE_OPTIONS.pants.length === 4,
  `skin ${m.APPEARANCE_OPTIONS.skin.length} hair ${m.APPEARANCE_OPTIONS.hair.length} shirt ${m.APPEARANCE_OPTIONS.shirt.length} pants ${m.APPEARANCE_OPTIONS.pants.length}`);
check('mặc định là 1 lựa chọn hợp lệ trong mỗi trường',
  (Object.keys(m.APPEARANCE_DEFAULTS)).every((f) =>
    m.APPEARANCE_OPTIONS[f].some((o) => o.value === m.APPEARANCE_DEFAULTS[f])), '');
check('mọi lựa chọn có nhãn tiếng Việt, không trùng màu trong 1 trường',
  (Object.keys(m.APPEARANCE_OPTIONS)).every((f) => {
    const vals = m.APPEARANCE_OPTIONS[f].map((o) => o.value);
    return new Set(vals).size === vals.length && m.APPEARANCE_OPTIONS[f].every((o) => o.label.length > 0);
  }), '');
check('APPEARANCE_LABELS đủ 4 trường: Da/Tóc/Áo/Quần',
  m.APPEARANCE_LABELS.skin === 'Màu da' && m.APPEARANCE_LABELS.hair === 'Màu tóc'
  && m.APPEARANCE_LABELS.shirt === 'Màu áo' && m.APPEARANCE_LABELS.pants === 'Màu quần', '');

// --- 2. sanitizeAppearance: save cũ/hỏng về mặc định ----------------------
check('sanitize: undefined/null/string/array -> mặc định cũ',
  JSON.stringify(m.sanitizeAppearance(undefined)) === JSON.stringify(m.APPEARANCE_DEFAULTS)
  && JSON.stringify(m.sanitizeAppearance(null)) === JSON.stringify(m.APPEARANCE_DEFAULTS)
  && JSON.stringify(m.sanitizeAppearance('x')) === JSON.stringify(m.APPEARANCE_DEFAULTS)
  && JSON.stringify(m.sanitizeAppearance([1])) === JSON.stringify(m.APPEARANCE_DEFAULTS), '');
check('sanitize: {} -> mặc định; màu hợp lệ giữ nguyên, màu lạ về mặc định từng trường',
  JSON.stringify(m.sanitizeAppearance({})) === JSON.stringify(m.APPEARANCE_DEFAULTS)
  && m.sanitizeAppearance({ shirt: 0xa83232, pants: 0x999999 }).shirt === 0xa83232
  && m.sanitizeAppearance({ shirt: 0xa83232, pants: 0x999999 }).pants === 0x3a3f4a
  && m.sanitizeAppearance({ skin: '0xf7d7b0' }).skin === 0xf2cfa8, '');
check('sanitize: đủ 4 màu hợp lệ thì giữ nguyên cả 4',
  JSON.stringify(m.sanitizeAppearance({ skin: 0xc68e5e, hair: 0x6b4423, shirt: 0xa83232, pants: 0x2e4a6b }))
  === JSON.stringify({ skin: 0xc68e5e, hair: 0x6b4423, shirt: 0xa83232, pants: 0x2e4a6b }), '');

// --- 3. pickBackWeaponId: ưu tiên katana, loại trừ đồ đang cầm -----------
check('pickBackWeaponId: có katana thì lấy katana (dù không đứng đầu túi)',
  m.pickBackWeaponId(['bat', 'katana', 'axe'], null) === 'katana', '');
check('pickBackWeaponId: không katana thì lấy cận chiến đầu tiên trong túi',
  m.pickBackWeaponId(['bat', 'axe'], null) === 'bat', '');
check('pickBackWeaponId: đồ đang cầm bị loại — cầm katana thì lấy bat, cầm bat thì lấy katana',
  m.pickBackWeaponId(['katana', 'bat'], 'katana') === 'bat'
  && m.pickBackWeaponId(['katana', 'bat'], 'bat') === 'katana', '');
check('pickBackWeaponId: chỉ có đồ đang cầm / túi rỗng -> null (lưng trống)',
  m.pickBackWeaponId(['katana'], 'katana') === null && m.pickBackWeaponId([], null) === null, '');
check('pickBackWeaponId: cầm súng (không phải cận chiến) thì vẫn đeo katana',
  m.pickBackWeaponId(['katana', 'bat'], 'pistol_9mm') === 'katana', '');

// --- 4. Save fragment: đăng ký đúng id/key, cuối danh sách ---------------
m.registerAppearanceSave();
check('fragment: id appearance, key appearance (đăng ký 1 mình)',
  JSON.stringify(m.saveFragmentIds()) === JSON.stringify(['appearance'])
  && JSON.stringify(m.saveFragmentKeys()) === JSON.stringify(['appearance']),
  `${JSON.stringify(m.saveFragmentIds())} / ${JSON.stringify(m.saveFragmentKeys())}`);
check('save3d: SaveCtx có host appearance', save3d.includes('appearance?: AppearanceSaveHost'), '');
check('main3d: đăng ký fragment sau invpolish (cuối danh sách)',
  main3d.indexOf('registerInvpolishSave();') < main3d.indexOf('registerAppearanceSave();'), '');
check('check_save3d: EXPECTED_IDS/KEYS kết thúc bằng calories (sau onboard)',
  checkSave.includes("'hotbar', 'invpolish', 'craftfilter', 'playtime', 'appearance', 'onboard', 'panic', 'reload', 'moodstats', 'calories']")
  && checkSave.includes("'hotbar', 'favorites', 'favRecipes', 'playtimeSec', 'appearance', 'hintsShown', 'panic', 'gunMags', 'moodstats', 'calories']"), '');

// --- 5. Wiring main3d: vật liệu gốc + áp màu + vũ khí lưng ---------------
check('main3d: giữ tham chiếu vật liệu gốc playerBaseMats (skin/shirt/pants/hair)',
  main3d.includes('const playerBaseMats = {') && main3d.includes('Object.assign(playerBaseMats, { skin, shirt, pants, hair: hairMat })'), '');
check('main3d: applyAppearance setHex cả 4 vật liệu + refreshBackWeapon',
  main3d.includes('playerBaseMats.skin.color.setHex(appearance.skin)')
  && main3d.includes('playerBaseMats.hair.color.setHex(appearance.hair)')
  && main3d.includes('playerBaseMats.shirt.color.setHex(appearance.shirt)')
  && main3d.includes('playerBaseMats.pants.color.setHex(appearance.pants)')
  && main3d.includes('refreshBackWeapon();'), '');
check('main3d: buildWeaponMeshes dùng chung cho tay + lưng (không copy 2 bản mesh)',
  main3d.includes('function buildWeaponMeshes(id: string, target: THREE.Group)')
  && main3d.includes('buildWeaponMeshes(id, w)') && main3d.includes('buildWeaponMeshes(id, g)')
  && !main3d.includes('function refreshPlayerWeapon(): void {\n  const w = playerRig.weapon;\n  while (w.children.length > 0) w.remove(w.children[0]);\n  const id = state.equippedId;\n  if (!id) return;\n  const def = ITEMS[id];'), '');
check('main3d: refreshBackWeapon chỉ build lại khi id đổi + gọi mỗi frame trong updatePlayerRig',
  main3d.includes('if (id === lastBackWeaponId) return;')
  && main3d.includes('refreshBackWeapon();\n}') && main3d.includes('backWeaponIdNow()'), '');
check('main3d: backWeaponIdNow chỉ lấy vũ khí cận chiến trong túi, loại trừ đồ đang cầm',
  main3d.includes("ITEMS[st.id]?.kind === 'weapon' && ITEMS[st.id]?.melee")
  && main3d.includes('pickBackWeaponId(ownedMelee, state.equippedId)'), '');
check('main3d: nhóm lưng gắn vào hips (chéo sau ba lô, z -0.62, phóng 1.4x để đọc được)',
  main3d.includes('playerBackWeapon.position.set(0, 0.6, -0.62)')
  && main3d.includes('playerBackWeapon.rotation.z = -0.8')
  && main3d.includes('playerBackWeapon.scale.setScalar(1.4)')
  && main3d.includes('hips.add(playerBackWeapon)'), '');

// --- 6. Màn tạo nhân vật: picker + reset + áp khi bắt đầu -----------------
check('main3d: renderAppearancePicker vẽ 4 hàng swatch (skin/hair/shirt/pants) + click đổi selectedAppearance',
  main3d.includes('function renderAppearancePicker()') && main3d.includes("data-app-field=\"${field}\"")
  && main3d.includes("selectedAppearance[field] = Number(btn.getAttribute('data-app-value'))")
  && main3d.includes("APPEARANCE_LABELS[field]"), '');
check('main3d: renderCreationUI gọi renderAppearancePicker',
  main3d.includes('renderAppearancePicker();\n  showCreateDetail'), '');
check('main3d: mở màn tạo mới reset ngoại hình về mặc định (như nghề/trait)',
  main3d.includes('selectedAppearance = { ...APPEARANCE_DEFAULTS };'), '');
check('main3d: bắt đầu mới lấy ngoại hình đã chọn + applyAppearance (sau refreshPlayerClothing)',
  main3d.indexOf('appearance = { ...selectedAppearance };') > main3d.indexOf('refreshPlayerClothing();')
  && main3d.includes('appearance = { ...selectedAppearance };')
  && main3d.includes('applyAppearance();'), '');
check('main3d: autotestHost có hook appearance + backWeaponId + backWeaponMeshCount',
  main3d.includes('appearance: () => appearance,')
  && main3d.includes('setAppearance: (a: Appearance) => { appearance = a; applyAppearance(); },')
  && main3d.includes('appearanceColors: () => ({ skin: playerBaseMats.skin.color.getHex()')
  && main3d.includes('backWeaponId: () => backWeaponIdNow(),')
  && main3d.includes('backWeaponMeshCount: () => playerBackWeapon.children.length,'), '');

// --- 7. HTML: section + CSS swatch, index.html == 3d.html ----------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có section Ngoại hình + div #create-appearance`,
    html.includes('Ngoại hình</div>') && html.includes('<div id="create-appearance"></div>'), 'missing');
  check(`${label}: CSS .app-swatch 24px + .selected viền vàng #f7d37a`,
    html.includes('.app-swatch { width: 24px; height: 24px;')
    && html.includes('.app-swatch.selected { border-color: #f7d37a;'), 'missing');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 8. Quần áo mặc ngoài không đổi ----------------------------------------
check('clothing3d: vẫn 7 món, không thêm món mới',
  (clothingSrc.match(/id: '\w+', slot: '/g) || []).length === 7, String((clothingSrc.match(/id: '\w+', slot: '/g) || []).length));
check('main3d: refreshPlayerClothing vẫn được gọi khi bắt đầu mới (áo khoác phủ trên áo gốc)',
  main3d.includes('refreshPlayerClothing();'), '');
check('charlook3d: không đụng clothingWorn / không đổi số liệu quần áo',
  !lookSrc.includes('clothingWorn') && !lookSrc.includes('CLOTHING'), '');

// --- 9. Autotest + wiring ---------------------------------------------------
check('autotest: có test charlook (NAMES + dispatch + method)',
  autoSrc.includes("'charlook'") && autoSrc.includes('charlook: () => this.autotestCharlook()')
  && autoSrc.includes('async autotestCharlook()'), '');
check('autotest: charlook kiểm màu áo đỏ + tóc nâu trên vật liệu thật, save/load giữ màu, lưng katana hiện/mất, áo khoác phủ đúng',
  autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes('0xa83232')
  && autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes('0x6b4423')
  && autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes('appearanceColors()')
  && autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes("backWeaponId()")
  && autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes("backWeaponMeshCount()")
  && autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes('winter_jacket')
  && autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes('saveGame')
  && autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes('readSave')
  && autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes('confirm-ok')
  && autoSrc.slice(autoSrc.indexOf('async autotestCharlook')).includes('currentSaveSlot = 2'), '');
check('wiring: check_autotest3d pin 102 test (charlook là test thứ 65)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'charlook'"), '');
check('wiring: check_all đăng ký check_charlook3d.mjs', checkAll.includes('check_charlook3d.mjs'), 'not registered');
check('README: có mục ngoại hình nhân vật', readme.includes('Ngoại hình') && readme.includes('check_charlook3d.mjs'), 'README not updated');

console.log(`\ncharlook3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
