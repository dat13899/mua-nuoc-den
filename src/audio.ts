export type MusicIntensity = 'OFF' | 'CALM' | 'COMBAT' | 'BOSS';
/** Region soundscape for the river chapters (null = none, arena maps) */
export type Ambience = 'RIVER' | 'MANGROVE' | 'BLACK' | null;

export class SoundManager {
  private ctx: AudioContext | null = null;
  isMuted: boolean = false;
  bgmEnabled: boolean = true;

  private musicIntervalId: number | null = null;
  private musicIntensity: MusicIntensity = 'OFF';
  private stepIndex: number = 0;
  private ambience: Ambience = null;
  /** Set each frame by the game; switches the soundscape between day birds and night crickets/frogs */
  ambienceNight: boolean = false;
  /** Set each frame by the game: 0 = dry, 1 = downpour (adds rain hiss to the soundscape) */
  rainLevel: number = 0;
  private ambienceIntervalId: number | null = null;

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

  setMusicIntensity(mode: MusicIntensity) {
    this.musicIntensity = mode;
    if (mode === 'OFF') {
      if (this.musicIntervalId !== null) {
        window.clearInterval(this.musicIntervalId);
        this.musicIntervalId = null;
      }
      return;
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
    if (this.ambience === 'BLACK') {
      if (r < 0.05) this.playSynthNote(t, 55 + Math.random() * 6, 3.2, 0.03, 'sine', 200); // low drone swell
      if (r > 0.97) this.playBandNoise(0.9, 0.018, 700 + Math.random() * 500); // whisper
      if (night && r > 0.9 && r < 0.93) this.playGlide(t, 140, 90, 0.6, 0.02, 'triangle'); // something groaning in the lake
      return;
    }
    // Water lapping on the bank, always
    if (r < 0.12) this.playBandNoise(0.35 + Math.random() * 0.3, 0.014, 400 + Math.random() * 300);
    if (night) {
      if (r > 0.55) this.playCricket(t); // crickets
      if (r > 0.9) this.playGlide(t, 130, 85, 0.12, 0.05, 'square'); // ếch: "ộp"
      if (this.ambience === 'MANGROVE' && r > 0.8 && r < 0.86) this.playGlide(t, 1400, 700, 0.08, 0.025, 'sine'); // drip
    } else {
      if (r > 0.88) this.playGlide(t, 2400 + Math.random() * 900, 3200 + Math.random() * 600, 0.09, 0.018, 'sine'); // bird chirp
      if (this.ambience === 'MANGROVE' && r > 0.8 && r < 0.84) this.playGlide(t, 1500, 800, 0.08, 0.02, 'sine');
    }
  }

  private playGlide(t: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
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
    gain.connect(ctx.destination);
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
    if (this.ambience && this.musicIntensity === 'CALM') {
      if (step % 8 === 0 && Math.random() < 0.6) {
        const f = pentatonic[Math.floor(Math.random() * pentatonic.length)];
        this.playGlide(t, f, f * (Math.random() < 0.5 ? 1.06 : 0.94), 1.1, 0.03, 'sine');
      }
      return;
    }
    if (this.musicIntensity === 'CALM') {
      if (step % 4 === 0) {
        this.playSynthNote(t, 82.41, 0.35, 0.035, 'triangle');
      }
      return;
    }

    const pattern = this.musicIntensity === 'BOSS' ? bossBass : combatBass;
    const freq = pattern[step % pattern.length];

    this.playSynthNote(t, freq, 0.19, this.musicIntensity === 'BOSS' ? 0.075 : 0.05, 'sawtooth', 340);

    // Subtle cyber arpeggio on alternating steps
    if (step % 2 === 0) {
      this.playSynthNote(t, 58, 0.09, 0.055, 'sine');
      if (this.ambience) {
        const f = pentatonic[(step >> 1) % pentatonic.length] * (this.musicIntensity === 'BOSS' ? 0.75 : 1);
        this.playGlide(t, f, f * 0.97, 0.2, 0.02, 'triangle');
      } else {
        const arpFreq = arpNotes[(step >> 1) % arpNotes.length] * (this.musicIntensity === 'BOSS' ? 1.12 : 1.0);
        this.playSynthNote(t, arpFreq, 0.14, 0.022, 'triangle', 900);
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
    cutoff: number = 600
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
    gain.connect(this.ctx.destination);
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
    gain.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + dur);
  }

  playPistol() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(400, t);
    osc.frequency.exponentialRampToValueAtTime(65, t + 0.08);
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
    this.playNoise(0.055, 0.22, 2200);
  }

  playShotgun() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.24);
    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.24);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
    this.playNoise(0.22, 0.45, 950);
  }

  playRifle() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(300, t);
    osc.frequency.exponentialRampToValueAtTime(85, t + 0.065);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.065);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
    this.playNoise(0.05, 0.24, 3000);
  }

  playMinigun() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playClick(t, 260, 0.16);
    this.playNoise(0.035, 0.18, 2800);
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
    gain.connect(this.ctx.destination);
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
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  playTurretShot() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    this.playClick(this.ctx.currentTime, 480, 0.08);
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
    gain.connect(this.ctx.destination);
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
    gain.connect(this.ctx.destination);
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
    gain.connect(ctx.destination);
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
    gain.connect(ctx.destination);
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
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(24, t + 0.58);
    gain.gain.setValueAtTime(0.75, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.58);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.58);
    this.playNoise(0.52, 0.65, 650);
  }

  playBossRoar() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.85);
    gain.gain.setValueAtTime(0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.85);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.85);
  }

  playHitmarker() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    this.playClick(this.ctx.currentTime, 1250, 0.08);
  }

  playZombieHit() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.06);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.06);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  playZombieGroan() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(88, t);
    osc.frequency.linearRampToValueAtTime(62, t + 0.42);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(24, t);
    modGain.gain.setValueAtTime(28, t);
    mod.connect(osc.frequency);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.44);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    mod.start(t);
    osc.start(t);
    mod.stop(t + 0.44);
    osc.stop(t + 0.44);
  }

  playReload() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playClick(t, 600, 0.14);
    this.playClick(t + 0.18, 920, 0.14);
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
    gain.connect(this.ctx.destination);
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
    gain.connect(this.ctx.destination);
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
    for (let i = 0; i < len; i++) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.3; // brown-ish noise for the rumble
      data[i] = last;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const t = ctx.currentTime + 0.15 + Math.random() * 0.8;
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.55, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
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
      gain.connect(this.ctx.destination);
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

  playPickup() {
    if (this.isMuted) return;
    this.init();
    if (!this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    });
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
    gain.connect(this.ctx.destination);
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
    gain.connect(this.ctx.destination);
    noise.start(this.ctx.currentTime);
    noise.stop(this.ctx.currentTime + duration);
  }
}
