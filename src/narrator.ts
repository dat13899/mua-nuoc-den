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
  START: ['Mùa nước năm đó đen như mực, mấy con à. Ngoại nhớ hoài.', 'Hồi đó xóm mình còn có một người dám ở lại. Để ngoại kể nghe.'],
  DUSK: ['Mặt trời vừa khuất là con nước bắt đầu lên. Ai cũng lo đóng cửa.', 'Chạng vạng rồi. Thắp đèn lên đi con, tụi nó sợ ánh lửa lắm.', 'Ngoại còn nhớ tiếng ếch nhái tắt ngấm, y như cả đồng nín thở.'],
  DAWN: ['Gà gáy là nước rút. Qua thêm được một đêm rồi.', 'Trời hửng sáng, tụi nó chìm xuống bùn hết. Mà mai nó lại lên.'],
  HIDE: ['Nó núp trong bụi, thở cũng không dám thở mạnh.', 'Tụi Người Chìm đi ngang qua sát rạt mà không thấy.'],
  WADE: ['Lội ra chỗ sâu ban đêm... ngoại dặn bao nhiêu lần rồi.', 'Nước tới bụng rồi đó. Dưới đó có ma da, con ơi.'],
  FEAR: ['Tới khúc này thì tay chân nó run lẩy bẩy, súng cầm không vững.', 'Cái sợ nó bò lên sống lưng, lạnh như nước sông.'],
  LOWHP: ['Máu me đầy mình rồi mà vẫn chưa chịu chạy.', 'Ngoại tưởng đêm đó là hết rồi chớ.'],
  MACHETE: ['Một nhát dao rựa, gọn hơ, không ai nghe tiếng.', 'Dao phát cỏ mà chém Người Chìm cũng ngọt dữ.'],
  TORCH: ['Bó đuốc tre quấn giẻ dầu, ném một cái là sáng cả khoảng đồng.', 'Có ánh lửa là có chỗ đứng, người xưa nói vậy.'],
  TORCH_WATER: ['Ném đuốc xuống sông chi vậy trời... phí tre phí dầu.'],
  TREASURE: ['Ma trơi dắt tới chỗ có của thiệt. Ông bà phù hộ đó.', 'Hũ bạc chôn từ đời nào, nước rút mới lòi ra.'],
  AMBUSH: ['Ngoại đã nói mà, đi theo ma trơi là gặp họa.', 'Lửa tắt cái phụt, rồi đất dưới chân nó nứt ra...'],
  STRANGER_FAKE_IN: ['Mở cửa cho người lạ ban đêm... ở xóm mình ai cũng biết là không nên.'],
  STRANGER_REAL_SHOT: ['Bắn nhầm người sống. Chuyện đó ngoại không muốn kể nhiều.', 'Người ta kêu cứu thiệt mà... tội nghiệp.'],
  STRANGER_FAKE_SHOT: ['Nó nhìn ra liền: chân ướt mà đèn xanh lè. Không phải người.'],
  REVIVE: ['Sáng ra người ta lôi nó lên từ bùn, còn thở. Mà để lại cái sẹo.', 'Số nó chưa tận. Mấy cô chú vớt lên kịp.'],
  SERPENT: ['Đêm đó dưới lòng sông có cái gì to lắm trườn qua. Thuồng luồng đó con.'],
  HUNGRY: ['Bụng đói meo. Ở xứ này đói thì ra sông, ra ruộng mà kiếm.', 'Đánh nhau cả đêm mà chưa có hột cơm trong bụng.'],
  IDLE: ['Rồi nó đứng đó. Đứng hoài. Ngoại cũng không hiểu nó chờ cái gì.', 'Đứng yên vậy hoài, nước lên tới nơi bây giờ.'],
  SONG: ['Đêm nào yên là chú Bảy đờn, cô Ba ca vọng cổ. Nghe mà quên sợ.', 'Bài Dạ cổ hoài lang đó, con. Ngoại nghe hoài không chán.'],
  FERRY: ['Nó thấy mình đứng trên bến đò, sương trắng xóa. Ông lái đò hỏi tiền đò.', 'Người ta nói, ai sống tử tế thì ông lái đò chở ngược về.'],
  STORKS: ['Cò bay về tổ là trời sắp giông. Người xưa nhìn chim mà biết.', 'Thấy đàn cò bay dáo dác, ngoại biết có mưa to.'],
  FLOOD: ['Nước nổi năm đó lên tới bàn thờ. Nhà nào thấp là bỏ.', 'Đêm nào nước cũng lên thêm một khúc, con à.'],
  TAKEN: ['Đêm đó xóm mình mất thêm một người. Ngoại còn nhớ tiếng la.', 'Cửa phên mỏng quá, chèn không kịp con ơi.'],
  HEAT: ['Giữa trưa mà ra đồng trống, ngoại dặn rồi. Ma trưa nó bắt đó con.', 'Nắng như đổ lửa. Kiếm bóng dừa mà núp đi con.'],
  KILLS: ['Đêm đó nó hạ không biết bao nhiêu đứa. Xác trôi đầy sông.', 'Cả xóm đứng trong nhà nghe tiếng súng mà mừng.'],
};

/** Seconds before the same kind of event can be commented on again */
const COOLDOWN: Partial<Record<NarrateKey, number>> = { HIDE: 120, WADE: 120, FEAR: 150, LOWHP: 90, MACHETE: 150, TORCH: 200, IDLE: 240, KILLS: 160, HUNGRY: 240 };

export class Narrator {
  private line = '';
  private t = 0;
  private gap = 0;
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
    const pool = LINES[key];
    let i = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && i === this.last.get(key)) i = (i + 1) % pool.length;
    this.last.set(key, i);
    this.line = pool[i];
    this.t = 0;
    this.voiced = 0;
    this.cool.set(key, COOLDOWN[key] ?? 40);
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
