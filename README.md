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

1. **Game chỉ có 360×270 điểm ảnh** để vẽ cả cảnh. Một điểm ảnh của cảnh = 2 đơn vị thế giới. Hình vẽ càng chi tiết hơn mức đó thì game càng **bỏ bớt** chi tiết.
2. **Vẽ đúng cỡ sẽ hiển thị.** Nhân vật người lớn cao khoảng **26–28 điểm ảnh** (52–56 đơn vị), vẽ trên lưới **32×32**, mỗi điểm ảnh phải có chủ đích.
3. **Lưu sheet theo khối 2×2** (mỗi điểm ảnh vẽ thành 4 điểm ảnh giống nhau) để giữ khuôn sheet 64×64 hiện tại mà game thu nhỏ lại không mất gì.
4. **Không có ảnh chụp từ trong game thì chưa phải là xong.** File PNG đẹp chưa nói lên gì.
5. Chạy `node scripts/art_as_shown.cjs ...` (mục 8). Báo `FAIL` thì sửa, không bàn cãi.
6. **Đang chờ người dùng chốt hướng sửa (mục 12).** Gần như mọi hình hiện có (hero, zombie, NPC, ~270 sprite code) đều bị lỗi này. Quy tắc gốc là "mật độ vẽ = mật độ hiển thị", nên đừng vẽ lại hàng loạt khi chưa chốt.

## 1. Vì sao hình vẽ cứ xấu dần

### 1.1 Cơ chế

- Cảnh được vẽ vào một khung nhỏ **360×270** (`Camera.pixelScale = 0.5`, xem `src/camera.ts`). Khung này sau đó được phóng to lên màn hình thật, nên mỗi điểm ảnh của khung hiện ra to và rõ.
- **1 điểm ảnh của khung = 2×2 đơn vị thế giới.**
- Sprite vẽ ở mật độ **1 điểm ảnh sprite = 1 đơn vị thế giới** (sheet 64×64 cao khoảng 52 điểm ảnh, hay các sprite code bake bằng `zoom(2)` + `blit(..., 1)`) khi vẽ vào khung phải thu nhỏ **2:1**.
- Canvas dùng thu nhỏ kiểu "láng giềng gần nhất" (không làm mịn): mỗi khối 2×2 của hình gốc chỉ **giữ 1 điểm ảnh, bỏ 3 điểm**. Mắt, điểm sáng, viền mảnh, răng, hoa văn 1 điểm ảnh biến mất hoặc vỡ thành nhiễu.

### 1.2 Bằng chứng (kiểm chứng trong game ngày 4/12/2026)

| Tài sản | Khối 2×2 chứa chi tiết sẽ bị bỏ | Kết quả |
|---|---|---|
| hero v11 (`hero_v11.png`) | 85% | trượt |
| zombie Walker (`zom_walker.png`) | 67% | trượt |
| zombie Tank (`zom_tank.png`) | 76% | trượt |
| zombie Runner (`zom_runner.png`) | 81% | trượt |
| hero vẽ lại theo mục 3 (`docs/art_tests/hero_native_sheet.png`) | 0% | đạt |

Xem tận mắt (trái = hình vẽ gốc, phải = hình game hiển thị):

- `docs/art_tests/as_shown_v11.png`: hero v11 mất mắt, vỡ khăn.
- `docs/art_tests/as_shown_zom_walker.png`: zombie mất hàm răng và một con mắt sáng.
- `docs/art_tests/as_shown_native.png`: hero vẽ đúng cỡ, hai bên giống hệt nhau.

### 1.3 Hệ quả

Mọi lần "x2 thêm chi tiết" từ trước tới giờ đều **phí công**, thậm chí làm xấu hơn: hình đẹp trong file PNG nhưng game bỏ 3/4 điểm ảnh. Đây là lý do thật sự khiến nhân vật nhìn nhoè, mất mặt, mất đặc trưng, dù người vẽ đã thêm rất nhiều chi tiết.

