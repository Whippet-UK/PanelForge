import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

export interface Mesh3dPreviewTriangle {
  v: [number, number, number, number, number, number, number, number, number];
  c: [number, number, number];
}

interface Mesh3dPreviewCanvasProps {
  triangles: Mesh3dPreviewTriangle[];
  heightMeters: number;
}

/**
 * Lightweight zero-dependency Canvas 2D software 3D preview with drag-to-orbit,
 * wheel zoom, 3-point studio lighting, Front/3/4/Side/Back presets, and wireframe overlay.
 */
export const Mesh3dPreviewCanvas: React.FC<Mesh3dPreviewCanvasProps> = ({
  triangles,
  heightMeters,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yaw, setYaw] = useState(0.28);
  const [pitch, setPitch] = useState(0.06);
  const [zoom, setZoom] = useState(1.0);
  const [wireframe, setWireframe] = useState(false);
  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: 0.28,
    pitch: 0.06,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Bright neutral studio backdrop so dark fantasy coats/armor read clearly
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 24, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
    bg.addColorStop(0, '#2a3344');
    bg.addColorStop(1, '#0e131b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const midY = heightMeters * 0.5;
    const camDist = Math.max(2.3, heightMeters * 2.1) / zoom;
    const focal = Math.min(w, h) * 1.38;

    const project = (x: number, y: number, z: number): [number, number, number, number, number, number] => {
      const yy = y - midY;
      const x1 = x * cy + z * sy;
      const z1 = -x * sy + z * cy;
      const y2 = yy * cp - z1 * sp;
      const z2 = yy * sp + z1 * cp;
      const denom = Math.max(0.25, camDist - z2);
      const scale = focal / denom;
      return [w * 0.5 + x1 * scale, h * 0.5 - y2 * scale, z2, x1, y2, z2];
    };

    const drawList: Array<{
      z: number;
      sx0: number; sy0: number;
      sx1: number; sy1: number;
      sx2: number; sy2: number;
      fill: string;
    }> = [];

    // 3-point lighting: bright front key + cool side fill + subtle rim
    const kx = 0.35, ky = 0.42, kz = 0.84;
    const fx = -0.68, fy = 0.15, fz = 0.72;

    for (let i = 0; i < triangles.length; i++) {
      const t = triangles[i];
      const v = t.v;
      const p0 = project(v[0], v[1], v[2]);
      const p1 = project(v[3], v[4], v[5]);
      const p2 = project(v[6], v[7], v[8]);

      const ux = p1[3] - p0[3], uy = p1[4] - p0[4], uz = p1[5] - p0[5];
      const vx = p2[3] - p0[3], vy = p2[4] - p0[4], vz = p2[5] - p0[5];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen; ny /= nLen; nz /= nLen;

      if (!wireframe && nz < -0.02) continue;
      if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }

      const key = Math.max(0, nx * kx + ny * ky + nz * kz);
      const fill = Math.max(0, nx * fx + ny * fy + nz * fz);
      const rim = Math.pow(Math.max(0, 1 - nz), 2.2) * 0.22;
      const shade = Math.min(1.22, 0.56 + key * 0.52 + fill * 0.2 + rim);
      const r = Math.min(255, Math.round(t.c[0] * shade + rim * 26));
      const g = Math.min(255, Math.round(t.c[1] * shade + rim * 34));
      const b = Math.min(255, Math.round(t.c[2] * shade + rim * 48));

      drawList.push({
        z: (p0[2] + p1[2] + p2[2]) / 3,
        sx0: p0[0], sy0: p0[1],
        sx1: p1[0], sy1: p1[1],
        sx2: p2[0], sy2: p2[1],
        fill: `rgb(${r},${g},${b})`,
      });
    }

    drawList.sort((a, b) => a.z - b.z);

    // Subtle ground ring underneath character
    ctx.strokeStyle = 'rgba(148,163,184,0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let s = 0; s <= 32; s++) {
      const a = (s / 32) * Math.PI * 2;
      const gp = project(Math.cos(a) * heightMeters * 0.34, 0, Math.sin(a) * heightMeters * 0.34);
      if (s === 0) ctx.moveTo(gp[0], gp[1]);
      else ctx.lineTo(gp[0], gp[1]);
    }
    ctx.stroke();

    // Draw every triangle cleanly with slight stroke overlap to eliminate Canvas hairline cracks
    ctx.lineWidth = wireframe ? 0.55 : 0.9;
    ctx.lineJoin = 'round';
    for (let i = 0; i < drawList.length; i++) {
      const f = drawList[i];
      ctx.beginPath();
      ctx.moveTo(f.sx0, f.sy0);
      ctx.lineTo(f.sx1, f.sy1);
      ctx.lineTo(f.sx2, f.sy2);
      ctx.closePath();
      if (!wireframe) {
        ctx.fillStyle = f.fill;
        ctx.fill();
        ctx.strokeStyle = f.fill;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(56,189,248,0.6)';
        ctx.stroke();
      }
    }
  }, [triangles, heightMeters, yaw, pitch, zoom, wireframe]);

  const setView = (nextYaw: number, nextPitch = 0.06) => {
    setYaw(nextYaw);
    setPitch(nextPitch);
  };

  return (
    <div className="relative rounded border border-slate-700/80 bg-[#0e131b] overflow-hidden select-none shrink-0">
      <canvas
        ref={canvasRef}
        width={420}
        height={320}
        className="w-[290px] sm:w-[320px] h-[240px] block cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={(e) => {
          dragRef.current = { active: true, x: e.clientX, y: e.clientY, yaw, pitch };
          (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          setYaw(dragRef.current.yaw + dx * 0.014);
          setPitch(Math.max(-1.25, Math.min(1.25, dragRef.current.pitch + dy * 0.012)));
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) => Math.max(0.55, Math.min(2.6, z * (e.deltaY > 0 ? 0.92 : 1.09))));
        }}
      />
      <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
        {[
          { label: 'Front', y: 0 },
          { label: '3/4', y: 0.35 },
          { label: 'Side', y: Math.PI * 0.5 },
          { label: 'Back', y: Math.PI },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => setView(preset.y)}
            className="rounded border border-slate-700/90 bg-[#0A0C10]/80 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setWireframe((v) => !v)}
          className={`rounded border px-1.5 py-0.5 text-[9px] cursor-pointer ${
            wireframe
              ? 'border-cyan-500/60 bg-cyan-950/80 text-cyan-200'
              : 'border-slate-700/90 bg-[#0A0C10]/80 text-slate-300 hover:bg-slate-800'
          }`}
        >
          Wire
        </button>
        <button
          type="button"
          onClick={() => {
            setYaw(0.28);
            setPitch(0.06);
            setZoom(1.0);
          }}
          title="Reset 3D preview angle"
          className="rounded border border-slate-700/90 bg-[#0A0C10]/80 p-0.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>
      <div className="pointer-events-none absolute bottom-1 left-2 text-[9px] text-slate-400">
        Drag to rotate · Scroll to zoom · {triangles.length.toLocaleString()} tris shown
      </div>
    </div>
  );
};
