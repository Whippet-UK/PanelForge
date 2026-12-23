import { CustomGaugePack } from '../types/panel';
import { removeUniformImageBackground } from './backgroundRemoval';

function polar(cx: number, cy: number, deg: number, radius: number) {
  const rad = (deg * Math.PI) / 180;
  return {
    x: +(cx + radius * Math.cos(rad)).toFixed(2),
    y: +(cy + radius * Math.sin(rad)).toFixed(2),
  };
}

function wrapSvg(viewBox: string, body: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`
  )}`;
}

// 1. Classic Curved Arc / Segmented / Reactor Rings
function makeArcGaugeSvg(
  stateIndex: number,
  totalStates: number,
  palette: { track: string; primary: string; warn: string; crit: string; tick: string },
  variant: 'crimson-arc' | 'amber-segments' | 'cyan-reactor'
): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const cx = 100;
  const cy = 100;
  const r = 82;
  const startDeg = 135;
  const sweepDeg = 270;
  const activeColor = pct >= 0.85 ? palette.crit : pct >= 0.68 ? palette.warn : palette.primary;

  if (variant === 'amber-segments') {
    const segments = 25;
    const activeSegs = Math.round(pct * segments);
    let rects = '';
    for (let i = 0; i < segments; i++) {
      const deg = startDeg + (i / (segments - 1)) * sweepDeg;
      const segColor =
        i >= Math.floor(segments * 0.84)
          ? palette.crit
          : i >= Math.floor(segments * 0.68)
            ? palette.warn
            : palette.primary;
      const isActive = i < activeSegs || (stateIndex > 0 && i === 0);
      const fill = isActive ? segColor : palette.track;
      const opacity = isActive ? '0.96' : '0.35';
      const p1 = polar(cx, cy, deg, 72);
      const p2 = polar(cx, cy, deg, 88);
      rects += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${fill}" stroke-opacity="${opacity}" stroke-width="4.5" stroke-linecap="round"/>`;
    }
    return wrapSvg('0 0 200 200', rects);
  }

  const endDeg = startDeg + pct * sweepDeg;
  const trackStart = polar(cx, cy, startDeg, r);
  const trackEnd = polar(cx, cy, startDeg + sweepDeg, r);
  const activeEnd = polar(cx, cy, endDeg, r);
  const largeArcActive = pct * sweepDeg > 180 ? 1 : 0;

  let ticks = '';
  const tickCount = variant === 'cyan-reactor' ? 36 : 28;
  for (let i = 0; i <= tickCount; i++) {
    const deg = startDeg + (i / tickCount) * sweepDeg;
    const major = i % 4 === 0;
    const inner = polar(cx, cy, deg, major ? 65 : 68);
    const outer = polar(cx, cy, deg, 72);
    ticks += `<line x1="${inner.x}" y1="${inner.y}" x2="${outer.x}" y2="${outer.y}" stroke="${palette.tick}" stroke-opacity="${major ? '0.65' : '0.3'}" stroke-width="${major ? '1.8' : '1'}"/>`;
  }

  const activePath =
    pct > 0.005
      ? `<path d="M ${trackStart.x} ${trackStart.y} A ${r} ${r} 0 ${largeArcActive} 1 ${activeEnd.x} ${activeEnd.y}" fill="none" stroke="${activeColor}" stroke-width="${variant === 'cyan-reactor' ? 8 : 10}" stroke-linecap="round"/>`
      : '';

  const pointerDot =
    pct > 0.005
      ? `<circle cx="${activeEnd.x}" cy="${activeEnd.y}" r="4.5" fill="#ffffff" stroke="${activeColor}" stroke-width="2"/>`
      : '';

  return wrapSvg(
    '0 0 200 200',
    `${ticks}<path d="M ${trackStart.x} ${trackStart.y} A ${r} ${r} 0 1 1 ${trackEnd.x} ${trackEnd.y}" fill="none" stroke="${palette.track}" stroke-opacity="0.45" stroke-width="${variant === 'cyan-reactor' ? 8 : 10}" stroke-linecap="round"/>${activePath}${pointerDot}`
  );
}

