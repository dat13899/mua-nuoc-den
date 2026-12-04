← [Mục 4](04-cau-truc-sprite-sheet.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 6 →](06-quy-tac-rieng-tung-loai.md)

# 5. Quy trình thiết kế một sprite (9 bước)

Làm theo thứ tự. Không nhảy bước.

1. **Brief một dòng:** là gì, ở đâu, cỡ trong thế giới (đơn vị), có tương tác không, cần những hoạt ảnh nào.
2. **Đo cỡ thật.** Tìm chỗ game vẽ nó (`grep drawSheetFrame` / `blit`), xem `drawW` bằng bao nhiêu đơn vị, rồi tính **khung vẽ** theo [mục 3](03-co-chuan.md). Ghi lại: "vẽ trên lưới N×N, cao M điểm ảnh".
3. **Silhouette.** Tô đặc một màu trên lưới đó. Cho người khác (hoặc chính mình sau 1 phút) nhìn: nhận ra là gì không? Chưa nhận ra thì sửa hình, **không** cứu bằng tô bóng.
4. **Khối và ánh sáng.** Chia vùng, mỗi vật liệu 3 tông, ánh sáng trên-trái, một điểm rim light. Chỗ nào quan trọng (mặt, tay, vũ khí) cho nhiều điểm ảnh hơn chỗ không quan trọng.
5. **Nhận diện.** Mỗi nhân vật có **một thứ đọc được ở cỡ thật** (khăn rằn, nón lá, cần câu, mái chèo...). Mặt: mắt rõ, có điểm sáng.
6. **Vẽ các khung hoạt ảnh** chính (key pose) trước, rồi mới thêm khung chuyển.
7. **Xuất sheet 64×64 thật** (không khối 2×2), đủ hàng theo JSON.
8. **Kiểm tra tự động:** `node scripts/check_sheet.cjs ...` và `node scripts/art_as_shown.cjs ...` phải `PASS`; `npx tsx scripts/audit_palette.ts`; `npm run build`.
9. **Kiểm tra trong game:** làm đủ ma trận ở **[mục 14.3](14-tich-hop-vao-game.md)** (giờ, thời tiết, nền, hướng, hoạt ảnh, trang bị, lớp phủ, độ phân giải), lưu ảnh vào `docs/art_tests/`. Đạt rồi mới đưa người dùng duyệt và commit.

## Mẹo vẽ cho đẹp (rút ra từ lần thử hero)

- **Dùng bản đồ điểm ảnh ASCII cho những phần quyết định "hồn" của nhân vật** (mặt, tóc, tay, vũ khí): mỗi ký tự là một điểm ảnh, mỗi chữ cái một màu. Dễ sửa từng điểm, dễ kiểm đối xứng. Thêm `assert` mọi hàng bằng nhau về độ dài.
- **Dùng code (hình chữ nhật, elip) cho phần lặp hoặc đơn giản** (thân, chân, nền). Vẽ cả mặt bằng elip sẽ ra mặt dẹt, mắt lờ mờ: lần thử đầu của hero chính là như vậy.
- **Chibi:** đầu chiếm ~45% chiều cao (22–24 điểm ảnh trên thân 52), thân hẹp hơn đầu, chân ngắn. Mắt 5×6 điểm ảnh (hàng mi đậm, tròng có hai điểm sáng). Chi tiết đầy đủ ở **[mục 13](13-thiet-ke-nhan-vat-co-gu.md)**.
- **Mặt đối xứng:** vẽ nửa trái rồi lật, **trừ** chỗ cố ý bất đối xứng (điểm sáng, nút khăn).
- **Tóc theo lọn:** chia 3 tông, mỗi lọn một đường sáng.
- **Đừng dùng ellipse cho thân người.** Dùng khối vuông bo góc 1 điểm ảnh, vai nghiêng, vạt áo loe ở gấu.
- **Đồ cầm tay vẽ tách lớp** nếu đổi theo trạng thái (súng). Gắn qua điểm `hand`.
