// Trò chơi sân làng: 20 trò cược với trẻ con/dân làng (ô ăn quan, lò cò,
// đánh quay, đá gà, tứ sắc, kéo co...). Trước đây mỗi trò là một khối if
// ~22 dòng trong tryDeltaInteract + một nhánh prompt + một nhãn đồng hồ +
// một chấm bản đồ + một ô plaza — giờ tất cả cùng đọc một bảng YARD_GAMES
// duy nhất. Thêm một trò cược mới chỉ cần thêm một dòng vào YARD_GAMES
// (đúng vị trí trong thứ tự tương tác muốn ưu tiên) + một kind mới vào
// PLAZA_FIGURE_DRAW; spawn (neo vạch kẻ/xoắn ốc) vẫn ở Game vì dùng chung
// mảng `taken` với các điểm sinh khác. Đu (swing) và võng (hammock)
// KHÔNG theo khung cược (đu bớt sợ + máu, võng tua thời gian + kiểm tra
// Người Chìm gần đó) nên giữ code riêng trong Game.
export type YardGameId = 'cockRing' | 'tuSac' | 'daCau' | 'caKheo' | 'nemCon' | 'choiU' | 'rongRan' | 'cuopCo' | 'oAnQuan' | 'hideSeek' | 'blindGoat' | 'chuyen' | 'spinTop' | 'moCau' | 'loCo' | 'horseChess' | 'tugRope' | 'jumpRope' | 'sackRace' | 'marbles';

export interface YardGameDef {
  id: YardGameId;
  /** kind hình người trong PLAZA_FIGURE_DRAW (bảng vẽ sân làng). */
  kind: number;
  /** Cửa giờ chơi được (time01), null = chơi được cả ngày. */
  window: [number, number] | null;
  /** Tiền cược, 0 = chơi không cược (kéo co, nhảy dây). */
  bet: number;
  /** Tiền thắng (cộng thêm, không trừ cược trước). */
  win: number;
  /** Xác suất thắng. */
  winP: number;
  /** Sợ bớt khi thắng / sợ TĂNG khi thua (audit 1.1: thua khong duoc bot so nua). */
  winFear: number;
  loseFear: number;
  playedMsg: string;
  windowMsg: string | null;
  needMsg: string | null;
  winMsg: string;
  loseMsg: string;
  promptPlayed: string;
  promptReady: string;
  promptNotYet: string | null;
  /** Nhãn đồng hồ, null = trò không có nhãn (đá cầu). */
  clockLabel: string | null;
  /** Nhãn đồng hồ có ẩn sau khi đã chơi hôm nay không (kéo co/tứ sắc: không). */
  clockCheckPlayed: boolean;
  dotColor: string;
}

