← [Mục 12](12-hai-huong-sua.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 14 →](14-tich-hop-vao-game.md)

# 13. Thiết kế nhân vật có gu, sống động, có chiều sâu (64×64 thật)

Kỹ thuật đúng mà thiếu gu thì ra nhân vật "đúng nhưng nhạt". Mục này là phần việc của con mắt, làm **trước** khi mở trình vẽ.

## 13.1 Chốt đích đến (R13)

Viết ra trước khi vẽ, không quá 10 dòng:

1. **Tính cách trong một câu.** Ví dụ hero: "cô gái trẻ miền Tây gan lì, nhanh nhẹn, quen sông nước, giấu nỗi sợ sau nụ cười".
2. **Câu chuyện màu: 3 màu chính + 1 điểm nhấn** ([R14](02-quy-tac-vang.md)). Ví dụ hero: chàm (áo bà ba) + đen trắng (khăn rằn) + da ấm, điểm nhấn ngọc lam hoặc đỏ nhỏ ở sợi dây. Điểm nhấn ≤ 10% diện tích.
3. **Một thứ đọc được ở cỡ nhỏ** (khăn rằn, nón lá...). Người nhìn thấy nó là nhận ra ngay.
4. **Ba ảnh tham chiếu** về phong cách (ví dụ: sprite nhân vật top-down nhiều chi tiết như *Eastward*, *Moonlighter*, *Hyper Light Drifter*; ảnh thật về trang phục, đồ nghề, màu sắc miền Tây). Lưu vào `docs/art_tests/ref/`. Nêu rõ lấy gì từ mỗi ảnh (dáng, màu, hay cách đổ bóng), **không sao chép**.
5. **Không gian đặt nhân vật:** nền xanh lục, nâu bùn, nước ngả xanh đen, đêm tối. Nhân vật phải nổi lên trên cả bốn.

## 13.2 Hình khối (chibi có chiều sâu, không phải chibi phẳng)

- **Tỉ lệ:** đầu 22–24 điểm ảnh (khoảng 45% chiều cao 52), thân 14–16, chân 10–12. Vai hơi rộng hơn hông để dáng gọn.
- **Silhouette:** có ít nhất **hai chỗ nhô ra** ngoài thân (khăn, túi, tóc, dao) để hình có nhịp. Hình vuông trơn thì thêm, hình quá rườm rà thì bớt. Thử: thu còn 24 điểm ảnh, tô đặc đen, vẫn nhận ra.
- **Đầu là nơi dồn công sức:** mặt chiếm vùng nhiều chi tiết nhất. Mắt **5 rộng × 6 cao** (hàng mi đậm, tròng có hai điểm sáng: một lớn trên-trái, một nhỏ dưới-phải; lòng trắng ngả xám ấm, không trắng tuyền). Lông mày 3–4 điểm ảnh để có biểu cảm. Mũi chỉ 1–2 điểm ảnh sáng. Miệng 4–6 điểm ảnh.
- **Nhìn thẳng (S), nhìn ngang (E), nhìn lên (N) là ba nhân vật khác nhau**, không phải một hình xoay. Hướng N thấy gáy, tóc, nút khăn, lưng áo: dồn chi tiết ở đó (nhân vật thấy nhiều nhất khi người chơi đi lên). Hướng E: đủ độ dày thân (6–8 điểm ảnh), tay trước che thân, tay sau tối hơn.
- **Chiều sâu bằng chồng lớp:** tóc sau tóc trước, tay xa tối hơn tay gần, khăn che một phần cổ áo, túi che hông. Mỗi lớp lùi lại tối hơn một bậc và bớt tương phản.
- **Co ngắn (foreshortening):** hướng S, cánh tay đưa ra trước ngắn lại, bàn tay to hơn một chút. Hướng N, đầu che nhiều thân hơn.

## 13.3 Màu và ánh sáng

