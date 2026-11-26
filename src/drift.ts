// Things drifting down the river: crates to fish out by wading, oil drums to shoot.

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
  const r = (c: string, rx: number, ry: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + rx, y + ry, w, h);
  };
  if (!d.beached) {
    const k = (time * 0.8 + d.id * 0.3) % 1;
    ctx.globalAlpha = 0.5 * (1 - k);
    r('#d8ecf0', Math.round(-14 - k * 12), 2, Math.round(28 + k * 24), 2);
    ctx.globalAlpha = 1;
  }
  if (d.kind === 'LANTERN') {
    drawLotusLantern(ctx, x, y, time);
    return;
  }
  if (d.kind === 'CRATE') {
    r('#2a1a0e', -12, -12, 24, 14);
    r('#8a5a30', -10, -12, 20, 12);
    r('#b07a44', -10, -12, 20, 2);
    r('#5a3a1e', -10, -6, 20, 2);
    r('#5a3a1e', -2, -12, 2, 12);
    r('#e8d07a', 4, -10, 2, 2);
  } else {
    // Oil drum floating on its side, hazard band, a sheen around it
    r('rgba(140, 90, 170, 0.35)', -18, 0, 36, 4);
    r('#1a1a20', -14, -12, 28, 14);
    r('#7a2a22', -12, -12, 24, 12);
    r('#a8402e', -12, -12, 24, 2);
    r('#e8c040', -4, -12, 4, 12);
    r('#3a1410', 10, -12, 2, 12);
  }
}

/** Hoa đăng: a paper lotus with a candle, glowing on the water */
export function drawLotusLantern(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
  const r = (c: string, rx: number, ry: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + rx, y + ry, w, h);
  };
  r('rgba(255, 200, 120, 0.35)', -16, 0, 32, 4);
  r('#5a8a3a', -12, -2, 24, 4);
  r('#e87898', -10, -8, 6, 6);
  r('#e87898', 4, -8, 6, 6);
  r('#f4b0c4', -4, -12, 8, 10);
  r('#f8d0dc', -8, -10, 4, 4);
  r('#f8d0dc', 4, -10, 4, 4);
  r('#f0e8d0', -1, -16, 2, 4);
  const f = Math.floor(time * 8) % 2;
  r(f ? '#ffd27a' : '#ffb04a', -2, -20 - f * 2, 4, 4);
}
