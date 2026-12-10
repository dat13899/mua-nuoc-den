// Lưới đều (uniform grid) dùng chung cho các check node — tăng tốc các
// helper brute-force (khoảng cách tới nhà/đường, điểm trong nhà) mà
// KHÔNG đổi kết quả: grid chỉ lọc ứng viên, phép đo hình học y hệt
// bản brute-force (công thức distToSegment/pointInPoly copy y hệt
// src/iso.ts). JS thuần, không import three, không DOM, không esbuild —
// import trực tiếp bằng node (`import ... from './check-spatial.mjs'`).
//
// Tính đúng (grid trả về SUPERSET ứng viên, phép đo chính xác như cũ):
// - inAnyBuilding: nhà được index theo mọi ô mà bbox của nó phủ; điểm
//   chỉ có thể nằm trong nhà có bbox chứa điểm, nên chỉ cần thử các
//   nhà trong ô chứa điểm.
// - distToBuildingEdge: tìm min qua các vòng ô mở rộng; dừng khi
//   best <= k * cell (mọi cạnh ngoài vòng k đều xa hơn best).
// - segmentsNear: đoạn được index theo mọi ô mà bbox của nó phủ; mọi
//   đoạn trong bán kính r đều có điểm nằm trong các ô của vùng
//   [x-r, x+r] x [z-r, z+r] nên đều được trả về.
// - minSegClearance: min (dist - w/2) qua các vòng mở rộng; dừng khi
//   best + maxW/2 <= k * cell (đoạn ngoài vòng không thể cải thiện best).

/** distance from a point to a segment (world coords, meters) — y hệt src/iso.ts */
export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** ray-casting point-in-polygon (world coords) — y hệt src/iso.ts */
export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

const cellKey = (cx, cz) => `${cx},${cz}`;

/**
 * Index nhà theo mọi ô mà bbox của nhà phủ (cell mặc định 50m).
 * Trả về { cell, cells: Map<key, number[]>, minCx, maxCx, minCz, maxCz }.
 * buildings: [{ poly: [[x, z], ...] }, ...]
 */
export function buildBuildingGrid(buildings, cell = 50) {
  const cells = new Map();
  let minCx = Infinity, maxCx = -Infinity, minCz = Infinity, maxCz = -Infinity;
  for (let bi = 0; bi < buildings.length; bi++) {
    let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
    for (const [x, z] of buildings[bi].poly) {
      if (x < bx0) bx0 = x;
      if (z < bz0) bz0 = z;
      if (x > bx1) bx1 = x;
      if (z > bz1) bz1 = z;
    }
    const c0x = Math.floor(bx0 / cell), c1x = Math.floor(bx1 / cell);
    const c0z = Math.floor(bz0 / cell), c1z = Math.floor(bz1 / cell);
    if (c0x < minCx) minCx = c0x;
    if (c1x > maxCx) maxCx = c1x;
    if (c0z < minCz) minCz = c0z;
    if (c1z > maxCz) maxCz = c1z;
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const k = cellKey(cx, cz);
        const arr = cells.get(k);
        if (arr) arr.push(bi);
        else cells.set(k, [bi]);
      }
    }
  }
  if (buildings.length === 0) { minCx = 0; maxCx = -1; minCz = 0; maxCz = -1; }
  return { cell, cells, minCx, maxCx, minCz, maxCz };
}

/**
 * Index đoạn đường theo mọi ô mà bbox của đoạn phủ.
 * segments: [{ x1, z1, x2, z2, w }, ...]
 */
export function buildSegmentGrid(segments, cell = 50) {
  const cells = new Map();
  let minCx = Infinity, maxCx = -Infinity, minCz = Infinity, maxCz = -Infinity;
  for (let si = 0; si < segments.length; si++) {
    const s = segments[si];
    const bx0 = Math.min(s.x1, s.x2), bx1 = Math.max(s.x1, s.x2);
    const bz0 = Math.min(s.z1, s.z2), bz1 = Math.max(s.z1, s.z2);
    const c0x = Math.floor(bx0 / cell), c1x = Math.floor(bx1 / cell);
    const c0z = Math.floor(bz0 / cell), c1z = Math.floor(bz1 / cell);
    if (c0x < minCx) minCx = c0x;
    if (c1x > maxCx) maxCx = c1x;
    if (c0z < minCz) minCz = c0z;
    if (c1z > maxCz) maxCz = c1z;
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const k = cellKey(cx, cz);
        const arr = cells.get(k);
        if (arr) arr.push(si);
        else cells.set(k, [si]);
      }
    }
  }
  if (segments.length === 0) { minCx = 0; maxCx = -1; minCz = 0; maxCz = -1; }
  return { cell, cells, minCx, maxCx, minCz, maxCz };
}

