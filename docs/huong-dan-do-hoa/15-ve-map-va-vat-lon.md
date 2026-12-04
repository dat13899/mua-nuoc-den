← [Mục 14](14-tich-hop-vao-game.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 16 →](16-lien-quan.md)

# 15. Vẽ map và vật thể lớn (nền, công trình, cây, ghe, cầu)

Nhân vật đã được hướng dẫn ở [mục 13](13-thiet-ke-nhan-vat-co-gu.md)–[14](14-tich-hop-vao-game.md). Phần này là cho **thế giới**: nền đất, nước, công trình và đồ vật trong làng. Lần phóng ảnh 4 lần quanh cái giếng (4/12/2026) cho thấy đồ vật nhỏ đã tạm ổn, còn hai thứ làm cảnh xấu là **nền đất toàn dither nâu** và **dân làng vẽ khối to**. Mục này sửa đúng hai thứ đó.

> **Lưu ý về con số.** Các ngưỡng trong mục này (số vật nổi, khoảng trống 60 đơn vị, mật độ vi mô 1/400–600, mảnh nền nướng < 30 ms, nền ≤ 70 MB) là **mốc đề xuất, chưa đo trên game**. Người làm đầu tiên phải đo rồi sửa số trong bảng cho khớp thực tế, đừng coi là sự thật.

## 15.1 Quy tắc mật độ: khung tối thiểu 64, vật lớn thì khung lớn (R15)

Nhân vật cao 52 đơn vị được vẽ bằng 52 điểm ảnh, nên một cái mũi, một nút áo chiếm vài điểm. Một cái nhà 124 đơn vị mà vẽ bằng 62 khối to thì mỗi cái cửa sổ chỉ còn 2–3 khối, trông thô gấp đôi người đứng cạnh. Quy tắc:

1. **Mật độ chi tiết là hằng số: 1 điểm ảnh = 1 đơn vị thế giới cho mọi thứ.** Vật lớn gấp đôi thì có gấp đôi số điểm mỗi chiều, tức là nhiều chi tiết gấp bốn lần, không phải cùng chi tiết phóng to.
2. **Khung vẽ tối thiểu 64×64**, kể cả cho một cái lu hay cây cọc. Vật nhỏ nằm giữa đáy khung, chừa lề trống 2–4 điểm.
3. **Khung bằng cỡ thật làm tròn lên bội của 32:** 64, 96, 128, 160, 192, 256. Đừng vẽ 130×110 lẻ: khó xếp biến thể, khó bake, khó kiểm.
4. **Ngân sách chi tiết (ít nhất, để không bị trống):**

| Vật | Cỡ thật | Khung | Chi tiết tối thiểu |
|---|---|---|---|
| Lu, giỏ, cọc, bàn nhỏ | 20–48 | 64 | 3 tông + 1 điểm sáng + 1 vết bẩn hoặc mẻ |
| Giếng, chuồng heo, lò, ban thờ | 48–90 | 96 | vật liệu có vân, 2 loại phụ kiện, rêu hoặc bẩn ở chân, dây hoặc đinh |
| Cây ăn trái, bụi dừa nước, hàng rào dài | 80–140 | 128 | tán chia ≥ 3 cụm sáng/tối, thân có vân và rễ nổi, 5–10 lá hoặc quả rời |
| Nhà sàn, miếu, kho lúa | 124–200 | 160–256 (cỡ thật + lề, làm tròn lên bội của 32) | mái có hàng lợp riêng, ≥ 3 loại chi tiết tường (ván, cửa, cửa sổ), cột sàn, bậc thang, đồ treo, vết ẩm và rêu |
| Ghe, cầu, xác tàu | 150–300 | 192–256 | khung sườn, ván ghép, dây neo, mái chèo, bóng đổ nước, mòn và rêu |

5. **Chia lớp khi vật vượt 128.** Nhà hay cầu cắt thành các phần Y-sort riêng (chân và sàn, thân, mái, vật treo) để người đi vòng ra sau được. Mỗi phần vẫn dùng chung bảng màu.
6. **Vật lớn đừng nướng một lần cho cả ván nếu có biến thể theo trạng thái.** Nướng theo phần và tổ hợp trạng thái, đưa trạng thái đã lượng tử vào key (như `well|covered|tip`).

