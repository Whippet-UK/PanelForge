export type RasterMaterialType =
  | 'brushed-titanium'
  | 'carbon-fibre'
  | 'knurled-brass'
  | 'backlit-glass'
  | 'hud-scifi-overlay';

export type RasterResolutionId = '1024x1024' | '1920x1080' | '2560x1440';

export interface RasterTextureConfig {
  material: RasterMaterialType;
  resolution: RasterResolutionId;
  baseTint: string;
  glowColor: string;
  roughness: number; // 0..100
  glassGlare: number; // 0..100
  lightAngleDeg: number; // 0..360
  seed: number; // 1..99
}

export const RASTER_MATERIAL_PRESETS: Array<{
  id: RasterMaterialType;
  label: string;
  subtitle: string;
  defaultTint: string;
  defaultGlow: string;
  roughness: number;
  glassGlare: number;
}> = [
  {
    id: 'brushed-titanium',
    label: 'Brushed Titanium Pod',
    subtitle: 'Anisotropic CNC grain & specular rim',
    defaultTint: '#363E4B',
    defaultGlow: '#EF4444',
    roughness: 68,
    glassGlare: 54,
  },
  {
    id: 'carbon-fibre',
    label: '3K Twill Carbon Fibre',
    subtitle: 'Diagonal weave with automotive clearcoat',
    defaultTint: '#14171E',
    defaultGlow: '#EF4444',
    roughness: 58,
    glassGlare: 40,
  },
  {
    id: 'knurled-brass',
    label: 'Knurled Brass Instrument',
    subtitle: 'Diamond-milled brass ring & warm sheen',
    defaultTint: '#7B602D',
    defaultGlow: '#F59E0B',
    roughness: 75,
    glassGlare: 48,
  },
  {
    id: 'backlit-glass',
    label: 'Backlit Glass Instrument Pod',
    subtitle: 'Smoked sapphire dome & halo edge glow',
    defaultTint: '#0D131D',
    defaultGlow: '#38BDF8',
    roughness: 25,
    glassGlare: 82,
  },
  {
    id: 'hud-scifi-overlay',
    label: 'HUD & Sci-Fi Telemetry Ring',
    subtitle: 'Asymmetric targeting arcs & scanline grid',
    defaultTint: '#090D14',
    defaultGlow: '#22D3EE',
    roughness: 45,
    glassGlare: 35,
  },
];

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 32, g: 38, b: 48 };
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgba(rgb: { r: number; g: number; b: number }, a: number): string {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function getResolutionDimensions(id: RasterResolutionId): { w: number; h: number } {
  if (id === '2560x1440') return { w: 2560, h: 1440 };
  if (id === '1920x1080') return { w: 1920, h: 1080 };
  return { w: 1024, h: 1024 };
}

export function renderProceduralRasterTexture(cfg: RasterTextureConfig): string {
  const { w, h } = getResolutionDimensions(cfg.resolution);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const baseRgb = hexToRgb(cfg.baseTint);
  const glowRgb = hexToRgb(cfg.glowColor);
  const rand = mulberry32(cfg.seed * 7919 + 17);
  const cx = w / 2;
  const cy = h / 2;
  const minDim = Math.min(w, h);
  const lightRad = (cfg.lightAngleDeg * Math.PI) / 180;
  const lx = cx + Math.cos(lightRad) * minDim * 0.45;
  const ly = cy + Math.sin(lightRad) * minDim * 0.45;

  // Base dark studio ground
  ctx.fillStyle = '#07090D';
  ctx.fillRect(0, 0, w, h);

  if (cfg.material === 'carbon-fibre') {
    // 3K diagonal twill weave tile
    const tile = document.createElement('canvas');
    tile.width = 24;
    tile.height = 24;
    const tctx = tile.getContext('2d');
    if (tctx) {
      tctx.fillStyle = rgba(baseRgb, 1);
      tctx.fillRect(0, 0, 24, 24);
      const contrast = 0.04 + (cfg.roughness / 100) * 0.14;
      for (let y = 0; y < 24; y += 6) {
        for (let x = 0; x < 24; x += 6) {
          const phase = ((x + y) / 6) % 2 === 0;
          const g = tctx.createLinearGradient(x, y, x + 6, y + 6);
          if (phase) {
            g.addColorStop(0, `rgba(255,255,255,${contrast})`);
            g.addColorStop(1, 'rgba(0,0,0,0.45)');
          } else {
            g.addColorStop(0, 'rgba(0,0,0,0.52)');
            g.addColorStop(1, `rgba(255,255,255,${contrast * 0.7})`);
          }
          tctx.fillStyle = g;
          tctx.fillRect(x, y, 6, 6);
        }
      }
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, w, h);
      }
    }
    // Clearcoat diagonal sheen + recessed glow vignette
    const coat = ctx.createLinearGradient(0, 0, w, h);
    coat.addColorStop(0, `rgba(255,255,255,${(cfg.glassGlare / 100) * 0.14})`);
    coat.addColorStop(0.5, 'rgba(0,0,0,0)');
    coat.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = coat;
    ctx.fillRect(0, 0, w, h);

    // Subtle accent edge glow
    const edgeGlow = ctx.createRadialGradient(cx, cy, minDim * 0.25, cx, cy, minDim * 0.75);
    edgeGlow.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGlow.addColorStop(1, rgba(glowRgb, 0.22));
    ctx.fillStyle = edgeGlow;
    ctx.fillRect(0, 0, w, h);
  } else if (cfg.material === 'brushed-titanium') {
    const bgGrad = ctx.createLinearGradient(lx, ly, w - lx, h - ly);
    bgGrad.addColorStop(0, rgba({ r: Math.min(255, baseRgb.r + 48), g: Math.min(255, baseRgb.g + 48), b: Math.min(255, baseRgb.b + 54) }, 1));
    bgGrad.addColorStop(0.5, rgba(baseRgb, 1));
    bgGrad.addColorStop(1, rgba({ r: Math.max(0, baseRgb.r - 36), g: Math.max(0, baseRgb.g - 36), b: Math.max(0, baseRgb.b - 36) }, 1));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Horizontal anisotropic brush streaks
    const streakCount = Math.round(1400 + (cfg.roughness / 100) * 2400);
    for (let i = 0; i < streakCount; i++) {
      const y = rand() * h;
      const x = rand() * w;
      const len = 60 + rand() * (w * 0.45);
      const bright = rand() > 0.5;
      ctx.strokeStyle = bright
        ? `rgba(255,255,255,${0.015 + rand() * 0.045})`
        : `rgba(0,0,0,${0.03 + rand() * 0.06})`;
      ctx.lineWidth = 0.8 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }

    // Center CNC machined radial ring pod
    const podR = minDim * 0.36;
    const rimGrad = ctx.createRadialGradient(lx * 0.55 + cx * 0.45, ly * 0.55 + cy * 0.45, podR * 0.65, cx, cy, podR);
    rimGrad.addColorStop(0, 'rgba(12,15,20,0.92)');
    rimGrad.addColorStop(0.74, 'rgba(10,12,17,0.95)');
    rimGrad.addColorStop(0.78, rgba(glowRgb, 0.72));
    rimGrad.addColorStop(0.84, 'rgba(220,228,240,0.62)');
    rimGrad.addColorStop(1, 'rgba(16,20,28,0.88)');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, podR, 0, Math.PI * 2);
    ctx.fill();
  } else if (cfg.material === 'knurled-brass') {
    const brassBg = ctx.createRadialGradient(lx * 0.5 + cx * 0.5, ly * 0.5 + cy * 0.5, minDim * 0.08, cx, cy, minDim * 0.75);
    brassBg.addColorStop(0, rgba({ r: Math.min(255, baseRgb.r + 58), g: Math.min(255, baseRgb.g + 46), b: Math.min(255, baseRgb.b + 20) }, 1));
    brassBg.addColorStop(0.65, rgba(baseRgb, 1));
    brassBg.addColorStop(1, '#1A1308');
    ctx.fillStyle = brassBg;
    ctx.fillRect(0, 0, w, h);

    // Diamond knurl cross-hatch overlay
    const step = 16;
    const knurlAlpha = 0.12 + (cfg.roughness / 100) * 0.25;
    ctx.lineWidth = 1.5;
    for (let offset = -h; offset < w + h; offset += step) {
      ctx.strokeStyle = `rgba(0,0,0,${knurlAlpha})`;
      ctx.beginPath();
      ctx.moveTo(offset, 0);
      ctx.lineTo(offset + h, h);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255,235,175,${knurlAlpha * 0.55})`;
      ctx.beginPath();
      ctx.moveTo(offset, h);
      ctx.lineTo(offset + h, 0);
      ctx.stroke();
    }

    // Center recessed brass dial chamber
    const rOuter = minDim * 0.38;
    const rInner = minDim * 0.29;
    ctx.fillStyle = '#0D0B07';
    ctx.beginPath();
    ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = rgba(glowRgb, 0.78);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, (rOuter + rInner) / 2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (cfg.material === 'backlit-glass') {
    ctx.fillStyle = rgba(baseRgb, 1);
    ctx.fillRect(0, 0, w, h);

    // Backlit edge halo
    const rPod = minDim * 0.39;
    const halo = ctx.createRadialGradient(cx, cy, rPod * 0.72, cx, cy, rPod * 1.18);
    halo.addColorStop(0, rgba(glowRgb, 0.04));
    halo.addColorStop(0.55, rgba(glowRgb, 0.55));
    halo.addColorStop(0.75, rgba(glowRgb, 0.14));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);

    // Smoked glass disc
    const disc = ctx.createRadialGradient(cx, cy * 0.85, rPod * 0.05, cx, cy, rPod);
    disc.addColorStop(0, 'rgba(28,36,52,0.92)');
    disc.addColorStop(0.86, 'rgba(7,10,16,0.98)');
    disc.addColorStop(1, rgba(glowRgb, 0.9));
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(cx, cy, rPod, 0, Math.PI * 2);
    ctx.fill();
  } else if (cfg.material === 'hud-scifi-overlay') {
    ctx.fillStyle = rgba(baseRgb, 1);
    ctx.fillRect(0, 0, w, h);

    // Fine telemetry blueprint grid
    ctx.strokeStyle = rgba(glowRgb, 0.08);
    ctx.lineWidth = 1;
    const grid = 48;
    for (let x = 0; x <= w; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Asymmetric HUD telemetry rings
    const rings = [0.41, 0.36, 0.3, 0.22];
    rings.forEach((factor, idx) => {
      const r = minDim * factor;
      const segs = 4 + (cfg.seed % 3) + idx;
      for (let s = 0; s < segs; s++) {
        const a0 = ((s * 360) / segs + cfg.seed * 19 + idx * 27) * (Math.PI / 180);
        const span = (Math.PI * 2) / segs * (0.48 + (idx % 2) * 0.24);
        ctx.strokeStyle = rgba(glowRgb, 0.22 + (idx === 1 ? 0.52 : 0.18));
        ctx.lineWidth = idx === 1 ? 4 : 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, r, a0, a0 + span);
        ctx.stroke();
      }
    });

    // Precision tick bursts
    const tickR = minDim * 0.33;
    for (let i = 0; i < 72; i++) {
      const ang = (i * 5 * Math.PI) / 180;
      const major = i % 6 === 0;
      const len = major ? 16 : 7;
      ctx.strokeStyle = rgba(glowRgb, major ? 0.85 : 0.35);
      ctx.lineWidth = major ? 2.2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * tickR, cy + Math.sin(ang) * tickR);
      ctx.lineTo(cx + Math.cos(ang) * (tickR - len), cy + Math.sin(ang) * (tickR - len));
      ctx.stroke();
    }
  }

  // Baked glass specular glare layer (demonstrates raster flat-pixel glare)
  if (cfg.glassGlare > 4) {
    const glareR = minDim * 0.41;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, glareR, 0, Math.PI * 2);
    ctx.clip();
    const glareGrad = ctx.createLinearGradient(cx - glareR, cy - glareR, cx + glareR * 0.4, cy + glareR * 0.4);
    glareGrad.addColorStop(0, `rgba(255,255,255,${((cfg.glassGlare / 100) * 0.34).toFixed(2)})`);
    glareGrad.addColorStop(0.45, `rgba(255,255,255,${((cfg.glassGlare / 100) * 0.08).toFixed(2)})`);
    glareGrad.addColorStop(0.46, 'rgba(255,255,255,0)');
    ctx.fillStyle = glareGrad;
    ctx.fillRect(cx - glareR, cy - glareR, glareR * 2, glareR * 2);
    ctx.restore();
  }

  // Subtle scanlines/vignette polish
  const vig = ctx.createRadialGradient(cx, cy, minDim * 0.32, cx, cy, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  return canvas.toDataURL('image/png');
}
