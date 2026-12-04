// Điềm đêm: what each night brings (fog, blood moon, king tide, storm,
// moonless dark, full moon) and the short lines the dusk/dawn cards show.
//
// Owned state: the current night's event, the previous one (never repeated
// twice in a row), the foretold event for the coming night (foreEvent, set by
// the teller / the fireside story / the day-cycle forecast), and whether the
// full moon made the harvest bountiful. Game reads the current event through
// `nightOmens.event`; everything else that used to poke Game fields for this
// goes through NightOmens now.

import type { DeltaWorld } from './delta_world';
import { NIGHT_EVENT_EFFECTS } from './rogue_night';
import type { WaveSpawner } from './spawner';

export type NightEvent = 'NONE' | 'SUONG' | 'TRANG_MAU' | 'TRIEU_CUONG' | 'GIONG' | 'KHONG_TRANG' | 'TRANG_RAM' | 'DEM_YEN';

const NIGHT_EVENT_LABELS: Record<NightEvent, string> = {
  NONE: '',
  SUONG: 'SƯƠNG MÙ',
  TRANG_MAU: 'TRĂNG MÁU',
  TRIEU_CUONG: 'TRIỀU CƯỜNG',
  GIONG: 'GIÔNG SÉT',
  KHONG_TRANG: 'KHÔNG TRĂNG',
  TRANG_RAM: 'TRĂNG RẰM',
  DEM_YEN: 'ĐÊM YÊN',
};

export interface NightOmenRoll {
  /** Banner text for the dusk card ('' when no omen). */
  text: string;
  /** Star-shard drops for a moonless night (only set on KHONG_TRANG). */
  starShards?: { x: number; y: number }[];
  /** Firefly spots for a moonless night (only set on KHONG_TRANG). */
  fireflySpots?: { x: number; y: number }[];
}

export interface NightOmenCtx {
  delta: DeltaWorld | null;
  nightNumber: number;
  weatherEnabled: boolean;
  spawner: WaveSpawner;
  playerX: number;
  playerY: number;
  showBanner: (text: string, ms: number) => void;
  forceStorm: (level: number) => void;
  /** Called on a king-tide night with the night number (gold beach tomorrow). */
  onGoldBeachNight: (night: number) => void;
}

export class NightOmens {
  /** The event of the night currently running (NONE by day / before night 2). */
  event: NightEvent = 'NONE';
  /** The previous night's event: never rolled twice in a row. */
  lastEvent: NightEvent = 'NONE';
  /** Foretold event for the coming night (teller / fireside story / forecast). */
  foreEvent: NightEvent | null = null;
  /** A full-moon night makes tomorrow's harvest pay triple. */
  bountiful = false;

  reset(): void {
    this.event = 'NONE';
    this.lastEvent = 'NONE';
    this.foreEvent = null;
    this.bountiful = false;
  }

  label(): string {
    return NIGHT_EVENT_LABELS[this.event];
  }

  /** Short line for the dusk card, about the night coming. */
  duskCardLine(): string {
    switch (this.foreEvent) {
      case 'TRANG_MAU': return 'Trăng đỏ lên rồi — đạn không chạm được nó — gõ mõ làng dụ nó ra khỏi làng.';
      case 'DEM_YEN': return 'Đêm yên, sông lặng — thở phào một đêm, ráng hồi sức.';
      case 'TRIEU_CUONG': return 'Nước dâng cao lắm, coi chừng lũ cuốn trôi bẫy.';
      case 'KHONG_TRANG': return 'Đêm không trăng, ma trơi dẫn đường đó — đi theo nó mà dò.';
      case 'TRANG_RAM': return 'Đêm rằm, cả làng ra bến thả hoa đăng cầu an.';
      case 'SUONG': return 'Sương dày đặc, mắt mở không ra — nghe tiếng mà bắn.';
      case 'GIONG': return 'Giông kéo tới, sấm chớp đùng đùng — coi chừng sét đánh.';
      default: return 'Trời tối rồi, giữ đèn cho sáng, giữ làng tới sáng.';
    }
  }

  /** Short line for the dawn card, about the morning coming. */
  dawnCardLine(morningFairDay: number, nightNumber: number, foggy = false): string {
    if (foggy) return 'Sáng nay sương mù dày đặc — tầm nhìn kém, Bóng Sương lẩn trong sương. Dắt Mực theo, nó ngửi được chúng từ xa hơn.';
    if (morningFairDay === nightNumber + 1) return 'Hôm nay phiên chợ sáng — ghe chở đồ hiếm về bến, hết buổi là đi.';
    const lines = [
      'Nắng lên, nước ròng — ra bãi bùn dò đồ chìm.',
      'Sáng rồi, dân làng lại ra đồng — ghé bếp nấu nồi cơm đã.',
      'Trời sáng, sông lặng — coi lại rào bẫy, vá lưới rồi hãy đi.',
    ];
    return lines[(nightNumber + 1) % lines.length];
  }

