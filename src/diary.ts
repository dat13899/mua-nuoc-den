// Nhật ký làng: one page per night, written at dawn from what happened,
// plus the whole-run tally for the end screen.
//
// The night's raw counts (kills, people taken, houses flooded, the lost kid)
// are noted from wherever they happen in Game via the note* methods; at dawn
// Game hands a snapshot of the morning's state and the Diary turns it into
// one page in Bà Ngoại's words, folds the night into the run tally, and
// starts a fresh night log. Nothing in here touches the player, the UI or
// the map directly — the quiet-night thank-you tray comes back as a callback
// so Game still owns its own side effects.

export interface NightLog {
  kills: number;
  taken: number;
  kidSaved: boolean;
  kidLost: boolean;
  flooded: number;
  /** So boss dem (ZombieType.BOSS) bi ha trong dem. */
  bossKills: number;
  /** So dan moi toi lang trong ngay/dem (tuyen qua nha dan hoac xong chuong). */
  folkJoined: number;
}

export interface RunLog {
  taken: number;
  flooded: number;
  kidsSaved: number;
  /** Audit 11.4: tong quai ha ca run (de ghep ket game). */
  kills: number;
  /** Audit 11.4: tong boss dem ha ca run. */
  bossKills: number;
  /** Audit 11.4: tong dan moi toi lang ca run. */
  folkJoined: number;
}

export interface DawnPageSnapshot {
  nightNumber: number;
  /** Festival kind waiting tomorrow ('NONE' when there is none). */
  festival: string;
  deeds: number;
  peopleAlive: number;
  totalHouses: number;
  intactHouses: number;
  someoneAlive: boolean;
  /** Tiền kiếm thêm được trong đêm qua (tiền lúc bình minh trừ tiền lúc chập tối). */
  earned?: number;
  /** Chuong vua qua lan dau tien o binh minh nay (0/khong co = khong phai lan dau). */
  chapterCleared?: number;
}

function freshNightLog(): NightLog {
  return { kills: 0, taken: 0, kidSaved: false, kidLost: false, flooded: 0, bossKills: 0, folkJoined: 0 };
}

