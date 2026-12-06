// GĐ25 — Hiệu ứng chiến đấu, vết máu đọng (Blood Decals) & hệ thống hạt (VFX Particles).
// Pure TypeScript (no Phaser) with bounded caps so memory never grows unbounded.

export type VfxKind = 'blood' | 'glass' | 'wood' | 'spark' | 'shell' | 'smoke' | 'ember';

export interface BloodDecal {
  x: number;
  y: number;
  r: number;
  color: number;
  alpha: number;
}

export interface VfxParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  kind: VfxKind;
}

function pushParticle(list: VfxParticle[], p: VfxParticle, maxCap: number): void {
  if (maxCap <= 0) return;
  if (list.length >= maxCap) list.shift();
  list.push(p);
}

export function addBloodDecal(
  decals: BloodDecal[],
  x: number,
  y: number,
  maxCap: number,
  rng: () => number = Math.random,
): void {
  if (maxCap <= 0) return;
  if (decals.length >= maxCap) decals.shift();
  decals.push({
    x: x + (rng() - 0.5) * 0.45,
    y: y + (rng() - 0.5) * 0.45,
    r: 0.25 + rng() * 0.35,
    color: rng() < 0.5 ? 0x6e1414 : 0x521010,
    alpha: 0.55 + rng() * 0.25,
  });
}

export function spawnBloodBurst(
  particles: VfxParticle[],
  decals: BloodDecal[],
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  count: number,
  maxParticles: number,
  maxDecals: number,
  rng: () => number = Math.random,
): void {
  addBloodDecal(decals, x, y, maxDecals, rng);
  for (let i = 0; i < count; i++) {
    const spread = (rng() - 0.5) * 1.4;
    const spd = 1.4 + rng() * 2.6;
    const ang = Math.atan2(dirY, dirX) + spread;
    pushParticle(
      particles,
      {
        x,
        y,
        z: 0.7 + rng() * 0.5,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 1.5 + rng() * 2.2,
        life: 0,
        maxLife: 0.32 + rng() * 0.24,
        size: 2 + rng() * 2,
        color: rng() < 0.6 ? 0x9e1c1c : 0x6c1010,
        kind: 'blood',
      },
      maxParticles,
    );
  }
}

export function spawnGlassBurst(
  particles: VfxParticle[],
  x: number,
  y: number,
  count: number,
  maxParticles: number,
  rng: () => number = Math.random,
): void {
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const spd = 1.0 + rng() * 2.4;
    pushParticle(
      particles,
      {
        x,
        y,
        z: 1.0 + rng() * 0.6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 1.2 + rng() * 2.4,
        life: 0,
        maxLife: 0.4 + rng() * 0.35,
        size: 2 + rng() * 1.5,
        color: rng() < 0.5 ? 0xcce8f4 : 0x8eb8cc,
        kind: 'glass',
      },
      maxParticles,
    );
  }
}

export function spawnGunVfx(
  particles: VfxParticle[],
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  maxParticles: number,
  rng: () => number = Math.random,
): void {
  const ang = Math.atan2(dirY, dirX);
  // Muzzle sparks
  for (let i = 0; i < 4; i++) {
    const a = ang + (rng() - 0.5) * 0.55;
    const spd = 4 + rng() * 4;
    pushParticle(
      particles,
      {
        x: x + dirX * 0.5,
        y: y + dirY * 0.5,
        z: 1.15,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: (rng() - 0.5) * 1.2,
        life: 0,
        maxLife: 0.12 + rng() * 0.08,
        size: 2.5,
        color: rng() < 0.5 ? 0xffe484 : 0xff9a38,
        kind: 'spark',
      },
      maxParticles,
    );
  }
  // Ejected brass shell casing (perpendicular right)
  const sideA = ang + Math.PI * 0.5 + (rng() - 0.5) * 0.35;
  pushParticle(
    particles,
    {
      x,
      y,
      z: 1.1,
      vx: Math.cos(sideA) * (1.2 + rng() * 0.8),
      vy: Math.sin(sideA) * (1.2 + rng() * 0.8),
      vz: 2.0 + rng() * 0.8,
      life: 0,
      maxLife: 0.55,
      size: 2,
      color: 0xdcb854,
      kind: 'shell',
    },
    maxParticles,
  );
  // Gunpowder smoke puff
  pushParticle(
    particles,
    {
      x: x + dirX * 0.6,
      y: y + dirY * 0.6,
      z: 1.15,
      vx: dirX * 0.5 + (rng() - 0.5) * 0.4,
      vy: dirY * 0.5 + (rng() - 0.5) * 0.4,
      vz: 0.7,
      life: 0,
      maxLife: 0.48,
      size: 4.5,
      color: 0xa4a6a8,
      kind: 'smoke',
    },
    maxParticles,
  );
}

export function spawnAmbientParticle(
  particles: VfxParticle[],
  kind: 'ember' | 'smoke',
  x: number,
  y: number,
  maxParticles: number,
  rng: () => number = Math.random,
): void {
  pushParticle(
    particles,
    {
      x: x + (rng() - 0.5) * 0.35,
      y: y + (rng() - 0.5) * 0.35,
      z: kind === 'ember' ? 0.35 : 0.4,
      vx: (rng() - 0.5) * 0.45,
      vy: (rng() - 0.5) * 0.45,
      vz: kind === 'ember' ? 1.1 + rng() * 1.2 : 0.6 + rng() * 0.5,
      life: 0,
      maxLife: kind === 'ember' ? 0.7 + rng() * 0.5 : 0.85 + rng() * 0.45,
      size: kind === 'ember' ? 2 : 4,
      color: kind === 'ember' ? (rng() < 0.5 ? 0xffa030 : 0xffe066) : 0x7a8086,
      kind,
    },
    maxParticles,
  );
}

export function tickVfxParticles(particles: VfxParticle[], dt: number): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z = Math.max(0, p.z + p.vz * dt);
    if (p.kind === 'blood' || p.kind === 'glass' || p.kind === 'wood' || p.kind === 'shell') {
      p.vz -= 9.5 * dt;
      if (p.z <= 0) {
        p.vx *= 0.45;
        p.vy *= 0.45;
        p.vz = 0;
      }
    }
  }
}