## 15.1b Vẽ vật lớn bằng `bake` (đa số đồ trên map là bake, không phải PNG)

Đồ trong làng, cây, thú, bẫy nằm trong `village_props.ts`, `plant_sprites.ts`, `critter_sprites.ts`, `trap_sprites.ts`... và dùng `bake(key, w, h, ax, ay, draw)` của `sprite_kit.ts`. Chúng không đi theo bảng sheet ở [mục 4](04-cau-truc-sprite-sheet.md).

**Cái bẫy:** nhiều hàm hiện viết `p.zoom(2)` rồi vẽ ở toạ độ "logic". `zoom(2)` nhân đôi toạ độ, nên vật vẫn hiện đúng cỡ, nhưng mỗi nét vẽ thành khối 2×2: chi tiết ở 2 đơn vị mỗi điểm ảnh, vẫn thô hơn nhân vật. Cái giếng ở `drawWell` là ví dụ: đã đủ gạch, rêu, ánh nước nhưng vẫn "khối".

Cách vẽ đúng chuẩn [R15](02-quy-tac-vang.md):

1. **Không dùng `zoom(2)`** (hoặc `zoom(1)`). Buffer `w × h` bằng cỡ thật theo đơn vị (khung tối thiểu 64×64, vật lớn thì 96/128/192/256).
2. **Gọi `blit(ctx, b, x, y, flip, 1)`** (tham số cuối là 1: một điểm buffer = một đơn vị thế giới). Neo `(ax, ay)` tính bằng điểm buffer, là điểm chân giữa đáy.
3. **Mọi toạ độ là số nguyên**, không `5.5`, không nửa điểm. Mỗi lệnh `px` là một điểm thật.
4. **Đưa khung hoạt ảnh và trạng thái đã lượng tử vào `key`** (`well|covered|tip`). Không bao giờ đưa thời gian thô hay độ đung đưa chưa làm tròn vào key, vì `bakeCache` không có giới hạn và sẽ phình bộ nhớ.
5. **`finish()` tự thêm** viền, rim sáng trên-trái, bóng dưới-phải và một dải tạo khối chấm điểm ở hai bên (`sprite_kit.ts`). Đừng vẽ lại các thứ đó bằng tay; vẽ khối chính rồi chi tiết, để `finish()` lo mép.
6. **Bóng chân và FX không bake:** dùng `footShadow` trước khi `blit`, còn lửa, khói, đung đưa vẽ trực tiếp sau ([R9](02-quy-tac-vang.md)).
7. **Màu dùng `shade(c, f)`**, không dùng `sh()` ở các file nằm trong danh sách của `audit_palette`.
8. Chạy `npm run build` (strict, biến thừa báo lỗi) và `npx tsx scripts/audit_palette.ts`.

## 15.2 Nền đất, bùn, cỏ, nước (`DeltaWorld.paintFloor`)

Hiện tại `paintFloor` vẽ ở 2 đơn vị mỗi điểm ảnh (`vw = W/2`), dùng dither Bayer 4×4 và nhiễu giá trị cho gần như mọi vùng. Hướng nâng cấp:

1. **Nâng lên 1 đơn vị mỗi điểm ảnh** (`vw = W`, `vh = H`). Thế giới 4800×3600 là 17,3 triệu điểm ảnh, khoảng 69 MB nếu giữ một canvas. Cắt thành các mảnh 512×512 và nướng lười (chỉ nướng mảnh nào lần đầu vào tầm nhìn, bỏ mảnh ở xa) để giữ bộ nhớ và thời gian tải.
2. **Ba tầng chi tiết, mỗi tầng một tần số:**
   - *Vĩ mô* (nhiễu tần số thấp, chu kỳ 200–400 đơn vị): đổi sắc nhẹ giữa các mảng đất. Chỉ lệch 2–4% độ sáng. Đây là thứ cho cảnh cảm giác "đất rộng", không phải dither.
   - *Trung* (mảng 20–60 đơn vị): vũng ẩm, vệt cỏ, vệt bánh xe và dấu chân. Dùng đường nét có chủ ý hơn là nhiễu.
   - *Vi mô* (1–3 điểm ảnh): đá, cỏ con, mảnh vỏ, lá rụng. **Rải thưa: tối đa 1 mảnh vi mô mỗi 400–600 điểm ảnh nền.** Tuyệt đối không phủ đều.
