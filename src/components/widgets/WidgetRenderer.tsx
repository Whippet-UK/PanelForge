import React from 'react';
import { SENSOR_MAP } from '../../engine/telemetryEngine';
import { CustomGaugePack, PanelWidget } from '../../types/panel';
import { TelemetrySnapshot } from '../../types/telemetry';
import { HardwareIconSvg } from './HardwareIcons';

interface WidgetRendererProps {
  widget: PanelWidget;
  telemetry: TelemetrySnapshot;
  gaugePacksMap: Record<string, CustomGaugePack>;
}

function getFontFamilyCss(font: PanelWidget['fontFamily']): string {
  if (font === 'display') return 'var(--font-display)';
  if (font === 'mono') return 'var(--font-mono)';
  if (font === 'sans') return 'var(--font-sans)';
  return `"${font}", var(--font-display), sans-serif`;
}

function getPctForSensor(
  sensorId: string,
  telemetry: TelemetrySnapshot,
  customMin?: number,
  customMax?: number
): number {
  const def = SENSOR_MAP[sensorId] ?? telemetry.discoveredSensors.find((item) => item.id === sensorId);
  const val = telemetry.readings[sensorId]?.value ?? def?.min ?? 0;
  const min = customMin ?? def?.min ?? 0;
  const max = customMax ?? def?.max ?? 100;
  return max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0;
}

