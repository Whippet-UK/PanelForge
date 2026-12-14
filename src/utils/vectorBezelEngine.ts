import { CustomGaugePack } from '../types/panel';

export type BezelFinish = 'titanium' | 'crimson' | 'brass' | 'carbon' | 'matte-dark' | 'sapphire';
export type BezelStateTheme = 'dark' | 'light' | 'warning' | 'critical';
export type BezelShape = 'circular' | 'rect-chamfer' | 'rounded-hud' | 'octagonal';

export interface VectorBezelConfig {
  name: string;
  bezelShape?: BezelShape;
  outerRadius: number; // 150..230
  bevelThickness: number; // 10..50
  sweepDeg: 180 | 270 | 360;
  tickCount: number; // 0..100
  majorTickEvery: 5 | 10 | 20;
  chamferRings: number; // 0..3
  cornerNotches: 0 | 4 | 8 | 12;
  notchDepth: number; // 4..18
  metallicSheen: number; // 0..100
  finish: BezelFinish;
  glowIntensity: number; // 0..100
  bezelColor: string;
  accentColor: string;
  glowColor: string;
  innerFill: string;
  stateTheme: BezelStateTheme;
  showGlassReflection: boolean;
  showScaleNumbers: boolean;
  transparentInner?: boolean;
}

export const DEFAULT_BEZEL_CONFIG: VectorBezelConfig = {
  name: 'Titanium Crimson Telemetry Bezel',
  bezelShape: 'circular',
  outerRadius: 212,
  bevelThickness: 28,
  sweepDeg: 270,
  tickCount: 100,
  majorTickEvery: 10,
  chamferRings: 2,
  cornerNotches: 8,
  notchDepth: 9,
  metallicSheen: 78,
  finish: 'titanium',
  glowIntensity: 62,
  bezelColor: '#3A4252',
  accentColor: '#EF4444',
  glowColor: '#EF4444',
  innerFill: '#0B0E14',
  stateTheme: 'dark',
  showGlassReflection: true,
  showScaleNumbers: true,
  transparentInner: true,
};

