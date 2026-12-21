import sharp from 'sharp';

export type SvgVectorizeMode = 'smooth' | 'crisp';

export interface SvgVectorizeOptions {
  /** Number of quantized flat-color layers (2–16, default 8). */
  colors?: number;
  /** Maximum traced dimension in pixels while preserving aspect ratio (32–512, default 256). */
  maxSize?: number;
  /** Minimum connected pixel area to keep; drops smaller noise specks (1–64, default 2). */
  minArea?: number;
  /** Ramer–Douglas–Peucker simplification tolerance in traced pixels (0–4, default 0.75). */
  simplifyTolerance?: number;
  /** Alpha cutoff below which pixels are treated as transparent (1–254, default 128). */
  alphaThreshold?: number;
  /** Curve output mode: 'smooth' uses quadratic midpoint curves; 'crisp' uses exact straight segments. */
  mode?: SvgVectorizeMode;
}

export interface SvgVectorizeResult {
  svg: string;
  svgBytes: number;
  width: number;
  height: number;
  tracedWidth: number;
  tracedHeight: number;
  colorCount: number;
  palette: string[];
  pathCount: number;
  nodeCount: number;
  mode: SvgVectorizeMode;
  elapsedMs: number;
}

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_OUTPUT_PATHS = 2500;
const MAX_KMEANS_SAMPLES = 8000;
const MAX_KMEANS_ITERS = 12;

interface Point {
  x: number;
  y: number;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function rgbToHex({ r, g, b }: RgbColor): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    clampByte(r).toString(16).padStart(2, '0') +
    clampByte(g).toString(16).padStart(2, '0') +
    clampByte(b).toString(16).padStart(2, '0')
  );
}

function colorDistSq(a: RgbColor, b: RgbColor): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  // Weighted RGB distance closer to perceptual luminance sensitivity
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
}

/**
 * Deterministic frequency + farthest-point seeded k-means color quantization.
 * Avoids Math.random() so identical inputs always produce identical SVG output.
 */
