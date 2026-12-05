export type MusicIntensity = 'OFF' | 'CALM' | 'COMBAT' | 'BOSS' | 'NIGHT';
/** Region soundscape for the river (null = none) */
export type Ambience = 'RIVER' | null;

import type { ZombieType } from './types';

/**
 * Audit 5 pass C — am thanh. Thiet ke goc (chirp, seed co dinh, file
 * ~/workspace/audit5fix-scripts/audit5-c-design.cx.js; preview
 * ~/workspace/pilot-previews/audit5fix-*.png):
 * crossbow: square 1200->280 Hz slide 0,09s + noise snap HP 3000 (2 bien the
 * pitch 0 / -3 semitone); levelup: arpeggio D5-F#5-A5-D6-E6 + pad D4;
 * victory: D5-A5-D6-F#6 + pad D5; uiClick 950 Hz 0,04s / uiConfirm 1180+1680 /
 * uiError 240->185; eat: sine 220->90 + 180->80 (2 uc); buy: keng 1568+2093
 * + E6; questReward: G5-B5-D6-G6; drainSting: thump 120->55 + noise nau
 * LP 1200->150; dogBite: snap HP 2500 + thump 160->55; groanA 88->62 saw
 * / groanB pitch -4; nightTheme: bpm 72, minor pentatonic, pad tram + sao thua.
 * Bien the lap (C#21): gunshot 2 bien the, zombieHit 3, step 3 — chon ngau
 * nhien luc phat. Peak muc tieu: SFX -6...-12 dBFS, nhac <= -18 dBFS.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  isMuted: boolean = false;
  bgmEnabled: boolean = true;
  /** Am luong tong 0..1 — mac dinh 0.85 (gain cu, truoc khi co slider) */
  volume: number = 0.85;
  /** C#19: am luong rieng nhac / hieu ung 0..1 (nhan them vao master). */
  musicVolume: number = 1;
  sfxVolume: number = 1;

  /** Audit 8.1: chinh am luong — ap ngay vao master gain neu bus da tao. */
  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  /** C#19: slider Nhac — ap vao musicVol neu bus da tao. */
  setMusicVolume(v: number): void {
    this.musicVolume = Math.min(1, Math.max(0, v));
    if (this.musicVol) this.musicVol.gain.value = this.musicVolume;
  }

  /** C#19: slider Hieu ung — ap vao sfxBus neu bus da tao. */
  setSfxVolume(v: number): void {
    this.sfxVolume = Math.min(1, Math.max(0, v));
    if (this.sfxBus) this.sfxBus.gain.value = this.sfxVolume;
  }

  /** C#12: tam dung -> nhac dim con ~30% (goi tu game khi PAUSED). */
  setPausedDuck(ducked: boolean): void {
    this.pausedDuck = ducked;
    this.applyMusicFade(0.5);
  }

  /** Ten intensity hien tai — de hook headless kiem chung C#7/C#22. */
  musicIntensityName(): MusicIntensity {
    return this.musicIntensity;
  }

  private musicIntervalId: number | null = null;
  private musicIntensity: MusicIntensity = 'OFF';
  private stepIndex: number = 0;
  private ambience: Ambience = null;
  /** Set each frame by the game; switches the soundscape between day birds and night crickets/frogs */
  ambienceNight: boolean = false;
  /** Set each frame by the game: 0 = dry, 1 = downpour (adds rain hiss to the soundscape) */
  rainLevel: number = 0;
  private ambienceIntervalId: number | null = null;
  /** Master bus: everything → master → compressor → limiter → speakers, with a reverb send */
  private master: GainNode | null = null;
  /** C#19: bus rieng — SFX -> sfxBus -> master; nhac -> musicVol -> musicFade -> master. */
  private sfxBus: GainNode | null = null;
  private musicVol: GainNode | null = null;
  private musicFade: GainNode | null = null;
  private pausedDuck: boolean = false;
  private noiseBuf: AudioBuffer | null = null;
  /** C#9: loop lua trai — gain dich theo khoang cach, timer pop ngau nhien. */
  private campfireT: number = 0;
  private campfireGain: number = 0;
  /** C#15: chan chong spam cho tieng bay. */
  private lastTrapSaltAt: number = -1;
  private lastTrapOilAt: number = -1;
  /** R-C#5: chan chong spam cho tieng dan lam viec (goi moi frame khi sua). */
  private lastFolkWorkAt: number = -1;

  /** The input of the mix bus (built on first use). C#19: tra ve sfxBus — cac
   *  ham SFX cu giu nguyen duong di, chi them 1 nut gain rieng truoc master. */
  private bus(): AudioNode {
    const ctx = this.ctx!;
    if (this.sfxBus) return this.sfxBus;
    const master = ctx.createGain();
    master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.22;
    // R-C#2: limiter cuoi chuoi sau compressor — DynamicsCompressor cua
    // Chromium dieu khien muc trung binh, KHONG phai brickwall peak limiter:
    // do full-chain that (2026-12-02) bossRoar -2,33 / minigun x10 -1,94 /
    // stack dem -1,93 dBFS du limiter -6 — nen gain goc cac tieng to da ha
    // xuong de stack dem (no + shotgun + sam + roar) <= -6 dBFS; con so nay
    // la muc dich do duoc, khong phai muc limiter khoa cung.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.1;
    // a little air: a decaying noise impulse as a small open-air reverb
    const verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.2;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 4200;
    master.connect(comp);
    master.connect(verb);
    verb.connect(tone);
    tone.connect(wet);
    wet.connect(comp);
    // R-C#2: soft limiter that cuoi chuoi (WaveShaper tanh) — DynamicsCompressor
    // o tren khong khoa duoc transient (do that: stack dem -1,93 dBFS du
    // limiter -6; giam gain goc nua thi sung mat punch ma stack van ~-2,7
    // vi 8 lop onset cong huong). Curve y = 0,5*tanh(2x): tuyen tinh gan nhu
    // nguyen duoi -12 dBFS, nen nhe o -9 dBFS, tiem can 0,5 = -6,02 dBFS —
    // KHONG mau nao vuot -6 dBFS duoc nua. Chi cat dinh transient to, am
    // thanh nho/nhac khong doi. Oversample 2x de bot aliasing.
    const softClip = ctx.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = 0.5 * Math.tanh(2 * x);
    }
    softClip.curve = curve;
    // R-C#2: oversample PHAI la 'none' — '2x' lam bo loc lay mau vo
    // (ringing) vuot qua dinh curve tren transient sac (do that: minigun
    // x10 -5,22 dBFS voi '2x', -6,71..-6,76 voi 'none'). Curve tanh mem
    // nen aliasing khong dang ke.
    softClip.oversample = 'none';
    comp.connect(limiter);
    limiter.connect(softClip);
    softClip.connect(ctx.destination);
    this.master = master;
    const sfxBus = ctx.createGain();
    sfxBus.gain.value = this.sfxVolume;
    sfxBus.connect(master);
    this.sfxBus = sfxBus;
    const musicVol = ctx.createGain();
    musicVol.gain.value = this.musicVolume;
    const musicFade = ctx.createGain();
    musicFade.gain.value = this.pausedDuck ? 0.3 : 1;
    musicVol.connect(musicFade);
    musicFade.connect(master);
    this.musicVol = musicVol;
    this.musicFade = musicFade;
    return sfxBus;
  }

  /** Duong vao cua nhac (musicVol -> musicFade -> master). */
  private musicBus(): AudioNode {
    this.bus();
    return this.musicVol!;
  }

  /** C#12: ramp gain nhac ve muc dich (1, hoac 0.3 khi tam dung). */
  private applyMusicFade(rampSec: number): void {
    if (!this.musicFade || !this.ctx) return;
    const t = this.ctx.currentTime;
    const target = this.pausedDuck ? 0.3 : 1;
    this.musicFade.gain.cancelScheduledValues(t);
    this.musicFade.gain.setValueAtTime(this.musicFade.gain.value, t);
    this.musicFade.gain.linearRampToValueAtTime(target, t + rampSec);
  }

  /** One shared second of white noise; voices pick a random offset into it */
  private noise(): AudioBuffer {
    const ctx = this.ctx!;
    if (!this.noiseBuf) {
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuf;
  }

  /** A burst of filtered noise with an exponential tail */
  private burst(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q = 0.7, freqEnd?: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise();
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.bus());
    src.start(t, Math.random() * 0.8, dur + 0.05);
  }

  /** A pitched body that drops: the punch of a shot or a thud */
  private thump(t: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g);
    g.connect(this.bus());
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Layered gunshot: crack, body, low punch, and a tail rolling off over the water. Each shot varies.
   *  C#21: 2 bien the that (bodyF/punchF doi nhau) chon ngau nhien + jitter cu. */
  private gunshot(o: { crack: number; body: number; bodyF: number; punch: number; punchF: number; tail: number; tailLen: number; vol: number }) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const v = o.vol * (0.9 + Math.random() * 0.2);
    const p = 0.92 + Math.random() * 0.16;
    const variant = Math.random() < 0.5 ? 1 : 0;
    const bodyF = o.bodyF * (variant ? 1.12 : 0.92);
    const punchF = o.punchF * (variant ? 0.9 : 1.1);
    this.burst(t, 0.012, o.crack * v, 'highpass', 3500 * p, 0.5);
    this.burst(t, 0.07, o.body * v, 'bandpass', bodyF * p, 1.1, bodyF * 0.4);
    this.thump(t, punchF * p, 38, 0.11, o.punch * v);
    this.burst(t + 0.01, o.tailLen, o.tail * v, 'lowpass', 1400 * p, 0.6, 180);
  }

  /** Swish of a blade or staff through the air; heavier = lower and longer */
  playSwing(heavy = false) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const d = heavy ? 0.28 : 0.16;
    this.burst(t, d, 0.22, 'bandpass', heavy ? 900 : 2400, 2.2, heavy ? 300 : 900);
  }

  /** A blade biting into a drowned: wet chop */
  playSlash(heavy = false) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.05, 0.35, 'highpass', 1800, 0.8);
    this.burst(t, heavy ? 0.22 : 0.12, 0.4, 'lowpass', heavy ? 600 : 1100, 1.4, 120);
    this.thump(t, heavy ? 120 : 180, 50, heavy ? 0.18 : 0.08, heavy ? 0.5 : 0.25);
  }

  /** Something heavy bursting out of the water. vol 1 = day du (ghe/casau),
   *  C#10 goi vol ~0.5 khi quai troi len. */
  playSplashBig(vol: number = 1) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.45, 0.4 * vol, 'lowpass', 2200, 0.8, 300);
    this.thump(t, 90, 40, 0.25, 0.3 * vol);
  }

  /** A rooster's crow: four rising-falling squawks */
  playCrow() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes: [number, number, number][] = [[620, 760, 0.12], [700, 900, 0.12], [900, 1100, 0.32], [1000, 640, 0.45]];
    let at = t;
    for (const [f0, f1, d] of notes) {
      this.thump(at, f0, f1, d, 0.08, 'sawtooth');
      this.thump(at, f0 * 2, f1 * 2, d, 0.025, 'square');
      at += d * 0.9;
    }
  }

  /** Audit 5 C#17: an owl's hoot — three low sine hoots, NOT a rooster crow.
   *  Each hoot 0.15s, ~300-400 Hz falling slightly, spaced 0.25s apart.
   *  Design verified with chirp (audit5-c17-owl.cx.js): pitch trace
   *  369→290 Hz, peak -9.04 dBFS. Used when a door is about to break. */
  playOwlHoot() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const hoots: [number, number, number][] = [[380, 320, 0], [350, 300, 0.25], [330, 290, 0.5]];
    for (const [f0, f1, at] of hoots) {
      this.thump(t + at, f0, f1, 0.15, 0.12, 'sine');
      this.thump(t + at, f0 * 2, f1 * 2, 0.15, 0.02, 'sine');
    }
  }

  /** A duck's nasal quack, three times */
  playQuack() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this.thump(t + i * 0.16, 330, 260, 0.1, 0.06, 'sawtooth');
      this.burst(t + i * 0.16, 0.08, 0.05, 'bandpass', 900, 3);
    }
  }

  /** One beat of a war drum */
  playDrum() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.thump(t, 120, 55, 0.25, 0.22);
    this.burst(t, 0.06, 0.08, 'lowpass', 600, 1);
  }

  /** Mech 17-26: Kẻ Quật — tiếng đập đất nặng: thump trầm 90 -> 35 (0,3s)
   * + noise lowpass như playDrum nhưng sâu hơn. */
  playSlam() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.thump(t, 90, 35, 0.3, 0.28);
    this.burst(t, 0.12, 0.12, 'lowpass', 400, 1);
  }

  /** A crow's harsh caw */
  playCaw() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.18, 0.08, 'bandpass', 1300, 4, 900);
    this.thump(t, 520, 380, 0.18, 0.04, 'sawtooth');
  }

  /** Mech 17-26: Kẻ Gào — tiếng gào dài, cao quét xuống, rợn hơn tiếng quạ
   * (playCaw): sawtooth 1400 -> 500 trong 0,7s + noise bandpass 2400 -> 700. */
  playScream() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.65, 0.09, 'bandpass', 2400, 3, 700);
    this.thump(t, 1400, 500, 0.7, 0.06, 'sawtooth');
    this.thump(t, 700, 260, 0.7, 0.04, 'sawtooth');
  }

  /** A buffalo's low moo */
  playMoo() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.thump(t, 110, 92, 0.9, 0.12, 'sawtooth');
    this.thump(t, 220, 180, 0.9, 0.04, 'triangle');
  }

  /** An angry buzz of wasps */
  playBuzz() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const f of [190, 203, 221]) this.thump(t, f, f * 0.96, 0.6, 0.035, 'sawtooth');
  }

  /** Footstep: dry ground or a splash when wading.
   *  C#21: 3 bien the (tan so loc khac nhau) chon ngau nhien. */
  playStep(wet: boolean, quiet: number = 1) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const variant = Math.floor(Math.random() * 3);
    if (wet) {
      this.burst(t, 0.14, 0.07 * quiet, 'bandpass', [900, 1200, 1500][variant] + Math.random() * 600, 1.5, 500);
    } else {
      this.burst(t, 0.05, 0.05 * quiet, 'lowpass', [550, 700, 850][variant] + Math.random() * 300, 0.8);
    }
  }

  /** C#20: tieng mai cheo — splash nho + thump go nhe, theo nhip cheo.
   *  R-C#4: burst/thump 0,06 -> 0,18 (lan 1: 0,12 chi len -17,80 dBFS;
   *  muc tieu >= -15 dBFS). */
  playPaddle() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.16, 0.18, 'bandpass', 1000 + Math.random() * 500, 1.2, 400);
    this.thump(t, 130, 70, 0.07, 0.18);
  }

  /** C#9: goi moi frame tu game voi khoang cach toi lua gan nhat (px). Lua
   *  cang gan cang to; qua 600px thi tat. Pop crackle ngau nhien theo gain. */
  updateCampfire(dt: number, nearestDist: number): void {
    if (this.isMuted || !this.ctx || this.ctx.state !== 'running') return;
    this.campfireGain = nearestDist < 600 ? (1 - nearestDist / 600) * 0.22 : 0;
    if (this.campfireGain <= 0) return;
    this.campfireT -= dt;
    if (this.campfireT > 0) return;
    this.campfireT = 0.06 + Math.random() * 0.14;
    const t = this.ctx.currentTime;
    const loud = Math.random() < 0.12;
    this.burst(t, loud ? 0.09 : 0.04, this.campfireGain * (loud ? 1 : 0.3 + Math.random() * 0.5), 'bandpass', 900 + Math.random() * 1800, 2.5, 500);
  }

  /** C#9: tieng "bung" khi nha ben lua — thump tram + noise lua ngan. */
  playFireWhoosh() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.thump(t, 140, 50, 0.3, 0.3);
    this.burst(t, 0.5, 0.22, 'lowpass', 1600, 0.8, 300);
  }

  unlock() {
    this.init();
  }

  private init() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    return this.isMuted;
  }

  toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    return this.bgmEnabled;
  }

  /**
   * Audit 8.2: an tab -> tat nhac + treo AudioContext (ambience tick da tu
   * bo qua khi ctx khong 'running'). Hien lai -> mo ctx, nhac do game
   * khoi dong lai qua updateMusicState (khi resume tu menu tam dung).
   */
  suspendForHidden(): void {
    this.setMusicIntensity('OFF');
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resumeFromHidden(): void {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMusicIntensity(mode: MusicIntensity) {
    if (mode === this.musicIntensity && mode !== 'OFF') return;
    // C#12: crossfade — dip xuong gan 0 trong 0,15s roi mo len muc dich trong
    // 0,4s; reset stepIndex de pattern moi bat dau dung dau bar.
    const changed = mode !== this.musicIntensity;
    this.musicIntensity = mode;
    this.stepIndex = 0;
    if (mode === 'OFF') {
      if (this.musicIntervalId !== null) {
        window.clearInterval(this.musicIntervalId);
        this.musicIntervalId = null;
      }
      return;
    }
    if (changed && this.musicFade && this.ctx && this.ctx.state === 'running') {
      const t = this.ctx.currentTime;
      const target = this.pausedDuck ? 0.3 : 1;
      this.musicFade.gain.cancelScheduledValues(t);
      this.musicFade.gain.setValueAtTime(this.musicFade.gain.value, t);
      this.musicFade.gain.linearRampToValueAtTime(0.05, t + 0.15);
      this.musicFade.gain.linearRampToValueAtTime(target, t + 0.55);
    }

    if (this.musicIntervalId === null) {
      this.musicIntervalId = window.setInterval(() => this.tickMusic(), 230);
    }
  }

  /** Start/stop the region soundscape. Also switches the music to a pentatonic, đàn bầu-like voice. */
  setAmbience(region: Ambience) {
    this.ambience = region;
    if (region && this.ambienceIntervalId === null) {
      this.ambienceIntervalId = window.setInterval(() => this.tickAmbience(), 200);
    } else if (!region && this.ambienceIntervalId !== null) {
      window.clearInterval(this.ambienceIntervalId);
      this.ambienceIntervalId = null;
    }
  }

  private tickAmbience() {
    if (this.isMuted || !this.ambience || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const r = Math.random();
    const night = this.ambienceNight;
    if (this.rainLevel > 0.05) {
      // Overlapping noise bursts make a continuous hiss; lower bursts are rain drumming on thatch
      this.playBandNoise(0.45, 0.05 * this.rainLevel, 1800 + Math.random() * 1600);
      if (r < this.rainLevel * 0.5) this.playBandNoise(0.3, 0.03 * this.rainLevel, 500 + Math.random() * 300);
    }
    // Water lapping on the bank, always
    if (r < 0.12) this.playBandNoise(0.35 + Math.random() * 0.3, 0.014, 400 + Math.random() * 300);
    if (night) {
      if (r > 0.55) this.playCricket(t); // crickets
      if (r > 0.9) this.playGlide(t, 130, 85, 0.12, 0.05, 'square'); // ếch: "ộp"
    } else {
      if (r > 0.88) this.playGlide(t, 2400 + Math.random() * 900, 3200 + Math.random() * 600, 0.09, 0.018, 'sine'); // bird chirp
    }
  }

  private playGlide(t: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType, dest: 'sfx' | 'music' = 'sfx') {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(gain);
    gain.connect(dest === 'music' ? this.musicBus() : this.bus());
    osc.start(t);
    osc.stop(t + dur);
  }

  private playCricket(t: number) {
    for (let i = 0; i < 3; i++) this.playGlide(t + i * 0.045, 4600, 4400, 0.025, 0.008, 'sine');
  }

  private playBandNoise(duration: number, volume: number, centre: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centre;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + duration * 0.4);
    gain.gain.linearRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus());
    src.start(t);
    src.stop(t + duration);
  }

  private tickMusic() {
    if (this.isMuted || !this.bgmEnabled || this.musicIntensity === 'OFF') return;
    if (!this.ctx || this.ctx.state !== 'running') return;

    const t = this.ctx.currentTime;
    const step = this.stepIndex++ % 16;

    const combatBass = [41.2, 41.2, 49.0, 41.2, 55.0, 41.2, 61.7, 55.0];
    const bossBass = [36.7, 36.7, 55.0, 36.7, 43.65, 36.7, 65.4, 49.0];
    const arpNotes = [164.81, 196.0, 220.0, 246.94, 329.63, 246.94, 220.0, 196.0];

    // River chapters: pentatonic plucks with a bent (đàn bầu-like) tail instead of the cyber arpeggio
    const pentatonic = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
    // C#22: theme dem rieng — tempo cham (buoc 230ms nhung not thua hon), minor
    // pentatonic, pad tram + sao thua; phat khi isNight && intermission.
    if (this.musicIntensity === 'NIGHT') {
      const nightScale = [220.0, 261.63, 293.66, 329.63, 392.0];
      if (step === 0) this.playSynthNote(t, 110.0, 3.6, 0.02, 'sine', 600, 'music');
      if (step === 8) this.playSynthNote(t, 55.0, 1.8, 0.03, 'triangle', 300, 'music');
      if (step % 8 === 0 && Math.random() < 0.7) {
        const f = nightScale[Math.floor(Math.random() * nightScale.length)];
        this.playGlide(t, f, f * 0.97, 1.6, 0.05, 'sine', 'music');
      }
      return;
    }
    if (this.ambience && this.musicIntensity === 'CALM') {
      // Audit 8.4: ban ngay qua thua (1 not/3,1s: 2 co hoi/vong 16 buoc x 60%)
      // -> day len ~3 not/3,7s (4 co hoi x 80%) + lop pad tram D3 (146,83 Hz)
      // moi vong 16 buoc de nen khong trong. Am luong giu nho (pluck 0.03,
      // pad 0.012) de van la nhac nen ban ngay, khong lan am thanh moi truong.
      // C#13: pluck 0.03 -> 0.06, pad 0.012 -> 0.02 (nhac ngay chim hon sung ~25 dB).
      if (step === 0) {
        this.playSynthNote(t, 146.83, 2.2, 0.02, 'sine', 600, 'music');
      }
      if (step % 4 === 0 && Math.random() < 0.8) {
        const f = pentatonic[Math.floor(Math.random() * pentatonic.length)];
        this.playGlide(t, f, f * (Math.random() < 0.5 ? 1.06 : 0.94), 1.1, 0.06, 'sine', 'music');
      }
      return;
    }
    if (this.musicIntensity === 'CALM') {
      if (step % 4 === 0) {
        this.playSynthNote(t, 82.41, 0.35, 0.05, 'triangle', 600, 'music');
      }
      return;
    }

    const pattern = this.musicIntensity === 'BOSS' ? bossBass : combatBass;
    const freq = pattern[step % pattern.length];

    this.playSynthNote(t, freq, 0.19, this.musicIntensity === 'BOSS' ? 0.075 : 0.05, 'sawtooth', 340, 'music');

    // Subtle cyber arpeggio on alternating steps
    if (step % 2 === 0) {
      this.playSynthNote(t, 58, 0.09, 0.055, 'sine', 600, 'music');
      if (this.ambience) {
        const f = pentatonic[(step >> 1) % pentatonic.length] * (this.musicIntensity === 'BOSS' ? 0.75 : 1);
        this.playGlide(t, f, f * 0.97, 0.2, 0.02, 'triangle', 'music');
      } else {
        const arpFreq = arpNotes[(step >> 1) % arpNotes.length] * (this.musicIntensity === 'BOSS' ? 1.12 : 1.0);
        this.playSynthNote(t, arpFreq, 0.14, 0.022, 'triangle', 900, 'music');
      }
    } else {
      this.playFilteredHat(t, 0.03, 0.018);
    }
  }

  private playSynthNote(
    t: number,
    freq: number,
    dur: number,
    vol: number,
    type: OscillatorType,
    cutoff: number = 600,
    dest: 'sfx' | 'music' = 'sfx'
  ) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t);

    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest === 'music' ? this.musicBus() : this.bus());
    osc.start(t);
    osc.stop(t + dur);
  }

  private playFilteredHat(t: number, dur: number, vol: number) {
    if (!this.ctx) return;
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(5000, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus());
    src.start(t);
    src.stop(t + dur);
  }

  /** C#1: tieng no lien thanh — slide nhanh 1200->280 Hz + snap noise HP.
   *  Chirp crossbow peak -2,5 dBFS o vol 0,5 nen ban Web Audio dung gain
   *  thap (~0,22); 2 bien the pitch 0 / -3 semitone chon ngau nhien. */
  playCrossbow() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const p = Math.random() < 0.5 ? 1 : Math.pow(2, -3 / 12);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1200 * p, t);
    osc.frequency.exponentialRampToValueAtTime(280 * p, t + 0.09);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.1);
    osc.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    osc.stop(t + 0.1);
    this.burst(t, 0.03, 0.18, 'highpass', 3000 * p, 0.5);
  }

  /** C#5: click UI ngan ~0,04s. */
  playUIClick() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    this.playClick(this.ctx.currentTime, 950, 0.1);
  }

  /** C#5: xac nhan cao hon (mua/chon thanh cong). */
  playUIConfirm() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playClick(t, 1180, 0.14);
    this.playClick(t + 0.05, 1680, 0.14);
  }

  /** C#5: loi tram (thieu tien / khong lam duoc). */
  playUIError() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playClick(t, 240, 0.14);
    this.playClick(t + 0.09, 185, 0.14);
  }

  /** C#3: tien/vat — giu arpeggio cu cua playPickup (660/880/1320). */
  playCoin() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [660, 880, 1320].forEach((f, i) => this.thump(t + i * 0.05, f, f * 1.02, 0.12, 0.12, 'triangle'));
  }

  /** C#3: an/uong — 2 tieng uc tram (chirp eat peak -7 dBFS). */
  playEat() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.thump(t, 220, 90, 0.11, 0.2);
    this.thump(t + 0.11, 180, 80, 0.09, 0.18);
  }

  /** C#3: mua ban — keng tien kim loai + xac nhan ngan (chirp buy -5,6 dBFS). */
  playBuy() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playClick(t, 1568, 0.14);
    this.playClick(t + 0.05, 2093, 0.14);
    this.thump(t + 0.13, 1318.5, 1318.5 * 1.02, 0.12, 0.12, 'triangle');
  }

  /** C#3: thuong nhiem vu / ca hiem — arpeggio dai hon (4 not G-B-D-G). */
  playQuestReward() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => this.thump(t + i * 0.09, f, f * 1.02, 0.16, 0.13, 'triangle'));
  }

  /** R-C#1: sting chon phuoc/nguyen dem — truoc day cam hoan toan du hieu
   *  ung hinh G3 (spawnBlessingFx) da ruc ro. Thiet ke bang chirp
   *  (sounds/blessing.cx.js; chirp do blessing peak -5,36 / curse -6,41
   *  dBFS, cao do C5-E5-G5-C6 / A3-F3-D3-A2 dung). Phuoc: arpeggio len +
   *  pad; nguyen: di xuong + thump tram. Goi 1 lan moi dem tu
   *  applyNightBlessing (ca nhanh dialog lan nhanh hien Hon). */
  playBlessingSting(cursed: boolean) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (!cursed) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.thump(t + i * 0.09, f, f * 1.02, 0.16, 0.13, 'triangle'));
      this.thump(t + 0.27, 523.25, 523.25 * 1.02, 0.6, 0.05, 'sine');
    } else {
      [220, 174.61, 146.83, 110].forEach((f, i) => this.thump(t + i * 0.14, f, f * 0.98, 0.3, 0.13, 'sine'));
      this.thump(t, 110, 55, 0.5, 0.2);
    }
  }

  /** C#4: jingle len cap rieng — arpeggio di len 5 not + pad (chirp levelup -5,4 dBFS). */
  playLevelUp() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [587.33, 739.99, 880.0, 1174.66, 1318.51].forEach((f, i) => {
      if (!this.ctx) return;
      this.playSynthNote(t + i * 0.08, f, 0.14, 0.16, 'triangle', 3200);
    });
    this.playSynthNote(t + 0.32, 293.66, 0.6, 0.05, 'sine', 1200);
  }

  /** C#4/C#8: stinger chien thang moc lon — fanfare 4 not + pad (chirp victory -3,2 dBFS). */
  playVictorySting() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [587.33, 880.0, 1174.66, 1479.98].forEach((f, i) => {
      if (!this.ctx) return;
      this.playSynthNote(t + i * 0.11, f, 0.2, 0.16, 'square', 3200);
    });
    this.playSynthNote(t + 0.33, 587.33, 0.8, 0.06, 'sine', 1200);
  }

  /** C#18: sting nuoc rut — trong tram + tieng nuoc rut (noise nau LP quet xuong). */
  playDrainSting() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.thump(t, 120, 55, 0.28, 0.3);
    this.burst(t, 0.9, 0.18, 'lowpass', 1200, 0.7, 150);
  }

  /** C#16: cho Muc can — snap ngan + thump nho (chirp dogBite -4 dBFS o vol
   *  0,45 nen dung gain thap hon o day). */
  playDogBite() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.03, 0.12, 'highpass', 2500, 0.5);
    this.thump(t, 160, 55, 0.09, 0.18);
  }

  /** C#15: muoi xeo — noise burst HP ngan, chan 0,3s. */
  playTrapSalt() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.lastTrapSaltAt < 0.3) return;
    this.lastTrapSaltAt = t;
    this.burst(t, 0.18, 0.14, 'highpass', 3200, 1.5);
  }

  /** C#15: vung dau sen set — burst LP tram, chan 0,3s.
   *  R-C#4: burst 0,16 -> 0,7 + LP mo hon 420 -> 700 Hz, quet xuong 300
   *  (lan 1: 0,3/700 chi len -19,85; lan 2: 0,55 len -15,94 mean — van
   *  duoi muc tieu >= -15 dBFS do bien thien noise; lan 3: 0,7). */
  playTrapOil() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.lastTrapOilAt < 0.3) return;
    this.lastTrapOilAt = t;
    this.burst(t, 0.25, 0.7, 'lowpass', 700, 1, 300);
  }

  /** C#15: bu nhin bi xe — noise burst bandpass rach.
   *  R-C#4: 0,2 -> 0,65 (lan 1: 0,3 chi len -20,82; lan 2: 0,55 len
   *  -15,34 mean — sat muc tieu >= -15 dBFS; lan 3: 0,65). */
  playTrapRip() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.22, 0.65, 'bandpass', 1400, 2.2, 500);
  }

  /** C#11: tieng nem truoc khi Ke Nem nem — whoosh (goi tu game khi no gio tay). */
  playThrowWhoosh() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.22, 0.14, 'bandpass', 1800, 2, 500);
  }

  playPistol() {
    // R-C#3: vol 0,8 -> 0,55 — pistol luc truoc to hon shotgun (-4,39 vs -5,94 dBFS); phai dung cuoi trong 3 sung.
    this.gunshot({ crack: 0.5, body: 0.45, bodyF: 1500, punch: 0.4, punchF: 160, tail: 0.18, tailLen: 0.35, vol: 0.55 });
  }

  playShotgun() {
    // C#2: vol 1,0 -> 0,7 (peak truoc comp -0,11 dBFS).
    this.gunshot({ crack: 0.6, body: 0.7, bodyF: 900, punch: 0.8, punchF: 110, tail: 0.35, tailLen: 0.7, vol: 0.45 });
  }

  playRifle() {
    // R-C#3: vol 0,8 -> 0,55 — rifle la sung to nhat truoc day (-4,02 dBFS, tham chi -1,96 o lan do xau nhat), phai dung sau shotgun nhung tren pistol.
    this.gunshot({ crack: 0.65, body: 0.5, bodyF: 2000, punch: 0.45, punchF: 140, tail: 0.25, tailLen: 0.5, vol: 0.55 });
  }

  playMinigun() {
    // R-C#2: vol 0,6 -> 0,5 (minigun x10 do full-chain -1,94 dBFS).
    this.gunshot({ crack: 0.4, body: 0.35, bodyF: 1800, punch: 0.25, punchF: 150, tail: 0.08, tailLen: 0.18, vol: 0.5 });
  }

  playRailgun() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1600, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.32);
    gain.gain.setValueAtTime(0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.32);
    osc.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    osc.stop(t + 0.32);
    this.playNoise(0.2, 0.35, 3600);
  }

  playCryoShatter() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const notes = [1400, 1850, 2200];
    notes.forEach((f, idx) => {
      if (!this.ctx) return;
      this.playClick(this.ctx.currentTime + idx * 0.035, f, 0.14);
    });
    this.playNoise(0.28, 0.32, 4200);
  }

  playFlame() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    this.playNoise(0.07, 0.14, 700);
  }

  playTeslaZap() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.12);
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.12);
    osc.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    osc.stop(t + 0.12);
  }

  playTurretShot() {
    this.gunshot({ crack: 0.3, body: 0.3, bodyF: 1600, punch: 0.2, punchF: 170, tail: 0.08, tailLen: 0.2, vol: 0.5 });
  }

  playGrenadeThump() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.16);
    osc.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playBulletTime() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.6);
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.6);
    osc.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    osc.stop(t + 0.6);
  }

  /**
   * Bà Ngoại's voice: one murmured syllable per Vietnamese word, its pitch bent by the word's tone
   * mark (ngang flat, huyền falling, sắc rising, hỏi dipping, ngã broken rise, nặng a short drop)
   * and its vowel coloured by a formant filter. Gibberish, but it carries the melody of the language.
   */
  playVoice(word: string) {
    if (this.isMuted || !this.ctx) return;
    const ctx = this.ctx;
    const nfd = word.toLowerCase().normalize('NFD');
    const tone = nfd.includes('\u0300') ? 'huyen' : nfd.includes('\u0301') ? 'sac' : nfd.includes('\u0309') ? 'hoi' : nfd.includes('\u0303') ? 'nga' : nfd.includes('\u0323') ? 'nang' : 'ngang';
    const v = nfd.replace(/[^aeiouy]/g, '')[0] ?? 'a';
    const formant = v === 'i' || v === 'y' ? 2100 : v === 'e' ? 1700 : v === 'u' ? 700 : v === 'o' ? 900 : 1100;
    const t = ctx.currentTime;
    const base = 205 * (0.97 + Math.random() * 0.06);
    const dur = tone === 'nang' ? 0.07 : 0.11;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const f = osc.frequency;
    f.setValueAtTime(base, t);
    if (tone === 'huyen') f.linearRampToValueAtTime(base * 0.82, t + dur);
    else if (tone === 'sac') f.linearRampToValueAtTime(base * 1.3, t + dur);
    else if (tone === 'hoi') {
      f.linearRampToValueAtTime(base * 0.84, t + dur * 0.6);
      f.linearRampToValueAtTime(base * 0.98, t + dur);
    } else if (tone === 'nga') {
      f.linearRampToValueAtTime(base * 1.02, t + dur * 0.4);
      f.setValueAtTime(base * 1.16, t + dur * 0.5);
      f.linearRampToValueAtTime(base * 1.34, t + dur);
    } else if (tone === 'nang') f.linearRampToValueAtTime(base * 0.74, t + dur);
    // an old woman's waver
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.value = 6.5;
    vibGain.gain.value = 4;
    vib.connect(vibGain);
    vibGain.connect(f);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = formant;
    bp.Q.value = 2.2;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.05, t + 0.012);
    gain.gain.setValueAtTime(0.05, t + dur * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(bp);
    bp.connect(lp);
    lp.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    vib.start(t);
    osc.stop(t + dur + 0.02);
    vib.stop(t + dur + 0.02);
  }

  /** Đàn tranh: one plucked string from the southern pentatonic scale (hò, xự, xang, xê, cống) */
  playZither(step: number) {
    if (this.isMuted || !this.ctx) return;
    const ctx = this.ctx;
    const scale = [0, 3, 5, 7, 10];
    const semis = scale[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5);
    const f = 196 * Math.pow(2, semis / 12);
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f * 1.01, t);
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    // the nhấn: a little bend up at the end of the note
    osc.frequency.linearRampToValueAtTime(f * 1.03, t + 0.5);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.06, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 1.1);
    osc.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    osc.stop(t + 1.2);
  }

  /** Fear: a breathy whisper from nowhere */
  playWhisper() {
    if (this.isMuted || !this.ctx) return;
    this.playBandNoise(1.1, 0.03, 900 + Math.random() * 700);
  }

  /** A fish yanking the bobber under: a small splash */
  playClickSplash() {
    if (this.isMuted || !this.ctx) return;
    this.playBandNoise(0.25, 0.08, 1400);
    this.playGlide(this.ctx.currentTime, 900, 300, 0.12, 0.05, 'sine');
  }

  /** "Gâu": two short barks */
  playBark() {
    if (this.isMuted || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playGlide(t, 620, 360, 0.09, 0.07, 'square');
    this.playGlide(t + 0.14, 580, 340, 0.09, 0.06, 'square');
  }

  /** Two low thumps, "thình thịch" */
  playHeartbeat() {
    if (this.isMuted || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playGlide(t, 70, 40, 0.14, 0.32, 'sine');
    this.playGlide(t + 0.2, 60, 36, 0.16, 0.24, 'sine');
  }

  /** The shrine's bronze bell: a struck fundamental with inharmonic partials, ringing out long */
  playBell() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [
      [196, 3.2, 0.22],
      [392, 2.4, 0.12],
      [523.3, 1.8, 0.08],
      [784.6, 1.2, 0.05],
    ].forEach(([f, d, v]) => this.playSynthNote(t, f, d, v, 'sine', 4000));
  }

  playAchievement() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, idx) => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + idx * 0.07;
      this.playSynthNote(t, f, 0.22, 0.16, 'triangle', 3200);
    });
  }

  playExplosion() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // C#2: cac lop 0,7/0,9/0,8 -> 0,5/0,55/0,5 (peak truoc comp +1,7...+4,7 dBFS).
    // R-C#2: thump 0,3 -> 0,25 + body 0,25 -> 0,22 — no la 1 thanh phan cua
    // stack dem, phai xuong nua de stack <= -6 dBFS (do full-chain 2026-12-02).
    this.burst(t, 0.03, 0.25, 'highpass', 2500, 0.5);
    this.thump(t, 90, 22, 0.7, 0.25);
    this.burst(t, 0.9, 0.22, 'lowpass', 1400, 0.7, 90);
    this.burst(t + 0.05, 1.6, 0.2, 'lowpass', 500, 0.5, 60);
    // debris pattering down
    for (let i = 0; i < 6; i++) this.burst(t + 0.25 + Math.random() * 0.5, 0.04, 0.08, 'bandpass', 1800 + Math.random() * 1500, 2);
  }

  playBossRoar() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // two detuned saws through a growling filter, with breath noise
    const ctx = this.ctx;
    for (const det of [0, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(120 + det, t);
      o.frequency.exponentialRampToValueAtTime(40 + det, t + 1.1);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 26;
      const lg = ctx.createGain();
      lg.gain.value = 18;
      lfo.connect(lg);
      lg.connect(o.frequency);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1600, t);
      f.frequency.exponentialRampToValueAtTime(300, t + 1.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      // R-C#2: 0,32 -> 0,22 — roar don do full-chain -2,33 dBFS, la thanh
      // phan to nhat cua stack dem (stack -1,93 dBFS).
      g.gain.linearRampToValueAtTime(0.22, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 1.15);
      o.connect(f);
      f.connect(g);
      g.connect(this.bus());
      lfo.start(t);
      o.start(t);
      lfo.stop(t + 1.2);
      o.stop(t + 1.2);
    }
    this.burst(t, 1.0, 0.2, 'bandpass', 700, 0.9, 250);
  }

  playHitmarker() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.02, 0.12, 'highpass', 4000, 1);
    this.thump(t, 1400, 900, 0.03, 0.05, 'triangle');
  }

  playZombieHit() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // C#21: 3 bien the (loc 700/900/1100 Hz + do to lech nhau) chon ngau nhien.
    const variants: [number, number][] = [[700, 0.3], [900, 0.26], [1100, 0.32]];
    const [freq, vol] = variants[Math.floor(Math.random() * variants.length)];
    // a wet slap into waterlogged flesh, never twice the same
    const p = 0.85 + Math.random() * 0.3;
    this.burst(t, 0.09, vol, 'lowpass', freq * p, 1.2, 200);
    this.thump(t, 140 * p, 55, 0.08, 0.3);
  }

  /** C#11: ren quai — 2 bien the chung (pitch 0 / -4 semitone) + mau rieng:
   *  GRABBER (Ma Da): uc nuoc tram; WISP (Lan Tinh): chuong nho cao;
   *  DIVER (Ke Lan): ren ngan + splash. Giu throttle o diem goi. */
  playZombieGroan(type?: ZombieType) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (type === 'WISP') {
      this.playSynthNote(t, 1567.98, 0.3, 0.1, 'sine', 4000);
      this.playSynthNote(t + 0.12, 2093.0, 0.35, 0.08, 'sine', 4000);
      return;
    }
    if (type === 'GRABBER') {
      this.thump(t, 70, 38, 0.4, 0.22);
      this.burst(t, 0.3, 0.16, 'lowpass', 500, 1, 200);
      return;
    }
    const p = Math.random() < 0.5 ? 1 : Math.pow(2, -4 / 12);
    const osc = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(88 * p, t);
    osc.frequency.linearRampToValueAtTime(62 * p, t + 0.42);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(24, t);
    modGain.gain.setValueAtTime(28, t);
    mod.connect(osc.frequency);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.44);
    osc.connect(gain);
    gain.connect(this.bus());
    mod.start(t);
    osc.start(t);
    mod.stop(t + 0.44);
    osc.stop(t + 0.44);
    if (type === 'DIVER') this.burst(t, 0.25, 0.1, 'lowpass', 900, 1, 300);
  }

  playReload() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // mag out, mag in, slide
    this.burst(t, 0.03, 0.25, 'bandpass', 1800, 3);
    this.burst(t + 0.16, 0.04, 0.3, 'bandpass', 1200, 3);
    this.thump(t + 0.16, 300, 180, 0.04, 0.1, 'square');
    this.burst(t + 0.3, 0.06, 0.25, 'highpass', 2500, 2);
  }

  playActiveReloadSuccess() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playClick(t, 1180, 0.22);
    this.playClick(t + 0.045, 1680, 0.24);
  }

  playActiveReloadJam() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playClick(t, 240, 0.2);
    this.playClick(t + 0.05, 190, 0.18);
  }

  playPhaseParry() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.22);
    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.24);
    osc.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    osc.stop(t + 0.24);
    this.playClick(t, 1850, 0.22);
  }

  playGloryExecute() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.28);
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.3);
    osc.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    osc.stop(t + 0.3);
    this.playNoise(0.16, 0.25, 1400);
  }

  /** A crack then a long low rumble, arriving a moment after the flash */
  playThunder() {
    if (this.isMuted || !this.ctx) return;
    const ctx = this.ctx;
    const dur = 3.4;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    let peak = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.3; // brown-ish noise for the rumble
      data[i] = last;
      if (Math.abs(last) > peak) peak = Math.abs(last);
    }
    // C#2: bo dem sam chua chuan hoa co the vuot full-scale truoc moi gain —
    // dua dinh ve 0,9 roi moi qua gain 0,35.
    if (peak > 0.9) for (let i = 0; i < len; i++) data[i] *= 0.9 / peak;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const t = ctx.currentTime + 0.15 + Math.random() * 0.8;
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    // C#2 + C#13: 0,55 -> 0,35 (sam to -2,3 dBFS, dai 3,4s).
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus());
    src.start(t);
    src.stop(t + dur);
  }

  playTrainHorn() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const freq of [138, 174]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.72);
      osc.connect(gain);
      gain.connect(this.bus());
      osc.start(t);
      osc.stop(t + 0.72);
    }
  }

  playCarAlarm() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playClick(t, 1420, 0.16);
    this.playClick(t + 0.14, 1780, 0.16);
  }

  playThermalShock() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    this.playNoise(0.32, 0.28, 2200);
  }

  playMinePlace() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playClick(t, 440, 0.18);
    this.playClick(t + 0.08, 880, 0.16);
  }

  /** C#3: playPickup giu lai lam tieng tien/vat mac dinh (goi playCoin). An/uong
   *  dung playEat, mua ban playBuy, thuong nhiem vu playQuestReward. */
  playPickup() {
    this.playCoin();
  }

  // Audit 8.3: am rieng cho cac su kien quan trong (truoc day dung chung
  // playPickup/playExplosion hoac im lang). Hurt/die co chan 0,25s/0,12s
  // de khong thanh buc tuong tieng on khi bi ca dam vay hoac quet sach.
  private lastHurtAt = -1;
  private lastDieAt = -1;

  /** Nguoi choi bi thuong: tieng dap tram + hut hoi ngan. */
  playPlayerHurt() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.lastHurtAt < 0.25) return;
    this.lastHurtAt = t;
    this.thump(t, 170, 60, 0.14, 0.32);
    this.burst(t, 0.08, 0.18, 'lowpass', 600, 1);
  }

  /** Quai chet: tieng uc nghen chim xuong nuoc, ngan va nho hon tieng ren.
   *  C#13: thump 0,16 -> 0,25, burst 0,12 -> 0,18 (chet chim -17,6 dBFS).
   *  C#11: 2 bien the chet chon ngau nhien. */
  playZombieDie(type?: ZombieType) {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.lastDieAt < 0.12) return;
    this.lastDieAt = t;
    const variant = Math.random() < 0.5 ? 1 : 0;
    this.thump(t, variant ? 150 : 120, 45, 0.3, 0.25, 'sawtooth');
    this.burst(t, 0.14, 0.18, 'lowpass', variant ? 700 : 500, 1);
    if (type === 'WISP') this.playSynthNote(t, 2093.0, 0.25, 0.08, 'sine', 4000);
  }

  /** Thua (chet): 4 not tram xuong, khong phai tieng no. */
  playLoseSting() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [233.08, 196, 155.56, 116.54].forEach((f, i) => this.thump(t + i * 0.3, f, f * 0.98, 0.5, 0.16, 'sine'));
  }

  /** Dung cong trinh: 2 tieng go dong coc vao go. */
  playBuildPlace() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const off of [0, 0.11]) {
      this.burst(t + off, 0.05, 0.3, 'bandpass', 900, 2);
      this.thump(t + off, 240, 120, 0.08, 0.28);
    }
  }

  /** R-C#6: tieng gat lua / bat sinh vat — sot soat ngan (burst bandpass
   *  + thump nhe), phan biet voi tieng tien playCoin. Dung cho crops.ts
   *  (cac nhanh lay ve) va critters.ts (bat ca/cua/de...). */
  playHarvest() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.12, 0.5, 'bandpass', 1800 + Math.random() * 600, 1.5, 600); // A6-C#2: 0.3 -> 0.5 de peak >= -15 dBFS (0.4-0.45 chi dat mean ~-14,4, bien mong)
    this.thump(t, 300, 140, 0.06, 0.08);
  }

  /** Polish P1: tieng nau an rieng — xeo tren bep (lop noise LP quet
   *  5000->1500 Hz 0,9s + 5 tach lanh + ting E6 nhe bao mon xong).
   *  Thiet ke bang chirp (sounds/polish_p1.cx.js; chirp do peak
   *  -12,74 dBFS). Truoc day cook() dung chung playAchievement; tu gio
   *  chi thanh tich that moi dung playAchievement. Do full-chain that:
   *  peak mean -10,30 dBFS (ngang playEat -10,31; playCoin -12,79;
   *  playAchievement -9,91) — can bang voi SFX xung quanh. */
  playCookSizzle() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.9, 0.28, 'lowpass', 5000, 0.7, 1500);
    for (const [off, f] of [[0.08, 2600], [0.22, 2900], [0.41, 2400], [0.58, 3100], [0.74, 2700]] as const) {
      this.burst(t + off, 0.03, 0.12, 'bandpass', f, 2);
    }
    this.thump(t + 0.85, 1318.5, 1318.5 * 1.02, 0.25, 0.08, 'triangle');
  }

  /** Polish P1: tieng nhat trung rieng — 1 tieng "cop" tram nhe
   *  (sine 340->150 Hz) + 2 tieng chim chich (glide 2,8->3,6 va
   *  3,2->3,9 kHz), phan biet voi tieng tien playCoin (arpeggio
   *  660/880/1320) va tieng gat playHarvest. Thiet ke bang chirp
   *  (sounds/polish_p1.cx.js; chirp do peak -13,89 dBFS). Do full-chain
   *  that: peak mean -11,57 dBFS (playCoin -12,79; playHarvest -12,06;
   *  playAchievement -9,91) — can bang voi SFX xung quanh. */
  playEggPickup() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.thump(t, 340, 150, 0.08, 0.22);
    this.playClick(t, 1250, 0.1);
    this.playGlide(t + 0.09, 2800, 3600, 0.07, 0.05, 'sine');
    this.playGlide(t + 0.18, 3200, 3900, 0.07, 0.045, 'sine');
  }

  /** R-C#5: tieng tho sua nha — 1 tieng go nho (ban nho cua playBuildPlace),
   *  chan 0,8s trong ham de nhieu tho cung sua khong thanh buc tuong
   *  tieng on. Chi goi khi tho dang sua that (xem updateFolkBuilder). */
  playFolkRepair() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.lastFolkWorkAt < 0.8) return;
    this.lastFolkWorkAt = t;
    this.burst(t, 0.05, 0.24, 'bandpass', 900, 2); // A6-C#2: 0.12 -> 0.24 de peak >= -15 dBFS (0.2 chi dat mean -14,92, bien mong)
    this.thump(t, 240, 120, 0.08, 0.22); // A6-C#2: 0.12 -> 0.22 de peak >= -15 dBFS
  }

  /** R-C#6: no doc rieng — burst LP thap hon + whoosh xuong + thump tram
   *  hon playExplosion thuong, de phan biet bang tai (sheet no doc G3
   *  truoc day dung chung tieng no thuong). */
  playExplosionToxic() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(t, 0.03, 0.2, 'highpass', 2000, 0.5);
    this.thump(t, 70, 28, 0.7, 0.28);
    this.burst(t, 0.9, 0.22, 'lowpass', 700, 0.7, 90);
    this.burst(t + 0.05, 1.2, 0.18, 'lowpass', 400, 0.5, 60);
    this.burst(t, 0.5, 0.16, 'bandpass', 1200, 1.5, 300);
    for (let i = 0; i < 4; i++) this.burst(t + 0.3 + Math.random() * 0.5, 0.04, 0.06, 'bandpass', 1200 + Math.random() * 1000, 2);
  }

  private playClick(t: number, freq: number, vol: number = 0.14) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.04);
    osc.connect(gain);
    gain.connect(this.bus());
    osc.start(t);
    osc.stop(t + 0.04);
  }

  private playNoise(duration: number, volume: number, filterFreq: number = 1000) {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, this.ctx.currentTime);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus());
    noise.start(this.ctx.currentTime);
    noise.stop(this.ctx.currentTime + duration);
  }
}
