← [Mục 11](11-cac-loi-do-hoa-con-lai.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 13 →](13-thiet-ke-nhan-vat-co-gu.md)

# 12. Hai hướng sửa (đã chọn B)

> **QUYẾT ĐỊNH (4/12/2026): chọn B.** Chủ dự án muốn nhân vật giữ đủ 64×64 để có chi tiết và chiều sâu. Đã bật `SCENE_MUL = 2` trong `src/camera.ts`: cảnh 960×540 trên màn 16:9 (720×540 trên 4:3), 1 điểm ảnh cảnh = 1 đơn vị thế giới, nên mọi sprite vẽ 1 điểm = 1 đơn vị (hero 64×64, zombie, NPC, các bake `zoom(2)`) hiện 1:1. Màn 1080p chia đúng ×2. Đã dò: thời gian vẽ 2,6 ms. [Mục 11](11-cac-loi-do-hoa-con-lai.md) vì thế đổi nghĩa: sprite vẽ ở 1 điểm = 1 đơn vị là **đúng chuẩn**; thứ cần soát lại là đồ vẽ ở 2 đơn vị/điểm (nền, tile, cỏ, nước) trông thô hơn nhân vật. Cỡ chuẩn nhân vật: vẽ 64×64 thật, cao ~52 điểm.

Phát hiện quan trọng nhất của kiểm kê: **mọi thứ đã được vẽ ở 1 điểm ảnh = 1 đơn vị (khoảng 270 hàm bake và ~100 sheet), chỉ có camera là hiển thị ở 1 điểm ảnh = 2 đơn vị.** Nghĩa là toàn bộ công sức "x2" đã vẽ cho một độ phân giải mà game không có.

## Hướng A: vẽ lại theo cỡ hiển thị (360×270)

- Mỗi sprite vẽ lại ở nửa mật độ theo [mục 3](03-co-chuan.md) (hero, zombie, NPC, POI, thú, FX).
- Không đụng engine, mỗi nhóm kiểm được bằng `art_as_shown.cjs`, đã chứng minh trên hero.
- Trần chi tiết: người cao ~28 điểm ảnh, đầu ~13 điểm ảnh.
- Việc lớn: ~270 bake và ~100 sheet phải vẽ lại. Thứ tự gợi ý: hero → Người Chìm → NPC → POI và đồ vật → thú và cây → FX.

## Hướng B: nâng độ phân giải cảnh lên 720×540 (`camera.pixelScale = 1`, `baseVirtualHeight = 540`)

- Mọi thứ đã vẽ ở 1 đơn vị/điểm ảnh **hiển thị nguyên vẹn mà không phải vẽ lại**: đúng thứ "x2" đã làm.
- **Đã thử trong game (4/12, bằng cách đặt `pixelScale = 1`, `baseVirtualHeight = 540` rồi gọi `resizeCanvas()`):**
  - Hero v11 (64×64, cao ~52 điểm ảnh) hiển thị **đúng như bản vẽ**, giữ mắt, khăn, túi (so sánh cắt từ `sceneCanvas` với PNG).
  - Thời gian vẽ phía JS gần như không đổi: 2,94 ms ở 360×270 so với 2,75 ms ở 720×540 (máy này, sau khi đã bake xong). Chưa đo GPU và máy yếu.
  - HUD vẫn đúng vị trí. Đám nhiễu đen che nhân vật thấy ở hai lần thử đầu **không tái hiện được** ở 3 vị trí khác (bãi trống, ruộng, cỏ cao); chưa rõ nguyên nhân, có thể là hiệu ứng thoáng qua.
- Rủi ro còn lại: (1) những thứ vẽ ở 2 đơn vị/điểm ảnh (nền, tile, cỏ, cây, nhà, nước) sẽ to gấp đôi so với nhân vật, tức là **nhân vật mịn hơn thế giới** (nhìn thấy rõ ở ảnh thử: nền ruộng thô hơn nhân vật); (2) cài đặt Tầm nhìn (216/270/324/405) đang tính theo điểm ảnh cảnh, phải nhân đôi; (3) chưa rà bóng đổ, ánh sáng, nước, bóng phản chiếu ở độ phân giải mới; (4) số điểm ảnh tăng ×4, cần đo trên máy yếu và điện thoại.
- Nếu chạy được thì tiết kiệm nhiều nhất: toàn bộ ~270 bake và ~100 sheet đã vẽ ở 1 đơn vị/điểm ảnh hiện ra nguyên vẹn.

## Việc tiếp theo (sau khi chọn B)

1. **Duyệt các cảnh ở độ phân giải mới** (đêm, mưa, bóng đổ, nước phản chiếu, 4 mức Tầm nhìn, 16:9) và sửa lỗi vỡ nếu có.
2. **Vẽ lại hero 64×64** theo [mục 13](13-thiet-ke-nhan-vat-co-gu.md), tích hợp theo [mục 14](14-tich-hop-vao-game.md).
3. **Đưa các ngoại lệ tỉ lệ lẻ về 1:1** (dân làng, lính gác, `fx_campfire`, súng xoay), sửa co giãn lẻ ([mục 11.2](11-cac-loi-do-hoa-con-lai.md)).
4. Rà từng loại zombie và NPC: còn đọc được ở 1:1 không, vẽ lại cái nào kém. Dùng cùng quy trình [mục 13](13-thiet-ke-nhan-vat-co-gu.md)–[14](14-tich-hop-vao-game.md).
5. Về lâu dài, vẽ lại nền, tile, cỏ, nước ở 1 đơn vị/điểm ảnh để đồng bộ độ mịn với nhân vật.
