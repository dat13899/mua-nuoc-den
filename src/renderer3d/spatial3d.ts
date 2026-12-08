// Spatial index 3D (refactor S1) — pure module, no DOM, no three.js,
// no Math.random, để node-check được như loot3d.ts / clothing3d.ts.
//
// Tổng quát hóa mẫu grid nhà đã có sẵn trong main3d.ts (BLD_CELL = 25,
// bldGrid: Map<string, number[]>, buildSpatialGrid / nearbyBuildingIds /
// hitBuildingFast) thành 1 index dùng chung cho mọi loại entity.
// Key ô là chuỗi `${gx},${gz}` như bldGrid hiện tại (v1 giữ nguyên để
// hành vi giống hệt; tối ưu key số là việc follow-up, không làm ở đây).
//
// Nguyên tắc (plan §3.1):
//  - Index chỉ lưu `id → ô` + tọa độ thật của id; dữ liệu thật vẫn nằm
//    trong mảng/store cũ của caller.
//  - queryRadius / forEachNear trả về ứng viên ĐÃ lọc chính xác bằng
//    khoảng cách thật (Math.hypot <= r) — caller không cần lọc lại,
//    khác với bldGrid cũ chỉ trả ứng viên theo ô.
//  - update là no-op nếu entity vẫn cùng ô (tránh churn hash khi
//    zombie đứng yên / di chuyển trong 1 ô).
//  - Mỗi loại entity dùng 1 instance riêng (nhà / zombie / vật tương
//    tác / loot) để query khỏi phải lọc theo kind — S1 chỉ tạo module,
//    instance được tạo ở S2/S3, chưa nối vào game (dead code có chủ ý).
//
// Cell size đề xuất khi tạo instance: 25m (khớp BLD_CELL sẵn có, 1
// convention duy nhất). Căn cứ: tầm nhìn zombie ngày 28m → query 3×3
// ô phủ 75m; bán kính tương tác ≤5.5m → 1 ô là đủ; bán kính tiếng
// động lớn nhất 130m (trực thăng) → queryRadius tự mở rộng số ô theo
// ceil(r / 25).

export interface SpatialIndex {
  readonly cellSize: number;
  insert(id: number, x: number, z: number): void;
  /** No-op nếu entity vẫn cùng ô (chỉ cập nhật tọa độ đã lưu). */
  update(id: number, nx: number, nz: number): void;
  remove(id: number): void;
  clear(): void;
  /** Mọi id trong hình tròn (x, z, r), đã lọc chính xác bằng khoảng
   *  cách thật; out tái dùng để không alloc mỗi frame. */
  queryRadius(x: number, z: number, r: number, out?: number[]): number[];
  /** Mọi id trong ô chứa (x, z). Không có out → trả mảng mới (caller
   *  sửa thoải mái); có out → ghi vào out và trả chính nó (caller
   *  chỉ dùng đồng bộ, lần query sau ghi đè — như queryRadius). */
  queryCell(x: number, z: number, out?: number[]): number[];
  /** Duyệt id gần (x, z, r), dừng sớm khi fn trả false. */
  forEachNear(x: number, z: number, r: number, fn: (id: number) => boolean): void;
}

interface Entry {
  x: number;
  z: number;
  key: string;
}

