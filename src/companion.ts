import { drawDogBody } from './critter_sprites';

// Mực, the yellow village dog that follows you through the chapters. By day it sniffs out materials,
// tracks a lost child, brings you little finds and plays with the hens; by night it bites any Người
// Chìm that strays close and barks to warn of ones coming from off screen. Y tells it to stay and guard
// a spot or to come back. It cannot die, but a pile-up of Người Chìm knocks it out for a while.
// Left alone it sits, lies down, scratches, sniffs the ground, yawns, pants in the heat and shakes
// itself dry after wading. Petting and feeding it raises its bond, which makes its bite stronger.
// Pure movement/state; Game applies the bites, gifts and barks.

export interface DogTarget {
  x: number;
  y: number;
  isDead: boolean;
}

type DogState = 'FOLLOW' | 'CHASE' | 'POINT' | 'DAZED' | 'STAY' | 'PLAY' | 'FETCH' | 'ATTACK';
type Idle = 'NONE' | 'SIT' | 'LIE' | 'SCRATCH' | 'SNIFF' | 'YAWN' | 'SHAKE';

export type CatState = 'FOLLOW' | 'GUARD' | 'FIND';

/** Mun, the calico granary cat. By day it pads after you at a little distance — a
 * quiet shadow, never drawing the Người Chìm's eye; at dusk it trots home to the
 * granary to guard the rice (fed a fish, it catches the night rat for $5). With
 * MEO_TIM_DO it slips off to point out hidden stashes twice a day and waits there
 * with a "?" for you to come and pick them up; at night (or in thick morning fog)
 * it puffs up and meows when a Bóng Sương is near — a warning only, it does not
 * reveal the mistling the way Mực's Truy Dấu does. Pure movement/state; Game
 * applies the finds, the warning text and the petting. */
export class Cat {
  x = 0;
  y = 0;
  private vx = 0;
  private vy = 0;
  state: CatState = 'FOLLOW';
  facing = 1;
  /** Huong mat hien tai — plaza figure kind 60 doc ref.face de ve meo. */
  get face() {
    return this.facing;
  }
  private anim = 0;
  /** Nha cua meo: kho lua (ve canh dem) */
  homeX = 0;
  homeY = 0;
  /** Y tuong 9 — Tim Do: mo bang Hon (Game gan o dau run) */
  findSkill = false;
  /** Y tuong 9 — Tim Do: so lan tim do hom nay (toi da 2, reset luc binh minh) */
  findsToday = 0;
  /** Diem do an dang cho nguoi choi toi nhat (null = khong co) */
  findSpot: { x: number; y: number } | null = null;
  /** Da toi diem tim do, dang ngoi cho — Game ve dau "?" */
  atSpot = false;
  /** Dang ngoi cho o diem tim do — Game ve dau "?" + cho nhat qua. */
  get waiting() {
    return this.state === 'FIND' && this.findSpot !== null && this.atSpot;
  }
  private findT = 25 + Math.random() * 20;
  private findWaitT = 0;
  /** Set when the cat warns this frame (Game plays the floating text) */
  warned = false;
  /** Giay con lai de ve dau "!" tren dau meo sau khi canh bao */
  warnMarkT = 0;
  private warnCd = 0;

  placeAt(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.homeX = x;
    this.homeY = y;
    this.vx = this.vy = 0;
    this.state = 'FOLLOW';
    this.findSpot = null;
    this.atSpot = false;
    this.warned = false;
    this.warnMarkT = 0;
    this.warnCd = 0;
  }

  /** Binh minh: duoc tim do lai 2 lan (nhu cho Dao Boi). */
  resetDay() {
    this.findsToday = 0;
    this.findT = 25 + Math.random() * 20;
  }

  /** Nguoi choi toi diem tim do, nhat qua xong — meo quay ve di theo. */
  collectFind() {
    this.findSpot = null;
    this.atSpot = false;
    this.state = 'FOLLOW';
    this.findT = 90 + Math.random() * 60;
  }

