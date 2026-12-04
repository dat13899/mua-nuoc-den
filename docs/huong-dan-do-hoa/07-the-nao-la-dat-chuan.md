← [Mục 6](06-quy-tac-rieng-tung-loai.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 8 →](08-cong-cu-kiem-tra.md)

# 7. Thế nào là đạt chuẩn

Một sprite chỉ được coi là xong khi **đạt đủ** các điều sau. Mỗi điều đều kiểm được.

## 7.1 Tự động (không thương lượng)

- [ ] `node scripts/check_sheet.cjs <sheet.json> [cao]` trả `PASS` (không FAIL; mọi WARN có lý do).
- [ ] `node scripts/art_as_shown.cjs <sheet> <fw> <fh> <drawnWorldW>` trả `PASS` (tỉ lệ 1).
- [ ] `npx tsx scripts/audit_palette.ts` không báo thêm màu ngoài bảng.
- [ ] `npm run build` và `npm run check:fast` qua.
- [ ] Mọi khung cùng cỡ, chân đúng điểm neo (chồng các khung lên nhau: chân không trôi).
- [ ] JSON đủ `anchor`, `anims`, `hitFrame` (đòn đánh), `points`, và đã đồng bộ với `src/assets.ts`.

## 7.2 Bằng mắt (có ảnh làm chứng)

- [ ] **Silhouette tô đặc nhận ra được ở cỡ thật** (hình chụp thật, không phóng to).
- [ ] **Ảnh cắt từ `sceneCanvas` ban ngày**: mặt, mắt, vật đặc trưng còn thấy rõ.
- [ ] **Ảnh ban đêm, cạnh đèn lồng**: vẫn nhận ra nhân vật (mảng sáng ở mặt hoặc khăn, mắt quái phát sáng).
- [ ] **Chuyển ảnh sang xám**: nhân vật vẫn nổi hơn nền, quái nổi hơn dân làng.
- [ ] **Đặt cạnh dân làng và Người Chìm**: đúng tỉ lệ (người lớn ~52 đơn vị, cửa 28×60).
- [ ] **Hoạt ảnh**: xem vòng đi, vòng đứng ở tốc độ thật; chân không trượt, khép kín mượt.
- [ ] Lật gương (hướng W) vẫn hợp lý.
- [ ] Hình có "hồn": nhìn là biết nhân vật đang nghĩ gì, đồ vật đã được ai dùng.

## 7.3 Ma trận kiểm trong game

Làm đủ **[mục 14.3](14-tich-hop-vao-game.md)** (giờ, thời tiết, nền, hướng, hoạt ảnh, trang bị, lớp phủ, độ phân giải, tầm nhìn). Đây là điều kiện để nói "không lỗi hiển thị".

## 7.4 Bằng chứng nộp kèm commit

- Ảnh so sánh trước/sau (cắt từ `sceneCanvas`, cả ngày lẫn đêm) lưu trong `docs/art_tests/`.
- Dòng lệnh `art_as_shown` đã chạy và kết quả.
- **Người dùng xem ảnh và đồng ý** rồi mới thay sheet trong game.