## 2. Quy tắc vàng

| # | Quy tắc | Vì sao |
|---|---|---|
| R1 | **Vẽ đúng cỡ hiển thị**: số điểm ảnh sprite = số điểm ảnh sẽ hiện trên khung cảnh. Công thức: `điểm ảnh vẽ = đơn vị thế giới / 2`. | Tránh bị thu nhỏ 2:1 |
| R2 | **Kiểm tra bằng thứ game thực sự hiển thị**, không phải file PNG: `art_as_shown.cjs` và ảnh cắt từ `sceneCanvas` (mục 8). | PNG đẹp ≠ game đẹp |
| R3 | **Mỗi chi tiết ≥ 1 điểm ảnh khung** (= khối 2×2 trong sheet). Nhỏ hơn thì bỏ, đừng cố vẽ. | Nhỏ hơn sẽ mất |
| R4 | **Silhouette trước, chi tiết sau.** Tô đặc một màu, nhìn ở cỡ thật: phải nhận ra là gì trong 0,3 giây. | Cảnh đông, người chơi không có thời gian ngắm |
| R5 | **Một hướng sáng: trên-trái.** Mỗi vật liệu 3 tông (sáng / giữa / tối) ngả sắc, thêm một điểm rim light ở mép trên-trái. | Cho khối và chiều sâu |
| R6 | **Viền 1 điểm ảnh chọn lọc**, màu tối nhất của chính vật liệu, không đen tuyền. Nền, nước, tile không có viền. | Tách nhân vật khỏi nền |
| R7 | **Màu lấy từ bảng màu của game** (`src/style_ref.ts`, `SHADE_TABLE`); `scripts/audit_palette.ts` khoá số màu. Muốn thêm màu: khai báo vào bảng, không rải màu mới. | Giữ thống nhất, tránh vá víu |
| R8 | **Tương phản: nhân vật và quái là thứ nổi nhất trên màn hình.** Nền chìm hơn, đồ trang trí nhạt hơn. Ban đêm game tối đi nhiều, nên cần mảng sáng riêng (mặt, khăn, mắt phát sáng). | Đọc được cả ngày lẫn đêm |
| R9 | **Không bake bóng chân và hiệu ứng** (lửa, chớp nòng, vệt chém, máu bắn). Game tự vẽ bóng (`footShadow`) và FX. Điểm phát sáng (mắt, than, nến) đánh dấu bằng `fx` để không bị viền. | Linh hoạt, không bị vẽ đôi |
| R10 | **Mọi khung cùng cỡ, chân đứng đúng một điểm neo.** | Khi đổi khung người không bị trượt |
| R11 | **Vẽ cả một đợt biến thể cùng lúc, xếp cạnh nhau** (6 kiểu nhà, 8 POI, 20 zombie). | Tránh lệch phong cách |
| R12 | **Người duyệt cuối là người dùng**, nhìn ảnh chụp trong game. AI không tự chấm "đẹp". | AI chấm đúng kỹ thuật nhưng không chấm được cảm xúc |

## 3. Cỡ chuẩn

Đổi đơn vị: **1 điểm ảnh vẽ = 2 đơn vị thế giới**. Sheet lưu theo khối 2×2 nên **khung lưu = 2 × khung vẽ** và game vẫn vẽ ở cỡ `khung lưu` đơn vị (điều này đúng với cách `drawSheetFrameBottomAnchored` đang gọi cho sheet có `tints`).