/** Điểm có nằm trong nhà nào không — y hệt brute-force qua mọi đa giác. */
export function inAnyBuildingIndexed(grid, buildings, x, z) {
  const arr = grid.cells.get(cellKey(Math.floor(x / grid.cell), Math.floor(z / grid.cell)));
  if (!arr) return false;
  for (const bi of arr) if (pointInPoly(x, z, buildings[bi].poly)) return true;
  return false;
}

// Vòng xa nhất có thể chứa item (giới hạn để không lặp vô hạn khi
// best giữ Infinity vì map không có item nào gần).
const maxRingFor = (grid, cx, cz) => Math.max(
  Math.abs(cx - grid.minCx), Math.abs(cx - grid.maxCx),
  Math.abs(cz - grid.minCz), Math.abs(cz - grid.maxCz),
);

/**
 * Khoảng cách tới mép nhà gần nhất — y hệt brute-force qua mọi cạnh.
 * Vòng k = các ô cách ô chứa điểm đúng k theo Chebyshev; điểm gần nhất
 * của vòng k cách điểm truy vấn ít nhất (k-1)*cell (k>=1), nên sau khi
 * xử lý xong vòng k mà best <= k*cell thì vòng xa hơn không thể cải
 * thiện best (chỉ có thể bằng — min không đổi) -> dừng. Vòng 0 luôn
 * được xử lý; nếu không có nhà nào thì best giữ Infinity như bản cũ.
 */
export function distToBuildingEdgeIndexed(grid, buildings, x, z) {
  const { cell } = grid;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const maxRing = maxRingFor(grid, cx, cz);
  let best = Infinity;
  const seen = new Set();
  for (let k = 0; k <= maxRing; k++) {
    for (let dx = -k; dx <= k; dx++) {
      for (let dz = -k; dz <= k; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
        const arr = grid.cells.get(cellKey(cx + dx, cz + dz));
        if (!arr) continue;
        for (const bi of arr) {
          if (seen.has(bi)) continue;
          seen.add(bi);
          const ring = buildings[bi].poly;
          for (let i = 0; i < ring.length; i++) {
            const [x1, z1] = ring[i];
            const [x2, z2] = ring[(i + 1) % ring.length];
            const d = distToSegment(x, z, x1, z1, x2, z2);
            if (d < best) best = d;
          }
        }
      }
    }
    if (best <= k * cell) break;
  }
  return best;
}

/** Chỉ số các đoạn có bbox trong bán kính r quanh điểm (superset chính xác). */
export function segmentsNear(grid, x, z, r) {
  const { cell } = grid;
  const c0x = Math.floor((x - r) / cell), c1x = Math.floor((x + r) / cell);
  const c0z = Math.floor((z - r) / cell), c1z = Math.floor((z + r) / cell);
  const out = new Set();
  for (let cx = c0x; cx <= c1x; cx++) {
    for (let cz = c0z; cz <= c1z; cz++) {
      const arr = grid.cells.get(cellKey(cx, cz));
      if (arr) for (const si of arr) out.add(si);
    }
  }
  return [...out];
}

/**
 * min (distToSegment - w/2) trên mọi đoạn — y hệt brute-force.
 * Vòng k: đoạn ngoài vòng k có dist >= (k-1)*cell (k>=1) nên
 * (dist - w/2) >= (k-1)*cell - maxW/2; dừng sau vòng k khi
 * best + maxW/2 <= k*cell vì đoạn xa hơn không thể cải thiện best.
 */
export function minSegClearanceIndexed(grid, segments, x, z, maxW) {
  const { cell } = grid;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const maxRing = maxRingFor(grid, cx, cz);
  let best = Infinity;
  const seen = new Set();
  for (let k = 0; k <= maxRing; k++) {
    for (let dx = -k; dx <= k; dx++) {
      for (let dz = -k; dz <= k; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
        const arr = grid.cells.get(cellKey(cx + dx, cz + dz));
        if (!arr) continue;
        for (const si of arr) {
          if (seen.has(si)) continue;
          seen.add(si);
          const s = segments[si];
          const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2) - s.w / 2;
          if (d < best) best = d;
        }
      }
    }
    if (best + maxW / 2 <= k * cell) break;
  }
  return best;
}

/**
 * Khoảng cách tới đoạn đường gần nhất (không trừ w/2) — y hệt
 * brute-force. Dừng sau vòng k khi best <= k*cell.
 */
export function minSegDistIndexed(grid, segments, x, z) {
  const { cell } = grid;
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
  const maxRing = maxRingFor(grid, cx, cz);
  let best = Infinity;
  const seen = new Set();
  for (let k = 0; k <= maxRing; k++) {
    for (let dx = -k; dx <= k; dx++) {
      for (let dz = -k; dz <= k; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
        const arr = grid.cells.get(cellKey(cx + dx, cz + dz));
        if (!arr) continue;
        for (const si of arr) {
          if (seen.has(si)) continue;
          seen.add(si);
          const s = segments[si];
          const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2);
          if (d < best) best = d;
        }
      }
    }
    if (best <= k * cell) break;
  }
  return best;
}