export const BEZEL_FINISH_PRESETS: Array<{
  id: BezelFinish;
  label: string;
  bezelColor: string;
  accentColor: string;
  glowColor: string;
  innerFill: string;
  sheen: number;
}> = [
  {
    id: 'titanium',
    label: 'Brushed Titanium',
    bezelColor: '#4B5565',
    accentColor: '#EF4444',
    glowColor: '#EF4444',
    innerFill: '#0B0E14',
    sheen: 84,
  },
  {
    id: 'crimson',
    label: 'Anodized Crimson',
    bezelColor: '#4C1820',
    accentColor: '#FF2D55',
    glowColor: '#FF2D55',
    innerFill: '#140609',
    sheen: 72,
  },
  {
    id: 'brass',
    label: 'Knurled Brass',
    bezelColor: '#7A6232',
    accentColor: '#F59E0B',
    glowColor: '#F59E0B',
    innerFill: '#110E08',
    sheen: 88,
  },
  {
    id: 'carbon',
    label: '3K Carbon Matte',
    bezelColor: '#1E232D',
    accentColor: '#22D3EE',
    glowColor: '#06B6D4',
    innerFill: '#07090D',
    sheen: 38,
  },
  {
    id: 'matte-dark',
    label: 'Stealth Oxide',
    bezelColor: '#262B36',
    accentColor: '#10B981',
    glowColor: '#10B981',
    innerFill: '#080A0F',
    sheen: 24,
  },
  {
    id: 'sapphire',
    label: 'Sapphire HUD',
    bezelColor: '#233B59',
    accentColor: '#38BDF8',
    glowColor: '#38BDF8',
    innerFill: '#060D1A',
    sheen: 92,
  },
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function adjustHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const num = parseInt(clean, 16);
  const r = clamp(((num >> 16) & 255) + delta, 0, 255);
  const g = clamp(((num >> 8) & 255) + delta, 0, 255);
  const b = clamp((num & 255) + delta, 0, 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function resolveThemeColors(cfg: VectorBezelConfig): {
  bezelBase: string;
  accent: string;
  glow: string;
  innerFill: string;
  tickText: string;
} {
  if (cfg.stateTheme === 'light') {
    return {
      bezelBase: '#CBD5E1',
      accent: cfg.accentColor,
      glow: cfg.glowColor,
      innerFill: '#F8FAFC',
      tickText: '#334155',
    };
  }
  if (cfg.stateTheme === 'warning') {
    return {
      bezelBase: cfg.bezelColor,
      accent: '#F59E0B',
      glow: '#F59E0B',
      innerFill: cfg.innerFill,
      tickText: '#FDE68A',
    };
  }
  if (cfg.stateTheme === 'critical') {
    return {
      bezelBase: adjustHex(cfg.bezelColor, -8),
      accent: '#FF2D55',
      glow: '#FF2D55',
      innerFill: '#160509',
      tickText: '#FECDD3',
    };
  }
  return {
    bezelBase: cfg.bezelColor,
    accent: cfg.accentColor,
    glow: cfg.glowColor,
    innerFill: cfg.innerFill,
    tickText: '#94A3B8',
  };
}

function polar(cx: number, cy: number, r: number, degFromTop: number) {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return {
    x: Number((cx + r * Math.cos(rad)).toFixed(2)),
    y: Number((cy + r * Math.sin(rad)).toFixed(2)),
  };
}

function describeArcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const span = Math.abs(endDeg - startDeg);
  if (span >= 359.9) {
    const p1 = polar(cx, cy, r, 0);
    const p2 = polar(cx, cy, r, 180);
    return `M ${p1.x} ${p1.y} A ${r} ${r} 0 1 1 ${p2.x} ${p2.y} A ${r} ${r} 0 1 1 ${p1.x} ${p1.y}`;
  }
  const start = polar(cx, cy, r, startDeg);
  const end = polar(cx, cy, r, endDeg);
  const largeArc = span > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

function chamferPolygonPoints(cx: number, cy: number, half: number, cut: number): Array<{ x: number; y: number }> {
  const left = cx - half;
  const right = cx + half;
  const top = cy - half;
  const bottom = cy + half;
  const c = Math.max(8, Math.min(half * 0.45, cut));
  return [
    { x: left + c, y: top },
    { x: right - c, y: top },
    { x: right, y: top + c },
    { x: right, y: bottom - c },
    { x: right - c, y: bottom },
    { x: left + c, y: bottom },
    { x: left, y: bottom - c },
    { x: left, y: top + c },
  ];
}

function polygonSvgElement(
  pts: Array<{ x: number; y: number }>,
  fill: string,
  stroke: string,
  strokeWidth: number
): string {
  const d = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ') + ' Z';
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" />`;
}

export function generateBezelSvg(
  cfg: VectorBezelConfig,
  opts?: { valuePct?: number; useCssVariables?: boolean }
): string {
  const cx = 250;
  const cy = 250;
  const shape: BezelShape = cfg.bezelShape ?? 'circular';
  const outerR = clamp(cfg.outerRadius, 150, 232);
  const bevelW = clamp(cfg.bevelThickness, 10, 54);
  const innerRimR = outerR - bevelW;
  const tickOuterR = innerRimR - 8;
  const sheen = clamp(cfg.metallicSheen, 0, 100);
  const glowRatio = clamp(cfg.glowIntensity, 0, 100) / 100;
  const theme = resolveThemeColors(cfg);
  const useVars = opts?.useCssVariables ?? false;

  const bezelStopHi = adjustHex(theme.bezelBase, Math.round(sheen * 0.72));
  const bezelStopMid = theme.bezelBase;
  const bezelStopLo = adjustHex(theme.bezelBase, -Math.round(28 + sheen * 0.35));

  const bezelStrokeRef = useVars ? 'var(--bezel-color, url(#bezelMetallic))' : 'url(#bezelMetallic)';
  const accentColor = useVars ? 'var(--accent-color, ' + theme.accent + ')' : theme.accent;
  const glowColor = useVars ? 'var(--glow-color, ' + theme.glow + ')' : theme.glow;
  const innerFill = useVars ? 'var(--inner-fill, ' + theme.innerFill + ')' : theme.innerFill;

  const startDeg = cfg.sweepDeg === 360 ? 0 : cfg.sweepDeg === 270 ? -135 : -90;
  const endDeg = cfg.sweepDeg === 360 ? 359.5 : cfg.sweepDeg === 270 ? 135 : 90;

  // Outer silhouette path based on BezelShape
  let outerBodyMarkup = '';
  let innerChamberMarkup = '';
  const chamberFill = cfg.transparentInner ? 'transparent' : 'url(#dialChamber)';
  if (shape === 'rect-chamfer') {
    const cut = Math.round(outerR * 0.22);
    const innerCut = Math.max(12, Math.round(innerRimR * 0.18));
    outerBodyMarkup = polygonSvgElement(chamferPolygonPoints(cx, cy, outerR, cut), bezelStrokeRef, bezelStopHi, 1.5);
    innerChamberMarkup = polygonSvgElement(chamferPolygonPoints(cx, cy, innerRimR, innerCut), chamberFill, 'rgba(0,0,0,0.75)', 2);
  } else if (shape === 'octagonal') {
    const outerPts = chamferPolygonPoints(cx, cy, outerR, Math.round(outerR * 0.414));
    const innerPts = chamferPolygonPoints(cx, cy, innerRimR, Math.round(innerRimR * 0.414));
    outerBodyMarkup = polygonSvgElement(outerPts, bezelStrokeRef, bezelStopHi, 1.5);
    innerChamberMarkup = polygonSvgElement(innerPts, chamberFill, 'rgba(0,0,0,0.75)', 2);
  } else if (shape === 'rounded-hud') {
    const rx = Math.round(outerR * 0.24);
    const innerRx = Math.max(12, Math.round(innerRimR * 0.2));
    outerBodyMarkup = `<rect x="${cx - outerR}" y="${cy - outerR}" width="${outerR * 2}" height="${outerR * 2}" rx="${rx}" fill="${bezelStrokeRef}" stroke="${bezelStopHi}" stroke-width="1.5" />`;
    innerChamberMarkup = `<rect x="${cx - innerRimR}" y="${cy - innerRimR}" width="${innerRimR * 2}" height="${innerRimR * 2}" rx="${innerRx}" fill="${chamberFill}" stroke="rgba(0,0,0,0.75)" stroke-width="2" />`;
  } else {
    if (cfg.cornerNotches > 0) {
      const n = cfg.cornerNotches;
      const depth = clamp(cfg.notchDepth, 3, 20);
      const pts: string[] = [];
      const totalSteps = n * 4;
      for (let i = 0; i < totalSteps; i++) {
        const deg = (i / totalSteps) * 360;
        const inNotch = i % 4 === 1 || i % 4 === 2;
        const r = inNotch ? outerR - depth : outerR;
        const p = polar(cx, cy, r, deg);
        pts.push(`${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`);
      }
      outerBodyMarkup = `<path d="${pts.join(' ')} Z" fill="${bezelStrokeRef}" stroke="${bezelStopHi}" stroke-width="1.5" />`;
    } else {
      outerBodyMarkup = `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="${bezelStrokeRef}" stroke="${bezelStopHi}" stroke-width="1.5" />`;
    }
    innerChamberMarkup = `<circle cx="${cx}" cy="${cy}" r="${innerRimR}" fill="${chamberFill}" stroke="rgba(0,0,0,0.75)" stroke-width="2" />`;
  }

  // Chamfered inner rings
  const chamferCount = clamp(cfg.chamferRings, 0, 3);
  const chamferMarkup: string[] = [];
  for (let i = 0; i < chamferCount; i++) {
    const cr = innerRimR + ((bevelW - 6) * (i + 1)) / (chamferCount + 1);
    const stroke = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.55)';
    if (shape === 'rect-chamfer') {
      chamferMarkup.push(polygonSvgElement(chamferPolygonPoints(cx, cy, cr, Math.round(cr * 0.2)), 'none', stroke, 1.4));
    } else if (shape === 'octagonal') {
      chamferMarkup.push(polygonSvgElement(chamferPolygonPoints(cx, cy, cr, Math.round(cr * 0.414)), 'none', stroke, 1.4));
    } else if (shape === 'rounded-hud') {
      const crx = Math.round(cr * 0.22);
      chamferMarkup.push(`<rect x="${(cx - cr).toFixed(1)}" y="${(cy - cr).toFixed(1)}" width="${(cr * 2).toFixed(1)}" height="${(cr * 2).toFixed(1)}" rx="${crx}" fill="none" stroke="${stroke}" stroke-width="1.4" />`);
    } else {
      chamferMarkup.push(
        `<circle cx="${cx}" cy="${cy}" r="${cr.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="1.4" />`
      );
    }
  }

  // Precision radial ticks around sweep arc
  const ticks: string[] = [];
  const tickN = clamp(cfg.tickCount, 0, 100);
  const majorEvery = cfg.majorTickEvery || 10;
  if (tickN > 0) {
    const steps = cfg.sweepDeg === 360 ? tickN : Math.max(2, tickN);
    for (let i = 0; i <= (cfg.sweepDeg === 360 ? steps - 1 : steps); i++) {
      const t = i / steps;
      const deg = startDeg + t * (endDeg - startDeg);
      const isMajor = i % majorEvery === 0;
      const tickLen = isMajor ? 14 : 7;
      const p1 = polar(cx, cy, tickOuterR, deg);
      const p2 = polar(cx, cy, tickOuterR - tickLen, deg);
      ticks.push(
        `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${
          isMajor ? accentColor : theme.tickText
        }" stroke-opacity="${isMajor ? '0.95' : '0.45'}" stroke-width="${
          isMajor ? '2.2' : '1.1'
        }" stroke-linecap="round" />`
      );
      if (cfg.showScaleNumbers && isMajor && !(cfg.sweepDeg === 360 && i === steps)) {
        const labelVal = Math.round(t * 100);
        const lp = polar(cx, cy, tickOuterR - 25, deg);
        ticks.push(
          `<text x="${lp.x}" y="${lp.y}" fill="${theme.tickText}" font-size="11" font-family="JetBrains Mono, monospace" font-weight="600" text-anchor="middle" dominant-baseline="central">${labelVal}</text>`
        );
      }
    }
  }

  // Optional live value indicator arc
  let activeArcMarkup = '';
  if (opts?.valuePct !== undefined) {
    const pct = clamp(opts.valuePct, 0, 100) / 100;
    const activeEnd = startDeg + pct * (endDeg - startDeg);
    const arcR = tickOuterR + 3;
    const trackPath = describeArcPath(cx, cy, arcR, startDeg, endDeg);
    const fillPath = pct > 0.005 ? describeArcPath(cx, cy, arcR, startDeg, activeEnd) : '';
    activeArcMarkup = `
    <path d="${trackPath}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="5" stroke-linecap="round" />
    ${
      fillPath
        ? `<path d="${fillPath}" fill="none" stroke="${accentColor}" stroke-width="5" stroke-linecap="round" filter="url(#bezelGlow)" />`
        : ''
    }`;
  }

  // Accent rim ring
  const accentRingPath = describeArcPath(cx, cy, innerRimR + 2, startDeg, endDeg);

  // Corner mounting bolts if notched or >= 4
  const bolts: string[] = [];
  if (cfg.cornerNotches >= 4) {
    const boltR = outerR - bevelW * 0.42;
    for (let i = 0; i < 4; i++) {
      const p = polar(cx, cy, boltR, 45 + i * 90);
      bolts.push(
        `<g transform="translate(${p.x},${p.y})"><circle r="4.2" fill="#0B0E14" stroke="${bezelStopHi}" stroke-width="1" /><line x1="-2.2" y1="-2.2" x2="2.2" y2="2.2" stroke="${bezelStopHi}" stroke-width="1" /></g>`
      );
    }
  }

  const glassArcMarkup = cfg.showGlassReflection
    ? `<path d="M ${cx - innerRimR * 0.72} ${cy - innerRimR * 0.45} A ${innerRimR * 0.92} ${
        innerRimR * 0.92
      } 0 0 1 ${cx + innerRimR * 0.76} ${cy - innerRimR * 0.35} L ${cx + innerRimR * 0.48} ${
        cy - innerRimR * 0.05
      } A ${innerRimR * 0.7} ${innerRimR * 0.7} 0 0 0 ${cx - innerRimR * 0.56} ${
        cy - innerRimR * 0.12
      } Z" fill="url(#glassSheen)" />`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="500" height="500">
  <defs>
    <linearGradient id="bezelMetallic" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bezelStopHi}" />
      <stop offset="48%" stop-color="${bezelStopMid}" />
      <stop offset="100%" stop-color="${bezelStopLo}" />
    </linearGradient>
    <radialGradient id="dialChamber" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="${adjustHex(theme.innerFill, 14)}" />
      <stop offset="100%" stop-color="${innerFill}" />
    </radialGradient>
    <linearGradient id="glassSheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="${(0.18 * (sheen / 100)).toFixed(2)}" />
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />
    </linearGradient>
    <filter id="bezelGlow" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="${(2 + glowRatio * 7).toFixed(1)}" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  <g id="bezel-housing">
    ${outerBodyMarkup}
    ${chamferMarkup.join('\n    ')}
    ${innerChamberMarkup}
    <path d="${accentRingPath}" fill="none" stroke="${glowColor}" stroke-opacity="${(
    0.25 +
    glowRatio * 0.75
  ).toFixed(2)}" stroke-width="2.5" filter="url(#bezelGlow)" />
    ${bolts.join('\n    ')}
  </g>
  <g id="precision-ticks">
    ${ticks.join('\n    ')}
  </g>
  ${activeArcMarkup}
  ${glassArcMarkup}
</svg>`;
}

export function generateBezelSvgDataUri(
  cfg: VectorBezelConfig,
  opts?: { valuePct?: number }
): string {
  const svg = generateBezelSvg(cfg, opts);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function generateBezelHtmlCss(cfg: VectorBezelConfig): string {
  const theme = resolveThemeColors(cfg);
  const svg = generateBezelSvg(cfg, { valuePct: 68, useCssVariables: true });
  return `<!-- Themeable Telemetry Bezel (HTML + CSS Variables) -->
<div class="pf-bezel" data-state="${cfg.stateTheme}">
  ${svg}
  <div class="pf-readout">
    <span class="pf-value">68</span>
    <span class="pf-unit">°C</span>
  </div>
</div>

<style>
.pf-bezel {
  --bezel-color: ${theme.bezelBase};
  --accent-color: ${theme.accent};
  --glow-color: ${theme.glow};
  --inner-fill: ${theme.innerFill};
  --ring-width: ${cfg.bevelThickness}px;
  --glow-intensity: ${(cfg.glowIntensity / 100).toFixed(2)};
  position: relative;
  width: 320px;
  height: 320px;
  display: grid;
  place-items: center;
  filter: drop-shadow(0 0 calc(16px * var(--glow-intensity)) var(--glow-color));
  transition: filter 0.25s ease, transform 0.25s ease;
}

.pf-bezel[data-state="light"] {
  --bezel-color: #cbd5e1;
  --inner-fill: #f8fafc;
}

.pf-bezel[data-state="warning"] {
  --accent-color: #f59e0b;
  --glow-color: #f59e0b;
}

.pf-bezel[data-state="critical"] {
  --accent-color: #ff2d55;
  --glow-color: #ff2d55;
  --glow-intensity: 1;
}

.pf-bezel svg {
  width: 100%;
  height: 100%;
}

.pf-readout {
  position: absolute;
  text-align: center;
  font-family: "Chakra Petch", monospace;
  color: #f8fafc;
}

.pf-bezel[data-state="light"] .pf-readout {
  color: #0f172a;
}

.pf-value {
  font-size: 3rem;
  font-weight: 700;
}

.pf-unit {
  font-size: 1rem;
  opacity: 0.72;
  margin-left: 2px;
}
</style>`;
}

export function generateBezelReactTsx(cfg: VectorBezelConfig): string {
  const theme = resolveThemeColors(cfg);
  const svg = generateBezelSvg(cfg, { valuePct: 68, useCssVariables: true });
  return `import React from 'react';

interface TelemetryBezelProps {
  value: number;
  unit?: string;
  state?: 'dark' | 'light' | 'warning' | 'critical';
}

export const TelemetryBezel: React.FC<TelemetryBezelProps> = ({
  value,
  unit = '°C',
  state = '${cfg.stateTheme}',
}) => {
  const accent =
    state === 'critical' ? '#FF2D55' : state === 'warning' ? '#F59E0B' : '${theme.accent}';

  return (
    <div
      style={
        {
          '--bezel-color': state === 'light' ? '#CBD5E1' : '${theme.bezelBase}',
          '--accent-color': accent,
          '--glow-color': accent,
          '--inner-fill': state === 'light' ? '#F8FAFC' : '${theme.innerFill}',
          '--ring-width': '${cfg.bevelThickness}px',
          '--glow-intensity': ${(cfg.glowIntensity / 100).toFixed(2)},
        } as React.CSSProperties
      }
      className="relative w-72 h-72 grid place-items-center"
    >
      <div
        className="w-full h-full"
        dangerouslySetInnerHTML={{ __html: \`${svg.replace(/`/g, '\\`')}\` }}
      />
      <div className="absolute text-center font-mono">
        <span className="text-4xl font-bold">{value}</span>
        <span className="text-sm opacity-70 ml-1">{unit}</span>
      </div>
    </div>
  );
};`;
}

export function generateBezelVueSfc(cfg: VectorBezelConfig): string {
  const theme = resolveThemeColors(cfg);
  const svg = generateBezelSvg(cfg, { valuePct: 68, useCssVariables: true });
  return `<template>
  <div class="pf-bezel" :data-state="state" :style="cssVars">
    ${svg}
    <div class="pf-readout">
      <span class="pf-value">{{ value }}</span>
      <span class="pf-unit">{{ unit }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    value: number;
    unit?: string;
    state?: 'dark' | 'light' | 'warning' | 'critical';
  }>(),
  { unit: '°C', state: '${cfg.stateTheme}' }
);

const cssVars = computed(() => ({
  '--bezel-color': props.state === 'light' ? '#CBD5E1' : '${theme.bezelBase}',
  '--accent-color':
    props.state === 'critical' ? '#FF2D55' : props.state === 'warning' ? '#F59E0B' : '${theme.accent}',
  '--glow-color':
    props.state === 'critical' ? '#FF2D55' : props.state === 'warning' ? '#F59E0B' : '${theme.glow}',
  '--ring-width': '${cfg.bevelThickness}px',
  '--glow-intensity': '${(cfg.glowIntensity / 100).toFixed(2)}',
}));
</script>`;
}

/** Basic 2D ASCII DXF generator for Figma / Illustrator / Inkscape / 2D CAD vector import */
export function generateBezelDxf(cfg: VectorBezelConfig): string {
  const cx = 250;
  const cy = 250;
  const outerR = clamp(cfg.outerRadius, 150, 232);
  const bevelW = clamp(cfg.bevelThickness, 10, 54);
  const innerRimR = outerR - bevelW;
  const tickOuterR = innerRimR - 8;
  const startDeg = cfg.sweepDeg === 360 ? 0 : cfg.sweepDeg === 270 ? -135 : -90;
  const endDeg = cfg.sweepDeg === 360 ? 360 : cfg.sweepDeg === 270 ? 135 : 90;

  const entities: string[] = [];
  const pushCircle = (layer: string, x: number, y: number, r: number) => {
    entities.push(
      `  0\nCIRCLE\n  8\n${layer}\n 10\n${x.toFixed(3)}\n 20\n${(500 - y).toFixed(3)}\n 30\n0.0\n 40\n${r.toFixed(3)}`
    );
  };
  const pushLine = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    entities.push(
      `  0\nLINE\n  8\n${layer}\n 10\n${x1.toFixed(3)}\n 20\n${(500 - y1).toFixed(3)}\n 30\n0.0\n 11\n${x2.toFixed(3)}\n 21\n${(500 - y2).toFixed(3)}\n 31\n0.0`
    );
  };

  const pushPoly = (layer: string, pts: Array<{ x: number; y: number }>) => {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      pushLine(layer, a.x, a.y, b.x, b.y);
    }
  };

  // Outer silhouette
  const shape: BezelShape = cfg.bezelShape ?? 'circular';
  if (shape === 'rect-chamfer') {
    pushPoly('BEZEL_OUTER', chamferPolygonPoints(cx, cy, outerR, Math.round(outerR * 0.22)));
    pushPoly('BEZEL_INNER', chamferPolygonPoints(cx, cy, innerRimR, Math.max(12, Math.round(innerRimR * 0.18))));
  } else if (shape === 'octagonal') {
    pushPoly('BEZEL_OUTER', chamferPolygonPoints(cx, cy, outerR, Math.round(outerR * 0.414)));
    pushPoly('BEZEL_INNER', chamferPolygonPoints(cx, cy, innerRimR, Math.round(innerRimR * 0.414)));
  } else if (shape === 'rounded-hud') {
    pushPoly('BEZEL_OUTER', chamferPolygonPoints(cx, cy, outerR, Math.round(outerR * 0.14)));
    pushPoly('BEZEL_INNER', chamferPolygonPoints(cx, cy, innerRimR, Math.round(innerRimR * 0.12)));
  } else {
    if (cfg.cornerNotches > 0) {
      const n = cfg.cornerNotches;
      const depth = clamp(cfg.notchDepth, 3, 20);
      const totalSteps = n * 4;
      for (let i = 0; i < totalSteps; i++) {
        const d1 = (i / totalSteps) * 360;
        const d2 = (((i + 1) % totalSteps) / totalSteps) * 360;
        const r1 = i % 4 === 1 || i % 4 === 2 ? outerR - depth : outerR;
        const r2 = (i + 1) % 4 === 1 || (i + 1) % 4 === 2 ? outerR - depth : outerR;
        const p1 = polar(cx, cy, r1, d1);
        const p2 = polar(cx, cy, r2, d2);
        pushLine('BEZEL_OUTER', p1.x, p1.y, p2.x, p2.y);
      }
    } else {
      pushCircle('BEZEL_OUTER', cx, cy, outerR);
    }
    pushCircle('BEZEL_INNER', cx, cy, innerRimR);
  }

  const chamfers = clamp(cfg.chamferRings, 0, 3);
  for (let i = 0; i < chamfers; i++) {
    const cr = innerRimR + ((bevelW - 6) * (i + 1)) / (chamfers + 1);
    pushCircle('CHAMFER_RINGS', cx, cy, cr);
  }

  const tickN = clamp(cfg.tickCount, 0, 100);
  if (tickN > 0) {
    const steps = cfg.sweepDeg === 360 ? tickN : Math.max(2, tickN);
    for (let i = 0; i <= (cfg.sweepDeg === 360 ? steps - 1 : steps); i++) {
      const t = i / steps;
      const deg = startDeg + t * (endDeg - startDeg);
      const isMajor = i % (cfg.majorTickEvery || 10) === 0;
      const tickLen = isMajor ? 14 : 7;
      const p1 = polar(cx, cy, tickOuterR, deg);
      const p2 = polar(cx, cy, tickOuterR - tickLen, deg);
      pushLine(isMajor ? 'TICKS_MAJOR' : 'TICKS_MINOR', p1.x, p1.y, p2.x, p2.y);
    }
  }

  return `  0\nSECTION\n  2\nHEADER\n  9\n$INSUNITS\n 70\n4\n  0\nENDSEC\n  0\nSECTION\n  2\nENTITIES\n${entities.join(
    '\n'
  )}\n  0\nENDSEC\n  0\nEOF\n`;
}

