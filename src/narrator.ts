// Bà Ngoại kể chuyện: an old grandmother telling this story to her grandkids years later, who comments
// on what you do as you do it (the reactive narrator of Bastion and The Stanley Parable, in the voice
// of a Mekong village elder). Lines are typed out as a subtitle at the bottom of the screen.

export type NarrateKey =
  | 'START'
  | 'DUSK'
  | 'DAWN'
  | 'HIDE'
  | 'WADE'
  | 'FEAR'
  | 'LOWHP'
  | 'MACHETE'
  | 'TORCH'
  | 'TORCH_WATER'
  | 'TREASURE'
  | 'AMBUSH'
  | 'STRANGER_FAKE_IN'
  | 'STRANGER_REAL_SHOT'
  | 'STRANGER_FAKE_SHOT'
  | 'REVIVE'
  | 'SERPENT'
  | 'HUNGRY'
  | 'IDLE'
  | 'KILLS'
  | 'HEAT'
  | 'TAKEN'
  | 'FLOOD'
  | 'STORKS'
  | 'FERRY'
  | 'SONG';

const LINES: Record<NarrateKey, string[]> = {
  START: ['Mùa nước năm đó đen như mực, mấy con à. Ngoại nhớ hoài.', 'Hồi đó xóm mình còn có một người dám ở lại. Để ngoại kể nghe.',
    'Ngoại kể chuyện này cho mấy đứa nhỏ nghe hoài, mà lần nào cũng rợn da gà.',
    'Xóm mình hồi đó nghèo mà vui, cho tới mùa nước đen đó.',],
  DUSK: ['Mặt trời vừa khuất là con nước bắt đầu lên. Ai cũng lo đóng cửa.', 'Chạng vạng rồi. Thắp đèn lên đi con, tụi nó sợ ánh lửa lắm.', 'Ngoại còn nhớ tiếng ếch nhái tắt ngấm, y như cả đồng nín thở.',
    'Trời sập tối là nước đen trồi lên, ai cũng chèn cửa lại hết.',
    'Nghe tiếng trống đình kìa, ba hồi là đêm bắt đầu rồi.',],
  DAWN: ['Gà gáy là nước rút. Qua thêm được một đêm rồi.', 'Trời hửng sáng, tụi nó chìm xuống bùn hết. Mà mai nó lại lên.',
    'Sáng rồi, nước rút để lại bùn đen với mấy con cá chết trôi.',
    'Qua được đêm nay là giỏi lắm rồi, ngoại mừng cho con.',],
  HIDE: ['Nó núp trong bụi, thở cũng không dám thở mạnh.', 'Tụi Người Chìm đi ngang qua sát rạt mà không thấy.',
    'Nó nín thở, tim đập thình thịch như trống đình.',
    'Người Chìm đi qua mà không thấy, may phước ông bà.',],
  WADE: ['Lội ra chỗ sâu ban đêm... ngoại dặn bao nhiêu lần rồi.', 'Nước tới bụng rồi đó. Dưới đó có ma da, con ơi.',
    'Nước ngập tới ngực rồi, con lội kiểu đó ma da nó kéo giò đó.',
    'Đi đường cạn đi con, đừng ham đường tắt qua sông.',],
  FEAR: ['Tới khúc này thì tay chân nó run lẩy bẩy, súng cầm không vững.', 'Cái sợ nó bò lên sống lưng, lạnh như nước sông.',
    'Sợ thì cứ sợ, tay vẫn phải cầm chắc súng, ngoại dạy vậy.',
    'Nó sợ tới nỗi nghe tiếng tim mình đập còn tưởng tiếng ai đập cửa.',],
  LOWHP: ['Máu me đầy mình rồi mà vẫn chưa chịu chạy.', 'Ngoại tưởng đêm đó là hết rồi chớ.',
    'Máu chảy ướt cả áo, mà nó vẫn đứng dậy được, thiệt là gan.',
    'Quay về đình băng bó đi con, đừng cố nữa, ngoại lo.',],
  MACHETE: ['Một nhát dao rựa, gọn hơ, không ai nghe tiếng.', 'Dao phát cỏ mà chém Người Chìm cũng ngọt dữ.',
    'Dao rựa bén ngót, chém một phát là rớt đầu, không cần hai nhát.',
    'Ngoại mài dao cả buổi chiều, để nó có cái mà phòng thân.',],
  TORCH: ['Bó đuốc tre quấn giẻ dầu, ném một cái là sáng cả khoảng đồng.', 'Có ánh lửa là có chỗ đứng, người xưa nói vậy.',
    'Lửa cháy phừng phựt, tụi Người Chìm né ra xa cả trượng.',
    'Đuốc tắt là tối thui, con nhớ mang theo dầu dự phòng.',],
  TORCH_WATER: ['Ném đuốc xuống sông chi vậy trời... phí tre phí dầu.',
    'Đuốc rớt xuống nước là tắt ngấm, uổng hết một bó tre.',
    'Lần sau ném thì ngắm cho chắc, đừng ném bừa xuống sông.',
    'Đuốc tắt thì lội về đình ngay, đừng ở ngoài sông một mình.',],
  TREASURE: ['Ma trơi dắt tới chỗ có của thiệt. Ông bà phù hộ đó.', 'Hũ bạc chôn từ đời nào, nước rút mới lòi ra.',
    'Của chìm của nổi, ai lượm được là của người đó, ông bà nói vậy.',
    'Hũ bạc đó là của ông cố để lại, chôn từ hồi kháng chiến.',],
  AMBUSH: ['Ngoại đã nói mà, đi theo ma trơi là gặp họa.', 'Lửa tắt cái phụt, rồi đất dưới chân nó nứt ra...',
    'Ma trơi nó dụ người ta đi xa làng rồi mới hiện nguyên hình.',
    'Ngoại dặn rồi, thấy ánh lửa xanh thì đừng có chạy theo.',],
  STRANGER_FAKE_IN: ['Mở cửa cho người lạ ban đêm... ở xóm mình ai cũng biết là không nên.',
    'Người lạ đập cửa lúc nửa đêm, ai mà dám mở.',
    'Nó đứng ngoài sân, chân không chạm đất, con nhìn đi, đừng chớp mắt.',
    'Nó đập cửa hoài mà không ai mở, ngoại thấy tội mà không dám mở.',],
  STRANGER_REAL_SHOT: ['Bắn nhầm người sống. Chuyện đó ngoại không muốn kể nhiều.', 'Người ta kêu cứu thiệt mà... tội nghiệp.',
    'Bắn rồi mới biết là người sống, ngoại nghe mà đau lòng.',
    'Từ đó nó không dám bắn bừa nữa, phải nhìn cho chắc rồi mới bóp cò.',],
  STRANGER_FAKE_SHOT: ['Nó nhìn ra liền: chân ướt mà đèn xanh lè. Không phải người.',
    'Con mắt nó xanh lè như ma trơi, nhìn một lần là nhớ đời.',
    'Giả dạng người mà quên giấu cái bóng, lòi đuôi liền.',
    'Nó ngã xuống rồi tan thành nước đen, ngoại nhìn mà rùng mình.',],
  REVIVE: ['Sáng ra người ta lôi nó lên từ bùn, còn thở. Mà để lại cái sẹo.', 'Số nó chưa tận. Mấy cô chú vớt lên kịp.',
    'Nó thức dậy trong đình, nghe tiếng trống mà tưởng tiếng mẹ gọi.',
    'Bà Tư đắp lá thuốc cả đêm, sáng ra nó mới mở mắt.',],
  SERPENT: ['Đêm đó dưới lòng sông có cái gì to lắm trườn qua. Thuồng luồng đó con.',
    'Thuồng luồng dài cả chục thước, nó quẫy một cái là sóng cao ngang nhà.',
    'Ông Ba nói con đó sống từ đời vua, ai thấy nó là gặp nạn.',
    'Nó lặn xuống rồi sông lại lặng như không có gì xảy ra.',],
  HUNGRY: ['Bụng đói meo. Ở xứ này đói thì ra sông, ra ruộng mà kiếm.', 'Đánh nhau cả đêm mà chưa có hột cơm trong bụng.',
    'Đói thì ăn chuối xanh chấm muối, ngoại hồi đó toàn ăn vậy.',
    'Ruộng ngập hết, kiếm được con cá là mừng như trúng số.',],
  IDLE: ['Rồi nó đứng đó. Đứng hoài. Ngoại cũng không hiểu nó chờ cái gì.', 'Đứng yên vậy hoài, nước lên tới nơi bây giờ.',
    'Đứng ngẩn ra đó làm gì, nước lên tới đầu gối rồi kìa.',
    'Nó cứ nhìn đăm đăm ra sông, như đang đợi ai đó về.',],
  SONG: ['Đêm nào yên là chú Bảy đờn, cô Ba ca vọng cổ. Nghe mà quên sợ.', 'Bài Dạ cổ hoài lang đó, con. Ngoại nghe hoài không chán.',
    'Tiếng đờn vọng cổ vang qua mặt nước, nghe buồn mà ấm.',
    'Chú Bảy đờn bài Lưu thủy, cả xóm im lặng mà nghe.',],
  FERRY: ['Nó thấy mình đứng trên bến đò, sương trắng xóa. Ông lái đò hỏi tiền đò.', 'Người ta nói, ai sống tử tế thì ông lái đò chở ngược về.',
    'Ông lái đò đòi tiền đò là một nắm nhang, lạ lùng chưa.',
    'Đò chở người chết qua sông, không chở người sống đâu con.',],
  STORKS: ['Cò bay về tổ là trời sắp giông. Người xưa nhìn chim mà biết.', 'Thấy đàn cò bay dáo dác, ngoại biết có mưa to.',
    'Cò bay thành đàn là bão sắp tới, lo chèn cửa đi.',
    'Ngoại nhìn cò mà đoán được mai nắng hay mưa, chính xác lắm.',],
  FLOOD: ['Nước nổi năm đó lên tới bàn thờ. Nhà nào thấp là bỏ.', 'Đêm nào nước cũng lên thêm một khúc, con à.',
    'Nước lên tới nóc nhà, ngoại phải leo lên mái mà ngồi.',
    'Cả xóm tháo nhà lên ghe, trôi theo nước mà sống.',],
  TAKEN: ['Đêm đó xóm mình mất thêm một người. Ngoại còn nhớ tiếng la.', 'Cửa phên mỏng quá, chèn không kịp con ơi.',
    'Nhà đó mất người, cả xóm khóc một đêm không ngủ.',
    'Nó bị kéo xuống nước, mới kêu một tiếng rồi im bặt.',],
  HEAT: ['Giữa trưa mà ra đồng trống, ngoại dặn rồi. Ma trưa nó bắt đó con.', 'Nắng như đổ lửa. Kiếm bóng dừa mà núp đi con.',
    'Trưa nắng chang chang, ra đồng là say nắng chết.',
    'Ngoại nấu nước rau má cho cả xóm uống giải nhiệt.',],
  KILLS: ['Đêm đó nó hạ không biết bao nhiêu đứa. Xác trôi đầy sông.', 'Cả xóm đứng trong nhà nghe tiếng súng mà mừng.',
    'Nó bắn hạ từng đứa một, tay không run nữa.',
    'Xác Người Chìm chìm xuống sông, nước đen đặc lại.',],
};


