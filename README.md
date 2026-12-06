# Game Sinh Tồn Zombie — Bản đồ thật Hà Nội 1:1

Game sinh tồn zombie kiểu **Project Zomboid**, chơi trên **bản đồ thật Hà Nội tỉ lệ 1:1** quanh khu vực Hồ Hoàng Cầu (quận Đống Đa). Khám phá phố thật, loot nhà thật, chế tạo, xây căn cứ, sống sót qua từng ngày — hoặc chết và mất tất cả (permadeath).

Chơi ngay: **https://game.btdat.io.vn/**

## Bản đồ

- Dữ liệu **OpenStreetMap**, bbox 21.009–21.024N, 105.811–105.826E (~2,95 km² quanh Hồ Hoàng Cầu).
- **1.970 nhà, 1.394 đường** (616 đường có tên thật: Phố Hoàng Cầu, Đường Láng, Đường La Thành, Phố Tây Sơn, Phố Hào Nam, Cầu Mọc...), **6 vùng nước** (Hồ Thành Công, Hồ Vuông, Hố Đống Đa...), **275 POI**.
- Tỉ lệ 1:1: 1 km ngoài đời = 1 km trong game (1 đơn vị = 1 m). Ngoài đời có nhà thì trong game có nhà ở đúng vị trí đó; nhà cao tầng đi lên được nhiều tầng, hồ là hồ thật.
- Dữ liệu map: `public/maps/hoang-cau.json` (tải 1 lần từ OSM API rồi lưu vào game, không gọi API lúc chơi). Script chuyển đổi: `scripts/osm-xml-to-map.py`.

## Công nghệ

- **Phaser 3.90 + TypeScript + Vite**, render isometric.
- Nhân vật chính, zombie 3 loại, xe 2 bánh và vũ khí cầm tay: sprite pixel art 8 hướng (zero-GC sprite pool, có cờ rollback).
- Âm thanh tổng hợp bằng Web Audio (không file nhạc ngoài).
- Save/load bằng localStorage, autosave mỗi giờ trong game; chết là mất save (permadeath).

## Chạy và build

```bash
npm ci          # cài dependencies
npm run dev     # chạy local (Vite dev server)
npm run build   # tsc + vite build -> dist/
node scripts/check_all.mjs   # chạy toàn bộ check script, phải ra "ALL PHASE CHECKS PASSED"
```

Push lên `master` → GitHub Actions tự build (`npm ci` → `npm run build` → `node scripts/check_all.mjs`) và deploy bằng Wrangler lên https://game.btdat.io.vn/.

## Hệ thống gameplay

### Sống còn cơ bản
- Chỉ số Máu / Đói / Khát / Mệt; một ngày trong game dài 60 phút thật. Bắt đầu ngày 9/7/1993.
- 3 độ khó: Dễ (120 zombie), Thường (200), Khó (300).

### Zombie
- 3 loại: shambler (đi chậm), runner (chạy), crawler (bò). Nhìn (line-of-sight), nghe (chém 8 m, cửa 15 m, súng 60 m), ngửi.
- Bầy 10×2–3 con, di cư theo thời gian; respawn ngoài tầm nhìn (≥60 m) để lấp đầy cap.
- Mật độ theo block dân số thật: map chia 14 block theo đường phố thật, tổng dân ~115.063 người, zombie/loot chia theo tỉ lệ dân từng block (tổng giữ nguyên).

### Loot và nhà cửa
- Nhà có cửa (phím E), vào trong thì mái mờ (cutaway), nội thất theo loại nhà, container loot 6 loại (bếp, tủ lạnh, tủ quần áo, kệ sách...).
- Loot tự hồi sau 7 ngày (60% số lượng, khi người chơi ở xa >60 m).
- Lục xác zombie: chìa khóa xe 15%, đồ ăn 30%, y tế 20%, đạn 10%, vũ khí 3%; xác thối sau 12 giờ.
- Báo động nhà: ~20% nhà có báo động, hú 30 phút, ồn 100 m, chỉ nổ khi nhà có điện.