3. **Dither chỉ dùng ở vùng chuyển tiếp** (bùn → đất khô, cỏ → đất, mép nước), rộng 3–6 điểm ảnh và theo hướng thoải của địa hình. Mảng lớn thì tô phẳng 2–3 tông gần nhau. Dither phủ khắp là nguyên nhân khiến mắt không có chỗ nghỉ và nhân vật chìm đi.
4. **Bảng màu nền: 3–4 tông cho mỗi loại, độ bão hoà thấp hơn đồ vật 15–25%.** Giữ độ chênh sáng giữa hai tông liền kề ≤ 8%. Nhờ đó nhân vật và đồ tương tác (đã tươi hơn một bậc) tự nổi lên ([R8](02-quy-tac-vang.md)). **Màu nền hiện viết cứng trong `paintFloor` (các mảng `MUD`, `GRASS`, `YARD`, `PATH`...).** `scripts/audit_palette.ts` đếm số màu riêng trong cả `src/` và báo FAIL khi vượt trần `MAX_DISTINCT` (nay 2358, "mỗi pass không được tăng"). Vì vậy: **đổi giá trị của các tông đang có, không thêm màu mới**; chạy `npx tsx scripts/audit_palette.ts` sau mỗi lần sửa. Chỉ khi thật cần màu mới thì mới hạ bớt màu thừa chỗ khác hoặc nâng trần có ghi lý do trong commit.
5. **Mép đất–nước phải có chuỗi:** đất khô → đất ẩm sậm hơn 1 bậc (2–3 điểm) → vệt bọt hoặc sỏi (1–2 điểm) → nước nông trong → nước sâu. Chuỗi này đọc được là bờ, cho cảm giác thủy triều.
6. **Đường làng và lối mòn:** viền lõm nhẹ (tông tối 1 điểm ở hai bên), giữa mòn sáng hơn, lấm tấm đá. Chỗ rẽ và chỗ giao có lõm tròn. Đừng vẽ băng sọc đều.
7. **Không lặp lại thấy được.** Nếu dùng mảnh ghép có sẵn thì mỗi loại phải có ≥ 8 biến thể và xoay vòng theo hash vị trí, không theo lưới đều.

## 15.3 Bố cục và độ đọc của cảnh (mỗi màn 960×540)

1. **Ba tầng tương phản.** Nền (đất, nước, cỏ) trầm, bão hoà thấp. Đồ trang trí (cây, hàng rào, nhà) trung bình. Đồ tương tác và nhân vật tươi nhất và có viền rõ nhất. Nhìn mờ mắt phải còn thấy nhân vật và đồ làm được trước tiên.
2. **Một điểm nhấn mỗi khoảnh cảnh.** Mỗi vùng 400×300 đơn vị chỉ nên có một thứ lớn nổi bật (giếng, miếu, cây đa). Đừng rải bảy thứ cùng độ nổi.
3. **Chừa khoảng trống.** Giữa các vật tương tác phải có ít nhất 60 đơn vị đất trống. Màn hình hiện nay đông nên khó đọc: thêm đồ thì phải bớt chỗ khác.
4. **Giữ nhịp màu theo vùng:** làng khô ấm (vàng đất, nâu gỗ), ven sông xanh lạnh, ruộng xanh tươi hơn, khu ngập xám lục. Chuyển vùng bằng 20–40 đơn vị pha trộn, không đổi đột ngột.
5. **Ban đêm.** Màu nền giảm sáng cùng tỉ lệ nên quan hệ ba tầng vẫn còn. Đồ tương tác có nguồn sáng riêng (đèn, than, nhang) bằng `fx`, không để chìm theo bóng tối.

