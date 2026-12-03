# Brief — Hero v12 (64×64, 1 px = 1 đơn vị, SCENE_MUL=2, cảnh 960×540)

1. Tính cách (1 câu): Cô gái trẻ miền Tây gan lì, nhanh nhẹn, quen sông nước, giấu nỗi sợ sau nụ cười — tay cầm dao rựa vẫn khéo như tay chèo xuồng.
2. Câu chuyện màu: chàm `#46587e` (áo bà ba) + kem `#e6d6b0` (áo lót/khăn sáng) + da ấm `#c98e5c`; điểm nhấn đỏ gạch `#8a3a26` (khăn rằn + nút áo, ≤10% diện tích).
3. Đọc được ở cỡ nhỏ: khăn rằn đỏ–trắng quấn đầu, nút khăn lệch một bên + đuôi khăn bay; túi da hông phải + dây đeo chéo ngực.
4. Tham chiếu (lưu ở `docs/art_tests/ref/`, chỉ lấy ý — KHÔNG sao chép):
   - `ref-style.png` — Eastward, top-down (soulbound.game): lấy cách nhân vật nhỏ vẫn đọc được giữa thế giới chi tiết — viền sáng ấm trên nền tối, mảng màu phẳng lớn, ít chi tiết nhỏ.
   - `ref-costume.png` — áo bà ba + khăn rằn + nón lá thật (bbcosplay.com): lấy dáng áo suông rộng, cách thắt khăn rằn caro đen–trắng trước ngực có tua rua, nón lá cầm tay.
   - `ref-color.png` — hoàng hôn mùa nước nổi (tinnhanhchungkhoan.vn): lấy ánh sáng — viền ấm trên–trái, mặt nước tối lạnh dưới–phải, điểm nhấn bão hòa nhỏ (áo đỏ/vàng/lục) nổi trên nền tối.
5. Nền đặt nhân vật: xanh lục (cỏ/ruộng), nâu bùn, nước xanh đen, đêm tối — nổi nhờ mặt + áo kem sáng, khăn đỏ nhấn, viền sel-out tối của áo chàm; ban đêm vẫn đọc được nhờ mảng sáng mặt/khăn.
6. Nhân dạng giữ từ hero v11 (đã duyệt): khăn rằn quấn đầu, áo bà ba chàm/kem, dây đeo túi chéo ngực, túi da hông phải, sẹo nhỏ má trái, chân trần; v12 chỉ làm mới theo README mục 13 (silhouette rõ hơn, chiều sâu chồng lớp, chuyển động phụ trễ nhịp).
7. Cỡ: lưới 64×64 thật, cao ~52 px, đầu 22–24 px, neo (32, 61); mắt 5×6, hai điểm sáng; hướng S/E/N vẽ riêng.
8. Quy trình: thumbnail silhouette 24×24 (bước 1, 10 phương án) → user chọn 2 → key pose S 64×64 → mặt ASCII → E/N → idle/walk → check_sheet + art_as_shown → ma trận mục 14.3.
9. Không: bake bóng chân/FX, đen/trắng tuyền, viền đen dày đều, màu ngoài bảng, đổi SCENE_MUL.
10. Trạng thái: bước 0–1 xong, DỪNG chờ user chọn 2 thumbnail trước khi vẽ tiếp.

Nguồn ảnh tham chiếu:
- ref-style: https://soulbound.game/blog/top-30-pixel-art-games-of-all-time/ (ảnh Eastward)
- ref-costume: https://bbcosplay.com/news/nhung-dieu-ban-can-ve-trang-phuc-truyen-thong-viet-nam-3271
- ref-color: https://m.tinnhanhchungkhoan.vn/ve-dep-mien-tay-mua-nuoc-noi-post221406.html
