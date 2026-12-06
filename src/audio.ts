// GĐ10 — Synthesized sound (Web Audio API, no audio files).
// The game stays self-contained: every sound is generated from
// oscillators + filtered noise at runtime. Pure TypeScript, no
// Phaser dependency, so it can be unit-checked from node — the class
// never throws when audio is unavailable (no window, no AudioContext,
// context suspended): every public method is a guarded no-op.
//
// Zomboid-like palette: low zombie groans, thuds, creaks, rain hiss
// and a very quiet, slow, moody ambient pad. All sounds go through
// one master gain (volume / mute from the settings).

export interface AudioSettings {
  /** 0..1 master volume */
  volume: number;
  muted: boolean;
  /** screen shake on damage (a setting, not a sound, but stored here) */
  shake: boolean;
}

export const DEFAULT_SETTINGS: AudioSettings = { volume: 0.7, muted: false, shake: true };

export const SETTINGS_KEY = 'zomboid-settings-v1';

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

export function clampVolume(v: number): number {
  return clamp01(v);
}

/** GĐ34: Stereo pan [-1 (left), +1 (right)] for a world sound source relative to the player. */
export function spatialPan(
  soundX: number,
  soundY: number,
  listenerX: number,
  listenerY: number,
  maxPanDistM = 22,
): number {
  // In isometric projection, screen-right correlates with (dx - dy)
  const isoRight = (soundX - listenerX) - (soundY - listenerY);
  const raw = isoRight / (maxPanDistM || 1);
  return Math.max(-1, Math.min(1, raw));
}

/** GĐ34: Distance attenuation gain [0..1] for spatial sounds. */
export function spatialGain(distM: number, maxDistM = 30): number {
  if (distM <= 0) return 1;
  if (distM >= maxDistM) return 0;
  const f = 1 - distM / maxDistM;
  return f * f;
}

/** Read the persisted settings (bad JSON / missing storage = defaults). */
export function loadAudioSettings(): AudioSettings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SETTINGS_KEY) : null;
    if (!raw) return { ...DEFAULT_SETTINGS };
    const p = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      volume: clampVolume(typeof p.volume === 'number' ? p.volume : DEFAULT_SETTINGS.volume),
      muted: typeof p.muted === 'boolean' ? p.muted : false,
      shake: typeof p.shake === 'boolean' ? p.shake : true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Persist the settings (storage errors are swallowed — settings are
 * a nice-to-have, never a crash). */
export function saveAudioSettings(s: AudioSettings): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

type OscType = OscillatorType;

export class SoundFX {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private settings: AudioSettings;
  private engineNodes: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private rainNodes: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicOn = false;
  private lastGroanAt = 0;
  private lastStepAt = 0;

  constructor(settings: AudioSettings = loadAudioSettings()) {
    this.settings = { ...settings };
  }

  get volume(): number {
    return this.settings.volume;
  }

  get muted(): boolean {
    return this.settings.muted;
  }

  get shake(): boolean {
    return this.settings.shake;
  }

  setVolume(v: number): void {
    this.settings.volume = clampVolume(v);
    this.applyMaster();
    saveAudioSettings(this.settings);
  }

  setMuted(m: boolean): void {
    this.settings.muted = m;
    this.applyMaster();
    saveAudioSettings(this.settings);
  }

  setShake(s: boolean): void {
    this.settings.shake = s;
    saveAudioSettings(this.settings);
  }