- **Chuyển sắc theo tông (hue shifting):** vùng sáng ngả ấm (vàng cam), vùng tối ngả lạnh (tím chàm). Không chỉ làm tối hay sáng cùng một sắc.
- **Mỗi vật liệu 4 tông**, và chỉ dùng điểm sáng (tông 4) ở chỗ gồ cao nhất đón sáng trên-trái (đỉnh đầu, vai, đầu gối, mép khăn).
- **Da:** 4 tông ấm, má có một chấm hồng, dưới cằm và cổ ngả lạnh tối.
- **Vải:** nếp gấp bằng 1–2 đường tối ở khuỷu tay, thắt lưng, gấu; mép trên đón sáng một đường sáng. Họa tiết (khăn rằn caro, thêu) chỉ đặt ở vài nơi, đủ lớn để đọc (ô caro ≥ 2×2 điểm ảnh).
- **Kim loại, ướt, bóng:** một điểm sáng trắng ngà + một đường phản chiếu lạnh.
- **Ánh sáng môi trường:** viền sáng mỏng ấm ở mép trên-trái, một viền phản chiếu nước lạnh ở mép dưới-phải. Hai ánh này tạo cảm giác nhân vật "đứng trong không khí".
- **Không dùng:** đổ bóng kiểu gối (pillow shading: sáng ở giữa, tối ra viền), dải bậc màu đều (banding), phối nhiễu (dither) tràn lan. Dither chỉ dùng ở mảng lớn (áo, tóc) và chỉ 1 đường chuyển.
- **Thử độ tương phản:** chuyển ảnh sang xám. Đầu, tay, vật đặc trưng phải còn nổi. Nếu cả nhân vật cùng một mức xám thì đổi: mặt sáng hơn, thân tối hơn, hoặc ngược lại.
- **Viền sel-out ([R6](02-quy-tac-vang.md)):** viền ngoài màu tối nhất của vật liệu; mép đón sáng hạ viền xuống một bậc hoặc bỏ để nhân vật "phát sáng" nhẹ; giữa hai vật liệu dùng đường tối vừa thay vì viền.

## 13.4 Chuyển động làm nên cái "sống"

Số khung ít nên mọi khung phải có dụng ý.

1. **Thở khi đứng:** thân nhún 1 điểm ảnh theo nhịp chậm (idle 4 khung, 180–220 ms). Vai, đầu lệch pha 1 khung.
2. **Cá tính khi đứng:** thỉnh thoảng nhìn quanh, chớp mắt (khung mắt nhắm 1 khung, ngẫu nhiên 3–6 giây), phủi khăn.
3. **Đi:** 8 khung. Thân nhấp lên xuống 1–2 điểm ảnh (xuống nhất ở khung chạm đất), vai xoay ngược hông, tay đánh ngược chân. Chân không trượt.
4. **Chuyển động phụ trễ một nhịp:** khăn, tóc, túi, vạt áo đung đưa chậm hơn thân (overlap). Đây là thứ tạo "sống" nhất, tốn ít điểm ảnh nhất.
5. **Chuẩn bị trước, theo sau:** trước khi bắn hay vung dao, thân ngả ngược 1–2 điểm ảnh (anticipation); sau cú đánh thân đổ về phía trước rồi hồi lại (follow-through).
6. **Nén và giãn trong ngân sách điểm ảnh:** lúc nhảy hoặc lướt, thân giãn dài 2–3 điểm ảnh; lúc chạm đất, nén 2 điểm ảnh. **Không** dùng `ctx.scale` lẻ trong game ([mục 11.2](11-cac-loi-do-hoa-con-lai.md)); tự vẽ vào khung.
7. **Biểu cảm theo trạng thái:** bình thường, quyết tâm (mày chau, miệng mím) khi bắn, nhăn nhó khi bị đánh (hurt 1 khung), mệt (mắt nửa nhắm, vai thõng) khi máu thấp, hốt hoảng khi quái gần.
8. **Chết có trọng lượng:** 5 khung: giật, khuỵu, đổ, nằm, thả lỏng. Không biến mất ngay.

## 13.5 Cách vẽ (quy trình tay nghề)

