// A6-C#2: do peak dBFS playHarvest + playFolkRepair voi gain THAT trong
// src/audio.ts, qua full chain that (sfxBus 1.0 -> master 0.85 -> comp
// -16/12/4 -> limiter -6/0/20 -> WaveShaper 0,5*tanh(2x), oversample 'none'
// -> dest, kem reverb send wet 0,2). Moi tieng do 3 lan, lay mean; mean
// phai >= -15 dBFS (nguong cue R-C#4). Mirror audit6-peaks.cjs.
// Neu khong co playwright-core (may khac) thi SKIP (exit 0) — khoa cung
// bang gain van nam o check_rescan_audio.ts (A6-C#2).
// Chay: node scripts/check_audit6_audio_peaks.cjs
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const audio = fs.readFileSync(path.join(root, 'src/audio.ts'), 'utf8');

function grab(re, name) {
  const m = audio.match(re);
  if (!m) { console.error('FATAL: khong parse duoc gain ' + name + ' tu src/audio.ts'); process.exit(1); }
  return parseFloat(m[1]);
}
const gains = {
  harvestBurst: grab(/playHarvest\(\) \{[\s\S]*?this\.burst\(t, 0\.12, ([\d.]+), 'bandpass', 1800/, 'harvest burst'),
  harvestThump: grab(/playHarvest\(\) \{[\s\S]*?this\.thump\(t, 300, 140, 0\.06, ([\d.]+)\)/, 'harvest thump'),
  repairBurst: grab(/playFolkRepair\(\) \{[\s\S]*?this\.burst\(t, 0\.05, ([\d.]+), 'bandpass', 900, 2\)/, 'folkRepair burst'),
  repairThump: grab(/playFolkRepair\(\) \{[\s\S]*?this\.thump\(t, 240, 120, 0\.08, ([\d.]+)\)/, 'folkRepair thump'),
};
console.log('gains doc tu src/audio.ts:', JSON.stringify(gains));

let chromium;
try {
  ({ chromium } = require('/home/hatch/workspace/.pw/node_modules/playwright-core'));
} catch (e) {
  console.log('SKIP: khong co playwright-core tren may nay — bo qua do peak (khoa cung bang gain o check_rescan_audio.ts).');
  process.exit(0);
}

const MEASURE_JS = async (G) => {
  const SR = 44100;
  const db = (v) => 20 * Math.log10(v);
  function noiseBuf(ctx, seconds = 1) {
    const b = ctx.createBuffer(1, Math.floor(SR * seconds), SR);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function burst(ctx, bus, t, dur, vol, type, freq, q = 0.7, freqEnd) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    src.connect(f); f.connect(g); g.connect(bus);
    src.start(t, Math.random() * 0.8, dur + 0.05);
  }
  function thump(ctx, bus, t, f0, f1, dur, vol, type = 'sine') {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.02);
  }
  async function render(build, seconds) {
    const ctx = new OfflineAudioContext(2, Math.floor(SR * seconds), SR);
    const sfxBus = ctx.createGain(); sfxBus.gain.value = 1;
    const master = ctx.createGain(); master.gain.value = 0.85;
    sfxBus.connect(master);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4;
    comp.attack.value = 0.003; comp.release.value = 0.22;
    master.connect(comp);
    const verb = ctx.createConvolver();
    const len = Math.floor(SR * 1.6);
    const ir = ctx.createBuffer(2, len, SR);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.2;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 4200;
    master.connect(verb); verb.connect(tone); tone.connect(wet); wet.connect(comp);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 0; limiter.ratio.value = 20;
    limiter.attack.value = 0.001; limiter.release.value = 0.1;
    const softClip = ctx.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) { const x = (i / (curve.length - 1)) * 2 - 1; curve[i] = 0.5 * Math.tanh(2 * x); }
    softClip.curve = curve; softClip.oversample = 'none';
    comp.connect(limiter); limiter.connect(softClip); softClip.connect(ctx.destination);
    build(ctx, sfxBus);
    const buf = await ctx.startRendering();
    let peak = 0;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
    }
    return db(peak);
  }
  const out = {};
  for (let k = 0; k < 3; k++) {
    out['harvest_' + k] = await render((c, b) => {
      const t = 0.05;
      burst(c, b, t, 0.12, G.harvestBurst, 'bandpass', 1800 + Math.random() * 600, 1.5, 600);
      thump(c, b, t, 300, 140, 0.06, G.harvestThump);
    }, 1);
    out['folkRepair_' + k] = await render((c, b) => {
      const t = 0.05;
      burst(c, b, t, 0.05, G.repairBurst, 'bandpass', 900, 2);
      thump(c, b, t, 240, 120, 0.08, G.repairThump);
    }, 1);
  }
  return out;
};

(async () => {
  const browser = await chromium.launch({
    executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
    args: ['--mute-audio'],
  });
  const page = await browser.newPage();
  await page.goto('about:blank');
  const res = await page.evaluate(MEASURE_JS, gains);
  await browser.close();
  let fail = false;
  for (const name of ['harvest', 'folkRepair']) {
    const vals = [res[name + '_0'], res[name + '_1'], res[name + '_2']];
    const mean = vals.reduce((a, b) => a + b, 0) / 3;
    const min = Math.min(...vals), max = Math.max(...vals);
    console.log(`${name}: mean ${mean.toFixed(2)} dBFS (min ${min.toFixed(2)}, max ${max.toFixed(2)}; runs ${vals.map((v) => v.toFixed(2)).join(', ')}) — nguong >= -15 dBFS`);
    if (mean < -15) { console.error(`FAIL: ${name} mean ${mean.toFixed(2)} < -15 dBFS`); fail = true; }
  }
  if (fail) process.exit(1);
  console.log('audit6_audio_peaks OK');
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
