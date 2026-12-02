// Ma cây đa: an old banyan on the high ground, the kind every Mekong village says is haunted.
// By day it is just a tree whose hanging roots you can cut for wood. At night its roots reach down
// and grab whoever comes near, the player and the drowned alike, so it is a danger and a trap.

import { canopySprite } from './delta_render';
import { windSway } from './wind'; // P8: 1 nguon gio chung

export interface Banyan {
  x: number;
  y: number;
  seed: number;
  /** Day number when its roots were last cut */
  cutDay: number;
}

export const BANYAN_REACH = 92;

const LEAVES = ['#1e3a1a', '#2e5228', '#3e6a32', '#5a8a3e', '#a8c85e'];

export function renderBanyan(ctx: CanvasRenderingContext2D, b: Banyan, time: number, night: boolean) {
  const snap = (v: number) => Math.round(v / 2) * 2;
  const bx = snap(b.x);
  const by = snap(b.y);
  // buttress roots and the thick, fluted trunk
  ctx.fillStyle = '#3a2c20';
  ctx.fillRect(bx - 34, by - 6, 68, 6);
  ctx.fillRect(bx - 24, by - 12, 48, 6);
  ctx.fillStyle = '#4e3c2c';
  ctx.fillRect(bx - 16, by - 190, 32, 180); // mapscale step 2: than 120 -> 190
  ctx.fillStyle = '#6a5440';
  for (let x = bx - 14; x < bx + 16; x += 8) ctx.fillRect(x, by - 188, 2, 176);
  // van vo 1px xen giua cac ranh than
  ctx.fillStyle = '#3a2c20';
  for (let x = bx - 10; x < bx + 16; x += 8) ctx.fillRect(x, by - 182, 1, 170);
  // the crown, wide and dark
  const sprite = canopySprite(77 + (b.seed % 3), 110, 56, LEAVES);
  ctx.drawImage(sprite, bx - 220, by - 300, 220 * 2, 112); // mapscale step 2: tan 440 GIU, dinh -230 -> -300
  // qua da nho treo duoi mep tan: cham vang 2px + diem sang 1px
  for (let i = 0; i < 10; i++) {
    const qx = bx - 140 + i * 30 + ((b.seed * 5 + i * 11) % 7);
    const qy = by - 198 + ((i * 13 + b.seed) % 10);
    ctx.fillStyle = '#8a7a3a';
    ctx.fillRect(snap(qx), snap(qy), 2, 2);
    ctx.fillStyle = '#c8b868';
    ctx.fillRect(snap(qx), snap(qy), 1, 1);
  }
  // gan la tan: vai duong 1px sang hon tren mep duoi tan
  ctx.fillStyle = '#5a8a3e';
  for (let i = 0; i < 6; i++) ctx.fillRect(snap(bx - 120 + i * 48), snap(by - 202 + ((i * 7 + b.seed) % 6)), 6, 1);
  // aerial roots hanging from the crown; at night they sway toward the ground and reach
  ctx.fillStyle = night ? '#2a2018' : '#5a4630';
  for (let i = 0; i < 14; i++) {
    const rx = bx - 150 + i * 23 + ((b.seed * 7 + i * 13) % 9);
    const len = 60 + ((i * 37 + b.seed) % 50) + (night ? 20 + windSway(time, i, 10, 1.3) : 0); // P8: re dem dai ra theo gio
    const sway = night ? windSway(time, i * 0.7, 6, 1.1) : windSway(time, i, 2, 0.6); // P8: re dem sway manh hon ngay
    for (let k = 0; k < len; k += 4) ctx.fillRect(snap(rx + sway * (k / len)), snap(by - 200 + k), 2, 4);
  }
  // re phu manh 1px xen giua cac re chinh, ru xuong ngan hon
  ctx.fillStyle = night ? '#241a12' : '#4a3826';
  for (let i = 0; i < 7; i++) {
    const rx = bx - 138 + i * 40 + ((b.seed * 3 + i * 17) % 11);
    const len = 34 + ((i * 29 + b.seed) % 30);
    const sway = night ? windSway(time, i * 0.9 + 2, 4, 1.1) : windSway(time, i + 1, 2, 0.6); // P8: re phu cung nhip
    for (let k = 0; k < len; k += 4) ctx.fillRect(snap(rx + sway * (k / len)), snap(by - 196 + k), 1, 4);
  }
}
