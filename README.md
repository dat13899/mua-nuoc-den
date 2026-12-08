# Game Sinh Tồn Zombie — Bản đồ thật Hà Nội 1:1

Game sinh tồn zombie kiểu **Project Zomboid**, chơi trên **bản đồ thật Hà Nội tỉ lệ 1:1** quanh 4 quận (Hoàng Cầu, Phố Cổ, Ga Hà Nội, Bạch Mai). Khám phá phố thật, loot nhà thật, chế tạo, xây căn cứ, sống sót qua từng ngày — hoặc chết và mất tất cả (permadeath).

Chơi ngay: **https://game.btdat.io.vn/** — mặc định là **bản 3D WebGL**; bản 2D cổ điển vẫn chơi được ở `/2d.html`.

## Bản đồ

- Dữ liệu **OpenStreetMap** (fetch lại bằng Overpass, gộp **Microsoft Global ML Building Footprints**), 4 quận nối nhau qua cổng chuyển vùng trên trục đường biên thật.
- Tỉ lệ 1:1: 1 km ngoài đời = 1 km trong game (1 đơn vị = 1 m). Ngoài đời có nhà thì trong game có nhà ở đúng vị trí đó; nhà cao tầng đi lên được nhiều tầng, hồ là hồ thật.

| Quận | Nhà | Đường | Vùng nước | POI |
|---|---|---|---|---|
| Hoàng Cầu – Đống Đa | 3.044 | 1.394 | 6 | 275 |
| Phố Cổ – Hồ Gươm | 11.079 | 1.672 | 7 | 2.463 |
| Ga Hà Nội – Lê Duẩn | 4.019 | 1.751 | 7 | 1.219 |
| Bạch Mai | 2.658 | 1.598 | 12 | 633 |

- Bbox: Hoàng Cầu 21.009–21.024N, 105.811–105.826E (~2,95 km² quanh Hồ Hoàng Cầu); Phố Cổ 21.024–21.039N, 105.844–105.86E; Ga Hà Nội 21.014–21.029N, 105.838–105.854E; Bạch Mai 20.996–21.011N, 105.834–105.85E.
- Dữ liệu map: `public/maps/*.json` (fetch 1 lần rồi lưu vào game, không gọi API lúc chơi). Script fetch: `scripts/fetch-overpass-maps.py` (Overpass, lấy đủ member của relation — API map call cũ làm mất Hồ Linh Quang vì 1 outer way nằm ngoài bbox, vòng không khép nên converter bỏ lặng); script chuyển đổi: `scripts/osm-xml-to-map.py` (+ cờ `--ms-buildings` gộp nhà MS AI).
- Neo bản đồ (check `scripts/check_map_anchors.mjs`, 13 assert): Hồ Linh Quang 30.406 m², vòng sông Hồng 34.269.771 m², bến phà Phố Cổ — regen sau mà mất sẽ fail check ầm ĩ thay vì mất lặng.

## Công nghệ

- **2D: Phaser 3.90 + TypeScript + Vite**, render isometric. Nhân vật chính, zombie 3 loại, xe 2 bánh và vũ khí cầm tay: sprite pixel art 8 hướng (zero-GC sprite pool, có cờ rollback). Nhân vật chính là sprite ninja PixelLab (đi/chạy/idle 8 hướng).
- **3D: Three.js ^0.187.0**, WebGL, entry mặc định `/` (`index.html`, script `src/renderer3d/main3d.ts`); `2d.html` là bản 2D cũ, `3d.html` trùng `index.html`. Code 3D ở `src/renderer3d/` (9 file, ~3.700 dòng).
- Âm thanh tổng hợp bằng Web Audio (không file nhạc ngoài). 2D và 3D có hệ âm thanh riêng.
- Save/load bằng localStorage; chết là mất save (permadeath), xem mục Save & tương thích.

## Bản 3D (mặc định)

Bản 3D là **bản cài đặt song song rút gọn** của game 2D — KHÔNG phải full parity. Nó chia sẻ dữ liệu map (`public/maps/*.json`) và vài helper với 2D (`mapData`, `iso`, `interior`, `zones`, co-op `netClient`), còn lại viết lại riêng: catalog, nghề/trait, sinh tồn, AI zombie, loot, chế tạo, xe, thời tiết, âm thanh, UI, điều khiển.

- **82 món** (48 món cũ + 11 món hái lượm/bẫy + 3 món xẻ thịt thú + 1 thùng mưa + 1 đồng hồ báo thức + 4 món mùa/Tết: bánh chưng, mứt Tết, áo mưa, bao lì xì + 7 món da/gân/xương + 7 món quần áo mặc được), **9 nghề**, **12 trait**, **27 công thức** (băng gạc, molotov, tường gỗ, máy phát, mài sắc + giáo, đuốc, búa, xà-beng, tua-vít, cưa, cờ-lê, bảng đinh, băng keo y tế, băng vải khâu + lửa trại + 2 bẫy + thùng mưa + 7 công thức da/gân/xương + giáp da thú), **6 kỹ năng** (Cận chiến, Ngắm bắn, Chế tạo, Y tế, Sinh tồn, Cơ khí), XP `80 + 60×cấp`, cap 10.
- **Quần áo & giáp chống cắn 3D (loop12-A3):** mặc trong túi [I] theo 4 slot Đầu/Thân/Tay/Chân — 🪖 Mũ bảo hiểm (đỡ 15% mọi vùng), 🧶 Mũ len (ấm +2°C), 🧥 Áo khoác đông (đỡ 25% thân/tay, ấm +4°C), 🧥 Áo khoác da (đỡ 35%), 🛡️ Giáp da thú (đỡ 55% thân/tay — chỉ chế được [C]: 2 Da hươu + 2 Gân thú + 1 Chỉ, Cần Chế tạo 3), 🧤 Găng tay (đỡ 20% tay khi không mặc áo), 🥾 Ủng quân đội (đỡ 30% chân). Đỡ được thì không mất máu/vết thương/Knox, chỉ trừ độ bền (cắn 20 / rách 12 / trầy 6); vá +35 độ bền tốn 1 Vải + 1 Chỉ; đồ mặc hiện lên model, giữ ấm cộng dồn °C, chống ướt lấy max (gộp với áo mưa 70%). Áo da thô trong túi (giảm cắn 30%) giữ nguyên, không đổi. Check: `scripts/check_clothing3d.mjs`.
- Ngày 3D dài 6 phút thật; sáng 06:00, hoàng hôn 17:00, đêm 20:00. Điện/nước cắt cố định sau ngày 14.
- Zombie tối đa 180, 3 loại walker/runner/brute; AI đuổi 28 m ban ngày / 16 m ban đêm, nón nhìn 120° + nhìn sau lưng 4 m. Loot theo loại tủ: tủ lạnh/tủ bếp luôn có đồ ăn hoặc nước, tủ quần áo luôn có vải, kệ/bàn luôn có vải/ván/sách; súng hiếm (lục ~10%/tủ, shotgun ~5%/tủ). **Loot hồi sau 7 ngày** như 2D (GĐ13): lục = lấy ≥1 món, tủ trống trong 7 ngày (hiện countdown), mở lại sau 7 ngày thì roll mới ở mức 60% — tủ lạnh/bếp vẫn luôn có đồ ăn/nước, đồ thừa cũ bị thay thế, tủ chưa lục đồ hồi thì không hồi lần nữa. **Loot hồi roll theo mùa hiện tại** (không phải mùa lúc lục lần đầu — lục tủ tháng 1, quay lại tháng 6 thì tủ hồi theo trọng số mùa mưa). **Loot theo mùa + Tết** (xem mục Lịch, mùa & Tết Hà Nội 3D). Check: `scripts/check_lootrespawn3d.mjs`, `scripts/check_seasonal3d.mjs`. **Bug modal loot 3D đã fix (loop8-lootmodal):** trước đây modal loot không bao giờ hiện đồ và "Lấy tất cả" không lấy được gì (từ lúc ra mắt 3D) — do `openLootModal` gán target rồi mới gọi `closeAllModals()` xóa target; đã sửa thứ tự (đóng modal trước, gán target sau). Check: `scripts/check_lootmodal3d.mjs`.
- Huyết thanh Knox: bộ đếm 0–3 từ 3 hầm; đủ 3 là thắng game (khác 2D: item tiêm trong 6 giờ vàng).

### Y tế sâu 3D (vết thương + nhiễm Knox)

- Zombie đánh trúng có thể gây vết thương **trầy xước / rách sâu / bị cắn** ở ngực, tay hoặc chân; tỉ lệ nhiễm Knox **7% / 25% / 100%** (vanilla B41, như 2D `src/medical.ts`).
- Nhiễm Knox tiến triển theo giờ game: **ủ bệnh (<12h, không triệu chứng) → buồn nôn (12–24h) → sốt cao (24–36h) → hấp hối (≥36h)**, chết sau **48–72 giờ**; rút máu 0 / 0,5 / 1,5 / 3 HP/giờ theo giai đoạn. Xem từng vết thương + giai đoạn nhiễm trong panel sức khỏe **[H]**; moodle HUD báo buồn nôn / sốt / hấp hối.
- **Huyết thanh Knox-26 chữa được nhiễm Knox** — đây là điểm khác vanilla/2D, có chủ ý: 3D dùng huyết thanh làm điều kiện thắng (đủ 3/3), nên tiêm 1 liều để chữa nhiễm **tốn 1 liều đếm (thắng chậm lại 1 liều)**. Nút tiêm nằm trong panel [H] khi đang nhiễm và còn huyết thanh.
- **Kháng sinh** (liệu trình 12 giờ game): chữa dần nhiễm trùng vết thương thường và làm Knox tiến triển **chậm một nửa** — nhưng **không chữa khỏi Knox, không chữa ngộ độc** (B42, như 2D).
- **Băng gạc sạch** cầm máu (trầy 1 / rách 3 / cắn 5 HP/giờ khi hở). Băng bẩn dần (bẩn hẳn sau ~24h): lành chậm một nửa, nhiễm trùng nhanh hơn (vết hở +4/giờ, băng sạch +0,5/giờ, băng bẩn +2/giờ; ≥50 là nhiễm trùng, không lành, rút 1 HP/giờ) — thay băng bẩn bằng băng sạch trong panel [H].
- Vết thương lành theo giờ game (trầy 12h / rách 24h / cắn 36h khi đã băng), nhanh hơn khi kỹ năng **Y tế** cao (+8%/cấp) và **ăn no** (×1,5); vết hở lành chậm (×0,35). Ngủ [Z] nhảy 4 tiếng cũng tính thời gian lành/nhiễm.
- Save cũ không có dữ liệu y tế vẫn load được (field mới optional, **không bump version v5**); save cũ đang chảy máu giữ lại 1 vết rách hở để không tự hết chảy máu.
- NPC 3 đồng minh (Anh Minh, Chị Lan, Hùng), đứng gần bấm E chiêu mộ; thú hoang sống: thỏ 5–9/quận (theo xói mòn) + 1 đàn hươu/quận (1 đực + 2–3 cái + 1–2 con non) — xem mục Thú hoang sống 3D; co-op cùng backend với 2D (phòng mặc định `HN2026`).
- Nhà 3D có cửa sổ + cửa ra vào nhìn thấy được từ đường + cây dọc đường + mái màu dịu (làm đẹp nhà 3D): cửa sổ Hoàng Cầu 28.813 / Phố Cổ 74.975 / Ga Hà Nội 41.256 / Bạch Mai 24.863, ~28% sáng đèn ấm về đêm; cây 403 / 599 / 392 / 452 mỗi quận; chỉ +1 draw call.
- Tutorial vẫn 5 bước như 2D. Save 3D riêng, key `hanoi_2026_3d_zomboid_v1`, version v5 — không mang tiến trình qua lại với 2D.
- **Chơi mới vs Tiếp tục (loop6-newgame-reset):** "Chơi mới" = thế giới + nhân vật hoàn toàn mới — máy phát/bẫy/lửa trại/vết thương/Knox/radio/trader/barter/loot/thùng tiếp tế/serum đều về 0, ngày về 1, save cũ bị xóa (trước đây snapshot rời-quận trong `loadZone` hồi sinh máy phát của nhân vật cũ). "Tiếp tục" giữ nguyên mọi thứ (máy phát, bẫy, vết thương, Knox, loot đã lục...). Check: `scripts/check_newgame3d.mjs`.