| Loại | Chiều cao ngoài game | Khung vẽ | Khung lưu (PNG) | Điểm neo trong khung vẽ |
|---|---|---|---|---|
| Hero, NPC người lớn | 52–56 đơn vị = 26–28 điểm ảnh | 32×32 | 64×64 | (16, 30): giữa, chân chạm dòng 29 |
| NPC trẻ em | ~38 đơn vị = 19 điểm ảnh | 32×32 | 64×64 | như trên |
| Người Chìm thường | ~48 đơn vị = 24 điểm ảnh | 32×32 | 64×64 | như trên |
| Người Chìm to (Tank, Charger) | ~58 đơn vị = 29 điểm ảnh | 40×40 | 80×80 | (20, 38) |
| Boss | tuỳ boss (so với `bossDrawScale`) | bội số 8 | gấp đôi | chân giữa đáy |
| Thú nhỏ (gà, vịt, cua...) | 12–24 đơn vị = 6–12 điểm ảnh | 16×16 | 32×32 | giữa đáy |
| POI / đồ vật | cỡ thật trong thế giới ÷ 2 | vừa khít + 2 điểm ảnh lề | gấp đôi | giữa đáy |

Quy chiếu tỉ lệ để mọi thứ đặt cạnh nhau hợp lý: **người lớn ~52 đơn vị, trẻ em ~38, cửa nhà 28×60, mặt tiền nhà sàn 124**.

Một sheet **bắt buộc dùng đúng một mật độ**. Không trộn khung 2×2 với khung 1×1 trong cùng một sheet.

### Quy tắc gốc và quyết định đang chờ

Quy tắc gốc không phải "vẽ 32×32" mà là: **mật độ vẽ = mật độ hiển thị**. Hôm nay game hiển thị 1 điểm ảnh = 2 đơn vị, nên bảng trên đúng. Nếu sau này nâng độ phân giải cảnh (hướng B ở mục 12) thì mật độ hiển thị đổi thành 1 điểm ảnh = 1 đơn vị và bảng này phải tính lại.

**Vì vậy chưa vẽ lại hàng loạt khi chưa chốt hướng A hay B ở mục 12.** Muốn nhiều chi tiết hơn mức 28 điểm ảnh cho một người thì chỉ có hướng B; không được tự ý vẽ sprite chi tiết hơn rồi để game thu nhỏ.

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
7. **Xuất sheet** theo khối 2×2 (dùng `docs/art_tests/hero_native.cjs` làm mẫu), đủ hàng theo JSON.
8. **Kiểm tra tự động:** `node scripts/art_as_shown.cjs ...` phải `PASS`; `npx tsx scripts/audit_palette.ts`; `npm run build`.
9. **Kiểm tra trong game:** đưa vào, chụp ảnh ban ngày và ban đêm, đặt cạnh dân làng và zombie, rồi **cắt từ `sceneCanvas`** (mục 8). Chụp trước/sau, lưu vào `docs/art_tests/`. Đạt rồi mới commit.

### Mẹo vẽ cho đẹp (rút ra từ lần thử hero)

- **Dùng bản đồ điểm ảnh ASCII cho những phần quyết định "hồn" của nhân vật** (mặt, tóc, tay, vũ khí): mỗi ký tự là một điểm ảnh, mỗi chữ cái một màu. Dễ sửa từng điểm, dễ kiểm đối xứng. Thêm `assert` mọi hàng bằng nhau về độ dài.
- **Dùng code (hình chữ nhật, elip) cho phần lặp hoặc đơn giản** (thân, chân, nền). Vẽ cả mặt bằng elip sẽ ra mặt dẹt, mắt lờ mờ: lần thử đầu của hero chính là như vậy.
- **Chibi:** đầu chiếm 45–50% chiều cao, thân hẹp hơn đầu, chân ngắn. Mắt 3×4 điểm ảnh (hàng trên cùng đậm làm mi, iris nâu có 1 điểm sáng trắng ở trên-trái, hàng dưới sáng hơn), cách xa nhau. Miệng cười 4–5 điểm ảnh, má hồng 2 điểm ảnh.
- **Mặt đối xứng:** vẽ nửa trái rồi lật, **trừ** chỗ cố ý bất đối xứng (điểm sáng, nút khăn).
- **Tóc theo lọn:** chia 3 tông, mỗi lọn một đường sáng.
- **Đừng dùng ellipse cho thân người.** Dùng khối vuông bo góc 1 điểm ảnh, vai nghiêng, vạt áo loe ở gấu.
- **Đồ cầm tay vẽ tách lớp** nếu đổi theo trạng thái (súng). Gắn qua điểm `hand`.

