import { MapId } from './types';

interface ActiveWave {
  screenX: number;
  screenY: number;
  radiusPx: number;
  maxRadiusPx: number;
  strength: number;
  life: number;
  maxLife: number;
}

const VERTEX_SHADER_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_scene;
uniform vec2 u_resolution;
uniform vec2 u_camWorldPos;
uniform vec2 u_viewportWorldSize;
uniform float u_time;
uniform float u_aberration;
uniform vec2 u_subpixel;
uniform float u_bulletTime;
uniform vec3 u_fogColor;
uniform float u_fogDensity;
uniform float u_fog;
uniform float u_night;
uniform float u_vivid;
uniform float u_bloom;
uniform vec4 u_waves[6];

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

float fbm2(vec2 p) {
  float v = 0.0;
  v += 0.62 * vnoise(p);
  v += 0.38 * vnoise(p * 2.07 + vec2(17.1, -9.4));
  return v;
}

vec3 sampleBright(vec2 uv) {
  vec3 c = texture(u_scene, clamp(uv, vec2(0.002), vec2(0.998))).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float mask = smoothstep(0.64, 0.96, lum);
  return c * mask;
}

float bayer4(vec2 fragCoord) {
  int x = int(mod(fragCoord.x, 4.0));
  int y = int(mod(fragCoord.y, 4.0));
  int idx = y * 4 + x;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}