  update(
    dt: number,
    px: number,
    py: number,
    night: boolean,
    foggy: boolean,
    pickSpot: (x: number, y: number) => { x: number; y: number } | null,
    findMistling: (x: number, y: number, r: number) => boolean,
  ) {
    this.warned = false;
    this.warnMarkT = Math.max(0, this.warnMarkT - dt);
    this.warnCd = Math.max(0, this.warnCd - dt);
    let tx = px + 35;
    let ty = py + 25;
    let speed = 200;

    if (night) {
      // Hoang hon xuong: meo ve kho lua canh dem (giu co che chuot Vong 29).
      if (this.state !== 'GUARD') {
        this.state = 'GUARD';
        this.findSpot = null;
        this.atSpot = false;
      }
      tx = this.homeX;
      ty = this.homeY;
      speed = 230;
    } else if (this.state === 'GUARD') {
      this.state = 'FOLLOW';
    } else if (this.state === 'FIND' && this.findSpot) {
      tx = this.findSpot.x;
      ty = this.findSpot.y;
      speed = 260;
      if (Math.hypot(tx - this.x, ty - this.y) < 14) {
        this.atSpot = true;
        this.findWaitT += dt;
        // Cho lau qua ma nguoi choi khong toi thi bo ve (khong ket o do mai).
        if (this.findWaitT > 90) {
          this.findSpot = null;
          this.atSpot = false;
          this.state = 'FOLLOW';
          this.findT = 30;
        }
      }
    } else {
      // Ban ngay: di theo len lut, giu khoang cach xa hon cho (~40 don vi),
      // van trong tam voi E (60) de cho an/vuot duoc.
      this.findT -= dt;
      if (this.findSkill && this.findsToday < 2 && this.findT <= 0) {
        const spot = pickSpot(px, py);
        if (spot) {
          this.findSpot = spot;
          this.atSpot = false;
          this.findWaitT = 0;
          this.state = 'FIND';
          this.findsToday++;
        } else {
          this.findT = 20;
        }
      }
    }

    // Canh bao Bong Suong: dem o kho hoac sang som suong day — chi bao
    // (khong hien hinh nhu cho Truy Dau), 1 lan/10s.
    if ((night || foggy) && this.warnCd <= 0 && findMistling(this.x, this.y, 350)) {
      this.warned = true;
      this.warnMarkT = 3;
      this.warnCd = 10;
    }

    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    const stopAt = this.state === 'FOLLOW' ? 24 : this.state === 'GUARD' ? 4 : 4;
    if (this.state === 'FIND' && this.atSpot) {
      this.vx *= 0.7;
      this.vy *= 0.7;
    } else if (d > stopAt) {
      const s = this.state === 'FOLLOW' ? Math.min(speed, (d - stopAt) * 4) : speed;
      this.vx += ((dx / d) * s - this.vx) * Math.min(1, dt * 8);
      this.vy += ((dy / d) * s - this.vy) * Math.min(1, dt * 8);
    } else {
      this.vx *= 0.7;
      this.vy *= 0.7;
    }
    // Khong bao gio bi bo lai qua xa (tru khi dang canh kho dem).
    if (this.state !== 'GUARD' && Math.hypot(px - this.x, py - this.y) > 700) {
      this.x = px + 35;
      this.y = py + 25;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (Math.abs(this.vx) > 8) this.facing = this.vx > 0 ? 1 : -1;
    this.anim += dt * Math.min(10, 3 + Math.hypot(this.vx, this.vy) / 25);
  }
}

export class Dog {
  /** Where it was at the last footstep check (for paw prints) */
  prevX = 0;
  prevY = 0;
  x = 0;
  y = 0;
  private vx = 0;
  private vy = 0;
  state: DogState = 'FOLLOW';
  facing = 1;
  private anim = 0;
  private biteCd = 0;
  private barkCd = 0;
  private sniffCd = 3;
  private dazed = 0;
  target: DogTarget | null = null;
  pointAt: { x: number; y: number } | null = null;
  /** Y tuong 6: muc tieu lenh tan cong (Shift+Y) — cho lao toi can */
  attackTarget: DogTarget | null = null;
  /** Y tuong 6: hoi chieu lenh tan cong (chong spam phim) */
  attackCd = 0;
  /** Y tuong 6 — Dao Boi: mo bang Hon (Game gan o dau run) */
  digSkill = false;
  /** Y tuong 6 — Dao Boi: so lan dao hom nay (toi da 2, reset luc binh minh) */
  digsToday = 0;
  /** Chuyen FETCH hien tai co phai dao boi khong */
  private digFetch = false;
  /** Game doc de bung dat o cho cho dao (giong barked/bit/gift) */
  digFx: { x: number; y: number } | null = null;
  /** Mon qua vua tha ve co phai do dao duoc khong */
  giftWasDig = false;
  /** Set when the dog barks this frame (Game plays the sound / floating text) */
  barked: string | null = null;
  /** Bite landed this frame */
  bit: DogTarget | null = null;
  /** Dropped a find at your feet this frame */
  gift = false;
  petToday = false;
  fedToday = false;
  hearts = 0;
  /** 0..10: grows with petting and feeding, makes the bite stronger */
  bond = 2;
  /** GĐ4: nâng cấp chó Mực mở bằng Hồn (đặt lại mỗi run từ meta.dog trong startNewRun) */
  rogueBiteMult = 1;
  rogueSpeedMult = 1;
  /** GĐ4: Giữ Nhà — ban đêm ở lại làng, cắn quái tới gần tường */
  guardVillage = false;
  villageX = 0;
  villageY = 0;
  /** Where it was told to stay */
  stayX = 0;
  stayY = 0;
  idle: Idle = 'NONE';
  private idleT = 0;
  private stillT = 0;
  private wetT = 0;
  private playT = 0;
  private playTarget: { x: number; y: number } | null = null;
  private fetchT = 50 + Math.random() * 40;
  /** -1..1: head turned toward you */
  tilt = 0;
  panting = false;

