import {
  CustomGaugePack,
  GaugeMatrixConfig,
  MatrixClusterMode,
  MatrixGeometry,
  MatrixIndicator,
  MatrixScale,
  MatrixTheme,
} from '../types/panel';

export const MATRIX_GEOMETRIES: Array<{ id: MatrixGeometry; label: string; short: string }> = [
  { id: 'full-circle', label: 'Full Circle (360°)', short: '360° Ring' },
  { id: 'arc-270', label: 'Open Arc (270°)', short: '270° Arc' },
  { id: 'semi-180', label: 'Semi-Circle (180°)', short: '180° Semi' },
  { id: 'hbar', label: 'Horizontal Bar', short: 'H-Bar' },
  { id: 'vpill', label: 'Vertical Pill', short: 'V-Pill' },
];

export const MATRIX_INDICATORS: Array<{ id: MatrixIndicator; label: string; short: string }> = [
  { id: 'solid', label: 'Solid Fill', short: 'Solid' },
  { id: 'gradient', label: 'Continuous Gradient', short: 'Gradient' },
  { id: 'needle', label: 'Tapered Needle', short: 'Needle' },
  { id: 'dot', label: 'Floating Dot Marker', short: 'Dot Pin' },
  { id: 'segmented', label: 'Segmented Blocks', short: 'Segmented' },
];

export const MATRIX_SCALES: Array<{ id: MatrixScale; label: string }> = [
  { id: 'minimal', label: 'Clean Minimal' },
  { id: 'graduated', label: 'Graduated (0–100)' },
];

export const MATRIX_THEMES: Array<{ id: MatrixTheme; label: string }> = [
  { id: 'dark', label: 'Dark Mode' },
  { id: 'light', label: 'Light Mode' },
];

export const MATRIX_CLUSTER_MODES: Array<{ id: MatrixClusterMode; label: string }> = [
  { id: 'traffic-light', label: 'Traffic-Light (0–60 / 61–85 / 86–100)' },
  { id: 'eco', label: 'Eco / Normal Emerald' },
  { id: 'sport', label: 'Sport Crimson Cluster' },
  { id: 'hud-cyan', label: 'Telemetry Cyan HUD' },
];

export interface MatrixVariationEntry {
  index: number;
  code: string;
  name: string;
  config: GaugeMatrixConfig;
}

export const ALL_100_MATRIX_CONFIGS: MatrixVariationEntry[] = (() => {
  const list: MatrixVariationEntry[] = [];
  let idx = 1;
  for (const geom of MATRIX_GEOMETRIES) {
    for (const ind of MATRIX_INDICATORS) {
      for (const scale of MATRIX_SCALES) {
        for (const theme of MATRIX_THEMES) {
          const code = `V${String(idx).padStart(3, '0')}`;
          list.push({
            index: idx,
            code,
            name: `${geom.short} · ${ind.short} · ${scale.id === 'graduated' ? 'Ticks' : 'Minimal'} · ${theme.id === 'dark' ? 'Dark' : 'Light'}`,
            config: {
              geometry: geom.id,
              indicator: ind.id,
              scale: scale.id,
              theme: theme.id,
              clusterMode: 'traffic-light',
              segmentCount: 20,
              skeuomorphicBezel: false,
              targetMarkerPct: null,
              backgroundMode: 'transparent',
            },
          });
          idx += 1;
        }
      }
    }
  }
  return list;
})();

function polar(cx: number, cy: number, deg: number, radius: number) {
  const rad = (deg * Math.PI) / 180;
  return {
    x: +(cx + radius * Math.cos(rad)).toFixed(2),
    y: +(cy + radius * Math.sin(rad)).toFixed(2),
  };
}