/**
 * Audit 11.2: bo cau rieng theo chuong — START/DUSK/DAWN giong het nhau o ca 3
 * chuong la vi say() chi dung LINES. Khi key co cau rieng cho chuong hien tai
 * thi dung han cau do (khong tron voi cau chung).
 */
const CHAPTER_LINES: Record<number, Partial<Record<NarrateKey, string[]>>> = {
  2: {
    START: ['Rừng đước ở đây rậm rịt, cây chen cây, tối như bưng.', 'Đi trong rừng đước là phải nhớ đường về, lạc là chết.'],
    DUSK: ['Chạng vạng trong rừng đước tối gấp đôi, lá che kín trăng.', 'Tiếng chim rừng im bặt, còn tiếng nước nhỏ giọt.'],
    DAWN: ['Sáng ra, sương giăng giữa rừng đước như khói bếp.', 'Mấy con cò đậu trên cây đước, trắng xóa cả một góc rừng.'],
    WADE: ['Bùn đước lún tới đầu gối, đi không khéo là kẹt luôn.', 'Gốc đước nhô lên như gai, bước hụt là té sấp mặt.'],
    FEAR: ['Trong rừng đước, tiếng động nào cũng vọng lại gấp đôi, sợ lắm.', 'Nó nghe tiếng thở sau lưng mà quay lại không thấy ai.'],
    KILLS: ['Nó hạ tụi nó ngay dưới gốc đước, xác chìm xuống bùn.', 'Máu loang trong nước rừng, cá lóc bu lại cả đàn.'],
  },
  3: {
    START: ['Hồ Đen lặng như tờ, nước không gợn sóng, nhìn mà lạnh sống lưng.', 'Đây là đầu nguồn, nơi Nước Đen bắt đầu, ngoại nghe kể vậy.'],
    DUSK: ['Trời tối là mặt hồ đen kịt lại, không thấy đáy đâu hết.', 'Đêm nay Mẹ Nước Đen trồi lên, ngoại cảm được.'],
    DAWN: ['Sáng ra hồ vẫn đen, sương tan đi chút ít.', 'Nước hồ rút xuống, để lộ mấy cái xương trắng hếu.'],
    WADE: ['Lội hồ Đen là da bỏng rát như bị tạt nước sôi, mau lên bờ đi.', 'Đường đá chìm lộ ra lúc nước ròng, canh giờ mà đi.'],
    FEAR: ['Đứng giữa hồ Đen, sợ tới nỗi không dám thở mạnh.', 'Nó nghe tiếng ai khóc dưới mặt hồ, mà không thấy ai.'],
    KILLS: ['Hạ tụi nó ngay trên mặt hồ, xác chìm xuống không nổi lên.', 'Máu loang trên nước đen, nhìn như mực đổ.'],
  },
};