function quantizePalette(
  data: Buffer,
  pixelCount: number,
  alphaThreshold: number,
  targetColors: number,
): { palette: RgbColor[]; labels: Int32Array } {
  const labels = new Int32Array(pixelCount);
  labels.fill(-1);

  const opaqueIndices: number[] = [];
  for (let i = 0; i < pixelCount; i++) {
    if (data[i * 4 + 3] >= alphaThreshold) opaqueIndices.push(i);
  }
  if (opaqueIndices.length === 0) {
    return { palette: [], labels };
  }

  // Bucket to 4-bit per channel to quickly seed distinct high-frequency colors
  const buckets = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>();
  const sampleStep = Math.max(1, Math.floor(opaqueIndices.length / MAX_KMEANS_SAMPLES));
  const samples: RgbColor[] = [];

  for (let s = 0; s < opaqueIndices.length; s += sampleStep) {
    const idx = opaqueIndices[s] * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    samples.push({ r, g, b });
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
    } else {
      buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
    }
  }

  // If the image already has <= targetColors exact colors, preserve them verbatim!
  const exactColors = new Map<number, { r: number; g: number; b: number; count: number }>();
  let exceedsExact = false;
  for (let i = 0; i < opaqueIndices.length; i++) {
    const off = opaqueIndices[i] * 4;
    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];
    const key = (r << 16) | (g << 8) | b;
    const existing = exactColors.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      if (exactColors.size >= targetColors) {
        exceedsExact = true;
        break;
      }
      exactColors.set(key, { r, g, b, count: 1 });
    }
  }

  if (!exceedsExact && exactColors.size > 0) {
    const exactList = Array.from(exactColors.values())
      .sort((a, b) => b.count - a.count)
      .map(({ r, g, b }) => ({ r, g, b }));
    const keyToIdx = new Map<number, number>();
    exactList.forEach((c, i) => keyToIdx.set((c.r << 16) | (c.g << 8) | c.b, i));
    for (let i = 0; i < opaqueIndices.length; i++) {
      const p = opaqueIndices[i];
      const off = p * 4;
      const key = (data[off] << 16) | (data[off + 1] << 8) | data[off + 2];
      labels[p] = keyToIdx.get(key) ?? 0;
    }
    return { palette: exactList, labels };
  }

  const bucketCandidates = Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .map((b) => ({
      r: b.rSum / b.count,
      g: b.gSum / b.count,
      b: b.bSum / b.count,
      count: b.count,
    }));

  const k = Math.min(targetColors, Math.max(1, bucketCandidates.length));
  const centers: RgbColor[] = [{ r: bucketCandidates[0].r, g: bucketCandidates[0].g, b: bucketCandidates[0].b }];

  // Deterministic farthest-weighted seeding
  while (centers.length < k) {
    let bestScore = -1;
    let bestCandidate = bucketCandidates[centers.length % bucketCandidates.length];
    for (const cand of bucketCandidates) {
      let minD = Infinity;
      for (const c of centers) {
        const d = colorDistSq(cand, c);
        if (d < minD) minD = d;
      }
      const score = minD * Math.sqrt(cand.count);
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = cand;
      }
    }
    centers.push({ r: bestCandidate.r, g: bestCandidate.g, b: bestCandidate.b });
  }

  const sampleAssignments = new Int32Array(samples.length);
  for (let iter = 0; iter < MAX_KMEANS_ITERS; iter++) {
    let changed = false;
    const sumR = new Float64Array(k);
    const sumG = new Float64Array(k);
    const sumB = new Float64Array(k);
    const counts = new Int32Array(k);

    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      let bestIdx = 0;
      let bestD = colorDistSq(p, centers[0]);
      for (let c = 1; c < k; c++) {
        const d = colorDistSq(p, centers[c]);
        if (d < bestD) {
          bestD = d;
          bestIdx = c;
        }
      }
      if (sampleAssignments[i] !== bestIdx) {
        sampleAssignments[i] = bestIdx;
        changed = true;
      }
      sumR[bestIdx] += p.r;
      sumG[bestIdx] += p.g;
      sumB[bestIdx] += p.b;
      counts[bestIdx] += 1;
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centers[c] = {
          r: sumR[c] / counts[c],
          g: sumG[c] / counts[c],
          b: sumB[c] / counts[c],
        };
      }
    }
    if (!changed && iter > 0) break;
  }

  // Assign every opaque pixel and tally final cluster sizes for deterministic ordering
  const finalCounts = new Int32Array(k);
  const rawLabels = new Int32Array(pixelCount);
  rawLabels.fill(-1);

  for (let i = 0; i < opaqueIndices.length; i++) {
    const p = opaqueIndices[i];
    const off = p * 4;
    const px = { r: data[off], g: data[off + 1], b: data[off + 2] };
    let bestIdx = 0;
    let bestD = colorDistSq(px, centers[0]);
    for (let c = 1; c < k; c++) {
      const d = colorDistSq(px, centers[c]);
      if (d < bestD) {
        bestD = d;
        bestIdx = c;
      }
    }
    rawLabels[p] = bestIdx;
    finalCounts[bestIdx] += 1;
  }

  // Deduplicate rounded hex colors and sort largest area first
  const order = Array.from({ length: k }, (_, i) => i)
    .filter((i) => finalCounts[i] > 0)
    .sort((a, b) => finalCounts[b] - finalCounts[a]);

  const hexToNewIdx = new Map<string, number>();
  const oldToNewIdx = new Int32Array(k);
  oldToNewIdx.fill(-1);
  const palette: RgbColor[] = [];

  for (const oldIdx of order) {
    const hex = rgbToHex(centers[oldIdx]);
    const existing = hexToNewIdx.get(hex);
    if (existing !== undefined) {
      oldToNewIdx[oldIdx] = existing;
    } else {
      const newIdx = palette.length;
      hexToNewIdx.set(hex, newIdx);
      oldToNewIdx[oldIdx] = newIdx;
      palette.push({
        r: Math.round(centers[oldIdx].r),
        g: Math.round(centers[oldIdx].g),
        b: Math.round(centers[oldIdx].b),
      });
    }
  }

  for (let i = 0; i < opaqueIndices.length; i++) {
    const p = opaqueIndices[i];
    labels[p] = oldToNewIdx[rawLabels[p]];
  }

  return { palette, labels };
}

