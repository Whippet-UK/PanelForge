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
 * wheel zoom, Lambertian directional shading, and optional wireframe overlay.
 */
export const Mesh3dPreviewCanvas: React.FC<Mesh3dPreviewCanvasProps> = ({
  triangles,
  heightMeters,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [yaw, setYaw] = useState(0.55);
  const [pitch, setPitch] = useState(0.18);
  const [zoom, setZoom] = useState(1.0);
  const [wireframe, setWireframe] = useState(false);
  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: 0.55,
    pitch: 0.18,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark studio backdrop gradient
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 16, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    bg.addColorStop(0, '#182030');
    bg.addColorStop(1, '#080A0E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const midY = heightMeters * 0.5;
    const camDist = Math.max(2.2, heightMeters * 2.2) / zoom;
    const focal = Math.min(w, h) * 1.15;

    const project = (x: number, y: number, z: number): [number, number, number, number, number, number] => {
      const yy = y - midY;
      // Rotate around Y (yaw)
      const x1 = x * cy + z * sy;
      const z1 = -x * sy + z * cy;
      // Rotate around X (pitch)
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

    // Light direction (normalized front-upper-right)
    const lx = 0.45, ly = 0.62, lz = 0.64;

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

      // Backface cull in camera space when not wireframe
      if (!wireframe && nz < -0.05) continue;
      if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }

      const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
      const shade = Math.min(1.18, 0.34 + ndotl * 0.78);
      const r = Math.min(255, Math.round(t.c[0] * shade));
      const g = Math.min(255, Math.round(t.c[1] * shade));
      const b = Math.min(255, Math.round(t.c[2] * shade));

      drawList.push({
        z: (p0[2] + p1[2] + p2[2]) / 3,
        sx0: p0[0], sy0: p0[1],
        sx1: p1[0], sy1: p1[1],
        sx2: p2[0], sy2: p2[1],
        fill: `rgb(${r},${g},${b})`,
      });
    }

    drawList.sort((a, b) => a.z - b.z);

    ctx.lineWidth = 0.6;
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
        ctx.strokeStyle = 'rgba(56,189,248,0.65)';
        ctx.stroke();
      }
    }

    // Subtle ground ring crosshair
    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let s = 0; s <= 24; s++) {
      const a = (s / 24) * Math.PI * 2;
      const gp = project(Math.cos(a) * heightMeters * 0.36, 0, Math.sin(a) * heightMeters * 0.36);
      if (s === 0) ctx.moveTo(gp[0], gp[1]);
      else ctx.lineTo(gp[0], gp[1]);
    }
    ctx.stroke();
  }, [triangles, heightMeters, yaw, pitch, zoom, wireframe]);

  return (
    <div className="relative rounded border border-slate-700/80 bg-[#080A0E] overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        width={340}
        height={220}
        className="w-[260px] sm:w-[300px] h-[180px] block cursor-grab active:cursor-grabbing touch-none"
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
          setZoom((z) => Math.max(0.55, Math.min(2.4, z * (e.deltaY > 0 ? 0.92 : 1.09))));
        }}
      />
      <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setWireframe((v) => !v)}
          className={`rounded border px-1.5 py-0.5 text-[10px] cursor-pointer ${
            wireframe
              ? 'border-cyan-500/60 bg-cyan-950/80 text-cyan-200'
              : 'border-slate-700 bg-[#0A0C10]/80 text-slate-300 hover:bg-slate-800'
          }`}
        >
          Wire
        </button>
        <button
          type="button"
          onClick={() => {
            setYaw(0.55);
            setPitch(0.18);
            setZoom(1.0);
          }}
          title="Reset 3D preview angle"
          className="rounded border border-slate-700 bg-[#0A0C10]/80 p-0.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>
      <div className="pointer-events-none absolute bottom-1 left-2 text-[9px] text-slate-400">
        Drag to rotate · Scroll to zoom
      </div>
    </div>
  );
};
