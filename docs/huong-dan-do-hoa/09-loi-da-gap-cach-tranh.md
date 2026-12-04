← [Mục 8](08-cong-cu-kiem-tra.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 10 →](10-giao-viec-cho-muse-ai.md)

# 9. Lỗi đã gặp, cách tránh

| Lỗi | Biểu hiện | Cách tránh |
|---|---|---|
| **Vẽ gấp đôi mật độ** (sheet 64 cao 52 điểm ảnh, `zoom(2)` + `blit(..., 1)`) | Đẹp trong PNG, nhoè và mất mắt trong game | [R1](02-quy-tac-vang.md), [R2](02-quy-tac-vang.md); chạy `art_as_shown` |
| **Lớp phủ cũ chồng lên sheet mới** | Vệt xanh như chiếc lá sau lưng (bó tre cũ vẽ bằng `fillRect`, can dầu, mái chèo) | Rà `Player.gear`, khăn Verlet, `renderGrime`, `renderMood`; tắt hoặc vẽ lại theo sheet mới |
| **Điểm neo, tay cầm viết cứng lệch với sheet mới** | Súng lệch tay | Sửa `finishHeroV11Sheet`, đồng bộ JSON |
| **Bake bóng chân, FX vào sheet** | Bóng đôi, lửa dính vào người | [R9](02-quy-tac-vang.md) |
| **Màu tối, cùng tông với nền** | Nhân vật chìm vào nền, ban đêm chỉ còn một mảng đen | [R8](02-quy-tac-vang.md); kiểm bằng ảnh xám và ảnh đêm |
| **Vẽ mặt bằng ellipse** | Mặt dẹt, mắt lờ mờ, không có thần thái | Dùng bản đồ ASCII cho mặt |
| **Chi tiết 0,5 điểm ảnh** | Nhiễu khi hiển thị | [R3](02-quy-tac-vang.md) |
| **Mỗi người một phong cách** | Lệch nhau giữa các đợt | [R11](02-quy-tac-vang.md): vẽ cả đợt, xếp chung một ảnh |
| **Đổi `SCENE_MUL` hay `pixelScale` mà không nhân lại ngưỡng chất lượng** | Nước, tia nắng, sao, ánh sáng đổi chất lượng ngoài ý muốn | Mọi ngưỡng tính theo điểm ảnh cảnh phải nhân `SCENE_MUL` (đã làm ở atmosphere, river_backdrop, water_renderer, lighting) |
| **Tích hợp mà không chụp đủ ma trận** | Lỗi lộ ra sau khi lên bản thật (súng lệch tay hướng N, lớp cũ đè, đêm chỉ còn mảng đen) | [Mục 14.3](14-tich-hop-vao-game.md): ma trận bắt buộc |
| **Đẹp trên nền xám, chìm trong game** | Nhân vật mất ở nền bùn, nước, ban đêm | Thử trên nền thật (13.5 bước 7) |
| **AI tự khen "đã đẹp"** | Nhiều đợt "x2 xong" mà vẫn xấu | [R12](02-quy-tac-vang.md): người dùng xem ảnh trong game mới là chuẩn |
| **Zombie không mắt mà đêm vẫn có mắt phát sáng** (BLINDER) | Mâu thuẫn: ban ngày bịt mắt, ban đêm vẽ 2 mắt sáng | Tắt `NIGHT_EYE_COLOR` cho loại không mắt; mắt đêm phải khớp với mặt ban ngày |
| **Đèn pin đêm phẳng trên nước** | Vệt sáng phẳng, không có chiều sâu | Gradient dốc dần + giảm alpha lõi (~-12%); xem ảnh trước/sau rồi quyết có siết thêm không |
| **Thanh máu quái đêm trắng chói như vệt UI** | Nhìn như vệt giao diện, không như máu quái | Giảm alpha (không làm mỏng — check G1-07 khóa dày 4px có chủ ý) |
| **Nhiều nhân vật có tên chung 1 sprite** (7/8 dân tên chung sprite nữ `npc_girl.png`) | Tên nam mang hình nữ trẻ, không nhận ra ai | Mỗi nhân vật có tên phải có sprite riêng (dáng + màu + đạo cụ khác nhau) |