  placeAt(x: number, y: number) {
    this.x = x - 30;
    this.y = y + 10;
    this.vx = this.vy = 0;
    this.state = 'FOLLOW';
    this.target = null;
    this.attackTarget = null;
    this.pointAt = null;
    this.dazed = 0;
  }

  daze(seconds: number) {
    this.state = 'DAZED';
    this.dazed = seconds;
    this.target = null;
    this.attackTarget = null;
  }

  /** Y tuong 6: Shift+Y — sai cho tan cong 1 quai cu the (ca ngay lan dem).
   * Huy lenh o lai (STAY) neu dang giu cho. */
  commandAttack(target: DogTarget): boolean {
    if (this.state === 'DAZED' || this.attackCd > 0) return false;
    this.state = 'ATTACK';
    this.attackTarget = target;
    this.target = target;
    this.pointAt = null;
    this.attackCd = 1.5;
    return true;
  }

  /** Y: stay here and guard, or come back */
  toggleStay(): boolean {
    if (this.state === 'STAY') {
      this.state = 'FOLLOW';
      return false;
    }
    this.state = 'STAY';
    this.stayX = this.x;
    this.stayY = this.y;
    this.target = null;
    this.attackTarget = null;
    this.pointAt = null;
    return true;
  }

  get biteDamage() {
    // GĐ4: Cắn Mạnh — sát thương cắn +50%
    return (22 + this.bond * 3) * this.rogueBiteMult;
  }

