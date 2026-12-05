# Ý tưởng 11 — Nhiệm vụ tìm người mất tích (chuỗi quest M0–M3)

## Chuỗi quest (dùng hệ quest hiện có, tái dùng lostKid + stranded + quest cầu)

| Bước | Tên | Loại | Điều kiện xong |
|------|-----|------|----------------|
| M0 | Tin báo | USE | Tới trong 150 của dấu vết (đồ rơi) |
| M1 | Lần theo dấu | USE | Bấm E xem đồ rơi trong 60 |
| M2 | Giải cứu | KILLS | Giết hết bầy quái vây (4–6 con) |
| M3 | Đưa về làng | USE | Dẫn về tới sân làng (bán kính làng ×0,35) |

- Người mất tích: 1 trong 8 dân có tên, ưu tiên Dân thường (đang rảnh),
  fallback bất kỳ dân còn sống. Lý do đi xa ngẫu nhiên (đi câu đêm / đi hái
  lá / đi thăm lờ / đi kiếm củi); đồ rơi ngẫu nhiên (nón lá / giỏ cá / khăn
  rằn / đôi dép); nơi lần cuối thấy theo 8 hướng (bến sông phía đông, rẫy
  tre phía tây-nam, đồng lúa phía bắc…).
- Người mất tích là body runtime thật của dân đó (đồng bộ vị trí mỗi khung
  sau updatePeople): LOST đứng yên, FOLLOW đi theo như trẻ lạc (offset
  p.x−24/p.y+10, stepDry, teleport nếu >700). Cứu xong thả body gần làng,
  sống bình thường. Chết thì body TAKEN thật (chỉ theo run).
- Bầy phục kích spawn khi người chơi tới trong 450: 4 con cơ bản, +1 từ
  đêm 5, +1 từ đêm 10 (tối đa 6; 1 Runner từ đêm 8), emergeTimer 0,8.
  Lại gần lúc bầy còn sống: chỉ hiện chữ "sợ quá" (1 lần/5s), không theo.
- Hiển thị: dấu vết = chấm vàng nhấp nháy trên minimap + mũi tên vàng mép
  màn hình + dấu "?" trên đầu (M0–M1); người mất tích = chấm đỏ nhấp nháy
  + mũi tên đỏ + dấu "!" trên đầu (sau khi xem dấu vết, M2–M3).
- Tin báo mở chat 1 lần (openChat=true — cơ chế tin quan trọng của game):
  chat mặc định thu gọn + chữ nổi ở đầu người chơi dễ bị panel bình minh
  (#intermissionBar) che nên người chơi có thể không biết có người mất
  tích. Phụ đề narrator (luật H9) ẩn tạm hộp chat ~5–7s/câu rồi chat hiện
  lại — probe chờ tới khi panel chat thật sự hiện mới chụp.

## Tần suất + điều kiện kích hoạt

- 35% mỗi bình minh, từ đêm 2 (ngày 3 — giữa game, không chen U0/N0 ngày 1).
- Cần ≥3 dân còn sống; đêm tới KHÔNG phải Đêm Boss/đêm Vua (%5).
- Cooldown 3 đêm sau khi sự kiện kết thúc (thành công, thất bại mềm, chết
  thì +4 — chết nặng hơn vì mất dân).
- Chuỗi LẶP LẠI được (khác C0–C4 một lần): mỗi sự kiện chạy lại M0–M3.

## Thất bại

1. Quái lạc chạm vào người mất tích (trong 30) → TAKEN: sợ +25, nhật ký
   ghi mất dân, banner, xóa quest, cooldown +4 đêm. **Quái vây KHÔNG
   giết được người** (probe missing-2 bắt được lỗi này: bầy spawn vòng
   120–200 rồi đi về phía người chơi, lọt trong 30 là giết chết nạn nhân
   trước khi đánh — quest gần như không làm được).
2. Bình minh tới mà chưa cứu xong → người đó "tự mò về lúc rạng sáng":
   kết thúc, không thưởng, body đưa về làng, cooldown +3 đêm.

## Thưởng hoàn thành (M3)

+$60 + 20 Hồn + 25 EXP trực tiếp + 2 việc tốt (mỗi việc qua addDeed +20
EXP nữa, tổng 65 EXP) + dân được cứu +6 XP (cấp 1 lên cấp 2 ngay).

## Lý do cân bằng

- 20 Hồn ≈ nửa đêm thường (40 Hồn); Đêm Boss ~160 Hồn. Tần suất tối đa
  ~1 sự kiện/3–4 đêm → trung bình +5–7 Hồn/đêm — không phá nhịp Hồn
  (tổng giá khung 3.200 Hồn). $60/sự kiện ≈ $15–20/đêm — nhỏ so với
  farm ~$141/ngày. 65 EXP ≈ 43% một cấp đầu (need 150) cho cả chuỗi
  4 bước + 1 trận + 1 chuyến hộ tống — xứng đáng, không thừa.
- Bầy 4–6 Walker (+1 Runner từ đêm 8) là trận giữa game: đủ khó để phải
  chuẩn bị (đạn/súng), không phải boss — không cần trang bị cuối game.
  Máu quái scale theo đêm (+15%/đêm) nên bầy tự khó dần.
- Không phá nhịp đêm: sự kiện chạy BAN NGÀY, không trùng Đêm Boss/Vua;
  thất bại mềm (tự về) không phạt nặng; chỉ chết mới mất dân thật.
- Rủi ro còn lại: dân được cứu lên cấp 2 ngay (+6 XP = đúng ngưỡng cấp 2)
  — cố ý, là phần thưởng "thân thiết" thấy được ngay.

## Lỗi thật đã sửa trong lúc làm (probe FAIL trên code cũ → PASS sau sửa)

1. M0 không giao ở đêm 0: `issueMissingQuest` kiểm lại minNight 2 trong
   khi cổng vào đã là `maybeStartMissing` — bỏ kiểm tra thừa, dùng
   `missingQuestReady` ở `maybeStartMissing` thay số 2 viết cứng.
2. Bầy vây giết chết nạn nhân trước khi đánh (xem "Thất bại" 1): check
   chết bỏ qua quái trong `missing.ambush`.
3. Kill bầy ban ngày không đếm vào M2: hook đếm nằm trong khối `if
   (isNight)` của `onZombieKilled` — dời ra ngoài (sự kiện chạy ban ngày).

## Kiểm chứng

- `npx tsc --noEmit` sạch.
- `npm run check:fast` 131 OK / 0 FAIL (thêm `check_missing.ts`).
- `node scripts/probe_missing.cjs` ALL OK: M0→M3 trọn chuỗi, thưởng
  +$60/+20 Hồn/+2 việc tốt, sự kiện lặp lại được, đường chết (TAKEN,
  sợ +25), chat mở 1 lần + panel chat hiện trên màn hình.
- Ảnh: `~/workspace/pilot-previews/missing/missing-{1..6}-*.png`
  (1 tin báo/chat, 2 dấu vết/"?", 3 bầy vây, 4 dẫn về, 5 thưởng,
  6 đường chết). Đã nhìn bằng mắt ở 1280×720.
- Chưa kiểm chứng: kích hoạt tự nhiên qua bình minh thật (35%/đêm 2+)
  — probe dùng `debugStartMissing()`; cần người chơi thật qua vài đêm.
  Prompt E bị ẩn lúc Bà Ngoại đang nói (luật H8 1.8 có sẵn — phím E
  vẫn ăn, không phải lỗi mới).
