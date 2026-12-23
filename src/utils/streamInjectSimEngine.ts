import type { StreamInjectSimSettings, StreamInjectSimulationTag } from '../types/streamInject';
import type { AudioReactiveFrameFeatures } from './streamInjectAudioReactive';

export const DEFAULT_SIM_SETTINGS: StreamInjectSimSettings = {
  enabled: [],
  intensity: 1,
  speed: 1,
  colorHex: '#22D3EE',
  waterLevel: 0.28,
  clothPinMode: 'both',
  metaballCount: 6,
  pixelSortDirection: 'vertical',
  pixelSortThreshold: 0.45,
  audioReactive: true,
  audioReactiveGain: 1,
};

const VALID_SIM_TAGS = new Set<StreamInjectSimulationTag>([
  'water_buoyancy',
  'verlet_cloth',
  'metaballs',
  'pixel_sorting',
  'ripple_tank',
  'gray_scott',
  'falling_sand',
  'particle_boids',
  'eulerian_fluid',
  'pressurized_jelly',
]);

export function normalizeSimSettings(raw?: Partial<StreamInjectSimSettings> | null): StreamInjectSimSettings {
  const enabled = Array.isArray(raw?.enabled)
    ? Array.from(new Set(raw.enabled.filter((t): t is StreamInjectSimulationTag => VALID_SIM_TAGS.has(t))))
    : [];
  const clampNum = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };
  const hex = typeof raw?.colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.colorHex.trim())
    ? raw.colorHex.trim()
    : DEFAULT_SIM_SETTINGS.colorHex;
  const clothPinMode =
    raw?.clothPinMode === 'banner' || raw?.clothPinMode === 'ropes' || raw?.clothPinMode === 'both'
      ? raw.clothPinMode
      : DEFAULT_SIM_SETTINGS.clothPinMode;
  const pixelSortDirection =
    raw?.pixelSortDirection === 'horizontal' || raw?.pixelSortDirection === 'vertical'
      ? raw.pixelSortDirection
      : DEFAULT_SIM_SETTINGS.pixelSortDirection;
  return {
    enabled,
    intensity: clampNum(raw?.intensity, 0.2, 2.0, DEFAULT_SIM_SETTINGS.intensity),
    speed: clampNum(raw?.speed, 0.25, 2.5, DEFAULT_SIM_SETTINGS.speed),
    colorHex: hex,
    waterLevel: clampNum(raw?.waterLevel, 0.15, 0.65, DEFAULT_SIM_SETTINGS.waterLevel),
    clothPinMode,
    metaballCount: Math.round(clampNum(raw?.metaballCount, 3, 10, DEFAULT_SIM_SETTINGS.metaballCount)),
    pixelSortDirection,
    pixelSortThreshold: clampNum(raw?.pixelSortThreshold, 0.15, 0.9, DEFAULT_SIM_SETTINGS.pixelSortThreshold),
    audioReactive: raw?.audioReactive !== false,
    audioReactiveGain: clampNum(raw?.audioReactiveGain, 0.2, 2.5, DEFAULT_SIM_SETTINGS.audioReactiveGain ?? 1),
  };
}

export function hasOverlaySimulations(sim?: StreamInjectSimSettings | null): boolean {
  if (!sim || !sim.enabled.length) return false;
  return sim.enabled.some((t) => t !== 'pixel_sorting');
}

export function hasPixelSorting(sim?: StreamInjectSimSettings | null): boolean {
  return Boolean(sim && sim.enabled.includes('pixel_sorting'));
}

export function getSimRenderSize(canvasW: number, canvasH: number): { width: number; height: number } {
  const maxLongEdge = 640;
  if (canvasW >= canvasH) {
    const w = Math.min(maxLongEdge, Math.max(160, Math.round(canvasW / 2) * 2));
    const h = Math.max(90, Math.round((w * canvasH) / canvasW / 2) * 2);
    return { width: w, height: h };
  }
  const h = Math.min(maxLongEdge, Math.max(160, Math.round(canvasH / 2) * 2));
  const w = Math.max(90, Math.round((h * canvasW) / canvasH / 2) * 2);
  return { width: w, height: h };
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): RGB {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '22D3EE';
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function blendPixel(
  buf: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
): void {
  if (x < 0 || y < 0 || x >= width || y >= height || alpha <= 0.002) return;
  const idx = (y * width + x) * 4;
  const srcA = Math.max(0, Math.min(1, alpha));
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0.0001) return;
  buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function addPixel(
  buf: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
): void {
  if (x < 0 || y < 0 || x >= width || y >= height || alpha <= 0.002) return;
  const idx = (y * width + x) * 4;
  const a = Math.max(0, Math.min(1, alpha));
  buf[idx] = Math.min(255, buf[idx] + Math.round(r * a));
  buf[idx + 1] = Math.min(255, buf[idx + 1] + Math.round(g * a));
  buf[idx + 2] = Math.min(255, buf[idx + 2] + Math.round(b * a));
  buf[idx + 3] = Math.min(255, Math.max(buf[idx + 3], Math.round(a * 255)));
}

function drawFilledCircle(
  buf: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
  softEdge = 1.2,
): void {
  const minX = Math.max(0, Math.floor(cx - radius - softEdge));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius + softEdge));
  const minY = Math.max(0, Math.floor(cy - radius - softEdge));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius + softEdge));
  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy);
      if (dist > radius + softEdge) continue;
      const cov = dist <= radius ? 1 : Math.max(0, 1 - (dist - radius) / softEdge);
      blendPixel(buf, width, height, x, y, r, g, b, alpha * cov);
    }
  }
}

function drawCapsuleLine(
  buf: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfWidth: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
): void {
  const pad = halfWidth + 1.5;
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - pad));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1) + pad));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - pad));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1) + pad));
  const vx = x1 - x0;
  const vy = y1 - y0;
  const lenSq = vx * vx + vy * vy + 1e-6;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let t = ((x - x0) * vx + (y - y0) * vy) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = x0 + t * vx;
      const py = y0 + t * vy;
      const dist = Math.hypot(x - px, y - py);
      if (dist > halfWidth + 1) continue;
      const cov = dist <= halfWidth ? 1 : Math.max(0, 1 - (dist - halfWidth));
      blendPixel(buf, width, height, x, y, r, g, b, alpha * cov);
    }
  }
}

function drawFilledTriangle(
  buf: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
): void {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1, x2)));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1, y2)));
  const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (Math.abs(area) < 0.001) return;
  const sign = area > 0 ? 1 : -1;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const w0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) * sign;
      const w1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) * sign;
      const w2 = ((x0 - px) * (y1 - py) - (x1 - px) * (y0 - py)) * sign;
      if (w0 >= -0.05 && w1 >= -0.05 && w2 >= -0.05) {
        blendPixel(buf, width, height, x, y, r, g, b, alpha);
      }
    }
  }
}

// =========================================================================
// Verlet Physics Structures (Cloth Banner, Ropes, Pressurized Jelly)
// =========================================================================

interface VerletPoint {
  x: number;
  y: number;
  ox: number;
  oy: number;
  pinned: boolean;
}

interface DistanceConstraint {
  a: number;
  b: number;
  restLen: number;
  stiffness: number;
}

interface BuoyBody {
  xNorm: number;
  y: number;
  vy: number;
  angle: number;
  omega: number;
  radius: number;
}

interface JellyBody {
  points: VerletPoint[];
  constraints: DistanceConstraint[];
  restArea: number;
  hueOffset: number;
}

// Falling Sand cell IDs
const CELL_EMPTY = 0;
const CELL_SAND = 1;
const CELL_WATER = 2;
const CELL_FIRE = 3;
const CELL_ACID = 4;
const CELL_WOOD = 5;

