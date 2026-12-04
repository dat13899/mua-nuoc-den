# Mùa Nước Đen

Game bắn súng sinh tồn pixel nhìn từ trên xuống, lấy bối cảnh một làng ngập nước ở miền Tây. Ban ngày nước ròng thì đi khám phá, ban đêm thì giữ làng trước Người Chìm. Toàn bộ âm thanh và phần lớn hình ảnh được tạo bằng code (TypeScript + Vite, không dùng engine).

- Chơi: https://game.btdat.io.vn/ (mỗi lần push lên `master` sẽ tự deploy)
- Tiến độ và việc cần làm tiếp: [docs/PROGRESS.md](docs/PROGRESS.md)
- Cấu trúc code và quy tắc làm việc: [CLAUDE.md](CLAUDE.md)
- **Đồ họa: đọc mục "Hướng dẫn đồ họa" bên dưới trước khi vẽ hoặc sửa bất cứ hình nào.**

## Chạy

```powershell
npm install
npm run dev          # http://localhost:3000
npm run build        # kiểm tra kiểu (strict) và đóng gói vào dist/
npm run check:fast   # các bài tự kiểm tra logic trong scripts/
```

---

# Hướng dẫn đồ họa

Dành cho người và AI (Muse AI) vẽ nhân vật, NPC, Người Chìm (zombie) và POI / đồ vật bằng sprite sheet. Mục tiêu của tài liệu này: **làm cho hình vẽ ra trông đúng như người vẽ muốn, ngay trong game**, không chỉ trong file PNG.

## 0. Tóm tắt 1 phút

**Quyết định đã chốt (4/12/2026): hướng B.** Cảnh game dựng ở **960×540** (hằng `SCENE_MUL = 2` trong `src/camera.ts`; cửa sổ 4:3 thì 720×540). **1 điểm ảnh của cảnh = 1 đơn vị thế giới**, nên sprite vẽ ở 1 điểm ảnh = 1 đơn vị hiện ra **đúng từng điểm ảnh**. Màn hình 1080p chia đúng ×2 (mỗi điểm ảnh game thành khối 2×2 trên màn).

1. **Nhân vật vẽ thật trên lưới 64×64**, cao khoảng **52 điểm ảnh**, đầu khoảng 22–24 điểm ảnh. Không còn vẽ 32×32 rồi nhân đôi (hướng A đã bị bỏ). Mắt, khăn, họa tiết 1 điểm ảnh đều hiện rõ.
2. **Chi tiết nhiều không có nghĩa là đẹp.** Đẹp đến từ hình khối dễ đọc, bảng màu có chủ ý, ánh sáng rõ và một điểm nhấn duy nhất. Đọc mục 13 trước khi vẽ.
3. **Mỗi chi tiết ≥ 1 điểm ảnh, mỗi điểm ảnh có chủ đích.** Không có nhiễu, không có điểm mồ côi, không có màu đen tuyền hay trắng tuyền.
4. **Chưa có ảnh chụp trong game thì chưa phải là xong.** File PNG đẹp chưa nói lên gì. Quy trình tích hợp và kiểm tra ở mục 14 là **bắt buộc**.
5. Hai công cụ bắt buộc chạy: `node scripts/check_sheet.cjs <sheet.json> [cao]` (cấu trúc sheet) và `node scripts/art_as_shown.cjs ...` (mật độ). Báo `FAIL` thì sửa, không bàn cãi.
6. **Cái còn thô là thế giới, không phải nhân vật:** nền, tile, cỏ, nước vẽ ở 2 đơn vị/điểm ảnh nên chunky hơn nhân vật. Nhân vật phải **nổi lên** khỏi nền nhờ tương phản (R8), không được hoà vào nền.

## 1. Vì sao hình vẽ từng xấu dần (bài học, vẫn còn đúng)

### 1.1 Cơ chế

- Trước ngày 4/12/2026, cảnh vẽ vào khung **360×270** (1 điểm ảnh khung = 2 đơn vị thế giới), còn sprite thì vẽ ở **1 điểm ảnh = 1 đơn vị**. Khi đưa vào khung, mỗi khối 2×2 của hình gốc chỉ giữ 1 điểm ảnh (canvas thu nhỏ "láng giềng gần nhất"), bỏ 3. Mắt, điểm sáng, viền mảnh, răng, hoa văn 1 điểm ảnh biến mất hoặc vỡ thành nhiễu.
- Đó là lý do mọi lần "x2 thêm chi tiết" đều phí công: hình đẹp trong PNG nhưng game bỏ 3/4 điểm ảnh.
- **Đã sửa gốc bằng hướng B.** Nay cảnh là 1 điểm ảnh = 1 đơn vị và sprite 64×64 hiện nguyên vẹn. Quy tắc gốc vẫn giữ nguyên: **mật độ vẽ = mật độ hiển thị.** Nếu sau này ai đổi lại `SCENE_MUL` hay `pixelScale` thì mọi bảng cỡ trong tài liệu này phải tính lại.

### 1.2 Bằng chứng cũ (đo trong game trước khi sửa, khối 2×2 chứa chi tiết sẽ bị bỏ)

| Tài sản | Trước (khung 360×270) | Nay (khung 960×540) |
|---|---|---|
| hero v11 (`hero_v11.png`) | 85% bị bỏ | **1:1, không mất** |
| zombie Walker, Tank, Runner | 67 / 76 / 81% bị bỏ | 1:1 nếu vẽ ở 64 đơn vị |

Ảnh minh hoạ cách đọc (trái = hình gốc, phải = hình game hiển thị): `docs/art_tests/as_shown_v11.png`, `as_shown_zom_walker.png`.

### 1.3 Cái giá của hướng B (cần biết)

- Thế giới vẽ ở 2 đơn vị/điểm ảnh (tile nền, ruộng, cỏ, cây, nhà, nước) **to gấp đôi so với nhân vật**. Người chơi nhìn thấy nhân vật mịn hơn nền. Chấp nhận được, miễn nhân vật nổi. Về lâu dài, vẽ lại nền ở 1 đơn vị/điểm ảnh.
- Số điểm ảnh tăng ×4. Đo trên máy này: 2,6 ms mỗi khung vẽ (JS). Chưa đo máy yếu và điện thoại.
- Cài đặt Tầm nhìn (216–405) đã nhân `SCENE_MUL` nên diện tích thế giới nhìn thấy giữ nguyên.
- Màn không phải 1080 thì hệ số phóng lên màn không nguyên (ví dụ 1440p ×2,67), điểm ảnh hơi không đều. Chơi toàn màn hình 1080p là chuẩn.

## 2. Quy tắc vàng

| # | Quy tắc | Vì sao |
|---|---|---|
| R1 | **Vẽ đúng cỡ hiển thị**: số điểm ảnh sprite = số đơn vị thế giới sprite chiếm (1 điểm = 1 đơn vị). Công thức: `tỉ lệ = drawW / frameW`, phải bằng 1. | Tránh thu phóng làm mất hoặc nhoè điểm ảnh |
| R2 | **Kiểm tra bằng thứ game thực sự hiển thị**, không phải file PNG: `check_sheet.cjs`, `art_as_shown.cjs` và ảnh cắt từ `sceneCanvas` (mục 8, 14). | PNG đẹp ≠ game đẹp |
| R3 | **Mỗi chi tiết ≥ 1 điểm ảnh, không có điểm mồ côi** (điểm đứng lẻ không dính điểm nào, trừ lấp lánh có chủ ý). | Nhiễu |
| R4 | **Silhouette trước, chi tiết sau.** Tô đặc một màu, thu nhỏ còn 24 điểm ảnh: phải nhận ra là gì trong 0,3 giây. | Cảnh đông, người chơi không có thời gian ngắm |
| R5 | **Một hướng sáng: trên-trái.** Mỗi vật liệu 4 tông (tối / giữa / sáng / điểm sáng), đổi **sắc** theo tông (sáng ngả ấm, tối ngả lạnh), rim light ở mép trên-trái, thêm ánh phản chiếu nước lạnh nhẹ ở mép dưới-phải. | Cho khối và chiều sâu |
| R6 | **Viền chọn lọc (sel-out):** viền ngoài dùng tông tối nhất của chính vật liệu (không đen tuyền), viền trong dùng tông tối vừa, chỗ đón sáng bỏ viền. Nền, nước, tile không có viền. | Tách nhân vật khỏi nền mà không nặng nề |
| R7 | **Bảng màu có chủ ý:** mỗi nhân vật 24–40 màu (tối đa 64), chia theo vật liệu. Lấy từ `src/style_ref.ts`, `SHADE_TABLE`; `scripts/audit_palette.ts` khoá số màu. Muốn thêm màu: khai báo vào bảng. | Thống nhất, tránh vá víu |
| R8 | **Tương phản: nhân vật và quái là thứ nổi nhất trên màn hình.** Nền chìm hơn, đồ trang trí nhạt hơn. Ban đêm game tối đi nhiều, nên cần mảng sáng riêng (mặt, khăn, mắt phát sáng). | Đọc được cả ngày lẫn đêm |
| R9 | **Không bake bóng chân và hiệu ứng** (lửa, chớp nòng, vệt chém, máu bắn). Game tự vẽ bóng (`footShadow`) và FX. Điểm phát sáng (mắt, than, nến) đánh dấu bằng `fx` để không bị viền. | Linh hoạt, không bị vẽ đôi |
| R10 | **Mọi khung cùng cỡ, chân đứng đúng một điểm neo.** Không có nét nào chạm mép khung. | Khi đổi khung người không bị trượt, không bị cắt |
| R11 | **Vẽ cả một đợt biến thể cùng lúc, xếp cạnh nhau** (6 kiểu nhà, 8 POI, 20 zombie). | Tránh lệch phong cách |
| R12 | **Người duyệt cuối là người dùng**, nhìn ảnh chụp trong game. AI không tự chấm "đẹp". | AI chấm đúng kỹ thuật nhưng không chấm được cảm xúc |
| R13 | **Có tham chiếu trước khi vẽ:** một bảng 3–5 ảnh tham chiếu (phong cách, dáng, màu) và một câu mô tả tính cách nhân vật. Không có thì không vẽ. | Gu thẩm mĩ cần đích đến; vẽ không đích sẽ ra "trung bình" |
| R14 | **Một điểm nhấn màu bão hoà duy nhất** (≤ 10% diện tích), phần còn lại giảm bão hoà. | Nhân vật có bản sắc và nổi lên khỏi nền |
| R15 | **Khung vẽ tối thiểu 64 điểm ảnh; vật càng lớn khung càng cao** (128, 192, 256...) vẫn ở 1 điểm = 1 đơn vị, để mật độ chi tiết trên mỗi đơn vị diện tích không đổi. Không bao giờ vẽ vật lớn bằng khối to hơn. Chi tiết ở mục 15. | Vật lớn mà ít điểm ảnh thì trông trống, thô, lệch hẳn nhân vật |

