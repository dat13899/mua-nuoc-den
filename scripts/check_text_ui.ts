// Self-check: pass text/UI — khac phuc triet de text + UI/UX (sau anh live cua user).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_text_ui.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const html = fs.readFileSync(root + 'index.html', 'utf8');
const uiSrc = fs.readFileSync(root + 'src/ui.ts', 'utf8');

// Loading 1: khong con manh "() => `" hay backtick thua trong index.html —
// chung hien thanh chu "() =) '" tren man loading (text node trong #bootScreen)
// va lam hong ca rule CSS .boot-lanterns + @media prefers-reduced-motion.
assert.ok(!html.includes('() =>'), 'index.html con manh "() =>" — chu thua se hien tren man loading');
assert.ok(!html.includes('`'), 'index.html con dau backtick thua — text node "`" se hien tren man loading');
assert.ok(html.includes('/* Den troi bay len, nha san soi bong xuong nuoc (huong E, mon 1) */'),
  'index.html thieu comment den troi (da bi xoa cung manh thua thi sai)');

// Loading 2: bam choi ("XUONG GHE") phai dong menu TRUOC khi hien loading —
// dialog showModal nam o top layer, tren moi z-index, nen loading hien truoc
// se bi menu che/dim (chu loading chong len giua man hinh).
const deployIdx = uiSrc.indexOf("this.el('deployBtn').onclick");
assert.ok(deployIdx > -1, 'ui.ts thieu handler deployBtn');
const deployBlock = uiSrc.slice(deployIdx, deployIdx + 1500);
const closeIdx = deployBlock.indexOf("this.closeDialog(this.startDialog, 'deploy')");
const showIdx = deployBlock.indexOf("this.showRunLoading('Đang dọn làng...')");
assert.ok(closeIdx > -1 && showIdx > -1, 'deployBtn phai co ca closeDialog(startDialog) va showRunLoading');
assert.ok(closeIdx < showIdx, 'deployBtn phai dong menu TRUOC khi hien loading (closeDialog truoc showRunLoading)');
assert.ok(deployBlock.includes('Fix text loading'), 'deployBtn thieu comment giai thich thu tu dong menu / hien loading');

// Quest menu: panel muc tieu thanh menu nhiem vu an mo rong, chia 2 nhom
// CHINH (muc tieu chuong) truoc, PHU (nho viec + thu thach) sau; moi nhom
// thu gon/mo rieng; trang thai mo/dong giu nguyen khi sync.
const gameSrc = fs.readFileSync(root + 'src/game.ts', 'utf8');
const css = fs.readFileSync(root + 'src/style.css', 'utf8');
assert.ok(html.includes('id="questMenuPanel"'), 'index.html thieu questMenuPanel');
assert.ok(html.includes('id="questMenuHeader"') && html.includes('id="questMainToggle"') && html.includes('id="questSideToggle"'), 'quest menu thieu header/toggle chinh/phu');
assert.ok(html.indexOf('id="questMainToggle"') < html.indexOf('id="questSideToggle"'), 'nhom CHINH phai dung truoc nhom PHU trong quest menu');
assert.ok(!html.includes('id="riverObjectiveText"') && !html.includes('id="riverChecklist"'), 'index.html con panel muc tieu cu (riverObjectiveText/riverChecklist)');
assert.ok(uiSrc.includes('sideQuests'), 'ui.ts syncHud phai nhan sideQuests (nhiem vu phu)');
assert.ok(uiSrc.includes('questMenuOpen') && uiSrc.includes('toggleQuestMenu'), 'ui.ts thieu trang thai/toggle menu nhiem vu');
assert.ok(gameSrc.includes('private sideQuests()'), 'game.ts thieu sideQuests() (nho viec + thu thach -> nhom PHU)');
assert.ok(!gameSrc.includes('this.requests.forEach((r, i) =>'), 'game.ts con ve nho viec bang canvas (trung lap voi menu nhiem vu)');
assert.ok(css.includes('.quest-menu-header'), 'style.css thieu CSS menu nhiem vu');
assert.ok(css.includes('.quest-menu-body[hidden]'), 'style.css thieu rule .quest-menu-body[hidden] (display:flex de mat [hidden], menu luon mo)');

console.log('check_text_ui: OK');