### Chế tạo, xây dựng, nông trại
- **23 công thức** (15 chế tạo + 8 xây dựng, gồm dây vải thoát hiểm `sheet_rope`): chắn cửa/cửa sổ tối đa 4 ván, hàn tấm thép lên cửa, xây tile 1×1 m, lửa trại, molotov, lều...
- Trồng 4 loại cây, câu cá, hái lượm, nấu ăn (bếp + công thức), bẫy thú (dây/lồng, chuột/chim/thỏ/sóc).
- Ô tô: 4 loại, 48 xe trên map, lái/cốp/sửa/hút xăng/câu dây; 4 trạm xăng thật từ POI OSM.
- Xe 2 bánh Hà Nội 1993 (GĐ19): Xe đạp Phượng Hoàng (không tốn xăng, không ồn), Honda Cub 81 và xe máy Minsk — luồn được ngõ nhỏ 1,2 m, có đổ xăng bằng can xăng (`F` hoặc dùng từ túi), vật lý ngã xe khi tông tường hoặc bị zombie kéo.

### Súng
- Pistol 9 mm / shotgun 12 ly / rifle .308; độ chính xác theo kỹ năng Aiming + khoảng cách + di chuyển + hoảng sợ; ồn 60 m; kẹt súng khi độ bền <50.
- Loot súng chính ở 4 đồn công an; đạn khan hiếm.

### Y tế
- Trầy / rách / cắn + gãy chân; băng bó, khâu, nẹp, thuốc giảm đau. Cắn zombie nhiễm trùng 100%, rách 25%, trầy 7% — chết sau 48–72 giờ nếu không chữa (không chữa được, chỉ kéo dài).

### Kỹ năng, nghề, đặc điểm
- **17 kỹ năng** (cap 10, XP `100×(cấp+1)`): Lén lút, Chế tạo, Cơ khí, Điện, Kim khí, May vá, Bẫy, Nấu ăn, Nông nghiệp, Câu cá, Y tế, Aiming, Reloading...
- **11 nghề** (Thợ mộc, Nông dân, Cảnh sát, Thợ điện, Thợ hàn, Thợ may, Thợ sửa xe...) + **21 đặc điểm** tốt/xấu theo điểm Zomboid (kẹp ±6).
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
- **Tầm nhìn FOV & Ánh sáng động (GĐ18)**: nón nhìn 110° bị tường che khuất, sương mù khám phá, vòng sóng âm cảnh báo zombie khuất tầm nhìn, nguồn sáng động từ đèn pin, lửa trại, đèn xe và đèn đường khi có điện.
- **Bản sắc Hà Nội 1993 (GĐ19)**: địa danh đặc trưng (chợ dân sinh, khu tập thể, trạm y tế/hiệu thuốc, tiệm sửa xe máy, đồn công an, trường học) cùng vật phẩm bản địa (Áo mưa cánh dơi, Cao Sao Vàng, Phích nước Rạng Đông, Mì tôm Miliket).
- **Bản đồ giấy, Nhà trú ẩn & Legacy World (GĐ20)**: nhấn `P` mở Bản đồ giấy Hoàng Cầu (ghim bằng Bút chì, xóa bằng Cục tẩy, đọc Bản đồ ghi chú để mở khóa 5 Nhà trú ẩn đóng ván có nhật ký); sau khi chết có thể chọn **"Tiếp tục thế giới cũ (nhân vật mới)"** để quay lại căn cứ và tìm xác zombie nhân vật cũ.
- **Sprite 8 hướng & Hiệu năng (GĐ21)**: sprite sheet 8 hướng cho zombie (shambler/runner/crawler), xe 2 bánh và vũ khí cầm tay với zero-GC object pool.

