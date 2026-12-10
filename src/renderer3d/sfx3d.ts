// Lightweight procedural Web Audio SFX for the 3D Hanoi Survival game (zero asset latency).

import { AMBIENCE3D, chordAt, groanLevel, nextGroanDelayMs, rainLevel, windLevel } from './ambience3d';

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

// UI đợt 4 — Cài đặt âm thanh: 1 master gain duy nhất cho mọi hiệu
// ứng (mọi play* nối qua sfxDest thay vì thẳng c.destination).
// Âm lượng/mute đổi là áp dụng ngay, kể cả khi chưa phát tiếng nào
// (giá trị giữ trong biến, master gain tạo lười ở tiếng đầu tiên).
let sfxMaster: GainNode | null = null;
let sfxVolume = 0.8;
let sfxMuted = false;
function sfxDest(c: AudioContext): AudioNode {
  if (!sfxMaster) {
    sfxMaster = c.createGain();
    sfxMaster.gain.value = sfxMuted ? 0 : sfxVolume;
    sfxMaster.connect(c.destination);
  }
  return sfxMaster;
}
/** Âm lượng hiệu ứng 0..1 (UI cài đặt truyền volume % / 100). */
export function setSfxVolume(v: number): void {
  sfxVolume = Math.max(0, Math.min(1, v));
  if (sfxMaster) sfxMaster.gain.value = sfxMuted ? 0 : sfxVolume;
}
export function setSfxMuted(m: boolean): void {
  sfxMuted = m;
  if (sfxMaster) sfxMaster.gain.value = m ? 0 : sfxVolume;
}
export function getSfxVolume(): number { return sfxVolume; }
export function isSfxMuted(): boolean { return sfxMuted; }

// UI đợt 9 — nhạc nền + ambient procedural (ambience): 2 gain riêng
// (music / ambient) nối vào sfxMaster nên vẫn tôn trọng mute +
// volume chung; tắt nhạc/ambient chỉ đưa gain riêng về 0.
// Nhạc: pad hợp âm chậm (Am–F–Dm–E, mỗi hợp 8s, oscillator triangle
// qua lowpass, attack/release chậm để nối hợp âm không giật).
// Ambient: noise mưa/gió loop + tiếng zombie rên xa theo khoảng cách
// (main3d truyền khoảng cách gần nhất đã có sẵn, không tính lại).
// Chỉ tổng hợp bằng Web Audio, KHÔNG tải file nhạc ngoài.
export interface AmbienceEnv {
  /** Đang chơi (false = menu: chỉ nhạc, không ambient). */
  inGame: boolean;
  raining: boolean;
  storm: boolean;
  /** Khoảng cách zombie sống gần nhất (m), Infinity = không có. */
  nearestZombieM: number;
}
export interface AmbienceState {
  musicOn: boolean;
  ambientOn: boolean;
  /** Engine đã start (node đã tạo + đang chạy lịch) — không phụ thuộc
   *  ctx.state (headless có thể suspended mà node vẫn chạy). */
  musicRunning: boolean;
  ambientRunning: boolean;
  /** Gain hiệu dụng > 0 (bật + không mute chung + volume chung > 0). */
  musicAudible: boolean;
  ambientAudible: boolean;
  /** UI đợt 12 — mixer: gain hiệu dụng của node nhạc/ambient sau khi
   *  nhân volume riêng (nhạc = 0,06 × musicVolume, ambient =
   *  ambientVolume); 0 = tắt hoặc volume 0. */
  musicGain: number;
  ambientGain: number;
  /** Mức ambient hiện tại (0 = tắt/không có). */
  rain: number;
  wind: number;
  groan: number;
  /** Trạng thái AudioContext thật ('running' | 'suspended' | 'none'). */
  ctxState: string;
}
let musicGainNode: GainNode | null = null;
let ambientGainNode: GainNode | null = null;
let musicFilter: BiquadFilterNode | null = null;
let musicOn = true;
let ambientOn = true;
/** UI đợt 12 — mixer: âm lượng riêng nhạc/ambient 0..1 (mặc định 1 =
 *  đúng mức cũ; Cài đặt lưu 0..100, chia 100 khi áp). */
let musicVolume = 1;
let ambientVolume = 1;
let ambienceStarted = false;
let nextChordAt = 0;
let chordStep = 0;
let nextGroanAt = 0;
let curRain = 0;
let curWind = 0;
let curGroan = 0;
let sharedNoise: AudioBuffer | null = null;

/** Gain nhạc hiệu dụng: tắt -> 0, bật -> 0,06 × musicVolume
 *  (nhạc 50% thì gain thật 0,03). */