## 3. Cỡ chuẩn (hướng B: 1 điểm ảnh = 1 đơn vị thế giới)

Đổi đơn vị: **khung vẽ = khung lưu = số đơn vị game vẽ ra.** Sheet vẽ ở độ phân giải thật, không còn khối 2×2.

| Loại | Chiều cao ngoài game | Khung (PNG) | Điểm neo (x, y) | Ghi chú |
|---|---|---|---|---|
| Hero | **~52 điểm ảnh** (đỉnh đầu y≈9, chân y≈61) | 64×64 | (32, 61) | đầu 22–24 điểm ảnh (chibi) |
| NPC người lớn | ~52 | 64×64 | (32, 61) | thấp hơn hero 2–4 điểm ảnh, kém nổi hơn |
| NPC trẻ em | ~38 | 64×64 | (32, 61) | đầu to hơn |
| Người Chìm thường | ~50 | 64×64 | (32, 61) | |
| Người Chìm to (Tank, Charger) | ~64 | 80×80 | (40, 77) | |
| Boss | tuỳ boss (so với `bossDrawScale`) | 128×128 (đang dùng) | chân giữa đáy | boss hiện đã vẽ 1:1 |
| Thú nhỏ (gà, vịt, cua...) | 12–24 | 32×32 | giữa đáy | |
| POI / đồ vật nhỏ (< 64) | cỡ thật trong thế giới (đơn vị) | **tối thiểu 64×64** (vật nhỏ hơn vẫn đặt trong khung 64, chừa lề) | giữa đáy | |
| Vật lớn (nhà, cây to, ghe, cầu, miếu) | cỡ thật (80–300 đơn vị) | **khung bằng cỡ thật + lề**: 128 / 192 / 256 | giữa đáy | cùng mật độ chi tiết như nhân vật, xem mục 15 |

Quy chiếu tỉ lệ để mọi thứ đặt cạnh nhau hợp lý: **người lớn ~52 đơn vị, trẻ em ~38, cửa nhà 28×60, mặt tiền nhà sàn 124.**

Một sheet **bắt buộc dùng đúng một mật độ** (không trộn khung 1×1 với khối 2×2 trong cùng một sheet).

### Ngoại lệ phải xử lý (nay đang lệch)

- **Dân làng** (`villagers.ts`, `drawPerson`) vẽ ở hệ số 64/52 ≈ 1,23 → điểm ảnh không đều. Phải đưa về 1:1.
- **Lính gác trên tháp** (vẽ 52 đơn vị từ khung 64) → phải 1:1.
- **`fx_campfire`** (64 → 40 đơn vị) và các FX vẽ ở tỉ lệ lẻ → phải 1:1 hoặc 2:1 đúng.
- **Bóng đổ, ánh sáng, nước phản chiếu** dựng ở độ phân giải thấp hơn cảnh (đã đặt ngưỡng nhân `SCENE_MUL`), nên mềm hơn sprite: đúng ý muốn, đừng cố làm sắc.
- **Zombie, NPC** nay hiện 1:1 nhưng được vẽ cho khung 360×270 cũ, nên cần rà từng loại có còn đọc được (mục 11).

## 4. Cấu trúc sprite sheet

### 4.1 Bố cục

- Mỗi thực thể một file PNG trong `public/assets/pixel/`. Tên: `hero_*.png`, `zom_*.png`, `npc_*.png`, `prop_*.png`, `boss_*.png`.
- **Mỗi hàng = một hoạt ảnh của một hướng.** Hàng ngắn để trống phần cuối, không nhét hoạt ảnh khác vào.
- Hướng vẽ: S (nhìn xuống), E (nhìn sang phải), N (nhìn lên). Hướng W lật gương từ E. Người Chìm thường và thú nhỏ chỉ cần E.
- Nền trong suốt. Không bake bóng, không bake FX.

### 4.2 Metadata (`<tên>.json` cạnh PNG)

Mẫu chuẩn là `public/assets/pixel/hero_v11.json`:

```json
{
  "image": "hero_v11.png",
  "frameW": 64, "frameH": 64,
  "anchor": { "x": 32, "y": 61 },
  "directions": ["S", "E", "N"],
  "flipForWest": true,
  "anims": {
    "idle_S":  { "row": 0, "frames": 4, "ms": 180, "loop": true },
    "melee_S": { "row": 15, "frames": 4, "ms": 70, "loop": false, "hitFrame": 2 }
  },
  "points": { "hand": { "S": {"x":28,"y":47} }, "head": {}, "eyes": {} },
  "hitbox": { "x": 15, "y": 8, "w": 34, "h": 55 }
}
```

**Cảnh báo:** game **không đọc file JSON lúc chạy**. Điểm neo, tay cầm súng, cổ (`handX`, `handY`, `neckY`) đang viết cứng trong `finishHeroV11Sheet` (`src/assets.ts`). Đổi sheet thì phải sửa **cả hai nơi**, nếu không súng và khăn sẽ lệch tay.

### 4.3 Hoạt ảnh tối thiểu

| Loại | Bắt buộc | Nên có |
|---|---|---|
| Hero | idle ×4, walk ×8, shoot ×2, hurt ×1, die ×5 (3 hướng) | dash ×3, melee ×4 (khung trúng = 2), wade ×6, throw ×3, interact ×2 |
| NPC | idle ×2, walk ×4 | work ×2–4 (theo nghề), wave ×2, talk ×2, flee ×4 |
| Người Chìm | idle ×2, walk ×2–6, attack (≥ 2 khung báo trước + khung trúng), hurt ×1, die ×5 | emerge ×4, stun ×2, đòn riêng của loại |
| POI | mỗi **trạng thái** là một khung (mục 6.4) | vòng lặp nhỏ 2–4 khung |

Các quy tắc hoạt ảnh:

1. **Báo trước rồi mới đánh.** Mọi đòn của quái có ≥ 2 khung lấy đà trước `hitFrame` để người chơi kịp né.
2. **Chân không trượt.** Nhún, lắc người chỉ dịch phần thân; chân đứng yên trên điểm neo (trừ khi đang lướt hay bị đẩy).
3. **`hurt` chỉ 1 khung.** Chớp trắng và giật lùi do game làm (`tints`).
4. **`die` kết thúc nằm yên**, giữ khung cuối. Game cho tan/chìm sau đó.
5. **Vòng lặp khép kín:** khung cuối nối mượt vào khung đầu.
6. **Nhịp theo tính cách:** người chơi nhanh (60–90 ms/khung), dân làng thong thả (140–400), Người Chìm lê (120–160).
7. **Khung chạm đất của walk** (khung 0 và giữa chu kỳ) là lúc game phát tiếng bước chân và in dấu chân.
8. **Có chuyển động phụ trễ một nhịp:** khăn, tóc, đuôi, túi đung đưa chậm hơn thân. Đây là thứ làm nhân vật "sống".

## 5. Quy trình thiết kế một sprite (9 bước)

Làm theo thứ tự. Không nhảy bước.

1. **Brief một dòng:** là gì, ở đâu, cỡ trong thế giới (đơn vị), có tương tác không, cần những hoạt ảnh nào.
2. **Đo cỡ thật.** Tìm chỗ game vẽ nó (`grep drawSheetFrame` / `blit`), xem `drawW` bằng bao nhiêu đơn vị, rồi tính **khung vẽ** theo mục 3. Ghi lại: "vẽ trên lưới N×N, cao M điểm ảnh".
3. **Silhouette.** Tô đặc một màu trên lưới đó. Cho người khác (hoặc chính mình sau 1 phút) nhìn: nhận ra là gì không? Chưa nhận ra thì sửa hình, **không** cứu bằng tô bóng.
4. **Khối và ánh sáng.** Chia vùng, mỗi vật liệu 3 tông, ánh sáng trên-trái, một điểm rim light. Chỗ nào quan trọng (mặt, tay, vũ khí) cho nhiều điểm ảnh hơn chỗ không quan trọng.
5. **Nhận diện.** Mỗi nhân vật có **một thứ đọc được ở cỡ thật** (khăn rằn, nón lá, cần câu, mái chèo...). Mặt: mắt rõ, có điểm sáng.
6. **Vẽ các khung hoạt ảnh** chính (key pose) trước, rồi mới thêm khung chuyển.
7. **Xuất sheet 64×64 thật** (không khối 2×2), đủ hàng theo JSON.
8. **Kiểm tra tự động:** `node scripts/check_sheet.cjs ...` và `node scripts/art_as_shown.cjs ...` phải `PASS`; `npx tsx scripts/audit_palette.ts`; `npm run build`.
9. **Kiểm tra trong game:** làm đủ ma trận ở **mục 14.3** (giờ, thời tiết, nền, hướng, hoạt ảnh, trang bị, lớp phủ, độ phân giải), lưu ảnh vào `docs/art_tests/`. Đạt rồi mới đưa người dùng duyệt và commit.

### Mẹo vẽ cho đẹp (rút ra từ lần thử hero)

- **Dùng bản đồ điểm ảnh ASCII cho những phần quyết định "hồn" của nhân vật** (mặt, tóc, tay, vũ khí): mỗi ký tự là một điểm ảnh, mỗi chữ cái một màu. Dễ sửa từng điểm, dễ kiểm đối xứng. Thêm `assert` mọi hàng bằng nhau về độ dài.
- **Dùng code (hình chữ nhật, elip) cho phần lặp hoặc đơn giản** (thân, chân, nền). Vẽ cả mặt bằng elip sẽ ra mặt dẹt, mắt lờ mờ: lần thử đầu của hero chính là như vậy.
- **Chibi:** đầu chiếm ~45% chiều cao (22–24 điểm ảnh trên thân 52), thân hẹp hơn đầu, chân ngắn. Mắt 5×6 điểm ảnh (hàng mi đậm, tròng có hai điểm sáng). Chi tiết đầy đủ ở **mục 13**.
- **Mặt đối xứng:** vẽ nửa trái rồi lật, **trừ** chỗ cố ý bất đối xứng (điểm sáng, nút khăn).
- **Tóc theo lọn:** chia 3 tông, mỗi lọn một đường sáng.
- **Đừng dùng ellipse cho thân người.** Dùng khối vuông bo góc 1 điểm ảnh, vai nghiêng, vạt áo loe ở gấu.
- **Đồ cầm tay vẽ tách lớp** nếu đổi theo trạng thái (súng). Gắn qua điểm `hand`.