### Lịch, mùa & Tết Hà Nội 3D (loop7-seasonal)

- **Lịch game thật:** ngày game 1 = **1/1/2026** (lịch dương, `src/renderer3d/seasonal3d.ts` — tự đúng số ngày từng tháng, năm nhuận, sang năm). HUD đồng hồ hiện `Ngày N · Tháng M · Mùa/Tết` (ví dụ `Ngày 48 · Tháng 2 · 🧧 Tết`). Chu kỳ 28 ngày Xuân/Hè/Thu/Đông cũ đã bỏ — nhiệt độ theo tháng thật (T1 17°C … T7 30°C … T12 18°C). Không cần field save mới (mọi thứ tính thuần từ `state.day`, save cũ tương thích, không bump version).
- **Mùa Hà Nội — trọng số loot trong tủ đổi theo tháng:**
  - **Mùa mưa (tháng 5–10):** áo mưa ×3 (4% → ~12%/tủ); vải ×0,85; gạo/mì ×0,8; cà-phê ×0,7; đèn pin ×0,75 (đồ khô/đồ điện ít hơn một chút).
  - **Mùa lạnh/khô (tháng 11–4):** vải ×1,3 (vải gánh vai chăn/áo ấm — catalog chưa có áo khoác/chăn riêng); cà-phê ×1,8 (đồ uống nóng nhiều hơn).
  - **Mùa nồm ẩm (tháng 2–4, chồng lên mùa lạnh):** thuốc giảm đau/vitamin ×1,5; gạo/mì ×1,3; áo mưa ×1,5; đồ ăn lục được trong mùa nồm đã "cũ" sẵn 1 ngày nên ôi sớm hơn 1 ngày.
  - Tỉ lệ súng/đạn **không đổi** theo mùa (lục 10%/tủ, shotgun 5%/tủ — đã cân bằng ở các đợt trước).
- **Tết Bính Ngọ 2026:** Mùng 1 Tết = **17/2/2026 = ngày game 48**. **Tuần Tết (ngày 45–55, 14/2–24/2):** tủ nhà dân (mọi loại trừ cốp xe) roll thêm **bánh chưng 40%**, **mứt Tết 35%**, **bao lì xì 25%** — ngoài tuần Tết tỉ lệ là 0. Sang ngày 45 toast `🧧 Tết đến — nhà nhà có bánh chưng, mứt Tết trong tủ`; ngày 48 toast Mùng 1. Ngoài cửa sổ nhà dân có thêm đèn lồng đỏ trong tuần Tết (tối đa 12 nhà gần người chơi nhất, visual thuần túy). Đài Knox nhắc mùa/Tết trong tin thời tiết.
- **4 món mới (63 → 67 món):** 🍚 **Bánh chưng** (+40 Đói, +4 Máu, hỏng sau 4 ngày như rau củ), 🍬 **Mứt Tết** (+15 Đói, +2 Máu, đồ khô không hỏng), 🌧️ **Áo mưa** (mang trong túi: đi mưa ướt chậm hơn 70%, hiện badge `🌧️ Áo mưa` khi trời mưa), 🧧 **Bao lì xì** (dùng trong túi: mở ra 1–2 món nhỏ ngẫu nhiên — 70% ra 1 món, 30% ra 2 món; đổi được với NPC/thương nhân theo thang barter, giá 10). Ô/dù KHÔNG thêm — áo mưa đã gánh vai trò chống ướt, lì xì là món Tết đặc trưng hơn nên giữ trong 4 món. Check: `scripts/check_seasonal3d.mjs`.

### Biển tên đường Hà Nội 3D (loop8-streetsigns)

- **Mẫu ngoài đời thật** (ảnh user gửi): cột sơn **đỏ-trắng xen kẽ** (4 khoang, đỏ trên cùng), 2 biển **xanh dương chữ trắng + viền trắng**, logo Hà Nội tròn ở góc trái biển, chữ nhỏ `ĐƯỜNG`/`PHỐ` trên, tên đường lớn dưới — ví dụ `ĐƯỜNG THANH NIÊN` + `PHỐ NGUYỄN ĐÌNH THI` (ngã ba Hồ Tây), `ĐƯỜNG PHẠM HÙNG` + `PHỐ MẠC THÁI TÔNG` (ngã tư cầu vượt).
- **Tên thật 100% từ dữ liệu đường OSM trong map** (`MapRoad.name`) — không bịa tên nào. Mỗi cột đứng ở **nút giao nơi 2 đường có tên cắt nhau** (chung 1 node OSM), mỗi biển chỉ tên 1 đường; biển quay đúng hướng đường nó chỉ (trục dài biển song song với hướng đường qua nút giao, 2 mặt đều đọc được).
- **Số lượng/quận (cap chống nặng máy): tối đa 48 cột/quận** — Hoàng Cầu **48 cột / 52 tên**, Phố Cổ **48 / 58**, Ga Hà Nội **48 / 55**, Bạch Mai **48 / 63**. Tiêu chí chọn: ưu tiên nút giao của đường lớn trước (primary/trunk 5 > secondary 4 > tertiary 3 > residential 2 > service 1; ngõ/ngách tính nửa trọng số; bỏ cầu/vòng xoay/bến), cộng bề rộng đường; các cột cách nhau **≥ 40m** để rải đều khắp quận. Ví dụ Hoàng Cầu: `Phố Láng Hạ + Đường Láng`, `Phố Hoàng Cầu + Phố Võ Văn Dũng`, `Đường Láng + Phố Yên Lãng`.
- **Kỹ thuật:** text render bằng **canvas texture** — 1 texture cho mỗi tên đường khác nhau (dùng chung cho mọi biển cùng tên), cột dùng chung 1 `InstancedMesh` + 1 texture sọc đỏ-trắng, biển dùng chung 1 `PlaneGeometry(1,1)` rồi scale theo độ dài tên. Cột cao 3,1m, biển trên ở 2,72m, biển dưới ở 2,12m, cao 0,55m, dài 1,6–2,9m theo tên. Logic thuần trong `src/renderer3d/streetsigns3d.ts` (`planStreetSigns` deterministic, không `Math.random`), dựng trong `buildCity3D` (`src/renderer3d/cityMesh.ts`).
- **Chỉ trang trí:** biển không chặn di chuyển, không tương tác [E] (thứ tự [E] giữ nguyên), không va chạm — cột đặt sát mép vỉa hè (ngoài lòng đường ≥ 0,6m, không trong nhà/nước). **Không cần save:** biển suy ra xác định từ dữ liệu map nên rebuild lại mỗi lần `loadZone` như cây/cột đèn (chơi mới/teleport không ảnh hưởng); texture được giải phóng khi dỡ quận cũ (`disposeStreetSigns` trong `loadZone`). Check: `scripts/check_streetsigns3d.mjs` (8067 checks: số cột trong cap, tên nào cũng có trong dữ liệu đường, cột đúng nút giao, biển song song hướng đường, cột ngoài lòng đường/nhà/nước, 1 texture/tên).

### Nông trại & câu cá 3D (loop1)

Tự cung tự cấp khi loot đã cạn — số liệu cây trồng mirror 2D (`src/food.ts`), câu cá mirror 2D (`src/fishing.ts`).

- **Đào luống:** đứng trên đất cỏ ngoài công viên gần nhà (không trong nhà, không trên đường/nước), bấm [E] — luống đất nâu 1,8 m hiện trên mặt đất. Đào bằng tay có 50% tìm được 1–2 Giun làm mồi câu. Trong công viên/cỏ (vùng landuse park/grass) thì [E] hái lượm thay vì đào luống (xem dưới).
- **Gieo hạt:** hạt giống loot trong tủ (~12%/tủ) — bấm [E] ở luống trống để gieo loại hạt đầu tiên trong túi. 4 loại: bắp cải (7 ngày), cà rốt (10), khoai tây (12), cà chua (14); cây lớn qua 5 giai đoạn, hiện mầm xanh rồi quả chín trên luống.
- **Tưới nước:** 1 Chai nước suối [E] = +50 nước (tối đa 100); đất khô 20/ngày, khô 3 ngày liên tiếp thì cây chết (bấm [E] dọn luống). Mưa tưới hộ một phần (+30/ngày mưa, ròng +10) — mưa giữ cây sống nhưng lớn chậm, vẫn phải tưới tay khi nắng. Tốc độ lớn +7%/cấp Sinh tồn (trên Lv.1), thu hoạch +1 mỗi 3 cấp.
- **Thu hoạch:** rau chín bấm [E] được 2–4 củ/quả (ăn sống +30 Đói, +4 Máu). HUD báo khi có rau chín hoặc cây khát nước (dưới 25%).
- **Câu cá sâu:** đứng sát bờ hồ bấm [E] — cần 1 Giun (mất ngay khi quăng cần, kể cả khi không cắn). Chờ 14–20 giây (Lv.1) tới 6–12 giây (Lv.10), tiến độ % hiện ở prompt; di chuyển là mất cá. Tỉ lệ cắn: 35% cơ bản, +20% lúc bình minh (05–08h)/hoàng hôn (17–20h), +3%/cấp Sinh tồn, tối đa 85%. Cá rô/diếc câu được ngay; cá chép cần Lv.2+, cá trê Lv.4+. Cá câu được nướng như cũ trong [K] (cần điện/lửa/máy phát).
- Luống + ngày nông trại lưu trong save 3D (field `plots`, `farmLastDay` — save cũ không có thì chơi với vườn trống, KHÔNG bump version).

### Lửa trại & nấu ăn 3D (loop2-cooking)

- **Lửa trại:** 4 Ván gỗ + 1 Can xăng (cháy ~2 giờ game) hoặc 1 Vải làm mồi (cháy ~1 giờ — lửa dựng bằng vải tắt sau ~1 giờ là ĐÚNG thiết kế, không phải bug). Đứng gần bấm **[E]** châm thêm xăng/vải; lửa đã đặt (cháy hay tắt) thắng đào luống/hái lượm/câu cá ở phím [E] (loop8-e-priority) nhưng vẫn thua xe/bẫy/thùng/xác thú và mọi tương tác trên nó; lửa cháy sưởi ấm trong 6 m, sáng 18 m, ban đêm (19h–06h) mỗi 30 phút game lại kéo zombie trong 20 m tới. Nấu ăn bấm **[K]** gần lửa đang cháy (hoặc bếp điện khi có điện): thịt/cá nướng, súp rau, thịt hầm — mỗi món 10 phút game.
- **Đồ ăn hỏng:** thịt/cá sống ôi sau 2 ngày, thiu sau 4 ngày; rau củ ôi sau 4 ngày, thiu sau 8 ngày. Ôi ăn chỉ đỡ đói một nửa + có thể ngộ độc, thiu ăn chắc chắn ngộ độc nặng.
- **Nấu bằng đồ ôi/thiu (loop4-e-hijack, theo vanilla B41):** nấu KHÔNG làm sạch đồ hỏng — món nấu từ nguyên liệu ôi/thiu vẫn là món ôi/thiu, ăn vào lăn ngộ độc (ôi 50% +30 độc, thiu chắc chắn +50 độc). Phần ôi ăn trước phần ngon trong cùng chồng. Món ôi lưu trong save (field `cookingTainted`, save cũ không có thì không món nào ôi).
- **Thứ tự phím [E] (loop4-e-hijack + loop4-forage + loop5 + loop6 + loop8-e-priority):** handler [E] và prompt nổi dùng chung một thứ tự — thương nhân → nhiệm vụ cứu trợ → **điểm hẹn trực thăng (thoát)** → NPC → hầm → radio → cổng → máy phát → tủ → thùng tiếp tế → cửa → (thu cần câu) → xe → bẫy → thùng mưa → **xẻ thịt xác thú** → **lửa trại** → nông trại → hái lượm → quăng cần. Lửa trại ĐÃ ĐẶT (cháy hay tắt) thắng các hành động địa hình đào luống/hái lượm/câu cá nhưng vẫn thua mọi vật đã đặt khác (xe/bẫy/thùng/xác thú...); đứng sát lửa tắt không có vật khác thì [E] châm xăng/vải nhóm lại được.
- **Thứ tự phím [E] (loop4-e-hijack + loop4-forage + loop5 + loop6 + loop8-e-priority):** handler [E] và prompt nổi dùng chung một thứ tự — thương nhân → NPC → hầm → radio → cổng → máy phát → tủ → thùng tiếp tế → cửa → (thu cần câu) → xe → bẫy → thùng mưa → **xẻ thịt xác thú** → **lửa trại** → nông trại → hái lượm → quăng cần. Lửa trại ĐÃ ĐẶT (cháy hay tắt) thắng các hành động địa hình đào luống/hái lượm/câu cá nhưng vẫn thua mọi vật đã đặt khác (xe/bẫy/thùng/xác thú...); đứng sát lửa tắt không có vật khác thì [E] châm xăng/vải nhóm lại được.