void main() {
  vec2 sceneSize = vec2(textureSize(u_scene, 0));
  // Sub-pixel camera: slide the nearest-sampled frame by the camera's leftover fraction of a texel
  vec2 uv = v_uv + u_subpixel / sceneSize;
  vec2 aspect = vec2(u_resolution.x / max(1.0, u_resolution.y), 1.0);
  // Quantize screen fragCoord onto 2px pixel blocks for Bayer dithering crispness
  vec2 ditherCoord = floor(uv * sceneSize);
  float dither = bayer4(ditherCoord) - 0.5;

  vec2 refractOffset = vec2(0.0);
  float shockRing = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 w = u_waves[i];
    if (w.w > 0.002) {
      vec2 delta = (uv - w.xy) * aspect;
      float dist = length(delta);
      float band = 0.028 + w.z * 0.085;
      float ring = exp(-pow((dist - w.z) / max(0.012, band), 2.0));
      vec2 dir = dist > 0.0001 ? delta / dist : vec2(0.0);
      refractOffset -= dir * (ring * w.w * 0.024) / aspect;
      shockRing += ring * w.w;
    }
  }

  vec2 baseUv = clamp(uv + refractOffset, vec2(0.002), vec2(0.998));

  float totalAb = u_aberration + shockRing * 0.7 + u_bulletTime * 0.35;
  vec2 abVec = (baseUv - 0.5) * (totalAb * 0.008) + refractOffset * (0.35 + shockRing * 0.5);

  vec3 baseSample = texture(u_scene, baseUv).rgb;
  float chR = texture(u_scene, clamp(baseUv + abVec, vec2(0.001), vec2(0.999))).r;
  float chB = texture(u_scene, clamp(baseUv - abVec, vec2(0.001), vec2(0.999))).b;
  vec3 col = totalAb > 0.005 ? vec3(chR, baseSample.g, chB) : baseSample;

  // Dual-ring stepped emissive pixel bloom
  vec2 px = 1.0 / max(vec2(1.0), sceneSize);
  vec2 r1 = px * 2.0;
  vec2 r2 = px * 4.5;
  vec3 bloom = vec3(0.0);
  // Audit 6.1: Thap co bloom=0 thi 8 tap nay la cong vut di - bo qua han khi tat.
  if (u_bloom > 0.01) {
    bloom += sampleBright(baseUv + vec2(r1.x, 0.0));
    bloom += sampleBright(baseUv - vec2(r1.x, 0.0));
    bloom += sampleBright(baseUv + vec2(0.0, r1.y));
    bloom += sampleBright(baseUv - vec2(0.0, r1.y));
    bloom += sampleBright(baseUv + vec2(r2.x, r2.y)) * 0.7;
    bloom += sampleBright(baseUv + vec2(-r2.x, r2.y)) * 0.7;
    bloom += sampleBright(baseUv + vec2(r2.x, -r2.y)) * 0.7;
    bloom += sampleBright(baseUv + vec2(-r2.x, -r2.y)) * 0.7;
    bloom *= 0.14;
  }

  // Stepped Bayer dithered bloom + Kingdom glow
  col += bloom * (0.62 + u_bulletTime * 0.24) * u_bloom;

  // World-locked drifting FBM volumetric fog with Bayer 4x4 Pixel Dithering
  // Audit 6.1: u_fog = 0 o muc Thap de bo qua khoi FBM (8 hash/pixel).
  if (u_fog > 0.5 && u_fogDensity > 0.005) {
    vec2 worldPos = u_camWorldPos + (baseUv - 0.5) * u_viewportWorldSize;
    vec2 drift = vec2(u_time * 0.045, -u_time * 0.02);
    float fogNoise = fbm2(worldPos * 0.0032 + drift);
    float edgeDist = length((baseUv - 0.5) * vec2(1.35, 1.05));
    float rawMist = smoothstep(0.30, 0.92, fogNoise) * u_fogDensity * (0.55 + edgeDist * 0.65);
    float mist = floor(clamp(rawMist, 0.0, 0.42) * 8.0 + dither * 0.95) / 8.0;
    col = mix(col, max(col, u_fogColor), clamp(mist, 0.0, 0.40));
  }

  // Kingdom Two Crowns moody dusk depth contrast & subtle indigo shadow grade
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 shadowTint = mix(vec3(0.03, 0.05, 0.11), col, smoothstep(0.04, 0.42, lum));
  col = mix(shadowTint, col, 1.0 - 0.38 * u_night);

  // Painterly river grade: vibrance, soft S-curve contrast and a dark lens vignette
  if (u_vivid > 0.0) {
    float l2 = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l2), col, 1.0 + 0.24 * u_vivid);
    col = clamp(col, 0.0, 1.0);
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.3 * u_vivid);
    float vig = length((uv - 0.5) * vec2(1.0, 0.8));
    col *= 1.0 - smoothstep(0.42, 0.9, vig) * (0.3 + 0.3 * u_night) * u_vivid;
  }

  // Shockwave luminous caustic crest
  col += vec3(0.42, 0.85, 1.0) * (shockRing * 0.12);

  // Kinetic Bullet-Time grade
  if (u_bulletTime > 0.01) {
    float btLum = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 coldGrade = mix(vec3(btLum), col, 0.62) * vec3(0.84, 0.96, 1.18);
    float rad = length(baseUv - 0.5);
    col = mix(col, coldGrade, clamp(u_bulletTime * (0.38 + rad * 0.45), 0.0, 0.72));
  }

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class WebGL2Compositor {
  readonly glCanvas: HTMLCanvasElement;
  readonly sceneCanvas: HTMLCanvasElement;
  readonly sceneCtx: CanvasRenderingContext2D;

  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private vao: WebGLVertexArrayObject | null = null;

  private uSceneLoc: WebGLUniformLocation | null = null;
  private uResLoc: WebGLUniformLocation | null = null;
  private uCamLoc: WebGLUniformLocation | null = null;
  private uViewWorldLoc: WebGLUniformLocation | null = null;
  private uTimeLoc: WebGLUniformLocation | null = null;
  private uAbLoc: WebGLUniformLocation | null = null;
  private uSubLoc: WebGLUniformLocation | null = null;
  private uBtLoc: WebGLUniformLocation | null = null;
  private uFogColorLoc: WebGLUniformLocation | null = null;
  private uFogDensityLoc: WebGLUniformLocation | null = null;
  private uFogLoc: WebGLUniformLocation | null = null;
  private uNightLoc: WebGLUniformLocation | null = null;
  private uVividLoc: WebGLUniformLocation | null = null;
  private uBloomLoc: WebGLUniformLocation | null = null;
  /** Do bloom theo muc chat luong (Thap 0, Vua 0.6, Cao 1) — Game dat trong applySettings */
  bloomStrength = 0.6;
  /** Audit 6.1: false o muc Thap thi shader bo qua khoi suong FBM — Game dat trong applySettings */
  fogEnabled = true;
  /** 0 = clear daylight, 1 = deep night; set each frame from the day cycle. */
  nightAmount: number = 1;
  private uWavesLoc: WebGLUniformLocation | null = null;

  private waveData = new Float32Array(24);
  private waves: ActiveWave[] = [];
  private aberration: number = 0;
  private bulletTimeBlend: number = 0;
  private elapsedTime: number = 0;
  private pixelW: number = 0;
  private pixelH: number = 0;
  private sceneW: number = 0;
  private sceneH: number = 0;
  private textureAllocated: boolean = false;

  supported: boolean = false;
  enabled: boolean = true;

  constructor(glCanvas: HTMLCanvasElement) {
    this.glCanvas = glCanvas;
    this.sceneCanvas = document.createElement('canvas');
    const sctx = this.sceneCanvas.getContext('2d', { alpha: false });
    if (!sctx) throw new Error('Could not create scene 2D buffer');
    this.sceneCtx = sctx;

    this.initWebGL();
    this.syncVisibility();
  }

  get isActive(): boolean {
    return this.supported && this.enabled && this.gl !== null && this.program !== null;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.syncVisibility();
  }

  private syncVisibility() {
    if (this.isActive) {
      this.glCanvas.removeAttribute('hidden');
    } else {
      this.glCanvas.setAttribute('hidden', '');
    }
  }

  private initWebGL() {
    try {
      const gl = this.glCanvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        powerPreference: 'high-performance',
      });
      if (!gl) return;

      const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (!vs || !fs) return;

      const prog = gl.createProgram();
      if (!prog) return;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return;
      }

      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      if (!vao || !vbo) return;

      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      const posLoc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      const tex = gl.createTexture();
      if (!tex) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      this.gl = gl;
      this.program = prog;
      this.vao = vao;
      this.texture = tex;

      this.uSceneLoc = gl.getUniformLocation(prog, 'u_scene');
      this.uResLoc = gl.getUniformLocation(prog, 'u_resolution');
      this.uCamLoc = gl.getUniformLocation(prog, 'u_camWorldPos');
      this.uViewWorldLoc = gl.getUniformLocation(prog, 'u_viewportWorldSize');
      this.uTimeLoc = gl.getUniformLocation(prog, 'u_time');
      this.uAbLoc = gl.getUniformLocation(prog, 'u_aberration');
      this.uSubLoc = gl.getUniformLocation(prog, 'u_subpixel');
      this.uBtLoc = gl.getUniformLocation(prog, 'u_bulletTime');
      this.uFogColorLoc = gl.getUniformLocation(prog, 'u_fogColor');
      this.uFogDensityLoc = gl.getUniformLocation(prog, 'u_fogDensity');
      this.uFogLoc = gl.getUniformLocation(prog, 'u_fog');
      this.uNightLoc = gl.getUniformLocation(prog, 'u_night');
      this.uVividLoc = gl.getUniformLocation(prog, 'u_vivid');
      this.uBloomLoc = gl.getUniformLocation(prog, 'u_bloom');
      this.uWavesLoc = gl.getUniformLocation(prog, 'u_waves');

      gl.deleteShader(vs);
      gl.deleteShader(fs);
      this.supported = true;
    } catch {
      this.supported = false;
      this.gl = null;
    }
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  resize(pixelWidth: number, pixelHeight: number, sceneWidth?: number, sceneHeight?: number) {
    const w = Math.max(2, Math.floor(pixelWidth));
    const h = Math.max(2, Math.floor(pixelHeight));
    const sw = Math.max(2, Math.floor(sceneWidth ?? w));
    const sh = Math.max(2, Math.floor(sceneHeight ?? h));
    if (this.pixelW === w && this.pixelH === h && this.sceneW === sw && this.sceneH === sh) return;

    this.pixelW = w;
    this.pixelH = h;
    this.sceneW = sw;
    this.sceneH = sh;
    this.sceneCanvas.width = sw;
    this.sceneCanvas.height = sh;
    this.sceneCtx.imageSmoothingEnabled = false;
    this.glCanvas.width = w;
    this.glCanvas.height = h;
    this.textureAllocated = false;

    if (this.gl) {
      this.gl.viewport(0, 0, w, h);
    }
  }

  addShockwave(screenX: number, screenY: number, maxRadiusPx: number = 220, strength: number = 0.85, duration: number = 0.38) {
    if (!this.isActive) return;
    if (this.waves.length >= 6) {
      this.waves.shift();
    }
    this.waves.push({
      screenX,
      screenY,
      radiusPx: 14,
      maxRadiusPx,
      strength,
      life: duration,
      maxLife: duration,
    });
  }

  triggerImpulse(aberration: number = 0.55) {
    this.aberration = Math.min(1.3, Math.max(this.aberration, aberration));
  }

  update(dt: number, bulletTimeActive: boolean) {
    this.elapsedTime += dt;
    this.aberration = Math.max(0, this.aberration - dt * 2.8);
    const btTarget = bulletTimeActive ? 1.0 : 0.0;
    this.bulletTimeBlend += (btTarget - this.bulletTimeBlend) * Math.min(1, dt * 10);

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt;
      if (w.life <= 0) {
        this.waves.splice(i, 1);
        continue;
      }
      const p = 1 - w.life / w.maxLife;
      const eased = 1 - (1 - p) * (1 - p);
      w.radiusPx = 14 + (w.maxRadiusPx - 14) * eased;
    }
  }

  clearEffects() {
    this.waves.length = 0;
    this.aberration = 0;
    this.bulletTimeBlend = 0;
  }

  beginSceneRender(): CanvasRenderingContext2D {
    return this.sceneCtx;
  }

  compositeAndPresent(
    viewW: number,
    viewH: number,
    camX: number,
    camY: number,
    zoom: number,
    mapId: MapId,
    subX = 0,
    subY = 0
  ): boolean {
    if (!this.isActive || !this.gl || !this.program || !this.texture || !this.vao) {
      return false;
    }

    const gl = this.gl;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);

    if (!this.textureAllocated) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sceneCanvas);
      this.textureAllocated = true;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.sceneCanvas);
    }

    gl.uniform1i(this.uSceneLoc, 0);
    gl.uniform2f(this.uResLoc, this.pixelW, this.pixelH);
    gl.uniform2f(this.uCamLoc, camX, camY);
    gl.uniform2f(this.uViewWorldLoc, viewW / Math.max(0.25, zoom), viewH / Math.max(0.25, zoom));
    gl.uniform1f(this.uTimeLoc, this.elapsedTime);
    gl.uniform1f(this.uAbLoc, this.aberration);
    gl.uniform2f(this.uSubLoc, subX, subY);
    gl.uniform1f(this.uBtLoc, this.bulletTimeBlend);
    gl.uniform1f(this.uBloomLoc, this.bloomStrength);

    // 0 = clear daylight, 1 = full night mood (indigo shadow grade + thick fog)
    gl.uniform1f(this.uNightLoc, this.nightAmount);
    gl.uniform1f(this.uFogLoc, this.fogEnabled ? 1 : 0);

    // Biome atmospheric fog palette
    const river = mapId === 'BEN_DAU_NGUON' || mapId === 'RUNG_DUOC' || mapId === 'DAU_NGUON';
    gl.uniform1f(this.uVividLoc, river ? 1 : 0);
    if (river) {
      // Pale river mist that thickens at night
      gl.uniform3f(this.uFogColorLoc, 0.2, 0.28, 0.3);
      gl.uniform1f(this.uFogDensityLoc, 0.4 * (0.25 + 0.75 * this.nightAmount));
    } else if (mapId === 'BIO_LAB') {
      gl.uniform3f(this.uFogColorLoc, 0.06, 0.24, 0.16);
      gl.uniform1f(this.uFogDensityLoc, 0.34 * (0.3 + 0.7 * this.nightAmount));
    } else if (mapId === 'SUBWAY_RUINS') {
      gl.uniform3f(this.uFogColorLoc, 0.05, 0.15, 0.25);
      gl.uniform1f(this.uFogDensityLoc, 0.36 * (0.3 + 0.7 * this.nightAmount));
    } else if (mapId === 'HIGHWAY') {
      gl.uniform3f(this.uFogColorLoc, 0.22, 0.11, 0.06);
      gl.uniform1f(this.uFogDensityLoc, 0.28 * (0.3 + 0.7 * this.nightAmount));
    } else {
      gl.uniform3f(this.uFogColorLoc, 0.09, 0.12, 0.18);
      gl.uniform1f(this.uFogDensityLoc, 0.3 * (0.3 + 0.7 * this.nightAmount));
    }

    this.waveData.fill(0);
    const invW = 1 / Math.max(1, viewW);
    const invH = 1 / Math.max(1, viewH);
    const count = Math.min(6, this.waves.length);
    for (let i = 0; i < count; i++) {
      const w = this.waves[i];
      const lifeRatio = Math.max(0, w.life / w.maxLife);
      const base = i * 4;
      this.waveData[base] = w.screenX * invW;
      this.waveData[base + 1] = w.screenY * invH;
      this.waveData[base + 2] = w.radiusPx * invH;
      this.waveData[base + 3] = w.strength * lifeRatio;
    }
    gl.uniform4fv(this.uWavesLoc, this.waveData);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
}