  /** Dusk: from the second night on, each night brings its own weather or omen. */
  roll(ctx: NightOmenCtx): NightOmenRoll {
    const delta = ctx.delta;
    if (!delta || ctx.nightNumber < 2) {
      this.event = 'NONE';
      return { text: '' };
    }
    const pool: NightEvent[] = ['SUONG', 'TRANG_MAU', 'TRIEU_CUONG', 'KHONG_TRANG', 'TRANG_RAM', 'DEM_YEN'];
    if (ctx.weatherEnabled) pool.push('GIONG');
    const pick = pool.filter((e) => e !== this.lastEvent);
    this.event = this.foreEvent ?? pick[Math.floor(Math.random() * pick.length)];
    this.foreEvent = null;
    this.lastEvent = this.event;
    this.bountiful = this.event === 'TRANG_RAM';
    switch (this.event) {
      case 'TRIEU_CUONG':
        delta.floodBoost += 0.08;
        // Vong 6 — bai vang sau lu: sang sau dem nay, do chim duoi bun la vang vun voi ngoc trai
        ctx.onGoldBeachNight(ctx.nightNumber);
        return { text: ' 🌊 Triều cường: nước tràn vô tới sân làng.' };
      case 'GIONG':
        ctx.forceStorm(0.95);
        return { text: ' ⛈ Giông sét: sét đánh liên hồi, tránh xa chỗ nước.' };
      case 'TRANG_MAU': {
        const extra = Math.round(ctx.spawner.totalZombiesInWave * (NIGHT_EVENT_EFFECTS.TRANG_MAU.countMult - 1));
        ctx.spawner.totalZombiesInWave += extra;
        ctx.spawner.zombiesRemainingToSpawn += extra;
        return { text: ' 🌕 Trăng máu: chúng kéo lên đông gấp bội, mà con nào cũng đáng gấp đôi tiền. Nhớ đạn bạc: bắn ma thì đau gấp đôi!' };
      }
      case 'DEM_YEN': {
        const cut = Math.round(ctx.spawner.totalZombiesInWave * (1 - NIGHT_EVENT_EFFECTS.DEM_YEN.countMult));
        ctx.spawner.totalZombiesInWave -= cut;
        ctx.spawner.zombiesRemainingToSpawn -= cut;
        return { text: ' 🌙 Đêm yên: sông lặng gió êm, chúng kéo lên thưa hơn hẳn.' };
      }
      case 'SUONG':
        return { text: ' 🌫 Sương mù: trắng xóa bờ sông, chỉ nghe tiếng bì bõm.' };
      case 'TRANG_RAM':
        return { text: ' 🌕 Trăng rằm: sáng vằng vặc, lòng nhẹ hẳn, mà núp bụi cũng không qua mắt tụi nó. Lúa chín dưới trăng — mai gặt gấp 3!' };
      case 'KHONG_TRANG': {
        // Vong 6 — sao bang uoc: 3 manh sao roi xuong cho kho quanh lang, E nhat dem ve lo ren doi dan hoac bua
        const starShards: { x: number; y: number }[] = [];
        for (let k = 0; k < 300 && starShards.length < 3; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 300 + Math.random() * 500;
          const x = Math.round((ctx.playerX + Math.cos(a) * r) / 2) * 2;
          const y = Math.round((ctx.playerY + Math.sin(a) * r * 0.7) / 2) * 2;
          if (x < 200 || y < 200 || x > delta.worldW - 200 || y > delta.worldH - 200) continue;
          if (delta.elevationAt(x, y) < 0.56 || delta.inHouse(x, y, 60)) continue;
          if (starShards.some((q) => Math.hypot(q.x - x, q.y - y) < 300)) continue;
          starShards.push({ x, y });
        }
        if (starShards.length) ctx.showBanner('🌠 Đêm không trăng, sao băng rơi xuống đồng! Nhặt mảnh sao đem về lò rèn đổi đạn hoặc bùa.', 6000);
        // Vong 9 — dom dom bo lo: dom dom bay tren bai co kho quanh lang, E bat du 3 con thanh 1 lo den
        const fireflySpots: { x: number; y: number }[] = [];
        for (let k = 0; k < 300 && fireflySpots.length < 5; k++) {
          const a = Math.random() * Math.PI * 2;
          const r = 200 + Math.random() * 500;
          const x = Math.round((delta.village.x + Math.cos(a) * r) / 2) * 2;
          const y = Math.round((delta.village.y + Math.sin(a) * r * 0.7) / 2) * 2;
          if (x < 200 || y < 200 || x > delta.worldW - 200 || y > delta.worldH - 200) continue;
          if (delta.elevationAt(x, y) < 0.56 || delta.inHouse(x, y, 60)) continue;
          if (fireflySpots.some((q) => Math.hypot(q.x - x, q.y - y) < 200)) continue;
          fireflySpots.push({ x, y });
        }
        return { text: ' 🌑 Đêm không trăng: tối đen như mực, xa ánh đèn là không thấy gì hết.', starShards, fireflySpots };
      }
    }
    return { text: '' };
  }
}
