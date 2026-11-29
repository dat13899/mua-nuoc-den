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
}

export interface RunLog {
  taken: number;
  flooded: number;
  kidsSaved: number;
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
}

function freshNightLog(): NightLog {
  return { kills: 0, taken: 0, kidSaved: false, kidLost: false, flooded: 0 };
}

export class Diary {
  pages: string[] = [];
  nightLog: NightLog = freshNightLog();
  /** Whole-run tally for the end screen. */
  runLog: RunLog = { taken: 0, flooded: 0, kidsSaved: 0 };

  reset(): void {
    this.pages = [];
    this.nightLog = freshNightLog();
    this.runLog = { taken: 0, flooded: 0, kidsSaved: 0 };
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
    if (snap.festival !== 'NONE') lines.push('Hôm sau là ngày lễ, cả xóm nhóm bếp.');
    if (snap.deeds > 0) lines.push('Sổ công đức ghi thêm ' + snap.deeds + ' việc tốt, đủ thì ghé đình đổi bùa.');
    // Tóm tắt hậu quả đêm qua ngay trong nhật ký: dân còn/mất, nhà còn nguyên
    lines.push(`Sáng ra đếm lại: xóm còn ${snap.peopleAlive} người (mất ${L.taken} đêm qua), ${snap.intactHouses}/${snap.totalHouses} căn nhà còn nguyên.`);
    this.pages.push(lines.join(' '));
    // a night with nobody taken: the neighbours bring a tray to say thanks
    if (!L.taken && snap.someoneAlive) onQuietNight();
    this.runLog.taken += L.taken;
    this.runLog.flooded += L.flooded;
    if (L.kidSaved) this.runLog.kidsSaved++;
    this.nightLog = freshNightLog();
  }
}