/**
 * Remove strictly collinear points from a closed polygon loop.
 */
function removeCollinear(points: Point[]): Point[] {
  if (points.length <= 3) return points;
  const out: Point[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];
    const cross = (curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x);
    if (Math.abs(cross) > 1e-6) {
      out.push(curr);
    }
  }
  return out.length >= 3 ? out : points;
}

function pointToSegmentDistSq(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) {
    const ex = p.x - a.x;
    const ey = p.y - a.y;
    return ex * ex + ey * ey;
  }
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  const ex = p.x - projX;
  const ey = p.y - projY;
  return ex * ex + ey * ey;
}

function rdpOpen(points: Point[], tolSq: number): Point[] {
  if (points.length <= 2) return points;
  const first = points[0];
  const last = points[points.length - 1];
  let maxDistSq = -1;
  let splitIdx = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const dSq = pointToSegmentDistSq(points[i], first, last);
    if (dSq > maxDistSq) {
      maxDistSq = dSq;
      splitIdx = i;
    }
  }
  if (maxDistSq > tolSq) {
    const left = rdpOpen(points.slice(0, splitIdx + 1), tolSq);
    const right = rdpOpen(points.slice(splitIdx), tolSq);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

function simplifyClosedLoop(rawPoints: Point[], tolerance: number): Point[] {
  const pts = removeCollinear(rawPoints);
  if (tolerance <= 0 || pts.length <= 4) return pts;

  // Split closed loop at two farthest points for balanced RDP simplification
  let splitB = Math.floor(pts.length / 2);
  let maxDistSq = -1;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[0].x;
    const dy = pts[i].y - pts[0].y;
    const d = dx * dx + dy * dy;
    if (d > maxDistSq) {
      maxDistSq = d;
      splitB = i;
    }
  }

  const tolSq = tolerance * tolerance;
  const half1 = rdpOpen(pts.slice(0, splitB + 1), tolSq);
  const half2 = rdpOpen(pts.slice(splitB).concat([pts[0]]), tolSq);
  const merged = half1.slice(0, -1).concat(half2.slice(0, -1));
  return merged.length >= 3 ? removeCollinear(merged) : pts;
}

/**
 * Trace closed boundary loops (both outer boundaries and inner holes) for one connected
 * component mask on the (width+1) x (height+1) corner grid using clockwise directed edges.
 */
function traceComponentLoops(
  componentPixels: number[],
  width: number,
  height: number,
): Point[][] {
  const pixelSet = new Set(componentPixels);
  const stride = width + 1;
  const vertexKey = (x: number, y: number) => y * stride + x;

  // Directed edges keep the filled pixel on the RIGHT side (clockwise outer loop, CCW hole loop)
  type Edge = { x1: number; y1: number; x2: number; y2: number; dx: number; dy: number; used: boolean };
  const outgoing = new Map<number, Edge[]>();

  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k = vertexKey(x1, y1);
    const edge: Edge = { x1, y1, x2, y2, dx: x2 - x1, dy: y2 - y1, used: false };
    const list = outgoing.get(k);
    if (list) list.push(edge);
    else outgoing.set(k, [edge]);
  };

  for (const p of componentPixels) {
    const x = p % width;
    const y = (p - x) / width;
    // Top neighbor empty -> edge goes left-to-right
    if (y === 0 || !pixelSet.has((y - 1) * width + x)) addEdge(x, y, x + 1, y);
    // Right neighbor empty -> edge goes top-to-bottom
    if (x === width - 1 || !pixelSet.has(y * width + (x + 1))) addEdge(x + 1, y, x + 1, y + 1);
    // Bottom neighbor empty -> edge goes right-to-left
    if (y === height - 1 || !pixelSet.has((y + 1) * width + x)) addEdge(x + 1, y + 1, x, y + 1);
    // Left neighbor empty -> edge goes bottom-to-top
    if (x === 0 || !pixelSet.has(y * width + (x - 1))) addEdge(x, y + 1, x, y);
  }

  // Turn priority keeps loops tight around diagonal pixel junctions without crossing
  const pickNextEdge = (prevDx: number, prevDy: number, candidates: Edge[]): Edge | null => {
    const unused = candidates.filter((e) => !e.used);
    if (unused.length === 0) return null;
    if (unused.length === 1) return unused[0];
    // Right turn in screen coords (y down): (dx, dy) = (-prevDy, prevDx)
    // Straight: (prevDx, prevDy)
    // Left turn: (prevDy, -prevDx)
    const rightTurn = unused.find((e) => e.dx === -prevDy && e.dy === prevDx);
    if (rightTurn) return rightTurn;
    const straight = unused.find((e) => e.dx === prevDx && e.dy === prevDy);
    if (straight) return straight;
    return unused[0];
  };

  const loops: Point[][] = [];
  for (const edges of outgoing.values()) {
    for (const startEdge of edges) {
      if (startEdge.used) continue;
      const loop: Point[] = [];
      let curr: Edge | null = startEdge;
      let guard = 0;
      const maxSteps = componentPixels.length * 4 + 16;

      while (curr && !curr.used && guard++ < maxSteps) {
        curr.used = true;
        loop.push({ x: curr.x1, y: curr.y1 });
        if (curr.x2 === startEdge.x1 && curr.y2 === startEdge.y1) break;
        const nextCandidates = outgoing.get(vertexKey(curr.x2, curr.y2)) ?? [];
        curr = pickNextEdge(curr.dx, curr.dy, nextCandidates);
      }
      if (loop.length >= 4) {
        loops.push(loop);
      }
    }
  }
  return loops;
}

