/**
 * Built-in local Image-to-3D Mesh generator (zero cloud APIs, zero external binaries required).
 *
 * Uses `sharp` to decode PNG/JPEG/WebP images, performs border flood-fill background removal
 * (preserving interior colors matching the border), computes a smooth Euclidean Distance
 * Transform (EDT) inflation field + luminance relief, builds a real watertight 3D triangle mesh
 * (front + mirrored back or extruded side walls), and writes a spec-compliant glTF 2.0 `.glb`
 * binary with embedded PNG texture, smooth normals, UVs, and optional `.obj` export.
 *
 * Modes:
 *   - inflated_character : Volumetric rounded 3D ("Monster Mash / Teddy" EDT inflation + detail relief)
 *   - extruded_cutout    : Solid flat-faced silhouette cutout with watertight extruded side walls
 *   - height_relief      : Luminance/depth bas-relief mesh (double-sided pillow or flat-backed slab)
 */
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  decodeImageDataUrl,
  sanitizeBlenderStem,
} from './jinky-blender-image-bridge.ts';
import { resolveBlenderExecutablePath } from './jinky-blender-presets.ts';

const execFileAsync = promisify(execFile);
const BLENDER_OPEN_GLB_SCRIPT = fileURLToPath(
  new URL('./scripts/jinky_blender_open_glb.py', import.meta.url),
);

export const MESH_3D_MODES = [
  'inflated_character',
  'extruded_cutout',
  'height_relief',
] as const;
export type Mesh3dMode = (typeof MESH_3D_MODES)[number];

export const MESH_3D_JOBS_ROOT = path.resolve(
  process.cwd(),
  'data',
  'image-studio-mesh3d',
);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_MESH_FILE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,96}\.(?:glb|obj|png|blend)$/i;

export const MESH_3D_ENGINES = ['builtin', 'triposr'] as const;
export type Mesh3dEngine = (typeof MESH_3D_ENGINES)[number];

export const DEFAULT_TRIPOSR_PORT = 8195;

export interface Mesh3dOptions {
  imageDataUrl: string;
  name?: string;
  engine?: Mesh3dEngine;
  mode?: Mesh3dMode;
  resolution?: number; // max grid side (32..128) for builtin
  heightMeters?: number; // 0.3..6.0
  thickness?: number; // depth ratio relative to height (0.04..0.8)
  reliefStrength?: number; // 0..0.4
  removeBackground?: boolean;
  bgTolerance?: number; // 8..100
  doubleSided?: boolean; // for height_relief
  invertRelief?: boolean;
  smoothPasses?: number; // 0..4
  mcResolution?: number; // 96..320 for TripoSR marching cubes
  foregroundRatio?: number; // 0.5..0.95 for TripoSR
  chunkSize?: number; // 1024..16384 for TripoSR VRAM tuning
}

export interface PreviewTriangle {
  /** 3 vertices in Y-up meters: [x0,y0,z0, x1,y1,z1, x2,y2,z2] */
  v: [number, number, number, number, number, number, number, number, number];
  /** Average RGB 0..255 */
  c: [number, number, number];
}

export interface Mesh3dJobResult {
  ok: true;
  jobId: string;
  stem: string;
  engine: Mesh3dEngine;
  mode: Mesh3dMode;
  elapsedMs: number;
  vertexCount: number;
  triangleCount: number;
  widthMeters: number;
  heightMeters: number;
  depthMeters: number;
  bgRemovedPct: number;
  gridWidth: number;
  gridHeight: number;
  glbFilename: string;
  glbUrl: string;
  glbBytes: number;
  objFilename: string;
  objUrl: string;
  objBytes: number;
  pngFilename: string;
  pngUrl: string;
  previewTriangles: PreviewTriangle[];
  blenderAvailable: boolean;
  note: string;
}

export interface ValidatedMesh3dOptions {
  mode: Mesh3dMode;
  stem: string;
  resolution: number;
  heightMeters: number;
  thickness: number;
  reliefStrength: number;
  removeBackground: boolean;
  bgTolerance: number;
  doubleSided: boolean;
  invertRelief: boolean;
  smoothPasses: number;
}

export function validateMesh3dOptions(input: Mesh3dOptions): ValidatedMesh3dOptions {
  const rawMode = String(input.mode ?? 'inflated_character').trim().toLowerCase();
  if (!(MESH_3D_MODES as readonly string[]).includes(rawMode)) {
    throw new Error(`Unsupported 3D mesh mode "${rawMode}".`);
  }
  const resolution = Math.round(Number(input.resolution ?? 72));
  if (!Number.isFinite(resolution) || resolution < 24 || resolution > 128) {
    throw new Error('Mesh resolution must be between 24 and 128.');
  }
  const heightMeters = Number(input.heightMeters ?? 1.8);
  if (!Number.isFinite(heightMeters) || heightMeters < 0.3 || heightMeters > 6.0) {
    throw new Error('Height must be between 0.3 m and 6.0 m.');
  }
  const thickness = Number(input.thickness ?? (rawMode === 'extruded_cutout' ? 0.14 : 0.36));
  if (!Number.isFinite(thickness) || thickness < 0.03 || thickness > 0.9) {
    throw new Error('Thickness must be between 0.03 and 0.90.');
  }
  const reliefStrength = Number(input.reliefStrength ?? 0.14);
  if (!Number.isFinite(reliefStrength) || reliefStrength < 0 || reliefStrength > 0.5) {
    throw new Error('Relief strength must be between 0.0 and 0.5.');
  }
  const bgTolerance = Math.round(Number(input.bgTolerance ?? 34));
  if (!Number.isFinite(bgTolerance) || bgTolerance < 5 || bgTolerance > 120) {
    throw new Error('Background tolerance must be between 5 and 120.');
  }
  const smoothPasses = Math.round(Number(input.smoothPasses ?? 2));
  if (!Number.isFinite(smoothPasses) || smoothPasses < 0 || smoothPasses > 5) {
    throw new Error('Smooth passes must be between 0 and 5.');
  }
  return {
    mode: rawMode as Mesh3dMode,
    stem: sanitizeBlenderStem(input.name || 'image_mesh'),
    resolution,
    heightMeters: Number(heightMeters.toFixed(3)),
    thickness: Number(thickness.toFixed(3)),
    reliefStrength: Number(reliefStrength.toFixed(3)),
    removeBackground: input.removeBackground === undefined ? true : Boolean(input.removeBackground),
    bgTolerance,
    doubleSided: input.doubleSided === undefined ? true : Boolean(input.doubleSided),
    invertRelief: Boolean(input.invertRelief),
    smoothPasses,
  };
}

export function resolveMesh3dJobFilePath(jobId: string, filename: string): string {
  if (!UUID_RE.test(jobId)) {
    throw new Error('Invalid 3D mesh job ID.');
  }
  if (
    !SAFE_MESH_FILE_RE.test(filename) ||
    filename.includes('..') ||
    filename.includes('/') ||
    filename.includes('\\')
  ) {
    throw new Error('Invalid 3D mesh filename.');
  }
  const jobDir = path.resolve(MESH_3D_JOBS_ROOT, jobId);
  const full = path.resolve(jobDir, filename);
  if (!full.startsWith(jobDir + path.sep)) {
    throw new Error('Resolved path escapes 3D mesh job directory.');
  }
  return full;
}

function padTo4(buf: Buffer, fill = 0): Buffer {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, fill)]);
}

/**
 * Computes a foreground mask (1 = solid, 0 = background) using alpha if present,
 * otherwise border BFS flood-fill from median edge color so interior matching tones stay solid.
 */
