# Tiến độ: Mùa Nước Đen

Cập nhật: 29/11/2026. File này ghi game đang làm tới đâu và việc gì còn dở, để lúc nào cũng làm tiếp được. Quy tắc kỹ thuật và cấu trúc code nằm ở [CLAUDE.md](../CLAUDE.md).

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

### Còn thô, cần vẽ lại

Ưu tiên theo mức hay gặp trong game:

1. Cò bay, chim sẻ trên ruộng, đèn trời đang bay, hoa đăng, thùng trôi sông.
2. Rùa vàng, nghêu, bom cũ, chai thư (bản trong `game.ts`), xác ghe mắc cạn.
3. Ma trơi, mắt Người Chìm rình, ma ảo giác, đèn khách lạ.
4. Trẻ con, dân quân đi tuần, bàn thợ, cột đo nước, bè chuối.
5. Nhóm "tạm được" cần nâng lên:
   - Các con vật: trâu, chó Mực, cá sấu, Thuồng Luồng, ma lai.
   - Ghe, xuồng: ghe ma, ghe chợ, xuồng dọc sông, ghe chợ đen.
   - Công trình: đình, sân khấu, cống, ổ Người Chìm, chuồng vịt.
   - Các bẫy còn lại trong `village.ts`.

Danh sách đầy đủ kèm vị trí code có thể lập lại bằng cách tìm các khối vẽ dùng `ctx.fillRect` hoặc hàm `r(...)` trực tiếp. Xem mục "Vẽ asset" trong CLAUDE.md.

## Cách làm tiếp

1. Chạy `npm install`, rồi `npm run dev` (http://localhost:3000).
2. Đọc [CLAUDE.md](../CLAUDE.md), đặc biệt mục **Working rules**.
3. Chọn việc trong danh sách "Còn thô" ở trên. Viết hàm vẽ mới vào file sprite cùng nhóm, rồi thay khối `fillRect` cũ bằng một lệnh gọi hàm đó.
4. Kiểm tra theo thứ tự:
   - `npm run build` và `npm run check`;
   - mở game, dịch người chơi tới chỗ asset bằng `window.game`, chụp xem;
   - FPS không được tăng quá 7 ms mỗi khung.
5. Commit từng phần, push lên `master` (tự deploy). Sau đó cập nhật bảng ở file này.

## Ý tưởng chưa làm

- Vòng lặp "5 ý tưởng → làm → lặp lại" đã dừng khi chạm 80% mức dùng tuần.
- Muốn mở lại thì bắt đầu bằng 5 ý tưởng mới, ưu tiên bản đồ 1 và chế độ vô tận.
- Mỗi ý làm xong thì commit và push riêng.