function solveConstraints(points: VerletPoint[], constraints: DistanceConstraint[], iterations: number): void {
  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 0; i < constraints.length; i++) {
      const c = constraints[i];
      const pa = points[c.a];
      const pb = points[c.b];
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = ((dist - c.restLen) / dist) * c.stiffness;
      if (!pa.pinned && !pb.pinned) {
        const mx = dx * 0.5 * diff;
        const my = dy * 0.5 * diff;
        pa.x += mx;
        pa.y += my;
        pb.x -= mx;
        pb.y -= my;
      } else if (!pa.pinned && pb.pinned) {
        pa.x += dx * diff;
        pa.y += dy * diff;
      } else if (pa.pinned && !pb.pinned) {
        pb.x -= dx * diff;
        pb.y -= dy * diff;
      }
    }
  }
}

function waterSurfaceHeight(
  xNorm: number,
  t: number,
  height: number,
  waterLevel: number,
  speed: number,
  intensity: number,
): number {
  const baseY = height * (1 - waterLevel);
  const amp = height * 0.022 * intensity;
  const st = t * speed;
  const w1 = Math.sin(xNorm * Math.PI * 3.0 + st * 2.1) * amp;
  const w2 = Math.sin(xNorm * Math.PI * 6.5 - st * 3.3 + 1.1) * (amp * 0.42);
  const w3 = Math.sin(xNorm * Math.PI * 11.0 + st * 4.7 + 2.4) * (amp * 0.18);
  const crest = Math.cos(xNorm * Math.PI * 3.0 + st * 2.1);
  return baseY + w1 + w2 + w3 - Math.abs(crest) * (amp * 0.25);
}

const FIXED_DT = 1 / 60;

/**
 * Deterministic physics & pixel-buffer simulation session.
 * Houses all 9 overlay simulations:
 * - water_buoyancy, verlet_cloth, metaballs
 * - ripple_tank, gray_scott, falling_sand, particle_boids, eulerian_fluid, pressurized_jelly
 */
export class StreamInjectSimulationSession {
  private width: number;
  private height: number;
  private simTime = 0;
  private stepCount = 0;
  private initialized = false;
  private rngState = 987654321;

  // Cloth & Ropes
  private clothCols = 14;
  private clothRows = 9;
  private clothPoints: VerletPoint[] = [];
  private clothConstraints: DistanceConstraint[] = [];
  private ropes: Array<{ points: VerletPoint[]; constraints: DistanceConstraint[] }> = [];

  // Buoyancy
  private buoys: BuoyBody[] = [];

  // 2D Ripple Tank (Wave Equation)
  private rippleW = 96;
  private rippleH = 54;
  private ripplePrev: Float32Array = new Float32Array(0);
  private rippleCurr: Float32Array = new Float32Array(0);
  private rippleNext: Float32Array = new Float32Array(0);

  // Gray-Scott Reaction-Diffusion
  private gsW = 80;
  private gsH = 45;
  private gsU: Float32Array = new Float32Array(0);
  private gsV: Float32Array = new Float32Array(0);
  private gsUn: Float32Array = new Float32Array(0);
  private gsVn: Float32Array = new Float32Array(0);

  // Falling Sand Cellular Automata
  private sandW = 128;
  private sandH = 72;
  private sandGrid: Uint8Array = new Uint8Array(0);

  // Particles & Boids Flocking (N agents x [x, y, vx, vy])
  private boidCount = 420;
  private boids: Float32Array = new Float32Array(0);
  private boidTrail: Float32Array = new Float32Array(0);

  // Eulerian Fluid & Smoke (Navier-Stokes semi-Lagrangian + Jacobi projection)
  private fluidW = 48;
  private fluidH = 28;
  private fluidU: Float32Array = new Float32Array(0);
  private fluidV: Float32Array = new Float32Array(0);
  private fluidU0: Float32Array = new Float32Array(0);
  private fluidV0: Float32Array = new Float32Array(0);
  private fluidDye: Float32Array = new Float32Array(0);
  private fluidDye0: Float32Array = new Float32Array(0);
  private fluidDiv: Float32Array = new Float32Array(0);
  private fluidP: Float32Array = new Float32Array(0);

  // Soft-Body Pressurized Jelly
  private jellies: JellyBody[] = [];