## 6. Quy tắc riêng từng loại

### 6.1 Nhân vật chính (hero)

- 3 hướng (S, E, N), đủ hoạt ảnh bắt buộc (mục 4.3). Vũ khí do game vẽ qua điểm `hand`, không bake vào sheet.
- Nhân vật đại diện cho người chơi nên **đẹp và dễ nhận nhất trong cảnh**: tông chàm của áo bà ba, khăn rằn đen trắng, mặt sáng.
- Đồ đeo (túi, dao rựa) chỉ vẽ nếu **thật sự là một phần của nhân vật** trong mọi hoạt ảnh. Đồ thay đổi (bó tre, can dầu) do game vẽ phía sau, và phải tắt khi dùng sheet mới (đã có cờ `heroV11` trong `player.ts`; sheet mới phải tự xử lý lớp phủ cũ, xem mục 9).
- Hero là việc làm đầu tiên: vẽ 64×64 thật theo **mục 13** (có gu, nhiều chi tiết, có chiều sâu) rồi tích hợp theo **mục 14**. `docs/art_tests/hero_native.cjs` là bản thử của hướng A cũ (32×32 nhân đôi): chỉ giữ để tham khảo cách dùng bản đồ ASCII và viền, **không dùng làm khuôn cỡ**.
- 3 hướng vẽ riêng (S, E, N), không xoay một hình. Mỗi hướng có chi tiết riêng (N: gáy, nút khăn, lưng áo).

### 6.2 NPC

- **Đám đông** (dân làng đi lại): một hướng E, lật gương, idle ×2 + walk ×4. Mỗi **vai trò** có một món đặc trưng đọc được ở cỡ thật: nón lá (nông dân), lưới (ngư dân), đòn gánh (bán rong), gậy (người già).
- **NPC có thoại** (Bà Ngoại, người lạ, thầy bói): 3 hướng, thêm `talk` và `wave`.
- **Trẻ em** thấp hơn (~38 điểm ảnh, bảng mục 3), đầu to hơn.
- Giữ **4 dáng người** (trẻ, thanh, trung niên, già) và **kho bộ phận** (tóc, mũ, áo, vật cầm) để tổ hợp, đừng vẽ từng người từ đầu.
- Không vẽ NPC đẹp hơn hero: hero luôn nổi nhất trong cảnh.

### 6.3 Người Chìm (zombie)

- **Mỗi loại một silhouette riêng** đọc được ở cỡ thật trong 0,3 giây (to và vai rộng: Tank; gầy dài: Runner; phình bụng: Exploder; thấp bò: Crawler...). Tô đặc một màu và so các loại cạnh nhau: không được trùng.
- **Ghê, không dễ thương.** Da xám xanh, mắt phát sáng (dùng `fx`), nét mặt méo. Dùng cùng khung và neo với hero để đứng cạnh nhau hợp tỉ lệ, nhưng tương phản hơn một bậc về độ tối.
- **Mắt và răng đọc được ở cỡ thật** (đây chính là phần đang bị mất): mắt 2×2 điểm ảnh sáng, hàm có 3–4 điểm ảnh răng.
- Đòn đánh: ≥ 2 khung lấy đà, khung trúng rõ.
- **Affix, relic, chapterSkin** phủ lên bằng sheet riêng **cùng cỡ khung và cùng điểm neo** với sheet gốc. Đổi cỡ khung thì phải đổi cả 56 sheet `affix_*`.
- Bố cục hiện tại: 5 khung (idle ×2, đi ×2, tấn công ×1). Nên thêm hurt, die, emerge như bảng ở mục 4.3.

### 6.4 POI / đồ vật

- **Hình dạng riêng biệt:** mỗi POI một silhouette không trùng với cây, nhà hay đá xung quanh.
- **Chỉ POI bấm được mới có điểm nhấn ấm** (dây đỏ, nến, khoá đồng, ánh lửa). Đồ trang trí thì không. Nhờ vậy người chơi nhìn ra ngay chỗ cần bấm.
- **Mỗi trạng thái là một khung:** lờ (rỗng / có cá), rương (đóng / mở / trống), mộ (thường / đã thắp nhang), cống (đóng / mở), miếu (tắt / thắp), bếp (tắt / cháy).
- **Ánh sáng là lớp riêng:** lửa, nến, đèn vẽ bằng `fx` hoặc quầng sáng sau pass ánh sáng, không bake vào màu vật.
- **Điểm neo ở giữa đáy.** Nước che chân do game cắt bằng mặt nạ nước, đừng vẽ bản "ngập".
- Cỡ lấy theo thế giới, vẽ 1 điểm = 1 đơn vị (R15): thùng dầu ~24 điểm ảnh, rương ~32, miếu 64–96. Khung vẽ tối thiểu 64×64, vật lớn thì khung lớn theo mục 15.1.
- Chi tiết bề mặt hợp với vật: vân gỗ, thớ tre đan, vết rỉ, rêu. **Cũ và có dấu vết sử dụng** là thứ làm đồ vật "sống".

## 7. Thế nào là đạt chuẩn

Một sprite chỉ được coi là xong khi **đạt đủ** các điều sau. Mỗi điều đều kiểm được.

### 7.1 Tự động (không thương lượng)

- [ ] `node scripts/check_sheet.cjs <sheet.json> [cao]` trả `PASS` (không FAIL; mọi WARN có lý do).
- [ ] `node scripts/art_as_shown.cjs <sheet> <fw> <fh> <drawnWorldW>` trả `PASS` (tỉ lệ 1).
- [ ] `npx tsx scripts/audit_palette.ts` không báo thêm màu ngoài bảng.
- [ ] `npm run build` và `npm run check:fast` qua.
- [ ] Mọi khung cùng cỡ, chân đúng điểm neo (chồng các khung lên nhau: chân không trôi).
- [ ] JSON đủ `anchor`, `anims`, `hitFrame` (đòn đánh), `points`, và đã đồng bộ với `src/assets.ts`.

### 7.2 Bằng mắt (có ảnh làm chứng)

- [ ] **Silhouette tô đặc nhận ra được ở cỡ thật** (hình chụp thật, không phóng to).
- [ ] **Ảnh cắt từ `sceneCanvas` ban ngày**: mặt, mắt, vật đặc trưng còn thấy rõ.
- [ ] **Ảnh ban đêm, cạnh đèn lồng**: vẫn nhận ra nhân vật (mảng sáng ở mặt hoặc khăn, mắt quái phát sáng).
- [ ] **Chuyển ảnh sang xám**: nhân vật vẫn nổi hơn nền, quái nổi hơn dân làng.
- [ ] **Đặt cạnh dân làng và Người Chìm**: đúng tỉ lệ (người lớn ~52 đơn vị, cửa 28×60).
- [ ] **Hoạt ảnh**: xem vòng đi, vòng đứng ở tốc độ thật; chân không trượt, khép kín mượt.
- [ ] Lật gương (hướng W) vẫn hợp lý.
- [ ] Hình có "hồn": nhìn là biết nhân vật đang nghĩ gì, đồ vật đã được ai dùng.

### 7.3 Ma trận kiểm trong game

Làm đủ **mục 14.3** (giờ, thời tiết, nền, hướng, hoạt ảnh, trang bị, lớp phủ, độ phân giải, tầm nhìn). Đây là điều kiện để nói "không lỗi hiển thị".

### 7.4 Bằng chứng nộp kèm commit

- Ảnh so sánh trước/sau (cắt từ `sceneCanvas`, cả ngày lẫn đêm) lưu trong `docs/art_tests/`.
- Dòng lệnh `art_as_shown` đã chạy và kết quả.
- **Người dùng xem ảnh và đồng ý** rồi mới thay sheet trong game.

## 8. Công cụ kiểm tra

### 8.1 `scripts/art_as_shown.cjs`

```powershell
node scripts/art_as_shown.cjs <sheet.png> <frameW> <frameH> <drawnWorldW> [col] [row] [zoom] [out.png]
```

- `drawnWorldW`: chiều rộng một khung khi game vẽ, tính bằng đơn vị thế giới. **Tìm ở chỗ gọi vẽ** (ví dụ `drawW` trong `src/zombie.ts` bằng `frameW * (tints ? 1 : 2)`: sheet có `tints` vẽ ở 1 đơn vị/điểm ảnh, tức bị thu nhỏ 2:1).
- Công cụ in tỉ lệ và kết quả `PASS` / `FAIL`, và xuất ảnh: **trái là hình gốc, phải là hình game hiển thị**.
- `PASS` khi tỉ lệ = 1 (hướng B hiện nay). Biến môi trường `UPP` là số đơn vị thế giới trên một điểm ảnh cảnh: mặc định 1 (từ khi `SCENE_MUL = 2`); đặt `UPP=2` để kiểm theo khung cũ.
- Với tỉ lệ 0,5 chỉ `PASS` khi mọi khối 2×2 là một màu; tỉ lệ khác 1 hay 0,5 là `FAIL` (điểm ảnh không đều).

Ví dụ:

```powershell
node scripts/art_as_shown.cjs public/assets/pixel/hero_v11.png 64 64 64 0 0 8 docs/art_tests/as_shown_v11.png      # PASS từ khi SCENE_MUL = 2 (trước đó FAIL 85%)
node scripts/art_as_shown.cjs docs/art_tests/hero_native_sheet.png 64 64 64 0 0 8 docs/art_tests/as_shown_native.png # PASS
```

### 8.2 Xem trong game (ảnh thật)

Dùng bản xem trước của app, trong console trình duyệt:

```js
const g = window.game;
const sc = g.glCompositor.sceneCanvas;           // khung cảnh 960x540 (720x540 nếu 4:3), đúng thứ game hiển thị
// cắt 64x64 quanh người chơi, phóng 7 lần bằng drawImage rồi chụp màn hình
```

- Bắt đầu: `g.startNewRun('VANGUARD','NORMAL')`, đóng các `dialog`, đặt `g.state = 'PLAYING'`.
- Ban ngày: `g.dayCycle.time01 = 0.25`. Ban đêm: `0.7`. Nhớ đặt cả `g.prevDayTime`.
- Màn chào che khung cảnh 10–20 giây sau khi chạy mới. Dùng hành động `wait` của trình duyệt rồi mới chụp.

### 8.3 `scripts/check_sheet.cjs`