function musicTargetGain(): number { return musicOn ? AMBIENCE3D.musicGain * musicVolume : 0; }
/** Gain ambient hiệu dụng: tắt -> 0, bật -> ambientVolume; mưa/gió/
 *  rên đi qua node này nên nhân chung theo ambientVolume. */
function ambientTargetGain(): number { return ambientOn ? ambientVolume : 0; }

function musicDest(c: AudioContext): GainNode {
  if (!musicGainNode) {
    musicGainNode = c.createGain();
    musicGainNode.gain.value = musicTargetGain();
    musicFilter = c.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 650;
    musicFilter.connect(musicGainNode);
    musicGainNode.connect(sfxDest(c));
  }
  return musicGainNode;
}
function ambientDest(c: AudioContext): GainNode {
  if (!ambientGainNode) {
    ambientGainNode = c.createGain();
    ambientGainNode.gain.value = ambientTargetGain();
    ambientGainNode.connect(sfxDest(c));
  }
  return ambientGainNode;
}
/** Bật/tắt nhạc nền (mặc định bật; tắt chỉ đưa gain riêng về 0,
 *  lịch hợp âm dừng để không tốn osc). */
export function setMusicEnabled(on: boolean): void {
  musicOn = on;
  if (musicGainNode && ctx) musicGainNode.gain.setTargetAtTime(musicTargetGain(), ctx.currentTime, 0.3);
  if (!on) nextChordAt = 0;
}
export function isMusicEnabled(): boolean { return musicOn; }
/** Âm lượng nhạc nền 0..1 (UI cài đặt truyền volume % / 100) —
 *  đổi là áp ngay vào gain node, kể cả khi chưa phát tiếng nào. */
export function setMusicVolume(v: number): void {
  musicVolume = Math.max(0, Math.min(1, v));
  if (musicGainNode && ctx) musicGainNode.gain.setTargetAtTime(musicTargetGain(), ctx.currentTime, 0.3);
}
export function getMusicVolume(): number { return musicVolume; }
/** Bật/tắt ambient mưa/gió/rên (mặc định bật). */
export function setAmbientEnabled(on: boolean): void {
  ambientOn = on;
  if (ambientGainNode && ctx) ambientGainNode.gain.setTargetAtTime(ambientTargetGain(), ctx.currentTime, 0.3);
  if (!on) { curRain = 0; curWind = 0; curGroan = 0; }
}
export function isAmbientEnabled(): boolean { return ambientOn; }
/** Âm lượng ambient 0..1 (UI cài đặt truyền volume % / 100) —
 *  mưa/gió/rên đi qua gain node ambient nên nhân chung theo mức này. */
export function setAmbientVolume(v: number): void {
  ambientVolume = Math.max(0, Math.min(1, v));
  if (ambientGainNode && ctx) ambientGainNode.gain.setTargetAtTime(ambientTargetGain(), ctx.currentTime, 0.3);
}
export function getAmbientVolume(): number { return ambientVolume; }

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!sharedNoise) {
    sharedNoise = c.createBuffer(1, Math.floor(c.sampleRate * 2), c.sampleRate);
    const d = sharedNoise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return sharedNoise;
}
/** Tạo 1 loop noise qua filter: mưa = lowpass 1200Hz, gió = lowpass 300Hz. */
function startNoiseLoop(c: AudioContext, cutoff: number): { src: AudioBufferSourceNode; g: GainNode } {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const g = c.createGain();
  g.gain.value = 0;
  src.connect(filter).connect(g).connect(ambientDest(c));
  src.start();
  return { src, g };
}
let rainLoop: { src: AudioBufferSourceNode; g: GainNode } | null = null;
let windLoop: { src: AudioBufferSourceNode; g: GainNode } | null = null;
function startAmbience(c: AudioContext): void {
  musicDest(c);
  ambientDest(c);
  rainLoop = startNoiseLoop(c, 1200);
  windLoop = startNoiseLoop(c, 300);
  ambienceStarted = true;
  nextChordAt = 0;
  nextGroanAt = 0;
}
/** 1 hợp âm pad: 3 osc triangle, attack 2s, giữ tới hết 8s rồi
 *  release 3s (chồng lên hợp sau nên không có khoảng lặng). */
