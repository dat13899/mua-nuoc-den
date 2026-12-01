// Self-check: pass text/UI — khac phuc triet de text + UI/UX (sau anh live cua user).
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_text_ui.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { classifyChatKind, CHAT_TABS } from '../src/chat_kind.ts';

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

// Chat box: banner su kien + toast thanh tich cu bi xoa han; moi thong bao
// vao lich su chat ben trai, chia tab theo loai (toi da 3 loai + TAT CA).
assert.ok(!html.includes('id="eventBanner"'), 'index.html con #eventBanner cu (phai thay bang o chat)');
assert.ok(!html.includes('id="achievementToast"'), 'index.html con #achievementToast cu (phai thay bang o chat)');
assert.ok(html.includes('id="chatBox"') && html.includes('id="chatToggle"') && html.includes('id="chatLog"'), 'index.html thieu o chat (chatBox/chatToggle/chatLog)');
for (const tab of ['all', 'event', 'reward', 'system']) {
  assert.ok(html.includes(`data-chat-tab="${tab}"`), `index.html thieu tab chat "${tab}"`);
}
assert.ok(CHAT_TABS.length === 4 && CHAT_TABS[0].id === 'all', 'chat_kind.ts phai co dung 4 tab, TAT CA dung dau');
assert.ok(uiSrc.includes('showEventBanner(text: string'), 'ui.ts phai giu chu ky showEventBanner (153 caller)');
assert.ok(uiSrc.includes('this.chatLog(text)'), 'showEventBanner phai day tin vao o chat (chatLog)');
assert.ok(uiSrc.includes("this.chatLog(`🏅 HUY HIỆU MỚI:"), 'showAchievementToast phai day huy hieu vao o chat (tab THUONG)');
assert.ok(uiSrc.includes('chatLog(text: string'), 'ui.ts thieu chatLog');
assert.ok(uiSrc.includes('setChatTab(') && uiSrc.includes('toggleChat()') && uiSrc.includes('clearChat()'), 'ui.ts thieu setChatTab/toggleChat/clearChat');
assert.ok(uiSrc.includes('isBannerShowing()') && uiSrc.includes('this.lastChatAt'), 'isBannerShowing phai giu throttle 3s (chong spam tin Me Nuoc Den)');
assert.ok(!uiSrc.includes('eventBanner') && !uiSrc.includes('achievementToast'), 'ui.ts con tham chieu banner/toast cu');
assert.ok(gameSrc.includes('this.ui.clearChat()'), 'game.ts startNewRun phai xoa lich su chat (lich su theo run)');
assert.ok(css.includes('.chat-box') && css.includes('.chat-tab') && css.includes('.chat-log'), 'style.css thieu CSS o chat');
assert.ok(css.includes('.chat-tab-badge[hidden]'), 'style.css thieu rule .chat-tab-badge[hidden] (display:inline-block de mat [hidden], badge hien ca khi 0)');
assert.ok(!css.includes('.event-banner') && !css.includes('.achievement-toast'), 'style.css con CSS banner/toast cu');
// Phan loai: chay that ham classifyChatKind tren cac tin that trong game.
const cases: [string, string][] = [
  ['🌊 MÙA LŨ bắt đầu! Nước dâng cao, chúng kéo lên đông hơn 15%.', 'event'],
  ['🌆 Chập tối rồi, còn 3 dân ngoài đồng chưa về nhà.', 'event'],
  ['🎭 Đêm rằm, gánh hát bội dựng sân khấu ở sân đình!', 'event'],
  ['🌕 BÓNG TRĂNG! Đêm trăng máu có một Người Chìm khổng lồ trồi lên.', 'event'],
  ['🚣 Đua ghe ngo đêm rằm bắt đầu! Ghe làng với ghe xóm bên đang rẽ nước.', 'event'],
  ['🐢 Rùa Vàng ngoi lên giữa sông! Ai tới được gần thì được ngài ban phúc.', 'event'],
  ['☄️ Mưa sao băng! Đá trời rơi rào rào, coi vòng đỏ mà né.', 'event'],
  ['⛈ Bão lớn ập tới! Dân làng còn ngoài đồng run lẩy bẩy.', 'event'],
  ['🧧 Sớ cầu an dán trước cửa đình linh nghiệm: đêm nay Người Chìm kéo lên ít hơn 20%.', 'event'],
  ['🚣 Ghe ngo làng về nhất! Thắng cược $50, cả làng vui.', 'reward'],
  ['⚓ Lục xác ghe đắm: +$120. Hũ sành còn nút sáp.', 'reward'],
  ['⚱️ Đào trúng hũ vàng chôn! $240, 2 sắt, 2 dầu, một lá bùa.', 'reward'],
  ['🏅 Tước hiệu mới: Kẻ Trụ Đêm — trụ 5 đêm vô tận!', 'reward'],
  ['☀️ Trời hửng sáng. Bạn đã qua được đêm thứ 2. Qua đêm an toàn được +20 Hồn.', 'reward'],
  ['💾 Đã xuất save ra file mua-nuoc-den-save.json.', 'system'],
  ['🧠 Người Chìm đã học được: leo qua rào tre.', 'system'],
  ['🐺 Mực sủa báo: Có quái tới gần làng!', 'system'],
  ['🦗 Dế cơm ra bãi cỏ! Mực sủa báo — đi ngang chạm là bắt, tối ra đình đá dế thắng $10.', 'event'],
  ['🦋 Bướm bay về bãi hoa buổi sáng! Mực sủa báo — đi ngang chạm là bắt, bán cho trẻ con $5/con.', 'event'],
  ['🚀 🛡️ ANH TƯ GHE — Rừng Đước', 'system'],
  ['🚤 Ghe ve chai neo ở bến! Có sắt vụn thì bán: 1 sắt lấy $18.', 'event'],
  ['⏳ Chợp mắt một giấc, tỉnh dậy đã xế chiều.', 'system'],
];
for (const [text, want] of cases) {
  assert.equal(classifyChatKind(text), want, `phan loai sai: "${text.slice(0, 40)}..." -> muon ${want}`);
}

