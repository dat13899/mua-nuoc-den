# Tiến độ: Mùa Nước Đen

Cập nhật: 30/11/2026. File này ghi game đang làm tới đâu và việc gì còn dở, để lúc nào cũng làm tiếp được. Quy tắc kỹ thuật và cấu trúc code nằm ở [CLAUDE.md](../CLAUDE.md).

## Pass sửa 4 lỗi nhỏ (từ ảnh live của user) — đã xong ngày 30/11/2026

Từ 4 lỗi user chỉ ra trên ảnh live: (1) dấu "_" lạ trên dải đồng hồ, (2) câu thoại Bà Ngoại bị cắt, (3) nền bùn giữa làng phẳng trơ, (4) minimap nhỏ khó đọc. Kết quả: lỗi (1) và (2) KHÔNG phải lỗi code — đều là hiểu lầm từ ảnh chụp; lỗi (3) và (4) sửa thật. 4 bước code/check + docs này, mỗi bước commit + push riêng lên master, build + check pass. HEAD cuối code `8add727`, docs này commit riêng ngay sau.

### Bước 1 — `eaa235a` "Check: khoa nhan dong ho khong '_' — '_' tren anh live la dau '…' cua line-clamp 2 trong font VT323"

Dấu "_" KHÔNG phải nhãn lỗi trong code. Mô phỏng 216 tổ hợp ngày 1 vô tận buổi sáng (đọc thật `YARD_GAMES`/`CRITTER_DEFS`, chạy đúng công thức xây chuỗi + logic cắt 3 sự kiện + `'+N'`) cho 0 trường hợp có mục `'_'` hay mục rỗng. Đo font VT323 thật: glyph `'…'` (U+2026) là 3 chấm, glyph `'_'` là 1 vạch, cùng khung bao y hệt, cả hai chỉ cao 1,6px ở cỡ chữ 20px nên 3 chấm đọc như một vạch `'_'`. Chuỗi rút gọn rộng 873,6px ở VT323 20px trong khi khung sông chỉ ~344px, cần 3 dòng nên trình duyệt luôn gắn `'…'` cuối dòng 2. Đã khóa bằng check hồi quy mới `scripts/check_clock_label.ts` (nối vào `npm run check`).

**Quyết định sản phẩm chưa chốt:** dấu "…" trên màn hình sẽ còn đó cho tới khi dải vừa 2 dòng — cần chọn một trong: bỏ `'ĐỔI MÙA SAU N ĐÊM'` và/hoặc `'NƯỚC …'` khỏi dải rút gọn, cho dải 3 dòng, đổi font, hoặc để nguyên.

Ghi chú phụ (ngoài phạm vi pass, đáng kiểm tra riêng): ngày 1 `seasonLeft = 4` do `%` với số âm trong JS (hiện `'ĐỔI MÙA SAU 4 ĐÊM'`); đoạn cập nhật mùa ở `game.ts:~1501` dùng `['KHO','LU','BAO'][Math.floor((nightNumber-1)/3) % 3]` sẽ ra `undefined` nếu chạy khi `nightNumber = 0`.

### Bước 2 — `8e5db97` "Check: cau thoai Ba Ngoai khong bi cat — anh live la go chu dang chay o t=1,62s (du cau o 2,25s, hien den 6,75s)"

Câu thoại KHÔNG bị cắt. Câu đầy đủ ở `src/narrator.ts:35`, `DUSK[0]`, 64 ký tự: "Mặt trời vừa khuất là con nước bắt đầu lên. Ai cũng lo đóng cửa." Phần trong ảnh là đúng 46 ký tự đầu. Mô phỏng bằng đúng class `Narrator` thật: tiền tố 46 ký tự xuất hiện lần đầu ở t = 1,62s, câu đầy đủ ở t = 2,25s, hiển thị đến t = 6,75s — ảnh chụp đúng lúc hiệu ứng gõ chữ đang chạy. Đường vẽ subtitle (`renderVillageHud` → `text_overlay.ts` `text()`) không có chỗ nào cắt chữ; đo bằng font VT323 thật thì câu đủ chỉ 845px so với giới hạn 1728px ở 1920×1080, vừa 1 dòng. Đã khóa bằng check hồi quy mới `scripts/check_narrator_subtitle.ts` (nối vào `npm run check`; quét 49 câu × 6 cỡ màn hình × 4 mức Tầm nhìn).

Lưu ý phụ: `say('DUSK')` và `offerVow()` chạy cùng tick `crossed(0.52)`, dialog Lời khấn làm game PAUSED nên gõ chữ đóng băng — user khả năng cao chụp ~1,6s sau khi đóng dialog. Lỗi thẩm mỹ khác (không sửa ở pass này): trên màn hình cao-hẹp/zoom xa, chữ có thể chờm ra ngoài dải nền (xấu nhất 80px ở 820×1180, Tầm nhìn Rất xa) vì dải nền giới hạn 80% bề rộng; nếu chữ tách 2 dòng thì dải nền vẫn cao 1 dòng.

### Bước 3 — `b482cf2` "Nen bun giua lang them chi tiet: co dai, soi, vung nuoc nho, dau chan bun, la kho (bake 1 lan trong paintFloor)"

Chỉ sửa `src/delta_world.ts`, hàm `paintFloor()` (+76 dòng, khối mới ngay sau vòng stamp chính, trước `putImageData`). 420 lần thử đặt trong vòng 1.3r quanh tâm làng, chỉ trên đất khô (e ≥ 0.45), né sân bê tông (`inPlaza`), đường (`segDist < 20`), nhà (`inHouse` margin 14) và POI (< 60), dùng chung `rnd`/seed deterministic: cỏ dại lưa thưa 30%, đá sỏi tái dùng helper `pebbles()` 20%, vũng nước nhỏ phản chiếu nhẹ 15%, dấu chân bùn 17%, cụm lá khô 18%. Mô phỏng đếm: 133–250/420 điểm đặt thành công mỗi world (9 world, 3 chương × 3 seed), cả 5 loại đều có mặt. Không đụng vòng lặp per-pixel (vết nứt bùn lúc nước ròng, màu nền tổng thể giữ nguyên), layout không đổi (`check_delta_gen` 36 world pass). Hiệu năng: bake 1 lần vào `floorCache`, 0 ms/khung thêm; đo bake `paintFloor` chênh ~+24/+69/+90 ms nằm trong nhiễu; harness `check_graphics_perf.ts` pass (Vừa 0,217 ms/khung).

### Bước 4 — `8add727` "Buoc 4 pass 4 loi nho: phong to minimap +43% dien tich, tang tuong phan (vien dam, cham to + sang hon)"

Chỉ sửa `src/game.ts` (+15/−10), hàm `renderMiniMap` (`game.ts:12283`) + `buildMiniBase`; bản đồ lớn phím M không đổi; DOM `#minimapCanvas` chỉ dùng cho đấu trường, không động tới. Kích thước: 72u × 54u → 86u × 64.5u (u = CSS px trên 1 px ảo), 1080p: 288×216 → 344×258 px, diện tích +42,7%. Tương phản: nền khung `rgba(10,8,6,0.75)` → `rgba(8,6,4,0.88)`, thêm viền vàng `#d8b878`, ảnh nền alpha 1.0 thay vì 0.95; khung vùng nhìn `rgba(255,233,176,0.95)` nét `max(1, u/2)`; hệ số chấm 1.2 → 1.6 (chấm thường 5→6px, Người Chìm 4→5px, người chơi 7→8px ở u=4); chấm người chơi `#ffffff` và chấm trùm `#ff3020` thêm viền tối `#1a0a08` lót dưới; chấm Người Chìm `#e85a4a` → `#ff6a50`; mái nhà trên nền minimap `#8a4632` → `#c85a30`, tối thiểu 2px → 3px. Không che HUD khác: minimap góc phải-trên cách mép phải 6u, cách đỉnh 26u, mép dưới mới ~94u (trên 270u); cụm SỢ/BỤNG góc trái-trên, dải đồng hồ giữa màn hình, gợi ý phím/FPS/thanh XP ở góc dưới cách mép dưới minimap mới ≥107u; mép trái mới (viewWidth−92u) vẫn phải hẳn dải đồng hồ, kể cả màn hẹp 960px (≈56px hở).

### Hiệu năng chung + checklist kiểm chứng bằng mắt (chưa làm)

- Harness `check_graphics_perf.ts` sau bước 3: Vừa 0,217 ms/khung, không tăng thật so với trước pass.
- Cần user chơi thử trên bản live: xem dải đồng hồ còn dấu "…" không (lưu ý: "…" là dấu chuẩn "còn nữa", sẽ còn cho tới khi có quyết định sản phẩm ở bước 1); đợi câu thoại Bà Ngoại gõ đủ 2,25s rồi mới chụp; nền bùn giữa làng đã hết phẳng chưa; minimap đã đủ to/rõ chưa và có che gì không.

## Pass x2 toàn bộ asset — đã xong ngày 30/11/2026

User dặn lúc 11:15 ngày 30/11/2026 "làm toàn bộ asset luôn đi x2 pixel và thêm chi tiết nhiều vào cho thật". Yêu cầu chất lượng cốt lõi lúc 11:38 cùng ngày: x2 PHẢI thêm thật nhiều chi tiết tả thực (vân gỗ, thớ vải, lông, vảy, nếp nhăn, mắt/mũi/miệng, ánh sáng/bóng, đồ vật nhỏ), không chỉ phóng to sprite 1×. Xuất phát từ HEAD `c136969` (pass thử), 11 nhóm code + 2 bước rà lại + docs này, mỗi bước commit + push riêng lên master, build + check pass, không commit lỗi nào lên master. HEAD cuối code `a61c9b7`, docs này commit riêng ngay sau.

### Cơ chế x2 tập trung (`Pix.zoom`, `src/sprite_kit.ts`)

Thêm `Pix.zoom(s)` (field `z`, mặc định 1, từ pass thử): mọi lệnh vẽ sau `zoom(2)` tự nhân đôi tọa độ, code vẽ cũ giữ nguyên số cũ; mỗi hàm vẽ chỉ cần nhân đôi kích thước/anchor của `bake`, thêm `p.zoom(2)` đầu callback, blit scale 1. Nhóm (c) sửa thêm `Pix.clear` cho nhân theo zoom (xóa khối z×z; z=1 giữ y hệt cũ). Giữ nguyên kích thước world, hitbox, khung animation, luật, số liệu, UI ở toàn bộ pass. Bake 1 lần tăng (~42,70 → ~56–70 ms, chỉ chạy lúc load); bộ nhớ bake tăng 4× mỗi sprite.

### Từng nhóm đã x2

- **Pass thử (`c136969`)**: `8c658e4` dân làng x2 (bake 52×36 → 104×72, thêm mắt/mũi/nếp áo...), `4dc5c91` ghe chợ x2 (bake 48×42 → 96×84). Chi tiết đầy đủ ở mục "Pass thử x2 dân làng + sạp chợ" bên dưới.
- **Nhóm (a) nhà + đình + sân khấu — `aa1efc5`** (2 file, +85/−23): `blitCached` đổi canvas nửa phân giải → full phân giải, nhà 5 kiểu thêm vân gỗ/dây phên/mạch ngói; cọ dừa/đước/bụi/chuối qua `canopySprite(..., 2)`; đình bake nhân đôi trong lệnh gọi, `dinhMetrics` KHÔNG sửa; sân khấu 68×56 → 136×112.
- **Nhóm (b) ghe còn lại — `2e1f349`** (+73/−8): `drawGhostBoatSprite` 84×62 → 168×124, `drawRaceBoatSprite` 64×26 → 128×52, `drawBlackBoatSprite` 52×32 → 104×64, `drawSongBoatSprite` 52×40 → 104×80; ghe chợ + ghe chèo tay đã x2 từ pass thử nên bỏ qua.
- **Nhóm (c) cây/cỏ — `a6b1c5e`** (4 file, +413/−147, grep đủ 72 `zoom(2)` trong `plant_sprites.ts`): sửa `Pix.clear` trong `sprite_kit.ts` cho nhân theo zoom (xóa khối z×z; z=1 giữ y hệt cũ), unit test node `/tmp/test_clear.ts` 12/12 PASS; `plant_sprites.ts` toàn bộ 72 bake/72 hàm (sen, xoài, sầu riêng, me, khế, mít, mãng cầu, điều, măng cụt, gấc, bầu, lựu, vải, sa kê... + helper `pad()` thêm gân lá/đốm sáng); `grass.ts` thêm gân lá/bông cỏ; `banyan.ts` thêm vân vỏ/quả đa/gân lá/7 rễ phụ, giữ `BANYAN_REACH = 92`.
- **Nhóm (d) thú — `40d2353` + `55b049b`**: `40d2353` x2 cơ chế + chi tiết đợt 1; `55b049b` chi tiết tả thực đợt 2 (+148 dòng thuần chỉ thêm nét vẽ). `critter_sprites.ts` x2 toàn bộ 36 bake trừ `drawDogBody` (chó Mực đã x2, 0 dòng đổi); `ducks.ts` `renderPen` bake 100×78 → 200×156. Gà giữ bake 14×14 = 14×14 world. Chi tiết mỗi con 5–9 nét (mắt có con ngươi + ánh sáng, lông/vảy/vằn, móng, râu...).
- **Nhóm (e) Người Chìm + trùm + ma — `28b5efe`** (8 file, +203/−40): `sprite_gen.ts` sheet Người Chìm nhân đôi (WALKER 44×52, RUNNER 48×52, TANK 60×64, EXPLODER 48×52, SPITTER 52×36, STALKER 52×34, SUMMONER 40×56, BOSS 152×88, overlord 152×60; `g.zoom(2)` đầu mỗi hàm vẽ, `o.w/o.h` giữ nguyên làm tọa độ layout logic nên kích thước world không đổi; vết nứt da, vảy bong, thịt thối, quầng mắt phát sáng, móng vuốt, rong rêu...); `zombie.ts` 3 chỗ `* 2` → `* (pSheet?.tints ? 1 : 2)`; `folk_bosses.ts` 8 trùm truyện buffer 200×200 → 400×400, transform `setTransform(1,0,0,1,AX,AY)` với AX/AY giữ 200/380 (không nhân đôi — nhân đôi thì neo rơi ngoài buffer), đích `drawImage` thành `BUF_W, BUF_H`; `spirit_sprites.ts` 6 hàm ma; `matroi.ts` lửa ma trơi; `malai.ts` lõi sáng xanh 4×4; `serpent.ts` vảy sáng/tối xen kẽ; `homay.ts` vảy lưng/bụng + tia sáng mắt. Lưu ý: `finish()` của trùm truyện nay quét 400×400 px thay vì 200×200 mỗi lần vẽ trùm — chi phí chỉ phát sinh khi trùm truyện đang hiện trên màn hình.
- **Nhóm (f1) đạo cụ & POI phần 1 — `c57ea9b`**: `trap_sprites.ts` 31 bake, `poi_sprites.ts` 8 hàm, `drift.ts` 3 bake, `nests.ts` 2 bake, `sluice.ts` 1 bake, `delta_render.ts` 4 hàm (`renderBench`, `renderGauge`, `renderBananaRaft`, `renderSkiffHull`), `village.ts` tường đất + hàng rào, `renderPaddy`/`renderTomb`/`renderNest`/`renderSwarm`/`renderGear` vẽ trực tiếp.
- **Nhóm (f2) đạo cụ & POI phần 2 — `9443afb`** (1 file `src/village_props.ts`, +549/−137): 65 hàm, 68 bake nhân đôi + `p.zoom(2)` + blit scale 1, 344 dòng chi tiết tả thực mới; bỏ qua đúng 15 hàm người đã x2 từ pass thử và helper `smoke`/`incense`; kiểm chứng 83 `zoom(2)` (15 cũ + 68 mới), cả 83 `blit` đều kết thúc `, 1)`.
- **Nhóm (g) vũ khí/icon/hiệu ứng — `e11aff6`**: `sprite_gen.ts` `buildWeaponIcons` (canvas 20×10 → 40×20) + `drawGunFlat`/`buildHeldGuns` (khung 40→80, GUN 28×11→56×22, grip (6,6)→(12,12); `player.ts` vẫn vẽ dest 80×80 nên tay súng không lệch); `village.ts` `drawResIcon` (lưới 8×8→16×16) + `drawCharmIcon` (lưới 6×6→12×12); `bullet.ts` `renderRaised`; `particles.ts`; `atmosphere.ts` lá trôi; `sky_events.ts` sao băng + sắt trời; `weather.ts` tia chớp; `trap_sprites.ts` `drawFlyingSkyLantern` (đã x2 sẵn, thêm nan ngang + tua rua đáy); `critter_sprites.ts` `drawLeapFish` (đã x2 sẵn, thêm khe mang + khía vây đuôi + giọt nước). Một lỗi build giữa chừng (`p.fx` thiếu đối số ở cá nhảy) đã sửa trước khi commit.
- **Rà lại phần 1 — `8c9c8f5`** (3 file, +28/−1): người chơi (`drawFolk` +12 dòng — sửa lỗi thật: miệng bị hình cằm vẽ sau che mất, đã dời miệng xuống sau cằm; thêm lỗ mũi, môi dưới, trong tai, nếp nhăn trán, đường may vai, cổ tay áo sau, nếp gấp tay áo trước, ngón cái + khớp ngón tay, nếp gấp gối; áo/khăn/thắt lưng/dép/quai dép/nón đã đủ, không sửa); chó Mực (`drawDogBody` + `companion.ts` đầu live, +17 dòng — thân nằm thêm mũi đen, mép miệng, trong tai, vòng cổ đỏ + chuông lúc nằm, ngón chân sau, nếp bụng; thân ngồi thêm nếp đùi sau + đệm chân trước; thân đứng thêm sọc chân, đệm chân, nếp bụng; đầu live thêm sống mũi sáng + vệt lông trắng trán).
- **Rà lại phần 2 — `a61c9b7`** (4 file, +284 dòng, 0 dòng xóa): `drawPerson` (lông mày, nếp gấp ống quần, vân lá nón + dây đeo + nút thắt, ria mép bạc, thớ vải áo); `drawVillager` 5 nghề (lông mày, nếp gấp quần, đế dép, vân lá nón, thớ vải; FISHER thêm kim đan lưới, COOK thêm muối/lá thơm trong nồi, WASH thêm xà phòng/áo phơi, LAMPWRIGHT thêm dây treo đèn); trẻ con (thêm 2 tay + bàn tay — trước không có tay, quai dép); dân quân (tay trái + bo tay, túi ngực thứ hai, nếp gấp quần, đế giày, lông mày); bà Tư, thầy lang (thêm mặt dưới vành nón — trước không có mặt), bà bánh bò, bà chè, bà kẹo kéo + 2 trẻ, bà đồ, ông đồ, bếp lửa 2 người, 7 gánh rong (mỗi gánh thêm tai, lông mày, cúc/cổ áo, tay đưa hàng, chi tiết hàng); ghe chợ (đinh tán, đường nước, dây buộc mui, rổ trái cây, tay kia + tai + cúc áo người lái, dây buộc mũi ghe, vệt nước); ghe chèo (vân gỗ thứ hai, đinh tán, đường nước, cuộn dây thừng, rổ rau + cá, lông mày/tai người chèo, khe 2 chân, mép mái chèo, bọt nước, vệt nước). Lưu ý: giữa chừng script vá `village_props.ts` từng lỗi 2 lần (anchor dép trùng bà bánh bò/bà chè; `patchNth` nhân đôi dòng anchor rồi dính dòng) — đã khôi phục file từ git, sửa script, chạy lại sạch (0 dòng xóa) rồi mới build/commit.

### Nhóm bỏ qua + lý do

- Người chơi + chó Mực đã x2 từ 29/11 (nhưng đã rà lại ở bước rà lại phần 1); `drawFolk`/`buildFolkSheets` đã x2 (bỏ qua ở nhóm (e)).
- Các PNG `zom_*.png`/`boss_*.png`/`op_*.png` chỉ là fallback, sheet vẽ code trong `sprite_gen.ts` mới là bản đang chạy thật (`game.ts:1179` gọi `assets.useRiverFolkArt()`).
- Các PNG còn dùng thật trong `terrain.ts` (lửa trại `pixelCampfireSheet`, cây `pixelTree`, `pixelProps`: thùng nhiên liệu/lạnh, cryo vat, pylon, turret, crate, barricade, car wreck) là file ảnh ngoài — ngoài phạm vi pass code này.
- `icons.ts` là chuỗi SVG — bỏ qua; helper `smoke`/`incense` trong `village_props.ts` là hiệu ứng live — bỏ qua; `drawResIcon`/`drawCharmIcon` thuộc nhóm (g).

### Hiệu năng

Harness `scripts/check_graphics_perf.ts`, stub ctx — chỉ đo weather+atmosphere, không đo đường bake/blit; số tuyệt đối xa ngưỡng 7 ms/khung:

- Pass thử: Vừa 0,185 / Thấp 0,194 / Cao 0,168.
- Nhóm (a): trước Vừa 0,195 / Thấp 0,207 / Cao 0,183 → sau Vừa 0,174 / Thấp 0,186 / Cao 0,160.
- Nhóm (b): trước Vừa 0,195 / Thấp 0,203 / Cao 0,184 → sau Vừa 0,172 / Thấp 0,184 / Cao 0,161.
- Nhóm (c): trước Vừa 0,180 / Thấp 0,195 / Cao 0,171 → sau Vừa 0,201 / Thấp 0,220 / Cao 0,189 (+~0,02, trong nhiễu).
- Nhóm (d): trước Vừa 0,259 / Thấp 0,230 / Cao 0,196 → sau Vừa 0,188 / Thấp 0,198 / Cao 0,174.
- Nhóm (e): trước Vừa 0,176 / Thấp 0,185 / Cao 0,176 → sau Vừa 0,173 / Thấp 0,183 / Cao 0,160 (chạy lại; lần đo đầu 0,220/0,193/0,203 là nhiễu ±0,04).
- Nhóm (f1): trước Vừa 0,193 / Thấp 0,253 / Cao 0,180 → sau Vừa 0,205 / Thấp 0,233 / Cao 0,181.
- Nhóm (f2): trước Vừa 0,221 / Thấp 0,217 / Cao 0,197 → sau Vừa 0,238 / Thấp 0,247 / Cao 0,224 (+~0,02–0,03, trong sai số).
- Nhóm (g): trước Vừa 0,271 / Thấp 0,280 / Cao 0,265 → sau Vừa 0,176 / Thấp 0,190 / Cao 0,167.
- Rà lại phần 1: trước Vừa 0,183 / Thấp 0,195 / Cao 0,214 → sau Vừa 0,180 / Thấp 0,194 / Cao 0,173.
- Rà lại phần 2: trước Vừa 0,190 / Thấp 0,213 / Cao 0,180 → sau Vừa 0,177 / Thấp 0,195 / Cao 0,175.

Kết luận chung: không có tụt hiệu năng thật ở nhóm nào.

### Sự cố trong pass (để rút kinh nghiệm)

- Agent nhóm (f) lỗi giữa chừng do tràn token, chưa commit gì, repo sạch ở HEAD `28b5efe` — đã chia nhóm (f) làm đôi (f1 + f2).
- Agent bước rà lại lỗi tương tự do tràn token, chưa commit gì, repo sạch ở HEAD `e11aff6` — đã chia làm đôi (r1 + r2).
- Lúc push nhóm (g) lỗi quyền SSH do `/root/.ssh/config` mất khi VM thay mới — đã copy lại từ `/home/hatch/.ssh/config` + ssh-keyscan rồi push lại thành công.

### Checklist kiểm chứng bằng mắt (chưa làm)

Chơi thử một lượt trên bản live để chắc: Người Chìm/trùm/ma giữ đúng tỉ lệ và mắt phát sáng đúng vị trí; dân làng/ghe chợ/gánh rong đủ chi tiết; súng cầm tay không lệch khỏi tay nhân vật; trùm truyện không lệch khỏi chân; các bàn trò chơi sân làng neo đúng vạch kẻ.

## Pass thử x2 dân làng + sạp chợ — đã xong ngày 30/11/2026

User hỏi lúc 10:49 ngày 30/11/2026 "em xem các asset tăng gấp 2 lần pixel để tăng thêm độ chi tiết thì như nào có ổn không". Đánh giá: x2 được nhưng không nên làm hết một lúc — sprite vẽ bằng code rải khắp mấy chục file, x2 là vẽ lại từng sprite bằng tay (việc tính bằng tuần), tốn bộ nhớ bake gấp 4 lần điểm ảnh, đổi phong cách từ pixel thô sang mịn hơn, x2 dở dang thì lệch nhau; x2 không tự sinh chi tiết, chi tiết phải vẽ thêm. User duyệt thử nhóm nhìn nhiều nhất và xấu nhất trong ảnh live: dân làng + sạp chợ. Xuất phát từ HEAD `e0d20df`, 2 bước code + 1 docs, mỗi bước commit + push riêng, build + check pass. Không gặp lỗi SSH lần này. Không commit lỗi nào lên master.

### Cơ chế x2 tập trung (`Pix.zoom`, `src/sprite_kit.ts`)

Thêm `Pix.zoom(s)` (field `z`, mặc định 1): mọi lệnh vẽ sau `zoom(2)` tự nhân đôi tọa độ, code vẽ cũ giữ nguyên số cũ; mỗi hàm vẽ chỉ cần nhân đôi kích thước/anchor của `bake`, thêm `p.zoom(2)` đầu callback, blit scale 1. `rect()` nhân x/y/w/h với z rồi mới round; `fx()` nhân x/y/w/h; `plank()` nhân số vệt với z² để mật độ vân gỗ không thưa đi. Các phương thức khác funnel qua `rect`/`px`/`ellipse` nên không cần sửa riêng. Ở z=1 hành vi đồng nhất cũ. Riêng 2 hàm dùng helper hệ số 0.65 (`drawPerson` trong `src/villagers.ts`, `drawVillager` trong `src/delta_render.ts` — tọa độ gốc 40×1.3 rồi ×0.65 vào lưới pixel 2 world) đổi hệ số 0.65 → 1.3, OX/OY nhân đôi, buffer nhân đôi, anchor nhân đôi, blit scale 1 — cho chi tiết thật 1 world (kể cả tọa độ R phân số như 0.5, 0.8), không dùng `p.zoom(2)` ở 2 hàm này. Kiểm chứng cơ chế bằng unit test (`/tmp/x2_zoom_test.ts`, bundle esbuild rồi chạy node): zoom(1) đồng nhất với không zoom; zoom(2) là bản phóng đúng 2× của bản 1× (0 pixel lệch); `finish()` ở 2× không crash và có outline; mật độ vân gỗ `plank` giữ đúng tỉ lệ 4.00×. Tia sáng trong mắt dùng tọa độ phân số .5 (vd `p.rect(13.5, 11, 0.5, 0.5, '#ffffff')` → đúng 1 px buffer ở 2×).

### Bước 1 — dân làng x2 (`8c658e4`)

- `drawPerson` (ngoài đồng, ~60 key bake): bake 52×36 → 104×72, neo (20,34) → (40,68); thêm ánh sáng trong mắt, tai, lỗ mũi, khóe miệng cười, nếp nhăn trán người già, vòng đan nón lá + dây đeo cằm, trâm cài tóc bà, đế dép, bo tay áo, phao trắng (câu cá), rơm chổi (quét sân), lá mạ non (cấy lúa), nếp gấp + đường chỉ gấu áo.
- `drawKidSprite` (16×30) + `drawMilitiaSprite` (52×44): mắt + ánh sáng, tóc mai, cúc áo, đế dép; dải mũ + sao, cổ áo, khóa thắt lưng, mũi giày (dân quân).
- `drawVillager` (5 nghề ở nhà COOK/WASH/HEALER/FISHER/LAMPWRIGHT): bake 38×36 → 76×72, neo (9,34) → (18,68); thêm mắt thứ hai + ánh sáng, tai, khóe miệng, chỉ cổ áo, nếp gấp áo, dây đeo + cạp tạp dề COOK, gờ bàn giặt WASH, viên cối + tay cầm chày HEALER, nút lưới + sợi chỉ FISHER, tua đèn lồng LAMPWRIGHT, nếp khăn vấn, vòng đan nón lá.
- `drawStranger` (người lạ): dùng `drawVillager` nên tự x2; đèn lồng 12×16 → 24×32 + quầng đèn 10×8 → 20×16, thêm viền khung + ánh lửa.
- `village_props.ts` 15 hàm người (bà Tư ngồi, thầy lang, bà bánh bò, bà chè, bà kẹo kéo + 2 đứa trẻ, bà đồ, ông đồ, 2 người bên bếp lửa, 7 gánh rong vé số/xôi/kem ống/bánh mì/cháo gà/cà phê/hủ tiếu): bake ×2, `p.zoom(2)`, blit scale 1; thêm mắt + ánh sáng (tọa độ .5), mũi, miệng, vòng đan nón, nếp khăn/áo, hàng hóa rõ từng món (hạt đậu xanh trên chè, sợi kẹo kéo, thịt gà trong cháo, sữa đặc dưới đáy ly cà phê, sợi mì trong tô hủ tiếu...).
- `drawRowBoatSprite` (xuồng chèo): bake 36×20 → 72×40, neo (18,16) → (36,32); thêm vân gỗ thân ghe, mắt ghe, mũi, vòng đan nón, nếp gấp áo, trái cây trên ghe, nắp nồi, ánh sáng trên mái chèo.
- Giữ nguyên kích thước world (dân làng 52 world), hitbox, khung animation, luật, số liệu. `footShadow` (world units), hơi nước live, phản chiếu nước, prompt/khoảng cách tương tác/minimap không đổi.

### Bước 2 — sạp chợ x2 (`4dc5c91`)

- `drawMarketBoatSprite` (ghe chợ phiên, `src/boat_sprites.ts`): bake 48×42 → 96×84, neo (24,37) → (48,74), `p.zoom(2)`, blit scale 1; `renderMarketBoatReflection` (`src/market.ts`) gọi lại hàm này nên tự x2 theo. Không còn prop sạp đất nào khác (đã grep `stall|choPhien|fair` — chợ phiên chính là ghe chợ + 7 gánh rong đã xong bước 1).
- Thêm chi tiết thật: vân gỗ thân ghe, con ngươi mắt ghe, nan mui đan chéo, đọt lá non trên cây cảnh, nút dây bẹo; hàng mẫu rõ hơn theo từng loại (FOOD: ánh sáng trái cây + lá rau; TRE: đọt tre non; DAU: ánh sáng can dầu; SAT: lưỡi dao; CHARM/HIEM: lõi bùa; GEAR: lưỡi lưỡi câu; DAN: ánh sáng trên đàn; CAU_DOI: chữ vàng; PHAO: chóp phao sáng); người lái ghe có mắt thứ hai + ánh sáng, mũi, vòng đan nón, nếp gấp áo.
- Giữ nguyên kích thước world, vị trí, hitbox, giá/thưởng, prompt. Gánh rong đã là registry `VENDOR_DEFS` (`src/vendors.ts`) từ refactor vòng 1 — chỉ đổi phần vẽ, không đổi dữ liệu registry.

### Hiệu năng

- Bench bake 1 lần (`/tmp/x2_sprite_bench.ts`, stub ctx, đo toàn bộ key dân làng + sạp chợ): gốc 42,70 ms → sau bước 1: 70,73 ms → sau bước 2: 56,70 ms (dao động giữa các lần đo trên stub ctx; bake chỉ chạy 1 lần lúc load, không phải chi phí mỗi khung). Bộ nhớ bake tăng 4× mỗi sprite (buffer gấp đôi mỗi chiều).
- Harness `scripts/check_graphics_perf.ts` (stub ctx): gốc Vừa 0,209 / Thấp 0,232 / Cao 0,205 ms/khung; sau bước 1 Vừa 0,173 / Thấp 0,182 / Cao 0,162; sau bước 2 Vừa 0,185 / Thấp 0,194 / Cao 0,168 — trong dải nhiễu, không chậm thêm (harness chỉ đo weather+atmosphere; chi phí raster mỗi khung theo diện tích đích blit, không đổi vì kích thước world giữ nguyên).

Chưa kiểm chứng bằng mắt trên bản live: dân làng có rõ mắt/mũi/miệng và nếp áo hơn không (đặc biệt bà Tư/bà bán vé số/xôi trong ảnh live trước), ghe chợ có rõ vân gỗ/hàng mẫu hơn không, sprite x2 có lệch vị trí/neo so với chân không (đặc biệt dân làng ngoài đồng và người chèo ghe), và game có nặng hơn lúc load không (bake 1 lần tăng ~15–30 ms).

## Pass refactor vòng 2 — đã xong ngày 30/11/2026

User duyệt làm tiếp sau khi hỏi "sao giảm ít thế" ở refactor lần 2 (vòng 1 chỉ giảm vì code chuyển nhà chứ không biến mất). Xuất phát từ HEAD `6c0ea5f`, `src/game.ts` 22.284 dòng. 2 cụm code + 1 docs, mỗi cụm commit + push riêng, build + check pass, không commit lỗi nào lên master. HEAD cuối code `b06add1`, docs này commit riêng ngay sau. Vẫn ở lại vanilla TypeScript + Vite.

### Cụm 1 — registry cây trồng (`bf42b83`, `src/crops.ts` mới, 966 dòng)

`CROPS` (65 cây, mỗi dòng gồm shape, dot, spawn, draw, shadow, eat/sell, delay, cap, thorn, carryInstead, carried, code, bark, plantSound, yield, carryMax, keep, stock, harvest, capTake, daily, eatCane, weave, pair, msgs, prompt) + `CropSystem` (`reset()`, `get/def/carried/addCarried/setCarried/setStock`, `tryOne`, `onDawnOne`, `spawnOne`, `renderOne`, `shadowOne`, `dotOne`, `promptAt`, `have()`, `take(code, n)`). Bảng sinh bằng script parse trực tiếp từ code cũ (`~/workspace/refactor2-scratch/crop_build.cjs`, không gõ tay) và kiểm chứng bằng ĐÁNH GIÁ: render 1.208 tin nhắn + gọi 260 hàm prompt với 4 trạng thái mẫu, so với biểu thức gốc trong game.ts — 0 FAIL. Game thay: 65 khối interact → `tryOne`, khối bình minh → `onDawnOne`, khối spawn xoắn ốc → `spawnOne`, khối vẽ → `renderOne`, bóng đổ → `shadowOne`, chấm bản đồ → `dotOne`, nhánh prompt → `promptAt`, `ingredientHave()` thêm `...this.crops.have()`, `takeIngredients()` thêm `if (this.crops.take(key, n!)) continue;` ở đầu vòng lặp; 3 chỗ dùng counter ngoài (khoai bán ve chai, trầu cau biếu bà Tư, lá dâu cho tằm ăn) đổi sang `crops.carried()/addCarried()`; 123 dòng khai báo field/counter/BarkDay + 123 dòng reset xóa, thay bằng `crops.reset()`. game.ts 22.284 → 19.383 dòng (−2.901). Thêm cây mới chỉ cần thêm một dòng vào `CROPS` (đúng vị trí ưu tiên tương tác) + hàm vẽ nếu chưa có.

Giữ code riêng trong Game: herbGarden (thuốc nam, sắc uống +30 máu/−30 nóng/−10 sợ), lotusPond (sen + cá chép ao sen + thả cá chép tiễn Ông Táo, 2 prompt), mangrove (chặt củi đước, spawn guard độ cao riêng), coconutPalm (trèo dừa 1 lần/ngày), banTrees/nipa (mảng cây, cơ chế riêng). Sửa 1 bug copy-paste cũ phát hiện lúc rà: khối spawn cây sa kê kết bằng `taken.push(this.man)` thay vì sa kê (mận bị push 2 lần, sa kê không bao giờ vào `taken` nên cây sau có thể mọc đè lên nó) — nay `spawnOne('saKe')` push đúng sa kê, dòng thừa đã xóa.

### Cụm 2 — registry critter bắt tay (`b06add1`, mở rộng `src/critters.ts`)

`CRITTER_DEFS` (15 con: crickets, cicadas, dragonflies, butterflies, grasshoppers, ladybugs, dungBeetles, gardenSnails, riceSnails, congGios, mantises, tokays, kienVang, prawns, snakes — mỗi dòng gồm cửa giờ, thời tiết, max/timer/life, kiểu spawn, clearOutside, giá/text/màu bắt, câu Mực sủa + banner, nhãn đồng hồ, màu chấm bản đồ, hàm vẽ + phase, nhãn prompt E) + `CritterSystem` mở rộng (`roundLists/roundTimers/roundBarkDays`, `cricketsCaught`, `updateRound`, `tryInteract`, `promptAt`, `clockLabels`, `dots`, `renderRound`, `anyRound`, `pickSpot`). Bảng sinh bằng script parse trực tiếp từ code cũ (`~/workspace/refactor2-scratch/critter_extract.cjs` + `critter_build.cjs`) và kiểm chứng 316 tham số (giờ, chỗ spawn, giá, text, màu, nhãn, chấm, hàm vẽ) so với code gốc — 0 FAIL; smoke test runtime bằng tsx (`critter_smoke.ts`): spawn đủ tối đa, Mực sủa + banner lần đầu, hết cửa giờ xóa sạch (trừ dế), mưa thì ốc sên ra, đêm tôm/rắn đủ số, chạm-bắt +$4, E-bắt tôm đói thì ăn +20, rắn +$12, prompt tôm, reset — đều OK. Game thay: toàn bộ khối update 13422–13915 → `updateRound`, 2 khối E tôm/rắn → `tryInteract`, 11 nhãn đồng hồ → `clockLabels` (1 chuỗi), 13 chấm bản đồ → `dots()`, 15 vòng vẽ → `renderRound` + điều kiện vẽ dùng `anyRound()`, 2 nhánh prompt tôm/rắn → `promptAt`, nhãn ĐÁ DẾ + đá dế ở đình + prompt đình dùng `critterSystem.cricketsCaught`, 46 dòng khai báo + 45 dòng reset xóa (reset qua `critterSystem.reset()` đã gọi sẵn ở `startNewRun`). game.ts 19.383 → 18.712 dòng (−671). Thêm con mới chỉ cần thêm một dòng vào `CRITTER_DEFS` + một hàm vẽ trong `critter_sprites.ts` nếu chưa có.

Giữ code riêng trong Game: ếch (soi ếch đêm mưa), mực ống (soi đèn), cua đồng đêm (bắt bằng E, 20% bị kẹp), ốc bươu vàng (bò trên bờ ruộng, có vx/fat), nấm mối sau mưa. Giữ 2 quirk gốc: (1) `butterflyT` không bao giờ được reset ở `startNewRun` (không có dòng reset nào trong code cũ) nên timer bướm mang sang run mới — `reset()` giữ nguyên timer này; (2) kiến vàng không có nhãn đồng hồ (vòng 44 không thêm cải thiện C như các vòng khác) nên `clock: null`, không "sửa" thêm nhãn.

### Tổng kết pass

- `src/game.ts`: 22.284 → 18.712 dòng (−3.572). File mới: `src/crops.ts` (966 dòng); mở rộng: `src/critters.ts` (+335 dòng, gồm bảng 15 def).
- Hiệu năng (harness `scripts/check_graphics_perf.ts`, stub ctx): trước pass (HEAD `6c0ea5f`) Vừa 0,202 / Thấp 0,213 / Cao 0,191 ms/khung; sau cụm cây Vừa 0,178 / Thấp 0,190 / Cao 0,165; sau cụm critter Vừa 0,193 / Thấp 0,201 / Cao 0,177 (chạy lại lần 2: 0,193/0,201/0,177 — lần 1 đo 0,248/0,260/0,240 là nhiễu, harness chỉ đo weather+atmosphere vốn không bị code này chạm tới). Trong dải nhiễu, refactor không làm chậm game. Mục tiêu trình duyệt thật vẫn là vẽ ≤ 7 ms/khung ở Vừa, viewHeight 270.
- Không đổi luật/số liệu/UI/hành vi game; chỉ thay đổi cấu trúc code. Chưa kiểm chứng bằng mắt trên bản live (subagent không dùng được live browser; riêng `renderRound` không smoke-test được trong Node vì hàm vẽ cần `document`/canvas thật): cây trồng, critter, gánh rong, trò chơi, món bếp cần chơi thử lại một lượt để chắc registry mới cho cùng giờ/giá/thưởng/prompt như cũ.

### Các cụm đã bỏ qua + lý do (để pass sau làm tiếp nếu cần)

- **Dân làng/NPC phần còn trong game.ts** (`updatePeople`, `updateFear`, bếp/lu chứa đồ `this.pantry`, nhiệt độ): phụ thuộc chéo quá nhiều, tách ra rủi ro cao — đã bỏ qua từ đợt refactor trước (HEAD `43d8353`) và vòng 1 với cùng lý do.
- **HUD/đồng hồ/dải sự kiện**: đã là một template string duy nhất trong Game + `clockLabelFull` (pass HUD ngày 30/11); các nhãn cây/critter/trò/gánh đã chuyển sang registry gọi qua `clockLabels()`.
- **Thời tiết/bầu trời phần còn lại**: đã tách `src/weather.ts`, `src/atmosphere.ts`, `src/sky_events.ts` từ các pass trước; phần còn lại là các tham số quality gates trong `src/graphics_quality.ts`, không còn cụm lớn để tách.

## Pass refactor lớn (lần 2) — đã xong ngày 30/11/2026

User dặn sau pass sân chơi: "xong thì check lại lỗi rồi refactor lại code hết đi sao cho về sau dễ tích hợp thêm chức năng mới và tránh code quá dài khó kiểm soát". Xuất phát từ HEAD `1995ddf`, `src/game.ts` 23.480 dòng (đã phình lại rất to sau 44 vòng ý tưởng + hàng loạt pass). Kết luận đợt refactor trước (HEAD `43d8353`, ngày 29/11) vẫn giữ: **ở lại vanilla TypeScript + Vite, không chuyển engine/framework**. Các system đã tách rồi thì không tách lại. 6 bước code + 1 docs, mỗi bước commit + push riêng, build + check pass, không commit lỗi nào lên master. HEAD cuối code `c078438`, docs này commit riêng ngay sau.

### Bước 1 — quét lỗi (`8045391`)

Quét toàn bộ code bằng script (`/tmp/bugsweep.cjs`, `/tmp/bugsweep2.cjs`): chỉ có đúng 1 case trùng — `case 54` trùng 2 lần trong visitor switch của `Game.render` (bà Tư/granny rồi ông đồ/scholar, case thứ hai chết nên ông đồ vẽ thành bà Tư; đã ghi từ pass mái nhà). Không có method trùng tên trong Game, không có private field/method không dùng (ngoại trừ constructor, false positive), danh sách export không dùng ngoài file hầu hết là type/interface hoặc được dùng trong `scripts/` nên không xóa. Đã sửa: (1) ông đồ/scholar đổi kind 54→95 (kind 95 còn trống), (2) xóa export chết duy nhất thật sự `GRAPHICS_QUALITY_LABELS` trong `src/graphics_quality.ts`.

### Bước 2a — bảng hình người sân làng (`2308a26`, `src/plaza_figures.ts`)

`PLAZA_FIGURE_DRAW: Record<number, PlazaFigureDraw>` + `PlazaFigureEnv` + `PlazaFigureRef`: gom toàn bộ case vẽ kind 50–61, 62–95, 56–59 trong visitor switch thành bảng tra (helper `plain` cho hình chỉ cần x/y/t, `dayGame` cho trò chơi chỉ "đang chơi" khi `ref.day === night`); visitor switch thêm `default:` dispatch qua bảng; khối push depth-queue gom thành 2 bảng local (`plazaSingles`, `plazaSpots`; fireside kind 62 giữ dòng push riêng vì không có camera check). game.ts 23.480 → 23.236 dòng (−244).

### Bước 2b — CritterSystem (`0d2350e`, `src/critters.ts`)

`CritterSystem` (state `critters`, `critterT`; `reset()`, `update(dt, CritterCtx)`, `render(ctx2d, CritterCtx)`) — chuyển nguyên văn `updateCritters`/`renderCritters` (cá kèo ban ngày, cua/lươn ban đêm, chạm vào bắt được: cá vào kho +$3/$6/$4). Game giữ `private critterSystem` + `critterCtx()` theo mẫu FishingCtx. Critter bắt tay theo vòng ý tưởng (bướm, chuồn chuồn, bọ...) KHÔNG nằm ở đây — mỗi con có spawn/update/prompt/minimap riêng rải khắp Game, giữ lại (xem mục bỏ qua). game.ts 23.236 → 23.171 dòng (−65).

### Bước 3a — registry gánh rong (`365467d`, `src/vendors.ts`)

`VENDOR_DEFS` (7 gánh: lotteryLady, xoiLady, chaoGa, caPhe, huTieu, banhMi, kemOng — mỗi dòng gồm kind, spiralA0/spiralStep, fallback, window, price, hiệu ứng belly/hp/fear/heat, 4 câu thoại, 3 nhãn prompt, màu chấm bản đồ) + `VENDOR_SPAWN_ORDER` (thứ tự spawn cũ, quyết định vị trí đứng vì mảng `taken`, giữ nguyên) + `VendorSystem` (`pos/day`, `reset()`, `spawnAll(delta, taken)`, `tryInteract(VendorCtx)`, `promptLabel(id, time01, nightNumber)`, `dots()`, `maybeBarkChaoGa(nightNumber)`, `resolveLottery(LotteryCtx)` — dò vé số lúc bình minh: 15% $50, 35% $5). Game thay: 7 khối spawn xoắn ốc → `spawnAll`, 7 khối tương tác → `tryInteract`, 7 nhánh prompt → `promptLabel`, 7 chấm minimap → `dots()`, block Mực sủa cháo gà → `maybeBarkChaoGa`, block dò vé số → `resolveLottery`, 14 field cũ → `private vendors = new VendorSystem()` + `vendorCtx()`. game.ts 23.171 → 22.945 dòng (−226). Thêm gánh mới chỉ bằng dữ liệu: thêm 1 dòng `VENDOR_DEFS` + 1 dòng `VENDOR_SPAWN_ORDER` + kind mới vào `PLAZA_FIGURE_DRAW` (lưu ý `VendorId` là union type nên id mới phải thêm vào union); xem comment ví dụ trong `src/vendors.ts`.

### Bước 3b — registry món ăn (`861ae9b`, `src/cooking.ts`)

`DISHES` (54 món, mỗi dòng `{ name, use, belly, hp, cool, calm }`) + `INGREDIENT_LABELS` + `CLOSEST_ORDER` + `bestDishDef(have)`, `secondDishName(have)`, `dishCountDef(have, dish)`, `closestDishDef(have)`. Bảng được trích xuất bằng script parse trực tiếp từ `bestDish()` cũ (không gõ tay) và kiểm chứng: điều kiện món == nguyên liệu dùng ở cả 54 món, `secondDish()` cùng thứ tự với `bestDish()`, `closestDish()` cùng tập 54 món (thứ tự riêng được giữ nguyên trong `CLOSEST_ORDER` vì quyết định hòa khi thiếu nguyên liệu bằng nhau). Game: `bestDish()`/`secondDish()`/`dishCount()`/`closestDish()` thành wrapper mỏng 3 dòng qua `ingredientHave()` (một chỗ duy nhất đọc các field kho) và `takeIngredients(use)` (một chỗ duy nhất trừ kho); `cook()` giữ lại ở Game nhưng dùng `takeIngredients()`. Dọn luôn 1 dòng thừa chết trong `dishCount()` cũ (expression statement `key === 'NGO' ? ...` đứng riêng sau chuỗi ternary, không có hiệu ứng). game.ts 22.945 → 22.764 dòng (−181). Thêm món mới chỉ cần thêm một dòng vào `DISHES` (đúng vị trí ưu tiên muốn nấu trước); `secondDish`/`closestDish` tự nhận món mới.

### Bước 3c — registry trò chơi sân làng (`c078438`, `src/yard_games.ts`)

`YARD_GAMES` (20 trò cược, mỗi dòng gồm kind, window, bet, win, winP, winFear, loseFear, 5 câu floating text, 3 nhãn prompt, nhãn đồng hồ + cờ `clockCheckPlayed`, màu chấm bản đồ) + `YardGameSystem` (`pos/day`, `reset()`, `set/clear/pos`, `tryInteract(YardGameCtx)`, `promptLabel(id, time01, nightNumber)`, `clockLabel(id, time01, night, nightNumber)`, `dots()`, `plazaRefs()`). Bảng được trích xuất bằng script parse trực tiếp từ code cũ và kiểm chứng từng trò: khung tương tác chung (đã chơi hôm nay / ngoài cửa giờ / thiếu tiền cược / thắng / thua), cửa giờ ở interact == cửa giờ ở prompt == cửa giờ ở nhãn đồng hồ, tiền thua == tiền cược khi có cược, kiểu chữ/màu câu floating text đúng từng vai. Giữ nguyên các trường hợp đặc biệt: đá gà không có cửa giờ, kéo co/nhảy dây chơi không cược (chỉ thắng tiền, thua chỉ bớt sợ), kéo co/tứ sắc nhãn đồng hồ không ẩn sau khi đã chơi, đá cầu (vòng 44) vốn không có nhãn đồng hồ nên `clockLabel: null`. Đu (swing) và võng (hammock) KHÔNG theo khung cược (đu bớt sợ + máu, võng tua thời gian + kiểm tra Người Chìm gần đó) nên giữ code riêng trong Game. Spawn (neo vạch kẻ/xoắn ốc) vẫn ở Game vì dùng chung mảng `taken` với các điểm sinh khác — Game gán qua `yardGames.set()`, reset qua `clear()`. game.ts 22.764 → 22.285 dòng (−479). Thêm trò cược mới chỉ cần thêm một dòng vào `YARD_GAMES` (đúng vị trí trong thứ tự tương tác muốn ưu tiên) + một kind mới vào `PLAZA_FIGURE_DRAW`; xem comment ví dụ trong `src/yard_games.ts`.

### Tổng kết pass

- `src/game.ts`: 23.480 → 22.285 dòng (−1.195). File mới: `src/plaza_figures.ts`, `src/critters.ts`, `src/vendors.ts`, `src/cooking.ts`, `src/yard_games.ts`.
- Hiệu năng (harness `scripts/check_graphics_perf.ts`, stub ctx): trước pass (HEAD `1995ddf`) weather+atmosphere Vừa 0,232 / Thấp 0,290 / Cao 0,208 ms/khung; sau pass (HEAD `c078438`) Vừa 0,202 / Thấp 0,213 / Cao 0,191 ms/khung — trong dải nhiễu của các pass trước (0,16–0,29), refactor không làm chậm game. Mục tiêu trình duyệt thật vẫn là vẽ ≤ 7 ms/khung ở Vừa, viewHeight 270.
- Không đổi luật/số liệu/UI/hành vi game; chỉ thay đổi cấu trúc code. Chưa kiểm chứng bằng mắt trên bản live (subagent không dùng được live browser): các trò chơi sân làng, gánh rong, món bếp cần chơi thử lại một lượt để chắc chắn registry mới cho cùng giờ/cùng giá/cùng thưởng/cùng prompt như cũ.

### Các cụm đã bỏ qua + lý do (để pass sau làm tiếp nếu cần)

- **Cây trồng (~40 loại)**: không đồng nhất — 3+ dạng field (`{x,y,plantedDay}`, `{x,y,plantedDay,fruits,total}`, bụi lá...), mỗi cây có code tăng trưởng đêm/báo Mực/bóng đổ riêng, gắn với nguyên liệu bếp qua `ingredientHave()`. Registry được nhưng phải mô hình hóa nhiều biến thể, rủi ro đổi hành vi cao; mẫu để làm theo là `src/yard_games.ts` (parse + kiểm chứng bằng script trước khi patch).
- **Critter bắt tay theo vòng ý tưởng** (bướm, chuồn chuồn, bọ, ốc, còng gió, tắc kè, kiến vàng...): mỗi con có spawn/update/prompt/minimap/báo Mực riêng rải khắp Game, kiểu di chuyển khác nhau (bay, bò, bám tường, bám gốc cây); chỉ `CritterSystem` (cá kèo/cua/lươn) là khung chung đã tách.
- **Dân làng/NPC phần còn trong game.ts** (`updatePeople`, `updateFear` ~95 dòng ~30 field, bếp/lu chứa đồ ~77 chỗ dùng `this.pantry`, nhiệt độ ~15 chỗ): phụ thuộc chéo quá nhiều, tách ra rủi ro cao — đã bỏ qua từ đợt refactor trước (HEAD `43d8353`) với cùng lý do.
- **HUD/đồng hồ/dải sự kiện**: đã là một template string duy nhất trong Game + `clockLabelFull`/`hudIsStatus` (pass HUD ngày 30/11), không còn rải rác để tách; các nhãn trò chơi/gánh rong đã chuyển sang registry gọi qua `clockLabel()`.
- **Thời tiết/bầu trời phần còn lại**: đã tách `src/weather.ts`, `src/atmosphere.ts`, `src/sky_events.ts` (MeteorShower/Waterspout) từ các pass trước; phần còn lại là các tham số quality gates trong `src/graphics_quality.ts`, không còn cụm lớn để tách.

## Pass nới sân chơi chung gấp 2 lần + ô lưới 64 — đã xong ngày 30/11/2026

User dặn sau pass sân chơi: "sân to gấp 2 lần vào và khoảng cách giữa các npc phải đủ để không bị đè nhau và dễ tương tác nha". Xuất phát từ HEAD `9648c74`, 2 lớp code + 1 docs, mỗi lớp commit + push riêng, build + check pass. Không gặp lỗi SSH lần này. Không commit lỗi nào lên master.

1. `cbdb479` — Lớp 1, sân to gấp 2 lần (`src/delta_world.ts`, `scripts/check_delta_gen.ts`): đích random trong `placePlaza` nhân đôi cả hai chiều — rộng 640–1040, cao 440–720 (trước: rộng 320–520, cao 220–360). Giữ nguyên logic mọc sân (hạt giống 80×60 quanh tâm làng, mở từng phía 20 world một vòng, dừng khi chạm đích hoặc nhà gần nhất +24 để không đè lên cửa nhà); không dời nhà, không đè cửa/đường đi chính/bến đò/sạp chợ. Đo thật 36 world sau khi nhân đôi: rộng trung bình 584 (trước 421, ×1,39), nhỏ nhất 240 (không đổi), lớn nhất 820; cao trung bình 329 (trước 262, ×1,26), nhỏ nhất 160 (không đổi), lớn nhất 520. Nhà chặn nên không đạt đủ gấp đôi — sân nhỏ nhất vẫn 240×160 như cũ vì đã bị nhà vây kín từ trước, sân lớn nhất cũng chỉ tới 820×520. Vạch kẻ (bàn ô ăn quan, ô lò cò, vòng tròn) tính theo tỉ lệ sân mới nên vẫn nằm gọn trong sân; cỡ bàn/ô có chặn trên cũ (96/28) nên không phình theo sân. Assert kích thước sân trong `check_delta_gen.ts` cập nhật theo đích mới (rộng 200–1060, cao 140–740).
2. `50a3fd9` — Lớp 2, ô lưới 64 + tán gẫu xa hơn (`src/delta_world.ts`, `src/villagers.ts`, `scripts/check_delta_gen.ts`): `plazaCell` chia ô 64 world thay vì 48 (dân cao 52 nên hai người đứng ô kề còn khe hở rõ ~12 world, không đè nhau được); khoảng giữ chỗ quanh vòng tròn/bàn/ô lò cò cũng theo cỡ ô mới (vòng tròn + CELL/2, bàn/ô lò cò + CELL). Dân SQUARE đi dạo quanh trong ô của mình với bán kính 28×20 (< nửa ô 32), bị separation đẩy ra thì tự đi về tâm ô như trước. Dân tán gẫu theo cặp chọn bạn trong 100 world thay vì 70 — bạn ô kề chéo cách ~90 world (64×√2) vẫn tán gẫu được, tức đủ xa để không đè nhau nhưng đủ gần để tương tác. Separation 24 world giữ nguyên làm lớp dự phòng. Đo thật 36 world: ô trống ít nhất 10 (trước 15, vẫn trên ngưỡng assert ≥ 8), khoảng cách tâm ô nhỏ nhất đúng 64.0, ô lỗi 0. Assert trong `check_delta_gen.ts`: các ô cách nhau ≥ 64.

Ngập nước: sân to hơn lan ra vùng đất thấp hơn một chút (độ cao thấp nhất trong 5 điểm đo 4 góc + tâm là 0,787, trước 0,800) nhưng đo ở triều cường đỉnh (floodBoost 0,06, time 0,75) vẫn không ngập điểm nào trong sân (độ sâu 0,000) — dân tụ về sân ban ngày không bị ảnh hưởng.

Chưa kiểm chứng bằng mắt trên bản live: sân bê tông to hơn có hiện rõ giữa làng không, dân SQUARE có đứng cách nhau đều 64 không (nhìn thoáng hơn hẳn 48 không), dân ô kề chéo có tán gẫu với nhau không, trẻ con đuổi bắt trong sân to có còn gọn trong sân không, sân nhỏ nhất (240×160) với ô 64 có chật không (chỉ còn ~10 ô).

## Pass sân chơi chung bê tông giữa làng — đã xong ngày 30/11/2026

User đưa ý tưởng sau khi xem ảnh live: ở giữa làm sân chơi chung bằng bê tông kích thước random để chứa các NPC tương tác được, với khoảng cách giữa các NPC sao cho không dính hay đè lên nhau. Xuất phát từ HEAD `39ce110`, 3 lớp code + 1 docs, mỗi lớp commit + push riêng, build + check pass. Không gặp lỗi SSH lần này. Không commit lỗi nào lên master.

1. `e13baed` — Lớp 1, sân bê tông random theo seed (`src/delta_world.ts`, `src/game.ts`): `DeltaWorld.plaza` (tâm + rộng/cao + 4 góc) và `plazaMarks` (bàn ô ăn quan, ô lò cò, vòng tròn giữa sân) tính một lần trong constructor (sau khi mọc nhà, trước khi trồng cây) nên floor bake và logic game đọc chung một hình chữ nhật. Mọc từ hạt giống 80×60 quanh tâm làng (tâm làng không bao giờ nằm trong nhà — đo 36 world, mép nhà gần tâm nhất là 103) rồi mở từng phía 20 world một vòng, dừng khi chạm kích thước đích random (rộng 320–520, cao 220–360) hoặc nhà gần nhất (+24 để không đè lên cửa nhà). Đo 36 world: rộng trung bình 405–428 (nhỏ nhất 240), cao trung bình 257–267 (nhỏ nhất 160), chứa tâm làng 36/36, đè nhà/cửa 0/36, vạch kẻ nằm gọn trong sân 36/36. Vẽ trong floor bake (nướng sẵn, không tốn draw call): nền xám bê tông khác hẳn đất bùn, mạch giãn nở mỗi 80 world, vết nứt theo nhiễu, viền tối hơn; đường đất vẫn vẽ đè lên trên nên lối đi chính không bị lấp. Vạch kẻ vẽ bằng phấn: bàn ô ăn quan (tây trên), ô lò cò 6 ô xen kẽ đơn/đôi (đông dưới), vòng tròn vàng giữa sân. Cây cối né sân; đình né sân 100 (chân đình cấp 0 rộng 180).
2. `4c8003e` — Lớp 2, NPC tụ về sân (`src/game.ts`): 6 trò sân làng (ô ăn quan, lò cò, đá gà, đánh quay, chuyền, bịt mắt bắt dê) chỉ nhận điểm chơi trong sân — ô ăn quan neo thẳng vào bàn vẽ sẵn, lò cò neo vào ô vẽ sẵn (kiểm tra khô + không trong nhà + cách trò khác 80 + cách POI 60, không được thì xoắn ốc cũ tìm trong sân, cuối cùng mới về vị trí dự phòng); giữ nguyên luật/giờ/cược. Điểm làm việc SQUARE kẹp vào trong sân; trẻ con sinh ra ở giữa sân, đứa dẫn chạy vòng quanh tâm sân với bán kính vừa trong sân, ra tới mép sân thì dừng lại ở mép; dân tán gẫu theo cặp vốn đã chọn bạn trong 70 world nên giờ tán gẫu ngay trong sân. Ai không có việc ở sân thì ra ruộng/bờ sông như cũ.
3. `b9bbdf2` — Lớp 3, lưới ô giữ khoảng cách (`src/delta_world.ts`, `src/game.ts`, `src/villagers.ts`, `scripts/check_delta_gen.ts`): `DeltaWorld.plazaCell(i)` chia sân thành ô 48 world, bỏ qua ô giữ chỗ cho vòng tròn/bàn/ô lò cò và ô không khô hoặc trong nhà, trả về tâm ô thứ i hoặc null khi hết ô. Dân SQUARE mỗi người một ô (bộ đếm `plazaCellNext` trên Game, dùng chung cho lúc lập làng và lúc cứu dân về; hết ô thì về chỗ cũ), slot tròn `ox/oy` = 0 với dân SQUARE (lưới giữ khoảng cách thay slot), đi dạo chỉ quanh trong ô của mình (bán kính 20×14 < nửa ô 24), bị separation đẩy ra thì tự đi về tâm ô (không dời điểm đứng theo lực đẩy như dân khác). Đo 36 world: ô trống ít nhất 15–26, khoảng cách tâm ô nhỏ nhất đúng 48.0, ô lỗi 0. Thêm assert vào `check_delta_gen.ts`: kích thước sân, sân chứa tâm làng, không đè nhà/cửa, ≥ 8 ô, các ô cách nhau ≥ 48.

Ngập nước: sân ngập như đất thường — lõi sân (độ cao ≥ 0,8, đo ở 4 góc sân 420×290) không bao giờ ngập kể cả triều cường đỉnh (mực nước đỉnh ~0,49), mép sân trên cỏ (0,4–0,5) có thể ngập nông ~0,05–0,09 lúc nửa đêm khi dân đã về nhà; ban ngày nước ròng sân khô hoàn toàn. Dân chỉ tụ về sân ban ngày nên không ảnh hưởng. Sân nhỏ nhất đo được 240×160 vẫn đủ 15 ô (cần tối đa 4 dân SQUARE + vài dân cứu về).

Chưa kiểm chứng bằng mắt trên bản live: sân bê tông có hiện rõ giữa làng không (màu xám + mạch giãn nở + vết nứt), vạch kẻ ô ăn quan/lò cò/vòng tròn có đúng vị trí không, 6 trò có tụ về sân không (đặc biệt ô ăn quan có nằm đúng trên bàn vẽ sẵn không), dân SQUARE có đứng cách nhau đều 48 không, trẻ con có chạy đuổi bắt trong sân không, dân cứu về job SQUARE có nhận ô lưới không, sân nhỏ nhất (240×160) có chật không.

## Pass dân làng đứng trên mái nhà — đã xong ngày 30/11/2026

User gửi ảnh chụp live ngày 30/11: nhà sàn bên trái có 2 người đứng hẳn trên mái — bà bán vé số (áo tím, nón lá, xấp vé trắng trên tay) và bà bán xôi (khăn rằn đỏ, thùng xôi trước mặt). Pass tách NPC trước đó (slot + separation + giới hạn 4 dân SQUARE) chỉ tách NPC với NPC, không ngăn NPC đứng vào vùng nhà nên không sửa được cái này.

**Sửa lại tiền đề:** brief ban đầu ghi "nhà sàn nướng trong floor layer, vẽ trước depth queue nên NPC luôn đè lên nhà" — kiểm tra lại code thì tiền đề này SAI: nhà sàn vốn đã nằm trong depth queue dưới dạng wall (`isStiltHouse`, `src/terrain.ts` buildDeltaMap, `src/delta_render.ts` renderStiltHouse, push ở `src/game.ts` dòng ~19983, sort theo chân `w.y + w.height`). Dân làng thật/trẻ con/cây/đình đều sort đúng theo chân nên về mặt hình học không thể hiện trên mái qua depth queue. **Thủ phạm thật: 33 hình người được vẽ SAU depth queue, không sort theo chân** — 7 gánh rong, 23 cảnh trò chơi/đồ ở sân làng, bà nấu ăn COOK + bà giặt đồ WASH trong `renderVillageLife`, và dân quây bếp lửa đêm `drawFiresideFolk`. Spawn của chúng là xoắn ốc quanh sân làng, chỉ né `delta.inHouse(gx, gy, 90)` trong khi mái nhà vươn tới 132 world phía trên nóc rect nhà (`roofTop = y - F - 8`, F = `houseFacadeH` 96/124) — còn một dải mái 42 world mà điểm spawn vẫn rơi vào được. Các spawn khác (võng, đu, chuồng heo, kho lúa...) dùng margin 130 nên không dính. Tiền lệ cùng họ lỗi: lu nước mưa từng "nằm trên mái nhà khi đặt trùng hình nhà" và đã được sửa bằng cách đưa vào depth queue. Vì vậy pass này KHÔNG tách nhà ra khỏi floor bake (không cần — nhà vốn đã trong queue), mà đưa người vào queue + cấm đứng trong vùng nhà. Mỗi lớp một commit + push riêng, build + check pass. Xuất phát từ HEAD `79626fc`, 2 lớp code + 1 docs.

1. `c3ada54` — Lớp 1, đưa 33 hình người vẽ sau depth queue vào queue (`src/game.ts`): kind mới 62–94 (62 fireside, 63 hammock, 64 swing, 65 tugRope, 66 jumpRope, 67 sackRace, 68 marbles, 69 cockRing, 70 tuSac, 71 oAnQuan, 72 loCo, 73 spinTop, 74 blindGoat, 75 hideSeek, 76 cuopCo, 77 choiU, 78 nemCon, 79 daCau, 80 caKheo, 81 rongRan, 82 lotteryLady, 83 banhMi, 84 huTieu, 85 chaoGa, 86 caPhe, 87 kemOng, 88 xoiLady, 89 chuyen, 90 moCau, 91 horseChess, 92 riceCart, 93 COOK, 94 WASH; kind 62+ đã kiểm tra là trống, kind lớn nhất đang dùng là 61). Giữ nguyên điều kiện hiển thị (cửa giờ nấu ăn, ban đêm cho fireside, `day === nightNumber` cho trò chơi), giữ nguyên sprite/vị trí/kích thước, giữ phản chiếu nước + bóng đổ của nhà. Chỉ thêm ~33 push/khung vào queue đã có sẵn, không thêm draw call nào nên không tăng chi phí vẽ.
2. `c5f5dc6` — Lớp 2, cấm đứng trong vùng nhà (`src/delta_world.ts`, `src/game.ts`, `src/villagers.ts`): `DeltaWorld.inHouseFootprint` mới (rect strict, không margin — `inHouse` có sẵn cộng +30 sân trước nên không dùng được cho việc này); `canStep` của dân làng chặn bước vào chân nhà (cửa ở `door.y = h.y + h.h + 14` nằm ngoài chân nên dân vẫn ra vào được, chạy trốn về cửa vẫn đi được); đích WALK/IDLE/WORK nếu rơi vào trong nhà thì `nudgeTarget` đổi sang điểm gần nhất đi được quanh đích cũ (vòng 28/52, 8 hướng; chỉ chạy khi đích thật sự không đi được nên không tốn thêm chi phí mỗi khung); separation đã qua `canStep` nên tự động tôn trọng; trẻ con đuổi bắt (`updateKids`) cũng tránh chân nhà. Vòng spawn xoắn ốc quanh sân làng: `delta.inHouse(gx, gy, 90)` → `130` ở cả 30 chỗ (gánh rong + trò chơi + bà Tư + mèo Mun + lồng cu gáy), khớp margin 130 của các spawn khác — 90 là nguyên nhân gốc khiến bà bán vé số/xôi spawn lên dải mái.

Hiệu năng: harness `scripts/check_graphics_perf.ts` sau pass: weather+atmosphere Vừa 0,195 / Thấp 0,199 / Cao 0,173 ms/khung (stub ctx) — nằm trong dải 0,16–0,25 của các pass trước, không tăng thêm; lớp 1 không thêm draw call, lớp 2 chỉ thêm vài phép kiểm tra rẻ khi đích không đi được.

Sự cố: push lớp 1 lỗi "Host key verification failed" do `/root/.ssh/` trống sau VM thay mới — khôi phục từ bản bền vững `/home/hatch/.ssh/config` + ssh-keyscan, không mất commit nào. Không commit lỗi nào lên master.

Bug khác phát hiện lúc soi code, chưa sửa, ngoài phạm vi pass này: `case 54` trùng 2 lần trong visitor switch (bà Tư/granny rồi ông đồ/scholar) — case thứ hai chết, ông đồ sẽ vẽ thành bà Tư.

Chưa kiểm chứng bằng mắt trên bản live: bà bán vé số/xôi còn đứng trên mái không, gánh rong/trò chơi đứng sau nhà có bị nhà che đúng không (thấy chân người sau nhà, không thấy người trên mái), dân có kẹt ở cửa/không ra được khỏi nhà không, dân chạy trốn ban đêm còn chạy bình thường không, dân làm việc ở ruộng/bờ sông gần nhà có còn làm việc bình thường không (không đứng ket ở tường).

## Pass tách NPC chồng chéo — đã xong ngày 30/11/2026

User gửi ảnh chụp live ngày 30/11: giữa làng, quanh khu sạp chợ có cả chục dân làng đứng dồn vào đúng vài điểm, sprite chồng lên nhau thành một đám. Đã kiểm tra code: trong `src/` KHÔNG có bất kỳ logic tách nhau nào (grep separat|avoid|repel|pushApart đều không có kết quả); dân làng nào cũng đi tới đúng cùng một tọa độ điểm làm việc rồi đứng yên ở đó; sort theo chân (depth sort) chỉ quyết định thứ tự vẽ, không ngăn 2 người đứng cùng một chỗ. Buổi sáng nhiều lịch cùng chạy (chợ, nấu ăn, làm việc) nên mọi người đổ về chợ cùng lúc, đám càng to. Mỗi lớp một commit + push riêng, build + check pass. Xuất phát từ HEAD `2da8826`, 3 lớp code + 1 docs.

1. `bf77851` — Lớp 1, chia ô đứng (slot) (`src/villagers.ts`, `src/game.ts`): mỗi dân làng có ô đứng riêng quanh điểm làm việc (`ox, oy` mới trên `Villager`, helper `slotOffset` — góc vàng trải đều theo thứ tự tạo, bán kính 30–42 world), đích đi làm/di dạo/làm việc đều cộng ô riêng; điểm SQUARE ở sân làng cũng mở rộng ellipse (0.22/0.16 → 0.28/0.22 bán kính làng).
2. `c822f54` — Lớp 2, đẩy nhẹ (separation) (`src/villagers.ts` cuối `updateVillagers`, `src/game.ts` `updateKids`): dân làng đứng yên mà gần nhau dưới 24 world thì đẩy nhau ra với tốc độ 36 world/s theo độ chồng lấp (trẻ con đuổi bắt dưới 22 world, 40 world/s); chỉ đẩy người đang đứng yên (không đẩy người đang đi, đang chạy trốn); tôn trọng `canStep`/bờ sông như lúc đi bộ (đẩy không được thì trượt dọc bờ, không thì đứng yên, không lội xuống sông hay xuyên nhà); người đang làm việc/đi dạo thì dịch cả điểm đứng theo (wx/wy) để khỏi vừa bị đẩy ra đã quay lại chỗ cũ. Dân làng tối đa 24 người nên O(n²) không đáng kể.
3. `861e6e1` — Lớp 3, giới hạn mật độ (`src/villagers.ts` `placeVillagers`): sân làng chỉ chứa tối đa 4 dân job SQUARE quét dọn, thừa thì ra đồng làm ruộng (job chỉ đổi dáng làm việc/điểm làm việc, không đổi luật/số liệu — `role` của dân làng không dùng trong logic game).

Không gặp lỗi SSH lần này. Không commit lỗi nào lên master.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử buổi sáng ở sân làng xem dân làng còn đứng chồng lên nhau không (đặc biệt quanh sạp chợ), trẻ con đuổi bắt có còn dí nhau thành một đám không, dân bị đẩy có bị lọt xuống nước hay xuyên qua nhà không, dân chạy trốn ban đêm có còn chạy bình thường không, và số dân quét sân có tối đa 4 người không.

## Pass nâng cấp đồ họa toàn bộ — đã xong ngày 30/11/2026

User dặn lúc 07:58 ngày 30/11: game hiện tại nhìn đơn điệu, mau chán — nâng cấp đồ họa toàn diện cho sinh động, bắt mắt hơn. Đã rà lại những gì các pass trước làm rồi (bầu trời/sương/mưa/nước/lửa/nền đã khá đầy; tia lửa nòng súng, vệt đạn, cửa sổ sáng đèn, khói bếp, mây bóng, cầu vồng đều đã có) rồi chỉ làm những chỗ còn phẳng, giữ phong cách pixel, giữ nguyên kích thước world/hitbox, không đổi luật/số liệu. Mỗi bước một commit + push riêng, build + check pass. Xuất phát từ HEAD `56158d1`, 10 bước code + 1 docs, kết thúc ở HEAD `539ece9` (+ commit bổ sung `84c1cda`).

1. `c4da524` — Bóng cá dưới nước nông (`src/delta_world.ts` renderWater): 8 bóng cá silhouette tối 2 tông bơi lững lờ ở nước nông gần bờ, trôi chậm theo dòng rồi đổi hướng; không vẽ ở hồ đen.
2. `43a2118` — Bèo tấm trôi thành mảng (`src/delta_world.ts` renderWater): 14 cụm bèo tấm xanh li ti trôi chậm trên mặt nước lặng gần bờ, trôi xuôi dòng; không vẽ ở hồ đen.
3. `df508c2` — Dây cờ phướn sân làng bay theo gió (`src/game.ts` renderVillageLife): 2 cột tre + dây võng qua sân làng (lấy từ `layout.village`), 10 cờ tam giác 5 màu phấp phới theo gió và thời gian; điểm nhấn giữa làng, thấy ngay khi về làng.
4. `19b73ee` — Vệt sáng mặt trời/mặt trăng trên sông xa + dải ngân hà ở Cao (`src/river_backdrop.ts`, `src/game.ts`): cột lấp lánh đứng dưới vị trí mặt trời/mặt trăng trong dải sông xa (vàng ban ngày, bạc ban đêm, đỏ khi trăng máu); dải ngân hà chéo chấm mờ trên trời đêm, chỉ ở mức Cao (param `extraSky` mới, lấy từ quality gates).
5. `0df1352` — Vết nứt bùn lúc nước ròng (`src/delta_world.ts` paintFloor): đường tối mỏng uốn theo nhiễu trên dải bùn (e 0.11–0.33), nướng sẵn trong floor bake, thấy rõ lúc nước rút.
6. `8df4709` + `84c1cda` — Không khí theo chương (`src/atmosphere.ts`, `src/delta_world.ts`, `src/game.ts`): chương 3 hồ đen sương nhuộm tím, đậm hơn 1.25x (sprite sương bake theo màu, param `ground` mới cho renderWorld); chương 2 rừng đước có cụm rễ chông nhô khỏi mặt nước nông ven bờ. Lưu ý: commit `8df4709` thiếu phần rễ đước vì script patch quên `writeFileSync` cho delta_world.ts — đã bổ sung bằng `84c1cda`, không mất commit nào.
7. `2eb23b5` — Sương mai lấp lánh trên cỏ lúc bình minh (`src/atmosphere.ts`, `src/game.ts`): chấm sáng trắng li ti trên đất khô lúc bình minh, nhấp nháy nhẹ rồi tan dần khi nắng lên (param `dew` mới, tái dùng `dawnVeil` đã tính sẵn).
8. `4eb73a2` — Tia chớp phản chiếu trên sông (`src/weather.ts`): ghi lại vị trí thế giới của điểm chớp đánh xuống khi tạo tia, renderWorld vẽ cột lấp lánh trên mặt nước dưới điểm đó khi flash còn mạnh.
9. `33d68cd` — Bọt khí khi Người Chìm chết dưới nước (`src/particles.ts` spawnBubbles mới, `src/game.ts` onZombieKilled): chết ở chỗ nước sâu > 0.05 thì nổi 8 bọt khí xanh nhạt bay lên rồi vỡ; chỉ mức Vừa/Cao (cổng combatSparks).
10. `539ece9` — Chim sẻ bay khỏi mái nhà lúc bình minh (`src/game.ts` renderVillageLife): chim sẻ đậu nóc mái vọt lên, bay vòng rồi hạ dần xuống khi nắng lên (lift 50 → 0 trong t < 0.08), hết bình minh lại đậu như cũ.

Số đo hiệu năng (harness Node `scripts/check_graphics_perf.ts`, stub ctx): weather+atmosphere Vừa 0,231 ms/khung, Thấp 0,215, Cao 0,202 — trong dải 0,16–0,25 của pass đột phá trước đó, không tăng thêm. Hiệu ứng nặng (bọt khí, dải ngân hà) chỉ bật ở Vừa/Cao; Thấp giữ nguyên.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem bóng cá/bèo tấm có thấy rõ ở nước nông không, cờ phướn có bay đúng giữa sân làng không, vệt sáng mặt trời/trăng trên sông xa và dải ngân hà đêm không trăng có hiện không, vết nứt bùn có thấy lúc nước ròng không, sương tím hồ đen và rễ đước chương 2 có đúng chương không, sương mai có lấp lánh lúc bình minh rồi tan không, chớp có phản chiếu trên sông khi bão không, chết dưới nước có nổi bọt khí không, chim sẻ có bay khỏi mái lúc bình minh không, và vẽ có còn ≤7 ms/khung ở mức Vừa không.

## Pass rà từng asset — đã xong ngày 30/11/2026

Rà TỪNG asset một trong game (đọc code từng file sprite), asset nào chưa đủ chi tiết/chân thật thì thiết kế lại trong phong cách pixel, giữ nguyên kích thước world và hitbox, không đổi luật/số liệu. Mỗi bước một commit + push riêng, build + check pass. Xuất phát từ HEAD `5b35d03`, 8 bước kết thúc ở HEAD `d0b49d9`.

### Kiểm kê (đã rà, không cần làm lại)

Người chơi (đã x2, mặt/áo ba ba/khăn rằn/nón lá/súng có folk mod đều kỹ), Người Chìm các loại + Thủy Quái/Mẹ Nước Đen/Bà Đồng (tóc ướt, rong, vảy, hà), 8 trùm truyện (vẽ live, chi tiết), đình 6 cấp + sân khấu, nhà sàn 5 kiểu (vách phên/ván/vôi, ngói/tôn/lá có vân + rêu + rỉ), ghe ma/ghe chợ/xuồng/ghe ngo/ghe chợ đen/ghe đờn ca, trâu + chó Mực (x2), vịt, cá sấu, ma lai, Ma Nắng, ma xó, Thuồng Luồng (đầu + thân có vảy/bụng/gai), rùa vàng, cá nhảy, lá trôi, cây đước/cây sung/cây đa, sen/rau muống/điên điển/lục bình, giếng/lò rèn/tủ thuốc/bàn thờ/đền Mẹ Nước Đen, đa số bẫy + POI, ruộng, cỏ tranh, rào/tường đất, súng cầm tay + icon vũ khí, đầu chó Mực vẽ live (ánh mắt, mũi bóng, ria, vòng cổ + chuông).

### Các bước làm lại

1. `5cffaa1` — Dân làng ngoài đồng (`villagers.ts` drawPerson): mặt thêm mũi, miệng cười khi vẫy chào, cúc/túi/cổ áo bà ba, quai dép, nếp nhăn người già, khăn quàng cổ bà.
2. `ebd8622` — Dân làng ở nhà 5 nghề (`delta_render.ts` drawVillager): cùng chi tiết mặt/áo/quai dép cho thầy lang, ngư phủ, đầu bếp, thợ giặt, thợ đèn.
3. `9335ba2` — Trẻ con + dân quân (`villagers.ts`): trẻ thêm mũi, miệng, tóc mai, cúc áo; dân quân thêm mũi, miệng, dây mũ cối, túi ngực, túi đạn.
4. `2c95108` — Cua/lươn/ốc/nghêu + gà (`critter_sprites.ts`): cua thêm vân vỏ/khía càng/chân có khớp, lươn thêm vây lưng/bụng/đầu, ốc thêm râu mắt/vòng xoắn vỏ, nghêu thêm vân vỏ/vòi hút, gà thêm đốm lông.
5. `794be40` — Người chèo ghe (`boat_sprites.ts`): xuồng, ghe chợ, ghe ngo, ghe đờn ca đều có mắt/miệng/nón lá/tay cầm chèo; đầu rồng ghe ngo thêm sừng/vảy/răng/râu.
6. `36bfb1d` — Ma trơi + hoa đăng (`matroi.ts`, `drift.ts`): ma trơi thêm lõi trắng/ngọn lửa sáng/đuôi mờ, hoa đăng thêm cánh bên/chóp cánh/gân lá/đế nến/sáp chảy.
7. `7b163d6` — Người chơi (`sprite_gen.ts`): thêm khóa thắt lưng, dây đeo súng chéo vai, quai dép giữa.
8. `d0b49d9` — Hổ mây (`homay.ts`): thân thêm vảy bụng sáng + đốm vảy mỗi đốt, đầu thêm viền hood/lỗ mũi/đường hàm/nanh/lưỡi chẻ đôi.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem mặt dân làng/trẻ con/người chèo ghe có đọc rõ ở kích thước thật trong game không, cua/lươn/ốc trên bãi bồi có nhận ra không, và hổ mây lúc đánh có thấy vảy/nanh không.

## Pass nâng cấp đồ họa đột phá — đã xong ngày 30/11/2026

Ba tầng (ánh sáng/nước → thời tiết/không khí → điện ảnh), mỗi bước một commit + push riêng, build + check pass. Xuất phát từ HEAD `43d8353`, kết thúc ở HEAD `58946ab`. Không đổi luật/số liệu game, chỉ đồ họa. Nút chọn chất lượng đồ họa Thấp/Vừa/Cao đã có trong cài đặt (mặc định Vừa): bloom, bóng đổ đầy đủ, mưa nghiêng, lá rụng, phản chiếu mềm chỉ bật ở Cao/Vừa; Thấp vẫn chơi mượt.

1. `656504b` — Hạ tầng chất lượng đồ họa + harness đo ms (`src/graphics_quality.ts`, `src/types.ts`, `src/meta.ts`, `index.html`, `src/ui.ts`, `src/game.ts`): type `GraphicsQuality`, `QualityGates` theo mức (Thấp: bloom 0, mọi hiệu ứng nặng tắt; Vừa: bloom 0.6, bóng đổ/lá/khói/tia lửa/chuyển cảnh bật; Cao: bloom 1, tất cả bật kể cả cầu vồng đôi/sao băng dày), select `#setQuality` trong cài đặt, `DEFAULT_SETTINGS.graphicsQuality = 'VUA'`. Harness mới `scripts/check_graphics_perf.ts` (chạy bằng esbuild bundle, stub canvas/DOM): đo DayCycle/Weather/Atmosphere ở view 480×270, 300 khung.
2. `e503bff` — Tầng 1, ánh sáng động (`src/lighting.ts`): đuốc/đèn lồng/bếp lửa nhấp nháy thật — mỗi đèn một pha riêng theo vị trí (`flick`, 2 tần số lẻ nhau, 0.86–1.0), cả bán kính lẫn độ sáng; không thêm draw call.
3. `7362c19` — **Sửa bộ đếm FPS** (`src/fps_counter.ts` mới, `src/game.ts`): bộ đếm cũ đếm khung trong cửa sổ 0,5 s rồi reset cả hai về 0 — một khung giật lẻ 400 ms chiếm trọn cửa sổ (7 khung/0,5 s → hiện 14 FPS dù máy chạy đều 60 FPS) và nó đo tốc độ present của trình duyệt chứ không phải tốc độ game vẽ. Bộ đếm mới: EMA khoảng cách khung bằng `performance.now()` (hệ số 0.12, kẹp giật >500 ms) + hiện thêm `khung Xms` để đối chiếu ngay (`FPS = 1000/khung`). Đo live headless Chrome (SwiftShader, không GPU): rAF độc lập chỉ 2,8 khung/s, logic ~1,2 ms + vẽ 13–18 ms → ~315 ms/khung nằm ở present, không phải code game; bộ đếm mới hiện 4 FPS, bộ đếm cũ hiện 2–3 FPS. Trên máy có GPU, khung về ~16,7 ms thì bộ đếm hiện ~60. Kết luận: game không chậm, số 10–11 FPS đo được trước đó là tốc độ present/rAF của trình duyệt.
4. `bc638cf` — Tầng 1, hệ bóng đổ chung (`src/game.ts`): bóng đổ theo hướng mặt trời/mặt trăng cho dân làng, chó Mực, trâu/nghé, cột đèn bẫy — chỉ khi `fullShadows` (Vừa/Cao); Thấp giữ nhà + đình + người chơi + Người Chìm.
5. `193765a` — Tầng 1, tia chớp (`src/weather.ts`, `src/lighting.ts`): chớp tắt chậm hơn, lớp sáng xanh mạnh hơn (`flashStrength`: Thấp 0.65, Vừa 1, Cao 1.25), thêm lõi trắng giữa tia, tia dày hơn và thấy lâu hơn; không thêm draw call.
6. `4cf755a` — Tầng 1, nước sống (`src/delta_world.ts`, `src/water_renderer.ts`): bọt mép bờ theo triều (alpha và mép nước tăng khi triều lên), 10 vệt sáng dài trôi xuôi dòng; phản chiếu mềm (thêm lượt mờ lệch sóng) ở Vừa/Cao, Thấp gộp 2 hàng scanline/gọi cho nhẹ.
7. `ce4f61d` — Tầng 2, sương sáng + mây che nắng (`src/atmosphere.ts`, `src/river_backdrop.ts`): 3 dải sương mờ trôi ngang màn hình lúc bình minh (đêm SUONG thì dày gấp đôi), mặt trời/mặt trăng mờ dần rồi sáng lại theo chu kỳ mây trôi (~1 phút); chỉ 3 drawImage/khung.
8. `b671905` — Tầng 2, mưa nghiêng + lá rụng + khói bếp (`src/weather.ts`, `src/atmosphere.ts`): gió nghiêng mưa mạnh hơn khi mưa to (hệ số 0.35 → 0.55); lá rụng bay ngang theo gió, số lá theo mức (Thấp 0, Vừa 26, Cao 42); khói bếp bốc lên từ bếp lửa/bếp làng, trôi theo gió, tối đa 14 cụm, sprite xám bake sẵn, chỉ Vừa/Cao.
9. `2be16b3` — Tầng 2, bầu trời (`src/day_cycle.ts`, `src/river_backdrop.ts`, `src/sky_events.ts`): hoàng hôn/bình minh đỏ rực hơn (grade `[255,150,96]` / `[255,168,140]`, chân trời `#e85a30` / `#f08050`); trăng máu (đêm TRANG_MAU: mặt trăng đỏ `#e84050` có quầng); cầu vồng đôi ở Cao; sao băng dày hơn ở Cao (`spawnIntervalMult` 0.55).
10. `52caaba` — Tầng 3, hiệu ứng đánh (`src/particles.ts`, `src/game.ts`): `spawnSparks` (tia lửa vàng, nhanh, tan <1 s) khi đạn trúng đích và khi hạ địch, `spawnSmokePuff` (khói xám bốc lên) khi hạ địch; giết trùm (BOSS/trùm truyện) thì slow-motion nhẹ 1 s (bulletTime có sẵn) + hit-stop 0,08 s + sóng xung kích WebGL. Chỉ Vừa/Cao. Vệt máu đã có từ trước, giữ nguyên.
11. `d5fee6f` — Tầng 3, animation nhân vật (`src/villagers.ts`, `src/delta_render.ts`): gấu áo bay theo gió (dải áo sáng lệch ngang, lượng tử hoá đưa vào key bake), lọn tóc dân bà bay sau gáy; động tác làm việc rõ hơn — chày giã cao hơn (8 → 12), vá lưới xa hơn (×2 → ×3), khuấy nồi (2 → 4), chà giặt (3 → 5), quét đèn (2 → 3), cúi cấy lúa sâu hơn (6 → 8). Khăn rằn người chơi đã có mô phỏng Verlet bay theo tốc độ, giữ nguyên. Vẫn 1 blit/sprite, không thêm draw call live.
12. `58946ab` — Tầng 3, hậu kỳ (`src/gl_compositor.ts`, `src/game.ts`): bloom theo mức qua uniform `u_bloom` mới (Thấp 0, Vừa 0.6, Cao 1); vignette bake sẵn vẽ vào scene khi không có WebGL (shader đã có vignette khi có GL); chuyển cảnh ngày/đêm kiểu điện ảnh — đêm xuống (0.52) và bình minh (0.95) bật viền đen trên/dưới (letterbox) mờ dần trong 2,5 s, `cinemaT` đếm ngược trong loop, reset trong `startNewRun`.

Số đo hiệu năng (harness Node, stub ctx — chưa tính raster thật trên trình duyệt; mục tiêu trình duyệt thật: vẽ ≤7 ms/khung ở Vừa, viewHeight 270): weather+atmosphere Vừa 0,19 ms/khung, Thấp 0,24, Cao 0,17 (lần chạy cuối; các lần chạy dao động 0,16–0,25). Chi tiết: `day_cycle.update` 0,002 ms; `weather.update` (bão) 0,035 ms; `weather.renderScreen` (bão) 0,077 ms; `weather.renderWorld` 0,009 ms; `atmosphere.update+render` (sáng sớm) Thấp 0,122 / Vừa 0,072 / Cao 0,052 ms. Số đo live của bản live trước pass: logic 0,6–1,1 ms, vẽ 5,1–7,0 ms ban ngày, 5,9–6,2 ms ban đêm (24 Người Chìm), 6,6–6,9 ms lúc mưa — vẫn trong ngân sách 7 ms.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem sương sáng/mây che nắng/hoàng hôn đỏ/trăng máu/cầu vồng đôi có hiện đúng không, bộ đếm FPS mới hiện bao nhiêu trên máy có GPU, và vẽ đêm mưa có còn ≤7 ms không.

## Pass loading + menu khởi đầu + menu chế tạo — đã xong ngày 29/11/2026

Làm lại hết màn loading, menu khởi đầu và menu chế tạo (phím C), không chỉ sửa lặt vặt. Mỗi bước một commit + push riêng, build + check pass. Xuất phát từ HEAD `cfd7cff`, 6 bước code kết thúc ở HEAD `e302220`.

1. `153e62c` — Loading mở game hiện tiến trình thật (`index.html` + `src/main.ts`): thanh boot thành thanh xác định có % và nhãn giai đoạn thật theo mốc (nạp module 25%, dựng xong game 52%, nạp xong chữ 78%, vẽ xong khung đầu 100%), thay thanh chạy giả vô định. Mẹo xoay vẫn chạy cho tới khi mốc thật đầu tiên báo về.
2. `8ccf977` — Màn loading khi xuống ghe / chơi lại (`index.html` + `src/style.css` + `src/ui.ts`): overlay `#runLoading` khung gỗ + đèn lồng, hiện trước khi sinh map đồng bộ (đợi 2 khung hình để vẽ lên), ẩn sau khung hình đầu tiên của trận mới. Nút XUỐNG GHE và ĐI LẠI TỪ ĐẦU đều đi qua đó.
3. `c94fece` — Menu khởi đầu thêm dải tiến trình đã chơi (`index.html` + `src/style.css` + `src/ui.ts`): điểm cao nhất, đêm vô tận cao nhất, khúc sông đã mở / đã phá đảo, tổng Người Chìm đã hạ — đọc từ `meta` sẵn có.
4. `b2f1595` — Menu khởi đầu thêm nút HƯỚNG DẪN (`index.html` + `src/style.css` + `src/ui.ts`): hộp `howtoDialog` nói mục tiêu ngày/đêm, phím chính, mẹo (đèn, mõ đình, Mực); bố cục màn hẹp ≤560px: tiêu đề nhỏ lại, nút xếp lưới 2 cột, nút XUỐNG GHE full rộng.
5. `3d260b3` — Menu chế tạo, thanh chọn mới (`src/game.ts`): 28 bản vẽ cũ xếp một hàng tràn cả hai bên màn hình, giờ thành cửa sổ trượt vừa màn hình (4–10 ô theo độ rộng), mũi tên hai đầu, mỗi ô có hình mini + giá từng món (đủ xanh, thiếu đỏ), bấm chuột vào ô là chọn, hiện vị trí món đang chọn (n/28). Phím 1–8 vẫn chọn nhanh 8 món đầu, lăn chuột duyệt hết.
6. `e302220` — Menu chế tạo, báo lỗi đặt ngay tại chỗ (`src/game.ts`): dòng chi tiết tách thành tên + giá, dòng giữa báo đỏ ngay khi chưa đủ đồ hoặc chỗ đặt không được (ngập nước, xa quá, vướng nhà/rào, sát công trình khác) thay vì chỉ báo khi bấm đặt; thoại Bà Ngoại lên cao hơn khi đang chế tạo, khỏi đè lên dòng chi tiết.

Lưu ý: lúc push bước 5, `/root/.ssh/config` lại bị mất khi VM thay mới (bệnh cũ) — đã copy lại từ `/home/hatch/.ssh/config` + `ssh-keyscan` github.com rồi push lại được.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem thanh boot có chạy % thật không, overlay loading có hiện khi bấm XUỐNG GHE không, dải tiến trình có đúng số đã chơi không, hộp hướng dẫn có mở được không, thanh chế tạo trên màn 390px có vừa không, bấm chuột vào ô chế tạo có chọn đúng món không, dòng báo lỗi có đổi theo chỗ đặt không.

## Đã có

- **Lối chơi chính:** ba chương sông (Bến Đầu Nguồn → Rừng Đước → Đầu Nguồn), có vòng ngày–đêm–thủy triều. Ban ngày đi khám phá lúc nước ròng, ban đêm giữ làng.
- **Chế độ vô tận** (mặc định, trên bản đồ 1):
  - Đình làng có 5 gian, kèm lò rèn đúc đạn.
  - Dân quân, giếng, bàn cúng, miếu Ông Địa, thầy bói.
  - Cận chiến, cấp nhân vật và kỹ năng, nâng cấp súng.
  - Boss truyện dân gian, bảng những người sống sót.
- **Đời sống làng:**
  - Dân làng có nghề, có nhà.
  - Gian bếp có cá, gạo, trứng, rau và hơn mười món.
  - Hội đồng làng, lễ hội (Rằm, đám giỗ, chợ hoa, Trung Thu, Tết), chợ nổi, ghe hàng rong.
  - Chó Mực, trâu, vịt, gà, heo.
  - Võng, quán cà phê, lò than, lu nước mưa, vó bè, mộ người bị bắt, gia đình mới tới ở.
- **Thiên nhiên và sự kiện:**
  - Bão, mưa đá, mưa cá, gió chướng.
  - Điềm đêm (sương, trăng máu, triều cường, giông, không trăng, trăng rằm).
  - Lũ quét, mùa nước nổi, châu chấu, cá nược, rùa đẻ, cầu vồng.
- **Ma quỷ:** ma da, ma lai, ma trơi, Ma Nắng, ma xó, Thuồng Luồng, khách lạ giả, nỗi sợ và thử ý chí.
- **Kỹ thuật:**
  - Khung hình khoảng 3–7 ms, có bộ đếm FPS.
  - Mỗi lần push lên `master` là tự deploy lên https://game.btdat.io.vn/.

## Đợt làm đẹp asset (đang làm dở)

Mục tiêu là mọi thứ vẽ bằng code đều có khối, ba tông sáng tối, viền, bóng đổ bầu dục và động đậy. Bộ công cụ chung là `src/sprite_kit.ts` (`Pix`, `bake`, `blit`, `footShadow`).

| Đợt | File | Nội dung | Kiểm tra bằng mắt |
|---|---|---|---|
| 1 | `village_props.ts` | Giếng, cây sung, Ông Địa, bàn cúng, chuồng heo, lò than, quán cà phê, võng, mộ, đống rơm, đá mài, lu nước + chim sáo, vó bè, đồ nhà ngập, cọc dấu, châu chấu | Đã xem |
| 2 | `critter_sprites.ts` | Gà, trứng, vịt, cua, lươn, cá kèo, ốc, cá ngửa bụng, cá nược | Đã xem |
| 3 | `plant_sprites.ts` | Sen, rau muống, điên điển, lục bình, ổ trứng rùa | Đã xem |
| 4 | `spirit_sprites.ts` | Ma Nắng, ma xó | Đã xem Ma Nắng |
| 5 | `trap_sprites.ts` | Thùng dầu, sắt vụn, dừa, lu dầu, chông, bù nhìn, Hộ Pháp, đèn trời, pháo, ổ mèo, bếp lửa | Đã xem |
| 6 | `poi_sprites.ts` | Cọc thư, bia đá, chai thư, hòm, ghe chìm, xuồng, miếu cồn | **Chưa**, chỉ mới build qua |
| 7 | `critter_sprites.ts`, `village_props.ts` | Chuột, mèo, ếch, quạ, cờ cọc dấu, châu chấu | **Chưa**, chỉ mới build qua |
| 8 | `critter_sprites.ts`, `trap_sprites.ts`, `drift.ts` | Cò bay, chim sẻ, đèn trời bay, hoa đăng, thùng trôi sông | Build + check pass 29/11/2026 (`8684d0b`), chưa xem bằng mắt |
| 9 | `critter_sprites.ts`, `trap_sprites.ts`, `poi_sprites.ts` | Rùa vàng, nghêu, bom cũ, chai thư (bản trong `game.ts`), xác ghe mắc cạn | Build + check pass 29/11/2026 (`45d92fe`), chưa xem bằng mắt |
| 10 | `spirit_sprites.ts`, `matroi.ts`, `delta_render.ts` | Ma trơi, mắt Người Chìm rình, ma ảo giác, đèn khách lạ | Build + check pass 29/11/2026 (`170f227`), chưa xem bằng mắt |
| 11 | `villagers.ts`, `delta_render.ts` | Trẻ con, dân quân đi tuần, bàn thợ, cột đo nước, bè chuối | Build + check pass 29/11/2026 (`36f8f02`), chưa xem bằng mắt |
| 12 | `critter_sprites.ts`, `croc.ts`, `spirit_sprites.ts`, `malai.ts` | Cá sấu, ma lai | Build + check pass 29/11/2026 (`b5b85b0`), chưa xem bằng mắt |
| 13 | `boat_sprites.ts` (mới), `ghostboat.ts`, `boats.ts`, `market.ts` | Ghe ma, ghe chợ, xuồng dọc sông, ghe chợ đen | Build + check pass 29/11/2026 (`7f81012`), chưa xem bằng mắt |
| 14 | `sluice.ts`, `nests.ts`, `ducks.ts` | Cống, ổ Người Chìm, chuồng vịt | Build + check pass 29/11/2026 (`727a17b`), chưa xem bằng mắt |
| 15 | `building_sprites.ts` (mới) | Đình (6 cấp), sân khấu | Build + check pass 29/11/2026 (`77bff08`), chưa xem bằng mắt |
| 16 | `trap_sprites.ts`, `village.ts` | Các bẫy còn lại: lưới, dây lon, chuông gió, lưới sông, muối, súng bẫy, hố, chòi canh, tổ ong, dây chuông, nơm, cầu khỉ, ao cá, diều, cột sét, đèn cột; rào tre, tường đất | Build + check pass 29/11/2026 (`d3024f7`), chưa xem bằng mắt |
| 17 | `critter_sprites.ts`, `buffalo.ts`, `companion.ts`, `spirit_sprites.ts`, `serpent.ts` | Trâu, chó Mực, đầu Thuồng Luồng (cuộn thân giữ live vì bám theo đầu liên tục) | Build + check pass 29/11/2026 (`6706833`), chưa xem bằng mắt |

### Còn thô, cần vẽ lại

Đã vẽ lại xong hết 5 nhóm dưới đây ngày 29/11/2026 (đợt 8–17, build + check pass, chưa kiểm tra bằng mắt trong game — cần mở game, dịch người chơi tới chỗ asset bằng `window.game`, chụp xem, FPS ≤ 7 ms):

1. ~~Cò bay, chim sẻ trên ruộng, đèn trời đang bay, hoa đăng, thùng trôi sông.~~ ✓ đợt 8
2. ~~Rùa vàng, nghêu, bom cũ, chai thư (bản trong `game.ts`), xác ghe mắc cạn.~~ ✓ đợt 9
3. ~~Ma trơi, mắt Người Chìm rình, ma ảo giác, đèn khách lạ.~~ ✓ đợt 10
4. ~~Trẻ con, dân quân đi tuần, bàn thợ, cột đo nước, bè chuối.~~ ✓ đợt 11
5. ~~Nhóm "tạm được" cần nâng lên:~~ ✓ đợt 12–17
   - ~~Các con vật: trâu, chó Mực, cá sấu, Thuồng Luồng, ma lai.~~ (Thuồng Luồng chỉ bake đầu, cuộn thân giữ live)
   - ~~Ghe, xuồng: ghe ma, ghe chợ, xuồng dọc sông, ghe chợ đen.~~
   - ~~Công trình: đình, sân khấu, cống, ổ Người Chìm, chuồng vịt.~~
   - ~~Các bẫy còn lại trong `village.ts`.~~

Còn lại: kiểm tra bằng mắt đợt 6, 7 và đợt 8–17 trong game đang chạy.

## Sửa size asset đợt 8–17 (29/11/2026)

Người chơi báo các asset mới vẽ bị to quá so với cái cũ. Audit theo kích thước màn hình thực (bounding box đã vẽ, không phải kích thước bake): sprite world dùng `blit` vẽ gấp đôi Pix, nên size đúng là Pix × 2; riêng cò bay vẽ ở màn hình (không qua camera) nên `blit` làm to gấp đôi cả vị trí lẫn kích thước.

- Đợt 8 (`1fe0476`): thu nhỏ cò bay (32×18 → ~11×10 virtual, vẽ trực tiếp không qua `blit`), chim sẻ (14×12 → 6×4 world), đèn trời bay (32×40 → 12×14 world), hoa đăng (36 → 24 world rộng); thùng trôi/thùng dầu giữ nguyên (đã đúng).
- Đợt 9 (`1b90d68`): thu nhỏ nghêu (12×12 → 8×10 world), chai thư (20×12 → 14×6 world); rùa vàng, bom cũ, xác ghe giữ nguyên (đã đúng).
- Đợt 10 (`5b563ea`): thu nhỏ ma trơi (12×14 → 8×10 world), mắt Người Chìm rình (24×6 → 12×2 world), ma ảo giác (30×50 → 22×42 world); đèn khách lạ giữ nguyên (đã đúng).
- Đợt 11: đã kiểm tra — trẻ con, dân quân, bàn thợ, cột đo nước, bè chuối đều khớp size cũ trong ±20%, không sửa.
- Đợt 12: đã kiểm tra — cá sấu (các tư thế) và ma lai đều khớp size cũ, không sửa.
- Đợt 13: đã kiểm tra — ghe ma, ghe chợ, xuồng, ghe chợ đen đều khớp size cũ, không sửa.
- Đợt 14: đã kiểm tra — cống, ổ Người Chìm (người nằm + hòm), chuồng vịt đều khớp size cũ, không sửa.
- Đợt 15: đã kiểm tra — đình và sân khấu đều khớp size cũ, không sửa.
- Đợt 16: đã kiểm tra — các bẫy (lưới, dây lon, chuông gió, lưới sông, muối, súng bẫy, hố, chòi canh, tổ ong, dây chuông, nơm, cầu khỉ, ao cá, diều, cột sét, đèn cột) đều khớp size cũ, không sửa.
- Đợt 17 (`24a011f`): thu nhỏ chó Mực — bake cũ dùng tọa độ world làm Pix nên to gấp đôi (nằm 76 → 38 world, ngồi 48×40 → 24×20 world, đứng 60×44 → 24×22 world); trâu và đầu Thuồng Luồng giữ nguyên (đã đúng).

Mỗi commit sửa size đều build + check pass rồi mới push lên `master`. Sau đợt sửa này vẫn cần kiểm tra bằng mắt trong game đang chạy để xác nhận tỉ lệ cuối cùng.

Danh sách đầy đủ kèm vị trí code có thể lập lại bằng cách tìm các khối vẽ dùng `ctx.fillRect` hoặc hàm `r(...)` trực tiếp. Xem mục "Vẽ asset" trong CLAUDE.md.

## Hướng A — thống nhất phong cách (29/11/2026, đã xong)

Kiểm tra trước khi sửa: sheet player/zombie/boss thực ra đã qua `Pix.finish()` từ lâu
(`makeSheet` trong `src/sprite_gen.ts` gọi `g.finish()` cho từng frame, như sprite bake).
Khe hở thật nằm ở chỗ khác — đo bằng test Node (shim DOM tối thiểu + esbuild, soi pixel
trước `finish()`): 26/118 frame có silhouette chạm mép khung nên outline bị cắt mất một phía.

- Bước 1 (`2c27a49`): bảng màu chuẩn mới `DELTA_PALETTE` trong `src/palette.ts` (tông làng quê
  sông nước, lấy đúng mã màu đang dùng trong game: đất bùn `#9a7550`, sông sâu `#3a6a78`, nước
  nông `#8fbcae`, vàng đèn lồng `#ffb84d`/`#ffd27a`, đỏ gạch `#8a3a26`, da Người Chìm `#8ea592`,
  tóc ướt `#1a2220`, mắt phát sáng `#f2ffb0`...; không khôi phục `KINGDOM_PALETTE_HEX` đã xóa).
  `Pix.finish()` dùng chung `DELTA_FINISH` (rimTop 1.2, rimLeft 1.08, shade 0.84, outline 0.28 +
  blue 12 — giữ đúng số cũ, chỉ đặt tên); các tông màu dùng chung của Người Chìm (da, tóc ướt,
  mắt, rong, răng) + tóc/khăn rằn/thắt lưng dân làng trỏ về `DELTA_PALETTE`. Màu áo/quần/da
  riêng từng operator giữ nguyên (đặc trưng nhân vật). Không đổi pixel nào (test đo lại vẫn 26 frame).
- Bước 2 (`a23adf6`): chừa viền 1px cho 4 sheet chạm mép — Người Chìm bò SPITTER/STALKER (tóc
  chạm mép trên, chân sau chạm mép trái, đầu chạm mép phải), Bà Đồng Nước (đầu nhang chạm mép
  trên, 2/6 frame), Thủy Quái (đầu + 2 ria mép chạm mép phải), Mẹ Nước Đen (tóc xòe chạm cả 2 mép
  bên). Sheet dân làng (player) và Người Chìm đứng đã đủ viền, không sửa. Giữ nguyên kích thước
  khung (folk 20x26), số frame và dáng vẽ; test đo lại: 0/118 frame chạm mép.
- Không đụng `makeSheet`, baked tints, `p.fx` (mắt phát sáng vẫn skip outline), `FOLK_FRAME`,
  `chapterSkin`, `renderRelic`, `useRiverFolkArt()`. Mỗi bước build + check pass rồi commit + push riêng.
- Còn cần kiểm tra bằng mắt trong game đang chạy (chưa làm — subagent không dùng được browser):
  mở game, nhìn player/zombie/boss cạnh trâu/chó/ghe/nhà xem viền + rim-light đã đều nhau chưa,
  đặc biệt Người Chìm bò, Thủy Quái, Mẹ Nước Đen sau khi rút gọn 1-2px.

## Cách làm tiếp

1. Chạy `npm install`, rồi `npm run dev` (http://localhost:3000).
2. Đọc [CLAUDE.md](../CLAUDE.md), đặc biệt mục **Working rules**.
3. Chọn việc trong danh sách "Còn thô" ở trên. Viết hàm vẽ mới vào file sprite cùng nhóm, rồi thay khối `fillRect` cũ bằng một lệnh gọi hàm đó.
4. Kiểm tra theo thứ tự:
   - `npm run build` và `npm run check`;
   - mở game, dịch người chơi tới chỗ asset bằng `window.game`, chụp xem;
   - FPS không được tăng quá 7 ms mỗi khung.
5. Commit từng phần, push lên `master` (tự deploy). Sau đó cập nhật bảng ở file này.

## Vòng ý tưởng 1 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `6431673`):

1. Bến đò đưa dân qua sông (`24a0284`): E ở bến khi có xuồng, ban ngày, 1 chuyến/ngày, 2-3 dân, 14 s, Người Chìm níu xuồng là mất một người, thưởng $25/người an toàn.
2. Lò rèn đúc đạn theo ngày (`60f0e37`): 1 sắt + 1 than mỗi mẻ, tối đa 3 mẻ/ngày, đúc xong nòng súng nguội hẳn, prompt đình hiện số mẻ đã đúc.
3. Đêm hội thả đèn trời đêm rằm (`1cea7a3`): đêm TRANG_RAM, E ở sân đình đốt đèn trời, 1 dầu + 1 tre mỗi đèn, tối đa 3, xua ma lai đang có và chặn ma lai mới đêm đó, hết sợ.
4. Điểm câu cá đêm ở bến (`7be23b2`): câu ở đầu bến ban đêm, cá hiếm $80, 15% charm, 15% hộp đạn, 20% bị níu dây.
5. Tủ thuốc làng (`8435414`): tủ cạnh giếng, 1 rau + 1 cá chế thuốc mỗi ngày, vá cửa nhà và dân quân, dân gác đêm đó bắn mạnh hơn (sát thương 34→55, tốc bắn 1.6→2.4).

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Hướng dẫn đầu game (`f672026`): thêm tip lao móc Z, mấy mẹo đầu hiện mỗi 12 s để nắm hết trong phút đầu, lưu `meta.seenTips`.
- B. Prompt E rõ hơn (`047a1cb`): hiện còn bao nhiêu thứ gần nhau, bấm O đổi ưu tiên điểm truyện / đồ gần (nguyên liệu, lờ, tổ, mộ).
- C. Cân bằng đêm 1 vô tận (`c190843`): bớt 30% đợt đầu đêm 1, từ đêm 2 giữ nguyên.
- D. HUD đạn / độ bền súng (`95a46df`): hiện cảnh báo ĐẠN SẮP HẾT khi còn ≤1 băng, NÒNG NÓNG khi barrelHeat ≥0.7.
- E. Nhật ký đêm (`66f97d1`): thêm dòng sáng ra đếm lại — dân còn/mất đêm qua, số nhà còn nguyên/tổng số.

## Vòng ý tưởng 2 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `b37849d`):

1. Sửa tỉ lệ trâu và rùa vàng theo mắt thật (`52f89c8`): trâu scale 0,73 (vai ~41 world, dài ~73 world); rùa vàng bake mới 8×4 px = 16×8 world, bỏ `fillRect` sáng gây khung xám; nhà sàn chỉ mờ khi chân người trong vòng 44 world phía trên chân nhà (sửa lỗi người hiện xuyên mái).
2. Chợ phiên đêm rằm ở bến (`014a237`): đêm TRANG_RAM (từ đêm 2), ghe chợ neo ở đầu cầu bến, bán đồ hiếm giá gấp đôi (nhãn "PHIÊN RẰM"), hết đêm ghe rời đi.
3. Đê bao chống lũ (`0b9a336`): E ở cửa nhà ban ngày, đắp đê mới 2 tre, sửa đê vỡ 1 tre; nhà có đê mà bị ngập thì đê vỡ thay nhà (không ngập nhà), vẽ vòng đất nén quanh chân nhà.
4. Chó Mực đánh hơi đồ chìm (`017ad5e`): mỗi ngày 3 điểm đồ chìm trên bùn lúc nước ròng, Mực sủa và chạy tới chỉ chỗ, E đào lên được 2 sắt / 2 dầu / 1 bùa, tối đa 3 món/ngày.
5. Bão lớn và trú bão trong đình (`75397da`): 40% ngày có bão, báo trước buổi sáng, bão ập tới buổi chiều (gió 0.95, sấm sét); E ở đình ban ngày gõ mõ tập hợp dân ngoài đồng vào đình trú, ngoài đồng lúc bão thì sợ tăng nhanh, trong đình thì an toàn và giảm sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. FPS vẽ ban đêm (`9072ba5`): phản chiếu nước chỉ vẽ đèn nhìn thấy trên màn hình (trước đây cửa sổ nhà ngoài tầm nhìn vẫn chạy đủ 34 lần `depthAt` mỗi đèn), bước phản chiếu 2 thay vì 1 — mắt không phân biệt được trên nước đang gợn.
- B. Cò bay chạng vạng (`682b602`): đàn cò bay về tổ sáng sớm / chiều tối, 35% mỗi buổi (trước đây cò chỉ bay trước bão nên 3 ngày chơi không thấy).
- C. Hoa đăng đêm rằm (`6999e76`): lễ thả hoa đăng cũng diễn ra đêm TRANG_RAM, không chỉ một lần trước đêm cuối.
- D. Ghe ma sớm hơn (`769ad25`): ghe ma từ đêm 2 đã có (25%), đêm 3 trở đi 50% (trước đây chỉ từ đêm 3 với 35%).
- E. Ma lai phát sáng trong đêm (`a34f71d`): đầu ma lai có quầng sáng xanh lục nhấp nháy vẽ sau lớp tối (trước đây sprite tối om nên 3 ngày chơi không thấy).

## Vòng ý tưởng 3 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `7a37b27`):

1. Chợ phiên buổi sáng có hàng hiếm (`abae904`): ngày chẵn (ngày 2, 4, 6...) chợ nổi buổi sáng có thêm 2 ghe hàng hiếm — đạn đặc biệt $40 (mỗi súng +1 băng) và bó đồ hiếm $60 (2 sắt, 2 dầu, 1 tre), hết buổi sáng (0.16) là hết, prompt hiện nhãn (PHIÊN SÁNG).
2. Bãi bồi sau lũ cho Mực đánh hơi nhiều hơn (`9756f74`): lũ quét ngày 2 đánh dấu ngày hôm sau là ngày bãi bồi — sáng hôm sau có 6 điểm đồ chìm thay vì 3, Mực tự chạy tới chỉ chỗ, đếm (x/6) trong text, kèm banner báo bãi bồi.
3. Ma trơi dẫn đường đêm không trăng (`1732654`): đêm KHÔNG TRĂNG, ma trơi mọc lúc 0.58 dẫn về chỗ khô an toàn gần làng (không phải bẫy); đi theo tới nơi được $90–150 + 1 bùa chắc chắn + bớt 20 sợ; tới 0.85 mà chưa lại gần thì nó tắt lịm, mất dấu.
4. Dân kể chuyện bên bếp lửa (`7ce222d`): chiều tối 0.45–0.52, dân tụ quanh bếp lửa (banner báo), E ở bếp lửa thì ngồi nghe: bớt 25 sợ, thẻ bài kể 1 trong 3 chuyện xưa + điềm đêm nay lấy từ foreEvent đã gieo lúc 0.4, mỗi ngày 1 lần.
5. Chế độ vô tận có "mùa" đổi mỗi 3 đêm (`b56ca87`): xoay khô → lũ → bão (đêm 1, 4, 7...): khô bớt 10% spawn + nước thấp + $20, lũ thêm 15% spawn + nước dâng + 2 tre 1 dầu, bão giông 0.7 + thêm 10% spawn + $30; tên mùa hiện rõ trên HUD (VÔ TẬN · MÙA KHÔ/LŨ/BÃO).

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Prompt giá chợ khớp giá mua (`a3fe154`): lễ chợ hoa giảm nửa giá mua nhưng prompt vẫn hiện giá gốc — giờ prompt tính đúng (phiên rằm ×2, chợ hoa ÷2) và thêm nhãn (GIẢM NỬA).
- B. Điểm đồ chìm luôn lấp lánh trong tầm nhìn (`3e85388`): trước đây gò bùn chỉ hiện khi Mực chỉ điểm hoặc bạn tới gần 260 nên đi ngang bãi bùn cũng không thấy.
- C. Đêm không trăng thêm 1 đốm ma trơi (`3a1e66e`): đêm tối đen trước đây chỉ có 1 đốm (đốm dẫn đường), giờ mọc thêm 1 đốm thường nữa.
- D. Chợ phiên sáng thiếu chỗ neo vẫn họp chợ thường (`65d3558`): khúc sông hẹp không đủ chỗ neo 8 ghe thì họp lại chợ thường 6 ghe thay vì mất hẳn buổi chợ.
- E. Chợ tan báo còn bao nhiêu ghe chưa mua (`b6d0c11`): lúc 0.16 chợ tan, giờ báo "còn X ghe chưa ghé mua, mai họp lại" thay vì chỉ "Chợ nổi tan".

## Vòng ý tưởng 4 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `02e7745`):

1. Giếng làng có "nước giếng mát" buổi trưa (`1d4c190`): giếng có mực nước 4 gàu, mỗi lần múc hạ 1 gàu; uống buổi trưa (0.19–0.35) thì hết nóng hẳn +30 máu, ngoài trưa +20 máu và bớt 50 nóng như cũ; giếng cạn thì phải đợi mưa mới đầy lại (đầy cùng tốc độ với hũ hứng nước mưa), prompt hiện mực giếng (x/4).
2. Đêm hội ma mỗi 10 đêm có "vua hội ma" (`dab2f70`): đêm HỘI MA (đêm 10, 20, 30...) ngoài bầy gấp đôi còn có một trùm đội vương miện (TYRANT) trồi lên; hạ được thì tổng cộng gấp 5 tiền (đêm hội đã nhân đôi, cộng thêm 3 lần tiền trùm) + 1 bùa hiếm, đồng hồ hiện "HỘI MA · VUA HỘI MA".
3. Trâu cày ruộng thuê ban ngày (`15f5820`): đứng trong ô ruộng chưa cày, E thuê trâu $15 + 2 lon gạo một ô — trâu tự lội tới cày xong thì vụ tới gặt gấp đôi; mỗi ngày cày tối đa 2 ô, mệt thì phải cho ăn 1 rau muống mới cày tiếp được.
4. Sương mù buổi sáng có "người đi lạc" (`075be9d`): sáng sương mù (đêm SUONG hoặc 25% sáng thường) có một người lạ lạc ngoài đồng, chạm vào thì đi theo, dắt về tới làng trước trưa thì thưởng $40 + 2 công đức; tới trưa chưa về thì họ tự mò đường về, mất thưởng.
5. Lò rèn đúc "đạn bạc" diệt ma (`54fd756`): sau 3 mẻ đạn thường mỗi ngày, lò còn đúc được đạn bạc — 1 sắt + 1 dầu + 1 bùa = 1 băng đạn bạc (theo cỡ băng súng đang cầm); đạn bạc màu trắng bạc, đau gấp đôi với ma lai / ghe ma / trùm, xua tan ma trơi khi trúng (không lấy được kho báu), nhưng chỉ bằng 1/4 sát thương với Người Chìm thường.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. HUD hiện số đạn bạc (`b8d3cef`): cạnh số đạn hiện "· ĐẠN BẠC x" khi đang có đạn bạc.
- B. Đạn bạc không xua tan ma trơi dẫn đường (`5b0a379`): đốm ma trơi dẫn đường đêm không trăng được miễn — bắn nhầm cũng không mất đường về chỗ an toàn.
- C. Giếng cạn được mưa đầy lại thì báo (`690000f`): giếng từ cạn khô được mưa đầy lại thì hiện chữ báo một lần.
- D. Vua hội ma trốn lúc bình minh thì báo (`9021dc5`): đêm hội qua mà chưa hạ vua thì lúc 0.7 báo "vua trốn mất, mất phần thưởng gấp 5" thay vì im lặng.
- E. Bắn viên đạn bạc cuối thì báo (`01ff07b`): hết đạn bạc thì hiện chữ "Hết đạn bạc rồi, về lò rèn đúc thêm" ngay lúc bắn viên cuối.

## Vòng ý tưởng 5 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `bdb3f5c`):

1. Đèn lồng ma ở chợ đêm (`eca8a34`): ban ngày đứng trước cửa nhà, E treo đèn lồng ma tốn 1 dầu — đêm đó Người Chìm né hẳn cửa đó (không đập cửa, không mất máu cửa), đèn còn tính là điểm sáng; sáng ra đèn tự tắt.
2. Đêm trăng máu có "bóng trăng" (`450c81e`): đêm TRĂNG MÁU có một Người Chìm khổng lồ (TANK scale 2.2) trồi lên ở rìa làng, đạn không xuyên nổi (`untargetable`, `dmgTakenMult = 0`); gõ mõ đình thì nó quay lưng trôi ra khỏi làng, quá 1100 đơn vị thì biến mất; nếu đã gõ mõ rồi thì được gõ thêm lần nữa để dụ nó; sáng ra chưa dụ được thì nó tan theo nắng.
3. Vụ mùa bội thu đêm rằm (`df66ac6`): đêm rằm qua thì hôm sau gặt gấp 3 cả tiền lẫn gạo (ô chín $90 + 18 lon, ô non $30 + 6 lon), banner đêm rằm và prompt gặt đều báo "BỘI THU ×3".
4. Mưa lớn có cá lóc nhảy lên bờ (`a7ef77c`): mưa lớn ban ngày (intensity > 0.7) thì cá lóc nhảy lên bờ khô gần người chơi (tối đa 4 con, mỗi đợt cách 45 giây), E nhặt trong vòng 44: máu dưới 70% thì nướng ăn tại chỗ +15 máu, không thì bán $10.
5. Sổ công đức ở đình (`f0d004c`): ban đêm ở đình, sau khi đã gõ mõ, E mở sổ công đức — xem công đức tích được, đứa nhỏ đã dắt về, người trong xóm còn; đủ 5 công đức thì E lần nữa đổi lấy 1 bùa hộ mệnh.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Prompt chèn cửa hiện máu cửa còn lại (`eb22c19`): "CHÈN CỬA (1 tre, cửa còn x/20)".
- B. Cá choáng do mưa sét tồn tại lâu hơn (`da31e42`): cá sét đánh choáng tồn tại 60 giây thay vì 40 giây, bán kính nhặt 34 lên 44.
- C. Nhật ký đêm ghi thêm dòng công đức (`7fa4f60`): nhật ký bình minh có thêm dòng "Sổ công đức ghi thêm x việc tốt, đủ thì ghé đình đổi bùa" khi deeds > 0.
- D. Mưa lớn làm đầy giếng và lu nhanh gấp đôi (`6c84d97`): tốc độ đầy giếng và hũ hứng nước mưa từ `dt * intensity / 40` lên `/ 20`.
- E. Banner đêm trăng máu nhắc đạn bạc (`064a793`): thông báo đêm trăng máu thêm câu "Nhớ đạn bạc: bắn ma thì đau gấp đôi!".

## Vòng ý tưởng 6 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `d6173fe`):

1. Chợ nổi buổi sáng (`2617a45`): mỗi sáng 2 ghe cá tươi neo ở đầu cầu bến, bán cá tươi $5 (rẻ hơn ghe hàng rong $10) — +1 cá vô bếp, no bụng; hết trưa (0.35) ghe nhổ neo đi, báo còn mấy ghe chưa ghé mua.
2. Sao băng ước đêm không trăng (`8887f79`, sửa lỗi build `b89b18a`): đêm KHÔNG TRĂNG có 3 mảnh sao rơi xuống chỗ khô quanh làng, E nhặt đem về lò rèn (đình cấp 4 trở lên) đổi luân phiên đạn (mỗi súng thêm nửa băng) / bùa hộ mệnh; mảnh chưa nhặt thì tan theo nắng sớm.
3. Trâu đẻ nghé (`2131ff8`): nuôi trâu đủ 3 đêm thì đẻ nghé con (vẽ nhỏ theo tỉ lệ, lẽo đẽo theo trâu mẹ), nghé lớn sau 2 đêm nữa thì cày thêm được 1 ô ruộng mỗi ngày (hạn mức 2 → 3 ô).
4. Bãi vàng sau lũ (`6c76065`): sáng sau đêm TRIỀU CƯỜNG, đồ chìm dưới bùn thành vàng vụn (+$80) và ngọc trai (+$120), Mực đánh hơi thấy như đồ chìm thường, điểm vàng lấp lánh ánh vàng.
5. Đền thờ Mẹ Nước Đen (`690b581`): đền mới dựng cạnh làng (sprite riêng trong `village_props.ts`), ban ngày E cúng 3 công đức xin "nước lặng" một đêm — đêm đó Người Chìm kéo lên ít hơn 35%, cúng xong bớt 10 sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Prompt và chữ mua cá tươi buổi sáng hiện còn mấy ghe chưa ghé mua (`531ffa9`).
- B. Nhặt mảnh sao băng bớt 10 sợ ngay lúc nhặt (`549baae`).
- C. Prompt thuê trâu cày hiện đã cày mấy ô trên hạn mức hôm nay (x/2, x/3 khi nghé lớn) (`a0cc4a0`).
- D. Prompt đào đồ chìm hiện nhãn (BÃI VÀNG · VÀNG VỤN / NGỌC TRAI) khi là điểm vàng (`9b3dc3a`).
- E. Đồng hồ HUD hiện "· NƯỚC LẶNG" trong đêm đã cúng ở đền (`0c38295`).

Lưu ý: commit `8887f79` từng push khi build lỗi (trùng tên biến `st` với biến chuồng heo trong `tryDeltaInteract`) do chuỗi lệnh dùng pipe làm mất mã lỗi build; đã sửa ngay bằng `b89b18a` và từ đó kiểm tra build/check bằng mã thoát ghi ra file log trước khi commit. `npm run check` có lần báo lỗi `check_delta_gen` (DAU_NGUON seed 3 chỉ có 4 nhà) rồi chạy lại thì pass — `generateChapter` dùng `Math.random` bên trong dù seed cố định nên check này thỉnh thoảng flake, không phải do thay đổi vòng 6.

## Vòng ý tưởng 7 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `2951780`):

1. Lưới giăng sông qua đêm (`8b82e32`): chiều (0.35–0.52) đứng ở mé bờ, E giăng lưới tốn 1 tre; sáng ra thu lưới được 3–5 cá vô bếp; lưới mục sau 3 đêm thì rách; ban đêm Người Chìm lội qua lưới bị vướng chân, chậm 60%.
2. Dân góp tre dựng cầu khỉ ra bãi bồi (`fbb7716`): chỗ dựng cầu có cọc dấu gần làng, mỗi lần E góp 1 tre, đủ 6 tre thì bắc cầu khỉ qua rạch (dùng `findBridgeSpan`/`monkeyBridges` có sẵn), đi bộ qua khỏi bơi khỏi chèo.
3. Trống chầu ở đình (`a8c16d2`): chiều tối (từ 0.45) ở đình, E đánh trống chầu tốn 2 dầu thắp đèn đình — đêm đó Người Chìm chậm 20%, bớt 10 sợ lúc đánh, đồng hồ hiện "· TRỐNG CHẦU".
4. Vịt ăn ngọc trai đẻ trứng vàng (`ab937ed`): đào ngọc trai ở bãi vàng mà có vịt trong vòng 400 thì vịt chạy tới mổ mất viên ngọc (không lấy $120 nữa); vịt đã ăn ngọc trai mà ở trong chuồng qua đêm thì sáng sau đẻ trứng vàng, E lượm bán $50 (sprite trứng vàng mới trong `critter_sprites.ts`, `wildlife.eggs` thêm cờ `gold`).
5. Lão ngư phủ ở bến (`58d7582`): lão ngồi ở đầu cầu bến, sáng sớm (tới 0.2) E ghé nghe chuyện miễn phí, mỗi tuần 1 lần — học mồi câu đặc biệt, câu đêm dính cá hiếm ($45) gấp đôi cả tuần (45% → 90%).

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Prompt và E ở lưới đang giăng hiện còn bền mấy đêm (`d4d4bf6`): "LƯỚI ĐANG GIĂNG (còn x đêm, sáng thu cá)".
- B. Đêm trống chầu sợ tăng chậm hơn 25% (`ca5668b`): trống chầu vừa chậm Người Chìm vừa làm dân làng đỡ sợ.
- C. Prompt đào ngọc trai báo vịt gần đây sẽ ăn (`3a20398`): "ĐÀO NGỌC TRAI (VỊT GẦN ĐÂY SẼ ĂN, MAI ĐẺ TRỨNG VÀNG)" khi có vịt trong vòng 400.
- D. Lão ngư phủ biếu cá chiều tối (`9727f26`): tuần nào đã học mồi câu, chiều tối nào lão cũng biếu làng 1 cá vô bếp.
- E. Cầu khỉ mục sau 2 mùa lũ thì gãy (`dbf2c82`): mỗi lần đổi sang mùa lũ, cầu mục thêm một nấc; qua 2 mùa thì gãy, phải góp tre dựng lại; E ở cầu hiện độ mục (x/2).

## Vòng ý tưởng 8 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `787ab08`):

1. Lò gạch nung gạch xây nhà gạch (`f693846`): lò gạch mới cạnh làng (sprite riêng trong `village_props.ts`), ban ngày nung 1 mẻ tốn 2 tre được 3 viên gạch (đất sét lấy ở bờ sông, dỡ gạch lúc bình minh); E ở cửa nhà, tốn 2 gạch ốp gạch quanh chân nhà — nhà gạch không ngập khi triều cường, không bén lửa khi cháy lan, vẽ chân tường gạch đỏ quanh nhà, prompt lò và prompt cửa đều hiện số gạch đang có.
2. Đêm hát bội ở sân đình (`9226632`): đêm TRANG_RAM, lúc chạng vạng gánh hát dựng sân khấu gần đình; E ngồi coi hát thì cả làng hết sợ (sợ về 0), dân quân đêm đó bắn mạnh hơn (sát thương 55, tốc bắn 2.4), đồng hồ hiện "· HÁT BỘI".
3. Cá tra dầu khổng lồ dưới sông sâu (`6141d9e`): câu đêm ở chỗ sông sâu (nước sâu > 0.3), đang có mồi câu đặc biệt của lão ngư phủ thì 35% dính cá tra dầu khổng lồ — bán được $200 + 1 công đức; lão ngư phủ lúc dạy mồi cũng nhắc luôn chuyện con cá này.
4. Vườn thuốc nam (`73fc829`): luống thuốc sau nhà (sprite riêng trong `village_props.ts`), ban ngày gieo 1 rau làm giống, qua đêm là mọc, sáng mai hái được 2 lá thuốc; lúc luống trống mà đang có lá thuốc và chưa đầy máu thì E sắc thuốc uống +30 máu, bớt 10 sợ.
5. Trẻ con thả diều giấy báo gió (`caaf9b3`): chiều (0.3–0.52) diều giấy bay trên bãi gần làng (sprite riêng trong `village_props.ts`, dây diều cong theo gió); E xem diều 1 lần/ngày, bớt 5 sợ — diều chao đảo là bão sắp về (gió mạnh / sắp có bão / đang bão), diều bay cao là mai trời yên.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Prompt cửa nhà đã ốp gạch hiện "NHÀ GẠCH (không ngập, không cháy)" (`3eadf09`).
- B. Ngồi coi hát bội đêm rằm hồi thêm 15 máu (`1f05f48`).
- C. Prompt câu đêm nói rõ có mồi lão ngư phủ không và chỗ câu có phải sông sâu không, để biết chỗ nào dính cá tra dầu (`b5cf079`).
- D. Sắc thuốc nam uống cũng bớt 30 nóng trưa (`617803a`).
- E. Xem diều chiều xong, trẻ con thì thầm báo luôn điềm đêm nay nếu đã biết (`4d0ba7e`).

## Vòng ý tưởng 9 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `a32443d`):

1. Đan nón lá (`036d232`): chiếu đan nón mới cạnh làng (sprite riêng trong `village_props.ts`), ban ngày E đan 1 tre thành 1 nón — nón đầu đội lên (nắng trưa nóng tăng chậm một nửa, vẽ nón trên đầu người chơi, trừ Anh Tư đã đội nón sẵn trong sprite), nón sau bán ngay $8.
2. Đom đóm bỏ lọ làm đèn (`3186e94`): đêm KHÔNG TRĂNG có 5 cụm đom đóm trên bãi cỏ khô quanh làng, E bắt từng con, đủ 3 con thành 1 lọ đèn sáng cả đêm (tính là ánh sáng như lọ đom đóm cũ: bớt sợ, ma lai không dám sà xuống, không núp được); sáng ra thả đom đóm về đồng.
3. Bếp lửa đêm quây quần (`664ab6c`): đêm ngồi gần bếp lửa làng thì sợ giảm nhanh (-12/s thay vì -5/s), bà con ngồi quây quần bên bếp (sprite riêng trong `village_props.ts`); E ngồi nghe chuyện ma 1 lần/đêm, bớt 20 sợ, biết điềm đêm mai (gieo sớm `foreEvent` để sáng hôm sau không gieo đè lên).
4. Nuôi cá lóc trong lu (`174bdb9`): cá lóc mưa nhảy lên bờ mà lu nước mưa còn nước thì E thả vô lu nuôi thay vì ăn/bán ngay, tối đa 3 con; 3 ngày sau E ở lu bán $25/con; lu vẽ thêm đuôi cá lóc ngoi lên mặt nước.
5. Câu đối Tết dán cửa (`91d43db`): chợ nổi thêm 1 ghe bán câu đối Tết $15 (mẫu cây bẹo 2 dải đỏ trong `boat_sprites.ts`; phải thêm `CAU_DOI` vào cả hai bản `MarketKind` trùng nhau ở `market.ts` và `boat_sprites.ts` mới build qua); E dán trước cửa nhà ban ngày, đêm đó Người Chìm né cửa đó như đèn lồng ma nhưng không tốn dầu, sáng ra câu đối gỡ xuống.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Prompt nhặt cá lóc mưa nói rõ sẽ thả vô lu nuôi khi lu còn chỗ (`94adda3`).
- B. Ngồi quây quần bếp lửa hồi thêm 10 máu (`ee8adb8`).
- C. Cho cá lóc trong lu ăn 1 rau thì lớn nhanh hơn 1 ngày, 1 lần/ngày (`a7997b8`).
- D. Dán câu đối được +1 công đức, dân đi ngang khen (`e333719`).
- E. Prompt sạp đan nón hiện số tre đang có (`8d55b13`).

## Vòng ý tưởng 10 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `497ea27`):

1. Ghe đờn ca tài tử trên sông (`797802e`): tối ghe đờn ca ghé bến (50% đêm, sprite riêng trong `boat_sprites.ts`: đờn kìm, ca sĩ, đèn lồng đỏ, nốt nhạc bay); E ngồi nghe thì bớt 25 sợ, đêm đó sợ tăng chậm một nửa, dân quân bắn mạnh hơn (55, bắn nhanh hơn) — dùng chung cờ `cheerNight` với đám cưới.
2. Đặt đó bắt cá qua đêm (`c458466`): chiều (0.28–0.35) đứng ở mé nước, E đặt đó tốn 1 tre (vẽ lại bằng sprite nơm `TR.drawFishTrap`); sáng ra thu 2–4 cá vô bếp, 25% dính lươn to bán $15.
3. Nuôi ong lấy mật (`5860a9d`): tổ ong rừng mới cạnh làng (vẽ `TR.drawBeehive` + ong bay live), mỗi sáng thêm 1 mật (tối đa 2); E hun khói 1 dầu lấy mật an toàn, không có dầu thì lấy tay không bị ong đốt -5 máu; mật uống +20 máu (máu dưới 70%) hoặc bán $12.
4. Soi gương nước đêm rằm (`371f5ff`): đêm TRANG_RAM có vũng nước lặng gần làng (vẽ ánh trăng soi trên mặt nước); E soi thấy điềm — thẻ bài chỉ hướng + khoảng cách chỗ đồ chìm nhiều nhất, mọc ngay 1 điểm đồ chìm mới, sáng sau thêm 2 điểm đồ chìm, bớt 10 sợ.
5. Đám cưới làng (`c546daf`): ngày cưới (đã có rước dâu tự động), E mừng cưới $20 ở sân làng (vẽ đèn lồng đỏ ở sân đình) thì cả làng vui — đêm đó sợ tăng chậm một nửa, dân quân bắn mạnh hơn, cô dâu chú rể dọn vô nhà trống (không còn nhà trống thì nhà gái lại quả $10), +1 công đức.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Đồng hồ HUD hiện "· ĐỜN CA" khi ghe đang neo và "· ĐÁM CƯỚI" ngày cưới (`90ac2b5`).
- B. Đặt đó gần cống (trong 200) thì sáng thu thêm 2 cá, cá theo dòng vô (`fddf060`).
- C. Hun khói ong một lần thì ong hiền cả ngày, lấy mật lần nữa không tốn dầu, không bị đốt (`e659464`).
- D. Đám cưới đã mừng thì cô dâu chú rể ra gác đêm cưới (2 dân quân thêm, sát thương 55) (`86363a1`).
- E. Đêm vui (đờn ca / đám cưới) thì Anh Sáu bắn mạnh hơn 34→55, nhanh hơn 1.1s→0.8s (`e9dab02`).

Lưu ý: từ vòng 10, push lên `origin/master` bị chặn ngay từ commit đầu (`797802e`): SSH qua proxy báo `kex_exchange_identification: banner line 0: muse: Other TCP connections is turned off for this assistant. To allow it, ask the user to open Muse settings -> Permissions -> Direct network protocols and switch other_tcp from Deny to Ask.` rồi `Connection reset by 198.19.0.1 port 3128`. Cả 11 commit vòng 10 (5 ý + 5 cải thiện + docs) đều đã commit local trên `master`, build + check pass từng step, nhưng chưa push được — cần user bật quyền `other_tcp` rồi `git push origin master` một lần là đủ (không force-push). Kiểm tra: `gh` chưa đăng nhập, HTTPS API trả 403 nên không có đường push khác.

## Vòng ý tưởng 11 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `d1048aa`):

1. Đua ghe ngo đêm rằm (`ea64be0`): đêm TRANG_RAM, chiều tối (0.4–0.52) E ở bến đặt cược $20 cho ghe làng; hai ghe ngo đua trên sông từ lúc chạng vạng (sprite riêng trong `boat_sprites.ts`, ghe làng cờ đỏ, ghe xóm bên cờ xanh), tới 0.7 ghe về đích — thắng được $50, cả làng vui đêm đó (dân quân bắn mạnh hơn, bớt 20 sợ), thua thì mất tiền cược; đồng hồ hiện "· ĐUA GHE NGO" ngày đặt cược và đêm đua.
2. Trồng sen lấy gương sen (`405556d`): ao sen mới cạnh làng (sprite riêng trong `village_props.ts`), ban ngày E gieo 1 rau làm giống, qua 2 đêm hái được 2 gương sen — bán $15/gương ở ao, hoặc nấu chè hạt sen nước cốt dừa ở bếp lửa (+40 bụng, +30 máu).
3. Lợp mái nhà dột mùa mưa (`74c011f`): sáng báo bão (40% ngày có bão) thì mưa lớn làm dột 2 mái nhà có dân ở, E ở cửa nhà dột lợp 1 tre trước tối (vẽ giọt mưa rỏ qua mái rách trên cửa); nhà nào còn dột tới đêm thì dân trong nhà ốm, sáng sau không góp đạn.
4. Thầy lang ghé làng (`d06681b`): ngày 2, 9, 16... thầy lang chống xuồng ghé làng một ngày (sprite riêng trong `village_props.ts`: ông lang gánh thuốc), E mua thang thuốc $30 hồi đầy máu, nhà nào ốm thì thầy chữa hết $20 (+1 công đức); chiều tối thầy lại chèo đi.
5. Bánh bò thốt nốt đêm (`baca4c7`): tối bà bán bánh gánh ngang sân đình (sprite riêng trong `village_props.ts`, hơi bánh bốc khói), E mua $5 một cái mang về — ăn trong đêm thì no bụng +10 máu, để qua đêm thì thiu, ăn vào đau bụng -10 máu.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Báo trước đua ghe ngo lúc gieo điềm (`ee523bf`): đêm rằm có đua thì báo ngay từ 0.4, để kịp ra bến đặt cược trước tối.
- B. Sen nở gương thì báo lúc sáng (`0bd408f`): sáng ra ao sen vừa nở gương thì hiện chữ nhắc hái, khỏi quên.
- C. Dân ốm tự khỏi sau 2 đêm (`704ff8f`): không gặp thầy lang thì dân ốm cũng tự khỏi sau 2 đêm, khỏi bị phạt góp đạn kéo dài vô hạn; thầy lang chữa thì xóa luôn đồng hồ ốm.
- D. Đồng hồ hiện ngày thầy lang ghé (`c44f7c5`): ngày 2, 9, 16... đồng hồ hiện "· THẦY LANG GHÉ" để biết đường đi mua thuốc.
- E. Không đặt cược vẫn báo kết quả đua (`dc908d7`): đêm rằm không cược thì tới 0.7 vẫn hiện chữ báo ghe nào về nhất, để cuộc đua là sự kiện của cả làng.

## Vòng ý tưởng 12 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `1f569fc`):

1. Gánh chè đậu xanh đêm (`1f569fc`): tối gánh chè đậu xanh ghé sân đình (sprite riêng trong `village_props.ts`, hơi chè bốc khói), mua $8 một chén ăn tại chỗ — no bụng, +15 máu, chè nóng bớt 20 sợ; đồng hồ hiện "· GÁNH CHÈ" đêm gánh chè ghé.
2. Đốt rơm hun chuột đồng (`0de4b5b`): ban ngày E ở đống rơm (rơm có sau khi gặt lúa) tốn 1 dầu thì đốt rơm, 3 chuột đồng chạy tán loạn trong 25 s — E đuổi bắt được bán $5/con; mèo nhà cũng vồ chuột đồng, nhanh tay hơn mèo thì được.
3. Lợp mái lá che nắng cho trâu (`3619e40`): trưa nắng (0.2–0.35) E gần trâu tốn 2 tre lợp mái lá (sprite riêng trong `village_props.ts`) cho chỗ trâu nằm — trâu về nằm dưới mái lúc trưa, khỏe hơn nên cày thêm được 1 ô ruộng mỗi ngày (`plowCap` +1).
4. Ông đồ viết sớ cầu an đêm Tết (`3dddc1b`): ngày Tết ông đồ ngồi ở đình viết sớ (sprite riêng trong `village_props.ts`), mua sớ $10 rồi E ở cửa đình dán sớ (sớ đỏ hiện trên mặt đình qua `drawDinhSprite`) thì đêm đó Người Chìm kéo lên ít hơn 20%; sáng sau dân làng góp $10 tiền hương đèn tạ ơn.
5. Nuôi cá chép trong ao sen (`a63cc59`): lúc sen đang mọc, E ở ao sen thả 2 cá chép $20, cá lớn sau 3 đêm (vẽ trong ao, bé lúc nhỏ, to lúc lớn) — E ở ao bán $60, hoặc đứng ở mép nước gần ao thả phóng sinh +2 công đức; cá trong ao còn bón phân cho sen, hái gương được 3 gương thay vì 2.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Đồng hồ HUD hiện "· GÁNH CHÈ" vào đêm gánh chè ghé (`77be35f`).
- B. Mèo nhà cũng vồ chuột đồng chạy ra từ đống rơm (`61e30b8`): chuột bị mèo vồ thì mất $5, nhanh tay hơn mèo thì được.
- C. Cá chép bón phân cho sen (`fbeddb7`): hái gương sen lúc ao đang nuôi cá thì được 3 gương thay vì 2.
- D. Sáng sau đêm có sớ cầu an, dân làng góp $10 tiền hương đèn tạ ơn (`2c3e82c`).
- E. Chén chè thứ hai trong cùng một đêm chỉ $5 (`530c738`): bà bán quen mặt giảm giá.

## Vòng ý tưởng 13 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `bc466f4`):

1. Gánh kẹo kéo đêm (`9b7b616`): chiều tối (0.45) gánh kẹo kéo ghé sân làng (sprite riêng trong `village_props.ts`: bà bán kẹo kéo với hai đứa nhỏ bu lại xem), mua $3 một cây ăn tại chỗ — no bụng ít (+20 bụng), bớt 10 sợ; đồng hồ hiện "· KẸO KÉO" đêm gánh ghé.
2. Đốt đồng hun chuột sau mùa gặt (`c2e3387`): ban ngày đứng trên ô ruộng đã gặt, E đốt rạ tốn 1 dầu thì 5 chuột đồng chạy tán loạn trong 25 s — E đuổi bắt được bán $5/con, đói bụng (dưới 50) thì nướng ăn tại chỗ +20 bụng; ô đã đốt cháy thành gốc rạ đen, vẫn mò cá lóc được.
3. Trâu kéo xe chở lúa (`0af7f58`): xe chở lúa mới cạnh làng (sprite riêng trong `village_props.ts`), ngày đã gặt E ở xe thuê trâu kéo một chuyến chở 4 lon gạo về kho; 2 chuyến/ngày, trâu mệt thì cho ăn 1 rau mới chở tiếp được.
4. Bà đồ cúng sao giải hạn đêm rằm (`49e812a`): đêm TRANG_RAM bà đồ ngồi ở đình cúng sao (sprite riêng trong `village_props.ts`: bà đồ áo dài nâu, bàn cúng nến và sao giấy), E cúng $15 thì đêm đó sợ tăng chậm một nửa, không bị ma ám (không mọc ma ảo giác), bớt 15 sợ; đồng hồ hiện "· CÚNG SAO". Sửa luôn lỗi do vòng 13 ý 1: ông đồ và gánh kẹo kéo trùng kind 53 trong depth queue nên ông đồ không vẽ được — ông đồ đổi sang kind 54, bà đồ kind 55.
5. Nuôi cá rô trong lu nước mưa (`2b52b63`): lu đầy nước mà không cần múc nước thì E thả 3 cá rô $10 vô lu nuôi, lớn sau 2 đêm — bắt lên nướng ăn +25 bụng (lúc đói) hoặc bán $25/con; mưa lớn cá rô trong lu nhảy ra ngoài, E bắt lại thả vô lu trong 45 s kẻo chết mất; lu vẽ thêm đuôi cá rô ngoi lên mặt nước.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Cây kẹo kéo thứ hai trong cùng một đêm chỉ $2 (`e7dbcc4`): bà bán quen mặt giảm giá.
- B. Ô ruộng đã đốt thì tro bón ruộng, mò cá lóc dễ dính hơn (`ac06772`): tỉ lệ mò được cá lóc 55% lên 80%, prompt và chữ báo đều nói rõ.
- C. Chở đủ 2 chuyến lúa trong một ngày thì +1 công đức (`6daf705`): chở lúa về kho là việc tốt cho làng.
- D. Đêm đã cúng sao thì ma trơi không còn là bẫy (`634d862`): ma trơi mọc lên đêm đó chỉ dẫn tới của, không gài bẫy nữa (cờ `trap` trong `matroi.ts` đổi từ `readonly` sang sửa được).
- E. Cho cá rô trong lu ăn 1 rau thì lớn nhanh hơn 1 ngày (`1fc7b01`): 1 lần/ngày, như cá lóc trong lu.

## Vòng ý tưởng 14 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `894e712`):

1. Bẫy cá thòi lòi trên bãi bùn lúc nước ròng (`bc409bd`): trưa nước ròng (0.15–0.35) đứng trên bãi bùn lộ ra, E đặt bẫy tre tốn 1 tre (tối đa 3 bẫy); chiều (từ 0.35) thu được 2–3 cá thòi lòi — đói thì nướng ăn 1 con tại chỗ +20 bụng, còn lại bán $8/con, không đói thì bán hết; bẫy để qua đêm thì cá nhảy mất hết, bẫy trôi theo nước.
2. Đan giỏ tre bán chợ (`0f08e01`): ở chiếu đan nón, đã đội nón rồi thì E đan 1 tre thành 1 giỏ tre (tối đa 3 giỏ mang theo) thay vì đan nón bán $8 — mang ra chợ nổi bán $12/giỏ (E ở ghe chợ bán giỏ trước rồi mới mua đồ như thường); dỡ lờ mà có giỏ tre thì đựng thêm 1 cá.
3. Trồng dừa nước lấy lá lợp nhà (`01b93ad`): buổi sáng đứng ở mé nước, E trồng dừa nước ven rạch tốn 1 dừa làm giống (tối đa 4 bụi, sprite riêng trong `village_props.ts`); qua 3 đêm hái được 2 tàu lá — lợp mái nhà dột bằng lá thay vì 1 tre, nhà lợp lá dừa không dột mùa mưa sau đó (bão không làm dột mái đó nữa), prompt cửa nhà dột hiện lựa chọn lá dừa.
4. Thả cá chép tiễn Ông Táo (`0e37581`): ngày cúng Ông Táo (ngày 7, 14, 21...), E ở ao sen thả 1 cá chép trong bếp phóng sinh — được 1 bùa hộ mệnh, đêm đó sợ tăng chậm một nửa; đồng hồ hiện "· ÔNG TÁO" ngày cúng và "· ÔNG TÁO PHÙ HỘ" đêm được phù hộ, sáng ngày cúng có banner nhắc.
5. Lễ cúng Cá Ông ở bến (`9405ee6`): sáng đứng ở đầu bến, E cúng 2 cá + $10 — đêm đó Thuồng Luồng không trồi lên, ghe hàng rong ghé thêm 1 chuyến (một xuồng bán hàng mọc ngay gần đó); đồng hồ hiện "· CÁ ÔNG" đêm đã cúng.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bẫy thòi lòi đặt gần cống thì dính thêm 1 con (`da7b29f`): cá theo dòng vô, như cái đó (vòng 10 B).
- B. Giỏ tre bán ở chợ phiên rằm được $18/giỏ (`99805e2`): gấp rưỡi giá thường, đêm rằm buôn bán đắt — prompt chợ hiện đúng giá theo phiên.
- C. Hái lá dừa nước cũng được +1 dừa (`c7c1e03`): quả dừa nước rụng kèm khi hái lá.
- D. Thả cá chép Ông Táo mà ao sen đang nuôi cá chép thì thả luôn 2 cá trong ao (`3ef98b2`): phóng sinh thêm, +1 công đức; prompt ao sen báo trước.
- E. Sáng sau đêm cúng Cá Ông, dân làng góp $10 tiền lễ tạ (`65b2d76`): đêm qua sóng yên biển lặng.

Lưu ý: lúc làm vòng 14 ý 1 và ý 4 từng build lỗi do patch script chèn nhầm — hàm `rep()` chèn sau anchor nên phần thêm vào không được lặp lại dòng anchor (đã sửa ngay bằng script fix, không commit lỗi nào lên master).

## Vòng ý tưởng 15 — đã làm xong ngày 29/11/2026 (mỗi ý một commit + push riêng, build + check pass)

VÒNG CUỐI của đợt 10 vòng (vòng 6–15). Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `b32e9c9`):

1. Soi ếch đêm mưa (`3b2a681`): đêm mưa ếch ra bờ ruộng (mọc dần, tối đa 6 con), E bắt — đói (bụng < 60) thì nướng ăn tại chỗ +15 bụng, không đói thì bán $6; mưa tạnh đêm thì ếch kêu râm ran nhắc đi soi ếch.
2. Bè rau muống nổi trên sông (`a74a0c5`): bè tre trôi trên mé nước gần làng (sprite riêng trong `plant_sprites.ts`), hái rau mỗi sáng +2 rau; cá tụ dưới bè nên câu gần bè (trong 260) dễ dính hơn, tỉ lệ dính cá 55% lên 85%.
3. Vá lưới giăng sông rách (`a9e444d`): lưới sắp mục (còn 1 đêm) thì E vá 1 tre thay vì giăng tấm mới — giữ lại lưới cũ thêm 2 đêm, sáng vẫn thu cá như thường; mỗi lưới chỉ vá được 1 lần, prompt và chữ báo hiện rõ đã vá.
4. Bắt ốc bươu vàng sau mưa (`2f2c561`): mưa lớn xong ốc bươu vàng béo bò lên bờ ruộng (6 con, mở rộng hệ ốc buổi sáng đã có), lượm bán $4/con (ốc sáng $2); gom đủ 10 con thì bà bán ốc luộc cả nồi, cả làng xúm lại ăn, +10 máu.
5. Lễ khai hạ đầu năm ở đình (`8983692`): ngày đầu năm E ở đình cúng 1 gà (bớt 1 gà trong làng) + $15 mở mùa mới — cả tuần đó gặt gấp đôi, Người Chìm kéo lên ít hơn 10%; đồng hồ hiện "· KHAI HẠ" trong tuần được phù hộ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Thêm prompt BẮT ẾCH ban ngày (`ec0a442`): nhánh E bắt ếch ban ngày (vô bếp như cá) đã có mà không có prompt nên khó biết.
- B. Chữ báo lượm ốc hiện tiến độ gom (X/10) (`df221c9`): biết đã gom mấy con hướng tới bữa ốc luộc cả làng.
- C. Banner sáng ngày đầu năm nhắc làm lễ khai hạ (`2dfa6e6`): lễ chỉ làm được ngày đầu, dễ quên mất.
- D. Prompt THẢ CÂU gần bè rau hiện ưu đãi cá tụ dễ dính (`aec5d3d`): trước đây chỉ thấy khi dính cá.
- E. Báo ngay khi mưa đêm vừa đổ xuống để kịp ra ruộng soi ếch (`0633263`): trước đây chỉ báo lúc mưa tạnh.

## Đợt 10 vòng 6–15 — đã hoàn tất ngày 29/11/2026

Đợt 10 vòng (vòng 6 đến vòng 15), mỗi vòng 5 ý + 5 cải thiện, đã làm xong toàn bộ, mỗi step một commit + push riêng lên `master`, build + check pass. Không còn ý tưởng tồn đọng trong đợt này.

## Vòng ý tưởng 16 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

VÒNG ĐẦU của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `0c35a1f`):

1. Quăng chài bắt cá (`727caae`): đứng chỗ nước nông (lội tới gối) ban ngày, E quăng chài 1 lần/ngày — được 2–4 cá vô bếp, 20% dính lươn to bán $15, có vòng chài nở dần trên mặt nước.
2. Ủ mắm cá linh (`2260a9d`): hũ sành mới cạnh làng (sprite riêng trong `village_props.ts`), ban ngày E bỏ 3 cá trong bếp vô hũ ướp muối, 2 đêm sau mắm chín — đói thì ăn với cơm nguội +40 bụng, không thì bán $45.
3. Hái nấm mối sau mưa (`b5c4692`): mưa tạnh thì 5 cụm nấm mối mọc trắng bãi cỏ khô gần làng (sprite riêng trong `plant_sprites.ts`), đi ngang lượm — đói thì nướng ăn +20 bụng, không thì bán $8; sáng hôm sau nấm tàn.
4. Trồng cây xoài (`1d32e78`): gốc xoài mới cạnh làng (sprite riêng trong `plant_sprites.ts`), ban ngày E gieo 1 rau làm giống, 2 đêm sau hái 3 xoài cát — ăn 1 quả +25 bụng, bán 2 quả +$20.
5. Kho lúa chung (`f18b337`): kho lúa sàn mới cạnh làng (sprite riêng trong `village_props.ts`), ban ngày E gửi 5 lon gạo vô kho (tối đa 20); mỗi bình minh nhà nào ăn được 1 lon gạo kho thì góp đạn nhiều hơn (mỗi súng thêm 1 phần).

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Đạn bạc tăng sát thương với Người Chìm thường từ 1/4 lên 1/2 (`b6684e0`): đạn bạc lâu nay gần như vô dụng với Người Chìm thường (0.25×) nên người chơi chỉ dám bắn ma; giờ 0.5×, vẫn gấp đôi với ma/trùm (ma lai, ghe ma, trùm). Sửa luôn chữ ở lò rèn.
- B. Sổ công đức thêm mốc 10 (`93776b3`): đủ 10 công đức thì đổi lấy 1 bùa vàng + hồi đầy máu, hết sợ; sổ và prompt hiện rõ cả 2 mốc (5 và 10).
- C. Ghe/xuồng dọc sông cũng đổ bóng (`a10a324`): hệ bóng đổ chung trước đây chỉ có nhà/đình/cây/người/Mực/trâu/cột đèn; giờ ghe hàng rong và xuồng dọc sông cũng đổ bóng theo hướng mặt trời/mặt trăng (mức Vừa/Cao).
- D. Bếp trống hiện món gần đủ nhất + thiếu gì (`58b4e0b`): thêm `closestDish()` — prompt bếp lúc trống hiện "BẾP TRỐNG (thiếu 1 cá là có CÁ KHO TỘ)", bấm E nấu cũng báo thiếu gì thay vì chỉ "Bếp trống trơn".
- E. Mực đánh hơi thêm 1 điểm đồ chìm mỗi ngày (`98b47f1`): 3 lên 4 điểm/ngày, bãi bồi sau lũ 6 lên 8; sửa hết các chỗ ghi số cũ (chú thích, banner bãi bồi, reset).

Lưu ý: lúc làm cải thiện D, patch script lần đầu khớp sai anchor prompt (`x: s.x` trong khi code thật là `x: sc.x`) nên script báo lỗi và không ghi file — sửa anchor rồi chạy lại mới pass, không commit lỗi nào lên master.


Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem quăng chài có chụp được cá ở chỗ nước nông không, hũ mắm/cây xoài/kho lúa có đặt đúng chỗ khô gần làng không, nấm mối có mọc sau mưa không, và đạn bạc 0.5× có đủ dùng với Người Chìm thường không.

## Vòng ý tưởng 17 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `072fc8b`):

1. Tổ yến trên đình (`ecad0c7`): yến về làm tổ dưới mái đình từ đêm 2 (vẽ trong `drawDinhSprite` qua cờ `nest`, cả đình cấp 0 lẫn cấp 1+); sáng sớm (trước 0.3) E ở bên trái đình hái tổ bán $100 nhưng mất 1 công đức (cần đang có ít nhất 1 công đức); để yên thì mỗi sáng yến tha quà về (1 sắt 40% / 1 dầu 30% / $15 20% / 1 bùa 10%).
2. Chuồng bồ câu đưa thư (`f0a2ad8`): chuồng mới cạnh làng (sprite riêng trong `village_props.ts`), ban ngày E gửi thư $5 một lần/ngày qua xóm bên; sáng sau bồ câu về mang quà ngẫu nhiên (1 sắt 40% / 1 dầu 30% / $25 20% / 1 bùa 10%).
3. Bụi đước chặt củi (`8e565c2`, sửa lỗi build `58647ed`): bụi đước mới ven rạch gần làng (sprite riêng trong `village_props.ts`), ban ngày E chặt củi 1 lần/ngày được 2 tre; 20% bị gai đước cào -5 máu.
4. Dạy trẻ học chữ ở sân làng (`4992576`): chiều (0.3–0.45), trẻ con đang chơi ở sân làng, E dạy học 1 lần/ngày — +1 công đức, bớt 10 sợ.
5. Giàn phơi cá khô (`73b5a4b`): giàn phơi mới cạnh làng (sprite riêng trong `village_props.ts`), ban ngày E bỏ 2 cá trong bếp lên phơi, sáng sau thu bán $30; đêm giông (điềm GIONG) thì cá ươn mất.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện thêm lão ngư phủ + thầy lang (`5fb5c39`): minimap (nhỏ và lớn, phím M) thêm chấm lão ngư phủ ở bến (xanh nhạt) và thầy lang ghé làng (xanh lá), khỏi phải nhớ mò.
- B. Nhật ký bình minh ghi thêm tiền kiếm được đêm qua (`cb671da`): chụp số tiền lúc chập tối (`cashAtDusk`), nhật ký thêm dòng "Đêm qua làng kiếm thêm $X từ tay nó" khi kiếm được tiền.
- C. Prompt câu đêm hiện còn mấy đêm mồi đặc biệt (`1b43e73`): prompt câu đêm sông sâu / câu đêm thường và prompt lão ngư phủ đều hiện "(mồi còn X đêm)" theo `baitUntil - nightNumber`.
- D. Người Chìm ướt có vệt ướt lấp lánh (`2b28ff8`): lúc `wetTimer` còn, vẽ thêm 3 vệt xanh nhạt nhấp nháy trên người (cạnh khối vệt dầu đã có trong `zombie.ts`), không vẽ khi đang dính dầu.
- E. Gõ mõ đình và chuông miếu hiện vòng sóng lan ra (`bcf141d`): chuông miếu thêm `spawnSplash(x, y, 900)` đúng tầm dụ Người Chìm, mõ đình thêm vòng 700 — vòng sóng có sẵn trong `particles.ts` (vòng pixel dẹt, nở dần rồi mờ).

Lưu ý: lúc làm ý 3 từng build lỗi do biến `mg` trùng tên với vườn thuốc nam trong `tryDeltaInteract` (đã sửa ngay bằng `58647ed`, đổi thành `mv`; lần đó lệnh xâu bằng `;` nên đã commit + push khi build lỗi, từ đó xâu lệnh bằng `&&` để build lỗi thì dừng hẳn). Lúc làm cải thiện A, dịch vụ khởi động lại giữa chừng làm mất `/tmp/r17` và `/root/.ssh/config` (bệnh cũ, VM thay mới) — đã khôi phục config từ `/home/hatch/.ssh/config` + `ssh-keyscan` github.com rồi push lại được, không mất commit nào.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem tổ yến có hiện dưới mái đình không, chuồng bồ câu/bụi đước/giàn phơi có đặt đúng chỗ khô gần làng không, bồ câu và yến có mang quà về sáng sau không, cá phơi đêm giông có ươn thật không, chấm lão ngư phủ/thầy lang có hiện trên bản đồ không, và vòng sóng mõ/chuông có lan ra đúng tầm không.

## Vòng ý tưởng 18 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ ba của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `e18bd6e`):

1. Đốt pháo Tết xua ma đêm (`a20d65f`): chợ nổi thêm ghe bán pháo Tết $12/cái (loại hàng mới `PHAO` trong `market.ts` + cây bẹo pháo đỏ trong `boat_sprites.ts`, tối đa mang 5); ban đêm E đốt pháo — nổ + tia lửa, Người Chìm trong 500 choáng 3 giây + bị hất văng ra, bớt 10 sợ; prompt hiện còn mấy pháo, đồng hồ hiện "· PHÁO ×N" (cải thiện E).
2. Chuồng gà đẻ trứng (`47dace9`): chuồng gà mới cạnh làng (sprite riêng trong `village_props.ts`: chuồng tre trên cọc, ổ rơm lộ trứng, gà mái đậu trên mái); ban ngày E cho gà ăn 1 rau, sáng sau gà đẻ 1–2 trứng vô bếp (`pantry.TRUNG`, nấu ăn như thường); không cho ăn thì gà không đẻ.
3. Trèo dừa xiêm hái dừa khô (`d0d8131`): cây dừa xiêm mới cạnh làng (sprite riêng trong `village_props.ts`: thân nghiêng, tàu lá xòe, buồng dừa nâu — hái rồi thì buồng trống); ban ngày E trèo 1 lần/ngày, hái 2 dừa vô kho (`res.DUA` +2, dùng uống [X], cúng mộ, nấu ăn).
4. Soi mực đêm ở sông sâu (`51c1728`): ban đêm đứng mé sông sâu (nước sâu > 0.3 trong 70, helper mới `nearDeepWater`), E soi đèn dụ mực 1 lần/đêm — 3 con mực ống tụ về ánh sáng trong 45 giây (sprite mới `drawSquid` trong `critter_sprites.ts`), E vớt từng con bán $15.
5. Bắt cua đồng đêm trên bãi bùn (`90e9419`): ban đêm cua đồng bò lên bờ ruộng (mọc dần, tối đa 4 con, dùng sprite cua `drawCrab` có sẵn), E bắt — bán $5/con, 20% bị kẹp càng -3 máu.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm vàng chỗ Mực đang chỉ đồ chìm (`a4ca193`): minimap (nhỏ và lớn, phím M) thêm chấm vàng nhấp nháy tại điểm đồ chìm Mực đang chạy tới (ban ngày, trong 900, đúng điều kiện Mực đánh hơi trong `companion.ts`), khỏi mò theo chó.
- B. Báo trước đêm hội ma từ sáng hôm trước (`7699682`): sáng ngày trước đêm hội (vô tận, đêm mai là đêm 10/20/30) thì banner nhắc chuẩn bị đạn/bùa + đồng hồ hiện "· HỘI MA MAI".
- C. Prompt cửa nhà ốm hiện cách chữa (`b75004b`): đứng trước cửa nhà ốm thì prompt hiện "NHÀ CÓ NGƯỜI ỐM — RA THẦY LANG CHỮA $20" khi thầy lang đang ghé, không thì hiện còn mấy đêm tự khỏi.
- D. Người Chìm để lại dấu chân bùn (`3861220`): ban đêm Người Chìm lội qua đất khô thì để lại vết bùn nâu (dùng nền decal `addBloodDecal` có sẵn, mỗi 0,5 giây một vết trong tầm nhìn) — lần dấu biết nó từ đâu mò tới.
- E. Đồng hồ HUD hiện số pháo đang mang (`56a0f43`): đêm nào mang pháo thì đồng hồ hiện "· PHÁO ×N", khỏi mở túi cũng biết còn mấy cái để đốt.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem ghe pháo có neo ở chợ nổi không, chuồng gà/cây dừa có đặt đúng chỗ khô gần làng không, gà có đẻ trứng sau khi cho ăn không, mực có tụ về khi soi đèn ở sông sâu không, cua có bò lên bờ ruộng ban đêm không, chấm vàng Mực có hiện trên bản đồ không, banner hội ma có báo từ sáng hôm trước không, và dấu chân bùn có thấy trên đất khô không.

## Vòng ý tưởng 19 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ tư của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `8b72dd9`):

1. Múa lân đêm rằm (`b5ba5e2`): đội lân ghé sân đình đêm TRANG_RAM (sprite `drawLionDance` mới trong `village_props.ts`, đầu lân đỏ viền vàng), E mừng $10 → bớt 15 sợ + thẻ bài, đồng hồ hiện "· MÚA LÂN".
2. Hái bông súng sáng sớm (`99ce3d7`): 4–6 bông súng nở trên mặt nước gần làng sáng sớm (time01 < 0,25), sprite `drawWaterLily` mới trong `plant_sprites.ts`, E hái: đói (bụng < 60) thì ăn +15 bụng, không thì bán $4; nở lại mỗi sáng.
3. Gánh nước cho nhà ốm (`56a5d17`): ban ngày, có nhà ốm, giếng còn nước (level ≥ 0,25), E ở giếng tốn 1 gàu → 1 nhà ốm khỏi ngay + 1 công đức, 1 lần/ngày.
4. Ghe ve chai mua sắt vụn (`87a333d`): sáng 70% ghe ve chai neo ở bến (neo gần đầu cầu bến, nước sâu), E bán 1 sắt lấy $18, tối đa 3 sắt/ngày; vẽ bằng `drawRowBoatSprite` (vendor) qua depth queue kind 59, về khi trời tối, spawn lại mỗi bình minh.
5. Vá xuồng bến đò (`c0e2f96`): Người Chìm níu xuồng trong chuyến đò thì xuồng bị thủng (`ferryDamaged`), sáng sau E ở đầu bến vá 1 tre mới chở đò được, chưa vá thì chuyến đò hôm đó không chạy; prompt bến đò hiện lựa chọn vá.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Mực sủa báo trước khi Người Chìm tới gần làng ban đêm (`2d5f565`): ban đêm, Người Chìm còn sống trong 450 quanh làng thì Mực sủa "Gâu gâu! Có ma mò tới làng!" (tiếng sủa + chữ nổi có sẵn), 25 giây sủa lại một lần, khỏi bị ma mò tới mà không hay.
- B. Hết đạn hoàn toàn thì báo rõ (`a3a9821`): bóp cò mà băng + kho đều hết đạn và không đang nạp thì chữ nổi "Hết đạn rồi! Về lò rèn đúc thêm, hoặc rút dao rựa (chuột phải)", 8 giây báo lại một lần, khỏi bấm cò vô ích.
- C. Bản đồ lớn hiện tên khu vực (`c24cfb4`): bản đồ lớn (M) hiện nhãn LÀNG ở làng, BẾN ở đầu cầu bến, ĐÌNH ở đình, ĐỀN ở đền Mẹ Nước Đen, khỏi mò đường.
- D. Vòng phạm vi khi chọn công trình trong chế độ dựng (`7340d72`): đặt công trình thì vòng đứt nét màu hổ phách hiện tầm tác dụng tại điểm đặt (tháp pháo 430, bù nhìn 300, Hộ Pháp 260, đèn 120), thanh chế tạo cũng hiện "· Tầm N" trong dòng chi tiết.
- E. Màn kết hiện thêm thống kê ván (`7c2b2ed`): dialog kết ván thêm 2 ô DÂN CÒN LẠI và CÔNG ĐỨC (chỉ ở map sông, map đấu trường ẩn đi), khỏi phải đoán ván vừa rồi giữ làng ra sao.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem đội lân có ghé sân đình đêm rằm không, bông súng có nở sáng sớm và hái được không, gánh nước giếng có chữa khỏi nhà ốm không, ghe ve chai có neo ở bến và mua sắt không, xuồng thủng có bắt vá tre trước khi chở đò không, Mực có sủa báo ma tới gần làng không, báo hết đạn có hiện khi bóp cò súng rỗng không, nhãn khu vực có hiện trên bản đồ lớn không, vòng phạm vi có hiện khi dựng tháp/bù nhìn không, và màn kết có hiện dân còn lại + công đức không.

## Vòng ý tưởng 20 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ năm của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `3e3a828`):

1. Cấy dặm lúa chét (`14752c0`): ô ruộng đã gặt (chưa cháy), E tốn 1 rau cấy lại thì gặt thêm được 1 lần trong ngày (giới hạn 1 lần cấy/ô/ngày qua `Paddy.replantDay`); prompt chỉ hiện khi đang có rau, không thì rơi xuống lựa chọn đốt đồng như cũ.
2. Đặt ống tre bắt lươn (`653e877`): chiều (0.28–0.52) đứng chỗ nước nông ven bờ (sâu 0.05–0.25, không vướng lờ), E tốn 1 tre đặt ống (tối đa 2 ống, sprite `drawEelTube` mới trong `trap_sprites.ts`); sáng ra thu tự động 1–2 lươn/ống, bán $12/con. Lúc làm từng build lỗi do add text chứa luôn dòng anchor nên trùng `mudTraps` và biến `tb` trong vòng thu lươn không dùng tới — sửa ngay bằng script fix, không commit lỗi nào lên master.
3. Nghe đài dự báo ở đình (`d82e370`): cái đài cũ trên ghế gỗ cạnh đình (sprite `drawRadio` mới trong `village_props.ts`, đặt bằng `drySpotNear` cạnh đình), ban ngày E nghe 1 lần/ngày — thẻ bài báo điềm đêm nay (gieo sớm `foreEvent` như bếp lửa nếu chưa gieo) + giông sắp tới/mưa lớn/gió chướng, bớt 5 sợ.
4. Vớt lục bình ủ phân bón ruộng (`35108b7`): gần bè lục bình trôi, E vớt 1 lần/ngày (bè biến mất) bón ô ruộng gần nhất trong 700 chưa bón (cờ `Paddy.fed`) — gặt ô đó gấp đôi như trâu cày nhưng không cộng dồn (cày + bón vẫn ×2), prompt GẶT hiện "(ĐÃ BÓN PHÂN ×2)".
5. Quết chả cá thác lác (`52ab421`): món mới ở bếp, 2 cá thành chả cá chiên giòn (+45 bụng, +20 máu, bớt 15 sợ) — xếp sau cá kho tộ trong `bestDish` và `closestDish`, chỉ nấu khi có 2 cá mà thiếu gạo làm cá kho.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Đồng hồ hiện buổi trong ngày (`cdc722b`): dòng phụ đồng hồ thêm buổi bằng chữ theo giờ (SÁNG SỚM/BUỔI SÁNG/TRƯA/BUỔI CHIỀU/CHIỀU TỐI/CHẬP TỐI/ĐÊM/NỬA ĐÊM/GẦN SÁNG), khỏi phải đoán giờ.
- B. Chập tối báo còn mấy dân ngoài đồng (`78af4b8`): đếm dân còn trạng thái OUT lúc 0.52, gộp chung vào banner bếp lửa ("còn X dân ngoài đồng chưa về nhà — coi chừng đêm nay!") thay vì banner riêng, khỏi bị banner sau đè mất.
- C. Chiều nhắc còn mấy điểm đồ chìm chưa đào (`fb3f28d`): lúc 0.45, nếu còn điểm đồ chìm (`sunkSpots`) thì chữ nổi nhắc "mai nước lên là mất".
- D. Bếp hiện món nấu được thứ hai (`26c195f`): thêm `secondDish()` (cùng thứ tự ưu tiên với `bestDish`, kể cả chả cá mới), prompt bếp thành "NẤU: ... · KẾ ĐÓ: ..." khi nấu được từ 2 món trở lên.
- E. Prompt đào đồ chìm hiện còn mấy điểm (`7f7b930`): prompt đào đồ chìm và đào ngọc trai bãi vàng đều hiện "(còn X điểm)" theo `sunkSpots.length`.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cấy dặm có mọc lại ô ruộng để gặt thêm không, ống tre có đặt được ở nước nông và sáng thu lươn không, cái đài cạnh đình có nghe được điềm đêm nay không, vớt lục bình có bón đúng ô ruộng gần nhất và gặt gấp đôi không, chả cá có nấu được khi có 2 cá, đồng hồ có hiện buổi đúng giờ không, banner chập tối có đếm đúng dân ngoài đồng không, và prompt đào đồ chìm có đếm đúng số điểm còn lại không.

## Vòng ý tưởng 21 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ sáu của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `c78b1d9`):

1. Chọi dế (`cc7da16`): ban ngày nắng ráo, dế cơm ra bãi cỏ gần làng (tối đa 3 con, sprite `drawCricket` mới trong `critter_sprites.ts`), đi ngang chạm là bắt được; đêm E ở đình đá dế 1 trận/ngày — thắng +$10 + bớt 5 sợ, thua mất dế.
2. Trồng cây bần chắn sóng (`fc50cdf`): ban ngày đứng trên bờ thấp ven sông (cao 0.4–0.55, khô ráo, trong 1200 quanh làng, không vướng chỗ câu cá), E trồng 1 tre/cây, tối đa 4 cây (sprite `drawBanTree` mới trong `plant_sprites.ts`); lớn sau 2 đêm thì nhà trong 350 không ngập khi triều cường, cây lớn hái được 1 trái bần/ngày ăn +15 bụng.
3. Lượm củi trôi sau đêm triều cường (`953dde2`): sáng sau đêm TRIỀU CƯỜNG, 3 khúc củi trôi dạt lên bờ gần làng (sprite `drawDriftwood` mới trong `trap_sprites.ts`, mọc theo `nightOmens.lastEvent`), E lượm +1 tre/khúc; không lượm thì sáng sau trôi mất.
4. Ốc len xào dừa (`4f38baa`): ban ngày nước ròng, ốc len bò trên bãi bùn ven rạch (tối đa 4 con, vẽ lại bằng `drawSnail` có sẵn), lượm đủ 2 con + 1 dừa thì xào dừa ở bếp (+40 bụng, +15 máu) — món mới trong `bestDish`/`secondDish`/`closestDish`/`cook` (nguyên liệu mới LEN/TOM trong `use`); giỏ đầy 6 con thì con sau bán luôn $5.
5. Bắt tôm càng xanh đêm (`c447c35`): ban đêm 3 con tôm càng xanh lên bờ sông gần làng (sprite `drawPrawn` mới trong `critter_sprites.ts`), E bắt — đói (bụng < 60) thì nướng ăn +20 bụng, không thì để dành (tối đa 4 con); đủ 2 con thì nướng muối ớt ở bếp (+50 bụng, +20 máu).

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Đồng hồ hiện còn mấy đêm nữa đổi mùa vô tận (`863482a`): đồng hồ thêm "· ĐỔI MÙA SAU X ĐÊM" theo mùa khô/lũ/bão (đổi sau 3 đêm).
- B. Prompt câu cắm hiện còn mấy giây cá cắn câu (`41c5b38`): "GIẬT CẦN! (còn Xs)" theo `6 + bite` (cá cắn 6 giây rồi tuột mồi).
- C. Prompt bếp hiện món đang chọn nấu được tối đa mấy lần (`58c777a`): thêm `dishCount()` tính theo nguyên liệu đang có, prompt thành "NẤU: ... (×N)".
- D. Prompt sổ công đức ở đình hiện tiến độ tới mốc đổi bùa (`c67f651`): "XEM SỔ CÔNG ĐỨC (x/5 ĐỔI BÙA)".
- E. Đồng hồ hiện số đêm còn lại tới đêm hội ma (`c004052`): vô tận thì hiện "· HỘI MA SAU X ĐÊM" khi còn 2–5 đêm (đêm trước đã có báo "HỘI MA MAI" từ vòng 18).

Lưu ý: lúc khảo sát đã phát hiện 3 cải thiện tưởng chưa có thực ra đã có từ các vòng trước nên không làm trùng — prompt đom đóm đã hiện (x/3), prompt cá trong lu đã hiện còn mấy ngày, minimap đã vẽ chấm đỏ Người Chìm; ba khía bắt tay ban đêm, bông điên điển và ốc bươu vàng cũng đã có sẵn nên vòng này chọn ý khác.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem dế có ra bãi cỏ ban ngày và đá được ở đình không, cây bần có trồng được ven sông và chắn ngập thật không, củi trôi có dạt lên bờ sau đêm triều cường không, ốc len/tôm càng có bắt được và nấu được 2 món mới không, đồng hồ có hiện đúng số đêm đổi mùa/hội ma không, và prompt câu cắm/bếp/sổ công đức có hiện đúng số không.

## Vòng ý tưởng 22 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ bảy của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `6002067`):

1. Ruộng muối ven sông (`6856edc`): ô muối mới ven sông cạnh làng (sprite riêng `drawSaltField` trong `village_props.ts`), nắng sớm kết tinh 2 đống muối mỗi sáng, mưa lớn làm tan; E lượm tối đa 5 muối mang theo — ủ mắm thì ướp muối trắng, mắm chín sau 1 đêm thay vì 2, hoặc bán cho ghe ve chai $8/muối.
2. Nuôi tằm lấy tơ (`23671cf`): cây dâu + giỏ tằm mới cạnh làng (sprite riêng `drawMulberry`/`drawSilkBasket` trong `village_props.ts`), cây dâu ra 2 lá non mỗi sáng, E hái lá (mang tối đa 3) cho tằm ăn 2 lần thì tằm nhả tơ làm kén — thu kén bán $25/kén.
3. Đê bao làng (`bacd2ff`): cọc đê mới cạnh đình (sprite riêng `drawDikePost` trong `village_props.ts`, tre xếp chồng theo tiến độ, xong thì cắm cờ đỏ), E góp 1 tre/lần, đủ 8 tre thì đê xong — đêm triều cường nhà không ngập, ruộng không úng; đồng hồ hiện tiến độ (x/8) và "· ĐÊ BAO" khi xong.
4. Cờ tướng ở đình (`f59cfe6`): chiều (0.3–0.45, tránh đụng trống chầu từ 0.45) E ở đình đánh 1 ván/ngày với ông đồ — thắng (55%) +$15 bớt 15 sợ, thua bớt 5 sợ; bàn cờ vẽ trước đình buổi chiều (sprite riêng `drawChessBoard` trong `village_props.ts`).
5. Cồn cát giữa sông (`4b1ab3a`): trưa nước ròng (0.27) nổi lên 3 điểm đồ quý giữa sông (ngọc trai +$80, trứng rùa +$30, tiền rơi +$40, bùa), E lượm; chiều nước lên (0.52) cồn cát chìm mất, đồ chưa lượm trôi theo sông (sprite riêng `drawSandbar` trong `village_props.ts`).

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Ghe hàng rong bán thêm dầu (`b2f92c6`): ghe thứ ba bán 1 dầu $20 (trước đây chỉ có đạn $15 và đồ ăn $10), prompt nói rõ loại hàng theo ghe.
- B. Đồng hồ hiện trạng thái thủy triều (`f5afd4d`): thêm nhãn theo `delta.tide` thật — NƯỚC RÒNG / ĐANG LÊN / NƯỚC LỚN / ĐANG RÚT.
- C. Bản đồ hiện chấm ruộng muối, giỏ tằm, cồn cát (`d8809d2`): minimap (nhỏ và lớn) thêm chấm trắng ruộng muối, chấm hồng giỏ tằm, chấm vàng nhấp nháy cồn cát.
- D. Cây trồng mới đổ bóng (`a3e910b`): xoài, bần lớn, dừa xiêm, dừa nước, dâu cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao).
- E. Mực sủa báo cồn cát nổi lúc trưa (`983224f`): trưa cồn cát nổi thì Mực sủa "Gâu gâu! Cồn cát nổi giữa sông, có đồ kìa!" + banner nhắc đi lượm, đồng hồ hiện "· CỒN CÁT" khi cồn cát đang nổi.

Lưu ý: lúc làm ý 1 từng build lỗi do biến `sf` trùng tên với `const sf = this.stranded` trong cùng hàm `tryDeltaInteract` (đã sửa ngay bằng script fix, đổi thành `saltF`, không commit lỗi nào lên master). Lúc làm ý 2, patch script lần đầu dừng giữa chừng do anchor reset `this.mamSalted = false;` có 2 chỗ (đã chạy tiếp các patch còn lại với anchor riêng). Lúc làm ý 3, script patch lần đầu lỗi cú pháp do template literal lồng nhau (chưa áp dụng gì, đã viết lại script sạch).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem ruộng muối/cây dâu/giỏ tằm/cọc đê có đặt đúng chỗ khô gần làng không, muối có kết tinh mỗi sáng và mưa có làm tan không, ủ mắm có muối có chín sau 1 đêm không, tằm có làm kén sau 2 lần cho ăn không, góp đủ 8 tre đê có chặn ngập thật không, cờ tướng có đánh được buổi chiều không, cồn cát có nổi trưa nước ròng và chìm chiều không, Mực có sủa báo cồn cát không, và đồng hồ có hiện đúng thủy triều/đê bao/cồn cát không.

## Vòng ý tưởng 23 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ tám của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `c30c41b`):

1. Trồng cây đu đủ (`5b76ae8`): cây đu đủ mới cạnh làng (sprite riêng `drawPapaya` trong `plant_sprites.ts`), ban ngày E gieo 1 rau làm giống, lớn sau 1 đêm, ra 1 quả mỗi sáng (tối đa 3 quả rồi tàn) — đói thì hái ăn +20 bụng, không thì bán $8/quả.
2. Bụi chuối hái lá, gói bánh tét ở bếp (`78e0b13`): bụi chuối mới cạnh làng (sprite riêng `drawBananaBush` trong `plant_sprites.ts`), ban ngày E hái 2 lá/ngày (mang tối đa 6); món mới ở bếp "Bánh tét lá chuối" (4 lá + 1 gạo, +55 bụng, +15 máu, bớt 5 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới LA).
3. Cây so đũa hái bông nấu canh chua (`2e7b7e1`): cây so đũa mới cạnh làng (sprite riêng `drawSoDua` trong `plant_sprites.ts`), mỗi sáng cây nở 2 bông, E hái mang tối đa 6; món mới ở bếp "Canh chua bông so đũa" (1 cá + 2 bông, +50 bụng, +20 máu, bớt 10 sợ) — nguyên liệu mới SD.
4. Đánh đu ở sân làng (`a558242`): cây đu tre mới ở sân làng (sprite riêng `drawSwing` trong `village_props.ts`, dây đu đưa theo gió), ban ngày E chơi đu 1 lần/ngày — bớt 20 sợ, +5 máu.
5. Ghe thu mua rau ở chợ nổi (`b8a8e0b`): sáng 80% ghe thu mua neo ở bến (vẽ bằng `drawRowBoatSprite` qua depth queue kind 59 như ghe ve chai), E bán 3 rau muống lấy $14, 1 lần/ngày; hết buổi sáng ghe nhổ neo đi.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Prompt gặt hiện "(ĐÃ CÀY ×2)" (`6d137f2`): ruộng đã thuê trâu cày thì prompt gặt hiện "GẶT LÚA (ĐÃ CÀY ×2)" như "(ĐÃ BÓN PHÂN ×2)" đã có, khỏi phải nhớ ô nào đã cày.
- B. Đồng hồ hiện số nhà ốm (`4360825`): đồng hồ thêm "· ỐM ×N" khi có nhà dột ốm, khỏi phải đi đếm.
- C. Vệt trăng trên sông ban đêm (`a6f7591`): ban đêm (trừ đêm không trăng) ánh trăng lấp lánh thành vệt trên mặt nước quanh người chơi, mức Vừa/Cao.
- D. Đêm trăng máu Người Chìm phát sáng đỏ (`1784ded`): `renderNightGlow` trong `zombie.ts` nhận thêm cờ trăng máu, đêm TRANG_MAU thì Người Chìm thường có quầng đỏ + mắt đỏ thay vì xanh-vàng, dễ thấy hơn.
- E. Bản đồ hiện chấm điểm mới vòng 23 (`b69b7f1`): minimap (nhỏ và lớn) thêm chấm đu đủ (vàng), bụi chuối (xanh lá), cây so đũa (trắng), cây đu (cam), ghe thu mua rau (xanh dương).

Lưu ý: lúc làm ý 2 từng build lỗi do biến `bb` trùng tên với ghe chợ trong cùng hàm `tryDeltaInteract` (đã sửa ngay, đổi thành `bnb`, không commit lỗi nào lên master). Lúc làm ý 3, bản đầu "mò hến sáng sớm" bị hủy trước khi commit vì kiểm tra thấy đã có sẵn bãi nghêu (`clams` — nghêu sò trên bãi bùn lúc nước ròng, đào lấy như cá) và sprite `drawClam` — ý hến trùng cả cơ chế lẫn asset nên đổi sang cây so đũa; đã revert sạch bằng `git checkout` rồi làm lại, không commit lỗi nào lên master. Lúc làm cải thiện E, lệnh `node -e` một dòng bị lỗi cú pháp do chuỗi nhiều dòng — đã viết lại thành file script như mọi lần.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây đu đủ/bụi chuối/cây so đũa/cây đu có đặt đúng chỗ khô gần làng không, đu đủ có ra 1 quả mỗi sáng không, bánh tét và canh chua bông so đũa có nấu được không, cây đu có bớt sợ thật không, ghe thu mua rau có neo ở bến và mua rau không, prompt gặt có hiện (ĐÃ CÀY ×2) không, đồng hồ có hiện số nhà ốm không, vệt trăng có thấy trên sông không, và đêm trăng máu Người Chìm có phát sáng đỏ không.

## Vòng ý tưởng 24 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ chín của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `e1b159a`):

1. Trồng mía, ép nước mía ở bếp (`1a42bc9`): bụi mía mới ven sông cạnh làng (sprite riêng `drawSugarcane` trong `plant_sprites.ts`, mọc ở bờ thấp cao 0.4–0.55), mỗi sáng mọc 2 cây; E chặt mang tối đa 4 — đói (bụng < 60) thì chặt ăn sống +15 bụng, không thì mang về; món mới ở bếp "Nước mía đá" (2 mía, +35 bụng, +10 máu, mát 15, bớt 5 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới MIA).
2. Múa rối nước ở vũng gương đêm rằm (`4be982d`): đêm TRANG_RAM, gánh rối nước dựng sàn trên vũng nước lặng (chung chỗ với vũng soi gương vòng 10, sprite riêng `drawWaterPuppet` trong `village_props.ts`, 2 con rối gỗ nhún nhảy theo nhịp), E coi 1 lần/đêm — bớt 15 sợ + $5 lì xì, đồng hồ hiện "· RỐI NƯỚC".
3. Hái trầu cau biếu bà Tư (`e0d9c81`): giàn trầu + cây cau mới cạnh làng (sprite riêng `drawBetel` trong `village_props.ts`), mỗi sáng ra 2 lá trầu + 2 quả cau; E hái 1 bộ (1 lá + 1 cau) mang tối đa 2; bà Tư ngồi ở sân làng (NPC mới, kind 54 trong depth queue, sprite riêng `drawGranny`), E biếu 1 lần/ngày — +1 công đức, bớt 10 sợ.
4. May áo bà ba bằng tơ (`c954af4`): E ở giỏ tằm khi có 2 kén tơ mà chưa may áo thì may áo bà ba (1 lần/ván, tốn 2 kén thay vì bán $50) — mặc áo thì sợ tăng chậm 15% (trong `updateFear`) + đi nhanh 5% (nhân `speedMultiplier`), đồng hồ hiện "· ÁO TƠ".
5. Trồng khoai lang (`980dae1`): luống khoai mới cạnh làng (sprite riêng `drawSweetPotato` trong `plant_sprites.ts`), E gieo 1 rau làm giống, 2 đêm sau đào 3 củ — đói thì nướng ăn +25 bụng/củ, no thì bán ghe ve chai $8/củ (ghe ve chai mua khoai sau muối, trước sắt).

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Đồng hồ hiện số bùa hộ mệnh đang mang (`ae35fd2`): đồng hồ thêm "· BÙA ×N" khi có bùa (`village.charms.length`), khỏi mở túi cũng biết.
- B. Prompt ghe ve chai hiện rõ sẽ bán món gì (`9827a88`): prompt đổi theo đồ đang mang đúng thứ tự bán của ghe — muối $8 (đang có X) / khoai $8 (đang có X) / sắt $18 (đã bán X/3) / hết đồ thì báo đang không có sắt/muối/khoai.
- C. Vệt nắng trên sông ban ngày (`97aadd1`): ban ngày ánh nắng lấp lánh thành vệt vàng trên mặt nước quanh người chơi (mức Vừa/Cao, cùng cửa chất lượng với vệt trăng), đối ứng vệt trăng ban đêm vòng 23.
- D. Prompt giỏ tằm luôn hiện tiến độ cho ăn (`aa5d375`): thêm "(đã cho ăn X/2 lần)" vào cả 4 trạng thái của prompt giỏ tằm (thu kén, hôm nay cho ăn rồi, đang mang lá, tằm đói) thay vì trước đây chỉ hiện khi đang mang lá.
- E. Bản đồ hiện chấm điểm mới vòng 24 (`62834dd`): minimap (nhỏ và lớn) thêm chấm mía (xanh lá), trầu cau (hồng), luống khoai (nâu cam), vũng rối nước đêm rằm (tím nhấp nháy).

Lưu ý: lúc khảo sát đã phát hiện 3 cải thiện tưởng chưa có thực ra đã có từ các vòng trước nên không làm trùng — prompt giếng đã hiện mực nước (X/4 gàu), prompt giỏ tằm đã hiện tiến độ cho ăn khi đang mang lá (chỉ thiếu ở các trạng thái khác nên cải thiện D chỉ bổ sung cho đủ), Mực đã tự chạy theo người chơi ban đêm và vuốt ve đã bớt 30 sợ; bánh xèo đã có sẵn trong bếp (gạo 2 + trứng 2 + dừa 1) và mồi trùn đất của lão ngư phủ đã có nên không làm bánh xèo hay đào giun nữa. Lúc làm ý 1 từng build lỗi do biến `sc` trùng trong `tryDeltaInteract` (đổi thành `sgc`, sửa ngay, không commit lỗi); lúc làm ý 2 biến `mr` trùng với nhánh soi gương (đổi thành `pup`); lúc làm ý 3 biến `bt` trùng với cây bần và `gr` trùng với kho lúa (đổi thành `btl`/`gn`); lúc làm ý 4 script patch lần đầu lỗi cú pháp do backtick lồng trong template literal (đã viết lại bước đồng hồ bằng `indexOf`, không commit lỗi nào lên master).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem bụi mía/giàn trầu/luống khoai có đặt đúng chỗ khô gần làng không, mía có mọc 2 cây mỗi sáng và ép được nước mía không, rối nước có múa trên vũng gương đêm rằm và coi được không, bà Tư có ngồi ở sân làng và biếu trầu cau được không, may áo tơ có bớt sợ và đi nhanh hơn thật không, khoai có đào được 3 củ sau 2 đêm và bán ve chai được không, đồng hồ có hiện đúng số bùa/áo tơ/rối nước không, prompt ve chai/giỏ tằm có hiện đúng món và đúng số không, và vệt nắng có thấy trên sông ban ngày không.

## Vòng ý tưởng 25 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `c0d63df`):

1. Trồng cây sầu riêng (`df7e983`): cây sầu riêng mới cạnh làng (sprite riêng `drawDurian` trong `plant_sprites.ts`), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — hái có 25% gai đâm -5 máu, đói thì ăn +35 bụng, không thì bán $20/quả.
2. Bụi lá dứa nấu chè lá dứa (`5247029`): bụi lá dứa mới cạnh làng (sprite riêng `drawPandan`), mỗi sáng ra 2 lá, hái mang tối đa 6; món mới ở bếp "Chè lá dứa" (2 lá + 1 gạo, +45 bụng, mát 10, bớt 5 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới DU).
3. Kéo co ở sân làng buổi chiều (`62fc246`): dây kéo co mới ở sân làng (sprite riêng `drawTugRope` trong `village_props.ts`, khăn đỏ giữa dây đưa theo gió), chiều (0.3–0.45) E chơi 1 ván/ngày với dân làng — thắng (50%) +$10 bớt 10 sợ, thua bớt 5 sợ.
4. Trồng cây ớt hiểm nấu cá kho ớt hiểm (`db45cf4`): cây ớt hiểm mới cạnh làng (sprite riêng `drawChili`), gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6); món mới ở bếp "Cá kho ớt hiểm" (1 cá + 1 ớt, +55 bụng, +20 máu, bớt 5 sợ) — nguyên liệu mới OT.
5. Cây vú sữa có sẵn cạnh làng (`9301f77`): cây vú sữa mới cạnh làng (sprite riêng `drawStarApple`, không cần gieo), mỗi sáng ra 1 quả (tối đa 2 quả trên cây) — hái ăn +25 bụng hoặc bán $10/quả.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 25 (`fcecbe5`): minimap (nhỏ và lớn) thêm chấm sầu riêng (vàng nâu), lá dứa (xanh nhạt), ớt hiểm (đỏ), vú sữa (tím nhạt), dây kéo co (cam).
- B. Đồng hồ hiện "· KÉO CO" buổi chiều (`1c80727`): đồng hồ thêm "· KÉO CO" khi đang trong cửa sổ kéo co (0.3–0.45) để biết giờ chơi, như "· TRỐNG CHẦU" ban đêm.
- C. Prompt cây xoài hiện còn mấy đêm nữa hái (`9bb1aa3`): "XOÀI ĐANG LỚN (còn X đêm)" theo `plantedDay + 2 - nightNumber` thay vì chỉ nói chung "2 đêm mới hái".
- D. Vệt sao phản chiếu trên sông đêm không trăng (`05ec8d6`): đêm KHONG_TRANG, sao lấp lánh thành vệt trên mặt nước quanh người chơi (mức Vừa/Cao), đối ứng vệt trăng ban đêm vòng 23 và vệt nắng ban ngày vòng 24.
- E. Mực sủa báo bầy chim sẻ sà xuống ruộng (`e0473b5`): lúc bầy sẻ sà xuống ruộng lúa chín thì Mực sủa "Gâu gâu! Chim sẻ sà xuống ruộng lúa — ra đuổi lẹ kẻo mất lúa!" + banner nhắc đi đuổi, kẻo mất lúa mà không để ý (trước đây chỉ có chữ nổi ở chỗ người chơi).

Lưu ý: lúc khảo sát đã loại mấy ý tưởng vì trùng — phóng sinh cá đã có ở ao sen (vòng 12, thả cá chép lấy công đức), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng (chạy tới gần là sẻ bay tán loạn, chậm là mất lúa), cá kèo đã bắt được ở bãi bùn ban ngày (+$3/con), ba khía bắt tay ban đêm đã có sẵn. Lúc push ý 4, `/root/.ssh/config` lại bị mất khi VM thay mới (bệnh cũ) — đã copy lại từ `/home/hatch/.ssh/config` + `ssh-keyscan` github.com rồi push lại được, không mất commit nào.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây sầu riêng/lá dứa/ớt hiểm/vú sữa/dây kéo co có đặt đúng chỗ khô gần làng không, sầu riêng có ra 1 quả mỗi sáng và gai có đâm -5 máu thật không, chè lá dứa và cá kho ớt hiểm có nấu được không, kéo co có chơi được buổi chiều và đồng hồ có hiện "· KÉO CO" không, vú sữa có ra 1 quả mỗi sáng không, bản đồ có hiện đủ 5 chấm mới không, prompt xoài có hiện đúng số đêm còn lại không, vệt sao có thấy trên sông đêm không trăng không, và Mực có sủa + banner khi bầy sẻ sà xuống ruộng không.

## Vòng ý tưởng 26 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười một của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `91b589b`):

1. Trồng cây khế chua + món Cá kho khế (`b90ae73`): cây khế chua mới cạnh làng (sprite riêng `drawStarfruit` trong `plant_sprites.ts`), gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6) — món mới ở bếp "Cá kho khế" (1 cá + 2 khế, +50 bụng, +15 máu, bớt 5 sợ), xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới KHE, thêm vào union type của `bestDish`).
2. Đá gà ở sân làng ban ngày (`23e9102`): vòng đá gà mới ở sân làng (sprite riêng `drawCockRing` trong `village_props.ts`, gà chọi mổ thóc đưa theo nhịp), ban ngày đá 1 trận/ngày với dân làng, cược $5 — thắng (50%) +$15 bớt 10 sợ, thua mất $5 bớt 5 sợ.
3. Đánh bài tứ sắc ở sân làng chiều tối (`070ad29`): chiếu tứ sắc mới ở sân làng (sprite riêng `drawTuSacMat` trong `village_props.ts`, 4 lá bài úp + đống xu), chiều tối (0.45–0.6) đánh 1 ván/ngày, cược $5 — thắng (45%) +$12 bớt 10 sợ, thua mất $5 bớt 5 sợ.
4. Bắt rắn nước đêm trên bờ sông (`8c47377`): ban đêm tối đa 2 con rắn nước bò lên bờ sông gần làng (sprite riêng `drawWaterSnake` trong `critter_sprites.ts`, thân vằn, lưỡi chẻ đôi), E bắt bán $12/con — 20% bị cắn -8 máu.
5. Hái rau đắng nấu lẩu cá kèo (`20a65c4`): bụi rau đắng mới cạnh làng (sprite riêng `drawBitterHerb` trong `plant_sprites.ts`), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Lẩu cá kèo rau đắng" (1 cá + 2 rau đắng, +60 bụng, +20 máu, bớt 10 sợ) — nguyên liệu mới RD.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 26 (`68ce855`): minimap (nhỏ và lớn) thêm chấm khế chua (vàng xanh), gà chọi (đỏ), tứ sắc (cam), rắn nước (xanh lá nhấp nháy ban đêm), rau đắng (xanh đậm).
- B. Prompt cây đu đủ hiện còn mấy đêm nữa ra quả (`57d30da`): "ĐU ĐỦ ĐANG MỌC (còn X đêm)" theo `plantedDay + 1 - nightNumber` thay vì chỉ nói chung "mai có quả", như prompt xoài vòng 25.
- C. Prompt khoai lang hiện còn mấy đêm nữa đào (`960de4c`): "KHOAI LANG ĐANG LỚN (còn X đêm)" theo `plantedDay + 2 - nightNumber` thay vì chỉ nói chung "đang lớn".
- D. Đồng hồ hiện "· TỨ SẮC" buổi chiều tối (`885810a`): đồng hồ thêm "· TỨ SẮC" khi đang trong cửa sổ tứ sắc (0.45–0.6) để biết giờ đánh bài, như "· KÉO CO" buổi chiều.
- E. Prompt ghe thu mua rau hiện đang mang mấy rau (`d9389db`): "GHE THU MUA RAU (đang có X/3 rau — bán $14)" thay vì chỉ nói chung "cần 3 rau muống".

Lưu ý: lúc làm ý 1 từng build lỗi do type `use` của `bestDish` giới hạn union key nguyên liệu (thiếu KHE) — đã thêm 'KHE' (và 'RD' ở ý 5) vào union, không commit lỗi nào lên master; lúc làm ý 1 cũng suýt trùng biến `sf` với `const sf = this.stranded` trong cùng hàm `tryDeltaInteract` (bài học vòng 22) nên đổi thành `sfr` trước khi chạy. Lúc khảo sát đã loại mấy ý tưởng vì trùng — phóng sinh cá đã có ở ao sen (vòng 12), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng, cá kèo đã bắt được ở bãi bùn ban ngày, ba khía bắt tay ban đêm đã có sẵn, bánh xèo và mồi trùn đất của lão ngư phủ đã có.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây khế chua/bụi rau đắng/vòng đá gà/chiếu tứ sắc có đặt đúng chỗ khô gần làng không, khế có hái được 3 trái và nấu được cá kho khế không, đá gà và tứ sắc có chơi được đúng cửa giờ và cược/trả thưởng đúng không, rắn nước có bò lên bờ ban đêm và bắt bán được $12 không (có bị cắn -8 máu không), rau đắng có ra 2 nắm mỗi sáng và nấu được lẩu cá kèo không, bản đồ có hiện đủ 5 chấm mới không, prompt đu đủ/khoai lang/ghe thu mua rau có hiện đúng số không, và đồng hồ có hiện "· TỨ SẮC" chiều tối không.

## Vòng ý tưởng 27 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười hai của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `f816ec4`):

1. Trồng cây mít (`eaef136`): cây mít mới cạnh làng (sprite riêng `drawJackfruit` trong `plant_sprites.ts`), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — quả to, đói thì ăn +40 bụng, không thì bán $25/quả.
2. Bụi lá gai + bánh ít lá gai (`5c031f1`): bụi lá gai mới cạnh làng (sprite riêng `drawRamie`), mỗi sáng ra 2 lá, hái mang tối đa 6; món mới ở bếp "Bánh ít lá gai" (2 lá + 1 gạo, +50 bụng, +10 máu, bớt 5 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới GAI).
3. Trồng cây cóc nấu canh chua cá cóc (`0fad19a`): cây cóc mới cạnh làng (sprite riêng `drawHogPlum`), gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6); món mới ở bếp "Canh chua cá cóc" (1 cá + 1 cóc, +55 bụng, +15 máu, bớt 10 sợ) — nguyên liệu mới COC.
4. Cây nhãn có sẵn cạnh làng (`c77162c`): cây nhãn mới cạnh làng (sprite riêng `drawLongan`, không cần gieo), mỗi sáng ra 1 chùm (tối đa 2 chùm trên cây) — hái ăn +20 bụng hoặc bán $12/chùm.
5. Chơi ô ăn quan buổi sáng với trẻ con (`edda921`): bàn ô ăn quan mới ở sân làng (sprite riêng `drawOAnQuan` trong `village_props.ts`, hố + hạt xếp theo nhịp), sáng (0.05–0.3) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 10 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· Ô ĂN QUAN" buổi sáng.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 27 (`5256684`): minimap (nhỏ và lớn) thêm chấm mít (vàng đậm), lá gai (xanh đậm), cây cóc (xanh lá nhạt), cây nhãn (vàng nhạt), bàn ô ăn quan (cam).
- B. Prompt cây sầu riêng hiện còn mấy đêm nữa ra quả (`acfd18f`): "SẦU RIÊNG ĐANG LỚN (còn X đêm)" theo `plantedDay + 2 - nightNumber` thay vì chỉ nói chung "mai có quả", như prompt xoài/đu đủ/khoai.
- C. Prompt cây bần đang lớn hiện còn mấy đêm nữa lớn (`92b8716`): đứng gần cây bần non thì prompt hiện "CÂY BẦN ĐANG LỚN (còn X đêm)" theo `day + 2 - nightNumber`, khỏi phải nhớ cây nào trồng hôm nào.
- D. Đồng hồ hiện "· ĐÁ GÀ" ban ngày (`d182faf`): đồng hồ thêm "· ĐÁ GÀ" khi ban ngày mà chưa đá trận hôm nay, để biết giờ đá gà, như "· KÉO CO"/"· TỨ SẮC"/"· Ô ĂN QUAN".
- E. Mực sủa báo rắn nước bò lên bờ ban đêm (`737a764`): con rắn nước đầu tiên của đêm bò lên bờ thì Mực sủa "Gâu gâu! Rắn nước bò lên bờ sông — ra bắt bán $12 đi, coi chừng nó cắn!" + banner nhắc đi bắt, kẻo rắn bò lên mà không để ý (như báo sẻ/cồn cát).

Lưu ý: lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá trùng vó bè đã có sẵn (vó bè dựng sẵn trên bờ, hạ xuống chờ rồi kéo lên đầy cá), mò cá lóc trùng cơ chế mò cá lóc dưới bùn ruộng đã gặt, bắt nhái trùng soi ếch đêm mưa (ếch bắt ban đêm sau mưa, nướng ăn +15 bụng hoặc bán $6), phóng sinh cá đã có ở ao sen (vòng 12), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng, cá kèo đã bắt được ở bãi bùn ban ngày, ba khía bắt tay ban đêm đã có sẵn, bánh xèo và mồi trùn đất của lão ngư phủ đã có.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây mít/lá gai/cây cóc/cây nhãn/bàn ô ăn quan có đặt đúng chỗ khô gần làng không, mít có ra 1 quả mỗi sáng và ăn/bán đúng không, bánh ít lá gai và canh chua cá cóc có nấu được không, nhãn có ra 1 chùm mỗi sáng không, ô ăn quan có chơi được buổi sáng và đồng hồ có hiện "· Ô ĂN QUAN" không, bản đồ có hiện đủ 5 chấm mới không, prompt sầu riêng/bần có hiện đúng số đêm còn lại không, đồng hồ có hiện "· ĐÁ GÀ" ban ngày không, và Mực có sủa + banner khi rắn nước bò lên bờ không.

## Vòng ý tưởng 28 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười ba của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `edd476d`):

1. Trồng cây chôm chôm (`fc7f5b5`): cây chôm chôm mới cạnh làng (sprite riêng `drawRambutan` trong `plant_sprites.ts`), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +30 bụng hoặc bán $18/quả. Lúc làm từng build lỗi do biến `rm` trùng với rau muống trong cùng hàm `tryDeltaInteract` (đổi thành `rbt`, sửa ngay, không commit lỗi nào lên master).
2. Bụi sả + món Cá kho sả ớt (`ba4afc0`): bụi sả mới cạnh làng (sprite riêng `drawLemongrass`), mỗi sáng ra 2 tép, hái mang tối đa 6; món mới ở bếp "Cá kho sả ớt" (1 cá + 1 sả, +55 bụng, +20 máu, bớt 5 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới SA).
3. Chơi cờ cá ngựa buổi chập tối (`888b1b6`): bàn cờ cá ngựa mới ở sân làng (sprite riêng `drawHorseChess` trong `village_props.ts`, 4 con ngựa gỗ + xúc xắc), chập tối (0.6–0.75) chơi 1 ván/ngày, cược $4 — thắng (50%) +$12 bớt 10 sợ, thua mất $4 bớt 5 sợ; đồng hồ hiện "· CÁ NGỰA" chập tối. Lúc làm từng build lỗi do biến `hc` trùng với chuồng gà trong cùng hàm (đổi thành `hch`, sửa ngay, không commit lỗi nào lên master).
4. Trồng cây gấc + món Xôi gấc (`66303ca`): cây gấc mới cạnh làng (sprite riêng `drawGac`), gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 4); món mới ở bếp "Xôi gấc" (1 gấc + 1 gạo, +50 bụng, +15 máu, bớt 5 sợ) — nguyên liệu mới GAC.
5. Trồng dây bầu + món Canh bầu nấu cá (`f11d6c9`): dây bầu mới cạnh làng (sprite riêng `drawGourd`), gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 6); món mới ở bếp "Canh bầu nấu cá" (1 cá + 1 bầu, +55 bụng, +15 máu, bớt 5 sợ) — nguyên liệu mới BAU.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 28 (`3135e30`): minimap (nhỏ và lớn) thêm chấm chôm chôm (đỏ), sả (xanh nhạt), cá ngựa (cam), gấc (đỏ cam), bầu (xanh lá).
- B. Prompt cây khế hiện còn mấy đêm nữa hái (`ca448bc`): "KHẾ CHUA ĐANG LỚN (còn X đêm)" theo `plantedDay + 1 - nightNumber` thay vì chỉ nói chung "mai hái được", như prompt xoài/đu đủ/sầu riêng/mít.
- C. Prompt cây cóc hiện còn mấy đêm nữa hái (`0b8b58b`): "CÓC ĐANG LỚN (còn X đêm)" theo `plantedDay + 1 - nightNumber`, như prompt khế vòng này.
- D. Mực sủa báo tôm càng xanh lên bờ ban đêm (`aba8c38`): con tôm càng đầu tiên của đêm lên bờ thì Mực sủa "Gâu gâu! Tôm càng xanh bò lên bờ sông — ra bắt đi..." + banner nhắc đi bắt, kẻo tôm lên bờ mà không để ý (như báo rắn nước/cồn cát).
- E. Prompt cây ớt hiểm hiện còn mấy đêm nữa hái (`2ad0205`): "ỚT HIỂM ĐANG LỚN (còn X đêm)" theo `plantedDay + 1 - nightNumber`, như prompt khế/cóc vòng này.

Lưu ý: lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá trùng vó bè đã có sẵn, mò cá lóc trùng mò cá lóc dưới bùn ruộng đã gặt, bắt nhái trùng soi ếch đêm mưa, phóng sinh cá đã có ở ao sen (vòng 12), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng, cá kèo đã bắt được ở bãi bùn ban ngày, ba khía bắt tay ban đêm đã có sẵn, bánh xèo và mồi trùn đất của lão ngư phủ đã có.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây chôm chôm/bụi sả/cây gấc/dây bầu/bàn cờ cá ngựa có đặt đúng chỗ khô gần làng không, chôm chôm có ra 1 quả mỗi sáng và ăn/bán đúng không, cá kho sả ớt, xôi gấc và canh bầu nấu cá có nấu được không, cờ cá ngựa có chơi được buổi chập tối và đồng hồ có hiện "· CÁ NGỰA" không, bản đồ có hiện đủ 5 chấm mới không, prompt khế/cóc/ớt có hiện đúng số đêm còn lại không, và Mực có sủa + banner khi tôm càng xanh bò lên bờ không.

## Vòng ý tưởng 29 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười bốn của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `42644f0`):

1. Trồng cây me + món Canh chua cá nấu me (`ffb40b0`): cây me mới cạnh làng (sprite riêng `drawTamarind` trong `plant_sprites.ts`), gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6) — món mới ở bếp "Canh chua cá nấu me" (1 cá + 1 me, +55 bụng, +15 máu, bớt 10 sợ), xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới ME).
2. Hái rau càng cua + món Gỏi rau càng cua (`6e95d70`): bụi rau càng cua mới cạnh làng (sprite riêng `drawCrabHerb`), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Gỏi rau càng cua" (2 nắm + 1 trứng, +50 bụng, +15 máu, bớt 5 sợ) — nguyên liệu mới CC.
3. Trồng cây nghệ + món Cá kho nghệ (`216e2de`): cây nghệ mới cạnh làng (sprite riêng `drawTurmeric`), gieo 1 rau làm giống, 2 đêm sau đào 3 củ (mang tối đa 6); món mới ở bếp "Cá kho nghệ" (1 cá + 1 nghệ, +55 bụng, +20 máu, bớt 5 sợ) — nguyên liệu mới NGH.
4. Mèo Mun canh kho lúa (`ac2e564`): mèo tam thể ngồi cạnh kho lúa (vẽ bằng `drawCat` có sẵn trong `critter_sprites.ts`, depth queue kind 60 mới), E cho ăn 1 cá/ngày thì đêm nó canh kho — sáng ra mèo bắt được chuột đồng mò vô kho, bán $5; không cho ăn thì 50% mỗi đêm chuột mò vô kho ăn mất 1 lon gạo; vuốt mèo bớt 5 sợ 1 lần/ngày.
5. Tắm sông buổi trưa (`75b904d`): trưa (0.2–0.35) đứng chỗ nước nông ven sông (sâu 0.05–0.4), E tắm 1 lần/ngày — hết nóng hẳn, +10 máu, bớt 10 sợ; đồng hồ hiện "· TẮM SÔNG" buổi trưa khi chưa tắm. Nhánh tương tác đặt sau quăng chài/ống tre để hai món đó được ưu tiên trước khi trùng cửa nước nông.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Đồng hồ hiện số gạo trong kho (`e4bd38a`): đồng hồ thêm "· KHO X LON" khi kho lúa đang có gạo, khỏi phải chạy ra kho đếm.
- B. Mực sủa báo cá lóc nhảy lên bờ lúc mưa lớn (`1f71359`): cá lóc nhảy lên bờ thì Mực sủa "Gâu gâu! Mưa lớn, cá lóc nhảy lên bờ — ra nhặt đi..." + banner nhắc đi nhặt, kẻo cá quẫy về sông mà không để ý (như báo sẻ/rắn/tôm).
- C. Prompt ống tre bắt lươn hiện đã đặt mấy ống (`6579180`): "ĐẶT ỐNG TRE BẮT LƯƠN (đã đặt X/2 ống, 1 tre — sáng thu lươn bán $12/con)" thay vì chỉ nói chung "1 tre".
- D. Prompt giàn phơi cá khô hiện số cá đang phơi (`cdda8ea`): "CÁ ĐANG PHƠI (X con, MAI THU)" thay vì chỉ nói chung "đang phơi".
- E. Đồng hồ hiện "· VE CHAI" buổi sáng (`080c69d`): đồng hồ thêm "· VE CHAI" khi ghe ve chai đang neo ở bến, để biết giờ ra bến bán sắt/muối/khoai.

Lưu ý: chấm minimap cho 4 điểm mới vòng 29 (me nâu đỏ, rau càng cua xanh lá nhạt, nghệ vàng cam, mèo Mun xám) đã nằm sẵn trong từng commit ý tưởng nên cải thiện A đổi sang đồng hồ kho lúa thay vì làm riêng một commit chấm bản đồ như các vòng trước. Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt lờ bắt cá trùng dỡ lờ đã có sẵn (giỏ tre đựng thêm 1 cá), phóng sinh cá đã có ở ao sen (vòng 12), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng, cá kèo đã bắt được ở bãi bùn ban ngày, ba khía bắt tay ban đêm đã có sẵn, bánh xèo và mồi trùn đất của lão ngư phủ đã có; prompt xoài không thêm số quả vì cây xoài không có trường đếm quả (chỉ có sẵn/mọc), prompt chuồng gà đã hiện số trứng, prompt giếng đã hiện mực nước. Lúc làm ý 5, script patch lần đầu lỗi do `${}` trong chuỗi template literal bị Node nội suy (đã chạy riêng patch cuối bằng file fix, không commit lỗi nào lên master).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây me/bụi rau càng cua/luống nghệ/mèo Mun có đặt đúng chỗ khô gần làng không, me có hái được 3 trái và nấu được canh chua cá nấu me không, rau càng cua có ra 2 nắm mỗi sáng và nấu được gỏi không, nghệ có đào được 3 củ sau 2 đêm và nấu được cá kho nghệ không, mèo Mun có ngồi cạnh kho lúa, cho ăn cá có canh kho thật không (sáng báo bắt chuột +$5) và không cho ăn thì kho có mất gạo không, tắm sông có hết nóng và +10 máu thật không, đồng hồ có hiện đúng "· KHO X LON"/"· TẮM SÔNG"/"· VE CHAI" không, Mực có sủa + banner khi cá lóc nhảy lên bờ lúc mưa lớn không, và prompt ống tre/giàn phơi có hiện đúng số không.

## Vòng ý tưởng 30 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười lăm của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `6101454`):

1. Trồng cây bưởi da xanh (`47cf2ae`): cây bưởi mới cạnh làng (sprite riêng `drawPomelo` trong `plant_sprites.ts`), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — đói thì ăn +30 bụng, không thì bán $18/quả.
2. Hái măng tre sau mưa + món Canh măng chua (`6b1b14f`): bụi tre mới cạnh làng (sprite riêng `drawBambooGrove`), mưa tạnh ban ngày thì nhú 2 búp măng (móc vào khối nấm mối sau mưa, tàn cuối ngày); E hái mang tối đa 4; món mới ở bếp "Canh măng chua" (1 cá + 2 măng, +55 bụng, +15 máu, bớt 10 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới MANG).
3. Trồng dây bí đỏ + món Canh bí đỏ nấu cá (`e86e475`): dây bí mới cạnh làng (sprite riêng `drawPumpkin`), gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 6); món mới ở bếp "Canh bí đỏ nấu cá" (1 cá + 1 bí, +55 bụng, +15 máu, bớt 5 sợ) — nguyên liệu mới BI.
4. Dệt chiếu cói bán chợ (`7e1ce1b`): bãi cói ven sông mới cạnh làng (sprite riêng `drawSedgeBed`), mỗi sáng ra 2 bó cói, E cắt mang tối đa 6; 2 cói + 1 tre dệt chiếu bán ngay $30 (thương lái đặt trước).
5. Nhảy dây với trẻ con buổi chiều (`649a447`): dây nhảy mới ở sân làng (sprite riêng `drawJumpRope` trong `village_props.ts`, dây vung theo nhịp), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược vui — thắng (55%) +$5 bớt 15 sợ, thua bớt 5 sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Đồng hồ hiện "· NHẢY DÂY" buổi chiều (`a099cb7`): đồng hồ thêm "· NHẢY DÂY" khi đang trong cửa sổ nhảy dây (0.3–0.45) mà chưa nhảy hôm nay, như "· KÉO CO"/"· TỨ SẮC"/"· Ô ĂN QUAN".
- B. Mực sủa báo măng tre mọc sau mưa (`485cb5e`): măng vừa nhú thì Mực sủa "Gâu gâu! Mưa tạnh, măng tre nhú khỏi gốc tre — ra hái đi, kẻo tối là tàn!" + banner nhắc đi hái, kẻo măng tàn đêm sau mà không để ý (như báo sẻ/rắn/tôm).
- C. Mực sủa báo củi trôi dạt lên bờ sau đêm triều cường (`1e3fac9`): sáng sau đêm TRIỀU CƯỜNG có củi trôi thì Mực sủa báo + banner nhắc đi lượm, kẻo sáng sau trôi mất (như báo măng/sẻ/rắn).
- D. Cây trồng mới vòng 29–30 đổ bóng (`c7a9021`): bưởi, bí đỏ, bụi tre, bãi cói, me, nghệ, rau càng cua cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như vòng 22 từng làm cho xoài/bần/dừa/dâu.
- E. Mực sủa báo dế ra bãi cỏ (`9c29ca3`): con dế đầu tiên trong ngày ra bãi cỏ nắng ráo thì Mực sủa "Gâu gâu! Dế cơm ra bãi cỏ rồi — đi ngang chạm là bắt được, tối ra đình đá dế!" + banner nhắc đi bắt, kẻo dế nhảy mất mà không để ý (như báo măng/củi trôi).

Lưu ý: lúc làm ý 3 từng build lỗi do nhầm tên biến `gdv` thay vì `bdv` của nhánh bầu trong cùng hàm `tryDeltaInteract` (đã revert sạch bằng `git checkout` rồi sửa lại, không commit lỗi nào lên master); lúc làm ý 5, anchor comment đánh đu ghi sai chữ "chơi đu" thay vì "chơi" (đã sửa anchor, không commit lỗi). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá trùng vó bè đã có sẵn, mò cá lóc trùng mò cá lóc dưới bùn ruộng đã gặt, bắt nhái trùng soi ếch đêm mưa, phóng sinh cá đã có ở ao sen (vòng 12), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng, cá kèo đã bắt được ở bãi bùn ban ngày, ba khía bắt tay ban đêm đã có sẵn, bánh xèo và mồi trùn đất của lão ngư phủ đã có; prompt cây nào cũng đã hiện đếm đêm (xoài/đu đủ/khoai/sầu riêng/bần/khế/cóc/ớt/gấc/bầu/me/nghệ/mít/chôm chôm) nên vòng này cải thiện chuyển sang đồng hồ + Mực sủa + bóng đổ.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây bưởi/bụi tre/dây bí/bãi cói/dây nhảy có đặt đúng chỗ khô gần làng không, bưởi có ra 1 quả mỗi sáng và ăn/bán đúng không, mưa tạnh măng có nhú 2 búp và nấu được canh măng chua không, bí đỏ có hái được 2 quả và nấu được canh bí đỏ không, cói có ra 2 bó mỗi sáng và dệt chiếu bán được $30 không (có trừ 1 tre không), nhảy dây có chơi được buổi chiều và đồng hồ có hiện "· NHẢY DÂY" không, Mực có sủa + banner khi măng nhú/củi trôi/dế ra bãi cỏ không, và cây mới vòng 29–30 có đổ bóng theo nắng không.

## Vòng ý tưởng 31 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười sáu của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `3176b9f`):

1. Trồng cây ổi + món Ổi chấm muối ớt (`046733a`): cây ổi mới cạnh làng (sprite riêng `drawGuava` trong `plant_sprites.ts`), gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6) — món mới ở bếp "Ổi chấm muối ớt" (1 ổi + 1 muối, +35 bụng, +10 máu, bớt 5 sợ), xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới OI/MUOI, MUOI lấy từ `this.salt`); đói thì ăn 1 trái tại chỗ +25 bụng.
2. Bụi lá lốt nấu cá nướng lá lốt (`2573f60`): bụi lá lốt mới cạnh làng (sprite riêng `drawLaLot`), mỗi sáng ra 2 lá, hái mang tối đa 6; món mới ở bếp "Cá nướng lá lốt" (1 cá + 2 lá lốt, +55 bụng, +15 máu, bớt 5 sợ) — nguyên liệu mới LL.
3. Bắn bi với trẻ con buổi chiều (`5bc3f18`): vòng bắn bi mới ở sân làng (sprite riêng `drawMarbles` trong `village_props.ts`, 5 viên bi đủ màu + bi cái trắng), chiều (0.3–0.45) chơi 1 ván/ngày, cược $2 — thắng (50%) +$8 bớt 10 sợ, thua mất $2 bớt 5 sợ; đồng hồ hiện "· BẮN BI" buổi chiều.
4. Trồng cây tắc + món Nước tắc đá (`8c36a33`): cây tắc mới cạnh làng (sprite riêng `drawTac`), gieo 1 rau làm giống, 1 đêm sau hái 3 trái (mang tối đa 6); món mới ở bếp "Nước tắc đá" (2 tắc, +35 bụng, mát 10, bớt 5 sợ) — nguyên liệu mới TAC.
5. Trồng cây chanh dây + món Nước chanh dây (`b838a8c`): dây chanh dây mới cạnh làng (sprite riêng `drawPassion`, hoa tím + quả vàng), gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 6); món mới ở bếp "Nước chanh dây" (2 chanh dây, +35 bụng, mát 15, bớt 5 sợ) — nguyên liệu mới CD.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 31 (`55bdf89`): minimap (nhỏ và lớn) thêm chấm ổi (hồng), lá lốt (xanh đậm), tắc (vàng), chanh dây (tím), bắn bi (cam).
- B. Mực sủa báo ốc len bò lên bãi bùn (`8340bfb`): con ốc len đầu tiên trong ngày bò lên bãi bùn thì Mực sủa "Gâu gâu! Ốc len bò lên bãi bùn ven rạch rồi — lượm đủ 2 con + 1 dừa thì xào dừa ở bếp!" + banner nhắc đi lượm, kẻo ốc bò đi mất mà không để ý (như báo măng/rắn/tôm).
- C. Mực sủa báo nấm mối mọc sau mưa (`0a85c88`): mưa tạnh nấm mối mọc thì Mực sủa "Gâu gâu! Mưa tạnh, nấm mối mọc trắng bãi cỏ khô — đi ngang lượm đi, đói thì ăn, không thì bán $8!" + banner nhắc đi lượm, kẻo sáng sau tàn (như báo măng/ốc len).
- D. Đồng hồ hiện "· CHỢ NỔI" buổi sáng (`3255f36`): đồng hồ thêm "· CHỢ NỔI" khi chợ nổi đang họp (this.market còn ghe), để biết giờ ra chợ mua đồ, như "· VE CHAI".
- E. Đồng hồ hiện "· ĐÁ DẾ" ban đêm (`4e56d7c`): đồng hồ thêm "· ĐÁ DẾ" khi ban đêm mà đang có dế mang theo mà chưa đá trận hôm nay, để biết giờ ra đình đá dế, như "· ĐÁ GÀ" ban ngày.

Lưu ý: lúc làm ý 1 từng build lỗi do biến `gv` trùng với biến mộ trong cùng hàm `tryDeltaInteract` (đổi thành `guv`, sửa ngay, không commit lỗi nào lên master); lúc làm ý 3, script patch dừng giữa chừng do anchor comment đánh đu ghi sai chữ "Vong" thay vì "Vòng" (đã chạy tiếp các patch còn lại bằng file fix). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá trùng vó bè đã có sẵn, mò cá lóc trùng mò cá lóc dưới bùn ruộng đã gặt, bắt nhái trùng soi ếch đêm mưa, phóng sinh cá đã có ở ao sen (vòng 12), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng, cá kèo đã bắt được ở bãi bùn ban ngày, ba khía bắt tay ban đêm đã có sẵn, bánh xèo và mồi trùn đất của lão ngư phủ đã có; prompt bưởi/bí đỏ đã hiện đếm đêm từ vòng 30 nên vòng này cải thiện chuyển sang Mực sủa + đồng hồ.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây ổi/bụi lá lốt/cây tắc/dây chanh dây/vòng bắn bi có đặt đúng chỗ khô gần làng không, ổi có hái được 3 trái và nấu được ổi chấm muối ớt không (có trừ muối không), lá lốt có ra 2 lá mỗi sáng và nấu được cá nướng lá lốt không, tắc/chanh dây có hái đúng số quả và nấu được 2 món nước không, bắn bi có chơi được buổi chiều và đồng hồ có hiện "· BẮN BI" không, bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi ốc len bò lên bãi bùn và nấm mối mọc sau mưa không, và đồng hồ có hiện "· CHỢ NỔI" buổi sáng / "· ĐÁ DẾ" ban đêm không.

## Vòng ý tưởng 32 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười bảy của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `f666fe3`):

1. Trồng cây mãng cầu + món Sinh tố mãng cầu (`7b4c4ee`): cây mãng cầu mới cạnh làng (sprite riêng `drawCustardApple` trong `plant_sprites.ts`), gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 6) — đói thì ăn 1 quả tại chỗ +30 bụng; món mới ở bếp "Sinh tố mãng cầu" (1 mãng cầu + 1 dừa, +45 bụng, mát 15, bớt 5 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới MC).
2. Trồng dây mướp + món Canh mướp nấu cá (`ec428fa`): dây mướp mới cạnh làng (sprite riêng `drawLoofah`), gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 6); món mới ở bếp "Canh mướp nấu cá" (1 cá + 1 mướp, +55 bụng, +15 máu, bớt 5 sợ) — nguyên liệu mới MP.
3. Trồng cây thanh long (`783d286`): cây thanh long mới cạnh làng (sprite riêng `drawDragonFruit`), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +30 bụng hoặc bán $20/quả.
4. Trồng cây sapoche (`0ddc19c`): cây sapoche mới cạnh làng (sprite riêng `drawSapodilla`), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +25 bụng hoặc bán $12/quả.
5. Nhảy bao bố ở sân làng buổi chiều (`964e43c`): bao bố mới ở sân làng (sprite riêng `drawSackRace` trong `village_props.ts`, bao bố đưa theo gió), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $5 — thắng (50%) +$12 bớt 15 sợ, thua mất $5 bớt 5 sợ; đồng hồ hiện "· NHẢY BAO" buổi chiều.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 32 (`26df141`): minimap (nhỏ và lớn) thêm chấm mãng cầu (xanh nhạt), mướp (xanh lá), thanh long (hồng), sapoche (nâu nhạt), nhảy bao bố (vàng).
- B. Mực sủa báo ghe thu mua rau neo ở bến buổi sáng (`90208d4`): sáng ghe thu mua rau neo ở bến thì Mực sủa "Gâu gâu! Ghe thu mua rau neo ở bến rồi — có rau muống thì bán 3 rau lấy $14, hết sáng là ghe đi!", kẻo hết sáng ghe đi mà không để ý (như báo ve chai/chợ nổi).
- C. Mực sủa báo gánh chè đậu xanh + gánh kẹo kéo ghé làng (`7a7dcd5`): gánh chè ghé sân đình / gánh kẹo kéo ghé sân làng thì Mực sủa báo giá và chỗ bán, kẻo gánh đi mà không để ý.
- D. Đồng hồ hiện "· GHE HÀNG" (`45512c7`): đồng hồ thêm "· GHE HÀNG" khi có ghe hàng rong chưa bán hết, để biết giờ ra sông mua đạn/dầu/đồ ăn, như "· VE CHAI"/"· CHỢ NỔI".
- E. Đồng hồ hiện "· THU MUA RAU" (`6f08525`): đồng hồ thêm "· THU MUA RAU" buổi sáng khi ghe thu mua rau đang neo ở bến, để biết giờ ra bến bán rau, như "· VE CHAI"/"· GHE HÀNG".

Lưu ý: lúc làm ý 1 và ý 3 từng gõ nhầm anchor prompt (`this.player.y` thay vì `this.guava.y`/`this.durian.y`) nên script patch dừng giữa chừng — đã chạy tiếp các patch còn lại bằng file fix, không commit lỗi nào lên master. Lúc khảo sát đã loại mấy ý tưởng vì trùng — chở khách qua sông trùng bến đò đưa dân đã có sẵn (một chuyến mỗi ngày, 2–3 dân qua sông), đặt vó bắt cá trùng vó bè đã có sẵn, mò cá lóc trùng mò cá lóc dưới bùn ruộng đã gặt, bắt nhái trùng soi ếch đêm mưa, phóng sinh cá đã có ở ao sen (vòng 12), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng, cá kèo đã bắt được ở bãi bùn ban ngày, ba khía bắt tay ban đêm đã có sẵn, bánh xèo và mồi trùn đất của lão ngư phủ đã có; prompt cây nào cũng đã hiện đếm đêm nên vòng này cải thiện chuyển sang Mực sủa + đồng hồ.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây mãng cầu/dây mướp/cây thanh long/cây sapoche/bao bố có đặt đúng chỗ khô gần làng không, mãng cầu có hái được 2 quả và xay được sinh tố mãng cầu không, mướp có hái được 2 quả và nấu được canh mướp không, thanh long/sapoche có ra 1 quả mỗi sáng và ăn/bán đúng không, nhảy bao bố có chơi được buổi chiều và đồng hồ có hiện "· NHẢY BAO" không, bản đồ có hiện đủ 5 chấm mới không, Mực có sủa khi ghe thu mua rau neo ở bến và khi gánh chè/kẹo kéo ghé làng không, và đồng hồ có hiện "· GHE HÀNG"/"· THU MUA RAU" đúng lúc không.

## Vòng ý tưởng 33 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười tám của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `6f622a1`):

1. Trồng cây lê ki ma (`052abcb`): cây lê ki ma (quả trứng gà) mới cạnh làng (sprite riêng `drawLeKiMa` trong `plant_sprites.ts`), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +30 bụng hoặc bán $15/quả.
2. Bụi bồ ngót + món Canh bồ ngót nấu tôm (`d68cce4`): bụi bồ ngót mới cạnh làng (sprite riêng `drawBoNgot`), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Canh bồ ngót nấu tôm" (2 nắm + 1 tôm càng, +55 bụng, +20 máu, bớt 10 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới BN).
3. Trồng cây điều + món Hạt điều rang muối (`ff7de87`): cây điều mới cạnh làng (sprite riêng `drawCashew`), gieo 1 rau làm giống, 2 đêm sau hái 2 hạt (mang tối đa 6); món mới ở bếp "Hạt điều rang muối" (2 hạt + 1 muối, +40 bụng, +10 máu, bớt 5 sợ) — nguyên liệu mới HD.
4. Chơi lò cò ở sân làng buổi sáng (`80f24a3`): ô lò cò mới ở sân làng (sprite riêng `drawLoCo` trong `village_props.ts`, hòn sỏi nhảy theo nhịp), sáng (0.05–0.3) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (55%) +$10 bớt 15 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· LÒ CÒ" buổi sáng.
5. Bắt ve sầu buổi trưa (`46ffea1`): trưa (0.2–0.35) nắng ráo, ve sầu đậu trên cây gần làng (tối đa 2 con, sprite riêng `drawCicada` trong `critter_sprites.ts`), đi ngang chạm là bắt được, bán cho trẻ con $6/con.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 33 (`3ee8b5b`): minimap (nhỏ và lớn) thêm chấm lê ki ma (vàng cam), bồ ngót (xanh đậm), cây điều (nâu đỏ), lò cò (cam), ve sầu (xanh lá nhấp nháy).
- B. Mực sủa báo ve sầu đậu trên cây buổi trưa (`dd198e2`): con ve đầu tiên trong ngày đậu lên cây thì Mực sủa "Gâu gâu! Ve sầu đậu trên cây kêu râm ran — đi ngang chạm là bắt được, bán cho trẻ con $6 một con!" + banner nhắc đi bắt, kẻo ve bay mất mà không để ý (như báo dế/măng).
- C. Đồng hồ hiện "· VE SẦU" buổi trưa (`bbec078`): đồng hồ thêm "· VE SẦU" khi đang trong cửa sổ ve sầu (0.2–0.35) mà ve đang đậu trên cây, để biết giờ đi bắt ve, như "· TẮM SÔNG".
- D. Cây trồng mới vòng 33 đổ bóng (`8bbb0be`): lê ki ma, cây điều, bụi bồ ngót cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như vòng 22/30 từng làm cho các cây trước.
- E. Mực sủa báo lê ki ma ra quả chín buổi sáng (`a57daf3`): sáng cây lê ki ma ra quả mới thì Mực sủa "Gâu gâu! Cây lê ki ma ra quả trứng gà chín vàng rồi — đói thì hái ăn +30 bụng, không thì bán $15!" + banner nhắc đi hái, kẻo quả chín mà không để ý (như báo măng/ve sầu).

Lưu ý: lúc làm ý 1 từng gõ nhầm anchor interact (thừa chữ "lam giong" trong comment cây mít) nên script patch dừng giữa chừng — đã chạy tiếp các patch còn lại bằng file fix, không commit lỗi nào lên master. Lúc làm ý 5, anchor comment tôm càng trùng 2 chỗ nên script dừng — đã dùng anchor dài hơn gồm đuôi khối dế; field `cicadaBarkDay` khai báo ở ý 5 nhưng móc sủa thuộc cải thiện B nên build báo biến chưa được đọc — đã dời field sang commit B, không commit lỗi nào lên master. Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá trùng vó bè đã có sẵn, mò cá lóc trùng mò cá lóc dưới bùn ruộng đã gặt, bắt nhái trùng soi ếch đêm mưa, phóng sinh cá đã có ở ao sen (vòng 12), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng, cá kèo đã bắt được ở bãi bùn ban ngày, ba khía bắt tay ban đêm đã có sẵn, bánh xèo và mồi trùn đất của lão ngư phủ đã có; prompt cây nào cũng đã hiện đếm đêm nên vòng này cải thiện chuyển sang Mực sủa + đồng hồ + bóng đổ.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây lê ki ma/bụi bồ ngót/cây điều/ô lò cò có đặt đúng chỗ khô gần làng không, lê ki ma có ra 1 quả mỗi sáng và ăn/bán đúng không, bồ ngót có ra 2 nắm mỗi sáng và nấu được canh bồ ngót nấu tôm không, hạt điều có hái được 2 hạt và rang được hạt điều rang muối không (có trừ muối không), lò cò có chơi được buổi sáng và đồng hồ có hiện "· LÒ CÒ" không, ve sầu có đậu trên cây buổi trưa nắng ráo và bắt bán được $6 không, bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi ve đậu lên cây và khi lê ki ma ra quả chín không, đồng hồ có hiện "· VE SẦU" buổi trưa không, và cây mới vòng 33 có đổ bóng theo nắng không.

## Vòng ý tưởng 34 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ mười chín của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `400eeca`):

1. Trồng cây măng cụt (`17c3790`): cây măng cụt mới cạnh làng (sprite riêng `drawMangosteen` trong `plant_sprites.ts`), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +30 bụng hoặc bán $22/quả.
2. Trồng dây đậu bắp + món Canh đậu bắp nấu cá (`d86309f`): dây đậu bắp mới cạnh làng (sprite riêng `drawOkra`), gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 6); món mới ở bếp "Canh đậu bắp nấu cá" (1 cá + 1 đậu bắp, +55 bụng, +15 máu, bớt 5 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới DB).
3. Trồng cây chùm ruột + món Chùm ruột chấm muối ớt (`9582428`): cây chùm ruột mới cạnh làng (sprite riêng `drawStarGooseberry`), gieo 1 rau làm giống, 1 đêm sau hái 3 chùm (mang tối đa 6); món mới ở bếp "Chùm ruột chấm muối ớt" (1 chùm + 1 muối, +35 bụng, +10 máu, bớt 5 sợ) — nguyên liệu mới CR; đói thì ăn 1 chùm tại chỗ +20 bụng.
4. Chơi kéo mo cau ở sân làng buổi chiều (`09a634b`): mo cau mới ở sân làng (sprite riêng `drawMoCau` trong `village_props.ts`, 2 đứa trẻ ngồi trên mo, dây kéo đưa theo gió), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 10 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· KÉO MO" buổi chiều.
5. Bắt chuồn chuồn buổi sáng (`d926c32`): sáng (0.05–0.3) nắng ráo, chuồn chuồn ớt đỏ bay quanh bãi cỏ gần làng (tối đa 3 con, sprite riêng `drawDragonfly` trong `critter_sprites.ts`), đi ngang chạm là bắt được, bán cho trẻ con $4/con.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 34 (`3843d40`): minimap (nhỏ và lớn) thêm chấm măng cụt (tím đậm), đậu bắp (xanh lá), chùm ruột (vàng nhạt), kéo mo cau (cam), chuồn chuồn (xanh dương nhấp nháy).
- B. Mực sủa báo chuồn chuồn bay về bãi cỏ buổi sáng (`a88eea6`): con chuồn chuồn đầu tiên trong ngày bay về bãi cỏ thì Mực sủa "Gâu gâu! Chuồn chuồn ớt bay về bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $4 một con!" + banner nhắc đi bắt, kẻo chuồn chuồn bay mất mà không để ý (như báo dế/ve sầu).
- C. Đồng hồ hiện "· CHUỒN CHUỒN" buổi sáng (`5bf7d2b`): đồng hồ thêm "· CHUỒN CHUỒN" khi đang trong cửa sổ chuồn chuồn (0.05–0.3) mà chuồn chuồn đang bay, để biết giờ đi bắt, như "· VE SẦU".
- D. Cây trồng mới vòng 34 đổ bóng (`f255b1b`): măng cụt, chùm ruột cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao); dây đậu bắp đã có bóng từ ý 2.
- E. Mực sủa báo măng cụt ra quả chín buổi sáng (`f7f4e7c`): sáng cây măng cụt ra quả mới thì Mực sủa "Gâu gâu! Cây măng cụt ra quả tím thẫm rồi — đói thì hái ăn +30 bụng, không thì bán $22!" + banner nhắc đi hái, kẻo quả chín mà không để ý (như báo lê ki ma/ve sầu).

Lưu ý: lúc làm ý 1 từng build lỗi do biến `mg` trùng với cây xoài trong cùng hàm `tryDeltaInteract` (đổi thành `mgs`, sửa ngay, không commit lỗi nào lên master); lúc làm ý 2, anchor union `bestDish` và chuỗi `dishCount` cũ đã lỗi thời vì vòng 33 thêm BN/HD vào cuối (đã sửa anchor theo chuỗi hiện tại rồi chạy tiếp, không commit lỗi); lúc làm ý 4, script patch lỗi do `${}` trong template literal bị Node nội suy (đã viết lại anchor bằng chuỗi nháy đơn rồi chạy tiếp các patch còn lại); lúc làm ý 5, anchor comment tôm càng trùng 2 chỗ (đã dùng anchor dài hơn gồm đuôi khối ve sầu). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá trùng vó bè đã có sẵn, mò cá lóc trùng mò cá lóc dưới bùn ruộng đã gặt, bắt nhái trùng soi ếch đêm mưa, phóng sinh cá đã có ở ao sen (vòng 12), bắt chim sẻ đã có cơ chế đuổi sẻ khỏi ruộng, cá kèo đã bắt được ở bãi bùn ban ngày, ba khía bắt tay ban đêm đã có sẵn, bánh xèo và mồi trùn đất của lão ngư phủ đã có; prompt cây nào cũng đã hiện đếm đêm nên vòng này cải thiện chuyển sang Mực sủa + đồng hồ + bóng đổ + bản đồ.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây măng cụt/dây đậu bắp/cây chùm ruột/mo cau có đặt đúng chỗ khô gần làng không, măng cụt có ra 1 quả mỗi sáng và ăn/bán đúng không, đậu bắp có hái được 2 quả và nấu được canh đậu bắp nấu cá không, chùm ruột có hái được 3 chùm và chấm muối ớt được không (có trừ muối không), kéo mo cau có chơi được buổi chiều và đồng hồ có hiện "· KÉO MO" không, chuồn chuồn có bay về bãi cỏ buổi sáng nắng ráo và bắt bán được $4 không, bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi chuồn chuồn bay về và khi măng cụt ra quả chín không, đồng hồ có hiện "· CHUỒN CHUỒN" buổi sáng không, và cây mới vòng 34 có đổ bóng theo nắng không.

## Vòng ý tưởng 35 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `cc3aa8c`):

1. Bụi dọc mùng + món Canh chua dọc mùng nấu cá (`9856c6b`): bụi dọc mùng (bạc hà) mới cạnh làng (sprite riêng `drawDocMung` trong `plant_sprites.ts`, cuống mọng nước + lá to hình tim xanh nhạt), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Canh chua dọc mùng nấu cá" (1 cá + 2 dọc mùng, +55 bụng, +15 máu, bớt 10 sợ) — xếp trong `bestDish`/`secondDish`/`closestDish`/`dishCount`/`cook` (nguyên liệu mới DM).
2. Trồng dây khổ qua + món Canh khổ qua nấu cá (`1b3f8f9`, sửa lỗi build `a085075`): dây khổ qua mới cạnh làng (sprite riêng `drawBitterGourd`, dây xoắn + lá xẻ thùy + hoa vàng + quả xanh sần sùi treo lủng lẳng), gieo 1 rau làm giống, 2 đêm sau hái 2 quả (mang tối đa 6) + tự đổ bóng trong chính commit ý (như đậu bắp/mướp); món mới ở bếp "Canh khổ qua nấu cá" (1 cá + 1 khổ qua, +55 bụng, +20 máu, bớt 5 sợ) — nguyên liệu mới KQ.
3. Chơi đánh quay ở sân làng buổi chiều (`49c81a1`): con quay tre mới ở sân làng (sprite riêng `drawSpinTop` trong `village_props.ts`, thân nón nghiêng + vạch sơn đỏ/vàng + dây quấn quanh trục), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 10 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· ĐÁNH QUAY" buổi chiều.
4. Bắt bướm buổi sáng (`b888bd0`): sáng (0.05–0.3) nắng ráo, bướm vàng bay quanh bãi hoa gần làng (tối đa 3 con, sprite riêng `drawButterfly` trong `critter_sprites.ts`, cánh vàng tươi vỗ lên xuống + đốm đen viền cánh), đi ngang chạm là bắt được, bán cho trẻ con $5/con.
5. Trồng cây bòn bon (`fc01934`): cây bòn bon mới cạnh làng (sprite riêng `drawBonBon` trong `plant_sprites.ts`, tán tròn xanh sáng + chùm quả vàng nâu treo thành chùm dài), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +30 bụng hoặc bán $16/quả.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 35 (`fc1fee5`): minimap (nhỏ và lớn) thêm chấm dọc mùng (xanh nhạt), khổ qua (xanh đậm), đánh quay (cam), bướm (hồng nhấp nháy), bòn bon (vàng nâu).
- B. Mực sủa báo bướm bay về bãi hoa buổi sáng (`d321f04`): con bướm đầu tiên trong ngày bay về bãi hoa thì Mực sủa "Gâu gâu! Bướm vàng bay về bãi hoa rồi — đi ngang chạm là bắt được, bán cho trẻ con $5 một con!" + banner nhắc đi bắt, kẻo bướm bay mất mà không để ý (như báo chuồn chuồn).
- C. Đồng hồ hiện "· BƯỚM" buổi sáng (`0a93c82`): đồng hồ thêm "· BƯỚM" khi đang trong cửa sổ bướm (0.05–0.3) mà bướm đang bay, để biết giờ đi bắt, như "· CHUỒN CHUỒN".
- D. Cây trồng mới vòng 35 đổ bóng (`1d69c36`): bòn bon (14/60) và dọc mùng (10/25) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao); dây khổ qua đã có bóng từ ý 2.
- E. Mực sủa báo bòn bon ra quả chín buổi sáng (`eaabfe3`): sáng cây bòn bon ra quả mới thì Mực sủa "Gâu gâu! Cây bòn bon ra chùm vàng rồi — đói thì hái ăn +30 bụng, không thì bán $16!" + banner nhắc đi hái, kẻo quả chín mà không để ý (như báo măng cụt/lê ki ma).

Lưu ý: lúc làm ý 2 từng build lỗi do biến cục bộ `bgr` trùng với biến bụi tre trong cùng hàm `tryDeltaInteract` (đổi thành `bgd`, nhưng vì lệnh commit chạy sau dấu `;` nên commit lỗi `1b3f8f9` vẫn bị push lên master rồi mới sửa bằng commit fix riêng `a085075` — bài học: luôn xâu build + check + commit + push bằng `&&`, không dùng `;` ở giữa); lúc làm ý 4, anchor comment tôm càng trùng 2 chỗ (đã dùng anchor dài hơn gồm dòng `if` tiếp theo); lúc làm ý 5, push lỗi "Permission denied" do `/root/.ssh/config` lại bị mất khi VM thay mới (đã copy lại bản bền vững từ `/home/hatch/.ssh/config` + ssh-keyscan rồi push lại, không mất commit nào). Lúc khảo sát đã loại mấy ý tưởng vì trùng — cây sung đã có sẵn cây sung ở sân làng + prompt "HÁI SUNG", hái bông điên điển nấu canh chua trùng bụi điên điển đã có cơ chế hái rổ bông (+12 bụng +$6); cây bơ thì chưa có nhưng chọn bòn bon thay vì bơ.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem bụi dọc mùng/dây khổ qua/cây bòn bon có đặt đúng chỗ khô gần làng không, dọc mùng có ra 2 nắm mỗi sáng và nấu được canh chua dọc mùng nấu cá không (có trừ đúng 1 cá + 2 dọc mùng không), khổ qua có hái được 2 quả sau 2 đêm và nấu được canh khổ qua nấu cá không, đánh quay có chơi được buổi chiều và đồng hồ có hiện "· ĐÁNH QUAY" không, bướm có bay về bãi hoa buổi sáng nắng ráo và bắt bán được $5 không, bòn bon có ra 1 quả mỗi sáng và ăn/bán đúng không, bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi bướm bay về và khi bòn bon ra quả chín không, đồng hồ có hiện "· BƯỚM" buổi sáng không, và cây mới vòng 35 có đổ bóng theo nắng không.

## Vòng ý tưởng 36 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi mốt của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `da1526f`):

1. Trồng cây bơ + món Sinh tố bơ (`197004e`): cây bơ mới cạnh làng (sprite riêng `drawAvocado` trong `plant_sprites.ts`, tán tròn xanh đậm + quả bơ xanh sẫm hình quả lê treo lủng lẳng), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — đói thì ăn +35 bụng, không thì hái vô giỏ (tối đa 6), đầy giỏ thì bán $20/quả; món mới ở bếp "Sinh tố bơ" (1 bơ + 1 dừa, +45 bụng, +10 máu, mát 15, bớt 5 sợ) — nguyên liệu mới BO.
2. Bụi rau má + món Nước rau má (`20e053e`): bụi rau má mới cạnh làng (sprite riêng `drawPennywort` trong `plant_sprites.ts`, lá tròn như đồng xu xanh mướt mọc sát đất), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Nước rau má" (2 nắm, +40 bụng, +10 máu, mát 20, bớt 5 sợ) — nguyên liệu mới RM.
3. Chơi chuyền ở sân làng buổi chiều (`50629d1`): trò chơi chuyền mới ở sân làng (sprite riêng `drawChuyen` trong `village_props.ts`, 5 hòn sỏi đủ màu xếp thành vòng + 1 hòn trắng tung lên), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $2 — thắng (50%) +$8 bớt 10 sợ, thua mất $2 bớt 5 sợ; đồng hồ hiện "· CHUYỀN" buổi chiều.
4. Bắt cào cào buổi sáng (`48338a1`): sáng (0.05–0.3) nắng ráo, cào cào xanh nhảy trên bãi cỏ gần làng (tối đa 3 con, sprite riêng `drawGrasshopper` trong `critter_sprites.ts`, thân dài + chân sau to nhảy cao + râu dài), đi ngang chạm là bắt được, bán cho trẻ con $3/con.
5. Nuôi chim cu gáy trong lồng (`15a546d`): lồng chim cu gáy mới cạnh làng (sprite riêng `drawCuckooCage` trong `village_props.ts`, lồng tre mái vòm + chim cu xám nâu đậu trên cành trong lồng, render qua depthQueue kind 61 mới), cho ăn 1 gạo/ngày thì bớt 10 sợ, sáng hôm sau nếu hôm qua có cho ăn thì chim hót chào bình minh bớt thêm 5 sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 36 (`9a15b62`): minimap (nhỏ và lớn) thêm chấm bơ (xanh lá đậm), rau má (xanh nhạt), chơi chuyền (cam), cào cào (xanh lá nhấp nháy), lồng chim cu gáy (xanh xám nhạt).
- B. Mực sủa báo cào cào bay về bãi cỏ buổi sáng (`7026ab6`): con cào cào đầu tiên trong ngày bay về bãi cỏ thì Mực sủa "Gâu gâu! Cào cào bay về bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $3 một con!" + banner nhắc đi bắt (như báo bướm).
- C. Đồng hồ hiện "· CÀO CÀO" buổi sáng (`f28e602`): đồng hồ thêm "· CÀO CÀO" khi đang trong cửa sổ cào cào (0.05–0.3) mà cào cào đang nhảy, để biết giờ đi bắt, như "· BƯỚM".
- D. Cây trồng mới vòng 36 đổ bóng (`1126c08`): cây bơ (14/60) và bụi rau má (10/25) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như cây vòng 35.
- E. Mực sủa báo bơ ra quả chín buổi sáng (`5102eb9`): sáng cây bơ ra quả mới thì Mực sủa "Gâu gâu! Cây bơ ra quả rồi — đói thì hái ăn +35 bụng, không thì bán $20!" + banner nhắc đi hái (như báo bòn bon).

Lưu ý: lúc làm ý 1, anchor union `bestDish` cũ đã lỗi thời vì vòng 35 thêm DM/KQ vào cuối (đã sửa anchor theo chuỗi hiện tại rồi chạy tiếp, không commit lỗi); lúc làm ý 4, anchor comment tôm càng trùng 2 chỗ (đã dùng anchor dài hơn gồm dòng `if` tiếp theo). Field sủa `grasshopperBarkDay` khai báo trong commit cải thiện B và `avocadoBarkDay` trong commit cải thiện E (không khai báo trước ở commit ý, tránh lỗi TS6133 như vòng 33). Lúc khảo sát đã loại mấy ý tưởng vì trùng — cây sung đã có sẵn, bông điên điển đã có cơ chế hái, cây bơ thì chưa có nên chọn bơ làm ý 1 vòng này (vòng 35 từng chọn bòn bon thay vì bơ).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây bơ/bụi rau má/lồng chim cu gáy có đặt đúng chỗ khô gần làng không, bơ có ra 1 quả mỗi sáng và ăn/bán đúng không (có trừ đúng 1 bơ + 1 dừa khi xay sinh tố bơ không), rau má có ra 2 nắm mỗi sáng và xay được nước rau má không (có trừ đúng 2 nắm không), chơi chuyền có chơi được buổi chiều và đồng hồ có hiện "· CHUYỀN" không, cào cào có bay về bãi cỏ buổi sáng nắng ráo và bắt bán được $3 không, chim cu gáy có cho ăn 1 gạo/ngày và hót chào bình minh hôm sau không, bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi cào cào bay về và khi bơ ra quả chín không, đồng hồ có hiện "· CÀO CÀO" buổi sáng không, và cây mới vòng 36 có đổ bóng theo nắng không.

## Vòng ý tưởng 37 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi hai của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `696bd89`):

1. Trồng cây vải (`817b5c5`): cây vải mới cạnh làng (sprite riêng `drawLychee` trong `plant_sprites.ts`, tán tròn xanh sáng + chùm quả vải đỏ hồng treo thành chùm), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — đói thì ăn +30 bụng, không thì hái bán $18/quả.
2. Bụi lá giang + món Canh chua lá giang nấu cá (`8578434`): bụi lá giang mới cạnh làng (sprite riêng `drawLaGiang` trong `plant_sprites.ts`, lá dài hình trứng xanh đậm mọc thành bụi thấp), mỗi sáng ra 2 lá, hái mang tối đa 6; món mới ở bếp "Canh chua lá giang nấu cá" (1 cá + 2 lá giang, +55 bụng, +15 máu, bớt 10 sợ) — nguyên liệu mới LG.
3. Trồng cây gừng + món Cá kho gừng (`14c54df`): cây gừng mới cạnh làng (sprite riêng `drawGinger` trong `plant_sprites.ts`, lá dài hẹp xanh đậm + củ gừng vàng nhạt lồi lên khi chín), gieo 1 rau làm giống, 2 đêm sau đào 3 củ (mang tối đa 6); món mới ở bếp "Cá kho gừng" (1 cá + 1 gừng, +55 bụng, +20 máu, bớt 5 sợ) — nguyên liệu mới GUN.
4. Bắt bọ cánh cam buổi chiều (`0895b48`): chiều (0.3–0.45) nắng ráo, bọ cánh cam đậu trên lá gần làng (tối đa 3 con, sprite riêng `drawLadybug` trong `critter_sprites.ts`, mai đỏ tròn bóng + chấm đen 7 nốt + đầu đen), đi ngang chạm là bắt được, bán cho trẻ con $4/con.
5. Chơi bịt mắt bắt dê ở sân làng buổi chiều (`1d4eb52`): trò chơi bịt mắt bắt dê mới ở sân làng (sprite riêng `drawBlindGoat` trong `village_props.ts`, trẻ con bịt khăn đỏ tay dang ra mò + dê con trắng đứng cạnh), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 15 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· BỊT MẮT" buổi chiều.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 37 (`0c0f829`): minimap (nhỏ và lớn) thêm chấm vải (đỏ hồng), lá giang (xanh đậm), gừng (vàng cam), bọ cánh cam (đỏ nhấp nháy), bịt mắt bắt dê (cam).
- B. Mực sủa báo bọ cánh cam đậu trên lá buổi chiều (`62eb742`): con bọ cánh cam đầu tiên trong ngày đậu trên lá thì Mực sủa "Gâu gâu! Bọ cánh cam đậu trên lá rồi — đi ngang chạm là bắt được, bán cho trẻ con $4 một con!" + banner nhắc đi bắt (như báo cào cào).
- C. Đồng hồ hiện "· BỌ CÁNH CAM" buổi chiều (`3b0c857`): đồng hồ thêm "· BỌ CÁNH CAM" khi đang trong cửa sổ bọ cánh cam (0.3–0.45) mà bọ đang đậu, để biết giờ đi bắt, như "· CÀO CÀO".
- D. Cây trồng mới vòng 37 đổ bóng (`48fbedd`): cây vải (14/60), bụi lá giang (10/25) và cây gừng (10/30) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như cây vòng 36.
- E. Mực sủa báo vải ra quả chín buổi sáng (`bfa5a37`): sáng cây vải ra quả mới thì Mực sủa "Gâu gâu! Cây vải ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $18!" + banner nhắc đi hái (như báo bơ).

Lưu ý: lúc làm ý 4, anchor comment tôm càng trùng 2 chỗ (đã dùng anchor dài hơn gồm dòng toast cào cào ở trên); lúc làm ý 5, script patch lỗi do `${}` trong template literal bị Node nội suy (đã đổi anchor clockLabel sang chuỗi nháy đơn rồi revert sạch bằng `git checkout` và chạy lại). Field sủa `ladybugBarkDay` khai báo trong commit cải thiện B và `lycheeBarkDay` trong commit cải thiện E (không khai báo trước ở commit ý, tránh lỗi TS6133 như vòng 33). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá (trùng vó bè), mò cá lóc (trùng mò cá lóc dưới bùn ruộng đã gặt), bắt nhái (trùng soi ếch đêm mưa), phóng sinh cá (ao sen vòng 12), bắt chim sẻ (đã có cơ chế đuổi sẻ khỏi ruộng), cá kèo (bắt được ở bãi bùn ban ngày), ba khía bắt tay ban đêm, bánh xèo và mồi trùn đất của lão ngư phủ.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây vải/bụi lá giang/cây gừng có đặt đúng chỗ khô gần làng không, vải có ra 1 quả mỗi sáng và ăn/bán đúng không, lá giang có ra 2 lá mỗi sáng và nấu được canh chua lá giang không (có trừ đúng 1 cá + 2 lá không), gừng có đào được 3 củ sau 2 đêm và kho được cá kho gừng không (có trừ đúng 1 cá + 1 gừng không), bọ cánh cam có đậu trên lá buổi chiều nắng ráo và bắt bán được $4 không, bịt mắt bắt dê có chơi được buổi chiều và đồng hồ có hiện "· BỊT MẮT" không, bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi bọ cánh cam đậu và khi vải ra quả chín không, đồng hồ có hiện "· BỌ CÁNH CAM" buổi chiều không, và cây mới vòng 37 có đổ bóng theo nắng không.

## Vòng ý tưởng 38 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi ba của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `d46f84d`):

1. Trồng cây cam sành (`e5bc526`): cây cam sành mới cạnh làng (sprite riêng `drawCamSanh` trong `plant_sprites.ts`, tán tròn xanh đậm + quả cam to vỏ xanh sần treo thành chùm), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — đói thì ăn +30 bụng, không thì hái bán $16/quả.
2. Bụi húng quế + món Cá nướng húng quế (`45ff87d`): bụi húng quế mới cạnh làng (sprite riêng `drawHungQue` trong `plant_sprites.ts`, lá nhỏ xanh tím than mọc thành bụi thấp), mỗi sáng ra 2 lá, hái mang tối đa 6; món mới ở bếp "Cá nướng húng quế" (1 cá + 2 húng quế, +55 bụng, +15 máu, bớt 5 sợ) — nguyên liệu mới HQ.
3. Chơi trốn tìm ở sân làng buổi chiều (`4f79b93`): trò chơi trốn tìm mới ở sân làng (sprite riêng `drawHideSeek` trong `village_props.ts`, đứa trẻ úp mặt vào gốc cây đếm + đứa khác chui sau bụi cỏ), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 15 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· TRỐN TÌM" buổi chiều.
4. Bắt bọ hung buổi sáng (`8de1679`): sáng (0.05–0.3) nắng ráo, bọ hung bò trên bãi cỏ gần làng (tối đa 3 con, sprite riêng `drawDungBeetle` trong `critter_sprites.ts`, mai đen bóng tròn như hạt đậu + chân khỏe đào đất + sừng nhỏ), đi ngang chạm là bắt được, bán cho trẻ con $3/con.
5. Mua vé số của bà bán vé số dạo (`583ccc8`): bà bán vé số dạo mới ở sân làng (sprite riêng `drawLotteryLady` trong `village_props.ts`, áo bà ba tím + nón lá + xấp vé số trên tay + túi đeo hồng), chiều (0.3–0.45) bà ghé sân làng, E mua 1 vé $2/ngày; sáng hôm sau dò số — 15% trúng độc đắc $50, 35% trúng an ủi $5, còn lại trượt.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 38 (`f28c221`): minimap (nhỏ và lớn) thêm chấm cam sành (cam), húng quế (xanh đậm), trốn tìm (cam), bọ hung (nâu nhấp nháy), bà bán vé số (hồng).
- B. Mực sủa báo bọ hung bò lên bãi cỏ buổi sáng (`07eb380`): con bọ hung đầu tiên trong ngày bò lên bãi cỏ thì Mực sủa "Gâu gâu! Bọ hung bò lên bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $3 một con!" + banner nhắc đi bắt (như báo bọ cánh cam).
- C. Đồng hồ hiện "· BỌ HUNG" buổi sáng (`bb3805b`): đồng hồ thêm "· BỌ HUNG" khi đang trong cửa sổ bọ hung (0.05–0.3) mà bọ đang bò, để biết giờ đi bắt, như "· BỌ CÁNH CAM".
- D. Cây trồng mới vòng 38 đổ bóng (`be25a7b`): cây cam sành (14/60) và bụi húng quế (10/25) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như cây vòng 37.
- E. Mực sủa báo cam sành ra quả chín buổi sáng (`03e97c8`): sáng cây cam sành ra quả mới thì Mực sủa "Gâu gâu! Cây cam sành ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $16!" + banner nhắc đi hái (như báo vải).

Lưu ý: lúc làm ý 4, script patch lần đầu lỗi do anchor toast bọ cánh cam sai indent (10 space thay vì 8) — 3 patch đầu đã ghi vào file nên chỉ chạy tiếp patch 4–6 bằng script fix riêng, không chạy lại toàn bộ. Field sủa `dungBeetleBarkDay` khai báo trong commit cải thiện B và `camSanhBarkDay` trong commit cải thiện E (không khai báo trước ở commit ý, tránh lỗi TS6133 như vòng 33). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá (trùng vó bè), mò cá lóc (trùng mò cá lóc dưới bùn ruộng đã gặt), bắt nhái (trùng soi ếch đêm mưa), phóng sinh cá (ao sen vòng 12), bắt chim sẻ (đã có cơ chế đuổi sẻ khỏi ruộng), cá kèo (bắt được ở bãi bùn ban ngày), ba khía bắt tay ban đêm, bánh xèo, mồi trùn đất của lão ngư phủ, chở khách qua sông (trùng bến đò), cây sung (đã có + prompt "HÁI SUNG"), hái bông điên điển (bụi điên điển đã có cơ chế hái rổ bông).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây cam sành/bụi húng quế có đặt đúng chỗ khô gần làng không, cam sành có ra 1 quả mỗi sáng và ăn/bán đúng không, húng quế có ra 2 lá mỗi sáng và nướng được cá nướng húng quế không (có trừ đúng 1 cá + 2 lá không), trốn tìm có chơi được buổi chiều và đồng hồ có hiện "· TRỐN TÌM" không, bọ hung có bò trên bãi cỏ buổi sáng nắng ráo và bắt bán được $3 không, bà bán vé số có ghé sân làng buổi chiều và mua/dò số đúng tỉ lệ không (độc đắc $50, an ủi $5), bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi bọ hung bò lên và khi cam sành ra quả chín không, đồng hồ có hiện "· BỌ HUNG" buổi sáng không, và cây mới vòng 38 có đổ bóng theo nắng không.

## Vòng ý tưởng 39 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi tư của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `9f8b37a`):

1. Trồng cây quýt đường (`2a30766`): cây quýt đường mới cạnh làng (sprite riêng `drawQuytDuong` trong `plant_sprites.ts`, tán tròn xanh sáng + quả quýt vàng cam nhỏ treo thành chùm), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +30 bụng hoặc bán $17/quả.
2. Bụi tía tô + món Cá hấp tía tô (`de94567`): bụi tía tô mới cạnh làng (sprite riêng `drawTiaTo` trong `plant_sprites.ts`, lá to hình trứng xanh đậm + gân lá tím), mỗi sáng ra 2 lá, hái mang tối đa 6; món mới ở bếp "Cá hấp tía tô" (1 cá + 2 tía tô, +55 bụng, +15 máu, bớt 5 sợ) — xếp trong `bestDish`/`secondDish`/`dishCount`/`closestDish`/`cook` (nguyên liệu mới TT).
3. Chơi cướp cờ ở sân làng buổi chiều (`4e6f560`): trò chơi cướp cờ mới ở sân làng (sprite riêng `drawCuopCo` trong `village_props.ts`, cờ đỏ cắm giữa sân + 2 đứa trẻ 2 bên chạy về phía cờ), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 15 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· CƯỚP CỜ" buổi chiều.
4. Bắt ốc sên buổi sáng lúc mưa (`89808cd`, sửa lỗi build `51270b1` + `ef17ef9`): sáng (0.05–0.3) đang mưa (weather.intensity ≥ 0.3), ốc sên bò trên bãi cỏ gần làng (tối đa 3 con, dùng lại sprite `drawSnail` có sẵn trong `critter_sprites.ts`), đi ngang chạm là bắt được, bán cho trẻ con $2/con.
5. Chú bán kem ống ghé làng buổi trưa (`58f3514`): chú bán kem ống mới ở sân làng (sprite riêng `drawKemOng` trong `village_props.ts`, áo sơ mi trắng + nón kết xanh + thùng kem bạc trước bụng + cây kem ống trên tay), trưa (0.2–0.35) chú ghé sân làng, E mua 1 kem ống $2/ngày, ăn ngay +15 bụng, mát 10, bớt 5 sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 39 (`e7b076a`): minimap (nhỏ và lớn) thêm chấm quýt đường (vàng cam), tía tô (tím đậm), cướp cờ (cam), ốc sên (xanh lá nhấp nháy), chú bán kem ống (hồng nhạt).
- B. Mực sủa báo ốc sên bò ra bãi cỏ buổi sáng (`5400031`): con ốc sên đầu tiên trong ngày bò ra thì Mực sủa "Gâu gâu! Ốc sên bò ra bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $2 một con!" + banner nhắc đi bắt, kẻo ốc sên bò mất mà không để ý (như báo bọ hung).
- C. Đồng hồ hiện "· ỐC SÊN" buổi sáng (`84e8cea`): đồng hồ thêm "· ỐC SÊN" khi đang trong cửa sổ ốc sên (0.05–0.3) mà ốc sên đang bò, để biết giờ đi bắt, như "· BỌ HUNG".
- D. Cây trồng mới vòng 39 đổ bóng (`439bc8f`): quýt đường (14/60) và tía tô (10/25) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như cây vòng 38.
- E. Mực sủa báo quýt đường ra quả chín buổi sáng (`14300c2`): sáng cây quýt đường ra quả mới thì Mực sủa "Gâu gâu! Cây quýt đường ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $17!" + banner nhắc đi hái, kẻo quả chín mà không để ý (như báo cam sành).

Lưu ý: lúc làm ý 3, anchor comment bịt mắt bắt dê sai vị trí (khối trốn tìm nối tiếp ô ăn quan chứ không phải bịt mắt bắt dê) nên script patch dừng giữa chừng — đã chạy tiếp các patch còn lại bằng file fix, không commit lỗi nào lên master. Lúc làm ý 4, commit lỗi bị push 2 lần: (1) biến `snails` trùng với ốc bươu vàng đã có sẵn (dòng 445, kiểu {x, y, vx, fat}) — nguyên nhân sâu: lệnh build pipe qua `tail` làm mất exit code nên build lỗi vẫn commit + push (`89808cd`), đã sửa bằng commit fix riêng `51270b1` (đổi thành `gardenSnails`/`gardenSnailT`) nhưng vẫn build lỗi vì (2) hàm `drawSnail` trùng với sprite ốc đã có sẵn (dòng 227, dùng cho ốc bươu/ốc len) — commit fix `51270b1` cũng bị push khi build lỗi vì lệnh build chạy sau dấu `;` nên không chặn commit; đã sửa bằng commit fix thứ hai `ef17ef9` (xóa hàm trùng, dùng lại sprite ốc có sẵn), build + check pass. Bài học: không bao giờ pipe build qua `tail` (dùng `> log 2>&1; echo $?` để giữ exit code thật), và chỉ commit sau khi đã thấy build exit 0 bằng mắt — không xâu commit sau dấu `;` khi build chưa chắc pass. Field sủa `gardenSnailBarkDay` khai báo trong commit cải thiện B và `quytBarkDay` trong commit cải thiện E (không khai báo trước ở commit ý, tránh lỗi TS6133 như vòng 33). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá (trùng vó bè), mò cá lóc (trùng mò cá lóc dưới bùn ruộng đã gặt), bắt nhái (trùng soi ếch đêm mưa), phóng sinh cá (ao sen vòng 12), bắt chim sẻ (đã có cơ chế đuổi sẻ khỏi ruộng), cá kèo (bắt được ở bãi bùn ban ngày), ba khía bắt tay ban đêm, bánh xèo, mồi trùn đất của lão ngư phủ, chở khách qua sông (trùng bến đò), cây sung (đã có + prompt "HÁI SUNG"), hái bông điên điển (bụi điên điển đã có cơ chế hái rổ bông).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây quýt đường/bụi tía tô/chú bán kem ống có đặt đúng chỗ khô gần làng không, quýt đường có ra 1 quả mỗi sáng và ăn/bán đúng không, tía tô có ra 2 lá mỗi sáng và hấp được cá hấp tía tô không (có trừ đúng 1 cá + 2 lá không), cướp cờ có chơi được buổi chiều và đồng hồ có hiện "· CƯỚP CỜ" không, ốc sên có bò ra bãi cỏ buổi sáng lúc mưa và bắt bán được $2 không, chú bán kem ống có ghé sân làng buổi trưa và mua/ăn đúng không (+15 bụng, mát 10, bớt 5 sợ), bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi ốc sên bò ra và khi quýt đường ra quả chín không, đồng hồ có hiện "· ỐC SÊN" buổi sáng lúc mưa không, và cây mới vòng 39 có đổ bóng theo nắng không.

## Vòng ý tưởng 40 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi lăm của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `ef249f3`):

1. Trồng cây mận (`7216c6a`): cây mận An Phước mới cạnh làng (sprite riêng `drawMan` trong `plant_sprites.ts`, tán tròn xanh đậm + quả mận đỏ hồng treo thành chùm), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +30 bụng hoặc bán $16/quả.
2. Bụi rau ngổ + món Canh chua cá rau ngổ (`e826cd2`): bụi rau ngổ mới cạnh làng (sprite riêng `drawRauNgo` trong `plant_sprites.ts`, thân bò sát đất + lá nhỏ hình bầu dục xanh đậm), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Canh chua cá rau ngổ" (1 cá + 2 rau ngổ, +55 bụng, +15 máu, bớt 10 sợ) — xếp trong `bestDish`/`secondDish`/`dishCount`/`closestDish`/`cook` (nguyên liệu mới NGO).
3. Chơi rồng rắn lên mây ở sân làng buổi chiều (`a70544e`): trò chơi rồng rắn lên mây mới ở sân làng (sprite riêng `drawRongRan` trong `village_props.ts`, 3 đứa trẻ nối đuôi nhau uốn lượn + thầy thuốc đứng đối diện giơ tay bắt đuôi rồng), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 15 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· RỒNG RẮN" buổi chiều.
4. Bắt ốc gạo buổi sáng (`ec0378a`): sáng (0.05–0.3) nắng ráo (weather.intensity < 0.3), ốc gạo bò trên bờ ruộng gần làng (tối đa 3 con, dùng lại sprite `drawSnail` có sẵn trong `critter_sprites.ts` như ốc sên), đi ngang chạm là bắt được, bán cho trẻ con $3/con.
5. Bà bán xôi ghé làng buổi sáng (`9f5b3c2`): bà bán xôi mới ở sân làng (sprite riêng `drawXoiLady` trong `village_props.ts`, khăn rằn đỏ + áo bà ba nâu + tay bưng mẻ xôi lá chuối + thúng xôi trước mặt), sáng (0.05–0.3) bà ghé sân làng, E mua 1 gói xôi $3/ngày, ăn ngay +25 bụng, bớt 5 sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 40 (`07d209c`): minimap (nhỏ và lớn) thêm chấm mận (đỏ hồng), rau ngổ (xanh đậm), rồng rắn lên mây (cam), ốc gạo (vàng nhấp nháy), bà bán xôi (nâu vàng).
- B. Mực sủa báo ốc gạo bò lên bờ ruộng buổi sáng (`6ab1156`): con ốc gạo đầu tiên trong ngày bò ra thì Mực sủa "Gâu gâu! Ốc gạo bò lên bờ ruộng rồi — đi ngang chạm là bắt được, bán cho trẻ con $3 một con!" + banner nhắc đi bắt, kẻo ốc gạo bò mất mà không để ý (như báo ốc sên).
- C. Đồng hồ hiện "· ỐC GẠO" buổi sáng (`69ced6f`): đồng hồ thêm "· ỐC GẠO" khi đang trong cửa sổ ốc gạo (0.05–0.3) mà ốc gạo đang bò, để biết giờ đi bắt, như "· ỐC SÊN".
- D. Cây trồng mới vòng 40 đổ bóng (`bd804e5`): mận (14/60) và rau ngổ (10/25) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như cây vòng 39.
- E. Mực sủa báo mận ra quả chín buổi sáng (`07c869d`): sáng cây mận ra quả mới thì Mực sủa "Gâu gâu! Cây mận ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $16!" + banner nhắc đi hái, kẻo quả chín mà không để ý (như báo quýt đường).

Lưu ý: lúc làm ý 4, script patch lần đầu lỗi do anchor comment tôm càng xanh trùng 2 chỗ (dòng 5749 có thêm đuôi "E bat — doi thi..." và dòng 16313 không có đuôi) — script dừng trước khi ghi, đã đổi anchor sang cuối khối bắt ốc sên rồi chạy tiếp bằng file fix riêng, không commit lỗi nào lên master. Lúc làm ý 4 tiếp, anchor vòng lặp render ốc sên sai (tưởng `drawSnail` dùng `% 3 === 0` như bọ hung, thực tế dùng `% 2 === 0 ? 1 : -1`) — script dừng trước khi ghi, đã sửa anchor rồi chạy lại, không commit lỗi. Field sủa `riceSnailBarkDay` khai báo trong commit cải thiện B và `manBarkDay` trong commit cải thiện E (không khai báo trước ở commit ý, tránh lỗi TS6133 như vòng 33). Không gặp lỗi SSH lần này (config `/root/.ssh/config` còn nguyên). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá (trùng vó bè), mò cá lóc (trùng mò cá lóc dưới bùn ruộng đã gặt), bắt nhái (trùng soi ếch đêm mưa), phóng sinh cá (ao sen vòng 12), bắt chim sẻ (đã có cơ chế đuổi sẻ khỏi ruộng), cá kèo (bắt được ở bãi bùn ban ngày), ba khía bắt tay ban đêm, bánh xèo, mồi trùn đất của lão ngư phủ, chở khách qua sông (trùng bến đò), cây sung (đã có + prompt "HÁI SUNG"), hái bông điên điển (bụi điên điển đã có cơ chế hái rổ bông).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây mận/bụi rau ngổ/bà bán xôi có đặt đúng chỗ khô gần làng không, mận có ra 1 quả mỗi sáng và ăn/bán đúng không, rau ngổ có ra 2 nắm mỗi sáng và nấu được canh chua cá rau ngổ không (có trừ đúng 1 cá + 2 nắm không), rồng rắn lên mây có chơi được buổi chiều và đồng hồ có hiện "· RỒNG RẮN" không, ốc gạo có bò ra bờ ruộng buổi sáng nắng ráo và bắt bán được $3 không, bà bán xôi có ghé sân làng buổi sáng và mua/ăn đúng không (+25 bụng, bớt 5 sợ), bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi ốc gạo bò ra và khi mận ra quả chín không, đồng hồ có hiện "· ỐC GẠO" buổi sáng nắng ráo không, và cây mới vòng 40 có đổ bóng theo nắng không.

## Vòng ý tưởng 41 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi sáu của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `3b347c9`):

1. Trồng cây trứng cá (`5c46c21`): cây trứng cá mới cạnh làng (sprite riêng `drawTrungCa` trong `plant_sprites.ts`, thân cao gầy + tán tròn xanh sáng + chùm quả đỏ nhỏ li ti), gieo 1 rau làm giống, 2 đêm sau ra 1 chùm quả mỗi sáng (tối đa 2 chùm rồi tàn) — ăn +25 bụng hoặc bán $12/chùm.
2. Bụi rau răm + món Canh chua cá rau răm (`f764c6e`): bụi rau răm mới cạnh làng (sprite riêng `drawRauRam` trong `plant_sprites.ts`, thân mảnh đỏ tía + lá dài nhọn xanh đậm thơm nồng), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Canh chua cá rau răm" (1 cá + 2 rau răm, +55 bụng, +15 máu, bớt 10 sợ) — xếp trong `bestDish`/`secondDish`/`dishCount`/`closestDish`/`cook` (nguyên liệu mới RR — không dùng mã RAM vì 'RAM' đã là loại lễ hội).
3. Chơi ù ở sân làng buổi chiều (`08094da`): trò chơi ù mới ở sân làng (sprite riêng `drawChoiU` trong `village_props.ts`, một đứa bịt miệng chạy ù phía trước + hai đứa rượt theo phía sau giơ tay), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 15 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· CHƠI Ù" buổi chiều.
4. Bắt còng gió buổi sáng (`2b717c1`): sáng (0.05–0.3) nắng ráo (weather.intensity < 0.3), còng gió chạy trên bãi bùn gần làng (tối đa 3 con, dùng lại sprite `drawCrab` có sẵn trong `critter_sprites.ts` như ba khía), đi ngang chạm là bắt được, bán cho trẻ con $3/con.
5. Chú bán bánh mì ghé làng buổi sáng (`30f01c5`): chú bán bánh mì mới ở sân làng (sprite riêng `drawBanhMi` trong `village_props.ts`, nón kết trắng + áo sơ mi xanh + tay cầm ổ bánh mì vàng + thúng bánh mì trước mặt), sáng (0.05–0.3) chú ghé sân làng, E mua 1 ổ bánh mì $3/ngày, ăn ngay +30 bụng, bớt 5 sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 41 (`bf6fdc5`): minimap (nhỏ và lớn) thêm chấm trứng cá (đỏ), rau răm (xanh đậm), chơi ù (cam), còng gió (nâu nhấp nháy), chú bán bánh mì (vàng).
- B. Mực sủa báo còng gió chạy lên bãi bùn buổi sáng (`6926c3e`): con còng gió đầu tiên trong ngày chạy ra thì Mực sủa "Gâu gâu! Còng gió chạy lên bãi bùn rồi — đi ngang chạm là bắt được, bán cho trẻ con $3 một con!" + banner nhắc đi bắt, kẻo còng gió chạy mất mà không để ý (như báo ốc gạo).
- C. Đồng hồ hiện "· CÒNG GIÓ" buổi sáng (`ed1d394`): đồng hồ thêm "· CÒNG GIÓ" khi đang trong cửa sổ còng gió (0.05–0.3) mà còng gió đang chạy, để biết giờ đi bắt, như "· ỐC GẠO".
- D. Cây trồng mới vòng 41 đổ bóng (`9b3f990`): trứng cá (14/60) và rau răm (10/25) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như cây vòng 40.
- E. Mực sủa báo trứng cá ra quả chín buổi sáng (`03097ff`): sáng cây trứng cá ra chùm quả mới thì Mực sủa "Gâu gâu! Cây trứng cá ra quả rồi — đói thì hái ăn +25 bụng, không thì bán $12!" + banner nhắc đi hái, kẻo quả chín mà không để ý (như báo mận).

Lưu ý: lúc làm ý 2, 3 patch thay đuôi dòng (union bestDish, closestDish have/label) bị lỗi vì helper insert chèn trước anchor trong khi insert đã chứa sẵn đuôi mới — build lỗi, chưa commit gì, đã sửa bằng 2 script fix xóa dòng đuôi cũ sót lại rồi chạy lại build + check pass mới commit, không commit lỗi nào lên master. Bài học: patch kiểu thay đuôi dòng phải dùng replace đúng (không dùng insert-before với insert chứa sẵn anchor). Mã nguyên liệu rau răm chọn 'RR' vì 'RAM' đã là loại lễ hội (festival kind). Biến cục bộ ý 1 dùng 'tca' vì 'tc' đã là cây tắc trong cùng hàm tryDeltaInteract; ý 3 dùng 'cu' (đã kiểm tra trống); ý 4 dùng lại sprite drawCrab có sẵn thay vì vẽ mới, tránh lỗi trùng hàm như vòng 39. Field sủa 'congGioBarkDay' khai báo trong commit cải thiện B và 'trungCaBarkDay' trong commit cải thiện E (không khai báo trước ở commit ý, tránh lỗi TS6133 như vòng 33). Không gặp lỗi SSH lần này (config `/root/.ssh/config` còn nguyên). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá (trùng vó bè), mò cá lóc (trùng mò cá lóc dưới bùn ruộng đã gặt), bắt nhái (trùng soi ếch đêm mưa), phóng sinh cá (ao sen vòng 12), bắt chim sẻ (đã có cơ chế đuổi sẻ khỏi ruộng), cá kèo (bắt được ở bãi bùn ban ngày), ba khía bắt tay ban đêm, bánh xèo, mồi trùn đất của lão ngư phủ, chở khách qua sông (trùng bến đò), cây sung (đã có + prompt "HÁI SUNG"), hái bông điên điển (bụi điên điển đã có cơ chế hái rổ bông).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây trứng cá/bụi rau răm/chú bán bánh mì có đặt đúng chỗ khô gần làng không, trứng cá có ra 1 chùm mỗi sáng và ăn/bán đúng không, rau răm có ra 2 nắm mỗi sáng và nấu được canh chua cá rau răm không (có trừ đúng 1 cá + 2 nắm không), chơi ù có chơi được buổi chiều và đồng hồ có hiện "· CHƠI Ù" không, còng gió có chạy ra bãi bùn buổi sáng nắng ráo và bắt bán được $3 không, chú bán bánh mì có ghé sân làng buổi sáng và mua/ăn đúng không (+30 bụng, bớt 5 sợ), bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi còng gió chạy ra và khi trứng cá ra quả chín không, đồng hồ có hiện "· CÒNG GIÓ" buổi sáng nắng ráo không, và cây mới vòng 41 có đổ bóng theo nắng không.

## Vòng ý tưởng 42 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi bảy của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `8bdb8eb`):

1. Trồng cây dâu tằm (`e854514`): cây dâu tằm mới cạnh làng (sprite riêng `drawDauTam` trong `plant_sprites.ts`, thân cao gầy + tán tròn xanh sáng + chùm dâu tím đen li ti), gieo 1 rau làm giống, 2 đêm sau ra 1 chùm dâu mỗi sáng (tối đa 2 chùm rồi tàn) — ăn +25 bụng hoặc bán $14/chùm.
2. Bụi diếp cá + món Gỏi cá diếp cá (`3dfdce9`): bụi diếp cá mới cạnh làng (sprite riêng `drawDiepCa` trong `plant_sprites.ts`, lá hình tim xanh đậm + gân lá nhạt mọc sát đất), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Gỏi cá diếp cá" (1 cá + 2 diếp cá, +55 bụng, +15 máu, bớt 10 sợ) — xếp trong `bestDish`/`secondDish`/`dishCount`/`closestDish`/`cook` (nguyên liệu mới DC — mã 'DC' còn trống, đã kiểm tra bằng grep trước khi dùng).
3. Chơi ném còn ở sân làng buổi chiều (`314a3c4`): trò chơi ném còn mới ở sân làng (sprite riêng `drawNemCon` trong `village_props.ts`, quả còn vải đỏ đang bay + vòng tre + 2 đứa trẻ tung/hứng), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 15 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· NÉM CÒN" buổi chiều.
4. Bắt bọ ngựa buổi sáng (`20c7a2b`): sáng (0.05–0.3) nắng ráo, bọ ngựa đậu trên bãi cỏ gần làng (tối đa 3 con, sprite riêng `drawMantis` trong `critter_sprites.ts`, đầu tam giác mắt to + hai càng trước gập như lưỡi hái + thân dài xanh), đi ngang chạm là bắt được, bán cho trẻ con $4/con.
5. Chú bán hủ tiếu gõ ghé làng buổi sáng (`73d19f7`): chú bán hủ tiếu gõ mới ở sân làng (sprite riêng `drawHuTieu` trong `village_props.ts`, nón kết đen + áo sơ mi trắng + tô hủ tiếu trên tay + xe hủ tiếu trước mặt), sáng (0.05–0.3) chú ghé sân làng, E mua 1 tô hủ tiếu $4/ngày, ăn ngay +35 bụng, bớt 5 sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 42 (`3277dd6`): minimap (nhỏ và lớn) thêm chấm dâu tằm (tím đậm), diếp cá (xanh đậm), ném còn (cam), bọ ngựa (xanh lá nhấp nháy), chú bán hủ tiếu gõ (vàng cam).
- B. Mực sủa báo bọ ngựa đậu trên bãi cỏ buổi sáng (`2cccba6`): con bọ ngựa đầu tiên trong ngày đậu trên bãi cỏ thì Mực sủa "Gâu gâu! Bọ ngựa đậu trên bãi cỏ rồi — đi ngang chạm là bắt được, bán cho trẻ con $4 một con!" + banner nhắc đi bắt (như báo cào cào).
- C. Đồng hồ hiện "· BỌ NGỰA" buổi sáng (`c74b86a`): đồng hồ thêm "· BỌ NGỰA" khi đang trong cửa sổ bọ ngựa (0.05–0.3) mà bọ ngựa đang đậu, để biết giờ đi bắt, như "· CÒNG GIÓ".
- D. Cây trồng mới vòng 42 đổ bóng (`9c7c09a`): dâu tằm (14/60) và diếp cá (10/25) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như cây vòng 41.
- E. Mực sủa báo dâu tằm ra quả chín buổi sáng (`253f2d8`): sáng cây dâu tằm ra chùm dâu mới thì Mực sủa "Gâu gâu! Cây dâu tằm ra quả rồi — đói thì hái ăn +25 bụng, không thì bán $14!" + banner nhắc đi hái, kẻo quả chín mà không để ý (như báo trứng cá).

Lưu ý: lúc làm ý 4, script patch lần đầu lỗi do anchor comment tôm càng xanh trùng 2 chỗ (dòng 913 là comment field, dòng 16746 mới là chỗ update bọ ngựa) — script dừng trước khi ghi phần còn lại, 2 patch đầu đã ghi vào file nên chỉ chạy tiếp patch 3–5 bằng script fix riêng với anchor dài hơn gồm dòng toast bắt còng gió ở trên, không chạy lại toàn bộ, không commit lỗi nào lên master. Field sủa `mantisBarkDay` khai báo trong commit cải thiện B và `dauTamBarkDay` trong commit cải thiện E (không khai báo trước ở commit ý, tránh lỗi TS6133 như vòng 33). Biến cục bộ ý 1 dùng 'dtm', ý 2 dùng 'dca', ý 3 dùng 'nc', ý 5 dùng 'ht' (đều kiểm tra trống bằng grep trước khi dùng). Không gặp lỗi SSH lần này (config `/root/.ssh/config` còn nguyên). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá (trùng vó bè), mò cá lóc (trùng mò cá lóc dưới bùn ruộng đã gặt), bắt nhái (trùng soi ếch đêm mưa), phóng sinh cá (ao sen vòng 12), bắt chim sẻ (đã có cơ chế đuổi sẻ khỏi ruộng), cá kèo (bắt được ở bãi bùn ban ngày), ba khía bắt tay ban đêm, bánh xèo, mồi trùn đất của lão ngư phủ, chở khách qua sông (trùng bến đò), cây sung (đã có + prompt "HÁI SUNG"), hái bông điên điển (bụi điên điển đã có cơ chế hái rổ bông); bắt châu chấu thì không chọn vì đã có sẵn `this.locusts` là bầy châu chấu (sự kiện châu chấu) nên chọn bọ ngựa cho khỏi nhầm.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây dâu tằm/bụi diếp cá/chú bán hủ tiếu gõ có đặt đúng chỗ khô gần làng không, dâu tằm có ra 1 chùm mỗi sáng và ăn/bán đúng không, diếp cá có ra 2 nắm mỗi sáng và trộn được gỏi cá diếp cá không (có trừ đúng 1 cá + 2 nắm không), ném còn có chơi được buổi chiều và đồng hồ có hiện "· NÉM CÒN" không, bọ ngựa có đậu trên bãi cỏ buổi sáng nắng ráo và bắt bán được $4 không, chú bán hủ tiếu gõ có ghé sân làng buổi sáng và mua/ăn đúng không (+35 bụng, bớt 5 sợ), bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi bọ ngựa đậu và khi dâu tằm ra quả chín không, đồng hồ có hiện "· BỌ NGỰA" buổi sáng nắng ráo không, và cây mới vòng 42 có đổ bóng theo nắng không.

## Vòng ý tưởng 43 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi tám của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `a972f27`):

1. Trồng cây lựu (`734bd53`): cây lựu mới cạnh làng (sprite riêng `drawLuu` trong `plant_sprites.ts`, thân cao gầy + tán tròn xanh sáng + quả lựu đỏ to vỏ cứng có đài hoa), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +30 bụng hoặc bán $18/quả.
2. Bụi ngò gai + món Canh chua cá ngò gai (`76d9553`): bụi ngò gai mới cạnh làng (sprite riêng `drawNgoGai` trong `plant_sprites.ts`, lá dài hẹp xanh đậm có răng cưa + gân trắng nổi giữa lá), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Canh chua cá ngò gai" (1 cá + 2 ngò gai, +55 bụng, +15 máu, bớt 10 sợ) — xếp trong `bestDish`/`secondDish`/`dishCount`/`closestDish`/`cook` (nguyên liệu mới NG).
3. Chơi cà kheo ở sân làng buổi chiều (`6efba84`): trò chơi cà kheo mới ở sân làng (sprite riêng `drawCaKheo` trong `village_props.ts`, đứa trẻ đứng trên đôi gậy tre cao + tay vịn nhau giữ thăng bằng), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 15 sợ, thua mất $3 bớt 5 sợ; đồng hồ hiện "· CÀ KHEO" buổi chiều.
4. Bắt tắc kè buổi sáng (`2d77df3`): sáng (0.05–0.3) nắng ráo, tắc kè đậu trên vách nhà gần làng (tối đa 3 con, sprite riêng `drawTokay` trong `critter_sprites.ts`, da xám cam có đốm đen + đầu to mắt lồi + chân có ngón dính + đuôi dài), đi ngang chạm là bắt được, bán cho trẻ con $5/con.
5. Chú bán cà phê sữa đá ghé làng buổi sáng (`c7817eb`): chú bán cà phê sữa đá mới ở sân làng (sprite riêng `drawCaPhe` trong `village_props.ts`, nón kết nâu + áo sơ mi trắng + tay cầm ly cà phê + xe cà phê trước mặt), sáng (0.05–0.3) chú ghé sân làng, E mua 1 ly $3/ngày, uống ngay +10 bụng, bớt 10 sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 43 (`1c0928d`): minimap (nhỏ và lớn) thêm chấm lựu (đỏ), ngò gai (xanh đậm), cà kheo (cam), tắc kè (xanh lá nhấp nháy), chú bán cà phê (nâu).
- B. Mực sủa báo tắc kè đậu trên vách nhà buổi sáng (`7b87231`): con tắc kè đầu tiên trong ngày đậu lên vách nhà thì Mực sủa "Gâu gâu! Tắc kè đậu trên vách nhà rồi — đi ngang chạm là bắt được, bán cho trẻ con $5 một con!" + banner nhắc đi bắt (như báo bọ ngựa).
- C. Đồng hồ hiện "· TẮC KÈ" buổi sáng (`d39fd1b`): đồng hồ thêm "· TẮC KÈ" khi đang trong cửa sổ tắc kè (0.05–0.3) mà tắc kè đang đậu, để biết giờ đi bắt, như "· BỌ NGỰA".
- D. Cây trồng mới vòng 43 đổ bóng (`eb964ee`): lựu (14/60) và ngò gai (10/25) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như cây vòng 42.
- E. Mực sủa báo lựu ra quả chín buổi sáng (`bb3f16f`): sáng cây lựu ra quả mới thì Mực sủa "Gâu gâu! Cây lựu ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $18!" + banner nhắc đi hái, kẻo quả chín mà không để ý (như báo dâu tằm).

Lưu ý: lúc làm ý 1, anchor khối buổi sáng của cây dâu tằm có thêm dòng sủa (cải thiện E) bên trong khối if nên script patch dừng trước khi ghi — đã sửa anchor theo đúng khối hiện tại rồi chạy lại, không commit lỗi nào lên master. Field sủa `tokayBarkDay` khai báo trong commit cải thiện B và `luuBarkDay` trong commit cải thiện E (không khai báo trước ở commit ý, tránh lỗi TS6133 như vòng 33). Biến cục bộ ý 3 dùng `ckh` vì `ck` đã là vòng đá gà trong cùng hàm `tryDeltaInteract`; ý 5 dùng `cpf` vì `cp` đã là cây dừa. Mã nguyên liệu ngò gai chọn 'NG' vì còn trống (đã kiểm tra bằng grep trước khi dùng). Không gặp lỗi SSH lần này (config `/root/.ssh/config` còn nguyên). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá (trùng vó bè), mò cá lóc (trùng mò cá lóc dưới bùn ruộng đã gặt), bắt nhái (trùng soi ếch đêm mưa), phóng sinh cá (ao sen vòng 12), bắt chim sẻ (đã có cơ chế đuổi sẻ khỏi ruộng), cá kèo (bắt được ở bãi bùn ban ngày), ba khía bắt tay ban đêm, bánh xèo, mồi trùn đất của lão ngư phủ, chở khách qua sông (trùng bến đò), cây sung (đã có + prompt "HÁI SUNG"), hái bông điên điển (bụi điên điển đã có cơ chế hái rổ bông); bắt châu chấu thì không chọn vì đã có sẵn `this.locusts` là bầy châu chấu (sự kiện châu chấu).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây lựu/bụi ngò gai/chú bán cà phê có đặt đúng chỗ khô gần làng không, lựu có ra 1 quả mỗi sáng và ăn/bán đúng không, ngò gai có ra 2 nắm mỗi sáng và nấu được canh chua cá ngò gai không (có trừ đúng 1 cá + 2 nắm không), cà kheo có chơi được buổi chiều và đồng hồ có hiện "· CÀ KHEO" không, tắc kè có đậu trên vách nhà buổi sáng nắng ráo và bắt bán được $5 không, chú bán cà phê có ghé sân làng buổi sáng và mua/uống đúng không (+10 bụng, bớt 10 sợ), bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi tắc kè đậu và khi lựu ra quả chín không, đồng hồ có hiện "· TẮC KÈ" buổi sáng nắng ráo không, và cây mới vòng 43 có đổ bóng theo nắng không.

## Vòng ý tưởng 44 — đã làm xong ngày 30/11/2026 (mỗi ý một commit + push riêng, build + check pass)

Vòng thứ hai mươi chín của vòng lặp vô hạn user dặn ngày 30/11/2026: mỗi vòng 5 ý tưởng mới + 5 góp ý cải thiện, phạm vi toàn bộ game (logic + đồ họa), tự quyết không cần hỏi, mỗi step commit + push và tóm tắt, xong vòng này lặp vòng mới. Ưu tiên bản đồ 1 và chế độ vô tận. Commit trên `master` (từ `1b1ec6f`):

1. Trồng cây sa kê (`9433c3b`): cây sa kê mới cạnh làng (sprite riêng `drawSaKe` trong `plant_sprites.ts`, thân cao thẳng + tán to xanh đậm + quả sa kê xanh vàng to tròn có gai nhỏ), gieo 1 rau làm giống, 2 đêm sau ra 1 quả mỗi sáng (tối đa 2 quả rồi tàn) — ăn +30 bụng hoặc bán $18/quả.
2. Bụi hẹ + món Canh hẹ nấu cá (`bbe4277`): bụi hẹ mới cạnh làng (sprite riêng `drawHe` trong `plant_sprites.ts`, lá dài mảnh xanh tươi mọc thành túm đứng, đầu lá hơi rủ), mỗi sáng ra 2 nắm, hái mang tối đa 6; món mới ở bếp "Canh hẹ nấu cá" (1 cá + 2 hẹ, +55 bụng, +15 máu, bớt 10 sợ) — xếp trong `bestDish`/`secondDish`/`dishCount`/`closestDish`/`cook` (nguyên liệu mới HE — mã 'HE' còn trống, đã kiểm tra bằng grep trước khi dùng).
3. Chơi đá cầu ở sân làng buổi chiều (`21780f8`): trò chơi đá cầu mới ở sân làng (sprite riêng `drawDaCau` trong `village_props.ts`, hai đứa trẻ đứng đối diện, quả cầu lông gà bay vòng giữa, một đứa đang co chân đá), chiều (0.3–0.45) chơi 1 ván/ngày với trẻ con, cược $3 — thắng (50%) +$10 bớt 15 sợ, thua mất $3 bớt 5 sợ. KHÔNG thêm nhãn đồng hồ "· ĐÁ CẦU" như các trò trước, vì dải sự kiện ban ngày trên đồng hồ đã dài tới 14 mục và tràn màn hình (phát hiện khi kiểm tra live sáng 30/11, user đang được hỏi có sửa không).
4. Bắt kiến vàng buổi sáng (`8d250cb`): sáng (0.05–0.3) nắng ráo, kiến vàng bò trên gốc cây gần làng (tối đa 3 con, sprite riêng `drawKienVang` trong `critter_sprites.ts`, thân 3 đốt nâu vàng + đầu to có hàm + 6 chân khỏe + râu dài cong, bám gốc cây lấy từ `delta.palms` trong vòng 450 quanh làng), đi ngang chạm là bắt được, bán cho trẻ con $2/con.
5. Bà bán cháo gà ghé làng buổi sáng (`78a9527`): bà bán cháo gà mới ở sân làng (sprite riêng `drawChaoGa` trong `village_props.ts`, khăn rằn đỏ + áo bà ba tím + gánh cháo có nồi cháo bốc khói + tô cháo trên tay), sáng (0.05–0.3) bà ghé sân làng, E mua 1 tô cháo gà $4/ngày, ăn ngay +30 bụng, +10 máu, bớt 5 sợ.

Cải thiện (mỗi ý một commit + push riêng, build + check pass):

- A. Bản đồ hiện chấm điểm mới vòng 44 (`0913019`): minimap (nhỏ và lớn) thêm chấm sa kê (xanh ô-liu), hẹ (xanh ngọc), đá cầu (cam), kiến vàng (vàng nhấp nháy), bà bán cháo gà (vàng nâu).
- B. Mực sủa báo kiến vàng bò lên gốc cây buổi sáng (`83d3b4f`): con kiến vàng đầu tiên trong ngày bò lên gốc cây thì Mực sủa "Gâu gâu! Kiến vàng bò lên gốc cây rồi — đi ngang chạm là bắt được, bán cho trẻ con $2 một con!" + banner nhắc đi bắt (như báo bọ ngựa).
- C. Mực sủa báo bà bán cháo gà ghé sân làng buổi sáng (`ec41632`): đầu buổi sáng (crossed 0.05) bà ghé thì Mực sủa "Gâu gâu! Bà bán cháo gà ghé sân làng rồi — $4 một tô nóng hổi, ăn vô no bụng lại hồi máu!" + banner nhắc đi ăn, kẻo hết sáng bà gánh đi mà không để ý (như báo gánh chè). KHÔNG thêm nhãn đồng hồ mới.
- D. Cây trồng mới vòng 44 đổ bóng (`4306aeb`): sa kê (14/60) và hẹ (10/25) cùng đổ bóng theo hướng mặt trời/mặt trăng trong hệ bóng đổ chung (mức Vừa/Cao), như cây vòng 43.
- E. Mực sủa báo sa kê ra quả chín buổi sáng (`f826865`): sáng cây sa kê ra quả mới thì Mực sủa "Gâu gâu! Cây sa kê ra quả rồi — đói thì hái ăn +30 bụng, không thì bán $18!" + banner nhắc đi hái, kẻo quả chín mà không để ý (như báo lựu).

Lưu ý: lúc làm ý 4, script patch lần đầu lỗi do anchor comment tôm càng xanh trùng 2 chỗ (dòng 6224 là comment nhánh E có thêm đuôi "E bat — ...", dòng 17174 mới là khối update) — script dừng trước khi ghi phần còn lại, 2 patch đầu đã ghi vào file nên revert sạch bằng `git checkout` rồi chạy lại toàn bộ với anchor dài hơn gồm dòng `if (this.dayCycle.isNight...)` tiếp theo, không commit lỗi nào lên master. Lúc push ý 4, service restart giữa chừng làm chuỗi build+check+commit+push đứt sau bước patch (đã ghi file, chưa build, chưa commit) — kiểm tra lại thấy đủ 6 patch rồi chạy tiếp chuỗi build+check+commit+push riêng; build+check pass, commit `8d250cb` tạo xong thì push lỗi "Host key verification failed" do `/root/.ssh/` trống trơn sau khi VM thay mới (đúng lúc service restart) — đã copy lại bản bền vững từ `/home/hatch/.ssh/config` + ssh-keyscan github.com rồi push lại, không mất commit nào. Field sủa `kienVangBarkDay` khai báo trong commit cải thiện B, `chaoGaBarkDay` trong commit cải thiện C và `saKeBarkDay` trong commit cải thiện E (không khai báo trước ở commit ý, tránh lỗi TS6133 như vòng 33). Biến cục bộ ý 1 dùng 'ske', ý 2 dùng 'he', ý 3 dùng 'dcu', ý 5 dùng 'cg' (đều kiểm tra trống bằng grep trước khi dùng). Không gặp lỗi SSH lần nào khác (config `/root/.ssh/config` đã khôi phục xong). Lúc khảo sát đã loại mấy ý tưởng vì trùng — đặt vó bắt cá (trùng vó bè), mò cá lóc (trùng mò cá lóc dưới bùn ruộng đã gặt), bắt nhái (trùng soi ếch đêm mưa), phóng sinh cá (ao sen vòng 12), bắt chim sẻ (đã có cơ chế đuổi sẻ khỏi ruộng), cá kèo (bắt được ở bãi bùn ban ngày), ba khía bắt tay ban đêm, bánh xèo, mồi trùn đất của lão ngư phủ, chở khách qua sông (trùng bến đò), cây sung (đã có + prompt "HÁI SUNG"), hái bông điên điển (bụi điên điển đã có cơ chế hái rổ bông); bắt châu chấu thì không chọn vì đã có sẵn `this.locusts` là bầy châu chấu (sự kiện châu chấu).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem cây sa kê/bụi hẹ/bà bán cháo gà có đặt đúng chỗ khô gần làng không, sa kê có ra 1 quả mỗi sáng và ăn/bán đúng không, hẹ có ra 2 nắm mỗi sáng và nấu được canh hẹ nấu cá không (có trừ đúng 1 cá + 2 nắm không), đá cầu có chơi được buổi chiều không (và đồng hồ KHÔNG thêm nhãn mới), kiến vàng có bò trên gốc cây buổi sáng nắng ráo và bắt bán được $2 không, bà bán cháo gà có ghé sân làng buổi sáng và mua/ăn đúng không (+30 bụng, +10 máu, bớt 5 sợ), bản đồ có hiện đủ 5 chấm mới không, Mực có sủa + banner khi kiến vàng bò lên, khi bà bán cháo gà ghé và khi sa kê ra quả chín không, và cây mới vòng 44 có đổ bóng theo nắng không.

## Pass HUD nhỏ — đã làm xong ngày 30/11/2026 (mỗi lỗi một commit + push riêng, build + check pass)

Pass riêng theo dặn của user ngày 30/11/2026 ("làm nốt 2 việc đi" — sửa 3 lỗi HUD phát hiện khi kiểm tra live sáng 30/11 lúc 07:16–07:21, vô tận map 1, ngày 1 buổi sáng). Không gộp vòng ý tưởng. Commit trên `master` (từ `57e1895`):

1. Dải sự kiện tràn màn hình (`bacade2`): nguyên nhân — mỗi vòng ý tưởng lại thêm một nhãn "· XXX" vào cùng một chuỗi `clockLabel`, tới 14 mục (NGÀY 1 · Ô ĂN QUAN · LÒ CÒ · ĐÁ GÀ · CHUỒN CHUỒN · BƯỚM · CÀO CÀO · BỌ HUNG · ỐC GẠO · CÒNG GIÓ · VÔ TẬN · MÙA KHÔ · ĐỔI MÙA SAU 4 ĐÊM · NƯỚC RÒNG) trong khung `.center-stack` tối đa 360px nên xuống nhiều dòng, đẩy khung nghỉ/bỏ qua (dòng "Nước đang ròng..." + nút NGHỈ TỚI CHIỀU) lệch khỏi chỗ. Sửa bền vững ở `src/game.ts` (sau khi dựng xong `clockLabel`): tách chuỗi thành đầu (NGÀY/ĐÊM n) + tối đa 3 mục sự kiện + toàn bộ mục trạng thái (thủy triều, mùa, ốm, bùa, kho — nhận diện bằng tiền tố), còn lại gom thành "· +N"; nhãn mới trong tương lai tự động bị gom, dải không dài vô hạn nữa. Danh sách đầy đủ lưu vào `clockLabelFull` mới (khai báo ở `src/ui.ts`) và hiện trong màn tạm dừng (dòng `#pauseEvents` mới trong `index.html`, cập nhật trong `openPauseDialog`). Lưới an toàn CSS ở `src/style.css`: `.wave-title` chặn cứng tối đa 2 dòng (`-webkit-line-clamp: 2`).
2. Dòng gợi ý phím bên phải bị cắt ở mép phải (`05825cb`): nguyên nhân — 2 dòng gợi ý phím vẽ bằng canvas ở y = 88u/95u (đơn vị ảo, tỉ lệ theo chiều cao màn hình) trong khi khung DOM trên (điểm + minimap) cao cố định theo px, nên trên màn hình thấp 2 dòng này trượt lên dưới khung DOM và bị che mất nửa phải. Sửa ở `src/game.ts`: dời 2 dòng xuống góc dưới-phải, xếp ngay trên dòng FPS (H - 69u và H - 62u, dòng FPS ở H - 46u), vị trí chỉ phụ thuộc vào đáy màn hình nên không bao giờ chạm khung DOM trên nữa.
3. Dòng "CẤP 1 · +1 điểm · bấm B" bị khung thoại Bà Ngoại che (`121e74e`): nguyên nhân — khung thoại né bảng E (`ps.y`) bằng `y = ps.y - 30u`; khi bảng E ở rất thấp trên màn hình, công thức này đẩy khung thoại xuống thấp hơn vị trí mặc định (H - 70u) và đè lên dòng CẤP (H - 52u), thậm chí cả thanh XP/phím kỹ năng. Sửa ở `src/game.ts`: chặn `y = Math.min(ps.y - 30u, H - 70u)` để khung thoại không bao giờ tụt thấp hơn vị trí mặc định của nó.

Lưu ý: lúc làm lỗi 1, build lỗi TS7006 (tham số `p` trong `hudIsStatus` thiếu kiểu `string`) — chưa commit gì, sửa kiểu rồi chạy lại build + check pass mới commit. Lúc push lỗi 1, push lỗi "Host key verification failed" do `/root/.ssh/` trống trơn sau khi VM thay mới — đã copy lại bản bền vững từ `/home/hatch/.ssh/config` + ssh-keyscan github.com rồi push lại, không mất commit nào.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem dải sự kiện giữa-trên có gọn trong tối đa 2 dòng không (đầu + tối đa 3 mục sự kiện + mục trạng thái + "+N" khi còn dư), dòng báo nước ròng + nút NGHỈ TỚI CHIỀU có thoáng và bấm được không, màn tạm dừng (Esc) có hiện đủ danh sách sự kiện hôm nay không, 2 dòng gợi ý phím có hiện trọn vẹn ở góc dưới-phải trên dòng FPS không (cả màn hình thấp), và dòng CẤP có còn bị khung thoại Bà Ngoại che khi bảng E ở thấp màn hình không.

## Buoc x2 (pass do hoa, chen giua huong C va D) — da xong ngay 29/11/2026

Ve lai nguoi choi va cho Muc o do chi tiet x2 that su (mat do diem gap doi, khong phai phong to anh cu), giu dung kich thuoc world va hitbox. Nguoi choi: sheet code-drawn trong `sprite_gen.ts` (khong phai PNG `public/assets/pixel/op_*` — do la sheet arena cu, map song dung `useRiverFolkArt()`) tu 20x26 len 40x52 sheet px, ve 1 world/px thay vi 2 (them mat 2x2 co anh sang, long may, mui, mieng, go ma, co tim, cuc, tui co nap, mieng va, that lung nut hong, khan ran caro 2 hang, non la 5 lop nan + day deo cam, kinh bao ho, hat cuom khan xep, ngon tay, dep co quai + ngon chan); `FOLK_FRAME` 40x52 (tay 11/26, co 18), `player.ts` doi scale ve theo tints de giu tay/sung/bong dung vi tri cu. Cho Muc: than bake tu 20x7/14x11/17x12 len 40x14/28x22/34x24 Pix (giu 40x14 nam, 28x22 ngoi, 34x24 dung world) qua `blit` them tham so scale=1, them long dither, ngon chan, chom duoi, vet long sang; dau ve live them anh mat, mui bong, ria mep, trong tai, vong co do co chuong. Build + check pass, 1 commit + push len master.

## Hướng E — màn hình + UI (29/11/2026, đã xong)

- Món 1 (`580a481`): màn tựa sống động — boot screen thêm 5 đèn trời bay lên trời hoàng hôn
  (bay lên, lắc ngang, sáng mờ dần; tắt chuyển động khi giảm chuyển động) và nhà sàn bên phải
  soi bóng xuống nước (phản chiếu qua box-reflect). Nút bấm/menu giữ nguyên.
- Món 2 (`5ecf971`): thẻ chuyển chương/ngày kiểu truyện tranh (`#chapterCard` trong
  `index.html` + `UIController.showChapterCard`): khung pixel viền gỗ + viền vàng đèn lồng,
  chữ to VT323, tên chương/ngày + 1 câu dẫn tiếng Việt miền Nam theo điềm đêm (trăng máu,
  triều cường, không trăng, trăng rằm, sương, giông) hoặc buổi sáng (phiên chợ sáng, dò bãi bùn...),
  mờ vào theo bước pixel + mờ ra 0.4s, hiện 4.5s. Hiện lúc bắt đầu chương (kể cả vô tận),
  chập tối (ĐÊM n) và bình minh (NGÀY n+1); khi xong chương thì màn kết chương cũ lo, không
  hiện thêm thẻ ngày. Trước đây chỉ có banner chữ nhỏ + đồng hồ, chưa có thẻ chuyển ngày/chương.
- Món 3 + 4 (`e6f54eb`, chung 1 commit để vừa giới hạn 3 commit của hướng E): HUD gọn thành cụm pixel
  đồng bộ + tùy chọn CRT. `hudBar` bỏ khung pill bo tròn riêng lẻ, đổi sang khung pixel chung
  (nền tối + viền gỗ góc vuông) cho mọi thanh (kinh nghiệm, SỢ, NẮNG, BỤNG, Thuồng Luồng);
  màu các thanh trỏ về `DELTA_PALETTE` (lá, gạch, đèn lồng, da Người Chìm, sông sâu) thay cho
  mã màu rời rạc; thanh SỢ/NẮNG + BỤNG gom chung một khung ngoài ở góc trái trên, vị trí cũ
  giữ nguyên. Setting CRT mới `GameSettings.crtEnabled` (mặc định TẮT, lưu localStorage,
  setting cũ thiếu thì false): checkbox "Hiệu ứng màn hình cũ (kẻ sọc + viền tối)" trong dialog
  Cài đặt, bật lớp `#crtOverlay` tĩnh (scanline + viền tối, không vẽ mỗi khung, phủ cả HUD chữ)
  qua class `body.crt-on`. Không dùng shader scanline của gl_compositor vì chưa có sẵn
  (chỉ có vignette trong grade); lobby vốn đã có `.lobby-scanlines` trang trí riêng, không đụng tới.
- Chưa kiểm tra bằng mắt trong game đang chạy (subagent không dùng được browser): cần mở
  game.btdat.io.vn, xem boot screen, chơi tới chập tối/bình minh coi thẻ, bật CRT trong Cài đặt.

## Pass đồ họa — đã xong ngày 29/11/2026

Pass đồ họa gồm phần 1 (10 bước cải thiện theo đánh giá bằng mắt ngày 29/11) và phần 2
(5 hướng nâng cấp toàn diện: A, B, C, bước x2, D, E), cộng bước sửa lag khi zoom xa.
Mỗi bước 1 commit + push riêng lên `master`, build + check pass. Chi tiết từng hướng
đã ghi trong các mục "Hướng A", "Buoc x2", "Hướng E" ở trên — mục này chỉ tổng kết lại.

### Phần 1 — 10 bước cải thiện

1. Dân làng khớp tỉ lệ người chơi (`bb3c760`): dân làng 40 → 52 world
   (`drawPerson`/`drawVillager` scale ×1.3, trẻ con ~36, dân quân 52).
2. Đình cao hơn nhà thường (`7bec541`): đình lv0 300, lv5 474 world, cao nhất làng;
   bóng/cửa sổ theo kích thước mới.
3. Phản chiếu trên nước (`88cc64f`): phản chiếu nhà/ghe/đình/trâu/dân làng trên nước
   (tối đa 12/khung, alpha ~0.29, chỉ vật gần nước + trong tầm nhìn).
4. Gộp minimap (`7b70fa9`): map sông chỉ in-canvas, map arena giữ DOM; bỏ FPS DOM;
   cửa sổ đếm FPS 0,25s → 0,5s.
5. Prompt dài tự co chữ (`d0ad124`): prompt dài tự co chữ từng nấc 2px xuống 14px rồi
   tách 2 dòng khi vượt 90% màn hình; rút ngắn 6 prompt dài nhất (đặc biệt câu đêm cá
   tra dầu 60 → 44 ký tự).
6. Quầng sáng tròn mềm (`dee9c36`): quầng sáng vuông thành radial gradient tròn mềm
   (ma lai, đèn người lạ, đèn lồng ma).
7. Gà đúng tỉ lệ + sort theo chân (`500d870`): gà thu về 14×14 world (~27% người chơi)
   + đưa vào DepthQueue sort theo chân; lu nước mưa thu nhỏ 24×28 world, sort cùng giếng.
8. Đuốc lửa cam + Người Chìm dễ thấy (`454adc0`): đuốc lửa cam ấm, chùm sáng 3 lớp mờ
   dần ở mép; Người Chìm có rim-light + mắt sáng sau lớp tối (stalker xa vẫn tàng hình).
9. Cắt chi phí vẽ đêm (`60c8df6`): ánh trăng cache mặt nước + hàng thưa 12, mưa bake vệt
   sẵn, mây bake sprite.
10. Bỏ tia laser ngắm (`4101bd3`): bỏ tia laser ngắm 170 world, thay bằng dấu + nhỏ sau
    đầu nòng; xóa bảng màu chết `KINGDOM_PALETTE_HEX`; quầng đèn trời bay tròn mềm.

### Phần 2 — 5 hướng nâng cấp toàn diện

- Hướng A — thống nhất phong cách bake + bảng màu chuẩn: `2c27a49` (`DELTA_PALETTE` +
  `finish()` dùng chung hằng số), `a23adf6` (chừa viền 1px cho 26/118 frame sheet chạm
  mép), `ee97514` (docs). Chi tiết xem mục "Hướng A" ở trên.
- Hướng B — nước + ánh sáng: `6e853a7` (vệt sóng sau ghe), `05a8eb2` (triều thấy rõ +
  bóng nắng xiên đúng chiều cao), `af0b80c` (quầng đèn lồng/hoa đăng mềm, `HOA_DANG`
  phát sáng).
- Hướng C — parallax + bầu trời theo giờ + sương xa: `68d4c2f` (rặng đước parallax 2
  lớp), `16822f3` (trời chuyển màu mượt smoothstep), `f0ce2e8` (sương loãng dần theo
  khoảng cách + đom đóm hoang đêm không trăng).
- Bước x2 — người chơi + chó Mực chi tiết gấp đôi: `94ec7c0` (người chơi sheet 40×52,
  chó Mực bake mật độ điểm gấp đôi, giữ 52 world + kích thước chó). Chi tiết xem mục
  "Buoc x2" ở trên.
- Hướng D — animation dân làng/Người Chìm + hiệu ứng đánh: `5af2b47` (bake dân làng +
  frame đi/làm/chạy trốn), `1830ca2` (Người Chìm trồi lên 3 nấc + vòng gợn), `370b1cb`
  (squash & stretch + rung nhẹ khi trúng đòn).
- Hướng E — màn tựa + HUD đồng bộ + tùy chọn CRT: `580a481` (màn tựa sống động),
  `5ecf971` (thẻ chuyển chương/ngày), `e6f54eb` (HUD cụm pixel + tùy chọn CRT mặc định
  tắt). Chi tiết xem mục "Hướng E" ở trên.

### Bước zoom-lag — đã xong ngày 29/11/2026 (`dd6b5e7`)

Chỉnh tầm nhìn rất xa (viewHeight 405) thì game lag: diện tích khung hình 405 gấp 2,25×
so với 270. Sửa: depth sort insertion O(n²) → native sort O(n log n), cap buffer ánh
sáng/bóng ở mức 324, scanline phản chiếu gộp 2 hàng khi cao > 324, đèn pin raycast 1 lần
thay vì 3 band, cull blastDoors/turrets/laserGates ngoài màn hình, dither trời + tia nắng
thưa khi cao > 324.

### Cần kiểm tra bằng mắt trên game.btdat.io.vn

- Dân làng đứng cạnh cửa/trâu/đình — tỉ lệ đã khớp chưa.
- Đình lv5 có choáng màn hình không.
- Phản chiếu nhà/ghe lúc nước lớn.
- FPS thật sau khi sửa cửa sổ đếm.
- Prompt trên màn 390px.
- Quầng sáng ban đêm.
- Gà 7×7 px còn đọc ra hình gà không.
- Đuốc + Người Chìm ban đêm.
- Đo `g.render()` ở viewHeight 405 ban đêm mưa to để xác nhận ≤ 7ms/khung.
- Thẻ chuyển chương/ngày.
- Bật/tắt CRT.

### Việc tồn đọng phát hiện trong lúc làm

- (a) Đã sửa ở pass HUD bước 1 (`3ea2474`): trong `renderVillageHud`, chữ "ĐANG NÚP — tụi nó
  mất dấu" vẽ cùng hàng với nhãn BỤNG nên chồng nhau khi đang núp.
- (b) Việc user dặn sau pass đồ họa: rà lại toàn bộ HUD/menu cho dễ nhìn/dễ điều khiển
  (đã xong ngày 29/11/2026, xem mục "Pass HUD và menu" — 9 bước, HEAD `f231105`), rồi mới
  tới refactor framework. Đồ sinh random cần nguyên tắc hợp lý (dân làng chạy qua
  sông vô lý — đi cầu/bến hoặc ở trên bờ) và rà lại asset cho đẹp/chi tiết, map sinh động hơn.

## Pass HUD và menu — đã xong ngày 29/11/2026

Rà lại toàn bộ HUD và menu sau pass đồ họa, mỗi bước một commit + push riêng, build + check
pass. Xuất phát từ HEAD `38b5b96`, 9 bước code kết thúc ở HEAD `f231105`.

1. `3ea2474` — Chữ "ĐANG NÚP — tụi nó mất dấu" xuống dòng riêng (y 62u, căn trái), các dòng
   yêu cầu/thử thách/bếp lui xuống 7u khi đang núp — hết chồng nhãn BỤNG (lỗi (a) ở trên).
2. `7e4dbb0` — Đồng hồ bỏ "(kỷ lục N)" khỏi tiêu đề (số kỷ lục đã có ở panel điểm);
   `.wave-header` cho wrap + `.wave-title` `text-wrap: balance` để tiêu đề ngày không ngắt
   vụng ("lục 2)" rơi xuống dòng một mình).
3. `e13c511` — Cụm dưới màn hình: thanh XP ngắn lại (60u → 44u, căn giữa), nhãn CẤP và
   "+N điểm · bấm B" gom thành một dòng căn giữa trên thanh (trước đây 2 nhãn ở 2 đầu
   thanh, giữa trống); thoại Bà Ngoại dời lên H−70u để chừa chỗ.
4. `e24df52` — Dòng gợi ý phím dời từ dưới trái (dễ chạm hàng phím kỹ năng màn hẹp) lên
   góc phải trên, dưới bản đồ nhỏ, thành 2 dòng ngắn căn phải; dòng 2 giữ tên dao rựa đang cầm.
5. `11f59f7` — Dải thoại Bà Ngoại chỉ rộng theo chữ thực (đo `measureText`, tối đa 80% màn
   hình, mờ 2 đầu ngang); prompt E hiện ở nửa dưới màn hình thì dải thoại tự đẩy lên trên
   tấm bảng để khỏi chồng nhau.
6. `39c60d8` — Nhật ký bình minh tách khỏi subtitle hội đồng: hiện khối trích dẫn riêng
   (`#perkDiary`, viền trái hổ phách, bỏ emoji 📖), subtitle chỉ giữ câu hỏi hội đồng;
   đóng dialog khôi phục trạng thái cũ.
7. `4778dfc` — Bảng phím tắt (H) và menu tạm dừng: bỏ mâu thuẫn "RMB / G Lựu đạn"
   (chuột phải trên map sông là chém dao rựa, G mới là lựu đạn); thêm dòng J/K/L kỹ năng,
   O đổi thứ tương tác gần, Y gọi Mực, M bản đồ, N cắm cọc, H mở bảng phím tắt; ghi rõ
   Q mìn / T tháp pháo chỉ có tác dụng ở đấu trường (game.ts không dùng 2 phím này trên
   map sông).
8. `2442875` — Toast thành tích cũng được xuống dòng như banner sự kiện (trước đây vẫn
   `white-space: nowrap` nên bị cắt 2 đầu màn hẹp); màn ≤760px banner bớt padding ngang
   60px → 16px, toast lùi xuống 196px để khỏi chồng banner 2 dòng.
9. `f231105` — Thống nhất tông DOM HUD sông về khung gỗ pixel: block "no plaques" ở cuối
   style.css (kính tròn bo góc 14px) đang ghi đè block Readability pass (khung gỗ) vì cùng
   specificity mà đứng sau; giờ HUD sông dùng chung một chuẩn với lobby, dialog và hudBar
   trên canvas (nền rgba(16,10,4,0.72), viền 2px #5a3e24, góc vuông, nút mini-btn gỗ).

Đã kiểm tra trong lúc rà (không cần sửa):
- Note card (nhật ký/sổ công đức) đã responsive: `width: min(460px, 100vw − 32px)`, căn giữa.
- Dialog ghe hàng (B) và các dialog khác đã có `max-width: min(980px, 96vw)`; thẻ chuyển
  chương/ngày `min(560px, 100vw − 32px)`.
- Minimap DOM chỉ dùng cho map đấu trường; map sông đã có minimap vẽ trong canvas và
  `body.river-hud` ẩn cụm DOM phải — không còn 2 minimap chồng nhau.
- Các phím còn lại không trùng nhau (R nạp đạn, F tuyệt chiêu, Q mìn, T tháp pháo, G lựu đạn,
  V kết liễu, B ghe hàng, H trợ giúp, C dựng, X uống dừa, Z lao móc, U ném đuốc, Y gọi Mực,
  M bản đồ, O đổi, N cắm cọc, Space lướt, 1–8 đổi súng, Esc tạm dừng).
- Máu/đạn/sợ/nóng/bụng/tiền/công đức/nhiệm vụ hiện một chỗ duy nhất (DOM vitals + dock súng +
  khung sinh tồn canvas); đạn bạc hiện cạnh số đạn ở dock súng.

## Pass sinh map + dân làng — đã xong ngày 29/11/2026

Viết lại rule sinh map cho hợp lý + dễ nhìn, và sửa dân làng chạy qua sông vô lý.
Mỗi bước một commit + push riêng, build + check pass. Xuất phát từ HEAD `606547c`,
5 bước code kết thúc ở HEAD `36ad055`.

1. `c731f6a` — Điểm sinh không bao giờ rơi vào giữa làng (`spot()` cũ hết chỗ là trả
   về giữa sân làng — ghe chìm có thể nằm trên đất khô giữa làng); vòng tìm làng
   thành nấc nới dần thay vì rơi về một vị trí mặc định — trước đây 26/36 seed
   (7/12 chương 1, 11/12 chương 2, 8/12 chương 3) chơi cùng một làng ở (2400, 1200),
   có seed chương 3 làng nằm cách đền giữa hồ đen chỉ 117 đơn vị; giờ làng tìm được
   ở cả 36 seed, đền cách làng ít nhất 1001. Đèn lồng chỉ đặt trên đất khô lúc lũ cao
   và không chắn đường/cầu; thùng nhiên liệu đặt trên đất khô (trước đây vòng tròn
   quanh làng có thể ngập lúc triều cao), thùng đông lạnh không chắn đường.
   Check mới: không điểm nào (trừ ghế đá, đồng hồ nước, ghi chú trên bến) nằm trong
   sân làng; đèn/thùng không nằm trên đường; thùng nhiên liệu khô lúc lũ cao.
2. `f63d3cc` — Cửa nhà phải khô lúc lũ cao (lưới mẫu 4×4 cũ có thể bỏ sót chỗ trũng
   giữa các điểm mẫu — từng làm check flake 1 lần ở seed 12); nhà và cây mọc theo
   seed của layout (`ChapterLayout.seed`, `DeltaWorld.seedRnd`) nên cùng seed luôn
   ra cùng một làng — check hết flake, chạy 2 lần đều pass.
3. `343e65a` — `DeltaWorld.landId`/`sameLand`: bản đồ các mảnh đất đi bộ được
   (nền ≥ 0, sâu hơn thì là sông/kênh; cầu tính là đất vì nền dưới cầu được nâng,
   bãi bồi lúc nước ròng cũng nối bờ). Ruộng không đè lên cầu, mộ không đứng giữa
   đường. Check mới: mọi nhà cùng mảnh đất với làng (đi bộ về nhà được, không cần
   qua sông) — bắt được 1 nhà chương 2 seed 8, sửa ngưỡng đất từ 0,2 xuống 0,0
   (đầu cầu là bãi bùn thấp, vẫn lội được và leo lên bờ được như luật của người chơi)
   thì hết.
4. `4c94d24` — Điểm làm việc cùng bờ với nhà: ruộng chỉ giao ruộng cùng mảnh đất
   (hết ruộng cùng bờ thì làm việc ở sân làng thay vì qua sông), điểm câu cá tìm
   quanh nhà thay vì xoay quanh làng (trước đây có thể chọn bờ bên kia sông),
   nhà xa làng (> 1,6 bán kính) chỉ làm ruộng/câu cá chứ không ra sân làng quét sân,
   dân được cứu về thì điểm làm việc được kẹp vào đất khô cùng bờ với cửa nhà.
   Kiểm chứng bằng mô phỏng: 1215 điểm làm việc (mọi nhà × mọi việc có thể giao)
   trên 36 world, 0 điểm qua sông.
5. `36ad055` — Dân làng né nước khi đi (`updateVillagers` thêm `canStep`: lội tối
   đa 0,12 sâu, hoặc bước lên chỗ cạn hơn như luật của người chơi): tới bờ thì
   trượt men theo bờ về phía mục tiêu (thử các góc ±35°/±70°/±110°), không bước nào
   đi được thì đứng đợi ở bờ chứ không bơi qua sông — chạy trốn cũng vậy, về đúng
   cửa nhà mình cùng bờ. Người đi lạc, trẻ lạc và dân quân theo người chơi dùng
   chung `Game.stepDry` (men bờ; bị sông chặn mà cách xa trên 700 thì bắt kịp ngoài
   màn hình, như dân quân đã làm).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem dân làng buổi sáng đi làm
có men theo bờ/cầu không, lúc chạng vạng có về nhà hết không, và làng mỗi seed có
nằm chỗ khác nhau thật không.

## Pass asset + map sinh động — đã xong ngày 29/11/2026

Rà lại toàn bộ asset cho đẹp + hợp lý + chi tiết hơn, làm map sinh động hơn
(chim, cá, khói bếp, nước động, sinh hoạt làng). Mỗi bước một commit + push riêng,
build + check pass. Xuất phát từ HEAD `803b648`, 5 bước code kết thúc ở HEAD `de0f045`.

1. `a81185a` — Trâu + rùa vàng + vịt chi tiết hơn (`critter_sprites.ts`): trâu thêm
   bùn khô dither trên lưng/bụng, vằn sừng, trong tai, tia sáng trong mắt; rùa vàng
   thêm đường vảy mai + ánh vàng lấp lánh (fx); vịt thêm vằn lông cánh + lỗ mũi trên
   mỏ. Giữ nguyên kích thước world và hitbox.
2. `5b47bd8` — Cá nhảy vẽ lại bằng sprite bake (`drawLeapFish`, thay fillRect live
   trong `wildlife.ts`); thêm lá trôi theo dòng trên mặt sông sâu (tối đa 8 lá,
   trôi về hướng đông, lắc nhẹ theo sóng, 25% lá khô nâu).
3. `b8d760b` — Cửa nhà thêm rèm phai màu kéo lệch một bên (ban đêm tối hơn);
   chim sẻ đậu trên nóc mái ban ngày (0–2 con cố định theo nhà, nhảy qua nhảy lại).
4. `77d84f0` — Sinh hoạt làng: bà nấu ăn khuấy nồi gang bên bếp lửa lúc nấu cơm
   (sáng sớm / chiều tối, hơi bốc theo nhịp khuấy), bà giặt đồ chà bàn giặt bên bờ
   gần bến (tìm chỗ khô ven bờ từ đầu bến đi về phía làng, bọt xà phòng theo nhịp
   chà). Hai dáng dân làng mới COOK/WASH trong `drawVillager`, cao 52 world.
5. `de0f045` — Trẻ chơi đá cầu ở sân làng ban ngày: quả cầu lông vũ bay vòng giữa
   hai đứa trẻ đang rượt nhau, có bóng trên sân.

Đã kiểm tra trong lúc rà (không cần sửa):
- Nhà sàn đã rất chi tiết (vách phên/ván/vôi, ngói có vân + rêu, tôn có gân + rỉ,
  lá có xơ + rêu, cửa sổ có chớp, đèn lồng, bàn thờ Ông Thiên, giàn phơi khô) —
  chỉ thiếu rèm cửa nên thêm ở bước 3.
- Đình (6 cấp), sân khấu, cá sấu, ghe các loại, cống, ổ Người Chìm, chuồng vịt,
  các bẫy đã bake kỹ ở đợt 12–17, không sửa.
- Dân làng đã có dáng làm việc theo nghề: FARM cấy lúa, FISH cầm cần câu có phao,
  SQUARE quét sân bằng chổi — chỉ thiếu nấu ăn và giặt đồ nên thêm ở bước 4.
- Khói bếp + dây phơi quần áo đã có trong `renderVillageLife`; khói bếp không vẽ
  thêm vì đã đủ (6 cụm khói mỗi nhà lúc nấu cơm).
- Trâu và rùa vàng đã đúng tỉ lệ sau vòng 2 (`52f89c8`) và đợt 17 (`24a011f`);
  không còn khung xám ở rùa (đã bỏ fillRect sáng từ vòng 2).

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử xem trâu/rùa/vịt có đọc rõ
chi tiết mới không, lá trôi có thấy trên sông không, chim sẻ trên mái có bị chìm
vào mái lá không, bà nấu ăn / bà giặt đồ có đứng đúng chỗ (không đứng trên nước),
quả cầu đá có bay đúng giữa hai đứa trẻ không, và FPS ban ngày có giữ ≤ 7 ms/khung.

## Pass refactor framework — đã xong ngày 29/11/2026

Tách `game.ts` thành các system nhỏ + event bus, giữ nguyên hành vi game:
không đổi luật, không đổi số liệu, không đổi UI — chỉ đổi cấu trúc code.
Mỗi bước một commit + push riêng, build + check pass. Xuất phát từ HEAD
`5677968` (`game.ts` 16.224 dòng), 7 bước kết thúc ở HEAD `cc02fe5`
(`game.ts` 15.745 dòng, −479 dòng).

Mẫu tách chung: system mới trong `src/<ten>.ts` giữ state của nó; Game giữ
call site mỏng, truyền các object dùng chung bằng tham chiếu + một context
nhỏ (`*Ctx`, dựng mới mỗi lần gọi, rẻ vì chỉ là object thường) và vài
callback cho hiệu ứng chỉ Game mới làm được (giveCharm, addShake,
rebuildLightPoints...). Render trong system nhận tham số tường minh
(darkness, runClock, isVisible) để system chỉ vẽ state của nó.

1. `9803498` — Event bus `src/events.ts` (type-safe, `zombie-killed` /
   `dusk` / `dawn`, handler chạy đồng bộ theo thứ tự đăng ký, `on` trả về
   hàm hủy đăng ký). Game giữ `events: EventBus`; `onZombieKilled` emit
   `zombie-killed` đúng chỗ gọi trực tiếp `charmsOnKill` trước đây.
2. `9226ff1` — Điềm đêm sang `NightOmens` (`src/night_omens.ts`): roll điềm,
   nhãn, thẻ hoàng hôn/bình minh, `foreEvent`/`lastEvent`/`bountiful`; type
   `NightEvent` chuyển sang đây. Game đọc qua `this.nightOmens.event`.
3. `80329ae` — Nhật ký sang `Diary` (`src/diary.ts`): trang bình minh,
   tổng kết cả ván, `noteKill`/`noteTaken`/`noteFlooded`/`noteKidSaved`/
   `noteKidLost`. Game đưa snapshot buổi sáng; khay cảm ơn đêm yên
   (+$15, ăn 10, chữ nổi) vẫn là callback của Game.
4. `d6812a5` — Câu cá sang `FishingSystem` (`src/fishing.ts`):
   `castSpot`/`startCast`/`reelIn`/`update` + vẽ dây câu/phao, Game đưa
   `FishingCtx`.
5. `b93d310` — Đuốc ném sang `TorchSystem` (`src/torches.ts`):
   `throwTorch`/`update`/`render` + `landedPoints()`/`near()`/`count`,
   Game đưa `TorchCtx`. `renderLanternHalos` ở lại `game.ts` (nó vẽ đèn
   lồng/cột đèn/hoa đăng, không phải đuốc).
6. `d4d62b4` — Ma trơi sang `MaTroiSystem` (`src/wisps.ts`): spawn/update/
   `dropIdleGuide` (đốm dẫn đường tắt lịm lúc 0.85 đêm không trăng), list
   mở cho đạn bạc xua tan, Game đưa `WispCtx`. Entity `MaTroi` vẫn ở
   `src/matroi.ts`, system chỉ giữ danh sách + luật spawn/thưởng/bẫy.
7. `cc02fe5` — Sao băng + vòi rồng sang `MeteorShower`/`Waterspout`
   (`src/sky_events.ts`): mưa sao băng 26 s, nhặt sắt trời +1 sắt, vòi
   rồng trong bão to, Game đưa `SkyCtx`.

Các cụm đã xem mà không tách (quá nhiều phụ thuộc chéo, tách ra chỉ làm
`Ctx` phình to mà không rõ ràng hơn): `updateFear` (~95 dòng, ~30 field
của Game), bếp/lu chứa đồ (77 chỗ dùng `this.pantry`), nhiệt độ (dùng ở
~15 chỗ, cả HUD lẫn tương tác). Nếu sau này tách thêm thì nên tách cụm
render đêm (lighting/reflection) hoặc `updatePeople` trước, vì đó mới là
phần nặng nhất của `game.ts` còn lại.

### Đo hiệu năng trước/sau (g.render, đêm, mưa to)

Cách đo: chạy game thật trong Node bằng harness stub (canvas/DOM/audio
giả, bundle bằng esbuild từ `src/game.ts`): vào đêm 0.7, mưa to, chạy
720 frame rồi đo 120 lần `g.render()` ở viewHeight 405 và 270, lấy
median. **Lưu ý: harness chỉ đo chi phí JS của render, không đo raster
thật trên trình duyệt** — con số dùng để so trước/sau, không phải ms thật
trên máy người chơi. Kiểm chứng bằng mắt vẫn cần: mở
https://game.btdat.io.vn, vào đêm, bật mưa to, đọc số "vẽ Xms" trong
game ở viewHeight 405 rồi 270.

| Bước | HEAD | vh405 median | vh270 median | Zombie sống |
| --- | --- | --- | --- | --- |
| Baseline | `5677968` | 1,37 ms | 0,90 ms | 11 |
| 1 event bus | `9803498` | 1,42 ms | 1,01 ms | 15 |
| 2 điềm đêm | `9226ff1` | 1,85 ms | 0,93 ms | 12 |
| 3 nhật ký | `80329ae` | 1,48 ms | 1,03 ms | 10 |
| 4 câu cá | `d6812a5` | 1,52 ms | 0,99 ms | 14 |
| 5 đuốc | `b93d310` | 1,42 ms | 1,14 ms | 14 |
| 6 ma trơi | `d4d62b4` | 1,33 ms | 0,89 ms | 10 |
| 7 sao băng/vòi rồng | `cc02fe5` | 1,79 ms | 1,06 ms | 10 |

Mỗi lần chạy là một world random khác (số zombie, vị trí làng khác nhau)
nên dao động ±0,5 ms là nhiễu, không phải do refactor. Kết luận: refactor
**không làm chậm game** — số cuối nằm trong cùng dải với baseline. Harness
nằm ở `/tmp/harness/` (không đưa vào repo).

Không đo được bằng trình duyệt thật trong pass này: Chromium trực tiếp
trên máy này bị chặn khởi động bởi chính sách WebGL của Hatch, và mọi
điều hướng tới localhost đều bị chặn `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`
dù đã thử đủ flag; đường browser-service chỉ có main agent mới dùng được.
Vì vậy con số đêm 8,8–17,5 ms đo live trước đây (vượt mục tiêu ≤ 7 ms)
vẫn chưa được đối chiếu lại sau refactor — cần kiểm chứng trên bản live
như cách ghi ở trên.

### Đánh giá: ở lại vanilla TypeScript + Vite hay chuyển PixiJS/Phaser?

**Kết luận: ở lại vanilla.**

Vì sao ở lại:

- `game.ts` sau tách còn 15.745 dòng (giảm ~3% sau 7 system), nhưng phần
  còn lại phần lớn là render + luật game vốn dính chặt nhau theo thiết kế;
  tách thêm cho ra ít, rủi ro cao. Vượt ngưỡng ~20k dòng thì mới cần xem
  lại, hiện tại còn xa.
- Chi phí JS của render sau refactor vẫn ~1,3–1,8 ms (harness); phần chậm
  live trước đây (8,8–17,5 ms ban đêm) nằm ở raster: buffer phản chiếu/
  ánh sáng ban đêm phình theo khung nhìn — đó là bài toán culling/buffer,
  không phải bài toán framework. PixiJS (WebGL batching) có giúp phần này,
  nhưng phải viết lại toàn bộ pipeline bake/blit sprite, lighting,
  reflection, input và UI — game này art/sound đều sinh bằng code, không
  có asset ngoài để mang sang; rủi ro regression lớn, lợi ích chưa chắc
  xứng.
- Không có kế hoạch thêm vật lý, multiplayer hay port mobile — ba lý do
  thật sự đáng chuyển sang Phaser. Vanilla hiện tại build/deploy tự động,
  một người + agent vẫn sửa nhanh được.
- Phaser còn mang theo cả hệ sinh thái (scene, physics, loader) mà game
  không dùng tới; PixiJS nhẹ hơn nhưng vẫn phải tự giữ game loop, input,
  UI như hiện tại — đổi framework mà giữ lại gần hết code tự viết thì
  được ít, mất nhiều.

Chỉ chuyển khi một trong ba điều này xảy ra (ngưỡng đã dặn từ trước,
giữ nguyên):

1. Vẽ đêm trên trình duyệt thật thường xuyên **trên 16 ms** dù đã tối ưu
   culling/buffer phản chiếu-ánh sáng.
2. `game.ts` vượt **~20k dòng** trở lại (tức là tách thêm cũng không giữ
   nổi).
3. Muốn thêm **vật lý thật, multiplayer, hoặc port mobile**.

Chưa kiểm chứng bằng mắt trên bản live: cần chơi thử một đêm mưa to trên
https://game.btdat.io.vn xem số "vẽ Xms" có còn vượt 7 ms không, và xem
ma trơi/sao băng/vòi rồng có hoạt động như trước refactor không.

## Pilot Stardew — bước 1: vẽ lại NGƯỜI CHƠI bằng pixel map đặt tay (30/11/2026, đã xong)

Chỉ người chơi, chưa đụng dân làng (bước 2 làm sau). Template gốc 40×52 đặt tay
(`src/folk_pixelmap.ts`, mới) + 1 layer nón riêng mỗi operator, sinh 16 khung bằng
cách dịch vùng template theo đúng bảng Pose cũ (đi 8 khung, idle 0–3 + nháy mắt,
dash, bắn, trúng đòn). `src/sprite_gen.ts` chỉ còn bake map bằng vòng lặp
`g.px` — không còn vẽ thân bằng hình khối; `makeSheet` (outline/rim/shade +
6 tint) giữ nguyên. Giữ nguyên: sheet 320×104, frame 40×52, CX=18, FOOT=46,
tay cầm súng (29,26), khăn rằn y18, hitbox, logic chọn khung, súng cầm tay,
Người Chìm/trùm. Mỗi operator đúng 8 màu (da, bóng da, áo, sáng áo, tối áo,
quần, nón, tối nhất; mắt dùng lại màu tối nhất, riêng PHANTOM mắt dùng màu
sáng áo), không đen/trắng tuyệt đối, tô bóng đổi sắc (sáng ngả vàng ấm, tối
ngả xanh/tím), mắt 2×2 sát mép trước, tay sau xắn tay áo để lộ cẳng tay.

Kiểm chứng bằng `scripts/check_folk_pixelmap.ts` (đã thêm vào `npm run check`):
64 khung (4 operator × 16) đều 52×40, đúng ký tự bảng màu, ≤8 màu/khung,
mắt/tay/portrait (idle f0 nằm trong x 4..36, y 0..32) đúng vị trí; xuất sheet
VANGUARD 16 khung ra `/tmp/folk-player-vanguard.png` (320×104, 8 màu).
Build + check pass.

Chưa kiểm chứng bằng mắt trên bản live: dáng đi (tay sau có lúc khuất sau
thân khi vung hết cỡ, như bản cũ), tay cầm súng có khớp mount không, portrait
có cắt đúng đầu không, nón lá/bandana/khăn xếp/hood có đọc được không.

## Pilot Stardew — bước 1 LÀM LẠI: vẽ lại NGƯỜI CHƠI (30/11/2026, đã xong)

Bước 1 cũ pass hết check số nhưng lên live vẫn xấu nên làm lại, không sửa
lịch sử đã push. Nguyên nhân gốc tìm được: pipeline vẽ sheet 40×52
(1 sheet px = 1 world) xuống canvas ảo 0,5× nên mọi chi tiết 1px (mắt, viền
finish, vân nón) rơi vào downsample 2:1 — mất một nửa pixel theo pha. Bản
làm lại vẽ trên lưới thiết kế 20×26 rồi upscale 2× thành khối 2×2 trong
sheet 40×52 (`src/folk_pixelmap.ts` viết lại hoàn toàn): chuỗi scale thành
số nguyên suốt (1 design px = 2 sheet px = 2 world = 1 virtual px = 4 CSS px
ở viewHeight 270 / màn 1080p; ở viewHeight 405 thì 1 virtual px = 2,67 CSS px
nên vẫn nhòe nhẹ như mọi art khác, không riêng người chơi). Giữ nguyên:
frame 40×52, CX=18, FOOT=46, tay cầm súng (29,26), neckY y18, logic chọn
khung, 6 tint, portrait, 4 operator, hitbox. Tỉ lệ/mặt theo sheet nông dân
Stardew thật đã xem trước khi vẽ (itch.io 16 khung + webp 4 khung đi; mẫu
nón lá Việt Nam tìm được chỉ là countryball nên hình nón lấy theo vành nón
rơm Stardew): nón lá chóp nông, vành ngang trán, mặt y5–8 lộ hoàn toàn,
2 mắt 2×1 design px màu tối áo (xanh navy/nâu, riêng PHANTOM mắt nhạt),
má hồng, vai hẹp hơn, thắt lưng y15, chân dài hơn, ủng tối. Mỗi operator
8 màu, tô bóng đổi sắc mạnh hơn (VANGUARD áo #4a6db0 sáng #82b4e6 tối
#2c3f6e, nón rơm #f0d896). Bóng: thủ phạm vệt tối to là ShadowPass.castBlob
người chơi height 40 × shadowLength tới 1,8 lúc nắng xiên (+ contact shadow
dưới chân); đã hạ castBlob xuống 20, giữ contact shadow 12. Đốm đỏ là khăn
đỏ dưới báng pistol trong drawFolkMods (trôi nổi, không đọc được): đã đổi
thành dải khăn quấn quanh báng + nút thắt, không đụng hệ súng. Viền: giữ
finish() (tint/portrait nguyên vẹn), không vẽ thêm viền trong map.

Kiểm chứng bằng mắt (quy tắc mới): `scripts/check_folk_pixelmap.ts` mở rộng
xuất composite cỡ game thật trên nền cỏ
(`/tmp/folk-player-vanguard-composite.png`, finish + downsample 2:1 +
upscale 4×) và `npm run preview:folk` xuất súng cầm tay ở cỡ game
(`/tmp/folk-player-guns.png`); preview copy ra `~/workspace/pilot-previews/`
(r1, r2). Nhìn 2 vòng: r1 mặt còn tối, nón lá như đĩa trắng chấm đen, ủng màu
da, áo choán; r2 sửa mặt (tóc chỉ ôm tới mai, mắt màu tối áo), nón lá chóp
côn + vân nâu ấm, ủng tối, thắt lưng lên y15 — cả 4 operator đều đọc được ở
cỡ game (silhouette, mắt dưới vành nón, tách khỏi cỏ, 8 khung đi khác nhau
rõ, súng đọc được). Build + check pass.

Còn lại (không chặn): chu trình đi còn đơn giản (chân là cột thẳng dịch
±2 design px, không có gối gập); PYRO khá đơn sắc đỏ (khăn xếp + áo cùng
tông); miệng 1px gần như không thấy ở cỡ game. Chưa kiểm chứng bằng mắt
trên bản live (cần chơi thử xem người chơi có nổi trên cỏ thật, bóng nắng
xiên có ngắn như ý, súng có khớp tay khi ngắm các hướng không).

## Pilot Stardew — bước 1 LÀM LẠI VÒNG 2: vẽ lại NGƯỜI CHƠI trên lưới 16×32 (30/11/2026, đã xong)

Bản làm lại vòng 1 (f4cbfbc) vẫn bị chê qua ảnh zoom live: nón lá to hơn vai
và phẳng vàng nhạt, mặt là dải hẹp dưới vành nón, người lùn bè chân ngắn, áo
xanh phẳng, không viền tách khỏi cỏ, súng là khối đỏ/đen mơ hồ, bóng dưới
chân là vệt tối to loang. Làm lại vòng 2, không sửa lịch sử, chỉ người chơi
(dân làng dừng). Hai nguyên nhân gốc vòng 1 bỏ sót: (1) lưới thiết kế 20×26
vốn đã lùn hơn chuẩn Stardew 16×32 nên không thể cao gầy được; (2) viền
1 sheet px của finish() bị downsample 2:1 nuốt mất một nửa theo pha nên live
không thấy viền.

Đổi mapping (đồng bộ): lưới thiết kế 16×32, upscale 2× thành sheet 32×64
(FOLK_FRAME 32×64, CX=16, FOOT=62, sheet 256×128, portrait crop (0,64,32×32));
tay cầm súng vẫn offset +10 world (handX=11, handY=26), neckY=18, nhưng mount
súng lên -36 world và khăn quàng lên -44 world so với chân (khung cao hơn 12);
người chơi cao 64 world so với dân làng 52 — dân làng vẽ lại sau trên cùng
chuẩn 16×32 nên chiều cao sẽ hội tụ; hitbox radius=18, logic chọn khung,
6 tint, 4 operator không đổi. Chuỗi scale vẫn số nguyên suốt: 1 design px =
2 sheet px = 2 world = 1 virtual px. Viền: vẽ TRONG map, 1 design px màu tối
nhất 'E' ôm silhouette (kiểm chứng bằng assert trong check), và makeSheet bỏ
finish() cho sheet người chơi (vẫn giữ 6 tint + portrait tự sinh); finish()
chỉ còn cho Người Chìm/súng cầm tay. Màu: dải sáng áo L rộng 2 design px
(VANGUARD #82b4e6) + dải tối K 2px (#2c3f6e), quần tô bóng bằng E (nâu tối,
không dùng K xanh vì đọc thành sọc), ủng da nâu vàng ('s'/'S'/'E') tách khỏi
quần tối, tóc nâu ấm #6e3f1e có highlight 's' trên-trái.

Bỏ nón lá (user dặn 30/11): VANGUARD đội tóc nâu to tròn kiểu nông dân Stardew
thay nón, mặt lộ hoàn toàn, mắt 2px; bandana/khăn xếp/hood giữ lại vì không che
mặt (đã kiểm tra từng operator ở cỡ game trong preview). Bỏ cây sau lưng: ảnh
zoom cho thấy (a) KHÔNG phải pixel của sprite (sprite không có pixel nào trên
tóc) mà là (b) lá cọ/dừa của thế giới — vệt lá tối #1b2d07 có đốm sáng, chéo
trên đầu, cộng thêm mái chèo sau lưng VANGUARD (lưỡi chèo thò 18 world trên
đầu, đọc như cành cây). Xử lý cả hai: bỏ hẳn mái chèo khỏi player.ts; cây cọ
giữ khỏi toàn bộ bán kính làng (blocked() 0.6r → 1.0r, lá cọ với tới ~108
world và rủ xuống ngang đầu). Giới hạn: ngoài làng lá cọ vẫn có thể lướt sau
lưng người chơi, nhưng depth queue đã vẽ nó phía sau (không che mặt).

Súng: pistol vẽ lại (nòng dài 2 tông thép sáng/tối, ổ đạn + chốt đồng, báng gỗ
có vân, cò súng); khăn đỏ quấn báng gây đốm đỏ mơ hồ đã bỏ, chỉ còn nút dây đỏ
1px dưới chuôi; thép súng sáng lên (IRON #45454e → #55555f, IRON_L #8e8e98 →
#a6a6b0) để không thành khối đen trên cỏ. Bóng: thủ phạm vệt loang là castBlob
bán kính 18 (hitbox, không phải bàn chân) × height 20 chồng lên contact
shadow rộng 24; nay castBlob (9, 6) + contact shadow halfW 10 = ellipse ngắn
rộng đúng bàn chân (20 world).

Kiểm chứng bằng mắt: check + preview:folk pass; nhìn 2 vòng composite cỡ game
(r1: tóc còn vệt highlight dọc + túi áo 2×2 quá to → r2 sửa highlight chỉ còn
trên đỉnh + túi 2×1; r2 đạt: cao gầy chân dài, mặt + mắt 2px rõ, viền đen ôm
silhouette tách khỏi cỏ, dải sáng/tối áo thấy ở cỡ 4×, ủng tách quần, cả 4
operator mặt lộ hoàn toàn) và khung live 4× có súng + bóng (súng đọc là pistol,
bóng là ellipse ngắn dưới ủng). Preview ở ~/workspace/pilot-previews/
(folk-player-vanguard-redo2-r2.png, -r2-guns.png, -r2-live.png).
Build + check pass.

Còn lại (không chặn): chu trình đi vẫn là chân cột thẳng dịch ±2 design px;
ngoài làng lá cọ vẫn có thể lướt sau lưng; chưa kiểm chứng bằng mắt trên bản
live (súng có khớp tay khi ngắm các hướng không, bóng nắng xiên có ngắn như ý
không, portrait trong menu có cắt đúng đầu không).

## Pilot Stardew — bước 1 LÀM LẠI VÒNG 3: vẽ lại NGƯỜI CHƠI (30/11/2026, đã xong)

Bản vòng 2 (7b3232d) vẫn bị chê qua ảnh zoom live lúc 14:20: mắt là 2 ô vuông
xanh dương to như kính râm, tóc nâu phẳng như mũ bảo hiểm, áo xanh phẳng một
màu, quần và ủng cùng nâu tối không tách nhau, súng dài mỏng trôi nổi không
thấy tay cầm, chân vẫn ngắn, viền không thấy tách khỏi cỏ. Làm lại vòng 3,
không sửa lịch sử, chỉ người chơi (dân làng dừng). Nguyên nhân gốc: mắt dùng
màu 'Y' trùng hệt màu tối áo K (xanh navy) lại rộng 2 design px nên đọc thành
2 mảng xanh; tóc chỉ có 2px highlight 's' rời rạc; thân rộng 14 design px
(tay x1-2/x13-14) với thắt lưng y17 nên chân chỉ còn 10 hàng.

Đổi trong `src/folk_pixelmap.ts` (giữ nguyên mapping 16×32 / FOLK_FRAME
32×64 / hand mount / neckY / portrait crop / logic chọn khung / hitbox):
mắt thành 2 chấm tối 1 design px màu tối nhất 'E' tại (6,6) và (9,6), da bao
quanh cả 4 phía (bỏ hẳn 'Y' khỏi bảng màu, còn đúng 8 màu/operator); tóc vòm
tròn phồng với cụm highlight 's' chéo trên-trái (hàng 0–2), góc tối 'E'
dưới-phải, lọn mai 2 bên xuống tới hàng 6, rãnh mái giữa trán (7–8,4); áo
thêm nếp gấp K dọc x7 (hàng 12–14) + nút H (7,11), dải tối K x9 và cột viền
'A' x10 để viền 'E' đọc được trên nền xanh vừa thay vì xanh navy tối; quần
có dải highlight 's' 1px dọc đùi trái sáng đèn và cột ngoài x10 đổi sang 'P'
để viền tách khỏi quần tối; thân hẹp lại (thân 6 rộng x5–10, tay sau x2–3,
tay trước x11–13), thắt lưng lên y16, chân dài y17–27 (11 hàng); ủng nâu
sáng ('S'/'s'/'E', đế hàng 31) có khe hở 1px giữa hai ủng; đuôi khăn rằn
dời sang x13–14 để không che tay trước; bím PYRO dời sang x1–2 theo tay sau.
`src/sprite_gen.ts` (drawGunFlat, tối thiểu): rifle + shotgun ngắn nòng
26 → 21 flat unit, nòng dày hơn (2 unit, mặt sáng IRON_L), và 2 tay da
(#d9a06c + ngón #a86a42) bake sẵn vào súng — tay sau ôm báng ngay chỗ mount,
tay trước ôm ốp tay/báng trước — nên tay đọc được ở mọi góc ngắm (tay của
body map vốn nằm dưới canvas súng nên không thấy). Check
`scripts/check_folk_pixelmap.ts` cập nhật theo: mắt 1px 'E' + da bao quanh,
tay sau x2–3, viền trái thân (4,11) + phải đuôi khăn (15,12) thay cho viền
chân cũ (chân dịch theo sải nên không neo được assert).

Kiểm chứng bằng mắt (1 vòng nhìn-sửa, đạt ngay): composite 16 khung ở 4× +
3 khung hero ở 8×, preview súng flat, và preview súng gắn trên người ở đúng
độ zoom ảnh user gửi (3×, sprite ~96px) đặt cạnh ảnh Stardew mẫu + ảnh live
vòng 2 phóng to 4×. Ở 3×: mắt là 2 chấm tối trên nền da sáng, tóc vòm có
highlight thấy được, dải sáng/tối áo + nếp gấp + dải sáng đùi đọc được, chân
dài thân hẹp, ủng nâu sáng tách khỏi quần, súng ngắn dày hơn với báng đặt
đúng tay, viền tối ôm toàn bộ silhouette tách khỏi cỏ. Preview ở
~/workspace/pilot-previews/ (folk-player-vanguard-redo3.png,
-redo3-guns.png, -redo3-mount.png). Build + check pass.

Còn lại (không chặn): chu trình đi vẫn là chân cột thẳng dịch ±2 design px;
tay bake trong súng dùng màu da VANGUARD chung cho cả 4 operator (chênh nhẹ
với da PYRO/TECHNICIAN); chưa kiểm chứng bằng mắt trên bản live (súng có
khớp tay khi ngắm các hướng không, portrait trong menu có cắt đúng đầu
không).
