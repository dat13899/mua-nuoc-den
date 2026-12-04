# Ý tưởng 8 — Sương mù buổi sáng (SƯƠNG SỚM)

## Phát hiện khi đọc code
Sương đã tồn tại ở 3 dạng, nhưng KHÔNG có dạng nào là "sương buổi sáng có
gameplay":
- Điềm đêm `SUONG`: chỉ ảnh hưởng ĐÊM (tầm nhìn đêm ×0,7, sight 440→300);
  điềm bị xóa thành `NONE` lúc bình minh (`game.ts` ~3097) nên sáng hôm sau
  không còn sương.
- Màn sương bình minh trong `atmosphere.ts` (`dawnVeil`): chỉ là hình ảnh
  (veil 0,7), không có gameplay. Veil 1,0 chỉ khi điềm SUONG — nhưng điềm
  đã bị xóa trước bình minh nên thực tế không bao giờ đạt 1,0 buổi sáng.
- Sự kiện người lạc đường (`wanderer`, `game.ts` ~2487): tự roll sương
  riêng (`SUONG || 25%`), chỉ để spawn NPC — không đụng tới, giữ nguyên.

## Thiết kế đã chốt
- **Lịch:** quyết định lúc bình minh (`crossed(0.95)`): đêm qua điềm SUONG
  → sương chắc chắn (sương đêm còn đọng lại); không thì 40% (bằng tỉ lệ
  lịch bão `stormDay`). Cửa sổ t ∈ [0, 0.14] (~5:00–8:30), độ dày 1 → 0
  mượt (smoothstep). Sáng đầu run chưa có sương (`fogDay = -1` lúc bắt đầu).
- **Hiệu ứng (4, đã chọn):**
  1. Tầm nhìn giảm: `dawnVeil` dày lên tới 1,0 + `mist` nền + compositor
     `fogBoost`; tầm quái nhìn thấy bạn 440 → 300 khi sương dày
     (`fogAmount > 0.3`, tái dùng `zombieSightRange()`).
  2. Bóng Sương phục kích: lúc sương dày (amount > 0.5) spawn 2–4 MISTLING
     quanh làng (2 + min(2, floor(đêm/5)), chỉ từ đêm 2); sương tan
     (t ≥ 0.14) thì chúng tan theo (`isDead`, chữ nổi, không tính kill).
  3. Chó Truy Dấu: tầm hiện hình 300 → 450 khi sương dày (chỉ khi đã mở
     `MUC_TRUY_DAU` — liên kết ý tưởng 6).
  4. Câu cá buổi sương: cắn câu nhanh ×0,7 khi sương dày (như mưa to,
     cộng dồn với mưa và cầu xong — `fishing.startCast` thêm tham số `foggy`).
- **Báo trước/HUD:** banner + chữ nổi lúc bình minh, thẻ chương bình minh
  ghi câu sương (`dawnCardLine` thêm tham số `foggy`), nhãn đồng hồ
  `SƯƠNG MÙ` (dayPill khi < 8h + clockLabel ` · SƯƠNG MÙ`).
- **Không đổi:** luật điềm SUONG đêm, luật bão/mưa, luật MISTLING, luật
  chó khác, sự kiện người lạc đường.

## Cân bằng (lý do số)
- 40%: cùng tỉ lệ lịch bão — sương là thời tiết buổi sáng thường gặp,
  không hiếm như Đêm Boss.
- Sight 300: bằng đúng đêm SUONG — người chơi đã quen con số này.
- Mistling 2–4 con, chỉ từ đêm 2: đêm 1 người chơi còn Lục Cũ yếu, Bóng
  Sương né đạn 50% sẽ quá khó; 2 con là vừa để chó/đèn pin xử lý, 4 con
  ở đêm 10+ khi người chơi đã có khung mạnh.
- Câu ×0,7: bằng đúng mưa to — sương buổi sáng đáng để ra bến câu sớm.
- Chó 300 → 450: chó ngửi được xa hơn trong sương, đúng vai trò Truy Dấu.

## Kiểm chứng
- `scripts/check_fog.ts` (nối vào `check` + `check:fast`).
- `scripts/probe_fog.cjs` (game thật, Playwright): roll sương sau đêm SUONG,
  spawn/tan Bóng Sương, HUD `SƯƠNG MÙ`, sight 300, câu nhanh, ảnh màn sương.
- Ảnh: `~/workspace/pilot-previews/fog/`.