```powershell
node scripts/check_sheet.cjs public/assets/pixel/hero_v11.json 52
```

Kiểm cấu trúc sheet (kích thước, khung rỗng, alpha, đen tuyền, chạm mép, chân so với neo, số màu, nhiễu). Bảng đầy đủ ở mục 14.1. Không chấm được "đẹp".

### 8.4 Mẫu sinh sheet

`docs/art_tests/hero_native.cjs`: bản thử hướng A cũ (lưới 32×32, khối 2×2). Còn dùng được **cách làm** (bản đồ ASCII cho mặt, code cho thân, hàm viền tự động, xuất sheet đúng khuôn `hero_v11.json`) nhưng phải đổi sang lưới 64×64 thật và đổi cỡ thân, đầu theo mục 13.

## 9. Lỗi đã gặp, cách tránh

| Lỗi | Biểu hiện | Cách tránh |
|---|---|---|
| **Vẽ gấp đôi mật độ** (sheet 64 cao 52 điểm ảnh, `zoom(2)` + `blit(..., 1)`) | Đẹp trong PNG, nhoè và mất mắt trong game | R1, R2; chạy `art_as_shown` |
| **Lớp phủ cũ chồng lên sheet mới** | Vệt xanh như chiếc lá sau lưng (bó tre cũ vẽ bằng `fillRect`, can dầu, mái chèo) | Rà `Player.gear`, khăn Verlet, `renderGrime`, `renderMood`; tắt hoặc vẽ lại theo sheet mới |
| **Điểm neo, tay cầm viết cứng lệch với sheet mới** | Súng lệch tay | Sửa `finishHeroV11Sheet`, đồng bộ JSON |
| **Bake bóng chân, FX vào sheet** | Bóng đôi, lửa dính vào người | R9 |
| **Màu tối, cùng tông với nền** | Nhân vật chìm vào nền, ban đêm chỉ còn một mảng đen | R8; kiểm bằng ảnh xám và ảnh đêm |
| **Vẽ mặt bằng ellipse** | Mặt dẹt, mắt lờ mờ, không có thần thái | Dùng bản đồ ASCII cho mặt |
| **Chi tiết 0,5 điểm ảnh** | Nhiễu khi hiển thị | R3 |
| **Mỗi người một phong cách** | Lệch nhau giữa các đợt | R11: vẽ cả đợt, xếp chung một ảnh |
| **Đổi `SCENE_MUL` hay `pixelScale` mà không nhân lại ngưỡng chất lượng** | Nước, tia nắng, sao, ánh sáng đổi chất lượng ngoài ý muốn | Mọi ngưỡng tính theo điểm ảnh cảnh phải nhân `SCENE_MUL` (đã làm ở atmosphere, river_backdrop, water_renderer, lighting) |
| **Tích hợp mà không chụp đủ ma trận** | Lỗi lộ ra sau khi lên bản thật (súng lệch tay hướng N, lớp cũ đè, đêm chỉ còn mảng đen) | Mục 14.3: ma trận bắt buộc |
| **Đẹp trên nền xám, chìm trong game** | Nhân vật mất ở nền bùn, nước, ban đêm | Thử trên nền thật (13.5 bước 7) |
| **AI tự khen "đã đẹp"** | Nhiều đợt "x2 xong" mà vẫn xấu | R12: người dùng xem ảnh trong game mới là chuẩn |
| **Zombie không mắt mà đêm vẫn có mắt phát sáng** (BLINDER) | Mâu thuẫn: ban ngày bịt mắt, ban đêm vẽ 2 mắt sáng | Tắt `NIGHT_EYE_COLOR` cho loại không mắt; mắt đêm phải khớp với mặt ban ngày |
| **Đèn pin đêm phẳng trên nước** | Vệt sáng phẳng, không có chiều sâu | Gradient dốc dần + giảm alpha lõi (~-12%); xem ảnh trước/sau rồi quyết có siết thêm không |
| **Thanh máu quái đêm trắng chói như vệt UI** | Nhìn như vệt giao diện, không như máu quái | Giảm alpha (không làm mỏng — check G1-07 khóa dày 4px có chủ ý) |
| **Nhiều nhân vật có tên chung 1 sprite** (7/8 dân tên chung sprite nữ `npc_girl.png`) | Tên nam mang hình nữ trẻ, không nhận ra ai | Mỗi nhân vật có tên phải có sprite riêng (dáng + màu + đạo cụ khác nhau) |

## 10. Giao việc cho Muse AI (mẫu lời nhắc)

Dán nguyên đoạn dưới đây, thay phần trong ngoặc:

```text
Vẽ sprite sheet cho [tên] theo README.md mục 13 (thiết kế) và 14 (tích hợp).

Bắt buộc, theo thứ tự:
0. Viết trước (không quá 10 dòng): tính cách một câu; 3 màu chính + 1 điểm nhấn; một thứ đọc được ở cỡ nhỏ; 3 ảnh tham chiếu và lấy gì từ mỗi ảnh. Đưa người dùng duyệt.
1. Cỡ: game đang vẽ ở 1 điểm ảnh = 1 đơn vị thế giới (cảnh 960x540). Sheet vẽ 64x64 thật, người cao ~52 điểm ảnh, đầu 22-24. KHÔNG vẽ 32x32 rồi nhân đôi. Neo (32, 61).
2. Thumbnail silhouette 24x24 (8-10 phương án), người dùng chọn 2, rồi key pose S 64x64.
3. Mặt bằng bản đồ ASCII (mắt 5x6, hai điểm sáng). Bảng màu 24-40 màu, đổi sắc theo tông, một điểm nhấn <= 10%. Không đen/trắng tuyền, không viền đen dày.
4. Vẽ riêng S, E, N; rồi idle, walk, các hoạt ảnh khác. Chuyển động phụ (khăn, tóc, túi) trễ một nhịp.
5. Chạy: node scripts/check_sheet.cjs <json> 52 (không FAIL) và node scripts/art_as_shown.cjs <sheet> 64 64 64 (PASS).
6. Nối vào game đủ danh sách ở mục 14.2 (assets.ts, player.ts, lớp phủ cũ, súng, chân dung).
7. Chụp đủ ma trận ở mục 14.3 (giờ, thời tiết, nền, hướng, hoạt ảnh, trang bị, độ phân giải), cắt từ sceneCanvas. Lưu vào docs/art_tests/[tên]/.
8. Dừng và để người dùng xem ảnh. Chưa được thay sheet trong game, chưa được báo xong.

Không được: bake bóng chân hay FX, thêm màu ngoài bảng, đổi SCENE_MUL, báo "đẹp" mà không có ảnh trong game.
```

## 11. Các lỗi đồ họa còn lại (kiểm kê ngày 4/12/2026)

Kiểm kê từ code và từ PNG, **làm trước khi chọn hướng B**. Cột "Tỉ lệ" là tỉ lệ ở khung 360×270 cũ. **Sau khi bật `SCENE_MUL = 2` các dòng tỉ lệ 2:1 đã thành 1:1 và hết lỗi mật độ**; chỉ còn lỗi ở những dòng ghi tỉ lệ lẻ (dân làng, lính gác, `fx_campfire`, FX, súng xoay) và các mục 11.2–11.5.

### 11.1 Lỗi mật độ: gần như mọi thứ

| Nguồn | Cỡ vẽ → cỡ game vẽ | Tỉ lệ | Kết luận |
|---|---|---|---|
| `hero_v11` | 64×64 → 64 đơn vị (`player.ts`) | 2:1 | **Xấu** (đã đo: 85% khối bị bỏ) |
| `zom_*` (21 loại) | 64×64 → 64 đơn vị (`zombie.ts`) | 2:1 | **Xấu** (đã đo 67–81%) |
| `affix_*` (48 file) | 64×64 → 64 đơn vị | 2:1 | Xấu (trừ boss) |
| `npc_crowd`, `npc_roles`, `npc_girl`, `npc_fisherman`, `npc_poi`, `plaza_figures` | 64×64 → 64 đơn vị | 2:1 | Xấu |
| NPC lính gác trên tháp | 64×64 → 52 đơn vị (`terrain.ts`) | ~2,5:1 lẻ | Xấu, điểm ảnh không đều |
| `prop_*` (trụ điện, bể lạnh, tháp súng, rào, xe hỏng, thùng) | cỡ gốc → cùng số đơn vị | 2:1 | Xấu |
| `fx_campfire` | 64×64 → 40 đơn vị | 3,2:1 lẻ | Xấu |
| FX còn lại (tia nòng, tia lửa, khói, bụi, nổ, ban phước, nguyền, sao băng, lửa đuốc) | độ phân giải cao → 12–160 đơn vị | 2–6:1, thay đổi | Xấu, **nhấp nháy khi chuyển động** |
| `boss_tyrant`, `boss_overlord` | 64×64 → 128 đơn vị | 1:1 | **Đúng** |
| Sprite vẽ bằng code (`bake` + `zoom(2)` + `blit(..., 1)`) | ~272 chỗ gọi `bake` | 1:1 sau `SCENE_MUL = 2`, nhưng chi tiết là khối 2×2 | Hiện đúng cỡ, vẫn thô hơn nhân vật; vẽ lại theo 15.1b |

Chi tiết sprite vẽ bằng code (số bake x2): `village_props.ts` 83, `plant_sprites.ts` 72, `critter_sprites.ts` 36, `trap_sprites.ts` 31, `poi_sprites.ts` 8, `village.ts` 7, `boat_sprites.ts` 6, `spirit_sprites.ts` 6, `delta_render.ts` 5, `sprite_gen.ts` 8 hàm vẽ (Người Chìm, tay súng...). Con số lấy từ grep, chỉ để tham khảo.

Các trường hợp tỉ lệ lẻ cần chú ý riêng:

- **Dân làng** (`villagers.ts`, `drawPerson`): bake 1 đơn vị/điểm ảnh rồi vẽ ở hệ số 64/52 ≈ 1,23. Cắt mặt từ `npc_crowd` chồng lên ở 1:1. Điểm ảnh không đều.
- **Nhân vật TECHNICIAN, PYRO, PHANTOM** (`buildFolkSheets`, khung 40×52): vẽ 1 đơn vị/điểm ảnh, cũng bị thu nhỏ.
- **Súng cầm tay** (khung 80×80 vẽ ở 80 đơn vị) bị thu nhỏ 2:1 và còn **xoay 32 góc** kiểu láng giềng gần nhất.

### 11.2 Lỗi thu nhỏ không đều và lệch lưới

