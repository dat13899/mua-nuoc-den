← [Mục 0](00-tom-tat-1-phut.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 2 →](02-quy-tac-vang.md)

# 1. Vì sao hình vẽ từng xấu dần (bài học, vẫn còn đúng)

## 1.1 Cơ chế

- Trước ngày 4/12/2026, cảnh vẽ vào khung **360×270** (1 điểm ảnh khung = 2 đơn vị thế giới), còn sprite thì vẽ ở **1 điểm ảnh = 1 đơn vị**. Khi đưa vào khung, mỗi khối 2×2 của hình gốc chỉ giữ 1 điểm ảnh (canvas thu nhỏ "láng giềng gần nhất"), bỏ 3. Mắt, điểm sáng, viền mảnh, răng, hoa văn 1 điểm ảnh biến mất hoặc vỡ thành nhiễu.
- Đó là lý do mọi lần "x2 thêm chi tiết" đều phí công: hình đẹp trong PNG nhưng game bỏ 3/4 điểm ảnh.
- **Đã sửa gốc bằng hướng B.** Nay cảnh là 1 điểm ảnh = 1 đơn vị và sprite 64×64 hiện nguyên vẹn. Quy tắc gốc vẫn giữ nguyên: **mật độ vẽ = mật độ hiển thị.** Nếu sau này ai đổi lại `SCENE_MUL` hay `pixelScale` thì mọi bảng cỡ trong tài liệu này phải tính lại.

## 1.2 Bằng chứng cũ (đo trong game trước khi sửa, khối 2×2 chứa chi tiết sẽ bị bỏ)

| Tài sản | Trước (khung 360×270) | Nay (khung 960×540) |
|---|---|---|
| hero v11 (`hero_v11.png`) | 85% bị bỏ | **1:1, không mất** |
| zombie Walker, Tank, Runner | 67 / 76 / 81% bị bỏ | 1:1 nếu vẽ ở 64 đơn vị |

Ảnh minh hoạ cách đọc (trái = hình gốc, phải = hình game hiển thị): `docs/art_tests/as_shown_v11.png`, `as_shown_zom_walker.png`.

## 1.3 Cái giá của hướng B (cần biết)

- Thế giới vẽ ở 2 đơn vị/điểm ảnh (tile nền, ruộng, cỏ, cây, nhà, nước) **to gấp đôi so với nhân vật**. Người chơi nhìn thấy nhân vật mịn hơn nền. Chấp nhận được, miễn nhân vật nổi. Về lâu dài, vẽ lại nền ở 1 đơn vị/điểm ảnh.
- Số điểm ảnh tăng ×4. Đo trên máy này: 2,6 ms mỗi khung vẽ (JS). Chưa đo máy yếu và điện thoại.
- Cài đặt Tầm nhìn (216–405) đã nhân `SCENE_MUL` nên diện tích thế giới nhìn thấy giữ nguyên.
- Màn không phải 1080 thì hệ số phóng lên màn không nguyên (ví dụ 1440p ×2,67), điểm ảnh hơi không đều. Chơi toàn màn hình 1080p là chuẩn.
