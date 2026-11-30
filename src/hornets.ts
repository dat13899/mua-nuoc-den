// Tổ ong vò vẽ: paper wasp nests hanging low in the mangroves and banana clumps. Shoot one down (or
// knock it with the blade) and the swarm boils out after whatever is nearest: lure the drowned under
// it and the wasps sting them to a crawl, but they come for you just the same. Wading into water
// shakes them off and smoke (a torch) drives them away. A fallen nest left alone gives up its honey.

export interface Nest {
  x: number;
  y: number;
  /** height of the nest above the ground */
  h: number;
  state: 'HANG' | 'DOWN' | 'TAKEN';
}

export interface Swarm {
  x: number;
  y: number;
  t: number;
  /** what it chases: the player, a drowned (by index into nothing: Game resolves it), or nothing */
  tx: number;
  ty: number;
  nest: Nest;
}

export function renderNest(ctx: CanvasRenderingContext2D, n: Nest, time: number) {
  const x = Math.round(n.x / 2) * 2;
  const y = Math.round(n.y / 2) * 2;
  if (n.state === 'TAKEN') return;
  if (n.state === 'DOWN') {
    // split open on the ground, honeycomb showing
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(x - 14, y - 10, 28, 10);
    ctx.fillStyle = '#9a8a70';
    ctx.fillRect(x - 12, y - 10, 24, 8);
    ctx.fillStyle = '#e8b030';
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 8 + i * 5, y - 8, 4, 4);
    ctx.fillStyle = '#f8d060';
    ctx.fillRect(x - 4, y - 7, 1, 1); // mat ong sanh
    ctx.fillRect(x + 4, y - 7, 1, 1);
    return;
  }
  const top = y - n.h;
  // the twig it hangs from
  ctx.fillStyle = '#3a2616';
  ctx.fillRect(x - 2, top - 14, 4, 14);
  const sway = Math.round(Math.sin(time * 1.3 + n.x) * 1) * 2;
  // a papery grey-brown teardrop with banded layers and a dark mouth at the bottom
  const rows = [8, 14, 18, 20, 20, 18, 14, 10];
  rows.forEach((w, i) => {
    ctx.fillStyle = '#1a120a';
    ctx.fillRect(x - w / 2 - 2 + sway, top + i * 4, w + 4, 4);
    ctx.fillStyle = i % 2 ? '#8a7a62' : '#a8987a';
    ctx.fillRect(x - w / 2 + sway, top + i * 4, w, 4);
    ctx.fillStyle = '#c8b898';
    ctx.fillRect(x - w / 2 + sway, top + i * 4, 4, 2);
  });
  ctx.fillStyle = '#140c06';
  ctx.fillRect(x - 3 + sway, top + 30, 6, 4);
  ctx.fillStyle = '#b8a888';
  ctx.fillRect(x - 8 + sway, top + 12, 2, 2); // soi giay to ong
  ctx.fillRect(x + 6 + sway, top + 20, 2, 2);
  // a few wasps crawling on it
  ctx.fillStyle = '#e8c020';
  for (let i = 0; i < 3; i++) {
    const a = time * 2 + i * 2.1;
    ctx.fillRect(Math.round((x + Math.cos(a) * 10 + sway) / 2) * 2, Math.round((top + 14 + Math.sin(a) * 10) / 2) * 2, 2, 2);
  }
}

export function renderSwarm(ctx: CanvasRenderingContext2D, s: Swarm, time: number) {
  for (let i = 0; i < 28; i++) {
    const a = time * (5 + (i % 5)) + i * 1.7;
    const r = 8 + ((i * 13) % 22) + Math.sin(time * 7 + i) * 4;
    const x = Math.round((s.x + Math.cos(a) * r) / 2) * 2;
    const y = Math.round((s.y - 30 + Math.sin(a * 1.3) * r * 0.6) / 2) * 2;
    ctx.fillStyle = i % 3 === 0 ? '#1a1008' : '#e8c020';
    ctx.fillRect(x, y, 2, 2);
    if (i % 3 === 1) { ctx.fillStyle = '#f8f8f8'; ctx.fillRect(x + 1, y - 1, 1, 1); } // canh ong
  }
}