function getZoneColor(pct: number, mode: MatrixClusterMode, theme: MatrixTheme): string {
  const val = pct * 100;
  if (mode === 'traffic-light') {
    if (val >= 86) return theme === 'light' ? '#DC2626' : '#EF4444';
    if (val >= 61) return theme === 'light' ? '#D97706' : '#F59E0B';
    return theme === 'light' ? '#059669' : '#10B981';
  }
  if (mode === 'eco') {
    if (val >= 86) return '#F59E0B';
    return theme === 'light' ? '#0D9488' : '#14B8A6';
  }
  if (mode === 'sport') {
    if (val >= 86) return '#FF2D55';
    if (val >= 61) return '#F97316';
    return '#EF4444';
  }
  // hud-cyan
  if (val >= 86) return '#EF4444';
  if (val >= 61) return '#F59E0B';
  return theme === 'light' ? '#0284C7' : '#06B6D4';
}

function getZoneStops(mode: MatrixClusterMode): [string, string, string] {
  if (mode === 'eco') return ['#10B981', '#14B8A6', '#F59E0B'];
  if (mode === 'sport') return ['#F97316', '#EF4444', '#FF2D55'];
  if (mode === 'hud-cyan') return ['#06B6D4', '#38BDF8', '#EF4444'];
  return ['#10B981', '#F59E0B', '#EF4444'];
}

