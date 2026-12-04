# Nâng cấp tháp trống — Ghi chú cân bằng (Ý tưởng 10)

## Tháp trước khi làm
- Tháp súng (THAP): xây $150 + 15 gỗ (giá +10% mỗi cái cùng loại đã xây),
  tối đa 0/3/5 tháp theo cấp làng 1/2/3. Tháp không dân tự bắn: tầm 430,
  7,0 phát/s, 24 dmg = **168 DPS**. Dân Canh gác lên tháp lúc hoàng hôn:
  cấp dân 1 → như tháp không dân; cấp 3 → tầm 470, dmg 31,2 = 218 DPS.
  Cổ vũ (đờn ca/hát bội/múa lân): +30% dmg, +15% tốc bắn.
- Tháp không có cấp, không có HP, không nâng cấp được — tiền/gỗ dư cuối ngày
  chỉ đổ vào tường/nhà. Đây là chỗ ý tưởng này lấp: một "hố tiền" phòng thủ
  có chiều sâu, gắn với dân Canh gác đã có sẵn.

## Nâng cấp đã thêm (bấm E cạnh tháp, ban ngày)
| Cấp | Tầm | Dmg | Tốc bắn | DPS | Thêm | Giá nâng |
|-----|-----|-----|---------|-----|------|----------|
| 1   | 430 | 24  | 7,0/s   | 168 | —    | — (xây $150 + 15 gỗ) |
| 2   | 490 | 30  | 7,0/s   | 210 | Cờ đỏ trên tháp | $120 + 8 gỗ |
| 3   | 550 | 36  | 7,0/s   | 252 | Đạn xuyên 1 con + trống đồng | $200 + 12 gỗ |

Tổng lên cấp 3: **$470 + 35 gỗ** (gồm tiền xây tháp).
Dân gác cấp 3 trên tháp cấp 3: tầm 590, dmg 46,8 = **328 DPS**
(có cổ vũ: ~490 DPS). Tháp tạm ngoài đồng (`addTurret`, sống 45s) luôn cấp 1.

## Vì sao chọn $ + gỗ làng (không dùng Hồn)
- Hồn đã là tiền tệ của súng/mod/chó/mèo (tổng khung 3.200 Hồn, chó 720,
  mèo 150). Tháp là công trình làng → dùng tiền làng ($/gỗ) cho đúng vai:
  $ mua đạn/đồ làng, Hồn mua sức mạnh cá nhân.
- Giá so với thu nhập: farm ~$141/ngày → lên cấp 3 một tháp ≈ 3,3 ngày
  farm (chưa tính tiền bán cá/nấu ăn/nhiệm vụ). Đắt vừa đủ để là mục tiêu
  giữa game (đêm 5–10), không phải mua ngay đêm 1–2.
- Giá so với tháp mới: xây tháp thứ 2 ($165 + 16,5 gỗ, +10%) rẻ hơn nâng
  cấp 3 tháp đầu ($320 + 20 gỗ cho 2 cấp) nhưng tháp mới chỉ 168 DPS,
  không có xuyên/trống → người chơi phải chọn: **rộng (nhiều tháp) hay
  sâu (tháp mạnh)**. Tối đa 5 tháp nên cả 2 hướng đều có trần.

## Vì sao chọn các số này
- Cấp 2 (+25% DPS, +60 tầm): đúng một nấc cảm nhận được, giá $120 + 8 gỗ
  ≈ 1 ngày farm. Tầm 490 vẫn trong sân làng, chưa bắn ra tới sông.
- Cấp 3 (+50% DPS so với cấp 1, +120 tầm): tầm 550 phủ gần hết sân làng;
  đạn xuyên 1 con trị bầy đông (đêm càng về sau quái càng đông, +25%/đêm);
  trống đồng chậm quái ×0,85 trong tầm — nhẹ, không làm quái đứng yên,
  và áp dụng cả boss/trùm mini (thống nhất với chó Cắn Giữ/Súng Lưới
  cũng tác dụng lên boss).
- Không tăng tốc bắn theo cấp: giữ nhịp bắn 7,0/s để âm thanh/đạn không
  loạn, và để cổ vũ (+15% tốc bắn) vẫn là nguồn tăng tốc duy nhất.
- Không cho tháp HP: tháp không bị quái đánh (quái đánh dân/tường), thêm HP
  là số chết. Không thêm cấp 4–5: 3 cấp đủ chiều sâu, tránh power creep.

## Đêm có dễ quá không?
- Một tháp cấp 3 (252 DPS) ≈ 1,5 tháp cấp 1. Đêm 10 quái +25% số/đêm
  (từ đêm 1) ≈ ×7,5 số lượng, máu ×3,4 — một tháp cấp 3 không gánh nổi
  một mình; vẫn cần tường + dân gác + người chơi + chó/mèo.
- 5 tháp cấp 3 tối đa = 1.260 DPS + 5 vòng trống (không cộng dồn chậm,
  chỉ ×0,85 một lần) — tốn $2.350 + 175 gỗ, là mục tiêu cuối game, xứng
  đáng mạnh. Đêm 20+ vẫn thử thách vì boss/trùm mini + affix.

## Hiển thị
- Cấp 2: cờ đỏ trên cột cờ bên phải tháp. Cấp 3: thêm trống đồng treo bên
  trái + viền vàng mép sàn. Chỉ dùng màu đã có trong `src/` (không thêm
  màu mới): `#c83a2a` cờ, `#d8d0b0` mặt trống, `#8a5a2e` vành trống,
  `#ffd27a` viền/vòng trống.
- Trống đánh mỗi 2,5s (chung cả làng) khi có quái trong tầm tháp cấp 3,
  kèm vòng lan vàng loang ra. Tiếng trống dùng `playDrum()` có sẵn.
- Prompt E: `NÂNG CẤP THÁP LÊN CẤP 2 ($120 + 8 GỖ)`; thiếu đồ hiện
  `CẦN $... + ... GỖ`; tối đa hiện `THÁP SÚNG CẤP 3 (TỐI ĐA)`.
  E đặt cuối chuỗi tương tác (sau mèo/cho/POI/farm/câu/cầu) nên không
  tranh phím E với các tương tác khác.

## Kiểm chứng
- `scripts/check_tower.ts` (nối vào `check` + `check:fast`): stat từng cấp,
  giá nâng, dân gác chồng cấp tháp, không hồi quy số cũ.
- `scripts/probe_tower.cjs`: xay thap that → E nang 2 cap (tru $/go dung)
  → dan xuyen (WALKER sau TANK mat mau) → trong cham (speedMultiplier
  = envMult × 0,85) → dem: thap cap 3 ban + danh trong → man test 3 cap.
- Ảnh: `~/workspace/pilot-previews/tower/tower-*.png`.