### Thùng chứa nước mưa 3D (loop6-rainbarrel)

Thu nước mưa để uống/tưới cây sau ngày 14 cắt nước — số liệu theo vanilla B42 (thùng barrel 600 L, Mộc 5, 6 ván + 5 đinh + 4 túi rác/1 bạt, +50 XP, hứng 4,5 L/giờ lúc mưa to nhất), thu gọn cho nhịp 3D (xem `src/renderer3d/rainbarrel3d.ts`).

- **Chế thùng [C]:** 4 Ván gỗ + 4 Đinh + 1 Vải (vải làm lớp lót chống thấm thay cho bạt/túi rác — 3D không có 2 món đó), cần Chế tạo 3, +50 XP. Chế xong cầm thùng ra ngoài trời bấm [E] để đặt — **chỉ đặt được ngoài trời** (mưa không rơi trong nhà nên thùng trong nhà mãi trống); không đặt được trên nước/đường/chỗ đã có đồ, 2 thùng cách nhau tối thiểu 2 m.
- **Hứng mưa:** trời mưa (25%/ngày, quyết lúc 06:00 — đài radio dự báo trước được) thùng đầy +4 đơn vị/giờ game, đầy 100 đơn vị sau ~25 giờ mưa liên tục (~1 ngày mưa); trời nắng không đầy, thùng đầy thì nước mưa tràn ra ngoài. Mở [C] xem mức nước từng thùng (quận nào, cách bao xa, có đang hứng mưa không).
- **Dùng nước [E] ở thùng:** 10 đơn vị = 1 chai nước suối — uống trực tiếp +45 Khát, +25 Thể lực (uống khi thùng còn dưới 10 đơn vị thì uống hết phần còn lại, tính theo tỉ lệ); nếu luống rau gần đó đang khát nước thì [E] tưới luống trước (+50 độ ẩm, tốn 10 đơn vị — y hệt 1 chai). Nước mưa 3D uống được ngay, không ngộ độc — lệch vanilla B42 (nước mưa vanilla nhiễm bẩn, phải đun sôi) có chủ ý vì 3D không có hệ đun sôi/nối ống vòi.
- Thùng lưu per-zone trong save 3D (field `rainBarrels` — save cũ không có thì chơi không thùng, KHÔNG bump version); teleport/đổi quận không làm thùng biến mất, thùng ở quận khác vẫn hứng mưa trong lúc bạn đi vắng.

### Hái lượm & bẫy thú 3D (loop4-forage)

Sống bằng rừng/công viên khi loot đã cạn — số liệu mirror 2D (`src/food.ts` hái lượm, `src/trapping.ts` bẫy, `src/erosion.ts` xói mòn). Dùng chung kỹ năng **Sinh tồn** với nông trại/câu cá (không có skill Bẫy riêng như 2D).

- **Hái lượm:** đứng trong công viên/cỏ (vùng landuse park/grass) bấm [E] — tốn 30 phút game (đồng hồ nhảy 30 phút, y tế tick theo như ngủ/nấu ăn). Tỉ lệ tìm thấy: 40% cơ bản +4%/cấp Sinh tồn (trên Lv.1) +10% ban ngày (06–18h) / −10% ban đêm +4%/stage xói mòn (stage 1 từ ngày 31, 2 từ 61, 3 từ 121, 4 từ 241; tối đa +16%), tối đa 85%. Tìm được: quả dại 40% (1–2, +15 Đói), nấm 25% (1–2, +20 Đói), thảo mộc 10% (+10 Đói), sả chanh 5% (thuốc chữa ngộ độc B42: dùng trong túi giảm 12 ngộ độc, +5 Đói), cành cây 10% (1–2, chế bẫy), đá 5%, giun 5% (1–2, mồi câu). Hái +10 XP Sinh tồn/lần (+5 khi tìm thấy đồ).
- **Nấm độc:** 15% số nấm hái được là nấm độc — ăn sống LUÔN ngộ độc (+30 độc, −5 Máu; ôi +40, thiu +50), nướng [K] thành **Nấm nướng** (+30 Đói, +8 Máu) thì an toàn (công thức thứ 5 trong [K], 10 phút). Đồ hái hỏng theo luật spoil sẵn có: quả dại/nấm 2 ngày, thảo mộc/sả chanh 5 ngày (tươi → ôi → thiu).
- **Chế bẫy [C]:** Bẫy thỏ (2 Cành cây + 1 Dây thừng) và Bẫy chim (1 Cành cây + 1 Chỉ) — cần Sinh tồn 1, +15 XP Sinh tồn khi chế. Cành cây hái trong công viên; dây thừng/chỉ lục trong tủ.
- **Đặt bẫy:** cầm bẫy ra công viên/cỏ bấm [E] (tối đa 5 bẫy; không đặt được trong nhà/trên đường/trên nước). Bẫy cần mồi mới dính: bấm [E] ở bẫy để đặt mồi — Giun (+15% dính) hoặc Quả dại (+10%). Bẫy không mồi KHÔNG BAO GIỜ dính.
- **Kiểm tra bẫy:** mỗi bẫy roll 1 lần/ngày game (khi qua ngày, hoặc ngay khi bạn tới gần bẫy). Tỉ lệ dính: 25% cơ bản +3%/cấp Sinh tồn +15% trong cỏ/công viên +15% gần nước (trong 8 m) + mồi +5%/con thú sống trong 25 m (tối đa +15%), tối đa 85%. Con bắt được theo cấp: chuột mọi cấp, chim Lv.2+, thỏ Lv.3+, sóc Lv.5+. Thỏ cho 2 Thịt tươi + 1 Da thỏ, chim 1 Thịt + 2 Lông chim, chuột/sóc 1 Thịt. Thu hoạch [E] +25 XP Sinh tồn; bẫy dính xong 50% hỏng, 50% còn dùng được (đặt mồi lại).
- **Danh sách bẫy:** mở [C] xem bẫy đã đặt (số bẫy, đã dính/chưa, có mồi không, cách bao xa / ở quận nào). Bẫy lưu per-zone trong save 3D (field `traps` — save cũ không có thì chơi không bẫy, KHÔNG bump version); teleport/đổi quận không làm bẫy biến mất, bẫy ở quận khác vẫn dính trong lúc bạn đi vắng.

### Thú hoang sống 3D (loop6-animals)

Thỏ + hươu (+ hươu con theo đàn) đi lại thật trên bản đồ — số liệu mirror 2D (`src/animals.ts` GĐ74–GĐ81, vanilla B42), khác 2D ở những chỗ ghi rõ dưới đây.

- **Spawn:** thỏ rải trong công viên/cỏ/ven hồ (vùng landuse park/grass), **5 + 1 mỗi stage xói mòn/quận (5–9 con)** — xói mòn càng cao thú càng nhiều, như hái lượm (stage 1 từ ngày 31, 2 từ 61, 3 từ 121, 4 từ 241). Hươu sống thành **1 đàn/quận: đúng 1 hươu đực + 2–3 hươu cái + 1–2 hươu con (4–6 con)** trên 1 bãi cỏ rộng, hươu con bám theo hươu mẹ trong 8 m; đàn báo động trong 25 m (1 con chạy thì cả đàn chạy theo), thỏ sống đơn độc không báo động.
- **Hành vi:** bình tĩnh thì lang thang chậm trong cỏ; hươu/hươu con dừng **gặm cỏ** (40%, 10–30 giây, đầu cúi, kém cảnh giác 2 m); ban đêm **22:00–05:00** thú nằm **ngủ** (50%, 1–3 giờ, kém cảnh giác 4 m — cơ hội săn đêm), tỉnh lúc trời sáng; tiếng súng/nổ gần đó đánh thức thú đang ngủ. Lại gần trong **~8 m (thỏ/hươu con) / 12 m (hươu)** thì thú bỏ chạy — thỏ 5,5 m/s, hươu 7 m/s (nhanh hơn người chạy nước rút), hươu con 4,5 m/s (đuổi kịp được); chạy xa rồi bình tĩnh lại sau 3 giây. Zombie không săn thú (chỉ nhắm người chơi) nhưng thú vẫn chạy khi zombie lại gần. Không có dấu thú trên map [M] (chỉ zombie mới có chấm đỏ).
- **Săn & xẻ thịt:** giết bằng cận chiến/súng như zombie (thỏ 10 Máu, hươu 40, hươu con 15) — xác thú nằm lại tại chỗ, đứng gần bấm **[E] xẻ thịt** (cần Katana hoặc Rìu sắc trong túi; thỏ/hươu con 10 phút game, hươu 20 phút, y tế tick theo như hái lượm). Thỏ: 2 Thịt tươi + 1 Da thỏ + 1 Gân thú; hươu: 6 Thịt tươi + 1 Da hươu + 2 Gân + 5 Xương; hươu con: 2 Thịt + 1 Da thỏ + 1 Gân. Thịt là Thịt tươi sẵn có — ôi sau 2 ngày, nấu được bằng công thức thịt nướng/thịt hầm (kể cả luật món ôi đợt 4). Gân + xương + da hươu hiện là vật liệu dự trữ (2D dùng làm chỉ khâu/dao xương/bột xương — công thức 3D chưa có).
- **Bẫy & số lượng:** tỉ lệ dính bẫy +5%/con thú sống trong 25 m (tối đa +15%) giờ đếm trên thú sống THẬT — đặt bẫy chỗ thỏ hay gặm cỏ thì dính nhiều hơn. Thú thiếu hụt tự hồi dần (mỗi 30 giây, 1 con mới xuất hiện trên cỏ cách bạn ≥60 m; đàn hươu bị diệt hết thì 1 hươu cái lẻ quay lại). Thú + xác thú lưu per-zone trong save 3D (field `animals`, `animalCarcasses` — save cũ không có thì spawn mới, KHÔNG bump version); teleport/đổi quận không làm thú biến mất, chơi mới thì đàn thú reset theo nhân vật mới.
- **Khác 2D (có chủ ý):** bán kính bỏ chạy 8/12/8 m thay vì 12/18/12 m (quận 3D đô thị dày, bãi cỏ nhỏ — 18 m sẽ làm hươu chạy suốt không lại gần được); 3D không có lén lút nên không có bán kính riêng khi lén; không có vệt máu thú bị thương (2D GĐ76 — chưa làm); hươu 3D không có gạc vẽ riêng (mesh hộp như zombie).

### Mở rộng catalog 3D (loop2-content)

