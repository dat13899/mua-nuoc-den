# POI redraw — brief + danh sách (nhóm 3, nhánh redraw-chars)

Không dùng bản cũ làm đối chiếu. Chỉ README + ảnh tham chiếu thật + số đo từ code.

## Danh sách POI tương tác được (bấm E) — từ code

### Nhóm A — lõi làng (village_props.ts / game.ts / trap_sprites.ts / sluice.ts / terrain.ts)
| # | POI | File vẽ mới | Khung (1px=1đv) | Trạng thái (mỗi trạng thái 1 khung) | Điểm nhấn ấm |
|---|---|---|---|---|---|
| A1 | Bếp lửa chung (campfire) | `prop_campfire.png` (sheet 8 khung, thay `public/assets/sheets/fx_campfire_sheet.png` — giữ tên sheet cũ, chỉ đổi nội dung) | 64×64 ×8 | lửa 4 khung loop (2 pha lửa × 2 pha than) + vòng đá + củi; bếp = cùng bếp lửa (game không có sprite bếp riêng, `atHearth()` dùng campfire) | lửa vàng cam |
| A2 | Giếng làng (well) | `prop_well.png` | 80×80 | mở (nước long lanh) / đậy nắp gỗ / đang múc (gầu hạ) | dây đỏ buộc cần vọt |
| A3 | Lu hứng nước mưa (rain jar) | `prop_rainjar.png` | 24×28 | rỗng / nửa / đầy (+ đuôi cá lóc ló lên khi có cá) | dải rồng men vàng |
| A4 | Đá mài (whetstone) | `prop_whetstone.png` | 32×24 | cùn / bén (lưỡi sáng) | — (đồ dùng, nhấn bằng lưỡi dao sáng) |
| A5 | Sạp hàng (stall) | `prop_stall.png` | 64×40 | có hàng / hết hàng | mái sọc đỏ-trắng |
| A6 | Lờ / nôm (fish trap) | `prop_fishtrap.png` | 40×40 | ngâm dưới nước (rỗng) / ngâm có cá (đuôi cá thò) / nhấc lên | dây đỏ buộc miệng |
| A7 | Rương chôn (cache) | `prop_cache.png` | 36×20 | đóng / mở / trống | khóa đồng + đai đồng |
| A8 | Mộ (grave) | `prop_grave.png` | 28×36 | thường / đã thắp nhang (khói + 3 que nhang đỏ) | dải vải đỏ trên bia |
| A9 | Cống (sluice) | `prop_sluice.png` | 56×72 | đóng / mở (cửa gỗ nâng, nước chảy) | tay quay sơn đỏ |
| A10 | Đèn lồng cột tre (lantern) | `prop_lantern.png` | 40×96 | tắt / sáng (lồng đỏ + nến) | lồng đỏ (chính là điểm nhấn) |
| A11 | Tủ thuốc (med cabinet, của Bà Tư — chỉ vẽ tủ, không vẽ người) | `prop_medcabinet.png` | 32×40 | — | chữ thập đỏ |
| A12 | Vó bè (lift net) | `prop_liftnet.png` | 120×80 | hạ / nhấc | phao đỏ |

### Nhóm B — POI sông / ngoài làng (poi_sprites.ts, renderPoi trong delta_render.ts)
| # | POI | File vẽ mới | Khung | Trạng thái | Điểm nhấn ấm |
|---|---|---|---|---|---|
| B1 | Cọc giấy / bảng tin (note post) | `prop_notepost.png` | 32×44 | chưa đọc (giấy trắng) / đã đọc (giấy ố) / bản bù nhìn (scarecrow) | đinh đỏ + mép giấy |
| B2 | Bia đá (stele) | `prop_stele.png` | 28×36 | — | rêu + vết nứt (không nhấn ấm — bia không bấm sáng) |
| B3 | Chai thư (bottle) | `prop_bottle.png` | 16×8 | — | nút chai vàng |
| B4 | Ghe chìm (sunken boat) | `prop_sunkenboat.png` | 92×24 | — | mũi ghe sơn đỏ + mắt ghe |
| B5 | Xuồng ba lá (skiff) | `prop_skiff.png` | 56×16 | — | mái chèo vàng |
| B6 | Xác ghe đắm (wreck boat) | `prop_wreckboat.png` | 92×28 | còn rương / đã vớt | rương đồng |
| B7 | Miếu đảo (islet shrine) | `prop_shrine.png` | 64×56 (vẽ 1:1, bỏ scale 0.75 cũ) | tắt / thắp (nến vàng trong khám) | sơn đỏ + ngói vàng |

BENCH / GAUGE (delta_chapters.ts): renderPoi không có case vẽ → không có sprite trong game, không vẽ.
SURVIVOR (Bà Tư / Chú Sáu): là NGƯỜI — nhóm 1, không vẽ.

