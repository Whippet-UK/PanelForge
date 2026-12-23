/**
 * Zero-dependency RGBA Pixel-Buffer FX Engine for StreamInject.
 * Executes real temporal ring-buffer effects, lookup-grid warps, block/bitplane
 * stylization, and blue-noise stipple dithering identically in Browser & Node.js.
 */
import type { StreamInjectPhysicsFxTag } from '../types/streamInject';
import type { AudioReactiveFrameFeatures } from './streamInjectAudioReactive';

export const PIXEL_BUFFER_FX_TAGS: ReadonlySet<StreamInjectPhysicsFxTag> = new Set([
  'temporal_rgb_echo',
  'slit_scan',
  'optical_flow_warp',
  'droste_zoom',
  'voronoi_shatter',
  'jpeg_dct_blocks',
  'ascii_braille',
  'kuwahara_oil',
  'bitplane_slicing',
  'blue_noise_dither',
  'iridescence',
  'reaction_diffusion_edge',
]);

export function hasPixelBufferFx(tags?: readonly StreamInjectPhysicsFxTag[] | null): boolean {
  if (!tags || tags.length === 0) return false;
  return tags.some((t) => PIXEL_BUFFER_FX_TAGS.has(t));
}

/** Generate a deterministic 64x64 tileable high-frequency blue-noise-like threshold map. */
function buildBlueNoiseTile(size = 64): Uint8Array {
  const tile = new Uint8Array(size * size);
  // Interleaved gradient noise gives crisp blue-noise spectral distribution with zero banding
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const val = (52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1;
      tile[y * size + x] = Math.max(0, Math.min(255, Math.round(val * 255)));
    }
  }
  return tile;
}

const BLUE_NOISE_SIZE = 64;
const BLUE_NOISE_TILE = buildBlueNoiseTile(BLUE_NOISE_SIZE);

interface VoronoiCellData {
  cellX: Int16Array;
  cellY: Int16Array;
  edgeMask: Uint8Array;
}

export class StreamInjectPixelFxSession {
  private width = 0;
  private height = 0;
  private ringSize = 10;
  private ring: Uint8Array[] = [];
  private ringHead = 0;
  private ringCount = 0;
  private scratch: Uint8Array = new Uint8Array(0);
  private prevGray: Float32Array = new Float32Array(0);
  private hasPrevGray = false;
  private drosteMap: Int32Array | null = null;
  private voronoi: VoronoiCellData | null = null;

  constructor(width: number, height: number) {
    this.resize(width, height);
  }

  public resize(width: number, height: number): void {
    const nw = Math.max(32, Math.floor(width));
    const nh = Math.max(32, Math.floor(height));
    if (nw === this.width && nh === this.height) return;
    this.width = nw;
    this.height = nh;
    const len = nw * nh * 4;
    this.scratch = new Uint8Array(len);
    this.ring = Array.from({ length: this.ringSize }, () => new Uint8Array(len));
    this.ringHead = 0;
    this.ringCount = 0;
    this.prevGray = new Float32Array(nw * nh);
    this.hasPrevGray = false;
    this.drosteMap = null;
    this.voronoi = null;
  }

  public reset(): void {
    this.ringHead = 0;
    this.ringCount = 0;
    this.hasPrevGray = false;
  }

  private getDrosteMap(): Int32Array {
    if (this.drosteMap) return this.drosteMap;
    const W = this.width;
    const H = this.height;
    const map = new Int32Array(W * H * 2);
    const cx = W * 0.5;
    const cy = H * 0.5;
    const maxR = Math.hypot(cx, cy);
    const rInner = maxR * 0.22;
    const logRatio = Math.log(maxR / rInner);

    for (let y = 0; y < H; y++) {
      const dy = y - cy;
      for (let x = 0; x < W; x++) {
        const dx = x - cx;
        const r = Math.max(0.5, Math.hypot(dx, dy));
        const theta = Math.atan2(dy, dx);
        let lr = Math.log(r / rInner) / logRatio;
        lr = ((lr % 1) + 1) % 1;
        const mappedR = rInner * Math.exp(lr * logRatio);
        const sx = Math.max(0, Math.min(W - 1, Math.round(cx + Math.cos(theta + lr * 0.35) * mappedR * 0.58)));
        const sy = Math.max(0, Math.min(H - 1, Math.round(cy + Math.sin(theta + lr * 0.35) * mappedR * 0.58)));
        const p = (y * W + x) * 2;
        map[p] = sx;
        map[p + 1] = sy;
      }
    }
    this.drosteMap = map;
    return map;
  }

