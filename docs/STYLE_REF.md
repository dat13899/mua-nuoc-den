# STYLE REFERENCE — Mùa Nước Đen (P0 SpriteCook)

- **Ngày chốt P0:** 2026-12-01 · **HEAD:** `8e15e9e` (sau commit script audit palette)
- **Mục đích:** 1 tờ style reference duy nhất cho cả game — mọi sprite, nước, đất,
  cây, nhà dùng chung 1 bảng màu + 1 hướng sáng + 1 độ chi tiết. Các phase sau
  (P1–P8) không được vẽ lệch khỏi tờ này.
- **Code ramp:** `src/style_ref.ts` (export `WATER_RAMP`, `MUD_RAMP`, `LEAF_RAMP`,
  `ROOF_RAMP`, `SKIN_RAMP`, `SHADOW_AMB`). Tài liệu này là bản đọc cho người;
  code là bản đọc cho máy. Hai bên phải khớp nhau — sửa 1 bên thì sửa cả 2.
- **Phạm vi P0:** chỉ thêm tài liệu + script audit. Không sửa 1 sprite, 1 màu,
  1 dòng gameplay nào. Màu đánh dấu "đề xuất" chưa dùng trong code.

## 1. Ảnh gốc (style reference)

Chụp bằng Playwright Chromium, vite dev port 3000, `window.game` (DEV):

| Ảnh | Khung | Nội dung |
|---|---|---|
| `~/workspace/pilot-previews/spritecook-style-ref-desktop.png` | 1280×800 | Làng buổi sáng: nhà sàn mái lá/ngói, dừa, ruộng lúa, đường đất, sông bên phải (nước sâu + bèo/lục bình) |
| `~/workspace/pilot-previews/spritecook-style-ref-portrait.png` | 390×844 | Cùng khung, dọc: dừa + sông bên phải |
| `~/workspace/pilot-previews/spritecook-style-ref-landscape.png` | 844×390 | Cùng khung, ngang: nhà + dừa + bờ sông cong |

- **Script chụp:** `/tmp/pw-shot/spritecook_style_ref.cjs` (không commit — script
  chụp theo pass, mỗi pass 1 script riêng trong `/tmp/pw-shot/`).
- **Trạng thái chụp:** map `BEN_DAU_NGUON`, `time01 = 0.10` (08:24 sáng), người
  chơi đặt ở bờ sông phía đông làng (nước bên phải khung, làng bên trái).
  DOM UI (chat, nhiệm vụ, banner đợt, thẻ chương) ẩn bằng CSS chỉ trong lúc
  chụp; thoại Bà Ngoại xóa bằng `narrator.reset()`; prompt E né bằng cách kiểm
  tra điều kiện prompt (`promptRisk`, vì `promptScreen` bị gán `null` cuối mỗi
  khung render nên đọc trực tiếp luôn ra `null`) + dời chỗ; `dog.petToday = true`
  để tắt prompt "VUỐT VE MỰC" (chó theo người chơi nên dời chỗ không thoát).
- **Còn lại trên ảnh (chấp nhận được):** minimap, thanh SỢ/BỤNG, dải nguyên liệu,
  pill gợi ý phím, dòng FPS — đều vẽ trên canvas ở bản DEV, ở cùng chỗ mọi phase,
  không che vùng art chính.
- **Giới hạn "cùng seed" (quan trọng):** `generateChapter()` không nhận seed từ UI
  (`src/terrain.ts` gọi không tham số) nên bố cục làng random mỗi run — KHÔNG có
  2 lần chụp nào trùng tọa độ tuyệt đối. Script tự tính điểm bờ mỗi lần chạy
  (quét 32 hướng từ tâm làng, ưu tiên hướng đông, đặt người chơi cách bờ 170
  world — portrait 70) để khung có cùng **bố cục** (nước phải, làng trái) thay vì
  cùng tọa độ. Phase sau đối chiếu bằng bố cục + ramp, không đối chiếu pixel.

## 2. Quy tắc chung (Stardew + DELTA_FINISH)

Lấy từ báo cáo nghiên cứu Stardew
(`~/workspace/research_notes/stardew-valley-art-style-principles-20261130-0551/report.md`)
và chuẩn đã có trong game:

1. **Một hướng sáng: trên-trái, thống nhất mọi asset.** `DELTA_FINISH`
   (`src/palette.ts`): `rimTop 1.2, rimLeft 1.08, shade 0.84, outline 0.28,
   outlineBlue 12` — `Pix.finish()` (`src/sprite_kit.ts`) áp cho cả sprite bake
   lẫn sheet nhân vật. Không đổi số này trong các phase màu nếu không có lý do
   ghi rõ.
2. **Mỗi sprite 6–8 màu.** Vượt thì phải chứng minh sprite hỏng nếu thiếu màu đó.
   Ramp chuẩn ở mục 3 — thêm màu ngoài ramp phải ghi lý do vào style ref.
3. **Không đen/trắng thuần.** `#ffffff` ×189 và `#000000` ×2 (mục 4) là lệch
   chuẩn: trắng phải thay bằng trắng ấm (`#fff8d0`, `#f0ead8`) hoặc trắng xanh
   (`#e8f4ff`) theo ngữ cảnh; đen phải thay bằng nâu/xanh tối
   (`#1a1008`, `#060812`).
4. **Viền = màu tối nhất của chính sprite, 1 px, chỉ vẽ ở cạnh tối**
   (selective outline). Không viền đen đều quanh mọi thứ ("sticker").
5. **Ramp hue-shifted, không tối cùng hue.** Highlight → vàng ấm, bóng →
   xanh/tím. Ví dụ đúng đã có: `MANGROVE_LEAVES` 5 tông xanh lá đậm→sáng;
   ví dụ sai: nhóm tối 380 màu gần trùng nhau (mục 4) — tối bằng cách tối
   cùng 1 hue nâu, không shift.
6. **Shade theo Sundrop:** solid cho bóng đổ + mặt hoàn toàn trong bóng;
   dither (Bayer 4×4 đã có trong `rebuildWater`) cho bóng cong/bóng một phần.
7. **Mọi vật đứng đều có bóng đổ ngắn trên mặt đất** (solid, không blob đen
   mờ). Bóng trong nước đung đưa cùng pha với vật (P2/P8).
8. **Không để tile phẳng lộ:** đất/cỏ phải có speckle/cụm 2–4 px, 3–4 biến thể,
   clutter phủ lên. Sân bê tông đã hết lưới ô (audit 1); ruộng lúa + cỏ trong
   ảnh gốc là ví dụ đúng.
9. **Top-down thuần, không 3/4.** Không "lật ngược quanh gốc" kiểu quang học;
   phản chiếu là bản sao lật dọc nén + lệch sóng (kiểu Kingdom Two Crowns đã có).
10. **Không trộn màu.** Không `createLinearGradient`/`createRadialGradient`
    cho pixel art (trừ halo/bloom đã bake sẵn). Mỗi lớp nước/đất chọn màu theo
    số tone, không pha.

## 3. Ramp chuẩn

Mở rộng từ `DELTA_PALETTE` (`src/palette.ts`, 22 màu đặt tên). Chi tiết + hex
đầy đủ trong `src/style_ref.ts`. Trạng thái: **đã có** = màu đang dùng trong
code; **đề xuất** = chưa dùng, chỉ đưa vào game ở phase ghi kèm.

### 3.1 Nước — `WATER_RAMP` (10 màu, P1)

| # | Màu | Vai trò | Nguồn |
|---|---|---|---|
| 0 | `#e2ecd6` | Foam — bọt mép | `rebuildWater` FOAM |
| 1 | `#96b296` | Lap — mép nước vỗ | LAP |
| 2 | `#66886c` | Shallow — nước nông, thấy đáy | SHALLOW |
| 3 | `#366868` | Mid — nước vừa | MID |
| 4 | `#224a56` | Deep — nước sâu | DEEP |
| 5 | `#163242` | Abyss — giữa sông | ABYSS |
| 6 | `#8fbcae` | Nước nông lúc ròng | `DELTA_PALETTE.riverShallow` |
| 7 | `#241a12` | Wet — bùn ướt vừa lộ | WET |
| 8 | `#34281a` | Damp — bùn ẩm khô dần | DAMP |
| 9 | `#eef4e0` | **Đã dùng (P1)** — dải sáng trời trên mặt sông | P1 (`rebuildWater` SKY) |

