// 3D Drivable Hanoi Vehicles (Cars & Motorbikes) for the WebGL 3D Survival Game.

import * as THREE from 'three';
import type { GameMap } from '../mapData';
import { insideAnyWater } from '../zombies';

export interface Vehicle3D {
  id: number;
  kind: 'car' | 'motorbike';
  name: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  fuel: number;
  maxFuel: number;
  group: THREE.Group;
  headlight: THREE.SpotLight | null;
}

const CAR_COLORS = [0x3b6ea5, 0xc0392b, 0x2c3e50, 0xd4ac0d, 0x2e7d52, 0xe8ecee];
const BIKE_COLORS = [0xb03a2e, 0x1f618d, 0x273746, 0x1e8449, 0xd68910];

function buildCarMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.72, 4.1),
    new THREE.MeshLambertMaterial({ color: colorHex }),
  );
  body.position.y = 0.64;
  body.castShadow = true;
  body.receiveShadow = true;

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.68, 0.62, 2.0),
    new THREE.MeshLambertMaterial({ color: 0x26323e }),
  );
  cabin.position.set(0, 1.24, -0.15);
  cabin.castShadow = true;

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.1, 1.88),
    new THREE.MeshLambertMaterial({ color: colorHex }),
  );
  roof.position.set(0, 1.56, -0.15);

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1a1c1e });
  for (const [wx, wz] of [[-0.95, 1.25], [0.95, 1.25], [-0.95, -1.25], [0.95, -1.25]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.34, wz);
    g.add(w);
  }
  // Headlight glow blocks
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff4b8 });
  for (const hx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), hlMat);
    hl.position.set(hx, 0.7, 2.06);
    g.add(hl);
  }
  g.add(body, cabin, roof);
  return g;
}

function buildMotorbikeMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.56, 1.85),
    new THREE.MeshLambertMaterial({ color: colorHex }),
  );
  frame.position.y = 0.64;
  frame.castShadow = true;
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.18, 0.78),
    new THREE.MeshLambertMaterial({ color: 0x222222 }),
  );
  seat.position.set(0, 0.96, -0.2);
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.1, 0.12),
    new THREE.MeshLambertMaterial({ color: 0x888c90 }),
  );
  handle.position.set(0, 1.12, 0.56);
  const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.14, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1a1c1e });
  for (const wz of [0.68, -0.68]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(0, 0.3, wz);
    g.add(w);
  }
  g.add(frame, seat, handle);
  return g;
}

export class Vehicle3DManager {
  public vehicles: Vehicle3D[] = [];
  private container = new THREE.Group();

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.container);
  }

  spawnForMap(
    map: GameMap,
    playerX: number,
    playerZ: number,
    hitBuilding: (x: number, z: number) => boolean,
  ): void {
    this.clear();
    let id = 0;

    // Guarantee 1 motorbike + 1 car near spawn so the player can test driving immediately!
    const tryAdd = (x: number, z: number, yaw: number, kind: 'car' | 'motorbike'): boolean => {
      if (insideAnyWater(map, x, z) || hitBuilding(x, z)) return false;
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 10)) return false;
      const col = kind === 'car' ? CAR_COLORS[id % CAR_COLORS.length] : BIKE_COLORS[id % BIKE_COLORS.length];
      const group = kind === 'car' ? buildCarMesh(col) : buildMotorbikeMesh(col);
      group.position.set(x, 0.14, z);
      group.rotation.y = yaw;
      this.container.add(group);
      this.vehicles.push({
        id: id++,
        kind,
        name: kind === 'car' ? 'Ô tô VinFast VF' : 'Xe máy Honda SH',
        x,
        z,
        yaw,
        speed: 0,
        fuel: kind === 'car' ? 65 : 80,
        maxFuel: 100,
        group,
        headlight: null,
      });
      return true;
    };

    // Place starter motorbike right near spawn (6-18m away) so player sees it immediately!
    let placedStarter = false;
    for (const r of map.roads) {
      if (r.w < 6 || r.pts.length < 2) continue;
      for (let pi = 0; pi < r.pts.length - 1; pi++) {
        const [ax, az] = r.pts[pi];
        const [bx, bz] = r.pts[pi + 1];
        const d = Math.hypot(ax - playerX, az - playerZ);
        if (d > 5 && d < 22) {
          const yaw = Math.atan2(bx - ax, bz - az);
          if (tryAdd(ax, az, yaw, 'motorbike')) { placedStarter = true; break; }
        }
      }
      if (placedStarter) break;
    }
    if (!placedStarter) {
      tryAdd(playerX + 4.5, playerZ + 3.5, 0.5, 'motorbike');
    }

    // Scatter 20 cars & motorbikes across major roads
    for (let i = 0; i < map.roads.length && this.vehicles.length < 22; i += Math.max(1, Math.floor(map.roads.length / 26))) {
      const r = map.roads[i];
      if (r.w < 6 || r.pts.length < 2) continue;
      const [ax, az] = r.pts[0];
      const [bx, bz] = r.pts[1];
      const yaw = Math.atan2(bx - ax, bz - az);
      tryAdd(ax, az, yaw, this.vehicles.length % 2 === 0 ? 'car' : 'motorbike');
    }
  }

  findNearest(x: number, z: number, maxDist = 4.2): Vehicle3D | null {
    let best: Vehicle3D | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  clear(): void {
    while (this.container.children.length > 0) {
      const c = this.container.children[0];
      this.container.remove(c);
    }
    this.vehicles = [];
  }
}
