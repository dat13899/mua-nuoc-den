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

## Ý tưởng chưa làm — vòng 2 (chỉ đề xuất, chưa làm)

Ưu tiên bản đồ 1 và chế độ vô tận, đề xuất ngày 29/11/2026 sau vòng 1:

1. Sửa tỉ lệ trâu và rùa vàng theo mắt thật: kiểm tra bằng mắt 29/11 thấy trâu cao 1,6–1,8 lần người chơi, rùa vàng dài 1,8–2,8 lần người, rùa còn khung xám mờ quanh sprite, có lúc nhân vật hiện trên mái nhà (nghi lỗi depth) — thu nhỏ trâu/rùa về tỉ lệ thật, sửa khung xám, kiểm tra lại depth nhà.
2. Chợ phiên đêm rằm ở bến: đêm trăng rằm, ghe chợ neo ở bến bán đồ hiếm (charm, đạn, thuốc) giá cao, chỉ mở một đêm, hết đêm là đi.
3. Đê bao chống lũ: dùng tre + đất đắp đê quanh nhà thấp, giảm ngập nhà đêm lũ, đê hư thì sáng hôm sau phải sửa lại.
4. Chó Mực đánh hơi đồ chìm: lúc nước ròng, Mực sủa khi gần đồ chìm dưới bùn, đào lên được sắt, dầu hoặc charm.
5. Bão lớn và trú bão trong đình: khi bão to sắp tới, dân làng chạy vào đình, người chơi phải gõ mõ tập hợp trước giờ bão, ai còn ngoài đồng thì sợ tăng nhanh.

Mỗi ý làm xong thì commit và push riêng, như vòng 1.
