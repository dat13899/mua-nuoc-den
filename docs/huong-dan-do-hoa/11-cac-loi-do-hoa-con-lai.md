← [Mục 10](10-giao-viec-cho-muse-ai.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 12 →](12-hai-huong-sua.md)

# 11. Các lỗi đồ họa còn lại (kiểm kê ngày 4/12/2026)

Kiểm kê từ code và từ PNG, **làm trước khi chọn hướng B**. Cột "Tỉ lệ" là tỉ lệ ở khung 360×270 cũ. **Sau khi bật `SCENE_MUL = 2` các dòng tỉ lệ 2:1 đã thành 1:1 và hết lỗi mật độ**; chỉ còn lỗi ở những dòng ghi tỉ lệ lẻ (dân làng, lính gác, `fx_campfire`, FX, súng xoay) và các mục 11.2–11.5.

## 11.1 Lỗi mật độ: gần như mọi thứ

| Nguồn | Cỡ vẽ → cỡ game vẽ | Tỉ lệ | Kết luận |
|---|---|---|---|
| `hero_v11` | 64×64 → 64 đơn vị (`player.ts`) | 2:1 | **Xấu** (đã đo: 85% khối bị bỏ) |
| `zom_*` (21 loại) | 64×64 → 64 đơn vị (`zombie.ts`) | 2:1 | **Xấu** (đã đo 67–81%) |
| `affix_*` (48 file) | 64×64 → 64 đơn vị | 2:1 | Xấu (trừ boss) |
| `npc_crowd`, `npc_roles`, `npc_girl`, `npc_fisherman`, `npc_poi`, `plaza_figures` | 64×64 → 64 đơn vị | 2:1 | Xấu |
| NPC lính gác trên tháp | 64×64 → 52 đơn vị (`terrain.ts`) | ~2,5:1 lẻ | Xấu, điểm ảnh không đều |
| `prop_*` (trụ điện, bể lạnh, tháp súng, rào, xe hỏng, thùng) | cỡ gốc → cùng số đơn vị | 2:1 | Xấu |
| `fx_campfire` | 64×64 → 40 đơn vị | 3,2:1 lẻ | Xấu |
| FX còn lại (tia nòng, tia lửa, khói, bụi, nổ, ban phước, nguyền, sao băng, lửa đuốc) | độ phân giải cao → 12–160 đơn vị | 2–6:1, thay đổi | Xấu, **nhấp nháy khi chuyển động** |
| `boss_tyrant`, `boss_overlord` | 64×64 → 128 đơn vị | 1:1 | **Đúng** |
| Sprite vẽ bằng code (`bake` + `zoom(2)` + `blit(..., 1)`) | ~272 chỗ gọi `bake` | 1:1 sau `SCENE_MUL = 2`, nhưng chi tiết là khối 2×2 | Hiện đúng cỡ, vẫn thô hơn nhân vật; vẽ lại theo 15.1b |

Chi tiết sprite vẽ bằng code (số bake x2): `village_props.ts` 83, `plant_sprites.ts` 72, `critter_sprites.ts` 36, `trap_sprites.ts` 31, `poi_sprites.ts` 8, `village.ts` 7, `boat_sprites.ts` 6, `spirit_sprites.ts` 6, `delta_render.ts` 5, `sprite_gen.ts` 8 hàm vẽ (Người Chìm, tay súng...). Con số lấy từ grep, chỉ để tham khảo.

Các trường hợp tỉ lệ lẻ cần chú ý riêng:

- **Dân làng** (`villagers.ts`, `drawPerson`): bake 1 đơn vị/điểm ảnh rồi vẽ ở hệ số 64/52 ≈ 1,23. Cắt mặt từ `npc_crowd` chồng lên ở 1:1. Điểm ảnh không đều.
- **Nhân vật TECHNICIAN, PYRO, PHANTOM** (`buildFolkSheets`, khung 40×52): vẽ 1 đơn vị/điểm ảnh, cũng bị thu nhỏ.
- **Súng cầm tay** (khung 80×80 vẽ ở 80 đơn vị) bị thu nhỏ 2:1 và còn **xoay 32 góc** kiểu láng giềng gần nhất.