  constructor(width: number, height: number) {
    this.width = Math.max(64, Math.floor(width));
    this.height = Math.max(64, Math.floor(height));
    this.reset(DEFAULT_SIM_SETTINGS);
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  public resize(width: number, height: number, settings: StreamInjectSimSettings): void {
    const nw = Math.max(64, Math.floor(width));
    const nh = Math.max(64, Math.floor(height));
    if (nw === this.width && nh === this.height && this.initialized) return;
    this.width = nw;
    this.height = nh;
    this.reset(settings);
  }

  public reset(settings: StreamInjectSimSettings): void {
    this.simTime = 0;
    this.stepCount = 0;
    this.rngState = 987654321;
    this.initialized = true;
    const W = this.width;
    const H = this.height;
    const portrait = H > W;

    // 1. Hanging Banner Cloth
    this.clothPoints = [];
    this.clothConstraints = [];
    const bannerW = W * (portrait ? 0.42 : 0.26);
    const bannerH = H * (portrait ? 0.18 : 0.28);
    const startX = (W - bannerW) * 0.5;
    const startY = H * 0.035;
    const dx = bannerW / (this.clothCols - 1);
    const dy = bannerH / (this.clothRows - 1);

    for (let r = 0; r < this.clothRows; r++) {
      for (let c = 0; c < this.clothCols; c++) {
        const px = startX + c * dx;
        const py = startY + r * dy;
        this.clothPoints.push({
          x: px,
          y: py,
          ox: px,
          oy: py,
          pinned: r === 0 && (c === 0 || c === Math.floor(this.clothCols / 2) || c === this.clothCols - 1 || c % 3 === 0),
        });
      }
    }
    const cIdx = (r: number, c: number) => r * this.clothCols + c;
    for (let r = 0; r < this.clothRows; r++) {
      for (let c = 0; c < this.clothCols; c++) {
        if (c < this.clothCols - 1) this.clothConstraints.push({ a: cIdx(r, c), b: cIdx(r, c + 1), restLen: dx, stiffness: 0.92 });
        if (r < this.clothRows - 1) this.clothConstraints.push({ a: cIdx(r, c), b: cIdx(r + 1, c), restLen: dy, stiffness: 0.92 });
        if (r < this.clothRows - 1 && c < this.clothCols - 1) {
          this.clothConstraints.push({ a: cIdx(r, c), b: cIdx(r + 1, c + 1), restLen: Math.hypot(dx, dy), stiffness: 0.35 });
        }
      }
    }

    // 2. Hanging Verlet Ropes
    this.ropes = [];
    const anchors = [
      { ax: W * 0.14, ay: H * 0.02, segments: 14, len: H * 0.42, swing: 1 },
      { ax: W * 0.86, ay: H * 0.02, segments: 14, len: H * 0.42, swing: -1 },
    ];
    for (const anc of anchors) {
      const segLen = anc.len / anc.segments;
      const pts: VerletPoint[] = [];
      const cons: DistanceConstraint[] = [];
      for (let i = 0; i <= anc.segments; i++) {
        const px = anc.ax + anc.swing * Math.sin((i / anc.segments) * 1.4) * (W * 0.04);
        const py = anc.ay + i * segLen * 0.92;
        pts.push({ x: px, y: py, ox: px - anc.swing * 0.35, oy: py, pinned: i === 0 });
        if (i > 0) cons.push({ a: i - 1, b: i, restLen: segLen, stiffness: 0.98 });
      }
      this.ropes.push({ points: pts, constraints: cons });
    }

    // 3. Buoyant Bodies
    const buoyRadius = Math.max(8, Math.min(W, H) * 0.042);
    const startWaterY = H * (1 - settings.waterLevel);
    this.buoys = [
      { xNorm: 0.22, y: startWaterY - buoyRadius * 0.3, vy: 0, angle: 0.08, omega: 0, radius: buoyRadius },
      { xNorm: 0.5, y: startWaterY + buoyRadius * 0.2, vy: -8, angle: -0.1, omega: 0, radius: buoyRadius * 1.15 },
      { xNorm: 0.78, y: startWaterY - buoyRadius * 0.5, vy: 4, angle: 0.05, omega: 0, radius: buoyRadius * 0.92 },
    ];

    // 4. Ripple Tank
    this.rippleW = portrait ? 54 : 96;
    this.rippleH = portrait ? 96 : 54;
    const rLen = this.rippleW * this.rippleH;
    this.ripplePrev = new Float32Array(rLen);
    this.rippleCurr = new Float32Array(rLen);
    this.rippleNext = new Float32Array(rLen);
    this.seedRipple(Math.floor(this.rippleW * 0.35), Math.floor(this.rippleH * 0.5), 1.6);
    this.seedRipple(Math.floor(this.rippleW * 0.65), Math.floor(this.rippleH * 0.5), 1.3);

    // 5. Gray-Scott Reaction-Diffusion
    this.gsW = portrait ? 45 : 80;
    this.gsH = portrait ? 80 : 45;
    const gLen = this.gsW * this.gsH;
    this.gsU = new Float32Array(gLen).fill(1);
    this.gsV = new Float32Array(gLen);
    this.gsUn = new Float32Array(gLen);
    this.gsVn = new Float32Array(gLen);
    const seedPatches = [
      [0.32, 0.4],
      [0.52, 0.55],
      [0.7, 0.38],
      [0.44, 0.25],
    ];
    for (const [fx, fy] of seedPatches) {
      const cx = Math.floor(this.gsW * fx);
      const cy = Math.floor(this.gsH * fy);
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x > 1 && y > 1 && x < this.gsW - 1 && y < this.gsH - 1) {
            const p = y * this.gsW + x;
            this.gsU[p] = 0.5;
            this.gsV[p] = 0.25 + this.rand() * 0.25;
          }
        }
      }
    }

    // 6. Falling Sand CA
    this.sandW = portrait ? 72 : 128;
    this.sandH = portrait ? 128 : 72;
    this.sandGrid = new Uint8Array(this.sandW * this.sandH);
    // Add two wooden shelves to catch falling sand & water
    const s1y = Math.floor(this.sandH * 0.58);
    for (let x = Math.floor(this.sandW * 0.14); x < Math.floor(this.sandW * 0.38); x++) {
      this.sandGrid[s1y * this.sandW + x] = CELL_WOOD;
      this.sandGrid[(s1y + 1) * this.sandW + x] = CELL_WOOD;
    }
    const s2y = Math.floor(this.sandH * 0.68);
    for (let x = Math.floor(this.sandW * 0.6); x < Math.floor(this.sandW * 0.86); x++) {
      this.sandGrid[s2y * this.sandW + x] = CELL_WOOD;
      this.sandGrid[(s2y + 1) * this.sandW + x] = CELL_WOOD;
    }

    // 7. Particles & Boids
    this.boids = new Float32Array(this.boidCount * 4);
    for (let i = 0; i < this.boidCount; i++) {
      this.boids[i * 4] = this.rand() * W;
      this.boids[i * 4 + 1] = this.rand() * H;
      const ang = this.rand() * Math.PI * 2;
      const spd = 25 + this.rand() * 45;
      this.boids[i * 4 + 2] = Math.cos(ang) * spd;
      this.boids[i * 4 + 3] = Math.sin(ang) * spd;
    }
    this.boidTrail = new Float32Array(W * H * 3);

    // 8. Eulerian Fluid & Smoke
    this.fluidW = portrait ? 28 : 48;
    this.fluidH = portrait ? 48 : 28;
    const fLen = this.fluidW * this.fluidH;
    this.fluidU = new Float32Array(fLen);
    this.fluidV = new Float32Array(fLen);
    this.fluidU0 = new Float32Array(fLen);
    this.fluidV0 = new Float32Array(fLen);
    this.fluidDye = new Float32Array(fLen);
    this.fluidDye0 = new Float32Array(fLen);
    this.fluidDiv = new Float32Array(fLen);
    this.fluidP = new Float32Array(fLen);

    // 9. Soft-Body Pressurized Jelly (2 bouncy closed polygon rings)
    this.jellies = [
      this.createJelly(W * 0.34, H * 0.32, Math.min(W, H) * 0.11, 14, 0),
      this.createJelly(W * 0.66, H * 0.42, Math.min(W, H) * 0.095, 14, 1),
    ];
  }

  private createJelly(cx: number, cy: number, radius: number, segments: number, hueOffset: number): JellyBody {
    const pts: VerletPoint[] = [];
    const cons: DistanceConstraint[] = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      pts.push({ x: px, y: py, ox: px - (hueOffset === 0 ? 1.2 : -1.0), oy: py, pinned: false });
    }
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      cons.push({ a: i, b: j, restLen: Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y), stiffness: 0.92 });
      const k = (i + Math.floor(segments / 2)) % segments;
      if (i < k) {
        cons.push({ a: i, b: k, restLen: Math.hypot(pts[k].x - pts[i].x, pts[k].y - pts[i].y), stiffness: 0.16 });
      }
      const m = (i + 2) % segments;
      cons.push({ a: i, b: m, restLen: Math.hypot(pts[m].x - pts[i].x, pts[m].y - pts[i].y), stiffness: 0.45 });
    }
    return { points: pts, constraints: cons, restArea: Math.PI * radius * radius, hueOffset };
  }

  private seedRipple(cx: number, cy: number, strength: number): void {
    const rw = this.rippleW;
    const rh = this.rippleH;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x > 1 && y > 1 && x < rw - 1 && y < rh - 1) {
          const dist = Math.hypot(dx, dy);
          if (dist <= 2.2) this.rippleCurr[y * rw + x] += strength * (1 - dist / 2.5);
        }
      }
    }
  }

  private stepFixed(dt: number, settings: StreamInjectSimSettings, audio?: AudioReactiveFrameFeatures): void {
    const t = this.simTime;
    const speed = settings.speed;
    const aGain = settings.audioReactive ? (settings.audioReactiveGain ?? 1) : 0;
    const bassBoost = audio ? audio.bass * aGain : 0;
    const subBoost = audio ? audio.subBass * aGain : 0;
    const midBoost = audio ? audio.mid * aGain : 0;
    const intensity = settings.intensity * (1 + bassBoost * 0.55);

    const W = this.width;
    const H = this.height;
    const gravity = H * 0.92;
    const damping = 0.982;
    const dtSq = dt * dt;
    const set = new Set(settings.enabled);

    // 1. Cloth Banner & Ropes
    if (set.has('verlet_cloth')) {
      if (settings.clothPinMode === 'banner' || settings.clothPinMode === 'both') {
        for (let i = 0; i < this.clothPoints.length; i++) {
          const p = this.clothPoints[i];
          if (p.pinned) continue;
          const vx = (p.x - p.ox) * damping;
          const vy = (p.y - p.oy) * damping;
          p.ox = p.x;
          p.oy = p.y;
          const gust = Math.sin(t * 2.8 * speed + p.y * 0.035) * 0.7 + Math.cos(t * 4.5 * speed + p.x * 0.025) * 0.35 + 0.35;
          p.x = Math.max(2, Math.min(W - 2, p.x + vx + W * 0.62 * intensity * gust * dtSq));
          p.y = Math.max(2, Math.min(H - 2, p.y + vy + (gravity + Math.sin(t * 3.1 * speed + p.x * 0.04) * H * 0.14 * intensity) * dtSq));
        }
        solveConstraints(this.clothPoints, this.clothConstraints, 5);
      }
      if (settings.clothPinMode === 'ropes' || settings.clothPinMode === 'both') {
        for (let rIdx = 0; rIdx < this.ropes.length; rIdx++) {
          const rope = this.ropes[rIdx];
          const phase = rIdx * Math.PI * 0.85;
          for (let i = 0; i < rope.points.length; i++) {
            const p = rope.points[i];
            if (p.pinned) continue;
            const vx = (p.x - p.ox) * 0.99;
            const vy = (p.y - p.oy) * 0.99;
            p.ox = p.x;
            p.oy = p.y;
            p.x += vx + Math.sin(t * 2.2 * speed + phase + p.y * 0.02) * W * 0.42 * intensity * dtSq;
            p.y += vy + gravity * 1.15 * dtSq;
          }
          solveConstraints(rope.points, rope.constraints, 6);
        }
      }
    }

    // 2. Buoyancy
    if (set.has('water_buoyancy')) {
      for (let i = 0; i < this.buoys.length; i++) {
        const b = this.buoys[i];
        const driftXNorm = Math.max(0.08, Math.min(0.92, b.xNorm + Math.sin(t * 0.45 * speed + i * 2.1) * 0.02));
        const surfY = waterSurfaceHeight(driftXNorm, t, H, settings.waterLevel, speed, intensity);
        const surfL = waterSurfaceHeight(driftXNorm - 0.015, t, H, settings.waterLevel, speed, intensity);
        const surfR = waterSurfaceHeight(driftXNorm + 0.015, t, H, settings.waterLevel, speed, intensity);
        const targetAngle = Math.atan2(surfR - surfL, 0.03 * W);
        const submergedFrac = Math.max(0, Math.min(1, (b.y + b.radius - surfY) / (b.radius * 2)));
        const netAccY = gravity * 0.95 - gravity * 2.35 * submergedFrac - b.vy * (2.6 + submergedFrac * 4.5);
        b.vy += netAccY * dt;
        b.y += b.vy * dt;
        b.omega += ((targetAngle - b.angle) * 28 - b.omega * 5.2) * dt;
        b.angle += b.omega * dt;
      }
    }

    // 3. 2D Ripple Tank (Discrete Wave Equation)
    if (set.has('ripple_tank')) {
      const rw = this.rippleW;
      const rh = this.rippleH;
      const damp = 0.978;
      if (this.stepCount % Math.max(6, Math.round(28 / speed)) === 0 || subBoost > 0.55) {
        const rx = 4 + Math.floor(this.rand() * (rw - 8));
        const ry = 4 + Math.floor(this.rand() * (rh - 8));
        this.seedRipple(rx, ry, (0.9 + subBoost * 1.4) * settings.intensity);
      }
      for (let y = 1; y < rh - 1; y++) {
        const ro = y * rw;
        for (let x = 1; x < rw - 1; x++) {
          const p = ro + x;
          const lap = (this.rippleCurr[p - 1] + this.rippleCurr[p + 1] + this.rippleCurr[p - rw] + this.rippleCurr[p + rw]) * 0.5;
          this.rippleNext[p] = (lap - this.ripplePrev[p]) * damp;
        }
      }
      const tmp = this.ripplePrev;
      this.ripplePrev = this.rippleCurr;
      this.rippleCurr = this.rippleNext;
      this.rippleNext = tmp;
    }

    // 4. Gray-Scott Reaction-Diffusion (4 Laplacian sub-steps)
    if (set.has('gray_scott')) {
      const gw = this.gsW;
      const gh = this.gsH;
      const dU = 0.16;
      const dV = 0.08;
      const feed = 0.037 + midBoost * 0.012;
      const kill = 0.06;
      for (let sub = 0; sub < 4; sub++) {
        for (let y = 1; y < gh - 1; y++) {
          const ro = y * gw;
          for (let x = 1; x < gw - 1; x++) {
            const p = ro + x;
            const u = this.gsU[p];
            const v = this.gsV[p];
            const lapU =
              this.gsU[p - 1] * 0.2 + this.gsU[p + 1] * 0.2 + this.gsU[p - gw] * 0.2 + this.gsU[p + gw] * 0.2 +
              this.gsU[p - gw - 1] * 0.05 + this.gsU[p - gw + 1] * 0.05 + this.gsU[p + gw - 1] * 0.05 + this.gsU[p + gw + 1] * 0.05 - u;
            const lapV =
              this.gsV[p - 1] * 0.2 + this.gsV[p + 1] * 0.2 + this.gsV[p - gw] * 0.2 + this.gsV[p + gw] * 0.2 +
              this.gsV[p - gw - 1] * 0.05 + this.gsV[p - gw + 1] * 0.05 + this.gsV[p + gw - 1] * 0.05 + this.gsV[p + gw + 1] * 0.05 - v;
            const uvv = u * v * v;
            this.gsUn[p] = Math.max(0, Math.min(1, u + (dU * lapU - uvv + feed * (1 - u))));
            this.gsVn[p] = Math.max(0, Math.min(1, v + (dV * lapV + uvv - (feed + kill) * v)));
          }
        }
        const tu = this.gsU; this.gsU = this.gsUn; this.gsUn = tu;
        const tv = this.gsV; this.gsV = this.gsVn; this.gsVn = tv;
      }
    }

    // 5. Falling Sand Cellular Automata
    if (set.has('falling_sand')) {
      const sw = this.sandW;
      const sh = this.sandH;
      const g = this.sandGrid;
      // Continuous emitters
      if (this.stepCount % 2 === 0) {
        const sx = Math.floor(sw * (0.26 + Math.sin(t * 1.1 * speed) * 0.1));
        if (sx > 1 && sx < sw - 1) g[sw + sx] = CELL_SAND;
        const wx = Math.floor(sw * (0.72 + Math.cos(t * 0.9 * speed) * 0.1));
        if (wx > 1 && wx < sw - 1) g[sw + wx] = CELL_WATER;
        if (this.stepCount % 6 === 0) {
          const fx = Math.floor(sw * (0.5 + Math.sin(t * 2.2) * 0.06));
          g[(sh - 3) * sw + fx] = CELL_FIRE;
        }
        if (this.stepCount % 18 === 0) {
          const ax = Math.floor(sw * (0.18 + this.rand() * 0.64));
          g[sw + ax] = CELL_ACID;
        }
      }
      for (let y = sh - 2; y >= 1; y--) {
        const dir = ((y + this.stepCount) & 1) === 0 ? 1 : -1;
        for (let xi = 1; xi < sw - 1; xi++) {
          const x = dir > 0 ? xi : sw - 1 - xi;
          const p = y * sw + x;
          const cell = g[p];
          if (cell === CELL_EMPTY || cell === CELL_WOOD) continue;
          const below = p + sw;
          if (cell === CELL_SAND) {
            if (g[below] === CELL_EMPTY || g[below] === CELL_WATER) {
              const tmp = g[below]; g[below] = CELL_SAND; g[p] = tmp;
            } else if (g[below - dir] === CELL_EMPTY) {
              g[below - dir] = CELL_SAND; g[p] = CELL_EMPTY;
            } else if (g[below + dir] === CELL_EMPTY) {
              g[below + dir] = CELL_SAND; g[p] = CELL_EMPTY;
            }
          } else if (cell === CELL_WATER) {
            if (g[below] === CELL_EMPTY) {
              g[below] = CELL_WATER; g[p] = CELL_EMPTY;
            } else if (g[below + dir] === CELL_EMPTY) {
              g[below + dir] = CELL_WATER; g[p] = CELL_EMPTY;
            } else if (g[p + dir] === CELL_EMPTY) {
              g[p + dir] = CELL_WATER; g[p] = CELL_EMPTY;
            } else if (g[p - dir] === CELL_EMPTY) {
              g[p - dir] = CELL_WATER; g[p] = CELL_EMPTY;
            }
          } else if (cell === CELL_ACID) {
            if (g[below] === CELL_WOOD || g[below] === CELL_SAND) {
              g[below] = CELL_EMPTY;
              g[p] = CELL_EMPTY;
            } else if (g[below] === CELL_EMPTY) {
              g[below] = CELL_ACID; g[p] = CELL_EMPTY;
            } else if (g[p + dir] === CELL_EMPTY) {
              g[p + dir] = CELL_ACID; g[p] = CELL_EMPTY;
            }
          } else if (cell === CELL_FIRE) {
            const up = p - sw + (this.rand() > 0.65 ? dir : 0);
            if (y > 2 && g[up] === CELL_EMPTY && this.rand() > 0.14) {
              g[up] = CELL_FIRE;
            }
            g[p] = CELL_EMPTY;
          }
        }
      }
    }

    // 6. Particle Advection & Boids Flocking
    if (set.has('particle_boids')) {
      const b = this.boids;
      const n = this.boidCount;
      // Exponential trail decay
      for (let i = 0; i < this.boidTrail.length; i++) this.boidTrail[i] *= 0.87;
      for (let i = 0; i < n; i++) {
        const bi = i * 4;
        let x = b[bi];
        let y = b[bi + 1];
        let vx = b[bi + 2];
        let vy = b[bi + 3];
        // Strided neighbor sampling keeps flocking O(N) fast while giving real cohesion/separation
        let cohX = 0; let cohY = 0; let aliX = 0; let aliY = 0; let sepX = 0; let sepY = 0; let cnt = 0;
        const stepSample = 14;
        for (let j = (i + 1) % stepSample; j < n; j += stepSample) {
          if (i === j) continue;
          const bj = j * 4;
          const dx = b[bj] - x;
          const dy = b[bj + 1] - y;
          const dSq = dx * dx + dy * dy;
          if (dSq < 1800 && dSq > 1) {
            cohX += b[bj]; cohY += b[bj + 1];
            aliX += b[bj + 2]; aliY += b[bj + 3];
            if (dSq < 280) {
              sepX -= dx / dSq * 22;
              sepY -= dy / dSq * 22;
            }
            cnt++;
          }
        }
        if (cnt > 0) {
          vx += ((cohX / cnt - x) * 0.6 + (aliX / cnt - vx) * 0.08 + sepX * 14) * dt;
          vy += ((cohY / cnt - y) * 0.6 + (aliY / cnt - vy) * 0.08 + sepY * 14) * dt;
        }
        // Curl-like harmonic flow field advection
        vx += Math.sin(y * 0.025 + t * 1.4 * speed) * 42 * intensity * dt;
        vy += Math.cos(x * 0.025 - t * 1.2 * speed) * 42 * intensity * dt;
        const spd = Math.hypot(vx, vy) || 1;
        const maxSpd = 95 * speed * (1 + bassBoost * 0.4);
        if (spd > maxSpd) { vx = (vx / spd) * maxSpd; vy = (vy / spd) * maxSpd; }
        x = (x + vx * dt + W) % W;
        y = (y + vy * dt + H) % H;
        b[bi] = x; b[bi + 1] = y; b[bi + 2] = vx; b[bi + 3] = vy;

        const ix = Math.max(0, Math.min(W - 1, Math.floor(x)));
        const iy = Math.max(0, Math.min(H - 1, Math.floor(y)));
        const ti = (iy * W + ix) * 3;
        const heat = Math.min(1, spd / maxSpd);
        this.boidTrail[ti] = Math.min(2.2, this.boidTrail[ti] + 0.55 + heat * 0.65);
        this.boidTrail[ti + 1] = Math.min(2.2, this.boidTrail[ti + 1] + 0.85);
        this.boidTrail[ti + 2] = Math.min(2.2, this.boidTrail[ti + 2] + 1.0 - heat * 0.35);
      }
    }

    // 7. Eulerian Fluid & Smoke (Navier-Stokes semi-Lagrangian + Jacobi pressure projection)
    if (set.has('eulerian_fluid')) {
      this.stepEulerianFluid(dt, t, speed, intensity + bassBoost * 0.6);
    }

    // 8. Soft-Body Pressurized Jelly
    if (set.has('pressurized_jelly')) {
      for (const jelly of this.jellies) {
        const pts = jelly.points;
        const n = pts.length;
        for (let i = 0; i < n; i++) {
          const p = pts[i];
          const vx = (p.x - p.ox) * 0.992;
          const vy = (p.y - p.oy) * 0.992;
          p.ox = p.x;
          p.oy = p.y;
          p.x += vx;
          p.y += vy + gravity * 0.65 * dtSq;
        }
        solveConstraints(pts, jelly.constraints, 4);
        // Compute signed area (shoelace formula) & apply internal gas pressure force outward
        let area = 0;
        for (let i = 0; i < n; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % n];
          area += a.x * b.y - b.x * a.y;
        }
        area *= 0.5;
        const pressure = ((jelly.restArea * (1 + bassBoost * 0.25)) - Math.abs(area)) * 0.00055 * intensity;
        for (let i = 0; i < n; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % n];
          const ex = b.x - a.x;
          const ey = b.y - a.y;
          const len = Math.hypot(ex, ey) || 1;
          const nx = ey / len;
          const ny = -ex / len;
          a.x -= nx * pressure;
          a.y -= ny * pressure;
          b.x -= nx * pressure;
          b.y -= ny * pressure;
        }
        // Floor/wall bounce with elastic restitution
        for (const p of pts) {
          if (p.x < 4) { p.x = 4; p.ox = p.x + (p.x - p.ox) * 0.6; }
          if (p.x > W - 4) { p.x = W - 4; p.ox = p.x + (p.x - p.ox) * 0.6; }
          if (p.y < 4) { p.y = 4; p.oy = p.y + (p.y - p.oy) * 0.6; }
          if (p.y > H - 4) { p.y = H - 4; p.oy = p.y + (p.y - p.oy) * 0.65 - 0.8 * intensity; }
        }
      }
    }

    this.simTime += dt;
    this.stepCount++;
  }

  private stepEulerianFluid(dt: number, t: number, speed: number, intensity: number): void {
    const fw = this.fluidW;
    const fh = this.fluidH;
    const u = this.fluidU;
    const v = this.fluidV;
    const dye = this.fluidDye;

    // Swirling vortex emitters
    const ex = Math.floor(fw * (0.3 + 0.16 * Math.sin(t * 0.9 * speed)));
    const ey = Math.floor(fh * 0.55);
    const ex2 = Math.floor(fw * (0.7 - 0.16 * Math.sin(t * 1.1 * speed)));
    const ey2 = Math.floor(fh * 0.45);
    const p1 = ey * fw + ex;
    const p2 = ey2 * fw + ex2;
    u[p1] += Math.cos(t * 2.1 * speed) * 28 * intensity;
    v[p1] += Math.sin(t * 2.1 * speed) * 28 * intensity;
    dye[p1] = Math.min(2.5, dye[p1] + 1.45);
    u[p2] += Math.cos(-t * 1.8 * speed) * 28 * intensity;
    v[p2] += Math.sin(-t * 1.8 * speed) * 28 * intensity;
    dye[p2] = Math.min(2.5, dye[p2] + 1.45);

    // Divergence + 6 Jacobi pressure projection iterations
    const div = this.fluidDiv;
    const p = this.fluidP;
    p.fill(0);
    for (let y = 1; y < fh - 1; y++) {
      for (let x = 1; x < fw - 1; x++) {
        const i = y * fw + x;
        div[i] = -0.5 * (u[i + 1] - u[i - 1] + v[i + fw] - v[i - fw]);
      }
    }
    for (let iter = 0; iter < 6; iter++) {
      for (let y = 1; y < fh - 1; y++) {
        for (let x = 1; x < fw - 1; x++) {
          const i = y * fw + x;
          p[i] = (div[i] + p[i - 1] + p[i + 1] + p[i - fw] + p[i + fw]) * 0.25;
        }
      }
    }
    for (let y = 1; y < fh - 1; y++) {
      for (let x = 1; x < fw - 1; x++) {
        const i = y * fw + x;
        u[i] -= 0.5 * (p[i + 1] - p[i - 1]);
        v[i] -= 0.5 * (p[i + fw] - p[i - fw]);
      }
    }

    // Semi-Lagrangian advection
    const advect = (src: Float32Array, dst: Float32Array, decay: number) => {
      for (let y = 1; y < fh - 1; y++) {
        for (let x = 1; x < fw - 1; x++) {
          const i = y * fw + x;
          const bx = Math.max(0.5, Math.min(fw - 1.5, x - u[i] * dt));
          const by = Math.max(0.5, Math.min(fh - 1.5, y - v[i] * dt));
          const x0 = Math.floor(bx);
          const y0 = Math.floor(by);
          const sx = bx - x0;
          const sy = by - y0;
          const i00 = y0 * fw + x0;
          const top = src[i00] * (1 - sx) + src[i00 + 1] * sx;
          const bot = src[i00 + fw] * (1 - sx) + src[i00 + fw + 1] * sx;
          dst[i] = (top * (1 - sy) + bot * sy) * decay;
        }
      }
    };

    advect(u, this.fluidU0, 0.96);
    advect(v, this.fluidV0, 0.96);
    advect(dye, this.fluidDye0, 0.965);
    let tmp = this.fluidU; this.fluidU = this.fluidU0; this.fluidU0 = tmp;
    tmp = this.fluidV; this.fluidV = this.fluidV0; this.fluidV0 = tmp;
    tmp = this.fluidDye; this.fluidDye = this.fluidDye0; this.fluidDye0 = tmp;
  }

  public renderOverlayFrame(
    targetBuf: Uint8Array | Uint8ClampedArray,
    timeSec: number,
    settingsInput: StreamInjectSimSettings,
    audio?: AudioReactiveFrameFeatures,
  ): void {
    const settings = normalizeSimSettings(settingsInput);
    const W = this.width;
    const H = this.height;
    targetBuf.fill(0);
    if (!hasOverlaySimulations(settings)) return;

    const targetT = Math.max(0, timeSec);
    if (!this.initialized || targetT < this.simTime - 0.002 || targetT - this.simTime > 2.5) {
      this.reset(settings);
      this.simTime = targetT > 4 ? targetT - 4 : 0;
    }

    let steps = 0;
    while (this.simTime + FIXED_DT * 0.5 < targetT && steps < 300) {
      this.stepFixed(FIXED_DT, settings, audio);
      steps++;
    }
    if (steps === 0 && targetT === 0) {
      this.stepFixed(FIXED_DT, settings, audio);
    }

    const accent = hexToRgb(settings.colorHex);
    const set = new Set(settings.enabled);

    if (set.has('gray_scott')) this.renderGrayScott(targetBuf, W, H, accent);
    if (set.has('eulerian_fluid')) this.renderEulerianFluid(targetBuf, W, H, accent);
    if (set.has('ripple_tank')) this.renderRippleTank(targetBuf, W, H, accent);
    if (set.has('metaballs')) this.renderMetaballs(targetBuf, W, H, targetT, settings, accent, audio);
    if (set.has('particle_boids')) this.renderParticleBoids(targetBuf, W, H, accent);
    if (set.has('falling_sand')) this.renderFallingSand(targetBuf, W, H);
    if (set.has('pressurized_jelly')) this.renderPressurizedJelly(targetBuf, W, H, accent);
    if (set.has('verlet_cloth')) this.renderVerletCloth(targetBuf, W, H, settings, accent);
    if (set.has('water_buoyancy')) this.renderWaterAndBuoyancy(targetBuf, W, H, targetT, settings, accent);
  }

  private renderRippleTank(buf: Uint8Array | Uint8ClampedArray, W: number, H: number, accent: RGB): void {
    const rw = this.rippleW;
    const rh = this.rippleH;
    for (let y = 0; y < H; y++) {
      const gy = Math.max(1, Math.min(rh - 2, Math.floor((y / H) * rh)));
      for (let x = 0; x < W; x++) {
        const gx = Math.max(1, Math.min(rw - 2, Math.floor((x / W) * rw)));
        const p = gy * rw + gx;
        const dx = this.rippleCurr[p + 1] - this.rippleCurr[p - 1];
        const dy = this.rippleCurr[p + rw] - this.rippleCurr[p - rw];
        const energy = Math.min(1, Math.hypot(dx, dy) * 1.9);
        if (energy < 0.06) continue;
        const spec = Math.max(0, dx * -0.7 + dy * -0.7);
        blendPixel(
          buf, W, H, x, y,
          Math.min(255, Math.round(accent.r * 0.7 + spec * 240)),
          Math.min(255, Math.round(accent.g * 0.9 + spec * 250)),
          Math.min(255, Math.round(accent.b + spec * 255)),
          energy * 0.52,
        );
      }
    }
  }

  private renderGrayScott(buf: Uint8Array | Uint8ClampedArray, W: number, H: number, accent: RGB): void {
    const gw = this.gsW;
    const gh = this.gsH;
    for (let y = 0; y < H; y++) {
      const gy = Math.min(gh - 1, Math.floor((y / H) * gh));
      for (let x = 0; x < W; x++) {
        const gx = Math.min(gw - 1, Math.floor((x / W) * gw));
        const v = this.gsV[gy * gw + gx];
        if (v < 0.14) continue;
        const t = Math.min(1, (v - 0.14) * 3.1);
        blendPixel(
          buf, W, H, x, y,
          Math.round(accent.r * t + 236 * (1 - t) * 0.35),
          Math.round(accent.g * t + 72 * (1 - t) * 0.35),
          Math.round(accent.b * t + 153 * (1 - t) * 0.5),
          t * 0.62,
        );
      }
    }
  }

  private renderFallingSand(buf: Uint8Array | Uint8ClampedArray, W: number, H: number): void {
    const sw = this.sandW;
    const sh = this.sandH;
    for (let y = 0; y < H; y++) {
      const gy = Math.min(sh - 1, Math.floor((y / H) * sh));
      for (let x = 0; x < W; x++) {
        const gx = Math.min(sw - 1, Math.floor((x / W) * sw));
        const cell = this.sandGrid[gy * sw + gx];
        if (cell === CELL_EMPTY) continue;
        if (cell === CELL_SAND) blendPixel(buf, W, H, x, y, 245, 200, 92, 0.94);
        else if (cell === CELL_WATER) blendPixel(buf, W, H, x, y, 56, 189, 248, 0.85);
        else if (cell === CELL_FIRE) blendPixel(buf, W, H, x, y, 255, 115, 36, 0.95);
        else if (cell === CELL_ACID) blendPixel(buf, W, H, x, y, 132, 255, 62, 0.92);
        else if (cell === CELL_WOOD) blendPixel(buf, W, H, x, y, 120, 84, 58, 0.96);
      }
    }
  }

  private renderParticleBoids(buf: Uint8Array | Uint8ClampedArray, W: number, H: number, accent: RGB): void {
    const tr = this.boidTrail;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ti = (y * W + x) * 3;
        const m = tr[ti + 1];
        if (m < 0.04) continue;
        const alpha = Math.min(0.95, m * 0.72);
        addPixel(buf, W, H, x, y, accent.r * tr[ti], accent.g * m, accent.b * tr[ti + 2], alpha);
      }
    }
  }

  private renderEulerianFluid(buf: Uint8Array | Uint8ClampedArray, W: number, H: number, accent: RGB): void {
    const fw = this.fluidW;
    const fh = this.fluidH;
    for (let y = 0; y < H; y++) {
      const gy = Math.min(fh - 1, Math.floor((y / H) * fh));
      for (let x = 0; x < W; x++) {
        const gx = Math.min(fw - 1, Math.floor((x / W) * fw));
        const d = this.fluidDye[gy * fw + gx];
        if (d < 0.05) continue;
        const t = Math.min(1, d * 0.9);
        addPixel(
          buf, W, H, x, y,
          Math.min(255, Math.round(accent.r * 0.65 + t * 180)),
          Math.min(255, Math.round(accent.g * 0.8 + t * 110)),
          Math.min(255, Math.round(accent.b + t * 80)),
          t * 0.68,
        );
      }
    }
  }

  private renderPressurizedJelly(buf: Uint8Array | Uint8ClampedArray, W: number, H: number, accent: RGB): void {
    for (const jelly of this.jellies) {
      const pts = jelly.points;
      const n = pts.length;
      let cx = 0; let cy = 0;
      for (const p of pts) { cx += p.x; cy += p.y; }
      cx /= n; cy /= n;
      const jR = jelly.hueOffset === 0 ? accent.r : 236;
      const jG = jelly.hueOffset === 0 ? accent.g : 72;
      const jB = jelly.hueOffset === 0 ? accent.b : 153;
      for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        drawFilledTriangle(buf, W, H, cx, cy, a.x, a.y, b.x, b.y, jR, jG, jB, 0.42);
      }
      for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        drawCapsuleLine(buf, W, H, a.x, a.y, b.x, b.y, 1.8, 255, 255, 255, 0.85);
      }
    }
  }

  private renderMetaballs(
    buf: Uint8Array | Uint8ClampedArray,
    W: number,
    H: number,
    t: number,
    settings: StreamInjectSimSettings,
    accent: RGB,
    audio?: AudioReactiveFrameFeatures,
  ): void {
    const count = settings.metaballCount;
    const speed = settings.speed;
    const pulse = audio && settings.audioReactive ? 1 + audio.bass * 0.35 * (settings.audioReactiveGain ?? 1) : 1;
    const baseR = Math.min(W, H) * (0.085 + 0.025 * Math.min(1.4, settings.intensity)) * pulse;
    const blobs: Array<{ x: number; y: number; rSq: number }> = [];
    for (let i = 0; i < count; i++) {
      const p = i * 1.618 * Math.PI;
      const cx = W * (0.5 + 0.30 * Math.sin(t * (0.52 + i * 0.14) * speed + p));
      const cy = H * (0.48 + 0.25 * Math.cos(t * (0.41 + i * 0.17) * speed + p * 1.3));
      const r = baseR * (0.76 + 0.28 * Math.sin(i * 2.1 + t * 0.6 * speed));
      blobs.push({ x: cx, y: cy, rSq: r * r });
    }
    const pad = baseR * 2.4;
    let minX = W; let maxX = 0; let minY = H; let maxY = 0;
    for (const b of blobs) {
      if (b.x - pad < minX) minX = b.x - pad;
      if (b.x + pad > maxX) maxX = b.x + pad;
      if (b.y - pad < minY) minY = b.y - pad;
      if (b.y + pad > maxY) maxY = b.y + pad;
    }
    const sx = Math.max(0, Math.floor(minX));
    const ex = Math.min(W - 1, Math.ceil(maxX));
    const sy = Math.max(0, Math.floor(minY));
    const ey = Math.min(H - 1, Math.ceil(maxY));

    for (let y = sy; y <= ey; y++) {
      for (let x = sx; x <= ex; x++) {
        let field = 0; let gx = 0; let gy = 0;
        for (let i = 0; i < count; i++) {
          const b = blobs[i];
          const dx = x - b.x;
          const dy = y - b.y;
          const dSq = dx * dx + dy * dy + 16;
          const contrib = b.rSq / dSq;
          field += contrib;
          const gFactor = (2 * contrib) / dSq;
          gx -= dx * gFactor;
          gy -= dy * gFactor;
        }
        if (field < 0.66) continue;
        if (field < 1.0) {
          const halo = (field - 0.66) / 0.34;
          blendPixel(buf, W, H, x, y, accent.r, accent.g, accent.b, halo * halo * 0.34);
          continue;
        }
        const gLen = Math.hypot(gx, gy) + 0.001;
        const nx = gx / gLen;
        const ny = gy / gLen;
        const nz = Math.min(1, 0.35 + (field - 1.0) * 0.55);
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const ndl = Math.max(0, (nx * -0.45 + ny * -0.62 + nz * 0.64) / nLen);
        const spec = Math.pow(ndl, 10) * 0.95;
        const rim = Math.pow(Math.max(0, 1 - nz / nLen), 2.2);
        const edgeAA = Math.min(1, (field - 1.0) * 6.5);
        blendPixel(
          buf, W, H, x, y,
          Math.min(255, Math.round(accent.r * (0.35 + 0.65 * ndl) + 255 * spec + 180 * rim * 0.45)),
          Math.min(255, Math.round(accent.g * (0.35 + 0.65 * ndl) + 255 * spec + 235 * rim * 0.4)),
          Math.min(255, Math.round(accent.b * (0.45 + 0.55 * ndl) + 255 * spec + 255 * rim * 0.55)),
          (0.72 + rim * 0.25) * edgeAA,
        );
      }
    }
  }

  private renderVerletCloth(buf: Uint8Array | Uint8ClampedArray, W: number, H: number, settings: StreamInjectSimSettings, accent: RGB): void {
    if (settings.clothPinMode === 'banner' || settings.clothPinMode === 'both') {
      const idx = (r: number, c: number) => r * this.clothCols + c;
      const pFirst = this.clothPoints[idx(0, 0)];
      const pLast = this.clothPoints[idx(0, this.clothCols - 1)];
      drawCapsuleLine(buf, W, H, pFirst.x - 4, pFirst.y, pLast.x + 4, pLast.y, 2.2, 226, 232, 240, 0.85);
      for (let r = 0; r < this.clothRows - 1; r++) {
        for (let c = 0; c < this.clothCols - 1; c++) {
          const p00 = this.clothPoints[idx(r, c)];
          const p10 = this.clothPoints[idx(r, c + 1)];
          const p01 = this.clothPoints[idx(r + 1, c)];
          const p11 = this.clothPoints[idx(r + 1, c + 1)];
          const slopeX = (p10.y - p00.y) / (Math.abs(p10.x - p00.x) + 4);
          const shade = Math.max(0.32, Math.min(1.28, 0.78 + slopeX * 0.55 + Math.sin(r * 0.55) * 0.08));
          const stripe = r === this.clothRows - 2 ? 1.25 : 1;
          const cr = Math.min(255, Math.round(accent.r * shade * stripe));
          const cg = Math.min(255, Math.round(accent.g * shade * stripe));
          const cb = Math.min(255, Math.round(accent.b * shade * stripe));
          drawFilledTriangle(buf, W, H, p00.x, p00.y, p10.x, p10.y, p11.x, p11.y, cr, cg, cb, 0.78);
          drawFilledTriangle(buf, W, H, p00.x, p00.y, p11.x, p11.y, p01.x, p01.y, cr, cg, cb, 0.74);
          if (r === this.clothRows - 2) drawCapsuleLine(buf, W, H, p01.x, p01.y, p11.x, p11.y, 1.0, 255, 255, 255, 0.72);
        }
      }
    }
    if (settings.clothPinMode === 'ropes' || settings.clothPinMode === 'both') {
      for (const rope of this.ropes) {
        const pts = rope.points;
        for (let i = 0; i < pts.length - 1; i++) {
          drawCapsuleLine(buf, W, H, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, 2.0, accent.r, accent.g, accent.b, 0.92);
          drawCapsuleLine(buf, W, H, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, 0.8, 255, 255, 255, 0.65);
        }
        const tip = pts[pts.length - 1];
        drawFilledCircle(buf, W, H, tip.x, tip.y, 8, accent.r, accent.g, accent.b, 0.32, 3.0);
        drawFilledCircle(buf, W, H, tip.x, tip.y, 4.5, 245, 250, 255, 0.95, 1.0);
      }
    }
  }

  private renderWaterAndBuoyancy(buf: Uint8Array | Uint8ClampedArray, W: number, H: number, t: number, settings: StreamInjectSimSettings, accent: RGB): void {
    const surfaceYs = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      surfaceYs[x] = waterSurfaceHeight(x / Math.max(1, W - 1), t, H, settings.waterLevel, settings.speed, settings.intensity);
    }
    for (let i = 0; i < this.buoys.length; i++) {
      const b = this.buoys[i];
      const bx = W * Math.max(0.08, Math.min(0.92, b.xNorm + Math.sin(t * 0.45 * settings.speed + i * 2.1) * 0.02));
      const mastTopX = bx + Math.sin(b.angle) * b.radius * 1.45;
      const mastTopY = b.y - Math.cos(b.angle) * b.radius * 1.45;
      drawFilledCircle(buf, W, H, bx, b.y, b.radius * 0.72, 236, 72, 153, 0.92, 1.2);
      drawFilledCircle(buf, W, H, bx, b.y, b.radius * 0.45, 255, 255, 255, 0.85, 1.0);
      drawCapsuleLine(buf, W, H, bx, b.y, mastTopX, mastTopY, 1.6, 226, 232, 240, 0.95);
      const pulse = 0.55 + 0.45 * Math.sin(t * 5.0 * settings.speed + i * 1.9);
      drawFilledCircle(buf, W, H, mastTopX, mastTopY, 6, 251, 191, 36, 0.35 * pulse, 2.5);
      drawFilledCircle(buf, W, H, mastTopX, mastTopY, 2.6, 255, 248, 220, 0.95, 0.8);
    }
    for (let x = 0; x < W; x++) {
      const sy = surfaceYs[x];
      const yStart = Math.max(0, Math.floor(sy));
      const maxDepth = Math.max(1, H - yStart);
      for (let y = yStart; y < H; y++) {
        const depth = (y - sy) / maxDepth;
        const fresnel = Math.exp(-depth * 7.5);
        const caustic = Math.max(0, Math.sin(x * 0.055 + t * 2.2 * settings.speed + depth * 4.5) * Math.cos(y * 0.08 - t * 1.7 * settings.speed));
        const cg = caustic * (1 - depth) * 0.38;
        blendPixel(
          buf, W, H, x, y,
          Math.min(255, Math.round(accent.r * (0.18 + fresnel * 0.65) + 190 * cg)),
          Math.min(255, Math.round(accent.g * (0.28 + fresnel * 0.68) + 235 * cg)),
          Math.min(255, Math.round(accent.b * (0.48 + fresnel * 0.52) + 255 * cg)),
          Math.min(0.84, 0.36 + depth * 0.42 + fresnel * 0.22),
        );
      }
      const crestY = Math.round(sy);
      blendPixel(buf, W, H, x, crestY - 1, 255, 255, 255, 0.45);
      blendPixel(buf, W, H, x, crestY, 240, 253, 255, 0.92);
      blendPixel(buf, W, H, x, crestY + 1, accent.r, accent.g, accent.b, 0.78);
      blendPixel(buf, W, H, x, crestY + 2, accent.r, accent.g, accent.b, 0.32);
    }
  }
}