// 2. Full-Sweep 280° Analog Needle Dial
function makeAnalogFullSweepSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const cx = 100;
  const cy = 100;
  const startDeg = 130;
  const sweepDeg = 280;
  const needleDeg = startDeg + pct * sweepDeg;

  let marks = '';
  for (let i = 0; i <= 40; i++) {
    const deg = startDeg + (i / 40) * sweepDeg;
    const major = i % 5 === 0;
    const isRedline = i >= 32;
    const p1 = polar(cx, cy, deg, major ? 70 : 75);
    const p2 = polar(cx, cy, deg, 84);
    marks += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${isRedline ? '#EF4444' : '#CBD5E1'}" stroke-opacity="${major ? '0.9' : '0.4'}" stroke-width="${major ? '2.4' : '1.2'}"/>`;
  }

  const redStart = polar(cx, cy, startDeg + 0.8 * sweepDeg, 88);
  const redEnd = polar(cx, cy, startDeg + sweepDeg, 88);
  const redZone = `<path d="M ${redStart.x} ${redStart.y} A 88 88 0 0 1 ${redEnd.x} ${redEnd.y}" fill="none" stroke="#EF4444" stroke-width="3" stroke-opacity="0.7"/>`;

  const tip = polar(cx, cy, needleDeg, 74);
  const tail = polar(cx, cy, needleDeg + 180, 18);
  const leftBase = polar(cx, cy, needleDeg - 90, 4);
  const rightBase = polar(cx, cy, needleDeg + 90, 4);

  return wrapSvg(
    '0 0 200 200',
    `<circle cx="100" cy="100" r="92" fill="none" stroke="#334155" stroke-width="3"/>
     <circle cx="100" cy="100" r="88" fill="none" stroke="#1E293B" stroke-width="1"/>
     ${redZone}${marks}
     <polygon points="${tip.x},${tip.y} ${leftBase.x},${leftBase.y} ${tail.x},${tail.y} ${rightBase.x},${rightBase.y}" fill="#EF4444"/>
     <circle cx="100" cy="100" r="10" fill="none" stroke="#94A3B8" stroke-width="2"/>
     <circle cx="100" cy="100" r="4" fill="#EF4444"/>`
  );
}

// 3. 180° Half-Circle Speedometer Dial
function makeHalfCircleSpeedoSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const cx = 100;
  const cy = 128;
  const startDeg = 180;
  const sweepDeg = 180;
  const needleDeg = startDeg + pct * sweepDeg;

  let ticks = '';
  for (let i = 0; i <= 24; i++) {
    const deg = startDeg + (i / 24) * sweepDeg;
    const major = i % 4 === 0;
    const isWarn = i >= 19;
    const p1 = polar(cx, cy, deg, major ? 64 : 70);
    const p2 = polar(cx, cy, deg, 80);
    ticks += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${isWarn ? '#F59E0B' : '#94A3B8'}" stroke-opacity="${major ? '0.95' : '0.45'}" stroke-width="${major ? '2.4' : '1.2'}"/>`;
  }

  const arcStart = polar(cx, cy, 180, 84);
  const arcEnd = polar(cx, cy, 360, 84);
  const activeEnd = polar(cx, cy, needleDeg, 84);
  const tip = polar(cx, cy, needleDeg, 72);
  const tail = polar(cx, cy, needleDeg + 180, 14);
  const activeColor = pct >= 0.82 ? '#EF4444' : pct >= 0.65 ? '#F59E0B' : '#38BDF8';

  return wrapSvg(
    '0 0 200 160',
    `<path d="M ${arcStart.x} ${arcStart.y} A 84 84 0 0 1 ${arcEnd.x} ${arcEnd.y}" fill="none" stroke="#1E293B" stroke-width="8" stroke-linecap="round"/>
     ${pct > 0.005 ? `<path d="M ${arcStart.x} ${arcStart.y} A 84 84 0 0 1 ${activeEnd.x} ${activeEnd.y}" fill="none" stroke="${activeColor}" stroke-width="8" stroke-linecap="round"/>` : ''}
     ${ticks}
     <line x1="${tail.x}" y1="${tail.y}" x2="${tip.x}" y2="${tip.y}" stroke="#F8FAFC" stroke-width="3.5" stroke-linecap="round"/>
     <circle cx="${cx}" cy="${cy}" r="9" fill="none" stroke="${activeColor}" stroke-width="2.5"/>`
  );
}

