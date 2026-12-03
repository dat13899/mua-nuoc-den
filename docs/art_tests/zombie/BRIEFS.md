# Brief vẽ lại zombie + boss (redraw-chars, nhóm 2)

Quy ước chung mọi loại: da xám-xanh (drownedFlesh), mắt phát sáng 2×2 (fx),
mặt méo + răng 3–4px đọc được ở cỡ thật, silhouette riêng đọc trong 0,3s,
H1 (1 hướng E, lật gương), khung 64×64 neo (32,61), cao ~50px (to ~56px).
Boss khung 128×128 neo (64,122). Palette chỉ từ DELTA_PALETTE + ramp hue-shift
(sáng ngả ấm, tối ngả lạnh), ≤40 màu/sheet, không đen/trắng tuyền, không bake bóng/FX.

## Ưu tiên cao (vẽ trước)
| Loại | Tính cách 1 câu | 3 màu chính + 1 nhấn (≤10%) | Đọc được ở cỡ nhỏ | Tham chiếu (lấy gì) |
|---|---|---|---|---|
| MENDER | Thầy lang chết đuối vẫn đi chữa cho bầy, điềm tĩnh, nguy hiểm vì hồi máu cả bầy. | xanh lá thẫm / vải xám xanh / da xám — nhấn: túi thuốc nâu đỏ + quầng xanh lá | Áo choàng rộng hình thang + túi thuốc to bên hông + quầng hồi máu (code) | ref-zom-mender-*: thầy lang áo choàng + túi thuốc (ảnh mẫu chung ref-style/ref-costume trong ref/); quầng = dấu hiệu gameplay |
| SLAMMER | Cục thịt ngu đần chỉ biết quật, hai tay chày to như cối giã. | da xám xanh / nâu đất / vải rách nâu — nhấn: nắm chày đỏ sậm | Hai nắm tay chày tròn to hẳn (rộng ~10px), thân trần, đầu nhỏ | ref-zom-slammer-a/b: ogre vạm vỡ, tay khổng lồ, búa đá giơ cao — lấy dáng tay chày + thế đứng rộng, BỎ giáp/vảy |
| LEECHER | Kẻ hút máu lầm lì, đỉa bám đầy người, miệng giác hút. | tím thẫm / nâu đỏ / da xám — nhấn: đỉa đỏ nâu | Đỉa phân đốt đỏ-nâu bám ngực/tay/mặt + miệng giác hút tròn | ref-zom-leecher-b: đỉa thật — lấy thân phân đốt, màu đỏ-nâu bóng ướt, đầu nhọn ngóc lên |
| BLINDER | Kẻ mù lần mò theo tiếng động, mặt bịt vải, sẹo chằng chịt. | xám tro / vải rách nâu / da xám — nhấn: dải bịt mắt vải sậm + sẹo đỏ | Dải vải bịt mắt ngang mặt (KHÔNG mắt), sẹo đỏ trên má; ĐÊM TẮT mắt phát sáng | ref-zom-blinder-a: mặt bịt vải, da rữa — lấy dải bịt mắt + sẹo, không lấy mắt |
| SPITTER | Cóc độc bò bốn chân, túi họng phồng to rồi phun bùn độc. | xanh lá độc / vàng lục / da xám — nhấn: túi họng hồng-xanh to | Túi họng tròn to gắn dưới cằm + mắt to lồi | ref-zom-spitter-a: cóc thật, túi thanh quản phồng hồng — lấy túi họng gắn cổ, mắt lồi |
| GRABBER | Ma da bò trườn, tay dài tới gối, vuốt trắng to. | xám xanh / nâu bùn / da tái — nhấn: vuốt trắng ngà | Tay dài hẳn tới gối + vuốt 3-4px, lưng gù, KHÔNG nón lá | ref-zom-grabber-a: ghoul tay dài vuốt to bò trườn — lấy tay dài + vuốt, dáng gù |

