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
assert.ok(zombie.includes('ctx.fillRect(ex - 1, ey, 4, 3);'), '3.1: mat Nguoi Chim phai 4x3 co loi trang');
assert.ok(zombie.includes("ctx.fillStyle = 'rgba(200, 235, 210, 0.5)';"), '3.1: phai co rim-light tren dinh dau/vai');
const dayCycle = read('src/day_cycle.ts');
assert.ok(dayCycle.includes('darkness: 0.64'), '3.1: toi nua dem phai 0.64 (cu 0.7)');

console.log('audit_art OK (3.1)');
