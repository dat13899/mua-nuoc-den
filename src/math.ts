export interface SegmentHit {
  hit: boolean;
  t: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
}

export class MathUtils {
  static distance(x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
  }

  static distanceSq(x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
  }

  static angle(x1: number, y1: number, x2: number, y2: number): number {
    return Math.atan2(y2 - y1, x2 - x1);
  }

  static clamp(val: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, val));
  }

  static lerp(start: number, end: number, t: number): number {
    return start + (end - start) * t;
  }

  static randomRange(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  /**
   * Circle vs Rectangle collision & push out resolution using Minimum Translation Vector (MTV)
   */
  static resolveCircleRect(
    circle: { x: number; y: number; radius: number },
    rect: { x: number; y: number; width: number; height: number }
  ): boolean {
    const closestX = this.clamp(circle.x, rect.x, rect.x + rect.width);
    const closestY = this.clamp(circle.y, rect.y, rect.y + rect.height);

    const distX = circle.x - closestX;
    const distY = circle.y - closestY;
    const distSq = distX * distX + distY * distY;

    if (distSq < circle.radius * circle.radius) {
      if (distSq < 0.00001) {
        // Center is inside or exactly on edge: compute MTV toward nearest rect boundary
        const penLeft = circle.x - rect.x;
        const penRight = rect.x + rect.width - circle.x;
        const penTop = circle.y - rect.y;
        const penBottom = rect.y + rect.height - circle.y;
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);

        if (minPen === penLeft) circle.x = rect.x - circle.radius;
        else if (minPen === penRight) circle.x = rect.x + rect.width + circle.radius;
        else if (minPen === penTop) circle.y = rect.y - circle.radius;
        else circle.y = rect.y + rect.height + circle.radius;
        return true;
      }

      const dist = Math.sqrt(distSq);
      const overlap = circle.radius - dist;
      circle.x += (distX / dist) * overlap;
      circle.y += (distY / dist) * overlap;
      return true;
    }
    return false;
  }

  /**
   * Dynamic Circle vs Static Circle (only pushes entity c1 out of static obstacle c2)
   */
  static resolveCircleStaticCircle(
    moving: { x: number; y: number; radius: number },
    staticCircle: { x: number; y: number; radius: number }
  ): boolean {
    const dx = moving.x - staticCircle.x;
    const dy = moving.y - staticCircle.y;
    const distSq = dx * dx + dy * dy;
    const minDist = moving.radius + staticCircle.radius;

    if (distSq < minDist * minDist) {
      if (distSq < 0.0001) {
        moving.x = staticCircle.x + minDist;
        return true;
      }
      const dist = Math.sqrt(distSq);
      const overlap = minDist - dist;
      moving.x += (dx / dist) * overlap;
      moving.y += (dy / dist) * overlap;
      return true;
    }
    return false;
  }

  /**
   * Dynamic Circle vs Dynamic Circle collision & symmetric push out
   */
  static resolveCircleCircle(
    c1: { x: number; y: number; radius: number },
    c2: { x: number; y: number; radius: number }
  ): boolean {
    const dx = c2.x - c1.x;
    const dy = c2.y - c1.y;
    const distSq = dx * dx + dy * dy;
    const minDist = c1.radius + c2.radius;

    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const overlap = (minDist - dist) * 0.5;
      const nx = dx / dist;
      const ny = dy / dist;

      c1.x -= nx * overlap;
      c1.y -= ny * overlap;
      c2.x += nx * overlap;
      c2.y += ny * overlap;
      return true;
    }
    return false;
  }

  /**
   * Swept segment vs Axis-Aligned Rectangle (slab method) - prevents high-speed bullet tunneling
   */
  static segmentIntersectsRect(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    rx: number,
    ry: number,
    rw: number,
    rh: number
  ): SegmentHit | null {
    const dx = x2 - x1;
    const dy = y2 - y1;

    let tmin = 0;
    let tmax = 1;
    let hitNx = 0;
    let hitNy = 0;

    // X slab
    if (Math.abs(dx) < 1e-8) {
      if (x1 < rx || x1 > rx + rw) return null;
    } else {
      const invD = 1 / dx;
      let t1 = (rx - x1) * invD;
      let t2 = (rx + rw - x1) * invD;
      let nx = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        nx = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitNx = nx;
        hitNy = 0;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    // Y slab
    if (Math.abs(dy) < 1e-8) {
      if (y1 < ry || y1 > ry + rh) return null;
    } else {
      const invD = 1 / dy;
      let t1 = (ry - y1) * invD;
      let t2 = (ry + rh - y1) * invD;
      let ny = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        ny = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitNx = 0;
        hitNy = ny;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }

    if (tmin >= 0 && tmin <= 1) {
      return {
        hit: true,
        t: tmin,
        x: x1 + dx * tmin,
        y: y1 + dy * tmin,
        nx: hitNx,
        ny: hitNy,
      };
    }

    return null;
  }

  /**
   * Swept segment vs Circle - prevents bullets skipping past thin/fast zombies
   */
  static segmentIntersectsCircle(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    cx: number,
    cy: number,
    r: number
  ): SegmentHit | null {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const fx = x1 - cx;
    const fy = y1 - cy;

    const a = dx * dx + dy * dy;
    if (a < 1e-8) {
      if (fx * fx + fy * fy <= r * r) {
        return { hit: true, t: 0, x: x1, y: y1, nx: 0, ny: 0 };
      }
      return null;
    }

    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;

    if (c <= 0) {
      // Segment starts inside circle
      return { hit: true, t: 0, x: x1, y: y1, nx: 0, ny: 0 };
    }

    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return null;

    const sqrtDisc = Math.sqrt(discriminant);
    const t = (-b - sqrtDisc) / (2 * a);

    if (t >= 0 && t <= 1) {
      const hx = x1 + dx * t;
      const hy = y1 + dy * t;
      const len = Math.hypot(hx - cx, hy - cy) || 1;
      return {
        hit: true,
        t,
        x: hx,
        y: hy,
        nx: (hx - cx) / len,
        ny: (hy - cy) / len,
      };
    }

    return null;
  }

  static pointInRect(px: number, py: number, rx: number, ry: number, rw: number, rh: number): boolean {
    return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
  }

  static pointInCircle(px: number, py: number, cx: number, cy: number, radius: number): boolean {
    return (px - cx) * (px - cx) + (py - cy) * (py - cy) <= radius * radius;
  }
}
