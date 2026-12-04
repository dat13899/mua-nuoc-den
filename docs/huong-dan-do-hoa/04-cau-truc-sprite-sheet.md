← [Mục 3](03-co-chuan.md) | [Mục lục](../../README.md#huong-dan-do-hoa) | [Mục 5 →](05-quy-trinh-thiet-ke-sprite.md)

# 4. Cấu trúc sprite sheet

## 4.1 Bố cục

- Mỗi thực thể một file PNG trong `public/assets/pixel/`. Tên: `hero_*.png`, `zom_*.png`, `npc_*.png`, `prop_*.png`, `boss_*.png`.
- **Mỗi hàng = một hoạt ảnh của một hướng.** Hàng ngắn để trống phần cuối, không nhét hoạt ảnh khác vào.
- Hướng vẽ: S (nhìn xuống), E (nhìn sang phải), N (nhìn lên). Hướng W lật gương từ E. Người Chìm thường và thú nhỏ chỉ cần E.
- Nền trong suốt. Không bake bóng, không bake FX.

## 4.2 Metadata (`<tên>.json` cạnh PNG)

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

## 4.3 Hoạt ảnh tối thiểu

| Loại | Bắt buộc | Nên có |
|---|---|---|
| Hero | idle ×4, walk ×8, shoot ×2, hurt ×1, die ×5 (3 hướng) | dash ×3, melee ×4 (khung trúng = 2), wade ×6, throw ×3, interact ×2 |
| NPC | idle ×2, walk ×4 | work ×2–4 (theo nghề), wave ×2, talk ×2, flee ×4 |
| Người Chìm | idle ×2, walk ×2–6, attack (≥ 2 khung báo trước + khung trúng), hurt ×1, die ×5 | emerge ×4, stun ×2, đòn riêng của loại |
| POI | mỗi **trạng thái** là một khung ([mục 6.4](06-quy-tac-rieng-tung-loai.md)) | vòng lặp nhỏ 2–4 khung |

Các quy tắc hoạt ảnh:

1. **Báo trước rồi mới đánh.** Mọi đòn của quái có ≥ 2 khung lấy đà trước `hitFrame` để người chơi kịp né.
2. **Chân không trượt.** Nhún, lắc người chỉ dịch phần thân; chân đứng yên trên điểm neo (trừ khi đang lướt hay bị đẩy).
3. **`hurt` chỉ 1 khung.** Chớp trắng và giật lùi do game làm (`tints`).
4. **`die` kết thúc nằm yên**, giữ khung cuối. Game cho tan/chìm sau đó.
5. **Vòng lặp khép kín:** khung cuối nối mượt vào khung đầu.
6. **Nhịp theo tính cách:** người chơi nhanh (60–90 ms/khung), dân làng thong thả (140–400), Người Chìm lê (120–160).
7. **Khung chạm đất của walk** (khung 0 và giữa chu kỳ) là lúc game phát tiếng bước chân và in dấu chân.
8. **Có chuyển động phụ trễ một nhịp:** khăn, tóc, đuôi, túi đung đưa chậm hơn thân. Đây là thứ làm nhân vật "sống".