function fmt(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

function loopToPathData(points: Point[], scaleX: number, scaleY: number, mode: SvgVectorizeMode): string {
  const scaled = points.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY }));
  const n = scaled.length;
  if (n < 3) return '';

  if (mode === 'smooth' && n >= 4) {
    const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const start = mid(scaled[n - 1], scaled[0]);
    const parts = [`M${fmt(start.x)} ${fmt(start.y)}`];
    for (let i = 0; i < n; i++) {
      const curr = scaled[i];
      const next = scaled[(i + 1) % n];
      const m = mid(curr, next);
      parts.push(`Q${fmt(curr.x)} ${fmt(curr.y)} ${fmt(m.x)} ${fmt(m.y)}`);
    }
    parts.push('Z');
    return parts.join('');
  }

  const parts = [`M${fmt(scaled[0].x)} ${fmt(scaled[0].y)}`];
  for (let i = 1; i < n; i++) {
    parts.push(`L${fmt(scaled[i].x)} ${fmt(scaled[i].y)}`);
  }
  parts.push('Z');
  return parts.join('');
}

/**
 * Vectorize a raster PNG/JPEG/WebP buffer into clean, standalone, safe SVG paths
 * using deterministic k-means color quantization, connected-component boundary tracing
 * (outer contours + holes via fill-rule="evenodd"), and Ramer–Douglas–Peucker simplification.
 * Never emits <script>, <foreignObject>, event handlers, or external URLs.
 */