Món/nghề/trait/công thức mới đều có hiệu ứng thật trong code (không đồ trang trí), số liệu theo vanilla/2D.

- **Món mới (20):** vũ khí katana 70 DMG (mạnh nhất cận chiến), giáo 45 DMG tầm xa nhất 3,8 m (chỉ chế được, không lục ra), xà-beng 38, búa 28, cờ-lê 24, cưa 22, đuốc 20 (cầm tay tự soi đường đêm), tua-vít 18; vật liệu đinh/dây thừng/băng keo/chỉ/bật lửa; đèn pin (có trong túi mới bấm [F] bật đèn được); gạo +35 Đói, mì gói +30 Đói, cà-phê +30 Khát/+40 Thể lực/bớt mệt, bia +20 Khát/−10 Thể lực, thuốc giảm đau +20 Máu, vitamin +20 Thể lực. Đồ khui hộp không thêm (đồ hộp 3D ăn thẳng, không có cơ chế khui); diêm không thêm (bật lửa đã đủ); nẹp bột không thêm (y tế đợt 1 không có gãy xương nên nẹp sẽ là đồ trang trí).
- **Nghề mới (4):** Nông dân (hạt giống + giun, Sinh tồn Lv.2), Đầu bếp (đồ ăn chín + gạo, Sinh tồn Lv.2), Y tá (băng bó hồi 55 Máu thay vì 40, Y tế Lv.2, tốn −1 điểm trait), Thợ điện (Cơ khí Lv.2, máy phát tự đặt chạy 80% xăng thay vì 55%). Lv.2 = 140 XP (`80 + 60×1`).
- **Trait mới (6):** Dũng cảm (cận chiến +15%), Nhát gan (cận chiến −15%, +3 điểm), Đọc nhanh (sách +200 XP thay vì +120), Dân dã (+2 cấp Sinh tồn hiệu dụng khi câu cá/trồng trọt, thu hoạch +1), Ăn ít (đói chậm hơn 1/3: 0,24 → 0,16), Khéo tay (XP chế tạo ×1,5).
- **Công thức mới (10, không món ăn):** giáo (ván + phế liệu + dây), đuốc (ván + vải + xăng), búa/xà-beng/tua-vít/cưa/cờ-lê tự chế (ván/phế liệu/đinh), bảng đinh chắn cửa (2 ván + 4 đinh, dựng tường trước mặt), băng keo y tế (băng keo + vải → 1 băng), băng vải khâu (vải + chỉ → 2 băng).
- **Loot:** món mới vào bảng loot theo loại tủ (bếp: gạo/mì/cà-phê/bia; tủ quần áo: chỉ/băng keo; kệ/bàn: đinh/bật lửa); tỉ lệ súng KHÔNG đổi (lục 10%/tủ, shotgun 5%/tủ). Check: `scripts/check_content3d.mjs`.

### Máy phát đốt xăng + hút xăng từ xe (3D)

Sau ngày 14 lưới điện cắt, máy phát là nguồn điện duy nhất — nhưng nó không còn chạy mãi: **đốt 4 xăng / giờ game** (bình đầy 100 chạy ~25 giờ game, 1 Can xăng = 55), hết xăng thì tắt, đèn tắt, vùng đó mất điện (không nấu được, HUD hiện `Điện: CẮT`). Đứng gần máy phát bấm **[E]** để xem mức xăng / châm thêm bằng Can xăng (tối đa 100). Máy đang chạy **ồn**: mỗi 30 phút game nó gầm một tiếng, kéo zombie trong **40 m** lại gần — đặt máy sát nhà thì coi chừng. Mức xăng từng máy được lưu trong entry `generators` sẵn có của save (không thêm field mới, không bump version). **Hút xăng:** đứng gần xe đậu bấm **[E]** để hút 1 Can xăng từ xe (xe mất 55 xăng, cần xe còn ≥55%); xe ít xăng hơn thì không hút được. Chế máy phát giữ nguyên công thức cũ: 3 Phế liệu + 1 Can xăng (máy mới ra lò có sẵn 55% xăng).
### Xe đạp 3D (loop4-bicycle)

Xe đạp Phượng Hoàng — phương tiện mới rất Hà Nội, CHƯA CÓ trong Zomboid vanilla lẫn game 2D/3D cũ. **Im lặng (độ ồn 0 m — không kéo zombie tới, khác xe máy/ô tô ồn 25 m), không tốn xăng, không cần chìa/kích điện** — đứng gần bấm **[V]** là lên xe đạp, **[V]** xuống, lái bằng WASD như xe máy. **Tốc độ tối đa 15 (≈18 km/h hiển thị) — gấp đôi đi bộ (7,8), chậm hơn xe máy (24) rõ rệt**; lùi tối đa 4. **Đạp tốn thể lực 6/s ở tốc độ tối đa** (tỉ lệ theo tốc độ, đứng yên 0/s; trôi/đứng yên hồi +11/s như đi bộ) — **hết thể lực (0) thì chỉ đạp được nhanh như đi bộ (7,8)**. Tình trạng chỉ có **khung + lốp (0–100, spawn tung như xe máy: 50% nát / 35% trung bình / 15% tốt)**, lốp mòn 2/km như xe máy, sửa khung/lốp bằng 1 Phế liệu (+10, Cơ khí 1, +15 XP) như xe máy — **không có động cơ/ắc-quy nên menu xe đạp chỉ hiện khung/lốp, không thay ắc-quy, không hút xăng, [R] không đổ xăng được**. **Giỏ xe 5 kg** cất/lấy đồ được như cốp. Cán zombie được nhưng cần tốc độ > 8 (xe máy/ô tô chỉ cần > 5,5) và **trừ 3 khung/con** (khung nhẹ, yếu hơn thân xe máy/ô tô trừ 2); khung < 30% thì cong vênh, tốc độ giảm 30% (không bốc khói — xe đạp không có máy); khung 0% thì gãy hẳn, không đạp được. Spawn: 1 chiếc gần chỗ xuất phát + ~8 chiếc rải rác dọc đường lớn mỗi quận (đặt sau xe máy/ô tô nên save cũ khớp index, không bump version). HUD khi đạp hiện tốc độ km/h + khung/lốp — đồng hồ đo quãng đường thực đi được trong ~0,3s (loop6-bicycle-speedo: trước đây đọc tốc độ tức thời nên luôn hiện 0 km/h với input kiểu tap, dù xe vẫn đang lăn). Joystick cảm ứng cũng lái được xe (đẩy lên = tiến, sang ngang = rẽ). Check: `scripts/check_bicycle3d.mjs`.

### Nhiệm vụ cứu trợ qua đài phát sóng (loop6-radioquest)

Người sống sót khác gọi về đài Knox nhờ mang đồ tới điểm hẹn — nghe tin trên đài rồi mang đồ đi giao, nhận thưởng theo độ khó.

- **Lịch nhiệm vụ hash theo ngày** (~50% số ngày có 1 nhiệm vụ mới, cùng ngày thì cùng nhiệm vụ — như lịch trực thăng/mưa), **tối đa 1 nhiệm vụ mở** tại một thời điểm. Mỗi nhiệm vụ: 1 món + số lượng (đồ hộp, băng gạc, đạn 9mm, kháng sinh, pin...) + điểm hẹn (1 trong 4 điểm: Chợ Thái Hà / Chợ Đồng Xuân / Ga Hà Nội / Trạm xăng dầu số 1) + **hạn 2–3 ngày game**.
- **Nghe tin trên đài:** tin nhiệm vụ phát ở slot 6 giờ (sau cảnh báo trực thăng/thả hàng/cắt điện), ghi trong nhật ký đài — mở modal 📻 là đọc được nhiệm vụ đang mở (món, số lượng, điểm hẹn, hạn ngày).
- **Giao đồ:** đến điểm hẹn bấm **[E]** — đủ đồ thì trừ **đúng số lượng yêu cầu** rồi nhận thưởng, thiếu thì bị từ chối (không trừ gì), túi đầy không nhận nổi thưởng thì cũng từ chối trước khi trừ đồ. **Quá hạn thì nhiệm vụ hết** — đài phát tin "đã quá hạn", nhiệm vụ mới theo lịch.
- **Thưởng theo 3 bậc độ khó** (giá trị đồ yêu cầu, cùng thang barter): đạn shotgun / đạn 9mm, kháng sinh, sách kỹ năng, pin, bật lửa, đồ hộp... — **KHÔNG bao giờ có huyết thanh Knox** (serum chỉ từ hầm trú / thương nhân / thùng tiếp tế). **Hoàn thành 3 nhiệm vụ thì nhiệm vụ sau thưởng tốt hơn 1 bậc** (đếm trong save, không dùng trust của barter — trust là của từng NPC).
- Người nhờ giúp đứng ở điểm hẹn (thân xanh ngọc + vòng xanh nhạt, khác thương nhân vàng hổ phách và NPC xanh lá); điểm hẹn tránh điểm thương nhân đứng trong ngày phát để [E] không bị cướp. Như thương nhân/NPC, người này không bị zombie nhắm tới. **(loop9-trader-step2: thương nhân / người nhờ giúp / vòng điểm hẹn không còn biến mất sau khi đổi quận — trước đây key-guard ghi cả kết quả null lúc map chưa tải xong nên anchor kẹt null tới khi đổi ngày; giờ key chỉ ghi sau khi resolve thành công.)**
- Lưu trong save 3D (field `radioQuest` — save cũ không có thì chơi với không nhiệm vụ mở, KHÔNG bump version). Check: `scripts/check_radioquest3d.mjs`.

### Chiến dịch thoát khỏi Hà Nội — "Chuyến bay cuối cùng" (loop9-escape)

Win condition thật đầu tiên của game: thoát khỏi Hà Nội bằng trực thăng cứu hộ — **màn hình chiến thắng + thống kê** (ngày sống sót, zombie đã hạ, đồ mang theo, chuyến bay đã lỡ), không phải toast. Chết trong lúc chờ = thua như thường.

- **Ngày 5 đài Knox báo tin:** đoàn cứu hộ đón người sống sót bằng trực thăng ở **Sân ga Hà Nội**. Muốn liên lạc được phải **bật radio trong túi [I] và nghe đài qua 1 bản tin** (radio bật + còn pin + qua 1 slot phát sóng 6 giờ) — nghe đài là cơ chế thật, không phải nút bấm.
- **Hành trang phải gom đủ trong túi:** 4 Can xăng + 6 Đồ hộp + 3 Băng gạc + 2 Kháng sinh (toàn đồ loot được thường ngày — xăng là món hiếm nhất, loot/hút từ xe). Panel HUD 🚁 hiện tiến độ từng món theo thời gian thực.
- **Lịch bay xác định:** chuyến đầu **ngày 8 lúc 14:00**, sau đó cứ **3 ngày 1 chuyến** (8, 11, 14, 17, 20...). Tới Sân ga Hà Nội bấm **[E] bàn giao** hành trang, rồi có mặt trước 14:00 ngày bay và bấm **[E] lên trực thăng trước 15:00**.
- **Đợt zombie cuối:** 14:00 ngày bay, bầy tràn tới điểm hẹn (**10 + 2×stage xói mòn, trần 30** — chuyến đầu ngày 8 chỉ 10 con, càng về sau càng đông) + trực thăng đón bay tới (dùng chung hình ảnh/tiếng ồn trực thăng thường, **không đổi lịch thả hàng**).
- **Thất bại được:** lỡ chuyến (không có mặt / không lên kịp trước 15:00) thì chờ chuyến sau 3 ngày — **đồ đã bàn giao không phải gom lại**. Không có deadline tuyệt đối.
- Lưu trong save 3D (field `escape` — save cũ không có thì chưa kích hoạt, KHÔNG bump version); chơi mới reset về chưa bắt đầu. Điểm hẹn dùng chung anchor Ga Hà Nội với thương nhân/nhiệm vụ radio; vòng xanh lá "H" hiện ở sân ga khi đã tới bước bàn giao/chờ bay. Check: `scripts/check_escape3d.mjs`.

