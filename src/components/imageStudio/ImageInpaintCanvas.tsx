import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Brush, Eraser, FlipHorizontal, Trash2, Undo2, Upload } from 'lucide-react';
import type { InpaintMethod, MaskOverlayColor } from '../../types/imageStudio';

interface ImageInpaintCanvasProps {
  baseImageDataUrl: string | null;
  maskDataUrl: string | null;
  inpaintMethod: InpaintMethod;
  activeGeneratedUrl: string | null;
  onChangeBaseImage: (dataUrl: string | null) => void;
  onChangeMask: (maskUrl: string | null, coveragePct: number) => void;
  onChangeInpaintMethod: (method: InpaintMethod) => void;
}

const OVERLAY_RGBA: Record<MaskOverlayColor, [number, number, number]> = {
  magenta: [217, 70, 239],
  red: [239, 68, 68],
  cyan: [34, 211, 238],
};

export const ImageInpaintCanvas: React.FC<ImageInpaintCanvasProps> = ({
  baseImageDataUrl,
  maskDataUrl,
  inpaintMethod,
  activeGeneratedUrl,
  onChangeBaseImage,
  onChangeMask,
  onChangeInpaintMethod,
}) => {
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [brushSize, setBrushSize] = useState<number>(36);
  const [overlayColor, setOverlayColor] = useState<MaskOverlayColor>('magenta');
  const [coveragePct, setCoveragePct] = useState<number>(0);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number }>({ w: 768, h: 768 });

  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const exportMaskSnapshot = useCallback(() => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;
    const ctx = maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const w = maskCanvas.width;
    const h = maskCanvas.height;
    const raw = ctx.getImageData(0, 0, w, h);
    let maskedPixels = 0;

    // Export ComfyUI-compatible alpha channel mask (LoadImageMask channel="alpha")
    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return;
    const outImg = outCtx.createImageData(w, h);

    for (let i = 0; i < raw.data.length; i += 4) {
      const a = raw.data[i + 3];
      if (a > 24) {
        maskedPixels++;
        outImg.data[i] = 255;
        outImg.data[i + 1] = 255;
        outImg.data[i + 2] = 255;
        outImg.data[i + 3] = 255;
      } else {
        outImg.data[i] = 0;
        outImg.data[i + 1] = 0;
        outImg.data[i + 2] = 0;
        outImg.data[i + 3] = 0;
      }
    }

    const total = Math.max(1, w * h);
    const pct = Number(((maskedPixels / total) * 100).toFixed(1));
    setCoveragePct(pct);

    if (maskedPixels === 0) {
      onChangeMask(null, 0);
      return;
    }
    outCtx.putImageData(outImg, 0, 0);
    onChangeMask(outCanvas.toDataURL('image/png'), pct);
  }, [onChangeMask]);

  // Repaint existing mask strokes in newly chosen overlay color
  const recolorMaskOverlay = useCallback((color: MaskOverlayColor) => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;
    const ctx = maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
    const [r, g, b] = OVERLAY_RGBA[color];
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] > 0) {
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, []);

  useEffect(() => {
    recolorMaskOverlay(overlayColor);
  }, [overlayColor, recolorMaskOverlay]);

  // Draw base image onto background canvas whenever baseImageDataUrl changes
  useEffect(() => {
    const baseCanvas = baseCanvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    if (!baseCanvas || !maskCanvas) return;
    const bCtx = baseCanvas.getContext('2d');
    const mCtx = maskCanvas.getContext('2d');
    if (!bCtx || !mCtx) return;

    if (!baseImageDataUrl) {
      bCtx.clearRect(0, 0, baseCanvas.width, baseCanvas.height);
      mCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
      undoStackRef.current = [];
      setCoveragePct(0);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(64, Math.round(img.width * scale));
      const h = Math.max(64, Math.round(img.height * scale));
      setCanvasDims({ w, h });
      baseCanvas.width = w;
      baseCanvas.height = h;
      maskCanvas.width = w;
      maskCanvas.height = h;
      bCtx.clearRect(0, 0, w, h);
      bCtx.drawImage(img, 0, 0, w, h);

      if (!maskDataUrl) {
        mCtx.clearRect(0, 0, w, h);
        undoStackRef.current = [];
        setCoveragePct(0);
      }
    };
    img.src = baseImageDataUrl;
    return () => {
      cancelled = true;
    };
  }, [baseImageDataUrl, maskDataUrl]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = maskCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const paintSegment = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const [r, g, b] = OVERLAY_RGBA[overlayColor];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(${r},${g},${b},0.55)`;
    }

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!baseImageDataUrl) return;
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (undoStackRef.current.length > 25) undoStackRef.current.shift();

    canvas.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;
    paintSegment(pt, { x: pt.x + 0.01, y: pt.y + 0.01 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const pt = getCanvasPoint(e);
    paintSegment(lastPointRef.current, pt);
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    exportMaskSnapshot();
  };

  const handleUndo = () => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(prev, 0, 0);
    exportMaskSnapshot();
  };

  const handleClear = () => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    exportMaskSnapshot();
  };

  const handleInvert = () => {
    const canvas = maskCanvasRef.current;
    if (!canvas || !baseImageDataUrl) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const [r, g, b] = OVERLAY_RGBA[overlayColor];
    for (let i = 0; i < img.data.length; i += 4) {
      const wasMasked = img.data[i + 3] > 24;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = wasMasked ? 0 : 140;
    }
    ctx.putImageData(img, 0, 0);
    exportMaskSnapshot();
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeMask(null, 0);
        onChangeBaseImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Load Image</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleUploadFile}
            className="hidden"
          />
          {activeGeneratedUrl && (
            <button
              type="button"
              onClick={() => {
                onChangeMask(null, 0);
                onChangeBaseImage(activeGeneratedUrl);
              }}
              className="rounded-lg border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Use Active Render
            </button>
          )}
          <div className="flex items-center rounded-lg border border-slate-800 bg-[#0A0C10] p-0.5">
            <button
              type="button"
              onClick={() => setTool('brush')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tool === 'brush' ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Brush className="h-3.5 w-3.5" />
              <span>Brush</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('eraser')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tool === 'eraser' ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Eraser</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 pl-1">
            <span className="whitespace-nowrap">Size {brushSize}px</span>
            <input
              type="range"
              min={4}
              max={120}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-20 accent-red-500"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={overlayColor}
            onChange={(e) => setOverlayColor(e.target.value as MaskOverlayColor)}
            aria-label="Mask overlay color"
            className="rounded-lg border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-200"
          >
            <option value="magenta">Overlay: Magenta</option>
            <option value="red">Overlay: Red</option>
            <option value="cyan">Overlay: Cyan</option>
          </select>

          <select
            value={inpaintMethod}
            onChange={(e) => onChangeInpaintMethod(e.target.value as InpaintMethod)}
            aria-label="Inpaint method"
            className="rounded-lg border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-200"
          >
            <option value="default">Inpaint: Default</option>
            <option value="improve_detail">Inpaint: Improve Detail</option>
            <option value="modify_content">Inpaint: Modify Content</option>
          </select>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!baseImageDataUrl}
            title="Undo stroke"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#161B24] px-2 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={handleInvert}
            disabled={!baseImageDataUrl}
            title="Invert mask"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#161B24] px-2 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <FlipHorizontal className="h-3.5 w-3.5" />
            <span>Invert</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={!baseImageDataUrl}
            title="Clear mask"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#161B24] px-2 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Interactive Canvas */}
      <div className="relative flex min-h-[340px] items-center justify-center rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
        {baseImageDataUrl ? (
          <div className="relative inline-block max-h-[430px] overflow-hidden rounded border border-slate-700">
            <canvas
              ref={baseCanvasRef}
              width={canvasDims.w}
              height={canvasDims.h}
              className="block max-h-[420px] max-w-full object-contain"
            />
            <canvas
              ref={maskCanvasRef}
              width={canvasDims.w}
              height={canvasDims.h}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
            />
          </div>
        ) : (
          <div className="text-center space-y-2 py-8 max-w-sm">
            <p className="text-sm font-medium text-slate-200">Inpaint &amp; Mask Canvas</p>
            <p className="text-xs text-slate-400">
              Load an image from disk or click <strong className="text-slate-200">Use Active Render</strong> above to paint an inpaint mask.
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-mono tabular-nums">
        <span>Mask coverage: {coveragePct.toFixed(1)}%</span>
        <span>
          {inpaintMethod === 'improve_detail'
            ? 'Method: Improve Detail (tight mask feather, preserves base texture)'
            : inpaintMethod === 'modify_content'
              ? 'Method: Modify Content (12px expand, strong replacement)'
              : 'Method: Default (6px mask grow)'}
        </span>
      </div>
    </div>
  );
};