function scheduleChord(c: AudioContext, when: number, freqs: readonly number[]): void {
  const filter = musicFilter;
  if (!filter) return;
  freqs.forEach((freq, i) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, when);
    if (i === 1) osc.detune.setValueAtTime(4, when); // lệch nhẹ cho ấm
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(1 / freqs.length, when + 2);
    g.gain.setValueAtTime(1 / freqs.length, when + AMBIENCE3D.chordSec);
    g.gain.linearRampToValueAtTime(0.001, when + AMBIENCE3D.chordSec + 3);
    osc.connect(g).connect(filter);
    osc.start(when);
    osc.stop(when + AMBIENCE3D.chordSec + 3.1);
  });
}
/** 1 tiếng rên zombie xa: sawtooth 75→55Hz, 0,9s, qua lowpass 380Hz. */
function playGroan(c: AudioContext, level: number): void {
  const now = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(380, now);
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(75, now);
  osc.frequency.exponentialRampToValueAtTime(55, now + 0.8);
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(level, now + 0.25);
  g.gain.linearRampToValueAtTime(0.001, now + 0.9);
  osc.connect(filter).connect(g).connect(ambientDest(c));
  osc.start(now);
  osc.stop(now + 0.95);
}
/** Tick nhạc/ambient — main3d gọi 2 lần/giây từ animate (kể cả ở
 *  menu để nhạc nền vẫn chạy; ambient chỉ khi đang chơi). */
export function tickAmbience(env: AmbienceEnv): void {
  const c = getCtx();
  if (!c) return;
  if (!ambienceStarted) startAmbience(c);
  const now = c.currentTime;
  if (musicGainNode) musicGainNode.gain.setTargetAtTime(musicTargetGain(), now, 0.3);
  if (ambientGainNode) ambientGainNode.gain.setTargetAtTime(ambientTargetGain(), now, 0.3);
  // Nhạc: lên lịch trước 2s để không hụt hợp âm khi frame chậm.
  if (musicOn) {
    while (nextChordAt < now + 2) {
      const at = Math.max(nextChordAt, now + 0.05);
      scheduleChord(c, at, chordAt(chordStep));
      nextChordAt = at + AMBIENCE3D.chordSec;
      chordStep++;
    }
  }
  // Ambient: mưa/gió theo thời tiết, rên theo zombie gần nhất.
  const rainTarget = env.inGame && ambientOn ? rainLevel(env.raining, env.storm) : 0;
  const windTarget = env.inGame && ambientOn ? windLevel(env.raining, env.storm) : 0;
  curRain = rainTarget;
  curWind = windTarget;
  if (rainLoop) rainLoop.g.gain.setTargetAtTime(rainTarget, now, 0.5);
  if (windLoop) windLoop.g.gain.setTargetAtTime(windTarget, now, 0.5);
  curGroan = 0;
  if (env.inGame && ambientOn && env.nearestZombieM < AMBIENCE3D.groanRadiusM) {
    curGroan = groanLevel(env.nearestZombieM);
    if (performance.now() >= nextGroanAt) {
      playGroan(c, curGroan);
      nextGroanAt = performance.now() + nextGroanDelayMs();
    }
  }
}
/** Trạng thái engine để autotest kiểm bằng state (headless không
 *  nghe được bằng tai): node đã chạy chưa, gain hiệu dụng ra sao. */
export function ambienceState(): AmbienceState {
  const audible = !sfxMuted && sfxVolume > 0;
  return {
    musicOn,
    ambientOn,
    musicRunning: ambienceStarted && musicOn,
    ambientRunning: ambienceStarted && ambientOn,
    musicAudible: ambienceStarted && musicOn && musicVolume > 0 && audible,
    ambientAudible: ambienceStarted && ambientOn && ambientVolume > 0 && audible,
    musicGain: musicTargetGain(),
    ambientGain: ambientTargetGain(),
    rain: curRain,
    wind: curWind,
    groan: curGroan,
    ctxState: ctx ? ctx.state : 'none',
  };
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
  osc.connect(g).connect(sfxDest(c));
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
  osc.connect(g).connect(sfxDest(c));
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
  src.connect(filter).connect(g).connect(sfxDest(c));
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
    osc.connect(g).connect(sfxDest(c));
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
    osc.connect(g).connect(sfxDest(c));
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
  osc.connect(g).connect(sfxDest(c));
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
    osc.connect(g).connect(sfxDest(c));
    osc.start(t);
    osc.stop(t + 0.14);
  }
}

/** Đợt 17 — jamsignal: súng kẹt kêu 2 tiếng "cạch-cạch" kim loại
 *  khô (súng không nổ mà chỉ kẹt chốt) — square wave cao, ngắn,
 *  khác tiếng sủa (700→300Hz) và tiếng cục tác. Kêu ngay lúc kẹt
 *  xảy ra, cùng lúc với toast critical. */
export function playJamClick(): void {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  [0, 0.09].forEach((off) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1800, now + off);
    osc.frequency.exponentialRampToValueAtTime(1100, now + off + 0.04);
    g.gain.setValueAtTime(0.1, now + off);
    g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.05);
    osc.connect(g).connect(sfxDest(c));
    osc.start(now + off);
    osc.stop(now + off + 0.06);
  });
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
  osc.connect(g).connect(sfxDest(c));
  osc.start(now);
  osc.stop(now + 0.18);
}