### Ngủ sâu (loop7-sleep)

Ngủ không còn là nhảy cố định 4 tiếng nữa — bấm **[Z]** (hoặc nút Ngủ) mở modal chọn giờ ngủ **4/6/8 tiếng**, hồi theo chỗ ngủ và số giờ thực ngủ (theo vanilla B41/B42, xem `src/renderer3d/sleep3d.ts`).

- **Chỗ ngủ:** ngủ trên/cạnh giường trong nhà hồi tốt nhất — đêm đủ 8h: **giường −100 mệt / +35 Máu**, **giường khách sạn −100 / +40 Máu**; **sàn nhà −60 / +15 Máu** (đúng B42 sàn ×0.7) và 25% đau cổ khi dậy (+5%/đêm sàn liên tiếp, tối đa +15%); **ghế xe −50 / +12 Máu**, kém hơn sàn một chút. Ngủ ngắn thì hồi theo tỉ lệ giờ/8.
- **Ngủ sâu / rượu:** mệt ≥80 thì ngủ sâu, hồi ×1.15; uống bia/rượu trong 6 giờ game trước khi ngủ thì giấc chập chờn, hồi ×0.75.
- **Ác mộng:** nhiễm Knox (25%), vết thương chảy máu/nhiễm trùng (15%), mệt ≥90 (10%), vừa nghe đập cửa (15%) — cộng dồn, trần 40%. Ác mộng thì tỉnh dậy ở nửa giấc, mệt chỉ hồi một nửa, thể lực còn 50 khi dậy (3D không có thanh panic/stress như 2D nên hoảng sợ thể hiện bằng thể lực).
- **Bị đánh thức:** mỗi giờ ngủ, mỗi zombie sống trong 30m quanh nhà/xe có 12% mò tới cửa và đập (dùng state bangDoor/bangWindow của zombieAi) — tỉnh dậy ngay, zombie gây ra vụ đó đứng ngay ngoài cửa.
- **Ngủ trong xe:** đứng cạnh xe đã đỗ có chìa/đã kích điện (xe đạp không cần chìa) thì ngủ được trong xe; zombie trong 8m thì không ngủ được (trong nhà là 12m như cũ).
- **Báo thức:** **Đồng hồ báo thức** (nặng 1.0, đúng vanilla) loot được ở kệ/bàn (~8%/tủ); mang theo thì đặt báo thức 04:00–10:00, dậy đúng giờ đó (tối đa tới sáng hôm sau); chuông kêu 15m — zombie gần đó nghe thấy.
- Y tế trong lúc ngủ tick như cũ (`advanceMedical` chia nhỏ từng giờ — Knox/vết thương tiến triển đúng, chết vì Knox trong lúc ngủ thì game over). Lưu trong save 3D (field `sleep`: đêm sàn liên tiếp + mốc uống rượu + giờ báo thức — save cũ không có thì chơi bình thường, KHÔNG bump version). Check: `scripts/check_sleep3d.mjs`.
### Đêm công thành + Siêu bão Bắc Bộ (loop7-siege)

Sự kiện thế giới lớn mới hoàn toàn ở 3D (ý tưởng từ 2D GĐ37–GĐ40: Mùa Bão Bắc Bộ + Đêm Công Thành 7 ngày, 21:00–05:00 — nhưng làm lại theo code 3D: 3D không có Thành trì/còi báo động/ngập úng nên bầy kéo về nhà người chơi đang trú, bão không ngập mà át tiếng + sét đánh).

- **Đêm công thành:** lịch hash theo ngày (muối 31, như lịch trực thăng/mưa để đài dự báo được) — **~1 đêm / 10 ngày game từ ngày 3** (xác suất 20%/ngày, 2 đêm cách nhau tối thiểu 5 ngày), **KHÔNG trùng đêm trực thăng thả hàng** (ngày có supplydrop thì bỏ qua công thành). Từ **22:00** một bầy lớn (**15 + 2×stage xói mòn, trần 40** — ngày 1: 15, ngày 31: 17, ngày 241: 23) spawn ở điểm trống **ngoài trời, vòng 60–110 m quanh người chơi** (không spawn trong nhà/nước) rồi kéo về phía người chơi (tiếng kéo 200 m, bỏ qua giảm nghe của bão) — người chơi trong nhà đóng cửa thì bầy **đập cửa/cửa sổ theo đúng cơ chế zombieAi** (ván 30 HP, cửa 100 HP); người chơi ngoài trời thì bầy đuổi như zombie thường. Sau **05:00** sáng bầy tan dần (đi xa 250 m như bầy di cư, không xóa zombie). Trước 22:00 có toast cảnh báo lúc 21:00 + tin đài; HUD hiện `🧟 Đêm công thành` khi đang diễn ra.
- **Siêu bão Bắc Bộ:** lịch hash theo ngày (muối 37), **~8%/ngày chỉ trong "mùa bão" ngày 30–120** (ngoài mùa thì không có bão). Ngày bão **mưa xối xả cả ngày** (mưa to hơn mưa thường: hạt rơi nhanh ×1,6, đục hơn), **gió át tiếng — zombie nghe giảm một nửa** (bước chân chạy 20 m → 10 m, tiếng ồn cũng chia nửa), **sấm sét 35%/giờ** (chớp sáng màn hình; sét đánh cách người chơi 40–90 m, zombie trong 25 m quanh điểm sét **hoảng loạn bỏ chạy 60 m** ra xa điểm sét — chỉ 1 hiệu ứng sét, không gây cháy), **thùng mưa hứng nhanh gấp đôi (+8/giờ thay vì +4)**.
- **Đài radio:** tin cảnh báo công thành / bão phát ở slot 6 giờ TRƯỚC đêm/ngày đó (ghi nhật ký radio, mở modal 📻 đọc lại được) — thứ tự ưu tiên: **thả hàng > trực thăng > công thành > bão > cắt điện > nhiệm vụ > xoay thường**; radio tắt thì không biết trước. Toast đầy đủ cho cả 2 sự kiện (bão lúc 06:00, công thành lúc 21:00 + 22:00, tan bầy lúc 05:00).
- **Lưu/load:** trạng thái đêm công thành lưu trong save (field `siege`, optional — save cũ không có thì không đêm nào, KHÔNG bump version); load giữa đêm công thành thì **spawn lại cả bầy**, sự kiện tiếp tục không reset; chơi mới reset lịch (lịch là hàm hash theo ngày nên tự về ngày 1). Check: `scripts/check_siege3d.mjs`.

### AI zombie 3D (nghe, điều tra, đập cửa, bầy đàn)

Module thuần `src/renderer3d/zombieAi3d.ts` (đối chiếu số liệu 2D `src/zombies.ts` / `src/crafting.ts` / `src/combat.ts`), móc vào `main3d.ts`:

- **Nghe:** súng (lục 48 m / shotgun 72 m theo `noise` của vũ khí, bảng 2D: súng 60 m, báo động 100 m), xe máy/ô tô 25 m, sập cửa 15 m, đóng đinh 20 m, bước chân (đi 8 m / chạy 20 m). Zombie trong tầm nghe chuyển sang **điều tra** điểm phát tiếng, tới nơi (< 2 m) đứng ngó 2,5 s rồi lang thang tiếp; mất dấu sau 3 s không thấy/nghe/ngửi. **Trong siêu bão (loop7-siege) mọi bán kính nghe giảm một nửa** (chạy 20 m → 10 m).
- **Đập cửa:** zombie đuổi/điều tra mà bị cửa đóng chặn sẽ đập — 1 cú mỗi 1,1 s, walker/runner 10 dmg, brute 20 dmg; ván 30 HP (3 cú vỡ 1 ván), cửa 100 HP (10 cú walker vỡ cửa, ~11 s; brute ~5,5 s). Ván vỡ → toast 🪵, cửa vỡ → toast 🚪 + cửa mở toang vĩnh viễn (không đóng/ván lại được), zombie tràn vào. Tiếng đập vang 25 m kéo zombie gần đó tới cùng đập.
- **Chắn cửa / cửa sổ [B] (vanilla B41, thu gọn):** mỗi ván = 1 Ván gỗ + 2 Đinh, cần Búa trong túi (không tiêu hao), +10 XP Chế tạo / Mộc mỗi ván (vanilla cho XP Carpentry mỗi ván đóng; cửa vanilla tối đa 4 ván — 3D giữ 3 ván/cửa như cũ, cửa sổ 2 ván/nhà vì 3D không có vị trí cửa sổ riêng). Đứng sát tường nhà (không sát cửa) thì [B] đóng ván cửa sổ; gỡ ván bằng [E] thu lại được ván, không thu lại đinh (đã đóng gãy). Prompt cửa/cửa sổ hiện rõ số ván + cần gì để đóng thêm (thiếu đinh/búa/ván thì báo đúng thứ thiếu). Đứng gần cả cửa lẫn tủ thì vật GẦN NHẤT thắng — từ trong nhà đứng sát cửa thì [E] đóng cửa, đứng sát tủ thì [E] lục tủ (prompt và handler dùng cùng công thức nên không lệch nhau).
- **Đập cửa sổ:** zombie bị tường chặn mà người chơi ở trong nhà đó thì đập kính — 3 cú vỡ (12 dmg/cú, kính 36 HP), toast 🪟 + tiếng vỡ vang 28 m, rồi tìm cửa mà vào. Cửa sổ đã chắn ván thì zombie đập vỡ từng ván một trước (30 HP/ván, như ván cửa) rồi mới tới kính.
- **Tường gỗ đặt [C]:** sống qua teleport / đổi quận (lưu per-zone kèm `zone`, mẫu máy phát đợt 3 — trước đây tường biến mất khi đổi quận rồi autosave xóa hẳn); chơi mới dọn sạch. Save cũ không `zone` thì thuộc quận của save, không bump version. Check: `scripts/check_build3d.mjs`.
- **Bầy đàn:** 6 bầy di cư 0,5 m/s, đổi đích mỗi 60–120 s; tiếng động trong 120 m kéo đích bầy về phía tiếng động. Zombie lang thang tụ về tâm bầy trong 25 m.
- **Ngửi máu:** ban đêm, người chơi chảy máu bị ngửi thấy trong 12 m (thường 5 m), xuyên tường — trốn trong nhà ban đêm khi đang chảy máu vẫn bị tìm ra.
- **Lưu/load:** cửa vỡ (`brokenDoors`) + tiến độ đập dở (`doorDamage`) lưu trong save, field optional, save cũ không có vẫn load bình thường, không bump `SAVE_VERSION` (vẫn v5). Check: `scripts/check_zombie_ai3d.mjs`.

### Chế độ debug (chỉ test, bản 3D)

Mở game với `?debug=1` (vd `https://game.btdat.io.vn/?debug=1`) để hiện panel debug nhỏ ở góc phải màn hình (có nút thu gọn). Không có param thì game y hệt bình thường: không có panel trong DOM, không chạy code debug.