// 4. Concentric Dual-Needle Aviation Dial (Primary Needle + Offset Lag/Target Needle)
function makeDualNeedleSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const cx = 100;
  const cy = 100;
  const startDeg = 135;
  const sweepDeg = 270;
  const mainDeg = startDeg + pct * sweepDeg;
  // Secondary needle tracks smoothed/lagged thermal baseline or peak reference
  const secPct = Math.min(1, Math.max(0, pct * 0.78 + 0.12));
  const secDeg = startDeg + secPct * sweepDeg;

  let ticks = '';
  for (let i = 0; i <= 30; i++) {
    const deg = startDeg + (i / 30) * sweepDeg;
    const major = i % 5 === 0;
    const p1 = polar(cx, cy, deg, major ? 72 : 76);
    const p2 = polar(cx, cy, deg, 84);
    ticks += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#64748B" stroke-width="${major ? '2' : '1'}"/>`;
  }

  const secTip = polar(cx, cy, secDeg, 58);
  const mainTip = polar(cx, cy, mainDeg, 76);

  return wrapSvg(
    '0 0 200 200',
    `<circle cx="100" cy="100" r="90" fill="none" stroke="#1E293B" stroke-width="2.5"/>
     <circle cx="100" cy="100" r="62" fill="none" stroke="#1E293B" stroke-dasharray="3 4" stroke-width="1.5"/>
     ${ticks}
     <line x1="100" y1="100" x2="${secTip.x}" y2="${secTip.y}" stroke="#06B6D4" stroke-width="3" stroke-linecap="round"/>
     <line x1="100" y1="100" x2="${mainTip.x}" y2="${mainTip.y}" stroke="#F59E0B" stroke-width="3.5" stroke-linecap="round"/>
     <circle cx="100" cy="100" r="8" fill="none" stroke="#E2E8F0" stroke-width="2"/>`
  );
}

// 5. Mechanical Shutter & 3D Bevel Frame Dial
function makeMechanicalShutterSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const cx = 100;
  const cy = 100;
  const blades = 8;
  let bladeSvg = '';
  const openRadius = 24 + pct * 44;
  for (let i = 0; i < blades; i++) {
    const a1 = (i / blades) * 360 + pct * 35;
    const a2 = ((i + 1.35) / blades) * 360 + pct * 35;
    const pOuter1 = polar(cx, cy, a1, 78);
    const pOuter2 = polar(cx, cy, a2, 78);
    const pInner = polar(cx, cy, (a1 + a2) / 2, openRadius);
    bladeSvg += `<polygon points="${pOuter1.x},${pOuter1.y} ${pOuter2.x},${pOuter2.y} ${pInner.x},${pInner.y}" fill="#171E2B" stroke="#334155" stroke-width="1.2"/>`;
  }
  const activeColor = pct >= 0.85 ? '#EF4444' : pct >= 0.65 ? '#F59E0B' : '#10B981';
  const start = polar(cx, cy, -90, 86);
  const end = polar(cx, cy, -90 + pct * 359.5, 86);
  const large = pct > 0.5 ? 1 : 0;

  return wrapSvg(
    '0 0 200 200',
    `<circle cx="100" cy="100" r="92" fill="none" stroke="#334155" stroke-width="3"/>
     <circle cx="100" cy="100" r="78" fill="none"/>
     ${bladeSvg}
     <circle cx="100" cy="100" r="86" fill="none" stroke="#1E293B" stroke-width="6"/>
     ${pct > 0.005 ? `<path d="M ${start.x} ${start.y} A 86 86 0 ${large} 1 ${end.x} ${end.y}" fill="none" stroke="${activeColor}" stroke-width="6" stroke-linecap="round"/>` : ''}`
  );
}