  /** Create/resume the AudioContext. Call from a user gesture
   * (pointerdown / keydown) — browsers block audio before that. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC =
        typeof window !== 'undefined'
          ? window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
          : undefined;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.applyMaster();
      // 1s of white noise, reused by every noise-based sound
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      if (this.musicOn) this.startMusicLoop();
      if (this.pendingRain > 0) this.setRainLevel(this.pendingRain);
      if (this.pendingHeli > 0) this.setHeliLevel(this.pendingHeli);
      if (this.pendingAlarm > 0) this.setAlarmLevel(this.pendingAlarm);
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  private applyMaster(): void {
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(
        this.settings.muted ? 0 : this.settings.volume * 0.9,
        this.ctx.currentTime,
        0.05,
      );
    }
  }

  private ready(): boolean {
    return this.ctx !== null && this.master !== null && !this.settings.muted;
  }

  /** A short tone with a frequency glide + exponential decay. */
  private tone(type: OscType, f0: number, f1: number, dur: number, gain: number, delay = 0): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(this.master);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    } catch {
      /* audio is best-effort */
    }
  }

  /** Filtered noise burst (whoosh / thud / rustle / rain). */
  private noise(
    dur: number,
    filterType: BiquadFilterType,
    freq: number,
    gain: number,
    freqEnd?: number,
    delay = 0,
  ): void {
    if (!this.ready() || !this.ctx || !this.master || !this.noiseBuf) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.setValueAtTime(freq, t0);
      if (freqEnd !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f).connect(g).connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.05);
    } catch {
      /* audio is best-effort */
    }
  }

  // --- one-shot effects ------------------------------------------------------
  /** Zombie groan: low sawtooth sliding down + a breath of noise.
   * Throttled to one groan per 0.6s (a horde must not become a drone). */
  groan(deep = false): void {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - this.lastGroanAt < 600) return;
    this.lastGroanAt = now;
    const base = deep ? 70 : 95;
    this.tone('sawtooth', base, base * 0.55, 0.9, 0.12);
    this.tone('sine', base * 0.5, base * 0.4, 0.9, 0.1);
    this.noise(0.7, 'lowpass', 400, 0.05);
  }

  /** Zombie death: the groan falls a full octave and fades out. */
  zombieDeath(): void {
    this.tone('sawtooth', 90, 38, 1.2, 0.14);
    this.noise(1.0, 'lowpass', 300, 0.06);
  }

  /** Footstep: a soft low thud. Throttled (steps come ~2x per second). */
  footstep(running: boolean): void {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - this.lastStepAt < (running ? 280 : 420)) return;
    this.lastStepAt = now;
    this.noise(0.09, 'lowpass', 300, running ? 0.09 : 0.06);
  }

  /** Door creak: a rising sine + a wooden knock at the end. */
  door(open: boolean): void {
    this.tone('sine', open ? 180 : 220, open ? 320 : 140, 0.35, 0.05);
    this.noise(0.15, 'bandpass', 900, 0.04, undefined, 0.28);
  }

  /** Container / loot rustle: bandpassed noise, short. */
  rustle(): void {
    this.noise(0.28, 'bandpass', 1800, 0.07, 900);
  }

  /** Carpentry knock (craft complete / barricade / build). */
  knock(): void {
    this.tone('sine', 130, 55, 0.12, 0.22);
    this.noise(0.06, 'highpass', 1200, 0.08);
  }

  craftDone(): void {
    this.knock();
    this.tone('sine', 160, 70, 0.12, 0.2, 0.14);
  }

  /** Eating: two soft bites. */
  eat(): void {
    this.noise(0.12, 'bandpass', 700, 0.1);
    this.noise(0.12, 'bandpass', 500, 0.1, undefined, 0.18);
  }

  /** Drinking: three descending gulps. */
  drink(): void {
    this.tone('sine', 320, 180, 0.12, 0.09);
    this.tone('sine', 280, 160, 0.12, 0.09, 0.16);
    this.tone('sine', 240, 140, 0.12, 0.09, 0.32);
  }

  /** Weapon swing: a noise whoosh sweeping down. */
  swing(): void {
    this.noise(0.18, 'bandpass', 2400, 0.12, 500);
  }

  /** A hit landing: a low thud + a flesh-y noise burst. */
  hit(): void {
    this.tone('sine', 150, 45, 0.16, 0.28);
    this.noise(0.1, 'lowpass', 500, 0.12);
  }

  /** GĐ11: gunshot — a sharp crack (pistol / rifle) or a deep boom
   * (shotgun). Loud by design: the sound IS the tradeoff (60m). */
  gunshot(kind: 'pistol' | 'shotgun' | 'rifle'): void {
    if (kind === 'shotgun') {
      this.noise(0.35, 'lowpass', 900, 0.6);
      this.tone('sine', 120, 40, 0.3, 0.5);
    } else if (kind === 'rifle') {
      this.noise(0.22, 'bandpass', 2500, 0.5, 600);
      this.tone('square', 180, 50, 0.18, 0.35);
    } else {
      this.noise(0.14, 'highpass', 1500, 0.5);
      this.tone('square', 220, 60, 0.12, 0.3);
    }
  }

  /** GĐ11: dry click — pulling the trigger on an empty magazine. */
  dryClick(): void {
    this.tone('square', 1200, 900, 0.03, 0.08);
    this.noise(0.03, 'highpass', 3000, 0.06);
  }

  /** GĐ11: reload — two metallic clicks (mag out, mag in). */
  reloadClick(): void {
    this.tone('square', 900, 700, 0.04, 0.08);
    this.tone('square', 700, 500, 0.04, 0.08, 0.15);
  }

  /** GĐ11: clearing a jam — racking the slide. */
  jamClear(): void {
    this.noise(0.12, 'bandpass', 2000, 0.1);
    this.tone('square', 500, 300, 0.08, 0.1, 0.1);
  }

  /** UI click. */
  click(): void {
    this.tone('square', 660, 520, 0.05, 0.05);
  }

  /** Motion-sensor chirp (GĐ14): one short rising beep, clearly
   * distinct from the UI click (660 Hz) and the door creak. */
  beep(): void {
    this.tone('square', 1200, 1560, 0.12, 0.06);
  }

  /** Car horn: two detuned square waves (Zomboid's horn is a
   * two-tone blast). */
  horn(): void {
    this.tone('square', 370, 370, 0.45, 0.07);
    this.tone('square', 466, 466, 0.45, 0.06);
  }

  // --- engine (looped) -------------------------------------------------------
  /** Start the engine loop (crank, then idle). Call when the player
   * starts a car; `setEngineSpeed` follows the driving speed. */
  engineStart(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    try {
      if (this.engineNodes) return;
      // crank: three short starter bursts
      this.noise(0.12, 'lowpass', 500, 0.1);
      this.noise(0.12, 'lowpass', 500, 0.1, undefined, 0.16);
      const o = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const f = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 55;
      o2.type = 'sawtooth';
      o2.frequency.value = 82;
      f.type = 'lowpass';
      f.frequency.value = 400;
      g.gain.value = 0.0001;
      o.connect(f);
      o2.connect(f);
      f.connect(g).connect(this.master);
      o.start();
      o2.start();
      g.gain.setTargetAtTime(0.09, this.ctx.currentTime + 0.3, 0.2);
      this.engineNodes = { osc: o, osc2: o2, gain: g, filter: f };
    } catch {
      /* audio is best-effort */
    }
  }

  /** Engine pitch / loudness follow the driving speed (0 = idling). */
  setEngineSpeed(speedMps: number, topSpeed: number): void {
    if (!this.engineNodes || !this.ctx) return;
    try {
      const f = 55 + (topSpeed > 0 ? (speedMps / topSpeed) * 90 : 0);
      this.engineNodes.osc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.1);
      this.engineNodes.osc2.frequency.setTargetAtTime(f * 1.5, this.ctx.currentTime, 0.1);
      this.engineNodes.filter.frequency.setTargetAtTime(400 + speedMps * 30, this.ctx.currentTime, 0.1);
    } catch {
      /* audio is best-effort */
    }
  }

  engineStop(): void {
    if (!this.engineNodes || !this.ctx) return;
    try {
      const { osc, osc2, gain } = this.engineNodes;
      gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      const stopAt = this.ctx.currentTime + 0.5;
      osc.stop(stopAt);
      osc2.stop(stopAt);
    } catch {
      /* audio is best-effort */
    }
    this.engineNodes = null;
  }

  // --- rain ambience (looped) --------------------------------------------------
  private startRainLoop(): void {
    if (!this.ctx || !this.master || !this.noiseBuf || this.rainNodes) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1400;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      this.rainNodes = { src, gain: g };
    } catch {
      /* audio is best-effort */
    }
  }

  /** Rain loudness: 0 = dry, 0.5 = light rain, 1 = heavy rain.
   * Call when the weather changes (cheap: a gain ramp). */
  setRainLevel(level: number): void {
    const lv = clamp01(level);
    if (!this.ctx) {
      // no context yet (before the first gesture): remember the level
      // by storing it on the (not yet created) loop via a flag
      this.pendingRain = lv;
      return;
    }
    if (lv > 0 && !this.rainNodes) this.startRainLoop();
    if (this.rainNodes) {
      this.rainNodes.gain.gain.setTargetAtTime(lv * 0.16, this.ctx.currentTime, 0.4);
    }
  }

  private pendingRain = 0;

  // --- helicopter rotor (looped) -------------------------------------------
  private heliNodes: {
    src: AudioBufferSourceNode;
    osc: OscillatorNode;
    gain: GainNode;
    lfo: OscillatorNode;
  } | null = null;
  private heliLevel = 0;
  private pendingHeli = 0;

  /** Last applied rotor level (0..1) — the scene sets it from the
   * player's distance to the helicopter. */
  get rotorLevel(): number {
    return this.heliLevel;
  }

  private startRotorLoop(): void {
    if (!this.ctx || !this.master || !this.noiseBuf || this.heliNodes) return;
    try {
      // chopped noise (the blade slap) + a low drone, through one gain
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 320;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 48;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      // LFO chops the gain ~11x per second (the rotor beat)
      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 11;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 0.45;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      src.connect(f);
      osc.connect(f);
      f.connect(g).connect(this.master);
      src.start();
      osc.start();
      lfo.start();
      this.heliNodes = { src, osc, gain: g, lfo };
    } catch {
      /* audio is best-effort */
    }
  }

  /** Rotor loudness: 0 = silent (stops the loop), 1 = directly overhead.
   * Call when the helicopter's distance changes (cheap: a gain ramp).
   * A no-op in node (no AudioContext) — the level is still recorded. */
  setHeliLevel(level: number): void {
    const lv = clamp01(level);
    this.heliLevel = lv;
    if (!this.ctx) {
      this.pendingHeli = lv;
      return;
    }
    if (lv > 0 && !this.heliNodes) this.startRotorLoop();
    if (this.heliNodes) {
      this.heliNodes.gain.gain.setTargetAtTime(lv * 0.22, this.ctx.currentTime, 0.3);
      if (lv <= 0) {
        try {
          const stopAt = this.ctx.currentTime + 0.6;
          this.heliNodes.src.stop(stopAt);
          this.heliNodes.osc.stop(stopAt);
          this.heliNodes.lfo.stop(stopAt);
        } catch {
          /* already stopped */
        }
        this.heliNodes = null;
      }
    }
  }

  // --- house burglar alarm siren (looped) ---------------------------------
  private alarmNodes: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;
  private alarmLevel = 0;
  private pendingAlarm = 0;

  /** Last applied siren level (0..1) — the scene sets it from the
   * player's distance to the alarmed house. */
  get sirenLevel(): number {
    return this.alarmLevel;
  }

  private startAlarmLoop(): void {
    if (!this.ctx || !this.master || this.alarmNodes) return;
    try {
      // two-tone "nee-naw" siren: a square wave whose pitch is swung
      // between ~620 and ~880 Hz by a slow square LFO (0.7 Hz)
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 750;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1200;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      const lfo = this.ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 0.7;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 130;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(f);
      f.connect(g).connect(this.master);
      osc.start();
      lfo.start();
      this.alarmNodes = { osc, lfo, gain: g };
    } catch {
      /* audio is best-effort */
    }
  }

  /** Siren loudness: 0 = silent (stops the loop), 1 = at the door.
   * The level goes through the master gain, so volume / mute apply
   * exactly like every other sound. A no-op in node (no
   * AudioContext) — the level is still recorded. */
  setAlarmLevel(level: number): void {
    const lv = clamp01(level);
    this.alarmLevel = lv;
    if (!this.ctx) {
      this.pendingAlarm = lv;
      return;
    }
    if (lv > 0 && !this.alarmNodes) this.startAlarmLoop();
    if (this.alarmNodes) {
      this.alarmNodes.gain.gain.setTargetAtTime(lv * 0.16, this.ctx.currentTime, 0.3);
      if (lv <= 0) {
        try {
          const stopAt = this.ctx.currentTime + 0.6;
          this.alarmNodes.osc.stop(stopAt);
          this.alarmNodes.lfo.stop(stopAt);
        } catch {
          /* already stopped */
        }
        this.alarmNodes = null;
      }
    }
  }

  // --- ambient music pad -------------------------------------------------------
  /** A very quiet, slow, moody pad (Zomboid's menu music is a slow
   * piano; in-game ambience is near-silent). Two detuned triangle
   * chords a minor third apart, one chord every 8 seconds. */
  startMusic(): void {
    this.musicOn = true;
    if (this.ctx) this.startMusicLoop();
  }

  stopMusic(): void {
    this.musicOn = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimer || !this.ctx) return;
    const chords: number[][] = [
      [110, 130.8, 164.8], // A2 C3 E3 — Am
      [98, 116.5, 146.8], // G2 Bb2 D3 — Gm
      [87.3, 103.8, 130.8], // F2 Ab2 C3 — Fm
      [110, 130.8, 164.8],
    ];
    let i = 0;
    const play = (): void => {
      if (!this.musicOn || !this.ready() || !this.ctx || !this.master) return;
      const chord = chords[i % chords.length];
      i++;
      const t0 = this.ctx.currentTime + 0.05;
      for (const freq of chord) {
        try {
          const o = this.ctx.createOscillator();
          const o2 = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'triangle';
          o.frequency.value = freq;
          o2.type = 'sine';
          o2.frequency.value = freq * 1.005;
          g.gain.setValueAtTime(0, t0);
          g.gain.linearRampToValueAtTime(0.028, t0 + 2.5);
          g.gain.setValueAtTime(0.028, t0 + 5);
          g.gain.linearRampToValueAtTime(0, t0 + 8);
          o.connect(g);
          o2.connect(g);
          g.connect(this.master);
          o.start(t0);
          o2.start(t0);
          o.stop(t0 + 8.2);
          o2.stop(t0 + 8.2);
        } catch {
          /* audio is best-effort */
        }
      }
    };
    play();
    this.musicTimer = setInterval(play, 8000);
  }

  /** Reload the persisted audio settings (volume / mute / shake).
   * The menu may have changed them after this scene was constructed. */
  reloadSettings(): void {
    this.settings = loadAudioSettings();
    this.applyMaster();
  }

  /** GĐ34: Spatialized zombie groan panned left/right and attenuated by distance. */
  groanAt(pan: number, distGain: number): void {
    if (!this.ready() || !this.ctx || !this.master || distGain <= 0.03) return;
    try {
      const t0 = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      const base = 78 + Math.random() * 26;
      o.frequency.setValueAtTime(base, t0);
      o.frequency.linearRampToValueAtTime(base * 0.72, t0 + 0.55);
      const peak = Math.min(0.16, 0.14 * clamp01(distGain));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t0);
        o.connect(g);
        g.connect(panner);
        panner.connect(this.master);
      } else {
        o.connect(g);
        g.connect(this.master);
      }
      o.start(t0);
      o.stop(t0 + 0.65);
    } catch {
      /* audio is best-effort */
    }
  }

  /** GĐ34: Adjust indoor rain filtering & subtle combat tension acoustics. */
  setIndoorAcoustics(indoor: boolean, chaseCount: number): void {
    if (!this.ctx || !this.rainNodes) return;
    try {
      // Tin-roof rain inside buildings feels warmer & slightly muffled vs open street
      const rainTarget = indoor ? 0.035 : 0.065;
      this.rainNodes.gain.gain.setTargetAtTime(rainTarget, this.ctx.currentTime, 0.25);
      void chaseCount;
    } catch {
      /* audio is best-effort */
    }
  }

  /** Stop every looped sound (engine / rain / helicopter / alarm /
   * music) — call on death and when leaving to the menu. */
  stopAllLoops(): void {
    this.engineStop();
    this.stopMusic();
    this.setHeliLevel(0);
    this.setAlarmLevel(0);
    if (this.rainNodes && this.ctx) {
      try {
        this.rainNodes.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.1);
        this.rainNodes.src.stop(this.ctx.currentTime + 0.5);
      } catch {
        /* audio is best-effort */
      }
      this.rainNodes = null;
    }
  }
}