- **Teleport:** nhập tọa độ X/Z rồi bấm Đi (teleport trong quận hiện tại), hoặc dùng preset: Spawn Hoàng Cầu, Đặng Tiến Đông, Hồ Linh Quang (Ga Hà Nội), Phố Cổ, Bạch Mai, Cổng Bạch Mai. Teleport sang quận khác tự load đúng dữ liệu quận đó rồi mới đặt nhân vật; nhân vật luôn được đặt ở chỗ đi được gần điểm đích (không trong nhà/nước), không tìm được thì báo rõ.
- **Đặt giờ:** 06:00 / 12:00 / 17:00 / 20:00 / 00:00 — đồng hồ và trời sáng/tối đổi theo ngay.
- **Đóng băng time:** bật/tắt — đồng hồ đứng yên hoàn toàn (ngày/đêm/thời tiết không đổi). Kết hợp với đặt giờ để giữ ánh sáng ổn định khi ngắm (vd đặt 20:00 rồi đóng băng để xem cửa sổ sáng đèn). Lưu ý: ngủ [Z] vẫn nhảy 4 tiếng (hành động chủ động của người chơi, không phải đồng hồ tự chạy).
- **Đặt ngày:** nhập số ngày rồi bấm Nhảy tới — ngày hiện tại đổi ngay (giờ trong ngày giữ nguyên). Ngày >= 14 thì điện/nước cắt, ngày >= 2 thì trực thăng có thể xuất hiện lúc 14:00.
- **Thời tiết:** Nắng / Mưa — đổi ngay lập tức (game không có hệ bão). Mưa có thể đổi lại lúc 06:00 theo roll tự nhiên, trừ khi time đang đóng băng.
- **Vào nhà gần nhất:** mở cửa nhà gần nhất (gỡ cả ván chắn nếu có) rồi đặt nhân vật ngay trong nhà để kiểm cutaway/nội thất, không cần căn cửa bằng phím.
- **Zombie:** Spawn zombie gần (1 con walker cách nhân vật ~5 m, tối đa 180 con) / Xóa hết zombie (dọn sạch để test chấm đỏ trên map hoặc combat).
- **Cho đồ:** chọn item trong catalog 3D + số lượng rồi bấm Cho (giới hạn cân nặng túi vẫn áp dụng, quá nặng thì báo rõ).
- **God mode:** bật/tắt — không mất máu vì zombie, không đói/khát/mệt.
- **Đóng băng zombie:** bật/tắt — zombie đứng yên, không đuổi/đánh (để ngắm cảnh/kiểm đồ họa).
- **Tắt debug:** ẩn panel; tải lại trang với `?debug=1` để mở lại. Panel hiện cả vị trí (quận, X/Z, ngày/giờ, trạng thái time/god/freeze, thời tiết) để test biết mình đang ở đâu.
- Ánh sáng khi sang quận luôn theo đồng hồ (teleport qua portal hay debug đều không bị nháy về ban ngày).

## Chạy và build

```bash
npm ci          # cài dependencies
npm run dev     # chạy local (Vite dev server)
npm run build   # tsc + vite build -> dist/
node scripts/check_all.mjs   # chạy toàn bộ check script, phải ra "ALL PHASE CHECKS PASSED"
```

Push lên `master` → GitHub Actions tự build (`npm ci` → `npm run build` → `node scripts/check_all.mjs`) và deploy bằng Wrangler lên https://game.btdat.io.vn/.

## Hệ thống gameplay (bản 2D)

### Sống còn cơ bản
- Chỉ số Máu / Đói / Khát / Mệt; một ngày trong game dài 60 phút thật. Bắt đầu ngày 9/7/1993.
- 3 độ khó: Dễ (120 zombie), Thường (200), Khó (300).

### Zombie
- 3 loại: shambler (đi chậm), runner (chạy), crawler (bò). Nhìn (line-of-sight), nghe (chém 8 m, cửa 15 m, súng 60 m), ngửi.
- Bầy 10×2–3 con, di cư theo thời gian; respawn ngoài tầm nhìn (≥60 m) để lấp đầy cap.
- Mật độ theo block dân số thật: map chia 14 block theo đường phố thật, tổng dân 114.735 người, zombie/loot chia theo tỉ lệ dân từng block (tổng giữ nguyên).

### Loot và nhà cửa
- Nhà có cửa (phím E), vào trong thì mái mờ (cutaway), nội thất theo loại nhà, container loot theo loại tủ.
- Nội thất xoay theo hướng nhà (góc cạnh dài nhất, chuẩn hóa [−45°, 45°)): vách ngăn + đồ đạc nằm theo hướng nhà, không xiên lệch theo trục thế giới. Vách ngăn cắt theo đúng polygon nhà nên không bao giờ chòi ra ngoài tường (nhà lõm/chữ L cũng vậy).
- Loot tự hồi sau 7 ngày (60% số lượng, khi người chơi ở xa >60 m).
- Lục xác zombie: chìa khóa xe 15%, đồ ăn 30%, y tế 20%, đạn 10%, vũ khí 3%; xác thối sau 12 giờ.
- Báo động nhà: ~20% nhà có báo động, hú 30 phút, ồn 100 m, chỉ nổ khi nhà có điện.

### Chế tạo, xây dựng, nông trại
- **42 công thức** (chế tạo + xây dựng, gồm dây vải thoát hiểm `sheet_rope`): chắn cửa/cửa sổ tối đa 4 ván, hàn tấm thép lên cửa, xây tile 1×1 m, lửa trại, molotov, lều...
- Trồng 4 loại cây, câu cá, hái lượm, nấu ăn (bếp + công thức), bẫy thú (dây/lồng, chuột/chim/thỏ/sóc).
- Ô tô: 4 loại, 48 xe trên map, lái/cốp/sửa/hút xăng/câu dây; 4 trạm xăng thật từ POI OSM.
- Xe 2 bánh Hà Nội 1993 (GĐ19): Xe đạp Phượng Hoàng (không tốn xăng, không ồn), Honda Cub 81 và xe máy Minsk — luồn được ngõ nhỏ 1,2 m, có đổ xăng bằng can xăng (`F` hoặc dùng từ túi), vật lý ngã xe khi tông tường hoặc bị zombie kéo.

### Súng
- Pistol 9 mm / shotgun 12 ly / rifle .308; độ chính xác theo kỹ năng Aiming + khoảng cách + di chuyển + hoảng sợ; ồn 60 m; kẹt súng khi độ bền <50.
- Loot súng chính ở 4 đồn công an; đạn khan hiếm.
- Sửa súng theo vanilla B42 (GĐ82): gộp 2 súng cùng họ (săn 2 / lục 3 / trường 4 Ngắm bắn), donor tiêu hao, đạn donor hoàn lại, hồi 50%/20%/10% độ bền đã mất. Nhân vật mới bắt đầu với katana + súng lục 9mm nạp sẵn 15 viên + 15 viên rời.

### Y tế
- Trầy / rách / cắn + gãy chân; băng bó, khâu, nẹp, thuốc giảm đau. Cắn zombie nhiễm trùng 100%, rách 25%, trầy 7% — chết sau 48–72 giờ nếu không chữa (không chữa được, chỉ kéo dài).

### Kỹ năng, nghề, đặc điểm
- **17 kỹ năng** (cap 10, XP `100×(cấp+1)`): Lén lút, Chế tạo, Cơ khí, Điện, Kim khí, May vá, Bẫy, Nấu ăn, Nông nghiệp, Câu cá, Y tế, Aiming, Reloading...
- **11 nghề** (Thợ mộc, Nông dân, Cảnh sát, Thợ điện, Thợ hàn, Thợ may, Thợ sửa xe...) + **25 đặc điểm** tốt/xấu theo điểm Zomboid (kẹp ±6).
- **55 quyển sách** kỹ năng (11 kỹ năng × 5 tập, đọc xong ×3 XP trong khoảng cấp của tập).

### Thời tiết, điện, nước, radio
- 6 trạng thái thời tiết theo mùa (Markov), thân nhiệt, mưa làm ướt và to vũng nước.
- Mất điện/nước roll 1–31 ngày, radio cảnh báo hôm trước 09:00; máy phát điện bán kính 20 m, thùng hứng mưa (nước mưa phải đun sôi).
- Radio/TV học kỹ năng; trực thăng: sự kiện đầu ngày 6–9 (09:00–12:00), lặp 10–20 ngày, ồn 200 m kéo zombie tới.

### Thế giới chi tiết (GĐ16)
- **Phủ kín map**: vỉa hè, ngõ bê tông, sân gạch quanh nhà, cỏ công viên ven hồ, đất nện chợ, đất cát công trường — 13.871 vùng, không vùng đất trống vô nghĩa.
- **770 chi tiết bề mặt**: rác, vết nứt, vũng nước (to/đậm hơn khi mưa), bẩn/rêu chân tường (chỉ đặt ở mặt tường nhìn thấy được), cột điện, dây phơi, máy lạnh, biển hiệu.
- Mọi thứ tương tác được: tủ/tủ lạnh/cốp lục được, cửa chắn/phá được, đèn/bếp/giường/TV/radio dùng thật.

### Cửa sổ, Đa tầng, Tầm nhìn, Hà Nội 1993 & Meta-World (GĐ17–GĐ21)
- **Cửa sổ & Đa tầng (GĐ17)**: mở/đập kính/dọn kính/trèo cửa sổ, đóng ván cửa sổ, đi cầu thang lên nhiều tầng trong nhà cao tầng, buộc dây vải thoát hiểm (`sheet_rope`) để leo lên/tụt xuống.
- **Tầm nhìn FOV & Ánh sáng động (GĐ18)**: tầm nhìn 360° bị tường che khuất (nón nhìn 110° đã bỏ), sương mù khám phá, vòng sóng âm cảnh báo zombie khuất tầm nhìn, nguồn sáng động từ đèn pin, lửa trại, đèn xe và đèn đường khi có điện.
- **Bản sắc Hà Nội 1993 (GĐ19)**: địa danh đặc trưng (chợ dân sinh, khu tập thể, trạm y tế/hiệu thuốc, tiệm sửa xe máy, đồn công an, trường học) cùng vật phẩm bản địa (Áo mưa cánh dơi, Cao Sao Vàng, Phích nước Rạng Đông, Mì tôm Miliket).
- **Bản đồ giấy, Nhà trú ẩn & Legacy World (GĐ20)**: nhấn `P` mở Bản đồ giấy Hoàng Cầu (ghim bằng Bút chì, xóa bằng Cục tẩy, đọc Bản đồ ghi chú để mở khóa 5 Nhà trú ẩn đóng ván có nhật ký); sau khi chết có thể chọn **"Tiếp tục thế giới cũ (nhân vật mới)"** để quay lại căn cứ và tìm xác zombie nhân vật cũ.
- **Sprite 8 hướng & Hiệu năng (GĐ21)**: sprite sheet 8 hướng cho zombie (shambler/runner/crawler), xe 2 bánh và vũ khí cầm tay với zero-GC object pool.

### Đại tu Đồ họa, Mobile PWA, Chiến dịch, Hà Nội Đa Quận & Co-op (GĐ22–GĐ36)
- **Đồ họa & Không khí 1993 (GĐ22–GĐ27)**: preset đồ họa Thấp/TB/Cao, lightmap MULTIPLY ban đêm + bóng nắng theo giờ + vignette chảy máu/hoảng sợ (an toàn HiDPI trên điện thoại), mặt nước gợn sóng, nhân vật/ô tô/cây Hà Nội (xà cừ, phượng vĩ, bằng lăng, bàng)/xác zombie pixel art isometric, vết máu & hạt VFX, icon vật phẩm + thanh Moodles kiểu Zomboid, cầu bắc qua sông Tô Lịch, vạch sang đường, đèn giao thông, quán trà đá vỉa hè, cổng đình/chùa và biển tên địa danh.
- **Mobile PWA, Cận chiến sâu & Sự kiện Meta (GĐ28–GĐ31)**: cài app màn hình chính (PWA `manifest.webmanifest` + `sw.js`), tự xoay hướng đánh gần trên cảm ứng, đẩy ngã + giẫm đầu + đòn đánh lén từ phía sau, zombie đập kính trèo vào nhà, sự kiện âm thanh văng vẳng Hà Nội 1993 và 6 huy hiệu cột mốc sinh tồn.
- **NPC sống sót, Chiến dịch Thoát khỏi Hà Nội & Paper-Doll (GĐ32–GĐ34)**: 8 NPC Hà Nội 1993 (trao đổi nhu yếu phẩm, chiêu mộ đồng hành đi theo/canh căn cứ, nhóm cướp sau Ngày 7), nhiệm vụ 4 giai đoạn sửa đài phát thanh & phòng thủ bãi đáp trực thăng sơ tán + 4 chế độ thử thách, hiển thị trang phục/balo Paper-Doll trực tiếp trên nhân vật, 5 nghề zombie Hà Nội với loot đặc trưng và âm thanh Web Audio định hướng trái/phải (`StereoPannerNode`).
- **Hà Nội Đa Quận tỉ lệ 1:1 (GĐ35)**: mở rộng dữ liệu OpenStreetMap thật sang **Phố Cổ – Hồ Gươm** (11.079 nhà, 1.672 đường, 2.463 POI) và **Ga Hà Nội – Lê Duẩn** (4.019 nhà, 1.751 đường, 1.219 POI) nối với **Hoàng Cầu – Đống Đa** qua các cổng chuyển vùng trên trục đường biên giới thật (`Phố Tây Sơn`, `Đường La Thành`, `Phố Tràng Thi`, `Phố Khâm Thiên`...), giữ nguyên nhân vật/túi đồ/kỹ năng và sương mù khám phá từng quận.
- **Co-op 2–4 người chơi (GĐ36)**: tạo/vào phòng mã 4 ký tự ngay từ Menu (`Co-op 2–4`), đồng bộ vị trí, máu, hướng nhìn, băng bó sơ cứu đồng đội ở cự ly gần và chat nhanh chiến thuật; tự động chạy qua Cloudflare Durable Objects (`worker/wrangler.coop.jsonc`) hoặc fallback đa tab (`BroadcastChannel`) khi chơi thử cục bộ mà không ảnh hưởng chế độ chơi đơn.

