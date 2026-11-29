# Mùa Nước Đen

Game bắn súng sinh tồn pixel nhìn từ trên xuống, lấy bối cảnh một làng ngập nước ở miền Tây. Ban ngày nước ròng thì đi khám phá, ban đêm thì giữ làng trước Người Chìm. Toàn bộ hình ảnh và âm thanh đều được tạo bằng code (TypeScript + Vite, không dùng engine).

- Chơi: https://game.btdat.io.vn/ (mỗi lần push lên `master` sẽ tự deploy)
- **Tiến độ và việc cần làm tiếp:** [docs/PROGRESS.md](docs/PROGRESS.md)
- **Cấu trúc code và các quy tắc đã rút ra:** [CLAUDE.md](CLAUDE.md)

## Chạy

```powershell
npm install
npm run dev     # http://localhost:3000
npm run build   # kiểm tra kiểu (strict) và đóng gói vào dist/
npm run check   # các bài tự kiểm tra logic trong scripts/
```
