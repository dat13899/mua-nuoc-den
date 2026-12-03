# Ma trận zombie v3 — kết quả kiểm trong game (2026-12-04)

Ảnh: `docs/art_tests/zombie/zom-<loại>-{day,night}.png` + action
(`-attack`, `-special`, `-emerge`, `-stun`, `-die`, `-healer`) + lineup.
Chụp bằng `~/workspace/redraw-zombie/shot_redraw_zombie.cjs` (cổng 5263–5265).

## 14.3 — trả lời từng câu hỏi

- Giờ (ngày/đêm): đủ 20 loại × 2. Đêm: 19/20 loại có 2 mắt phát sáng tách rời;
  BLINDER tắt mắt đúng thiết kế.
- Thời tiết: chưa chụp riêng mưa/sương — sprite không đổi theo thời tiết,
  chỉ ánh sáng môi trường đổi; để coordinator/full check.
- Nền: sân làng ban ngày (đông dân, ồn) + ban đêm. Tất cả vẫn nổi trên nền bùn.
- Hướng: H1 E + lật gương (code có sẵn); chưa chụp riêng hướng trái — sprite
  đối xứng qua flip, đã xem strip.
- Hoạt ảnh: idle/walk/attack/hurt/die/emerge/stun/special đã xem strip +
  action shot 6 loại ưu tiên + die Walker trong game.
- Bối cảnh: đứng cạnh hero + dân làng — phân biệt được quái vs dân.
- Tầm nhìn: ban đêm chỉ thấy mắt + rim-light — đúng thiết kế kinh dị.
- Độ phân giải: scene 960×540, 1px = 1 đơn vị; xem ở cỡ thật 1:1.

## Lỗi tìm thấy trong đợt ma trận — ĐÃ SỬA

1. **Die-anim không hiện (nghiêm trọng, đã sửa).** `updateZombies()` trong
   `src/game.ts` pop zombie chết ngay frame sau khi chết nên hàng die 5 khung
   không bao giờ vẽ. Sửa: giữ xác 0,6s (`deathTimer`, trừ trong
   `updateZombies`), depth queue đã đẩy cả xác nên `render()` vẽ được khung
   ngã. Xác nhận bằng mắt: `zom-walker-day-die.png` thấy xác nằm ngang.
   Lưu ý: `deathTimer` set trong `takeDamage` (src/zombie.ts); render bỏ
   affix/tint/relic/thanh máu khi chết.
2. **DIVER/BURROWER không thấy trong shot ngày/đêm (không phải lỗi game).**
   Hai loại spawn ở trạng thái lặn (`submerged`), shot chụp trước khi trồi
   nên chỉ thấy bong bóng/ụ bùn. Đây là hành vi đúng thiết kế (lặn về phía
   người chơi / chui tại chỗ 2,2s). Sửa script chụp: ép `submerged=false`,
   `v3Cooldown=99` (không cho lặn lại trong lúc chụp) rồi chụp lại — sprite
   hiện rõ: Diver kính lặn + đồ xanh, Burrower dáng thấp + cục bùn.
3. **Mắt đêm Climber nhập thành 1 vạch (đã sửa).** 2 ô glow 6×4 cách nhau 1px,
   composite `'lighter'` + halo làm khe bị lấp (đo: lõm chỉ 3%). Sửa
   `renderNightGlow()` (src/zombie.ts): ô trái dịch −1, ô phải dịch +1 →
   khe 3px. Xác nhận bằng mắt: Climber/Slammer/Runner/Stalker đêm nay thấy
   2 ô mắt tách rời rõ.
4. **Vòng hồi máu Mender trùng lặp (đã gọn).** `game.ts` đã có vòng aura lớn
   130×70 cho mọi zombie có cờ `healer` (ngẫu nhiên 5%, không riêng MENDER).
   Vòng nhỏ trong `render()` đổi sang chỉ vẽ cho `type === MENDER` để loại
   này luôn nhận ra ngay, không vẽ chồng lên aura lớn.

## Ghi chú (không phải lỗi)

- Lineup 20 trong game bị vỡ hàng (quái tản ra dù `speed=0`) — đã biết từ
  báo cáo audit; bằng chứng chính là ảnh cặp đôi từng loại, không dùng lineup.
- Ảnh ngày đông dân làng đi qua khung hình — đó là thực tế gameplay, sprite
  quái vẫn phân biệt được nhờ da xám xanh + mắt + silhouette riêng.
- Boss (TYRANT/OVERLORD/cổ tích) CHƯA vẽ — làm cuối cùng sau nhóm zombie.