## 6. Quy tắc riêng từng loại

### 6.1 Nhân vật chính (hero)

- 3 hướng (S, E, N), đủ hoạt ảnh bắt buộc (mục 4.3). Vũ khí do game vẽ qua điểm `hand`, không bake vào sheet.
- Nhân vật đại diện cho người chơi nên **đẹp và dễ nhận nhất trong cảnh**: tông chàm của áo bà ba, khăn rằn đen trắng, mặt sáng.
- Đồ đeo (túi, dao rựa) chỉ vẽ nếu **thật sự là một phần của nhân vật** trong mọi hoạt ảnh. Đồ thay đổi (bó tre, can dầu) do game vẽ phía sau, và phải tắt khi dùng sheet mới (đã có cờ `heroV11` trong `player.ts`; sheet mới phải tự xử lý lớp phủ cũ, xem mục 9).
- Bản thử đạt chuẩn: `docs/art_tests/hero_native.cjs` (mặt trước, đứng, chớp, đi). Còn thiếu hướng E, hướng N và các hoạt ảnh khác.

### 6.2 NPC

- **Đám đông** (dân làng đi lại): một hướng E, lật gương, idle ×2 + walk ×4. Mỗi **vai trò** có một món đặc trưng đọc được ở cỡ thật: nón lá (nông dân), lưới (ngư dân), đòn gánh (bán rong), gậy (người già).
- **NPC có thoại** (Bà Ngoại, người lạ, thầy bói): 3 hướng, thêm `talk` và `wave`.
- **Trẻ em** thấp hơn (~19 điểm ảnh), đầu to hơn.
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
- Cỡ lấy theo thế giới: thùng dầu ~24 đơn vị (12 điểm ảnh), rương ~32 (16), miếu 64–96 (32–48).
- Chi tiết bề mặt hợp với vật: vân gỗ, thớ tre đan, vết rỉ, rêu. **Cũ và có dấu vết sử dụng** là thứ làm đồ vật "sống".

## 7. Thế nào là đạt chuẩn

Một sprite chỉ được coi là xong khi **đạt đủ** các điều sau. Mỗi điều đều kiểm được.

### 7.1 Tự động (không thương lượng)

- [ ] `node scripts/art_as_shown.cjs <sheet> <fw> <fh> <drawnWorldW>` trả `PASS` (thoát mã 0).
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

### 7.3 Bằng chứng nộp kèm commit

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
- `PASS` khi vẽ 1:1, hoặc thu nhỏ 2:1 mà mọi khối 2×2 là một màu (vẽ theo mục 3).

Ví dụ:

```powershell
node scripts/art_as_shown.cjs public/assets/pixel/hero_v11.png 64 64 64 0 0 8 docs/art_tests/as_shown_v11.png      # FAIL 85%
node scripts/art_as_shown.cjs docs/art_tests/hero_native_sheet.png 64 64 64 0 0 8 docs/art_tests/as_shown_native.png # PASS
```

### 8.2 Xem trong game (ảnh thật)

Dùng bản xem trước của app, trong console trình duyệt:

```js
const g = window.game;
const sc = g.glCompositor.sceneCanvas;           // khung cảnh 360x270, đúng thứ game hiển thị
// cắt 64x64 quanh người chơi, phóng 7 lần bằng drawImage rồi chụp màn hình
```

- Bắt đầu: `g.startNewRun('VANGUARD','NORMAL')`, đóng các `dialog`, đặt `g.state = 'PLAYING'`.
- Ban ngày: `g.dayCycle.time01 = 0.25`. Ban đêm: `0.7`. Nhớ đặt cả `g.prevDayTime`.
- Màn chào che khung cảnh 10–20 giây sau khi chạy mới. Dùng hành động `wait` của trình duyệt rồi mới chụp.