export function createSpatialIndex(cellSize: number): SpatialIndex {
  if (!Number.isFinite(cellSize) || cellSize <= 0) {
    throw new Error(`createSpatialIndex: cellSize phải > 0, nhận ${cellSize}`);
  }
  // Ô -> danh sách id (thứ tự chèn); id -> tọa độ + key ô hiện tại.
  const cells = new Map<string, number[]>();
  const entries = new Map<number, Entry>();

  const cellKey = (x: number, z: number): string =>
    `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`;

  const addToCell = (key: string, id: number): void => {
    let list = cells.get(key);
    if (!list) {
      list = [];
      cells.set(key, list);
    }
    list.push(id);
  };

  const removeFromCell = (key: string, id: number): void => {
    const list = cells.get(key);
    if (!list) return;
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    if (list.length === 0) cells.delete(key);
  };

  const insertEntry = (id: number, x: number, z: number): void => {
    // Chèn lại id đã có = dời nó tới vị trí mới (ngữ nghĩa update).
    const prev = entries.get(id);
    if (prev) removeFromCell(prev.key, id);
    const key = cellKey(x, z);
    entries.set(id, { x, z, key });
    addToCell(key, id);
  };

  // Các ô mà hình tròn (x, z, r) chạm tới, duyệt theo hàng để thứ tự
  // kết quả ổn định (deterministic) giữa các lần gọi.
  // Q16: scratch tái dùng — tránh alloc 1 object mỗi query. Caller
  // destructure ngay sau khi gọi nên giá trị đã copy vào local,
  // gọi lồng nhau (fn trong forEachNear gọi queryRadius) vẫn an toàn.
  const rangeScratch = { gx0: 0, gx1: 0, gz0: 0, gz1: 0 };
  const cellRange = (x: number, z: number, r: number): { gx0: number; gx1: number; gz0: number; gz1: number } => {
    rangeScratch.gx0 = Math.floor((x - r) / cellSize);
    rangeScratch.gx1 = Math.floor((x + r) / cellSize);
    rangeScratch.gz0 = Math.floor((z - r) / cellSize);
    rangeScratch.gz1 = Math.floor((z + r) / cellSize);
    return rangeScratch;
  };

  // Scratch tái dùng cho bản copy mỗi ô trong forEachNear (Q16): fn có
  // thể remove/insert trong lúc duyệt nên vẫn cần copy từng ô, nhưng
  // copy vào mảng tái dùng thay vì alloc mới mỗi ô. Depth guard: fn
  // gọi lồng forEachNear trên cùng index thì lần lồng dùng copy mới
  // để không phá bản copy của lần ngoài đang duyệt dở.
  const nearCopyScratch: number[] = [];
  let forEachDepth = 0;

  return {
    cellSize,

    insert(id: number, x: number, z: number): void {
      insertEntry(id, x, z);
    },

    update(id: number, nx: number, nz: number): void {
      const prev = entries.get(id);
      // Chưa từng insert thì update = insert (đỡ phải phân biệt ở caller).
      if (!prev) {
        insertEntry(id, nx, nz);
        return;
      }
      const key = cellKey(nx, nz);
      prev.x = nx;
      prev.z = nz;
      if (key === prev.key) return; // cùng ô: no-op, không churn hash
      removeFromCell(prev.key, id);
      prev.key = key;
      addToCell(key, id);
    },

    remove(id: number): void {
      const prev = entries.get(id);
      if (!prev) return;
      entries.delete(id);
      removeFromCell(prev.key, id);
    },

    clear(): void {
      cells.clear();
      entries.clear();
    },

    queryRadius(x: number, z: number, r: number, out?: number[]): number[] {
      const res = out ?? [];
      res.length = 0;
      if (!(r >= 0)) return res;
      const { gx0, gx1, gz0, gz1 } = cellRange(x, z, r);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const list = cells.get(`${gx},${gz}`);
          if (!list) continue;
          for (const id of list) {
            const e = entries.get(id)!;
            if (Math.hypot(e.x - x, e.z - z) <= r) res.push(id);
          }
        }
      }
      return res;
    },

    queryCell(x: number, z: number, out?: number[]): number[] {
      const list = cells.get(cellKey(x, z));
      if (out) {
        out.length = 0;
        if (list) for (let i = 0; i < list.length; i++) out.push(list[i]);
        return out;
      }
      return list ? [...list] : [];
    },

    forEachNear(x: number, z: number, r: number, fn: (id: number) => boolean): void {
      if (!(r >= 0)) return;
      const { gx0, gx1, gz0, gz1 } = cellRange(x, z, r);
      forEachDepth++;
      try {
        for (let gx = gx0; gx <= gx1; gx++) {
          for (let gz = gz0; gz <= gz1; gz++) {
            const list = cells.get(`${gx},${gz}`);
            if (!list) continue;
            // Copy: fn có thể remove/insert trong lúc duyệt.
            const copy = forEachDepth === 1 ? nearCopyScratch : [...list];
            if (forEachDepth === 1) {
              copy.length = 0;
              for (let i = 0; i < list.length; i++) copy.push(list[i]);
            }
            for (const id of copy) {
              const e = entries.get(id);
              if (!e) continue;
              if (Math.hypot(e.x - x, e.z - z) <= r) {
                if (fn(id) === false) return;
              }
            }
          }
        }
      } finally {
        forEachDepth--;
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Building index (refactor S2) — nhà là DIỆN TÍCH, không phải điểm.
//
// Khác với SpatialIndex ở trên (1 id = 1 điểm = 1 ô), mỗi nhà được chèn
// vào MỌI ô mà bbox của nó chạm tới — đúng như bldGrid cũ trong main3d.ts
// (buildSpatialGrid duyệt bbox rồi push i vào từng ô). Vì vậy index điểm
// KHÔNG thể chứa nhà mà giữ nguyên ngữ nghĩa: nhà to có tâm ở ô khác vẫn
// phải trúng hitBuildingFast khi đứng trong nhà. BuildingIndex này là code
// cũ dời nguyên sang đây (cùng cell 25m, cùng key ô `${gx},${gz}`, cùng
// thứ tự duyệt gx-ngoài/gy-trong + id tăng dần) — chỉ đổi chỗ ở, không đổi
// ngữ nghĩa. Bẫy đã kiểm: thứ tự trả về của queryNearby phải khớp Set cũ
// (ô duyệt theo gx rồi gy, id nào gặp trước đứng trước), vì caller như
// isPlayerBlocked duyệt theo thứ tự đó để quyết định va chạm.
// ---------------------------------------------------------------------------

/** Bbox của 1 nhà, đúng shape polyBBox() trong ../iso trả về. */
export interface BuildingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface BuildingIndex {
  readonly cellSize: number;
  /** Mọi id nhà trong ô chứa (x, z), theo thứ tự chèn (id tăng dần).
   *  Không có out → trả mảng mới; có out → ghi vào out và trả chính
   *  nó (caller chỉ dùng đồng bộ, lần query sau ghi đè). */
  queryCell(x: number, z: number, out?: number[]): number[];
  /** Mọi id nhà trong (2r+1)² ô quanh ô chứa (x, z), khử trùng, thứ tự
   *  ổn định như nearbyBuildingIds cũ (gx ngoài, gy trong). Không có
   *  out → trả mảng mới; có out → ghi vào out và trả chính nó. */
  queryNearby(x: number, z: number, r?: number, out?: number[]): number[];
}

export function createBuildingIndex(cellSize: number, boxes: BuildingBox[]): BuildingIndex {
  if (!Number.isFinite(cellSize) || cellSize <= 0) {
    throw new Error(`createBuildingIndex: cellSize phải > 0, nhận ${cellSize}`);
  }
  const cells = new Map<string, number[]>();
  for (let i = 0; i < boxes.length; i++) {
    const bb = boxes[i];
    for (let gx = Math.floor(bb.minX / cellSize); gx <= Math.floor(bb.maxX / cellSize); gx++) {
      for (let gy = Math.floor(bb.minY / cellSize); gy <= Math.floor(bb.maxY / cellSize); gy++) {
        const k = `${gx},${gy}`;
        let list = cells.get(k);
        if (!list) {
          list = [];
          cells.set(k, list);
        }
        list.push(i);
      }
    }
  }

  // Scratch Set tái dùng cho khử trùng trong queryNearby (Q16): queryNearby
  // đồng bộ, không callback nên không gọi lồng được — Set tái dùng
  // an toàn, tránh alloc 1 Set + 1 mảng mỗi lần gọi (đường nóng:
  // isPlayerBlocked / isZombieBlocked gọi mỗi frame).
  const nearSetScratch = new Set<number>();

  return {
    cellSize,

    queryCell(x: number, z: number, out?: number[]): number[] {
      const list = cells.get(`${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`);
      if (out) {
        out.length = 0;
        if (list) for (let i = 0; i < list.length; i++) out.push(list[i]);
        return out;
      }
      return list ? [...list] : [];
    },

    queryNearby(x: number, z: number, r = 1, out?: number[]): number[] {
      const gx0 = Math.floor(x / cellSize);
      const gy0 = Math.floor(z / cellSize);
      nearSetScratch.clear();
      for (let gx = gx0 - r; gx <= gx0 + r; gx++) {
        for (let gy = gy0 - r; gy <= gy0 + r; gy++) {
          const list = cells.get(`${gx},${gy}`);
          if (list) for (let i = 0; i < list.length; i++) nearSetScratch.add(list[i]);
        }
      }
      if (out) {
        out.length = 0;
        for (const id of nearSetScratch) out.push(id);
        return out;
      }
      return [...nearSetScratch];
    },
  };
}