function buildForegroundMask(
  rgba: Buffer,
  w: number,
  h: number,
  removeBackground: boolean,
  bgTolerance: number,
): { mask: Uint8Array; bgRemovedPct: number } {
  const count = w * h;
  const mask = new Uint8Array(count);

  if (!removeBackground) {
    mask.fill(1);
    return { mask, bgRemovedPct: 0 };
  }

  let borderTransparent = 0;
  let borderTotal = 0;
  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];

  for (let x = 0; x < w; x++) {
    for (const y of [0, h - 1]) {
      const idx = (y * w + x) * 4;
      borderTotal++;
      if (rgba[idx + 3] < 128) {
        borderTransparent++;
      } else {
        borderR.push(rgba[idx]);
        borderG.push(rgba[idx + 1]);
        borderB.push(rgba[idx + 2]);
      }
    }
  }
  for (let y = 1; y < h - 1; y++) {
    for (const x of [0, w - 1]) {
      const idx = (y * w + x) * 4;
      borderTotal++;
      if (rgba[idx + 3] < 128) {
        borderTransparent++;
      } else {
        borderR.push(rgba[idx]);
        borderG.push(rgba[idx + 1]);
        borderB.push(rgba[idx + 2]);
      }
    }
  }

  // Case 1: Image already has transparent borders — trust its alpha channel directly.
  if (borderTotal > 0 && borderTransparent / borderTotal >= 0.15) {
    let removed = 0;
    for (let i = 0; i < count; i++) {
      if (rgba[i * 4 + 3] >= 96) {
        mask[i] = 1;
      } else {
        removed++;
      }
    }
    if (removed < count * 0.98) {
      return { mask, bgRemovedPct: Number(((removed / count) * 100).toFixed(1)) };
    }
  }

  // Case 2: Solid background — BFS flood-fill from image edges against median border RGB.
  if (borderR.length === 0) {
    mask.fill(1);
    return { mask, bgRemovedPct: 0 };
  }
  const median = (arr: number[]) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  const bgR = median(borderR);
  const bgG = median(borderG);
  const bgB = median(borderB);
  const tolSq = bgTolerance * bgTolerance * 3;

  const isBgLike = (i: number) => {
    const p = i * 4;
    if (rgba[p + 3] < 96) return true;
    const dr = rgba[p] - bgR;
    const dg = rgba[p + 1] - bgG;
    const db = rgba[p + 2] - bgB;
    return dr * dr + dg * dg + db * db <= tolSq;
  };

  const visited = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;

  const tryPush = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const i = y * w + x;
    if (visited[i]) return;
    if (isBgLike(i)) {
      visited[i] = 1;
      queue[tail++] = i;
    }
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    tryPush(cx - 1, cy);
    tryPush(cx + 1, cy);
    tryPush(cx, cy - 1);
    tryPush(cx, cy + 1);
  }

  let removed = 0;
  for (let i = 0; i < count; i++) {
    if (!visited[i]) {
      mask[i] = 1;
    } else {
      removed++;
    }
  }

  // Fallback if flood-fill wiped almost everything (e.g. uniform card/texture).
  if (removed > count * 0.96) {
    mask.fill(1);
    return { mask, bgRemovedPct: 0 };
  }

  // Tiny speck cleanup: remove isolated 1-pixel islands, fill isolated 1-pixel pinholes.
  const cleaned = new Uint8Array(mask);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const n =
        mask[i - 1] +
        mask[i + 1] +
        mask[i - w] +
        mask[i + w];
      if (mask[i] === 1 && n === 0) cleaned[i] = 0;
      else if (mask[i] === 0 && n === 4) cleaned[i] = 1;
    }
  }
  let finalRemoved = 0;
  for (let i = 0; i < count; i++) if (cleaned[i] === 0) finalRemoved++;

  return {
    mask: cleaned,
    bgRemovedPct: Number(((finalRemoved / count) * 100).toFixed(1)),
  };
}

/**
 * Two-pass Chamfer 3-4 distance transform computing approximate Euclidean distance (in pixels)
 * from each foreground cell to the nearest background or image edge.
 */
function computeDistanceField(mask: Uint8Array, w: number, h: number): Float32Array {
  const count = w * h;
  const inf = 1e6;
  const dist = new Float32Array(count);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (mask[i] === 0 || x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        dist[i] = 0;
      } else {
        dist[i] = inf;
      }
    }
  }
  const diag = Math.SQRT2;
  // Forward pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (x > 0) d = Math.min(d, dist[i - 1] + 1);
      if (y > 0) d = Math.min(d, dist[i - w] + 1);
      if (x > 0 && y > 0) d = Math.min(d, dist[i - w - 1] + diag);
      if (x < w - 1 && y > 0) d = Math.min(d, dist[i - w + 1] + diag);
      dist[i] = d;
    }
  }
  // Backward pass
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (x < w - 1) d = Math.min(d, dist[i + 1] + 1);
      if (y < h - 1) d = Math.min(d, dist[i + w] + 1);
      if (x < w - 1 && y < h - 1) d = Math.min(d, dist[i + w + 1] + diag);
      if (x > 0 && y < h - 1) d = Math.min(d, dist[i + w - 1] + diag);
      dist[i] = d;
    }
  }
  return dist;
}

function smoothScalarField(field: Float32Array, mask: Uint8Array, w: number, h: number, passes: number): Float32Array<ArrayBuffer> {
  let src = new Float32Array(field);
  for (let p = 0; p < passes; p++) {
    const dst = new Float32Array(src);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (mask[i] === 0) {
          dst[i] = 0;
          continue;
        }
        const sum =
          src[i] * 4 +
          src[i - 1] * 2 +
          src[i + 1] * 2 +
          src[i - w] * 2 +
          src[i + w] * 2 +
          src[i - w - 1] +
          src[i - w + 1] +
          src[i + w - 1] +
          src[i + w + 1];
        dst[i] = sum / 16;
      }
    }
    src = dst;
  }
  return src;
}

interface MeshGeometry {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  widthMeters: number;
  heightMeters: number;
  depthMeters: number;
}

function computeSmoothNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3;
    const b = indices[t + 1] * 3;
    const c = indices[t + 2] * 3;
    const abx = positions[b] - positions[a];
    const aby = positions[b + 1] - positions[a + 1];
    const abz = positions[b + 2] - positions[a + 2];
    const acx = positions[c] - positions[a];
    const acy = positions[c + 1] - positions[a + 1];
    const acz = positions[c + 2] - positions[a + 2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    normals[a] += nx;
    normals[a + 1] += ny;
    normals[a + 2] += nz;
    normals[b] += nx;
    normals[b + 1] += ny;
    normals[b + 2] += nz;
    normals[c] += nx;
    normals[c + 1] += ny;
    normals[c + 2] += nz;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (len > 1e-8) {
      normals[i] /= len;
      normals[i + 1] /= len;
      normals[i + 2] /= len;
    } else {
      normals[i] = 0;
      normals[i + 1] = 0;
      normals[i + 2] = 1;
    }
  }
  return normals;
}

