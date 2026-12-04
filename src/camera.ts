import type { Vec2 } from './types';
import { MathUtils } from './math';

/**
 * Scene resolution multiplier. 1 = old 480x270 scene (1 virtual px = 2 world units).
 * 2 = 960x540 scene (1 virtual px = 1 world unit), so every sprite drawn at 1 art px = 1 world unit
 * (the 64x64 hero, zombies, NPCs, the x2-density bakes) shows exactly as drawn. 1080p / 540 = 2, integer.
 */
export const SCENE_MUL = 2;

export class Camera {
  x: number = 0;
  y: number = 0;
  targetX: number = 0;
  targetY: number = 0;
  viewportWidth: number = 800;
  viewportHeight: number = 600;

  // Look-ahead offset toward mouse pointer
  lookAheadX: number = 0;
  lookAheadY: number = 0;
  maxLookAhead: number = 45;

  // True Low-Res Pixel Art resolution (~480x270 where 1 virtual px = 2x2 world units)
  pixelScale: number = 0.5 * SCENE_MUL;
  virtualWidth: number = 480 * SCENE_MUL;
  virtualHeight: number = 270 * SCENE_MUL;
  /**
   * Zoom without mixels: rather than scaling the art, show more or fewer virtual pixels
   * (each still exactly 2x2 world units), so the camera pulls back or leans in.
   */
  baseVirtualHeight = 270 * SCENE_MUL;

  // Smooth zoom & recoil kick
  zoom: number = 1.0;
  targetZoom: number = 1.0;
  private recoilX: number = 0;
  private recoilY: number = 0;

  // Screen shake — trauma-based (game-feel, A#15): summed sines thay vi
  // random tung khung (buzz nhu tinh), decay theo real-time. addShake CONG
  // DON trauma thay vi reset, bien do = trauma^2 * 12 world, offset snap
  // ve 0 khi nghi (khong rung du). A404: decay ti le T*(2,5 + 3T)/s + snap
  // o 0,03, de sung tu dong giu co can bang 0,2-0,6 thay vi ghim cap 1,0.
  trauma: number = 0;
  private shakeTime: number = 0;
  private currentShakeX: number = 0;
  private currentShakeY: number = 0;
  /**
   * What the integer-snapped scene is off from the true camera, in virtual pixels (-0.5..0.5).
   * The compositor shifts the upscaled frame by this so the world glides instead of stepping 1-2-1-2.
   */
  subX = 0;
  subY = 0;

  constructor(width: number, height: number) {
    this.resize(width, height);
  }

  resize(width: number, height: number) {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    // Strict 270p Kingdom Two Crowns-grade virtual vertical height (480x270 on 16:9)
    const aspect = this.viewportWidth / this.viewportHeight;
    this.virtualHeight = this.baseVirtualHeight;
    this.virtualWidth = Math.max(240 * SCENE_MUL, Math.round(this.virtualHeight * aspect));
  }

  snapTo(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.targetX = x;
    this.targetY = y;
    this.lookAheadX = 0;
    this.lookAheadY = 0;
  }

  setTarget(x: number, y: number, mouseX?: number, mouseY?: number) {
    if (mouseX !== undefined && mouseY !== undefined && this.viewportWidth > 0 && this.viewportHeight > 0) {
      const normX = MathUtils.clamp((mouseX / this.viewportWidth - 0.5) * 2, -1, 1);
      const normY = MathUtils.clamp((mouseY / this.viewportHeight - 0.5) * 2, -1, 1);
      this.lookAheadX = normX * this.maxLookAhead;
      this.lookAheadY = normY * this.maxLookAhead;
    }
    this.targetX = x + this.lookAheadX;
    this.targetY = y + this.lookAheadY;
  }

  /** intensity 2..9 nhu game goi (shakeScale da nhan o game.addShake). */
  addShake(intensity: number) {
    this.trauma = Math.min(1, this.trauma + intensity * 0.085);
  }

  applyRecoil(angle: number, strength: number) {
    this.recoilX -= Math.cos(angle) * strength;
    this.recoilY -= Math.sin(angle) * strength;
  }