export function renderMatrixGaugeSvg(config: GaugeMatrixConfig, value0to100: number): string {
  const clamped = Math.max(0, Math.min(100, value0to100));
  const pct = clamped / 100;
  const isDark = config.theme === 'dark';
  const mode = config.clusterMode ?? 'traffic-light';
  const activeColor = getZoneColor(pct, mode, config.theme);
  const [c0, c1, c2] = getZoneStops(mode);

  const bgPlate = isDark ? '#0B0F17' : '#F8FAFC';
  const plateStroke = isDark ? '#1E293B' : '#CBD5E1';
  const trackColor = isDark ? '#1E293B' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#475569';
  const textColor = isDark ? '#F1F5F9' : '#0F172A';
  const subTextColor = isDark ? '#64748B' : '#64748B';
  const segCount = config.segmentCount ?? 20;
  const hasTarget =
    typeof config.targetMarkerPct === 'number' &&
    config.targetMarkerPct >= 0 &&
    config.targetMarkerPct <= 100;

  // LINEAR HORIZONTAL BAR (240 x 80)
  if (config.geometry === 'hbar') {
    const x0 = 18;
    const w = 204;
    const barY = config.scale === 'graduated' ? 20 : 28;
    const barH = 24;
    const fillW = +(pct * w).toFixed(2);
    let body = config.backgroundMode === 'opaque' ? `<rect x="0" y="0" width="240" height="80" fill="${bgPlate}"/>` : '';

    if (config.backgroundMode !== 'transparent' && config.skeuomorphicBezel) {
      body += `<rect x="4" y="6" width="232" height="68" rx="10" fill="${bgPlate}" stroke="${plateStroke}" stroke-width="2"/>`;
    } else if (config.backgroundMode === 'style' && !isDark) {
      body += `<rect x="4" y="6" width="232" height="68" rx="10" fill="${bgPlate}" stroke="${plateStroke}" stroke-width="1"/>`;
    }

    body += `<defs><linearGradient id="mgrad-h" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="${c0}"/><stop offset="62%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>`;

    if (config.indicator === 'segmented') {
      const blocks = segCount === 100 ? 25 : segCount;
      const gap = 2.5;
      const bw = (w - gap * (blocks - 1)) / blocks;
      const activeBlocks = Math.round(pct * blocks);
      for (let i = 0; i < blocks; i++) {
        const bx = +(x0 + i * (bw + gap)).toFixed(2);
        const blockPct = (i + 1) / blocks;
        const bCol = getZoneColor(blockPct, mode, config.theme);
        const on = i < activeBlocks || (clamped > 0 && i === 0);
        body += `<rect x="${bx}" y="${barY}" width="${bw.toFixed(2)}" height="${barH}" rx="2" fill="${on ? bCol : trackColor}" fill-opacity="${on ? '0.95' : '0.55'}"/>`;
      }
    } else {
      body += `<rect x="${x0}" y="${barY}" width="${w}" height="${barH}" rx="12" fill="${trackColor}"/>`;
      if (config.indicator === 'solid' || config.indicator === 'gradient') {
        if (fillW > 0.5) {
          body += `<rect x="${x0}" y="${barY}" width="${fillW}" height="${barH}" rx="12" fill="${config.indicator === 'gradient' ? 'url(#mgrad-h)' : activeColor}"/>`;
        }
      } else if (config.indicator === 'dot') {
        const dx = +(x0 + pct * w).toFixed(2);
        body += `<circle cx="${dx}" cy="${barY + barH / 2}" r="9" fill="${activeColor}" stroke="${isDark ? '#FFFFFF' : '#0F172A'}" stroke-width="2.5"/>`;
      } else if (config.indicator === 'needle') {
        const nx = +(x0 + pct * w).toFixed(2);
        body += `<rect x="${x0}" y="${barY}" width="${fillW}" height="${barH}" rx="12" fill="${activeColor}" fill-opacity="0.22"/>`;
        body += `<polygon points="${nx},${barY + 2} ${nx - 5},${barY - 7} ${nx + 5},${barY - 7}" fill="${activeColor}"/>`;
        body += `<line x1="${nx}" y1="${barY}" x2="${nx}" y2="${barY + barH + 4}" stroke="${textColor}" stroke-width="2.5" stroke-linecap="round"/>`;
      }
    }

    if (hasTarget) {
      const tx = +(x0 + (config.targetMarkerPct! / 100) * w).toFixed(2);
      body += `<line x1="${tx}" y1="${barY - 4}" x2="${tx}" y2="${barY + barH + 4}" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="2 2"/>`;
      body += `<circle cx="${tx}" cy="${barY - 5}" r="3" fill="#F59E0B"/>`;
    }

    if (config.scale === 'graduated') {
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const sx = +(x0 + (i / steps) * w).toFixed(1);
        const major = i % 5 === 0;
        body += `<line x1="${sx}" y1="${barY + barH + 4}" x2="${sx}" y2="${barY + barH + (major ? 12 : 8)}" stroke="${tickColor}" stroke-width="${major ? '1.6' : '1'}"/>`;
      }
      body += `<text x="${x0}" y="${barY + barH + 24}" fill="${subTextColor}" font-family="monospace" font-size="10" text-anchor="start">0</text>`;
      body += `<text x="${x0 + w / 2}" y="${barY + barH + 24}" fill="${subTextColor}" font-family="monospace" font-size="10" text-anchor="middle">50</text>`;
      body += `<text x="${x0 + w}" y="${barY + barH + 24}" fill="${subTextColor}" font-family="monospace" font-size="10" text-anchor="end">100</text>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 80">${body}</svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  // LINEAR VERTICAL PILL (100 x 200)
  if (config.geometry === 'vpill') {
    const px = config.scale === 'graduated' ? 28 : 38;
    const pw = 24;
    const py = 18;
    const ph = 164;
    const fillH = +(pct * ph).toFixed(2);
    const fillY = +(py + ph - fillH).toFixed(2);
    let body = config.backgroundMode === 'opaque' ? `<rect x="0" y="0" width="100" height="200" fill="${bgPlate}"/>` : '';

    if (config.backgroundMode !== 'transparent' && config.skeuomorphicBezel) {
      body += `<rect x="8" y="6" width="84" height="188" rx="12" fill="${bgPlate}" stroke="${plateStroke}" stroke-width="${config.skeuomorphicBezel ? 2 : 1}"/>`;
    } else if (config.backgroundMode === 'style' && !isDark) {
      body += `<rect x="8" y="6" width="84" height="188" rx="12" fill="${bgPlate}" stroke="${plateStroke}" stroke-width="1"/>`;
    }

    body += `<defs><linearGradient id="mgrad-v" x1="0%" y1="100%" x2="0%" y2="0%"><stop offset="0%" stop-color="${c0}"/><stop offset="62%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>`;

    if (config.indicator === 'segmented') {
      const blocks = segCount === 100 ? 25 : segCount;
      const gap = 2.5;
      const bh = (ph - gap * (blocks - 1)) / blocks;
      const activeBlocks = Math.round(pct * blocks);
      for (let i = 0; i < blocks; i++) {
        const by = +(py + ph - (i + 1) * bh - i * gap).toFixed(2);
        const bCol = getZoneColor((i + 1) / blocks, mode, config.theme);
        const on = i < activeBlocks || (clamped > 0 && i === 0);
        body += `<rect x="${px}" y="${by}" width="${pw}" height="${bh.toFixed(2)}" rx="2" fill="${on ? bCol : trackColor}" fill-opacity="${on ? '0.95' : '0.55'}"/>`;
      }
    } else {
      body += `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="12" fill="${trackColor}"/>`;
      if (config.indicator === 'solid' || config.indicator === 'gradient') {
        if (fillH > 0.5) {
          body += `<rect x="${px}" y="${fillY}" width="${pw}" height="${fillH}" rx="12" fill="${config.indicator === 'gradient' ? 'url(#mgrad-v)' : activeColor}"/>`;
        }
      } else if (config.indicator === 'dot') {
        const dy = +(py + ph - pct * ph).toFixed(2);
        body += `<circle cx="${px + pw / 2}" cy="${dy}" r="9" fill="${activeColor}" stroke="${isDark ? '#FFFFFF' : '#0F172A'}" stroke-width="2.5"/>`;
      } else if (config.indicator === 'needle') {
        const ny = +(py + ph - pct * ph).toFixed(2);
        body += `<rect x="${px}" y="${fillY}" width="${pw}" height="${fillH}" rx="12" fill="${activeColor}" fill-opacity="0.22"/>`;
        body += `<polygon points="${px + pw + 2},${ny} ${px + pw + 11},${ny - 5} ${px + pw + 11},${ny + 5}" fill="${activeColor}"/>`;
        body += `<line x1="${px - 3}" y1="${ny}" x2="${px + pw + 3}" y2="${ny}" stroke="${textColor}" stroke-width="2.5" stroke-linecap="round"/>`;
      }
    }

    if (hasTarget) {
      const ty = +(py + ph - (config.targetMarkerPct! / 100) * ph).toFixed(2);
      body += `<line x1="${px - 4}" y1="${ty}" x2="${px + pw + 4}" y2="${ty}" stroke="#F59E0B" stroke-width="2"/>`;
    }

    if (config.scale === 'graduated') {
      for (let i = 0; i <= 10; i++) {
        const sy = +(py + ph - (i / 10) * ph).toFixed(1);
        const major = i % 5 === 0;
        body += `<line x1="${px + pw + 5}" y1="${sy}" x2="${px + pw + (major ? 14 : 10)}" y2="${sy}" stroke="${tickColor}" stroke-width="${major ? '1.6' : '1'}"/>`;
      }
      body += `<text x="${px + pw + 17}" y="${py + 4}" fill="${subTextColor}" font-family="monospace" font-size="9">100</text>`;
      body += `<text x="${px + pw + 17}" y="${py + ph / 2 + 3}" fill="${subTextColor}" font-family="monospace" font-size="9">50</text>`;
      body += `<text x="${px + pw + 17}" y="${py + ph + 3}" fill="${subTextColor}" font-family="monospace" font-size="9">0</text>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 200">${body}</svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  // RADIAL GEOMETRIES (Full Circle 360°, Open Arc 270°, Semi-Circle 180°)
  const isSemi = config.geometry === 'semi-180';
  const cx = 100;
  const cy = isSemi ? 128 : 100;
  const viewBox = isSemi ? '0 0 200 155' : '0 0 200 200';
  const r = 78;
  const startDeg =
    config.geometry === 'full-circle' ? -90 : config.geometry === 'arc-270' ? 135 : 180;
  const sweepDeg =
    config.geometry === 'full-circle' ? 359.6 : config.geometry === 'arc-270' ? 270 : 180;

  let body = `<defs><linearGradient id="mgrad-r" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stop-color="${c0}"/><stop offset="60%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>`;
  if (config.backgroundMode === 'opaque') {
    body += `<rect x="0" y="0" width="200" height="${isSemi ? 155 : 200}" fill="${bgPlate}"/>`;
  }

  // Optional skeuomorphic bezel or light mode plate
  if (config.backgroundMode !== 'transparent' && config.skeuomorphicBezel) {
    if (isSemi) {
      const bStart = polar(cx, cy, 180, 92);
      const bEnd = polar(cx, cy, 360, 92);
      body += `<path d="M ${bStart.x} ${bStart.y} A 92 92 0 0 1 ${bEnd.x} ${bEnd.y} Z" fill="${bgPlate}" stroke="${plateStroke}" stroke-width="5"/>`;
    } else {
      body += `<circle cx="100" cy="100" r="93" fill="${bgPlate}" stroke="${isDark ? '#475569' : '#94A3B8'}" stroke-width="5"/>`;
      body += `<circle cx="100" cy="100" r="88" fill="none" stroke="${plateStroke}" stroke-width="1.5"/>`;
    }
  } else if (config.backgroundMode === 'style' && !isDark) {
    if (isSemi) {
      const bStart = polar(cx, cy, 180, 92);
      const bEnd = polar(cx, cy, 360, 92);
      body += `<path d="M ${bStart.x} ${bStart.y} A 92 92 0 0 1 ${bEnd.x} ${bEnd.y} Z" fill="${bgPlate}" stroke="${plateStroke}" stroke-width="1"/>`;
    } else {
      body += `<circle cx="100" cy="100" r="92" fill="${bgPlate}" stroke="${plateStroke}" stroke-width="1"/>`;
    }
  }

  // Track + Active Indicator
  const pStart = polar(cx, cy, startDeg, r);
  const pEnd = polar(cx, cy, startDeg + sweepDeg, r);
  const trackLarge = sweepDeg > 180 ? 1 : 0;
  const activeDeg = startDeg + pct * sweepDeg;
  const pActive = polar(cx, cy, activeDeg, r);
  const activeLarge = pct * sweepDeg > 180 ? 1 : 0;

  if (config.indicator === 'segmented') {
    const blocks = segCount;
    const lenInner = blocks >= 100 ? 73 : 69;
    const lenOuter = 85;
    const strokeW = blocks >= 100 ? 1.5 : blocks === 20 ? 5 : 9;
    const activeCount = Math.round(pct * blocks);
    for (let i = 0; i < blocks; i++) {
      const deg = startDeg + (i / (blocks - (config.geometry === 'full-circle' ? 0 : 1))) * sweepDeg;
      const p1 = polar(cx, cy, deg, lenInner);
      const p2 = polar(cx, cy, deg, lenOuter);
      const segCol = getZoneColor((i + 1) / blocks, mode, config.theme);
      const on = i < activeCount || (clamped > 0 && i === 0);
      body += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${on ? segCol : trackColor}" stroke-opacity="${on ? '0.96' : '0.6'}" stroke-width="${strokeW}" stroke-linecap="round"/>`;
    }
  } else {
    body += `<path d="M ${pStart.x} ${pStart.y} A ${r} ${r} 0 ${trackLarge} 1 ${pEnd.x} ${pEnd.y}" fill="none" stroke="${trackColor}" stroke-width="11" stroke-linecap="round"/>`;

    if (config.indicator === 'solid' || config.indicator === 'gradient') {
      if (pct > 0.004) {
        body += `<path d="M ${pStart.x} ${pStart.y} A ${r} ${r} 0 ${activeLarge} 1 ${pActive.x} ${pActive.y}" fill="none" stroke="${config.indicator === 'gradient' ? 'url(#mgrad-r)' : activeColor}" stroke-width="11" stroke-linecap="round"/>`;
      }
    } else if (config.indicator === 'dot') {
      body += `<circle cx="${pActive.x}" cy="${pActive.y}" r="8" fill="${activeColor}" stroke="${isDark ? '#FFFFFF' : '#0F172A'}" stroke-width="2.5"/>`;
    } else if (config.indicator === 'needle') {
      if (pct > 0.004) {
        body += `<path d="M ${pStart.x} ${pStart.y} A ${r} ${r} 0 ${activeLarge} 1 ${pActive.x} ${pActive.y}" fill="none" stroke="${activeColor}" stroke-opacity="0.28" stroke-width="11" stroke-linecap="round"/>`;
      }
      const tip = polar(cx, cy, activeDeg, 70);
      const tail = polar(cx, cy, activeDeg + 180, 14);
      const leftB = polar(cx, cy, activeDeg - 90, 3.8);
      const rightB = polar(cx, cy, activeDeg + 90, 3.8);
      body += `<polygon points="${tip.x},${tip.y} ${leftB.x},${leftB.y} ${tail.x},${tail.y} ${rightB.x},${rightB.y}" fill="${activeColor}"/>`;
      body += `<circle cx="${cx}" cy="${cy}" r="8" fill="${isDark ? '#1E293B' : '#FFFFFF'}" stroke="${activeColor}" stroke-width="2.5"/>`;
    }
  }

  // Target Marker Pin
  if (hasTarget) {
    const tDeg = startDeg + (config.targetMarkerPct! / 100) * sweepDeg;
    const tInner = polar(cx, cy, tDeg, r - 9);
    const tOuter = polar(cx, cy, tDeg, r + 9);
    const tPin = polar(cx, cy, tDeg, r + 12);
    body += `<line x1="${tInner.x}" y1="${tInner.y}" x2="${tOuter.x}" y2="${tOuter.y}" stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round"/>`;
    body += `<circle cx="${tPin.x}" cy="${tPin.y}" r="3.2" fill="#F59E0B"/>`;
  }

  // Graduated Ticks & 0-50-100 Labels
  if (config.scale === 'graduated') {
    const count = 20;
    for (let i = 0; i <= count; i++) {
      if (config.geometry === 'full-circle' && i === count) continue;
      const deg = startDeg + (i / count) * sweepDeg;
      const major = i % 5 === 0;
      const inner = polar(cx, cy, deg, major ? 58 : 63);
      const outer = polar(cx, cy, deg, 67);
      body += `<line x1="${inner.x}" y1="${inner.y}" x2="${outer.x}" y2="${outer.y}" stroke="${tickColor}" stroke-opacity="${major ? '0.85' : '0.4'}" stroke-width="${major ? '1.8' : '1'}"/>`;
    }

    const labelStops =
      config.geometry === 'full-circle'
        ? [
            { val: '0', deg: startDeg },
            { val: '25', deg: startDeg + 90 },
            { val: '50', deg: startDeg + 180 },
            { val: '75', deg: startDeg + 270 },
          ]
        : [
            { val: '0', deg: startDeg },
            { val: '50', deg: startDeg + sweepDeg * 0.5 },
            { val: '100', deg: startDeg + sweepDeg },
          ];

    for (const lbl of labelStops) {
      const lp = polar(cx, cy, lbl.deg, 49);
      body += `<text x="${lp.x}" y="${lp.y + 3}" fill="${subTextColor}" font-family="monospace" font-size="9.5" font-weight="600" text-anchor="middle">${lbl.val}</text>`;
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function buildMatrixGaugePack(
  config: GaugeMatrixConfig,
  customName?: string
): CustomGaugePack {
  const geomLabel =
    MATRIX_GEOMETRIES.find((g) => g.id === config.geometry)?.short ?? config.geometry;
  const indLabel =
    MATRIX_INDICATORS.find((i) => i.id === config.indicator)?.short ?? config.indicator;
  const scaleLabel = config.scale === 'graduated' ? 'Graduated' : 'Minimal';
  const themeLabel = config.theme === 'dark' ? 'Dark' : 'Light';

  const frames = Array.from({ length: 101 }, (_, stateIdx) =>
    renderMatrixGaugeSvg(config, stateIdx)
  );

  return {
    id: `matrix-${config.geometry}-${config.indicator}-${config.scale}-${config.theme}-${Date.now().toString(36)}`,
    name: customName?.trim() || `${geomLabel} · ${indLabel} (${scaleLabel}, ${themeLabel})`,
    description: `Generated 101-state matrix gauge: ${geomLabel}, ${indLabel}, ${scaleLabel}, ${themeLabel} mode (${config.clusterMode ?? 'traffic-light'}).`,
    category:
      config.geometry === 'hbar' || config.geometry === 'vpill'
        ? 'Linear & Bars'
        : config.indicator === 'needle'
          ? 'Analog & Needle'
          : 'Circular HUD',
    frameCount: 101,
    frames,
    sourceType: 'matrix',
    createdAt: Date.now(),
  };
}