/** Standalone zero-dependency Python 3 script that generates SVG & DXF bezel files */
export function generateBezelPythonScript(cfg: VectorBezelConfig): string {
  const theme = resolveThemeColors(cfg);
  return `#!/usr/bin/env python3
"""Parametric SVG + DXF Telemetry Bezel Generator (no external packages required)."""
import math

CX, CY = 250.0, 250.0
OUTER_R = ${cfg.outerRadius}
BEVEL_THICKNESS = ${cfg.bevelThickness}
INNER_R = OUTER_R - BEVEL_THICKNESS
SWEEP_DEG = ${cfg.sweepDeg}
TICK_COUNT = ${cfg.tickCount}
MAJOR_EVERY = ${cfg.majorTickEvery}
CHAMFER_RINGS = ${cfg.chamferRings}
CORNER_NOTCHES = ${cfg.cornerNotches}
NOTCH_DEPTH = ${cfg.notchDepth}
BEZEL_COLOR = "${theme.bezelBase}"
ACCENT_COLOR = "${theme.accent}"
INNER_FILL = "${theme.innerFill}"


def polar(r: float, deg_from_top: float):
    rad = math.radians(deg_from_top - 90.0)
    return round(CX + r * math.cos(rad), 2), round(CY + r * math.sin(rad), 2)


def export_svg(filename: str = "telemetry_bezel.svg"):
    start_deg = 0 if SWEEP_DEG == 360 else (-135 if SWEEP_DEG == 270 else -90)
    end_deg = 360 if SWEEP_DEG == 360 else (135 if SWEEP_DEG == 270 else 90)
    lines = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="500" height="500">',
        f'  <circle cx="{CX}" cy="{CY}" r="{OUTER_R}" fill="{BEZEL_COLOR}" />',
        f'  <circle cx="{CX}" cy="{CY}" r="{INNER_R}" fill="{INNER_FILL}" />',
    ]
    for i in range(CHAMFER_RINGS):
        cr = round(INNER_R + ((BEVEL_THICKNESS - 6) * (i + 1)) / (CHAMFER_RINGS + 1), 2)
        lines.append(f'  <circle cx="{CX}" cy="{CY}" r="{cr}" fill="none" stroke="#ffffff33" stroke-width="1.4" />')

    tick_outer = INNER_R - 8
    limit = TICK_COUNT if SWEEP_DEG == 360 else TICK_COUNT + 1
    for i in range(limit):
        t = i / max(1, TICK_COUNT)
        deg = start_deg + t * (end_deg - start_deg)
        is_major = (i % MAJOR_EVERY == 0)
        x1, y1 = polar(tick_outer, deg)
        x2, y2 = polar(tick_outer - (14 if is_major else 7), deg)
        col = ACCENT_COLOR if is_major else "#94a3b8"
        lines.append(f'  <line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="{2 if is_major else 1}" />')

    lines.append("</svg>")
    with open(filename, "w", encoding="utf-8") as f:
        f.write("\\n".join(lines))
    print(f"Wrote {filename}")


def export_dxf(filename: str = "telemetry_bezel.dxf"):
    start_deg = 0 if SWEEP_DEG == 360 else (-135 if SWEEP_DEG == 270 else -90)
    end_deg = 360 if SWEEP_DEG == 360 else (135 if SWEEP_DEG == 270 else 90)
    ents = [
        f"  0\\nCIRCLE\\n  8\\nBEZEL_OUTER\\n 10\\n{CX}\\n 20\\n{CY}\\n 30\\n0.0\\n 40\\n{OUTER_R}",
        f"  0\\nCIRCLE\\n  8\\nBEZEL_INNER\\n 10\\n{CX}\\n 20\\n{CY}\\n 30\\n0.0\\n 40\\n{INNER_R}",
    ]
    tick_outer = INNER_R - 8
    limit = TICK_COUNT if SWEEP_DEG == 360 else TICK_COUNT + 1
    for i in range(limit):
        t = i / max(1, TICK_COUNT)
        deg = start_deg + t * (end_deg - start_deg)
        is_major = (i % MAJOR_EVERY == 0)
        x1, y1 = polar(tick_outer, deg)
        x2, y2 = polar(tick_outer - (14 if is_major else 7), deg)
        ents.append(
            f"  0\\nLINE\\n  8\\nTICKS\\n 10\\n{x1}\\n 20\\n{500 - y1}\\n 30\\n0.0\\n 11\\n{x2}\\n 21\\n{500 - y2}\\n 31\\n0.0"
        )
    dxf = "  0\\nSECTION\\n  2\\nENTITIES\\n" + "\\n".join(ents) + "\\n  0\\nENDSEC\\n  0\\nEOF\\n"
    with open(filename, "w", encoding="utf-8") as f:
        f.write(dxf)
    print(f"Wrote {filename}")


if __name__ == "__main__":
    export_svg()
    export_dxf()
`;
}

export function build101StatePackFromBezel(cfg: VectorBezelConfig): CustomGaugePack {
  const frames: string[] = [];
  for (let i = 0; i <= 100; i++) {
    frames.push(generateBezelSvgDataUri(cfg, { valuePct: i }));
  }
  return {
    id: `vector-bezel-${Date.now().toString(36)}`,
    name: `${cfg.name} (101 States)`,
    description: `Parametric SVG bezel (${cfg.sweepDeg}° arc, ${cfg.tickCount} ticks, ${cfg.cornerNotches} notches)`,
    category: 'Analog & Needle',
    frameCount: 101,
    frames,
    sourceType: 'matrix',
    createdAt: Date.now(),
  };
}
