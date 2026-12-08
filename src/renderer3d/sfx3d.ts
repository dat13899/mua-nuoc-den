// Lightweight procedural Web Audio SFX for the 3D Hanoi Survival game (zero asset latency).

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function playMeleeSwing(): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(240, now);
  osc.frequency.exponentialRampToValueAtTime(85, now + 0.11);
  g.gain.setValueAtTime(0.14, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  osc.connect(g).connect(c.destination);
  osc.start(now);
  osc.stop(now + 0.13);
}

export function playHitThud(): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
  g.gain.setValueAtTime(0.26, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
  osc.connect(g).connect(c.destination);
  osc.start(now);
  osc.stop(now + 0.11);
}

export function playGunshot(heavy = false): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const dur = heavy ? 0.24 : 0.14;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * (heavy ? 0.065 : 0.032)));
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(heavy ? 950 : 1800, now);
  const g = c.createGain();
  g.gain.setValueAtTime(heavy ? 0.34 : 0.22, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.connect(filter).connect(g).connect(c.destination);
  src.start(now);
}

export function playLootChime(): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  [523.25, 659.25].forEach((freq, i) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + i * 0.06);
    g.gain.setValueAtTime(0.12, now + i * 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.14);
    osc.connect(g).connect(c.destination);
    osc.start(now + i * 0.06);
    osc.stop(now + i * 0.06 + 0.15);
  });
}

/** loop10-dog: two quick yaps — a tamed dog's bark when a zombie
 *  comes within 18 m (warning the player, but the bark also pulls
 *  zombies within 30 m to the dog). Square wave, 700 → 300 Hz. */
export function playBark(): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  [0, 0.14].forEach((off) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(700, now + off);
    osc.frequency.exponentialRampToValueAtTime(300, now + off + 0.09);
    g.gain.setValueAtTime(0.12, now + off);
    g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.1);
    osc.connect(g).connect(c.destination);
    osc.start(now + off);
    osc.stop(now + off + 0.11);
  });
}

/** Mèo thuần kêu meo meo khi zombie trong 15 m — cảnh báo lặng
 *  (không kéo zombie tới như chó sủa). Sine wave, 600 → 950 Hz,
 *  một tiếng meo dài ~0,35 giây. */
export function playMeow(): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(600, now);
  osc.frequency.exponentialRampToValueAtTime(950, now + 0.3);
  g.gain.setValueAtTime(0.1, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
  osc.connect(g).connect(c.destination);
  osc.start(now);
  osc.stop(now + 0.36);
}

export function playCluck(): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  // Cục tác: 2 nốt ngắn 500→350Hz (giọng gà, khác meo meo sine lên
  // cao của mèo) — 1 lần cục tác = 2 tiếng "cục-tác".
  for (let i = 0; i < 2; i++) {
    const t = now + i * 0.16;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(500, t);
    osc.frequency.exponentialRampToValueAtTime(350, t + 0.12);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  }
}

export function playHurt(): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(120, now);
  osc.frequency.exponentialRampToValueAtTime(55, now + 0.16);
  g.gain.setValueAtTime(0.18, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
  osc.connect(g).connect(c.destination);
  osc.start(now);
  osc.stop(now + 0.18);
}
