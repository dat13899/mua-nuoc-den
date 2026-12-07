// WebGL 3D Batched City Mesh Builder (F4map-style) for Hanoi OSM + MS AI maps.
// Merges thousands of buildings, roads, landuse & railways into ~8 GPU draw calls
// with hardware Z-buffer, vertex-color AO, animated water shader, and 3D metro viaducts.

import * as THREE from 'three';
import type { GameMap, MapBuilding } from '../mapData';
import { polyBBox, polyCentroid } from '../iso';
import { insideAnyWater } from '../zombies';

export interface City3DBuildResult {
  group: THREE.Group;
  waterUniforms: { uTime: { value: number }; uSunDir: { value: THREE.Vector3 }; uNight: { value: number } };
  landmarks: { name: string; x: number; y: number; z: number; priority: number }[];
  lakeCenter: { x: number; z: number };
  stats: { buildings: number; triangles: number; drawCallsEst: number };
  /** Instantly hides/restores building bIdx in the batched GPU mesh for 3D interior cutaway. */
  setCutawayBuilding: (bIdx: number | null) => void;
}

class GeomBuilder {
  pos: number[] = [];
  norm: number[] = [];
  col: number[] = [];

  pushTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number,
    r: number, g: number, b: number,
    ra = r, ga = g, ba = b,
    rb = r, gb = g, bb = b,
    rc = r, gc = g, bc = b,
  ): void {
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.col.push(ra, ga, ba, rb, gb, bb, rc, gc, bc);
  }

  pushQuad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    rBot: number, gBot: number, bBot: number,
    rTop = rBot, gTop = gBot, bTop = bBot,
  ): void {
    // a,b = bottom; c,d = top (CCW)
    this.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, 0, 0, 0, rBot, gBot, bBot, rBot, gBot, bBot, rTop, gTop, bTop);
    this.pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz, 0, 0, 0, rBot, gBot, bBot, rTop, gTop, bTop, rTop, gTop, bTop);
  }

  toGeometry(): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geom.computeBoundingSphere();
    return geom;
  }
}

