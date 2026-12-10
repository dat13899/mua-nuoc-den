# Game Sinh Tồn Zombie — Bản đồ thật Hà Nội 1:1

Game sinh tồn zombie kiểu **Project Zomboid**, chơi trên **bản đồ thật Hà Nội tỉ lệ 1:1** quanh 4 quận (Hoàng Cầu, Phố Cổ, Ga Hà Nội, Bạch Mai). Khám phá phố thật, loot nhà thật, chế tạo, xây căn cứ, sống sót qua từng ngày — hoặc chết và mất tất cả (permadeath).

Chơi ngay: **https://game.btdat.io.vn/** — **bản 3D WebGL** (bản 2D cũ đã xóa hẳn tháng 12/2026).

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

- **3D: Three.js ^0.187.0**, WebGL, entry mặc định `/` (`index.html`, script `src/renderer3d/main3d.ts`); `3d.html` trùng `index.html`. Code 3D ở `src/renderer3d/` + vài helper thuần chia sẻ (`mapData`, `iso`, `interior`, `zones`, co-op `netClient`).
- Âm thanh tổng hợp bằng Web Audio (không file nhạc ngoài).
- Save/load bằng localStorage; chết là mất save (permadeath), xem mục Save & tương thích.

## Bản 3D

Bản 3D là game duy nhất từ tháng 12/2026 (bản 2D cũ đã xóa hẳn). Nó dùng dữ liệu map (`public/maps/*.json`) và vài helper thuần (`mapData`, `iso`, `interior`, `zones`, co-op `netClient`); còn lại viết lại riêng: catalog, nghề/trait, sinh tồn, AI zombie, loot, chế tạo, xe, thời tiết, âm thanh, UI, điều khiển.

- **204 món** (48 món cũ + 11 món hái lượm/bẫy + 3 món xẻ thịt thú + 1 thùng mưa + 1 đồng hồ báo thức + 4 món mùa/Tết: bánh chưng, mứt Tết, áo mưa, bao lì xì + 8 món da/gân/xương/vải (gồm dây thừng ga) + 7 món quần áo mặc được + 4 món Hà Nội: bánh phở khô, bún rối khô, bánh mì, hạt rau thơm + 85 sách kỹ năng: 17 kỹ năng × 5 cấp + 1 nước bẩn + 9 món phơi khô/muối: muối, giá phơi, thịt/cá đã muối, thịt/cá khô, rau củ khô, quả dại khô, nấm khô + 6 phụ tùng xe: lốp xe, ắc-quy xe, bugi, má phanh, bóng đèn pha, bình xăng + 4 món gà: trứng gà, trứng luộc, gà sống, chuồng gà + 4 món thảo dược: thuốc giảm đau thảo dược, băng thảo dược, trà hạ sốt, thuốc độc thảo dược + 2 món bẫy phòng thủ: hố gai, hàng rào điện + 1 bông cồn + 3 thuốc tâm thần: thuốc chẹn beta, thuốc ngủ, thuốc chống trầm cảm + 2 báo/tạp chí: Báo Hà Nội, Tạp chí), **10 nghề**, **15 trait**, **38 công thức** (băng gạc, molotov, tường gỗ, máy phát, mài sắc + giáo, đuốc, búa, xà-beng, tua-vít, cưa, cờ-lê, bảng đinh, băng keo y tế, băng vải khâu + lửa trại + 2 bẫy + thùng mưa + 8 công thức da/gân/xương/vải (gồm dây thừng ga) + giáp da thú + giá phơi + ướp muối thịt/cá + 4 công thức thảo dược + hố gai + hàng rào điện), **17 kỹ năng** (Cận chiến, Bắn súng, Chế tạo, Mộc, Nấu ăn, Nông nghiệp, Câu cá, Sơ cứu, Y tế, Sinh tồn, Cơ khí, Lén lút, Chạy nhanh, Bước nhẹ, Sức mạnh, Thể lực, Nạp đạn), XP `80 + 60×cấp`, cap 10.
- **Quần áo & giáp chống cắn 3D (loop12-A3):** mặc trong túi [I] theo 4 slot Đầu/Thân/Tay/Chân — 🪖 Mũ bảo hiểm (đỡ 15% mọi vùng), 🧶 Mũ len (ấm +2°C), 🧥 Áo khoác đông (đỡ 25% thân/tay, ấm +4°C), 🧥 Áo khoác da (đỡ 35%), 🛡️ Giáp da thú (đỡ 55% thân/tay — chỉ chế được [C]: 2 Da hươu + 2 Gân thú + 1 Chỉ, Cần Chế tạo 3), 🧤 Găng tay (đỡ 20% tay khi không mặc áo), 🥾 Ủng quân đội (đỡ 30% chân). Đỡ được thì không mất máu/vết thương/Knox, chỉ trừ độ bền (cắn 20 / rách 12 / trầy 6); vá +35 độ bền tốn 1 Vải + 1 Chỉ; đồ mặc hiện lên model, giữ ấm cộng dồn °C, chống ướt lấy max (gộp với áo mưa 70%). Áo da thô trong túi (giảm cắn 30%) giữ nguyên, không đổi. Check: `scripts/check_clothing3d.mjs`.
- Ngày 3D dài 6 phút thật; sáng 06:00, hoàng hôn 17:00, đêm 20:00. Điện/nước cắt cố định sau ngày 14.
- Zombie trong thế giới tối đa **900** (thường; khó 1.080, tận thế 1.260), tối đa **250** con sống cùng lúc gần người chơi (slot mesh 256); 3 loại walker/runner/brute; AI đuổi 28 m ban ngày / 16 m ban đêm, nón nhìn 120° + nhìn sau lưng 4 m. Loot theo loại tủ: tủ lạnh/tủ bếp luôn có đồ ăn hoặc nước, tủ quần áo luôn có vải, kệ/bàn luôn có vải/ván/sách; súng hiếm (lục ~10%/tủ, shotgun ~5%/tủ). **Loot hồi sau 7 ngày** như 2D (GĐ13): lục = lấy ≥1 món, tủ trống trong 7 ngày (hiện countdown), mở lại sau 7 ngày thì roll mới ở mức 60% — tủ lạnh/bếp vẫn luôn có đồ ăn/nước, đồ thừa cũ bị thay thế, tủ chưa lục đồ hồi thì không hồi lần nữa. **Loot hồi roll theo mùa hiện tại** (không phải mùa lúc lục lần đầu — lục tủ tháng 1, quay lại tháng 6 thì tủ hồi theo trọng số mùa mưa). **Loot theo mùa + Tết** (xem mục Lịch, mùa & Tết Hà Nội 3D). Check: `scripts/check_lootrespawn3d.mjs`, `scripts/check_seasonal3d.mjs`. **Bug modal loot 3D đã fix (loop8-lootmodal):** trước đây modal loot không bao giờ hiện đồ và "Lấy tất cả" không lấy được gì (từ lúc ra mắt 3D) — do `openLootModal` gán target rồi mới gọi `closeAllModals()` xóa target; đã sửa thứ tự (đóng modal trước, gán target sau). Check: `scripts/check_lootmodal3d.mjs`.
- Huyết thanh Knox: bộ đếm 0–3 từ 3 hầm; đủ 3 là thắng game (khác 2D: item tiêm trong 6 giờ vàng).

### Y tế sâu 3D (vết thương + nhiễm Knox)

- Zombie đánh trúng có thể gây vết thương **trầy xước / rách sâu / bị cắn** ở ngực, tay hoặc chân; tỉ lệ nhiễm Knox **7% / 25% / 100%** (vanilla B41).
- Nhiễm Knox tiến triển theo giờ game: **ủ bệnh (<12h, không triệu chứng) → buồn nôn (12–24h) → sốt cao (24–36h) → hấp hối (≥36h)**, chết sau **48–72 giờ**; rút máu 0 / 0,5 / 1,5 / 3 HP/giờ theo giai đoạn. Xem từng vết thương + giai đoạn nhiễm trong panel sức khỏe **[H]**; moodle HUD báo buồn nôn / sốt / hấp hối. Panel **[H]** kiểu Zomboid: sơ đồ cơ thể 6 bộ phận tô màu theo mức thương (xanh/vàng/cam/đỏ/xám) + 7 thanh trạng thái (Máu/Đói/Khát/Mệt/Thể lực/Thân nhiệt/Ướt) + dòng Knox khi nhiễm.
- **Huyết thanh Knox-26 chữa được nhiễm Knox** — đây là điểm khác vanilla/2D, có chủ ý: 3D dùng huyết thanh làm điều kiện thắng (đủ 3/3), nên tiêm 1 liều để chữa nhiễm **tốn 1 liều đếm (thắng chậm lại 1 liều)**. Nút tiêm nằm trong panel [H] khi đang nhiễm và còn huyết thanh.
- **Kháng sinh** (liệu trình 12 giờ game): chữa dần nhiễm trùng vết thương thường và làm Knox tiến triển **chậm một nửa** — nhưng **không chữa khỏi Knox, không chữa ngộ độc** (B42, như 2D). **Kháng sinh chữa được viêm phổi** (xem Cảm lạnh bên dưới).
- **Cảm lạnh vì ướt + lạnh:** đi mưa/lội nước mà trời lạnh (nhiệt độ cảm giác thấp, mặc không đủ ấm) thì tích phơi nhiễm — đủ 100 thì mắc cảm lạnh: ho 55%/giờ (tiếng ho ồn 12m, kéo zombie tới), sốt rút 0,5 máu/giờ, hồi thể lực ×0,7. Giữ ấm (gần lửa trại/máy phát), khô ráo và ngủ đủ thì khỏi hẳn. Cảm ≥24 giờ mà vẫn lạnh/ướt thì nặng thành **viêm phổi**: ho 85%/giờ (ồn 18m), rút 1,5 máu/giờ, hồi thể lực ×0,4 — uống **kháng sinh** để lùi về cảm lạnh rồi khỏi hẳn. **Thuốc giảm đau** nén ho 4 giờ (đỡ ồn, không chữa bệnh). Trạng thái hiện trên HUD (🥶 Đang rét / 🤧 Cảm lạnh / 🫁 Viêm phổi!). Check: `scripts/check_cold3d.mjs`.
- **Băng gạc sạch** cầm máu (trầy 1 / rách 3 / cắn 5 HP/giờ khi hở). Băng bẩn dần (bẩn hẳn sau ~24h): lành chậm một nửa, nhiễm trùng nhanh hơn (vết hở +4/giờ, băng sạch +0,5/giờ, băng bẩn +2/giờ; ≥50 là nhiễm trùng, không lành, rút 1 HP/giờ) — thay băng bẩn bằng băng sạch trong panel [H].
- Vết thương lành theo giờ game (trầy 12h / rách 24h / cắn 36h khi đã băng), nhanh hơn khi kỹ năng **Y tế** cao (+8%/cấp) và **ăn no** (×1,5); vết hở lành chậm (×0,35). Ngủ [Z] nhảy 4 tiếng cũng tính thời gian lành/nhiễm.
- Save cũ không có dữ liệu y tế vẫn load được (field mới optional, **không bump version v5**); save cũ đang chảy máu giữ lại 1 vết rách hở để không tự hết chảy máu.
- NPC 3 đồng minh (Anh Minh, Chị Lan, Hùng), đứng gần bấm E chiêu mộ; thú hoang sống: thỏ 5–9/quận (theo xói mòn) + 1 đàn hươu/quận (1 đực + 2–3 cái + 1–2 con non) — xem mục Thú hoang sống 3D; co-op cùng backend với 2D (phòng mặc định `HN2026`).
- Nhà 3D có cửa sổ + cửa ra vào nhìn thấy được từ đường + cây dọc đường + mái màu dịu (làm đẹp nhà 3D): cửa sổ Hoàng Cầu 28.813 / Phố Cổ 74.975 / Ga Hà Nội 41.256 / Bạch Mai 24.863, ~28% sáng đèn ấm về đêm; cây 403 / 599 / 392 / 452 mỗi quận; chỉ +1 draw call.
- Tutorial 5 bước. Save key `hanoi_2026_3d_zomboid_v1`, version v5.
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

### Cây vỉa hè, xe đỗ & thùng rác đường phố (đợt 15 streetprops)

