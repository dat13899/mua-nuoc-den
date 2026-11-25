export interface GridEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
}

export class SpatialGrid<T extends GridEntity> {
  cellSize: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
  private cells: T[][];
  private activeCellIndices: number[] = [];

  constructor(width: number, height: number, cellSize: number = 100) {
    this.width = width;
    this.height = height;
    this.cellSize = cellSize;
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(height / cellSize);
    const total = this.cols * this.rows;
    this.cells = new Array<T[]>(total);
    for (let i = 0; i < total; i++) {
      this.cells[i] = [];
    }
  }

  clear() {
    for (let i = 0; i < this.activeCellIndices.length; i++) {
      this.cells[this.activeCellIndices[i]].length = 0;
    }
    this.activeCellIndices.length = 0;
  }

  insert(entity: T) {
    const col = Math.floor(entity.x / this.cellSize);
    const row = Math.floor(entity.y / this.cellSize);

    if (col >= 0 && col < this.cols && row >= 0 && row < this.rows) {
      const key = row * this.cols + col;
      const bucket = this.cells[key];
      if (bucket.length === 0) {
        this.activeCellIndices.push(key);
      }
      bucket.push(entity);
    }
  }

  queryInto(x: number, y: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const minCol = Math.max(0, Math.floor((x - radius) / this.cellSize));
    const maxCol = Math.min(this.cols - 1, Math.floor((x + radius) / this.cellSize));
    const minRow = Math.max(0, Math.floor((y - radius) / this.cellSize));
    const maxRow = Math.min(this.rows - 1, Math.floor((y + radius) / this.cellSize));

    for (let r = minRow; r <= maxRow; r++) {
      const rowOffset = r * this.cols;
      for (let c = minCol; c <= maxCol; c++) {
        const bucket = this.cells[rowOffset + c];
        const len = bucket.length;
        for (let i = 0; i < len; i++) {
          out.push(bucket[i]);
        }
      }
    }
    return out;
  }

  query(x: number, y: number, radius: number): T[] {
    return this.queryInto(x, y, radius, []);
  }
}
