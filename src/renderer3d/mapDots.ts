// Zombie dots on the 3D map view (M): pure projection math, kept free
// of DOM so node checks can run it with a real THREE camera.
// main3d.ts applies the returned positions to the pooled .z-dot divs
// (one per zombie slot, MAX_ZOMBIES) once per frame while the map is
// open. A dot is visible only for a LIVING zombie inside the camera
// frustum — same 1.05 NDC margin the landmark labels use — so dead
// zombies (corpses on the ground) and zombies off-screen get no dot.
import * as THREE from 'three';

export interface MapDotSource { x: number; z: number; alive: boolean; }
export interface MapDot { visible: boolean; sx: number; sy: number; }

const _v = new THREE.Vector3();

/** Project `count` map sources to screen pixels. Slots past the end
 *  of `sources` (unspawned), dead/closed sources and sources outside
 *  the frustum (including behind the camera) come back invisible.
 *  Zombie dots and supply-drop crate dots share this projection —
 *  only the colour differs (red zombie, yellow crate). */
export function projectDots(
  sources: readonly (MapDotSource | undefined)[],
  count: number,
  camera: THREE.Camera,
  w: number, h: number,
): MapDot[] {
  const out: MapDot[] = [];
  for (let i = 0; i < count; i++) {
    const zb = sources[i];
    if (!zb || !zb.alive) { out.push({ visible: false, sx: 0, sy: 0 }); continue; }
    _v.set(zb.x, 1, zb.z).project(camera);
    if (_v.z > 1 || Math.abs(_v.x) > 1.05 || Math.abs(_v.y) > 1.05) { out.push({ visible: false, sx: 0, sy: 0 }); continue; }
    out.push({ visible: true, sx: (_v.x * 0.5 + 0.5) * w, sy: (-_v.y * 0.5 + 0.5) * h });
  }
  return out;
}

/** Project `count` zombie slots to screen pixels. Slots past the end
 *  of `zombies` (unspawned), dead zombies and zombies outside the
 *  frustum (including behind the camera) come back invisible. */
export function projectZombieDots(
  zombies: readonly (MapDotSource | undefined)[],
  count: number,
  camera: THREE.Camera,
  w: number, h: number,
): MapDot[] {
  return projectDots(zombies, count, camera, w, h);
}