- **Vấn đề:** trước đợt này cây chỉ mọc trong công viên/hồ và scatter ngẫu nhiên (scatter tránh đường nên vỉa hè không có cây), ghế/thùng chỉ ở hồ/công viên (thùng rác 4–10/quận), không có xe đỗ nào — đường phố nhìn trống trơn.
- **Cây vỉa hè:** dọc lề đường chính (w ≥ 5m), mỗi 14m xen kẽ 2 phía, lệch tim đường `halfW + 1,1m`; cách tường nhà ≥ 1,5m (không chắn cửa), cách ngã rẽ ≥ 6m, ngoài mọi làn đường ≥ 0,5m (kể cả đường cắt ngang), chừa 20m quanh tâm nhà (không chắn spawn). Tán dùng đúng 4 sắc xanh `CANOPY_COLORS` của cây hiện có (không phượng đỏ — phượng chỉ dành cho hàng cây ven hồ). **900 cây/quận (cap)** — Hoàng Cầu/Phố Cổ/Ga HN/Bạch Mai đều chạm cap, gộp vào cây cũ dedup ≥ 6m nên giữ lại 888–895 cây. (Cap 180 thử trước lấy đều theo stride làm cây cách nhau ~200m — đường vẫn trống nên phải tăng cap.)
- **Xe đỗ:** dọc lề đường rộng (w ≥ 6m), mỗi 20m, song song lề đường, tâm xe cách tim đường `halfW − 1,15m` (xe chiếm từ `halfW−2,1` tới `halfW−0,2` — giữa đường vẫn trống ≥ 3,5m mỗi phía), cách ngã rẽ ≥ 10m. Kích thước + bảng màu Y HỆT xe lái được (`buildCarMesh`: thân 1,9×4,1m, cabin kính, nóc, 4 bánh, đèn pha) — nhìn là xe Hà Nội thật, không phải hộp lạ. **450 xe/quận (cap)**, đều chạm cap. **Chỉ trang trí đợt này: không loot được cốp, không lái được** — đợt sau quyết có cho loot/lái không thì mới nối vào `Vehicle3DManager`.
- **Thùng rác đường phố:** dọc lề đường chính (w ≥ 3m), mỗi 40m, sát bó vỉa (`halfW + 0,9m`), cách ngã rẽ ≥ 5m — **+150 thùng/quận (cap)**, tổng thùng/quận lên 154–160 (cũ 4–10 ở hồ/công viên).
- **Kỹ thuật:** plan thuần trong `planStreetDetails` (`src/renderer3d/cityMesh.ts`), hằng số/kiểu/gộp cây trong module thuần mới `src/renderer3d/streetprops3d.ts`; vị trí deterministic theo hash của dữ liệu map (load lại y hệt, không sửa file map JSON gốc). **+0 draw call/quận** (cây gộp 2 `InstancedMesh` thân/tán có sẵn, xe + thùng gộp mesh batched `b2-streetprops` có sẵn — drawCallsEst giữ trần M3: HC 21, PC 22, GH 21, BM 26; tris tăng ~37–42k/quận, vẫn dưới trần: HC 313k/400k, PC 731k/1000k, GH 417k/550k, BM 304k/400k). Check: `scripts/check_streetprops3d.mjs` (39208 checks: số lượng/deterministic, cây không trong nhà/nước + cách tường ≥ 1,4m + ngoài làn đường, xe sát lề + song song đường, thùng trên đất, merge giữ cây, drawCallsEst không tăng). Autotest: `streetprops` (test thứ 93).

### Đồ nhỏ trong nhà, ván chắn cửa sổ & nội thất tầng trên riêng (đợt 16 interior)

- **Vấn đề:** trước đợt này nội thất chỉ có 11 loại đồ hộp chữ nhật (tủ lạnh/tủ bếp/tủ áo/kệ/quầy/bếp/bồn/bàn/giường/TV), toàn box, không có đồ nhỏ nào — vào nhà loot thấy nhà rỗng; cửa sổ đã chắn ván không có mesh (chỉ là ghi chú trong code); tầng trên là bản sao y hệt tầng trệt.
- **Đồ nhỏ trang trí:** sách (chồng 1–3 quyển, bìa 4 màu trầm), bát đĩa, đèn bàn (chao vàng ấm), chậu cây nhỏ, cốc — đặt deterministic theo seed trên mặt bàn/bàn làm việc/kệ/quầy/giường đã có (mỗi đồ kê 65% được đặt 1–2 món, tối đa 12 món/nhà; TB 1,9–2,8 món/nhà, 69–86% nhà có đồ nhỏ). **Chỉ trang trí đợt này: không loot được, không tương tác, không va chạm** (nằm trên đồ kê đã chặn sẵn) — đợt sau quyết có cho loot không thì mới nối vào loot/container.
- **Mesh ván chắn cửa sổ:** cửa sổ đã chắn ván (1–2 ván/nhà theo `windowBarricades` trong save) hiện có ván gỗ thật che cửa sổ tầng trệt mặt phố (ván 1 che cửa sổ đầu tiên, ván 2 che cửa sổ thứ 2; nhà chỉ có 1 cửa sổ thì ván 2 chéo trên cùng cửa sổ đó; nhà không có cửa sổ tầng trệt thì ván đóng lên tường mặt tiền) — vị trí cửa sổ thật từ `planCityDetails`, đóng/gỡ ván cập nhật mesh ngay.
- **Nội thất tầng trên riêng:** tầng trên sinh bố cục riêng theo seed tầng (`bIdx + 1 + tầng × 1.000.003`) — thưa đồ hơn (TB 5,5 món so với 7,9 món tầng trệt), ~18% tầng trống hẳn, vẫn đúng loại phòng; đồ + tường ngăn tránh vùng cầu thang 2,4×2,4m (không chặn chỗ đứng [E] lên/xuống). Tầng trệt giữ nguyên seed cũ nên loot key/save cũ không đổi.
- **Kỹ thuật:** plan thuần trong module mới `src/renderer3d/interiorprops3d.ts` (`planInteriorProps`, `planWindowPlanks`); đồ nhỏ + ván gộp chung bằng `buildColoredPartsMesh` (vertexColors, 1 mesh = 1 draw call cho nhà đang vào / nhà gần bị chắn). **+0 draw call mesh quận** (drawCallsEst giữ trần M3: HC 21, PC 22, GH 21, BM 26). Check: `scripts/check_interior3d.mjs` (220327 checks: hằng số, unit plan, wiring, brute-force 4 map — đồ nhỏ nằm trong footprint đồ kê, tầng trên khác trệt 100% + tránh cầu thang, ván che đúng cửa sổ thật, drawCallsEst không tăng). Autotest: `interior` (test thứ 96).

### Đèn giao thông, cột/dây điện, sao/trăng & NPC tuần tra (đợt 16 streetlife)

