// PIXELLAB NINJA TRIAL — sprite swap for the code-drawn hero.
//
// The user asked to TRY the PixelLab sprite (ninja-hero, 64x64, 8
// directions) as the main character in-game. This is the FIRST time an
// AI-made image goes into the game, so the swap is a trial: flip
// USE_PIXELLAB_NINJA to false and the code-drawn ninja from
// MapScene.drawPlayer comes back (its body is kept intact behind the
// flag — only the ring/shadow part of drawPlayer runs in sprite mode).
//
// Known trial limits (by design, not bugs): the sprite's gi/scarf
// colours are FIXED (dark charcoal / red) — the shirt/accent colours
// picked at character creation do not show on the sprite; and the
// sprite is chibi-proportioned (big head), unlike the realistic rig.
//
// Source frames: ~/workspace/pixellab-ninja/character-animated/
//   Idle/animations/{walking|running|idle}/<direction>/frame_*.png
// Sheets built by ~/workspace/pixellab-ninja/build-sheets.py into
// public/assets/ninja-pixellab/ninja-{walk,run,idle}.png — one sheet
// per animation, 8 rows (one per direction) x N cols (frames).

/** One-line rollback: false = code-drawn ninja, true = PixelLab sprite. */
export const USE_PIXELLAB_NINJA = true;

/** Sheet row order — clockwise from screen-east (see ninjaDirIndex). */
export const NINJA_DIRS = [
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
  'north',
  'north-east',
] as const;
export type NinjaDir = (typeof NINJA_DIRS)[number];

export const NINJA_SHEETS = {
  walk: { key: 'ninja-walk', url: 'assets/ninja-pixellab/ninja-walk.png', frames: 6, cols: 6 },
  run: { key: 'ninja-run', url: 'assets/ninja-pixellab/ninja-run.png', frames: 8, cols: 8 },
  idle: { key: 'ninja-idle', url: 'assets/ninja-pixellab/ninja-idle.png', frames: 4, cols: 4 },
} as const;
export type NinjaAnim = keyof typeof NINJA_SHEETS;

/** Measured from the 144 source frames (PIL, median over all frames):
 * figure height 56px in a 64px cell, feet at y=58, x-centre 31.5.
 * The code-drawn ninja is 28 * PLAYER_DRAW_SCALE (1.3) = 36.4 scene
 * px tall, so the sprite scale is 36.4 / 56 = 0.65 and the origin
 * sits on the median foot line (58/64), so the feet land exactly
 * where the old ninja's feet were. */
export const NINJA_SCALE = 0.65;
export const NINJA_ORIGIN_X = 0.5;
export const NINJA_ORIGIN_Y = 58 / 64;

/** Idle breath: 200ms per frame (4 frames = 0.8s per breath). */
export const NINJA_IDLE_FRAME_SEC = 0.2;

/** World move vector (faceDir) -> sheet row. The iso projection
 * (worldToScreen) maps world (dx, dy) to screen ((dx-dy)*cos30,
 * (dx+dy)*sin30): screen-down (south, facing the camera) is world
 * (+1,+1), screen-right (east) is world (+1,-1). Sectors are 45 deg
 * wide, centred on the 8 compass points, so the sprite always shows
 * the direction closest to what the player sees on screen. */
export function ninjaDirIndex(faceX: number, faceY: number): number {
  // screen-space angle of the move vector (y down, like the canvas)
  const sx = (faceX - faceY) * Math.cos(Math.PI / 6);
  const sy = (faceX + faceY) * 0.5;
  const deg = (Math.atan2(sy, sx) * 180) / Math.PI; // -180..180, 0 = east
  const sector = Math.round(deg / 45); // -4..4
  return (((sector % 8) + 8) % 8); // 0 = east ... 7 = north-east
}

/** Frame column inside one animation. Walk/run follow walkPhase —
 * the same phase that swings the code-drawn legs, so the sprite's
 * feet stay in sync with the move speed (walk 11 rad/s = 95ms/frame,
 * run 15 rad/s = 52ms/frame); idle follows its own clock. */
export function ninjaFrameCol(anim: NinjaAnim, walkPhase: number, idleT: number): number {
  const frames = NINJA_SHEETS[anim].frames;
  if (anim === 'idle') return Math.floor(idleT / NINJA_IDLE_FRAME_SEC) % frames;
  const cycle = (((walkPhase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
  return Math.floor((cycle / (Math.PI * 2)) * frames) % frames;
}

/** Full spritesheet frame index for (anim, direction row, column). */
export function ninjaFrameIndex(anim: NinjaAnim, dirRow: number, col: number): number {
  return dirRow * NINJA_SHEETS[anim].cols + col;
}

/** Screen angle (radians, 0 = east, + = clockwise / y-down) of the
 * centre of a sprite row. Rows are 45 deg apart, clockwise from
 * screen-east (see NINJA_DIRS); normalised to (-PI, PI]. */
export function ninjaRowAngleRad(dirRow: number): number {
  let a = (((dirRow % 8) + 8) % 8) * (Math.PI / 4);
  if (a > Math.PI) a -= 2 * Math.PI;
  return a;
}

/** Slash-arc centre angle for a world facing vector, in sprite mode.
 * ROOT CAUSE of the "arc to the east while the sprite faced south"
 * eye-check (08:52): drawSlash used the CONTINUOUS screen angle of
 * faceDir, but the sprite shows only 8 discrete rows. The iso
 * projection compresses screen-y, so a world-diagonal facing sits at
 * 30 deg on screen while the sprite shows the 45 deg row — 15 deg
 * off (22.5 deg worst case over all joystick angles) — and with the
 * arc's +/-63 deg span its upper end swings up to head height on the
 * side, which reads as "east" in a still frame. Pinning the arc to
 * the row the sprite actually shows makes arc and sprite share one
 * source of truth for facing, so the arc is exactly in front of the
 * displayed sprite in all 8 directions. */
export function slashArcAngleRad(faceX: number, faceY: number): number {
  return ninjaRowAngleRad(ninjaDirIndex(faceX, faceY));
}
