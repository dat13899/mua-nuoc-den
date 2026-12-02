// Self-check cho cum 5 art (audit 3.1-3.6). Mo rong dan theo tung muc.
// Chay: node --import ./scripts/ts-resolve.mjs scripts/check_audit_art.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p: string) => fs.readFileSync(root + p, 'utf8');

// --- 3.1: dem toi — Nguoi Chim co mat sang + rim-light, den pin rong gap doi ---
const lighting = read('src/lighting.ts');
assert.ok(lighting.includes('const coneLen = 780;'), '3.1: coneLen den pin phai 780 (cu 580)');
assert.ok(lighting.includes('const halfAngle = 0.62;'), '3.1: halfAngle den pin phai 0.62 (cu 0.45)');
assert.ok(lighting.includes('mainCtx.arc(0, 0, 640, -half, half);'), '3.1: wedge sang den pin phai 640');
assert.ok(lighting.includes('this.punchRadialLight(lctx, z.x, z.y, 58, 0.3);'), '3.1: quai thuong phai duc lo sang 58/0.3 qua lop toi');
const zombie = read('src/zombie.ts');
assert.ok(zombie.includes("[[0, 'rgba(190, 225, 200, 0.22)']"), '3.1: halo dem Nguoi Chim phai 0.22 (cu 0.1)');
assert.ok(zombie.includes('const haloR = drawH * 1.05;'), '3.1: halo dem phai rong drawH*1.05');
assert.ok(zombie.includes('ctx.fillRect(ex - 1, ey, 6, 4);'), '3.1/Audit5 B#10: mat Nguoi Chim phai 6x4 co loi trang');
assert.ok(zombie.includes('NIGHT_EYE_COLOR'), 'Audit5 B#10: phai co bang mau mat dem theo loai');
const dayCycle = read('src/day_cycle.ts');
assert.ok(dayCycle.includes('darkness: 0.64'), '3.1: toi nua dem phai 0.64 (cu 0.7)');


// --- 3.2: chap toi chi phu am nhe, giu hue goc ---
assert.ok(dayCycle.includes('grade: [255, 208, 170]'), '3.2: grade chap toi phai [255,208,170] (cu [255,150,96])');
assert.ok(dayCycle.includes('grade: [255, 205, 178]'), '3.2: grade binh minh phai [255,205,178] (cu [255,168,140])');
{
  const { DayCycle } = await import('../src/day_cycle.ts');
  const d = new DayCycle(100, 0.5);
  assert.ok(d.state.gradeG >= 195, '3.2: gradeG luc chap toi phai >= 195, thuc te ' + d.state.gradeG);
  assert.ok(d.state.gradeB >= 150, '3.2: gradeB luc chap toi phai >= 150, thuc te ' + d.state.gradeB);
  assert.ok(d.state.gradeR - d.state.gradeB <= 100, '3.2: chap toi khong duoc lech do qua 100, thuc te ' + (d.state.gradeR - d.state.gradeB));
}

// --- 3.3: san dat nen (G2 A393, 2026-12-02): bo be tong xam phang, thay bang
// dat vang-nau (tint YARD) + vet banh xe + co dai mep san + soi + vung am.
// CONC 4 tone / mach gian no 160 / mau mach 0x7e7b73 la cua be tong cu,
// khong con ap dung.
const deltaWorld = read('src/delta_world.ts');
assert.ok(!deltaWorld.includes('const CONC ='), '3.3 (G2): san lang khong con be tong xam CONC');
assert.ok(deltaWorld.includes('tint(YARD[ciConc], 1.12)'), '3.3 (G2): san dat nen phai tint(YARD)');
assert.ok(deltaWorld.includes('vet banh xe'), '3.3 (G2): san dat nen phai co vet banh xe');
assert.ok(deltaWorld.includes('co dai mep san'), '3.3 (G2): san dat nen phai co co dai mep san');
assert.ok(deltaWorld.includes('Clutter tren san dat nen (G2 A393'), '3.3 (G2): phai co clutter phu tren san');

