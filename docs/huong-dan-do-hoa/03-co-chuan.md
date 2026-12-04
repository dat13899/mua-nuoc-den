← [Mục 2](02-quy-tac-vang.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 4 →](04-cau-truc-sprite-sheet.md)

# 3. Cỡ chuẩn (hướng B: 1 điểm ảnh = 1 đơn vị thế giới)

Đổi đơn vị: **khung vẽ = khung lưu = số đơn vị game vẽ ra.** Sheet vẽ ở độ phân giải thật, không còn khối 2×2.

| Loại | Chiều cao ngoài game | Khung (PNG) | Điểm neo (x, y) | Ghi chú |
|---|---|---|---|---|
| Hero | **~52 điểm ảnh** (đỉnh đầu y≈9, chân y≈61) | 64×64 | (32, 61) | đầu 22–24 điểm ảnh (chibi) |
| NPC người lớn | ~52 | 64×64 | (32, 61) | thấp hơn hero 2–4 điểm ảnh, kém nổi hơn |
| NPC trẻ em | ~38 | 64×64 | (32, 61) | đầu to hơn |
| Người Chìm thường | ~50 | 64×64 | (32, 61) | |
| Người Chìm to (Tank, Charger) | ~64 | 80×80 | (40, 77) | |
| Boss | tuỳ boss (so với `bossDrawScale`) | 128×128 (đang dùng) | chân giữa đáy | boss hiện đã vẽ 1:1 |
| Thú nhỏ (gà, vịt, cua...) | 12–24 | 32×32 | giữa đáy | |
| POI / đồ vật nhỏ (< 64) | cỡ thật trong thế giới (đơn vị) | **tối thiểu 64×64** (vật nhỏ hơn vẫn đặt trong khung 64, chừa lề) | giữa đáy | |
| Vật lớn (nhà, cây to, ghe, cầu, miếu) | cỡ thật (80–300 đơn vị) | **khung bằng cỡ thật + lề**: 128 / 192 / 256 | giữa đáy | cùng mật độ chi tiết như nhân vật, xem [mục 15](15-ve-map-va-vat-lon.md) |

Quy chiếu tỉ lệ để mọi thứ đặt cạnh nhau hợp lý: **người lớn ~52 đơn vị, trẻ em ~38, cửa nhà 28×60, mặt tiền nhà sàn 124.**

Một sheet **bắt buộc dùng đúng một mật độ** (không trộn khung 1×1 với khối 2×2 trong cùng một sheet).

## Ngoại lệ phải xử lý (nay đang lệch)

- **Dân làng** (`villagers.ts`, `drawPerson`) vẽ ở hệ số 64/52 ≈ 1,23 → điểm ảnh không đều. Phải đưa về 1:1.
- **Lính gác trên tháp** (vẽ 52 đơn vị từ khung 64) → phải 1:1.
- **`fx_campfire`** (64 → 40 đơn vị) và các FX vẽ ở tỉ lệ lẻ → phải 1:1 hoặc 2:1 đúng.
- **Bóng đổ, ánh sáng, nước phản chiếu** dựng ở độ phân giải thấp hơn cảnh (đã đặt ngưỡng nhân `SCENE_MUL`), nên mềm hơn sprite: đúng ý muốn, đừng cố làm sắc.
- **Zombie, NPC** nay hiện 1:1 nhưng được vẽ cho khung 360×270 cũ, nên cần rà từng loại có còn đọc được ([mục 11](11-cac-loi-do-hoa-con-lai.md)).
