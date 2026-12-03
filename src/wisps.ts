// Ma trơi: will-o'-the-wisps that rise over graves at night. Walk near one
// and it drifts off, waiting for you to follow; where it settles it either
// marks something buried (old money, a charm, a gun part) or it was leading
// you into an ambush all along. On a moonless night one of them instead
// guides you to safe dry ground near the village, with a sure reward.
//
// Owns the wisp list and the guiding wisp. Spawning needs a dry point (a
// Game helper) and the village position; settling pays out through the
// context (cash lives on the player, charms/attachments come from Game).
// Huong C phase 4: DAN THUONG nao trung ma troi cung xua tan no (dan bac
// da bo o phase 3) — Game reaches the list for that.

import { MaTroi } from './matroi';
import { Zombie } from './zombie';
import { ZombieType } from './types';
import type { Player } from './player';
import type { ParticleSystem } from './particles';
import type { SoundManager } from './audio';
import type { UIController } from './ui';
import type { Narrator } from './narrator';
import type { WaveSpawner } from './spawner';
import type { Tomb } from './tombs';

export interface WispCtx {
  player: Player;
  tombs: Tomb[];
  /** Village square, or null off river maps. */
  village: { x: number; y: number } | null;
  /** Tonight is a moonless night (the guiding wisp only rises then). */
  isMoonlessNight: boolean;
  starBlessNight: number;
  nightNumber: number;
  spawner: WaveSpawner;
  zombies: Zombie[];
  particles: ParticleSystem;
  sound: SoundManager;
  ui: UIController;
  narrator: Narrator;
  /** Fear moves by delta, clamped 0..100 (Game owns the value). */
  addFear: (delta: number) => void;
  giveCharm: (source: string) => void;
  giveAttachment: (where: string) => void;
  dryPointNear: (x: number, y: number, minD: number, maxD: number) => { x: number; y: number } | null;
}

export class MaTroiSystem {
  /** All live wisps. */
  list: MaTroi[] = [];
  /** Ma trơi dẫn đường đêm không trăng: đốm đang dẫn bạn, đi theo thì được thưởng. */
  guide: MaTroi | null = null;

  get count(): number {
    return this.list.length;
  }

  reset(): void {
    this.list = [];
    this.guide = null;
  }

  spawn(ctx: WispCtx): void {
    const p = ctx.player;
    // rises over a grave if there is one nearby, otherwise somewhere out in the dark
    const tomb = ctx.tombs.find((t) => Math.hypot(t.x - p.x, t.y - p.y) > 300 && Math.hypot(t.x - p.x, t.y - p.y) < 1100);
    const from = tomb ? { x: tomb.x, y: tomb.y - 20 } : ctx.dryPointNear(p.x, p.y, 420, 700);
    if (!from) return;
    // Đêm không trăng: ma trơi này dẫn đường về chỗ khô an toàn gần làng, không phải bẫy
    const guiding = ctx.isMoonlessNight && !this.guide;
    const to = guiding && ctx.village ? ctx.dryPointNear(ctx.village.x, ctx.village.y, 200, 450) ?? ctx.dryPointNear(from.x, from.y, 500, 900) : ctx.dryPointNear(from.x, from.y, 500, 900);
    if (!to) return;
    const m = new MaTroi(from.x, from.y, to.x, to.y);
    // Vong 13 — cai thien D: dem da cung sao giai han thi ma troi khong con la bay
    if (ctx.starBlessNight === ctx.nightNumber) m.trap = false;
    if (guiding) {
      m.guide = true;
      this.guide = m;
    }
    this.list.push(m);
    ctx.ui.showEventBanner(
      guiding
        ? '🌑 Đêm không trăng, có đốm lửa xanh bay chầm chậm như muốn dẫn đường... Đi theo nó tới chỗ khô an toàn thì được thưởng, không đi thì mất dấu.'
        : '🔥 Đằng xa có đốm lửa xanh lập lòe... Ma trơi. Người xưa nói theo nó thì gặp của, mà cũng có khi gặp họa.',
      5000
    );
  }

  /** Ma trơi dẫn đường đêm không trăng: tới 0.85 mà bạn chưa lại gần thì nó tắt lịm, mất dấu. */
  dropIdleGuide(ctx: WispCtx): void {
    if (this.guide && this.guide.state === 'IDLE') {
      this.list = this.list.filter((m) => m !== this.guide);
      this.guide = null;
      ctx.ui.showEventBanner('🌑 Ma trơi dẫn đường tắt lịm giữa đêm không trăng — không đi theo thì mất dấu rồi.', 4500);
    }
  }

  update(dt: number, ctx: WispCtx): void {
    if (!this.list.length) return;
    const p = ctx.player;
    for (const m of this.list) {
      const was = m.state;
      const settled = m.update(dt, p.x, p.y);
      if (was === 'IDLE' && m.state === 'LEAD') ctx.particles.spawnFloatingText('Ma trơi bay đi... như muốn dắt mình theo', m.x, m.y - 60, '#9fe8d8', 11);
      if (!settled) continue;
      // it settled and you walked up to it
      if (m.guide) {
        // Ma trơi dẫn đường đêm không trăng: tới được chỗ an toàn thì thưởng chắc, không có bẫy
        const cash = 90 + Math.floor(Math.random() * 60);
        p.cash += cash;
        ctx.addFear(-20);
        ctx.sound.playAchievement();
        ctx.particles.spawnFloatingText(`Theo ma trơi tới chỗ khô an toàn: đào được hũ bạc (+$${cash}), được một lá bùa, nhẹ cả người`, m.x, m.y - 50, '#9affd8', 13);
        ctx.narrator.say('TREASURE', true);
        ctx.giveCharm('Ma trơi dẫn đường đêm không trăng');
        if (this.guide === m) this.guide = null;
      } else if (m.trap) {
        ctx.sound.playBossRoar();
        ctx.addFear(15);
        ctx.particles.spawnFloatingText('Lửa tắt phụt, dưới đất có tay thò lên!', m.x, m.y - 50, '#ff6a5a', 13);
        ctx.narrator.say('AMBUSH', true);
        const kinds = [ZombieType.RUNNER, ZombieType.WALKER, ZombieType.WALKER, ZombieType.RUNNER];
        kinds.forEach((k, i) => {
          const a = (i / kinds.length) * Math.PI * 2;
          const z = new Zombie(ctx.spawner.nextZombieId++, m.x + Math.cos(a) * 70, m.y + Math.sin(a) * 50, k, 1);
          z.emergeTimer = 0.6;
          ctx.zombies.push(z);
          // G3 fx-pixelfx: quai troi len khoi dat kho
          ctx.particles.spawnDirtBurst(z.x, z.y);
        });
      } else {
        const cash = 50 + Math.floor(Math.random() * 60);
        p.cash += cash;
        ctx.sound.playAchievement();
        ctx.particles.spawnFloatingText(`Đào lên được hũ bạc cũ (+$${cash})`, m.x, m.y - 50, '#9affd8', 13);
        ctx.narrator.say('TREASURE', true);
        const r = Math.random();
        if (r < 0.4) ctx.giveCharm('Trong hũ của ma trơi');
        else if (r < 0.7) ctx.giveAttachment('Trong hũ của ma trơi');
      }
    }
    this.list = this.list.filter((m) => m.state !== 'GONE');
  }
}