// 6. 360° Radial Progress Donut Ring
function makeDonutRingSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const cx = 100;
  const cy = 100;
  const r = 78;
  const start = polar(cx, cy, -90, r);
  const end = polar(cx, cy, -90 + pct * 359.8, r);
  const large = pct > 0.5 ? 1 : 0;
  const color = pct >= 0.85 ? '#EF4444' : pct >= 0.68 ? '#F59E0B' : '#10B981';

  return wrapSvg(
    '0 0 200 200',
    `<circle cx="100" cy="100" r="${r}" fill="none" stroke="#1E293B" stroke-width="18"/>
     ${pct > 0.005 ? `<path d="M ${start.x} ${start.y} A ${r} ${r} 0 ${large} 1 ${end.x} ${end.y}" fill="none" stroke="${color}" stroke-width="18" stroke-linecap="round"/>` : ''}
     <circle cx="100" cy="100" r="61" fill="none" stroke="#334155" stroke-opacity="0.4" stroke-width="1"/>`
  );
}

// 7. Nested Multi-Ring HUD (3 concentric rings stepping smoothly)
function makeMultiRingHudSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const cx = 100;
  const cy = 100;
  const rings = [
    { r: 84, w: 9, color: '#06B6D4', p: pct },
    { r: 69, w: 9, color: '#F59E0B', p: Math.min(1, pct * 1.12) },
    { r: 54, w: 9, color: '#EF4444', p: Math.max(0.04, pct * 0.85) },
  ];

  let out = '';
  for (const ring of rings) {
    const start = polar(cx, cy, -90, ring.r);
    const end = polar(cx, cy, -90 + ring.p * 359.5, ring.r);
    const large = ring.p > 0.5 ? 1 : 0;
    out += `<circle cx="100" cy="100" r="${ring.r}" fill="none" stroke="#1E293B" stroke-width="${ring.w}"/>`;
    if (ring.p > 0.005) {
      out += `<path d="M ${start.x} ${start.y} A ${ring.r} ${ring.r} 0 ${large} 1 ${end.x} ${end.y}" fill="none" stroke="${ring.color}" stroke-width="${ring.w}" stroke-linecap="round"/>`;
    }
  }
  return wrapSvg('0 0 200 200', out);
}

// 8. Bipolar Center-Zero Arc (12 o'clock center: left cool cyan, right warm crimson)
function makeBipolarArcSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const delta = (pct - 0.5) * 2; // -1 .. +1
  const cx = 100;
  const cy = 100;
  const r = 80;
  const trackStart = polar(cx, cy, 140, r);
  const trackEnd = polar(cx, cy, 400, r);

  const zeroPt = polar(cx, cy, 270, r);
  const targetDeg = 270 + delta * 130;
  const targetPt = polar(cx, cy, targetDeg, r);
  const sweepFlag = delta >= 0 ? 1 : 0;
  const activeColor = delta >= 0 ? (delta > 0.65 ? '#EF4444' : '#F59E0B') : '#06B6D4';

  const centerTick1 = polar(cx, cy, 270, 66);
  const centerTick2 = polar(cx, cy, 270, 92);

  return wrapSvg(
    '0 0 200 200',
    `<path d="M ${trackStart.x} ${trackStart.y} A ${r} ${r} 0 1 1 ${trackEnd.x} ${trackEnd.y}" fill="none" stroke="#1E293B" stroke-width="12" stroke-linecap="round"/>
     ${Math.abs(delta) > 0.01 ? `<path d="M ${zeroPt.x} ${zeroPt.y} A ${r} ${r} 0 0 ${sweepFlag} ${targetPt.x} ${targetPt.y}" fill="none" stroke="${activeColor}" stroke-width="12" stroke-linecap="round"/>` : ''}
     <line x1="${centerTick1.x}" y1="${centerTick1.y}" x2="${centerTick2.x}" y2="${centerTick2.y}" stroke="#E2E8F0" stroke-width="2.5"/>`
  );
}