1. **Thumbnail silhouette** ở 24×24: vẽ 8–10 phương án, chọn 2. Cho người dùng chọn.
2. **Key pose S ở 64×64**: chỉ tô khối ba tông (nền, giữa, tối), chưa họa tiết. Kiểm chiều cao ~52, đầu 22–24, chân đúng neo.
3. **Mặt** bằng bản đồ ASCII (mỗi ký tự một điểm ảnh, thêm `assert` đối xứng và độ dài hàng). Dồn thời gian ở đây.
4. **Bảng màu** theo mục 13.3, xếp thành dải màu từng vật liệu, dán vào ảnh tham chiếu xem có hợp không.
5. **Đổ khối và viền** ([R5](02-quy-tac-vang.md), [R6](02-quy-tac-vang.md)). Soát từng điểm ảnh: viền hai lớp, điểm mồ côi, bậc thang lệch (jaggies: đường chéo phải đều 1-1, 2-2, không xen 1-2-1).
6. **Hướng E và N**, vẽ riêng. Rồi **idle**, **walk**, tiếp theo là các hoạt ảnh khác. Luôn xem vòng lặp ở tốc độ thật.
7. **Thử trên nền thật:** đặt nhân vật lên ảnh chụp cảnh ban ngày, ban đêm, đứng cạnh dân làng và Người Chìm. Chưa nổi thì chỉnh màu và tương phản, đừng thêm chi tiết.
8. **Giảm trừ:** nhìn ở 100%, điểm ảnh nào bỏ đi mà nhân vật vẫn nhận ra thì bỏ. Mật độ chi tiết cao thì phải có chỗ nghỉ (mảng phẳng) để mắt đỡ rối.

## 13.6 Lỗi thẩm mĩ hay gặp

| Lỗi | Biểu hiện | Sửa |
|---|---|---|
| Nhiều chi tiết nhưng không có điểm nhìn | Mắt không biết nhìn đâu | Một vùng chi tiết nhất (mặt), các vùng khác giảm |
| Màu quá nhiều, quá bão hoà | Sặc sỡ, thiếu thống nhất | Giảm xuống 3 màu chính + 1 nhấn ([R14](02-quy-tac-vang.md)) |
| Tất cả cùng độ sáng | Phẳng khi chuyển xám | Đặt rõ vùng sáng nhất ở mặt, tối nhất ở chân |
| Tối quá, cùng tông nền | Ban đêm chỉ còn một mảng đen | [R8](02-quy-tac-vang.md), ánh viền, mảng sáng ở mặt |
| Thân vuông cứng đơ | Như hộp | Vai nghiêng, hông lệch, gấu loe, nhấp nhô khi đi |
| Mặt vô hồn | Mắt lờ mờ, không biểu cảm | Mắt 5×6 có hai điểm sáng, lông mày, miệng |
| Đối xứng tuyệt đối | Giả | Phá đối xứng: nút khăn, tóc xoã, một tay cầm đồ |
| Chi tiết lấy từ ảnh thật nhưng không đơn giản hoá | Rối | Giữ hình dáng, bỏ chi tiết dưới 2 điểm ảnh |
| Viền đen dày đều | Như hoạt hình rẻ tiền | Sel-out ([R6](02-quy-tac-vang.md)) |
| Dấu hiệu gameplay chỉ là đốm nhỏ (MENDER) | Dấu hồi máu là đốm xanh nhỏ, silhouette trùng Walker, không nhận ra để giết đầu | Dấu hiệu phải là 1 phần của silhouette (áo choàng rộng + túi thuốc to), đọc được ở 24px trong 0,3s |
| Đạo cụ lặp lại giữa các loại (nón lá ở 4 zombie) | Các loại nhìn giống nhau, không phân biệt được | Mỗi loại 1 đạo cụ riêng, không dùng chung 1 đạo cụ cho nhiều loại |
| Mắt đêm nhập thành 1 vạch | Hai mắt sáng dính thành 1 vạch ngang | Giữ 2 mắt tách riêng, khoảng cách đủ đọc ở cỡ nhỏ |
| Màu da chìm trên nền (da xanh lá trên nền sậy) | Quái mất trên nền, chỉ thấy mắt | Thử trên nền thật (13.5 bước 7); kiểm tương phản với nền game, không chỉ nền xám |