- **Co giãn khi bị đánh:** `ctx.scale(1.12, .86)`, `(0.95, 1.08)` trên hero (`player.ts`), `(1.18, .8)` trên zombie (`zombie.ts`). Co giãn số lẻ làm hàng và cột điểm ảnh không đều.
- **Chân lệch pha:** `footOff` của hero bằng 3, nên vị trí y lẻ và pha thu nhỏ lệch so với lưới 2 đơn vị.
- **`fillRect` lẻ trong không gian thế giới:** các hình chữ nhật 1×1 hoặc toạ độ lẻ trong `bullet.ts` (đạn), `zombie.ts` (lớp đóng băng và cháy), `atmosphere.ts`, `game.ts` (~15 chỗ), `delta_render.ts`, `depth_renderer.ts`, `particles.ts`, `grass.ts`. Toạ độ lẻ (`- 1`, `- 3`) trong `player.ts` (chấm laser, nút khăn, vạch nâng cấp, nòng nóng) nằm vắt qua hai điểm ảnh của cảnh nên bị làm mờ.
- **Chữ vẽ vào khung cảnh:** khung gợi ý của POI (`delta_render.ts`), 8 chỗ `fillText` trong `game.ts`, `drawPixelText` 5×7 (`palette.ts`). Phần lớn chữ khác đi qua `TextOverlay` (rõ nét, ở độ phân giải màn hình), nên ưu tiên cách đó.

### 11.3 Lỗi neo, lớp phủ, đồng bộ

- **JSON không được đọc khi chạy.** Điểm neo, tay cầm, cổ (`handX`, `handY`, `neckY`) viết cứng trong `finishHeroV11Sheet`; `neckY` là 34 trong khi JSON ghi `head.y` = 22. Bảng hàng / khung / ms bị lặp lại trong `player.ts` (dòng ~22–45). Mọi điểm `hitbox`, `hurtbox`, `eyes` trong JSON hiện **không được dùng**.
- **Lớp phủ còn theo thân cũ 40×52:** bùa (`x -8..14`), vết ướt, hũ đom đóm, nón (toạ độ cố định, chỉ một vài giá trị y co theo `gs`); bong bóng tâm trạng, bóng tiếp đất, nửa rộng lớp lội nước co theo `sprW/40`. Dễ lệch khi đổi sheet.
- **Mã chết:** khăn Verlet vẫn được cập nhật mỗi khung (`player.ts`) dù không còn vẽ cho v11.
- **Chạy đua chân dung:** `finishHeroSheet` (v10) và `finishHeroV11Sheet` đều ghi `folkPortraits['VANGUARD']` và `hudOpPortrait`. Nếu v10 tải xong sau thì đè mất chân dung v11.
- **Hoạt ảnh bắn:** 2 khung × 60 ms nhưng `shootAnimTimer` đặt 0,167 s, nên khung 2 kéo dài ~47 ms. Súng luôn là lớp phủ `heldGuns` ở `handByDir`, không có tay theo từng khung.
- **`interact`** chỉ được gọi từ một chỗ (`game.ts` dòng ~17575).

### 11.4 Tài sản mồ côi và độ phủ

- `hero_v10.png` được tải nhưng không vẽ; `op_*.png` bị thay bằng `buildFolkSheets`; `pixelWeaponsRot` tải 12 mục (từ 8 file `wp_*_rot.png`) nhưng không nơi nào đọc; `wp_*.png` thường và `prop_campfire.png` có vẻ không được tải. (Dọn được, nhưng đọc kỹ trước khi xoá.)
- **Hướng nhìn:** hero có S, E, N. Zombie, affix và mọi NPC chỉ có một hướng ngang (lật gương), không có S hay N.

### 11.5 Chưa kiểm tra

- Có bake bóng chân vào PNG hay không (hero dùng `drawContactShadow` kèm `footShadow`, bóng bake sẽ thành đôi).
- Bảng màu và độ chọn lọc của viền trong các PNG vẽ tay.
- Nguyên nhân đám nhiễu đen che nhân vật khi thử nâng độ phân giải (hướng B).

## 12. Hai hướng sửa (đã chọn B)

> **QUYẾT ĐỊNH (4/12/2026): chọn B.** Chủ dự án muốn nhân vật giữ đủ 64×64 để có chi tiết và chiều sâu. Đã bật `SCENE_MUL = 2` trong `src/camera.ts`: cảnh 960×540 trên màn 16:9 (720×540 trên 4:3), 1 điểm ảnh cảnh = 1 đơn vị thế giới, nên mọi sprite vẽ 1 điểm = 1 đơn vị (hero 64×64, zombie, NPC, các bake `zoom(2)`) hiện 1:1. Màn 1080p chia đúng ×2. Đã dò: thời gian vẽ 2,6 ms. Mục 11 vì thế đổi nghĩa: sprite vẽ ở 1 điểm = 1 đơn vị là **đúng chuẩn**; thứ cần soát lại là đồ vẽ ở 2 đơn vị/điểm (nền, tile, cỏ, nước) trông thô hơn nhân vật. Cỡ chuẩn nhân vật: vẽ 64×64 thật, cao ~52 điểm.

Phát hiện quan trọng nhất của kiểm kê: **mọi thứ đã được vẽ ở 1 điểm ảnh = 1 đơn vị (khoảng 270 hàm bake và ~100 sheet), chỉ có camera là hiển thị ở 1 điểm ảnh = 2 đơn vị.** Nghĩa là toàn bộ công sức "x2" đã vẽ cho một độ phân giải mà game không có.

### Hướng A: vẽ lại theo cỡ hiển thị (360×270)

- Mỗi sprite vẽ lại ở nửa mật độ theo mục 3 (hero, zombie, NPC, POI, thú, FX).
- Không đụng engine, mỗi nhóm kiểm được bằng `art_as_shown.cjs`, đã chứng minh trên hero.
- Trần chi tiết: người cao ~28 điểm ảnh, đầu ~13 điểm ảnh.
- Việc lớn: ~270 bake và ~100 sheet phải vẽ lại. Thứ tự gợi ý: hero → Người Chìm → NPC → POI và đồ vật → thú và cây → FX.

### Hướng B: nâng độ phân giải cảnh lên 720×540 (`camera.pixelScale = 1`, `baseVirtualHeight = 540`)

- Mọi thứ đã vẽ ở 1 đơn vị/điểm ảnh **hiển thị nguyên vẹn mà không phải vẽ lại**: đúng thứ "x2" đã làm.
- **Đã thử trong game (4/12, bằng cách đặt `pixelScale = 1`, `baseVirtualHeight = 540` rồi gọi `resizeCanvas()`):**
  - Hero v11 (64×64, cao ~52 điểm ảnh) hiển thị **đúng như bản vẽ**, giữ mắt, khăn, túi (so sánh cắt từ `sceneCanvas` với PNG).
  - Thời gian vẽ phía JS gần như không đổi: 2,94 ms ở 360×270 so với 2,75 ms ở 720×540 (máy này, sau khi đã bake xong). Chưa đo GPU và máy yếu.
  - HUD vẫn đúng vị trí. Đám nhiễu đen che nhân vật thấy ở hai lần thử đầu **không tái hiện được** ở 3 vị trí khác (bãi trống, ruộng, cỏ cao); chưa rõ nguyên nhân, có thể là hiệu ứng thoáng qua.
- Rủi ro còn lại: (1) những thứ vẽ ở 2 đơn vị/điểm ảnh (nền, tile, cỏ, cây, nhà, nước) sẽ to gấp đôi so với nhân vật, tức là **nhân vật mịn hơn thế giới** (nhìn thấy rõ ở ảnh thử: nền ruộng thô hơn nhân vật); (2) cài đặt Tầm nhìn (216/270/324/405) đang tính theo điểm ảnh cảnh, phải nhân đôi; (3) chưa rà bóng đổ, ánh sáng, nước, bóng phản chiếu ở độ phân giải mới; (4) số điểm ảnh tăng ×4, cần đo trên máy yếu và điện thoại.
- Nếu chạy được thì tiết kiệm nhiều nhất: toàn bộ ~270 bake và ~100 sheet đã vẽ ở 1 đơn vị/điểm ảnh hiện ra nguyên vẹn.

### Việc tiếp theo (sau khi chọn B)

1. **Duyệt các cảnh ở độ phân giải mới** (đêm, mưa, bóng đổ, nước phản chiếu, 4 mức Tầm nhìn, 16:9) và sửa lỗi vỡ nếu có.
2. **Vẽ lại hero 64×64** theo mục 13, tích hợp theo mục 14.
3. **Đưa các ngoại lệ tỉ lệ lẻ về 1:1** (dân làng, lính gác, `fx_campfire`, súng xoay), sửa co giãn lẻ (mục 11.2).
4. Rà từng loại zombie và NPC: còn đọc được ở 1:1 không, vẽ lại cái nào kém. Dùng cùng quy trình mục 13–14.
5. Về lâu dài, vẽ lại nền, tile, cỏ, nước ở 1 đơn vị/điểm ảnh để đồng bộ độ mịn với nhân vật.

## 13. Thiết kế nhân vật có gu, sống động, có chiều sâu (64×64 thật)

Kỹ thuật đúng mà thiếu gu thì ra nhân vật "đúng nhưng nhạt". Mục này là phần việc của con mắt, làm **trước** khi mở trình vẽ.

### 13.1 Chốt đích đến (R13)

Viết ra trước khi vẽ, không quá 10 dòng:

1. **Tính cách trong một câu.** Ví dụ hero: "cô gái trẻ miền Tây gan lì, nhanh nhẹn, quen sông nước, giấu nỗi sợ sau nụ cười".
2. **Câu chuyện màu: 3 màu chính + 1 điểm nhấn** (R14). Ví dụ hero: chàm (áo bà ba) + đen trắng (khăn rằn) + da ấm, điểm nhấn ngọc lam hoặc đỏ nhỏ ở sợi dây. Điểm nhấn ≤ 10% diện tích.
3. **Một thứ đọc được ở cỡ nhỏ** (khăn rằn, nón lá...). Người nhìn thấy nó là nhận ra ngay.
4. **Ba ảnh tham chiếu** về phong cách (ví dụ: sprite nhân vật top-down nhiều chi tiết như *Eastward*, *Moonlighter*, *Hyper Light Drifter*; ảnh thật về trang phục, đồ nghề, màu sắc miền Tây). Lưu vào `docs/art_tests/ref/`. Nêu rõ lấy gì từ mỗi ảnh (dáng, màu, hay cách đổ bóng), **không sao chép**.
5. **Không gian đặt nhân vật:** nền xanh lục, nâu bùn, nước ngả xanh đen, đêm tối. Nhân vật phải nổi lên trên cả bốn.

