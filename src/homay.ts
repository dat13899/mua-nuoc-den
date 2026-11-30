// Rắn hổ mây: the giant snake of southern legend, said to come out on full-moon nights. A long
// banded body follows its head through the grass; it circles you, then lunges to bite. Kill it
// and its scales (vảy hổ mây) make armour.

export class HoMay {
  x: number;
  y: number;
  hp = 420;
  readonly maxHp = 420;
  dead = false;
  hurt = 0;
  /** Trail of the body, head first */
  body: { x: number; y: number }[] = [];
  private ang = 0;
  private lunge = 0;
  private biteCd = 2;
  private t = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    for (let i = 0; i < 26; i++) this.body.push({ x, y });
  }

  /** Returns true on the frame it bites you */
  update(dt: number, px: number, py: number, canGo: (x: number, y: number) => boolean): boolean {
    if (this.dead) return false;
    this.t += dt;
    this.hurt = Math.max(0, this.hurt - dt);
    this.biteCd -= dt;
    const dx = px - this.x;
    const dy = py - this.y;
    const d = Math.hypot(dx, dy) || 1;
    // circle at a distance, weaving, then lunge straight in
    let want = Math.atan2(dy, dx) + (d > 120 ? 0.9 * Math.sin(this.t * 0.7) : 0);
    if (this.lunge > 0) {
      this.lunge -= dt;
      want = Math.atan2(dy, dx);
    } else if (d < 220 && this.biteCd <= 0) this.lunge = 0.8;
    let da = want - this.ang;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    this.ang += Math.max(-3 * dt, Math.min(3 * dt, da)) + Math.sin(this.t * 6) * 0.04;
    const sp = this.lunge > 0 ? 260 : 95;
    const nx = this.x + Math.cos(this.ang) * sp * dt;
    const ny = this.y + Math.sin(this.ang) * sp * dt;
    if (canGo(nx, ny)) {
      this.x = nx;
      this.y = ny;
    } else this.ang += 1.2;
    // the body follows, each segment keeping its distance from the one ahead
    this.body[0] = { x: this.x, y: this.y };
    for (let i = 1; i < this.body.length; i++) {
      const a = this.body[i - 1];
      const b = this.body[i];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const el = Math.hypot(ex, ey) || 1;
      if (el > 9) {
        b.x = a.x + (ex / el) * 9;
        b.y = a.y + (ey / el) * 9;
      }
    }
    if (d < 34 && this.biteCd <= 0) {
      this.biteCd = 2.4;
      this.lunge = 0;
      return true;
    }
    return false;
  }

  hit(dmg: number) {
    this.hp -= dmg;
    this.hurt = 0.12;
    if (this.hp <= 0) this.dead = true;
  }

  /** Is a bullet segment hitting the head or the body? */
  hitBy(x0: number, y0: number, x1: number, y1: number, seg: (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, r: number) => unknown): boolean {
    for (let i = 0; i < this.body.length; i += 3) if (seg(x0, y0, x1, y1, this.body[i].x, this.body[i].y - 6, i === 0 ? 16 : 12)) return true;
    return false;
  }

  render(ctx: CanvasRenderingContext2D) {
    const snap = (v: number) => Math.round(v / 2) * 2;
    for (let i = this.body.length - 1; i >= 0; i--) {
      const s = this.body[i];
      const w = i === 0 ? 14 : Math.max(6, 14 - i * 0.3);
      const band = Math.floor(i / 2) % 2;
      ctx.fillStyle = this.hurt > 0 ? '#ffffff' : band ? '#2a2a1e' : '#c8a848';
      ctx.fillRect(snap(s.x - w / 2), snap(s.y - 10), snap(w), 8);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(snap(s.x - w / 2), snap(s.y - 2), snap(w), 2);
      // belly light strip + scale dots so the bands read as scales, not flat paint
      ctx.fillStyle = this.hurt > 0 ? '#ffffff' : band ? '#4a4a34' : '#e8d878';
      ctx.fillRect(snap(s.x - w / 2), snap(s.y - 4), snap(w), 2);
      ctx.fillStyle = this.hurt > 0 ? '#ffffff' : '#8a7a20';
      ctx.fillRect(snap(s.x - w / 4), snap(s.y - 8), 2, 2);
      ctx.fillRect(snap(s.x + w / 4 - 2), snap(s.y - 7), 2, 2);
      ctx.fillStyle = this.hurt > 0 ? '#ffffff' : '#6a5a18';
      ctx.fillRect(snap(s.x), snap(s.y - 6), 2, 2); // vay giua lung
      ctx.fillStyle = this.hurt > 0 ? '#ffffff' : band ? '#3a3a28' : '#f0e090';
      ctx.fillRect(snap(s.x - w / 2), snap(s.y - 2), snap(w), 1); // duong vay bung
    }
    // the head: hood, eyes, flickering tongue
    const h = this.body[0];
    ctx.fillStyle = '#1e1e14';
    ctx.fillRect(snap(h.x - 10), snap(h.y - 16), 20, 10);
    ctx.fillStyle = '#3a3a26'; // vien hood sang
    ctx.fillRect(snap(h.x - 10), snap(h.y - 16), 20, 2);
    ctx.fillStyle = '#ff4a2a';
    ctx.fillRect(snap(h.x - 6), snap(h.y - 14), 2, 2);
    ctx.fillRect(snap(h.x + 4), snap(h.y - 14), 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(snap(h.x - 6), snap(h.y - 14), 1, 1); // tia sang mat trai
    ctx.fillRect(snap(h.x + 4), snap(h.y - 14), 1, 1); // tia sang mat phai
    ctx.fillStyle = '#c8a848';
    ctx.fillRect(snap(h.x - 8), snap(h.y - 16), 2, 2); // dom mat tren mang
    ctx.fillRect(snap(h.x + 6), snap(h.y - 16), 2, 2);
    ctx.fillStyle = '#3a3a26';
    ctx.fillRect(snap(h.x - 8), snap(h.y - 15), 1, 1);
    ctx.fillRect(snap(h.x + 7), snap(h.y - 15), 1, 1);
    ctx.fillStyle = '#0a0a06'; // lo mui
    ctx.fillRect(snap(h.x - 4), snap(h.y - 10), 2, 2);
    ctx.fillRect(snap(h.x + 2), snap(h.y - 10), 2, 2);
    ctx.fillStyle = '#0a0a06'; // duong ham
    ctx.fillRect(snap(h.x - 8), snap(h.y - 8), 16, 2);
    ctx.fillStyle = '#f0ead8'; // nanh
    ctx.fillRect(snap(h.x - 8), snap(h.y - 8), 2, 4);
    ctx.fillRect(snap(h.x + 6), snap(h.y - 8), 2, 4);
    if (Math.floor(this.t * 8) % 2) {
      // luoi che doi
      ctx.fillStyle = '#d82a3a';
      const tx = snap(h.x + Math.cos(this.ang) * 14);
      const ty = snap(h.y - 10 + Math.sin(this.ang) * 8);
      ctx.fillRect(tx, ty, 2, 2);
      ctx.fillRect(tx + 2, ty + 2, 2, 2);
    }
  }
}
