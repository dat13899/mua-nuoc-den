← [Mục 1](01-vi-sao-hinh-ve-xau-dan.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 3 →](03-co-chuan.md)

# 2. Quy tắc vàng

| # | Quy tắc | Vì sao |
|---|---|---|
| R1 | **Vẽ đúng cỡ hiển thị**: số điểm ảnh sprite = số đơn vị thế giới sprite chiếm (1 điểm = 1 đơn vị). Công thức: `tỉ lệ = drawW / frameW`, phải bằng 1. | Tránh thu phóng làm mất hoặc nhoè điểm ảnh |
| R2 | **Kiểm tra bằng thứ game thực sự hiển thị**, không phải file PNG: `check_sheet.cjs`, `art_as_shown.cjs` và ảnh cắt từ `sceneCanvas` ([mục 8](08-cong-cu-kiem-tra.md), [14](14-tich-hop-vao-game.md)). | PNG đẹp ≠ game đẹp |
| R3 | **Mỗi chi tiết ≥ 1 điểm ảnh, không có điểm mồ côi** (điểm đứng lẻ không dính điểm nào, trừ lấp lánh có chủ ý). | Nhiễu |
| R4 | **Silhouette trước, chi tiết sau.** Tô đặc một màu, thu nhỏ còn 24 điểm ảnh: phải nhận ra là gì trong 0,3 giây. | Cảnh đông, người chơi không có thời gian ngắm |
| R5 | **Một hướng sáng: trên-trái.** Mỗi vật liệu 4 tông (tối / giữa / sáng / điểm sáng), đổi **sắc** theo tông (sáng ngả ấm, tối ngả lạnh), rim light ở mép trên-trái, thêm ánh phản chiếu nước lạnh nhẹ ở mép dưới-phải. | Cho khối và chiều sâu |
| R6 | **Viền chọn lọc (sel-out):** viền ngoài dùng tông tối nhất của chính vật liệu (không đen tuyền), viền trong dùng tông tối vừa, chỗ đón sáng bỏ viền. Nền, nước, tile không có viền. | Tách nhân vật khỏi nền mà không nặng nề |
| R7 | **Bảng màu có chủ ý:** mỗi nhân vật 24–40 màu (tối đa 64), chia theo vật liệu. Lấy từ `src/style_ref.ts`, `SHADE_TABLE`; `scripts/audit_palette.ts` khoá số màu. Muốn thêm màu: khai báo vào bảng. | Thống nhất, tránh vá víu |
| R8 | **Tương phản: nhân vật và quái là thứ nổi nhất trên màn hình.** Nền chìm hơn, đồ trang trí nhạt hơn. Ban đêm game tối đi nhiều, nên cần mảng sáng riêng (mặt, khăn, mắt phát sáng). | Đọc được cả ngày lẫn đêm |
| R9 | **Không bake bóng chân và hiệu ứng** (lửa, chớp nòng, vệt chém, máu bắn). Game tự vẽ bóng (`footShadow`) và FX. Điểm phát sáng (mắt, than, nến) đánh dấu bằng `fx` để không bị viền. | Linh hoạt, không bị vẽ đôi |
| R10 | **Mọi khung cùng cỡ, chân đứng đúng một điểm neo.** Không có nét nào chạm mép khung. | Khi đổi khung người không bị trượt, không bị cắt |
| R11 | **Vẽ cả một đợt biến thể cùng lúc, xếp cạnh nhau** (6 kiểu nhà, 8 POI, 20 zombie). | Tránh lệch phong cách |
| R12 | **Người duyệt cuối là người dùng**, nhìn ảnh chụp trong game. AI không tự chấm "đẹp". | AI chấm đúng kỹ thuật nhưng không chấm được cảm xúc |
| R13 | **Có tham chiếu trước khi vẽ:** một bảng 3–5 ảnh tham chiếu (phong cách, dáng, màu) và một câu mô tả tính cách nhân vật. Không có thì không vẽ. | Gu thẩm mĩ cần đích đến; vẽ không đích sẽ ra "trung bình" |
| R14 | **Một điểm nhấn màu bão hoà duy nhất** (≤ 10% diện tích), phần còn lại giảm bão hoà. | Nhân vật có bản sắc và nổi lên khỏi nền |
| R15 | **Khung vẽ tối thiểu 64 điểm ảnh; vật càng lớn khung càng cao** (128, 192, 256...) vẫn ở 1 điểm = 1 đơn vị, để mật độ chi tiết trên mỗi đơn vị diện tích không đổi. Không bao giờ vẽ vật lớn bằng khối to hơn. Chi tiết ở [mục 15](15-ve-map-va-vat-lon.md). | Vật lớn mà ít điểm ảnh thì trông trống, thô, lệch hẳn nhân vật |