### 8.3 Mẫu sinh sheet

`docs/art_tests/hero_native.cjs`: vẽ hero trên lưới 32×32 (bản đồ ASCII cho mặt, code cho thân), tự viền, xuất sheet khối 2×2 đúng khuôn `hero_v11.json`. Dùng làm điểm xuất phát cho NPC, zombie.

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
| **Nâng độ phân giải cả game bằng cách đổi `pixelScale`** | Nhiều hiệu ứng vỡ (đám nhiễu đen che nhân vật) | Là dự án riêng, đo hiệu năng và rà từng hệ thống |
| **AI tự khen "đã đẹp"** | Nhiều đợt "x2 xong" mà vẫn xấu | R12: người dùng xem ảnh trong game mới là chuẩn |

## 10. Giao việc cho Muse AI (mẫu lời nhắc)

Dán nguyên đoạn dưới đây, thay phần trong ngoặc:

```text
Vẽ lại sprite sheet cho [tên] theo README.md mục "Hướng dẫn đồ họa".

Bắt buộc, theo thứ tự:
1. Tìm chỗ game vẽ [tên] (grep drawSheetFrame / blit), ghi lại drawW (đơn vị thế giới).
   Tính khung vẽ = drawW/2 điểm ảnh. KHÔNG vẽ ở mật độ cao hơn.
2. Vẽ trên lưới đó, mỗi điểm ảnh có chủ đích, chi tiết >= 1 điểm ảnh. Lưu sheet theo khối 2x2.
3. Chạy: node scripts/art_as_shown.cjs <sheet> <fw> <fh> <drawnWorldW>. Phải PASS.
4. Đưa vào game, chụp ảnh ban ngày và ban đêm cắt từ sceneCanvas, đặt cạnh dân làng và zombie.
   Lưu trước/sau vào docs/art_tests/.
5. Dừng và để người dùng xem ảnh. Chưa được thay sheet trong game, chưa được báo xong.

Không được: bake bóng chân hay FX, thêm màu ngoài bảng, nâng độ phân giải cảnh, báo "đẹp" mà không có ảnh trong game.
```

## 11. Các lỗi đồ họa còn lại (kiểm kê ngày 4/12/2026)

Kiểm kê từ code và từ PNG, có đo thật trong game với hero và zombie Walker. "Tỉ lệ" là số điểm ảnh sprite dồn vào một điểm ảnh của cảnh: **1:1 là đúng, 2:1 là mất 3/4 điểm ảnh**.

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
| Sprite vẽ bằng code (`bake` + `zoom(2)` + `blit(..., 1)`) | ~270 hàm bake | 2:1 | Xấu (không có cái nào vẽ 1:1) |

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

## 12. Hai hướng sửa và đề xuất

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

### Đề xuất

1. **Làm thử hướng B có giới hạn thời gian** (khoảng nửa ngày): bật 720×540, tìm nguyên nhân và liệt kê hệ thống vỡ, đo FPS. Nếu danh sách vỡ ngắn thì chọn B.
2. **Trong lúc đó không vẽ lại hàng loạt**, vì quy tắc R1 đảo theo hướng chọn.
3. Việc không phụ thuộc hướng, làm được ngay: sửa các lỗi ở mục 11.2 và 11.3 (co giãn lẻ, neo, lớp phủ, chạy đua chân dung, dọn mồ côi).
4. Nếu chọn A thì làm theo thứ tự ở trên, mỗi nhóm có ảnh trong game để người dùng duyệt.

## 13. Liên quan

Trạng thái từng đợt làm đẹp: [docs/PROGRESS.md](docs/PROGRESS.md). Quy tắc kỹ thuật cho code vẽ sprite (`sprite_kit.ts`, màu, cache): mục "Working rules" trong [CLAUDE.md](CLAUDE.md).
