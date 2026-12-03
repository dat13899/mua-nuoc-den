# NPC v12 — Ma trận 14.3: kết quả + lỗi còn lại

Sheet: 11 sheet tên riêng (`public/assets/pixel/npc_<key>_v12.png/.json`,
12 hàng × 8 cột, idle2/walk4/talk2/wave2 × S/E/N, neo (32,61)) +
`npc_roles_v12.png` (5 hàng vai trò × 9 cột, E) + `npc_girl_v12.png`
(1 hàng × 6 cột, E) + `npc_crowd_v12.png` (lưới 5×4, E).
Script chụp: `matrix_npc.cjs` (22 shot), `matrix_fix.cjs` (5 shot tách riêng),
`probe_folk1.cjs`. Ảnh: `docs/art_tests/npc-v12/matrix/`.

## Check số

| Kiểm tra | Kết quả |
|---|---|
| `check_sheet.cjs … 51` (11 sheet tên) | PASS 0 WARN (23–28 màu/sheet) |
| `check_sheet.cjs` roles / girl / crowd | PASS 1 WARN (50 màu — 5 ramp áo) / PASS 0 WARN / PASS 1 WARN (55 màu — 8 mặt chung sheet) + `check_crowd_cells.py` PASS |
| `art_as_shown.cjs` (anh_sau, roles, girl, crowd — 64/64/64) | PASS, tỉ lệ 1 |
| `audit_palette.ts` | OK (palette lock OK, 2240 màu riêng, 0 vi phạm) |
| `npm run build` | PASS |
| `npm run check:fast` | (xem cuối file) |

## ĐÃ PASS (nhìn bằng mắt trên ảnh trong game, vite dev cổng 5260–5262)

| Trục 14.3 | Shot | Kết quả |
|---|---|---|
| 8 dân tên phân biệt ngay | day-idle-* (8) + fix-idle-chu_bay/co_ba | Cam (Anh Sáu, súng chéo) / tím + tóc dài (Cô Ba) / nâu + nón lá + râu (Bác Tám) / xanh lá + khăn caro xanh + giỏ (Chị Tư) / nâu đậm + râu trắng dài + gậy (Ông Ba) / tím đậm + búi bạc + khăn choàng (Bà Hai) / xanh dương + kính tròn + bụng (Chú Bảy) / hồng + đòn gánh 2 giỏ (Dì Út). Màu áo khớp sheet theo đo pixel. |
| Hướng S/E/W/N | day-idle-S (8), day-walk-E, day-walk-W (quay trái đúng), day-work-E, day-idle-N (sau đầu tóc bạc Ông Ba) | Đúng hướng, W lật gương từ E. |
| Hoạt ảnh idle/walk/talk/wave/work | day-walk-E (chân sải), day-walk-W, day-talk-S (miệng mở + tay giơ), day-wave-S (tay vẫy + đòn gánh), day-work-E | Đủ 5. Walk frame passing (chân chụm) cũng gặp ở fix-walk-W — đúng chu kỳ. |
| Giờ: ngày / hoàng hôn / đêm | day-*, dusk-idle-ba_hai, night-idle-chu_sau/anh_sau (kéo ra sân) | Đọc được cả 3. Đêm dân tự về nhà (xem mục lưu ý 3) nên shot đêm phải ép ra sân. |
| Thời tiết: mưa | day-rain-idle-co_ba | Vệt mưa chéo + Cô Ba tím rõ, không chìm. |
| Nền: cỏ / sân làng / nền nhà | day-idle-* (cỏ + sân đất + tường nhà), day-plaza-wide, fix-* (sân) | Nổi khỏi cả 3 nền. |
| Bối cảnh: cạnh hero + chó + đám đông | Mọi shot (hero đứng cạnh phải khung), day-plaza-wide, night-plaza-wide | Đứng cạnh hero vẫn nhận ra ngay nhờ màu áo + vật đặc trưng. Plaza đêm đông: Bà Ngoại bên lửa, ngư dân, lính gác, người lạ áo choàng, trẻ con áo đỏ, gà/vịt/trâu — crowd sheet render đúng. |
| Roles / girl v12 | fix-roles-guard (mũ xanh + áo olive), fix-girl-farmer (áo nghệ + tóc dài + giỏ rơm) | Cả hai render đúng (chỉ khi ép folkId=undefined — xem lưu ý 5). |
| Crowd (mặt + militia + stranger + kid) | day-plaza-wide, night-plaza-wide | Mặt crowd trên dân thường (bake + overlay), militia mũ xanh, stranger áo choàng, kid áo đỏ — đều hiện. |

## Lưu ý / lỗi đã xác minh KHÔNG phải lỗi sheet