### Đại tu Đồ họa, Mobile PWA, Chiến dịch, Hà Nội Đa Quận & Co-op (GĐ22–GĐ36)
- **Đồ họa & Không khí 1993 (GĐ22–GĐ27)**: preset đồ họa Thấp/TB/Cao, lightmap MULTIPLY ban đêm + bóng nắng theo giờ + vignette chảy máu/hoảng sợ (an toàn HiDPI trên điện thoại), mặt nước gợn sóng, nhân vật/ô tô/cây Hà Nội (xà cừ, phượng vĩ, bằng lăng, bàng)/xác zombie pixel art isometric, vết máu & hạt VFX, icon vật phẩm + thanh Moodles kiểu Zomboid, cầu bắc qua sông Tô Lịch, vạch sang đường, đèn giao thông, quán trà đá vỉa hè, cổng đình/chùa và biển tên địa danh.
- **Mobile PWA, Cận chiến sâu & Sự kiện Meta (GĐ28–GĐ31)**: cài app màn hình chính (PWA `manifest.webmanifest` + `sw.js`), tự xoay hướng đánh gần trên cảm ứng, đẩy ngã + giẫm đầu + đòn đánh lén từ phía sau, zombie đập kính trèo vào nhà, sự kiện âm thanh văng vẳng Hà Nội 1993 và 6 huy hiệu cột mốc sinh tồn.
- **NPC sống sót, Chiến dịch Thoát khỏi Hà Nội & Paper-Doll (GĐ32–GĐ34)**: 8 NPC Hà Nội 1993 (trao đổi nhu yếu phẩm, chiêu mộ đồng hành đi theo/canh căn cứ, nhóm cướp sau Ngày 7), nhiệm vụ 4 giai đoạn sửa đài phát thanh & phòng thủ bãi đáp trực thăng sơ tán + 4 chế độ thử thách, hiển thị trang phục/balo Paper-Doll trực tiếp trên nhân vật, 5 nghề zombie Hà Nội với loot đặc trưng và âm thanh Web Audio định hướng trái/phải (`StereoPannerNode`).
- **Hà Nội Đa Quận tỉ lệ 1:1 (GĐ35)**: mở rộng dữ liệu OpenStreetMap thật sang **Phố Cổ – Hồ Gươm** (10.865 nhà, 1.672 đường, 2.462 POI) và **Ga Hà Nội – Lê Duẩn** (3.011 nhà, 1.751 đường, 1.219 POI) nối với **Hoàng Cầu – Đống Đa** qua các cổng chuyển vùng trên trục đường biên giới thật (`Phố Tây Sơn`, `Đường La Thành`, `Phố Tràng Thi`, `Phố Khâm Thiên`...), giữ nguyên nhân vật/túi đồ/kỹ năng và sương mù khám phá từng quận.
- **Co-op 2–4 người chơi (GĐ36)**: tạo/vào phòng mã 4 ký tự ngay từ Menu (`Co-op 2–4`), đồng bộ vị trí, máu, hướng nhìn, băng bó sơ cứu đồng đội ở cự ly gần và chat nhanh chiến thuật; tự động chạy qua Cloudflare Durable Objects (`worker/wrangler.coop.jsonc`) hoặc fallback đa tab (`BroadcastChannel`) khi chơi thử cục bộ mà không ảnh hưởng chế độ chơi đơn.

### Đại Bản Cập Nhật: Mùa Bão Bắc Bộ & Thành Trì Hà Nội 1993 (GĐ37–GĐ40)
- **Thành Trì Sống & Phòng Thủ Căn Cứ (GĐ37)**: cắm cờ tuyên bố bất kỳ tòa nhà thật nào thành Thành trì (ngăn zombie hồi sinh trong bán kính 28 m), phân công việc cho NPC chiêu mộ (Đi theo bảo vệ, Canh gác căn cứ, Chăm vườn & nước, Trực Y tế, Gia cố cửa ván) và đặt bẫy vòng ngoài (**Chông tre vót nhọn**, **Hàng rào kẽm gai**, **Chuông lon sữa Ông Thọ**).
- **Siêu Bão Bắc Bộ & Ngập Úng Phố Hà Nội (GĐ38)**: chu kỳ bão đổ bộ kèm tia chớp sáng đêm và ngập úng theo vùng trũng ven hồ/đường lớn; lội nước sâu làm chậm bước đi, xe máy Cub 81 / Minsk bị sặc bô chết máy ở đoạn ngập ≥ 35 cm (trong khi xe đạp Phượng Hoàng và **Xuồng cao su** vượt ngập an toàn).
- **Hầm Trú Ẩn Thời Chiến 1972, Cống Ngầm & Huyết Thanh Knox (GĐ39)**: nắp hầm bê tông B52 dưới sân khu tập thể/trường học để trú bão & hồi thể lực, cặp nắp cống ngầm nối xuyên hai đầu quận để thoát vòng vây, và **Kho Hóa Nghiệm Dịch Tễ** chứa **Huyết thanh Knox** (chữa dứt điểm nếu tiêm trong 6 giờ vàng hoặc kéo dài mạng sống thêm 36 giờ).
- **Đêm Công Thành 7 Ngày & 3 Biến Thể Zombie Đặc Biệt (GĐ40)**: mỗi 7 ngày từ 21:00 đến 05:00 sáng hôm sau (Ngày 7, 14, 21...), còi báo động hú gọi các đợt công thành thẳng vào Thành trì cùng 3 zombie đặc biệt: **Cơ động Giáp Chống Bạo Động** (chắn 75% sát thương trực diện, yếu khi đánh lén sau lưng), **Zombie Gào Thét** (rú vang kéo bầy 80 m) và **Xác Phòng Dịch Bạch Mai** (nổ đám khí hóa chất độc gây ho & cay mắt).