// 9. Solid Linear Bar with Ruler Ticks
function makeSolidLinearBarSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const w = Math.max(0, Math.round(pct * 220));
  const color = pct >= 0.85 ? '#EF4444' : pct >= 0.68 ? '#F59E0B' : '#3B82F6';
  let ticks = '';
  for (let i = 0; i <= 10; i++) {
    const x = 10 + i * 22;
    ticks += `<line x1="${x}" y1="44" x2="${x}" y2="${i % 5 === 0 ? 54 : 50}" stroke="#64748B" stroke-width="1.5"/>`;
  }
  return wrapSvg(
    '0 0 240 64',
    `<rect x="10" y="16" width="220" height="22" rx="4" fill="#111827" stroke="#334155" stroke-width="1.5"/>
     ${w > 0 ? `<rect x="10" y="16" width="${w}" height="22" rx="4" fill="${color}"/>` : ''}
     ${ticks}`
  );
}

// 10. Equalizer / VU Meter Segmented Bar
function makeEqualizerBarSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const blocks = 20;
  const active = Math.round(pct * blocks);
  let rects = '';
  for (let i = 0; i < blocks; i++) {
    const x = 10 + i * 11;
    const col = i >= 16 ? '#EF4444' : i >= 12 ? '#F59E0B' : '#10B981';
    const on = i < active || (stateIndex > 0 && i === 0);
    rects += `<rect x="${x}" y="14" width="8" height="36" rx="1.5" fill="${on ? col : '#1E293B'}" fill-opacity="${on ? '1' : '0.55'}"/>`;
  }
  return wrapSvg('0 0 240 64', rects);
}

// 11. Thermometer / Pill Bulb Bar
function makeThermometerSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const maxBarH = 128;
  const fillH = Math.round(pct * maxBarH);
  const fillY = 148 - fillH;
  const color = pct >= 0.82 ? '#EF4444' : pct >= 0.62 ? '#F59E0B' : '#06B6D4';

  let scale = '';
  for (let i = 0; i <= 8; i++) {
    const y = 20 + (i / 8) * maxBarH;
    scale += `<line x1="68" y1="${y}" x2="${i % 2 === 0 ? 80 : 75}" y2="${y}" stroke="#64748B" stroke-width="1.5"/>`;
  }

  return wrapSvg(
    '0 0 100 200',
    `<rect x="38" y="14" width="24" height="142" rx="12" fill="#0F172A" stroke="#334155" stroke-width="2"/>
     <circle cx="50" cy="168" r="22" fill="#0F172A" stroke="#334155" stroke-width="2"/>
     ${fillH > 0 ? `<rect x="43" y="${fillY}" width="14" height="${fillH + 14}" rx="7" fill="${color}"/>` : ''}
     <circle cx="50" cy="168" r="15" fill="${color}"/>
     ${scale}`
  );
}

// 12. Stacked / Proportional Split Bar
function makeSplitBarSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const totalW = 220;
  const primaryW = Math.round(pct * totalW);
  const cachedW = Math.round(Math.min(totalW - primaryW, totalW * 0.18));
  return wrapSvg(
    '0 0 240 64',
    `<rect x="10" y="18" width="${totalW}" height="28" rx="4" fill="#1E293B"/>
     ${primaryW > 0 ? `<rect x="10" y="18" width="${primaryW}" height="28" rx="3" fill="#EF4444"/>` : ''}
     ${cachedW > 0 ? `<rect x="${10 + primaryW}" y="18" width="${cachedW}" height="28" fill="#F59E0B"/>` : ''}
     <rect x="10" y="18" width="${totalW}" height="28" rx="4" fill="none" stroke="#475569" stroke-width="1.5"/>`
  );
}

// 13. Sliding Pointer / Scale Bar
function makeSlidingPointerSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const xPos = +(16 + pct * 208).toFixed(1);
  const color = pct >= 0.85 ? '#EF4444' : pct >= 0.65 ? '#F59E0B' : '#38BDF8';
  let ruler = '';
  for (let i = 0; i <= 20; i++) {
    const tx = 16 + (i / 20) * 208;
    const major = i % 5 === 0;
    ruler += `<line x1="${tx}" y1="34" x2="${tx}" y2="${major ? 48 : 42}" stroke="#64748B" stroke-width="${major ? '2' : '1'}"/>`;
  }
  return wrapSvg(
    '0 0 240 64',
    `<line x1="16" y1="34" x2="224" y2="34" stroke="#475569" stroke-width="2"/>
     ${ruler}
     <polygon points="${xPos},28 ${xPos - 7},14 ${xPos + 7},14" fill="${color}"/>
     <line x1="${xPos}" y1="28" x2="${xPos}" y2="48" stroke="${color}" stroke-width="2.5"/>`
  );
}

