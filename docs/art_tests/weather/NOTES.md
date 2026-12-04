# Ý tưởng 2 — Mưa và nước dâng

Nhánh `idea-weather` (từ master `47fe0af`). **Chưa merge/push.**

## Cái đã có sẵn (tái dùng, không làm lại)

- Mưa nhìn: 3 lớp hạt mưa, vệt nước, vòng gợn, sét + chớp (`src/weather.ts`,
  tôn trọng `reduceFlash`), trời xám tối dần khi mưa.
- Âm thanh: tiếng mưa rào (`sound.rainLevel`), sấm xa (`playThunder`).
- Lịch mưa: 40% ngày là ngày bão (`stormDay`, báo trước bằng banner buổi
  sáng + đài radio + HUD), bão ập tới lúc xế chiều (`crossed(0.4)`,
  `weather.force(0.95)`), dân trú bão trong sân làng, mưa làm tan ruộng
  muối + dột mái nhà, mưa dập lửa trên quái (`wetTimer`).
- Triều: 4 bậc, `floodBoost`/`surge` đã có (Vua Nước Đen, lũ quét).

## Cái mới trong đợt này (6 commit)

1. `zombie.ts`: `RAIN_SWIFT_TYPES` (7 loại nước: REGROWER, MISTLING, MUDDY,
   MUD_TYRANT, RIVER_WITCH, DROWNED_CROC, BLACKWATER_KING) + 1 câu mưa
   trong mô tả codex mỗi loại.
2. `game.ts`: quái nước nhanh hơn khi mưa, BLAZING chậm lại; đêm mưa tối
   thêm.
3. `delta_world.ts` + `game.ts`: `rainSurge` — nước dâng theo mưa.
4. `game.ts`: mưa to tưới ruộng hộ 1 lần/farmDay.
5. `fishing.ts` + `game.ts`: mưa to cá cắn câu nhanh hơn.
6. Probe `docs/art_tests/weather/probe-weather.cjs` (12 test) + fix lỗi
   thật probe bắt được (xem dưới).

## Số cân bằng + lý do

| Số | Giá trị | Lý do |
|---|---|---|
| Xác suất ngày bão | 40% (`stormDay`, có sẵn) | Đủ thường để mưa là một phần của game, đủ hiếm để ngày nắng vẫn là mặc định. Mưa rào nhẹ qua hệ timer ngẫu nhiên của `Weather` vẫn có ngoài ngày bão. |
| Quái nước khi mưa | tốc độ ×(1 + 0,12 × intensity), ngưỡng intensity > 0,3 | +12% ở mưa to: đủ để người chơi cảm nhận được ("nước là nhà của chúng") nhưng không áp đảo — một Kẻ Bùn 85 tốc thành ~95, vẫn chậm hơn người chơi. Mưa nhỏ (< 0,3) không đổi để khỏi nhiễu. |
| Quái lửa (affix BLAZING) khi mưa | tốc độ ×(1 − 0,15 × intensity) | Đối trọng: mưa dập lửa. −15% ở mưa to, tương xứng với +12% của quái nước. |
| Đêm mưa tối thêm | `ambientDarkness` +0,05 khi intensity > 0,7 ban đêm (trên mức +0,16 của bão) | Tầm nhìn giảm nhẹ như brief; đèn pin vẫn rọi được. Đo được: 0,60 khô → 0,82 mưa (chênh 0,22 gồm +0,16 bão + 0,05 này + làm tròn). |
| Nước dâng | `rainSurge` tối đa +0,05 ở mưa to (≈1/6 biên triều 0,31), trượt ~4s | Thấy được ở bãi bùn/bờ sông (dải ướt rộng ra, "NƯỚC %" trên HUD tăng), không nuốt làng. Riêng biệt với `surge` (lũ đột xuất) để không đánh nhau. |
| Mưa tưới ruộng | intensity > 0,5 thì tưới hộ mọi ô đang trồng cây cần nước, 1 lần/farmDay | Tiết kiệm công tưới/quota nông dân, không cho tiền trực tiếp. Lúa tự lớn nên không cần. Mưa đêm vẫn tính (farmDay chỉ tăng ở bình minh). |
| Cá cắn câu | thời gian chờ cắn ×0,7 khi intensity > 0,3 (trung bình ~4s → ~2,9s) | Ao cá đầy hơn khi mưa — phần thưởng nhỏ, không phá kinh tế câu cá. |

## Kiểm chứng (probe 12/12 PASS, log `docs/art_tests/weather/probe-weather.log`)

- T1 mưa xây lên intensity 1; T2 Kẻ Bùn khô 1,00 / mưa 1,12 (đo qua
  `currentSpeed`, vì `Zombie.update` reset `speedMultiplier` về 1,0 cuối
  hàm — đo trực tiếp luôn ra 1,0); T3 BLAZING mưa 0,85; T4 rainSurge
  0,045 → 0 khi hết mưa; T5 ô RAU `wateredDay = farmDay` sau mưa;
  T6 cắn câu trung bình 3,9s khô → 2,9s mưa; T7 đêm mưa tối hơn 0,22;
  T8 bão chiều kích hoạt qua mốc 0,4 + banner/chat; T9 fps headless
  khô 32–35 → mưa 25–28 (−18–22% tương đối, xem lưu ý); T10 codex Kẻ
  Bùn có câu mưa.
- `tsc --noEmit` sạch; `npm run check:fast` **124 OK / 0 FAIL**
  (log `~/workspace/check-weather-fast.log`).

## Lỗi thật probe bắt được (đã sửa)

- `waterPlotsByRain` đánh dấu ngày đã tưới TRƯỚC khi đếm ô — mưa rơi
  lúc chưa có ô nào cần tưới thì khóa luôn ngày đó, ô gieo sau trong
  ngày không được tưới. Sửa: chỉ khóa ngày khi thực sự tưới ≥ 1 ô.

## Lưu ý / chưa làm được

- Hiệu năng: T9 đo headless (SwiftShader, CPU) mưa làm fps tụt tương
  đối ~20% — phần lớn là chi phí vẽ mưa CÓ SẴN (3 lớp tile + giọt),
  không phải code mới (code mới chỉ là 1 lookup Set/quái/khung + 1
  lerp/khung + guard mỗi khung). Số thật cần đo trên máy user/Chrome
  Beta sau khi merge.
- Sét đánh quái ngẫu nhiên (65% khi không có cột thu lôi) có thể giết
  quái máu thấp giữa lúc test — probe T3 phải spawn lại WALKER khi bị
  sét đánh chết. Đây là hành vi game có sẵn, không phải lỗi.
- Chưa kiểm chứng bằng tai tiếng mưa/sấm trong game thật (chỉ kiểm
  `rainLevel`/`playThunder` được nối sẵn); chưa chơi thử 1 ngày mưa
  đầy đủ từ sáng tới tối trên live.