## Các loại còn lại
| Loại | Tính cách 1 câu | Màu chính + nhấn | Đọc được ở cỡ nhỏ |
|---|---|---|---|
| WALKER | Dân làng chết đuối đi thành bầy, dáng người chuẩn. | xanh lá xám / áo nâu rách / da xám — nhấn: dải áo rách trắng | Áo rách + cổ áo xộc xệch |
| RUNNER | Lội nước như chạy, lao tới dồn người vào góc. | đỏ gạch / da xám / quần tối — nhấn: NÓN LÁ (duy nhất giữ nón) | Nón lá + áo đỏ |
| TANK | Xác phình to nhất, vai rộng, quấn lưới cá. | xám chì / lưới nâu / da xám — nhấn: lưới cá quấn ngực | Vai rộng + lưới cá |
| EXPLODER | Bụng căng khí đầm lầy, bị hạ là nổ. | xanh lá tươi / da xám — nhấn: bụng tròn căng | Bụng tròn to, tay chân mảnh |
| STALKER | Bóng rừng đước, rễ xuyên người, lẩn trong tối. | tím thẫm / da xám — nhấn: mắt hồng tím, rễ đước | Áo choàng trùm + rễ trên lưng; mắt đêm tách xa |
| SUMMONER | Bà đồng nước giơ nhang gọi sông. | tím / vàng / da xám — nhấn: nhang + thắt lưng vàng | Áo choàng tím + nhang đỏ, khăn đỏ |
| SWIMMER | Lặn hụp như cá, lên bờ lết chậm. | xanh dương / da xám — nhấn: chân chèo xanh | Mũ bơi + chân chèo; tăng tương phản thân |
| DIVER | Kẻ lặn đồ nghề đầy đủ, mặt nạ phát sáng. | cam / xanh lặn / da xám — nhấn: mặt nạ cam | Mũ lặn cam + chân chèo cam |
| CLIMBER | Kẻ leo tay giơ vuốt, nụ cười răng. | xanh navy tối / da xám — nhấn: vuốt trắng | Tay giơ + vuốt; BỎ nón lá |
| BURROWER | Kẻ chui lùn gù, bao bùn nâu. | nâu bùn / da xám — nhấn: bao bùn | Lùn + gù + bao bùn (đổi tông nâu sáng hơn nền đất) |
| WISP | Lân tinh lơ lửng, ma áo choàng không chân. | xanh băng nhạt / da tái — nhấn: mắt cyan | Bay lơ lửng, áo choàng rách thành đuôi khói |
| CHARGER | Kẻ húc sừng trắng, thân nâu to, húc thẳng. | nâu / trắng sừng / da xám — nhấn: sừng trắng | Sừng trắng + thân to, đầu cúi |
| THROWER | Kẻ ném giơ tay cầm đá, miệng rộng đầy răng. | nâu / da xám — nhấn: hòn đá xám | Tay giơ cao cầm đá + miệng rộng |
| SCREAMER | Kẻ gào hai tay ôm đầu, miệng há đỏ. | xám / đỏ miệng / da xám — nhấn: miệng đỏ há to | Hai tay ôm đầu + miệng đỏ |

## Boss (khung 128×128, H3 S/E/N cho boss có thoại)
| Boss | Tính cách 1 câu | Màu chính + nhấn | Đọc được ở cỡ nhỏ |
|---|---|---|---|
| TYRANT (cá trê) | Thủy Quái khổng lồ, cá trê đỏ, râu dài, miệng đầy răng — GIỮ DÁNG CÁ TRÊ (user đã chốt). | xám bạc bụng / nâu đỏ lưng / da xám — nhấn: mắt đỏ + râu | Đầu cá bẹt rộng + râu dài + miệng răng |
| OVERLORD | Vua cá trê, giáp đen đỏ, mào gai, mắt đỏ rực. | đen đỏ / vàng đồng / xám — nhấn: mào gai vàng + mắt đỏ | Mào gai + giáp vai + râu dài |
| Boss cổ tích (Bà Hỏa...) | Các dạng biến hóa sau 5 giây: bà già lửa, dáng người + lửa. | đỏ lửa / đen khói / da tái — nhấn: ngọn lửa trên tay/đầu | Ngọn lửa + áo choàng đỏ |

Tham chiếu boss: ref-boss-tyrant-a/b (cá trê Mekong thật — đầu bẹt, bụng bạc, râu);
OVERLORD + Bà Hỏa lấy thêm ảnh tham chiếu khi tới lượt boss (cuối cùng).

## Layout sheet zombie (6 cột × 8 hàng, 64×64)
- R0 idle ×2 (220ms) · R1 walk ×4 (140ms) · R2 attack ×4 hitFrame=2 (105ms)
- R3 hurt ×1 · R4 stun ×2 · R5 die ×5 holdLast · R6 emerge ×4 · R7 special ×4
- JSON: anchor (32,61), points head/eyes theo từng loại, hitbox {x:15,y:8,w:34,h:53}.

