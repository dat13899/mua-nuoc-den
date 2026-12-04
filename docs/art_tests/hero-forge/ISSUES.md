# ISSUES — Hero Forge (agent-sprite-forge PixelSpec) — ma trận trong game

Nhánh: `hero-forge-integrate` (từ master `b923d9c`). Sheet: `public/assets/pixel/hero_forge.png` (512×1920, 30 hàng × 8 cột, 114 khung) + `hero_forge.json`. Hero live hiện tại vẫn là v12; forge chỉ tích hợp thử trên nhánh này, chưa merge.

## Ma trận đã chụp (29 ảnh, `docs/art_tests/hero-forge/matrix/`)

- Ngày/hoàng hôn/đêm/nửa đêm: `day-idle-S/E/N/W`, `dusk-idle-S`, `night-idle-S`, `midnight-idle-S`.
- Mưa: `day-rain-idle-S`.
- Walk: `day-walk-S/E`, `night-walk-S`.
- Bắn súng trường: `day-shoot-rifle-S/E/N`, `night-shoot-rifle-E`.
- Melee: `day-melee-S/E`. Dash: `day-dash-S/E`. Hurt: `day-hurt-S`. Throw: `day-throw-S`. Interact: `day-interact-S`.
- Die: `day-die-S`, `night-die-S`.
- Wade: `day-wade` (wadeDepth=5, lội thật).
- Bối cảnh: `day-next-villager` (cạnh dân làng), `day-next-zombie` + `night-next-zombie` (cạnh zombie WALKER), `day-next-door` (cạnh cửa nhà sàn).

Chụp bằng `docs/art_tests/hero-forge/matrix.cjs` (vite port 5261, viewport 1920×1080, crop 200×200 từ `glCompositor.sceneCanvas` phóng 4×, chờ màn chào tan 15s). Probe xác nhận đúng forge (`hasForge:true`, img `hero_forge.png`).

## Kết quả xem mắt (đã kiểm bằng mắt thật)

- **PASS — đọc rõ cả ngày lẫn đêm:** khăn rằn caro đỏ–trắng, áo bà ba chàm, túi da hông phải, sẹo má trái, chân trần, viền sạch. Idle S/E/N/W khác nhau rõ (3 hướng vẽ riêng).
- **PASS — súng qua điểm hand cả 3 hướng:** `day-shoot-rifle-S/E/N` đều thấy súng trường cầm đúng tay, nòng hướng theo aimAngle. Đêm `night-shoot-rifle-E` cũng đọc được.
- **PASS — die:** hero nằm ngang đúng tư thế chết (khung cuối holdLast).
- **PASS — wade:** hero lội nước, nửa thân dưới chìm trong nước + sậy.
- **PASS — bối cảnh:** cạnh dân làng (ông già tóc bạc), cạnh zombie (WALKER), cạnh cửa nhà sàn đều đọc rõ, hero nổi hơn NPC/zombie nhờ tương phản.

## Vấn đề / lưu ý

1. **Ảnh die tối hơn hẳn ảnh ngày khác** (`day-die-S`, `night-die-S`): do hiệu ứng chết của game làm tối màn hình khi `isDead=true` (không phải lỗi sheet hay lỗi ma trận). Tư thế nằm vẫn đọc rõ.
2. **Ảnh shoot/melee/dash ban đầu chụp nhầm đêm + hướng S** (lần chụp 1–2): do 2 lỗi script — (a) quên `setTime(0.3)` trước các shot ngày; (b) `freeze` liên tiếp không render lại vì game đã ở PAUSED (loop chỉ render 1 khung khi vừa chuyển sang PAUSED). Đã sửa: thêm `setTime(0.3)` trước shot ngày + ép `menuDirty=true` trong `freeze`. Lần chụp 3 (29 ảnh hiện tại) đã đúng hết.
3. **Wade lần chụp 1 sai** (chỉ thấy cây dừa, không thấy hero): camera chưa snap tới player sau teleport. Đã sửa: `g.camera.snapTo(p.x, p.y)` sau teleport. Lần chụp 3 đúng (wadeDepth=5).
4. **Shot cạnh dân làng / cạnh cửa lần chụp 1 bị bỏ qua:** script dùng sai tên thuộc tính (`g.villagers`, `g.houses`). Đúng là `g.people` (dân làng) và `g.doors` (cửa). Đã sửa; lần chụp 3 có đủ 2 shot.
5. **Chưa chụp:** ma trận đầy đủ theo README 14.3 (4 mức tầm nhìn 216/270/324/405, 4 độ phân giải cửa sổ, trang bị khác ngoài súng trường, lớp phủ affix/relic). Bản thử này chỉ chụp 1 mức tầm nhìn (mặc định) + 1 độ phân giải (1920×1080) + súng trường. Nếu user duyệt forge thì chụp bổ sung trước khi merge.

## QA tự động (đã chạy trên nhánh)

- `check_sheet` PASS 0 WARN (`node scripts/check_sheet.cjs public/assets/pixel/hero_forge.json 52`).
- `art_as_shown` PASS 1:1 (`node scripts/art_as_shown.cjs public/assets/pixel/hero_forge.png 64 64 64`).
- Build pass (5,22s). `npm run check:fast` 122 OK / 0 FAIL (log `~/workspace/check-heroforge-fast.log`).
- `render_pixelspec` status `fail` chỉ vì `l_corners` (ngưỡng tool 10 quá chặt cho nhân vật 64×64 chi tiết — v12 cũng vậy, không phải lỗi art). `pixel_qa` status `warn` — `loop_seam` WARN 2.95 (tốt hơn v1 3.746).
- 33 màu (trong 24–40 theo R7; giống v12 32 màu + 1 màu #a08c5e tông tối của kem lót mặt dưới đuôi khăn).