// =========================================================================
// True Pixel-Buffer Luminance Pixel Sorting (O(N) Counting Sort per span)
// =========================================================================

const bucketCounts = new Int32Array(256);
const bucketOffsets = new Int32Array(256);

export function applyPixelSortingInPlace(
  buf: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  options: {
    direction: 'vertical' | 'horizontal';
    threshold: number;
    intensity: number;
    timeSec: number;
    speed: number;
  },
): void {
  const lowThresh = Math.max(0.08, Math.min(0.92, options.threshold));
  const highThresh = 0.985;
  const maxSpan = Math.max(
    18,
    Math.round((options.direction === 'vertical' ? height : width) * Math.min(0.95, 0.32 + options.intensity * 0.28)),
  );
  const breath = Math.sin(options.timeSec * 1.9 * options.speed) * 0.035;
  const loByte = Math.max(10, Math.min(242, Math.round((lowThresh + breath) * 255)));
  const hiByte = Math.round(highThresh * 255);

  const lineMaxLen = Math.max(width, height);
  const scratchR = new Uint8Array(lineMaxLen);
  const scratchG = new Uint8Array(lineMaxLen);
  const scratchB = new Uint8Array(lineMaxLen);
  const scratchA = new Uint8Array(lineMaxLen);
  const scratchL = new Uint8Array(lineMaxLen);
  const sortedR = new Uint8Array(lineMaxLen);
  const sortedG = new Uint8Array(lineMaxLen);
  const sortedB = new Uint8Array(lineMaxLen);
  const sortedA = new Uint8Array(lineMaxLen);

  const sortSpan = (spanLen: number) => {
    bucketCounts.fill(0);
    for (let k = 0; k < spanLen; k++) bucketCounts[scratchL[k]]++;
    let acc = 0;
    for (let b = 0; b < 256; b++) { bucketOffsets[b] = acc; acc += bucketCounts[b]; }
    for (let k = 0; k < spanLen; k++) {
      const dst = bucketOffsets[scratchL[k]]++;
      sortedR[dst] = scratchR[k];
      sortedG[dst] = scratchG[k];
      sortedB[dst] = scratchB[k];
      sortedA[dst] = scratchA[k];
    }
  };

  if (options.direction === 'horizontal') {
    for (let y = 0; y < height; y++) {
      const rowBase = y * width;
      let x = 0;
      while (x < width) {
        const i0 = (rowBase + x) * 4;
        const l0 = (buf[i0] * 77 + buf[i0 + 1] * 150 + buf[i0 + 2] * 29) >> 8;
        if (l0 < loByte || l0 > hiByte) { x++; continue; }
        const start = x;
        let len = 0;
        while (x < width && len < maxSpan) {
          const idx = (rowBase + x) * 4;
          const lum = (buf[idx] * 77 + buf[idx + 1] * 150 + buf[idx + 2] * 29) >> 8;
          if (lum < loByte || lum > hiByte) break;
          scratchR[len] = buf[idx]; scratchG[len] = buf[idx + 1]; scratchB[len] = buf[idx + 2]; scratchA[len] = buf[idx + 3]; scratchL[len] = lum;
          len++; x++;
        }
        if (len >= 3) {
          sortSpan(len);
          for (let k = 0; k < len; k++) {
            const idx = (rowBase + start + k) * 4;
            buf[idx] = sortedR[k]; buf[idx + 1] = sortedG[k]; buf[idx + 2] = sortedB[k]; buf[idx + 3] = sortedA[k];
          }
        }
      }
    }
  } else {
    for (let x = 0; x < width; x++) {
      let y = 0;
      while (y < height) {
        const i0 = (y * width + x) * 4;
        const l0 = (buf[i0] * 77 + buf[i0 + 1] * 150 + buf[i0 + 2] * 29) >> 8;
        if (l0 < loByte || l0 > hiByte) { y++; continue; }
        const start = y;
        let len = 0;
        while (y < height && len < maxSpan) {
          const idx = (y * width + x) * 4;
          const lum = (buf[idx] * 77 + buf[idx + 1] * 150 + buf[idx + 2] * 29) >> 8;
          if (lum < loByte || lum > hiByte) break;
          scratchR[len] = buf[idx]; scratchG[len] = buf[idx + 1]; scratchB[len] = buf[idx + 2]; scratchA[len] = buf[idx + 3]; scratchL[len] = lum;
          len++; y++;
        }
        if (len >= 3) {
          sortSpan(len);
          for (let k = 0; k < len; k++) {
            const idx = ((start + k) * width + x) * 4;
            buf[idx] = sortedR[k]; buf[idx + 1] = sortedG[k]; buf[idx + 2] = sortedB[k]; buf[idx + 3] = sortedA[k];
          }
        }
      }
    }
  }
}
