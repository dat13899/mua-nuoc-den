# NPC v12 — BRIEF (README 13.1, 13.5 bước 0)

Nhánh `redraw-chars`, worktree `~/workspace/mua-nuoc-den-redraw`.
KHÔNG dùng sheet NPC cũ làm đối chiếu (không mở/xem/copy/trace npc_crowd,
npc_roles, npc_girl, npc_fisherman, npc_poi, plaza_figures hay bất kỳ PNG
sprite cũ nào). Chỉ theo README + ảnh tham chiếu thật dưới đây.

## Brief chung (áp cho cả 11 người)

- **Phong cách:** chibi top-down miền Tây, đầu 22–24px / cao ~51px (thấp hơn
  hero v12 1–2px, kém nổi hơn hero), khung 64×64, neo (32,61), 1px = 1 đơn vị.
- **Ánh sáng:** trên-trái; mỗi vật liệu 4 tông, sáng ngả ấm, tối ngả lạnh;
  rim ấm mỏng mép trên-trái, phản chiếu nước lạnh nhẹ mép dưới-phải.
- **Mắt:** 5×6 (mi đậm, tròng 2 điểm sáng), lông mày 3–4px; hướng N chỉ thấy
  gáy/tóc/lưng áo. Không đen tuyền (#000000), không trắng tuyền.
- **Một thứ đọc được ở cỡ nhỏ mỗi người** (xem bảng dưới) + **1 điểm nhấn
  bão hoà ≤10% diện tích**; còn lại giảm bão hoà, kém nổi hơn hero.
- **Bảng màu chung:** da L #e8bd8a / #c98e5c / #a06a3e / DD #7c4a28;
  tóc đen #4a3826/#2c241e/#1c1612/#120e0b; tóc bạc #d8d2c4/#b0aa9c/#8a8478/#5e5a50;
  nón lá #efe0a8/#d9c078/#a88a52/#6a5230; quần tối #3a322a/#2a2420/#1e1a16.
  Áo mỗi người 4 tông riêng (hue-shift), xem bảng.
- **Layout mỗi sheet tên riêng:** 12 hàng × 8 cột = idle2/walk4/talk2/wave2
  × S/E/N (hàng 0–3 S, 4–7 E, 8–11 N). NPC ≤ 40 màu/sheet (check_sheet WARN
  >40, FAIL >64). Không bake bóng chân/FX.
- **4 dáng người:** trẻ (mảnh, vai hẹp), thanh (chuẩn), trung niên (bụng hơi
  to, vai rộng), già (lùn hơn ~3px, gù nhẹ, đầu hơi cúi). Kho bộ phận: tóc
  (ngắn/dài/búi/bạc), mũ (nón lá/khăn/kính), áo, vật cầm (gậy/đèn/giỏ/súng).

## Ảnh tham chiếu thật (`docs/art_tests/ref/ref-npc-*`)

| File | Nguồn | Lấy gì |
|---|---|---|
| ref-npc-farmer-a.jpg | vietnamtravel.com, 3 nông dân nón lá trên ruộng | Dáng nón lá + tỉ lệ đầu/người, áo bà ba rộng |
| ref-npc-farmer-b.jpg | gdeichmann-photo.com, cấy lúa đồng Mekong | Nón lá che mặt, tư thế cúi cấy, màu áo nhạt |
| ref-npc-oldwoman-a.jpg | joergen-due.dk, chân dung bà già áo hồng hoa | Nếp nhăn, tóc búi sau, khăn/băng đô, miệng móm cười |
| ref-npc-fisherman-a.jpg | goway.com, ngư dân xuồng + lưới | Nón lá dây cam, áo xám, lưới trắng — cho vai ngư dân/đám đông |
| ref-npc-vendor-a.jpg | myportfolio (Paul Hayden), gánh hàng rong caro đỏ | Đòn gánh qua vai + 2 giỏ 2 đầu, khăn/nón, áo caro |
| ref-npc-vendor-b.jpg | saffronphotos.com, bà bán hàng gánh áo hồng cánh sen | Đòn gánh + giỏ trái cây, màu áo nhấn bão hoà |
| ref-npc-oldman-a.jpg | rehahnphotographer.com, ông già râu trắng nón lá | Râu trắng dài, nón lá, nếp nhăn — mẫu Ông Ba |
| ref-npc-oldman-b.jpg | photoclub.io, ngư dân già râu trắng áo nâu | Râu trắng + áo nâu sẫm, da sạm nắng |

## Từng người (tính cách 1 câu + 3 màu chính + điểm nhấn + thứ đọc được)

| # | Người | Tính cách | 3 màu chính | Điểm nhấn ≤10% | Đọc được ở cỡ nhỏ |
|---|---|---|---|---|---|
| 1 | Anh Sáu (folkId 1) | Dân quân trẻ gan dạ, lúc nào cũng sẵn súng. | cam #c96a34, da ấm, quần tối | Súng trường đeo chéo lưng | Áo cam + súng chéo |
| 2 | Cô Ba (2) | Cô gái trẻ hay cười, tóc tết bím dài. | tím nhạt #8a5ea8, da ấm, tóc đen | Kẹp tóc đỏ #c83a2a | Bím tóc dài bên vai |
| 3 | Bác Tám (3) | Nông dân trung niên lầm lì, đội nón lá quanh năm. | nâu #8a6a44, rơm #d9c078, da sạm | Nón lá to che mặt | Nón lá + râu ngắn |
| 4 | Chị Tư (4) | Chị trung niên nhanh nhẹn, gánh hàng đi chợ sớm. | xanh lá #5a8a44, khăn rằn xanh, da ấm | Khăn rằn xanh quấn đầu | Khăn xanh + giỏ tre tay trái |
| 5 | Ông Ba (5) | Ông già chậm rãi, chống gậy, hay kể chuyện xưa. | nâu sẫm #7a5c38, râu trắng, da nhăn | Râu trắng dài tới ngực | Râu trắng + gậy tre |
| 6 | Bà Hai (6) | Bà già hiền, tóc bạc búi, áo tím than. | tím than #5a4a7a, tóc bạc, da nhăn | Chuỗi hạt gỗ cổ | Tóc bạc búi + khăn choàng |
| 7 | Chú Bảy (7) | Chú trung niên tròn người, đeo kính, hay tính toán. | caro xanh #5a7a9a, da ấm, quần tối | Kính tròn trắng | Kính tròn + bụng to |
| 8 | Dì Út (8) | Dì trẻ lanh lợi, gánh hàng rong khắp làng. | hồng #c87888, gỗ gánh, da ấm | Đòn gánh + 2 giỏ | Đòn gánh ngang vai |
| 9 | Bà Ngoại | Bà rất già, ngồi bếp lửa kể chuyện, đeo kính. | xanh lá đậm #4a7a3c, tóc bạc, khăn nâu | Kính tròn + khay trầu đỏ | Kính + tóc bạc + áo xanh lá |
| 10 | Bà Tư (thầy thuốc) | Bà lang trầm tính, túi thuốc đeo chéo không rời. | nâu đỏ #8a5c3c, lá thuốc xanh, tóc bạc | Túi thuốc + lá thuốc | Túi chéo + khăn trắng |
| 11 | Chú Sáu (thợ đèn) | Thợ đèn trung niên, đèn lồng vàng lúc nào cũng sáng. | xám #7a7a72, da sạm, nâu | Đèn lồng vàng #ffb84d | Đèn lồng vàng tay phải |

## Thumbnail silhouette 24×24 (bước 1)

4 dáng × 8–10 phương án, xem `thumbnails/thumb-*.png`.
**Chọn:** dáng trẻ — 02 (vai hẹp + bím tóc nhô 1 bên) + 07 (tay chống hông);
dáng thanh — 03 (súng chéo lưng) + 08 (đòn gánh ngang vai);
dáng trung niên — 01 (nón lá rộng) + 05 (bụng to + kính);
dáng già — 02 (gậy + râu nhô trước ngực) + 06 (búi tóc + khăn choàng).
Lý do: mỗi phương án có ≥2 chỗ nhô khỏi thân (R13.2), đọc được ở 24px
khi tô đặc; các phương án loại là thân vuông trơn hoặc nhô quá 3 chỗ gây rối.

## Sheet đám đông / vai trò (giữ layout cũ để code cũ dùng được)

- `npc_roles_v12.png`: 5 hàng vai trò (CANH_GAC/NONG_DAN/THO/BUON_BAN/
  DAN_THUONG) × 9 cột (idle2, walk4, work2, wave1), hướng E, vẽ mới hoàn
  toàn. Mỗi hàng 1 món đặc trưng: súng (canh gác), nón lá + cuốc (nông dân),
  búa (thợ), đòn gánh (buôn bán), tay không (dân thường).
- `npc_girl_v12.png`: 1 hàng × 6 cột (idle2, walk4), hướng E: cô nông dân
  trẻ, bím tóc + đòn gánh nhỏ. Fallback cho dân nữ chưa có sheet tên riêng.
- `npc_crowd_v12.png`: giữ lưới 5×4 khung 64×64 như code `drawCrowdFace`/
  `CROWD_*` đang dùng (mặt 0–7, tóc rời, kid, militia, stranger), vẽ mới
  toàn bộ 20 khung, hướng E, mỗi khung 1 dáng + 1 món đặc trưng
  (nón lá nông dân, lưới ngư dân, đòn gánh bán rong, gậy người già).

## Tích hợp (README 14.2)

- `src/assets.ts`: load 11 sheet tên riêng + roles/girl/crowd v12
  (giữ nguyên phần zombie/boss của agent zombie — chỉ thêm hunk NPC,
  commit bằng `git add -p`).
- `src/villagers.ts` `drawPerson`: folkId 1–8 → sheet tên riêng theo
  `folkName(id)`; còn lại giữ đường roles/girl (đổi sang file v12,
  offset chân −61 thay vì −64 cho neo (32,61)).
- Bà Ngoại: chân dung thoại dùng ô (col 2, row 0) của
  `npc_grandma_v12.png` — ô này vẽ riêng chân dung bust (đầu + vai lớn)
  để `game.ts` (dòng ~22252 `drawImage(gImg, 128, 0, 64, 64, …)`) khỏi sửa.
- Bà Tư / Chú Sáu trong game hiện vẽ bằng code (`drawHealer` kind 50,
  `drawGranny` kind 96 trong `src/village_props.ts` — file của agent POI):
  sheet v12 vẽ xong + load sẵn, việc thay figure code bằng sheet để
  coordinator quyết sau (ghi vào ISSUES.md).