/** Toàn bộ trò cược sân làng, theo đúng thứ tự tương tác cũ trong tryDeltaInteract. */
export const YARD_GAMES: YardGameDef[] = [
  // Vong 26 — da ga o san lang: ban ngay da 1 tran/ngay, cuoc $5, thang +$7 bot 10 so, thua mat $5 them 5 so
  { id: 'cockRing', kind: 69, window: null, bet: 5, win: 7, winP: 0.4, winFear: 10, loseFear: 5, playedMsg: "Hôm nay đá rồi, mai đá tiếp", windowMsg: null, needMsg: "Đá gà cần cược $5 — trong túi không đủ tiền", winMsg: "Gà chọi đá trúng cựa, thắng oanh liệt! +$7, bớt 10 sợ", loseMsg: "Gà chọi thua chạy mất dép, mất $5 cược — thêm 5 sợ", promptPlayed: "ĐÁ GÀ (hôm nay đá rồi)", promptReady: "ĐÁ GÀ VỚI DÂN LÀNG (cược $5, thắng +$7, bớt 10 sợ — 1 trận/ngày)", promptNotYet: null, clockLabel: " · ĐÁ GÀ", clockCheckPlayed: true, dotColor: "#e83828" },
  // Vong 26 — danh bai tu sac o san lang: chieu toi (0.45-0.6) danh 1 van/ngay, cuoc $5, thang +$6 bot 10 so, thua mat $5 them 5 so
  { id: 'tuSac', kind: 70, window: [0.45, 0.6], bet: 5, win: 6, winP: 0.45, winFear: 10, loseFear: 5, playedMsg: "Hôm nay đánh rồi, mai đánh tiếp", windowMsg: "Tứ sắc chỉ đánh chiều tối thôi, giờ dân còn đi làm", needMsg: "Đánh tứ sắc cần cược $5 — trong túi không đủ tiền", winMsg: "Ù! Thắng ván tứ sắc, cả chiếu vỗ tay — +$6, bớt 10 sợ", loseMsg: "Thua ván tứ sắc, mất $5 cược — thêm 5 sợ", promptPlayed: "TỨ SẮC (hôm nay đánh rồi)", promptReady: "ĐÁNH BÀI TỨ SẮC (cược $5, thắng +$6, bớt 10 sợ — 1 ván/ngày)", promptNotYet: "CHIẾU TỨ SẮC (chiều tối mới đánh được)", clockLabel: " · TỨ SẮC", clockCheckPlayed: false, dotColor: "#f08a20" },
  // Vòng 44 — chơi đá cầu ở sân làng buổi chiều với trẻ con: chiều (0.3–0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'daCau', kind: 79, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay đá cầu rồi, mai chơi tiếp", windowMsg: "Đá cầu chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi đá cầu cần cược $5 — trong túi không đủ tiền", winMsg: "Đá cầu qua lại mấy chục nhịp không rơi, cả bọn vỗ tay reo hò! +$7, bớt 15 sợ", loseMsg: "Đá hụt quả cầu, nó rơi tõm xuống sân, thua rồi — mất $5 cược, thêm 5 sợ", promptPlayed: "ĐÁ CẦU (hôm nay chơi rồi)", promptReady: "CHƠI ĐÁ CẦU VỚI TRẺ CON (cược $5, thắng +$7, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "ĐÁ CẦU (buổi chiều mới chơi được)", clockLabel: null, clockCheckPlayed: false, dotColor: "#f0a050" },
  // Vòng 43 — chơi cà kheo ở sân làng buổi chiều với trẻ con: chiều (0.3–0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'caKheo', kind: 80, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay đi cà kheo rồi, mai chơi tiếp", windowMsg: "Cà kheo chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi cà kheo cần cược $5 — trong túi không đủ tiền", winMsg: "Đi cà kheo cao vút qua cả hàng rào, cả bọn vỗ tay reo hò! +$7, bớt 15 sợ", loseMsg: "Cà kheo nghiêng ngả rồi ngã chúi xuống sân, thua rồi — mất $5 cược, thêm 5 sợ", promptPlayed: "CÀ KHEO (hôm nay chơi rồi)", promptReady: "CHƠI CÀ KHEO VỚI TRẺ CON (cược $5, thắng +$7, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "CÀ KHEO (buổi chiều mới chơi được)", clockLabel: " · CÀ KHEO", clockCheckPlayed: true, dotColor: "#f0a050" },
  // Vòng 42 — chơi ném còn ở sân làng buổi chiều với trẻ con: chiều (0.3–0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'nemCon', kind: 78, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay ném còn rồi, mai chơi tiếp", windowMsg: "Ném còn chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi ném còn cần cược $5 — trong túi không đủ tiền", winMsg: "Quả còn bay vút qua vòng tre, cả bọn vỗ tay reo hò! +$7, bớt 15 sợ", loseMsg: "Quả còn rơi chệch vòng tre, thua rồi — mất $5 cược, thêm 5 sợ", promptPlayed: "NÉM CÒN (hôm nay chơi rồi)", promptReady: "CHƠI NÉM CÒN VỚI TRẺ CON (cược $5, thắng +$7, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "NÉM CÒN (buổi chiều mới chơi được)", clockLabel: " · NÉM CÒN", clockCheckPlayed: true, dotColor: "#f0a050" },
  // Vòng 41 — chơi ù ở sân làng buổi chiều với trẻ con: chiều (0.3–0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'choiU', kind: 77, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay chơi ù rồi, mai chơi tiếp", windowMsg: "Chơi ù chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi ù cần cược $5 — trong túi không đủ tiền", winMsg: "Ù một hơi dài chạy khắp sân không ai bắt được, cả bọn cười bò! +$7, bớt 15 sợ", loseMsg: "Ù chưa hết hơi đã bị chạm vai, thua rồi — mất $5 cược, thêm 5 sợ", promptPlayed: "CHƠI Ù (hôm nay chơi rồi)", promptReady: "CHƠI Ù VỚI TRẺ CON (cược $5, thắng +$7, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "CHƠI Ù (buổi chiều mới chơi được)", clockLabel: " · CHƠI Ù", clockCheckPlayed: true, dotColor: "#f0a050" },
  // Vòng 40 — chơi rồng rắn lên mây ở sân làng buổi chiều với trẻ con: chiều (0.3–0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'rongRan', kind: 81, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Rồng rắn lên mây chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi rồng rắn lên mây cần cược $5 — trong túi không đủ tiền", winMsg: "Rồng rắn uốn lượn qua mặt thầy thuốc, cả đoàn cười vang cả sân! +$7, bớt 15 sợ", loseMsg: "Thầy thuốc bắt được đuôi rồng, đoàn rắn đứt khúc mất rồi — mất $5 cược, thêm 5 sợ", promptPlayed: "RỒNG RẮN LÊN MÂY (hôm nay chơi rồi)", promptReady: "CHƠI RỒNG RẮN LÊN MÂY VỚI TRẺ CON (cược $5, thắng +$7, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "RỒNG RẮN LÊN MÂY (buổi chiều mới chơi được)", clockLabel: " · RỒNG RẮN", clockCheckPlayed: true, dotColor: "#f0a050" },
  // Vòng 39 — chơi cướp cờ ở sân làng buổi chiều với trẻ con: chiều (0.3–0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'cuopCo', kind: 76, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Cướp cờ chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi cướp cờ cần cược $5 — trong túi không đủ tiền", winMsg: "Chạy như bay cướp được cờ đỏ, trẻ con hò reo cả sân! +$7, bớt 15 sợ", loseMsg: "Chạy hụt cờ, đối phương cướp trước mất rồi — mất $5 cược, thêm 5 sợ", promptPlayed: "CƯỚP CỜ (hôm nay chơi rồi)", promptReady: "CHƠI CƯỚP CỜ VỚI TRẺ CON (cược $5, thắng +$7, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "CƯỚP CỜ (buổi chiều mới chơi được)", clockLabel: " · CƯỚP CỜ", clockCheckPlayed: true, dotColor: "#f0a050" },
  // Vong 27 — choi o an quan buoi sang voi tre con o san lang: sang (0.05-0.3) choi 1 van/ngay, cuoc $5, thang +$7 bot 10 so, thua mat $5 them 5 so
  { id: 'oAnQuan', kind: 71, window: [0.05, 0.3], bet: 5, win: 7, winP: 0.4, winFear: 10, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Ô ăn quan chỉ chơi buổi sáng thôi, giờ trẻ con đi học rồi", needMsg: "Chơi ô ăn quan cần cược $5 — trong túi không đủ tiền", winMsg: "Ăn hết quan, thắng ván ô ăn quan! Trẻ con vỗ tay rần rần — +$7, bớt 10 sợ", loseMsg: "Thua ván ô ăn quan, mất $5 cược — thêm 5 sợ", promptPlayed: "Ô ĂN QUAN (hôm nay chơi rồi)", promptReady: "CHƠI Ô ĂN QUAN VỚI TRẺ CON (cược $5, thắng +$7, bớt 10 sợ — 1 ván/ngày)", promptNotYet: "BÀN Ô ĂN QUAN (buổi sáng mới chơi được)", clockLabel: " · Ô ĂN QUAN", clockCheckPlayed: true, dotColor: "#e8a040" },
  // Vòng 38 — chơi trốn tìm ở sân làng buổi chiều với trẻ con: chiều (0.3-0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'hideSeek', kind: 75, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Trốn tìm chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi trốn tìm cần cược $5 — trong túi không đủ tiền", winMsg: "Đếm tới mười, mò ra đứa trốn sau bụi cỏ — trẻ con la ó cả sân! +$7, bớt 15 sợ", loseMsg: "Tìm mãi không ra ai, trẻ con cười trốn sau gốc cây — mất $5 cược, thêm 5 sợ", promptPlayed: "TRỐN TÌM (hôm nay chơi rồi)", promptReady: "CHƠI TRỐN TÌM VỚI TRẺ CON (cược $5, thắng +$7, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "TRỐN TÌM (buổi chiều mới chơi được)", clockLabel: " · TRỐN TÌM", clockCheckPlayed: true, dotColor: "#f0a050" },
  // Vòng 37 — chơi bịt mắt bắt dê ở sân làng buổi chiều với trẻ con: chiều (0.3-0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'blindGoat', kind: 74, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Bịt mắt bắt dê chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi bịt mắt bắt dê cần cược $5 — trong túi không đủ tiền", winMsg: "Bịt mắt mò trúng con dê con, trẻ con cười vang cả sân! +$7, bớt 15 sợ", loseMsg: "Mò hụt con dê, loạng choạng suýt ngã — mất $5 cược, thêm 5 sợ", promptPlayed: "BỊT MẮT BẮT DÊ (hôm nay chơi rồi)", promptReady: "BỊT MẮT BẮT DÊ VỚI TRẺ CON (cược $5, thắng +$7, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "BỊT MẮT BẮT DÊ (buổi chiều mới chơi được)", clockLabel: " · BỊT MẮT", clockCheckPlayed: true, dotColor: "#f08a20" },
  // Vòng 36 — chơi chuyền ở sân làng buổi chiều với trẻ con: chiều (0.3-0.45) chơi 1 ván/ngày, cược $5, thắng (40%) +$7 bớt 10 sợ, thua mất $5 thêm 5 sợ
  { id: 'chuyen', kind: 89, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 10, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Chơi chuyền chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi chuyền cần cược $5 — trong túi không đủ tiền", winMsg: "Chuyền 5 hòn sỏi thoăn thoắt không rớt hòn nào! +$7, bớt 10 sợ", loseMsg: "Sỏi chuyền rớt lả tả, mất $5 cược — thêm 5 sợ", promptPlayed: "CHƠI CHUYỀN (hôm nay chơi rồi)", promptReady: "CHƠI CHUYỀN VỚI TRẺ CON (cược $5, thắng +$7, bớt 10 sợ — 1 ván/ngày)", promptNotYet: "CHƠI CHUYỀN (buổi chiều mới chơi được)", clockLabel: " · CHUYỀN", clockCheckPlayed: true, dotColor: "#e88030" },
  // Vòng 35 — chơi đánh quay ở sân làng buổi chiều với trẻ con: chiều (0.3-0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 10 sợ, thua mất $5 thêm 5 sợ
  { id: 'spinTop', kind: 73, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 10, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Đánh quay chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi đánh quay cần cược $5 — trong túi không đủ tiền", winMsg: "Con quay tre quay tít trên sân, trẻ con reo ầm ĩ! +$7, bớt 10 sợ", loseMsg: "Con quay văng ra ngoài sân, mất $5 cược — thêm 5 sợ", promptPlayed: "ĐÁNH QUAY (hôm nay chơi rồi)", promptReady: "CHƠI ĐÁNH QUAY VỚI TRẺ CON (cược $5, thắng +$7, bớt 10 sợ — 1 ván/ngày)", promptNotYet: "CON QUAY (buổi chiều mới chơi được)", clockLabel: " · ĐÁNH QUAY", clockCheckPlayed: true, dotColor: "#f08a20" },
  // Vòng 34 — chơi kéo mo cau buổi chiều với trẻ con: chiều (0.3-0.45) chơi 1 ván/ngày, cược $3, thắng (40%) +$7 bớt 10 sợ, thua mất $5 thêm 5 sợ
  { id: 'moCau', kind: 90, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 10, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Kéo mo cau chỉ chơi buổi chiều thôi, sáng trẻ con đi học rồi", needMsg: "Chơi kéo mo cau cần cược $5 — trong túi không đủ tiền", winMsg: "Kéo mo cau vù vù qua sân, trẻ con cười rần rần! +$7, bớt 10 sợ", loseMsg: "Mo cau vướng đá lật nhào, mất $5 cược — thêm 5 sợ", promptPlayed: "KÉO MO CAU (hôm nay chơi rồi)", promptReady: "CHƠI KÉO MO CAU VỚI TRẺ CON (cược $5, thắng +$7, bớt 10 sợ — 1 ván/ngày)", promptNotYet: "MO CAU (buổi chiều mới chơi được)", clockLabel: " · KÉO MO", clockCheckPlayed: true, dotColor: "#f08a20" },
  // Vòng 33 — chơi lò cò buổi sáng với trẻ con: sáng (0.05-0.3) chơi 1 ván/ngày, cược $3, thắng (45%) +$6 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'loCo', kind: 72, window: [0.05, 0.3], bet: 5, win: 6, winP: 0.45, winFear: 15, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Lò cò chỉ chơi buổi sáng thôi, giờ trẻ con đi học rồi", needMsg: "Chơi lò cò cần cược $5 — trong túi không đủ tiền", winMsg: "Nhảy lò cò một chân tới đích, không chạm vạch! +$6, bớt 15 sợ", loseMsg: "Nhảy lò cò đạp trúng vạch, mất $5 cược — thêm 5 sợ", promptPlayed: "LÒ CÒ (hôm nay chơi rồi)", promptReady: "CHƠI LÒ CÒ VỚI TRẺ CON (cược $5, thắng +$6, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "Ô LÒ CÒ (buổi sáng mới chơi được)", clockLabel: " · LÒ CÒ", clockCheckPlayed: true, dotColor: "#f08a20" },
  // Vong 28 — choi co ca ngua buoi chap toi o san lang: chap toi (0.6-0.75) choi 1 van/ngay, cuoc $5, thang +$7 bot 10 so, thua mat $5 them 5 so
  { id: 'horseChess', kind: 91, window: [0.6, 0.75], bet: 5, win: 7, winP: 0.4, winFear: 10, loseFear: 5, playedMsg: "Hôm nay chơi rồi, mai chơi tiếp", windowMsg: "Cờ cá ngựa chỉ chơi buổi chập tối thôi, giờ dân làng đang ăn cơm rồi", needMsg: "Chơi cờ cá ngựa cần cược $5 — trong túi không đủ tiền", winMsg: "Ngựa về chuồng trước, thắng ván cờ cá ngựa! +$7, bớt 10 sợ", loseMsg: "Thua ván cờ cá ngựa, mất $5 cược — thêm 5 sợ", promptPlayed: "CỜ CÁ NGỰA (hôm nay chơi rồi)", promptReady: "CHƠI CỜ CÁ NGỰA (cược $5, thắng +$7, bớt 10 sợ — 1 ván/ngày)", promptNotYet: "BÀN CỜ CÁ NGỰA (chập tối mới chơi được)", clockLabel: " · CÁ NGỰA", clockCheckPlayed: true, dotColor: "#f08a20" },
  // Vong 25 — keo co o san lang: chieu (0.3-0.45) choi 1 van/ngay voi dan lang, cuoc $3, thang +$4 bot 10 so, thua mat $3 them 5 so
  { id: 'tugRope', kind: 65, window: [0.3, 0.45], bet: 3, win: 4, winP: 0.4, winFear: 10, loseFear: 5, playedMsg: "Hôm nay kéo rồi, mai kéo tiếp", windowMsg: "Kéo co chỉ chơi buổi chiều thôi, giờ dân còn đi làm", needMsg: "Kéo co cần cược $3 — trong túi không đủ tiền", winMsg: "Kéo co thắng vang trời! Cả đội hò reo — +$4, bớt 10 sợ", loseMsg: "Kéo co thua sấp mặt, cả làng cười ồ — thêm 5 sợ", promptPlayed: "KÉO CO (hôm nay kéo rồi)", promptReady: "KÉO CO VỚI DÂN LÀNG (cược $3, thắng +$4, bớt 10 sợ — 1 ván/ngày)", promptNotYet: "DÂY KÉO CO (chiều mới kéo được)", clockLabel: " · KÉO CO", clockCheckPlayed: false, dotColor: "#e8b060" },
  // Vong 30 — nhay day voi tre con: chieu (0.3-0.45) choi 1 van/ngay, cuoc $3, thang +$4 bot 15 so, thua mat $3 them 5 so
  { id: 'jumpRope', kind: 66, window: [0.3, 0.45], bet: 3, win: 4, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay nhảy rồi, mai nhảy tiếp", windowMsg: "Nhảy dây chỉ chơi buổi chiều thôi, giờ trẻ con còn đi học", needMsg: "Nhảy dây cần cược $3 — trong túi không đủ tiền", winMsg: "Nhảy dây thắng trẻ con cả xóm! +$4, bớt 15 sợ", loseMsg: "Nhảy dây vướng chân ngã oạch, trẻ con cười ồ — thêm 5 sợ", promptPlayed: "NHẢY DÂY (hôm nay nhảy rồi)", promptReady: "NHẢY DÂY VỚI TRẺ CON (cược $3, thắng +$4, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "DÂY NHẢY (chiều mới nhảy được)", clockLabel: " · NHẢY DÂY", clockCheckPlayed: true, dotColor: "#f0a0d0" },
  // Vòng 32 — nhảy bao bố với trẻ con: chiều (0.3-0.45) chơi 1 ván/ngày, cược $5, thắng +$7 bớt 15 sợ, thua mất $5 thêm 5 sợ
  { id: 'sackRace', kind: 67, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 15, loseFear: 5, playedMsg: "Hôm nay nhảy rồi, mai nhảy tiếp", windowMsg: "Nhảy bao bố chỉ chơi buổi chiều thôi, giờ trẻ con còn đi học", needMsg: "Nhảy bao bố cần cược $5 — trong túi không đủ tiền", winMsg: "Nhảy bao bố về nhất! +$7, bớt 15 sợ", loseMsg: "Nhảy bao bố ngã chỏng vó, mất $5 cược — thêm 5 sợ", promptPlayed: "NHẢY BAO BỐ (hôm nay nhảy rồi)", promptReady: "NHẢY BAO BỐ VỚI TRẺ CON (cược $5, thắng +$7, bớt 15 sợ — 1 ván/ngày)", promptNotYet: "NHẢY BAO BỐ (chiều mới nhảy được)", clockLabel: " · NHẢY BAO", clockCheckPlayed: true, dotColor: "#e8d050" },
  // Vòng 31 — bắn bi với trẻ con: chiều (0.3-0.45) chơi 1 ván/ngày, cược $5, thắng +$7 bớt 10 sợ, thua mất $5 thêm 5 sợ
  { id: 'marbles', kind: 68, window: [0.3, 0.45], bet: 5, win: 7, winP: 0.4, winFear: 10, loseFear: 5, playedMsg: "Hôm nay bắn rồi, mai bắn tiếp", windowMsg: "Bắn bi chỉ chơi buổi chiều thôi, giờ trẻ con còn đi học", needMsg: "Bắn bi cần cược $5 — trong túi không đủ tiền", winMsg: "Bắn bi trúng phóc cả ổ! +$7, bớt 10 sợ", loseMsg: "Bắn bi trật lất, mất $5 cược — thêm 5 sợ", promptPlayed: "BẮN BI (hôm nay bắn rồi)", promptReady: "BẮN BI VỚI TRẺ CON (cược $5, thắng +$7, bớt 10 sợ — 1 ván/ngày)", promptNotYet: "VÒNG BẮN BI (chiều mới bắn được)", clockLabel: " · BẮN BI", clockCheckPlayed: true, dotColor: "#f08a20" },
];

export interface YardGameCtx {
  player: { x: number; y: number; cash: number };
  isNight: boolean;
  time01: number;
  nightNumber: number;
  particles: { spawnFloatingText: (text: string, x: number, y: number, color: string, size: number) => void };
  sound: { playAchievement: () => void };
  addFear: (n: number) => void;
}

export interface YardGamePos {
  x: number;
  y: number;
  day: number;
}

export class YardGameSystem {
  private games = new Map<YardGameId, YardGamePos>();

  reset(): void {
    this.games.clear();
  }

  set(id: YardGameId, x: number, y: number): void {
    this.games.set(id, { x, y, day: -1 });
  }

  clear(id: YardGameId): void {
    this.games.delete(id);
  }

  pos(id: YardGameId): YardGamePos | null {
    return this.games.get(id) ?? null;
  }

  /** Một ván cược: đã chơi hôm nay / ngoài cửa giờ / thiếu tiền cược / thắng / thua. */
  /**
   * Bam E gan mot tro choi san lang. Chi tra true khi that su choi (thang /
   * thua) hoac thieu tien cuoc. Da choi hom nay hoac ngoai gio chi hien chu
   * thong bao roi cho E roi xuong cac tuong tac khac (gieng / da mai / bep
   * o san lang) — neu khong, tro dung gan gieng se nuot E ca luc ngoai gio,
   * lam quest U1 (uong gieng) khong bao gio an duoc.
   */
  tryInteract(ctx: YardGameCtx): boolean {
    for (const def of YARD_GAMES) {
      const g = this.games.get(def.id);
      if (!g) continue;
      if (ctx.isNight || Math.hypot(g.x - ctx.player.x, g.y - ctx.player.y) >= 50) continue;
      const note = (s: string) => ctx.particles.spawnFloatingText(s, g.x, g.y - 50, '#c8b890', 11);
      if (g.day === ctx.nightNumber) { note(def.playedMsg); continue; }
      else if (def.window && (ctx.time01 < def.window[0] || ctx.time01 >= def.window[1])) { note(def.windowMsg!); continue; }
      else if (def.bet > 0 && ctx.player.cash < def.bet) ctx.particles.spawnFloatingText(def.needMsg!, g.x, g.y - 50, '#f87171', 11);
      else {
        g.day = ctx.nightNumber;
        if (Math.random() < def.winP) {
          ctx.player.cash += def.win;
          ctx.addFear(-def.winFear);
          ctx.sound.playAchievement();
          ctx.particles.spawnFloatingText(def.winMsg, g.x, g.y - 50, '#ffd27a', 12);
        } else {
          if (def.bet > 0) ctx.player.cash -= def.bet;
          ctx.addFear(def.loseFear); // audit 1.1: thua TANG so, khong bot so
          note(def.loseMsg);
        }
      }
      return true;
    }
    return false;
  }

  /** Nhãn prompt E khi đứng gần trò: đã chơi / chơi được / chưa tới giờ. */
  promptLabel(id: YardGameId, time01: number, nightNumber: number): string {
    const def = YARD_GAMES.find((d) => d.id === id)!;
    const g = this.games.get(id);
    if (!g) return '';
    if (g.day === nightNumber) return def.promptPlayed;
    if (def.window && (time01 < def.window[0] || time01 >= def.window[1])) return def.promptNotYet ?? '';
    return def.promptReady;
  }

  /** Nhãn đồng hồ (một mục trong dải sự kiện), '' khi ngoài cửa giờ hoặc đã chơi. */
  clockLabel(id: YardGameId, time01: number, night: boolean, nightNumber: number): string {
    const def = YARD_GAMES.find((d) => d.id === id)!;
    if (night || !def.clockLabel) return '';
    if (def.window && (time01 < def.window[0] || time01 >= def.window[1])) return '';
    if (def.clockCheckPlayed) {
      const g = this.games.get(id);
      if (!g || g.day === nightNumber) return '';
    }
    return def.clockLabel;
  }

  /** Chấm bản đồ cho các trò đang có trên sân. */
  dots(): { x: number; y: number; color: string }[] {
    const out: { x: number; y: number; color: string }[] = [];
    for (const def of YARD_GAMES) {
      const g = this.games.get(def.id);
      if (g) out.push({ x: g.x, y: g.y, color: def.dotColor });
    }
    return out;
  }

  /** Cặp [kind, vị trí] để xếp hình người vào depth queue sân làng. */
  plazaRefs(): [number, YardGamePos][] {
    const out: [number, YardGamePos][] = [];
    for (const def of YARD_GAMES) {
      const g = this.games.get(def.id);
      if (g) out.push([def.kind, g]);
    }
    return out;
  }
}