1. **2 dân chung 1 chỗ đứng** (folk 1&2, 5&6 — cùng nhà, cùng slot):
   trong game họ đứng chồng lên nhau tới khi separation push đẩy ra.
   Shot ma trận thường bị chồng (vd day-idle-co_ba lẫn áo cam Anh Sáu);
   shot tách riêng `fix-*` xác nhận từng sheet đúng. Hành vi đặt chỗ có từ
   trước, không phải lỗi sheet.
2. **Race lazy-load**: `drawPerson` load sheet tên riêng lười (chỉ khi dân
   lọt vào màn hình); khung hình đầu tiên sau khi dân hiện có thể rớt về
   roles/bake path (ma trận lần 1: figure xanh bake; lần 2: civilian roles).
   Ở 60fps thật ảnh complete trong ~1 khung. Script ma trận đã sửa: preload
   + đợi 2 khung hình sau khi đặt pose rồi mới crop.
3. **Đêm dân về nhà**: `working = t01 0.08–0.46`; ngoài giờ đó dân đi về
   cửa rồi vào nhà (không vẽ). Shot đêm phải kéo dân ra sân (`moveTo plaza`).
4. **"Vương miện" trên đầu dân ở giữa sân**: là cây cảnh nhọn sau lưng đúng
   điểm giữa sân — xuất hiện trên nhiều nhân vật khác nhau tại cùng 1 điểm,
   biến mất khi tách riêng ra chỗ trống. Không phải lỗi sheet.
5. **Roles/girl chỉ là fallback**: nhánh tên riêng chặn hết 8 dân có tên nên
   roles/girl không render trong gameplay thường — chỉ khi sheet tên chưa tải
   xong hoặc folk không tên. Đã xác minh bằng shot ép folkId=undefined.
6. **Ba Tư / Chú Sáu / Bà Ngoại (hình trong làng)**: sheet đã vẽ xong, fetch
   200, nhưng KHÔNG có code nào vẽ họ trong làng — hình trong làng của 3 người
   vẫn là code-drawn trong `src/village_props.ts` (`drawHealer` kind 50,
   `drawGranny` kind 96 — file của agent POI). Chỉ Bà Ngoại là đã nối:
   `pixelGrandmaSheet` → `npc_ba_ngoai_v12.png`, chân dung thoại ở ô (2,0),
   `game.ts` không cần sửa (đã xác minh bằng strip, chưa kích hoạt thoại
   trong game). Việc thay hình trong làng của Ba Tư/Chú Sáu/Bà Ngoại chờ
   coordinator quyết (chạm file POI).
7. **Chấp nhận từ trước**: miệng Ông Ba khi talk bị râu trắng che (talk vẫn
   đọc qua tay giơ); nút thắt dây nón Bác Tám đọc như chấm đỏ nhỏ gần má;
   kính Chú Bảy sáng, hơi giống kính bơi (điểm nhận dạng cố ý).

## CHƯA CHỤP / GHI CHÚ

- **Cạnh zombie**: không có zombie nào tới được sân trong các lần chạy
  headless (~1fps, zombie đi từ rìa map quá chậm). Cùng 1 lệnh blit canvas
  nên không đổi cách sheet hiển thị; để coordinator bổ sung nếu cần.
- **3 độ phân giải** (1280×720 / 2560×1440 / 800×600): sceneCanvas cố định
  960×540 virtual, trục này là mức engine; chỉ chụp viewport 1920×1080.
- **Chân dung Bà Ngoại trong thoại**: đã xác minh ô bust (2,0) bằng strip
  + đường code không đổi; chưa kích hoạt hội thoại thật trong game.
- **Sương mù, nền bùn/cầu/xuồng**: chưa chụp riêng; các trục giờ/nền/hoạt ảnh
  đã phủ đủ để kết luận sheet đạt.

## Bài học headless (bổ sung cho hero-v12/ISSUES.md)

- Ảnh NPC load LƯỜI trong `drawPerson`: dân ngoài màn hình thì ảnh chưa
  bắt đầu tải. Chụp ma trận phải preload + đợi 2 khung hình sau khi đặt
  pose, không thì khung đầu là fallback (bake/roles) gây hiểu nhầm.
- `working = t01 0.08–0.46`: ngoài giờ này dân về nhà (state HOME, không vẽ)
  — shot đêm phải kéo dân ra sân + set `state='OUT'` ngay trước crop.
- 2 dân chung nhà đứng chồng nhau: shot cá nhân phải tách riêng (đẩy người
  còn lại về -9999) mới sạch.
- `updateVillagers` với act WALK đi về điểm làm (jx/jy), KHÔNG đi về wx —
  đặt wx để chụp walk không có tác dụng; muốn dân đi thì đổi jx/jy hoặc để
  nó tự đi rồi crop theo tọa độ live.

## npm run check:fast

PASS — EXIT 0, log `~/workspace/check-fast-npc-v12.log` (455 dòng, không có
FAIL; chuỗi chạy hết tới `check_fx_pixelfx`, check cuối). Full check 129 để
coordinator chạy sau.
