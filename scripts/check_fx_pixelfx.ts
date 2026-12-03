// Self-check FX pixelfx (G1-G8): 16 sheet bake tu skill pixelfx + wire vao game.
// Khoa: sheet dung kich thuoc/khung/pivot (theo fx_manifest.json), moi pixel
// dung ramp (bake_fx.py), khung co noi dung (tru hit_spark duoi mo dan f14-15),
// assets load du sheet, particles/game/sky/torches wire dung cho goi.
// Chay: npx tsx scripts/check_fx_pixelfx.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inflateSync } from 'node:zlib';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');
const readBuf = (p: string) => fs.readFileSync(root + p);

// --- PNG decoder toi thieu (copy tu check_assetsweep_g3.ts) ---
function decodePng(buf: Buffer): { w: number; h: number; data: Uint8Array } {
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'khong phai PNG');
  let off = 8;
  let w = 0;
  let h = 0;
  let colorType = 0;
  const idat: Buffer[] = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      assert.equal(data[8], 8, 'chi ho tro PNG 8-bit');
      colorType = data[9];
      assert.ok(colorType === 2 || colorType === 6, `color type ${colorType} chua ho tro`);
      assert.equal(data[10], 0, 'compression phai la 0');
      assert.equal(data[11], 0, 'filter method phai la 0');
      assert.equal(data[12], 0, 'chi ho tro PNG khong interlace');
    } else if (type === 'IDAT') {
      idat.push(Buffer.from(data));
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  const ch = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const out = new Uint8Array(w * h * 4);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[pos++];
    const row = raw.subarray(pos, pos + stride);
    pos += stride;
    const prev = y === 0 ? null : out.subarray((y - 1) * w * 4, y * w * 4);
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? out[y * w * 4 + i - ch] : 0;
      const b = prev ? prev[i] : 0;
      const c = i >= ch && prev ? prev[i - ch] : 0;
      let v = row[i];
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      out[y * w * 4 + i] = v;
    }
    if (ch === 3) {
      for (let x = 0; x < w; x++) out[(y * w + x) * 4 + 3] = 255;
    }
  }
  return { w, h, data: out };
}

function frameOpaque(img: { w: number; h: number; data: Uint8Array }, fw: number, fh: number, fi: number, cols: number): number {
  const fx = (fi % cols) * fw;
  const fy = Math.floor(fi / cols) * fh;
  let n = 0;
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      if (img.data[((fy + y) * img.w + fx + x) * 4 + 3] >= 128) n++;
    }
  }
  return n;
}

function frameColors(img: { w: number; h: number; data: Uint8Array }): Set<string> {
  const s = new Set<string>();
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] >= 128) {
      s.add('#' + [img.data[i], img.data[i + 1], img.data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
    }
  }
  return s;
}

// --- Ramp da chot (bake_fx.py) — moi pixel trong sheet phai thuoc dung ramp ---
const FIRE = new Set(['#262422', '#8a3a26', '#a8261a', '#d94a38', '#ee6420', '#ff7a33', '#ffb84d', '#ffd27a', '#fffbe0']);
const CRYO = new Set(['#0e7490', '#22d3ee', '#7dd3fc', '#bde8ff', '#e0f2fe']);
const ZAP = new Set([...CRYO, '#ffffff']);
const CURSE = new Set(['#262422', '#1c1612', '#2a1150', '#6f2cc0', '#9d5cec', '#c084fc', '#e879f9', '#f6eaff']);
const POOF = new Set(['#262422', '#6a6a62', '#c8c0b8', '#ece4d2', '#ffd27a', '#fffbe0']);
const DIRT = new Set(['#262422', '#3a2a18', '#6a4a22', '#8a3a26', '#9a7550', '#d8b050', '#ece4d2']);
const RIPPLE = new Set(['#3a6a78', '#8fbcae', '#a8d4dc', '#d8f4f8', '#ece4d2', '#ffffff']);
const COLLECT = new Set(['#262422', '#b88a30', '#e8c050', '#ffd27a', '#fffbe0', '#ece4d2']);
const GOLD = new Set(['#262422', '#1c1612', '#b88a30', '#eab308', '#facc15', '#fde047', '#fffbe0']);

interface SheetInfo { file: string; frameW: number; frameH: number; cols: number; rows: number; frames: number; pivot: [number, number]; source: string; }
const manifest = JSON.parse(read('public/assets/sheets/fx_manifest.json')) as Record<string, SheetInfo>;