### Đại Tu Đồ Họa 2.5D Chuẩn Project Zomboid — 60 FPS Web & Mobile (GĐ41–GĐ43)
- **Kiến trúc, Đường sá & Ambient Occlusion (GĐ41)**: bóng tiếp xúc chân tường (AO), chân tường ẩm rêu, diềm mái đổ bóng, vân mái ngói/mái tôn sóng, bó vỉa bê tông hai bên đường lớn và sàn gạch bông ca-rô / đá mài terrazzo Hà Nội 1993 khi bước vào trong nhà.
- **Tầm nhìn FOV Đổ Bóng Tường & Đèn Pin Cắt Bóng (GĐ42)**: lớp bóng khuất tầm nhìn (zero-framebuffer, 60 FPS an toàn trên điện thoại HiDPI) phủ xám lạnh ngoài nón nhìn 110° và sau lưng tường nhà, tia đèn pin/đuốc bị tường gạch chặn bóng thật, cùng mặt đường nhựa ánh ướt khi mưa bão.
- **Bộ Sprite Atlas Isometric 2:1 (GĐ43)**: thay thế toàn bộ nội thất hộp màu (`furniture-iso.png`: giường chiếu cói/chăn con công, tủ lạnh Liên Xô, bếp gas, bàn trà, TV CRT có ăng-ten, tủ chạn, kệ sách...) và đồ phố/căn cứ (`props-iso.png`: quán trà đá bạt sọc, ghế đá, cột đèn đường, bảng tin tổ dân phố, thùng gỗ nan chéo Zomboid, thùng mưa, máy phát điện) bằng sprite atlas zero-GC pool.
- **Texture Vẽ Tay Thật & Bộ Cache Chunk 60 FPS (GĐ44)**: thay toàn bộ nền cỏ, nhựa đường, vỉa hè, mặt hồ, tường vôi tróc gạch, mái ngói đỏ & mái bê tông phẳng bằng **8 texture vẽ tay liền mạch chuẩn Project Zomboid** (`public/assets/textures/tex-*.png`) kết hợp **Chunked Terrain Cache 512×512** (`TerrainChunkManager`) và **Per-Building Painted Texture Cache** (`BuildingTextureCache`) cùng bộ cây cổ thụ Hà Nội, quán trà đá, thùng gỗ & nội thất 1993 vẽ tay sắc nét.

## Điều khiển (chuẩn Project Zomboid B42)

| Nhóm | Phím |
|---|---|
| Di chuyển | WASD / mũi tên; Shift giữ = chạy; Alt = chạy nước rút; C = lén (toggle); Ctrl giữ = đi chậm |
| Chiến đấu | Chuột trái / J = đánh; Space = xô; chuột phải / Ctrl = ngắm; R = nạp đạn (ưu tiên: gỡ băng > sửa xe > nạp đạn); Q = hét |
| Tương tác | E = tương tác/mở cửa/cửa sổ/cầu thang/lên xe; F = phá đồ/đập-dọn kính/đổ-hút xăng; T = cốp xe; M = câu dây xe; Z = chắn cửa/cửa sổ; N = gỡ ván; O = hàn thép; G = cuốc đất; V = đào giun |
| Bảng | I / Tab = túi đồ; H = sức khỏe; L = kỹ năng; B = chế tạo; P = bản đồ giấy; 1/2 = ăn/uống nhanh |
| Hệ thống | Esc = tạm dừng/menu; lăn chuột = zoom; 0 = reset zoom; F9 = debug |