Ghi chú: thân nước hiện đã gọn (9 tone thật, dither Bayer 6 dải sâu) — P1 chỉ
thêm dải sáng trời + trường khoảng cách tới bờ, không vẽ lại thân nước.
`WET_SHINE` `#786e5a` (vệt bóng trời trên bùn ướt, alpha 60) — **quyết định P1
(đã chốt): GIỮ ngoài ramp**, không gộp. Lý do: đây là màu bùn (mud shine, chỉ
trên dải ẩm vừa lộ khi nước rút), không phải tone nước; gộp vào ramp nước sẽ
thành 11 màu, phá vỡ định nghĩa "10 màu ramp nước" của bài ao. Check khóa
(`scripts/check_sprite_cook_water.ts`) cho phép riêng màu này trong
`rebuildWater`, ngoài ra không literal nước nào khác. Hồ đen dùng ramp riêng
`WATER_RAMP_BLACK` 6 màu (`#bea8cc` → `#08040c`, xem `src/style_ref.ts`).

### 3.2 Đất/bùn — `MUD_RAMP` (8 màu)

`#c8b890` → `#9a7550` (mud) → `#8a6a3a` → `#8a6a34` → `#6a4a2a` →
`#5a3a1e` → `#3a2410` → `#1a1008`. Toàn màu trong top 20 dùng nhiều nhất.
**Nợ:** `#8a6a3a` ×116 và `#8a6a34` ×86 là 2 màu gần trùng (ΔRGB < 8) — gom về
1 màu ở phase đất (chưa xếp phase, xem mục 6).

### 3.3 Lá — `LEAF_RAMP` (7 màu, P8)

5 tông đước đã có: `#162b1b` → `#21422a` → `#2f5c36` → `#457a40` →
`#93b95a` (`MANGROVE_LEAVES`, `src/delta_render.ts:564`), cộng 2 đề xuất cho P8:
tối sâu `#0e2013` (trong tán) và highlight ấm `#b5d67a` (đỉnh cụm lá hướng sáng).

### 3.4 Mái/ngói — `ROOF_RAMP` (6 màu)

`#e8dcc0` (lá khô sáng) → `#c8b890` (rơm rạ) → `#8a6a3a` (lá ướt/tối) →
`#8a3a26` (ngói đỏ, `DELTA_PALETTE.brick`) → `#7a2a20` (ngói đỏ tối) →
`#3a2410` (viền mái/bóng dưới mái).

### 3.5 Da/người — `SKIN_RAMP` (8 màu)

`#ece4d2` (khăn sáng) → `#e8b890` → `#d8a878` → `#c98e5c` (skin) →
`#c8a060` → `#a8884a` → `#2fa89a` (áo người chơi xanh ngọc) → `#1c1612`
(tóc đen). Dân làng phân biệt theo nghề bằng màu áo (đã làm ở pass 83 điểm).

### 3.6 Bóng hue-shifted theo giờ — `SHADOW_AMB` (8 mốc, P6)

Lấy đúng `amb` + `grade` của keyframe `day_cycle.ts` (đổi ra hex):

| t | Giờ | amb (màu bóng) | grade (màu phủ) |
|---|---|---|---|
| 0.00 | bình minh | `#341a2c` (tím) | `#ffcdb2` |
| 0.08 | sáng | `#281a28` | `#ffecd6` |
| 0.25 | trưa | `#141828` (xanh tối) | `#fffffa` |
| 0.42 | chiều | `#2e1a22` | `#ffdebc` |
| 0.50 | chập tối | `#321c2c` (tím) | `#ffd0aa` |
| 0.58 | tối | `#161034` | `#aa96d7` |
| 0.75 | nửa đêm | `#060c24` (xanh lạnh) | `#8ca0dc` |
| 0.92 | khuya | `#0c0e2a` | `#8c8cc4` |

Quy tắc P6: đêm không dùng đen thuần — bóng đêm lạnh xanh/tím; đèn lồng/lửa
giữ ấm (`#ffb84d`/`#ffd27a`) nổi trên nền lạnh. Trưa `grade` gần trắng tuyệt
đối (`#fffffa`) — ảnh trưa phải bằng ảnh gốc (k = 0 tuyệt đối khi
`darkness = 0`).

## 4. Bảng audit palette (chạy 2026-12-01)

