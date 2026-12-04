// Self-check GĐ6: UI hoàn thiện — pill cấp làng trên HUD, cảnh báo chó Cảnh Giới,
// tạm dừng banner trong lúc chọn phước, nút xây lại làng, sửa tràn/chồng UI.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_gd6_ui.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const must = (hay: string, re: RegExp, msg: string) => assert.ok(re.test(hay), msg);
const mustNot = (hay: string, re: RegExp, msg: string) => assert.ok(!re.test(hay), msg);

const html = read('index.html');
const css = read('src/style.css');
const ui = read('src/ui.ts');
const game = read('src/game.ts');
const overlay = read('src/text_overlay.ts');
const render = read('src/delta_render.ts');
const terrain = read('src/terrain.ts');
const depth = read('src/depth_renderer.ts');
const input = read('src/input.ts');

// B1. Pill cấp làng trên HUD (cạnh Hồn): markup + CSS + syncHUD cập nhật số.
must(html, /id="villageLevelValue"/, 'HUD: phai co #villageLevelValue');
must(html, /class="village-pill"/, 'HUD: phai co .village-pill');
must(css, /\.village-pill\s*\{/, 'CSS: phai co .village-pill');
must(css, /\.village-pill\s*\{[^}]*min-width:\s*62px/, 'CSS audit 4.8: .village-pill phai co min-width 62px');
must(css, /\.cash-pill,\s*\.bio-pill,\s*\.hon-pill,\s*\.village-pill\s*\{[^}]*white-space:\s*nowrap/, 'CSS audit 4.8: cac pill tien/hon/cap phai nowrap');
must(css, /\.cash-pill,\s*\.bio-pill,\s*\.hon-pill,\s*\.village-pill\s*\{[^}]*flex-shrink:\s*0/, 'CSS audit 4.8: cac pill khong duoc co lai khi chen nhau');

// Audit 4.11: bang phim tat (H) — moi phim 1 hang, khong gay giua cum phim +
// mo ta; neo giua-tren duoi dai dong ho, tranh minimap (phai-tren) + khung
// thoai (duoi-giua); 3 cot.
must(css, /\.controls-panel\s*\{[^}]*position:\s*fixed/, 'CSS audit 4.11: bang phim tat phai fixed, khong con la flex-item trong header');
must(css, /\.controls-panel\s*\{[^}]*top:\s*132px/, 'CSS audit 4.11: bang phim tat neo duoi dai dong ho (top 132px)');
must(css, /\.controls-panel \.controls-list\s*\{[^}]*grid-template-columns:\s*1fr 1fr 1fr/, 'CSS audit 4.11: bang phim tat 3 cot');
must(css, /\.controls-panel \.controls-list li\s*\{[^}]*white-space:\s*nowrap/, 'CSS audit 4.11: moi hang phim khong duoc gay dong giua chung');
{
  const panelBlock = html.slice(html.indexOf('id="controlsPanel"'), html.indexOf('</aside>', html.indexOf('id="controlsPanel"')));
  const rows = (panelBlock.match(/<li>/g) || []).length;
  // Audit2 2.13: them 1 hang Shift+B mo khoa -> 26 hang.
  // Y tuong 6: them 1 hang Shift+Y sai Muc tan cong -> 27 hang.
  assert.equal(rows, 27, `4.11: bang phim tat phai co 27 hang (moi phim 1 hang), duoc ${rows}`);
  assert.ok(!panelBlock.includes(' · <kbd>'), '4.11: khong duoc gop nhieu phim vao 1 hang bang dau ·');
}

// Audit 4.12: chi bao dan o slot 01 khong cham mep duoi, chu to hon.
must(css, /\.hud-layer\s*\{[^}]*padding:\s*12px 14px 20px/, 'CSS audit 4.12: day HUD phai 20px (truoc 12px) de dock dan len khoi mep duoi');
must(css, /body\.river-hud \.hud-layer\s*\{\s*padding:\s*10px 12px 20px/, 'CSS audit 4.12: day HUD map song cung phai 20px (truoc 10px)');
must(css, /\.slot-ammo\s*\{[^}]*font-size:\s*0\.72rem/, 'CSS audit 4.12: chu dan trong o sung phai 0.72rem (truoc 0.63rem)');

// Audit 4.14: su kien hom nay o menu tam dung thanh danh sach 3 cot, moi muc
// 1 dong, tieu de gom muc dau (NGAY/DEM n).
must(html, /id="pauseEvents" class="pause-events"/, 'HTML audit 4.14: #pauseEvents phai la div chua tieu de + danh sach');
must(html, /class="pause-events-list"/, 'HTML audit 4.14: phai co ul.pause-events-list');
must(css, /\.pause-events-list\s*\{[^}]*grid-template-columns:\s*1fr 1fr 1fr/, 'CSS audit 4.14: danh sach su kien 3 cot');
must(css, /\.pause-events-list li\s*\{[^}]*white-space:\s*nowrap/, 'CSS audit 4.14: moi muc su kien 1 dong, khong gay giua chung');
must(ui, /SỰ KIỆN HÔM NAY — \$\{parts\[0\]\}/, 'ui audit 4.14: tieu de su kien gom muc dau (NGAY/DEM n)');
must(ui, /for \(const part of parts\.slice\(1\)\)/, 'ui audit 4.14: tach clockLabelFull thanh tung muc li');
mustNot(ui, /SỰ KIỆN HÔM NAY: \$\{this\.clockLabelFull\}/, 'ui audit 4.14: khong con doan van 1 dong liet ke het su kien');
must(ui, /`CẤP \$\{villageLevel\}`/, 'ui: syncHUD phai viet CẤP <cấp làng>');
must(game, /this\.meta\.data\.village\.level/, 'game: syncHUD phai truyen cap lang tu meta');

// B2. Cảnh báo chó Cảnh Giới: chỉ khi đã mở nâng cấp, banner HUD + chữ nổi trên đầu chó.
must(game, /MUC_CANH_GIOI/, 'game: phai co nang cap MUC_CANH_GIOI');
must(game, /if \(alert\) this\.ui\.showEventBanner\('🐺 Mực sủa báo: Có quái tới gần làng!', 5000\);/,
  'game: canh gioi phai hien thong bao khi cho sua bao (vao o chat)');
must(game, /const near = this\.zombies\.find\(\(z\) => !z\.isDead && z\.emergeTimer <= 0 && Math\.hypot\(z\.x - v\.x, z\.y - v\.y\) < \(alert \? 700 : 450\)\);/,
  'game: canh gioi tam 700, thuong tam 450');

// B3 (Fix text chat box): khong con banner het han — tin o lai trong lich su
// chat nen dialog phuoc mo khong lam mat thong bao. pause/resume giu lai
// dang no-op de game.ts khong doi (mo dialog phuoc van goi chung).
must(ui, /pauseEventBanner\(\): void \{\}/, 'ui: pauseEventBanner phai ton tai (no-op, khong con timer banner)');
must(ui, /resumeEventBanner\(\): void \{\}/, 'ui: resumeEventBanner phai ton tai (no-op)');
must(ui, /this\.chatLog\(text\);/, 'ui: showEventBanner phai day tin vao o chat (khong het han khi chon phuoc)');
must(game, /this\.ui\.pauseEventBanner\(\);/, 'game: mo dialog phuoc phai pause banner');
must(game, /this\.ui\.resumeEventBanner\(\);/, 'game: chon phuoc xong phai resume banner');

// B4. Nút xây lại làng từ đầu trong màn mở khóa: 2 lần bấm xác nhận, chỉ xóa village + meta.
must(html, /id="resetVillageBtn"/, 'html: phai co #resetVillageBtn');
must(ui, /onResetVillage: \(\) => void/, 'ui: openRogueDialog phai nhan onResetVillage');
must(ui, /resetBtn\.onclick = \(\) => \{/, 'ui: nut reset phai co xu ly click');
must(ui, /BẤM LẠI ĐỂ XÓA LÀNG \+ HỒN/, 'ui: nut reset phai xac nhan 2 lan (doi nhan o lan 1)');
must(ui, /setTimeout\(\(\) => disarmReset\(\), 5000\)/, 'ui: xac nhan reset tu go sau 5s');
must(game, /this\.meta\.data\.village = defaultVillageSave\(\);/, 'game: reset phai ve village mac dinh');
must(game, /this\.meta\.data\.meta = defaultRogueMeta\(\);/, 'game: reset phai ve meta mac dinh');

// B5. Sửa tràn/chồng thấy qua ảnh chụp thật.
// 5a. Dialog mở khóa không cuộn xuống đáy khi mở (autofocus ở nút ĐÓNG gây cuộn).
mustNot(html, /id="closeRogueBtn"[^>]*autofocus/, 'html: nut ĐÓNG dialog mo khoa khong duoc autofocus');
// 5b. Chế độ xây: ẩn cụm cấp/XP/kỹ năng (nằm đúng vùng ô xây), phu de an han
// (Audit2 2.12: doi len 132u van bi panel che mo nen an han thay vi doi).
must(game, /if \(ch && !v\.buildMode\) \{/, 'game: cum cap/XP/ky nang phai an khi o che do xay');
must(game, /if \(say && !v\.buildMode\) \{/, 'game: phu de phai an khi o che do xay');
// 5c. Gợi ý phím C ghi đúng chức năng hiện tại (menu Xây làng, không còn "Dựng rào...").
must(html, /<kbd>C<\/kbd> Xây làng/, 'html: goi y phim C phai ghi Xay lang');
mustNot(html, /Dựng rào, bẫy, đèn, bù nhìn/, 'html: khong con goi y phim C cu "Dung rao..."');
// H5: goi y phim canvas da xoa (hotbar DOM thay the, P9-1a) — o C gio la
// nut hotbar "XAY" (title "Xay lang [C]"), khong con chuoi hint canvas.
must(html, /id="hotbarBuildBtn"[^>]*title="Xây làng \[C\]"/, 'html: hotbar o C phai ghi Xay lang');
mustNot(game, /C: xây làng · X: dừa · Z: lao · U: đuốc/, 'game: khong con goi y phim canvas (H5 xoa, hotbar thay the)');

// Audit2 2.1: bang phim tat phai co nen dac de doc duoc tren canh game sang —
// ca rule goc (.controls-panel) va override river-hud (rule river-hud 0.72
// alpha thang cascade nen phai co rule rieng cho river-hud).
must(css, /\.controls-panel\s*\{[^}]*background:\s*rgba\(8,\s*7,\s*6,\s*0\.96\)/, 'CSS audit2 2.1: bang phim tat phai nen dac rgba(8,7,6,0.96)');
must(css, /body\.river-hud \.hud-panel\.controls-panel\s*\{[^}]*background:\s*rgba\(8,\s*7,\s*6,\s*0\.96\)/, 'CSS audit2 2.1: bang phim tat tren map song phai nen dac (override river-hud 0.72)');

// Audit2 4.1: 1 quy tac lop duy nhat cho vung giua-tren — dialog/panel mo thi
// an banner + checklist + prompt; banner chi hien khi khong co panel mo.
must(css, /body\.overlay-open \.objective-panel\s*\{[^}]*display:\s*none/, 'CSS audit2 4.1: panel mo thi an panel muc tieu/checklist');
// Fix text chat box: khong con banner su kien — o chat la HUD nen van hien
// khi dialog/panel mo (lich su khong mat).
mustNot(css, /body\.overlay-open \.chat-box/, 'CSS: o chat khong bi an khi dialog mo');
must(css, /body\.overlay-open \.intermission-bar\s*\{[^}]*display:\s*none/, 'CSS audit2 4.1: panel mo thi an nut hanh dong dai dong ho');
// Fix text quest menu: KHONG con quy tac prompt-nearby an body menu nua —
// menu do user an mo phai giu nguyen khi co prompt E gan do (xem style.css).
mustNot(css, /body\.prompt-nearby \.quest-menu-body/, 'CSS: khong duoc an body menu nhiem vu khi co prompt E');
must(ui, /isOverlayOpen\(\)/, 'ui audit2 4.1: phai co isOverlayOpen');
must(ui, /refreshOverlayLayer\(\)/, 'ui audit2 4.1: phai co refreshOverlayLayer');
must(ui, /setBuildModeOpen\(/, 'ui audit2 4.1: phai co setBuildModeOpen (buildMode khong phai dialog)');
must(ui, /setPromptNearby\(/, 'ui audit2 4.1: phai co setPromptNearby');
must(ui, /MutationObserver/, 'ui audit2 4.1: phai co MutationObserver bat dialog mo/dong');
must(game, /setBuildModeOpen\(this\.village\.buildMode\)/, 'game audit2 4.1: loop phai dong bo buildMode vao lop phu');
must(game, /setPromptNearby\(showPrompt\)/, 'game audit2 4.1: phai goi setPromptNearby khi ve prompt E');
must(game, /!this\.ui\.isOverlayOpen\(\)/, 'game audit2 4.1: prompt E phai an khi panel mo');

// Audit2 1.5: bang phim 1 cot (man hep), wrap, full-width, co nut dong.
// (H0: goi y xoay ngang + isTouchBlockingOverlayOpen da xoa cung code cam ung.)
must(html, /id="controlsCloseBtn"/, 'html audit2 1.5: bang phim phai co nut dong rieng');
must(css, /\.controls-panel \.controls-list\s*\{\s*grid-template-columns:\s*1fr/, 'CSS audit2 1.5: bang phim man hep phai 1 cot');
must(css, /\.controls-panel \.controls-list li\s*\{\s*white-space:\s*normal/, 'CSS audit2 1.5: muc phim man hep phai wrap duoc');
must(ui, /controlsCloseBtn/, 'ui audit2 1.5: phai noi nut dong bang phim');

// Audit2 1.6: menu xay — fade + hint cuon hang o.
// (H0: nhanh an nut cham + doi panel tren joystick da xoa cung code cam ung.)
must(ui, /document\.body\.classList\.toggle\('build-mode', open\)/, 'ui audit2 1.6: phai danh dau body.build-mode khi bat/tat menu xay');
must(game, /còn \$\{n - \(start \+ cols\)\} thứ ▶/, 'game audit2 1.6: goi y xay phai bao so thu con lai ngoai cua so (A4-TEXT #24: "mon"->"thu")');
must(game, /fade mep phai\/trai khi con mon ngoai cua so/, 'game audit2 1.6: hang o xay phai co fade mep khi con mon ngoai cua so');

// Audit2 1.7: armory + dan lang mo duoc tren cam ung — nut GHE/DAN von da
// map sang shopToggle/folkToggle (mo armory/dan lang), nhung tap mo xong bi
// chinh tap do dong lai do closedby="any" (light dismiss: pointerdown xay ra
// truoc khi dialog mo nen bi tinh la "bam ngoai"). Doi sang closerequest
// (van dong bang Esc/nut dong, chi bo bam-ngoai-dong).
must(html, /id="armoryDialog"[^>]*closedby="closerequest"/, 'html audit2 1.7: armoryDialog phai closedby=closerequest (tap GHE khong bi tu dong)');
must(html, /id="folkDialog"[^>]*closedby="closerequest"/, 'html audit2 1.7: folkDialog phai closedby=closerequest (tap DAN khong bi tu dong)');
mustNot(html, /id="armoryDialog"[^>]*closedby="any"/, 'html audit2 1.7: armoryDialog khong duoc closedby=any');
mustNot(html, /id="folkDialog"[^>]*closedby="any"/, 'html audit2 1.7: folkDialog khong duoc closedby=any');

// Audit2 2.2: man mo khoa — footer co dinh khong che hang cuoi, hint cuon + fade.
must(html, /id="rogueScrollHint"/, 'html audit2 2.2: man mo khoa phai co hint cuon');
must(css, /\.rogue-card\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column/, 'CSS audit2 2.2: rogue-card phai flex column (footer tach khoi vung cuon)');
must(css, /\.rogue-tabpane\s*\{[^}]*overflow-y:\s*auto/, 'CSS audit2 2.2: tabpane phai cuon rieng');
must(css, /\.rogue-card \.modal-actions\s*\{[^}]*position:\s*static/, 'CSS audit2 2.2: footer mo khoa phai static (khong sticky de len hang cuoi)');
must(css, /\.rogue-tabpane\.can-scroll\s*\{[^}]*mask-image/, 'CSS audit2 2.2: tabpane phai co fade mep duoi khi can-scroll');
must(ui, /updateRogueScrollCue/, 'ui audit2 2.2: phai co updateRogueScrollCue');
must(ui, /rogueScrollHint/, 'ui audit2 2.2: phai cap nhat rogueScrollHint');

// Audit2 2.3: prompt E o nua tren man hinh phai lat xuong duoi nguoi choi
// (panel muc tieu la DOM, ve tren canvas nen doi thu tu ve khong an thua).
must(game, /ps\.y < this\.viewHeight \* 0\.35/, 'game audit2 2.3: prompt E phai lat xuong khi neo o nua tren man hinh');
must(game, /2 \* playerSy - ps\.y/, 'game audit2 2.3: prompt lat phai doi xung qua vi tri nguoi choi');

// Audit2 2.4: cum nhiem vu + BUNG neo theo pixel tuyet doi (duoi panel vitals
// DOM do bang getBoundingClientRect), khong dung u*34 — o zoom xa u nho lai
// nen cum chui vao panel vitals.
// H2: cum sinh ton (SỢ/NẮNG/BỤNG) da sang DOM (#meters trong #vitals) —
// audit2 2.4 cu (neo canvas bang measureVitalsBottom/clusterShift) khong
// con ap dung: DOM trong flow khong can do day panel, cum khong the chui
// vao panel nua. Khoa invariant moi thay the.
must(html, /id="meters"/, 'index H2: cum sinh ton phai la DOM #meters');
must(html, /id="fearRow"/, 'index H2: phai co hang SỢ DOM');
must(html, /id="heatRow"/, 'index H2: phai co hang NẮNG DOM');
must(html, /id="hungerRow"/, 'index H2: phai co hang BỤNG DOM');
must(ui, /survival\?: \{ fear: number/, 'ui H2: syncHUD phai nhan du lieu survival');
must(game, /\{ fear: this\.fear, heat: this\.heat, hunger: this\.hunger/, 'game H2: phai truyen survival vao syncHUD');
mustNot(game, /o\.text\('SỢ'/, 'game H2: khong con ve nhan SỢ bang canvas');
mustNot(game, /o\.text\('NẮNG'/, 'game H2: khong con ve nhan NẮNG bang canvas');
mustNot(game, /o\.text\('BỤNG'/, 'game H2: khong con ve nhan BỤNG bang canvas');
mustNot(game, /measureVitalsBottom/, 'game H2: khong con neo vitalsBottomPx (cum da sang DOM)');
mustNot(game, /clusterShift/, 'game H2: khong con clusterShift (cum da sang DOM)');
must(html, /id="vitals"/, 'index audit2 2.4: panel vitals phai co id de do'); // H1: #vitalsPanel cu doi thanh #vitals (khung HUD moi)

// Audit2 2.5 (H5): goi y phim canvas da xoa han (hotbar DOM thay the) nen
// lineGap + neo goi y theo capY khong con — chi giu capY cho dong CAP.
mustNot(game, /const lineGap/, 'game H5: khong con lineGap (goi y phim canvas da xoa)');
// H5-4: capY co dieu kien — man thap van H-60u (H1-3, tranh FPS cu o
// duoi-phai), desktop H-188 (tren thanh XP moi H-175, tren dock hang 2).
// FPS da doi ve goc trai-tren (y=78u) o H5-3 nen CAP khong con de len FPS.
must(game, /const capY = compactHud \? H - Math\.round\(o\.unit \* 60\) : H - 188/, 'game H5: capY H-60u o man thap (H1-3) + H-188 o desktop (tren thanh XP, tren dock hang 2)');
must(game, /Math\.round\(o\.unit \* 78\)/, 'game H5: dong FPS o goc trai-tren (y=78u), khong con o duoi-phai');

// Audit2 2.6: prompt E phai clamp mep tren (top >= 8) — truoc day top = y - h
// co the am khi vat sat mep tren, tam bang bi cat dinh.
must(overlay, /const top = Math\.max\(8, Math\.round\(y - h\)\)/, 'text_overlay audit2 2.6: prompt phai clamp top >= 8');
must(render, /const top = Math\.max\(4, snap\(y - 12\)\)/, 'delta_render audit2 2.6: drawPrompt cu phai clamp top >= 4');

// Audit2 3.1: tan duoc 2-3 thuy lech tam + canh ngang + tan doi cay lon —
// khong con khoi cau tron deu ("keo mut"). Mau: duoc do Rhizophora.
must(render, /blobMode: 'round' \| 'mangrove' = 'round'/, 'delta_render audit2 3.1: canopySprite phai co blobMode mangrove');
must(render, /canopySprite\(seed % 6, 64, 40, MANGROVE_LEAVES, 2, 'mangrove'\)/, 'delta_render audit2 3.1: duoc phai dung blobMode mangrove');
must(render, /drawBranch\(branchDir, by - 118, 96\)/, 'delta_render audit2 3.1 / Audit5 B#4: duoc phai co canh ngang chia ra (dai 96, cu 78)');
must(render, /if \(seed % 3 === 0\) \{\n    const sprite2 = canopySprite/, 'delta_render audit2 3.1: 1/3 cay phai co tan doi');

// M9: renderMinimap arena (ui.ts) da xoa han — minimap song gio do game.ts
// renderMiniMap ve vao DOM canvas tron #minimapCanvas (D1 H4), khong phai
// ui.renderMinimap nua. Rebase: #minimapCanvas + .minimap-frame GIU LAI
// (H4, game.ts renderMiniMap dung getElementById); chi nhan minimap-tag cu
// cua arena moi xoa, va mau nen/tuong arena cu (#1c2637/#8a9bb8) khong con
// trong ui.ts nua (nen H8 #2e3d5c cung di theo renderMinimap).
mustNot(ui, /renderMinimap/, 'ui M9: renderMinimap arena phai da xoa');
must(html, /minimapCanvas/, 'html H4: #minimapCanvas phai con — minimap song ve vao DOM canvas tron');
mustNot(css, /minimap-tag/, 'css M9: nhan minimap arena cu phai da xoa');
mustNot(ui, /#1c2637|#8a9bb8/, 'ui M9: mau nen/tuong minimap arena phai da xoa');
must(game, /private renderMiniMap\(o: TextOverlay\)/, 'game M9: minimap canvas song phai con');

// Audit2 5.1: xoa 2 nhanh prompt E lap nhau (bay ca) — moi nhanh chi con 1.
const countOcc = (hay: string, re: RegExp) => (hay.match(re) || []).length;
assert.equal(countOcc(game, /PROMPT_FISH_TRAP_WAITING/g), 1, 'game audit2 5.1: prompt bay ca chi con 1 nhanh');
assert.equal(countOcc(game, /Cái đó đang ngâm đây/g), 1, 'game audit2 5.1: handler E bay ca chi con 1 nhanh');

// H2: fitHudLine da xoa cung dong bep canvas (chi dung o do) — dong bep
// gio la DOM (#pantryLine), tu xuong dong, khong can cat theo ranh gioi tu.
must(html, /id="pantryLine"/, 'index H2: dong bep phai la DOM #pantryLine');
must(ui, /pantryTxt/, 'ui H2: phai dong bo dong bep vao #pantryLine');
mustNot(game, /fitHudLine/, 'game H2: khong con fitHudLine (dong bep da sang DOM)');

// Audit2 2.10 (H5): goi y phim canvas da xoa han (hotbar DOM thay the)
// nen khong con neo phai 12px cua hint1/hint2.
mustNot(game, /hint1Y/, 'game H5: khong con hint1Y (goi y phim canvas da xoa)');
mustNot(game, /hint2Y/, 'game H5: khong con hint2Y (goi y phim canvas da xoa)');

// Audit2 2.13: phim tat Shift+B mo man Mo khoa bang Hon (B thuong mo Ghe hang).
must(input, /rogueToggleRequested/, 'input audit2 2.13: co co rogueToggleRequested');
must(input, /if \(e\.shiftKey\) this\.rogueToggleRequested = true;/, 'input audit2 2.13: Shift+B dat co mo khoa');
must(input, /consumeRogueToggle/, 'input audit2 2.13: co consumeRogueToggle');
must(game, /if \(this\.input\.consumeRogueToggle\(\)\) \{/, 'game audit2 2.13: handleInput tieu thu co mo khoa');
must(game, /if \(this\.state === GameState\.PLAYING\) \{\s*this\.state = GameState\.PAUSED;\s*this\.input\.clearAll\(\);\s*this\.sound\.setMusicIntensity\('CALM'\);\s*\}\s*this\.ui\.openRogueDialog\(/, 'game audit2 2.13: mo khoa giua run tam dung game nhu Ghe hang');
must(html, /<kbd>Shift<\/kbd> \+ <kbd>B<\/kbd> Mở khóa bằng Hồn/, 'html audit2 2.13: bang phim tat ghi Shift+B mo khoa');
must(game, /if \(!import\.meta\.env\.DEV && !new URLSearchParams\(window\.location\.search\)\.has\('debug'\)\) return;/, 'game audit2 2.11: renderFpsLine phai an khi khong ?debug va khong DEV');

// Audit2 2.12: an khung thoai Ba Ngoai khi buildMode mo (panel menu xay che mo).
// (assert must cho if (say && !v.buildMode) da co o muc 5b tren.)
mustNot(game, /if \(v\.buildMode\) y = H - Math\.round\(o\.unit \* 132\);/, 'game audit2 2.12: bo nhanh doi thoai len H-132u (khong du, da an han)');

// Audit2 5.3: kiem chung fix 4.8 — pill CAP 1 khong gay dong khi tien 3 chu so.
// (Khong sua code: rule da co; chi khoa hoi quy. Da chup anh khi tien $150:
// pill "CAP 1" 1 dong, cao 23px = chu 17px + padding/border.)
must(css, /\.village-pill \{\s*display: inline-flex;[\s\S]*?white-space: nowrap;\s*flex-shrink: 0;/, 'css audit2 5.3: .village-pill phai co white-space nowrap + flex-shrink 0');
must(css, /\.village-pill \{\s*border-color: rgba\(127, 184, 168, 0\.45\);\s*color: var\(--accent-teal\);\s*\/\* Audit 4\.8[\s\S]*?min-width: 62px;/, 'css audit2 5.3: .village-pill phai co min-width 62px cho CAP 1 mot dong');
must(game, /icon: TACTICAL_ICONS\.shield \},\s*\{ id: 'DEN'.*icon: TACTICAL_ICONS\.light \}/s, 'game audit2 5.2: the Hoi dong lang co icon rieng (DE/DEN)');
must(game, /icon: TACTICAL_ICONS\.heart \},\s*\{ id: 'DAN_BAC'.*icon: TACTICAL_ICONS\.grenade \}/s, 'game audit2 5.2: mon Ghe cho den co icon rieng (THUOC_TIEN/DAN_BAC)');
mustNot(game, /icon: '' \}\)/, 'game audit2 5.2: khong con the nao gan icon rong');
// Fix text quest menu: checklist cu da thanh menu nhiem vu — pill dem tien do
// (vang) la tuong duong cua pill checklist cu (nen toi dac + vien vang nhat).
must(css, /\.quest-menu-count, \.quest-group-count \{/, 'css audit2 4.2: dem tien do nhiem vu phai co pill rieng');
must(css, /background: rgba\(255, 210, 122, 0\.14\);\s*border: 1px solid rgba\(255, 210, 122, 0\.4\);/, 'css audit2 4.2: pill dem nhiem vu nen vang mo + vien vang, chu vang');
must(html, /data-tab="offering" role="tab">HIẾN &amp; RÈN<\/button>/, 'html audit2 3.4: tab HIEN doi ten HIEN & REN');
mustNot(html, /data-tab="dmg"/, 'html audit2 3.4: khong con tab REN rieng');
mustNot(html, /data-pane="dmg"/, 'html audit2 3.4: khong con pane REN rieng');
must(ui, /slotEl\.classList\.toggle\('rogue', rogueId !== undefined\);/, 'ui audit2 3.3: slot sung Hon phai co class rogue');
must(css, /\.weapon-slot\.rogue \{\s*border-color: rgba\(183, 148, 246, 0\.8\);/, 'css audit2 3.3: o rogue phai co vien tim');
must(css, /body\.river-hud \.weapon-slot\.rogue \{ border: 1px solid rgba\(183, 148, 246, 0\.85\);/, 'css audit2 3.3: o rogue map song cung co vien tim');
must(css, /body\.river-hud \.weapon-slot \{[^}]*background: rgba\(8, 7, 6, 0\.94\);/, 'css audit2 2.8: slot sung map song phai co nen toi dac 0.94');
must(css, /body\.river-hud \.weapon-slot\.active \{ background: rgba\(46, 34, 12, 0\.95\);/, 'css audit2 2.8: slot active map song nen nau am dac, khong amber 0.16');
must(css, /body\.river-hud \.slot-ammo \{ text-shadow: 0 1px 0 rgba\(0, 0, 0, 0\.85\); \}/, 'css audit2 2.8: chu dan map song co text-shadow');
mustNot(css, /body\.river-hud \.weapon-slot\.active \{ background: rgba\(255, 196, 92, 0\.16\);/, 'css audit2 2.8: khong con slot active trong suot 0.16');

console.log('gd6_ui OK');
