// Pack B — Living 3D Hanoi World:
// Wildlife (Rabbits & Deer), Allied NPC Colony Companions, 1972 Wartime Bunkers (Knox Serum),
// and Dynamic 3D Helicopter Meta Event.

import * as THREE from 'three';
import type { GameMap } from '../mapData';
import { insideAnyWater } from '../zombies';

export interface Animal3D {
  kind: 'rabbit' | 'deer';
  x: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  alive: boolean;
  phase: number;
}

export interface AllyNPC3D {
  name: string;
  x: number;
  z: number;
  yaw: number;
  recruited: boolean;
  shootCd: number;
  mesh: THREE.Group;
}

export interface Bunker3D {
  name: string;
  x: number;
  z: number;
  looted: boolean;
  mesh: THREE.Group;
}

export class LivingWorld3D {
  public animals: Animal3D[] = [];
  public npcs: AllyNPC3D[] = [];
  public bunkers: Bunker3D[] = [];

  private rabbitMesh: THREE.InstancedMesh;
  private deerMesh: THREE.InstancedMesh;
  private worldGroup = new THREE.Group();
  private heliGroup: THREE.Group;
  private heliRotor: THREE.Mesh;
  public heliActive = false;
  private heliT = 0;
  private heliStartX = 0;
  private heliStartZ = 0;
  /** loop2-radio: trực thăng sâu — thời lượng bay + bán kính ồn theo
   *  lần trigger (mặc định giữ như cũ 16s / 95m). */
  private heliDurationSec = 16;
  private heliNoiseRadius = 95;
  private dummy = new THREE.Object3D();