export const WidgetRenderer: React.FC<WidgetRendererProps> = ({
  widget,
  telemetry,
  gaugePacksMap,
}) => {
  if (!widget.visible) return null;

  const def = SENSOR_MAP[widget.sensorId] ?? telemetry.discoveredSensors.find((item) => item.id === widget.sensorId);
  const reading = telemetry.readings[widget.sensorId];
  const baseValue = reading?.value ?? def?.min ?? 0;
  const networkFactor = widget.networkDisplayUnit === 'KB/s' ? 125 : widget.networkDisplayUnit === 'MB/s' ? 1 / 8 : 1;
  const sourceUnit = (def?.unit ?? '').replace(/\s/g, '').toLowerCase();
  const tempFactor = widget.temperatureDisplayUnit === '°F' && sourceUnit === '°c' ? 9 / 5
    : widget.temperatureDisplayUnit === '°C' && sourceUnit === '°f' ? 5 / 9 : 1;
  const tempOffset = widget.temperatureDisplayUnit === '°F' && sourceUnit === '°c' ? 32
    : widget.temperatureDisplayUnit === '°C' && sourceUnit === '°f' ? -32 * 5 / 9 : 0;
  const clockFactor = widget.clockDisplayUnit === 'GHz' && sourceUnit === 'mhz' ? 1 / 1000
    : widget.clockDisplayUnit === 'MHz' && sourceUnit === 'ghz' ? 1000 : 1;
  const vramFactor = widget.vramDisplayUnit === 'MB' && (sourceUnit === 'gb' || sourceUnit === 'gib') ? 1024
    : widget.vramDisplayUnit === 'GB' && (sourceUnit === 'mb' || sourceUnit === 'mib') ? 1 / 1024 : 1;
  const valueFactor = networkFactor * (widget.valueScale ?? 1) * tempFactor * clockFactor * vramFactor;
  const convertValue = (value: number) => value * valueFactor + tempOffset;
  const rawValue = convertValue(baseValue);
  const minVal = convertValue(widget.minVal ?? def?.min ?? 0);
  const maxVal = convertValue(widget.maxVal ?? def?.max ?? 100);
  const decimals = widget.decimals ?? def?.decimals ?? 0;
  const unit = widget.customUnit !== undefined ? widget.customUnit : widget.vramDisplayUnit ?? widget.temperatureDisplayUnit ?? widget.clockDisplayUnit ?? widget.networkDisplayUnit ?? (def?.unit ?? '');
  const label = widget.customLabel !== undefined ? widget.customLabel : (def?.shortLabel ?? widget.name);

  const clampedPct =
    maxVal > minVal ? Math.max(0, Math.min(1, (rawValue - minVal) / (maxVal - minVal))) : 0;

  const statusColor =
    reading?.status === 'critical'
      ? widget.criticalColor
      : reading?.status === 'warning'
        ? widget.warningColor
        : widget.accentColor;

  const activeTextColor =
    reading?.status === 'critical'
      ? widget.criticalColor
      : reading?.status === 'warning'
        ? widget.warningColor
        : widget.textColor;

  const formattedVal = rawValue.toFixed(decimals);
  const fontCss = getFontFamilyCss(widget.fontFamily);

  const isTelemetryWidget =
    Boolean(widget.sensorId) &&
    widget.type !== 'panel_box' &&
    widget.type !== 'text_label' &&
    widget.type !== 'label_plate' &&
    widget.type !== 'hardware_icon' &&
    widget.type !== 'image' &&
    widget.type !== 'datetime';
  const alertLevel =
    isTelemetryWidget && reading?.source === 'live' && (reading.status === 'critical' || reading.status === 'warning')
      ? reading.status
      : null;
  const alertColor = alertLevel === 'critical' ? widget.criticalColor : alertLevel === 'warning' ? widget.warningColor : null;

  const baseBWidth =
    widget.borderWidth !== undefined
      ? widget.borderWidth
      : widget.borderColor && widget.borderColor !== 'transparent'
        ? 1
        : 0;
  const bWidth = alertLevel ? Math.max(baseBWidth, alertLevel === 'critical' ? 2 : 1) : baseBWidth;
  const effectiveBorderColor = alertColor ?? widget.borderColor;
  const glowSize = widget.borderGlowSize ?? 0;
  const glowColor = alertColor ?? (widget.borderGlowColor || widget.borderColor || widget.accentColor);
  const effectiveBoxShadow = alertLevel
    ? `0 0 ${alertLevel === 'critical' ? 16 : 10}px ${glowColor}${alertLevel === 'critical' ? '99' : '66'}, inset 0 0 ${alertLevel === 'critical' ? 10 : 6}px ${glowColor}33`
    : glowSize > 0
      ? `0 0 ${glowSize}px ${glowColor}88, inset 0 0 ${Math.round(glowSize * 0.6)}px ${glowColor}33`
      : undefined;

  const containerStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    backgroundColor: widget.backgroundColor,
    borderColor: effectiveBorderColor,
    borderWidth: `${bWidth}px`,
    borderStyle: bWidth > 0 ? 'solid' : 'none',
    borderRadius: `${widget.borderRadius}px`,
    boxShadow: effectiveBoxShadow,
    opacity: widget.opacity,
    fontFamily: fontCss,
    overflow: 'hidden',
  };

  if (!widget.sensorId && widget.type.startsWith('sensor_')) {
    return <div style={{ ...containerStyle, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 10, color: widget.labelColor }}>
      <span style={{ fontSize: Math.max(11, Math.round(widget.fontSize * 0.4)), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      <span style={{ fontSize: Math.max(10, Math.round(widget.fontSize * 0.32)), opacity: 0.7 }}>Bind a live sensor</span>
    </div>;
  }

  if (widget.type === 'datetime') {
    const now = new Date(telemetry.timestamp);
    const dateFormat = widget.clockDateFormat ?? 'locale';
    const dateParts = Object.fromEntries(new Intl.DateTimeFormat(undefined, {
      year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(now).map((part) => [part.type, part.value]));
    const dateText = dateFormat === 'locale'
      ? new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: '2-digit' }).format(now)
      : (dateFormat === 'dmy' ? [dateParts.day, dateParts.month, dateParts.year]
        : dateFormat === 'mdy' ? [dateParts.month, dateParts.day, dateParts.year]
          : [dateParts.year, dateParts.month, dateParts.day]).join(dateFormat === 'ymd' ? '-' : '/');
    const timeText = new Intl.DateTimeFormat(undefined, {
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hourCycle: (widget.clockTimeFormat ?? '24h') === '12h' ? 'h12' : 'h23',
    }).format(now);
    const display = widget.clockDisplay ?? 'datetime';
    return <div style={{ ...containerStyle, color: widget.textColor, fontSize: `${widget.fontSize}px`, fontWeight: Number(widget.fontWeight), display: 'flex', alignItems: 'center', justifyContent: widget.textAlign === 'left' ? 'flex-start' : widget.textAlign === 'right' ? 'flex-end' : 'center', padding: 8, fontVariantNumeric: 'tabular-nums' }}>
      {widget.showLabel && <span style={{ color: widget.labelColor, marginRight: 10 }}>{label}</span>}
      {display === 'date' ? dateText : display === 'time' ? timeText : `${dateText}  ${timeText}`}
    </div>;
  }

  if (widget.type === 'panel_box') {
    const boxStyle = widget.boxStyle ?? 'chamfer';
    const bCol =
      widget.borderColor && widget.borderColor !== 'transparent'
        ? widget.borderColor
        : widget.accentColor;
    const bgCol =
      widget.backgroundColor && widget.backgroundColor !== 'transparent'
        ? widget.backgroundColor
        : 'transparent';
    const safeId = widget.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const chamferPx = Math.max(4, Math.min(48, widget.frameChamferPx ?? 22));
    const showAccent = widget.frameShowAccentLine ?? true;
    const fasteners =
      widget.frameFasteners ??
      (boxStyle === 'riveted_plate' ? 'rivets' : boxStyle === 'chassis_plate' ? 'bolts' : 'none');

    const renderCornerFasteners = (kind: 'none' | 'bolts' | 'rivets') => {
      if (kind === 'none') return null;
      return ['top-2.5 left-2.5', 'top-2.5 right-2.5', 'bottom-2.5 left-2.5', 'bottom-2.5 right-2.5'].map((pos) => (
        <div
          key={pos}
          className={`absolute ${pos} w-3 h-3 rounded-full border border-black/80 flex items-center justify-center pointer-events-none`}
          style={{
            background:
              kind === 'rivets'
                ? 'radial-gradient(circle at 32% 30%, #CBD5E1, #64748B 65%, #1E293B)'
                : 'radial-gradient(circle at 30% 30%, #64748B, #334155 65%, #0F172A)',
          }}
        >
          {kind === 'bolts' ? (
            <div className="w-1.5 h-[1.5px] bg-black/75 rotate-45" />
          ) : (
            <div className="w-1 h-1 rounded-full bg-white/35" />
          )}
        </div>
      ));
    };

    if (boxStyle === 'carbon_strip') {
      const patternId = `carbon-${safeId}`;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            borderRadius: `${widget.borderRadius}px`,
            border: bWidth > 0 ? `${bWidth}px solid ${bCol}` : '1px solid rgba(255,255,255,0.06)',
            boxShadow: glowSize > 0 ? `0 0 ${glowSize}px ${glowColor}66` : undefined,
            overflow: 'hidden',
          }}
          className="relative select-none"
        >
          <svg className="w-full h-full block">
            <defs>
              <pattern id={patternId} width="12" height="12" patternUnits="userSpaceOnUse">
                <rect width="12" height="12" fill={bgCol || '#0B0C10'} />
                {bgCol !== 'transparent' && <>
                  <polygon points="0,0 6,0 6,6 0,6" fill="rgba(255,255,255,0.05)" />
                  <polygon points="6,6 12,6 12,12 6,12" fill="rgba(255,255,255,0.05)" />
                  <polygon points="6,0 12,0 12,3 6,6" fill="rgba(0,0,0,0.42)" />
                  <polygon points="0,6 6,6 6,9 0,12" fill="rgba(0,0,0,0.42)" />
                </>}
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${patternId})`} />
            {showAccent && (
              <rect
                width="100%"
                height="100%"
                fill="none"
                stroke="rgba(0,0,0,0.55)"
                strokeWidth="4"
              />
            )}
          </svg>
          {renderCornerFasteners(fasteners)}
        </div>
      );
    }

    if (boxStyle === 'chassis_plate' || boxStyle === 'riveted_plate') {
      const isTransparent = !widget.backgroundColor || widget.backgroundColor === 'transparent';
      const metalBg = isTransparent ? 'transparent' : widget.backgroundColor;
      const rimCol =
        widget.borderColor && widget.borderColor !== 'transparent'
          ? widget.borderColor
          : boxStyle === 'riveted_plate'
            ? '#475569'
            : '#2A2E38';
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            borderRadius: `${widget.borderRadius}px`,
            backgroundColor: metalBg,
            backgroundImage: isTransparent
              ? 'none'
              : boxStyle === 'riveted_plate'
                ? 'linear-gradient(135deg, rgba(255,255,255,0.06) 0%, rgba(15,23,42,0.55) 55%, rgba(0,0,0,0.45) 100%)'
                : 'repeating-linear-gradient(90deg, rgba(255,255,255,0.015) 0px, rgba(255,255,255,0.015) 1px, transparent 1px, transparent 3px), linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.34) 100%)',
            border: `${Math.max(1, bWidth || 2)}px solid ${rimCol}`,
            boxShadow:
              glowSize > 0
                ? `0 0 ${glowSize}px ${glowColor}77, inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -2px 10px rgba(0,0,0,0.65)`
                : isTransparent
                  ? undefined
                  : 'inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -2px 10px rgba(0,0,0,0.65)',
          }}
          className="relative select-none"
        >
          {showAccent && (
            <div
              className="pointer-events-none absolute inset-1.5 rounded"
              style={{
                border: `1px solid ${boxStyle === 'riveted_plate' ? `${bCol}55` : 'rgba(255,255,255,0.08)'}`,
                borderRadius: `${Math.max(2, widget.borderRadius - 3)}px`,
              }}
            />
          )}
          {renderCornerFasteners(fasteners)}
        </div>
      );
    }

    if (boxStyle === 'corner_brackets') {
      const arm = Math.max(14, Math.min(Math.floor(Math.min(widget.width, widget.height) * 0.42), chamferPx + 8));
      const strokeW = Math.max(2, bWidth || 2.5);
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            filter: glowSize > 0 ? `drop-shadow(0 0 ${glowSize}px ${glowColor || bCol}AA)` : undefined,
          }}
          className="relative select-none"
        >
          <svg
            viewBox={`0 0 ${widget.width} ${widget.height}`}
            preserveAspectRatio="none"
            className="w-full h-full block"
          >
            {bgCol !== 'transparent' && (
              <rect
                x={2}
                y={2}
                width={Math.max(1, widget.width - 4)}
                height={Math.max(1, widget.height - 4)}
                rx={Math.max(0, widget.borderRadius)}
                fill={bgCol}
              />
            )}
            <path
              d={`M ${strokeW} ${arm} L ${strokeW} ${strokeW} L ${arm} ${strokeW} M ${widget.width - arm} ${strokeW} L ${widget.width - strokeW} ${strokeW} L ${widget.width - strokeW} ${arm} M ${widget.width - strokeW} ${widget.height - arm} L ${widget.width - strokeW} ${widget.height - strokeW} L ${widget.width - arm} ${widget.height - strokeW} M ${arm} ${widget.height - strokeW} L ${strokeW} ${widget.height - strokeW} L ${strokeW} ${widget.height - arm}`}
              fill="none"
              stroke={bCol}
              strokeWidth={strokeW}
              strokeLinecap="square"
            />
            {showAccent && (
              <rect
                x={6}
                y={6}
                width={Math.max(1, widget.width - 12)}
                height={Math.max(1, widget.height - 12)}
                fill="none"
                stroke={glowColor || bCol}
                strokeOpacity="0.28"
                strokeWidth="1"
              />
            )}
          </svg>
          {renderCornerFasteners(fasteners)}
        </div>
      );
    }

    if (boxStyle === 'hex_bezel') {
      const cut = Math.max(8, Math.min(Math.floor(Math.min(widget.width, widget.height) * 0.36), chamferPx + 4));
      const strokeW = Math.max(1.5, bWidth || 2.5);
      const outerPts = `${cut},3 ${widget.width - cut},3 ${widget.width - 3},${cut} ${widget.width - 3},${widget.height - cut} ${widget.width - cut},${widget.height - 3} ${cut},${widget.height - 3} 3,${widget.height - cut} 3,${cut}`;
      const inset = Math.max(7, strokeW + 5);
      const innerCut = Math.max(5, cut - 3);
      const innerPts = `${innerCut + inset * 0.4},${inset} ${widget.width - innerCut - inset * 0.4},${inset} ${widget.width - inset},${innerCut + inset * 0.4} ${widget.width - inset},${widget.height - innerCut - inset * 0.4} ${widget.width - innerCut - inset * 0.4},${widget.height - inset} ${innerCut + inset * 0.4},${widget.height - inset} ${inset},${widget.height - innerCut - inset * 0.4} ${inset},${innerCut + inset * 0.4}`;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            filter: glowSize > 0 ? `drop-shadow(0 0 ${glowSize}px ${glowColor || bCol}AA)` : undefined,
          }}
          className="relative select-none"
        >
          <svg
            viewBox={`0 0 ${widget.width} ${widget.height}`}
            preserveAspectRatio="none"
            className="w-full h-full block"
          >
            <polygon
              points={outerPts}
              fill={bgCol}
              stroke={bCol}
              strokeWidth={strokeW}
            />
            {showAccent && (
              <polygon
                points={innerPts}
                fill="none"
                stroke={glowColor || bCol}
                strokeOpacity="0.55"
                strokeWidth="1.2"
              />
            )}
          </svg>
          {renderCornerFasteners(fasteners)}
        </div>
      );
    }

    if (boxStyle === 'angled_header') {
      const cut = Math.max(6, Math.min(Math.floor(widget.height * 0.6), chamferPx));
      const strokeW = Math.max(1, bWidth || 1.5);
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            filter: glowSize > 0 ? `drop-shadow(0 0 ${glowSize}px ${glowColor || bCol}AA)` : undefined,
          }}
          className="relative select-none"
        >
          <svg
            viewBox={`0 0 ${widget.width} ${widget.height}`}
            preserveAspectRatio="none"
            className="w-full h-full block"
          >
            <polygon
              points={`${cut},2 ${widget.width - 2},2 ${widget.width - cut},${widget.height - 2} 2,${widget.height - 2}`}
              fill={bgCol}
              stroke={bCol}
              strokeWidth={strokeW}
            />
            {showAccent && (
              <line
                x1={cut + 6}
                y1="5"
                x2={widget.width - 8}
                y2="5"
                stroke={glowColor || bCol}
                strokeWidth="2"
                strokeOpacity="0.85"
              />
            )}
          </svg>
          {renderCornerFasteners(fasteners)}
        </div>
      );
    }

    if (boxStyle === 'double_rim_led') {
      const outerStroke = Math.max(1, bWidth || 2);
      const ledColor = widget.borderGlowColor || bCol;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            backgroundColor: bgCol,
            borderRadius: `${widget.borderRadius}px`,
            border: `${outerStroke}px solid ${bCol}`,
            boxShadow: glowSize > 0 ? `0 0 ${glowSize}px ${ledColor}88` : undefined,
          }}
          className="relative select-none"
        >
          <div
            className="pointer-events-none absolute inset-1.5"
            style={{
              borderRadius: `${Math.max(2, widget.borderRadius - 4)}px`,
              border: `1.5px solid ${ledColor}`,
              boxShadow: `0 0 ${Math.max(6, glowSize || 8)}px ${ledColor}AA, inset 0 0 ${Math.max(4, Math.round((glowSize || 8) * 0.6))}px ${ledColor}44`,
            }}
          />
          {showAccent && (
            <>
              <div className="pointer-events-none absolute top-0 left-6 right-6 h-[2px]" style={{ backgroundColor: ledColor, opacity: 0.9 }} />
              <div className="pointer-events-none absolute bottom-0 left-6 right-6 h-[2px]" style={{ backgroundColor: ledColor, opacity: 0.9 }} />
            </>
          )}
          {renderCornerFasteners(fasteners)}
        </div>
      );
    }

    if (boxStyle === 'neon_rail') {
      const railCol =
        widget.borderGlowColor ||
        (widget.borderColor && widget.borderColor !== 'transparent'
          ? widget.borderColor
          : widget.accentColor);
      const isVertical = widget.height > widget.width;
      const gSize = Math.max(6, glowSize || 14);
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            borderRadius: '999px',
            backgroundColor: railCol,
            backgroundImage: isVertical
              ? 'linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.6) 50%, transparent 100%)'
              : 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.6) 50%, transparent 100%)',
            boxShadow: `0 0 ${gSize}px ${railCol}, 0 0 ${Math.round(gSize * 1.9)}px ${railCol}AA`,
          }}
          className="select-none"
        />
      );
    }

    if (boxStyle === 'divider_line') {
      const lineCol =
        widget.borderColor && widget.borderColor !== 'transparent'
          ? widget.borderColor
          : '#333944';
      const isVertical = widget.height > widget.width;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            borderRadius: `${widget.borderRadius}px`,
            backgroundColor: lineCol,
            backgroundImage: isVertical
              ? 'linear-gradient(90deg, rgba(255,255,255,0.22) 0%, transparent 45%, rgba(0,0,0,0.6) 100%)'
              : 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, transparent 45%, rgba(0,0,0,0.6) 100%)',
            boxShadow: glowSize > 0 ? `0 0 ${glowSize}px ${glowColor}BB` : undefined,
          }}
          className="select-none"
        />
      );
    }

    if (boxStyle === 'dial_bezel') {
      const bezelGradId = `bezel-ring-${safeId}`;
      const dishGradId = `dial-dish-${safeId}`;
      const isTransparent = !widget.backgroundColor || widget.backgroundColor === 'transparent';
      const dishBg =
        widget.backgroundColor && widget.backgroundColor !== 'transparent'
          ? widget.backgroundColor
          : '#200507';
      const rimGlow =
        widget.borderColor && widget.borderColor !== 'transparent'
          ? widget.borderColor
          : widget.accentColor;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            filter:
              glowSize > 0 ? `drop-shadow(0 0 ${glowSize}px ${glowColor || rimGlow}AA)` : undefined,
          }}
          className="relative select-none"
        >
          <svg viewBox="0 0 200 200" className="w-full h-full block">
            <defs>
              <linearGradient id={bezelGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#646A78" />
                <stop offset="28%" stopColor="#2A2E38" />
                <stop offset="55%" stopColor="#4B5260" />
                <stop offset="85%" stopColor="#16191F" />
                <stop offset="100%" stopColor="#3B414D" />
              </linearGradient>
              <radialGradient id={dishGradId} cx="50%" cy="46%" r="54%">
                <stop offset="0%" stopColor={isTransparent ? 'transparent' : dishBg} />
                <stop offset="75%" stopColor={isTransparent ? 'transparent' : '#0C0304'} />
                <stop offset="100%" stopColor={isTransparent ? 'transparent' : '#050203'} />
              </radialGradient>
            </defs>
            {/* Outer dark recess groove */}
            <circle cx="100" cy="100" r="98" fill={isTransparent ? 'transparent' : '#07080B'} />
            {/* Metallic outer bevel ring */}
            <circle
              cx="100"
              cy="100"
              r="92"
              fill="none"
              stroke={`url(#${bezelGradId})`}
              strokeWidth="12"
            />
            {/* Inner specular highlight ring */}
            <circle
              cx="100"
              cy="100"
              r="85"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.2"
            />
            {/* Inner recessed dial dish */}
            <circle
              cx="100"
              cy="100"
              r="82"
              fill={isTransparent ? 'transparent' : `url(#${dishGradId})`}
              stroke={rimGlow}
              strokeWidth={Math.max(1, bWidth || 1.5)}
              strokeOpacity="0.65"
            />
            {/* Subtle top glass reflection arc */}
            {showAccent && (
              <path
                d="M 42 74 A 66 66 0 0 1 158 74"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="6"
                strokeLinecap="round"
              />
            )}
          </svg>
        </div>
      );
    }

    if (boxStyle === 'chamfer') {
      const cut = chamferPx;
      const sheenId = `chamfer-sheen-${safeId}`;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            opacity: widget.opacity,
            filter:
              glowSize > 0
                ? `drop-shadow(0 0 ${glowSize}px ${glowColor || bCol})`
                : undefined,
          }}
          className="relative select-none"
        >
          <svg
            viewBox={`0 0 ${widget.width} ${widget.height}`}
            preserveAspectRatio="none"
            className="w-full h-full block"
          >
            <defs>
              <linearGradient id={sheenId} x1="0%" y1="0%" x2="80%" y2="85%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.10)" />
                <stop offset="45%" stopColor="rgba(255,255,255,0.03)" />
                <stop offset="46%" stopColor="rgba(0,0,0,0)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0)" />
              </linearGradient>
            </defs>
            <polygon
              points={`${cut},2 ${widget.width - cut},2 ${widget.width - 2},${cut} ${widget.width - 2},${widget.height - cut} ${widget.width - cut},${widget.height - 2} ${cut},${widget.height - 2} 2,${widget.height - cut} 2,${cut}`}
              fill={bgCol}
              stroke={bCol}
              strokeWidth={Math.max(1.5, bWidth || 2)}
            />
            {showAccent && (
              <polygon
                points={`${cut},2 ${widget.width - cut},2 ${widget.width - 2},${cut} ${widget.width - 2},${widget.height - cut} ${widget.width - cut},${widget.height - 2} ${cut},${widget.height - 2} 2,${widget.height - cut} 2,${cut}`}
                fill={`url(#${sheenId})`}
              />
            )}
          </svg>
          {renderCornerFasteners(fasteners)}
        </div>
      );
    }

    return (
      <div
        style={{
          ...containerStyle,
          backgroundColor: bgCol,
          borderColor: bCol,
          borderWidth: `${Math.max(1, bWidth || 2)}px`,
          borderStyle: 'solid',
          backgroundImage:
            boxStyle === 'glass'
              ? 'linear-gradient(135deg, rgba(255,255,255,0.07) 0%, transparent 52%)'
              : boxStyle === 'bezel'
                ? 'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(18,20,26,0.9) 45%, rgba(0,0,0,0.65) 100%)'
                : undefined,
          boxShadow:
            boxStyle === 'bezel'
              ? `${glowSize > 0 ? `0 0 ${glowSize}px ${glowColor}77, ` : ''}inset 0 2px 4px rgba(255,255,255,0.12), inset 0 -4px 10px rgba(0,0,0,0.75)`
              : containerStyle.boxShadow,
        }}
        className="relative select-none"
      >
        {renderCornerFasteners(fasteners)}
      </div>
    );
  }

  if (widget.type === 'label_plate') {
    const bCol =
      widget.borderColor && widget.borderColor !== 'transparent'
        ? widget.borderColor
        : widget.accentColor;
    const bgCol =
      widget.backgroundColor && widget.backgroundColor !== 'transparent'
        ? widget.backgroundColor
        : 'transparent';
    const cut = Math.min(14, Math.round(widget.height * 0.32));

    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          opacity: widget.opacity,
          fontFamily: fontCss,
          filter:
            glowSize > 0 ? `drop-shadow(0 0 ${glowSize}px ${glowColor || bCol}AA)` : undefined,
        }}
        className="relative flex items-center justify-center select-none"
      >
        <svg
          viewBox={`0 0 ${widget.width} ${widget.height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full block"
        >
          <polygon
            points={`${cut},2 ${widget.width - cut},2 ${widget.width - 2},${cut} ${widget.width - 2},${widget.height - cut} ${widget.width - cut},${widget.height - 2} ${cut},${widget.height - 2} 2,${widget.height - cut} 2,${cut}`}
            fill={bgCol}
            stroke={bCol}
            strokeWidth={Math.max(1, bWidth || 1.5)}
          />
          <line
            x1={cut + 4}
            y1="4"
            x2={widget.width - cut - 4}
            y2="4"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
          />
        </svg>
        <span
          className="relative z-10 uppercase truncate px-4"
          style={{
            color: widget.textColor,
            fontSize: `${widget.fontSize}px`,
            fontWeight: Number(widget.fontWeight),
            letterSpacing: '0.1em',
            textAlign: widget.textAlign,
            width: '100%',
            textShadow: glowSize > 0 ? `0 0 ${Math.max(4, glowSize)}px ${glowColor || widget.textColor}` : undefined,
          }}
        >
          {widget.staticText || widget.name}
        </span>
      </div>
    );
  }

  if (widget.type === 'hardware_icon') {
    return (
      <div
        style={containerStyle}
        className="flex items-center justify-center p-2 select-none"
      >
        <HardwareIconSvg
          name={widget.iconName ?? 'cpu'}
          color={widget.accentColor || '#EF4444'}
          glowColor={glowColor}
          glowSize={glowSize}
        />
      </div>
    );
  }

  if (widget.type === 'text_label') {
    return (
      <div
        style={{
          ...containerStyle,
          display: 'flex',
          alignItems: 'center',
          justifyContent:
            widget.textAlign === 'left'
              ? 'flex-start'
              : widget.textAlign === 'right'
                ? 'flex-end'
                : 'center',
          padding: '8px 14px',
          color: widget.textColor,
          fontSize: `${widget.fontSize}px`,
          fontWeight: Number(widget.fontWeight),
          letterSpacing: '0.04em',
        }}
      >
        <span className="truncate">{widget.staticText || widget.name}</span>
      </div>
    );
  }

  if (widget.type === 'image') {
    return (
      <div style={containerStyle} className="flex items-center justify-center">
        {widget.imageUrl ? (
          <img
            src={widget.imageUrl}
            alt={widget.name}
            referrerPolicy="no-referrer"
            className="w-full h-full pointer-events-none select-none"
            style={{ objectFit: widget.imageFit ?? 'contain' }}
          />
        ) : (
          <div className="w-full h-full border border-dashed border-slate-600 flex items-center justify-center text-slate-400 text-xs">
            No Image Loaded
          </div>
        )}
      </div>
    );
  }

  const telemetryWidgetTypes = [
    'custom_gauge', 'radial_gauge', 'multi_ring', 'fan_rotor', 'dot_matrix',
    'sensor_histogram', 'sensor_value', 'sensor_bar', 'sensor_graph', 'drive_block',
  ];
  if (telemetryWidgetTypes.includes(widget.type)) {
    const requiredSensorIds = [
      widget.sensorId,
      ...(widget.type === 'multi_ring' ? [widget.secondarySensorId, widget.tertiarySensorId] : []),
    ].filter((sensorId): sensorId is string => Boolean(sensorId));
    const missingSensor = !widget.sensorId || requiredSensorIds.some((sensorId) => !telemetry.readings[sensorId]);
    if (missingSensor) {
      return (
        <div style={{ ...containerStyle, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', padding: 10, color: widget.labelColor, textAlign: 'center' }}>
          <span className="truncate max-w-full" style={{ fontSize: Math.max(11, Math.round(widget.fontSize * 0.4)) }}>{label}</span>
          <span className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">
            {widget.sensorId ? 'Live sensor unavailable' : 'Bind a live sensor'}
          </span>
        </div>
      );
    }
  }

  if (widget.type === 'custom_gauge') {
    const pack = widget.gaugePackId ? gaugePacksMap[widget.gaugePackId] : undefined;
    const totalFrames = pack?.frames.length ?? 0;
    const frameIndex =
      totalFrames > 0 ? Math.min(totalFrames - 1, Math.max(0, Math.round(clampedPct * (totalFrames - 1)))) : 0;
    const frameSrc = totalFrames > 0 ? pack!.frames[frameIndex] : null;

    return (
      <div style={containerStyle} className="relative flex items-center justify-center select-none">
        {frameSrc ? (
          <img
            src={frameSrc}
            alt={`${widget.name} state ${frameIndex}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        ) : (
          <div className="w-full h-full rounded-full border-2 border-dashed border-slate-700 flex items-center justify-center text-xs text-slate-400">
            Assign 100-State Gauge
          </div>
        )}

        {(widget.showValueOverlay ?? true) && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
            style={{ transform: `translateY(${widget.overlayOffsetY ?? 0}px)` }}
          >
            {widget.showLabel && (
              <span
                className="uppercase tracking-wider leading-none mb-1"
                style={{
                  color: widget.labelColor,
                  fontSize: `${Math.max(11, Math.round(widget.fontSize * 0.28))}px`,
                }}
              >
                {label}
              </span>
            )}
            <div className="flex items-baseline justify-center tabular-nums leading-none">
              <span
                style={{
                  color: activeTextColor,
                  fontSize: `${widget.fontSize}px`,
                  fontWeight: Number(widget.fontWeight),
                  textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                }}
              >
                {formattedVal}
              </span>
              {widget.showUnit && unit && (
                <span
                  className="ml-1"
                  style={{
                    color: widget.labelColor,
                    fontSize: `${Math.max(12, Math.round(widget.fontSize * 0.42))}px`,
                    fontWeight: 600,
                  }}
                >
                  {unit}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (widget.type === 'radial_gauge') {
    const startDeg = widget.startAngle ?? 135;
    const endDeg = widget.endAngle ?? 405;
    const sweepDeg = Math.max(30, endDeg - startDeg);
    const strokeW = widget.strokeWidth ?? 10;
    const isSemi = startDeg === 180 && endDeg === 360;
    const r = 80;
    const cx = 100;
    const cy = isSemi ? 132 : 100;
    const viewBox = isSemi ? '0 0 200 160' : '0 0 200 200';
    const indicator = widget.gaugeIndicator ?? 'solid';
    const segCount = widget.segmentCount ?? 20;
    const safeId = widget.id.replace(/[^a-zA-Z0-9_-]/g, '');

    const activeArcColor = widget.useTrafficLight
      ? clampedPct * 100 >= 86
        ? '#EF4444'
        : clampedPct * 100 >= 61
          ? '#F59E0B'
          : '#10B981'
      : statusColor;

    const polar = (deg: number, radVal: number) => {
      const rad = (deg * Math.PI) / 180;
      return {
        x: cx + radVal * Math.cos(rad),
        y: cy + radVal * Math.sin(rad),
      };
    };

    const pStart = polar(startDeg, r);
    const pEnd = polar(startDeg + sweepDeg, r);
    const activeDeg = startDeg + clampedPct * sweepDeg;
    const pActive = polar(activeDeg, r);
    const largeTrack = sweepDeg > 180 ? 1 : 0;
    const largeActive = clampedPct * sweepDeg > 180 ? 1 : 0;

    const secId = widget.secondarySensorId;
    const secPct = secId ? getPctForSensor(secId, telemetry) : null;
    const secDeg = secPct !== null ? startDeg + secPct * sweepDeg : null;
    const secNeedleTip = secDeg !== null ? polar(secDeg, 60) : null;

    const tickLines: React.ReactNode[] = [];
    if (widget.showTicks ?? true) {
      const count = 20;
      for (let i = 0; i <= count; i++) {
        if (sweepDeg >= 355 && i === count) continue;
        const d = startDeg + (i / count) * sweepDeg;
        const major = i % 5 === 0;
        const inner = polar(d, major ? 61 : 65);
        const outer = polar(d, 70);
        tickLines.push(
          <line
            key={i}
            x1={inner.x}
            y1={inner.y}
            x2={outer.x}
            y2={outer.y}
            stroke="#94A3B8"
            strokeOpacity={major ? 0.65 : 0.28}
            strokeWidth={major ? 1.8 : 1}
          />
        );
      }
    }

    const segmentLines: React.ReactNode[] = [];
    if (indicator === 'segmented') {
      const activeSegs = Math.round(clampedPct * segCount);
      const divisor = sweepDeg >= 355 ? segCount : Math.max(1, segCount - 1);
      const segW = segCount >= 100 ? 1.5 : segCount === 20 ? 5 : 9;
      for (let i = 0; i < segCount; i++) {
        const d = startDeg + (i / divisor) * sweepDeg;
        const p1 = polar(d, segCount >= 100 ? 74 : 71);
        const p2 = polar(d, 87);
        const segPct = (i + 1) / segCount;
        const segCol = widget.useTrafficLight
          ? segPct * 100 >= 86
            ? '#EF4444'
            : segPct * 100 >= 61
              ? '#F59E0B'
              : '#10B981'
          : activeArcColor;
        const on = i < activeSegs || (clampedPct > 0.005 && i === 0);
        segmentLines.push(
          <line
            key={i}
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={on ? segCol : '#1E293B'}
            strokeOpacity={on ? 0.96 : 0.55}
            strokeWidth={segW}
            strokeLinecap="round"
          />
        );
      }
    }

    const needleTip = polar(activeDeg, 69);
    const needleTail = polar(activeDeg + 180, 14);
    const needleL = polar(activeDeg - 90, 3.6);
    const needleR = polar(activeDeg + 90, 3.6);

    const hasTarget =
      typeof widget.targetMarkerPct === 'number' &&
      widget.targetMarkerPct >= 0 &&
      widget.targetMarkerPct <= 100;
    const tDeg = hasTarget ? startDeg + (widget.targetMarkerPct! / 100) * sweepDeg : 0;
    const tIn = hasTarget ? polar(tDeg, r - 8) : null;
    const tOut = hasTarget ? polar(tDeg, r + 9) : null;

    return (
      <div style={containerStyle} className="relative flex items-center justify-center select-none">
        <svg viewBox={viewBox} className="w-full h-full">
          <defs>
            <linearGradient id={`rad-grad-${safeId}`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="60%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#EF4444" />
            </linearGradient>
          </defs>
          {tickLines}

          {indicator === 'segmented' ? (
            segmentLines
          ) : (
            <>
              <path
                d={`M ${pStart.x} ${pStart.y} A ${r} ${r} 0 ${largeTrack} 1 ${pEnd.x} ${pEnd.y}`}
                fill="none"
                stroke="#1E293B"
                strokeWidth={strokeW}
                strokeLinecap="round"
              />
              {clampedPct > 0.005 && (indicator === 'solid' || indicator === 'gradient' || indicator === 'needle') && (
                <path
                  d={`M ${pStart.x} ${pStart.y} A ${r} ${r} 0 ${largeActive} 1 ${pActive.x} ${pActive.y}`}
                  fill="none"
                  stroke={indicator === 'gradient' ? `url(#rad-grad-${safeId})` : activeArcColor}
                  strokeOpacity={indicator === 'needle' ? 0.25 : 1}
                  strokeWidth={strokeW}
                  strokeLinecap="round"
                />
              )}
              {indicator === 'dot' && (
                <circle
                  cx={pActive.x}
                  cy={pActive.y}
                  r={Math.max(6, strokeW * 0.8)}
                  fill={activeArcColor}
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                />
              )}
              {indicator === 'needle' && (
                <>
                  <polygon
                    points={`${needleTip.x},${needleTip.y} ${needleL.x},${needleL.y} ${needleTail.x},${needleTail.y} ${needleR.x},${needleR.y}`}
                    fill={activeArcColor}
                  />
                  <circle cx={cx} cy={cy} r="7.5" fill="#1E293B" stroke={activeArcColor} strokeWidth="2" />
                </>
              )}
            </>
          )}

          {hasTarget && tIn && tOut && (
            <>
              <line
                x1={tIn.x}
                y1={tIn.y}
                x2={tOut.x}
                y2={tOut.y}
                stroke="#F59E0B"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx={tOut.x} cy={tOut.y} r="3" fill="#F59E0B" />
            </>
          )}

          {widget.showScaleLabels && (
            <>
              {[
                { lbl: '0', deg: startDeg },
                { lbl: '50', deg: startDeg + sweepDeg * 0.5 },
                ...(sweepDeg >= 355 ? [] : [{ lbl: '100', deg: startDeg + sweepDeg }]),
              ].map((s) => {
                const lp = polar(s.deg, 50);
                return (
                  <text
                    key={s.lbl}
                    x={lp.x}
                    y={lp.y + 3}
                    fill="#94A3B8"
                    fontFamily="monospace"
                    fontSize="9"
                    textAnchor="middle"
                  >
                    {s.lbl}
                  </text>
                );
              })}
            </>
          )}

          {secNeedleTip && (
            <line
              x1={cx}
              y1={cy}
              x2={secNeedleTip.x}
              y2={secNeedleTip.y}
              stroke="#06B6D4"
              strokeWidth="3"
              strokeLinecap="round"
              strokeOpacity="0.85"
            />
          )}
        </svg>

        <div
          className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
          style={{ paddingTop: isSemi ? '26%' : undefined }}
        >
          {widget.showLabel && (
            <span
              className="uppercase tracking-wider mb-1"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(10, Math.round(widget.fontSize * 0.34))}px`,
              }}
            >
              {label}
            </span>
          )}
          <div className="flex items-baseline tabular-nums leading-none">
            <span
              style={{
                color: widget.useTrafficLight ? activeArcColor : activeTextColor,
                fontSize: `${widget.fontSize}px`,
                fontWeight: Number(widget.fontWeight),
              }}
            >
              {formattedVal}
            </span>
            {widget.showUnit && unit && (
              <span
                className="ml-1"
                style={{
                  color: widget.labelColor,
                  fontSize: `${Math.max(11, Math.round(widget.fontSize * 0.42))}px`,
                }}
              >
                {unit}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (widget.type === 'multi_ring') {
    const p1 = clampedPct;
    const p2 = widget.secondarySensorId ? getPctForSensor(widget.secondarySensorId, telemetry) : null;
    const p3 = widget.tertiarySensorId ? getPctForSensor(widget.tertiarySensorId, telemetry) : null;
    const cx = 100;
    const cy = 100;

    const polar = (deg: number, radVal: number) => {
      const rad = (deg * Math.PI) / 180;
      return { x: cx + radVal * Math.cos(rad), y: cy + radVal * Math.sin(rad) };
    };

    const rings = [
      { r: 84, p: p1, color: statusColor },
      ...(p2 === null ? [] : [{ r: 69, p: p2, color: '#F59E0B' }]),
      ...(p3 === null ? [] : [{ r: 54, p: p3, color: '#06B6D4' }]),
    ];

    return (
      <div style={containerStyle} className="relative flex items-center justify-center select-none">
        <svg viewBox="0 0 200 200" className="w-full h-full">
          {rings.map((ring, idx) => {
            const start = polar(-90, ring.r);
            const end = polar(-90 + ring.p * 359.5, ring.r);
            const large = ring.p > 0.5 ? 1 : 0;
            return (
              <g key={idx}>
                <circle cx={cx} cy={cy} r={ring.r} fill="none" stroke="#1E293B" strokeWidth="10" />
                {ring.p > 0.005 && (
                  <path
                    d={`M ${start.x} ${start.y} A ${ring.r} ${ring.r} 0 ${large} 1 ${end.x} ${end.y}`}
                    fill="none"
                    stroke={ring.color}
                    strokeWidth="10"
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          {widget.showLabel && (
            <span
              className="uppercase tracking-wider mb-0.5"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(10, Math.round(widget.fontSize * 0.3))}px`,
              }}
            >
              {label}
            </span>
          )}
          <div className="flex items-baseline tabular-nums leading-none">
            <span
              style={{
                color: activeTextColor,
                fontSize: `${Math.round(widget.fontSize * 0.78)}px`,
                fontWeight: 700,
              }}
            >
              {formattedVal}
            </span>
            {widget.showUnit && unit && (
              <span
                className="ml-0.5"
                style={{
                  color: widget.labelColor,
                  fontSize: `${Math.max(10, Math.round(widget.fontSize * 0.34))}px`,
                }}
              >
                {unit}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (widget.type === 'fan_rotor') {
    const rpmNormalized = clampedPct;
    const spinDurationSec = rpmNormalized > 0.02 ? Math.max(0.18, 2.2 - rpmNormalized * 1.95) : 0;

    return (
      <div style={containerStyle} className="flex flex-col items-center justify-center p-2 select-none">
        <div className="relative flex-1 w-full flex items-center justify-center min-h-0">
          <svg viewBox="0 0 120 120" className="w-full h-full max-h-[82%]">
            <circle cx="60" cy="60" r="54" fill={widget.backgroundColor === 'transparent' ? 'transparent' : '#0B0F17'} stroke="#334155" strokeWidth="2.5" />
            <g
              style={{
                transformOrigin: '60px 60px',
                animation: spinDurationSec > 0 ? `spin ${spinDurationSec.toFixed(2)}s linear infinite` : 'none',
              }}
            >
              {[0, 51.4, 102.8, 154.2, 205.7, 257.1, 308.5].map((deg, idx) => (
                <path
                  key={idx}
                  d="M 60 60 C 52 40, 44 22, 62 12 C 74 18, 70 40, 60 60 Z"
                  fill={statusColor}
                  fillOpacity="0.82"
                  transform={`rotate(${deg} 60 60)`}
                />
              ))}
              <circle cx="60" cy="60" r="14" fill={widget.backgroundColor === 'transparent' ? 'transparent' : '#1E293B'} stroke="#94A3B8" strokeWidth="2" />
            </g>
          </svg>
        </div>
        <div className="text-center leading-tight pt-1">
          {widget.showLabel && (
            <div
              className="uppercase tracking-wider truncate"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(10, Math.round(widget.fontSize * 0.34))}px`,
              }}
            >
              {label}
            </div>
          )}
          <div
            className="tabular-nums font-bold"
            style={{
              color: activeTextColor,
              fontSize: `${Math.max(14, Math.round(widget.fontSize * 0.65))}px`,
            }}
          >
            {formattedVal} {widget.showUnit ? unit : ''}
          </div>
        </div>
      </div>
    );
  }

  if (widget.type === 'dot_matrix') {
    const cols = 10;
    const rows = 6;
    const total = cols * rows;
    const activeCells = Math.round(clampedPct * total);
    return (
      <div style={containerStyle} className="flex flex-col p-3 select-none">
        {widget.showLabel && (
          <div className="flex items-baseline justify-between mb-2">
            <span
              className="uppercase tracking-wider truncate"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(10, Math.round(widget.fontSize * 0.36))}px`,
                fontWeight: 600,
              }}
            >
              {label}
            </span>
            <span
              className="tabular-nums font-bold"
              style={{
                color: activeTextColor,
                fontSize: `${Math.max(13, Math.round(widget.fontSize * 0.5))}px`,
              }}
            >
              {formattedVal}
              {widget.showUnit ? unit : ''}
            </span>
          </div>
        )}
        <div
          className="flex-1 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: total }).map((_, idx) => {
            const on = idx < activeCells;
            const cellColor =
              idx >= total * 0.82
                ? widget.criticalColor
                : idx >= total * 0.6
                  ? widget.warningColor
                  : widget.accentColor;
            return (
              <div
                key={idx}
                className="rounded-[2px]"
                style={{
                  backgroundColor: on ? cellColor : '#1E293B',
                  opacity: on ? 0.95 : 0.35,
                }}
              />
            );
          })}
        </div>
      </div>
    );
  }

  if (widget.type === 'sensor_histogram') {
    const history = reading?.history ?? [rawValue];
    const span = Math.max(1, maxVal - minVal);
    return (
      <div style={containerStyle} className="flex flex-col p-3 select-none">
        {widget.showLabel && (
          <div className="flex items-baseline justify-between mb-1.5">
            <span
              className="uppercase tracking-wider truncate"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(11, Math.round(widget.fontSize * 0.38))}px`,
                fontWeight: 600,
              }}
            >
              {label}
            </span>
            <span
              className="tabular-nums"
              style={{
                color: activeTextColor,
                fontSize: `${Math.max(14, Math.round(widget.fontSize * 0.52))}px`,
                fontWeight: 700,
              }}
            >
              {formattedVal}
              {widget.showUnit && unit ? ` ${unit}` : ''}
            </span>
          </div>
        )}
        <div className="flex-1 min-h-0 flex items-end gap-[2px]">
          {history.map((val, idx) => {
            const norm = Math.max(0.04, Math.min(1, (val - minVal) / span));
            const barCol =
              norm >= 0.85
                ? widget.criticalColor
                : norm >= 0.68
                  ? widget.warningColor
                  : widget.accentColor;
            return (
              <div
                key={idx}
                className="flex-1 rounded-t-[1px]"
                style={{
                  height: `${Math.round(norm * 100)}%`,
                  backgroundColor: barCol,
                  opacity: 0.45 + (idx / Math.max(1, history.length)) * 0.55,
                }}
              />
            );
          })}
        </div>
      </div>
    );
  }

  if (widget.type === 'sensor_value') {
    const justify =
      widget.textAlign === 'left'
        ? 'items-start text-left'
        : widget.textAlign === 'right'
          ? 'items-end text-right'
          : 'items-center text-center';
    const isSevenSeg = widget.digitalStyle === 'seven-segment';

    return (
      <div
        style={{
          ...containerStyle,
          fontFamily: isSevenSeg ? 'var(--font-mono)' : fontCss,
        }}
        className={`flex flex-col justify-center px-3 py-2 select-none ${justify}`}
      >
        {widget.showLabel && (
          <span
            className="uppercase tracking-wider leading-tight truncate max-w-full mb-1"
            style={{
              color: widget.labelColor,
              fontSize: `${Math.max(11, Math.round(widget.fontSize * 0.36))}px`,
            }}
          >
            {label}
          </span>
        )}
        <div className="flex items-baseline tabular-nums leading-none relative">
          <span
            style={{
              color: activeTextColor,
              fontSize: `${widget.fontSize}px`,
              fontWeight: Number(widget.fontWeight),
              letterSpacing: isSevenSeg ? '0.08em' : undefined,
              textShadow: isSevenSeg ? `0 0 14px ${activeTextColor}66` : undefined,
            }}
          >
            {formattedVal}
          </span>
          {widget.showUnit && unit && (
            <span
              className="ml-1.5"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(12, Math.round(widget.fontSize * 0.45))}px`,
                fontWeight: 600,
              }}
            >
              {unit}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (widget.type === 'sensor_bar') {
    const isVertical = widget.barOrientation === 'vertical';
    const pctDisplay = Math.round(clampedPct * 100);

    if (isVertical) {
      return (
        <div
          style={containerStyle}
          className="flex flex-col items-center justify-between p-3 select-none"
        >
          <span
            className="tabular-nums leading-none"
            style={{
              color: activeTextColor,
              fontSize: `${Math.max(14, Math.round(widget.fontSize * 0.72))}px`,
              fontWeight: Number(widget.fontWeight),
            }}
          >
            {formattedVal}
            {widget.showUnit ? unit : ''}
          </span>
          <div className="flex-1 w-4 my-2 rounded-sm overflow-hidden flex flex-col justify-end border border-slate-800" style={{ backgroundColor: widget.backgroundColor === 'transparent' ? 'transparent' : 'rgba(15,23,42,0.9)' }}>
            <div
              style={{
                height: `${pctDisplay}%`,
                backgroundColor: statusColor,
              }}
            />
          </div>
          {widget.showLabel && (
            <span
              className="uppercase tracking-wider truncate max-w-full"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(10, Math.round(widget.fontSize * 0.36))}px`,
              }}
            >
              {label}
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        style={containerStyle}
        className="flex flex-col justify-center px-3.5 py-2 select-none"
      >
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          {widget.showLabel ? (
            <span
              className="uppercase tracking-wider truncate"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(11, Math.round(widget.fontSize * 0.44))}px`,
                fontWeight: 600,
              }}
            >
              {label}
            </span>
          ) : (
            <span />
          )}
          <div className="flex items-baseline tabular-nums leading-none shrink-0">
            <span
              style={{
                color: activeTextColor,
                fontSize: `${widget.fontSize}px`,
                fontWeight: Number(widget.fontWeight),
              }}
            >
              {formattedVal}
            </span>
            {widget.showUnit && unit && (
              <span
                className="ml-1"
                style={{
                  color: widget.labelColor,
                  fontSize: `${Math.max(11, Math.round(widget.fontSize * 0.48))}px`,
                }}
              >
                {unit}
              </span>
            )}
          </div>
        </div>
        <div className="w-full h-3 rounded-sm overflow-hidden border border-white/10" style={{ backgroundColor: widget.backgroundColor === 'transparent' ? 'transparent' : 'rgba(0,0,0,0.6)' }}>
          <div
            className="h-full transition-[width] duration-150"
            style={{
              width: `${pctDisplay}%`,
              backgroundColor: statusColor,
            }}
          />
        </div>
      </div>
    );
  }

  if (widget.type === 'sensor_graph') {
    const duration = widget.graphDurationSeconds ?? 60;
    const smoothing = widget.graphSmoothing ?? 1;
    const cutoff = Date.now() - duration * 1000;
    const timedHistory = (reading?.historyPoints ?? []).filter((point) => point.timestamp >= cutoff);
    const sourceHistory = timedHistory.length > 0
      ? timedHistory
      : [{ value: rawValue, timestamp: reading?.updatedAt ?? telemetry.timestamp }];
    const history = sourceHistory.map((point, index) => ({
      timestamp: point.timestamp,
      value: convertValue(smoothing === 1
        ? point.value
        : sourceHistory.slice(Math.max(0, index - smoothing + 1), index + 1)
          .reduce((sum, sample) => sum + sample.value, 0) / Math.min(index + 1, smoothing)),
    }));
    const orientation = widget.graphOrientation ?? 'horizontal';
    const style = widget.graphStyle ?? 'area';
    const vertical = orientation === 'vertical';
    const w = 400;
    const h = 140;
    const padY = 8;
    const span = Math.max(1, maxVal - minVal);
    const valuePct = (value: number) => Math.max(0, Math.min(1, (value - minVal) / span));
    const valueY = (value: number) => h - padY - valuePct(value) * (h - padY * 2);
    const valueX = (value: number) => padY + valuePct(value) * (w - padY * 2);
    const comparisonSeries = [
      { sensorId: widget.secondarySensorId, color: widget.warningColor },
      { sensorId: widget.tertiarySensorId, color: widget.criticalColor },
    ].flatMap(({ sensorId, color }) => {
      if (!sensorId || sensorId === widget.sensorId) return [];
      const sensorDef = SENSOR_MAP[sensorId] ?? telemetry.discoveredSensors.find((item) => item.id === sensorId);
      const sensorReading = telemetry.readings[sensorId];
      if (!sensorDef || !sensorReading) return [{ sensorId, label: sensorDef?.shortLabel ?? sensorId, color, points: '' }];
      const samples = (sensorReading.historyPoints ?? [])
        .filter((point) => point.timestamp >= cutoff)
        .slice(-600);
      const points = samples.length > 0
        ? samples
        : [{ value: sensorReading.value, timestamp: sensorReading.updatedAt }];
      const range = Math.max(1, sensorDef.max - sensorDef.min);
      const smoothed = points.map((point, index) => ({
        timestamp: point.timestamp,
        value: points.slice(Math.max(0, index - smoothing + 1), index + 1)
          .reduce((sum, sample) => sum + sample.value, 0) / Math.min(index + 1, smoothing),
      }));
      const coordinates = smoothed.map((point) => {
        const timePct = Math.max(0, Math.min(1, (point.timestamp - cutoff) / (duration * 1000)));
        const sensorPct = Math.max(0, Math.min(1, (point.value - sensorDef.min) / range));
        const x = vertical ? padY + sensorPct * (w - padY * 2) : timePct * w;
        const y = vertical ? h - timePct * h : h - padY - sensorPct * (h - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      });
      return [{ sensorId, label: sensorDef.shortLabel, color, points: coordinates.join(' ') }];
    });
    const pts = history.map((point, idx) => {
      const timePct = Math.max(0, Math.min(1, (point.timestamp - cutoff) / (duration * 1000)));
      const x = vertical ? valueX(point.value) : timePct * w;
      const y = vertical ? h - timePct * h : valueY(point.value);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const polyline = pts.join(' ');
    const areaPath = pts.length > 0
      ? vertical ? `M 0,${h} L ${pts.join(' L ')} L 0,0 Z` : `M 0,${h - padY} L ${pts.join(' L ')} L ${w},${h - padY} Z`
      : '';
    const tickCount = widget.graphTickCount ?? 4;
    const gridLines = Array.from({ length: Math.max(1, tickCount - 1) }, (_, index) => (index + 1) / tickCount);
    const thresholdBands: Array<{ key: string; x: number; y: number; width: number; height: number; color: string }> = [];
    if (widget.graphShowThresholdBands && def && def.nominalCenter === undefined) {
      const addBand = (key: string, lowValue: number, highValue: number, color: string) => {
        const low = valuePct(convertValue(lowValue));
        const high = valuePct(convertValue(highValue));
        if (vertical) {
          thresholdBands.push({ key, x: padY + Math.min(low, high) * (w - padY * 2), y: 0, width: Math.abs(high - low) * (w - padY * 2), height: h, color });
        } else {
          const top = h - padY - Math.max(low, high) * (h - padY * 2);
          const bottom = h - padY - Math.min(low, high) * (h - padY * 2);
          thresholdBands.push({ key, x: 0, y: top, width: w, height: bottom - top, color });
        }
      };
      if (def.invertThreshold) {
        addBand('critical', widget.minVal ?? def.min, def.critThreshold, widget.criticalColor);
        addBand('warning', def.critThreshold, def.warnThreshold, widget.warningColor);
      } else {
        addBand('warning', def.warnThreshold, def.critThreshold, widget.warningColor);
        addBand('critical', def.critThreshold, widget.maxVal ?? def.max, widget.criticalColor);
      }
    }
    const barSlot = (vertical ? h : w) / Math.max(1, history.length);

    return (
      <div style={containerStyle} className="flex flex-col p-3 select-none">
        {widget.showLabel && (
          <div className="flex items-baseline justify-between mb-1.5">
            <span
              className="uppercase tracking-wider truncate"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(11, Math.round(widget.fontSize * 0.38))}px`,
                fontWeight: 600,
              }}
            >
              {label}
            </span>
            <span
              className="tabular-nums"
              style={{
                color: activeTextColor,
                fontSize: `${Math.max(14, Math.round(widget.fontSize * 0.52))}px`,
                fontWeight: 700,
              }}
            >
              {formattedVal}
              {widget.showUnit && unit ? ` ${unit}` : ''}
            </span>
          </div>
        )}
        <div className="flex-1 min-h-0 w-full relative">
          <svg
            viewBox={`0 0 ${w} ${h}`}
            preserveAspectRatio="none"
            className="w-full h-full"
            role="img"
            aria-label={`${label} history graph, ${style} style, ${orientation} orientation, last ${duration} seconds`}
          >
            {thresholdBands.map((band) => (
              <rect key={band.key} x={band.x} y={band.y} width={band.width} height={band.height} fill={band.color} fillOpacity="0.1" />
            ))}
            {(widget.graphShowGrid ?? true) && (
              <g stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="1">
                {gridLines.map((tick) => vertical
                  ? <line key={tick} x1={w * tick} y1="0" x2={w * tick} y2={h} />
                  : <line key={tick} x1="0" y1={h * tick} x2={w} y2={h * tick} />)}
              </g>
            )}
            {style === 'area' && areaPath && (
              <path
                d={areaPath}
                fill={statusColor}
                fillOpacity={widget.graphFillOpacity ?? 0.22}
              />
            )}
            {style === 'bar' && history.map((point, index) => {
              const timePct = (index + 0.5) / Math.max(1, history.length);
              if (vertical) {
                const y = h - (index + 1) * barSlot + barSlot * 0.14;
                const x = valueX(point.value);
                return <rect key={point.timestamp + index} x={padY} y={y} width={Math.max(0, x - padY)} height={Math.max(1, barSlot * 0.72)} fill={statusColor} rx="1" />;
              }
              const x = timePct * w - barSlot * 0.36;
              const y = valueY(point.value);
              return <rect key={point.timestamp + index} x={x} y={y} width={Math.max(1, barSlot * 0.72)} height={Math.max(0, h - padY - y)} fill={statusColor} rx="1" />;
            })}
            {style !== 'bar' && polyline && (
              <polyline
                fill="none"
                stroke={statusColor}
                strokeWidth="2.5"
                strokeLinejoin="round"
                points={polyline}
              />
            )}
            {comparisonSeries.filter((series) => series.points).map((series) => (
              <polyline
                key={series.sensorId}
                fill="none"
                stroke={series.color}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeDasharray="5 3"
                points={series.points}
              />
            ))}
          </svg>
          {comparisonSeries.length > 0 && (
            <div className="absolute top-1 right-1 flex flex-col items-end gap-0.5 pointer-events-none text-[8px] leading-tight" style={{ color: widget.labelColor }}>
              {comparisonSeries.map((series) => (
                <span key={series.sensorId} className="flex items-center gap-1 rounded px-1" style={{ backgroundColor: 'rgba(0,0,0,0.35)' }}>
                  <i className="inline-block w-2 h-0.5" style={{ backgroundColor: series.color }} />
                  {series.label}{series.points ? '' : ' · unavailable'}
                </span>
              ))}
              <span className="rounded px-1" style={{ backgroundColor: 'rgba(0,0,0,0.35)' }}>% of each sensor range</span>
            </div>
          )}
          {widget.graphShowAxisLabels && (
            <div className={`absolute ${vertical ? 'inset-y-0 left-0 flex-col' : 'inset-x-0 bottom-0 flex-row'} flex justify-between px-1 pointer-events-none text-[8px] leading-none`} style={{ color: widget.labelColor, opacity: 0.7 }}>
              <span>{vertical ? 'now' : `−${duration}s`}</span>
              <span>{vertical ? `−${duration}s` : 'now'}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (widget.type === 'drive_block') {
    const healthId = widget.sensorId.includes('nvme0')
      ? 'drive.nvme0_health'
      : widget.sensorId.includes('nvme1')
        ? 'drive.nvme1_health'
        : null;
    const healthVal = healthId ? telemetry.readings[healthId]?.value ?? 99 : 100;
    const smartLabel =
      reading?.status === 'critical'
        ? 'HOT'
        : reading?.status === 'warning'
          ? 'WARM'
          : 'HEALTHY';

    return (
      <div
        style={containerStyle}
        className="flex items-center justify-between gap-4 px-3 select-none"
      >
        <div className="min-w-0 flex-1">
          <div
            className="truncate uppercase tracking-wider"
            style={{
              color: widget.textColor,
              fontSize: `${Math.max(13, widget.fontSize * 0.78)}px`,
              fontWeight: 600,
            }}
          >
            {label}
          </div>
          <div
            className="tabular-nums mt-0.5 flex items-center gap-2"
            style={{
              color: widget.labelColor,
              fontSize: `${Math.max(11, widget.fontSize * 0.56)}px`,
            }}
          >
            <span>SMART {smartLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Wear {healthVal}%</span>
          </div>
        </div>

        <div className="w-32 h-2.5 bg-black/60 rounded-sm overflow-hidden border border-white/10 shrink-0">
          <div
            className="h-full"
            style={{
              width: `${Math.round(clampedPct * 100)}%`,
              backgroundColor: statusColor,
            }}
          />
        </div>

        <div className="tabular-nums shrink-0 text-right min-w-[78px]">
          <span
            style={{
              color: activeTextColor,
              fontSize: `${Math.max(18, widget.fontSize)}px`,
              fontWeight: 700,
            }}
          >
            {formattedVal}
          </span>
          {widget.showUnit && unit && (
            <span
              className="ml-1"
              style={{
                color: widget.labelColor,
                fontSize: `${Math.max(12, Math.round(widget.fontSize * 0.58))}px`,
              }}
            >
              {unit}
            </span>
          )}
        </div>
      </div>
    );
  }

  return null;
};
