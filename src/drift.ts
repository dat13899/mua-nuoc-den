// Things drifting down the river: crates to fish out by wading, oil drums to shoot.
// Drawn as baked pixel sprites (sprite_kit); only the water ripple stays live.

import { bake, blit } from './sprite_kit';

export interface Drift {
  id: number;
  kind: 'CRATE' | 'DRUM' | 'LANTERN';
  x: number;
  y: number;
  vx: number;
  life: number;
  beached: boolean;
}

export function renderDrift(ctx: CanvasRenderingContext2D, d: Drift, time: number) {
  const x = Math.round(d.x * 0.5) * 2;
  const bob = d.beached ? 0 : Math.round(Math.sin(time * 2 + d.id) * 1) * 2;
  const y = Math.round(d.y * 0.5) * 2 + bob;
  if (!d.beached) {
    // an expanding ripple ring trailing the drift
    const k = (time * 0.8 + d.id * 0.3) % 1;
    ctx.globalAlpha = 0.5 * (1 - k);
    ctx.fillStyle = '#d8ecf0';
    ctx.fillRect(Math.round(x - 14 - k * 12), y + 2, Math.round(28 + k * 24), 2);
    ctx.globalAlpha = 1;
  }
  if (d.kind === 'LANTERN') {
    drawLotusLantern(ctx, x, y, time);
    return;
  }
  if (d.kind === 'CRATE') {
    // a plank crate, rope-bound, straw poking out of the lid
    const b = bake('drift|crate', 28, 18, 14, 14, (p) => {
      p.zoom(2);
      p.box(1, 1, 12, 7, '#8a5a30');
      p.rect(1, 1, 12, 1, '#b07a44');
      p.rect(1, 4, 12, 1, '#5a3a1e');
      p.rect(6, 1, 1, 7, '#5a3a1e');
      p.rect(3, 0, 2, 1, '#e8d07a');
      p.rect(9, 0, 2, 1, '#e8d07a');
      p.px(2, 6, '#2a1a0e');
      p.px(4.5, 2, '#c89a58'); // dinh go
      p.px(11.5, 6, '#c89a58');
      p.rect(6.5, 1.5, 1, 5, '#6a4a24'); // day thung that
    });
    blit(ctx, b, x, y, false, 1);
  } else {
    // an oil drum floating on its side, rust-red with a yellow band, oil sheen round it
    const b = bake('drift|drum', 32, 18, 16, 14, (p) => {
      p.zoom(2);
      p.ellipse(8, 4, 7, 3.4, '#1a1a20');
      p.rect(1, 1, 14, 6, '#7a2a22');
      p.rect(1, 1, 14, 1, '#a8402e');
      p.rect(6, 1, 2, 6, '#e8c040');
      p.rect(13, 1, 1, 6, '#3a1410');
      p.px(3, 2, '#c86040');
      p.px(8.5, 5, '#a8402e'); // vet ri
      p.px(12.5, 3, '#e8c040');
      p.rect(1.5, 6, 13, 0.5, '#5a1a14'); // mep day thung
    });
    ctx.fillStyle = 'rgba(140, 90, 170, 0.35)';
    ctx.fillRect(x - 18, y, 36, 4);
    blit(ctx, b, x, y, false, 1);
  }
}

/** Hoa đăng: a paper lotus with a candle, glowing on the water */
export function drawLotusLantern(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
  const f = Math.floor(time * 8) % 2;
  const b = bake(`drift|lotus|${f}`, 24, 22, 12, 18, (p) => {
    p.zoom(2);
    // green leaf raft, pink lotus petals, a white candle with a live flame.
    // Old size was 24x24 world = 12x12 virtual px; the 18x12 bake was 36 wide.
    p.ellipse(6, 9, 5, 1.5, '#3a5a22');
    p.rect(1, 8, 10, 2, '#5a8a3a');
    p.px(2, 9, '#2a4a1a'); // gan la
    p.px(10, 9, '#2a4a1a');
    p.px(6, 10, '#2a4a1a');
    p.ball(3, 6, 2, 2, '#e87898');
    p.ball(9, 6, 2, 2, '#e87898');
    p.ball(1, 7, 1.4, 1.2, '#e87898'); // canh ben
    p.ball(11, 7, 1.4, 1.2, '#e87898');
    p.ball(6, 5, 2.4, 2.4, '#f4b0c4');
    p.px(3, 4, '#f8d0dc'); // chop canh sang
    p.px(9, 4, '#f8d0dc');
    p.px(6, 3, '#f8d0dc');
    p.rect(5, 3, 2, 2, '#f0e8d0');
    p.rect(4, 5, 4, 1, '#d8c8a0'); // de nen
    p.px(6, 5, '#f0e8d0'); // sap nen chay
    p.fx(5, 0 - f, 2, 2 + f, f ? '#ffd27a' : '#ffb04a');
    p.px(3.5, 7, '#f8d0dc'); // gan canh ben
    p.px(8.5, 7, '#f8d0dc');
    p.px(6.5, 9, '#4a7a2a'); // gan la sen
    p.px(5.5, 4, '#fff0c0'); // tim nen
  });
  ctx.fillStyle = 'rgba(255, 200, 120, 0.35)';
  ctx.fillRect(Math.round(x / 2) * 2 - 16, Math.round(y / 2) * 2, 32, 4);
  blit(ctx, b, x, y, false, 1);
}