  private readonly MAX_RABBITS = 18;
  private readonly MAX_DEER = 10;

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.worldGroup);

    const rGeo = new THREE.BoxGeometry(0.45, 0.36, 0.6);
    const rMat = new THREE.MeshLambertMaterial({ color: 0xb89c78 });
    this.rabbitMesh = new THREE.InstancedMesh(rGeo, rMat, this.MAX_RABBITS);
    this.rabbitMesh.castShadow = true;
    this.scene.add(this.rabbitMesh);

    const dGeo = new THREE.BoxGeometry(0.68, 1.05, 1.45);
    const dMat = new THREE.MeshLambertMaterial({ color: 0x9c6b3c });
    this.deerMesh = new THREE.InstancedMesh(dGeo, dMat, this.MAX_DEER);
    this.deerMesh.castShadow = true;
    this.scene.add(this.deerMesh);

    // 3D Helicopter Event Mesh
    this.heliGroup = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.0, 6.2),
      new THREE.MeshLambertMaterial({ color: 0x3b4d3b }),
    );
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.7, 4.6),
      new THREE.MeshLambertMaterial({ color: 0x2f3e2f }),
    );
    tail.position.set(0, 0.3, -4.8);
    this.heliRotor = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.14, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x1a1c1e }),
    );
    this.heliRotor.position.set(0, 1.35, 0);
    const spot = new THREE.PointLight(0xfff4c2, 24, 55);
    spot.position.set(0, -2.5, 1.5);
    this.heliGroup.add(hull, tail, this.heliRotor, spot);
    this.heliGroup.visible = false;
    this.scene.add(this.heliGroup);
  }

  spawnForMap(
    map: GameMap,
    playerX: number,
    playerZ: number,
    hitBuilding: (x: number, z: number) => boolean,
  ): void {
    this.clear();

    // 1) Wildlife: rabbits & deer in parks / outskirts
    for (let i = 0; i < this.MAX_RABBITS + this.MAX_DEER; i++) {
      const r = map.roads[(i * 31 + 11) % map.roads.length];
      const pt = r.pts[0];
      const ox = pt[0] + ((i % 2 === 0 ? 1 : -1) * 6);
      const oz = pt[1] + ((i % 3 === 0 ? 1 : -1) * 6);
      if (insideAnyWater(map, ox, oz) || hitBuilding(ox, oz)) continue;
      const isDeer = i >= this.MAX_RABBITS;
      this.animals.push({
        kind: isDeer ? 'deer' : 'rabbit',
        x: ox, z: oz,
        vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2,
        hp: isDeer ? 45 : 18, alive: true, phase: i * 1.1,
      });
    }

    // 2) 3 Allied NPC Survivors (Colony Companions!)
    const npcNames = ['Anh Minh (Cựu chiến binh)', 'Chị Lan (Y tá Bạch Mai)', 'Hùng (Thợ máy Đống Đa)'];
    for (let i = 0; i < npcNames.length; i++) {
      const r = map.roads[(i * 47 + 5) % map.roads.length];
      const pt = r.pts[0];
      let nx = pt[0], nz = pt[1];
      if (i === 0) {
        // Place 1 companion fairly close to spawn (~22-40m) so player meets them quickly!
        for (const rd of map.roads) {
          const d = Math.hypot(rd.pts[0][0] - playerX, rd.pts[0][1] - playerZ);
          if (d > 18 && d < 42 && !hitBuilding(rd.pts[0][0], rd.pts[0][1]) && !insideAnyWater(map, rd.pts[0][0], rd.pts[0][1])) {
            nx = rd.pts[0][0]; nz = rd.pts[0][1]; break;
          }
        }
      }
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.36, 0.82, 5, 8),
        new THREE.MeshLambertMaterial({ color: 0x2ecc71 }),
      );
      body.position.y = 0.85;
      body.castShadow = true;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 8, 8),
        new THREE.MeshLambertMaterial({ color: 0xf0cfa8 }),
      );
      head.position.y = 1.62;
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.52, 0.72, 18),
        new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.18;
      g.add(body, head, halo);
      g.position.set(nx, 0, nz);
      this.worldGroup.add(g);
      this.npcs.push({ name: npcNames[i], x: nx, z: nz, yaw: 0, recruited: false, shootCd: 0, mesh: g });
    }

    // 3) 3 Modern 2026 Hanoi Civil Defense Bunkers (hold Knox-26 Serum!)
    const bunkerNames = ['Hầm phòng thủ dân sự — Khu A', 'Hầm phòng thủ dân sự — Khu B', 'Hầm phòng thủ dân sự — Khu C'];
    for (let i = 0; i < 3; i++) {
      const r = map.roads[(i * 83 + 29) % map.roads.length];
      const pt = r.pts[0];
      const bx = pt[0] + 2.5, bz = pt[1] + 2.5;
      const g = new THREE.Group();
      const dome = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.25, 3.2),
        new THREE.MeshLambertMaterial({ color: 0x6c7274 }),
      );
      dome.position.y = 0.65;
      dome.castShadow = true;
      const hatch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.75, 0.25, 12),
        new THREE.MeshLambertMaterial({ color: 0xd49b38 }),
      );
      hatch.position.y = 1.35;
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf7d37a, transparent: true, opacity: 0.35 }),
      );
      beacon.position.y = 5.0;
      g.add(dome, hatch, beacon);
      g.position.set(bx, 0.1, bz);
      this.worldGroup.add(g);
      this.bunkers.push({ name: bunkerNames[i], x: bx, z: bz, looted: false, mesh: g });
    }
  }

  triggerHelicopter(playerX: number, playerZ: number, opts?: { durationSec?: number; noiseRadius?: number }): void {
    this.heliActive = true;
    this.heliT = 0;
    this.heliStartX = playerX - 180;
    this.heliStartZ = playerZ - 90;
    this.heliDurationSec = opts?.durationSec ?? 16;
    this.heliNoiseRadius = opts?.noiseRadius ?? 95;
    this.heliGroup.visible = true;
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    map: GameMap,
    hitBuilding: (x: number, z: number) => boolean,
    findNearestZombie: (x: number, z: number, maxD: number) => { x: number; z: number; hit: (dmg: number) => void } | null,
    spawnTracer: (ax: number, az: number, bx: number, bz: number) => void,
    alertZombies: (x: number, z: number, r: number) => void,
  ): void {
    // 1) Update Wildlife (flee from player)
    let rIdx = 0, dIdx = 0;
    for (const a of this.animals) {
      if (!a.alive) continue;
      const dx = a.x - playerX, dz = a.z - playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 16) {
        const sp = a.kind === 'deer' ? 7.5 : 5.5;
        a.vx = (dx / (dist || 1)) * sp;
        a.vz = (dz / (dist || 1)) * sp;
      } else if (Math.random() < dt * 0.5) {
        const ang = Math.random() * Math.PI * 2;
        a.vx = Math.cos(ang) * 1.4;
        a.vz = Math.sin(ang) * 1.4;
      }
      const nx = a.x + a.vx * dt, nz = a.z + a.vz * dt;
      if (!hitBuilding(nx, nz) && !insideAnyWater(map, nx, nz)) {
        a.x = nx; a.z = nz;
      } else {
        a.vx = -a.vx; a.vz = -a.vz;
      }
      const bob = Math.abs(Math.sin(elapsed * 7 + a.phase)) * 0.12;
      this.dummy.position.set(a.x, (a.kind === 'deer' ? 0.6 : 0.28) + bob, a.z);
      this.dummy.rotation.set(0, Math.atan2(a.vx, a.vz), 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      if (a.kind === 'rabbit' && rIdx < this.MAX_RABBITS) {
        this.rabbitMesh.setMatrixAt(rIdx++, this.dummy.matrix);
      } else if (a.kind === 'deer' && dIdx < this.MAX_DEER) {
        this.deerMesh.setMatrixAt(dIdx++, this.dummy.matrix);
      }
    }
    this.dummy.position.set(0, -50, 0);
    this.dummy.scale.setScalar(0.01);
    this.dummy.updateMatrix();
    while (rIdx < this.MAX_RABBITS) this.rabbitMesh.setMatrixAt(rIdx++, this.dummy.matrix);
    while (dIdx < this.MAX_DEER) this.deerMesh.setMatrixAt(dIdx++, this.dummy.matrix);
    this.rabbitMesh.instanceMatrix.needsUpdate = true;
    this.deerMesh.instanceMatrix.needsUpdate = true;

    // 2) Update Allied NPCs (follow player & shoot nearby zombies!)
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.shootCd > 0) n.shootCd -= dt;
      if (n.recruited) {
        const tx = playerX + Math.cos(i * 2.1) * 3.2;
        const tz = playerZ + Math.sin(i * 2.1) * 3.2;
        const dx = tx - n.x, dz = tz - n.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.2) {
          const sp = Math.min(8.0, d * 2.2);
          const nx = n.x + (dx / d) * sp * dt;
          const nz = n.z + (dz / d) * sp * dt;
          if (!hitBuilding(nx, nz) && !insideAnyWater(map, nx, nz)) {
            n.x = nx; n.z = nz;
            n.yaw = Math.atan2(dx, dz);
          }
        }
        if (n.shootCd <= 0) {
          const zTarget = findNearestZombie(n.x, n.z, 22);
          if (zTarget) {
            n.shootCd = 0.85;
            n.yaw = Math.atan2(zTarget.x - n.x, zTarget.z - n.z);
            spawnTracer(n.x, n.z, zTarget.x, zTarget.z);
            zTarget.hit(32);
          }
        }
        n.mesh.position.set(n.x, 0, n.z);
        n.mesh.rotation.y = n.yaw;
      }
    }

    // 3) Update 3D Helicopter Flyover
    if (this.heliActive) {
      this.heliT += dt;
      const hx = this.heliStartX + this.heliT * 26;
      const hz = this.heliStartZ + this.heliT * 12;
      this.heliGroup.position.set(hx, 26 + Math.sin(elapsed * 2) * 1.2, hz);
      this.heliGroup.rotation.y = Math.atan2(26, 12);
      this.heliRotor.rotation.y += dt * 32;
      if (Math.floor(this.heliT * 2) !== Math.floor((this.heliT - dt) * 2)) {
        alertZombies(hx, hz, this.heliNoiseRadius);
      }
      if (this.heliT > this.heliDurationSec) {
        this.heliActive = false;
        this.heliGroup.visible = false;
      }
    }
  }

  hitAnimalNear(x: number, z: number, radius: number, dmg: number): 'rabbit' | 'deer' | null {
    for (const a of this.animals) {
      if (!a.alive) continue;
      if (Math.hypot(a.x - x, a.z - z) <= radius) {
        a.hp -= dmg;
        if (a.hp <= 0) {
          a.alive = false;
          return a.kind;
        }
      }
    }
    return null;
  }

  clear(): void {
    while (this.worldGroup.children.length > 0) this.worldGroup.remove(this.worldGroup.children[0]);
    this.animals = [];
    this.npcs = [];
    this.bunkers = [];
    this.heliActive = false;
    this.heliGroup.visible = false;
  }
}
