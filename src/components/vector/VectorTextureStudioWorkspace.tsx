import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { PanelForgeRenderStudio } from './PanelForgeRenderStudio';
import { CustomGaugePack } from '../../types/panel';
import {
  RASTER_MATERIAL_PRESETS,
  RasterMaterialType,
  RasterResolutionId,
  RasterTextureConfig,
  renderProceduralRasterTexture,
} from '../../utils/rasterTextureEngine';
import {
  BEZEL_FINISH_PRESETS,
  BezelFinish,
  BezelShape,
  BezelStateTheme,
  build101StatePackFromBezel,
  DEFAULT_BEZEL_CONFIG,
  generateBezelDxf,
  generateBezelHtmlCss,
  generateBezelPythonScript,
  generateBezelReactTsx,
  generateBezelSvg,
  generateBezelSvgDataUri,
  generateBezelVueSfc,
  VectorBezelConfig,
} from '../../utils/vectorBezelEngine';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { pushWorkspaceActivity, setWorkspaceActiveRun } from '../../utils/liveActivityLog';
import { InfoTooltip } from '../help/InfoTooltip';

interface VectorTextureStudioWorkspaceProps {
  onAddVectorBezelToPanel: (svgDataUri: string, name: string) => void;
  onSaveGaugePackAndUse: (pack: CustomGaugePack) => Promise<void>;
  onApplyRasterAsBackground: (dataUrl: string) => void;
  onAddRasterWidgetToPanel: (dataUrl: string, name: string) => void;
}

type CodeTab = 'svg' | 'html-css' | 'react' | 'vue' | 'python' | 'dxf';

function triggerDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function triggerDataUrlDownload(filename: string, dataUrl: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

export const VectorTextureStudioWorkspace: React.FC<VectorTextureStudioWorkspaceProps> = ({
  onAddVectorBezelToPanel,
  onSaveGaugePackAndUse,
  onApplyRasterAsBackground,
  onAddRasterWidgetToPanel,
}) => {
  const [studioTab, setStudioTab] = useState<'vector' | 'render-studio' | 'raster'>('vector');

  // Vector Bezel Configurator State
  const [bezelCfg, setBezelCfg] = useState<VectorBezelConfig>(DEFAULT_BEZEL_CONFIG);
  const [previewPct, setPreviewPct] = useState<number>(68);
  const [codeTab, setCodeTab] = useState<CodeTab>('svg');
  const [copied, setCopied] = useState(false);
  const [bakingPack, setBakingPack] = useState(false);

  // AI-assisted SVG bezel specification prompt (server-side gemini-4-hydrogen)
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Raster Concept & Surface Texture State
  const [rasterCfg, setRasterCfg] = useState<RasterTextureConfig>({
    material: 'brushed-titanium',
    resolution: '1024x1024',
    baseTint: '#363E4B',
    glowColor: '#EF4444',
    roughness: 68,
    glassGlare: 54,
    lightAngleDeg: 315,
    seed: 14,
  });
  const [rasterDataUrl, setRasterDataUrl] = useState<string>('');

  // Debounced render of raster texture so sliders stay responsive
  useEffect(() => {
    if (studioTab !== 'raster') return;
    const handle = window.setTimeout(() => {
      // Preview renders up to 1024 width cleanly; full export renders requested size
      const previewCfg: RasterTextureConfig =
        rasterCfg.resolution === '1024x1024'
          ? rasterCfg
          : { ...rasterCfg, resolution: '1920x1080' };
      setRasterDataUrl(renderProceduralRasterTexture(previewCfg));
    }, 60);
    return () => window.clearTimeout(handle);
  }, [rasterCfg, studioTab]);

  const liveSvgDataUri = useMemo(
    () => generateBezelSvgDataUri(bezelCfg, { valuePct: previewPct }),
    [bezelCfg, previewPct]
  );

  const staticBezelSvgDataUri = useMemo(() => generateBezelSvgDataUri(bezelCfg), [bezelCfg]);

  const exportedCode = useMemo(() => {
    if (codeTab === 'svg') return generateBezelSvg(bezelCfg, { valuePct: previewPct });
    if (codeTab === 'html-css') return generateBezelHtmlCss(bezelCfg);
    if (codeTab === 'react') return generateBezelReactTsx(bezelCfg);
    if (codeTab === 'vue') return generateBezelVueSfc(bezelCfg);
    if (codeTab === 'python') return generateBezelPythonScript(bezelCfg);
    return generateBezelDxf(bezelCfg);
  }, [bezelCfg, codeTab, previewPct]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(exportedCode);
      setCopied(true);
      pushWorkspaceActivity({
        scope: 'vector',
        tone: 'normal',
        title: `Copied ${codeTab.toUpperCase()} bezel snippet`,
        detail: `${exportedCode.length} chars`,
        source: 'Vector',
      });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleGenerateAiBezel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || aiBusy) return;
    setAiBusy(true);
    setAiError(null);
    setAiMessage(null);
    setWorkspaceActiveRun('vector', {
      active: true,
      stepLabel: 'Generating AI vector bezel spec',
      startedAt: Date.now(),
      steps: [
        { id: 'ai-req', label: 'Request Gemini vector geometry', status: 'active' },
        { id: 'ai-apply', label: 'Apply parametric bezel parameters', status: 'pending' },
      ],
    });
    pushWorkspaceActivity({
      scope: 'vector',
      tone: 'normal',
      title: 'Generating AI vector bezel spec',
      detail: aiPrompt.trim(),
      source: 'AI Bezel',
    });
    try {
      const res = await fetch('/api/gemini/bezel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      const b = json.bezel;
      const validFinishes: BezelFinish[] = [
        'titanium',
        'crimson',
        'brass',
        'carbon',
        'matte-dark',
        'sapphire',
      ];
      const validThemes: BezelStateTheme[] = ['dark', 'light', 'warning', 'critical'];
      const validSweeps: Array<180 | 270 | 360> = [180, 270, 360];
      const validNotches: Array<0 | 4 | 8 | 12> = [0, 4, 8, 12];
      const validMajors: Array<5 | 10 | 20> = [5, 10, 20];

      const nearest = <T extends number>(val: number, opts: T[], fallback: T): T =>
        opts.reduce((best, curr) => (Math.abs(curr - val) < Math.abs(best - val) ? curr : best), fallback);

      const validShapes: BezelShape[] = ['circular', 'rect-chamfer', 'rounded-hud', 'octagonal'];
      setBezelCfg((prev) => ({
        ...prev,
        name: b.name || prev.name,
        bezelShape: validShapes.includes(b.bezelShape) ? b.bezelShape : prev.bezelShape,
        outerRadius: Math.max(150, Math.min(230, Number(b.outerRadius) || prev.outerRadius)),
        bevelThickness: Math.max(10, Math.min(50, Number(b.bevelThickness) || prev.bevelThickness)),
        sweepDeg: nearest(Number(b.sweepDeg) || 270, validSweeps, 270),
        tickCount: Math.max(0, Math.min(100, Number(b.tickCount) ?? prev.tickCount)),
        majorTickEvery: nearest(Number(b.majorTickEvery) || 10, validMajors, 10),
        chamferRings: Math.max(0, Math.min(3, Number(b.chamferRings) ?? prev.chamferRings)),
        cornerNotches: nearest(Number(b.cornerNotches) ?? 8, validNotches, 8),
        notchDepth: Math.max(4, Math.min(18, Number(b.notchDepth) || prev.notchDepth)),
        metallicSheen: Math.max(0, Math.min(100, Number(b.metallicSheen) ?? prev.metallicSheen)),
        finish: validFinishes.includes(b.finish) ? b.finish : prev.finish,
        glowIntensity: Math.max(0, Math.min(100, Number(b.glowIntensity) ?? prev.glowIntensity)),
        bezelColor: /^#[0-9a-fA-F]{6}$/.test(b.bezelColor) ? b.bezelColor : prev.bezelColor,
        accentColor: /^#[0-9a-fA-F]{6}$/.test(b.accentColor) ? b.accentColor : prev.accentColor,
        glowColor: /^#[0-9a-fA-F]{6}$/.test(b.glowColor) ? b.glowColor : prev.glowColor,
        innerFill: /^#[0-9a-fA-F]{6}$/.test(b.innerFill) ? b.innerFill : prev.innerFill,
        stateTheme: validThemes.includes(b.stateTheme) ? b.stateTheme : prev.stateTheme,
      }));
      const msg = b.summary || `Applied vector specification: ${b.name}`;
      setAiMessage(msg);
      pushWorkspaceActivity({
        scope: 'vector',
        tone: 'success',
        title: `Applied AI bezel "${b.name || 'Custom'}"`,
        detail: msg,
        source: 'AI Bezel',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate vector bezel.';
      setAiError(msg);
      pushWorkspaceActivity({
        scope: 'vector',
        tone: 'error',
        title: 'AI vector bezel generation failed',
        detail: msg,
        source: 'AI Bezel',
      });
    } finally {
      setWorkspaceActiveRun('vector', { active: false, stepLabel: '', startedAt: null });
      setAiBusy(false);
    }
  };

  const handleBake101Pack = async () => {
    setBakingPack(true);
    const startedAt = Date.now();
    setWorkspaceActiveRun('vector', {
      active: true,
      stepLabel: `Baking 101-state pack "${bezelCfg.name}"`,
      startedAt,
      steps: [
        { id: 'bake', label: 'Synthesize 101 SVG frames', status: 'active' },
        { id: 'send', label: 'Add pack to Designer panel', status: 'pending' },
      ],
    });
    pushWorkspaceActivity({
      scope: 'vector',
      tone: 'normal',
      title: `Baking 101-state SVG gauge pack "${bezelCfg.name}"`,
      detail: `${bezelCfg.finish} · ${bezelCfg.sweepDeg}°`,
      source: 'Vector',
    });
    try {
      const pack = build101StatePackFromBezel(bezelCfg);
      setWorkspaceActiveRun('vector', {
        active: true,
        stepLabel: 'Saving 101-state gauge pack',
        startedAt,
        steps: [
          { id: 'bake', label: 'Synthesize 101 SVG frames', status: 'done' },
          { id: 'send', label: 'Add pack to Designer panel', status: 'active' },
        ],
      });
      await onSaveGaugePackAndUse(pack);
      pushWorkspaceActivity({
        scope: 'vector',
        tone: 'success',
        title: `Baked & added "${pack.name}" (${pack.frameCount} frames)`,
        detail: 'Sent to Designer canvas',
        source: 'Vector',
      });
    } catch (err) {
      pushWorkspaceActivity({
        scope: 'vector',
        tone: 'error',
        title: 'Failed to bake 101-state gauge pack',
        detail: err instanceof Error ? err.message : undefined,
        source: 'Vector',
      });
    } finally {
      setWorkspaceActiveRun('vector', { active: false, stepLabel: '', startedAt: null });
      setBakingPack(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#0A0C10]">
      {/* Sub-navigation bar */}
      <div className="shrink-0 px-6 py-3 bg-[#11151C] border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setStudioTab('vector')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              studioTab === 'vector'
                ? 'bg-red-600 text-white'
                : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
            }`}
          >
            <Code2 className="w-4 h-4" />
            <span>Code-Based Vector Bezels & Customiser</span>
          </button>
          <button
            onClick={() => setStudioTab('render-studio')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              studioTab === 'render-studio'
                ? 'bg-red-600 text-white'
                : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Jinkymark Render Studio (SDXL)</span>
          </button>
          <button
            onClick={() => setStudioTab('raster')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              studioTab === 'raster'
                ? 'bg-red-600 text-white'
                : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Procedural Surface Textures</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>
            {studioTab === 'vector'
              ? 'Exports parametric SVG, CSS-variable components, Python generators & 2D DXF vectors'
              : studioTab === 'render-studio'
                ? 'Jinkymark Render Studio: SDXL Lightning, Inpainting, Multi-Prompt, Image Prompts & InsightFace Swap'
                : 'Zero-download procedural brushed metal, carbon fibre, knurled brass & HUD PNG textures'}
          </span>
          <InfoTooltip label="Vector & Textures Studio" description="Switches between code-driven SVG bezel builders, Jinkymark Render Studio (SD WebUI Forge), and offline procedural surface textures ready to send straight to the Designer." />
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {studioTab === 'vector' && (
          <div className="max-w-7xl mx-auto space-y-6">
            {/* AI Vector Bezel Specification Bar */}
            <form
              onSubmit={handleGenerateAiBezel}
              className="bg-[#11151C] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <div className="flex items-center gap-2 text-red-400 shrink-0">
                <Sparkles className="w-4 h-4" />
                <span className="text-xs font-semibold uppercase tracking-wider">AI Bezel Spec</span>
              </div>
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe a bezel (e.g. 'Knurled brass 270° aviation dial with 100 precision ticks, 12 notches, and amber warning glow')"
                className="flex-1 bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-red-500"
              />
              <button
                type="submit"
                disabled={aiBusy || !aiPrompt.trim()}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-45 text-white text-xs font-semibold whitespace-nowrap transition-colors"
              >
                {aiBusy ? 'Generating Spec...' : 'Generate Vector Params'}
              </button>
            </form>

            {aiMessage && (
              <div className="px-4 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                {aiMessage}
              </div>
            )}
            {aiError && (
              <div className="px-4 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
                {aiError}
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* Left: Live Vector Bezel Preview */}
              <div className="xl:col-span-4 bg-[#11151C] border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100 truncate">{bezelCfg.name}</h3>
                    <p className="text-[11px] text-slate-400">
                      {bezelCfg.bezelShape ?? 'circular'} · {bezelCfg.sweepDeg}° arc · {bezelCfg.tickCount} ticks
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-red-400">{previewPct}%</span>
                </div>

                {/* Theme state quick preview toggle */}
                <div className="grid grid-cols-4 gap-1.5">
                  {(['dark', 'light', 'warning', 'critical'] as BezelStateTheme[]).map((st) => (
                    <button
                      key={st}
                      onClick={() => setBezelCfg((c) => ({ ...c, stateTheme: st }))}
                      className={`py-1.5 rounded text-[11px] font-medium capitalize transition-colors ${
                        bezelCfg.stateTheme === st
                          ? 'bg-red-600 text-white'
                          : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div
                  className={`aspect-square rounded-xl border border-slate-800 flex items-center justify-center p-4 ${
                    bezelCfg.transparentInner
                      ? 'bg-[#07090D]'
                      : bezelCfg.stateTheme === 'light'
                        ? 'bg-slate-100'
                        : 'bg-[#07090D]'
                  }`}
                  style={
                    bezelCfg.transparentInner
                      ? {
                          backgroundImage:
                            'linear-gradient(45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.12) 75%)',
                          backgroundSize: '20px 20px',
                          backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                        }
                      : undefined
                  }
                >
                  <img
                    src={liveSvgDataUri}
                    alt={bezelCfg.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Test Sweep Value</span>
                    <span className="font-mono">{previewPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={previewPct}
                    onChange={(e) => setPreviewPct(Number(e.target.value))}
                    className="w-full accent-red-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => {
                      onAddVectorBezelToPanel(staticBezelSvgDataUri, bezelCfg.name);
                      pushWorkspaceActivity({
                        scope: 'vector',
                        tone: 'success',
                        title: `Added vector bezel "${bezelCfg.name}" to panel`,
                        detail: `${bezelCfg.sweepDeg}° · ${bezelCfg.finish}`,
                        source: 'Vector',
                      });
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-100"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Add Bezel Frame</span>
                  </button>
                  <button
                    onClick={handleBake101Pack}
                    disabled={bakingPack}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{bakingPack ? 'Baking 101...' : 'Bake 101-State Gauge'}</span>
                  </button>
                </div>

                <LiveActivityLogPanel
                  scope="vector"
                  title="Vector Preview & Build Feed"
                  variant="preview-dock"
                  defaultCollapsed
                  className="rounded-lg border border-slate-800"
                />
              </div>

              {/* Center: Interactive Geometry & Material Sliders */}
              <div className="xl:col-span-4 bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-2 text-slate-100">
                  <Sliders className="w-4 h-4 text-red-400" />
                  <h3 className="text-sm font-semibold">Interactive Bezel Customiser</h3>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1.5">Bezel Silhouette Shape</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'circular', label: 'Circular' },
                        { id: 'rect-chamfer', label: 'Chamfer' },
                        { id: 'rounded-hud', label: 'HUD Box' },
                        { id: 'octagonal', label: 'Octagonal' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setBezelCfg((c) => ({ ...c, bezelShape: s.id }))}
                        className={`px-2 py-1.5 rounded text-[11px] font-medium transition-colors ${
                          (bezelCfg.bezelShape ?? 'circular') === s.id
                            ? 'bg-red-600/20 border border-red-500/60 text-red-200'
                            : 'bg-[#161B24] border border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1.5">Material Finish Preset</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {BEZEL_FINISH_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() =>
                          setBezelCfg((c) => ({
                            ...c,
                            finish: p.id,
                            bezelColor: p.bezelColor,
                            accentColor: p.accentColor,
                            glowColor: p.glowColor,
                            innerFill: p.innerFill,
                            metallicSheen: p.sheen,
                          }))
                        }
                        className={`px-2.5 py-1.5 rounded text-left text-[11px] font-medium transition-colors ${
                          bezelCfg.finish === p.id
                            ? 'bg-red-600/20 border border-red-500/60 text-red-200'
                            : 'bg-[#161B24] border border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Precision Geometry Sliders */}
                <div className="space-y-3 pt-1">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300">Outer Radius</span>
                      <span className="font-mono text-slate-400">{bezelCfg.outerRadius}px</span>
                    </div>
                    <input
                      type="range"
                      min={150}
                      max={230}
                      value={bezelCfg.outerRadius}
                      onChange={(e) => setBezelCfg((c) => ({ ...c, outerRadius: Number(e.target.value) }))}
                      className="w-full accent-red-500"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300">Bevel Thickness (--ring-width)</span>
                      <span className="font-mono text-slate-400">{bezelCfg.bevelThickness}px</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={50}
                      value={bezelCfg.bevelThickness}
                      onChange={(e) =>
                        setBezelCfg((c) => ({ ...c, bevelThickness: Number(e.target.value) }))
                      }
                      className="w-full accent-red-500"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300">Radial Tick Marks</span>
                      <span className="font-mono text-slate-400">{bezelCfg.tickCount} ticks</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={bezelCfg.tickCount}
                      onChange={(e) => setBezelCfg((c) => ({ ...c, tickCount: Number(e.target.value) }))}
                      className="w-full accent-red-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300">Corner Notches</span>
                        <span className="font-mono text-slate-400">{bezelCfg.cornerNotches}</span>
                      </div>
                      <select
                        value={bezelCfg.cornerNotches}
                        onChange={(e) =>
                          setBezelCfg((c) => ({
                            ...c,
                            cornerNotches: Number(e.target.value) as 0 | 4 | 8 | 12,
                          }))
                        }
                        className="w-full bg-[#0A0C10] border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-100"
                      >
                        <option value={0}>0 (Smooth Ring)</option>
                        <option value={4}>4 Cardinal Notches</option>
                        <option value={8}>8 CNC Notches</option>
                        <option value={12}>12 Gear Lugs</option>
                      </select>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300">Arc Sweep</span>
                        <span className="font-mono text-slate-400">{bezelCfg.sweepDeg}°</span>
                      </div>
                      <select
                        value={bezelCfg.sweepDeg}
                        onChange={(e) =>
                          setBezelCfg((c) => ({
                            ...c,
                            sweepDeg: Number(e.target.value) as 180 | 270 | 360,
                          }))
                        }
                        className="w-full bg-[#0A0C10] border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-100"
                      >
                        <option value={270}>270° Open Arc</option>
                        <option value={180}>180° Semi-Circle</option>
                        <option value={360}>360° Full Ring</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300">Chamfer Rings</span>
                        <span className="font-mono text-slate-400">{bezelCfg.chamferRings}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={3}
                        value={bezelCfg.chamferRings}
                        onChange={(e) =>
                          setBezelCfg((c) => ({ ...c, chamferRings: Number(e.target.value) }))
                        }
                        className="w-full accent-red-500"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300">Notch Depth</span>
                        <span className="font-mono text-slate-400">{bezelCfg.notchDepth}px</span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={18}
                        value={bezelCfg.notchDepth}
                        onChange={(e) =>
                          setBezelCfg((c) => ({ ...c, notchDepth: Number(e.target.value) }))
                        }
                        className="w-full accent-red-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300">Metallic Sheen</span>
                        <span className="font-mono text-slate-400">{bezelCfg.metallicSheen}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={bezelCfg.metallicSheen}
                        onChange={(e) =>
                          setBezelCfg((c) => ({ ...c, metallicSheen: Number(e.target.value) }))
                        }
                        className="w-full accent-red-500"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-300">Glow Intensity</span>
                        <span className="font-mono text-slate-400">{bezelCfg.glowIntensity}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={bezelCfg.glowIntensity}
                        onChange={(e) =>
                          setBezelCfg((c) => ({ ...c, glowIntensity: Number(e.target.value) }))
                        }
                        className="w-full accent-red-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {(
                      [
                        { key: 'bezelColor', label: 'Bezel' },
                        { key: 'accentColor', label: 'Accent' },
                        { key: 'glowColor', label: 'Glow' },
                        { key: 'innerFill', label: 'Inner' },
                      ] as const
                    ).map((col) => (
                      <label key={col.key} className="block text-[11px] text-slate-400">
                        <span className="block mb-1">{col.label}</span>
                        <input
                          type="color"
                          value={bezelCfg[col.key]}
                          onChange={(e) =>
                            setBezelCfg((c) => ({ ...c, [col.key]: e.target.value }))
                          }
                          className="w-full h-7 rounded bg-[#0A0C10] border border-slate-800 cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bezelCfg.showGlassReflection}
                        onChange={(e) =>
                          setBezelCfg((c) => ({ ...c, showGlassReflection: e.target.checked }))
                        }
                        className="accent-red-500"
                      />
                      <span>Glass Sheen</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bezelCfg.showScaleNumbers}
                        onChange={(e) =>
                          setBezelCfg((c) => ({ ...c, showScaleNumbers: e.target.checked }))
                        }
                        className="accent-red-500"
                      />
                      <span>Scale Numerals</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(bezelCfg.transparentInner)}
                        onChange={(e) =>
                          setBezelCfg((c) => ({ ...c, transparentInner: e.target.checked }))
                        }
                        className="accent-red-500"
                      />
                      <span>Transparent Center</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Right: Scalable Vector Code & Download Exporter */}
              <div className="xl:col-span-4 bg-[#11151C] border border-slate-800 rounded-xl p-5 flex flex-col min-h-[540px]">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-semibold text-slate-100">Export Code & Vector Files</h3>
                  <button
                    onClick={handleCopyCode}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-[11px] font-medium text-slate-200"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1 mb-3">
                  {(
                    [
                      { id: 'svg', label: 'SVG' },
                      { id: 'html-css', label: 'CSS Vars' },
                      { id: 'react', label: 'React TSX' },
                      { id: 'vue', label: 'Vue SFC' },
                      { id: 'python', label: 'Python' },
                      { id: 'dxf', label: 'DXF' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setCodeTab(t.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                        codeTab === t.id
                          ? 'bg-red-600 text-white'
                          : 'bg-[#161B24] text-slate-400 hover:text-slate-200 border border-slate-800'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <pre className="flex-1 bg-[#07090D] border border-slate-800 rounded-lg p-3 text-[11px] font-mono text-slate-300 overflow-auto max-h-[380px] whitespace-pre">
                  {exportedCode}
                </pre>

                <div className="grid grid-cols-3 gap-2 pt-3">
                  <button
                    onClick={() =>
                      triggerDownload(
                        `${bezelCfg.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`,
                        generateBezelSvg(bezelCfg),
                        'image/svg+xml'
                      )
                    }
                    className="flex items-center justify-center gap-1 py-2 px-2 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-[11px] font-medium text-slate-200"
                  >
                    <Download className="w-3 h-3" />
                    <span>.SVG</span>
                  </button>
                  <button
                    onClick={() =>
                      triggerDownload(
                        `${bezelCfg.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.dxf`,
                        generateBezelDxf(bezelCfg),
                        'application/dxf'
                      )
                    }
                    className="flex items-center justify-center gap-1 py-2 px-2 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-[11px] font-medium text-slate-200"
                  >
                    <Download className="w-3 h-3" />
                    <span>.DXF</span>
                  </button>
                  <button
                    onClick={() =>
                      triggerDownload(
                        'generate_bezel.py',
                        generateBezelPythonScript(bezelCfg),
                        'text/x-python'
                      )
                    }
                    className="flex items-center justify-center gap-1 py-2 px-2 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-[11px] font-medium text-slate-200"
                  >
                    <Download className="w-3 h-3" />
                    <span>.PY</span>
                  </button>
                </div>

                <p className="text-[11px] text-slate-400 mt-3 leading-relaxed">
                  Ready for Figma, Illustrator, Inkscape, and basic 2D DXF profile imports. For mechanical CNC assemblies with engineering tolerances, treat DXF output as a 2D reference contour.
                </p>
              </div>
            </div>
          </div>
        )}

        {studioTab === 'render-studio' && (
          <PanelForgeRenderStudio
            onApplyRasterAsBackground={onApplyRasterAsBackground}
            onAddRasterWidgetToPanel={onAddRasterWidgetToPanel}
          />
        )}

        {studioTab === 'raster' && (
          /* Raster Concept Art & Surface Textures */
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Skeuomorphic Material & HUD Texture Generator
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Synthesize brushed titanium, 3K carbon fibre, knurled brass, backlit glass pods, and sci-fi HUD overlays as high-resolution PNG textures.
                </p>
              </div>

              <div className="space-y-2">
                {RASTER_MATERIAL_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() =>
                      setRasterCfg((c) => ({
                        ...c,
                        material: preset.id as RasterMaterialType,
                        baseTint: preset.defaultTint,
                        glowColor: preset.defaultGlow,
                        roughness: preset.roughness,
                        glassGlare: preset.glassGlare,
                      }))
                    }
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      rasterCfg.material === preset.id
                        ? 'bg-red-600/15 border-red-500/60'
                        : 'bg-[#161B24] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-100">{preset.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{preset.subtitle}</div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Output Resolution</label>
                  <select
                    value={rasterCfg.resolution}
                    onChange={(e) =>
                      setRasterCfg((c) => ({
                        ...c,
                        resolution: e.target.value as RasterResolutionId,
                      }))
                    }
                    className="w-full bg-[#0A0C10] border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="1024x1024">1024 × 1024 (Pod / Dial)</option>
                    <option value="1920x1080">1920 × 1080 (Full HD Panel)</option>
                    <option value="2560x1440">2560 × 1440 (QHD Panel)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    onClick={() => setRasterCfg((c) => ({ ...c, seed: (c.seed % 99) + 1 }))}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Variant #{rasterCfg.seed}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-[11px] text-slate-400">
                  <span className="block mb-1">Surface Tint</span>
                  <input
                    type="color"
                    value={rasterCfg.baseTint}
                    onChange={(e) => setRasterCfg((c) => ({ ...c, baseTint: e.target.value }))}
                    className="w-full h-8 rounded bg-[#0A0C10] border border-slate-800 cursor-pointer"
                  />
                </label>
                <label className="block text-[11px] text-slate-400">
                  <span className="block mb-1">Backlight / Accent</span>
                  <input
                    type="color"
                    value={rasterCfg.glowColor}
                    onChange={(e) => setRasterCfg((c) => ({ ...c, glowColor: e.target.value }))}
                    className="w-full h-8 rounded bg-[#0A0C10] border border-slate-800 cursor-pointer"
                  />
                </label>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-300">Grain / Weave Roughness</span>
                    <span className="font-mono text-slate-400">{rasterCfg.roughness}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={rasterCfg.roughness}
                    onChange={(e) => setRasterCfg((c) => ({ ...c, roughness: Number(e.target.value) }))}
                    className="w-full accent-red-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-300">Glass Glare Overlay</span>
                    <span className="font-mono text-slate-400">{rasterCfg.glassGlare}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={rasterCfg.glassGlare}
                    onChange={(e) => setRasterCfg((c) => ({ ...c, glassGlare: Number(e.target.value) }))}
                    className="w-full accent-red-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-300">Lighting Angle</span>
                    <span className="font-mono text-slate-400">{rasterCfg.lightAngleDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={rasterCfg.lightAngleDeg}
                    onChange={(e) =>
                      setRasterCfg((c) => ({ ...c, lightAngleDeg: Number(e.target.value) }))
                    }
                    className="w-full accent-red-500"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#11151C] border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">Raster Texture Render</h3>
                  <p className="text-xs text-slate-400">
                    Target Export: {rasterCfg.resolution.replace('x', ' × ')} PNG
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      const fullPng = renderProceduralRasterTexture(rasterCfg);
                      triggerDataUrlDownload(
                        `panelforge-${rasterCfg.material}-${rasterCfg.resolution}.png`,
                        fullPng
                      );
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </button>
                  <button
                    onClick={() => {
                      const fullPng = renderProceduralRasterTexture(rasterCfg);
                      onAddRasterWidgetToPanel(
                        fullPng,
                        RASTER_MATERIAL_PRESETS.find((p) => p.id === rasterCfg.material)?.label ??
                          'Raster Texture'
                      );
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add as Layer</span>
                  </button>
                  <button
                    onClick={() => {
                      const fullPng = renderProceduralRasterTexture(rasterCfg);
                      onApplyRasterAsBackground(fullPng);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Set Panel Background</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-[380px] bg-[#07090D] border border-slate-800 rounded-xl flex flex-col justify-between overflow-hidden">
                <div className="flex-1 flex items-center justify-center p-4">
                  {rasterDataUrl && (
                    <img
                      src={rasterDataUrl}
                      alt="Raster concept texture preview"
                      referrerPolicy="no-referrer"
                      className="max-h-[460px] max-w-full rounded-lg object-contain shadow-2xl"
                    />
                  )}
                </div>
                <LiveActivityLogPanel
                  scope="vector"
                  title="Raster Preview & Render Feed"
                  variant="preview-dock"
                  defaultCollapsed
                />
              </div>

              <div className="p-3 rounded-lg bg-[#0A0C10] border border-slate-800 text-xs text-slate-400 leading-relaxed">
                <strong className="text-slate-200">Raster Limitation Note:</strong> Raster textures flatten glass glare, bevel shading, and lighting into fixed pixels. Unlike the parametric SVG bezel customiser, individual rings or reflections cannot be ungrouped after export—choose your target panel resolution ({rasterCfg.resolution}) before downloading or applying.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