// 14. 10x10 Dot-Matrix Heatmap Grid (100 LED cells)
function makeDotMatrixGridSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const activeCount = Math.round(pct * 100);
  let cells = '';
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 10; col++) {
      const idx = (9 - row) * 10 + col; // bottom-to-top fill
      const isActive = idx < activeCount;
      const cellColor =
        idx >= 82 ? '#EF4444' : idx >= 60 ? '#F59E0B' : '#10B981';
      cells += `<rect x="${12 + col * 18}" y="${12 + row * 18}" width="14" height="14" rx="2.5" fill="${isActive ? cellColor : '#1E293B'}" fill-opacity="${isActive ? '0.95' : '0.45'}"/>`;
    }
  }
  return wrapSvg(
    '0 0 200 200',
    `<rect x="4" y="4" width="192" height="192" rx="10" fill="none" stroke="#1E293B" stroke-width="2"/>${cells}`
  );
}

// 15. Threshold Halo State Badge
function makeThresholdBadgeSvg(stateIndex: number, totalStates: number): string {
  const pct = totalStates > 1 ? stateIndex / (totalStates - 1) : 0;
  const statusColor = pct >= 0.82 ? '#EF4444' : pct >= 0.62 ? '#F59E0B' : '#10B981';
  const start = polar(100, 100, -90, 82);
  const end = polar(100, 100, -90 + pct * 359.5, 82);
  const large = pct > 0.5 ? 1 : 0;
  return wrapSvg(
    '0 0 200 200',
    `<circle cx="100" cy="100" r="88" fill="none" stroke="#1E293B" stroke-width="2"/>
     <circle cx="100" cy="100" r="68" fill="${statusColor}" fill-opacity="0.14" stroke="${statusColor}" stroke-opacity="0.5" stroke-width="2"/>
     ${pct > 0.005 ? `<path d="M ${start.x} ${start.y} A 82 82 0 ${large} 1 ${end.x} ${end.y}" fill="none" stroke="${statusColor}" stroke-width="6" stroke-linecap="round"/>` : ''}`
  );
}

let cachedBuiltinPacks: CustomGaugePack[] | null = null;

