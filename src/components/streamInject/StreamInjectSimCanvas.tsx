import { useEffect, useRef } from 'react';
import type {
  StreamInjectCanvasConfig,
  StreamInjectPhysicsFxTag,
  StreamInjectProject,
  StreamInjectSimSettings,
} from '../../types/streamInject';
import {
  StreamInjectPixelFxSession,
  hasPixelBufferFx,
} from '../../utils/streamInjectPixelFx';
import {
  StreamInjectSimulationSession,
  applyPixelSortingInPlace,
  hasOverlaySimulations,
  hasPixelSorting,
  normalizeSimSettings,
} from '../../utils/streamInjectSimEngine';

interface StreamInjectSimCanvasProps {
  project: StreamInjectProject;
  canvasConfig: StreamInjectCanvasConfig;
  simulations?: StreamInjectSimSettings;
  physicsFx?: StreamInjectPhysicsFxTag[];
  playheadSec: number;
}

export function StreamInjectSimCanvas({
  project,
  canvasConfig,
  simulations,
  physicsFx,
  playheadSec,
}: StreamInjectSimCanvasProps) {
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const sortRef = useRef<HTMLCanvasElement | null>(null);
  const sessionRef = useRef<StreamInjectSimulationSession | null>(null);
  const pixelFxRef = useRef<StreamInjectPixelFxSession | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);

  const normalized = normalizeSimSettings(simulations);
  const overlayActive = hasOverlaySimulations(normalized);
  const sortActive = hasPixelSorting(normalized);
  const pixelFxActive = hasPixelBufferFx(physicsFx);
  const compositeActive = sortActive || pixelFxActive;

  const simW = project.aspect === '9:16' ? 180 : 320;
  const simH = project.aspect === '9:16' ? 320 : 180;

  useEffect(() => {
    if (!overlayActive && !compositeActive) return;

    const simCanvas = overlayRef.current;
    if (!simCanvas) return;
    if (simCanvas.width !== simW || simCanvas.height !== simH) {
      simCanvas.width = simW;
      simCanvas.height = simH;
      imageDataRef.current = null;
    }
    const ctx = simCanvas.getContext('2d');
    if (!ctx) return;

    if (!sessionRef.current) {
      sessionRef.current = new StreamInjectSimulationSession(simW, simH);
    } else {
      sessionRef.current.resize(simW, simH, normalized);
    }

    if (!imageDataRef.current) {
      imageDataRef.current = ctx.createImageData(simW, simH);
    }

    if (overlayActive) {
      sessionRef.current.renderOverlayFrame(imageDataRef.current.data, playheadSec, normalized);
      ctx.putImageData(imageDataRef.current, 0, 0);
    } else {
      ctx.clearRect(0, 0, simW, simH);
    }

    if (!compositeActive) return;
    const sCanvas = sortRef.current;
    if (!sCanvas) return;
    if (sCanvas.width !== simW || sCanvas.height !== simH) {
      sCanvas.width = simW;
      sCanvas.height = simH;
    }
    const sCtx = sCanvas.getContext('2d');
    if (!sCtx) return;

    // Composite lightweight scene representation for live pixel-buffer FX & pixel-sorting preview
    sCtx.fillStyle = canvasConfig.outerEdgeColor || project.backgroundColor || '#030005';
    sCtx.fillRect(0, 0, simW, simH);
    if (canvasConfig.theme !== 'solid') {
      const grad =
        canvasConfig.theme === 'linear-diagonal'
          ? sCtx.createLinearGradient(0, 0, simW, simH)
          : sCtx.createRadialGradient(
              simW * 0.5,
              canvasConfig.theme === 'cyber-horizon' ? simH * 0.82 : simH * 0.48,
              8,
              simW * 0.5,
              simH * 0.5,
              Math.max(simW, simH) * 0.65,
            );
      grad.addColorStop(0, canvasConfig.centerGlowColor || '#370812');
      grad.addColorStop(1, canvasConfig.outerEdgeColor || '#030005');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, simW, simH);
    }
    if (canvasConfig.overlayCyberGrid) {
      sCtx.strokeStyle = 'rgba(255,255,255,0.08)';
      sCtx.lineWidth = 1;
      for (let x = 0; x < simW; x += 18) {
        sCtx.beginPath();
        sCtx.moveTo(x, 0);
        sCtx.lineTo(x, simH);
        sCtx.stroke();
      }
      for (let y = 0; y < simH; y += 18) {
        sCtx.beginPath();
        sCtx.moveTo(0, y);
        sCtx.lineTo(simW, y);
        sCtx.stroke();
      }
    }

    // Paint active visible layers (boxes & bright kinetic typography) so warps/streaks react to real layout
    const visible = project.layers
      .filter((l) => {
        if (!l.visible || l.kind === 'audio') return false;
        const start = l.startSec ?? 0;
        const end = l.endSec ?? project.durationSec;
        return playheadSec >= start && playheadSec <= end;
      })
      .sort((a, b) => a.zIndex - b.zIndex);

    for (const layer of visible) {
      const cx = layer.x * simW;
      const cy = layer.y * simH;
      const lw = layer.width * simW;
      const lh = layer.height * simH;
      sCtx.save();
      sCtx.globalAlpha = Math.max(0.05, Math.min(1, layer.opacity));
      if (layer.kind === 'text') {
        const fs = Math.max(6, Math.round((layer.fontSize ?? 48) * (simW / Math.max(1, project.width)) * 1.15));
        sCtx.font = `800 ${fs}px sans-serif`;
        sCtx.textAlign = 'center';
        sCtx.textBaseline = 'middle';
        if (layer.glowColor && (layer.glowBlurPx ?? 0) > 0) {
          sCtx.shadowColor = layer.glowColor;
          sCtx.shadowBlur = Math.max(2, (layer.glowBlurPx ?? 0) * 0.25);
        }
        sCtx.fillStyle = layer.color || '#FFFFFF';
        sCtx.fillText(layer.text || layer.label, cx, cy);
      } else if (layer.kind === 'profile-circle') {
        sCtx.beginPath();
        sCtx.arc(cx, cy, Math.min(lw, lh) * 0.48, 0, Math.PI * 2);
        sCtx.fillStyle = layer.backgroundColor || '#111827';
        sCtx.fill();
        sCtx.strokeStyle = layer.pulseRing?.enabled ? layer.pulseRing.colorHex : layer.color;
        sCtx.lineWidth = 2;
        sCtx.stroke();
      } else {
        sCtx.fillStyle = layer.backgroundColor || '#0F172A';
        sCtx.fillRect(cx - lw / 2, cy - lh / 2, lw, lh);
        sCtx.strokeStyle = layer.color || '#22D3EE';
        sCtx.lineWidth = 1.5;
        sCtx.strokeRect(cx - lw / 2, cy - lh / 2, lw, lh);
      }
      sCtx.restore();
    }

    if (overlayActive) {
      sCtx.drawImage(simCanvas, 0, 0);
    }

    const frame = sCtx.getImageData(0, 0, simW, simH);
    if (pixelFxActive && physicsFx?.length) {
      if (!pixelFxRef.current) {
        pixelFxRef.current = new StreamInjectPixelFxSession(simW, simH);
      } else {
        pixelFxRef.current.resize(simW, simH);
      }
      pixelFxRef.current.applyStack(frame.data, physicsFx, playheadSec);
    }
    if (sortActive) {
      applyPixelSortingInPlace(frame.data, simW, simH, {
        direction: normalized.pixelSortDirection,
        threshold: normalized.pixelSortThreshold,
        intensity: normalized.intensity,
        timeSec: playheadSec,
        speed: normalized.speed,
      });
    }
    sCtx.putImageData(frame, 0, 0);
  }, [
    overlayActive,
    sortActive,
    pixelFxActive,
    compositeActive,
    physicsFx,
    simW,
    simH,
    playheadSec,
    normalized,
    project,
    canvasConfig,
  ]);

  if (!overlayActive && !compositeActive) return null;

  return (
    <>
      <canvas
        ref={overlayRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 h-full w-full ${
          compositeActive ? 'z-[35] opacity-0' : 'z-[36]'
        }`}
      />
      {compositeActive && (
        <canvas
          ref={sortRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[42] h-full w-full opacity-[0.88]"
        />
      )}
    </>
  );
}
