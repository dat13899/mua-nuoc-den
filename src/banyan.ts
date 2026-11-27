// Ma cây đa: an old banyan on the high ground, the kind every Mekong village says is haunted.
// By day it is just a tree whose hanging roots you can cut for wood. At night its roots reach down
// and grab whoever comes near, the player and the drowned alike, so it is a danger and a trap.

import { canopySprite } from './delta_render';

export interface Banyan {
  x: number;
  y: number;
  seed: number;
  /** Day number when its roots were last cut */
  cutDay: number;
}

export const BANYAN_REACH = 92;

const LEAVES = ['#1e3a1a', '#2e5228', '#3e6a32', '#5a8a3e'];

export function renderBanyan(ctx: CanvasRenderingContext2D, b: Banyan, time: number, night: boolean) {
  const snap = (v: number) => Math.round(v / 2) * 2;
  const bx = snap(b.x);
  const by = snap(b.y);
  // buttress roots and the thick, fluted trunk
  ctx.fillStyle = '#3a2c20';
  ctx.fillRect(bx - 34, by - 6, 68, 6);
  ctx.fillRect(bx - 24, by - 12, 48, 6);
  ctx.fillStyle = '#4e3c2c';
  ctx.fillRect(bx - 16, by - 120, 32, 110);
  ctx.fillStyle = '#6a5440';
  for (let x = bx - 14; x < bx + 16; x += 8) ctx.fillRect(x, by - 118, 2, 106);
  // the crown, wide and dark
  const sprite = canopySprite(77 + (b.seed % 3), 110, 56, LEAVES);
  ctx.drawImage(sprite, bx - 220, by - 230, 220 * 2, 112);
  // aerial roots hanging from the crown; at night they sway toward the ground and reach
  ctx.fillStyle = night ? '#2a2018' : '#5a4630';
  for (let i = 0; i < 14; i++) {
    const rx = bx - 150 + i * 23 + ((b.seed * 7 + i * 13) % 9);
    const len = 60 + ((i * 37 + b.seed) % 50) + (night ? 20 + Math.sin(time * 1.3 + i) * 10 : 0);
    const sway = night ? Math.sin(time * 1.1 + i * 0.7) * 6 : Math.sin(time * 0.6 + i) * 2;
    for (let k = 0; k < len; k += 4) ctx.fillRect(snap(rx + sway * (k / len)), snap(by - 130 + k), 2, 4);
  }
}