// Dai dong ho: tieu de khong tach cum tu (nbsp trong moi doan) + 3 dong
// thong nhat 1 ho font BVP.
assert.ok(uiSrc.includes(".split(' · ')") && uiSrc.includes('\\u00A0'), 'ui.ts waveTitle phai doi khoang trang trong doan thanh nbsp (khong tach "LÒ CÒ")');
assert.ok(css.includes("body.river-hud .wave-remaining { font-size: 1rem; color: #f4e6c2; font-family: 'Be Vietnam Pro'"), 'style.css wave-remaining river phai dung BVP (thong nhat voi tieu de + hint)');

// Prompt E + thoai Ba Ngoai: prompt nho 9u -> 7u, hep 90% -> 62% man hinh;
// thoai kep xuong duoi day center-stack (khong che dai dong ho/menu nhiem vu).
const overlaySrc = fs.readFileSync(root + 'src/text_overlay.ts', 'utf8');
assert.ok(overlaySrc.includes('Math.round(7 * this.unit)'), 'text_overlay.ts prompt phai nho 9u -> 7u');
assert.ok(overlaySrc.includes('this.cssW * 0.62'), 'text_overlay.ts prompt maxW phai 90% -> 62% man hinh');
assert.ok(gameSrc.includes("document.querySelector('.center-stack')?.getBoundingClientRect().bottom"), 'game.ts thoai Ba Ngoai phai kep xuong duoi day center-stack');
assert.ok(gameSrc.includes('!this.ui.isOverlayOpen() && !this.narrator.current()'), 'game.ts phai an prompt E trong luc thoai Ba Ngoai dang hien (H8 1.8)');
assert.ok(gameSrc.includes('this.ui.isControlsHelpOpen()'), 'game.ts phai an thoai Ba Ngoai khi bang phim tat mo (H8 2.3)');
assert.ok(uiSrc.includes('isControlsHelpOpen()'), 'ui.ts phai co isControlsHelpOpen (H8 2.3)');

// Thoai Ba Ngoai tren portrait: hep + doi tam sang trai (tranh cum nut
// cham phai), an pill chat thu gon khi thoai dang hien.
assert.ok(uiSrc.includes('setNarratorShowing'), 'ui.ts phai co setNarratorShowing (danh dau body khi thoai Ba Ngoai hien)');
assert.ok(gameSrc.includes("'.touch-fire'"), 'game.ts thoai portrait phai do mep trai cum nut cham phai (gom .touch-fire)');
assert.ok(gameSrc.includes('sayCenterX'), 'game.ts thoai Ba Ngoai phai doi tam sang trai (sayCenterX) tren portrait');
assert.ok(css.includes('body.narrator-showing .chat-box:not(.chat-open)'), 'style.css phai an pill chat thu gon khi thoai Ba Ngoai hien');

// Goi y phim goc phai-duoi: pill toi dac + alpha 0.9 (truoc alpha 0.55,
// khong nen, tren nen ban).
assert.ok(gameSrc.includes("ctx.fillStyle = 'rgba(8, 6, 4, 0.65)'") && gameSrc.includes("o.text(hint1, this.viewWidth - 12, hint1Y, '#e8dcc0', 6, 0.9, 'right')"), 'game.ts goi y phim phai co pill toi + alpha 0.9');

// Rotate-hint tren portrait: o giua-day, tren dock (khong de len nut cham).
assert.ok(css.includes('bottom: 96px;') && !css.includes('bottom: 150px;'), 'style.css rotate-hint portrait phai o giua-day tren dock (bottom 96px), khong o goc phai-duoi');

// Dialog: khong con autofocus (cat tieu de khi mo), mo luon tu dau
// (reset scrollTop), hint cuon cho codex/lab.
assert.ok(!html.includes('autofocus'), 'index.html khong duoc con autofocus (nut dong cuon dialog xuong cat tieu de)');
assert.ok(uiSrc.includes('card.scrollTop = 0;'), 'ui.ts openDialog phai reset scrollTop ve 0 khi mo dialog');
assert.ok(uiSrc.includes('refreshScrollHint'), 'ui.ts phai co refreshScrollHint (hint cuon codex/lab)');
assert.ok(html.includes('class="scroll-hint"'), 'index.html phai co pill scroll-hint trong dialog codex/lab');
assert.ok(css.includes('.modal-card.show-scroll-hint .scroll-hint'), 'style.css phai hien pill scroll-hint khi con noi dung phia duoi');

console.log('check_text_ui: OK');