function hash01(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function buildingColors(b: MapBuilding, idx: number): { wall: [number, number, number]; roof: [number, number, number] } {
  const u = hash01(idx);
  // Crisp F4map architectural white palette (bright clean white roofs & walls, subtle glass tint on towers)
  if (b.h >= 20 || (b.cat === 'commercial' && b.h >= 14)) {
    return {
      wall: [0.88, 0.96, 0.97],
      roof: [0.92, 0.97, 0.98],
    };
  }
  if (b.cat === 'hospital') {
    return {
      wall: [0.94, 0.98, 0.96],
      roof: [0.90, 0.95, 0.96],
    };
  }
  const v = 0.96 + u * 0.04;
  return {
    wall: [0.97 * v, 0.97 * v, 0.98 * v],
    roof: [0.99 * v, 0.99 * v, 0.99 * v],
  };
}

function makeWaterShader(uniforms: City3DBuildResult['waterUniforms']): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uNight;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float microWave(vec2 p, float t) {
        float n1 = vnoise(p * 0.42 + vec2(t * 0.35, -t * 0.22));
        float n2 = vnoise(p * 0.95 + vec2(-t * 0.28, t * 0.41));
        float n3 = vnoise(p * 2.1 + vec2(t * 0.5, t * 0.3));
        return n1 * 0.5 + n2 * 0.33 + n3 * 0.17;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float h = microWave(p, uTime);
        float hx = microWave(p + vec2(0.25, 0.0), uTime) - h;
        float hz = microWave(p + vec2(0.0, 0.25), uTime) - h;
        vec3 n = normalize(vec3(-hx * 1.4, 1.0, -hz * 1.4));

        // Exact F4map slate-teal lake water tone
        vec3 dayDeep = vec3(0.32, 0.54, 0.64);
        vec3 dayLight = vec3(0.42, 0.64, 0.74);
        vec3 nightDeep = vec3(0.06, 0.13, 0.21);
        vec3 base = mix(mix(dayDeep, dayLight, h), nightDeep, uNight);

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 36.0) * (1.0 - uNight * 0.75);
        vec3 col = base + vec3(0.85, 0.94, 1.0) * (spec * 0.36);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function buildCity3D(map: GameMap): City3DBuildResult {
  const group = new THREE.Group();
  const landmarks: City3DBuildResult['landmarks'] = [];
  let totalTris = 0;

  // 1) Base ground plane (clean F4map light warm stone-grey ground)
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const b of map.buildings) {
    for (const [x, y] of b.poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minZ) minZ = y;
      if (y > maxZ) maxZ = y;
    }
  }
  const pad = 350;
  const gw = maxX - minX + pad * 2;
  const gh = maxZ - minZ + pad * 2;
  const groundGeo = new THREE.PlaneGeometry(gw, gh);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0xf4f2eb });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set((minX + maxX) * 0.5, 0, (minZ + maxZ) * 0.5);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 2) Batched Landuse polygons (parks, grass, football pitches with white markings, plazas)
  const luBuilder = new GeomBuilder();
  const pitchLineBuilder = new GeomBuilder();
  const luColors: Record<string, [number, number, number]> = {
    park: [0.58, 0.74, 0.38],
    grass: [0.64, 0.78, 0.44],
    pitch: [0.39, 0.57, 0.24],
    parking: [0.84, 0.83, 0.80],
    cemetery: [0.62, 0.72, 0.52],
    plaza: [0.90, 0.89, 0.85],
    construction: [0.84, 0.80, 0.72],
  };
  const addLineQuad = (
    builder: GeomBuilder,
    ax: number, az: number, bx: number, bz: number,
    halfW: number, y: number, r: number, g: number, b: number,
  ): void => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const nx = (-dz / len) * halfW, nz = (dx / len) * halfW;
    builder.pushQuad(
      ax + nx, y, az + nz,
      bx + nx, y, bz + nz,
      bx - nx, y, bz - nz,
      ax - nx, y, az - nz,
      0, 1, 0,
      r, g, b,
    );
  };

  for (const lu of map.landuse ?? []) {
    const pts = lu.poly;
    if (pts.length < 3) continue;
    const ring = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]
      ? pts.slice(0, -1)
      : pts;
    if (ring.length < 3) continue;
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, -y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    const [r, g, b] = luColors[lu.kind] ?? [0.62, 0.78, 0.46];
    const y = lu.kind === 'pitch' ? 0.045 : 0.03;
    for (const [i0, i1, i2] of tris) {
      const a = ring[i0], b2 = ring[i1], c = ring[i2];
      luBuilder.pushTri(a[0], y, a[1], b2[0], y, b2[1], c[0], y, c[1], 0, 1, 0, r, g, b);
    }
    if (lu.kind === 'pitch' && ring.length >= 4) {
      for (let i = 0; i < ring.length; i++) {
        const p1 = ring[i], p2 = ring[(i + 1) % ring.length];
        addLineQuad(pitchLineBuilder, p1[0], p1[1], p2[0], p2[1], 0.22, 0.07, 0.94, 0.96, 0.92);
      }
      const p0 = ring[0], p1 = ring[1], p2 = ring[2], p3 = ring[3];
      const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const mA = d01 >= d12 ? [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5] : [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
      const mB = d01 >= d12 ? [(p2[0] + p3[0]) * 0.5, (p2[1] + p3[1]) * 0.5] : [(p3[0] + p0[0]) * 0.5, (p3[1] + p0[1]) * 0.5];
      addLineQuad(pitchLineBuilder, mA[0], mA[1], mB[0], mB[1], 0.22, 0.07, 0.94, 0.96, 0.92);
      // Center circle
      const cx = (mA[0] + mB[0]) * 0.5, cz = (mA[1] + mB[1]) * 0.5;
      const rad = Math.min(d01, d12) * 0.16;
      const segs = 20;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        addLineQuad(
          pitchLineBuilder,
          cx + Math.cos(a0) * rad, cz + Math.sin(a0) * rad,
          cx + Math.cos(a1) * rad, cz + Math.sin(a1) * rad,
          0.2, 0.07, 0.94, 0.96, 0.92,
        );
      }
    }
  }
  if (luBuilder.pos.length > 0) {
    const m = new THREE.Mesh(
      luBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    m.receiveShadow = true;
    group.add(m);
    totalTris += luBuilder.pos.length / 9;
  }
  if (pitchLineBuilder.pos.length > 0) {
    const m = new THREE.Mesh(
      pitchLineBuilder.toGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    group.add(m);
  }

  // 3) Batched Roads (separated casing, asphalt & dashes with polygonOffset = ZERO Z-fighting!)
  const casingBuilder = new GeomBuilder();
  const roadBuilder = new GeomBuilder();
  const dashBuilder = new GeomBuilder();
  for (const r of map.roads) {
    const isMajor = r.type === 'primary' || r.type === 'secondary' || r.type === 'trunk' || r.type === 'tertiary';
    const isPath = r.type === 'footway' || r.type === 'path' || r.type === 'steps' || r.type === 'cycleway';
    const c = isPath ? 0.58 : isMajor ? 0.36 : 0.46;
    const halfW = Math.max(0.9, r.w * 0.5);
    const y = isMajor ? 0.16 : isPath ? 0.10 : 0.13;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      if (!isPath) {
        addLineQuad(casingBuilder, ax, az, bx, bz, halfW + 0.75, 0.07, 0.98, 0.98, 0.97);
      }
      addLineQuad(roadBuilder, ax, az, bx, bz, halfW, y, c, c + 0.015, c + 0.03);
      if (isMajor) {
        const dx = bx - ax, dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len > 4) {
          const steps = Math.max(1, Math.floor(len / 7));
          for (let s = 0; s < steps; s++) {
            const t0 = (s + 0.2) / steps;
            const t1 = (s + 0.65) / steps;
            addLineQuad(dashBuilder, ax + dx * t0, az + dz * t0, ax + dx * t1, az + dz * t1, 0.14, y + 0.05, 0.98, 0.98, 0.96);
          }
        }
      }
    }
    // Joint cap discs (placed 1.5cm below road quad with upward CCW winding)
    const yDisc = y - 0.015;
    for (let i = 0; i < r.pts.length; i++) {
      const [jx, jz] = r.pts[i];
      const segs = 8;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        roadBuilder.pushTri(
          jx, yDisc, jz,
          jx + Math.cos(a1) * halfW, yDisc, jz + Math.sin(a1) * halfW,
          jx + Math.cos(a0) * halfW, yDisc, jz + Math.sin(a0) * halfW,
          0, 1, 0,
          c, c + 0.015, c + 0.03,
        );
      }
    }
  }
  if (casingBuilder.pos.length > 0) {
    const casingMesh = new THREE.Mesh(
      casingBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
      }),
    );
    casingMesh.receiveShadow = true;
    group.add(casingMesh);
  }
  if (roadBuilder.pos.length > 0) {
    const roadMesh = new THREE.Mesh(
      roadBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
    totalTris += roadBuilder.pos.length / 9;
  }
  if (dashBuilder.pos.length > 0) {
    const dashMesh = new THREE.Mesh(
      dashBuilder.toGeometry(),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    group.add(dashMesh);
  }

  // 4) Animated WebGL Water Shader + 3D Grassy Islands inside water holes!
  const waterUniforms: City3DBuildResult['waterUniforms'] = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    uNight: { value: 0 },
  };
  const waterMat = makeWaterShader(waterUniforms);
  const islandBuilder = new GeomBuilder();
  let lakeCenter = { x: 0, z: 0 };
  let biggestWaterArea = 0;

  for (const w of map.water) {
    const pts = w.poly;
    if (pts.length < 3) continue;
    const ring = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]
      ? pts.slice(0, -1)
      : pts;
    if (ring.length < 3) continue;
    const bb = polyBBox(ring);
    const approxArea = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
    if (approxArea > biggestWaterArea && approxArea < 600000) {
      biggestWaterArea = approxArea;
      const c = polyCentroid(ring);
      lakeCenter = { x: c.x, z: c.y };
    }
    const shape = new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, -y)));
    if (w.holes) {
      for (const hPoly of w.holes) {
        const hr = hPoly[0][0] === hPoly[hPoly.length - 1][0] && hPoly[0][1] === hPoly[hPoly.length - 1][1]
          ? hPoly.slice(0, -1)
          : hPoly;
        if (hr.length < 3) continue;
        shape.holes.push(new THREE.Path(hr.map(([x, y]) => new THREE.Vector2(x, -y))));
        // Build lush 3D island with concrete embankment
        const hc = hr.map(([x, y]) => new THREE.Vector2(x, -y));
        const hTris = THREE.ShapeUtils.triangulateShape(hc, []);
        for (const [i0, i1, i2] of hTris) {
          const a = hr[i0], b2 = hr[i1], c = hr[i2];
          islandBuilder.pushTri(a[0], 0.45, a[1], b2[0], 0.45, b2[1], c[0], 0.45, c[1], 0, 1, 0, 0.56, 0.72, 0.38);
        }
        for (let i = 0; i < hr.length; i++) {
          const [x1, z1] = hr[i];
          const [x2, z2] = hr[(i + 1) % hr.length];
          const dx = x2 - x1, dz = z2 - z1;
          const len = Math.hypot(dx, dz) || 1;
          islandBuilder.pushQuad(x1, 0.0, z1, x2, 0.0, z2, x2, 0.45, z2, x1, 0.45, z1, dz / len, 0, -dx / len, 0.62, 0.64, 0.62, 0.74, 0.75, 0.72);
        }
      }
    }
    const wGeo = new THREE.ShapeGeometry(shape);
    wGeo.rotateX(-Math.PI / 2);
    const wMesh = new THREE.Mesh(wGeo, waterMat);
    wMesh.position.y = 0.06;
    group.add(wMesh);
    if (w.name) {
      const c = polyCentroid(ring);
      landmarks.push({ name: w.name === 'Hố Đống Đa' ? 'Hồ Hoàng Cầu' : w.name, x: c.x, y: 2.0, z: c.y, priority: 100 });
    }
  }
  if (islandBuilder.pos.length > 0) {
    const islandMesh = new THREE.Mesh(
      islandBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    islandMesh.receiveShadow = true;
    group.add(islandMesh);
  }

  // 5) Batched 3D Buildings (1 single GPU mesh for ALL 3,000–11,000 buildings!)
  const bldBuilder = new GeomBuilder();
  const bldRanges = new Map<number, { start: number; count: number }>();
  const seenNames = new Set<string>();
  for (let bIdx = 0; bIdx < map.buildings.length; bIdx++) {
    const b = map.buildings[bIdx];
    const raw = b.poly;
    const ring = raw.length > 1 && raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1]
      ? raw.slice(0, -1)
      : raw;
    if (ring.length < 3) continue;
    const startVert = bldBuilder.pos.length / 3;

    // Real 3D height! Cap extreme outliers at 55m so skyscrapers look majestic without clipping camera
    const h = Math.max(3.0, Math.min(55.0, b.h));
    const { wall, roof } = buildingColors(b, bIdx);

    // Compute winding for exact outward wall normals
    let signedArea = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      signedArea += x1 * z2 - x2 * z1;
    }
    const wSign = signedArea >= 0 ? 1 : -1;

    // Extrude walls with subtle vertical AO (darker near ground, crisp white near roof)
    const ao = 0.88;
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const nx = (wSign * dz) / len;
      const nz = (-wSign * dx) / len;
      // CCW outward winding: (x2->x1) x (+Y) = (+dz, 0, -dx) matches outward normal for wSign > 0
      if (wSign > 0) {
        bldBuilder.pushQuad(
          x2, 0, z2, x1, 0, z1, x1, h, z1, x2, h, z2,
          nx, 0, nz,
          wall[0] * ao, wall[1] * ao, wall[2] * ao,
          wall[0], wall[1], wall[2],
        );
      } else {
        bldBuilder.pushQuad(
          x1, 0, z1, x2, 0, z2, x2, h, z2, x1, h, z1,
          nx, 0, nz,
          wall[0] * ao, wall[1] * ao, wall[2] * ao,
          wall[0], wall[1], wall[2],
        );
      }
    }

    // Triangulate roof (handles concave / L-shaped / U-shaped complexes perfectly)
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, -y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    for (const [i0, i1, i2] of tris) {
      const p0 = ring[i0], p1 = ring[i1], p2 = ring[i2];
      // Ensure upward-facing winding (+Y)
      const ux = p1[0] - p0[0], uz = p1[1] - p0[1];
      const vx = p2[0] - p0[0], vz = p2[1] - p0[1];
      const crossY = uz * vx - ux * vz;
      if (crossY >= 0) {
        bldBuilder.pushTri(p0[0], h, p0[1], p1[0], h, p1[1], p2[0], h, p2[1], 0, 1, 0, roof[0], roof[1], roof[2]);
      } else {
        bldBuilder.pushTri(p0[0], h, p0[1], p2[0], h, p2[1], p1[0], h, p1[1], 0, 1, 0, roof[0], roof[1], roof[2]);
      }
    }

    // Record vertex slice for instant O(1) 3D interior cutaway
    const endVert = bldBuilder.pos.length / 3;
    bldRanges.set(bIdx, { start: startVert, count: endVert - startVert });

    // Collect named landmark labels (PeakView Tower, Geleximco, CT2/CT3, Ga Thái Hà, Bệnh viện...)
    if (b.name && !seenNames.has(b.name)) {
      const bb = polyBBox(ring);
      const span = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY);
      if (span >= 14 || h >= 12 || b.cat !== 'house') {
        seenNames.add(b.name);
        const c = polyCentroid(ring);
        landmarks.push({ name: b.name, x: c.x, y: h + 3.0, z: c.y, priority: h + span * 0.4 });
      }
    }
  }

  const bldGeo = bldBuilder.toGeometry();
  const bldPosAttr = bldGeo.getAttribute('position') as THREE.BufferAttribute;
  const origPosArr = new Float32Array(bldPosAttr.array as Float32Array);
  let activeCutaway: number | null = null;

  const setCutawayBuilding = (bIdx: number | null): void => {
    if (bIdx === activeCutaway) return;
    const arr = bldPosAttr.array as Float32Array;
    if (activeCutaway !== null) {
      const prev = bldRanges.get(activeCutaway);
      if (prev) {
        const s = prev.start * 3;
        const e = (prev.start + prev.count) * 3;
        for (let i = s; i < e; i++) arr[i] = origPosArr[i];
      }
    }
    activeCutaway = bIdx;
    if (activeCutaway !== null) {
      const next = bldRanges.get(activeCutaway);
      if (next) {
        const s = next.start * 3;
        const e = (next.start + next.count) * 3;
        // Collapse exterior vertices slightly below ground so interior cutaway is 100% unobstructed
        for (let i = s; i < e; i += 3) arr[i + 1] = -2.0;
      }
    }
    bldPosAttr.needsUpdate = true;
  };

  const bldMesh = new THREE.Mesh(
    bldGeo,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
    }),
  );
  bldMesh.castShadow = true;
  bldMesh.receiveShadow = true;
  group.add(bldMesh);
  totalTris += bldBuilder.pos.length / 9;

  // 6) 3D Elevated Metro Viaducts (Cát Linh – Hà Đông!) + Surface Railways
  const railBuilder = new GeomBuilder();
  const pierPositions: [number, number][] = [];
  for (const rw of map.railways ?? []) {
    const elev = Boolean(rw.elevated);
    const yBot = elev ? 5.6 : 0.12;
    const yTop = elev ? 6.6 : 0.22;
    const halfW = elev ? 2.4 : 1.5;
    let distAcc = 0;
    for (let i = 0; i < rw.pts.length - 1; i++) {
      const [ax, az] = rw.pts[i];
      const [bx, bz] = rw.pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const nx = -dz / len, nz = dx / len;
      const lx1 = ax + nx * halfW, lz1 = az + nz * halfW;
      const rx1 = ax - nx * halfW, rz1 = az - nz * halfW;
      const lx2 = bx + nx * halfW, lz2 = bz + nz * halfW;
      const rx2 = bx - nx * halfW, rz2 = bz - nz * halfW;

      const cTop = elev ? 0.78 : 0.42;
      const cSide = elev ? 0.64 : 0.34;
      // Deck top
      railBuilder.pushQuad(lx1, yTop, lz1, lx2, yTop, lz2, rx2, yTop, rz2, rx1, yTop, rz1, 0, 1, 0, cTop, cTop + 0.01, cTop + 0.02);
      if (elev) {
        // Viaduct side walls
        railBuilder.pushQuad(lx1, yBot, lz1, lx2, yBot, lz2, lx2, yTop + 0.6, lz2, lx1, yTop + 0.6, lz1, nx, 0, nz, cSide, cSide, cSide + 0.02);
        railBuilder.pushQuad(rx2, yBot, rz2, rx1, yBot, rz1, rx1, yTop + 0.6, rz1, rx2, yTop + 0.6, rz2, -nx, 0, -nz, cSide, cSide, cSide + 0.02);
        // Support piers every 26m
        distAcc += len;
        if (distAcc >= 26) {
          distAcc = 0;
          pierPositions.push([(ax + bx) * 0.5, (az + bz) * 0.5]);
        }
      }
      // Twin dark steel rails on top
      for (const off of [-0.72, 0.72]) {
        addLineQuad(
          railBuilder,
          ax + nx * off, az + nz * off,
          bx + nx * off, bz + nz * off,
          0.12, yTop + 0.06, 0.26, 0.28, 0.32,
        );
      }
    }
  }
  if (railBuilder.pos.length > 0) {
    const railMesh = new THREE.Mesh(
      railBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    group.add(railMesh);
    totalTris += railBuilder.pos.length / 9;
  }
  if (pierPositions.length > 0) {
    const pierGeo = new THREE.BoxGeometry(1.6, 5.8, 1.6);
    const pierMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a2 });
    const piers = new THREE.InstancedMesh(pierGeo, pierMat, pierPositions.length);
    piers.castShadow = true;
    const dummy = new THREE.Object3D();
    pierPositions.forEach(([px, pz], i) => {
      dummy.position.set(px, 2.9, pz);
      dummy.updateMatrix();
      piers.setMatrixAt(i, dummy.matrix);
    });
    group.add(piers);
  }

  // 7) Instanced 3D Trees scattered in parks & along lakefronts (2 draw calls total!)
  const treeSpots: [number, number, number][] = [];
  for (const lu of map.landuse ?? []) {
    if (lu.kind !== 'park' && lu.kind !== 'grass') continue;
    const bb = polyBBox(lu.poly);
    const cx = (bb.minX + bb.maxX) * 0.5;
    const cz = (bb.minY + bb.maxY) * 0.5;
    const count = Math.min(18, Math.max(2, Math.floor(((bb.maxX - bb.minX) * (bb.maxY - bb.minY)) / 420)));
    for (let k = 0; k < count && treeSpots.length < 450; k++) {
      const tx = cx + (hash01(treeSpots.length * 3 + 1) - 0.5) * (bb.maxX - bb.minX) * 0.72;
      const tz = cz + (hash01(treeSpots.length * 3 + 2) - 0.5) * (bb.maxY - bb.minY) * 0.72;
      if (insideAnyWater(map, tx, tz)) continue;
      const scale = 0.75 + hash01(treeSpots.length * 3 + 3) * 0.65;
      treeSpots.push([tx, tz, scale]);
    }
  }
  if (treeSpots.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.6, 5);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b513c });
    const canopyGeo = new THREE.DodecahedronGeometry(2.1, 0);
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0x4c7a38 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpots.length);
    canopies.castShadow = true;
    const dummy = new THREE.Object3D();
    treeSpots.forEach(([tx, tz, sc], i) => {
      dummy.position.set(tx, 1.3 * sc, tz);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(tx, 3.6 * sc, tz);
      dummy.scale.set(sc, sc * 0.85, sc);
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);
    });
    group.add(trunks, canopies);
  }

  // Sort landmarks by prominence
  landmarks.sort((a, b) => b.priority - a.priority);

  return {
    group,
    waterUniforms,
    landmarks: landmarks.slice(0, 28),
    lakeCenter,
    stats: {
      buildings: map.buildings.length,
      triangles: Math.round(totalTris),
      drawCallsEst: group.children.length,
    },
    setCutawayBuilding,
  };
}
