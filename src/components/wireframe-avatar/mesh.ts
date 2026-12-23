import type { Anchor } from './types';

export type WarpFn = (x: number, y: number) => readonly [number, number];

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export function smoothstep(a: number, b: number, v: number): number {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Radius (in image pixels) of the patch that is re-drawn around an anchor. */
export function patchRadiusPx(anchor: Anchor, imageWidth: number): number {
  return anchor.r * imageWidth * 1.7;
}

/**
 * Jaw / lower-lip warp. Gaussian falloff around the mouth anchor; vertices below the
 * mouth line travel the furthest, the upper lip moves only a little, and the weight
 * reaches zero at the patch edge so nose and cheeks stay anchored.
 */
export function makeMouthWarp(anchor: Anchor, iw: number, ih: number, open: number, jaw: number): WarpFn {
  const cx = anchor.x * iw;
  const cy = anchor.y * ih;
  const R = anchor.r * iw;
  const edge = R * 1.7;
  return (x, y) => {
    const dx = (x - cx) / R;
    const dy = (y - cy) / R;
    const dist = Math.hypot(x - cx, y - cy);
    const fall = Math.exp(-(dx * dx + dy * dy) * 1.9) * (1 - smoothstep(edge * 0.7, edge, dist));
    // 0.1 above the lip line -> 1 below it
    const lower = 0.1 + 0.9 * smoothstep(-0.25, 0.35, dy);
    const drop = open * jaw * R * 0.62 * fall * lower;
    const lift = open * jaw * R * 0.06 * fall * (1 - lower);
    const squeeze = open * R * 0.07 * fall * dx;
    return [x - squeeze, y + drop - lift] as const;
  };
}

/** Eyelid close: vertical compression of the wireframe toward the eye line. */
export function makeBlinkWarp(anchor: Anchor, iw: number, ih: number, closure: number): WarpFn {
  const cx = anchor.x * iw;
  const cy = anchor.y * ih;
  const R = anchor.r * iw;
  const edge = R * 1.7;
  return (x, y) => {
    const dist = Math.hypot((x - cx) * 0.8, (y - cy) * 1.25);
    const w = Math.exp(-Math.pow(dist / (R * 0.95), 2)) * (1 - smoothstep(edge * 0.7, edge, dist));
    const k = 1 - 0.88 * closure * w;
    return [x, cy + (y - cy) * k] as const;
  };
}

interface Pt {
  x: number;
  y: number;
}

function drawTriangle(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  iw: number,
  ih: number,
  s0: Pt,
  s1: Pt,
  s2: Pt,
  d0: Pt,
  d1: Pt,
  d2: Pt,
): void {
  const det = (s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y);
  if (Math.abs(det) < 1e-6) return;
  const a = ((d1.x - d0.x) * (s2.y - s0.y) - (d2.x - d0.x) * (s1.y - s0.y)) / det;
  const b = ((d1.y - d0.y) * (s2.y - s0.y) - (d2.y - d0.y) * (s1.y - s0.y)) / det;
  const c = ((s1.x - s0.x) * (d2.x - d0.x) - (s2.x - s0.x) * (d1.x - d0.x)) / det;
  const d = ((s1.x - s0.x) * (d2.y - d0.y) - (s2.x - s0.x) * (d1.y - d0.y)) / det;
  const e = d0.x - a * s0.x - c * s0.y;
  const f = d0.y - b * s0.x - d * s0.y;

  // Clip to the destination triangle, grown 0.6 px from its centroid to hide seams.
  const gx = (d0.x + d1.x + d2.x) / 3;
  const gy = (d0.y + d1.y + d2.y) / 3;
  const grow = (p: Pt): Pt => {
    const vx = p.x - gx;
    const vy = p.y - gy;
    const len = Math.hypot(vx, vy) || 1;
    return { x: p.x + (vx / len) * 0.6, y: p.y + (vy / len) * 0.6 };
  };
  const g0 = grow(d0);
  const g1 = grow(d1);
  const g2 = grow(d2);

  // Only rasterise the source rectangle this triangle samples from.
  const pad = 1;
  const sx = Math.max(0, Math.floor(Math.min(s0.x, s1.x, s2.x)) - pad);
  const sy = Math.max(0, Math.floor(Math.min(s0.y, s1.y, s2.y)) - pad);
  const ex = Math.min(iw, Math.ceil(Math.max(s0.x, s1.x, s2.x)) + pad);
  const ey = Math.min(ih, Math.ceil(Math.max(s0.y, s1.y, s2.y)) + pad);
  if (ex <= sx || ey <= sy) return;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(g0.x, g0.y);
  ctx.lineTo(g1.x, g1.y);
  ctx.lineTo(g2.x, g2.y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
  ctx.restore();
}

/**
 * Re-draws a square patch of the portrait as a triangle mesh whose vertices are moved
 * by `warp`. The caller is expected to have filled the patch with the background first.
 */
export function drawWarpedPatch(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  iw: number,
  ih: number,
  cx: number,
  cy: number,
  radius: number,
  warp: WarpFn,
  cells: number,
): void {
  const x0 = cx - radius;
  const y0 = cy - radius;
  const step = (radius * 2) / cells;
  const grid: Array<{ s: Pt; d: Pt }> = [];
  for (let j = 0; j <= cells; j += 1) {
    for (let i = 0; i <= cells; i += 1) {
      const x = x0 + i * step;
      const y = y0 + j * step;
      const [wx, wy] = warp(x, y);
      grid.push({ s: { x, y }, d: { x: wx, y: wy } });
    }
  }
  const at = (i: number, j: number) => grid[j * (cells + 1) + i];
  for (let j = 0; j < cells; j += 1) {
    for (let i = 0; i < cells; i += 1) {
      const p00 = at(i, j);
      const p10 = at(i + 1, j);
      const p01 = at(i, j + 1);
      const p11 = at(i + 1, j + 1);
      drawTriangle(ctx, img, iw, ih, p00.s, p10.s, p01.s, p00.d, p10.d, p01.d);
      drawTriangle(ctx, img, iw, ih, p10.s, p11.s, p01.s, p10.d, p11.d, p01.d);
    }
  }
}