export function getBuiltinGaugePacks(): CustomGaugePack[] {
  if (cachedBuiltinPacks) return cachedBuiltinPacks;

  const totalStates = 101;
  const builders: Array<{
    id: string;
    name: string;
    description: string;
    category: CustomGaugePack['category'];
    buildFrame: (i: number) => string;
  }> = [
    // Analog & Needle
    {
      id: 'builtin-analog-fullsweep-101',
      name: 'Full-Sweep 280° Analog Dial',
      description: 'Automotive-grade 280° circular dial with pivoting red needle and redline zone.',
      category: 'Analog & Needle',
      buildFrame: (i) => makeAnalogFullSweepSvg(i, totalStates),
    },
    {
      id: 'builtin-analog-half-101',
      name: '180° Half-Circle Speedometer',
      description: 'Space-saving semi-circular speedometer arc with pivoting needle and warning zone.',
      category: 'Analog & Needle',
      buildFrame: (i) => makeHalfCircleSpeedoSvg(i, totalStates),
    },
    {
      id: 'builtin-analog-dualscale-101',
      name: 'Concentric Dual-Needle Dial',
      description: 'Aviation-inspired dual-needle instrument comparing live readout against baseline.',
      category: 'Analog & Needle',
      buildFrame: (i) => makeDualNeedleSvg(i, totalStates),
    },
    {
      id: 'builtin-analog-shutter-101',
      name: 'Mechanical Shutter Aperture Dial',
      description: 'Layered iris blades opening progressively across 101 mechanical states.',
      category: 'Analog & Needle',
      buildFrame: (i) => makeMechanicalShutterSvg(i, totalStates),
    },

    // Circular HUD
    {
      id: 'builtin-crimson-101',
      name: 'Crimson Thermal Arc',
      description: '270° dark crimson radial arc calibrated for hardware sensor panels.',
      category: 'Circular HUD',
      buildFrame: (i) =>
        makeArcGaugeSvg(
          i,
          totalStates,
          { track: '#2B0D0E', primary: '#EF4444', warn: '#F59E0B', crit: '#FF2D55', tick: '#9CA3AF' },
          'crimson-arc'
        ),
    },
    {
      id: 'builtin-hud-donut-101',
      name: '360° Radial Progress Donut',
      description: 'Full 360° clockwise HUD ring suited for CPU, GPU, and RAM utilization.',
      category: 'Circular HUD',
      buildFrame: (i) => makeDonutRingSvg(i, totalStates),
    },
    {
      id: 'builtin-amber-seg-101',
      name: 'Amber Segmented LED Ring',
      description: '25 discrete LED ticks illuminating sequentially across 101 states.',
      category: 'Circular HUD',
      buildFrame: (i) =>
        makeArcGaugeSvg(
          i,
          totalStates,
          { track: '#2A1E0A', primary: '#F59E0B', warn: '#FB923C', crit: '#EF4444', tick: '#FCD34D' },
          'amber-segments'
        ),
    },
    {
      id: 'builtin-cyan-reactor-101',
      name: 'Cyan Precision Dial',
      description: '36-tick precision telemetry arc for coolant, pump, and clock sensors.',
      category: 'Circular HUD',
      buildFrame: (i) =>
        makeArcGaugeSvg(
          i,
          totalStates,
          { track: '#0F2530', primary: '#06B6D4', warn: '#F59E0B', crit: '#EF4444', tick: '#67E8F9' },
          'cyan-reactor'
        ),
    },
    {
      id: 'builtin-hud-multiring-101',
      name: 'Nested Triple-Ring HUD',
      description: 'Three concentric arcs filling together for dense thermal and load panels.',
      category: 'Circular HUD',
      buildFrame: (i) => makeMultiRingHudSvg(i, totalStates),
    },
    {
      id: 'builtin-hud-bipolar-101',
      name: 'Bipolar Center-Zero Arc',
      description: 'Starts at 12 o’clock and sweeps left (cool/negative) or right (hot/positive).',
      category: 'Circular HUD',
      buildFrame: (i) => makeBipolarArcSvg(i, totalStates),
    },

    // Linear & Bars
    {
      id: 'builtin-bar-solid-101',
      name: 'Solid Linear Progress Bar',
      description: 'Clean horizontal bar with tick ruler and threshold color transitions.',
      category: 'Linear & Bars',
      buildFrame: (i) => makeSolidLinearBarSvg(i, totalStates),
    },
    {
      id: 'builtin-bar-eq-101',
      name: 'Equalizer VU Meter Bar',
      description: '20 discrete green → amber → red blocks modeled after studio VU meters.',
      category: 'Linear & Bars',
      buildFrame: (i) => makeEqualizerBarSvg(i, totalStates),
    },
    {
      id: 'builtin-bar-thermo-101',
      name: 'Thermometer Pill Bulb',
      description: 'Vertical capsule with glowing base bulb designed for liquid coolant or core temps.',
      category: 'Linear & Bars',
      buildFrame: (i) => makeThermometerSvg(i, totalStates),
    },
    {
      id: 'builtin-bar-split-101',
      name: 'Stacked Proportional Split Bar',
      description: 'Multi-zone bar showing active load alongside cached/reserved headroom.',
      category: 'Linear & Bars',
      buildFrame: (i) => makeSplitBarSvg(i, totalStates),
    },
    {
      id: 'builtin-bar-slider-101',
      name: 'Sliding Pointer Scale Ruler',
      description: 'Precision linear ruler with a traveling pointer needle instead of a solid fill.',
      category: 'Linear & Bars',
      buildFrame: (i) => makeSlidingPointerSvg(i, totalStates),
    },

    // Matrix & Indicators
    {
      id: 'builtin-matrix-heatmap-101',
      name: '10×10 Dot-Matrix Heatmap',
      description: '100-cell LED matrix lighting up cell-by-cell from state 0 to state 100.',
      category: 'Matrix & Indicators',
      buildFrame: (i) => makeDotMatrixGridSvg(i, totalStates),
    },
    {
      id: 'builtin-indicator-badge-101',
      name: 'Threshold Halo Indicator',
      description: 'Color-shifting status halo (emerald → amber → red) with 101-state ring.',
      category: 'Matrix & Indicators',
      buildFrame: (i) => makeThresholdBadgeSvg(i, totalStates),
    },
  ];

  cachedBuiltinPacks = builders.map((b, idx) => ({
    id: b.id,
    name: `${b.name} (101 States)`,
    description: b.description,
    category: b.category,
    frameCount: totalStates,
    frames: Array.from({ length: totalStates }, (_, i) => b.buildFrame(i)),
    sourceType: 'builtin',
    createdAt: 1700000000000 + idx,
  }));

  return cachedBuiltinPacks;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function filesToGaugePack(
  files: File[],
  name: string,
  reverseOrder = false,
  backgroundTolerance?: number
): Promise<CustomGaugePack> {
  const imageFiles = files.filter(
    (f) => /\.(png|webp|jpg|jpeg|svg|gif)$/i.test(f.name) || f.type.startsWith('image/')
  );

  imageFiles.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );

  if (reverseOrder) {
    imageFiles.reverse();
  }

  const frames = await Promise.all(imageFiles.map(async (file) => {
    const dataUrl = await readFileAsDataUrl(file);
    return backgroundTolerance === undefined ? dataUrl : removeUniformImageBackground(dataUrl, backgroundTolerance);
  }));

  return {
    id: `gauge-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || `Custom Gauge (${frames.length} states)`,
    description: `Uploaded ${frames.length}-state image sequence (${imageFiles[0]?.name ?? 'frame'} → ${imageFiles[imageFiles.length - 1]?.name ?? 'frame'}).`,
    category: 'Custom',
    frameCount: frames.length,
    frames,
    sourceType: 'multi-file',
    createdAt: Date.now(),
  };
}

export async function sliceSpriteSheetToGaugePack(options: {
  file: File;
  name: string;
  columns: number;
  rows: number;
  totalFrames: number;
  order: 'row-major' | 'column-major';
  backgroundTolerance?: number;
}): Promise<CustomGaugePack> {
  const { file, name, columns, rows, totalFrames, order, backgroundTolerance } = options;
  const dataUrl = await readFileAsDataUrl(file);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to decode sprite sheet image'));
    image.src = dataUrl;
  });

  const cellW = Math.floor(img.width / columns);
  const cellH = Math.floor(img.height / rows);
  if (cellW < 1 || cellH < 1) {
    throw new Error('Grid columns/rows exceed image dimensions');
  }

  const canvas = document.createElement('canvas');
  canvas.width = cellW;
  canvas.height = cellH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const frames: string[] = [];
  const maxFrames = Math.min(totalFrames, columns * rows);

  for (let i = 0; i < maxFrames; i++) {
    const col = order === 'row-major' ? i % columns : Math.floor(i / rows);
    const row = order === 'row-major' ? Math.floor(i / columns) : i % rows;
    ctx.clearRect(0, 0, cellW, cellH);
    ctx.drawImage(img, col * cellW, row * cellH, cellW, cellH, 0, 0, cellW, cellH);
    const frame = canvas.toDataURL('image/png');
    frames.push(backgroundTolerance === undefined ? frame : await removeUniformImageBackground(frame, backgroundTolerance));
  }

  return {
    id: `sprite-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || `Sprite Gauge (${frames.length} states)`,
    description: `Sliced ${columns}×${rows} sprite sheet (${cellW}×${cellH}px per state, ${frames.length} states).`,
    category: 'Custom',
    frameCount: frames.length,
    frames,
    sourceType: 'sprite-sheet',
    createdAt: Date.now(),
  };
}
