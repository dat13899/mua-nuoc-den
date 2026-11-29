// Bo dem FPS that, tach rieng de test duoc bang Node (khong dung DOM).
//
// Bo dem cu (game.ts, tu baseline) dem so khung trong cua so 0,5 s roi reset ca
// khung lan thoi gian ve 0. No co 2 benh dan toi so hien 10-11 FPS trong khi
// logic + ve chi ~7 ms/khung (du ngan sach cho >60 FPS):
//  1. Mot khung giat le (baking sprite, sinh map, GC — de dang 200-500 ms) chiem
//     tron ca cua so 0,5 s: vi du 1 khung 400 ms + 6 khung 16,7 ms = 7 khung /
//     0,5 s -> hien 14 FPS, du may chay deu 60 FPS ca truoc lan sau giat do.
//     Cua so reset lai vut luon phan du, nen so hien nhay loan thay vi on dinh.
//  2. No lay timestamp cua requestAnimationFrame lam dong ho duy nhat. Timestamp
//     nay la thoi diem vsync BAT DAU khung, khong phai luc JS chay — khi trinh
//     duyet don khung (present/compositor ban, tab bi bop) thi khoang cach giua
//     2 timestamp rAF phinh ra du logic + ve chi 7 ms, nen so do duoc la toc do
//     present cua trinh duyet chu khong phai toc do game ve. Do that trong
//     headless Chrome (SwiftShader, khong GPU) ngay 30/11: logic 1,2 ms + ve
//     13-18 ms nhung rAF chi 2,8 khung/s (khung ~333 ms) — ~315 ms/khung nam o
//     present, khong phai o code game; bo dem cu cung chi do duoc toc do present do.
//
// Bo dem moi: EMA khoang cach giua 2 khung do bang performance.now() (mot dong
// ho duy nhat, luc JS chay that), giat >500 ms bi kep (tab an/sinh map khong
// keo so xuong), va hien them "khung ms" de doi chieu ngay: FPS = 1000/khung,
// khung ~= logic + ve + present. Neu khung >> logic + ve thi co chai nam o
// present/vsync cua trinh duyet, khong phai o code game.
export class FpsCounter {
  /** EMA khoang cach giua 2 khung (ms); khoi dong o 16,7 ms = 60 FPS. */
  frameMs = 16.7;
  private lastNow = 0;
  private started = false;

  /** Goi dau moi khung rAF voi performance.now() hien tai. */
  tick(now: number): void {
    if (!this.started) {
      this.started = true;
      this.lastNow = now;
      return;
    }
    let dt = now - this.lastNow;
    this.lastNow = now;
    if (!(dt > 0)) dt = 0.01; // cung timestamp (2 rAF cung vsync): tranh chia 0
    if (dt > 500) dt = 500; // giat le (tab an, sinh map, bake sprite): kep, khong keo FPS xuong
    this.frameMs += (dt - this.frameMs) * 0.12;
  }

  /** FPS lam tron tu EMA khoang cach khung. */
  get fps(): number {
    return Math.max(1, Math.round(1000 / Math.max(1, this.frameMs)));
  }

  /** Ve tran moi (sinh map co the giat vai tram ms): dem lai tu dau. */
  reset(): void {
    this.started = false;
    this.frameMs = 16.7;
  }
}
