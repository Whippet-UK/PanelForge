import { drawWarpedPatch, makeBlinkWarp, makeMouthWarp, patchRadiusPx, type WarpFn } from './mesh';
import { AVATAR_BG, type Anchor, type AvatarSettings } from './types';

export interface FrameInput {
  ctx: CanvasRenderingContext2D;
  /** Canvas size in CSS pixels (the context is already scaled for DPR). */
  width: number;
  height: number;
  image: CanvasImageSource | null;
  imageWidth: number;
  imageHeight: number;
  settings: AvatarSettings;
  /** Seconds since the component mounted. */
  time: number;
  /** Speech-band level 0..1. */
  level: number;
  speaking: boolean;
  thinking: boolean;
  /** 0 (open) .. 1 (closed). */
  blink: number;
}

export interface ImageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** "Contain" fit of the portrait inside the canvas. */
export function fitImage(width: number, height: number, iw: number, ih: number): ImageRect {
  const ratio = iw > 0 && ih > 0 ? iw / ih : 3 / 4;
  let w = width;
  let h = w / ratio;
  if (h > height) {
    h = height;
    w = h * ratio;
  }
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

export class BlinkTimer {
  private nextAt = 2.5;
  private startedAt = -1;
  private readonly duration = 0.17;

  /** Returns eyelid closure 0..1. Blinks every 2.5 - 5.5 s. */
  update(time: number): number {
    if (this.startedAt < 0 && time >= this.nextAt) this.startedAt = time;
    if (this.startedAt >= 0) {
      const p = (time - this.startedAt) / this.duration;
      if (p >= 1) {
        this.startedAt = -1;
        this.nextAt = time + 2.5 + Math.random() * 3;
        return 0;
      }
      return Math.sin(p * Math.PI);
    }
    return 0;
  }
}

function paintPatch(
  f: FrameInput,
  anchor: Anchor,
  warp: WarpFn,
  cells: number,
): void {
  const { ctx, image, imageWidth: iw, imageHeight: ih } = f;
  if (!image) return;
  const radius = patchRadiusPx(anchor, iw);
  const cx = anchor.x * iw;
  const cy = anchor.y * ih;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.clip();
  // Replace what the base pass drew here so a screen blend never double-brightens.
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = AVATAR_BG;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.globalCompositeOperation = f.settings.screenBlend ? 'screen' : 'source-over';
  drawWarpedPatch(ctx, image, iw, ih, cx, cy, radius, warp, cells);
  ctx.restore();
}

function paintPlaceholder(f: FrameInput, rect: ImageRect): void {
  const { ctx, time } = f;
  ctx.save();
  ctx.strokeStyle = 'rgba(80,220,255,0.55)';
  ctx.lineWidth = 1;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h * 0.48;
  for (let i = 0; i < 12; i += 1) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rect.w * 0.3 * Math.abs(Math.cos(i * 0.26 + time * 0.2)), rect.h * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = -5; i <= 5; i += 1) {
    ctx.beginPath();
    ctx.ellipse(cx, cy + i * rect.h * 0.065, rect.w * 0.3 * Math.sqrt(Math.max(0, 1 - (i / 5.6) ** 2)), rect.h * 0.012, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(160,230,255,0.8)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Portrait not found. Use Settings > Swap portrait.', cx, rect.y + rect.h - 14);
  ctx.restore();
}

export function renderFrame(f: FrameInput): ImageRect {
  const { ctx, width, height, settings, time, level } = f;
  const iw = f.imageWidth || 768;
  const ih = f.imageHeight || 1024;
  const rect = fitImage(width, height, iw, ih);

  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = AVATAR_BG;
  ctx.fillRect(0, 0, width, height);

  // ---- portrait space: image pixels -> canvas, with breathing and speech nod ----
  const breathe = Math.sin(time * 1.25);
  const scale = (rect.w / iw) * (1 + 0.0035 * Math.sin(time * 0.9));
  const nod = f.speaking ? Math.sin(time * 6.2) * level : 0;
  const tilt = f.speaking ? Math.sin(time * 3.1) * 0.012 * level : 0;
  const offsetY = breathe * rect.h * 0.004 + nod * rect.h * 0.006;

  ctx.save();
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2 + offsetY);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  ctx.translate(-iw / 2, -ih / 2);

  if (f.image) {
    ctx.globalCompositeOperation = settings.screenBlend ? 'screen' : 'source-over';
    ctx.drawImage(f.image, 0, 0, iw, ih);
    ctx.globalCompositeOperation = 'source-over';

    const mouthOpen = f.speaking ? level : 0;
    if (f.blink > 0.01) {
      paintPatch(f, settings.leftEye, makeBlinkWarp(settings.leftEye, iw, ih, f.blink), 10);
      paintPatch(f, settings.rightEye, makeBlinkWarp(settings.rightEye, iw, ih, f.blink), 10);
    }
    if (mouthOpen > 0.01) {
      paintPatch(f, settings.mouth, makeMouthWarp(settings.mouth, iw, ih, mouthOpen, settings.jaw), 16);
      paintMouthEffects(f, mouthOpen);
    }
    if (f.thinking) paintScan(f, iw, ih);
  } else {
    ctx.restore();
    paintPlaceholder(f, rect);
    paintVignette(f, rect);
    return rect;
  }
  ctx.restore();

  paintVignette(f, rect);
  return rect;
}

/** Dark cavity behind the parted lips plus the additive cyan pulse on lips and cheekbones. */
function paintMouthEffects(f: FrameInput, open: number): void {
  const { ctx, settings, imageWidth: iw, imageHeight: ih } = f;
  const m = settings.mouth;
  const R = m.r * iw;
  const cx = m.x * iw;
  const cy = m.y * ih;

  const cavityH = R * 0.5 * open * settings.jaw;
  if (cavityH > 0.5) {
    ctx.save();
    ctx.translate(cx, cy + cavityH * 0.55);
    ctx.scale(1, Math.max(0.05, cavityH / (R * 0.5)));
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.5);
    g.addColorStop(0, 'rgba(2,5,10,0.96)');
    g.addColorStop(0.7, 'rgba(3,8,16,0.75)');
    g.addColorStop(1, 'rgba(3,8,16,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const glow = settings.glow * (0.15 + 0.85 * open);
  if (glow > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const blobs: Array<[number, number, number, number]> = [
      [cx, cy + cavityH * 0.3, R * 1.15, 0.5],
      [cx - R * 1.45, cy - R * 0.95, R * 1.2, 0.22],
      [cx + R * 1.45, cy - R * 0.95, R * 1.2, 0.22],
    ];
    for (const [bx, by, br, strength] of blobs) {
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, `rgba(70,200,255,${Math.min(1, glow * strength)})`);
      g.addColorStop(0.5, `rgba(20,110,230,${Math.min(1, glow * strength * 0.35)})`);
      g.addColorStop(1, 'rgba(10,60,200,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    ctx.restore();
  }
}

/** Soft cyan energy wave sweeping down the portrait while the LLM/TTS is working. */
function paintScan(f: FrameInput, iw: number, ih: number): void {
  const { ctx, time } = f;
  const sweep = (time * 0.42) % 1.35;
  const y = (sweep - 0.17) * ih;
  const band = ih * 0.16;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, iw, ih);
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  const g = ctx.createLinearGradient(0, y - band, 0, y + band);
  g.addColorStop(0, 'rgba(40,170,255,0)');
  g.addColorStop(0.45, 'rgba(60,210,255,0.22)');
  g.addColorStop(0.5, 'rgba(180,245,255,0.5)');
  g.addColorStop(0.55, 'rgba(60,210,255,0.22)');
  g.addColorStop(1, 'rgba(40,170,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y - band, iw, band * 2);
  ctx.strokeStyle = 'rgba(90,215,255,0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let ly = 0; ly < ih; ly += 6) {
    ctx.moveTo(0, ly + 0.5);
    ctx.lineTo(iw, ly + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

/** Fades the portrait edge into the panel colour so no rectangle is visible. */
function paintVignette(f: FrameInput, rect: ImageRect): void {
  const { ctx, settings, width, height } = f;
  const amount = settings.vignette;
  if (amount <= 0) return;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const outer = Math.hypot(rect.w, rect.h) * 0.5;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const g = ctx.createRadialGradient(cx, cy, outer * (0.78 - 0.4 * amount), cx, cy, outer * 0.98);
  g.addColorStop(0, 'rgba(6,11,20,0)');
  g.addColorStop(1, `rgba(6,11,20,${Math.min(1, 0.55 + amount * 0.45)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  // Hard edge guard: make sure the image rectangle itself never shows a seam.
  ctx.strokeStyle = AVATAR_BG;
  ctx.lineWidth = Math.max(3, Math.min(rect.w, rect.h) * 0.015);
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
}
