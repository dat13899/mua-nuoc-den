# Ma trận boss v3 — kết quả kiểm trong game (2026-12-04)

Sheet: `boss_tyrant.png` / `boss_overlord.png` (128×128, 8 cột × 21 hàng,
H3 S/E/N, neo (64,122)). Ảnh: `docs/art_tests/boss/boss_<slug>/boss-<slug>-{day,night}-{S,E,N}.png`
+ action (`day-attack1`, `day-telegraph`, `day-charge` TYRANT, `day-roar`
OVERLORD, `day-die`). Chụp bằng `~/workspace/redraw-zombie/shot_boss.cjs`
(cổng 5263–5265, server vite KHÔNG HMR — xem dưới).

## 14.3 — trả lời từng câu hỏi

- Giờ (ngày/đêm): đủ 2 boss × 3 hướng × 2. Đêm: boss vẫn đọc được nhờ bụng
  bạc + vây lưng + mắt đỏ (boss không dùng glow mắt đêm của quái thường —
  `renderNightGlow` bỏ qua BOSS, giữ nguyên).
- Thời tiết: chưa chụp riêng (như zombie — sprite không đổi theo thời tiết).
- Nền: sân làng ngày/đêm; boss 128 world nổi hẳn so với hero (~64) + dân.
- Hướng: H3 thật — S (nhìn xuống, mặt đối diện), E (nhìn phải, lật gương
  thành W), N (nhìn lên, lưng + đuôi). Hướng lấy theo góc như `heroDir`.
- Hoạt ảnh: idle/walk/attack1 (cắn, hitFrame 2)/attack2 (TYRANT ngắm 0,85s
  → húc 0,55s; OVERLORD WINDUP 0,8s → roar)/hurt/die 8 khung 1,0s/phase.
- Bối cảnh: đứng cạnh hero — tỉ lệ boss/hero rõ (boss cao gấp đôi).
- Tầm nhìn: đêm chỉ thấy silhouette + bụng bạc + mắt đỏ — đúng vai boss.
- Độ phân giải: 128×128 vẽ 128 world = 1:1 (`art_as_shown` PASS tỉ lệ 1).

## Lỗi tìm thấy trong đợt ma trận — ĐÃ SỬA

1. **Shot S/N bị cắt đầu (harness, không phải lỗi game).** Clip tính từ
   `worldToScreen` nhưng camera còn lerp sau khi teleport hero → lệch ~60px,
   cắt mất đầu boss (boss cao 147px trên neo). Sửa `shot_boss.cjs`: snap
   camera trong cùng evaluate tính clip + lề trên 220px. Chụp lại đủ đầu.
2. **Trang reload giữa chừng khi chụp (harness).** Vite dev HMR reload khi
   agent khác lưu file trong cùng worktree → context bị hủy / game về menu.
   Sửa: server chụp dùng `/tmp/vite-noreload.config.ts` (`hmr: false`).
   (Bài học cho các đợt chụp sau: luôn dùng server no-HMR.)
3. **TYRANT bị `updateFolk()` biến thành folk boss ngay frame đầu** nên
   không thấy PNG boss trong gameplay thật — ĐÃ BIẾT từ trước (nhánh qa-fix
   hoãn 5s, chưa merge). Script chụp tắt `updateFolk` trong phiên chụp để
   thấy PNG; không sửa code game. Khi qa-fix merge, boss sẽ hiện 5s rồi
   mới hóa folk.
4. **Die boss 0,6s quá nhanh cho 8 khung** — `takeDamage` đặt deathTimer
   1,0s riêng cho BOSS; `updateZombies` giữ xác trong thời gian đó.

## Ghi chú (không phải lỗi)

- `check_sheet` PASS 0 WARN cả 2 sheet (117 khung/sheet, 26–29 màu).
- Boss cổ tích (8 dạng: CHẰN TINH, ĐẠI BÀNG TINH, THỦY TINH, HỒ TINH CHÍN
  ĐUÔI, NGƯ TINH, MỘC TINH, BÀ HỎA, ÔNG BA MƯƠI) HIỆN VẼ BẰNG CODE trong
  `src/folk_bosses.ts` (buffer 400×400, không phải sheet PNG). Vẽ lại 8 dạng
  thành PNG H3 cần sửa `folk_bosses.ts` (ngoài file sở hữu của nhóm) + 8
  sheet 128×128 — ĐỀ XUẤT LÀM PASS RIÊNG, chờ coordinator quyết.
- OVERLORD chỉ xuất hiện đêm 30+ / hạ TYRANT? (theo luật game) — ma trận
  chụp bằng spawn trực tiếp, không qua luật spawn thật.