## Layout sheet boss (8 cột × 7 hàng, 128×128, H3: mỗi hướng 1 sheet riêng hoặc 3 block hàng)
- Mỗi hướng: R0 idle ×4 · R1 walk ×6 · R2 attack1 ×5 hitFrame=2 · R3 attack2 ×5 hitFrame=2
- R4 hurt ×1 (cột 0) + roar ×4 (cột 1–4) · R5 die ×8 holdLast · R6 phase ×6
- JSON: anchor (64,122).

## Thumbnails silhouette 24×24
Chạy cùng engine: mỗi loại xuất 1 ảnh lineup 24px tô đặc + 2 phương án dáng
đã cân nhắc (ghi trong file này khi chốt):
- MENDER: (a) áo choàng thang + túi to — CHỌN (khác hẳn Walker); (b) áo choàng + gậy thuốc — loại (trùng Summoner).
- SLAMMER: (a) tay chày tròn to + thân trần — CHỌN; (b) tay cầm chày gỗ — loại (giống vũ khí, khó đọc).
- LEECHER: (a) đỉa bám vai/ngực + miệng hút — CHỌN; (b) vòi hút dài — loại (trùng Spitter).
- BLINDER: (a) bịt mắt + sẹo — CHỌN; (b) hốc mắt đen — loại (đêm vẫn cần tắt mắt, khó phân biệt).
- SPITTER: (a) bò 4 chân + túi họng — CHỌN; (b) đứng phun — loại (trùng Thrower).
- GRABBER: (a) tay tới gối + vuốt — CHỌN; (b) tay dài + nón — loại (nón trùng Runner).

## Brief boss — TYRANT + OVERLORD (vẽ cuối, sau 20 zombie thường)
- TYRANT: Thủy Quái cá trê khổng lồ, đầu bẹt rộng ~1/3 thân, miệng rộng đầy
  răng, râu dài 2 trên + 2 dưới, mắt nhỏ đỏ, lưng xám nâu đậm / bụng bạc,
  vây lưng liềm cao + đuôi chẻ sâu. 3 màu: xám bạc bụng / nâu đỏ lưng / da
  xám — nhấn: mắt đỏ + râu dài. Đọc được ở cỡ nhỏ: đầu cá bẹt + râu + miệng răng.
  Tham chiếu: ref-boss-tyrant-a (cá trê sông thật), -b (đầu cận cảnh, tỉ lệ
  đầu/thân), -c (side profile toàn thân: vây lưng liềm, đuôi chẻ, bụng bạc).
- OVERLORD: cùng thân cá trê + giáp đen đỏ (tấm giáp lưng/đầu viền vàng),
  mào gai vàng trên vây lưng, mắt đỏ rực to hơn, vây đuôi đỏ. 3 màu: đen đỏ /
  vàng đồng / xám — nhấn: mào gai vàng + mắt đỏ. Đọc được: mào gai + giáp vai
  + râu dài. Tham chiếu: ref-boss-tyrant-c (dáng) + mô tả redtail catfish
  (đầu rộng, miệng há, râu trắng dài, vây lưng cam-đỏ, bụng kem) từ tìm kiếm
  image-search 2026-12-04 (2 link tải lỗi 403/500 nên không lưu file).
- Thumbnail silhouette 24×24 (E-view, đầu phải): (a) đầu ngẩng 30° + thân
  chéo, đuôi chạm đất — CHỌN (đọc được đầu + râu + vây lưng, dáng tấn công);
  (b) nằm ngang phẳng như cá bơi — loại (trông như cá chết, không ra boss
  trên cạn); (c) cuộn chữ S — loại (đọc thành rắn, mất dáng cá trê).
- Mặt ASCII (S-view, đầu đối diện): mắt đỏ 4×2 hai bên đỉnh đầu, miệng rộng
  ngang 40px với 2 hàng răng, râu dài rủ 2 bên xuống đất.
- Layout: 128×128, 8 cột × 7 hàng × H3 (S rows 0–6, E 7–13, N 14–20),
  neo (64,122). idle ×4, walk ×6, attack1 (cắn) ×5 hitFrame=2,
  attack2 (húc) ×5 hitFrame=2, hurt ×1 + roar ×4, die ×8 holdLast, phase ×6.