### Nhóm C — POI sản xuất trong làng (village_props.ts, E để thu hoạch/dùng) — làm sau A+B
altar (bàn thờ Ông Địa), water temple (miếu nước), ong dia, fish rack (giàn phơi cá),
granary (vựa lúa), hen coop (chuồng gà), mam jar (lu mắm), kiln (lò gốm), herb garden,
salt field (ruộng muối), lotus pond (ao sen), salvage (đồ vớt), radio, hammock/swing
(đồ chơi trẻ em — E để chơi). ~14 POI, mỗi cái 1–3 khung.

## Quy tắc chung (README 6.4 + 13)
- 1px = 1 đơn vị thế giới. Neo giữa đáy. Không bake bóng chân / FX / ánh sáng.
- Sáng trên-trái, 4 tông/vật liệu, hue-shift (sáng ngả ấm, tối ngả lạnh), rim trên-trái,
  phản chiếu nước lạnh mép dưới-phải. Viền sel-out = tông tối nhất của vật liệu.
- Chỉ POI bấm được mới có điểm nhấn ấm (dây đỏ / nến / khóa đồng / ánh lửa), ≤10% diện tích.
- Chi tiết bề mặt: vân gỗ, thớ tre đan, vết rỉ, rêu. Cũ, có dấu vết sử dụng.
- Mỗi POI: silhouette tô đặc nhận ra ở 24px; chuyển xám vẫn nổi hơn nền; trạng thái phân biệt ngay.

## Bảng màu chung POI (tái dùng hex đã có trong code + palette hero v12)
Gỗ: #5a3f28 / #6a4a2a / #7a5a3a / #8a6a44 / #3a2410 / #241a12 (tối) / #c8a060 (sáng).
Tre: #c8a860 / #a8884a / #8a6a34 / #6a4a24.
Đá/gạch: #8a8a80 / #a8a898 / #5c5a52 / #7a7064 / #5a5248; gạch đỏ #8a3a26 / #a8322a / #c84a3a.
Sơn đỏ (điểm nhấn): #c8281e / #a8322a / #d84030; vàng đồng: #d9a441 / #e8c040 / #c9a24a.
Nước: #3a6a78 / #2a5a7a / #8ac0d0 / #141c2e (tối). Lửa: #ffb84d / #ffd27a / #ff9a4a / #d94a38.
Men lu nâu: #6a3a1e / #8a5a32 / #4a2a14 / #5a3018. Rêu: #5a7a4a / #3a5a2a / #5f8e40.
Vải/khăn: #ece4d2 / #e8dcc0 / #b9ad8c. Kim loại: #6a7074 / #8a9094 / #4a5054.
Tối nhất (viền): #262422 / #1c1612 / #141c2e. Không dùng #000000 / #ffffff.

## Ảnh tham chiếu (docs/art_tests/ref/ref-poi-*)
- well-a (giếng đá Chùa Bà Tam, Tracuudi): vành đá xám dày, gạch đỏ xoắn xuống sâu, rêu bám mép → lấy vành đá + gạch đỏ + rêu.
- well-b (Giếng Chăm cổ Hội An): miệng giếng tròn, gạch nâu đỏ xếp ngang, rêu xanh → lấy miệng giếng tối + nước phản chiếu.
- jar-a (khạp men nâu, rồng nổi, Vườn Nhà Gốm): thân bầu, men nâu bóng, rồng đắp nổi, nắp phẳng → lấy dáng bầu + dải rồng + nắp.
- jar-b (khạp 5 cỡ): men nâu hổ phách đậm nhạt, nắp → lấy tông men.
- trap-a (làng Thủ Sỹ, triptych): lờ tre hình nón dài, đan mắt cáo, buộc dây đỏ → lấy dáng nón + mắt đan + dây đỏ.
- trap-b (lờ phơi sân): bó lờ nón, tre vàng nâu → lấy màu tre + đai buộc giữa.
- shrine-a (miếu Thầy Ba Đức, Dân Việt): miếu trắng bong tróc, mái ngói, khám mở, lư hương sứ xanh → lấy khám mở + mái ngói cong + lư hương.
- shrine-b (miếu đỏ, Tuổi Trẻ): miếu gỗ sơn đỏ, vàng, bàn thờ trong khám → lấy sơn đỏ + vàng + đồ thờ.
- stall-a (chợ Huế): sạp rau xanh, mái che → lấy quầy gỗ + hàng rau + mái sọc.
- sluice-a (cống gỗ Quảng Nam): kết cấu gỗ chắn mương, ván gỗ ngang → lấy khung gỗ + cửa ván.
- fire-a (lửa trại vòng đá, Stockcake): vòng đá tròn, củi chụm, lửa vàng cam → lấy vòng đá + củi + lửa.
- boat-a (xuồng ba lá miền Tây): xuồng gỗ hẹp, người chèo → lấy dáng xuồng thon + ván + mái chèo.
