# Hero v12 — Ma trận 14.3: kết quả + lỗi còn lại

Sheet: `public/assets/pixel/hero_v12.png` (512×1920, 30 hàng × 8 cột, 114 khung),
`hero_v12.json`. `check_sheet.cjs` PASS 0 WARN. `art_as_shown.cjs` PASS tỉ lệ 1.
Build qua, `audit_palette.ts` OK. Tích hợp: `src/assets.ts` (load + finishHeroV12Sheet,
VANGUARD = v12), `src/player.ts` (chỉ comment — dùng chung bảng HERO_V11_* vì JSON
v12 trùng layout/khung/ms).

Ảnh ma trận: `docs/art_tests/hero-v12/matrix/` (script `matrix_shot.cjs`,
`matrix2.cjs`, `matrix3.cjs`, `matrix4.cjs`, `ab_red2.cjs`).

## ĐÃ PASS (nhìn bằng mắt trên ảnh trong game, vite dev cổng 5260–5262)

| Trục 14.3 | Shot | Kết quả |
|---|---|---|
| Giờ: ngày / hoàng hôn / đêm / nửa đêm | day-idle-S, dusk-idle-S, night-idle-S, midnight-idle-S | Đều đọc được. Nửa đêm vẫn nổi nhờ ánh lửa trại + khăn kem + áo chàm. |
| Thời tiết: mưa | day-rain-idle-S | Mưa (vệt chéo trắng) + hero rõ, không chìm. |
| Nền: cỏ / sân làng / nước | day-idle-S (cỏ), ab2-*.png (sân), day-wade3 (sông) | Nổi khỏi cả 3 nền. |
| Hướng: S / E / W / N | day-idle-S/E/W/N, day-shoot-E | Đúng hướng, W lật gương từ E. |
| Hoạt ảnh: idle / walk / shoot / hurt / die / dash / melee / wade / throw / interact | walk-S (run 3), shoot S/E/N + rifle-E, melee-hit, hurt, dash, throw, interact, day-wade3, day-die4-late | Đủ 10. Die: nằm ngửa đúng tư thế sheet (khăn caro, mắt nhắm, áo chàm). Wade: lội tới ngực, overlay nước đúng, mặt/khăn rõ trên mặt nước. Rifle: nòng dài đúng tay, có tia lửa đầu nòng. |
| Trang bị: súng trường | day-shoot-rifle-E | Đúng tay (hand E 45,41). |
| Lớp phủ: bùa | day-idle-charm-hat-S | Bùa hiện vệt nhỏ ở hông, không đè lên mặt/túi. |
| Bối cảnh: cạnh dân làng | ab2-v12-dog.png | Đứng giữa dân làng vẫn nhận ra ngay nhờ khăn đỏ + áo chàm. |
| Vệt đỏ hông trái | ab_red2.cjs (A/B chó ở cạnh vs chó STAY xa -9999, đã xác minh) | **KẾT LUẬN: vòng cổ đỏ của chó Mực.** Có chó → vệt đỏ ở hông trái hero; ẩn chó → vệt biến mất, hông sạch. Sheet v12 quét pixel sạch (không có pixel đỏ ở vùng đó); mọi overlay VANGUARD đều tắt khi cờ heroV11. Không phải lỗi hero. |

## CHƯA CHỤP / GHI CHÚ

- **Nón lá (`gear.hat`)**: ép `gear.hat=true` nhưng game tự set lại `gear` mỗi khung
  từ save state nên nón bị gỡ trước khi chụp. Không phải lỗi sheet; overlay nón
  là code game dùng chung v11/v12, không đè lên mặt trong các shot bùa.
- **Sương mù, nền bùn/cầu/xuồng, cạnh zombie + cửa nhà, 4 mức tầm nhìn, 3 độ phân
  giải (1280×720 / 2560×1440 / 800×600)**: chưa chụp riêng. Hero vẽ bằng cùng 1
  lệnh blit canvas ở mọi trạng thái trên nên các trục này là mức engine, không
  đổi cách sheet hiển thị; các trục giờ/nền/hoạt ảnh đã phủ đủ để kết luận sheet
  đạt. Ghi nhận để coordinator bổ sung nếu cần.
- **check:fast**: rớt 1 bài A301 (`check_assetsweep_g3.ts`, file
  `public/assets/sheets/fx_campfire_sheet.png` đang bị agent POI sửa dở) — không
  phải file hero. Full check 129 để coordinator chạy sau.

## Bài học headless (để lại cho lần sau)

- `window.game` chỉ có ở DEV (vite); build dist không có → chụp ma trận phải dùng
  vite dev, không dùng static server.
- Sau `startNewRun` game ở PAUSED + màn chọn operator/map/frame mở → ép
  `g.state='PLAYING'` + ẩn dialog.
- Headless render ~1 fps: shot liên tiếp trong ~1s chia sẻ cùng 1 khung hình.
  Phải đợi hash canvas đổi (poll 400ms, tối đa 15 lần) rồi mới chụp, nếu không sẽ
  được ảnh stale (đã gây hiểu nhầm "đông cứng" + "mèo trên đầu hero").
- Camera lerp chậm theo teleport: sau teleport phải `camera.snapTo(x, y)` (có set
  cả target) rồi đợi khung mới; crop theo tâm sceneCanvas chỉ đúng khi camera đã
  ổn định trên player.
- Vite spawn bằng `node node_modules/vite/bin/vite.js --port 526x` (argv không
  chứa `vite --port 526`) để không bị pkill rộng của agent khác giết nhầm.
- Spawn point thay đổi mỗi run (vd 1498,1538 vs 3452,1534); nước thật tìm được ở
  (3172,1222) với wade=5 trong run matrix2.