Script: `scripts/audit_palette.ts` — chạy `node scripts/audit_palette.ts`
(chạy 1 lần bằng tay, không nối vào `npm run check`). Quét `src/*.ts` (104
file), đếm literal `#rgb/#rrggbb/#rrggbbaa` + `0xRRGGBB`, chuẩn hóa về
`#rrggbb` thường (cắt alpha, mở `#rgb`). Đếm cả literal trong comment/chuỗi
(hiếm). Không quét `index.html`/CSS.

> Plan ghi 2.307 màu (đếm ngày 2026-12-01, chỉ `#hex`); audit này ra **2.374**
> vì đếm thêm 100 literal `0xRRGGBB` + chuẩn hóa `#rgb/#rrggbbaa`.

### 4.1 Tổng quan

| Chỉ số | Số |
|---|---|
| File `.ts` quét / có màu | 104 / 67 |
| Tổng literal `#hex` / `0xRRGGBB` | 8.345 / 100 |
| Màu riêng biệt (sau chuẩn hóa) | **2.374** |
| Màu dùng >20 lần | 55 |
| Màu chỉ dùng 1 lần (orphan) | **1.232 (52% số màu riêng)** |
| Nhóm gần trùng (ΔRGB < 8 mỗi kênh) | 231 nhóm, **1.619 màu** trong nhóm (68%) |

### 4.2 Top 20 màu lặp

| Màu | Lần | File | Ghi chú |
|---|---|---|---|
| `#c8b890` | 260 | 11 | Rơm rạ/đất khô sáng — màu "mặc định" của game |
| `#ffffff` | 189 | 30 | **Lệch:** trắng thuần, phải thay bằng trắng ấm/xanh theo ngữ cảnh |
| `#f87171` | 134 | 8 | Đỏ Tailwind (máu/UI) — kiểm tra lại có đúng ramp đỏ-gạch không |
| `#8a6a3a` | 116 | 11 | Đất nâu vàng |
| `#8a6a34` | 86 | 13 | **Gần trùng `#8a6a3a`** — gom về 1 màu |
| `#ffd27a` | 84 | 18 | Vàng đèn lồng nhạt (`DELTA_PALETTE.lanternSoft`) |
| `#1a1008` | 78 | 13 | Tối nhất nâu |
| `#141008` | 73 | 3 | Tối — gần trùng `#1a1008` |
| `#3a2410` | 65 | 11 | Đất ướt đậm |
| `#e8d07a` | 62 | 5 | Vàng |
| `#7ac85a` | 56 | 5 | Lá sáng |
| `#5a3a1e` | 50 | 9 | Bùn sẫm |
| `#6a4a2a` | 50 | 12 | Đất tối |
| `#3a2a1a` | 50 | 12 | Nâu tối — gần trùng nhóm `#1a1008` |
| `#e8b890` | 48 | 2 | Da sáng |
| `#6a4a28` | 46 | 7 | Đất — gần trùng `#6a4a2a` |
| `#e8c050` | 45 | 11 | Vàng |
| `#6a4a24` | 40 | 8 | Đất — gần trùng `#6a4a2a` |
| `#e8dcc0` | 40 | 7 | Lá khô sáng |
| `#8a7a5a` | 38 | 9 | Nâu xám |

### 4.3 Top 10 file nhiều màu nhất

| File | Literal | Màu riêng | Ghi chú |
|---|---|---|---|
| `src/village_props.ts` | 1.634 | 486 | Đồ làng — ổ màu lớn nhất |
| `src/game.ts` | 1.069 | 330 | HUD + render tổng |
| `src/plant_sprites.ts` | 1.046 | 334 | Cây/cỏ |
| `src/critter_sprites.ts` | 689 | 281 | Sinh vật |
| `src/delta_render.ts` | 454 | 334 | Render sông/làng |
| `src/crops.ts` | 390 | 81 | Cây trồng (đã gọn tương đối) |
| `src/sprite_gen.ts` | 338 | 149 | Sinh sprite |
| `src/trap_sprites.ts` | 309 | 173 | Bẫy |
| `src/boat_sprites.ts` | 286 | 122 | Ghe/thuyền |
| `src/folk_bosses.ts` | 235 | 144 | Boss dân gian |

### 4.4 Orphan (chỉ dùng 1 lần): 1.232 màu