  update(dt: number) {
    // Frame-rate independent exponential smoothing
    const smooth = 1 - Math.exp(-10 * dt);
    this.x = MathUtils.lerp(this.x, this.targetX, smooth);
    this.y = MathUtils.lerp(this.y, this.targetY, smooth);
    this.zoom = MathUtils.lerp(this.zoom, this.targetZoom, 1 - Math.exp(-8 * dt));
    const recDecay = Math.exp(-16 * dt);
    this.recoilX *= recDecay;
    this.recoilY *= recDecay;

    this.shakeTime += dt;
    if (this.trauma > 0) {
      // A404: decay TI LE voi trauma — dT/dt = -T*(2,5 + 3T). Decay hang so cu
      // (1,5/s) la he bang-bang: toc do cong < 1,5/s thi rung ~0, > 1,5/s thi
      // ghim cap 1,0, khong co muc giua. Decay ti le cho can bang T* = cong/decay:
      // sung truong 9,8 phat/s ~0,56, phun dau 18 phat/s ~0,44, luu dan ~0,45,
      // luc 5,2 phat/s ~0,27, sung may throttle ~0,19 — deu < 1,0 va van doc duoc.
      // Snap ve 0 duoi 0,03 (bien do chi 0,01 world, khong thay duoc) de rung
      // khong duoi exponential mai khong het.
      this.trauma = Math.max(0, this.trauma - dt * this.trauma * (2.5 + 3 * this.trauma));
      if (this.trauma < 0.03) this.trauma = 0;
      if (this.trauma <= 0) {
        this.currentShakeX = 0;
        this.currentShakeY = 0;
      } else {
        const amp = this.trauma * this.trauma * 12;
        const t = this.shakeTime;
        this.currentShakeX = (amp * (Math.sin(t * 47) + 0.6 * Math.sin(t * 31 + 1.7))) / 1.6;
        this.currentShakeY = (amp * (Math.sin(t * 39 + 0.9) + 0.6 * Math.sin(t * 53 + 2.4))) / 1.6;
      }
    }
  }

  applyTransform(ctx: CanvasRenderingContext2D) {
    ctx.save();
    // Rigid 0.5 world-to-virtual scale (1 virtual pixel = 2 world units -> ZERO fractional mixels!)
    const effScale = this.pixelScale * this.zoom;
    const camVX = (this.x - (this.currentShakeX + this.recoilX)) * effScale;
    const camVY = (this.y - (this.currentShakeY + this.recoilY)) * effScale;
    const camSnapX = Math.round(camVX);
    const camSnapY = Math.round(camVY);
    this.subX = camVX - camSnapX;
    this.subY = camVY - camSnapY;

    ctx.translate(Math.round(this.virtualWidth * 0.5) - camSnapX, Math.round(this.virtualHeight * 0.5) - camSnapY);
    ctx.scale(effScale, effScale);
  }

  /** Effective world-to-virtual-pixel scale (rigid 0.5 when zoom === 1) */
  getVirtualScale(): number {
    return this.pixelScale * this.zoom;
  }

  restoreTransform(ctx: CanvasRenderingContext2D) {
    ctx.restore();
  }

  screenToWorld(screenX: number, screenY: number): Vec2 {
    const vx = (screenX / this.viewportWidth) * this.virtualWidth;
    const vy = (screenY / this.viewportHeight) * this.virtualHeight;
    const sc = this.getVirtualScale();
    return {
      x: (vx - this.virtualWidth * 0.5) / sc + this.x,
      y: (vy - this.virtualHeight * 0.5) / sc + this.y,
    };
  }

  worldToScreen(worldX: number, worldY: number): Vec2 {
    const sc = this.getVirtualScale();
    const vx = (worldX - this.x) * sc + this.virtualWidth * 0.5;
    const vy = (worldY - this.y) * sc + this.virtualHeight * 0.5;
    return {
      x: (vx / this.virtualWidth) * this.viewportWidth,
      y: (vy / this.virtualHeight) * this.viewportHeight,
    };
  }

  isVisible(worldX: number, worldY: number, radius: number = 50): boolean {
    const sc = this.getVirtualScale();
    const halfW = (this.virtualWidth * 0.5) / sc;
    const halfH = (this.virtualHeight * 0.5) / sc;
    return (
      worldX >= this.x - halfW - radius &&
      worldX <= this.x + halfW + radius &&
      worldY >= this.y - halfH - radius &&
      worldY <= this.y + halfH + radius
    );
  }
}