// --- 3.4: tan cay cum la 4-5 mau, highlight tren-trai, bong duoi-phai ---
const deltaRender = read('src/delta_render.ts');
assert.ok(deltaRender.includes('Math.floor((light + d + 0.6) * 2.6)'), '3.4: mapping sang-toi phai mo rong *2.6');
assert.ok(deltaRender.includes('palette.length - 1, Math.floor'), '3.4: tone sang nhat phai duoc dung (cap len-1, cu len-2)');
assert.ok(deltaRender.includes("if (nx < -0.35 && ny < -0.35)"), '3.4: phai co highlight goc tren-trai moi cum');
assert.ok(deltaRender.includes("if (nx > 0.45 && ny > 0.45) idx = 0;"), '3.4: phai co bong dac goc duoi-phai moi cum');
assert.ok(deltaRender.includes("'#93b95a'"), '3.4: MANGROVE tone sang nhat phai vang-xanh #93b95a');
assert.ok(deltaRender.includes('footShadow(ctx, bx, by, 120, 0.36);'), '3.4: cay duoc phai co bong do duoi goc (mapscale step 2: rong 120 theo duoc 224)');
const villageProps = read('src/village_props.ts');
assert.ok(villageProps.includes("'#a8c85e'"), '3.4: FIG tone sang nhat phai vang-xanh #a8c85e');
const banyan = read('src/banyan.ts');
assert.ok(banyan.includes("'#a8c85e'"), '3.4: BANYAN phai co 5 tone (them #a8c85e)');

// --- 3.5: nguoi choi ao sang + bong do hue-shifted ---
const spriteGen = read('src/sprite_gen.ts');
assert.ok(spriteGen.includes("VANGUARD: { shirt: '#2fa89a'"), '3.5: ao VANGUARD phai xanh ngoc #2fa89a (cu navy #3d5488)');
const palette = read('src/palette.ts');
assert.ok(palette.includes('rgba(26, 18, 10,'), '3.5: bong tiep xuc phai nau sam hue-shifted, khong den thuan');
assert.ok(!palette.includes('rgba(8, 12, 20,'), '3.5: khong con bong xanh den cu');
const playerSrc = read('src/player.ts');
assert.ok(playerSrc.includes('drawContactShadow(ctx, Math.round(14 * sprW / 40), 0.5);'), '3.5: bong chan nguoi choi phai co so 14/0.5, scale theo rong sprite (folk 40 -> 14, hero 64 -> 22)');
const shadows = read('src/shadows.ts');
assert.ok(!shadows.includes("fillStyle = '#000'"), '3.5: ShadowPass khong duoc dung den thuan #000');
assert.ok(shadows.includes("fillStyle = '#1a120a'"), '3.5: ShadowPass phai dung nau sam #1a120a');

// --- 3.6: dan lang phan biet theo nghe ---
const villagers = read('src/villagers.ts');
assert.ok(villagers.includes('JOB_SHIRTS: Record<Job, number[]>'), '3.6: phai co bang ao theo nghe JOB_SHIRTS');
assert.ok(villagers.includes("FARM: [0, 1, 2], FISH: [3, 4, 5], SQUARE: [6, 7, 8]"), '3.6: moi nghe phai co 3 mau ao rieng');
assert.ok(villagers.includes('function makeLook(seed: number, job: Job)'), '3.6: makeLook phai nhan job de chon ao theo nghe');
assert.ok(!villagers.includes("['#e8e0d0', '#fff8ec']"), '3.6: khong con ao be/trang nhat giong nhau');
assert.ok(villagers.includes("R('#b83028', -6 + hx, hy - 1, 12, 4);"), '3.6: khan ran phai do gach #b83028 (cu den #2a2622)');
assert.ok(villagers.includes("R('#2a6a8a', -6 + hx, hy - 1, 12, 4);"), '3.6: khan van phai xanh bien #2a6a8a (cu xam den)');
assert.ok(villagers.includes('Dao cu nghe cam tay ca luc dung choi (audit 3.6)'), '3.6: dan dung choi phai cam dao cu nghe');
console.log('audit_art OK (3.1-3.6)');