### 13.2 Hình khối (chibi có chiều sâu, không phải chibi phẳng)

- **Tỉ lệ:** đầu 22–24 điểm ảnh (khoảng 45% chiều cao 52), thân 14–16, chân 10–12. Vai hơi rộng hơn hông để dáng gọn.
- **Silhouette:** có ít nhất **hai chỗ nhô ra** ngoài thân (khăn, túi, tóc, dao) để hình có nhịp. Hình vuông trơn thì thêm, hình quá rườm rà thì bớt. Thử: thu còn 24 điểm ảnh, tô đặc đen, vẫn nhận ra.
- **Đầu là nơi dồn công sức:** mặt chiếm vùng nhiều chi tiết nhất. Mắt **5 rộng × 6 cao** (hàng mi đậm, tròng có hai điểm sáng: một lớn trên-trái, một nhỏ dưới-phải; lòng trắng ngả xám ấm, không trắng tuyền). Lông mày 3–4 điểm ảnh để có biểu cảm. Mũi chỉ 1–2 điểm ảnh sáng. Miệng 4–6 điểm ảnh.
- **Nhìn thẳng (S), nhìn ngang (E), nhìn lên (N) là ba nhân vật khác nhau**, không phải một hình xoay. Hướng N thấy gáy, tóc, nút khăn, lưng áo: dồn chi tiết ở đó (nhân vật thấy nhiều nhất khi người chơi đi lên). Hướng E: đủ độ dày thân (6–8 điểm ảnh), tay trước che thân, tay sau tối hơn.
- **Chiều sâu bằng chồng lớp:** tóc sau tóc trước, tay xa tối hơn tay gần, khăn che một phần cổ áo, túi che hông. Mỗi lớp lùi lại tối hơn một bậc và bớt tương phản.
- **Co ngắn (foreshortening):** hướng S, cánh tay đưa ra trước ngắn lại, bàn tay to hơn một chút. Hướng N, đầu che nhiều thân hơn.

### 13.3 Màu và ánh sáng

- **Chuyển sắc theo tông (hue shifting):** vùng sáng ngả ấm (vàng cam), vùng tối ngả lạnh (tím chàm). Không chỉ làm tối hay sáng cùng một sắc.
- **Mỗi vật liệu 4 tông**, và chỉ dùng điểm sáng (tông 4) ở chỗ gồ cao nhất đón sáng trên-trái (đỉnh đầu, vai, đầu gối, mép khăn).
- **Da:** 4 tông ấm, má có một chấm hồng, dưới cằm và cổ ngả lạnh tối.
- **Vải:** nếp gấp bằng 1–2 đường tối ở khuỷu tay, thắt lưng, gấu; mép trên đón sáng một đường sáng. Họa tiết (khăn rằn caro, thêu) chỉ đặt ở vài nơi, đủ lớn để đọc (ô caro ≥ 2×2 điểm ảnh).
- **Kim loại, ướt, bóng:** một điểm sáng trắng ngà + một đường phản chiếu lạnh.
- **Ánh sáng môi trường:** viền sáng mỏng ấm ở mép trên-trái, một viền phản chiếu nước lạnh ở mép dưới-phải. Hai ánh này tạo cảm giác nhân vật "đứng trong không khí".
- **Không dùng:** đổ bóng kiểu gối (pillow shading: sáng ở giữa, tối ra viền), dải bậc màu đều (banding), phối nhiễu (dither) tràn lan. Dither chỉ dùng ở mảng lớn (áo, tóc) và chỉ 1 đường chuyển.
- **Thử độ tương phản:** chuyển ảnh sang xám. Đầu, tay, vật đặc trưng phải còn nổi. Nếu cả nhân vật cùng một mức xám thì đổi: mặt sáng hơn, thân tối hơn, hoặc ngược lại.
- **Viền sel-out (R6):** viền ngoài màu tối nhất của vật liệu; mép đón sáng hạ viền xuống một bậc hoặc bỏ để nhân vật "phát sáng" nhẹ; giữa hai vật liệu dùng đường tối vừa thay vì viền.

### 13.4 Chuyển động làm nên cái "sống"

Số khung ít nên mọi khung phải có dụng ý.

1. **Thở khi đứng:** thân nhún 1 điểm ảnh theo nhịp chậm (idle 4 khung, 180–220 ms). Vai, đầu lệch pha 1 khung.
2. **Cá tính khi đứng:** thỉnh thoảng nhìn quanh, chớp mắt (khung mắt nhắm 1 khung, ngẫu nhiên 3–6 giây), phủi khăn.
3. **Đi:** 8 khung. Thân nhấp lên xuống 1–2 điểm ảnh (xuống nhất ở khung chạm đất), vai xoay ngược hông, tay đánh ngược chân. Chân không trượt.
4. **Chuyển động phụ trễ một nhịp:** khăn, tóc, túi, vạt áo đung đưa chậm hơn thân (overlap). Đây là thứ tạo "sống" nhất, tốn ít điểm ảnh nhất.
5. **Chuẩn bị trước, theo sau:** trước khi bắn hay vung dao, thân ngả ngược 1–2 điểm ảnh (anticipation); sau cú đánh thân đổ về phía trước rồi hồi lại (follow-through).
6. **Nén và giãn trong ngân sách điểm ảnh:** lúc nhảy hoặc lướt, thân giãn dài 2–3 điểm ảnh; lúc chạm đất, nén 2 điểm ảnh. **Không** dùng `ctx.scale` lẻ trong game (mục 11.2); tự vẽ vào khung.
7. **Biểu cảm theo trạng thái:** bình thường, quyết tâm (mày chau, miệng mím) khi bắn, nhăn nhó khi bị đánh (hurt 1 khung), mệt (mắt nửa nhắm, vai thõng) khi máu thấp, hốt hoảng khi quái gần.
8. **Chết có trọng lượng:** 5 khung: giật, khuỵu, đổ, nằm, thả lỏng. Không biến mất ngay.

### 13.5 Cách vẽ (quy trình tay nghề)

1. **Thumbnail silhouette** ở 24×24: vẽ 8–10 phương án, chọn 2. Cho người dùng chọn.
2. **Key pose S ở 64×64**: chỉ tô khối ba tông (nền, giữa, tối), chưa họa tiết. Kiểm chiều cao ~52, đầu 22–24, chân đúng neo.
3. **Mặt** bằng bản đồ ASCII (mỗi ký tự một điểm ảnh, thêm `assert` đối xứng và độ dài hàng). Dồn thời gian ở đây.
4. **Bảng màu** theo mục 13.3, xếp thành dải màu từng vật liệu, dán vào ảnh tham chiếu xem có hợp không.
5. **Đổ khối và viền** (R5, R6). Soát từng điểm ảnh: viền hai lớp, điểm mồ côi, bậc thang lệch (jaggies: đường chéo phải đều 1-1, 2-2, không xen 1-2-1).
6. **Hướng E và N**, vẽ riêng. Rồi **idle**, **walk**, tiếp theo là các hoạt ảnh khác. Luôn xem vòng lặp ở tốc độ thật.
7. **Thử trên nền thật:** đặt nhân vật lên ảnh chụp cảnh ban ngày, ban đêm, đứng cạnh dân làng và Người Chìm. Chưa nổi thì chỉnh màu và tương phản, đừng thêm chi tiết.
8. **Giảm trừ:** nhìn ở 100%, điểm ảnh nào bỏ đi mà nhân vật vẫn nhận ra thì bỏ. Mật độ chi tiết cao thì phải có chỗ nghỉ (mảng phẳng) để mắt đỡ rối.

### 13.6 Lỗi thẩm mĩ hay gặp

| Lỗi | Biểu hiện | Sửa |
|---|---|---|
| Nhiều chi tiết nhưng không có điểm nhìn | Mắt không biết nhìn đâu | Một vùng chi tiết nhất (mặt), các vùng khác giảm |
| Màu quá nhiều, quá bão hoà | Sặc sỡ, thiếu thống nhất | Giảm xuống 3 màu chính + 1 nhấn (R14) |
| Tất cả cùng độ sáng | Phẳng khi chuyển xám | Đặt rõ vùng sáng nhất ở mặt, tối nhất ở chân |
| Tối quá, cùng tông nền | Ban đêm chỉ còn một mảng đen | R8, ánh viền, mảng sáng ở mặt |
| Thân vuông cứng đơ | Như hộp | Vai nghiêng, hông lệch, gấu loe, nhấp nhô khi đi |
| Mặt vô hồn | Mắt lờ mờ, không biểu cảm | Mắt 5×6 có hai điểm sáng, lông mày, miệng |
| Đối xứng tuyệt đối | Giả | Phá đối xứng: nút khăn, tóc xoã, một tay cầm đồ |
| Chi tiết lấy từ ảnh thật nhưng không đơn giản hoá | Rối | Giữ hình dáng, bỏ chi tiết dưới 2 điểm ảnh |
| Viền đen dày đều | Như hoạt hình rẻ tiền | Sel-out (R6) |
| Dấu hiệu gameplay chỉ là đốm nhỏ (MENDER) | Dấu hồi máu là đốm xanh nhỏ, silhouette trùng Walker, không nhận ra để giết đầu | Dấu hiệu phải là 1 phần của silhouette (áo choàng rộng + túi thuốc to), đọc được ở 24px trong 0,3s |
| Đạo cụ lặp lại giữa các loại (nón lá ở 4 zombie) | Các loại nhìn giống nhau, không phân biệt được | Mỗi loại 1 đạo cụ riêng, không dùng chung 1 đạo cụ cho nhiều loại |
| Mắt đêm nhập thành 1 vạch | Hai mắt sáng dính thành 1 vạch ngang | Giữ 2 mắt tách riêng, khoảng cách đủ đọc ở cỡ nhỏ |
| Màu da chìm trên nền (da xanh lá trên nền sậy) | Quái mất trên nền, chỉ thấy mắt | Thử trên nền thật (13.5 bước 7); kiểm tương phản với nền game, không chỉ nền xám |

## 14. Tích hợp vào game và đảm bảo không lỗi hiển thị

Mục này trả lời: **làm sao chắc rằng nhân vật vẽ xong thì chơi không lỗi?** Làm lần lượt từng bước, mỗi bước có tiêu chí qua/trượt. Đây là danh sách kiểm tra cuối cùng của mục 7.