- **Vấn đề:** phố thiếu chiều sâu thị giác — ngã tư không có đèn giao thông, không có cột/dây điện dọc phố, trời đêm chỉ có fog đậm + đèn đường (không sao/trăng), NPC sống sót đứng yên 1 chỗ.
- **Đèn giao thông:** ở ngã tư lớn (≥ 2 đường rộng halfW ≥ 3 gặp nhau, hoặc 1 đường halfW ≥ 4,5), cột cao 5m đặt ở góc ngã tư ngoài cả 2 làn, 3 bóng đỏ/vàng/xanh đổi theo chu kỳ 45 phút game (xanh 20' → vàng 5' → đỏ 20', 1 phase chung toàn thành phố — không đồng bộ với xe vì xe đỗ không chạy). **19–24 đèn/quận** (HC 24, PC 23, GH 21, BM 19), 3 bóng/đèn gộp 1 `InstancedMesh` (`traffic-lamps`, đổi màu qua `setTrafficPhase`).
- **Cột + dây điện:** cột cao 7m dọc lề đường chính (w ≥ 5m), mỗi ~30m, cách ngã rẽ ≥ 5m, cách tường ≥ 1,2m; dây nối các cột cùng đoạn (nhịp ≤ 35m, võng 0,5m, 3 đoạn/nhịp) thành 1 `LineSegments` (`power-wires`). **Cột 707–900/quận, dây 325–439 nhịp/quận** (HC 900/439, PC 900/366, GH 707/325, BM 900/419). Vị trí deterministic theo hash dữ liệu map, không chắn đường/cửa nhà/spawn.
- **Sao/trăng ban đêm:** 400 sao (điểm sáng, vòm R1100, seed cố định) + mặt trăng (đĩa sáng + quầng, 90×90) trong nhóm `night-sky` bám camera; chỉ hiện khi trời tối theo `applySkyLighting` (ngày 0 / hoàng hôn 0,45 / đêm 0,95). Trăng thấp ~14° hướng đông-bắc — camera game nhìn xuống nên trăng cao không bao giờ lọt khung hình.
- **NPC tuần tra:** 3 NPC đồng hành chưa chiêu mộ đi lại quanh điểm hẹn (bán kính 4m, tốc độ đi bộ 1,2 m/s, tới đích chờ 2–6 giây rồi đi tiếp, đích deterministic theo `(index, step)`); bước vướng nhà/nước thì chọn đích khác — không vào nhà, không ra đường lớn. Đích đầu tiên chọn luôn lúc spawn nên người chơi tới nơi đã thấy NPC đang đi. Giữ nguyên logic đổi đồ/nhiệm vụ.
- **Kỹ thuật:** module thuần mới `src/renderer3d/streetlife3d.ts` (pha đèn, chấm ngã tư, góc cột, nối dây, sao/trăng, mục tiêu tuần tra); plan trong `planStreetDetails`, vẽ trong `buildCity3D`. **+2 draw call/quận** (1 `InstancedMesh` bóng đèn + 1 `LineSegments` dây; cột/đầu đèn gộp mesh batched `b2-streetprops` có sẵn; sao/trăng là 2 call toàn cảnh) — trần M3 nâng 21/22/21/26 → 23/24/23/28; tris HC 356k/400k, PC 813k/1000k, GH 466k/550k, BM 344k/400k. Autotest `streetlife` lái tuần tra NPC bằng test hook `tickWorldFrame` (tick thế giới sống với dt cho trước — dưới SwiftShader chậm, dt clamp 0,05s/frame làm lấy mẫu theo frame/giờ thật FAIL oan). Check: `scripts/check_streetlife3d.mjs` (21752 checks: hằng số, unit thuần, wiring, brute-force 4 quận). Autotest: `streetlife` (test thứ 97).

### Tín hiệu súng kẹt + dòng đạn riêng + tiến độ nạp đạn + độ bền súng (đợt 17 jamsignal)

- **Vấn đề:** phát súng gây kẹt vẫn bắn bình thường, `mag.jammed = true` được set lặng — chỉ tới lần bóp cò sau mới toast thường 2,4 giây; dòng vũ khí dồn tên + đạn + kẹt + nạp cuối chuỗi nên màn ngắn cắt mất (hậu tố `· 🤫 Lén lút` còn đẩy kẹt/nạp ra xa hơn); nạp đạn chỉ hiện chữ tĩnh `🔄 Nạp đạn…`; độ bền súng là stat ẩn (tooltip + HUD đều không hiện).
- **Tín hiệu kẹt ngay lúc xảy ra:** khi roll kẹt trúng thì toast `🔧 Súng bị kẹt! Bấm [R] để gỡ kẹt.` ở mức critical (pattern `/súng bị kẹt/i` mới trong `CRITICAL_TOAST_PATTERNS` — 7 giây + viền đỏ; cố ý không khớp chung "kẹt" vì `🔧 Đã gỡ kẹt súng!` là tin tốt, vẫn mức thường) + 2 tiếng "cạch-cạch" kim loại khô (`playJamClick`, square 1800→1100Hz, mỗi tiếng 0,05s, cách nhau 0,09s). Toast ở lần bóp cò sau giữ nguyên câu nên cũng thành critical.
- **Dòng đạn riêng:** `.tr-meta` thêm div thứ 2 `#hud-ammo` — `🔫 X/Y · N viên` + kẹt thì `🔧 KẸT` đỏ riêng (`.hud-jam`, không dùng chung màu vàng tên súng) + đang nạp thì `🔄 Nạp đạn… P%` xanh + độ bền < 30 thì `⚠️ Độ bền X%` vàng. Dòng vũ khí chỉ còn tên (+ `· 🤫 Lén lút` sau tên) nên lén lút không đẩy thông tin đạn/kẹt nữa; màn ngắn hiện 3 dòng (Đang cầm / Đạn / Túi+Huyết thanh), ẩn Zombie/FPS; cung gỗ giữ dạng cũ `(N trong túi)`; không vũ khí/cận chiến thì ẩn dòng đạn. `Nạp đạn… P%` tính từ `1 − leftSec/totalSec` (đã có sẵn trong `ReloadState`), kẹp 0–100.
- **Hủy nạp:** đổi súng/lên xe giữa chừng thì toast 1 lần `⏹️ Đã hủy nạp đạn.` (mở modal thì nạp đóng băng theo sim như cũ, không toast).
- **Độ bền súng:** tooltip súng hiện `Độ bền: X%` (cả nhánh đơn lẫn so sánh `Đang cầm — độ bền: X%`), chỉ khi súng có băng (`condition` từ `gunMags`); cận chiến không có condition nên vẫn không hiện.
- **Kỹ thuật:** UI thuần — không đổi logic combat/reload (sát thương/XP/tỉ lệ kẹt giữ nguyên). Check: `scripts/check_jamsignal3d.mjs` (toast critical runtime qua `classifyToast`, itemtip runtime qua `buildItemTipHtml`, wiring combat/main3d/sfx/index.html). Autotest: `jamsignal` (test thứ 99) — kẹt thật qua roll (súng săn condition 0, 3,6%/phát, xả tới 300 phát), nạp đạn % tăng dần, hủy nạp có toast, độ bền 25% hiện trên dòng đạn + tooltip, 100% thì ẩn.

### Nạp đạn / gỡ kẹt súng trên mobile (đợt 18 mobilereload)

- **Vấn đề:** `tryReloadOrUnjam()` chỉ gọi được từ phím [R] trên PC — trên cảm ứng súng kẹt là kẹt vĩnh viễn (trạng thái kẹt lưu trong save `gunMags`), súng hết đạn cũng không nạp được; tooltip súng hardcode "bấm [R]".
- **Menu chuột phải:** hàng súng đang cầm trong túi [I] có thêm mục "🔧 Gỡ kẹt" khi súng đang kẹt / "🔄 Nạp đạn" khi băng chưa đầy (băng đầy hoặc đang nạp thì không hiện); menu world (chuột phải trên canvas) cũng có mục này khi đang cầm súng. Mục gọi đúng `tryReloadOrUnjam()` nên tái dùng toàn bộ luật nạp/gỡ kẹt. Không hiện khi không cầm súng / cầm cận chiến / đang lái xe (trên xe [R] vẫn là Đổ xăng như cũ). Mở được bằng chạm giữ 500ms trên hàng súng — long-press đã nối sẵn vào `openRowCtxMenuAt`, không viết menu mới.
- **Tooltip + hint theo thiết bị:** tooltip súng kẹt ghi "bấm [R] để gỡ kẹt" trên PC, "chạm giữ hàng súng để gỡ kẹt" trên cảm ứng (`gunJamHint`); đang cầm súng, băng chưa đầy, không kẹt thì thêm dòng gợi ý nạp đạn (`gunReloadHint`). Hint súng lần đầu cầm (`onboardHintText`) cũng đổi câu trên cảm ứng (106 ký tự, vẫn ≤110).
- **Kỹ thuật:** UI thuần — không đổi logic combat/reload. Check: `scripts/check_mobilereload3d.mjs` (hàm thuần runtime qua `gunJamHint`/`gunReloadHint`/`onboardHintText`/`buildItemTipHtml`, wiring menu/world/onboard trong main3d). Autotest: `mobilereload` (test thứ 106) — menu Gỡ kẹt hết kẹt + toast, menu Nạp đạn nạp đầy băng, băng đầy/cầm katana không có mục, tooltip PC ghi [R].

### Grid modal barter/chó + màn tạo nhân vật xếp dọc ở portrait hẹp (đợt 19 modalgrid)

- **Vấn đề:** grid 2 cột modal barter + modal chó là inline style `display:grid;grid-template-columns:1fr 1fr` nên media query không override được — ở ~390px mỗi cột còn ~165px, ô tìm kiếm/sort/nút bị bóp; `.create-grid` màn tạo nhân vật cũng 2 cột ở 390px (mỗi cột 139px, tên nghề gãy 2–3 dòng).
- **Sửa:** cả 3 grid dùng class CSS (`.two-col-grid` mới cho 2 modal, `.create-grid` sẵn có cho màn tạo nhân vật) và `@media (max-width: 640px)` ép về 1 cột; desktop + landscape giữ 2 cột. Chỉ đổi layout, không đổi nội dung/chức năng modal hay màn tạo nhân vật. `3d.html` sync byte-identical với `index.html`.
- **Kỹ thuật:** UI thuần — không đổi logic game. Check: `scripts/check_modalgrid3d.mjs`. Autotest: `modalgrid` (test thứ 107) — kiểm rule CSS portrait hẹp ở mọi viewport; ở 390×844 mở modal barter + modal chó bằng đúng phím E (chiêu mộ NPC / thuần chó) + hiện trực tiếp màn tạo nhân vật, assert cả 3 đều 1 cột thật và không tràn ngang.
### POI lên bản đồ [M] (đợt 19 poimap)

- **Vấn đề:** map JSON có 4.590 POI / 156 kind mà map [M] chỉ có 3 dấu POI (⛽ trạm xăng, 🛒 chợ phiên, 🌑 chợ đen); 4.487 POI thuộc 152 kind không có gameplay nào.
- **Dấu POI mới:** 9 kind hữu ích hiện dấu emoji trên map [M] + 9 dòng legend mới: 🏥 Bệnh viện, 💊 Hiệu thuốc, 🍜 Quán ăn, ☕ Quán cà phê, 🏧 ATM, 🏪 Siêu thị, 🏫 Trường học, 🚓 Công an, 🅿️ Bãi đỗ xe. Mỗi kind cap tối đa/quận (12, riêng ATM 10, bãi đỗ 8 — tổng tối đa 102 dấu/quận; Phố Cổ 470 quán ăn / 361 café / 260 ATM nên không hiện hết), chọn lan tỏa xác định theo hash chứ không lấy N POI đầu trong JSON. Hover dấu thấy tên POI. Kind đã có dấu riêng không lặp lại (fuel giữ ⛽, marketplace giữ 🛒 chợ phiên). Chỉ là dấu hiển thị — không teleport, không đổi loot/gameplay (loot theo POI là bước riêng sau). Map [M] là overlay DOM 2D nên không thêm draw call 3D.
- **Dọn code chết:** hàm `computeShopfronts` trong `src/render.ts` (gán mặt tiền shop/bệnh viện theo POI, 0 caller) đã xóa cùng `SHOP_POI_KINDS`/`distToBBox`; `src/render.ts` chỉ còn 2 hàm màu mái/tường mà `cityMesh.ts` import.
- **Kỹ thuật:** module thuần `src/renderer3d/poimap3d.ts` (`poisForMap`, `POI_MAP_KINDS`, `POI_MAP_MAX_DOTS` = 102); dấu DOM pool `#poi-dots` trong main3d sync mỗi frame như chấm fuel. Check: `scripts/check_poimap3d.mjs` (luật thuần đối chiếu map JSON thật 4 quận: Hoàng Cầu 67, Phố Cổ 96, Ga Hà Nội 97, Bạch Mai 80; wiring pool/sync/legend; xác nhận `computeShopfronts` đã xóa). Autotest: `poimap` (test thứ 108) — pool 102 div, Phố Cổ zoom xa hiện ≥ 10 dấu (mỗi kind ≤ cap), legend 23 dòng đủ 9 nhãn POI mới, đóng map thì ẩn hết.

### Loot theo POI gần nhất (đợt 20 poiloot)

- **Vấn đề:** roll tủ chỉ nhận `lootKind` + `buildingCat` (chỉ school/industrial/commercial có tác dụng; 129 nhà `hospital` roll y hệt nhà dân); các kind pharmacy/restaurant/supermarket/cafe/atm = 0 hit gameplay. Đợt 19 mới chỉ hiện dấu POI lên bản đồ [M], chưa nối loot.
- **Sửa:** lúc mở tủ, game tính kind của POI gần nhất trong vòng 40m tính từ centroid tòa nhà chứa tủ (brute-force ≤ 2.463 POI/quận, 1 lần/mở tủ) rồi roll thêm đồ theo kind: bệnh viện → thuốc/băng, hiệu thuốc → thuốc, quán ăn/cà phê → đồ ăn/uống, siêu thị → đồ ăn/đồ gia dụng, trường học → sách/văn phòng phẩm, cây xăng → phụ tùng xe/Can xăng, công an → đạn/vũ khí (tỉ lệ nhỏ), chợ → hỗn hợp. Mỗi nhóm có 1 món bảo đảm (roll mới/refill luôn có) + các món roll thêm. Tòa nhà cat `hospital` tự tính như kề POI hospital (không cần node POI gần đó). Kind `atm` không có trong bảng vì catalog 3D không có item tiền; kind chợ thật trong map JSON là `marketplace` (15 POI) nên bảng map cả `market` + `marketplace`. Tủ xa mọi POI roll như cũ; refill vẫn 7 ngày, tối thiểu POI giữ qua refill.
- **Kỹ thuật:** module thuần `src/renderer3d/poiloot3d.ts` (`nearestPoiKind`, `poiLootBoost`, `POI_LOOT_BOOSTS`, `POI_LOOT_RADIUS_M` = 40); `loot3d.ts` thêm tham số `poiKind` cho `rollContainerLoot`/`rollContainerLootRefill`/`openContainerLoot`; `openLootModal` trong main3d tính `poiKind` từ centroid nhà. Check: `scripts/check_poiloot3d.mjs` (luật thuần + đối chiếu map JSON thật: Hoàng Cầu 21 nhà trong 40m của POI hospital; roll xác định với rnd 0.999; Monte Carlo tỉ lệ thuốc/đạn; chu trình refill 7 ngày). Autotest: `poiloot` (test thứ 111) — vào nhà gần Bệnh viện Nội tiết Trung ương ở Hoàng Cầu, mở tủ, assert loot có thuốc/băng (tối thiểu bảo đảm nên xác định 100%).

### Loot cốp xe đỗ (đợt 22 trunkloot)

- **Vấn đề:** 450 xe đỗ/quận chỉ trang trí — bảng loot cốp đã có sẵn từ feat-carparts (lốp dự phòng 15%, ắc-quy 10%, bugi 12%, má phanh 8%, bóng đèn 10%; cap 30kg) mà không xe nào mở được; người chơi thử bấm [E] vào xe đỗ thì không có gì xảy ra.
- **Sửa:** entry [E] mới `trunkloot` (priority 71, ngay sau xe lái được 70, trước trap 80) tìm xe đỗ gần nhất trong 3m theo plan quận (xe nằm trong batched mesh nên không click mesh được); mở modal loot với `lootKind 'trunk'` qua `openContainerLoot` — key cốp `zone:trunk:<index>` đi chung sổ loot của tủ nên refill 7 ngày + lưu save hoạt động y hệt tủ mà không cần thêm field save. Roll gieo theo (xe, ngày) bằng mulberry32 nên mỗi xe roll riêng, khác ngày roll khác. Chỉ loot cốp, không lái xe đỗ. Không thêm mesh (+0 draw call).
- **Kỹ thuật:** module thuần `src/renderer3d/trunkloot3d.ts` (`trunkKeyForCar`, `trunkRngForKey`, `registerTrunkInteracts`); `openLootModal` trong main3d nhận thêm tham số `rnd` (mặc định `Math.random`, tủ cũ không đổi hành vi). Check: `scripts/check_trunkloot3d.mjs` (luật thuần: key/RNG gieo theo xe, Monte Carlo tỉ lệ phụ tùng cốp, chu trình refill 7 ngày, priority 71 trống, wiring). Autotest: `trunkloot` (test thứ 120) — đứng cạnh xe đỗ ở Hoàng Cầu, [E] mở modal cốp, lấy 1 món bằng nút "Lấy ▶", assert đánh dấu đã lục + drawCalls không đổi.

### Chip moodles "+N" + icon theo mức + đạn trong băng ở hotbar (đợt 17 moodleplus)

- **Vấn đề:** moodles tràn lặng — `#moodles` chặn 2 hàng desktop / 1 hàng màn ngắn (ô 32px + gap 4px, desktop ~14 ô, màn ngắn ~6 ô) mà render không cap, không báo còn moodle đang ẩn; một lúc xấu có thể 13 moodle `bad` cùng lúc mà màn ngắn cắt mất hơn nửa không báo gì. Panic + 3 stat cảm xúc 4 mức nhưng chỉ 1 icon/mức (mức độ chỉ nằm trong tooltip). Ô hotbar súng không hiện đạn trong băng, đạn đổi khi bắn cũng không vẽ lại.
- **Chip "+N":** khi `badges.length` vượt số ô vừa (tính theo rộng thật của `#moodles` × số hàng theo chiều cao viewport: `moodleVisibleMax` / `moodleRowsForViewport` trong `moodles3d.ts`), hiện `visibleMax − 1` ô + chip `.hud-more-chip` 32×32 viền đứt nét vàng ghi `+N` ở ô cuối (chừa 1 ô cho chip — không chừa thì chip rớt xuống hàng 3, bị `max-height` + `overflow: hidden` cắt mất: có trong DOM mà mắt không thấy, đã gặp thật khi kiểm mắt); bấm chip thì `#moodle-tip` hiện danh sách moodle đang ẩn (icon + tên + mức độ), bấm lại thì ẩn. `#moodles` có sig-cache `lastMoodlesSig` như chip thú / chip môi trường (trước đây vẽ lại `innerHTML` mỗi khung hình).
- **Icon theo mức:** panic `panicIconForLevel` — nhẹ 😨, vừa 😰, nặng 😱, cực độ 🥵; cảm xúc `moodIconForLevel` — Buồn 😞/😟/😢/😭, Chán 🥱/😑/😪/😴, Căng thẳng 😬/😓/😰/🤯. Mức độ đọc được ngay trên ô, không cần hover tooltip. Không đổi logic moodle/panic/moodstats.
- **Hotbar súng:** ô súng hiện `(X/Y)` nhỏ dưới tên (`.hb-ammo`, vàng 10px) + title ghi đạn trong băng; chữ ký re-render gồm đạn trong băng + trạng thái kẹt nên bắn/nạp/gỡ kẹt đều vẽ lại. Katana và món không có băng không có `(...)`.
- **Kỹ thuật:** helper thuần `panicIconForLevel` (`panic3d.ts`), `moodIconForLevel` (`moodstats3d.ts`), `hotbarAmmoLabel` (`hotbar3d.ts`), toán tràn `moodleRowsForViewport`/`moodleVisibleMax`/`moodleHiddenCount`/`moodleMoreLabel` (`moodles3d.ts`); wiring trong `main3d.ts` (4 điểm `pushMoodle`, render `#moodles` + tip danh sách ẩn, `renderHotbar`); CSS `.hud-more-chip`/`.hb-ammo` trong `index.html` (đã sync `3d.html`). Check: `scripts/check_moodleplus3d.mjs`. Autotest: `moodleplus` (test thứ 100).

### Nông trại & câu cá 3D (loop1)

Tự cung tự cấp khi loot đã cạn — số liệu cây trồng/câu cá theo Zomboid vanilla (xem `src/renderer3d/farming3d.ts`).

- **Đào luống:** đứng trên đất cỏ ngoài công viên gần nhà (không trong nhà, không trên đường/nước), bấm [E] — luống đất nâu 1,8 m hiện trên mặt đất. Đào bằng tay có 50% tìm được 1–2 Giun làm mồi câu. Trong công viên/cỏ (vùng landuse park/grass) thì [E] hái lượm thay vì đào luống (xem dưới).
- **Gieo hạt:** hạt giống loot trong tủ (~12%/tủ) — bấm [E] ở luống trống để gieo loại hạt đầu tiên trong túi. 4 loại: bắp cải (7 ngày), cà rốt (10), khoai tây (12), cà chua (14); cây lớn qua 5 giai đoạn, hiện mầm xanh rồi quả chín trên luống.
- **Tưới nước:** 1 Chai nước suối [E] = +50 nước (tối đa 100); đất khô 20/ngày, khô 3 ngày liên tiếp thì cây chết (bấm [E] dọn luống). Mưa tưới hộ một phần (+30/ngày mưa, ròng +10) — mưa giữ cây sống nhưng lớn chậm, vẫn phải tưới tay khi nắng. Tốc độ lớn +7%/cấp Sinh tồn (trên Lv.1), thu hoạch +1 mỗi 3 cấp.
- **Thu hoạch:** rau chín bấm [E] được 2–4 củ/quả (ăn sống +30 Đói, +4 Máu). HUD báo khi có rau chín hoặc cây khát nước (dưới 25%).
- **Câu cá sâu:** đứng sát bờ hồ bấm [E] — cần 1 Giun (mất ngay khi quăng cần, kể cả khi không cắn). Chờ 14–20 giây (Lv.1) tới 6–12 giây (Lv.10), tiến độ % hiện ở prompt; di chuyển là mất cá. Tỉ lệ cắn: 35% cơ bản, +20% lúc bình minh (05–08h)/hoàng hôn (17–20h), +3%/cấp Sinh tồn, tối đa 85%. Cá rô/diếc câu được ngay; cá chép cần Lv.2+, cá trê Lv.4+. Cá câu được nướng như cũ trong [K] (cần điện/lửa/máy phát).
- Luống + ngày nông trại lưu trong save 3D (field `plots`, `farmLastDay` — save cũ không có thì chơi với vườn trống, KHÔNG bump version).

### Lửa trại & nấu ăn 3D (loop2-cooking)

- **Lửa trại:** 4 Ván gỗ + 1 Can xăng (cháy ~2 giờ game) hoặc 1 Vải làm mồi (cháy ~1 giờ — lửa dựng bằng vải tắt sau ~1 giờ là ĐÚNG thiết kế, không phải bug). Đứng gần bấm **[E]** châm thêm xăng/vải; lửa đã đặt (cháy hay tắt) thắng đào luống/hái lượm/câu cá ở phím [E] (loop8-e-priority) nhưng vẫn thua xe/bẫy/thùng/xác thú và mọi tương tác trên nó; lửa cháy sưởi ấm trong 6 m, sáng 18 m, ban đêm (19h–06h) mỗi 30 phút game lại kéo zombie trong 20 m tới. Nấu ăn bấm **[K]** gần lửa đang cháy (hoặc bếp điện khi có điện): thịt/cá nướng, súp rau, thịt hầm, đun sôi nước bẩn → nước sạch — mỗi món 10 phút game.
- **Đồ ăn hỏng:** thịt/cá sống ôi sau 2 ngày, thiu sau 4 ngày; rau củ ôi sau 4 ngày, thiu sau 8 ngày. Ôi ăn chỉ đỡ đói một nửa + có thể ngộ độc, thiu ăn chắc chắn ngộ độc nặng.
- **Nấu bằng đồ ôi/thiu (loop4-e-hijack, theo vanilla B41):** nấu KHÔNG làm sạch đồ hỏng — món nấu từ nguyên liệu ôi/thiu vẫn là món ôi/thiu, ăn vào lăn ngộ độc (ôi 50% +30 độc, thiu chắc chắn +50 độc). Phần ôi ăn trước phần ngon trong cùng chồng. Món ôi lưu trong save (field `cookingTainted`, save cũ không có thì không món nào ôi).
- **Thứ tự phím [E] (loop4-e-hijack + loop4-forage + loop5 + loop6 + loop8-e-priority):** handler [E] và prompt nổi dùng chung một thứ tự — thương nhân → nhiệm vụ cứu trợ → **điểm hẹn trực thăng (thoát)** → NPC → hầm → radio → cổng → máy phát → tủ → thùng tiếp tế → cửa → (thu cần câu) → xe → bẫy → thùng mưa → **xẻ thịt xác thú** → **lửa trại** → nông trại → hái lượm → quăng cần. Lửa trại ĐÃ ĐẶT (cháy hay tắt) thắng các hành động địa hình đào luống/hái lượm/câu cá nhưng vẫn thua mọi vật đã đặt khác (xe/bẫy/thùng/xác thú...); đứng sát lửa tắt không có vật khác thì [E] châm xăng/vải nhóm lại được.
- **Thứ tự phím [E] (loop4-e-hijack + loop4-forage + loop5 + loop6 + loop8-e-priority):** handler [E] và prompt nổi dùng chung một thứ tự — thương nhân → NPC → hầm → radio → cổng → máy phát → tủ → thùng tiếp tế → cửa → (thu cần câu) → xe → bẫy → thùng mưa → **xẻ thịt xác thú** → **lửa trại** → nông trại → hái lượm → quăng cần. Lửa trại ĐÃ ĐẶT (cháy hay tắt) thắng các hành động địa hình đào luống/hái lượm/câu cá nhưng vẫn thua mọi vật đã đặt khác (xe/bẫy/thùng/xác thú...); đứng sát lửa tắt không có vật khác thì [E] châm xăng/vải nhóm lại được.


### Tập thể dục 3D (đợt 3 — Sức mạnh / Thể lực)

- **Mở modal tập:** nút 🏋️ Tập thể dục trong modal Kỹ năng [L] — chọn 1 trong 3 bài: 💪 Chống đẩy (+35 XP Sức mạnh), 🧘 Gập bụng (+35 XP Thể lực), 🦵 Squat (+25 XP Sức mạnh + 10 XP Thể lực). Mỗi buổi 30 phút game (cộng đồng hồ + tick y tế như nấu ăn/ngủ).
- **2 kỹ năng mới (cùng hệ XP `80 + 60×cấp`, cap 10):** Sức mạnh tăng sức chứa +1 kg/cấp trên 1 (Lv.10: +9 kg) và sát thương cận chiến ×(1 + 3%/cấp) (Lv.10: ×1,27); Thể lực tăng thể lực tối đa +5/cấp trên 1 (Lv.10: 145). Save cũ chỉ có 6 kỹ năng thì 2 kỹ năng mới mặc định Lv.1.
- **Chi phí / gate:** mỗi buổi tốn 20–25 Thể lực, 5–6 Đói, 6–8 Khát, +10–12 Mệt. Không tập được khi zombie trong 15 m, thể lực <30, đói/khát <10, mệt mỏi ≥90.
- **Quá sức:** bắt đầu buổi tập lúc mệt mỏi ≥75 thì sau buổi bị ĐAU CƠ 6 giờ game — tốc độ ×0,9, hồi thể lực ×0,7 (hiện 🥵 Đau cơ trên HUD). **Tập quá 3 buổi/ngày** chỉ được nửa XP. Check: `scripts/check_exercise3d.mjs`.

### Sách kỹ năng 3D (đợt 4 — đọc sách tăng XP kiểu Project Zomboid)

- **85 quyển (17 kỹ năng × 5 cấp):** mỗi kỹ năng có Sơ cấp (Lv.1–2), Trung cấp (Lv.3–4), Nâng cao (Lv.5–6), Chuyên gia (Lv.7–8), Bậc thầy (Lv.9–10). Sách chỉ có tác dụng trong đúng khoảng cấp của nó — chưa đủ cấp thì chưa đọc được, quá cấp thì sách hết tác dụng (đúng luật Zomboid).
- **Đọc theo buổi:** bấm Đọc trong túi [I] là 1 buổi 60 phút game (trait Đọc nhanh: 90 phút/buổi); đọc dở giữ tiến độ (túi hiện "Đã đọc 60/120 phút"), đọc xong cho XP lớn đúng kỹ năng đó: Sơ cấp +350, Trung cấp +600, Nâng cao +850, Chuyên gia +1100, Bậc thầy +650 XP (tổng chi phí lên cấp của 2 cấp trong khoảng, làm tròn lên — đọc từ đầu khoảng luôn đủ lên hết khoảng). Sách đọc xong vẫn giữ trong túi, đọc lại không cho XP. Không đọc được khi zombie trong 15 m.
- **Nguồn sách:** kệ/bàn nhà dân (nhánh sách 30%, trong đó 60% là sách theo kỹ năng — còn lại sách thường), trường học (nhánh sách 55%, luôn là sách theo kỹ năng), thương nhân bán 1–2 quyển/ngày (giá theo cấp 20/30/45/65/90 điểm). Sách thường `skill_book` cũ giữ nguyên: đọc ngay +120 XP ngẫu nhiên (+200 nếu Đọc nhanh). Tiến độ đọc + sách đã đọc lưu save field `skillbooks` (không bump v5). Check: `scripts/check_skillbooks3d.mjs`.### Chợ phiên cuối tuần ở Hồ Gươm 3D (đợt 4)

- **Lịch:** thứ Bảy + Chủ nhật (ngày 1 = thứ Năm 1/1/2026), mở cửa 07:00–17:00 ở Chợ Đêm Hàng Đào – Đồng Xuân (POI thật `marketplace` ở Phố Cổ, cách điểm thương nhân Đồng Xuân ~550 m). Ngoài giờ / ngoài cuối tuần thì vắng — không có quầy, không có [E], không có dấu map.
- **Kho hàng theo tuần (hash, không random):** thứ Bảy + Chủ nhật chung 1 kho, bán hết thì hết tới cuối tuần sau mới restock. Chỉ chợ mới có phở gà / bún chả / canh chua nấu sẵn + sách kỹ năng; thêm nguyên liệu món Hà Nội (bánh mì / bánh phở / bún / thảo mộc) và đồ hiếm (kháng sinh, đạn 9mm, cà-phê, pin). **Không có huyết thanh Knox** (độc quyền thương nhân).
- **Giá:** mua rẻ hơn thương nhân 10% (`floor(traderValue × 0,9)`, phía trả vẫn đủ giá nên chiết khấu là thật — vd 1 mì 8 điểm đổi 1 bánh mì 7 điểm, chênh 12,5% trong ±20%). Mua bán dùng đúng hệ barter/trader (`checkTrade`, cùng đồ trả chấp nhận được), chung 1 modal với thương nhân (subtitle + giá chợ riêng).
- **Nhiệm vụ chợ (1 lần/tuần):** Bà Hai cần 1 món (roll theo tuần, 8 cặp), mang đủ tới chợ đổi lấy đồ đắt hơn ~1,5–2,3× — bấm [E] thì giao nhiệm vụ trước, không thì mở modal chợ. Giao xong mọi NPC +5 tin cậy (cùng hàm nhiệm vụ radio).
- **Radio + bản đồ:** bản tin dự báo 06:00/18:00 nhắc chợ (tối thứ Sáu báo ngày mai, sáng cuối tuần báo hôm nay, kèm nhắc nhiệm vụ nếu chưa giao); dấu 🛒 trên map [M] khi chợ đang mở; quầy chợ (người bán áo đỏ + nón lá + bàn hàng + mái che) + vòng xanh lá tại điểm chợ. [E] priority 1 (sau thương nhân 0, trước nhiệm vụ radio 5). Save field `market` riêng (không bump v5). Check: `scripts/check_market3d.mjs`. Autotest: `market`.
### Chợ đen ban đêm ở Ga Hà Nội 3D (đợt 5)

- **Lịch:** mọi đêm, mở cửa 22:00–04:00 ở bãi xe sau Ga Hà Nội (POI thật `parking` gần nhà ga nhất, cách điểm thương nhân Ga Hà Nội ~40 m). Ban ngày thì vắng — không có quầy, không có [E], không có dấu map.
- **Kho hàng theo đêm (hash, không random):** mỗi đêm roll 1 kho riêng, bán hết trong đêm thì hết tới đêm sau mới restock. Bán đạn 9mm, đạn shotgun, kháng sinh, thuốc giảm đau, vitamin, băng gạc, can xăng, molotov, thuốc lá, phế liệu — cộng hàng ĐỘC QUYỀN chỉ chợ đen mới có: súng lục + súng shotgun nguyên khẩu (thương nhân thường chỉ bán đạn, không bán súng). **Không có huyết thanh Knox** (độc quyền thương nhân).
- **Giá:** mua đắt hơn thương nhân 1,5× (`BLACKMARKET_VALUE`, vd 1 đạn 9mm giá chợ đen 45 điểm vs 30 ở thương nhân; phía trả vẫn đủ giá traderValue nên đắt là thật — vd 3 đồ hộp 45 điểm đổi 1 đạn 9mm 45 điểm, ngang giá). Mua bán dùng đúng hệ barter/trader (`checkTrade`, cùng đồ trả chấp nhận được, dung sai ±20%), chung 1 modal với thương nhân (subtitle + giá chợ đen riêng).
- **Chặn đường đòi đồ (~40% đêm, hash theo đêm):** lần [E] đầu tiên trong đêm có chặn thì kẻ lạ đòi 2 thuốc lá nếu có đủ, không thì 1 đồ hộp nếu có, không có gì thì từ chối. Trả thì tự động trừ đồ + mọi NPC +5 tin cậy (tiếng tốt lan xa, cùng hàm nhiệm vụ radio) rồi mở modal luôn; từ chối thì mọi NPC −5 tin cậy + kẻ chặn hét lên kéo zombie trong 40 m, lần [E] đó không mở modal. Tối đa 1 lần chặn/đêm.
- **Rủi ro zombie:** mỗi giờ chợ mở, block giờ phát 1 nhịp ồn tại điểm chợ (bán kính 25 m) kéo zombie ở gần tới — nơi tụ tập là nơi nguy hiểm, đúng kiểu Zomboid. Toast mở 22:00 + đóng 04:00; dấu 🌑 trên map [M] khi chợ đang mở; quầy chợ đen (người bán áo tối + mũ đen + bàn hàng + đèn lồng vàng) + vòng tím tại điểm chợ. [E] priority 2 (sau chợ phiên 1, trước nhiệm vụ radio 5). Save field `blackmarket` riêng (không bump v5). Check: `scripts/check_blackmarket3d.mjs`. Autotest: `blackmarket`.
### Thùng chứa nước mưa 3D (loop6-rainbarrel)

Thu nước mưa để uống/tưới cây sau ngày 14 cắt nước — số liệu theo vanilla B42 (thùng barrel 600 L, Mộc 5, 6 ván + 5 đinh + 4 túi rác/1 bạt, +50 XP, hứng 4,5 L/giờ lúc mưa to nhất), thu gọn cho nhịp 3D (xem `src/renderer3d/rainbarrel3d.ts`).

- **Chế thùng [C]:** 4 Ván gỗ + 4 Đinh + 1 Vải (vải làm lớp lót chống thấm thay cho bạt/túi rác — 3D không có 2 món đó), cần Chế tạo 3, +50 XP. Chế xong cầm thùng ra ngoài trời bấm [E] để đặt — **chỉ đặt được ngoài trời** (mưa không rơi trong nhà nên thùng trong nhà mãi trống); không đặt được trên nước/đường/chỗ đã có đồ, 2 thùng cách nhau tối thiểu 2 m.
- **Hứng mưa:** trời mưa (25%/ngày, quyết lúc 06:00 — đài radio dự báo trước được) thùng đầy +4 đơn vị/giờ game, đầy 100 đơn vị sau ~25 giờ mưa liên tục (~1 ngày mưa); trời nắng không đầy, thùng đầy thì nước mưa tràn ra ngoài. Mưa mới vào thùng ở độ bẩn 30% (hơi bẩn — bụi mái); mưa thêm pha loãng nước cũ bẩn. Mở [C] xem mức nước + độ bẩn từng thùng (quận nào, cách bao xa, có đang hứng mưa không).
- **Dùng nước [E] ở thùng:** 10 đơn vị = 1 chai — uống trực tiếp +45 Khát, +25 Thể lực (uống khi thùng còn dưới 10 đơn vị thì uống hết phần còn lại, tính theo tỉ lệ); nếu luống rau gần đó đang khát nước thì [E] tưới luống trước (+50 độ ẩm, tốn 10 đơn vị — y hệt 1 chai). **Nước thùng nhiễm bẩn theo vanilla B42 (đợt 4-boilwater):** mưa mới 30%, để lâu bẩn dần +0,25%/giờ (+6%/ngày — nước ứ đọng); uống sống lăn ngộ độc theo tầng — sạch (<25%) an toàn, hơi bẩn (25–59%) 25% ngộ độc +20, rất bẩn (≥60%) 50% ngộ độc +30 (dùng đúng hệ `deep.poison`; sả chanh −12, kháng sinh không chữa ngộ độc). **Shift+[E] ở thùng múc 1 chai** (thùng sạch → Chai nước suối, thùng bẩn → Nước bẩn); **[E] ở bờ hồ múc 1 chai nước hồ** (bẩn nặng 80% — không mang Giun thì [E] múc nước, mang Giun thì [E] câu cá). **Đun sôi [K] ở lửa trại đang cháy/bếp điện có điện: 1 Nước bẩn → 1 Chai nước suối, 10 phút game, +15 XP Sinh tồn** (không cần nồi — 3D không có item nồi, lệch vanilla có chủ ý; không có item lọc — vanilla cũng không lọc nước bẩn bằng vải). Uống chai bẩn sống vẫn +45 Khát nhưng 50% ngộ độc +30. Thùng lưu per-zone trong save 3D (field `rainBarrels`, mỗi thùng thêm `taint` — save cũ thiếu `taint` thì thùng tính là sạch, KHÔNG bump version); teleport/đổi quận không làm thùng biến mất, thùng ở quận khác vẫn hứng mưa trong lúc bạn đi vắng.

### Hái lượm & bẫy thú 3D (loop4-forage)

Sống bằng rừng/công viên khi loot đã cạn — số liệu hái lượm/bẫy/xói mòn theo Zomboid vanilla (xem `src/renderer3d/forage3d.ts`). Dùng chung kỹ năng **Sinh tồn** với nông trại/câu cá (không có skill Bẫy riêng).

- **Hái lượm:** đứng trong công viên/cỏ (vùng landuse park/grass) bấm [E] — tốn 30 phút game (đồng hồ nhảy 30 phút, y tế tick theo như ngủ/nấu ăn). Tỉ lệ tìm thấy: 40% cơ bản +4%/cấp Sinh tồn (trên Lv.1) +10% ban ngày (06–18h) / −10% ban đêm +4%/stage xói mòn (stage 1 từ ngày 31, 2 từ 61, 3 từ 121, 4 từ 241; tối đa +16%), tối đa 85%. Tìm được: quả dại 40% (1–2, +15 Đói), nấm 25% (1–2, +20 Đói), thảo mộc 10% (+10 Đói), sả chanh 5% (thuốc chữa ngộ độc B42: dùng trong túi giảm 12 ngộ độc, +5 Đói), cành cây 10% (1–2, chế bẫy), đá 5%, giun 5% (1–2, mồi câu). Hái +10 XP Sinh tồn/lần (+5 khi tìm thấy đồ).
- **Nấm độc:** 15% số nấm hái được là nấm độc — ăn sống LUÔN ngộ độc (+30 độc, −5 Máu; ôi +40, thiu +50), nướng [K] thành **Nấm nướng** (+30 Đói, +8 Máu) thì an toàn (công thức thứ 5 trong [K], 10 phút). Đồ hái hỏng theo luật spoil sẵn có: quả dại/nấm 2 ngày, thảo mộc/sả chanh 5 ngày (tươi → ôi → thiu).
- **Chế bẫy [C]:** Bẫy thỏ (2 Cành cây + 1 Dây thừng) và Bẫy chim (1 Cành cây + 1 Chỉ) — cần Sinh tồn 1, +15 XP Sinh tồn khi chế. Cành cây hái trong công viên; dây thừng/chỉ lục trong tủ.
- **Đặt bẫy:** cầm bẫy ra công viên/cỏ bấm [E] (tối đa 5 bẫy; không đặt được trong nhà/trên đường/trên nước). Bẫy cần mồi mới dính: bấm [E] ở bẫy để đặt mồi — Giun (+15% dính) hoặc Quả dại (+10%). Bẫy không mồi KHÔNG BAO GIỜ dính.
- **Kiểm tra bẫy:** mỗi bẫy roll 1 lần/ngày game (khi qua ngày, hoặc ngay khi bạn tới gần bẫy). Tỉ lệ dính: 25% cơ bản +3%/cấp Sinh tồn +15% trong cỏ/công viên +15% gần nước (trong 8 m) + mồi +5%/con thú sống trong 25 m (tối đa +15%), tối đa 85%. Con bắt được theo cấp: chuột mọi cấp, chim Lv.2+, thỏ Lv.3+, sóc Lv.5+. Thỏ cho 2 Thịt tươi + 1 Da thỏ, chim 1 Thịt + 2 Lông chim, chuột/sóc 1 Thịt. Thu hoạch [E] +25 XP Sinh tồn; bẫy dính xong 50% hỏng, 50% còn dùng được (đặt mồi lại).
- **Danh sách bẫy:** mở [C] xem bẫy đã đặt (số bẫy, đã dính/chưa, có mồi không, cách bao xa / ở quận nào). Bẫy lưu per-zone trong save 3D (field `traps` — save cũ không có thì chơi không bẫy, KHÔNG bump version); teleport/đổi quận không làm bẫy biến mất, bẫy ở quận khác vẫn dính trong lúc bạn đi vắng.

### Thú hoang sống 3D (loop6-animals)

Thỏ + hươu (+ hươu con theo đàn) đi lại thật trên bản đồ — số liệu theo vanilla B42 (xem `src/renderer3d/animals3d.ts`), khác bản 2D cũ ở những chỗ ghi rõ dưới đây.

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

### Trạm xăng (3D)

**9 trạm xăng thật trên map** (POI kind `fuel`: Hoàng Cầu 4, Phố Cổ 2, Ga Hà Nội 1, Bạch Mai 2), hiện dấu ⛽ trên bản đồ [M]. Đứng sát cây xăng bấm **[E] Bơm xăng** để lấy **+1 Can xăng** mỗi lần — bể mỗi trạm **hữu hạn 20–50 can** (roll lúc tạo run, lưu save field `fuelStations`, không bump version; save cũ thì bể mặc định theo hash), cạn thì phải sang trạm khác. **Bơm xăng cần điện:** sau ngày cắt điện của quận thì cây xăng chết, trừ khi có **máy phát đang chạy trong 22 m** của trạm (cùng luật nhà có điện). Túi quá nặng thì không trừ bể (xăng không biến mất). **Xăng xe spawn giờ roll theo loại xe** (vanilla: bình ngẫu nhiên): xe khởi đầu giữ 70/80 như cũ, xe rải rác ô tô 25–75, xe máy 35–85 — xe nào cũng có thể cạn bình. Check: `scripts/check_fuel3d.mjs`.

### Sửa xe bằng phụ tùng thật (đợt 5 — carparts)

Xe hỏng từng bộ phận (0–100): **thân, động cơ, ắc-quy, lốp, bình xăng, phanh, đèn pha** — lốp 0% thì xe chết hẳn (không lốp không lái được), động cơ/ắc-quy 0% thì không nổ máy, bình xăng < 50% thì **rò xăng theo giờ** (bình 0% rò 4%/giờ, xe đỗ cũng rò), phanh < 50% thì **xe khó dừng** (giảm tốc trôi ×0,4 ở phanh 0%) + mòn 0,5/km, đèn hỏng thì **tắt/mờ cụm đèn pha** trên ô tô. Sửa lẻ bằng 1 Phế liệu (+10, theo cấp Cơ khí từng bộ phận) vẫn được như cũ; **sửa bằng phụ tùng thật** thì mở menu xe [E] → nút **Tháo** / **Lắp** từng bộ phận: tháo cần dụng cụ (Cờ-lê cho lốp/ắc-quy/phanh/bình/động cơ, Tua-vít cho đèn) + Cơ khí đủ cấp (lốp/ắc-quy/đèn 1, phanh/bình/động cơ 2), tỉ lệ thành công 50% ở đúng cấp (+10%/cấp thừa, +10% nghề thợ cơ khí, trần 95%) — **tháo trượt thì bộ phận trên xe mẻ −25 (về 0 là vỡ hẳn)**; lắp chỉ khi khe đã trống (muốn thay bộ phận còn trên xe thì tháo cái cũ ra trước, đúng Zomboid), tỉ lệ 60% ở đúng cấp, **lắp trượt thì phụ tùng trong túi mẻ −20 nhưng giữ lại để thử lại**. Phụ tùng lục ở **gara/xưởng** (kệ industrial 50%), **cửa hàng phụ tùng** (kệ commercial 25%), **cốp xe hỏng** (lốp dự phòng/ắc-quy/bugi/má phanh/bóng đèn) và lác đác trong loot chung (bugi 4%, bóng đèn 3%); tháo từ xe hỏng để lắp sang xe mình — phụ tùng lục được lắp vào ở **75%**, tháo ra giữ nguyên độ bền. Độ bền phụ tùng rời túi nằm trong sổ riêng (lưu save fragment `carParts`, save cũ thiếu thì sổ trống, lắp ở 75% mặc định; xe cũ thiếu 3 field bình/phanh/đèn thì về 60 mặc định — không bump v5). Check: `scripts/check_carparts3d.mjs`.

### Thuốc thảo dược 3D (đợt 6 — herbal)

Chế thuốc ở **[C]** từ cây hái được, theo hướng Herbalist / First Aid của Zomboid — **hiệu quả bằng một nửa thuốc tây**: 🌿 **Thuốc giảm đau thảo dược** (2 Thảo mộc + 1 Sả chanh, Y tế 1, +20 XP Y tế) uống vào +10 Máu/+5 Thể lực, nén ho 2 giờ (thuốc tây +20/+10, nén ho 4 giờ); 🌿 **Băng thảo dược** (1 Vải + 2 Thảo mộc, Y tế 1) băng vết chảy máu nặng nhất, hồi bằng một nửa băng gạc theo nghề (thường +20 thay vì +40; bác sĩ +37 thay vì +75); 🍵 **Trà hạ sốt** (2 Sả chanh + 1 Nước suối, Y tế 2, +25 XP Y tế) uống vào **chữa khỏi cảm lạnh** — viêm phổi không chữa được, chỉ nén ho 2 giờ (cần kháng sinh); đang khỏe thì không uống. ☠️ **Thuốc độc thảo dược** (2 Nấm độc, Y tế 1, +10 XP Y tế) uống vào **+40 ngộ độc** — mô tả item cảnh báo rõ, không tính vào số thuốc đã chế (modal [C] hiện số thuốc chữa bệnh đã chế). Đọc sách Y tế (17 kỹ năng × 5 cấp) cho XP Y tế nên đọc sách là đường mở công thức. Loot ở **tủ thuốc nhà dân** (6% × mMeds, thấp hơn thuốc tây 10%); **thương nhân bán 0–2** thuốc giảm đau/băng thảo dược mỗi ngày (giá 10/8, trà 8, độc 3 — rẻ hơn thuốc tây một nửa); trà + độc chỉ tự chế. Số thuốc đã chế lưu save fragment `herbal` (`remediesCrafted`, save cũ thiếu thì bắt đầu từ 0, không bump v5). Check: `scripts/check_herbal3d.mjs`.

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
- **Hạn trong tin đài (đợt 19):** hạn là **cuối ngày** deadlineDay (giao được cả trong ngày hạn) — tin đài ghi "HẠN CUỐI NGÀY N (giao trước khi hết ngày N)", khớp nhật ký [J] ("Hạn ngày N", "Hết hạn hôm nay"); không nói "TRƯỚC NGÀY N" mơ hồ nữa.
- **Không phát nhiệm vụ mới ngay ngày vừa giao xong (đợt 19, bug):** trước đây giao muộn (nhiệm vụ phát ngày 1, giao ngày 3) thì frame sau phát ngay nhiệm vụ ngày 3 vì `lastIssueDay` vẫn là ngày phát — giờ `completeQuest` ghi ngày giao xong vào `lastIssueDay`, nhiệm vụ mới chỉ phát từ ngày hôm sau.
- Autotest: `radioquest` (test thứ 109) — nghe tin quest qua mốc phát sóng thật (ngày 3), tới điểm hẹn, giao qua [E] thật, verify trừ đúng số lượng + cộng đúng thưởng + quest done + nhật ký [J] ghi đã hoàn thành.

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
- **Ác mộng:** hoảng loạn 100 (30%), nhiễm Knox (25%), vết thương chảy máu/nhiễm trùng (15%), mệt ≥90 (10%), vừa nghe đập cửa (15%) — cộng dồn, trần 50%. Ác mộng thì tỉnh dậy ở nửa giấc, mệt chỉ hồi một nửa, thể lực còn 50 khi dậy; ngủ xả hoảng loạn một nửa.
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

Module thuần `src/renderer3d/zombieAi3d.ts` (số liệu theo Zomboid vanilla B41/B42), móc vào `main3d.ts`:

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
- **Zombie:** Spawn zombie gần (1 con walker cách nhân vật ~5 m, tối đa 256 con) / Xóa hết zombie (dọn sạch để test chấm đỏ trên map hoặc combat).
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

## Hệ thống gameplay (bản 3D)

Tóm tắt các hệ thống 3D đã có — chi tiết đầy đủ ở từng mục phía trên.

- **Sống còn:** Máu / Đói / Khát / Mệt / Thể lực; một ngày game dài 6 phút thật; ngày 1 = 1/1/2026; điện/nước cắt cố định sau ngày 14; chết là mất save (permadeath).
- **Moodles kiểu Zomboid:** mỗi trạng thái là 1 ô vuông icon-only (~32px) ở góc phải trên, tối đa 2 hàng, màu theo mức độ (xanh lá tốt / xanh dương thông tin / vàng cảnh báo / đỏ nguy hiểm), ô nặng xếp trước; hover hiện tooltip (tên + mô tả + mức độ), tap trên mobile hiện tooltip riêng. Đói/khát/mệt/ngộ độc có 2 mức (nhẹ vàng, nặng đỏ). Check: `scripts/check_moodles3d.mjs`.
- **Cảnh báo HP thấp kiểu Zomboid (UI đợt 8):** HP < 25 thì moodle 'Máu thấp' 💔 (đỏ, nhấp nháy) + thanh Máu đỏ đậm nhấp nháy + viền đỏ mờ duy trì quanh màn hình (càng thấp càng mờ); HP hồi ≥ 25 thì tắt hết. Flash đỏ 0,35s khi trúng đòn giữ nguyên. Chỉ đổi hiển thị, không đổi sát thương/hồi máu/save. Check: `scripts/check_lowhp3d.mjs`.
- **Hoảng loạn kiểu Zomboid (đợt 15):** state panic 0–100 — tăng khi zombie gần (≤8m +2,0/phút/con, 8–20m +0,8/phút/con, trần +6/phút), máu <25 (+1/phút), đêm (+0,5/phút), bị vây ≥5 con (+1/phút); xả −4/phút khi không còn zombie trong 25m, −0,5/phút khi zombie chỉ còn ở xa 20–25m. Moodle 😱 4 mức (25 nhẹ / 50 vừa vàng, 75 nặng / 90 cực độ đỏ + nhấp nháy ở cực độ), tooltip ghi rõ hệ số phạt đang chịu: cận chiến ×(1 − 0,4·panic/100), bắn ×(1 − 0,3·panic/100). Brave: tăng ×0,5 + phạt ×0,5; Cowardly: tăng ×1,5 + phạt ×1,5; Sợ máu (trait mới, +5 điểm): tự băng bó/khử trùng +30 panic, bị thương mới +15. Thuốc chẹn beta (loot tủ thuốc): giảm −20 ngay + xả −6/phút trong 4 giờ game; bia −8; thuốc ngủ +35 Mệt; thuốc chống trầm cảm nay xả Buồn bã −25 (đợt 16, không còn ánh xạ sang panic); ngủ dậy xả một nửa. Panic cao lúc đi ngủ thì hay ác mộng (100 → +30%, trần ác mộng 50%). Lưu trong save 3D (field `panic`, save cũ không có thì 0, KHÔNG bump version). Check: `scripts/check_panic3d.mjs`.
- **Chỉ số cảm xúc kiểu Zomboid (đợt 16 — moodstats):** 3 stat 0–100 — **Buồn bã** (tăng khi đứng yên trong nhà +0,15/phút, mưa ngoài trời +0,15/phút, đói/khát < 30 mỗi cái +0,1/phút, chán ≥ 50 +0,2/phút; không nguồn tăng thì −0,2/phút), **Chán** (đứng yên trong nhà +0,5/phút, ngoài trời +0,2/phút; làm gì thì −0,5/phút), **Stress** (mỗi con gần +1,5/phút, xa +0,5/phút, trần +6/phút; máu < 25 +0,5/phút, đêm +0,2/phút; an toàn −2/phút). Mỗi stat 1 moodle 4 mức (😞 Buồn bã / 🥱 Chán / 😰 Căng thẳng; 25 nhẹ / 50 vừa vàng, 75 nặng / 90 cực độ đỏ + nhấp nháy). Buồn 100 thì XP ×0,75 + hồi máu ×0,5; Stress 100 thì bắn ×0,70; Stress ≥ 50 đẩy panic +0,5/phút. Giảm: đọc sách kỹ năng 1 buổi (chán −15, buồn −8), sách thường đọc lướt (chán −8, buồn −4), báo/tạp chí (chán −15, buồn −10, tốn 1 tờ, loot tủ/kệ/bàn), nghe radio (chán −0,3/phút, buồn −0,1/phút), xem TV [E] khi có điện (chán −0,8/phút, buồn −0,3/phút; 30 phút 1 chương trình: Bản tin sáng/Thời sự tối +15 XP Sinh tồn, Dạy nấu ăn +15 XP Chế tạo, Phim khuya chỉ giải trí; rời xa 2,5m hoặc mất điện thì dừng), bia (stress −5, buồn −5), thuốc lá (stress −5, buồn −2, chán −2), thuốc chống trầm cảm (buồn −25), ngủ (stress ×0,5, buồn −10). Lưu trong save 3D (field `moodstats`, save cũ không có thì 0, KHÔNG bump version). Check: `scripts/check_moodstats3d.mjs`.
- **Calo / cân nặng / dinh dưỡng kiểu Zomboid (đợt 17 — calories):** mỗi món ăn có calo riêng (cơm rang 550, phở 480, đồ hộp 340, bánh chưng 500, mứt Tết 180, bia 150, nước 0; ôi ×0,5, thiu ×0,25); cân nặng khởi đầu 75 kg (trait Béo 95 kg / Gầy 60 kg), nhu cầu ngày 2200 kcal ở 75 kg tỉ lệ theo cân nặng; đốt calo theo phút game (+10 kcal/phút khi chạy nước rút); chốt sổ cuối ngày: cân += (ăn − đốt)/7700 kg. Quá cân (≥90 kg warn, ≥110 kg bad) giảm tốc độ chạy (100 kg → ×0,90) + thể lực tối đa (×0,95); quá gầy (<60 kg warn, <50 kg bad) giảm cận chiến (50 kg → ×0,90) + hồi máu (×0,95). Trait Béo/Gầy mới (+6 điểm: Béo đói nhanh ×1,15, Gầy đói chậm ×0,9). Moodle ⚖️ Thừa cân/Gầy; cân nặng + calo hôm nay hiện ở panel nhân vật [K] + tooltip thanh Đói; tooltip món ăn hiện dòng 🔥 N kcal. Lưu trong save 3D (field `calories`, save cũ không có thì 75 kg, KHÔNG bump version). Check: `scripts/check_calories3d.mjs`.
- **Nâng cấp rig nhân vật chính (playerrig):** tóc bo tròn ôm đầu — mũ tóc nửa cầu r 0,26 che kín đỉnh đầu r 0,24 (bỏ hộp nắp cũ vốn rộng hơn đầu và để đỉnh cầu lòi ra như đốm hói) + gáy bo tròn phía sau; mặt có 2 mắt tròng trắng r 0,046 + con ngươi đen r 0,028 (v2: mắt đen cũ chìm trong đầu nên đổi sang tròng trắng + con ngươi cho đọc được ở zoom chơi); cổ trụ da ngắn; đầu nhỏ lại r 0,24 cho bớt chibi; ba lô có 2 quai vai trước ngực + nắp trên + túi ngoài sau lưng; bàn tay da cuối tay, giày nâu sáng 0xa67c52 to hơn (0,28×0,1×0,38, mũi thò 0,10 trước chân) tách màu khỏi quần; katana có đốc kiếm tsuba (đĩa r 0,09 giữa cán và lưỡi, cả cầm tay lẫn đeo lưng) + lưỡi dày 0,05 → 0,07 để đọc được ở zoom chơi. Mũ bảo hiểm/mũ len dời +0,10 theo đầu. Ngoại hình charlook (da/tóc/áo/quần qua `playerBaseMats`) + animation đi/chạy/chém + katana đeo lưng giữ nguyên; không thêm texture mới. Check: `scripts/check_playerrig3d.mjs`.
- **Màu thanh Đói/Khát/Mệt đổi theo ngưỡng kiểu Zomboid (UI đợt 11 — barcolors):** khớp đúng ngưỡng moodle đã có — Đói/Khát < 30 thì thanh vàng, < 10 thì đỏ đậm nhấp nháy; Mệt (mệt mỏi) > 70 thì thanh Mệt vàng, ≥ 90 thì đỏ đậm nhấp nháy; ở mức bình thường giữ màu nền gốc từng thanh (Đói cam, Khát xanh dương, Mệt đỏ). Chỉ đổi hiển thị, không đổi logic game/ngưỡng moodle, không thêm field save. Check: `scripts/check_barcolors3d.mjs`.
- **Tách thanh Thể lực / Mệt mỏi kiểu Zomboid (UI đợt 12 — stambar):** trước đây 1 thanh "Mệt" fill theo stamina nhưng màu theo mệt mỏi nên lúc mệt 95 + thể lực 100 thanh trông ĐẦY mà đỏ đậm — giờ 2 thanh riêng (thứ tự Máu/Đói/Khát/Mệt mỏi/Thể lực, khớp panel [H]): Thể lực (xanh lá) fill + số theo stamina, màu theo tỉ lệ stamina/staminaMax (< 30% vàng, < 10% đỏ đậm); Mệt mỏi (đỏ) fill + số theo mệt mỏi, màu theo ngưỡng moodle (> 70 vàng, ≥ 90 đỏ đậm). Chỉ đổi hiển thị, không đổi logic stamina/mệt mỏi/ngưỡng moodle, không thêm field save. Check: `scripts/check_stambar3d.mjs`.
- **Chip môi trường trên màn hẹp kiểu Zomboid (UI đợt 13 — hudenv):** dòng môi trường đầy đủ (Ướt · Thân nhiệt · Điện · Nước · cảm lạnh / đau cơ / cháy / giá phơi) bị ẩn hẳn ở màn hẹp (≤640px hoặc cao ≤500px) nên trên màn hẹp chỉ hiện chip gọn KHI BẤT THƯỜNG — Ướt ≥ 1%, thân nhiệt < 36.0°C hoặc > 37.8°C, Điện CẮT, Nước CẮT, cảm lạnh / viêm phổi / đang rét, đau cơ, nhà/cây đang cháy, giá phơi — bình thường thì không chiếm chỗ nào; desktop ẩn hẳn vì đã có dòng env đầy đủ. Chỉ đổi hiển thị, không đổi logic game, không thêm field save. Check: `scripts/check_hudenv3d.mjs`.
- **Dòng meta gọn trên màn ngắn kiểu Zomboid (UI đợt 14 — trmeta):** màn ngắn (cao ≤ 500px: landscape 844×390 + cửa sổ desktop lùn) KHÔNG ẩn hẳn `.tr-meta` nữa — chỉ hiện 2 dòng quan trọng nhất (Đang cầm + đạn trong túi / Túi + Huyết thanh), ẩn dòng Zombie/Đã hạ + dòng FPS; dòng vũ khí cắt "…" khi tên dài, panel hẹp 232px. Thuần CSS, syncHud đã viết sẵn các dòng nên không đổi logic game, không thêm field save. Check: `scripts/check_trmeta3d.mjs`.
- **Moodle Quá tải + giảm tốc độ khi mang nặng kiểu Zomboid (UI đợt 9):** túi ≥ 80% trần hiệu dụng (12 kg + trait Khỏe mạnh +4 / Thể trạng yếu −2 / bao da +4 / Sức mạnh +1 kg/cấp trên 1) thì moodle 'Nặng' 🏋️ (vàng) + di chuyển chậm 10%, ≥ 100% thì 'Quá tải' (đỏ) + chậm 25% + không nhặt thêm được (addItem chặn cứng như cũ); cân túi ở HUD đổi màu theo ngưỡng (vàng/đỏ) + tooltip báo mức phạt, thanh cân + dòng trọng lượng trong modal túi [I] hiện nhãn '(nặng/quá tải — di chuyển chậm %)' nhất quán với nhãn tủ. Không đổi trần, không đổi save. Check: `scripts/check_overload3d.mjs`.
- **Ngoại hình nhân vật chính kiểu Zomboid (charlook):** màn tạo nhân vật có 4 hàng swatch chọn màu da (sáng/trung bình/ngăm), tóc (đen/nâu/bạc), áo (xanh dương/đỏ/xanh lá/xám/trắng), quần (xám đậm/xanh jeans/đen/nâu) — mặc định giữ đúng màu rig cũ nên nhân vật cũ không đổi mặt; lưu save fragment `appearance` (không bump v5), tải save giữ đúng màu. Vũ khí cận chiến đeo sau lưng khi không cầm (ưu tiên katana; cầm cận chiến thì lưng trống, cầm súng thì cận chiến vẫn đeo lưng). Quần áo mặc ngoài vẫn phủ như cũ qua `refreshPlayerClothing()`. Check: `scripts/check_charlook3d.mjs`.
- **Chip thú đồng hành trên HUD kiểu Zomboid (UI đợt 9 — petchips):** mỗi thú đã thuần 1 chip nhỏ trong #hud-tr ngay trước moodles (icon 🐕/🐈/🐔 + tên + số Đói, gà hiện min(Đói, Khát)); vàng khi đói < 30, đỏ nhấp nháy khi đói < 15 / gà bệnh / thương nặng (máu ≤ 25%); chó/mèo mỗi con 1 chip, gà gộp theo chuồng (1 chip/chuồng hiện số con + mức tệ nhất), gà thuần chưa có chuồng 1 chip/con; bấm chip mở đúng modal thú (chó/mèo/gà/chuồng). Ẩn hẳn khi chưa thuần con nào. Chỉ đổi hiển thị, không đổi logic đói/bỏ đi/chết của thú, không thêm field save. Check: `scripts/check_petchips3d.mjs`.
- **Nhạc nền + ambient procedural kiểu Zomboid (UI đợt 9 — ambience):** pad hợp âm chậm Am–F–Dm–E bằng oscillator qua lowpass (mỗi hợp 8s, gain nhạc 0,06); tiếng mưa (0,12, bão 0,18), gió (quang 0,03, bão 0,07) bằng noise loop; zombie trong 30m rên xa, càng gần càng to (tối đa 0,14). Nhạc/ambient đi qua 2 gain riêng dưới master gain chung nên mute/volume chung tắt là cả hai im. Cài đặt thêm 2 mục bật/tắt nhạc nền + ambient (mặc định bật, lưu localStorage, không động save game). Check: `scripts/check_ambience3d.mjs`.
- **Mixer âm thanh kiểu Zomboid (UI đợt 12 — mixer):** mục Âm thanh trong Cài đặt thêm 2 thanh trượt riêng cho nhạc nền + ambient (0–100%, mặc định 100 = đúng mức cũ) — nhạc = 0,06 × musicVolume (nhạc 50% thì gain thật 0,03), ambient = ambientVolume (mưa/gió/rên nhân chung qua gain node ambient; ambient 0% thì im dù checkbox vẫn bật). Đổi là áp ngay + lưu localStorage cùng cài đặt, không động save game; hàng trượt mờ đi khi checkbox tương ứng tắt (chỉ mờ, không disable). Check: `scripts/check_mixer3d.mjs`.
- **Phản hồi XP khi đánh nhau kiểu Zomboid (UI đợt 10 — xpfb):** floating +XP khi đánh nhau — hạ zombie chém trúng thì `+14 XP Cận chiến`, bắn trúng thì `+16 XP Bắn súng` hiện thoáng qua gần nhân vật (neo theo vị trí nhân vật trên màn hình, bay lên + mờ sau 1,5s); nhiều lần hạ cùng kỹ năng trong 1 giây thì gộp dồn thành 1 dòng hiện tổng (vd `+28 XP Cận chiến`), không spam toast. Chỉ XP combat (Cận chiến/Bắn súng) — không đổi số XP, không đổi các nguồn XP khác, không thêm field save. Check: `scripts/check_xpfb3d.mjs`.
- **Onboarding theo ngữ cảnh kiểu Zomboid (UI đợt 10):** 10 gợi ý 1 câu lần đầu gặp tính năng — xe, súng, radio, chợ phiên, cảm lạnh, máy phát, thú hoang, bầy zombie, chế tạo, câu cá — hiện qua toast mức 'Gợi ý' 💡 (5s, viền vàng) + ghi vào nhật ký Thông báo trong [J]; mỗi hint chỉ hiện 1 lần mỗi nhân vật (cờ lưu save fragment `onboard`, không bump v5), nhân vật mới hiện lại từ đầu. Chỉ đổi hiển thị, không đổi logic game của 10 tính năng. Check: `scripts/check_onboard3d.mjs`.
- **Tùy chọn đồ họa / fullscreen trong Cài đặt kiểu Zomboid (UI đợt 11):** mục "Đồ họa" với 3 mức — Cao (pixelRatio cap 1.25 + shadow PCFSoft bật, như cũ), Trung bình (cap 1.0 + shadow bật), Thấp (cap 0.75 + shadow tắt) — đổi là áp ngay, lưu localStorage cùng cài đặt, không động save game; nút Toàn màn hình bật/tắt fullscreen (trình duyệt từ chối thì báo toast). Chỉ đổi hiển thị, không đổi logic game. Check: `scripts/check_graphics3d.mjs`.
- **Menu chuột phải kiểu Zomboid:** bấm phải trên world mở menu với mục chính = hành động [E] của vật gần nhất (đúng label từ prompt) + mục "Nhìn" (toast tên + mô tả); bấm phải (hoặc long-press 500ms trên mobile) trên hàng đồ trong túi [I] / loot [E] mở menu đúng nút của hàng đó (Dùng/Ăn/Mặc/Vá/Lấy/Cất/Vứt...) — menu gọi lại đúng handler cũ qua click giả nút; mở tại vị trí chuột, kẹp trong viewport, đóng khi bấm ra ngoài / Esc. Không có target trong tầm thì không mở menu. Check: `scripts/check_ctxmenu3d.mjs`.
- **Ô nhanh [1–5] kiểu Zomboid (UI đợt 5 — hotbar):** thanh 5 ô ở HUD bottom, trên hàng nút — phím 1–5 (hoặc bấm/tap ô) dùng ngay: vũ khí thì cầm/cất, đồ ăn/nước/thuốc thì dùng ngay (gọi đúng hàm dùng/cầm sẵn có, không đổi logic combat/dùng đồ); chỉ vũ khí, đồ ăn, nước, thuốc, đồ ném mới gán được (sách/quần áo/nguyên liệu/đạn thì không). Gán qua menu chuột phải trên hàng túi [I] ("Ô nhanh 1..5", nhãn ghi món đang chiếm ô, ô đã gán đúng món thì mờ) + mục "Gỡ khỏi ô nhanh"; bấm phải lên ô đã gán cũng gỡ được. Ô giữ vũ khí đang cầm thì sáng viền vàng; ô trống hiện "—" mờ; món hết/vứt hết thì ô tự trống. 5 ô lưu save field `hotbar` (không bump v5). Mobile: ô 40px, chạm được, vùng cảm ứng nâng đáy lên 226px để không chồng joystick. Check: `scripts/check_hotbar3d.mjs`.
- **Đồng hồ xe khi lái kiểu Zomboid (UI đợt 6 — cardash):** khi đang lái xe thì hiện bảng cố định trong #hud-tr dưới khối đồng hồ — tốc độ km/h số thật (xe đạp dùng `bicycleDisplayKmh()` đo quãng đường thật, xe máy 24 m/s → 86 km/h, ô tô 20 m/s → 72 km/h), thanh xăng + % còn lại (xe đạp ẩn hàng xăng), dòng cảnh báo chỉ hiện khi có bộ phận cần chú ý (chết máy / hết xăng / xăng thấp < 20 / thân < 30 / máy < 30 / lốp < 25 / ắc-quy < 30 — đúng ngưỡng VEHICLES3D); xuống xe thì bảng ẩn. Chỉ hiển thị dữ liệu đã có, không đổi logic xe/xăng/lái, không lưu save. Mobile: nằm trong #hud-tr nên đã có safe-area, không chồng joystick/nút cảm ứng. Check: `scripts/check_cardash3d.mjs`.
- **Zombie:** thế giới tối đa 900 con (thường), tối đa 250 con sống cùng lúc; 3 loại walker/runner/brute; nghe/điều tra/đập cửa/bầy đàn (xem mục AI zombie 3D).
- **Loot & nhà cửa:** loot theo loại tủ, hồi sau 7 ngày, roll theo mùa/Tết; lục xác zombie, báo động nhà, leo cửa sổ, nhà nhiều tầng (tối đa 3 tầng).
- **Chế tạo & xây dựng:** 38 công thức; chắn cửa/cửa sổ, tường gỗ, lửa trại, máy phát, thùng mưa, chuồng gà, bẫy thú, dây thừng ga leo tầng trên, giá phơi + ướp muối thịt/cá, thuốc thảo dược, hố gai + hàng rào điện.
- **Bẫy phòng thủ quanh căn cứ:** hố gai chế [C] (4 Ván gỗ + 4 Đinh, cần Chế tạo 1) đặt ngoài trời [E] (tối đa 6 hố, không đặt trong nhà/đường) — zombie bước qua mất 15 máu, 25% kẹt chân 1 giờ game, hố mòn 20%/lần dính (5 lần thì vỡ); hàng rào điện chế [C] (6 Dây thừng + 4 Phế liệu + 1 Ắc-quy xe, cần Chế tạo 2 + Cơ khí 1) — zombie chạm vào mất 25 máu + choáng 3 giây, chỉ giật khi có điện (lưới điện quận còn hoặc máy phát đang chạy trong 22m), mỗi lần giật tốn 1 xăng máy phát (lưới thì miễn phí), máy phát hết xăng thì rào tắt; zombie đã dính hố 1 lần thì lần sau đi qua có 50% né; bẫy chỉ hại zombie (không hại người/chó/mèo/gà). Lệch vanilla có chủ ý: B42 không có hố gai/hàng rào điện chế được — tính năng này theo tinh thần phòng thủ căn cứ của Zomboid. Check: `scripts/check_traps23d.mjs`.
- **Phơi khô / muối thực phẩm:** ướp muối thịt/cá [C] (1 thịt/cá tươi + 1 Muối — muối loot ở bếp/thương nhân/chợ; hạn dùng ×2, 4 ngày), rồi treo lên giá phơi [C] (4 Ván gỗ + 2 Dây thừng, cần Chế tạo 1) đặt ngoài trời [E] — khô bằng nắng (rau/quả/nấm 24 giờ nắng, cá muối 48, thịt muối 72), mưa làm ướt lại −5%/giờ, ban đêm không khô; đồ khô không hỏng, ăn sống an toàn (thịt/cá khô +30 Đói). Đồ đang phơi có thể bị thú/zombie phá lúc 03:00 (8%/đêm, 16% nếu có zombie trong 30m). Lệch vanilla có chủ ý: B42 chỉ phơi cây/thảo mộc, thịt khô chỉ loot được — tính năng này theo hướng mod Food Drying. Check: `scripts/check_preserve3d.mjs`.
- **Nông trại & săn bắt:** trồng 4 loại cây, câu cá, hái lượm, bẫy, thú hoang sống (thỏ/hươu).
- **Nuôi gà lấy trứng:** thuần gà hoang bằng Gạo [E] (40% lần đầu, +20%/lần, tối đa 4 lần/vòng), gà mái đã thuần cần chuồng mới đẻ trứng (90%/ngày, 1 trứng/ngày vào chuồng) — chuồng chế [C] 6 Ván gỗ + 6 Đinh (Cần Chế tạo 2, tối đa 6 gà/chuồng); gà ăn Gạo + uống nước từ máng chuồng, chuồng bẩn thì gà bệnh (không đẻ, đói nhanh ×1,5), đói/khát 0 liên tục 24 giờ thì gà chết; trống + mái trong chuồng sinh sản 15%/ngày (gà con 20 ngày trưởng thành); gà cục tác khi zombie trong 20m (kéo zombie trong 10m, nhỏ hơn chó sủa 30m); trứng ăn sống/luộc [K] thành Trứng luộc; gà già > 400 ngày ngừng đẻ, thịt lấy Thịt gà; gà sống bán ở thương nhân/chợ phiên. Check: `scripts/check_chicken3d.mjs`.
- **Xe & súng:** ô tô/xe máy/xe đạp, kích điện, sửa xe/sửa súng theo vanilla; súng lục khởi đầu. **Băng đạn + nạp đạn (đợt 15):** súng bắn từ đạn đã nạp trong băng (lục 15 viên, săn 6 viên), hết băng thì bấm [R] nạp đạn (tốn 2,0s/2,8s, kỹ năng **Nạp đạn** −5% thời gian mỗi cấp, nạp xong +12 XP); súng có tỉ lệ kẹt theo độ mòn (lục mới ~0,8%/phát), kẹt thì bấm [R] gỡ kẹt (+6 XP) rồi mới nạp; súng loot được có 50% đã nạp sẵn đạn; [R] khi đang lái xe/gần xe vẫn là Đổ xăng như cũ. Trạng thái băng đạn lưu save fragment `reload` (không bump v5).
- **Y tế:** vết thương trầy/rách/cắn + nhiễm Knox 7%/25%/100% (xem mục Y tế sâu 3D).
- **Kỹ năng, nghề, đặc điểm:** 17 kỹ năng (cap 10), 10 nghề, 15 trait.
- **Thế giới & radio:** trực thăng, thả hàng tiếp tế, nhiệm vụ cứu trợ, đêm công thành, siêu bão, thương nhân, NPC, chiến dịch thoát "Chuyến bay cuối cùng".
- **Co-op:** 2–4 người chơi (xem `src/netClient.ts`).

## Đồ họa & quyết định màu phẳng

- Ngày 2026-12-07, toàn bộ 8 texture vẽ tay của GĐ44 bị gỡ, game về **màu phẳng** (1 màu cho mỗi bề mặt). Lý do: texture cỏ lặp ô nhìn cũ, và người chơi chốt màu phẳng.
- **Ngoại lệ duy nhất: nước.** Nước giữ màu mới `#367494` + gợn sóng (`rgba(190,224,238,0.16)`, bước 16px/36px) — quyết định của người chơi ngày 2026-12-07, ghi đè quy tắc màu phẳng **chỉ riêng nước**. Cảnh vẫn tối do bảng màu phẳng tự nó tối + lớp phủ sáng — đang gác lại, chưa làm sáng bảng màu.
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
- **Version hiện tại: 3D v5.** Lịch sử: 3D 3→4→5 (2026-12-07); bản 2D cũ đã xóa hẳn tháng 12/2026. Mỗi lần bản đồ regen làm đổi thứ tự nhà là bump version — save cũ bị xóa với thông báo "Lưu cũ không tương thích với bản này nên đã xóa — chơi mới nhé.", không migrate (quyết định của người chơi).
- **Fingerprint bản đồ (`src/mapFingerprint.ts`):** từ tháng 12/2026, mỗi save mang `mapFp` — hash FNV-1a 64-bit của hình học bản đồ 4 quận theo đúng thứ tự mảng (thứ tự này định nghĩa chỉ số nhà). Lần regen sau đổi fingerprint thì save cũ tự bị từ chối lúc load, **không cần bump version nữa**. Save viết trước khi có fingerprint được chấp nhận một lần (grandfather: 2D/legacy chỉ khi `savedAt` sau thời điểm regen Overpass; save 3D cũ chưa có `savedAt` được chấp nhận thuần túy một lần) và được đóng dấu fingerprint ở lần save sau. Sinh fingerprint: `node scripts/gen-map-fingerprint.mjs` — chạy sau mỗi lần regen (cùng bước với regen blocks); check `scripts/check_save_version.mjs` tính lại từ `public/maps/*.json` và fail ầm ĩ nếu file sinh ra bị cũ.
- Lý do cần cả hai lớp: ~98% chỉ số nhà lưu trong save (`bIdx`) trỏ sang nhà khác sau mỗi lần regen — nội thất, loot tủ, cửa, ván chắn, nhà trú ẩn, báo động, cửa sổ đều key theo `bIdx`. State theo tọa độ tuyệt đối (người, zombie, xe, đồ xây, hố, lửa trại...) thì an toàn qua regen.
- Autosave: 3D mỗi 20 giây + sau hành động + khi ẩn/đóng tab. Save 3D có `zoneSlug`.

## Cấu trúc code

```
src/
  renderer3d/        game 3D (42 file)
    main3d.ts        entry 3D, game loop, UI DOM, save/load 3D
    cityMesh.ts      nhà/cây/đường/nước 3D, cửa sổ + mái
    interior3d.ts    nội thất 3D, cửa bản lề, cutaway
    world3d.ts       thế giới sống: zombie/NPC/thú/hầm 3D
    spatial3d.ts     spatial index (nhà + zombie) — pure
    interact3d.ts    registry [E] 25 slot — pure
    zombieAi3d.ts    AI zombie: nghe/điều tra/đập cửa/bầy — pure
    zombiePop3d.ts   meta-population 900 zombie + tier AI — pure
    autotest3d.ts    autotest trong game (?debug=1&autotest=...)
    survival3d.ts    sinh tồn 3D (17 kỹ năng)
    medical3d.ts     y tế sâu: vết thương + nhiễm Knox — pure
    clothing3d.ts    quần áo/giáp chống cắn
    loot3d.ts        loot tủ 3D theo loại tủ — pure
    vehicles3d.ts    xe 3D (ô tô, xe máy, xe đạp Phượng Hoàng)
    weather3d.ts     mưa/lửa/máy phát/cổng 3D
    seasonal3d.ts    lịch game (ngày 1 = 1/1/2026) + mùa Hà Nội + Tết — pure
    streetsigns3d.ts biển tên đường thật từ OSM
    mobileAndCoop3d.ts  joystick cảm ứng + co-op 3D
    sfx3d.ts         âm thanh tổng hợp 3D
    stealth3d.ts     lén lút [Ctrl]
    multifloor3d.ts  nhà nhiều tầng (tối đa 3 tầng)
    dog3d.ts         chó đồng hành
    animals3d.ts     thú hoang sống (thỏ/hươu)
    farming3d.ts     nông trại + câu cá
    forage3d.ts      hái lượm + bẫy thú
    cooking3d.ts     nấu ăn + lửa trại
    generator3d.ts   máy phát điện
    rainbarrel3d.ts  thùng chứa nước mưa
    barter3d.ts      trao đổi với NPC
    trader3d.ts      thương nhân lưu động
    radio3d.ts       đài Knox + trực thăng + thả hàng
    radioquest3d.ts  nhiệm vụ cứu trợ qua đài
    escape3d.ts      chiến dịch thoát "Chuyến bay cuối cùng"
    siege3d.ts       đêm công thành + siêu bão
    sleep3d.ts       ngủ sâu
    supplydrop3d.ts  thùng tiếp tế rơi
    build3d.ts       xây dựng + chắn cửa
    pillar2_3d.ts    loot xác zombie + báo động nhà + leo cửa sổ
    newgame3d.ts     chơi mới / tiếp tục
    mapDots.ts       dấu zombie/NPC/thương nhân trên map [M]
    craftFeedback3d.ts  phản hồi chính xác cho nút chế/toast
    hidecraft3d.ts   chế đồ da/gân/xương thú
  carparts.ts        phụ tùng xe (legacy 2D — chỉ còn dùng nội bộ cụm legacy)
  carwindows.ts      kính xe (legacy 2D — chỉ còn dùng nội bộ cụm legacy)
  coopRoom.ts        logic phòng co-op (host-authoritative nhẹ) — pure
  electrical.ts      điện 2D: câu dây/radio/máy phát (legacy — phần lớn export đã chết)
  floors.ts          đa tầng 2D (chỉ còn kiểu WindowDef dùng chéo)
  interior.ts        sinh nội thất theo hướng nhà, vách cắt polygon
  iso.ts             hình học polygon (pointInPoly, centroid...)
  items.ts           catalog món + loot tables (ITEM_DEFS còn dùng qua trader)
  mapData.ts         kiểu dữ liệu map (nhà, đường, nước, POI, landuse, đường sắt)
  mapFingerprint.ts  fingerprint bản đồ (DO NOT EDIT — sinh ra)
  netClient.ts       co-op WebSocket client
  netProtocol.ts     giao thức co-op
  npcs.ts            NPC (barterValue còn dùng)
  press.ts           báo / tạp chí / đồng hồ báo thức (legacy — phần lớn export đã chết)
  render.ts          helper render thuần (màu nhà...)
  skills.ts          kỹ năng/nghề/đặc điểm 2D (legacy — phần lớn export đã chết)
  sleep.ts           chất lượng giấc ngủ (soreChanceFor còn dùng)
  survival.ts        Máu/Đói/Khát/Mệt, thời gian
  vehicles.ts        xe 2D (legacy — phần lớn export đã chết)
  weight.ts          cân nặng theo calo (legacy — phần lớn export đã chết)
  windows.ts         cửa sổ 2D (chỉ còn WindowDef + WINDOW_SMASH_NOISE_M dùng chéo)
  zombies.ts         AI zombie 2D (chỉ còn insideAnyWater dùng)
  zones.ts           4 quận, cổng chuyển vùng
scripts/
  check_all.mjs      chạy toàn bộ check (157 file check_*.mjs + 104 entry)
  check_*.mjs        mỗi hệ thống 1 file check (node, không cần browser)
  check-*-entry.ts   entry bundle cho các check (esbuild)
  fetch-overpass-maps.py  fetch OSM qua Overpass (đủ member relation)
  fetch-osm-map.py / fetch-osm-zone.mjs  fetch map quận (dự phòng)
  osm-xml-to-map.py  OSM XML -> map JSON (gộp nhà MS AI)
  gen-map-fingerprint.mjs  sinh src/mapFingerprint.ts sau mỗi regen
public/maps/
  hoang-cau.json / pho-co.json / ga-hanoi.json / bach-mai.json  dữ liệu 4 quận
  zones.json       manifest 4 quận (game không fetch)
```

## Check

Mỗi hệ thống có một check script riêng (`scripts/check_*.mjs`, 56 file + 29 file `check-*-entry.ts`), nối vào `scripts/check_all.mjs`. Quy tắc: tính năng mới phải có check bao phủ logic mới + fail-on-old (check mới phải FAIL trên code cũ), không phá tính năng cũ. `check_all` chạy ~4–5 phút (pool song song 4 worker; map mới nhiều nhà). Lúc code chỉ chạy đúng file check liên quan + `npm run build` để lặp nhanh (`node scripts/check_debug_mode.mjs` chạy ~0,2 giây); full `check_all` chỉ chạy 1 lần cuối trước khi commit/push để xác nhận gộp.

## Game cũ

Mùa Nước Đen đã được lưu trữ ở nhánh + tag `archive/mua-nuoc-den` (commit `db4d28b`). Master hiện tại chỉ còn game mới này.
