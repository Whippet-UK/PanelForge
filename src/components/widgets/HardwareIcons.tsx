import React from 'react';
import { HardwareIconName } from '../../types/panel';

interface HardwareIconSvgProps {
  name: HardwareIconName;
  color: string;
  glowColor?: string;
  glowSize?: number;
}

export const HARDWARE_ICON_OPTIONS: Array<{ id: HardwareIconName; label: string }> = [
  { id: 'cpu', label: 'CPU Package' },
  { id: 'cpu-cores', label: 'CPU Cores Grid' },
  { id: 'gpu', label: 'GPU Card' },
  { id: 'droplet', label: 'AIO Liquid' },
  { id: 'fan', label: 'Cooling Fan' },
  { id: 'bolt-wave', label: 'Clock / Power Wave' },
  { id: 'ram', label: 'Memory / VRAM' },
  { id: 'nvme', label: 'NVMe / Storage' },
  { id: 'network', label: 'Network Down/Up' },
  { id: 'database', label: 'Network / DB Stack' },
  { id: 'gamepad', label: 'Games Drive' },
  { id: 'media-drive', label: 'Media Drive' },
  { id: 'stopwatch', label: 'FPS Stopwatch' },
  { id: 'thermometer', label: 'Thermometer' },
  { id: 'mobo', label: 'Motherboard / VRM' },
  { id: 'gauge', label: 'Dial Gauge' },
  { id: 'power', label: 'PSU Rail Bolt' },
];

