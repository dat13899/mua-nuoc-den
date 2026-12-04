← [Mục 13](13-thiet-ke-nhan-vat-co-gu.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 15 →](15-ve-map-va-vat-lon.md)

# 14. Tích hợp vào game và đảm bảo không lỗi hiển thị

Mục này trả lời: **làm sao chắc rằng nhân vật vẽ xong thì chơi không lỗi?** Làm lần lượt từng bước, mỗi bước có tiêu chí qua/trượt. Đây là danh sách kiểm tra cuối cùng của [mục 7](07-the-nao-la-dat-chuan.md).

## 14.1 Bước 1: kiểm sheet tự động (trước khi đụng code game)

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

## 14.2 Bước 2: nối vào code (danh sách phải đồng bộ)

Đổi sheet hero không chỉ là thay PNG. Phải sửa đồng bộ, theo thứ tự:

1. `public/assets/pixel/<tên>.png` và `<tên>.json`.
2. `src/assets.ts`, `finishHeroV11Sheet` (hoặc hàm tương ứng): điểm neo, tay cầm súng theo hướng (`handX`, `handY`), cổ (`neckY`), tên file, danh sách hoạt ảnh. **JSON không được đọc lúc chạy** nên phải ghi đúng ở đây.
3. `src/player.ts` (dòng ~22–45): bảng hàng / số khung / ms bị lặp lại. Phải trùng JSON.
4. **Lớp phủ cũ:** soát `Player.gear`, khăn Verlet, bó tre, can dầu, mái chèo, bùa, nón, vết ướt, hũ đom đóm, bong bóng tâm trạng, bóng tiếp đất. Với mỗi lớp: còn vẽ không, có đè lên sheet mới không, đặt đúng chỗ chưa (các lớp cũ tính theo thân 40×52). Tắt hoặc vẽ lại theo sheet mới (cờ `heroV11` hiện có làm mẫu).
5. `finishHeroSheet` (v10) và `finishHeroV11Sheet` cùng ghi `folkPortraits['VANGUARD']` và `hudOpPortrait`: bảo đảm sheet mới thắng chạy đua, nếu không chân dung HUD bị đè.
6. Súng cầm tay là lớp phủ `heldGuns` qua điểm `hand`: kiểm cho **cả ba hướng và khi bắn**, bàn tay nhân vật phải trùng báng súng.
7. `npm run build` phải qua (strict).

## 14.3 Bước 3: ma trận kiểm trong game (bắt buộc, có ảnh)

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

## 14.4 Bước 4: hiệu năng và độ bền

- Đo `g.render()` lặp 60 lần sau khi bake xong: mục tiêu ≤ 7 ms, hiện ~2,6 ms. Nhân vật mới không được làm tăng đáng kể (kích thước sheet 512×1920 ảnh nhỏ).
- Đóng gói: `npm run build`, kiểm dung lượng PNG (thường vài chục KB; trên 300 KB phải hỏi lý do).
- Chơi thử 3 phút ở 1080p toàn màn hình qua một vòng sáng-tối, quan sát nhấp nháy, rung điểm ảnh khi camera trượt.
- Lưu trước/sau (ảnh) và dòng lệnh đã chạy vào commit.

## 14.5 Bước 5: duyệt và hợp nhất

1. Gửi bộ ảnh ma trận cho người dùng ([R12](02-quy-tac-vang.md)). **Người dùng duyệt thì mới thay sheet cũ.** Giữ sheet cũ lại trong `docs/art_tests/old/` để quay lui.
2. Cập nhật JSON mẫu và danh sách trong mục này nếu có thay đổi.
3. Commit một lần, thông điệp gồm: tên nhân vật, kết quả `check_sheet`, ảnh nào đã chụp, WARN còn lại.
4. Push `master` (tự deploy). Sau deploy, mở https://game.btdat.io.vn/ kiểm lại một lần ở bản thật.

## 14.6 Quy tắc quay lui

Nếu sau khi lên bản thật phát hiện lỗi hiển thị: **khôi phục sheet cũ ngay** (một commit), rồi mới sửa tiếp. Không sửa vá trên bản đang chạy.
