← [Mục 9](09-loi-da-gap-cach-tranh.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 11 →](11-cac-loi-do-hoa-con-lai.md)

# 10. Giao việc cho Muse AI (mẫu lời nhắc)

Dán nguyên đoạn dưới đây, thay phần trong ngoặc:

```text
Vẽ sprite sheet cho [tên] theo [mục 13 (thiết kế)](13-thiet-ke-nhan-vat-co-gu.md) và [mục 14 (tích hợp)](14-tich-hop-vao-game.md).

Bắt buộc, theo thứ tự:
0. Viết trước (không quá 10 dòng): tính cách một câu; 3 màu chính + 1 điểm nhấn; một thứ đọc được ở cỡ nhỏ; 3 ảnh tham chiếu và lấy gì từ mỗi ảnh. Đưa người dùng duyệt.
1. Cỡ: game đang vẽ ở 1 điểm ảnh = 1 đơn vị thế giới (cảnh 960x540). Sheet vẽ 64x64 thật, người cao ~52 điểm ảnh, đầu 22-24. KHÔNG vẽ 32x32 rồi nhân đôi. Neo (32, 61).
2. Thumbnail silhouette 24x24 (8-10 phương án), người dùng chọn 2, rồi key pose S 64x64.
3. Mặt bằng bản đồ ASCII (mắt 5x6, hai điểm sáng). Bảng màu 24-40 màu, đổi sắc theo tông, một điểm nhấn <= 10%. Không đen/trắng tuyền, không viền đen dày.
4. Vẽ riêng S, E, N; rồi idle, walk, các hoạt ảnh khác. Chuyển động phụ (khăn, tóc, túi) trễ một nhịp.
5. Chạy: node scripts/check_sheet.cjs <json> 52 (không FAIL) và node scripts/art_as_shown.cjs <sheet> 64 64 64 (PASS).
6. Nối vào game đủ danh sách ở [mục 14.2](14-tich-hop-vao-game.md) (assets.ts, player.ts, lớp phủ cũ, súng, chân dung).
7. Chụp đủ ma trận ở [mục 14.3](14-tich-hop-vao-game.md) (giờ, thời tiết, nền, hướng, hoạt ảnh, trang bị, độ phân giải), cắt từ sceneCanvas. Lưu vào docs/art_tests/[tên]/.
8. Dừng và để người dùng xem ảnh. Chưa được thay sheet trong game, chưa được báo xong.

Không được: bake bóng chân hay FX, thêm màu ngoài bảng, đổi SCENE_MUL, báo "đẹp" mà không có ảnh trong game.
```