### Đại Bản Cập Nhật: Mùa Bão Bắc Bộ & Thành Trì Hà Nội 1993 (GĐ37–GĐ40)
- **Thành Trì Sống & Phòng Thủ Căn Cứ (GĐ37)**: cắm cờ tuyên bố bất kỳ tòa nhà thật nào thành Thành trì (ngăn zombie hồi sinh trong bán kính 28 m), phân công việc cho NPC chiêu mộ (Đi theo bảo vệ, Canh gác căn cứ, Chăm vườn & nước, Trực Y tế, Gia cố cửa ván) và đặt bẫy vòng ngoài (**Chông tre vót nhọn**, **Hàng rào kẽm gai**, **Chuông lon sữa Ông Thọ**).
- **Siêu Bão Bắc Bộ & Ngập Úng Phố Hà Nội (GĐ38)**: chu kỳ bão đổ bộ kèm tia chớp sáng đêm và ngập úng theo vùng trũng ven hồ/đường lớn; lội nước sâu làm chậm bước đi, xe máy Cub 81 / Minsk bị sặc bô chết máy ở đoạn ngập ≥ 35 cm (trong khi xe đạp Phượng Hoàng và **Xuồng cao su** vượt ngập an toàn).
- **Hầm Trú Ẩn Thời Chiến 1972, Cống Ngầm & Huyết Thanh Knox (GĐ39)**: nắp hầm bê tông B52 dưới sân khu tập thể/trường học để trú bão & hồi thể lực, cặp nắp cống ngầm nối xuyên hai đầu quận để thoát vòng vây, và **Kho Hóa Nghiệm Dịch Tễ** chứa **Huyết thanh Knox** (chữa dứt điểm nếu tiêm trong 6 giờ vàng hoặc kéo dài mạng sống thêm 36 giờ).
- **Đêm Công Thành 7 Ngày & 3 Biến Thể Zombie Đặc Biệt (GĐ40)**: mỗi 7 ngày từ 21:00 đến 05:00 sáng hôm sau (Ngày 7, 14, 21...), còi báo động hú gọi các đợt công thành thẳng vào Thành trì cùng 3 zombie đặc biệt: **Cơ động Giáp Chống Bạo Động** (chắn 75% sát thương trực diện, yếu khi đánh lén sau lưng), **Zombie Gào Thét** (rú vang kéo bầy 80 m) và **Xác Phòng Dịch Bạch Mai** (nổ đám khí hóa chất độc gây ho & cay mắt).

### Đại Tu Đồ Họa 2.5D Chuẩn Project Zomboid — 60 FPS Web & Mobile (GĐ41–GĐ44)
- **Kiến trúc, Đường sá & Ambient Occlusion (GĐ41)**: bóng tiếp xúc chân tường (AO), chân tường ẩm rêu, diềm mái đổ bóng, vân mái ngói/mái tôn sóng, bó vỉa bê tông hai bên đường lớn và sàn gạch bông ca-rô / đá mài terrazzo Hà Nội 1993 khi bước vào trong nhà.
- **Tầm nhìn FOV Đổ Bóng Tường & Đèn Pin Cắt Bóng (GĐ42)**: lớp bóng khuất tầm nhìn (zero-framebuffer, 60 FPS an toàn trên điện thoại HiDPI) phủ xám lạnh ngoài tầm nhìn và sau lưng tường nhà, tia đèn pin/đuốc bị tường gạch chặn bóng thật, cùng mặt đường nhựa ánh ướt khi mưa bão.
- **Bộ Sprite Atlas Isometric 2:1 (GĐ43)**: thay thế toàn bộ nội thất hộp màu (`furniture-iso.png`: giường chiếu cói/chăn con công, tủ lạnh Liên Xô, bếp gas, bàn trà, TV CRT có ăng-ten, tủ chạn, kệ sách...) và đồ phố/căn cứ (`props-iso.png`: quán trà đá bạt sọc, ghế đá, cột đèn đường, bảng tin tổ dân phố, thùng gỗ nan chéo Zomboid, thùng mưa, máy phát điện) bằng sprite atlas zero-GC pool.
- **Texture Vẽ Tay Thật & Bộ Cache Chunk 60 FPS (GĐ44)**: 8 texture vẽ tay liền mạch (`public/assets/textures/tex-*.png`) kết hợp **Chunked Terrain Cache 512×512** (`TerrainChunkManager`) và **Per-Building Painted Texture Cache** (`BuildingTextureCache`). **Lưu ý: toàn bộ 8 texture vẽ tay đã bị gỡ ngày 2026-12-07, về màu phẳng** (xem mục Đồ họa & màu phẳng) — cache chunk và cache nhà vẫn dùng.

### Sinh tồn sâu, xe & súng, thú hoang, quận mới (GĐ45–GĐ83)
- **Sinh tồn sâu (GĐ45–47, 51–56, 58–63, 65–68)**: băng VHS học kỹ năng, xem dở được lưu tiến độ (GĐ45); tập thể dục hít đất/gập bụng/burpee/squat, căng cơ, lưu tiến độ hiệp dở (GĐ47); cân nặng khởi đầu 80 kg, kẹp 35–140, calo vào/ra (GĐ51); ủ phân compost từ đồ thối + lá khô để bón luống (GĐ52); moodle tâm lý Chán & Buồn (GĐ54), Căng thẳng & Khó chịu (GĐ55); hút thuốc giảm stress cho trait Smoker, có cai nghiện (GĐ56); chất lượng giấc ngủ theo chỗ ngủ — giường tốt / giường / sàn / đất (GĐ58); trait cân nặng đặt cân khởi đầu (Thiếu cân 55 / Thừa cân 105 / Béo phì 110 kg) (GĐ59); máu dính người khi giết gần, rửa ở nguồn nước (GĐ60); ngộ độc thực phẩm thang 0–100 kiểu B42 (GĐ61); báo, tạp chí kỹ năng, đồng hồ báo thức (GĐ62); thuốc tâm lý — beta-blocker giảm hoảng, thuốc ngủ ngủ sâu ×1,5 (GĐ63); rượu bia thang say 0–100 (GĐ65); quần áo giữ ấm + chống nước theo từng món (GĐ66); vác nặng lên XP Sức mạnh (GĐ67); bỏng khi đứng trong lửa (GĐ68).
- **Xe & súng (GĐ57, 69, 71–73, 82–83)**: từng bộ phận xe riêng — ắc quy / gai lốp / phanh (GĐ57); hiện % độ bền súng trong túi (GĐ69); công thức học qua tạp chí + bình chữa cháy (GĐ71); cửa sổ xe có HP, đập được, zombie đập kính, cabin che mưa/lạnh (GĐ72); tháo kính xe khác lắp sang (GĐ73); sửa súng về vanilla B42 — gộp 2 súng cùng họ, bộ vệ sinh súng (mod) đã gỡ (GĐ82); xe rỉ theo Erosion — mở rộng có chủ ý, vanilla không có rỉ theo thời gian: xe đậu lâu rỉ thân theo stage, sàn thân 10%, ngày có lái không rỉ, sửa thân trừ rỉ, HUD hiện mức rỉ (GĐ83).
- **Thú hoang (GĐ74–GĐ81)**: thỏ hoang chạy trốn, săn, lóc thịt + da (GĐ74); hươu đực có gạc, lóc thịt nai + da hươu (GĐ75); vệt máu thú bị thương rơi trên đất (GĐ76); lóc thú cho gân + xương — dao xương, bột xương bón cây (GĐ77); hươu con bám theo hươu mẹ (GĐ78); đàn hươu 1 nhóm gia đình/quận (1 đực + 2–3 cái + 1–2 con non), báo động đàn (GĐ79); thú gặm cỏ khi bình tĩnh (GĐ80); thú ngủ đêm 22:00–05:00, nằm 1–3h, kém cảnh giác, tiếng ồn đánh thức (GĐ81 — khung giờ cố định, lệch vanilla B42, còn nợ quyết định rework).
- **Quận mới & chuyển vùng (GĐ45a, 64)**: quận thứ 4 **Bạch Mai** (Bệnh viện Bạch Mai), dữ liệu OSM thật, loot y tế, cổng phía nam (GĐ45a); chuyển quận mang đúng "lát nhân vật" qua cổng quận (GĐ64).
- **Khác (GĐ48–50, 70)**: điểm bước ra khỏi xe phải ở ngoài nhà, không chỉ "không bị chặn" (GĐ48); sửa UI theo kiểm mắt — nút Close bản đồ giấy, layout màn ngang hẹp (GĐ49); trượt tường — kẹt góc thì trượt dọc tiếp tuyến tường thay vì đứng chết (GĐ50); câu cá đầy đủ — mồi, mòn cần, loài cá theo kỹ năng/giờ/mùa (GĐ70).

## Đồ họa & quyết định màu phẳng

- Ngày 2026-12-07, toàn bộ 8 texture vẽ tay của GĐ44 bị gỡ, game về **màu phẳng** (1 màu cho mỗi bề mặt). Lý do: texture cỏ lặp ô nhìn cũ, và người chơi chốt màu phẳng.
- **Ngoại lệ duy nhất: nước 2D.** Nước giữ màu mới `#367494` + gợn sóng (`rgba(190,224,238,0.16)`, bước 16px/36px) — quyết định của người chơi ngày 2026-12-07, ghi đè quy tắc màu phẳng **chỉ riêng nước** (pin bởi `scripts/check_gd44_painted_world.mjs`). Cảnh 2D vẫn tối do bảng màu phẳng tự nó tối + lớp phủ sáng — đang gác lại, chưa làm sáng bảng màu.
- Nhà 3D: hộp extrude theo polygon thật, palette trắng kiểu F4map + AO vertex color; cửa sổ, cửa ra vào, cây và mái đa dạng xem mục Bản 3D.

## Điều khiển (chuẩn Project Zomboid B42)

| Nhóm | Phím |
|---|---|
| Di chuyển | WASD / mũi tên; Shift giữ = chạy; Alt = chạy nước rút; C = lén (toggle); Ctrl giữ = đi chậm |
| Chiến đấu | Chuột trái / J = đánh — **cận chiến PC ngắm theo chuột**; Space = xô; chuột phải / Ctrl = ngắm; R = nạp đạn (ưu tiên: gỡ băng > sửa xe > nạp đạn); Q = hét |
| Tương tác | E = tương tác/mở cửa/cửa sổ/cầu thang/lên xe; F = phá đồ/đập-dọn kính/đổ-hút xăng; T = cốp xe; M = câu dây xe; Z = chắn cửa/cửa sổ; N = gỡ ván; O = hàn thép; G = cuốc đất; V = đào giun |
| Bảng | I / Tab = túi đồ; H = sức khỏe; L = kỹ năng; B = chế tạo; P = bản đồ giấy; 1/2 = ăn/uống nhanh |
| Hệ thống | Esc = tạm dừng/menu; lăn chuột = zoom; 0 = reset zoom; F9 = debug |