### 14.1 Bước 1: kiểm sheet tự động (trước khi đụng code game)

```powershell
node scripts/check_sheet.cjs public/assets/pixel/hero_v12.json 52
node scripts/art_as_shown.cjs public/assets/pixel/hero_v12.png 64 64 64 0 0 6 docs/art_tests/as_shown_v12.png
npx tsx scripts/audit_palette.ts
```

`check_sheet.cjs` kiểm cho từng hoạt ảnh trong JSON:

| Kiểm tra | Mức | Ý nghĩa |
|---|---|---|
| Kích thước ảnh là bội số khung; đủ hàng, đủ cột như JSON | FAIL | game sẽ đọc ra ô trống |
| Khung rỗng | FAIL | nhân vật biến mất 1 khung |
| Điểm ảnh bán trong suốt (alpha khác 0 và 255) | FAIL | nhoè, viền mờ khi phóng |
| Có `#000000` | FAIL | đen tuyền, ngạt, không hợp bảng màu |
| Nét chạm mép khung | FAIL (die: WARN) | bị cắt khi vẽ |
| Chân khung 0 lệch điểm neo quá 3 điểm ảnh | FAIL | nổi hoặc lún; chân trượt khi đổi hoạt ảnh |
| Chiều cao thân idle lệch kỳ vọng quá 4 | FAIL | sai tỉ lệ với NPC |
| Số màu > 64 (FAIL) hoặc > 40 (WARN) | | bảng màu lan man |
| Điểm ảnh mồ côi nhiều | WARN | nhiễu |
| Có `#ffffff` | WARN | chỉ dùng cho điểm sáng rất nhỏ |
| Chân thấp nhất dịch quá 4 điểm ảnh so khung 0 | WARN | nhún quá mạnh, chân trượt |

(Hoạt ảnh `die`, `dash`, `wade` được miễn kiểm neo chân vì bản chất chân không ở neo.) **Mọi FAIL phải sạch. Mọi WARN phải có lý do ghi vào commit.** Sheet hero v11 cũ qua với 6 WARN: dùng làm mốc so sánh.

### 14.2 Bước 2: nối vào code (danh sách phải đồng bộ)

Đổi sheet hero không chỉ là thay PNG. Phải sửa đồng bộ, theo thứ tự:

1. `public/assets/pixel/<tên>.png` và `<tên>.json`.
2. `src/assets.ts`, `finishHeroV11Sheet` (hoặc hàm tương ứng): điểm neo, tay cầm súng theo hướng (`handX`, `handY`), cổ (`neckY`), tên file, danh sách hoạt ảnh. **JSON không được đọc lúc chạy** nên phải ghi đúng ở đây.
3. `src/player.ts` (dòng ~22–45): bảng hàng / số khung / ms bị lặp lại. Phải trùng JSON.
4. **Lớp phủ cũ:** soát `Player.gear`, khăn Verlet, bó tre, can dầu, mái chèo, bùa, nón, vết ướt, hũ đom đóm, bong bóng tâm trạng, bóng tiếp đất. Với mỗi lớp: còn vẽ không, có đè lên sheet mới không, đặt đúng chỗ chưa (các lớp cũ tính theo thân 40×52). Tắt hoặc vẽ lại theo sheet mới (cờ `heroV11` hiện có làm mẫu).
5. `finishHeroSheet` (v10) và `finishHeroV11Sheet` cùng ghi `folkPortraits['VANGUARD']` và `hudOpPortrait`: bảo đảm sheet mới thắng chạy đua, nếu không chân dung HUD bị đè.
6. Súng cầm tay là lớp phủ `heldGuns` qua điểm `hand`: kiểm cho **cả ba hướng và khi bắn**, bàn tay nhân vật phải trùng báng súng.
7. `npm run build` phải qua (strict).

### 14.3 Bước 3: ma trận kiểm trong game (bắt buộc, có ảnh)

Chạy bản xem trước (`npm run dev`), bắt đầu bằng `g.startNewRun('VANGUARD','NORMAL')`, đóng dialog, `g.state = 'PLAYING'`, **chờ 15–20 giây cho màn chào tan**. Cắt ảnh từ `g.glCompositor.sceneCanvas` quanh người chơi rồi phóng. Lập một bảng ảnh theo ma trận, lưu vào `docs/art_tests/<tên nhân vật>/`:

| Trục | Các giá trị phải chụp |
|---|---|
| Giờ | sáng (`time01` 0,27), chiều, hoàng hôn (0,52), đêm (0,7), nửa đêm (0,9). Đặt cả `g.dayCycle.time01` và `g.prevDayTime` |
| Thời tiết | trời quang, mưa, sương mù (nếu có) |
| Nền | cỏ, bùn, quảng trường, cầu, **lội nước (wade)**, trên xuồng |
| Hướng | S, E, N, và **W** (lật gương từ E) |
| Hoạt ảnh | idle, walk, shoot, melee, dash, hurt, die, wade, throw, interact |
| Trang bị | tay không, các loại súng (pistol, shotgun, rifle), dao, vật cầm khác |
| Lớp phủ | khăn, bùa, nón, vết ướt, bó tre, can dầu, đom đóm |
| Bối cảnh | cạnh dân làng, cạnh Người Chìm (đủ các loại đang có), cạnh cửa nhà (28×60), cạnh đèn lồng ban đêm |
| Tầm nhìn | 4 mức cài đặt (216, 270, 324, 405) |
| Độ phân giải cửa sổ | 1920×1080 (chuẩn), 1280×720, 2560×1440, 800×600 (4:3) |

Với mỗi ảnh, **các câu hỏi bắt buộc** phải trả lời "có":

- Nhìn thấy mặt, mắt, vật đặc trưng?
- Điểm ảnh đều, không có hàng cột bị méo, không có nhiễu quanh nhân vật?
- Chân đứng đúng bóng (`footShadow`), không nổi, không lún? Khi lội nước, nước che đúng mức?
- Súng đúng tay ở mọi hướng, mọi khung bắn?
- Không có lớp cũ (vệt xanh, bó tre vẽ bằng hình chữ nhật, khăn cũ) đè lên?
- Ban đêm vẫn nhận ra nhân vật? Sang xám vẫn nổi hơn nền và hơn dân làng?
- Mọi hoạt ảnh chạy mượt, không giật pha, vòng lặp khép kín, chân không trượt?
- Hướng W (lật gương) vẫn hợp lý: đồ đeo bên trái/phải không gây phi lý (túi, dao ở bên nào)?

**Trượt bất kỳ câu nào = chưa xong.** Ghi lỗi vào `docs/art_tests/<tên>/ISSUES.md` và sửa.

### 14.4 Bước 4: hiệu năng và độ bền

- Đo `g.render()` lặp 60 lần sau khi bake xong: mục tiêu ≤ 7 ms, hiện ~2,6 ms. Nhân vật mới không được làm tăng đáng kể (kích thước sheet 512×1920 ảnh nhỏ).
- Đóng gói: `npm run build`, kiểm dung lượng PNG (thường vài chục KB; trên 300 KB phải hỏi lý do).
- Chơi thử 3 phút ở 1080p toàn màn hình qua một vòng sáng-tối, quan sát nhấp nháy, rung điểm ảnh khi camera trượt.
- Lưu trước/sau (ảnh) và dòng lệnh đã chạy vào commit.

### 14.5 Bước 5: duyệt và hợp nhất

1. Gửi bộ ảnh ma trận cho người dùng (R12). **Người dùng duyệt thì mới thay sheet cũ.** Giữ sheet cũ lại trong `docs/art_tests/old/` để quay lui.
2. Cập nhật JSON mẫu và danh sách trong mục này nếu có thay đổi.
3. Commit một lần, thông điệp gồm: tên nhân vật, kết quả `check_sheet`, ảnh nào đã chụp, WARN còn lại.
4. Push `master` (tự deploy). Sau deploy, mở https://game.btdat.io.vn/ kiểm lại một lần ở bản thật.

### 14.6 Quy tắc quay lui

Nếu sau khi lên bản thật phát hiện lỗi hiển thị: **khôi phục sheet cũ ngay** (một commit), rồi mới sửa tiếp. Không sửa vá trên bản đang chạy.

## 15. Vẽ map và vật thể lớn (nền, công trình, cây, ghe, cầu)

Nhân vật đã được hướng dẫn ở mục 13–14. Phần này là cho **thế giới**: nền đất, nước, công trình và đồ vật trong làng. Lần phóng ảnh 4 lần quanh cái giếng (4/12/2026) cho thấy đồ vật nhỏ đã tạm ổn, còn hai thứ làm cảnh xấu là **nền đất toàn dither nâu** và **dân làng vẽ khối to**. Mục này sửa đúng hai thứ đó.

> **Lưu ý về con số.** Các ngưỡng trong mục này (số vật nổi, khoảng trống 60 đơn vị, mật độ vi mô 1/400–600, mảnh nền nướng < 30 ms, nền ≤ 70 MB) là **mốc đề xuất, chưa đo trên game**. Người làm đầu tiên phải đo rồi sửa số trong bảng cho khớp thực tế, đừng coi là sự thật.

### 15.1 Quy tắc mật độ: khung tối thiểu 64, vật lớn thì khung lớn (R15)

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

### 15.1b Vẽ vật lớn bằng `bake` (đa số đồ trên map là bake, không phải PNG)

Đồ trong làng, cây, thú, bẫy nằm trong `village_props.ts`, `plant_sprites.ts`, `critter_sprites.ts`, `trap_sprites.ts`... và dùng `bake(key, w, h, ax, ay, draw)` của `sprite_kit.ts`. Chúng không đi theo bảng sheet ở mục 4.

**Cái bẫy:** nhiều hàm hiện viết `p.zoom(2)` rồi vẽ ở toạ độ "logic". `zoom(2)` nhân đôi toạ độ, nên vật vẫn hiện đúng cỡ, nhưng mỗi nét vẽ thành khối 2×2: chi tiết ở 2 đơn vị mỗi điểm ảnh, vẫn thô hơn nhân vật. Cái giếng ở `drawWell` là ví dụ: đã đủ gạch, rêu, ánh nước nhưng vẫn "khối".

Cách vẽ đúng chuẩn R15:

