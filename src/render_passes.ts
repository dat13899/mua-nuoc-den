// Cac pass ve tach tu Game.render() (audit 10.2: game.ts la God Object, render()
// ~2.600 dong). Moi pass la ham thuan nhan ctx + cac du lieu can thiet qua deps,
// khong cham vao field private cua Game — Game chi goi pass va truyen deps vao.
// Lat 1: khoi glow dem (dom dom, Thuong Luong, khach la, ma troi, ma lai,
// tui bac lanh canh, rim-light + mat Nguoi Chim) — chay sau lop sang, voi
// camera transform da ap dung truoc khi goi.
import { drawStrangerGlow, renderFireflies } from './delta_render';
import type { GameAssets } from './assets';
import type { Player } from './player';
import type { Zombie } from './zombie';
import type { Serpent } from './serpent';
import type { MaLai } from './malai';
import type { MaTroiSystem } from './wisps';

export interface NightGlowDeps {
  serpent: Serpent | null;
  stranger: { x: number; y: number; fake: boolean } | null;
  wisps: MaTroiSystem;
  maLai: MaLai[];
  zombies: Zombie[];
  runClock: number;
  assets: GameAssets | undefined;
  player: Player;
  bloodMoon: boolean;
  isVisible: (x: number, y: number, r: number) => boolean;
  hasPurse: (z: Zombie) => boolean;
  elevationAt: (x: number, y: number) => number;
}

export function renderNightGlows(
  ctx: CanvasRenderingContext2D,
  vLeft: number,
  vTop: number,
  vW: number,
  vH: number,
  d: NightGlowDeps,
): void {
  renderFireflies(ctx, vLeft, vTop, vW, vH, d.runClock, (x, y) => d.elevationAt(x, y));
  d.serpent?.renderGlow(ctx, d.runClock);
  if (d.stranger) drawStrangerGlow(ctx, d.stranger.x, d.stranger.y, d.runClock, d.stranger.fake);
  for (const m of d.wisps.list) m.renderGlow(ctx, d.runClock);
  for (const m of d.maLai) m.renderGlow(ctx, d.runClock);
  // drowned with a silver purse at the belt glint in the dark
  const tw = Math.floor(d.runClock * 4) % 3;
  for (const z of d.zombies) {
    if (z.isDead || !d.hasPurse(z) || !d.isVisible(z.x, z.y, 30)) continue;
    const x = Math.round(z.x / 2) * 2 + 6;
    const y = Math.round(z.y / 2) * 2 - 22;
    ctx.fillStyle = '#c8a040';
    ctx.fillRect(x - 2, y, 6, 6);
    ctx.fillStyle = '#fff0a0';
    if (tw === 0) {
      ctx.fillRect(x, y - 4, 2, 2);
      ctx.fillRect(x - 4, y + 2, 2, 2);
      ctx.fillRect(x + 4, y + 2, 2, 2);
    } else ctx.fillRect(x, y + 2, 2, 2);
  }
  // Người Chìm ban đêm: rim-light mờ + mắt phát sáng nhẹ để thấy địch mà không mất không khí kinh dị
  for (const z of d.zombies) {
    if (z.isDead || !d.isVisible(z.x, z.y, 60)) continue;
    z.renderNightGlow(ctx, d.assets, d.player, d.bloodMoon);
  }
}