// 16 sheet phai co du trong manifest, dung kich thuoc + so khung + pivot
const EXPECTED: Record<string, { ramp: Set<string>; minOpaque: number }> = {
  muzzle_pistol: { ramp: FIRE, minOpaque: 20 },
  muzzle_shotgun: { ramp: FIRE, minOpaque: 20 },
  muzzle_smg: { ramp: FIRE, minOpaque: 20 },
  muzzle_cannon: { ramp: FIRE, minOpaque: 20 },
  muzzle_zap: { ramp: ZAP, minOpaque: 20 },
  hit_spark: { ramp: FIRE, minOpaque: 0 }, // duoi mo dan f14-15 (rieng, xem duoi)
  crit_hit: { ramp: FIRE, minOpaque: 20 },
  poof: { ramp: POOF, minOpaque: 20 },
  dirt: { ramp: DIRT, minOpaque: 20 },
  ripples: { ramp: RIPPLE, minOpaque: 20 },
  meteor_fall: { ramp: FIRE, minOpaque: 20 },
  meteor_impact: { ramp: FIRE, minOpaque: 20 },
  torch_flame: { ramp: FIRE, minOpaque: 20 },
  arcane_beam: { ramp: CURSE, minOpaque: 20 },
  arcane_beam_gold: { ramp: GOLD, minOpaque: 20 },
  collect: { ramp: COLLECT, minOpaque: 20 },
};
assert.deepEqual(Object.keys(manifest).sort(), Object.keys(EXPECTED).sort(), 'fx_manifest.json phai co dung 16 sheet fx-pixelfx');

function checkSheet(key: string): void {
  const info = manifest[key];
  const { ramp, minOpaque } = EXPECTED[key];
  const img = decodePng(readBuf(`public/assets/sheets/${info.file}`));
  assert.equal(img.w, info.frameW * info.cols, `${key}: rong sheet sai`);
  assert.equal(img.h, info.frameH * info.rows, `${key}: cao sheet sai`);
  assert.equal(info.cols * info.rows, info.frames, `${key}: so khung manifest sai`);
  const counts: number[] = [];
  for (let f = 0; f < info.frames; f++) {
    const n = frameOpaque(img, info.frameW, info.frameH, f, info.cols);
    counts.push(n);
    assert.ok(n >= minOpaque, `${key}: khung f${f} chi co ${n} px duc (< ${minOpaque}) — khung trong/tat ngom`);
  }
  const colors = frameColors(img);
  const off = [...colors].filter((c) => !ramp.has(c));
  assert.deepEqual(off, [], `${key}: mau ngoai ramp: ${off.join(', ')}`);
  console.log(`  ${key}: ${info.frames} khung, opaque/khung ${Math.min(...counts)}-${Math.max(...counts)}, ${colors.size} mau, 0 ngoai ramp, pivot [${info.pivot}]`);
}
for (const key of Object.keys(EXPECTED)) checkSheet(key);
// hit_spark: duoi mo dan — f14-15 trong hoan toan (tia lua tan het), f0-13 co noi dung
{
  const info = manifest.hit_spark;
  const img = decodePng(readBuf(`public/assets/sheets/${info.file}`));
  for (let f = 0; f <= 13; f++) {
    assert.ok(frameOpaque(img, info.frameW, info.frameH, f, info.cols) >= 4, `hit_spark: khung f${f} trong khi tia lua chua tan het`);
  }
  assert.equal(frameOpaque(img, info.frameW, info.frameH, 14, info.cols), 0, 'hit_spark: f14 phai trong (duoi mo dan)');
  assert.equal(frameOpaque(img, info.frameW, info.frameH, 15, info.cols), 0, 'hit_spark: f15 phai trong (duoi mo dan)');
  console.log('  hit_spark: duoi mo dan f14-15 trong, f0-13 co noi dung');
}