## 11.2 Lỗi thu nhỏ không đều và lệch lưới

- **Co giãn khi bị đánh:** `ctx.scale(1.12, .86)`, `(0.95, 1.08)` trên hero (`player.ts`), `(1.18, .8)` trên zombie (`zombie.ts`). Co giãn số lẻ làm hàng và cột điểm ảnh không đều.
- **Chân lệch pha:** `footOff` của hero bằng 3, nên vị trí y lẻ và pha thu nhỏ lệch so với lưới 2 đơn vị.
- **`fillRect` lẻ trong không gian thế giới:** các hình chữ nhật 1×1 hoặc toạ độ lẻ trong `bullet.ts` (đạn), `zombie.ts` (lớp đóng băng và cháy), `atmosphere.ts`, `game.ts` (~15 chỗ), `delta_render.ts`, `depth_renderer.ts`, `particles.ts`, `grass.ts`. Toạ độ lẻ (`- 1`, `- 3`) trong `player.ts` (chấm laser, nút khăn, vạch nâng cấp, nòng nóng) nằm vắt qua hai điểm ảnh của cảnh nên bị làm mờ.
- **Chữ vẽ vào khung cảnh:** khung gợi ý của POI (`delta_render.ts`), 8 chỗ `fillText` trong `game.ts`, `drawPixelText` 5×7 (`palette.ts`). Phần lớn chữ khác đi qua `TextOverlay` (rõ nét, ở độ phân giải màn hình), nên ưu tiên cách đó.

## 11.3 Lỗi neo, lớp phủ, đồng bộ

- **JSON không được đọc khi chạy.** Điểm neo, tay cầm, cổ (`handX`, `handY`, `neckY`) viết cứng trong `finishHeroV11Sheet`; `neckY` là 34 trong khi JSON ghi `head.y` = 22. Bảng hàng / khung / ms bị lặp lại trong `player.ts` (dòng ~22–45). Mọi điểm `hitbox`, `hurtbox`, `eyes` trong JSON hiện **không được dùng**.
- **Lớp phủ còn theo thân cũ 40×52:** bùa (`x -8..14`), vết ướt, hũ đom đóm, nón (toạ độ cố định, chỉ một vài giá trị y co theo `gs`); bong bóng tâm trạng, bóng tiếp đất, nửa rộng lớp lội nước co theo `sprW/40`. Dễ lệch khi đổi sheet.
- **Mã chết:** khăn Verlet vẫn được cập nhật mỗi khung (`player.ts`) dù không còn vẽ cho v11.
- **Chạy đua chân dung:** `finishHeroSheet` (v10) và `finishHeroV11Sheet` đều ghi `folkPortraits['VANGUARD']` và `hudOpPortrait`. Nếu v10 tải xong sau thì đè mất chân dung v11.
- **Hoạt ảnh bắn:** 2 khung × 60 ms nhưng `shootAnimTimer` đặt 0,167 s, nên khung 2 kéo dài ~47 ms. Súng luôn là lớp phủ `heldGuns` ở `handByDir`, không có tay theo từng khung.
- **`interact`** chỉ được gọi từ một chỗ (`game.ts` dòng ~17575).

## 11.4 Tài sản mồ côi và độ phủ

- `hero_v10.png` được tải nhưng không vẽ; `op_*.png` bị thay bằng `buildFolkSheets`; `pixelWeaponsRot` tải 12 mục (từ 8 file `wp_*_rot.png`) nhưng không nơi nào đọc; `wp_*.png` thường và `prop_campfire.png` có vẻ không được tải. (Dọn được, nhưng đọc kỹ trước khi xoá.)
- **Hướng nhìn:** hero có S, E, N. Zombie, affix và mọi NPC chỉ có một hướng ngang (lật gương), không có S hay N.

## 11.5 Chưa kiểm tra

- Có bake bóng chân vào PNG hay không (hero dùng `drawContactShadow` kèm `footShadow`, bóng bake sẽ thành đôi).
- Bảng màu và độ chọn lọc của viền trong các PNG vẽ tay.
- Nguyên nhân đám nhiễu đen che nhân vật khi thử nâng độ phân giải (hướng B).