  private getVoronoiData(): VoronoiCellData {
    if (this.voronoi) return this.voronoi;
    const W = this.width;
    const H = this.height;
    const cellCount = 26;
    const seeds: Array<{ x: number; y: number; ox: number; oy: number }> = [];
    // Deterministic seeded LCG
    let seed = 133742;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < cellCount; i++) {
      seeds.push({
        x: rand() * W,
        y: rand() * H,
        ox: Math.round((rand() - 0.5) * 18),
        oy: Math.round((rand() - 0.5) * 14),
      });
    }
    const cellX = new Int16Array(W * H);
    const cellY = new Int16Array(W * H);
    const edgeMask = new Uint8Array(W * H);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let best = 1e12;
        let second = 1e12;
        let bestIdx = 0;
        for (let i = 0; i < cellCount; i++) {
          const dx = x - seeds[i].x;
          const dy = y - seeds[i].y;
          const d = dx * dx + dy * dy;
          if (d < best) {
            second = best;
            best = d;
            bestIdx = i;
          } else if (d < second) {
            second = d;
          }
        }
        const p = y * W + x;
        cellX[p] = seeds[bestIdx].ox;
        cellY[p] = seeds[bestIdx].oy;
        const gap = Math.sqrt(second) - Math.sqrt(best);
        edgeMask[p] = gap < 2.2 ? Math.round((1 - gap / 2.2) * 255) : 0;
      }
    }
    this.voronoi = { cellX, cellY, edgeMask };
    return this.voronoi;
  }

  private pushRing(frame: Uint8Array | Uint8ClampedArray): void {
    this.ring[this.ringHead].set(frame);
    this.ringHead = (this.ringHead + 1) % this.ringSize;
    if (this.ringCount < this.ringSize) this.ringCount++;
  }

  private getPastFrame(framesAgo: number): Uint8Array {
    const clamped = Math.max(0, Math.min(this.ringCount - 1, framesAgo));
    const idx = (this.ringHead - 1 - clamped + this.ringSize * 2) % this.ringSize;
    return this.ring[idx];
  }

  public applyStack(
    buf: Uint8Array | Uint8ClampedArray,
    tags: readonly StreamInjectPhysicsFxTag[],
    timeSec: number,
    audio?: AudioReactiveFrameFeatures,
  ): void {
    const set = new Set(tags);
    const W = this.width;
    const H = this.height;
    const needsHistory = set.has('temporal_rgb_echo') || set.has('slit_scan');
    if (needsHistory) {
      this.pushRing(buf);
    }

    // 1. Temporal RGB Channel Echo (R=t, G=t-2, B=t-4)
    if (set.has('temporal_rgb_echo') && this.ringCount > 1) {
      const fG = this.getPastFrame(2);
      const fB = this.getPastFrame(4);
      const len = W * H * 4;
      for (let i = 0; i < len; i += 4) {
        buf[i + 1] = fG[i + 1];
        buf[i + 2] = fB[i + 2];
      }
    }

    // 2. Slit-Scan Time Displacement
    if (set.has('slit_scan') && this.ringCount > 1) {
      this.scratch.set(buf);
      for (let y = 0; y < H; y++) {
        const wave = 0.5 + 0.5 * Math.sin((y / Math.max(1, H)) * Math.PI * 2 + timeSec * 1.6);
        const ago = Math.round(wave * (this.ringCount - 1));
        const src = this.getPastFrame(ago);
        const rowOff = y * W * 4;
        buf.set(src.subarray(rowOff, rowOff + W * 4), rowOff);
      }
    }

    // 3. Optical Flow-Driven Velocity Warp
    if (set.has('optical_flow_warp')) {
      const currGray = new Float32Array(W * H);
      for (let p = 0, i = 0; p < W * H; p++, i += 4) {
        currGray[p] = buf[i] * 0.299 + buf[i + 1] * 0.587 + buf[i + 2] * 0.114;
      }
      if (this.hasPrevGray) {
        this.scratch.set(buf);
        const gain = (audio ? 1 + audio.bass * 1.4 : 1) * 0.28;
        for (let y = 1; y < H - 1; y++) {
          for (let x = 1; x < W - 1; x++) {
            const p = y * W + x;
            const gx = currGray[p + 1] - currGray[p - 1];
            const gy = currGray[p + W] - currGray[p - W];
            const dt = currGray[p] - this.prevGray[p];
            const denom = gx * gx + gy * gy + 120;
            const dx = Math.max(-12, Math.min(12, (-dt * gx * gain * 18) / denom));
            const dy = Math.max(-12, Math.min(12, (-dt * gy * gain * 18) / denom));
            const sx = Math.max(0, Math.min(W - 1, Math.round(x + dx)));
            const sy = Math.max(0, Math.min(H - 1, Math.round(y + dy)));
            const di = p * 4;
            const si = (sy * W + sx) * 4;
            buf[di] = this.scratch[si];
            buf[di + 1] = this.scratch[si + 1];
            buf[di + 2] = this.scratch[si + 2];
          }
        }
      }
      this.prevGray.set(currGray);
      this.hasPrevGray = true;
    }

    // 4. Droste / Infinite Recursive Zoom
    if (set.has('droste_zoom')) {
      const map = this.getDrosteMap();
      this.scratch.set(buf);
      for (let p = 0; p < W * H; p++) {
        const sx = map[p * 2];
        const sy = map[p * 2 + 1];
        const di = p * 4;
        const si = (sy * W + sx) * 4;
        buf[di] = this.scratch[si];
        buf[di + 1] = this.scratch[si + 1];
        buf[di + 2] = this.scratch[si + 2];
      }
    }

    // 5. Shatter / Voronoi Glass Refraction & Beveled Highlights
    if (set.has('voronoi_shatter')) {
      const { cellX, cellY, edgeMask } = this.getVoronoiData();
      this.scratch.set(buf);
      const scale = audio ? 1 + audio.treble * 0.9 : 1;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const p = y * W + x;
          const sx = Math.max(0, Math.min(W - 1, Math.round(x + cellX[p] * scale)));
          const sy = Math.max(0, Math.min(H - 1, Math.round(y + cellY[p] * scale)));
          const di = p * 4;
          const si = (sy * W + sx) * 4;
          const edge = edgeMask[p];
          buf[di] = Math.min(255, this.scratch[si] + ((edge * 190) >> 8));
          buf[di + 1] = Math.min(255, this.scratch[si + 1] + ((edge * 235) >> 8));
          buf[di + 2] = Math.min(255, this.scratch[si + 2] + edge);
        }
      }
    }

    // 6. Kuwahara / Oil Paint Edge-Preserving Smoothing (fast 4-quadrant radius=2)
    if (set.has('kuwahara_oil')) {
      this.scratch.set(buf);
      const qOffsets = [
        [-2, 0, -2, 0],
        [0, 2, -2, 0],
        [-2, 0, 0, 2],
        [0, 2, 0, 2],
      ];
      for (let y = 2; y < H - 2; y++) {
        for (let x = 2; x < W - 2; x++) {
          let bestVar = 1e12;
          let bestR = this.scratch[(y * W + x) * 4];
          let bestG = this.scratch[(y * W + x) * 4 + 1];
          let bestB = this.scratch[(y * W + x) * 4 + 2];
          for (let q = 0; q < 4; q++) {
            const [x0, x1, y0, y1] = qOffsets[q];
            let sr = 0;
            let sg = 0;
            let sb = 0;
            let sl = 0;
            let sl2 = 0;
            for (let dy = y0; dy <= y1; dy++) {
              const rOff = (y + dy) * W;
              for (let dx = x0; dx <= x1; dx++) {
                const si = (rOff + x + dx) * 4;
                const r = this.scratch[si];
                const g = this.scratch[si + 1];
                const b = this.scratch[si + 2];
                const l = (r * 77 + g * 150 + b * 29) >> 8;
                sr += r;
                sg += g;
                sb += b;
                sl += l;
                sl2 += l * l;
              }
            }
            const inv = 1 / 9;
            const ml = sl * inv;
            const variance = sl2 * inv - ml * ml;
            if (variance < bestVar) {
              bestVar = variance;
              bestR = Math.round(sr * inv);
              bestG = Math.round(sg * inv);
              bestB = Math.round(sb * inv);
            }
          }
          const di = (y * W + x) * 4;
          buf[di] = bestR;
          buf[di + 1] = bestG;
          buf[di + 2] = bestB;
        }
      }
    }

    // 7. JPEG / 8x8 Macroblock Compression Artifacts
    if (set.has('jpeg_dct_blocks')) {
      const blk = 8;
      for (let by = 0; by < H; by += blk) {
        const yEnd = Math.min(H, by + blk);
        for (let bx = 0; bx < W; bx += blk) {
          const xEnd = Math.min(W, bx + blk);
          let sr = 0;
          let sg = 0;
          let sb = 0;
          let cnt = 0;
          for (let y = by; y < yEnd; y++) {
            for (let x = bx; x < xEnd; x++) {
              const i = (y * W + x) * 4;
              sr += buf[i];
              sg += buf[i + 1];
              sb += buf[i + 2];
              cnt++;
            }
          }
          const ar = sr / cnt;
          const ag = sg / cnt;
          const ab = sb / cnt;
          const qr = Math.round(ar / 32) * 32;
          const qg = Math.round(ag / 32) * 32;
          const qb = Math.round(ab / 32) * 32;
          for (let y = by; y < yEnd; y++) {
            for (let x = bx; x < xEnd; x++) {
              const i = (y * W + x) * 4;
              const edgeRing = x === bx || y === by ? 10 : 0;
              buf[i] = Math.max(0, Math.min(255, Math.round(buf[i] * 0.35 + qr * 0.65) + edgeRing));
              buf[i + 1] = Math.max(0, Math.min(255, Math.round(buf[i + 1] * 0.3 + qg * 0.7)));
              buf[i + 2] = Math.max(0, Math.min(255, Math.round(buf[i + 2] * 0.25 + qb * 0.75) - edgeRing));
            }
          }
        }
      }
    }

    // 8. Bitplane Slicing (harsh 2-bit digital posterization / bit isolation)
    if (set.has('bitplane_slicing')) {
      const len = W * H * 4;
      for (let i = 0; i < len; i += 4) {
        buf[i] = (buf[i] & 0xc0) ^ ((buf[i] & 0x20) ? 0x3f : 0);
        buf[i + 1] = (buf[i + 1] & 0xc0) ^ ((buf[i + 1] & 0x20) ? 0x3f : 0);
        buf[i + 2] = (buf[i + 2] & 0xc0) ^ ((buf[i + 2] & 0x20) ? 0x3f : 0);
      }
    }

    // 9. Blue-Noise Stipple Dithering
    if (set.has('blue_noise_dither')) {
      for (let y = 0; y < H; y++) {
        const ny = (y & (BLUE_NOISE_SIZE - 1)) * BLUE_NOISE_SIZE;
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const lum = (buf[i] * 77 + buf[i + 1] * 150 + buf[i + 2] * 29) >> 8;
          const thresh = BLUE_NOISE_TILE[ny + (x & (BLUE_NOISE_SIZE - 1))];
          if (lum > thresh) {
            buf[i] = Math.min(255, Math.round(buf[i] * 1.15 + 32));
            buf[i + 1] = Math.min(255, Math.round(buf[i + 1] * 1.15 + 42));
            buf[i + 2] = Math.min(255, Math.round(buf[i + 2] * 1.15 + 48));
          } else {
            buf[i] = (buf[i] * 35) >> 8;
            buf[i + 1] = (buf[i + 1] * 40) >> 8;
            buf[i + 2] = (buf[i + 2] * 55) >> 8;
          }
        }
      }
    }

    // 10. ASCII / Unicode Braille Dot Matrix
    if (set.has('ascii_braille')) {
      this.scratch.set(buf);
      const cellW = 4;
      const cellH = 6;
      for (let cy = 0; cy < H; cy += cellH) {
        for (let cx = 0; cx < W; cx += cellW) {
          let sumL = 0;
          let cnt = 0;
          for (let dy = 0; dy < cellH && cy + dy < H; dy++) {
            for (let dx = 0; dx < cellW && cx + dx < W; dx++) {
              const si = ((cy + dy) * W + (cx + dx)) * 4;
              sumL += (this.scratch[si] * 77 + this.scratch[si + 1] * 150 + this.scratch[si + 2] * 29) >> 8;
              cnt++;
            }
          }
          const avg = cnt > 0 ? sumL / cnt : 0;
          // Render 2x3 phosphor Braille dot glyphs proportional to cell luminance
          for (let dy = 0; dy < cellH && cy + dy < H; dy++) {
            for (let dx = 0; dx < cellW && cx + dx < W; dx++) {
              const di = ((cy + dy) * W + (cx + dx)) * 4;
              const isDot = (dx === 1 || dx === 3) && (dy === 1 || dy === 3 || dy === 5);
              const dotRank = (dx === 1 ? 0 : 1) + (dy === 1 ? 0 : dy === 3 ? 2 : 4);
              const lit = isDot && avg > dotRank * 36 + 18;
              if (lit) {
                buf[di] = 52;
                buf[di + 1] = Math.min(255, Math.round(180 + avg * 0.3));
                buf[di + 2] = 195;
              } else {
                buf[di] = 6;
                buf[di + 1] = 12;
                buf[di + 2] = 18;
              }
            }
          }
        }
      }
    }

    // 11. Iridescence / Thin-Film Interference (oil-slick spectral phase sheen)
    if (set.has('iridescence')) {
      const invW = 1 / Math.max(1, W);
      const invH = 1 / Math.max(1, H);
      const phaseShift = timeSec * 1.35 + (audio ? audio.mid * 2.1 : 0);
      for (let y = 0; y < H; y++) {
        const vy = y * invH - 0.5;
        for (let x = 0; x < W; x++) {
          const vx = x * invW - 0.5;
          const i = (y * W + x) * 4;
          const r = buf[i];
          const g = buf[i + 1];
          const b = buf[i + 2];
          const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
          const dist = Math.hypot(vx, vy);
          const phi = lum * 9.5 + dist * 6.5 + phaseShift;
          // Three-band spectral cosine interference (R/G/B offset by 2π/3)
          const ir = 0.5 + 0.5 * Math.cos(phi);
          const ig = 0.5 + 0.5 * Math.cos(phi + 2.094395);
          const ib = 0.5 + 0.5 * Math.cos(phi + 4.18879);
          const weight = 0.22 + 0.48 * Math.min(1, lum * 1.25 + dist * 0.45);
          buf[i] = Math.max(0, Math.min(255, Math.round(r * (1 - weight * 0.5) + ir * 255 * weight)));
          buf[i + 1] = Math.max(0, Math.min(255, Math.round(g * (1 - weight * 0.5) + ig * 255 * weight)));
          buf[i + 2] = Math.max(0, Math.min(255, Math.round(b * (1 - weight * 0.5) + ib * 255 * weight)));
        }
      }
    }

    // 12. Reaction-Diffusion Edge (luminance edge-seeded fast Turing coral outline)
    if (set.has('reaction_diffusion_edge')) {
      const n = W * H;
      const gray = new Float32Array(n);
      const vField = new Float32Array(n);
      const vNext = new Float32Array(n);
      for (let p = 0, i = 0; p < n; p++, i += 4) {
        gray[p] = (buf[i] * 0.299 + buf[i + 1] * 0.587 + buf[i + 2] * 0.114) / 255;
      }
      // Seed Turing field from Sobel-magnitude luminance edges + organic modulation
      for (let y = 1; y < H - 1; y++) {
        const row = y * W;
        for (let x = 1; x < W - 1; x++) {
          const p = row + x;
          const gx =
            gray[p + 1 - W] + 2 * gray[p + 1] + gray[p + 1 + W] -
            (gray[p - 1 - W] + 2 * gray[p - 1] + gray[p - 1 + W]);
          const gy =
            gray[p - 1 + W] + 2 * gray[p + W] + gray[p + 1 + W] -
            (gray[p - 1 - W] + 2 * gray[p - W] + gray[p + 1 - W]);
          const mag = Math.min(1, Math.hypot(gx, gy) * 1.4);
          const coral = 0.5 + 0.5 * Math.sin(x * 0.42 + timeSec * 0.9) * Math.cos(y * 0.42 - timeSec * 0.7);
          vField[p] = mag > 0.12 ? Math.min(1, mag * (0.6 + 0.7 * coral)) : 0;
        }
      }
      // Two fast Laplacian reaction-diffusion smoothing/sharpening passes
      const boost = audio ? 0.16 + audio.treble * 0.14 : 0.16;
      for (let step = 0; step < 2; step++) {
        for (let y = 1; y < H - 1; y++) {
          const row = y * W;
          for (let x = 1; x < W - 1; x++) {
            const p = row + x;
            const avg = (vField[p - 1] + vField[p + 1] + vField[p - W] + vField[p + W]) * 0.25;
            const val = vField[p];
            const react = val + (avg - val) * 0.35 + (val * (1 - val) * (val - 0.32)) * (1.1 + boost);
            vNext[p] = Math.max(0, Math.min(1, react));
          }
        }
        vField.set(vNext);
      }
      // Composite glowing organic teal/coral Turing contours
      for (let p = 0, i = 0; p < n; p++, i += 4) {
        const edge = vField[p];
        if (edge > 0.04) {
          buf[i] = Math.max(0, Math.min(255, Math.round(buf[i] * (1 - edge * 0.35) + edge * 94)));
          buf[i + 1] = Math.max(0, Math.min(255, Math.round(buf[i + 1] * (1 - edge * 0.25) + edge * 238)));
          buf[i + 2] = Math.max(0, Math.min(255, Math.round(buf[i + 2] * (1 - edge * 0.2) + edge * 218)));
        }
      }
    }
  }
}
