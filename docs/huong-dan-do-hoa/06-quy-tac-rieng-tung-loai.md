← [Mục 5](05-quy-trinh-thiet-ke-sprite.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 7 →](07-the-nao-la-dat-chuan.md)

# 6. Quy tắc riêng từng loại

## 6.1 Nhân vật chính (hero)

- 3 hướng (S, E, N), đủ hoạt ảnh bắt buộc ([mục 4.3](04-cau-truc-sprite-sheet.md)). Vũ khí do game vẽ qua điểm `hand`, không bake vào sheet.
- Nhân vật đại diện cho người chơi nên **đẹp và dễ nhận nhất trong cảnh**: tông chàm của áo bà ba, khăn rằn đen trắng, mặt sáng.
- Đồ đeo (túi, dao rựa) chỉ vẽ nếu **thật sự là một phần của nhân vật** trong mọi hoạt ảnh. Đồ thay đổi (bó tre, can dầu) do game vẽ phía sau, và phải tắt khi dùng sheet mới (đã có cờ `heroV11` trong `player.ts`; sheet mới phải tự xử lý lớp phủ cũ, xem [mục 9](09-loi-da-gap-cach-tranh.md)).
- Hero là việc làm đầu tiên: vẽ 64×64 thật theo **[mục 13](13-thiet-ke-nhan-vat-co-gu.md)** (có gu, nhiều chi tiết, có chiều sâu) rồi tích hợp theo **[mục 14](14-tich-hop-vao-game.md)**. `docs/art_tests/hero_native.cjs` là bản thử của hướng A cũ (32×32 nhân đôi): chỉ giữ để tham khảo cách dùng bản đồ ASCII và viền, **không dùng làm khuôn cỡ**.
- 3 hướng vẽ riêng (S, E, N), không xoay một hình. Mỗi hướng có chi tiết riêng (N: gáy, nút khăn, lưng áo).

## 6.2 NPC

- **Đám đông** (dân làng đi lại): một hướng E, lật gương, idle ×2 + walk ×4. Mỗi **vai trò** có một món đặc trưng đọc được ở cỡ thật: nón lá (nông dân), lưới (ngư dân), đòn gánh (bán rong), gậy (người già).
- **NPC có thoại** (Bà Ngoại, người lạ, thầy bói): 3 hướng, thêm `talk` và `wave`.
- **Trẻ em** thấp hơn (~38 điểm ảnh, bảng [mục 3](03-co-chuan.md)), đầu to hơn.
- Giữ **4 dáng người** (trẻ, thanh, trung niên, già) và **kho bộ phận** (tóc, mũ, áo, vật cầm) để tổ hợp, đừng vẽ từng người từ đầu.
- Không vẽ NPC đẹp hơn hero: hero luôn nổi nhất trong cảnh.

## 6.3 Người Chìm (zombie)

- **Mỗi loại một silhouette riêng** đọc được ở cỡ thật trong 0,3 giây (to và vai rộng: Tank; gầy dài: Runner; phình bụng: Exploder; thấp bò: Crawler...). Tô đặc một màu và so các loại cạnh nhau: không được trùng.
- **Ghê, không dễ thương.** Da xám xanh, mắt phát sáng (dùng `fx`), nét mặt méo. Dùng cùng khung và neo với hero để đứng cạnh nhau hợp tỉ lệ, nhưng tương phản hơn một bậc về độ tối.
- **Mắt và răng đọc được ở cỡ thật** (đây chính là phần đang bị mất): mắt 2×2 điểm ảnh sáng, hàm có 3–4 điểm ảnh răng.
- Đòn đánh: ≥ 2 khung lấy đà, khung trúng rõ.
- **Affix, relic, chapterSkin** phủ lên bằng sheet riêng **cùng cỡ khung và cùng điểm neo** với sheet gốc. Đổi cỡ khung thì phải đổi cả 56 sheet `affix_*`.
- Bố cục hiện tại: 5 khung (idle ×2, đi ×2, tấn công ×1). Nên thêm hurt, die, emerge như bảng ở [mục 4.3](04-cau-truc-sprite-sheet.md).

## 6.4 POI / đồ vật

- **Hình dạng riêng biệt:** mỗi POI một silhouette không trùng với cây, nhà hay đá xung quanh.
- **Chỉ POI bấm được mới có điểm nhấn ấm** (dây đỏ, nến, khoá đồng, ánh lửa). Đồ trang trí thì không. Nhờ vậy người chơi nhìn ra ngay chỗ cần bấm.
- **Mỗi trạng thái là một khung:** lờ (rỗng / có cá), rương (đóng / mở / trống), mộ (thường / đã thắp nhang), cống (đóng / mở), miếu (tắt / thắp), bếp (tắt / cháy).
- **Ánh sáng là lớp riêng:** lửa, nến, đèn vẽ bằng `fx` hoặc quầng sáng sau pass ánh sáng, không bake vào màu vật.
- **Điểm neo ở giữa đáy.** Nước che chân do game cắt bằng mặt nạ nước, đừng vẽ bản "ngập".
- Cỡ lấy theo thế giới, vẽ 1 điểm = 1 đơn vị ([R15](02-quy-tac-vang.md)): thùng dầu ~24 điểm ảnh, rương ~32, miếu 64–96. Khung vẽ tối thiểu 64×64, vật lớn thì khung lớn theo [mục 15.1](15-ve-map-va-vat-lon.md).
- Chi tiết bề mặt hợp với vật: vân gỗ, thớ tre đan, vết rỉ, rêu. **Cũ và có dấu vết sử dụng** là thứ làm đồ vật "sống".