function buildMeshGeometry(
  rgba: Buffer,
  w: number,
  h: number,
  mask: Uint8Array,
  opts: ValidatedMesh3dOptions,
): MeshGeometry {
  const aspect = w / h;
  const heightMeters = opts.heightMeters;
  const widthMeters = heightMeters * aspect;
  // Compute tight silhouette width so tall slim characters don't inflate into fat pillows.
  let preMinX = w, preMaxX = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) {
        if (x < preMinX) preMinX = x;
        if (x > preMaxX) preMaxX = x;
      }
    }
  }
  const silWidthRatio = preMaxX >= preMinX ? Math.max(0.28, (preMaxX - preMinX + 1) / Math.max(1, h)) : Math.max(0.28, aspect);
  const depthRefMeters = opts.mode === 'inflated_character'
    ? Math.min(heightMeters * 0.72, Math.max(heightMeters * 0.42, heightMeters * silWidthRatio * 1.15))
    : heightMeters;
  const halfDepthMax = (depthRefMeters * opts.thickness) * 0.5;

  // Luminance field (0..1)
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const v = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255;
    lum[i] = opts.invertRelief ? 1 - v : v;
  }

  // Height field for each pixel (half-thickness along +Z; back mirrors to -Z or flat).
  let zField = new Float32Array(w * h);
  if (opts.mode === 'extruded_cutout') {
    for (let i = 0; i < w * h; i++) {
      zField[i] = mask[i] ? halfDepthMax : 0;
    }
  } else if (opts.mode === 'inflated_character') {
    const dist = computeDistanceField(mask, w, h);
    let maxDist = 0;
    for (let i = 0; i < dist.length; i++) if (dist[i] > maxDist) maxDist = dist[i];
    maxDist = Math.max(1, maxDist);
    // Sqrt profile gives organic rounded limbs/torso rather than sharp cones!
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue;
      const normD = dist[i] / maxDist;
      const inflate = Math.sqrt(Math.min(1, normD));
      const detail = (lum[i] - 0.5) * opts.reliefStrength * heightMeters * 0.35 * Math.min(1, normD * 3);
      zField[i] = Math.max(0.008, inflate * halfDepthMax + detail);
    }
    if (opts.smoothPasses > 0) {
      zField = smoothScalarField(zField, mask, w, h, opts.smoothPasses);
    }
  } else {
    // height_relief
    const baseThick = halfDepthMax * 0.35;
    const relAmp = halfDepthMax * 0.65 + opts.reliefStrength * heightMeters * 0.25;
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue;
      zField[i] = Math.max(0.006, baseThick + lum[i] * relAmp);
    }
    if (opts.smoothPasses > 0) {
      zField = smoothScalarField(zField, mask, w, h, opts.smoothPasses);
    }
  }

  // Tightly fit bottom of solid silhouette to Y = 0
  let minMaskY = h;
  let maxMaskY = 0;
  let minMaskX = w;
  let maxMaskX = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) {
        if (y < minMaskY) minMaskY = y;
        if (y > maxMaskY) maxMaskY = y;
        if (x < minMaskX) minMaskX = x;
        if (x > maxMaskX) maxMaskX = x;
      }
    }
  }
  const bottomRow = maxMaskY >= minMaskY ? maxMaskY + 1 : h;
  const centerCol = maxMaskX >= minMaskX ? (minMaskX + maxMaskX + 1) * 0.5 : w * 0.5;
  const spanRows = Math.max(1, bottomRow - minMaskY);
  const meterPerPx = opts.mode === 'extruded_cutout' || opts.mode === 'inflated_character'
    ? heightMeters / spanRows
    : heightMeters / h;

  const posArr: number[] = [];
  const uvArr: number[] = [];
  const idxArr: number[] = [];
  const normOverrideArr: number[] = [];
  const useFlatNormals = opts.mode === 'extruded_cutout';

  const pxToXY = (gx: number, gy: number): [number, number] => [
    (gx - centerCol) * meterPerPx,
    opts.mode === 'height_relief' ? (h - gy) * meterPerPx : (bottomRow - gy) * meterPerPx,
  ];
  const pxToUV = (gx: number, gy: number): [number, number] => [
    Math.min(1, Math.max(0, gx / w)),
    Math.min(1, Math.max(0, gy / h)),
  ];

  // For extruded_cutout, emit crisp per-cell front/back faces + watertight side walls.
  if (useFlatNormals) {
    const pushQuad = (
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number],
      d: [number, number, number],
      uva: [number, number],
      uvb: [number, number],
      uvc: [number, number],
      uvd: [number, number],
      n: [number, number, number],
    ) => {
      const base = posArr.length / 3;
      posArr.push(...a, ...b, ...c, ...d);
      uvArr.push(...uva, ...uvb, ...uvc, ...uvd);
      normOverrideArr.push(...n, ...n, ...n, ...n);
      idxArr.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const isSolid = (x: number, y: number) =>
      x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x] === 1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!isSolid(x, y)) continue;
        const [x0, yTop] = pxToXY(x, y);
        const [x1, yBot] = pxToXY(x + 1, y + 1);
        const uv00 = pxToUV(x, y);
        const uv10 = pxToUV(x + 1, y);
        const uv11 = pxToUV(x + 1, y + 1);
        const uv01 = pxToUV(x, y + 1);
        const zf = halfDepthMax;
        const zb = -halfDepthMax;

        // Front (+Z) CCW
        pushQuad([x0, yBot, zf], [x1, yBot, zf], [x1, yTop, zf], [x0, yTop, zf], uv01, uv11, uv10, uv00, [0, 0, 1]);
        // Back (-Z) CCW
        pushQuad([x1, yBot, zb], [x0, yBot, zb], [x0, yTop, zb], [x1, yTop, zb], uv11, uv01, uv00, uv10, [0, 0, -1]);

        const uvC = pxToUV(x + 0.5, y + 0.5);
        // Side walls where neighbor is empty
        if (!isSolid(x - 1, y)) {
          pushQuad([x0, yBot, zb], [x0, yBot, zf], [x0, yTop, zf], [x0, yTop, zb], uvC, uvC, uvC, uvC, [-1, 0, 0]);
        }
        if (!isSolid(x + 1, y)) {
          pushQuad([x1, yBot, zf], [x1, yBot, zb], [x1, yTop, zb], [x1, yTop, zf], uvC, uvC, uvC, uvC, [1, 0, 0]);
        }
        if (!isSolid(x, y - 1)) {
          pushQuad([x0, yTop, zf], [x1, yTop, zf], [x1, yTop, zb], [x0, yTop, zb], uvC, uvC, uvC, uvC, [0, 1, 0]);
        }
        if (!isSolid(x, y + 1)) {
          pushQuad([x0, yBot, zb], [x1, yBot, zb], [x1, yBot, zf], [x0, yBot, zf], uvC, uvC, uvC, uvC, [0, -1, 0]);
        }
      }
    }
  } else {
    // Smooth volumetric vertex grid (inflated_character & height_relief)
    const vw = w + 1;
    const vh = h + 1;
    const vCount = vw * vh;

    // Vertex z = max/average of neighboring solid pixel z values; 0 right on silhouette seam!
    const vZ = new Float32Array(vCount);
    const vBoundary = new Uint8Array(vCount);
    for (let gy = 0; gy < vh; gy++) {
      for (let gx = 0; gx < vw; gx++) {
        let solidN = 0;
        let sumZ = 0;
        for (const dy of [-1, 0]) {
          for (const dx of [-1, 0]) {
            const px = gx + dx;
            const py = gy + dy;
            if (px >= 0 && px < w && py >= 0 && py < h && mask[py * w + px]) {
              solidN++;
              sumZ += zField[py * w + px];
            }
          }
        }
        const vi = gy * vw + gx;
        if (solidN > 0) {
          // Stitch outer silhouette seam to z = 0 for inflated volumetric closure.
          if (opts.mode === 'inflated_character' && solidN < 4) {
            vZ[vi] = 0;
            vBoundary[vi] = 1;
          } else {
            vZ[vi] = sumZ / solidN;
          }
        }
      }
    }

    const frontMap = new Int32Array(vCount).fill(-1);
    const backMap = new Int32Array(vCount).fill(-1);

    const getFront = (gx: number, gy: number) => {
      const vi = gy * vw + gx;
      if (frontMap[vi] !== -1) return frontMap[vi];
      const [x, y] = pxToXY(gx, gy);
      const [u, v] = pxToUV(gx, gy);
      const idx = posArr.length / 3;
      posArr.push(x, y, vZ[vi]);
      uvArr.push(u, v);
      frontMap[vi] = idx;
      return idx;
    };

    const getBack = (gx: number, gy: number) => {
      const vi = gy * vw + gx;
      if (opts.doubleSided && vBoundary[vi] === 1) {
        return getFront(gx, gy);
      }
      if (backMap[vi] !== -1) return backMap[vi];
      const [x, y] = pxToXY(gx, gy);
      const [u, v] = pxToUV(gx, gy);
      const idx = posArr.length / 3;
      const zb = opts.doubleSided ? -vZ[vi] : 0;
      posArr.push(x, y, zb);
      uvArr.push(u, v);
      backMap[vi] = idx;
      return idx;
    };

    const isSolid = (x: number, y: number) =>
      x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x] === 1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!isSolid(x, y)) continue;
        // Front CCW
        const f00 = getFront(x, y);
        const f10 = getFront(x + 1, y);
        const f11 = getFront(x + 1, y + 1);
        const f01 = getFront(x, y + 1);
        idxArr.push(f01, f11, f10, f01, f10, f00);

        // Back CCW (reversed winding)
        const b00 = getBack(x, y);
        const b10 = getBack(x + 1, y);
        const b11 = getBack(x + 1, y + 1);
        const b01 = getBack(x, y + 1);
        idxArr.push(b11, b01, b00, b11, b00, b10);

        // Skirt wall when flat-backed height_relief touches empty cell
        if (!opts.doubleSided) {
          if (!isSolid(x - 1, y)) {
            idxArr.push(b01, f01, f00, b01, f00, b00);
          }
          if (!isSolid(x + 1, y)) {
            idxArr.push(f11, b11, b10, f11, b10, f10);
          }
          if (!isSolid(x, y - 1)) {
            idxArr.push(f00, f10, b10, f00, b10, b00);
          }
          if (!isSolid(x, y + 1)) {
            idxArr.push(b01, b11, f11, b01, f11, f01);
          }
        }
      }
    }
  }

  const positions = new Float32Array(posArr);
  const uvs = new Float32Array(uvArr);
  const indices = new Uint32Array(idxArr);
  const normals = useFlatNormals
    ? new Float32Array(normOverrideArr)
    : computeSmoothNormals(positions, indices);

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }

  return {
    positions,
    normals,
    uvs,
    indices,
    widthMeters: Number((Number.isFinite(maxX - minX) ? maxX - minX : widthMeters).toFixed(3)),
    heightMeters: Number((Number.isFinite(maxY - minY) ? maxY - minY : heightMeters).toFixed(3)),
    depthMeters: Number((Number.isFinite(maxZ - minZ) ? maxZ - minZ : halfDepthMax * 2).toFixed(3)),
  };
}