1. **Không dùng `zoom(2)`** (hoặc `zoom(1)`). Buffer `w × h` bằng cỡ thật theo đơn vị (khung tối thiểu 64×64, vật lớn thì 96/128/192/256).
2. **Gọi `blit(ctx, b, x, y, flip, 1)`** (tham số cuối là 1: một điểm buffer = một đơn vị thế giới). Neo `(ax, ay)` tính bằng điểm buffer, là điểm chân giữa đáy.
3. **Mọi toạ độ là số nguyên**, không `5.5`, không nửa điểm. Mỗi lệnh `px` là một điểm thật.
4. **Đưa khung hoạt ảnh và trạng thái đã lượng tử vào `key`** (`well|covered|tip`). Không bao giờ đưa thời gian thô hay độ đung đưa chưa làm tròn vào key, vì `bakeCache` không có giới hạn và sẽ phình bộ nhớ.
5. **`finish()` tự thêm** viền, rim sáng trên-trái, bóng dưới-phải và một dải tạo khối chấm điểm ở hai bên (`sprite_kit.ts`). Đừng vẽ lại các thứ đó bằng tay; vẽ khối chính rồi chi tiết, để `finish()` lo mép.
6. **Bóng chân và FX không bake:** dùng `footShadow` trước khi `blit`, còn lửa, khói, đung đưa vẽ trực tiếp sau (R9).
7. **Màu dùng `shade(c, f)`**, không dùng `sh()` ở các file nằm trong danh sách của `audit_palette`.
8. Chạy `npm run build` (strict, biến thừa báo lỗi) và `npx tsx scripts/audit_palette.ts`.

### 15.2 Nền đất, bùn, cỏ, nước (`DeltaWorld.paintFloor`)

Hiện tại `paintFloor` vẽ ở 2 đơn vị mỗi điểm ảnh (`vw = W/2`), dùng dither Bayer 4×4 và nhiễu giá trị cho gần như mọi vùng. Hướng nâng cấp:

1. **Nâng lên 1 đơn vị mỗi điểm ảnh** (`vw = W`, `vh = H`). Thế giới 4800×3600 là 17,3 triệu điểm ảnh, khoảng 69 MB nếu giữ một canvas. Cắt thành các mảnh 512×512 và nướng lười (chỉ nướng mảnh nào lần đầu vào tầm nhìn, bỏ mảnh ở xa) để giữ bộ nhớ và thời gian tải.
2. **Ba tầng chi tiết, mỗi tầng một tần số:**
   - *Vĩ mô* (nhiễu tần số thấp, chu kỳ 200–400 đơn vị): đổi sắc nhẹ giữa các mảng đất. Chỉ lệch 2–4% độ sáng. Đây là thứ cho cảnh cảm giác "đất rộng", không phải dither.
   - *Trung* (mảng 20–60 đơn vị): vũng ẩm, vệt cỏ, vệt bánh xe và dấu chân. Dùng đường nét có chủ ý hơn là nhiễu.
   - *Vi mô* (1–3 điểm ảnh): đá, cỏ con, mảnh vỏ, lá rụng. **Rải thưa: tối đa 1 mảnh vi mô mỗi 400–600 điểm ảnh nền.** Tuyệt đối không phủ đều.
3. **Dither chỉ dùng ở vùng chuyển tiếp** (bùn → đất khô, cỏ → đất, mép nước), rộng 3–6 điểm ảnh và theo hướng thoải của địa hình. Mảng lớn thì tô phẳng 2–3 tông gần nhau. Dither phủ khắp là nguyên nhân khiến mắt không có chỗ nghỉ và nhân vật chìm đi.
4. **Bảng màu nền: 3–4 tông cho mỗi loại, độ bão hoà thấp hơn đồ vật 15–25%.** Giữ độ chênh sáng giữa hai tông liền kề ≤ 8%. Nhờ đó nhân vật và đồ tương tác (đã tươi hơn một bậc) tự nổi lên (R8). **Màu nền hiện viết cứng trong `paintFloor` (các mảng `MUD`, `GRASS`, `YARD`, `PATH`...).** `scripts/audit_palette.ts` đếm số màu riêng trong cả `src/` và báo FAIL khi vượt trần `MAX_DISTINCT` (nay 2358, "mỗi pass không được tăng"). Vì vậy: **đổi giá trị của các tông đang có, không thêm màu mới**; chạy `npx tsx scripts/audit_palette.ts` sau mỗi lần sửa. Chỉ khi thật cần màu mới thì mới hạ bớt màu thừa chỗ khác hoặc nâng trần có ghi lý do trong commit.
5. **Mép đất–nước phải có chuỗi:** đất khô → đất ẩm sậm hơn 1 bậc (2–3 điểm) → vệt bọt hoặc sỏi (1–2 điểm) → nước nông trong → nước sâu. Chuỗi này đọc được là bờ, cho cảm giác thủy triều.
6. **Đường làng và lối mòn:** viền lõm nhẹ (tông tối 1 điểm ở hai bên), giữa mòn sáng hơn, lấm tấm đá. Chỗ rẽ và chỗ giao có lõm tròn. Đừng vẽ băng sọc đều.
7. **Không lặp lại thấy được.** Nếu dùng mảnh ghép có sẵn thì mỗi loại phải có ≥ 8 biến thể và xoay vòng theo hash vị trí, không theo lưới đều.

### 15.3 Bố cục và độ đọc của cảnh (mỗi màn 960×540)

1. **Ba tầng tương phản.** Nền (đất, nước, cỏ) trầm, bão hoà thấp. Đồ trang trí (cây, hàng rào, nhà) trung bình. Đồ tương tác và nhân vật tươi nhất và có viền rõ nhất. Nhìn mờ mắt phải còn thấy nhân vật và đồ làm được trước tiên.
2. **Một điểm nhấn mỗi khoảnh cảnh.** Mỗi vùng 400×300 đơn vị chỉ nên có một thứ lớn nổi bật (giếng, miếu, cây đa). Đừng rải bảy thứ cùng độ nổi.
3. **Chừa khoảng trống.** Giữa các vật tương tác phải có ít nhất 60 đơn vị đất trống. Màn hình hiện nay đông nên khó đọc: thêm đồ thì phải bớt chỗ khác.
4. **Giữ nhịp màu theo vùng:** làng khô ấm (vàng đất, nâu gỗ), ven sông xanh lạnh, ruộng xanh tươi hơn, khu ngập xám lục. Chuyển vùng bằng 20–40 đơn vị pha trộn, không đổi đột ngột.
5. **Ban đêm.** Màu nền giảm sáng cùng tỉ lệ nên quan hệ ba tầng vẫn còn. Đồ tương tác có nguồn sáng riêng (đèn, than, nhang) bằng `fx`, không để chìm theo bóng tối.

### 15.4 Quy trình vẽ một vật lớn

1. **Silhouette và khung** (mục 15.1): vẽ bóng đặc, so với nhân vật 52 đơn vị đặt cạnh. Kiểm có đọc ra trong 0,3 giây.
2. **Khối lớn ba tông**, hướng sáng trên-trái (R5). Mái, tường, sàn, cột mỗi thứ một ramp.
3. **Chi tiết theo ngân sách** của bảng 15.1, vẽ từ lớn đến nhỏ. Khi đủ ngân sách thì **dừng**, chi tiết thừa làm rối.
4. **Chi tiết kể chuyện:** vết ẩm dưới mái, lá rụng trên mái, mảnh ván thay màu khác, dây phơi đồ. Mỗi vật 2–3 cái, không hơn.
5. **Đặt cạnh nhân vật và đồ nhỏ trong game** (không chỉ nhìn PNG), cắt ảnh từ `sceneCanvas` phóng 4 lần, như cách đã làm quanh giếng.
6. **Chia lớp Y-sort** nếu vượt 128, kiểm người đi vòng sau.

### 15.5 Kiểm tra cho map (bắt buộc, có ảnh)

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

### 15.6 Lỗi hay gặp khi vẽ map

| Lỗi | Dấu hiệu | Cách sửa |
|---|---|---|
| Dither phủ khắp | nền nhiễu hạt, nhân vật chìm | dither chỉ ở vùng chuyển tiếp, mảng lớn tô phẳng |
| Mọi thứ cùng độ bão hoà | không có gì nổi, mỏi mắt | nền trầm hơn 15–25%, đồ tương tác tươi hơn |
| Vật lớn vẽ khối to | nhà thô hơn người đứng cạnh | khung lớn theo R15, vẽ 1 điểm = 1 đơn vị |
| Chi tiết rải đều | nền như giấy ráp | vi mô thưa 1/400–600, cụm lại ở chỗ có lý do (chân cây, mép nước) |
| Lặp mảnh ghép | thấy ô vuông khi đi xa | ≥ 8 biến thể, chọn theo hash vị trí |
| Mép đất–nước đột ngột | nước như dán lên đất | chuỗi 5 bậc ở 15.2 mục 5 |
| Quá đông vật | không biết bấm cái nào | bớt vật, chừa khoảng 60 đơn vị |
| Vật lớn không Y-sort theo phần | nhân vật đi sau nhà vẫn đè lên mái | chia lớp ở 15.1 mục 5 |

### 15.7 Việc phải làm để đưa hướng dẫn này vào game (chưa làm)

1. Nâng `paintFloor` lên 1 đơn vị mỗi điểm ảnh, nướng theo mảnh 512×512, bỏ dither phủ khắp.
2. Vẽ lại dân làng, lính gác theo mục 13–14 (đang lệch 64/52).
3. Rà từng vật lớn hiện có theo bảng ngân sách 15.1, nâng khung nơi thiếu.
4. Giảm bão hoà bảng màu nền, tăng bão hoà đồ tương tác (chỉ đổi giá trị tông đang có, mục 15.2 điểm 4), đo lại bằng ảnh 15.5.
5. Viết `scripts/check_floor.cjs` (đếm tỉ lệ dither, số màu, chênh sáng giữa hai tông liền kề trên một mảnh nền) và đo thật để chốt các ngưỡng ở lưu ý đầu mục.
6. Đổi các hàm `draw*` hiện dùng `zoom(2)` sang vẽ 1 điểm = 1 đơn vị theo 15.1b, bắt đầu từ vật lớn và vật to trong làng.

### 15.8 Mẫu giao việc vẽ map cho Muse AI

Dán nguyên đoạn dưới đây, thay phần trong ngoặc:

```text
Vẽ [tên vật hoặc vùng nền] theo README.md mục 15 (map và vật lớn), mục 2 (quy tắc vàng) và mục 14 (tích hợp).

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

## 16. Liên quan

Trạng thái từng đợt làm đẹp: [docs/PROGRESS.md](docs/PROGRESS.md). Quy tắc kỹ thuật cho code vẽ sprite (`sprite_kit.ts`, màu, cache): mục "Working rules" trong [CLAUDE.md](CLAUDE.md).