export const HardwareIconSvg: React.FC<HardwareIconSvgProps> = ({
  name,
  color,
  glowColor,
  glowSize = 0,
}) => {
  const filterStyle =
    glowSize > 0
      ? `drop-shadow(0 0 ${Math.max(2, glowSize)}px ${glowColor || color})`
      : undefined;

  const common = {
    viewBox: '0 0 64 64',
    fill: 'none',
    stroke: color,
    strokeWidth: 2.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    style: { width: '100%', height: '100%', filter: filterStyle },
  };

  switch (name) {
    case 'cpu':
      return (
        <svg {...common}>
          <rect x="18" y="18" width="28" height="28" rx="3" />
          <rect x="25" y="25" width="14" height="14" rx="1.5" fill={color} fillOpacity="0.2" />
          {[22, 28, 36, 42].map((p) => (
            <g key={p}>
              <line x1={p} y1="10" x2={p} y2="18" />
              <line x1={p} y1="46" x2={p} y2="54" />
              <line x1="10" y1={p} x2="18" y2={p} />
              <line x1="46" y1={p} x2="54" y2={p} />
            </g>
          ))}
        </svg>
      );
    case 'cpu-cores':
      return (
        <svg {...common}>
          <rect x="16" y="16" width="32" height="32" rx="3" />
          <line x1="32" y1="16" x2="32" y2="48" />
          <line x1="16" y1="32" x2="48" y2="32" />
          {[22, 42].map((p) => (
            <g key={p}>
              <line x1={p} y1="10" x2={p} y2="16" />
              <line x1={p} y1="48" x2={p} y2="54" />
              <line x1="10" y1={p} x2="16" y2={p} />
              <line x1="48" y1={p} x2="54" y2={p} />
            </g>
          ))}
        </svg>
      );
    case 'gpu':
      return (
        <svg {...common}>
          <rect x="8" y="18" width="48" height="24" rx="3" />
          <circle cx="24" cy="30" r="7" />
          <circle cx="42" cy="30" r="7" />
          <circle cx="24" cy="30" r="2" fill={color} />
          <circle cx="42" cy="30" r="2" fill={color} />
          <path d="M16 42 v5 h18 v-5" />
          <line x1="8" y1="14" x2="8" y2="46" />
        </svg>
      );
    case 'droplet':
      return (
        <svg {...common}>
          <path
            d="M32 10 C32 10 16 28 16 39 C16 47.8 23.2 54 32 54 C40.8 54 48 47.8 48 39 C48 28 32 10 32 10 Z"
            fill={color}
            fillOpacity="0.14"
          />
          <path d="M25 41 C25 45 28 48 32 48" />
        </svg>
      );
    case 'fan':
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="22" />
          <circle cx="32" cy="32" r="5" fill={color} fillOpacity="0.3" />
          <path d="M32 27 C27 17, 36 11, 41 16 C44 20, 39 26, 32 27 Z" />
          <path d="M37 32 C47 27, 53 36, 48 41 C44 44, 38 39, 37 32 Z" />
          <path d="M32 37 C37 47, 28 53, 23 48 C20 44, 25 38, 32 37 Z" />
          <path d="M27 32 C17 37, 11 28, 16 23 C20 20, 26 25, 27 32 Z" />
        </svg>
      );
    case 'bolt-wave':
      return (
        <svg {...common}>
          <path d="M20 14 L12 31 H21 L16 48 L29 27 H20 L25 14 Z" fill={color} fillOpacity="0.25" />
          <polyline points="32,34 37,34 41,20 46,44 50,28 55,34" />
        </svg>
      );
    case 'ram':
      return (
        <svg {...common}>
          <rect x="10" y="20" width="44" height="20" rx="2" />
          <rect x="15" y="24" width="6" height="10" />
          <rect x="25" y="24" width="6" height="10" />
          <rect x="35" y="24" width="6" height="10" />
          <rect x="45" y="24" width="4" height="10" />
          {[14, 20, 26, 36, 42, 48].map((x) => (
            <line key={x} x1={x} y1="40" x2={x} y2="46" />
          ))}
        </svg>
      );
    case 'nvme':
      return (
        <svg {...common}>
          <rect x="10" y="20" width="44" height="24" rx="3" />
          <rect x="16" y="26" width="12" height="12" rx="1" />
          <rect x="33" y="26" width="12" height="12" rx="1" />
          <line x1="10" y1="28" x2="6" y2="28" />
          <line x1="10" y1="36" x2="6" y2="36" />
        </svg>
      );
    case 'network':
      return (
        <svg {...common}>
          <line x1="21" y1="12" x2="21" y2="46" />
          <polyline points="14,39 21,46 28,39" />
          <line x1="43" y1="52" x2="43" y2="18" />
          <polyline points="36,25 43,18 50,25" />
        </svg>
      );
    case 'database':
      return (
        <svg {...common}>
          <ellipse cx="32" cy="18" rx="18" ry="6" />
          <path d="M14 18 V32 C14 35.3 22 38 32 38 C42 38 50 35.3 50 32 V18" />
          <path d="M14 32 V46 C14 49.3 22 52 32 52 C42 52 50 49.3 50 46 V32" />
          <path d="M14 25 C14 28.3 22 31 32 31 C42 31 50 28.3 50 25" />
        </svg>
      );
    case 'gamepad':
      return (
        <svg {...common}>
          <rect x="10" y="18" width="44" height="28" rx="12" />
          <line x1="22" y1="27" x2="22" y2="37" />
          <line x1="17" y1="32" x2="27" y2="32" />
          <circle cx="40" cy="29" r="2" fill={color} />
          <circle cx="45" cy="34" r="2" fill={color} />
        </svg>
      );
    case 'media-drive':
      return (
        <svg {...common}>
          <rect x="10" y="16" width="44" height="32" rx="4" />
          <polygon points="27,24 27,40 41,32" fill={color} fillOpacity="0.24" />
        </svg>
      );
    case 'stopwatch':
      return (
        <svg {...common}>
          <circle cx="32" cy="35" r="18" />
          <line x1="26" y1="11" x2="38" y2="11" />
          <line x1="32" y1="11" x2="32" y2="17" />
          <line x1="46" y1="21" x2="50" y2="17" />
          <line x1="32" y1="35" x2="41" y2="27" />
        </svg>
      );
    case 'thermometer':
      return (
        <svg {...common}>
          <path d="M27 14 A5 5 0 0 1 37 14 V38 A10 10 0 1 1 27 38 Z" />
          <circle cx="32" cy="44" r="5" fill={color} />
          <line x1="32" y1="24" x2="32" y2="40" />
          <line x1="41" y1="18" x2="46" y2="18" />
          <line x1="41" y1="26" x2="45" y2="26" />
          <line x1="41" y1="34" x2="46" y2="34" />
        </svg>
      );
    case 'mobo':
      return (
        <svg {...common}>
          <rect x="12" y="10" width="40" height="44" rx="3" />
          <rect x="20" y="18" width="14" height="14" rx="2" />
          <line x1="42" y1="18" x2="42" y2="34" />
          <line x1="46" y1="18" x2="46" y2="34" />
          <line x1="18" y1="40" x2="44" y2="40" />
          <line x1="18" y1="46" x2="38" y2="46" />
        </svg>
      );
    case 'gauge':
      return (
        <svg {...common}>
          <path d="M14 44 A22 22 0 1 1 50 44" />
          <line x1="32" y1="36" x2="44" y2="22" />
          <circle cx="32" cy="36" r="4" fill={color} />
        </svg>
      );
    case 'power':
    default:
      return (
        <svg {...common}>
          <path d="M35 10 L16 34 H31 L27 54 L48 28 H33 Z" fill={color} fillOpacity="0.22" />
        </svg>
      );
  }
};
