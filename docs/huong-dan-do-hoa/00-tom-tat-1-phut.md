[Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 1 →](01-vi-sao-hinh-ve-xau-dan.md)

# 0. Tóm tắt 1 phút

**Quyết định đã chốt (4/12/2026): hướng B.** Cảnh game dựng ở **960×540** (hằng `SCENE_MUL = 2` trong `src/camera.ts`; cửa sổ 4:3 thì 720×540). **1 điểm ảnh của cảnh = 1 đơn vị thế giới**, nên sprite vẽ ở 1 điểm ảnh = 1 đơn vị hiện ra **đúng từng điểm ảnh**. Màn hình 1080p chia đúng ×2 (mỗi điểm ảnh game thành khối 2×2 trên màn).

1. **Nhân vật vẽ thật trên lưới 64×64**, cao khoảng **52 điểm ảnh**, đầu khoảng 22–24 điểm ảnh. Không còn vẽ 32×32 rồi nhân đôi (hướng A đã bị bỏ). Mắt, khăn, họa tiết 1 điểm ảnh đều hiện rõ.
2. **Chi tiết nhiều không có nghĩa là đẹp.** Đẹp đến từ hình khối dễ đọc, bảng màu có chủ ý, ánh sáng rõ và một điểm nhấn duy nhất. Đọc [mục 13](13-thiet-ke-nhan-vat-co-gu.md) trước khi vẽ.
3. **Mỗi chi tiết ≥ 1 điểm ảnh, mỗi điểm ảnh có chủ đích.** Không có nhiễu, không có điểm mồ côi, không có màu đen tuyền hay trắng tuyền.
4. **Chưa có ảnh chụp trong game thì chưa phải là xong.** File PNG đẹp chưa nói lên gì. Quy trình tích hợp và kiểm tra ở [mục 14](14-tich-hop-vao-game.md) là **bắt buộc**.
5. Hai công cụ bắt buộc chạy: `node scripts/check_sheet.cjs <sheet.json> [cao]` (cấu trúc sheet) và `node scripts/art_as_shown.cjs ...` (mật độ). Báo `FAIL` thì sửa, không bàn cãi.
6. **Cái còn thô là thế giới, không phải nhân vật:** nền, tile, cỏ, nước vẽ ở 2 đơn vị/điểm ảnh nên chunky hơn nhân vật. Nhân vật phải **nổi lên** khỏi nền nhờ tương phản ([R8](02-quy-tac-vang.md)), không được hoà vào nền.