| File | Orphan |
|---|---|
| `src/delta_render.ts` | 183 |
| `src/village_props.ts` | 130 |
| `src/game.ts` | 105 |
| `src/plant_sprites.ts` | 81 |
| `src/delta_world.ts` | 73 |
| `src/critter_sprites.ts` | 67 |
| `src/sprite_gen.ts` | 53 |
| `src/folk_bosses.ts` | 52 |
| `src/trap_sprites.ts` | 52 |
| `src/paddies.ts` | 32 |

Orphan không tự động là sai (màu riêng cho 1 sprite đặc biệt là hợp lệ),
nhưng 52% màu riêng chỉ dùng 1 lần nghĩa là hầu hết màu được "chế" tại chỗ
thay vì lấy từ ramp — đó là nguồn gốc của 2.374 màu. Quy tắc từ giờ: màu mới
cho sprite mới phải lấy từ ramp mục 3 trước; chỉ thêm màu ngoài ramp khi sprite
hỏng nếu thiếu, và ghi vào tờ này.

### 4.5 Nhóm gần trùng (top 8, ΔRGB < 8 mỗi kênh)

Lưu ý: union-find nối bắc cầu nên nhóm 1 là cả một "vùng tối" liên tục, không
phải 1 sắc thái — gom nó cần chia nhỏ theo hue, không gộp ẩu thành 1 màu.

| Nhóm (màu đầu) | Số màu | Tổng lượt | Đọc |
|---|---|---|---|
| `#1a1008`, `#141008`, `#3a2410`, `#3a2a1a`, … | **380** | 1.307 | Vùng tối nâu/đen — viền + bóng + đất tối. **Ổ lớn nhất, gom ở P6** |
| `#8a6a3a`, `#8a6a34`, `#8a7a3a`, … | 48 | 352 | Đất nâu vàng — gom về `#8a6a3a` |
| `#6a4a2a`, `#6a4a28`, `#6a4a24`, … | 94 | 346 | Đất tối — gom về `#6a4a2a` |
| `#c8b890`, `#c9b27a`, `#c8b07a`, … | 12 | 305 | Rơm/đất khô sáng |
| `#5a3a1e`, `#5a3a22`, `#5a3a1a`, … | 60 | 278 | Bùn sẫm |
| `#e8dcc0`, `#e8e0d0`, `#f0ead8`, … | 40 | 271 | Trắng ấm/khăn — gom về 2–3 màu |
| `#ffffff`, `#f8f8f8` | 2 | 191 | Trắng thuần — thay theo ngữ cảnh (mục 2.3) |
| `#f0f0e8`, `#c8d8e8`, `#f0f0e0`, … | 64 | 184 | Trắng lạnh/xám sáng |

### 4.6 Ramp theo hue/độ sáng (12 nhóm, phân loại tự động)

Phân loại theo HSL (trắng `L≥0.92`, đen `L≤0.08`, xám `S≤0.1`, còn lại theo
hue; da-người là dải hue 15–40, S 0.35–0.7, L 0.4–0.78). Đây là ảnh chụp
phân bố, không phải ramp chuẩn — ramp chuẩn ở mục 3.

| Nhóm | Màu riêng | Lượt | Top màu |
|---|---|---|---|
| trắng | 49 | 327 | `#ffffff`×189, `#f0f0e8`×19 |
| đen | 59 | 333 | `#1a1008`×78, `#141008`×73 |
| xám | 142 | 373 | `#2a2a30`×31, `#1a1a1e`×30 |
| da-người | 128 | 405 | `#e8b890`×48, `#d8a878`×31 |
| đỏ-gạch | 258 | 791 | `#f87171`×134, `#c8281e`×30 |
| cam | 445 | 1.977 | `#8a6a3a`×116, `#ffd27a`×84 |
| vàng | 399 | 1.941 | `#c8b890`×260, `#e8d07a`×62 |
| lá | 480 | 1.409 | `#7ac85a`×56, `#3a7a2a`×37 |
| nước | 108 | 244 | `#2de2e6`×20, `#5fa8c9`×20, `#38bdf8`×17 |
| xanh-dương | 169 | 394 | `#a8d8f0`×27, `#bde8ff`×21 |
| tím | 79 | 133 | `#8a4a9a`×6 |
| hồng | 58 | 118 | `#e879f9`×8 |

