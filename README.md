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
- Nhân vật chính: sprite pixel art ninja (PixelLab, 8 hướng, đi/chạy/idle).
- Âm thanh tổng hợp bằng Web Audio (không file nhạc ngoài).
- Save/load bằng localStorage, autosave mỗi giờ trong game; chết là mất save (permadeath).

## Chạy và build

```bash
npm ci          # cài dependencies
npm run dev     # chạy local (Vite dev server)
npm run build   # tsc + vite build -> dist/
node scripts/check_all.mjs   # chạy toàn bộ check script, phải ra "ALL PHASE CHECKS PASSED"
```

Push lên `master` → GitHub Actions tự build (`npm ci` → `npm run build`) và deploy bằng Wrangler lên https://game.btdat.io.vn/.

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
- **22 công thức** (14 chế tạo + 8 xây dựng): chắn cửa tối đa 4 ván, hàn tấm thép lên cửa, xây tile 1×1 m, lửa trại, molotov, lều...
- Trồng 4 loại cây, câu cá, hái lượm, nấu ăn (bếp + công thức), bẫy thú (dây/lồng, chuột/chim/thỏ/sóc).
- Xe: 4 loại, 48 xe trên map, lái/cốp/sửa/hút xăng/câu dây; 4 trạm xăng thật từ POI OSM.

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

## Điều khiển (chuẩn Project Zomboid B42)

| Nhóm | Phím |
|---|---|
| Di chuyển | WASD / mũi tên; Shift giữ = chạy; Alt = chạy nước rút; C = lén (toggle); Ctrl giữ = đi chậm |
| Chiến đấu | Chuột trái / J = đánh; Space = xô; chuột phải / Ctrl = ngắm; R = nạp đạn (ưu tiên: gỡ băng > sửa xe > nạp đạn); Q = hét |
| Tương tác | E = tương tác/mở cửa/lên xe; F = phá đồ/hút xăng; T = cốp xe; Z = chắn cửa; N = gỡ ván; O = hàn thép; G = cuốc đất; V = đào giun |
| Bảng | I / Tab = túi đồ; H = sức khỏe; L = kỹ năng; B = chế tạo; M = bản đồ; 1/2 = ăn/uống nhanh |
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