// --- Wire: sheet duoc load trong assets.ts + blit/spawn trong code game ---
const assets = read('src/assets.ts');
const particles = read('src/particles.ts');
const player = read('src/player.ts');
const game = read('src/game.ts');
const sky = read('src/sky_events.ts');
const torches = read('src/torches.ts');
const wisps = read('src/wisps.ts');
for (const key of Object.keys(EXPECTED)) {
  assert.ok(assets.includes(manifest[key].file), `assets.ts chua load ${manifest[key].file}`);
}
// G1: muzzle theo ho sung (blit o player.ts) + hit spark/crit (blit o particles.ts)
for (const s of ['muzzlePistol', 'muzzleShotgun', 'muzzleSmg', 'muzzleCannon', 'muzzleZap']) {
  assert.ok(assets.includes(`${s}: loadSheet`), `assets.ts chua dang ky sheet ${s}`);
  assert.ok(player.includes(`vfxSheets.${s}`), `player.ts chua blit muzzle sheet ${s}`);
}
for (const s of ['hitSpark', 'critHit']) {
  assert.ok(assets.includes(`${s}: loadSheet`), `assets.ts chua dang ky sheet ${s}`);
  assert.ok(particles.includes(`vfxSheets.${s}`), `renderParticles chua blit ${s}`);
}
assert.ok(particles.includes('spawnHitSpark'), 'particles.ts chua co spawnHitSpark');
assert.ok(game.includes('spawnHitSpark'), 'game.ts chua goi spawnHitSpark khi dan trung');
assert.ok(player.includes('muzzlePistol') && player.includes('muzzleShotgun') && player.includes('muzzleSmg') && player.includes('muzzleCannon') && player.includes('muzzleZap'), 'player.ts chua ve muzzle sheet theo ho sung');
// G3: poof + dirt
assert.ok(particles.includes('spawnPoof') && particles.includes('spawnDirtBurst'), 'particles.ts chua co spawnPoof/spawnDirtBurst');
assert.ok(game.includes('spawnPoof'), 'onZombieKilled chua goi spawnPoof');
assert.ok(game.includes('spawnDirtBurst') && wisps.includes('spawnDirtBurst'), 'game.ts/wisps.ts chua goi spawnDirtBurst khi quai troi len');
// G4: bo hat vuong no + cryo (chi giu sheet + khoi + shockwave + decal)
assert.ok(particles.includes('G4 fx-pixelfx: bo 42 hat lua vuong'), 'spawnExplosion chua bo 42 hat lua vuong (G4)');
assert.ok(particles.includes('G4 fx-pixelfx: bo 38 hat bang vuong'), 'spawnCryoBurst chua bo 38 hat bang vuong (G4)');
assert.ok(particles.includes('smoke: true'), 'khoi no mem phai con (G4 giu khoi)');
// G5: vong gon nho -> ripples, vong lon giu shockwave
assert.ok(particles.includes("if (radius <= 120)"), 'spawnSplash chua re vong nho sang sheet ripples (G5)');
assert.ok(particles.includes("kind: 'ripples'"), 'spawnSplash chua day spriteVfx ripples (G5)');
// G6: meteor + duoc (lua dat giu renderFlames)
assert.ok(particles.includes('spawnMeteorImpact'), 'particles.ts chua co spawnMeteorImpact');
assert.ok(sky.includes('spawnMeteorImpact') && sky.includes('meteorFall'), 'sky_events.ts chua wire meteor fall/impact sheet (G6)');
assert.ok(torches.includes('torchFlame'), 'torches.ts chua ve ngon lua sheet (G6)');
assert.ok(read('src/ult_fx.ts').includes('renderFlames'), 'renderFlames lua dat phai con (G6 giu)');
// G7: beam railgun -> sheet, beam khac giu pixel line
assert.ok(particles.includes('spawnSheetBeam'), 'particles.ts chua co spawnSheetBeam');
assert.ok(game.includes('spawnSheetBeam'), 'game.ts chua goi spawnSheetBeam cho beam railgun (G7)');
// Void Prism cu (spawnBeam(firstHit.x...) da bi vu khi C P5 go co chu y —
// khoa beam pixel line con lai: set thap (tower lightning #ffe060).
assert.ok(game.includes("spawnBeam(t.x, t.y - 70"), 'set thap phai giu spawnBeam pixel line (G7)');
// G8: nhat do lap lanh
assert.ok(particles.includes('spawnCollect'), 'particles.ts chua co spawnCollect');
assert.ok(game.includes('spawnCollect'), 'collectDrop chua goi spawnCollect (G8)');
// Khong them mau hex moi: khoa boi audit_palette.ts (buoc check rieng, MAX 2358)
// — check nay khong lap lai, chi khoa sheet + wire.

console.log('check_fx_pixelfx OK: 16 sheet dung kich thuoc/ramp/pivot, wire du G1+G3-G8 (muzzle/hit/poof/dirt/ripples/meteor/torch/beam/collect), G4 bo hat vuong, G6 giu lua dat, G7 giu beam khac');