  update(
    dt: number,
    px: number,
    py: number,
    night: boolean,
    findEnemy: (x: number, y: number, r: number) => DogTarget | null,
    crowd: number,
    findNode: (x: number, y: number) => { x: number; y: number } | null,
    extra: { wading: boolean; hot: boolean; lostKid: { x: number; y: number } | null; hen: { x: number; y: number } | null }
  ) {
    this.barked = null;
    this.bit = null;
    this.gift = false;
    this.digFx = null;
    this.giftWasDig = false;
    this.biteCd = Math.max(0, this.biteCd - dt);
    this.barkCd = Math.max(0, this.barkCd - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.hearts = Math.max(0, this.hearts - dt);
    this.panting = extra.hot && !night;
    if (extra.wading) this.wetT = 1;
    let tx = px - 30;
    let ty = py + 12;
    let speed = 250;

    if (this.state === 'DAZED') {
      this.dazed -= dt;
      if (this.dazed <= 0) this.state = 'FOLLOW';
      this.vx *= 0.8;
      this.vy *= 0.8;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      return;
    }

    const guarding = this.state === 'STAY';
    // Y tuong 6: lenh tan cong het hieu luc khi muc tieu chet hoac chay
    // qua xa nguoi choi (>420) — cho quay ve FOLLOW, dem tu dong bat lai
    if (this.state === 'ATTACK') {
      if (!this.attackTarget || this.attackTarget.isDead || Math.hypot(this.attackTarget.x - px, this.attackTarget.y - py) > 420) {
        this.state = 'FOLLOW';
        this.attackTarget = null;
        this.target = null;
      }
    }
    // GĐ4: Giữ Nhà — ban đêm nhà của chó là làng, không phải chỗ người chơi đứng
    const villageGuard = this.guardVillage && night;
    const homeX = guarding ? this.stayX : villageGuard ? this.villageX : px;
    const homeY = guarding ? this.stayY : villageGuard ? this.villageY : py;
    if (guarding) {
      tx = this.stayX;
      ty = this.stayY;
    }

    // Y tuong 6: ATTACK — lao thang toi muc tieu lenh (ca ngay lan dem;
    // ban ngay cho thuong khong tu ruot quai, lenh nay la cach duy nhat
    // sai no can ban ngay). Can trung thi quay ve FOLLOW nhu thuong.
    if (this.state === 'ATTACK' && this.attackTarget) {
      this.target = this.attackTarget;
      tx = this.attackTarget.x;
      ty = this.attackTarget.y;
      speed = 380;
      if (Math.hypot(tx - this.x, ty - this.y) < 26 && this.biteCd <= 0) {
        this.bit = this.attackTarget;
        this.biteCd = Math.max(0.4, 0.7 - this.bond * 0.025);
        this.state = 'FOLLOW';
        this.attackTarget = null;
        this.target = null;
      }
    } else if (night) {
      this.pointAt = null;
      if (this.target && (this.target.isDead || Math.hypot(this.target.x - homeX, this.target.y - homeY) > 320)) this.target = null;
      if (!this.target) {
        this.target = findEnemy(homeX, homeY, guarding || villageGuard ? 260 : 230);
        if (this.target && this.barkCd <= 0) {
          this.barked = 'GÂU GÂU!';
          this.barkCd = 4;
        }
      }
      if (this.target) {
        if (!guarding) this.state = 'CHASE';
        tx = this.target.x;
        ty = this.target.y;
        speed = 330;
        if (Math.hypot(tx - this.x, ty - this.y) < 26 && this.biteCd <= 0) {
          this.bit = this.target;
          this.biteCd = Math.max(0.4, 0.7 - this.bond * 0.025);
        }
        if (crowd >= 5 + Math.floor(this.bond / 4)) this.daze(6);
      } else {
        if (!guarding) this.state = 'FOLLOW';
        // GĐ4: Giữ Nhà — không có quái thì về giữa làng chờ, không bám theo người chơi
        if (villageGuard) {
          tx = this.villageX;
          ty = this.villageY;
        }
        const far = findEnemy(homeX, homeY, 520);
        if (far && this.barkCd <= 0) {
          this.barked = 'Gừ...';
          this.barkCd = 7;
        }
      }
    } else if (!guarding) {
      this.target = null;
      this.sniffCd -= dt;
      this.fetchT -= dt;
      if (this.state === 'CHASE') this.state = 'FOLLOW';
      // a lost child pulls it like a scent on the wind
      if (extra.lostKid && this.state !== 'POINT' && Math.hypot(extra.lostKid.x - px, extra.lostKid.y - py) > 120) {
        this.pointAt = extra.lostKid;
        this.state = 'POINT';
      }
      if (this.state === 'POINT' && this.pointAt) {
        const lead = extra.lostKid === this.pointAt;
        // when tracking, it runs a little ahead and waits for you
        const k = lead ? Math.min(1, 160 / Math.max(1, Math.hypot(this.pointAt.x - px, this.pointAt.y - py))) : 1;
        tx = lead ? px + (this.pointAt.x - px) * Math.max(k, 0.25) : this.pointAt.x + 18;
        ty = lead ? py + (this.pointAt.y - py) * Math.max(k, 0.25) : this.pointAt.y + 6;
        speed = 280;
        if (Math.hypot(px - this.pointAt.x, py - this.pointAt.y) < 70 || (lead && !extra.lostKid)) {
          this.state = 'FOLLOW';
          this.pointAt = null;
          this.sniffCd = 5;
        } else if (Math.hypot(tx - this.x, ty - this.y) < 14 && this.barkCd <= 0) {
          this.barked = lead ? 'Gâu! Gâu! (hướng này)' : 'Gâu! (có đồ)';
          this.barkCd = 5;
        }
      } else if (this.state === 'FETCH') {
        // trotting back with something in its mouth
        if (Math.hypot(px - this.x, py - this.y) < 40) {
          this.gift = true;
          this.giftWasDig = this.digFetch;
          this.digFetch = false;
          this.state = 'FOLLOW';
          this.hearts = 1;
        }
        tx = px + 16;
        ty = py + 6;
        speed = 240;
      } else if (this.state === 'PLAY' && this.playTarget) {
        this.playT -= dt;
        tx = this.playTarget.x;
        ty = this.playTarget.y;
        speed = 300;
        if (this.playT <= 0 || Math.hypot(px - this.x, py - this.y) > 380) this.state = 'FOLLOW';
      } else if (this.fetchT <= 0) {
        this.fetchT = 70 + Math.random() * 60;
        this.state = 'FETCH';
        this.x = px + (Math.random() < 0.5 ? -1 : 1) * 260;
        this.y = py + (Math.random() - 0.5) * 120;
        // Y tuong 6 — Dao Boi: 2 chuyen FETCH dau tien moi ngay thanh dao
        // (Game thay digFx thi bung dat + cho do tot hon luc tha ve).
        if (this.digSkill && this.digsToday < 2) {
          this.digFetch = true;
          this.digsToday++;
          this.digFx = { x: this.x, y: this.y };
        } else {
          this.digFetch = false;
        }
      } else if (this.sniffCd <= 0) {
        this.sniffCd = 4;
        const n = findNode(this.x, this.y);
        if (n && Math.hypot(n.x - px, n.y - py) > 110) {
          this.pointAt = n;
          this.state = 'POINT';
        } else if (extra.hen && Math.random() < 0.2 && this.bond < 9) {
          // a young dog cannot help chasing the hens for a bit
          this.state = 'PLAY';
          this.playTarget = extra.hen;
          this.playT = 3;
          this.barked = 'Gâu!';
        }
      }
    }

    // GĐ4: Chạy Nhanh — tốc độ chó +25%
    speed *= this.rogueSpeedMult;
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    const stopAt = this.state === 'FOLLOW' ? 24 : this.state === 'STAY' && !this.target ? 2 : 4;
    if (d > stopAt) {
      const s = this.state === 'FOLLOW' ? Math.min(speed, (d - stopAt) * 4) : speed;
      this.vx += ((dx / d) * s - this.vx) * Math.min(1, dt * 8);
      this.vy += ((dy / d) * s - this.vy) * Math.min(1, dt * 8);
    } else {
      this.vx *= 0.7;
      this.vy *= 0.7;
    }
    // Never get left behind (unless told to stay, or guarding the village — GĐ4 Giữ Nhà)
    if (!guarding && !villageGuard && Math.hypot(px - this.x, py - this.y) > 700) {
      this.x = px - 30;
      this.y = py + 12;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const moving = Math.hypot(this.vx, this.vy) > 20;
    if (Math.abs(this.vx) > 8) this.facing = this.vx > 0 ? 1 : -1;
    this.anim += dt * Math.min(14, 4 + Math.hypot(this.vx, this.vy) / 25);
    // looks at you when standing still
    const want = !moving ? Math.max(-1, Math.min(1, ((px - this.x) * this.facing) / 60)) : 0;
    this.tilt += (want - this.tilt) * Math.min(1, dt * 4);

    // idle life: shake off water, then sit, scratch, sniff, yawn, lie down the longer it waits
    if (moving) {
      this.stillT = 0;
      this.idle = 'NONE';
      this.idleT = 0;
      return;
    }
    this.stillT += dt;
    this.idleT -= dt;
    if (this.wetT > 0 && !extra.wading) {
      this.wetT = 0;
      this.idle = 'SHAKE';
      this.idleT = 0.9;
      return;
    }
    if (this.idleT > 0) return;
    if (night && !guarding) {
      this.idle = this.stillT > 2 ? 'SIT' : 'NONE';
      this.idleT = 1;
      return;
    }
    const r = Math.random();
    if (this.stillT > 14) this.idle = r < 0.75 ? 'LIE' : 'YAWN';
    else if (this.stillT > 2.5) this.idle = r < 0.4 ? 'SIT' : r < 0.6 ? 'SCRATCH' : r < 0.85 ? 'SNIFF' : 'YAWN';
    else this.idle = 'NONE';
    this.idleT = this.idle === 'YAWN' ? 1.2 : this.idle === 'SCRATCH' ? 1.6 : 2.5 + Math.random() * 3;
  }

  /** Pet the dog: once per day it cheers you up (small heal) */
  pet(): boolean {
    this.hearts = 1.6;
    this.idle = 'NONE';
    this.stillT = 0;
    if (this.petToday) return false;
    this.petToday = true;
    this.bond = Math.min(10, this.bond + 0.5);
    return true;
  }

  /** Feed it a fish once a day: the bond grows faster */
  feed() {
    this.fedToday = true;
    this.hearts = 2;
    this.bond = Math.min(10, this.bond + 1);
  }

  render(ctx: CanvasRenderingContext2D, wade: number) {
    const x = Math.round(this.x * 0.5) * 2;
    const y = Math.round(this.y * 0.5) * 2;
    const moving = Math.hypot(this.vx, this.vy) > 20;
    const f = Math.floor(this.anim) % 4;
    const now = performance.now() / 1000;
    ctx.save();
    ctx.translate(x, y);
    if (wade <= 0) {
      ctx.fillStyle = 'rgba(8, 12, 20, 0.38)';
      ctx.fillRect(-14, -2, 28, 4);
    }
    ctx.scale(this.facing, 1);
    const r = (c: string, rx: number, ry: number, w: number, h: number) => {
      ctx.fillStyle = c;
      ctx.fillRect(rx, ry, w, h);
    };
    const O = '#3a2410';
    const B = '#c8913c';
    const L = '#e8c07a';
    const D = '#8a5a24';
    const N = '#1a1008';
    const happy = this.hearts > 0 || this.state === 'POINT' || this.state === 'PLAY' || this.state === 'FETCH';
    const wag = Math.floor(now / (happy ? 0.07 : this.state === 'STAY' ? 0.3 : 0.16)) % 2;
    const blink = Math.floor(now * 0.4 + this.anim) % 9 === 0 && (now * 10) % 10 < 1.5;
    if (this.state === 'DAZED' || this.idle === 'LIE') {
      // Lying on its side (dazed: stars; resting: slow breathing and closed eyes)
      const breathe = Math.floor(now * 1.2) % 2;
      drawDogBody(ctx, 0, 0, 1, 'lie', { breathe, dazed: this.state === 'DAZED' });
      r(N, 12, -10, this.state === 'DAZED' ? 2 : 4, 2); // eye: open when dazed, closed when resting
      if (this.state === 'DAZED') {
        const s = Math.floor(now * 6.6) % 3;
        r('#ffe070', 8 + s * 4, -20, 2, 2);
      } else if (Math.floor(now) % 3 === 0) {
        r('#d8d0c0', 22, -18 - (Math.floor(now * 4) % 4), 4, 2); // z
      }
      ctx.restore();
      return;
    }
    const sit = this.idle === 'SIT' || this.idle === 'SCRATCH' || this.idle === 'YAWN' || (this.state === 'STAY' && !moving && !this.target);
    const shakeX = this.idle === 'SHAKE' ? (Math.floor(now * 30) % 2 ? 2 : -2) : 0;
    const bob = moving && f % 2 ? -2 : 0;
    const sniff = this.idle === 'SNIFF';
    if (sit) {
      // sitting: haunches down, front legs straight, chest up
      drawDogBody(ctx, 0, 0, 1, 'sit', { wag });
      if (this.idle === 'SCRATCH') {
        // a hind leg kicking at the ear
        const k = Math.floor(now * 14) % 2;
        r(D, -4, -18 - k * 2, 4, 8);
      }
    } else {
      const legA = moving ? (f < 2 ? 2 : -2) : 0;
      drawDogBody(ctx, 0, 0, 1, 'stand', { legA, shakeX, bob, wag });
      if (this.idle === 'SHAKE') {
        for (let i = 0; i < 6; i++) r('#a8d0e8', -16 + i * 6 + shakeX, -22 - (i % 2) * 4, 2, 2);
      }
    }
    // Head: tilted toward you, down to the ground when sniffing, mouth open when yawning or panting
    const hx = sit ? 6 : 8;
    const hy = (sit ? -30 : -24 + bob) + (sniff ? 12 : 0) + Math.round(this.tilt) * -2;
    r(O, hx, hy, 12, 12);
    r(B, hx, hy, 10, 10);
    r(L, hx + 6, hy + 6, 6, 4);
    r(N, hx + 10, hy + 6, 2, 2);
    if (!blink) r(N, hx + 4 + Math.round(this.tilt), hy + 4, 2, 2);
    else r(N, hx + 4, hy + 5, 2, 1);
    // ears: perked when alert, flopped when resting
    const alert = this.state === 'CHASE' || this.target || this.state === 'POINT' || this.state === 'STAY';
    r(D, hx, hy - (alert ? 4 : 2), 4, alert ? 6 : 4);
    if (sniff && Math.floor(now * 8) % 2) r('#d8c8a8', hx + 14, hy + 8, 2, 2);
    if (this.idle === 'YAWN') {
      r(O, hx + 6, hy + 8, 6, 4);
      r('#e06070', hx + 8, hy + 10, 4, 2);
    } else if (this.panting || this.state === 'PLAY' || (moving && this.state === 'CHASE')) {
      r('#e06070', hx + 8, hy + 10 + (Math.floor(now * 8) % 2), 2, 4);
    }
    if (this.state === 'CHASE') r('#f0f0e0', hx + 8, hy + 10, 4, 2);
    if (this.state === 'FETCH') {
      // something in its mouth
      r('#e8e0c8', hx + 8, hy + 8, 8, 2);
      r('#e8e0c8', hx + 14, hy + 6, 2, 6);
    }
    // Chi tiet x2 tren dau (giu khung 12x12 world): anh sang trong mat, mui bong, ria mep,
    // trong tai, vong co do co chuong nho
    if (!blink) r('#f4ecd8', hx + 4 + Math.round(this.tilt), hy + 4, 1, 1); // anh sang trong mat
    r('#6a4a58', hx + 10, hy + 6, 1, 1); // mui bong
    r(L, hx + 9, hy + 5, 1, 1); // song mui sang
    r(L, hx + 5, hy, 2, 1); // vet long trang tran
    r('#e8dcc0', hx + 12, hy + 8, 2, 1); // ria mep
    r('#e8dcc0', hx + 12, hy + 10, 2, 1);
    if (alert) r('#c86a5a', hx + 1, hy - 2, 2, 2); // trong tai khi canh giac
    r('#a8322a', hx - 2, hy + 10, 14, 2); // vong co do
    r('#ffd24a', hx + 4, hy + 12, 2, 2); // chuong nho
    if (this.hearts > 0) {
      const hy2 = -40 - Math.round((1.6 - this.hearts) * 10);
      r('#e84a5a', 4, hy2, 4, 4);
      r('#e84a5a', 10, hy2, 4, 4);
      r('#e84a5a', 6, hy2 + 4, 6, 2);
      r('#e84a5a', 8, hy2 + 6, 2, 2);
    }
    // Y tuong 6: dau "!" vang tren dau khi dang lao di tan cong theo lenh
    if (this.state === 'ATTACK') {
      r('#ffd24a', 2, -52, 3, 9);
      r('#ffd24a', 2, -41, 3, 3);
    }
    ctx.restore();
  }
}