/**
 * Serializes geometry + embedded PNG texture into a strictly valid glTF 2.0 binary `.glb` buffer.
 */
export function buildGlbBuffer(geom: MeshGeometry, pngBuffer: Buffer, meshName: string): Buffer {
  const posBytes = Buffer.from(geom.positions.buffer, geom.positions.byteOffset, geom.positions.byteLength);
  const normBytes = Buffer.from(geom.normals.buffer, geom.normals.byteOffset, geom.normals.byteLength);
  const uvBytes = Buffer.from(geom.uvs.buffer, geom.uvs.byteOffset, geom.uvs.byteLength);
  const idxBytes = Buffer.from(geom.indices.buffer, geom.indices.byteOffset, geom.indices.byteLength);

  const chunks: Buffer[] = [];
  let byteOffset = 0;
  const pushView = (raw: Buffer, target?: number) => {
    const aligned = padTo4(raw, 0);
    const view: Record<string, number> = {
      buffer: 0,
      byteOffset,
      byteLength: raw.length,
    };
    if (target !== undefined) view.target = target;
    chunks.push(aligned);
    byteOffset += aligned.length;
    return view;
  };

  const bvPos = pushView(posBytes, 34962); // ARRAY_BUFFER
  const bvNorm = pushView(normBytes, 34962);
  const bvUv = pushView(uvBytes, 34962);
  const bvIdx = pushView(idxBytes, 34963); // ELEMENT_ARRAY_BUFFER
  const bvImg = pushView(pngBuffer);

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < geom.positions.length; i += 3) {
    const x = geom.positions[i], y = geom.positions[i + 1], z = geom.positions[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const vertexCount = geom.positions.length / 3;
  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'PanelForge Local Image-to-3D Mesher',
    },
    scene: 0,
    scenes: [{ name: 'Scene', nodes: [0] }],
    nodes: [{ name: meshName, mesh: 0 }],
    materials: [
      {
        name: `${meshName}_Mat`,
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicFactor: 0.08,
          roughnessFactor: 0.62,
        },
        alphaMode: 'OPAQUE',
        doubleSided: false,
      },
    ],
    textures: [{ sampler: 0, source: 0 }],
    samplers: [
      {
        magFilter: 9729, // LINEAR
        minFilter: 9987, // LINEAR_MIPMAP_LINEAR
        wrapS: 33071, // CLAMP_TO_EDGE
        wrapT: 33071, // CLAMP_TO_EDGE
      },
    ],
    images: [{ bufferView: 4, mimeType: 'image/png', name: `${meshName}_albedo` }],
    meshes: [
      {
        name: meshName,
        primitives: [
          {
            attributes: {
              POSITION: 0,
              NORMAL: 1,
              TEXCOORD_0: 2,
            },
            indices: 3,
            material: 0,
          },
        ],
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126, // FLOAT
        count: vertexCount,
        type: 'VEC3',
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ],
      },
      {
        bufferView: 1,
        componentType: 5126,
        count: vertexCount,
        type: 'VEC3',
      },
      {
        bufferView: 2,
        componentType: 5126,
        count: vertexCount,
        type: 'VEC2',
      },
      {
        bufferView: 3,
        componentType: 5125, // UNSIGNED_INT
        count: geom.indices.length,
        type: 'SCALAR',
      },
    ],
    bufferViews: [bvPos, bvNorm, bvUv, bvIdx, bvImg],
    buffers: [{ byteLength: byteOffset }],
  };

  const binBuf = Buffer.concat(chunks);
  const jsonBuf = padTo4(Buffer.from(JSON.stringify(gltfJson), 'utf8'), 0x20);

  const totalLength = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuf.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBuf.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  return Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binBuf]);
}

function buildObjString(geom: MeshGeometry, stem: string): string {
  const lines: string[] = [
    `# Generated by PanelForge Local Image-to-3D Mesher`,
    `o ${stem}`,
  ];
  for (let i = 0; i < geom.positions.length; i += 3) {
    lines.push(
      `v ${geom.positions[i].toFixed(4)} ${geom.positions[i + 1].toFixed(4)} ${geom.positions[i + 2].toFixed(4)}`,
    );
  }
  for (let i = 0; i < geom.uvs.length; i += 2) {
    lines.push(`vt ${geom.uvs[i].toFixed(4)} ${(1 - geom.uvs[i + 1]).toFixed(4)}`);
  }
  for (let i = 0; i < geom.normals.length; i += 3) {
    lines.push(
      `vn ${geom.normals[i].toFixed(4)} ${geom.normals[i + 1].toFixed(4)} ${geom.normals[i + 2].toFixed(4)}`,
    );
  }
  for (let t = 0; t < geom.indices.length; t += 3) {
    const a = geom.indices[t] + 1;
    const b = geom.indices[t + 1] + 1;
    const c = geom.indices[t + 2] + 1;
    lines.push(`f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}`);
  }
  return lines.join('\n') + '\n';
}

function collectAllPreviewTriangles(
  geom: MeshGeometry,
  rgba: Buffer,
  w: number,
  h: number,
): PreviewTriangle[] {
  const totalTris = Math.floor(geom.indices.length / 3);
  if (totalTris === 0) return [];
  const out: PreviewTriangle[] = [];
  for (let t = 0; t < totalTris; t++) {
    const i0 = geom.indices[t * 3];
    const i1 = geom.indices[t * 3 + 1];
    const i2 = geom.indices[t * 3 + 2];
    const u = (geom.uvs[i0 * 2] + geom.uvs[i1 * 2] + geom.uvs[i2 * 2]) / 3;
    const v = (geom.uvs[i0 * 2 + 1] + geom.uvs[i1 * 2 + 1] + geom.uvs[i2 * 2 + 1]) / 3;
    const px = Math.min(w - 1, Math.max(0, Math.floor(u * w)));
    const py = Math.min(h - 1, Math.max(0, Math.floor(v * h)));
    const pi = (py * w + px) * 4;
    out.push({
      v: [
        Number(geom.positions[i0 * 3].toFixed(3)),
        Number(geom.positions[i0 * 3 + 1].toFixed(3)),
        Number(geom.positions[i0 * 3 + 2].toFixed(3)),
        Number(geom.positions[i1 * 3].toFixed(3)),
        Number(geom.positions[i1 * 3 + 1].toFixed(3)),
        Number(geom.positions[i1 * 3 + 2].toFixed(3)),
        Number(geom.positions[i2 * 3].toFixed(3)),
        Number(geom.positions[i2 * 3 + 1].toFixed(3)),
        Number(geom.positions[i2 * 3 + 2].toFixed(3)),
      ],
      c: [rgba[pi], rgba[pi + 1], rgba[pi + 2]],
    });
  }
  return out;
}