Phím cố định theo mẫu Zomboid, chưa đổi được trong game (xem màn "Điều khiển" trong Cài đặt).

### Cảm ứng (điện thoại/máy tính bảng)
Joystick ảo + nút CHẠY toggle + cụm ĐÁNH/TƯƠNG TÁC, hàng nhanh Ăn/Uống/Vũ khí/Lén, hàng panel Túi/Sức khỏe/Kỹ năng/Chế tạo/Tạm dừng, pills ngữ cảnh (chắn cửa, gỡ ván, đào luống, cốp, sửa, câu dây, hút xăng...), lái xe bằng joystick, kéo 1 ngón rê camera, pinch zoom 0,4–2,5. Nút chạm ≥44px, tôn trọng safe area (notch, thanh home). Màn dọc hiện prompt xoay máy.

## Cấu trúc code

```
src/
  main.ts            entry, cấu hình Phaser
  scenes/
    MenuScene.ts     menu, cài đặt, màn điều khiển
    CreationScene.ts tạo nhân vật (nghề, đặc điểm, ngoại hình)
    MapScene.ts      scene chính (map, HUD, tương tác) — file lớn
  zombies.ts         AI zombie, bầy, mật độ, respawn
  survival.ts        Máu/Đói/Khát/Mệt, thời gian
  inventory.ts       túi đồ, container loot
  crafting.ts        công thức chế tạo + xây dựng
  food.ts            nấu ăn, nông trại, câu cá
  medical.ts         thương tích, sơ cứu, nhiễm trùng
  skills.ts          kỹ năng, XP, hoảng sợ, lén lút
  weather.ts         thời tiết, thân nhiệt
  vehicles.ts        xe cộ
  firearms.ts        súng, đạn, kẹt súng
  helicopter.ts      sự kiện trực thăng
  alarms.ts          báo động nhà
  lootRespawn.ts     loot tự hồi
  corpses.ts         xác zombie, lục xác
  books.ts           sách kỹ năng
  electrical.ts      điện (câu dây, radio, máy phát)
  metalworking.ts    kim khí (hàn thép, hàn xe)
  fire.ts            lửa trại, molotov, đốt xác
  tailoring.ts       may vá
  trapping.ts        bẫy thú
  blocks.ts          14 block + dân số, chia zombie/loot
  worldcover.ts      phủ kín mặt đất
  surfacedetail.ts   chi tiết bề mặt
  windows.ts         cửa sổ (mở, đập/dọn kính, trèo, đóng ván)
  floors.ts          đa tầng, cầu thang, dây vải thoát hiểm
  vision.ts          nón tầm nhìn FOV, fog, ánh sáng động, sóng âm
  twowheel.ts        xe 2 bánh Hà Nội 1993 (xe đạp, Cub 81, Minsk)
  landmarks.ts       địa danh & loot đặc trưng Hà Nội 1993
  worldmap.ts        bản đồ giấy Hoàng Cầu & ghi chú bút chì
  safehouse.ts       nhà trú ẩn đóng ván & bản đồ ghi chú
  legacy.ts          thế giới chia sẻ khi chơi lại nhân vật mới
  sprites8.ts        sprite 8 hướng & zero-GC sprite pool
  touch.ts           điều khiển cảm ứng
  safearea.ts        safe area điện thoại
  controls.ts        bảng phím (single source of truth)
  uilayout.ts        layout HUD/panel
  audio.ts           âm thanh tổng hợp
  save.ts            save/load localStorage
scripts/
  check_all.mjs      chạy toàn bộ check (mỗi hệ thống có 1 check_*.mjs)
  osm-xml-to-map.py  OSM XML -> hoang-cau.json
  cut-blocks.py      cắt 14 block theo đường phố thật
```

## Check

Mỗi hệ thống có một check script riêng (`scripts/check_*.mjs`), nối vào `scripts/check_all.mjs`. Quy tắc: tính năng mới phải có check bao phủ logic mới + fail-on-old (check mới phải FAIL trên code cũ), không phá tính năng cũ.

## Game cũ

Mùa Nước Đen đã được lưu trữ ở nhánh + tag `archive/mua-nuoc-den` (commit `db4d28b`). Master hiện tại chỉ còn game mới này.