// Audit 11.3: cau bien the theo su kien dem + cau cam xuc Ba Ngoai (khong lap trong 3 dem lien tiep).
export const DIARY_BOSS_LINES = [
  'Con quái to đêm qua gục xuống sông, cả xóm nghe tiếng nó chìm mà thở phào.',
  'Nó hạ được con đầu đàn, xác nó chìm xuống, nước đen loang ra cả một vùng.',
  'Đêm qua nó đánh gục con quái to nhất, sáng ra dân làng mới dám mở cửa.',
];
export const DIARY_FOLK_LINES = [
  'Có {n} người mới chèo ghe tới xin ở lại, xóm lại thêm tiếng người.',
  'Sáng ra thấy thêm {n} gương mặt lạ ở bến, toàn người chạy nạn nước đen.',
  'Xóm đón thêm {n} người mới, bà con chia nhau từng bó củi, từng nồi cháo.',
];
export const DIARY_CHAPTER_LINES = [
  'Ba đêm đã qua, chương {ch} khép lại — lần đầu tiên xóm mình đi xa tới vậy.',
  'Qua được chương {ch} rồi, con sông phía trước còn dài, mà lòng người thì nhẹ hẳn.',
  'Chương {ch} xong, ngoại ghi lại đây để mai mốt con cháu còn nhớ xóm mình từng đi tới đâu.',
];
export const DIARY_EMOTION_LINES = [
  'Ngoại ngồi bên đèn dầu, nghĩ tới mấy đứa nhỏ, lòng cứ bồn chồn không yên.',
  'Đêm qua ngoại mơ thấy sông trong lại, cá lội từng đàn, mà tỉnh dậy nước vẫn đen.',
  'Ngoại thắp nén nhang cho những người đã mất, khói bay lên mà lòng nặng trĩu.',
  'Có lúc ngoại tưởng mình nghe tiếng cười con nít ngoài sân, hóa ra là tiếng nước vỗ bờ.',
  'Ngoại nhớ hồi xóm mình chưa có nước đen, trưa nào cũng nghe tiếng ghe bán hàng rong.',
  'Sáng nay ngoại nấu nồi cháo trắng, ai còn sống thì còn được ăn cùng nhau.',
  'Ngoại nhìn mặt trời lên mà thầm cảm ơn, qua thêm một đêm là thêm một lần được sống.',
  'Đêm dài quá, ngoại đếm từng tiếng mõ mà đợi sáng, giờ thì sáng thật rồi.',
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Audit 11.4: ket game ghep tu runLog — khong con 1 doan giong nhau moi lan.
 * Doan goc (JOURNAL_PAGES 'ending') giu nguyen mo dau, sau do them cau bien
 * the theo nhung gi da xay ra: con/may nguoi, cuu duoc may dua nho, ha may
 * boss (khong thi tong quai ha), nha ngap may can, dan moi toi bao nhieu.
 * Ham thuan de check_diary.ts test truc tiep.
 */
export function endingText(L: RunLog, baseText: string): string {
  const bits = [baseText];
  if (L.taken === 0) {
    bits.push('Chín đêm trôi qua mà không một ai bị kéo xuống nước — cửa nào cũng còn người thắp đèn.');
  } else {
    bits.push(
      'Bà Tư thắp nhang cho ' +
        L.taken +
        ' người không về, tên họ khắc vào phên nhà đình để con cháu sau này còn nhớ.',
    );
  }
  if (L.kidsSaved > 0) {
    bits.push(
      L.kidsSaved === 1
        ? 'Một đứa nhỏ đi lạc được dắt về tới nhà, giờ đã biết chèo ghe qua bến.'
        : L.kidsSaved + ' đứa nhỏ đi lạc được dắt về tới nhà, giờ đã biết chèo ghe qua bến.',
    );
  }
  if (L.bossKills > 0) {
    bits.push('Mẹ Nước Đen không phải thứ duy nhất chìm xuống: ' + L.bossKills + ' con quái đầu đàn đã gục trước làng.');
  } else if (L.kills > 0) {
    bits.push('Nó hạ ' + L.kills + ' đứa Người Chìm dọc con sông này, xác nào cũng chìm mà không trồi lên nữa.');
  }
  if (L.flooded > 0) {
    bits.push('Nước nổi lấy mất ' + L.flooded + ' căn nhà, dân làng dựng lại bằng tre mới, nền cao hơn cũ một gang.');
  }
  if (L.folkJoined > 0) {
    bits.push('Xóm đông thêm ' + L.folkJoined + ' người mới chèo ghe tới xin ở, nhà nào cũng có thêm tiếng cười.');
  }
  return bits.join(' ');
}

export class Diary {
  pages: string[] = [];
  nightLog: NightLog = freshNightLog();
  /** Whole-run tally for the end screen. */
  runLog: RunLog = { taken: 0, flooded: 0, kidsSaved: 0, kills: 0, bossKills: 0, folkJoined: 0 };
  /** Cau cam xuc Ba Ngoai da dung trong 3 dem gan nhat (khong lap lai). */
  recentEmotions: string[] = [];

  reset(): void {
    this.pages = [];
    this.nightLog = freshNightLog();
    this.runLog = { taken: 0, flooded: 0, kidsSaved: 0, kills: 0, bossKills: 0, folkJoined: 0 };
    this.recentEmotions = [];
  }

  noteKill(): void {
    this.nightLog.kills++;
  }

  noteTaken(): void {
    this.nightLog.taken++;
  }

  noteFlooded(): void {
    this.nightLog.flooded++;
  }

  noteKidSaved(): void {
    this.nightLog.kidSaved = true;
  }

  noteKidLost(): void {
    this.nightLog.kidLost = true;
  }

  noteBossKilled(): void {
    this.nightLog.bossKills++;
  }

  noteFolkJoined(n: number): void {
    this.nightLog.folkJoined += n;
  }

  lastPage(): string | undefined {
    return this.pages[this.pages.length - 1];
  }

  /** One-line tally of the run for the end screen. */
  summary(peopleAlive: number, cash: number): string {
    const L = this.runLog;
    const taken = L.taken + this.nightLog.taken;
    const bits = [
      `Xóm còn ${peopleAlive} người`,
      taken ? `mất ${taken} người` : 'không mất ai',
      `${L.flooded + this.nightLog.flooded} nhà ngập`,
      `${L.kidsSaved + (this.nightLog.kidSaved ? 1 : 0)} đứa nhỏ dắt về`,
      `trong túi còn $${Math.round(cash)}`,
    ];
    return bits.join(' · ');
  }

  /** The night just gone, in Bà Ngoại's words, as one diary page. */
  writeDawnPage(snap: DawnPageSnapshot, onQuietNight: () => void): void {
    const L = this.nightLog;
    const lines: string[] = [];
    lines.push(L.kills ? `Đêm ${snap.nightNumber}, nó hạ ${L.kills} đứa Người Chìm.` : `Đêm ${snap.nightNumber} yên ắng lạ thường.`);
    if (snap.earned && snap.earned > 0) lines.push(`Đêm qua làng kiếm thêm $${Math.round(snap.earned)} từ tay nó.`);
    if (L.taken) lines.push(`Xóm mất ${L.taken} người, cửa phên không giữ nổi.`);
    else lines.push('Không nhà nào bị phá cửa.');
    if (L.kidSaved) lines.push('Thằng nhỏ đi lạc được dắt về tới nhà.');
    if (L.kidLost) lines.push('Có đứa nhỏ không bao giờ về nữa.');
    if (L.flooded) lines.push(`Nước nổi lấy mất ${L.flooded} căn nhà.`);
    // Audit 11.3: cau bien the theo su kien dem (moi su kien 2-3 bien the, chon ngau nhien).
    if (L.bossKills > 0) lines.push(pick(DIARY_BOSS_LINES));
    if (snap.chapterCleared) lines.push(pick(DIARY_CHAPTER_LINES).replace('{ch}', String(snap.chapterCleared)));
    if (L.folkJoined > 0) lines.push(pick(DIARY_FOLK_LINES).replace('{n}', String(L.folkJoined)));
    if (snap.festival !== 'NONE') lines.push('Hôm sau là ngày lễ, cả xóm nhóm bếp.');
    if (snap.deeds > 0) lines.push('Sổ công đức ghi thêm ' + snap.deeds + ' việc tốt, đủ thì ghé đình đổi bùa.');
    // Tóm tắt hậu quả đêm qua ngay trong nhật ký: dân còn/mất, nhà còn nguyên
    lines.push(`Sáng ra đếm lại: xóm còn ${snap.peopleAlive} người (mất ${L.taken} đêm qua), ${snap.intactHouses}/${snap.totalHouses} căn nhà còn nguyên.`);
    // Audit 11.3: 1 cau cam xuc ngau nhien cua Ba Ngoai, khong lap trong 3 dem lien tiep.
    const pool = DIARY_EMOTION_LINES.filter((e) => !this.recentEmotions.includes(e));
    const emo = pick(pool.length ? pool : DIARY_EMOTION_LINES);
    this.recentEmotions = [...this.recentEmotions.slice(-2), emo];
    lines.push(emo);
    this.pages.push(lines.join(' '));
    // a night with nobody taken: the neighbours bring a tray to say thanks
    if (!L.taken && snap.someoneAlive) onQuietNight();
    this.runLog.taken += L.taken;
    this.runLog.flooded += L.flooded;
    if (L.kidSaved) this.runLog.kidsSaved++;
    // Audit 11.4: gom ca so lieu dem vao runLog de ghep ket game.
    this.runLog.kills += L.kills;
    this.runLog.bossKills += L.bossKills;
    this.runLog.folkJoined += L.folkJoined;
    this.nightLog = freshNightLog();
  }
}