/**
 * Dilates foreground RGB colors outward into masked background pixels for 3 passes so
 * linear texture filtering never bleeds white/grey studio backdrop halos onto the 3D rim.
 */
function dilateTextureEdges(rgba: Buffer, mask: Uint8Array, w: number, h: number, passes = 3): Buffer {
  const out = Buffer.from(rgba);
  let curMask = new Uint8Array(mask);
  for (let pass = 0; pass < passes; pass++) {
    const nextMask = new Uint8Array(curMask);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (curMask[i]) continue;
        let sumR = 0, sumG = 0, sumB = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = ny * w + nx;
            if (curMask[ni]) {
              const p = ni * 4;
              sumR += out[p];
              sumG += out[p + 1];
              sumB += out[p + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          const p = i * 4;
          out[p] = Math.round(sumR / cnt);
          out[p + 1] = Math.round(sumG / cnt);
          out[p + 2] = Math.round(sumB / cnt);
          out[p + 3] = 255;
          nextMask[i] = 1;
        }
      }
    }
    curMask = nextMask;
  }
  return out;
}

export async function generateLocal3dMeshFromBuffer(
  rawBuffer: Buffer,
  opts: ValidatedMesh3dOptions,
) {
  const startedAt = Date.now();
  const meta = await sharp(rawBuffer).metadata();
  const srcW = Math.max(1, meta.width ?? 512);
  const srcH = Math.max(1, meta.height ?? 512);
  const scale = opts.resolution / Math.max(srcW, srcH);
  const gridW = Math.max(12, Math.round(srcW * scale));
  const gridH = Math.max(12, Math.round(srcH * scale));

  // Grid RGBA used for silhouette mask & geometry
  const { data: gridRgba } = await sharp(rawBuffer)
    .resize(gridW, gridH, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { mask, bgRemovedPct } = buildForegroundMask(
    gridRgba,
    gridW,
    gridH,
    opts.removeBackground,
    opts.bgTolerance,
  );
  const geom = buildMeshGeometry(gridRgba, gridW, gridH, mask, opts);
  if (geom.indices.length === 0) {
    throw new Error('Could not find any foreground pixels to mesh. Try disabling Remove Background or lowering tolerance.');
  }

  // Clean texture PNG embedded in GLB (capped at 1024px) with edge color bleed when BG removed.
  const texScale = Math.min(1, 1024 / Math.max(srcW, srcH));
  const texW = Math.max(1, Math.round(srcW * texScale));
  const texH = Math.max(1, Math.round(srcH * texScale));
  let texPng: Buffer;
  if (opts.removeBackground && bgRemovedPct > 1) {
    const { data: texRgba } = await sharp(rawBuffer)
      .resize(texW, texH, { fit: 'fill' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    // Upsample silhouette mask via nearest-neighbor matching texture pixels
    const texMask = new Uint8Array(texW * texH);
    for (let y = 0; y < texH; y++) {
      const sy = Math.min(gridH - 1, Math.floor((y * gridH) / texH));
      for (let x = 0; x < texW; x++) {
        const sx = Math.min(gridW - 1, Math.floor((x * gridW) / texW));
        texMask[y * texW + x] = mask[sy * gridW + sx];
      }
    }
    const cleanRgba = dilateTextureEdges(texRgba, texMask, texW, texH, 6);
    texPng = await sharp(cleanRgba, { raw: { width: texW, height: texH, channels: 4 } })
      .png({ compressionLevel: 7 })
      .toBuffer();
  } else {
    texPng = await sharp(rawBuffer)
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 7 })
      .toBuffer();
  }

  const glbBuffer = buildGlbBuffer(geom, texPng, opts.stem);
  const objText = buildObjString(geom, opts.stem);

  // Build a 100% hole-free preview mesh (never stride-skipping triangles!).
  let previewTriangles: PreviewTriangle[];
  if (geom.indices.length / 3 <= 6500) {
    previewTriangles = collectAllPreviewTriangles(geom, gridRgba, gridW, gridH);
  } else {
    const pScale = 46 / Math.max(srcW, srcH);
    const pw = Math.max(12, Math.round(srcW * pScale));
    const ph = Math.max(12, Math.round(srcH * pScale));
    const { data: pRgba } = await sharp(rawBuffer)
      .resize(pw, ph, { fit: 'fill' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { mask: pMask } = buildForegroundMask(pRgba, pw, ph, opts.removeBackground, opts.bgTolerance);
    const pGeom = buildMeshGeometry(pRgba, pw, ph, pMask, { ...opts, resolution: 46 });
    previewTriangles = collectAllPreviewTriangles(pGeom, pRgba, pw, ph);
  }

  return {
    geom,
    glbBuffer,
    objText,
    texPng,
    bgRemovedPct,
    gridW,
    gridH,
    previewTriangles,
    elapsedMs: Date.now() - startedAt,
  };
}

interface TripoSRPaths {
  runtimeDir: string;
  repoDir: string;
  venvPython: string;
  modelDir: string;
  sidecarScript: string;
  installScript: string;
  port: number;
  baseUrl: string;
}

export function getTriposrPaths(): TripoSRPaths {
  const portRaw = Number(process.env.TRIPOSR_PORT ?? DEFAULT_TRIPOSR_PORT);
  const port = Number.isFinite(portRaw) && portRaw >= 1024 && portRaw <= 65535 ? Math.round(portRaw) : DEFAULT_TRIPOSR_PORT;
  const envUrl = process.env.IMAGE_TO_3D_URL?.trim();
  let baseUrl = `http://127.0.0.1:${port}`;
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        baseUrl = envUrl.replace(/\/+$/, '');
      }
    } catch {
      // Ignore malformed env var and keep safe loopback default
    }
  }
  const moduleRepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const envDir = process.env.TRIPOSR_DIR?.trim();
  const candidates = envDir
    ? [path.resolve(envDir)]
    : [
        path.join(process.cwd(), 'triposr-runtime'),
        path.join(moduleRepoRoot, 'triposr-runtime'),
      ];
  const runtimeDir = candidates.find((dir) => existsSync(dir)) ?? candidates[0];
  const repoDir = path.join(runtimeDir, 'TripoSR');
  const modelDir = path.join(runtimeDir, 'models', 'TripoSR');
  const venvPython = process.platform === 'win32'
    ? path.join(runtimeDir, 'venv', 'Scripts', 'python.exe')
    : path.join(runtimeDir, 'venv', 'bin', 'python');
  const sidecarCandidates = [
    path.resolve(process.cwd(), 'scripts', 'triposr_sidecar.py'),
    path.resolve(moduleRepoRoot, 'scripts', 'triposr_sidecar.py'),
  ];
  const sidecarScript = sidecarCandidates.find((p) => existsSync(p)) ?? sidecarCandidates[0];
  return {
    runtimeDir,
    repoDir,
    venvPython,
    modelDir,
    sidecarScript,
    installScript: 'scripts\\Install-TripoSR.bat',
    port,
    baseUrl,
  };
}

let triposrChild: ChildProcess | null = null;
let triposrLastStderr = '';

