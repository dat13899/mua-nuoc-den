← [Mục 7](07-the-nao-la-dat-chuan.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 9 →](09-loi-da-gap-cach-tranh.md)

# 8. Công cụ kiểm tra

## 8.1 `scripts/art_as_shown.cjs`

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

## 8.2 Xem trong game (ảnh thật)

Dùng bản xem trước của app, trong console trình duyệt:

```js
const g = window.game;
const sc = g.glCompositor.sceneCanvas;           // khung cảnh 960x540 (720x540 nếu 4:3), đúng thứ game hiển thị
// cắt 64x64 quanh người chơi, phóng 7 lần bằng drawImage rồi chụp màn hình
```

- Bắt đầu: `g.startNewRun('VANGUARD','NORMAL')`, đóng các `dialog`, đặt `g.state = 'PLAYING'`.
- Ban ngày: `g.dayCycle.time01 = 0.25`. Ban đêm: `0.7`. Nhớ đặt cả `g.prevDayTime`.
- Màn chào che khung cảnh 10–20 giây sau khi chạy mới. Dùng hành động `wait` của trình duyệt rồi mới chụp.

## 8.3 `scripts/check_sheet.cjs`

```powershell
node scripts/check_sheet.cjs public/assets/pixel/hero_v11.json 52
```

Kiểm cấu trúc sheet (kích thước, khung rỗng, alpha, đen tuyền, chạm mép, chân so với neo, số màu, nhiễu). Bảng đầy đủ ở [mục 14.1](14-tich-hop-vao-game.md). Không chấm được "đẹp".

## 8.4 Mẫu sinh sheet

`docs/art_tests/hero_native.cjs`: bản thử hướng A cũ (lưới 32×32, khối 2×2). Còn dùng được **cách làm** (bản đồ ASCII cho mặt, code cho thân, hàm viền tự động, xuất sheet đúng khuôn `hero_v11.json`) nhưng phải đổi sang lưới 64×64 thật và đổi cỡ thân, đầu theo [mục 13](13-thiet-ke-nhan-vat-co-gu.md).