## 15.4 Quy trình vẽ một vật lớn

1. **Silhouette và khung** (mục 15.1): vẽ bóng đặc, so với nhân vật 52 đơn vị đặt cạnh. Kiểm có đọc ra trong 0,3 giây.
2. **Khối lớn ba tông**, hướng sáng trên-trái ([R5](02-quy-tac-vang.md)). Mái, tường, sàn, cột mỗi thứ một ramp.
3. **Chi tiết theo ngân sách** của bảng 15.1, vẽ từ lớn đến nhỏ. Khi đủ ngân sách thì **dừng**, chi tiết thừa làm rối.
4. **Chi tiết kể chuyện:** vết ẩm dưới mái, lá rụng trên mái, mảnh ván thay màu khác, dây phơi đồ. Mỗi vật 2–3 cái, không hơn.
5. **Đặt cạnh nhân vật và đồ nhỏ trong game** (không chỉ nhìn PNG), cắt ảnh từ `sceneCanvas` phóng 4 lần, như cách đã làm quanh giếng.
6. **Chia lớp Y-sort** nếu vượt 128, kiểm người đi vòng sau.

## 15.5 Kiểm tra cho map (bắt buộc, có ảnh)

**Hiện chưa có công cụ tự động cho nền và tile** (`check_sheet.cjs` chỉ chấm sheet nhân vật). Các dòng dưới đây làm bằng tay: chụp từ `sceneCanvas`, phóng 4 lần như cách đã làm quanh giếng, rồi đo bằng mắt và console. Việc đầu tiên đáng làm là viết `scripts/check_floor.cjs` để đếm tỉ lệ điểm dither, số màu và độ chênh sáng giữa hai tông liền kề trên một mảnh nền; xem 15.7.

| Hạng mục | Cách kiểm | Đạt khi |
|---|---|---|
| Mật độ | `check_sheet.cjs` cho từng sheet, `art_as_shown.cjs` với đúng `drawnWorldW` | tỉ lệ 1, không điểm ảnh bán trong suốt |
| Nền không lặp | chụp 6 điểm cách xa nhau, phóng 4 lần | không thấy hoa văn lặp, không đường nối mảnh |
| Đọc được | chụp 3 vùng (làng, ven sông, ruộng) lúc 12:00 và 21:00 | nhân vật và đồ tương tác nhận ra trong 0,3 giây khi mờ mắt |
| Mép nước | chụp khi triều thấp, giữa, cao | chuỗi đất → ẩm → bọt → nước thấy rõ ở cả ba |
| Số đồ vật | đếm đồ tương tác trong một màn | ≤ 10 vật nổi, còn khoảng trống 60 đơn vị giữa chúng |
| Hiệu năng | `g.render()` lặp 200 lần, đo mảnh nền nướng lần đầu | ≈ 7 ms mỗi khung, mảnh 512×512 nướng < 30 ms |
| Bộ nhớ | đếm `bakeCache` và canvas nền sau 5 phút chơi | không phình, nền ≤ 70 MB |
| Mọi cỡ cửa sổ, 4 mức Tầm nhìn | chụp 1080p, 720p, 4:3, và cả bốn mức Tầm nhìn | không đường nối, không điểm ảnh lẻ |

## 15.6 Lỗi hay gặp khi vẽ map

| Lỗi | Dấu hiệu | Cách sửa |
|---|---|---|
| Dither phủ khắp | nền nhiễu hạt, nhân vật chìm | dither chỉ ở vùng chuyển tiếp, mảng lớn tô phẳng |
| Mọi thứ cùng độ bão hoà | không có gì nổi, mỏi mắt | nền trầm hơn 15–25%, đồ tương tác tươi hơn |
| Vật lớn vẽ khối to | nhà thô hơn người đứng cạnh | khung lớn theo [R15](02-quy-tac-vang.md), vẽ 1 điểm = 1 đơn vị |
| Chi tiết rải đều | nền như giấy ráp | vi mô thưa 1/400–600, cụm lại ở chỗ có lý do (chân cây, mép nước) |
| Lặp mảnh ghép | thấy ô vuông khi đi xa | ≥ 8 biến thể, chọn theo hash vị trí |
| Mép đất–nước đột ngột | nước như dán lên đất | chuỗi 5 bậc ở 15.2 mục 5 |
| Quá đông vật | không biết bấm cái nào | bớt vật, chừa khoảng 60 đơn vị |
| Vật lớn không Y-sort theo phần | nhân vật đi sau nhà vẫn đè lên mái | chia lớp ở 15.1 mục 5 |