async function fileExists(filePath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

async function probeTriposrHealth(baseUrl: string, fetchImpl: typeof fetch = fetch) {
  try {
    const resp = await fetchImpl(`${baseUrl.replace(/\/+$/, '')}/health`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) {
      return { online: false as const, error: `HTTP ${resp.status}` };
    }
    const data = await resp.json().catch(() => ({} as Record<string, unknown>));
    return {
      online: true as const,
      ready: Boolean(data?.ready),
      missing: Array.isArray(data?.missing) ? data.missing.map(String) : [],
      modelLoaded: Boolean(data?.modelLoaded),
      repoReady: Boolean(data?.repoReady),
      weightsReady: Boolean(data?.weightsReady),
      torchReady: Boolean(data?.torchReady),
      cudaAvailable: Boolean(data?.cudaAvailable),
      device: typeof data?.device === 'string' ? data.device : 'cpu',
      marchingCubesBackend: typeof data?.marchingCubesBackend === 'string' ? data.marchingCubesBackend : 'none',
      repoDir: typeof data?.repoDir === 'string' ? data.repoDir : undefined,
      modelDir: typeof data?.modelDir === 'string' ? data.modelDir : undefined,
      torchError: typeof data?.torchError === 'string' ? data.torchError : null,
      mcError: typeof data?.mcError === 'string' ? data.mcError : null,
      vramAllocatedMb: Number(data?.vramAllocatedMb ?? 0) || 0,
      error: typeof data?.error === 'string' ? data.error : null,
    };
  } catch {
    return { online: false as const, error: null };
  }
}

export async function getMesh3dEngineStatus(deps?: { fetchImpl?: typeof fetch; sidecarUrl?: string }) {
  const blender = await resolveBlenderExecutablePath();
  const paths = getTriposrPaths();
  const baseUrl = deps?.sidecarUrl?.replace(/\/+$/, '') || paths.baseUrl;
  const [venvReady, repoReady, weightsCfg, weightsCkpt, health] = await Promise.all([
    fileExists(paths.venvPython),
    fileExists(path.join(paths.repoDir, 'tsr', 'system.py')),
    fileExists(path.join(paths.modelDir, 'config.yaml')),
    fileExists(path.join(paths.modelDir, 'model.ckpt')),
    probeTriposrHealth(baseUrl, deps?.fetchImpl ?? fetch),
  ]);
  const weightsReady = weightsCfg && weightsCkpt;
  const installed = venvReady && repoReady && weightsReady;
  const managedProcessRunning = Boolean(triposrChild && triposrChild.exitCode === null && !triposrChild.killed);

  const onlineMissing = health.online
    ? health.missing.length > 0
      ? health.missing
      : [
          ...(!health.torchReady ? ['PyTorch'] : []),
          ...(!health.repoReady ? ['TripoSR repo'] : []),
          ...(!health.weightsReady ? ['model weights'] : []),
          ...(health.marchingCubesBackend === 'none' ? ['marching cubes'] : []),
        ]
    : [];

  return {
    ok: true,
    builtinReady: true,
    engines: MESH_3D_ENGINES,
    modes: MESH_3D_MODES,
    blenderAvailable: blender.ok,
    blenderPath: blender.ok ? blender.executablePath : undefined,
    aiSidecarConfigured: Boolean(baseUrl),
    aiSidecarOnline: health.online,
    triposr: {
      url: baseUrl,
      installScript: paths.installScript,
      runtimeDir: paths.runtimeDir,
      repoDir: health.online ? health.repoDir || paths.repoDir : paths.repoDir,
      modelDir: health.online ? health.modelDir || paths.modelDir : paths.modelDir,
      installed,
      venvReady,
      torchReady: health.online ? health.torchReady : false,
      repoReady: health.online ? health.repoReady : repoReady,
      weightsReady: health.online ? health.weightsReady : weightsReady,
      missing: onlineMissing,
      online: health.online,
      ready: health.online ? health.ready : false,
      modelLoaded: health.online ? health.modelLoaded : false,
      cudaAvailable: health.online ? health.cudaAvailable : false,
      device: health.online ? health.device : 'offline',
      marchingCubesBackend: health.online ? health.marchingCubesBackend : 'none',
      vramAllocatedMb: health.online ? health.vramAllocatedMb : 0,
      managedProcessRunning,
      error: (health.online ? (health.error || health.torchError || health.mcError) : null) || (!managedProcessRunning && triposrLastStderr ? triposrLastStderr : null),
    },
  };
}

export async function startTriposrSidecar() {
  const paths = getTriposrPaths();
  const existing = await probeTriposrHealth(paths.baseUrl);
  if (existing.online) {
    return {
      ok: true,
      started: false,
      alreadyRunning: true,
      note: 'TripoSR sidecar is already running.',
      status: await getMesh3dEngineStatus(),
    };
  }

  const venvReady = await fileExists(paths.venvPython);
  if (!venvReady) {
    return {
      ok: false,
      started: false,
      alreadyRunning: false,
      error: `TripoSR is not installed yet (${paths.venvPython} not found). Run ${paths.installScript} once on your PC to install PyTorch & download stabilityai/TripoSR.`,
      status: await getMesh3dEngineStatus(),
    };
  }

  const scriptReady = await fileExists(paths.sidecarScript);
  if (!scriptReady) {
    return {
      ok: false,
      started: false,
      alreadyRunning: false,
      error: `Sidecar script missing at ${paths.sidecarScript}.`,
      status: await getMesh3dEngineStatus(),
    };
  }

  if (triposrChild && triposrChild.exitCode === null && !triposrChild.killed) {
    return {
      ok: true,
      started: false,
      alreadyRunning: true,
      note: 'TripoSR sidecar process is starting up…',
      status: await getMesh3dEngineStatus(),
    };
  }

  triposrLastStderr = '';
  const child = spawn(
    paths.venvPython,
    [
      paths.sidecarScript,
      '--host', '127.0.0.1',
      '--port', String(paths.port),
      '--repo', paths.repoDir,
      '--model-dir', paths.modelDir,
    ],
    {
      cwd: process.cwd(),
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    },
  );
  triposrChild = child;
  child.stderr?.on('data', (chunk) => {
    const line = String(chunk).trim();
    if (line) {
      triposrLastStderr = line.slice(-500);
    }
  });
  child.once('exit', () => {
    if (triposrChild === child) {
      triposrChild = null;
    }
  });
  child.once('error', (err) => {
    triposrLastStderr = err.message;
    if (triposrChild === child) {
      triposrChild = null;
    }
  });

  // Poll briefly for FastAPI boot so UI transitions straight to online when ready.
  const deadline = Date.now() + 9000;
  let online = false;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    const h = await probeTriposrHealth(paths.baseUrl);
    if (h.online) {
      online = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 450));
  }

  return {
    ok: online || child.exitCode === null,
    started: true,
    alreadyRunning: false,
    note: online
      ? `TripoSR sidecar online at ${paths.baseUrl}.`
      : child.exitCode !== null
        ? `TripoSR sidecar exited early: ${triposrLastStderr || 'unknown error'}`
        : `TripoSR sidecar launching at ${paths.baseUrl} — check status in a few seconds.`,
    error: !online && child.exitCode !== null ? (triposrLastStderr || 'TripoSR exited during startup.') : undefined,
    status: await getMesh3dEngineStatus(),
  };
}

export async function stopTriposrSidecar() {
  const paths = getTriposrPaths();
  if (triposrChild && triposrChild.exitCode === null && !triposrChild.killed) {
    const proc = triposrChild;
    triposrChild = null;
    try {
      proc.kill();
    } catch {
      // ignore if already gone
    }
    await new Promise((r) => setTimeout(r, 400));
    return {
      ok: true,
      stopped: true,
      note: 'Stopped managed TripoSR sidecar.',
      status: await getMesh3dEngineStatus(),
    };
  }
  const h = await probeTriposrHealth(paths.baseUrl);
  return {
    ok: true,
    stopped: false,
    note: h.online
      ? 'TripoSR is running in an external window — close scripts\\Start-TripoSR.bat to stop it, or click Free VRAM.'
      : 'TripoSR sidecar is already stopped.',
    status: await getMesh3dEngineStatus(),
  };
}