export async function vectorizeImageToSvg(
  input: Buffer,
  options: SvgVectorizeOptions = {},
): Promise<SvgVectorizeResult> {
  const startedAt = Date.now();
  if (!Buffer.isBuffer(input) || input.length === 0) {
    throw new Error('Provide a non-empty PNG, JPEG, or WebP image buffer to vectorize.');
  }
  if (input.length > MAX_INPUT_BYTES) {
    throw new Error('Input image exceeds the 20 MB SVG vectorization limit.');
  }

  const colors = clampInt(options.colors, 2, 16, 8);
  const maxSize = clampInt(options.maxSize, 32, 512, 256);
  const minArea = clampInt(options.minArea, 1, 64, 2);
  const simplifyTolerance = clampNum(options.simplifyTolerance, 0, 4, 0.75);
  const alphaThreshold = clampInt(options.alphaThreshold, 1, 254, 128);
  const mode: SvgVectorizeMode = options.mode === 'crisp' ? 'crisp' : 'smooth';

  const metadata = await sharp(input).metadata();
  const origWidth = metadata.width ?? 0;
  const origHeight = metadata.height ?? 0;
  if (!origWidth || !origHeight) {
    throw new Error('Could not read valid raster dimensions from the input image.');
  }
  if (metadata.format === 'svg') {
    throw new Error('Input image is already SVG; provide a raster PNG, JPEG, or WebP image to vectorize.');
  }

  const { data, info } = await sharp(input)
    .ensureAlpha()
    .resize({ width: maxSize, height: maxSize, fit: 'inside', withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const tracedWidth = info.width;
  const tracedHeight = info.height;
  const pixelCount = tracedWidth * tracedHeight;
  const scaleX = origWidth / tracedWidth;
  const scaleY = origHeight / tracedHeight;

  const { palette, labels } = quantizePalette(data, pixelCount, alphaThreshold, colors);
  if (palette.length === 0) {
    throw new Error('Image contains no visible opaque pixels above the alpha threshold to trace.');
  }

  const visited = new Uint8Array(pixelCount);
  const pathElements: string[] = [];
  const usedPalette = new Set<string>();
  let totalNodes = 0;

  for (let colorIdx = 0; colorIdx < palette.length; colorIdx++) {
    if (pathElements.length >= MAX_OUTPUT_PATHS) break;
    const hex = rgbToHex(palette[colorIdx]);
    const layerDParts: string[] = [];

    for (let start = 0; start < pixelCount; start++) {
      if (labels[start] !== colorIdx || visited[start]) continue;

      // BFS flood fill connected component (4-connected matches pixel-edge tracing cleanly)
      const component: number[] = [];
      const queue: number[] = [start];
      visited[start] = 1;
      let head = 0;
      while (head < queue.length) {
        const p = queue[head++];
        component.push(p);
        const x = p % tracedWidth;
        const y = (p - x) / tracedWidth;
        if (x > 0 && !visited[p - 1] && labels[p - 1] === colorIdx) {
          visited[p - 1] = 1;
          queue.push(p - 1);
        }
        if (x + 1 < tracedWidth && !visited[p + 1] && labels[p + 1] === colorIdx) {
          visited[p + 1] = 1;
          queue.push(p + 1);
        }
        if (y > 0 && !visited[p - tracedWidth] && labels[p - tracedWidth] === colorIdx) {
          visited[p - tracedWidth] = 1;
          queue.push(p - tracedWidth);
        }
        if (y + 1 < tracedHeight && !visited[p + tracedWidth] && labels[p + tracedWidth] === colorIdx) {
          visited[p + tracedWidth] = 1;
          queue.push(p + tracedWidth);
        }
      }

      if (component.length < minArea) continue;

      const loops = traceComponentLoops(component, tracedWidth, tracedHeight);
      for (const loop of loops) {
        const simplified = simplifyClosedLoop(
          loop,
          mode === 'crisp' ? Math.min(simplifyTolerance, 0.25) : simplifyTolerance,
        );
        const d = loopToPathData(simplified, scaleX, scaleY, mode);
        if (!d) continue;
        layerDParts.push(d);
        totalNodes += simplified.length;
      }

      if (layerDParts.length >= MAX_OUTPUT_PATHS - pathElements.length) break;
    }

    if (layerDParts.length > 0) {
      usedPalette.add(hex);
      const shapeAttr = mode === 'crisp' ? ' shape-rendering="crispEdges"' : '';
      pathElements.push(`  <path fill="${hex}" fill-rule="evenodd"${shapeAttr} d="${layerDParts.join(' ')}"/>`);
    }
  }

  if (pathElements.length === 0) {
    throw new Error('No vector shapes met the minimum area threshold. Try lowering minArea or increasing maxSize.');
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${origWidth} ${origHeight}" width="${origWidth}" height="${origHeight}">`,
    ...pathElements,
    `</svg>`,
  ].join('\n');

  const svgBytes = Buffer.byteLength(svg, 'utf8');
  return {
    svg,
    svgBytes,
    width: origWidth,
    height: origHeight,
    tracedWidth,
    tracedHeight,
    colorCount: usedPalette.size,
    palette: Array.from(usedPalette),
    pathCount: pathElements.length,
    nodeCount: totalNodes,
    mode,
    elapsedMs: Date.now() - startedAt,
  };
}