- **Đổi được 13 phím hay dùng nhất** (màn Đổi phím trong Cài đặt). Ngắm súng PC dùng chung helper ngắm chuột với cận chiến (từng lệch tới 135° ở xa gốc map, đã sửa).
- **Nhãn nổi (floating prompt):** gợi ý tương tác hiện ngay cạnh vật trong thế giới (tối đa 3 nhãn cảm ứng / 1 nhãn PC), thay nút "Tương tác" cố định. Nhấn nhãn là làm luôn. Tập thể dục và ngủ sàn không có nhãn (không có vật trong thế giới) mà hiện bằng 2 pill ngữ cảnh **Tập** / **Ngủ** trên cảm ứng (Tập khi qua gate tập; Ngủ khi mệt ≤50 và không có giường trong 2m).
- **Menu chuột phải (PC):** liệt kê đủ tương tác gần nhất theo trạng thái (mở/đóng/chắn cửa, lục, phá...), khử trùng lặp.

### Cảm ứng (điện thoại/máy tính bảng)
Joystick ảo nổi + nút CHẠY toggle + cụm ĐÁNH/TƯƠNG TÁC/XÔ, hàng nhanh Ăn/Uống/Vũ khí/Lén, hàng panel Túi/Sức khỏe/Kỹ năng/Chế tạo/Tạm dừng, pills ngữ cảnh (chắn cửa, gỡ ván, đào luống, cốp, sửa, câu dây, hút xăng...), lái xe bằng joystick, kéo 1 ngón rê camera, pinch zoom 0,4–2,5. Nút chạm ≥44px, tôn trọng safe area (notch, thanh home). Màn dọc hiện prompt xoay máy. Nhãn nổi tối đa 3 nhãn, tap nhãn là làm luôn.

## Save & tương thích

- Chết là mất save (permadeath). Sau khi chết có thể chọn **"Tiếp tục thế giới cũ (nhân vật mới)"** để quay lại căn cứ và tìm xác zombie nhân vật cũ (Legacy World).
- **Version hiện tại: 2D v3, legacy v3, 3D v5.** Lịch sử: 2D/legacy 1→2→3, 3D 3→4→5 (2026-12-07). Mỗi lần bản đồ regen làm đổi thứ tự nhà là bump version — save cũ bị xóa với thông báo "Lưu cũ không tương thích với bản này nên đã xóa — chơi mới nhé.", không migrate (quyết định của người chơi).
- **Fingerprint bản đồ (`src/mapFingerprint.ts`):** từ tháng 12/2026, mỗi save mang `mapFp` — hash FNV-1a 64-bit của hình học bản đồ 4 quận theo đúng thứ tự mảng (thứ tự này định nghĩa chỉ số nhà). Lần regen sau đổi fingerprint thì save cũ tự bị từ chối lúc load, **không cần bump version nữa**. Save viết trước khi có fingerprint được chấp nhận một lần (grandfather: 2D/legacy chỉ khi `savedAt` sau thời điểm regen Overpass; save 3D cũ chưa có `savedAt` được chấp nhận thuần túy một lần) và được đóng dấu fingerprint ở lần save sau. Sinh fingerprint: `node scripts/gen-map-fingerprint.mjs` — chạy sau mỗi lần regen (cùng bước với regen blocks); check `scripts/check_save_version.mjs` tính lại từ `public/maps/*.json` và fail ầm ĩ nếu file sinh ra bị cũ.
- Lý do cần cả hai lớp: ~98% chỉ số nhà lưu trong save (`bIdx`) trỏ sang nhà khác sau mỗi lần regen — nội thất, loot tủ, cửa, ván chắn, nhà trú ẩn, báo động, cửa sổ đều key theo `bIdx`. State theo tọa độ tuyệt đối (người, zombie, xe, đồ xây, hố, lửa trại...) thì an toàn qua regen.
- Autosave: 2D mỗi giờ trong game + khi về menu; 3D mỗi 20 giây + sau hành động. Save 2D không lưu quận đang đứng (luôn bắt đầu Hoàng Cầu); save 3D có `zoneSlug`.

## Cấu trúc code

```
src/
  main.ts            entry 2D, cấu hình Phaser
  scenes/
    MenuScene.ts     menu, cài đặt, màn điều khiển, đổi phím
    CreationScene.ts tạo nhân vật (nghề, đặc điểm, ngoại hình)
    MapScene.ts      scene chính (map, HUD, tương tác) — file lớn
  renderer3d/
    main3d.ts        entry 3D, game loop, UI DOM, save/load 3D
    cityMesh.ts      nhà/cây/đường/nước 3D, cửa sổ + mái (beautify)
    interior3d.ts    nội thất 3D, cửa bản lề, cutaway
    world3d.ts       zombie/NPC/thú/hầm 3D
    vehicles3d.ts    xe 3D (VinFast VF, Honda SH, xe đạp Phượng Hoàng)
    weather3d.ts     mưa/lửa/máy phát/cổng 3D
    survival3d.ts    sinh tồn 3D (6 kỹ năng)
    seasonal3d.ts    lịch game (ngày 1 = 1/1/2026) + mùa Hà Nội + Tết (pure, có check riêng)
    mobileAndCoop3d.ts  joystick + co-op 3D
    sfx3d.ts         âm thanh tổng hợp 3D
    loot3d.ts        loot tủ 3D theo loại tủ (pure, có check riêng)
  zombies.ts         AI zombie, bầy, mật độ, respawn
  survival.ts        Máu/Đói/Khát/Mệt, thời gian
  inventory.ts       túi đồ, container loot
  crafting.ts        công thức chế tạo + xây dựng (42 công thức)
  food.ts            nấu ăn, nông trại, câu cá
  medical.ts         thương tích, sơ cứu, nhiễm trùng
  skills.ts          kỹ năng, nghề (11), đặc điểm (25)
  weather.ts         thời tiết, thân nhiệt
  vehicles.ts        xe cộ
  firearms.ts        súng, đạn, kẹt súng
  helicopter.ts      sự kiện trực thăng
  alarms.ts          báo động nhà
  lootRespawn.ts     loot tự hồi
  corpses.ts         xác zombie, lục xác
  books.ts           sách kỹ năng (55 quyển)
  electrical.ts      điện (câu dây, radio, máy phát)
  metalworking.ts    kim khí (hàn thép, hàn xe)
  fire.ts            lửa trại, molotov, đốt xác
  tailoring.ts       may vá
  trapping.ts        bẫy thú
  blocks.ts          14 block + dân số, chia zombie/loot
  blocks-data.ts     dữ liệu block đã regen (dân 114.735)
  worldcover.ts      phủ kín mặt đất
  surfacedetail.ts   chi tiết bề mặt
  windows.ts         cửa sổ (mở, đập/dọn kính, trèo, đóng ván)
  floors.ts          đa tầng, cầu thang, dây vải thoát hiểm
  vision.ts          tầm nhìn khuất & ánh sáng động ban đêm
  twowheel.ts        xe 2 bánh Hà Nội 1993 (xe đạp, Cub 81, Minsk)
  landmarks.ts       địa danh & loot đặc trưng Hà Nội 1993
  worldmap.ts        bản đồ giấy Hoàng Cầu & ghi chú bút chì
  safehouse.ts       nhà trú ẩn đóng ván & bản đồ ghi chú
  legacy.ts          thế giới chia sẻ khi chơi lại nhân vật mới
  sprites8.ts        sprite 8 hướng & zero-GC sprite pool
  touch.ts           điều khiển cảm ứng
  safearea.ts        safe area điện thoại
  controls.ts        bảng phím (single source of truth, đổi 13 phím)
  uilayout.ts        layout HUD/panel
  audio.ts           âm thanh tổng hợp
  save.ts            save/load localStorage (2D v3)
  interior.ts        sinh nội thất theo hướng nhà, vách cắt polygon
  mapFingerprint.ts  fingerprint bản đồ (DO NOT EDIT — sinh ra)
  erosion.ts         Erosion — hoang hóa theo ngày đã sống
  exercise.ts        tập thể dục
  weight.ts          cân nặng theo calo
  compost.ts         ủ phân
  smoking.ts         hút thuốc, cai thuốc
  carparts.ts        ắc-quy / gai lốp / phanh từng xe
  carrust.ts         xe rỉ theo Erosion
  meds.ts            thuốc tâm lý
  sleep.ts           chất lượng giấc ngủ
  blood.ts           máu dính người
  foodpoison.ts      ngộ độc thực phẩm kiểu B42
  press.ts           báo / tạp chí / đồng hồ báo thức
  zonetransfer.ts    chuyển quận
  alcohol.ts         rượu bia
  clothing.ts        quần áo giữ ấm / chống nước
  heavyload.ts       vác nặng lên XP Sức mạnh
  burns.ts           bỏng
  gunrepair.ts       sửa súng về vanilla B42
  fishing.ts         câu cá
  carwindows.ts      kính xe
  windowrepair.ts    lắp kính xe mới
  animals.ts         thỏ / hươu / đàn hươu / gặm cỏ / ngủ đêm
  bloodtrail.ts      vệt máu thú
  tutorial.ts        nhiệm vụ mở đầu 5 bước + đổi phím
  floatprompt.ts     nhãn tương tác nổi + hành động cửa trong menu
  zones.ts           4 quận, cổng chuyển vùng
  netClient.ts       co-op WebSocket client
  mapData.ts         kiểu dữ liệu map (nhà, đường, nước, POI, landuse, đường sắt)
scripts/
  check_all.mjs      chạy toàn bộ check (mỗi hệ thống có 1 check_*.mjs)
  check_map_anchors.mjs   neo bản đồ (Hồ Linh Quang, sông Hồng, bến phà)
  check_save_version.mjs  version save + fingerprint bản đồ
  check_prompt3d.mjs      prompt 3D không dính sau khi chết
  check_loot3d.mjs        loot tủ 3D theo loại tủ
  check_lootrespawn3d.mjs loot 3D hồi sau 7 ngày + sửa dupe lục lại
  check_seasonal3d.mjs    loot theo mùa + Tết Hà Nội (lịch 1/1/2026, ngày 48 = 17/2)
  check_3d_city.mjs       cửa sổ / cây / mái nhà 3D
  check_interior_orientation.mjs  nội thất xoay + vách cắt polygon
  osm-xml-to-map.py  OSM XML -> map JSON (gộp MS AI footprints)
  fetch-overpass-maps.py  fetch OSM qua Overpass (đủ member relation)
  gen-map-fingerprint.mjs sinh src/mapFingerprint.ts sau mỗi regen
  cut-blocks.py      cắt 14 block theo đường phố thật
  block-containers.mjs   đếm container theo block
```

## Check

Mỗi hệ thống có một check script riêng (`scripts/check_*.mjs`, hơn 120 file), nối vào `scripts/check_all.mjs`. Quy tắc: tính năng mới phải có check bao phủ logic mới + fail-on-old (check mới phải FAIL trên code cũ), không phá tính năng cũ. `check_all` chạy ~5–8 phút (map mới nhiều nhà). Lúc code chỉ chạy đúng file check liên quan + `npm run build` để lặp nhanh (`node scripts/check_debug_mode.mjs` chạy ~0,2 giây); full `check_all` chỉ chạy 1 lần cuối trước khi commit/push để xác nhận gộp.

## Game cũ

Mùa Nước Đen đã được lưu trữ ở nhánh + tag `archive/mua-nuoc-den` (commit `db4d28b`). Master hiện tại chỉ còn game mới này.