/** Seconds before the same kind of event can be commented on again */
const COOLDOWN: Partial<Record<NarrateKey, number>> = { HIDE: 120, WADE: 120, FEAR: 150, LOWHP: 90, MACHETE: 150, TORCH: 200, IDLE: 240, KILLS: 160, HUNGRY: 240 };

export class Narrator {
  private line = '';
  private t = 0;
  private gap = 0;
  /** Chuong hien tai (1/2/3) — say() uu tien cau rieng cua chuong nay */
  private chapter = 1;

  /** Audit 11.2: game goi moi khi bat dau run/chuong moi. */
  setChapter(ch: number): void {
    this.chapter = ch;
  }
  private cool = new Map<NarrateKey, number>();
  private last = new Map<NarrateKey, number>();
  /** Index into the line of the next word to be voiced */
  private voiced = 0;

  reset() {
    this.line = '';
    this.t = 0;
    this.gap = 0;
    this.cool.clear();
  }

  /** Comment on something; `force` interrupts a line in progress (big story beats) */
  say(key: NarrateKey, force = false) {
    if ((this.cool.get(key) ?? 0) > 0) return;
    if (!force && (this.line || this.gap > 0)) return;
    const chapterPool = CHAPTER_LINES[this.chapter]?.[key];
    const pool = chapterPool && chapterPool.length > 0 ? chapterPool : LINES[key];
    let i = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && i === this.last.get(key)) i = (i + 1) % pool.length;
    this.last.set(key, i);
    this.line = pool[i];
    this.t = 0;
    this.voiced = 0;
    this.cool.set(key, COOLDOWN[key] ?? 90);
  }

  update(dt: number) {
    for (const [k, v] of this.cool) this.cool.set(k, v - dt);
    this.gap = Math.max(0, this.gap - dt);
    if (!this.line) return;
    this.t += dt;
    if (this.t > this.line.length * 0.035 + 4.5) {
      this.line = '';
      this.gap = 8;
    }
  }

  /** The next word once typing reaches it, so the voice speaks one syllable per word as it appears */
  takeSyllable(): string | null {
    if (!this.line || this.voiced >= this.line.length) return null;
    const typed = Math.floor(this.t / 0.035);
    if (typed <= this.voiced) return null;
    let s = this.voiced;
    while (s < this.line.length && !/\p{L}/u.test(this.line[s])) s++;
    let e = s;
    while (e < this.line.length && /\p{L}/u.test(this.line[e])) e++;
    this.voiced = e;
    return e > s ? this.line.slice(s, e) : null;
  }

  /** The typed-out part of the current line and its fade (0..1), or null when silent */
  current(): { text: string; alpha: number; done: boolean } | null {
    if (!this.line) return null;
    const n = Math.min(this.line.length, Math.floor(this.t / 0.035));
    const end = this.line.length * 0.035 + 4.5;
    return { text: this.line.slice(0, n), alpha: Math.min(1, this.t * 4, (end - this.t) / 0.8), done: n >= this.line.length };
  }
}