## 15.7 Việc phải làm để đưa hướng dẫn này vào game (chưa làm)

1. Nâng `paintFloor` lên 1 đơn vị mỗi điểm ảnh, nướng theo mảnh 512×512, bỏ dither phủ khắp.
2. Vẽ lại dân làng, lính gác theo [mục 13](13-thiet-ke-nhan-vat-co-gu.md)–[14](14-tich-hop-vao-game.md) (đang lệch 64/52).
3. Rà từng vật lớn hiện có theo bảng ngân sách 15.1, nâng khung nơi thiếu.
4. Giảm bão hoà bảng màu nền, tăng bão hoà đồ tương tác (chỉ đổi giá trị tông đang có, mục 15.2 điểm 4), đo lại bằng ảnh 15.5.
5. Viết `scripts/check_floor.cjs` (đếm tỉ lệ dither, số màu, chênh sáng giữa hai tông liền kề trên một mảnh nền) và đo thật để chốt các ngưỡng ở lưu ý đầu mục.
6. Đổi các hàm `draw*` hiện dùng `zoom(2)` sang vẽ 1 điểm = 1 đơn vị theo 15.1b, bắt đầu từ vật lớn và vật to trong làng.

## 15.8 Mẫu giao việc vẽ map cho Muse AI

Dán nguyên đoạn dưới đây, thay phần trong ngoặc:

```text
Vẽ [tên vật hoặc vùng nền] theo mục 15 (map và vật lớn), [mục 2 (quy tắc vàng)](02-quy-tac-vang.md) và [mục 14 (tích hợp)](14-tich-hop-vao-game.md).

Bắt buộc, theo thứ tự:
0. Viết trước (≤ 8 dòng): vật hoặc vùng là gì, cỡ thật (đơn vị), tính cách một câu, 3 tông chính + 1 điểm nhấn (nền thì không điểm nhấn), 3 ảnh tham chiếu. Người dùng duyệt.
1. Cỡ: 1 điểm ảnh = 1 đơn vị thế giới. Khung tối thiểu 64x64; vật lớn thì 96/128/192/256 theo bảng 15.1. KHÔNG vẽ khối 2x2, KHÔNG zoom(2).
2. Silhouette đặc đặt cạnh nhân vật 52 đơn vị: nhận ra trong 0,3 giây.
3. Vật: 3 tông mỗi vật liệu, ánh sáng trên-trái, đủ ngân sách chi tiết ở 15.1 rồi DỪNG. Nền: ba tầng chi tiết (15.2), dither chỉ ở vùng chuyển tiếp, màu trầm hơn đồ vật 15-25%.
4. Dùng bake (15.1b) hoặc sheet PNG; không đưa thời gian thô vào key; chỉ đổi giá trị màu đang có, không thêm màu mới.
5. Chạy: npm run build, npx tsx scripts/audit_palette.ts (không FAIL); nếu là sheet PNG thì check_sheet.cjs và art_as_shown.cjs (PASS).
6. Chụp ảnh trong game cắt từ sceneCanvas, phóng 4 lần: ban ngày 12:00, đêm 21:00, triều thấp và cao, cạnh nhân vật và dân làng; lưu vào docs/art_tests/[tên]/.
7. Dừng và để người dùng xem ảnh. Chưa được báo xong, chưa được nói "đẹp".

Không được: bake bóng chân hay FX, phủ dither khắp nền, rải vi chi tiết đều, đổi SCENE_MUL, tự khen đã đẹp.
```