export async function unloadTriposrVram(deps?: { fetchImpl?: typeof fetch; sidecarUrl?: string }) {
  const paths = getTriposrPaths();
  const baseUrl = deps?.sidecarUrl?.replace(/\/+$/, '') || paths.baseUrl;
  const fetchImpl = deps?.fetchImpl ?? fetch;
  try {
    const resp = await fetchImpl(`${baseUrl}/unload`, {
      method: 'POST',
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return {
      ok: true,
      note: 'Unloaded TripoSR weights from GPU VRAM.',
      status: await getMesh3dEngineStatus(deps),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not reach TripoSR sidecar.',
      status: await getMesh3dEngineStatus(deps),
    };
  }
}

const DIRECT_DOWNLOAD_WEIGHTS_PY = [
  'import os, pathlib',
  'from huggingface_hub import hf_hub_download',
  'model_dir = pathlib.Path(os.environ["TRIPOSR_MODEL_DIR"])',
  'model_dir.mkdir(parents=True, exist_ok=True)',
  'for fname in ("config.yaml", "model.ckpt"):',
  '    dest = model_dir / fname',
  '    if not dest.is_file():',
  '        hf_hub_download(repo_id="stabilityai/TripoSR", filename=fname, local_dir=str(model_dir))',
  'print("TRIPOSR_WEIGHTS_OK")',
].join('\n');

export async function downloadTriposrWeights(deps?: { fetchImpl?: typeof fetch; sidecarUrl?: string }) {
  const paths = getTriposrPaths();
  const baseUrl = deps?.sidecarUrl?.replace(/\/+$/, '') || paths.baseUrl;
  const fetchImpl = deps?.fetchImpl ?? fetch;

  let shouldFallbackToPython = false;
  let sidecarError: string | null = null;
  try {
    const resp = await fetchImpl(`${baseUrl}/download-weights`, {
      method: 'POST',
      signal: AbortSignal.timeout(900_000),
    });
    const data = await resp.json().catch(() => ({} as Record<string, any>));
    if (resp.ok) {
      return {
        ok: true,
        note: 'Downloaded stabilityai/TripoSR weights (config.yaml + model.ckpt). TripoSR is ready!',
        status: await getMesh3dEngineStatus(deps),
      };
    }
    if (resp.status === 404) {
      shouldFallbackToPython = true;
    } else {
      sidecarError = typeof data?.detail === 'string' ? data.detail : `HTTP ${resp.status}`;
    }
  } catch (err) {
    shouldFallbackToPython = true;
    sidecarError = err instanceof Error ? err.message : 'Could not reach TripoSR sidecar.';
  }

  if (shouldFallbackToPython && (await fileExists(paths.venvPython))) {
    try {
      await execFileAsync(paths.venvPython, ['-c', DIRECT_DOWNLOAD_WEIGHTS_PY], {
        env: { ...process.env, TRIPOSR_MODEL_DIR: paths.modelDir },
        timeout: 900_000,
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024,
      });
      return {
        ok: true,
        note: 'Downloaded stabilityai/TripoSR weights (config.yaml + model.ckpt) directly into local model folder. TripoSR is ready!',
        status: await getMesh3dEngineStatus(deps),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Direct Python weight download failed.';
      return {
        ok: false,
        error: `Weight download failed: ${msg}`,
        status: await getMesh3dEngineStatus(deps),
      };
    }
  }

  return {
    ok: false,
    error: sidecarError
      ? `Weight download failed: ${sidecarError}`
      : 'Could not download TripoSR weights. Restart scripts\\Start-TripoSR.bat (so it picks up the new /download-weights route) and try again.',
    status: await getMesh3dEngineStatus(deps),
  };
}

async function runTriposrSidecarJob(
  input: Mesh3dOptions,
  decoded: { buffer: Buffer; ext: string; mime: string },
  opts: ValidatedMesh3dOptions,
  deps?: { jobsRoot?: string; fetchImpl?: typeof fetch; sidecarUrl?: string },
): Promise<Mesh3dJobResult> {
  const mcResolution = Math.round(Number(input.mcResolution ?? 256));
  if (!Number.isFinite(mcResolution) || mcResolution < 96 || mcResolution > 320) {
    throw new Error('TripoSR marching cubes resolution must be between 96 and 320.');
  }
  const foregroundRatio = Number(input.foregroundRatio ?? 0.85);
  if (!Number.isFinite(foregroundRatio) || foregroundRatio < 0.5 || foregroundRatio > 0.95) {
    throw new Error('TripoSR foreground ratio must be between 0.50 and 0.95.');
  }
  const chunkSize = Math.round(Number(input.chunkSize ?? 8192));
  if (!Number.isFinite(chunkSize) || chunkSize < 1024 || chunkSize > 16384) {
    throw new Error('TripoSR chunk size must be between 1024 and 16384.');
  }

  const paths = getTriposrPaths();
  const baseUrl = deps?.sidecarUrl?.replace(/\/+$/, '') || paths.baseUrl;
  const fetchImpl = deps?.fetchImpl ?? fetch;

  let resp: Response;
  try {
    resp = await fetchImpl(`${baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: decoded.buffer.toString('base64'),
        name: opts.stem,
        mcResolution,
        foregroundRatio,
        removeBg: opts.removeBackground,
        heightMeters: opts.heightMeters,
        chunkSize,
      }),
      signal: AbortSignal.timeout(300_000),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'connection refused';
    throw new Error(
      `TripoSR sidecar is not reachable at ${baseUrl} (${reason}). Click "Start TripoSR" (or run scripts\\Start-TripoSR.bat). If not installed yet, run scripts\\Install-TripoSR.bat once on your PC.`,
    );
  }

  const payload = await resp.json().catch(() => ({} as Record<string, any>));
  if (!resp.ok || !payload?.ok) {
    let detail = `TripoSR sidecar returned HTTP ${resp.status}.`;
    if (typeof payload?.detail === 'string' && payload.detail.trim()) {
      detail = payload.detail.trim();
    } else if (Array.isArray(payload?.detail) && payload.detail.length > 0) {
      const first = payload.detail
        .slice(0, 3)
        .map((item: any) => {
          const loc = Array.isArray(item?.loc) ? item.loc.join('.') : '';
          const msg = typeof item?.msg === 'string' ? item.msg : JSON.stringify(item);
          return loc ? `${loc}: ${msg}` : msg;
        })
        .join('; ');
      detail = `TripoSR validation error (HTTP ${resp.status}): ${first}`;
    } else if (typeof payload?.error === 'string' && payload.error.trim()) {
      detail = payload.error.trim();
    }
    throw new Error(detail);
  }

  const glbBuffer = Buffer.from(String(payload.glbBase64 || ''), 'base64');
  if (glbBuffer.length < 28 || glbBuffer.readUInt32LE(0) !== 0x46546c67) {
    throw new Error('TripoSR sidecar did not return a valid glTF 2.0 (.glb) binary.');
  }
  const objBuffer = Buffer.from(String(payload.objBase64 || ''), 'base64');
  const pngBuffer = payload.pngBase64
    ? Buffer.from(String(payload.pngBase64), 'base64')
    : decoded.buffer;

  const jobsRoot = deps?.jobsRoot ?? MESH_3D_JOBS_ROOT;
  const jobId = randomUUID();
  const jobDir = path.resolve(jobsRoot, jobId);
  await fs.mkdir(jobDir, { recursive: true });

  const glbFilename = `${opts.stem}.glb`;
  const objFilename = `${opts.stem}.obj`;
  const pngFilename = `${opts.stem}.png`;

  await Promise.all([
    fs.writeFile(path.join(jobDir, glbFilename), glbBuffer),
    fs.writeFile(path.join(jobDir, objFilename), objBuffer),
    fs.writeFile(path.join(jobDir, pngFilename), pngBuffer),
  ]);

  const previewTriangles: PreviewTriangle[] = Array.isArray(payload.previewTriangles)
    ? payload.previewTriangles
    : [];
  const baseFileUrl = `/api/image-studio/mesh3d/jobs/${encodeURIComponent(jobId)}/file`;
  const blender = await resolveBlenderExecutablePath();
  const triCount = Number(payload.triangleCount ?? 0);
  const vertCount = Number(payload.vertexCount ?? 0);
  const elapsedMs = Number(payload.elapsedMs ?? 0);
  const deviceLabel = typeof payload.device === 'string' ? payload.device : 'GPU';

  return {
    ok: true,
    jobId,
    stem: opts.stem,
    engine: 'triposr',
    mode: opts.mode,
    elapsedMs,
    vertexCount: vertCount,
    triangleCount: triCount,
    widthMeters: Number(payload.widthMeters ?? 1),
    heightMeters: Number(payload.heightMeters ?? opts.heightMeters),
    depthMeters: Number(payload.depthMeters ?? 1),
    bgRemovedPct: payload.bgRemoved ? 100 : 0,
    gridWidth: mcResolution,
    gridHeight: mcResolution,
    glbFilename,
    glbUrl: `${baseFileUrl}/${encodeURIComponent(glbFilename)}`,
    glbBytes: glbBuffer.length,
    objFilename,
    objUrl: `${baseFileUrl}/${encodeURIComponent(objFilename)}`,
    objBytes: objBuffer.length,
    pngFilename,
    pngUrl: `${baseFileUrl}/${encodeURIComponent(pngFilename)}`,
    previewTriangles,
    blenderAvailable: blender.ok,
    note: `TripoSR 360° AI mesh built on ${deviceLabel} (${triCount.toLocaleString()} tris, ${(glbBuffer.length / 1024).toFixed(1)} KB .glb) in ${(elapsedMs / 1000).toFixed(1)}s — ready for Blender or Godot 4.8.`,
  };
}

export async function runImageTo3dMeshJob(
  input: Mesh3dOptions,
  deps?: { jobsRoot?: string; fetchImpl?: typeof fetch; sidecarUrl?: string },
): Promise<Mesh3dJobResult> {
  const decoded = decodeImageDataUrl(input.imageDataUrl);
  const engineRaw = String(input.engine ?? 'builtin').trim().toLowerCase();
  if (!(MESH_3D_ENGINES as readonly string[]).includes(engineRaw)) {
    throw new Error(`Unsupported 3D meshing engine "${engineRaw}".`);
  }
  const engine = engineRaw as Mesh3dEngine;
  const opts = validateMesh3dOptions(input);

  if (engine === 'triposr') {
    return runTriposrSidecarJob(input, decoded, opts, deps);
  }

  const jobsRoot = deps?.jobsRoot ?? MESH_3D_JOBS_ROOT;
  const built = await generateLocal3dMeshFromBuffer(decoded.buffer, opts);
  const jobId = randomUUID();
  const jobDir = path.resolve(jobsRoot, jobId);
  await fs.mkdir(jobDir, { recursive: true });

  const glbFilename = `${opts.stem}.glb`;
  const objFilename = `${opts.stem}.obj`;
  const pngFilename = `${opts.stem}.png`;
  const objBuffer = Buffer.from(built.objText, 'utf8');

  await Promise.all([
    fs.writeFile(path.join(jobDir, glbFilename), built.glbBuffer),
    fs.writeFile(path.join(jobDir, objFilename), objBuffer),
    fs.writeFile(path.join(jobDir, pngFilename), built.texPng),
  ]);

  const baseUrl = `/api/image-studio/mesh3d/jobs/${encodeURIComponent(jobId)}/file`;
  const blender = await resolveBlenderExecutablePath();
  const modeLabel =
    opts.mode === 'inflated_character'
      ? 'volumetric inflated 3D mesh'
      : opts.mode === 'extruded_cutout'
        ? 'solid extruded cutout mesh'
        : '3D height relief mesh';

  return {
    ok: true,
    jobId,
    stem: opts.stem,
    engine: 'builtin',
    mode: opts.mode,
    elapsedMs: built.elapsedMs,
    vertexCount: built.geom.positions.length / 3,
    triangleCount: built.geom.indices.length / 3,
    widthMeters: built.geom.widthMeters,
    heightMeters: built.geom.heightMeters,
    depthMeters: built.geom.depthMeters,
    bgRemovedPct: built.bgRemovedPct,
    gridWidth: built.gridW,
    gridHeight: built.gridH,
    glbFilename,
    glbUrl: `${baseUrl}/${encodeURIComponent(glbFilename)}`,
    glbBytes: built.glbBuffer.length,
    objFilename,
    objUrl: `${baseUrl}/${encodeURIComponent(objFilename)}`,
    objBytes: objBuffer.length,
    pngFilename,
    pngUrl: `${baseUrl}/${encodeURIComponent(pngFilename)}`,
    previewTriangles: built.previewTriangles,
    blenderAvailable: blender.ok,
    note: `Built ${modeLabel} (${(built.geom.indices.length / 3).toLocaleString()} tris, ${(built.glbBuffer.length / 1024).toFixed(1)} KB .glb) locally in ${built.elapsedMs}ms — ready for Godot 4.8 or Blender.`,
  };
}

export async function sendMesh3dJobToBlender(
  jobId: string,
  glbFilename: string,
  deps?: {
    resolveBlender?: typeof resolveBlenderExecutablePath;
    jobsRoot?: string;
    scriptPath?: string;
  },
) {
  const jobsRoot = deps?.jobsRoot ?? MESH_3D_JOBS_ROOT;
  if (!UUID_RE.test(jobId)) {
    throw new Error('Invalid 3D mesh job ID.');
  }
  if (
    !glbFilename.toLowerCase().endsWith('.glb') ||
    !SAFE_MESH_FILE_RE.test(glbFilename) ||
    glbFilename.includes('..') ||
    glbFilename.includes('/') ||
    glbFilename.includes('\\')
  ) {
    throw new Error('Invalid .glb mesh filename.');
  }
  const jobDir = path.resolve(jobsRoot, jobId);
  const glbPath = path.resolve(jobDir, glbFilename);
  if (!glbPath.startsWith(jobDir + path.sep)) {
    throw new Error('Resolved path escapes 3D mesh job directory.');
  }
  const glbStat = await fs.lstat(glbPath).catch(() => null);
  if (!glbStat || !glbStat.isFile() || glbStat.isSymbolicLink()) {
    throw new Error('Generated .glb mesh file was not found.');
  }

  const resolveBlender = deps?.resolveBlender ?? resolveBlenderExecutablePath;
  const blender = await resolveBlender();
  if (!blender.ok) {
    return {
      ok: true,
      blenderAvailable: false,
      opened: false,
      note: `Blender was not found on this machine (${blender.reason}). Download the .glb and import it via File → Import → glTF 2.0 on a host with Blender installed.`,
    };
  }

  const stem = glbFilename.replace(/\.glb$/i, '');
  const blendFilename = `${stem}.blend`;
  const blendPath = path.join(jobDir, blendFilename);
  const scriptPath = deps?.scriptPath ?? BLENDER_OPEN_GLB_SCRIPT;

  await execFileAsync(
    blender.executablePath,
    [
      '--background',
      '--factory-startup',
      '--disable-autoexec',
      '--python-exit-code',
      '1',
      '--python',
      scriptPath,
      '--',
      glbPath,
      blendPath,
    ],
    {
      timeout: 120_000,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    },
  );

  const blendStat = await fs.lstat(blendPath).catch(() => null);
  if (!blendStat || !blendStat.isFile() || blendStat.isSymbolicLink() || blendStat.size < 1) {
    throw new Error('Blender exited without producing the .blend scene file.');
  }

  const opened = await new Promise<boolean>((resolve) => {
    try {
      const child = spawn(blender.executablePath, [blendPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      let settled = false;
      child.once('error', () => {
        if (!settled) { settled = true; resolve(false); }
      });
      child.once('spawn', () => {
        child.unref();
        if (!settled) { settled = true; resolve(true); }
      });
    } catch {
      resolve(false);
    }
  });

  const baseUrl = `/api/image-studio/mesh3d/jobs/${encodeURIComponent(jobId)}/file`;
  return {
    ok: true,
    blenderAvailable: true,
    opened,
    blendFilename,
    blendUrl: `${baseUrl}/${encodeURIComponent(blendFilename)}`,
    blendBytes: blendStat.size,
    note: opened
      ? `Imported ${glbFilename} into Blender with Material Preview & 3-point lighting enabled.`
      : `Saved ${blendFilename} with the 3D mesh framed in Material Preview, but could not auto-launch Blender GUI.`,
  };
}