Nhận xét: 3 nhóm lớn nhất là **lá (480 màu), cam (445), vàng (399)** — đất +
cây là nơi màu phình nhất. Nhóm **nước chỉ 108 màu / 244 lượt** và thân nước
thật chỉ 9 tone — nước đã kỷ luật nhất, P1 nhẹ việc gom, nặng việc thêm lớp
(dải sáng, bờ, phản chiếu).

## 5. Ví dụ đúng / sai (từ ảnh gốc thật)

### Đúng — giữ nguyên, không đụng

- **Nhà sàn mái lá** (ảnh desktop): mái 3 tone lá khô→tối, cửa xanh, đèn lồng
  đỏ ấm, dây phơi đủ màu — đúng chuẩn "1 sprite 6–8 màu, highlight trên-trái".
- **Nước sâu + bèo/lục bình** (ảnh desktop, sông phải): navy `#163242`→`#224a56`
  với lá bèo xanh nổi — đọc được "sâu" mà không cần chữ.
- **Ruộng lúa + cỏ speckle** (ảnh desktop): đất không phẳng — cụm xanh, đá, lá
  khô rải đều, không tile nào lặp lộ.
- **Bờ sông cong + dải bọt** (ảnh landscape): bờ bùn → mép ướt → nước, chuyển
  rõ bằng mắt.

### Sai / lệch — ghi nợ cho phase sau (P0 không sửa)

- **Tán cây blob tròn đều ("kẹo mút")** — audit 2 (3.1) + audit 3 (đồ họa):
  tán chính vẫn tròn đối xứng, cành chỉ 2 đoạn thẳng. P8: blob lệch tâm + mũ
  ướt + sway.
- **Sông phẳng 1 tone sâu** — ảnh desktop: giữa sông chỉ 1 màu navy, shimmer là
  chấm nhấp nháy theo hash, không có dải sáng theo hướng nắng, không phản chiếu
  cây. P1/P2.
- **`#ffffff` ×189** — trắng thuần rải 30 file (text, hiệu ứng, UI). P6: thay
  bằng trắng ấm/xanh theo ngữ cảnh.
- **Vùng tối 380 màu / 1.307 lượt** — viền/bóng/đất tối chế tại chỗ, không shift
  hue. P6: gom về `SHADOW_AMB` + 2–3 màu tối nâu/xanh.
- **`#8a6a3a` vs `#8a6a34`** (116 vs 86 lượt) — 2 màu gần như giống nhau cùng
  tồn tại 11–13 file. Gom về 1 màu ở phase đất.
- **Đất cam/vàng 844 màu riêng** — phình nhất game. Gom sau P1/P6 (chưa xếp
  phase riêng — xem mục 6).

## 6. Ramp nào gom trước (cho P1 và P6)

| Thứ tự | Ramp | Phase | Việc cụ thể |
|---|---|---|---|
| 1 | `WATER_RAMP` | **P1** | Thân nước đã 9 tone — thêm dải sáng trời (`#eef4e0`) + trường khoảng cách tới bờ; gom màu shimmer/glint rải rác về ramp; xóa literal nước ngoài ramp trong `rebuildWater` |
| 2 | `SHADOW_AMB` + nhóm trắng/đen | **P6** | Grade ngày/đêm theo công thức làm lạnh (thay số tay keyframe); `ambientColor` theo giờ; `#ffffff`×189 → trắng ấm/xanh theo ngữ cảnh; vùng tối 380 màu → `SHADOW_AMB` + 2–3 tối nâu/xanh |
| 3 | `MUD_RAMP` | sau P1/P6 | Gom `#8a6a3a`/`#8a6a34` → 1 màu; 844 màu cam/vàng → 8 màu ramp |
| 4 | `LEAF_RAMP` | **P8** | Thêm 2 tone đề xuất (`#0e2013`, `#b5d67a`); blob lệch tâm + mũ ướt; gom 480 màu lá |
| 5 | `ROOF_RAMP`, `SKIN_RAMP` | chưa xếp phase | Đã gọn tương đối (6–8 màu); gom khi chạm tới nhà/người ở phase sau |

**Không gom đại trà trong P0/P1/P6.** Rủi ro lớn nhất của pass này là thấy
2.374 màu rồi muốn gom hết 1 lần — chỉ gom ramp của phase đang làm, còn lại
ghi nợ ở đây.
