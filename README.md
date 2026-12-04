# Mùa Nước Đen

Game bắn súng sinh tồn pixel nhìn từ trên xuống, lấy bối cảnh một làng ngập nước ở miền Tây. Ban ngày nước ròng thì đi khám phá, ban đêm thì giữ làng trước Người Chìm. Toàn bộ âm thanh và phần lớn hình ảnh được tạo bằng code (TypeScript + Vite, không dùng engine).

- Chơi: https://game.btdat.io.vn/ (mỗi lần push lên `master` sẽ tự deploy)
- Tiến độ và việc cần làm tiếp: [docs/PROGRESS.md](docs/PROGRESS.md)
- Cấu trúc code và quy tắc làm việc: [CLAUDE.md](CLAUDE.md)
- **Đồ họa: đọc mục [Hướng dẫn đồ họa](#huong-dan-do-hoa) bên dưới trước khi vẽ hoặc sửa bất cứ hình nào.**

## Chạy

```powershell
npm install
npm run dev          # http://localhost:3000
npm run build        # kiểm tra kiểu (strict) và đóng gói vào dist/
npm run check:fast   # các bài tự kiểm tra logic trong scripts/
```

---

<a id="huong-dan-do-hoa"></a>
# Hướng dẫn đồ họa

Dành cho người và AI (Muse AI) vẽ nhân vật, NPC, Người Chìm (zombie) và POI / đồ vật bằng sprite sheet. Mục tiêu của tài liệu này: **làm cho hình vẽ ra trông đúng như người vẽ muốn, ngay trong game**, không chỉ trong file PNG.

- [0. Tóm tắt 1 phút](docs/huong-dan-do-hoa/00-tom-tat-1-phut.md)
- [1. Vì sao hình vẽ từng xấu dần (bài học, vẫn còn đúng)](docs/huong-dan-do-hoa/01-vi-sao-hinh-ve-xau-dan.md)
- [2. Quy tắc vàng](docs/huong-dan-do-hoa/02-quy-tac-vang.md)
- [3. Cỡ chuẩn (hướng B: 1 điểm ảnh = 1 đơn vị thế giới)](docs/huong-dan-do-hoa/03-co-chuan.md)
- [4. Cấu trúc sprite sheet](docs/huong-dan-do-hoa/04-cau-truc-sprite-sheet.md)
- [5. Quy trình thiết kế một sprite (9 bước)](docs/huong-dan-do-hoa/05-quy-trinh-thiet-ke-sprite.md)
- [6. Quy tắc riêng từng loại](docs/huong-dan-do-hoa/06-quy-tac-rieng-tung-loai.md)
- [7. Thế nào là đạt chuẩn](docs/huong-dan-do-hoa/07-the-nao-la-dat-chuan.md)
- [8. Công cụ kiểm tra](docs/huong-dan-do-hoa/08-cong-cu-kiem-tra.md)
- [9. Lỗi đã gặp, cách tránh](docs/huong-dan-do-hoa/09-loi-da-gap-cach-tranh.md)
- [10. Giao việc cho Muse AI (mẫu lời nhắc)](docs/huong-dan-do-hoa/10-giao-viec-cho-muse-ai.md)
- [11. Các lỗi đồ họa còn lại (kiểm kê ngày 4/12/2026)](docs/huong-dan-do-hoa/11-cac-loi-do-hoa-con-lai.md)
- [12. Hai hướng sửa (đã chọn B)](docs/huong-dan-do-hoa/12-hai-huong-sua.md)
- [13. Thiết kế nhân vật có gu, sống động, có chiều sâu (64×64 thật)](docs/huong-dan-do-hoa/13-thiet-ke-nhan-vat-co-gu.md)
- [14. Tích hợp vào game và đảm bảo không lỗi hiển thị](docs/huong-dan-do-hoa/14-tich-hop-vao-game.md)
- [15. Vẽ map và vật thể lớn (nền, công trình, cây, ghe, cầu)](docs/huong-dan-do-hoa/15-ve-map-va-vat-lon.md)
- [16. Liên quan](docs/huong-dan-do-hoa/16-lien-quan.md)
