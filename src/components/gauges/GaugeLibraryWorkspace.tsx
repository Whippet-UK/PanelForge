import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Grid, Layers, Play, Plus, Sliders, Square, Trash2, Upload } from 'lucide-react';
import {
  CustomGaugePack,
  GaugeMatrixConfig,
  GaugePackCategory,
  MatrixClusterMode,
  MatrixGeometry,
  MatrixIndicator,
  MatrixScale,
  MatrixTheme,
} from '../../types/panel';
import { filesToGaugePack, sliceSpriteSheetToGaugePack } from '../../utils/gaugeGenerator';
import {
  ALL_100_MATRIX_CONFIGS,
  buildMatrixGaugePack,
  MATRIX_CLUSTER_MODES,
  MATRIX_GEOMETRIES,
  MATRIX_INDICATORS,
  MATRIX_SCALES,
  MATRIX_THEMES,
  renderMatrixGaugeSvg,
} from '../../utils/gaugeMatrix';
import { InfoTooltip } from '../help/InfoTooltip';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { pushWorkspaceActivity, setWorkspaceActiveRun } from '../../utils/liveActivityLog';

interface GaugeLibraryWorkspaceProps {
  gaugePacks: CustomGaugePack[];
  onSavePack: (pack: CustomGaugePack) => Promise<void>;
  onDeletePack: (id: string) => Promise<void>;
  onUsePackInDesigner: (pack: CustomGaugePack) => void;
}

const PACK_CATEGORIES: Array<'All' | GaugePackCategory> = [
  'All',
  'Analog & Needle',
  'Circular HUD',
  'Linear & Bars',
  'Matrix & Indicators',
  'Custom',
];

export const GaugeLibraryWorkspace: React.FC<GaugeLibraryWorkspaceProps> = ({
  gaugePacks,
  onSavePack,
  onDeletePack,
  onUsePackInDesigner,
}) => {
  const [selectedPackId, setSelectedPackId] = useState<string>(gaugePacks[0]?.id ?? '');
  const [categoryFilter, setCategoryFilter] = useState<'All' | GaugePackCategory>('All');
  const [importMode, setImportMode] = useState<'preview' | 'matrix' | 'multi-file' | 'sprite-sheet'>('preview');
  const [testStateIdx, setTestStateIdx] = useState<number>(64);
  const [autoSweep, setAutoSweep] = useState<boolean>(false);

  // 100-Variation Matrix configurator & filters
  const [matrixConfig, setMatrixConfig] = useState<GaugeMatrixConfig>({
    geometry: 'arc-270',
    indicator: 'gradient',
    scale: 'graduated',
    theme: 'dark',
    clusterMode: 'traffic-light',
    segmentCount: 20,
    skeuomorphicBezel: false,
    targetMarkerPct: 75,
    backgroundMode: 'transparent',
  });
  const [matrixFilterGeom, setMatrixFilterGeom] = useState<'all' | MatrixGeometry>('all');
  const [matrixFilterInd, setMatrixFilterInd] = useState<'all' | MatrixIndicator>('all');
  const [matrixFilterTheme, setMatrixFilterTheme] = useState<'all' | MatrixTheme>('all');
  const [matrixSaving, setMatrixSaving] = useState(false);

  // Multi-file upload state
  const [multiName, setMultiName] = useState('My Custom 100-State Gauge');
  const [multiFiles, setMultiFiles] = useState<File[]>([]);
  const [reverseOrder, setReverseOrder] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [removeImportedBackground, setRemoveImportedBackground] = useState(false);
  const [importBackgroundTolerance, setImportBackgroundTolerance] = useState(42);

  // Sprite sheet slicer state
  const [spriteFile, setSpriteFile] = useState<File | null>(null);
  const [spritePreviewUrl, setSpritePreviewUrl] = useState<string | null>(null);
  const [spriteName, setSpriteName] = useState('Sliced 100-State Gauge');
  const [spriteCols, setSpriteCols] = useState(10);
  const [spriteRows, setSpriteRows] = useState(10);
  const [spriteTotalFrames, setSpriteTotalFrames] = useState(100);
  const [spriteOrder, setSpriteOrder] = useState<'row-major' | 'column-major'>('row-major');

  const multiInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const spriteInputRef = useRef<HTMLInputElement | null>(null);

  const filteredPacks = useMemo(() => {
    if (categoryFilter === 'All') return gaugePacks;
    return gaugePacks.filter((p) => (p.category ?? 'Custom') === categoryFilter);
  }, [gaugePacks, categoryFilter]);

  const selectedPack = useMemo(
    () => gaugePacks.find((p) => p.id === selectedPackId) ?? filteredPacks[0] ?? gaugePacks[0],
    [gaugePacks, filteredPacks, selectedPackId]
  );

  // Auto-sweep animation for testing all 0-100 states smoothly
  useEffect(() => {
    if (!autoSweep) return;
    const maxIdx = importMode === 'matrix' ? 100 : Math.max(1, (selectedPack?.frameCount ?? 101) - 1);
    let dir = 1;
    const timer = window.setInterval(() => {
      setTestStateIdx((prev) => {
        if (prev >= maxIdx) dir = -1;
        if (prev <= 0) dir = 1;
        return Math.max(0, Math.min(maxIdx, prev + dir));
      });
    }, 35);
    return () => window.clearInterval(timer);
  }, [autoSweep, importMode, selectedPack]);

  // Clamp state slider when switching packs
  useEffect(() => {
    if (selectedPack && importMode === 'preview') {
      setTestStateIdx((prev) => Math.min(prev, Math.max(0, selectedPack.frameCount - 1)));
    }
  }, [selectedPack, importMode]);

  const filteredMatrixConfigs = useMemo(() => {
    return ALL_100_MATRIX_CONFIGS.filter((entry) => {
      if (matrixFilterGeom !== 'all' && entry.config.geometry !== matrixFilterGeom) return false;
      if (matrixFilterInd !== 'all' && entry.config.indicator !== matrixFilterInd) return false;
      if (matrixFilterTheme !== 'all' && entry.config.theme !== matrixFilterTheme) return false;
      return true;
    });
  }, [matrixFilterGeom, matrixFilterInd, matrixFilterTheme]);

  const handleSaveMatrixPack = async (cfg: GaugeMatrixConfig, addToPanel: boolean) => {
    setMatrixSaving(true);
    const startedAt = Date.now();
    setWorkspaceActiveRun('gauges', {
      active: true,
      stepLabel: 'Building 101-state matrix pack',
      startedAt,
      steps: [
        { id: 'render', label: `Render ${cfg.geometry} (${cfg.indicator})`, status: 'active' },
        { id: 'save', label: addToPanel ? 'Save & add to panel' : 'Save pack to library', status: 'pending' },
      ],
    });
    pushWorkspaceActivity({
      scope: 'gauges',
      tone: 'normal',
      title: 'Building 101-state gauge matrix pack',
      detail: `${cfg.geometry} · ${cfg.indicator} · ${cfg.theme}`,
      source: 'Matrix',
    });
    try {
      const pack = buildMatrixGaugePack(cfg);
      setWorkspaceActiveRun('gauges', {
        active: true,
        stepLabel: 'Saving matrix pack',
        startedAt,
        steps: [
          { id: 'render', label: `Render ${cfg.geometry} (${cfg.indicator})`, status: 'done' },
          { id: 'save', label: addToPanel ? 'Save & add to panel' : 'Save pack to library', status: 'active' },
        ],
      });
      await onSavePack(pack);
      setSelectedPackId(pack.id);
      pushWorkspaceActivity({
        scope: 'gauges',
        tone: 'success',
        title: `Saved matrix pack "${pack.name}" (${pack.frameCount} states)`,
        detail: addToPanel ? 'Added straight to active Designer panel' : 'Stored in Gauge Library',
        source: 'Matrix',
      });
      if (addToPanel) {
        onUsePackInDesigner(pack);
      } else {
        setImportMode('preview');
      }
    } catch (err) {
      pushWorkspaceActivity({
        scope: 'gauges',
        tone: 'error',
        title: 'Failed to save matrix gauge pack',
        detail: err instanceof Error ? err.message : undefined,
        source: 'Matrix',
      });
    } finally {
      setWorkspaceActiveRun('gauges', { active: false, stepLabel: '', startedAt: null });
      setMatrixSaving(false);
    }
  };

  const handleMultiFileSelect = (filesList: FileList | null) => {
    if (!filesList) return;
    const arr = Array.from(filesList).filter(
      (f) => /\.(png|webp|jpg|jpeg|svg|gif)$/i.test(f.name) || f.type.startsWith('image/')
    );
    arr.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
    setMultiFiles(arr);
    setErrorMsg(null);
    pushWorkspaceActivity({
      scope: 'gauges',
      tone: 'normal',
      title: `Queued ${arr.length} image frames for sequence import`,
      detail: arr.length > 0 ? `${arr[0].name} → ${arr[arr.length - 1].name}` : undefined,
      source: 'Import',
    });
  };

  const handleCreateMultiPack = async () => {
    if (multiFiles.length < 2) {
      setErrorMsg('Select at least 2 ordered image frames (up to 100+ states).');
      return;
    }
    const startedAt = Date.now();
    try {
      setBusyMessage(`Importing ${multiFiles.length} gauge frames...`);
      setErrorMsg(null);
      setWorkspaceActiveRun('gauges', {
        active: true,
        stepLabel: `Importing ${multiFiles.length} sequence frames`,
        startedAt,
        steps: [
          { id: 'decode', label: `Decode & normalize ${multiFiles.length} frames`, status: 'active' },
          { id: 'store', label: 'Save pack to IndexedDB', status: 'pending' },
        ],
      });
      pushWorkspaceActivity({
        scope: 'gauges',
        tone: 'normal',
        title: `Processing ${multiFiles.length} image frames into "${multiName}"`,
        detail: removeImportedBackground ? `Auto-cutout tolerance ${importBackgroundTolerance}` : 'Direct PNG/SVG sequence',
        source: 'Import',
      });
      const pack = await filesToGaugePack(multiFiles, multiName, reverseOrder, removeImportedBackground ? importBackgroundTolerance : undefined);
      setWorkspaceActiveRun('gauges', {
        active: true,
        stepLabel: 'Saving imported gauge pack',
        startedAt,
        steps: [
          { id: 'decode', label: `Decode & normalize ${multiFiles.length} frames`, status: 'done' },
          { id: 'store', label: 'Save pack to IndexedDB', status: 'active' },
        ],
      });
      await onSavePack(pack);
      setSelectedPackId(pack.id);
      setImportMode('preview');
      setMultiFiles([]);
      pushWorkspaceActivity({
        scope: 'gauges',
        tone: 'success',
        title: `Imported "${pack.name}" (${pack.frameCount} states)`,
        detail: 'Ready for Designer binding',
        source: 'Import',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process image sequence.';
      setErrorMsg(msg);
      pushWorkspaceActivity({
        scope: 'gauges',
        tone: 'error',
        title: 'Multi-frame sequence import failed',
        detail: msg,
        source: 'Import',
      });
    } finally {
      setWorkspaceActiveRun('gauges', { active: false, stepLabel: '', startedAt: null });
      setBusyMessage(null);
    }
  };

  const handleSpriteSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSpriteFile(file);
    setErrorMsg(null);
    const url = URL.createObjectURL(file);
    setSpritePreviewUrl(url);
    pushWorkspaceActivity({
      scope: 'gauges',
      tone: 'normal',
      title: `Loaded sprite sheet "${file.name}"`,
      detail: `${Math.round(file.size / 1024)} KB`,
      source: 'Slicer',
    });
    e.target.value = '';
  };

  const handleSliceSpriteSheet = async () => {
    if (!spriteFile) {
      setErrorMsg('Upload a sprite sheet image first.');
      return;
    }
    const startedAt = Date.now();
    try {
      setBusyMessage(`Slicing ${spriteTotalFrames} states from sprite sheet...`);
      setErrorMsg(null);
      setWorkspaceActiveRun('gauges', {
        active: true,
        stepLabel: `Slicing ${spriteCols}×${spriteRows} sprite sheet`,
        startedAt,
        steps: [
          { id: 'extract', label: `Extract ${spriteTotalFrames} frames (${spriteOrder})`, status: 'active' },
          { id: 'save', label: 'Save gauge pack', status: 'pending' },
        ],
      });
      pushWorkspaceActivity({
        scope: 'gauges',
        tone: 'normal',
        title: `Slicing "${spriteName}" from ${spriteFile.name}`,
        detail: `${spriteCols}×${spriteRows} grid · ${spriteTotalFrames} states (${spriteOrder})`,
        source: 'Slicer',
      });
      const pack = await sliceSpriteSheetToGaugePack({
        file: spriteFile,
        name: spriteName,
        columns: Math.max(1, spriteCols),
        rows: Math.max(1, spriteRows),
        totalFrames: Math.max(2, spriteTotalFrames),
        order: spriteOrder,
        backgroundTolerance: removeImportedBackground ? importBackgroundTolerance : undefined,
      });
      setWorkspaceActiveRun('gauges', {
        active: true,
        stepLabel: 'Saving sliced gauge pack',
        startedAt,
        steps: [
          { id: 'extract', label: `Extract ${spriteTotalFrames} frames (${spriteOrder})`, status: 'done' },
          { id: 'save', label: 'Save gauge pack', status: 'active' },
        ],
      });
      await onSavePack(pack);
      setSelectedPackId(pack.id);
      setImportMode('preview');
      pushWorkspaceActivity({
        scope: 'gauges',
        tone: 'success',
        title: `Sliced "${pack.name}" (${pack.frameCount} states)`,
        detail: 'Stored in Gauge Library',
        source: 'Slicer',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sprite sheet slicing failed.';
      setErrorMsg(msg);
      pushWorkspaceActivity({
        scope: 'gauges',
        tone: 'error',
        title: 'Sprite sheet slicing failed',
        detail: msg,
        source: 'Slicer',
      });
    } finally {
      setWorkspaceActiveRun('gauges', { active: false, stepLabel: '', startedAt: null });
      setBusyMessage(null);
    }
  };

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden bg-[#0A0C10]">
      {/* Left Pack List */}
      <aside className="w-[320px] shrink-0 bg-[#11151C] border-r border-slate-800 flex flex-col min-h-0">
        <div className="p-4 border-b border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">100-State Gauge Packs</h2>
            <span className="text-xs font-mono text-slate-400">{filteredPacks.length}</span>
          </div>

          <button
            onClick={() => setImportMode('matrix')}
            className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              importMode === 'matrix'
                ? 'bg-red-600 text-white'
                : 'bg-[#161B24] hover:bg-[#1E2532] border border-red-500/40 text-red-300'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>100-Variation Matrix Builder</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setImportMode('multi-file')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                importMode === 'multi-file'
                  ? 'bg-red-600 text-white'
                  : 'bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-slate-200'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Frames</span>
            </button>
            <button
              onClick={() => setImportMode('sprite-sheet')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                importMode === 'sprite-sheet'
                  ? 'bg-red-600 text-white'
                  : 'bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-slate-200'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Slice Sheet</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1 pt-1">
            {PACK_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-red-600/20 text-red-300 border border-red-500/40'
                    : 'bg-[#161B24] text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filteredPacks.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              No packs in {categoryFilter} yet.
            </p>
          ) : (
            filteredPacks.map((pack) => {
              const active = selectedPack?.id === pack.id && importMode === 'preview';
              const sampleFrame = pack.frames[Math.floor((pack.frames.length - 1) * 0.68)] ?? pack.frames[0];
              return (
                <div
                  key={pack.id}
                  onClick={() => {
                    setSelectedPackId(pack.id);
                    setImportMode('preview');
                  }}
                  className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                    active
                      ? 'bg-red-600/15 border-red-500/50'
                      : 'bg-[#161B24] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="w-11 h-11 rounded bg-[#0A0C10] border border-slate-800 flex items-center justify-center shrink-0 overflow-hidden p-1">
                    {sampleFrame && (
                      <img
                        src={sampleFrame}
                        alt={pack.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-100 truncate">{pack.name}</div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                      {pack.category ?? 'Custom'} · {pack.frameCount} states
                    </div>
                  </div>
                  {pack.sourceType !== 'builtin' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        pushWorkspaceActivity({
                          scope: 'gauges',
                          tone: 'warn',
                          title: `Deleted gauge pack "${pack.name}"`,
                          detail: `${pack.frameCount} states removed`,
                          source: 'Library',
                        });
                        onDeletePack(pack.id);
                      }}
                      className="p-1 text-slate-400 hover:text-red-400 shrink-0"
                      title="Delete gauge pack"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Studio Stage */}
      <main className="flex-1 overflow-y-auto p-6">
        {importMode === 'matrix' && (
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-100">
                  100-Variation Gauge Matrix Studio (5 × 5 × 2 × 2)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Combine 5 geometries, 5 indicator styles, 2 scale types, and 2 themes—plus traffic-light zones (0–60 / 61–85 / 86–100), target pins, and skeuomorphic bezels.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setAutoSweep((v) => !v)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    autoSweep
                      ? 'bg-slate-700 text-white'
                      : 'bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-slate-200'
                  }`}
                >
                  {autoSweep ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{autoSweep ? 'Stop Sweep' : 'Sweep 0 → 100%'}</span>
                </button>
                <button
                  onClick={() => handleSaveMatrixPack(matrixConfig, false)}
                  disabled={matrixSaving}
                  className="px-3.5 py-2 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-slate-200 text-xs font-medium whitespace-nowrap disabled:opacity-50"
                >
                  Save 101-State Pack
                </button>
                <button
                  onClick={() => handleSaveMatrixPack(matrixConfig, true)}
                  disabled={matrixSaving}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add to Active Panel</span>
                </button>
              </div>
            </div>

            {/* Interactive 4-Variable Builder */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#11151C] border border-slate-800 rounded-xl p-5">
              <div className="lg:col-span-4 flex flex-col items-center justify-between border border-slate-800 rounded-lg p-5" style={{ backgroundColor: matrixConfig.backgroundMode === 'opaque' ? '#394150' : '#07090D', backgroundImage: matrixConfig.backgroundMode === 'transparent' ? 'linear-gradient(45deg,#151922 25%,transparent 25%),linear-gradient(-45deg,#151922 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#151922 75%),linear-gradient(-45deg,transparent 75%,#151922 75%)' : undefined, backgroundSize: matrixConfig.backgroundMode === 'transparent' ? '20px 20px' : undefined, backgroundPosition: matrixConfig.backgroundMode === 'transparent' ? '0 0,0 10px,10px -10px,-10px 0' : undefined }}>
                <div className="w-full flex items-center justify-between text-xs text-slate-400">
                  <span>Live Preview</span>
                  <span className="font-mono tabular-nums text-slate-200">{testStateIdx}%</span>
                </div>
                <div className="my-4 w-48 h-48 flex items-center justify-center">
                  <img
                    src={renderMatrixGaugeSvg(matrixConfig, testStateIdx)}
                    alt="Matrix preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="w-full space-y-1.5">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={testStateIdx}
                    onChange={(e) => {
                      setAutoSweep(false);
                      setTestStateIdx(Number(e.target.value));
                    }}
                    className="w-full accent-red-500"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-slate-400">
                    <span>0 Normal</span>
                    <span>61 Warn</span>
                    <span>86+ Crit</span>
                  </div>
                </div>
                <LiveActivityLogPanel
                  scope="gauges"
                  title="Gauge Preview & Build Feed"
                  variant="preview-dock"
                  defaultCollapsed
                  className="w-full mt-3 rounded-md border border-slate-800"
                />
              </div>

              <div className="lg:col-span-8 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    1. Geometry (5 Types)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {MATRIX_GEOMETRIES.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => setMatrixConfig((c) => ({ ...c, geometry: g.id }))}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          matrixConfig.geometry === g.id
                            ? 'bg-red-600 text-white'
                            : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    2. Indicator Style (5 Types)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {MATRIX_INDICATORS.map((ind) => (
                      <button
                        key={ind.id}
                        onClick={() => setMatrixConfig((c) => ({ ...c, indicator: ind.id }))}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          matrixConfig.indicator === ind.id
                            ? 'bg-red-600 text-white'
                            : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        {ind.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      3. Scale & Ticks (2 Types)
                    </label>
                    <div className="flex gap-2">
                      {MATRIX_SCALES.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => setMatrixConfig((c) => ({ ...c, scale: s.id }))}
                          className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            matrixConfig.scale === s.id
                              ? 'bg-red-600 text-white'
                              : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      4. Theme Surface (2 Types)
                    </label>
                    <div className="flex gap-2">
                      {MATRIX_THEMES.map((t) => (
                        <button
                          key={t.id}
                          onClick={() => setMatrixConfig((c) => ({ ...c, theme: t.id }))}
                          className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            matrixConfig.theme === t.id
                              ? 'bg-red-600 text-white'
                              : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
                  <div>
                    <label className="flex items-center gap-1 text-xs text-slate-400 mb-1">
                      <span>Threshold / Cluster Mode</span>
                      <InfoTooltip
                        label="Cluster Color Mode"
                        description="Colors the gauge track and indicator dynamically by state: Traffic-Light shifts Green -> Amber -> Red at 61% and 86%, or choose Sport / Eco / Cyan HUD palettes."
                      />
                    </label>
                    <select
                      value={matrixConfig.clusterMode ?? 'traffic-light'}
                      onChange={(e) =>
                        setMatrixConfig((c) => ({
                          ...c,
                          clusterMode: e.target.value as MatrixClusterMode,
                        }))
                      }
                      className="w-full bg-[#0A0C10] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      {MATRIX_CLUSTER_MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-1 text-xs text-slate-400 mb-1">
                      <span>Segmented Track Ticks</span>
                      <InfoTooltip
                        label="Segmented Tick Count"
                        description="Applies when Indicator Style is Segmented Bars, splitting the sweep into 10, 20, or 100 individual LED blocks."
                      />
                    </label>
                    <select
                      value={matrixConfig.segmentCount ?? 20}
                      onChange={(e) =>
                        setMatrixConfig((c) => ({
                          ...c,
                          segmentCount: Number(e.target.value) as 10 | 20 | 100,
                        }))
                      }
                      className="w-full bg-[#0A0C10] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      <option value={10}>10 Discrete Ticks</option>
                      <option value={20}>20 Precision Ticks</option>
                      <option value={100}>100 Fine Ticks</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="flex items-center gap-1 text-xs text-slate-400">
                        <span>Target Pin (%)</span>
                        <InfoTooltip
                          label="Reference Target Pin"
                          description="Draws an accent tick pin at the chosen percentage (0–100) so thermal or load ceilings are easy to spot at a glance."
                        />
                      </label>
                      <input
                        type="checkbox"
                        checked={matrixConfig.targetMarkerPct !== null && matrixConfig.targetMarkerPct !== undefined}
                        onChange={(e) =>
                          setMatrixConfig((c) => ({
                            ...c,
                            targetMarkerPct: e.target.checked ? 75 : null,
                          }))
                        }
                        className="accent-red-500"
                      />
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      disabled={matrixConfig.targetMarkerPct === null || matrixConfig.targetMarkerPct === undefined}
                      value={matrixConfig.targetMarkerPct ?? 75}
                      onChange={(e) =>
                        setMatrixConfig((c) => ({
                          ...c,
                          targetMarkerPct: Math.max(0, Math.min(100, Number(e.target.value))),
                        }))
                      }
                      className="w-full bg-[#0A0C10] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-100 disabled:opacity-40"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={Boolean(matrixConfig.skeuomorphicBezel)}
                    onChange={(e) =>
                      setMatrixConfig((c) => ({ ...c, skeuomorphicBezel: e.target.checked }))
                    }
                    className="accent-red-500"
                  />
                  <span>Skeuomorphic Brushed-Metal Cluster Bezel</span>
                  <InfoTooltip
                    label="Skeuomorphic Bezel Ring"
                    description="Adds a machined metallic outer bezel and recessed inner ring around radial gauges."
                  />
                </label>
                <label className="block text-xs text-slate-300 pt-1">
                  <span className="inline-flex items-center gap-1">
                    Gauge background
                    <InfoTooltip
                      label="Gauge Alpha Background"
                      description="Defaults to Transparent so gauges float cleanly over any chassis plate or wallpaper in Designer and Display Window."
                    />
                  </span>
                  <select
                    value={matrixConfig.backgroundMode ?? 'transparent'}
                    onChange={(e) => setMatrixConfig((c) => ({ ...c, backgroundMode: e.target.value as GaugeMatrixConfig['backgroundMode'] }))}
                    className="mt-1 w-full bg-[#0A0C10] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="style">Use style default</option>
                    <option value="opaque">Opaque canvas</option>
                    <option value="transparent">Transparent (preserve alpha)</option>
                  </select>
                  <span className="block text-[10px] text-slate-500 mt-1">Transparent SVG alpha is retained in saved gauge frames.</span>
                </label>
              </div>
            </div>

            {/* Full 100-Variation Matrix Browser */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-100">
                  Full Matrix Library ({filteredMatrixConfigs.length} of 100 variations)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={matrixFilterGeom}
                    onChange={(e) => setMatrixFilterGeom(e.target.value as 'all' | MatrixGeometry)}
                    className="bg-[#11151C] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="all">All Geometries (5)</option>
                    {MATRIX_GEOMETRIES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={matrixFilterInd}
                    onChange={(e) => setMatrixFilterInd(e.target.value as 'all' | MatrixIndicator)}
                    className="bg-[#11151C] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="all">All Indicators (5)</option>
                    {MATRIX_INDICATORS.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={matrixFilterTheme}
                    onChange={(e) => setMatrixFilterTheme(e.target.value as 'all' | MatrixTheme)}
                    className="bg-[#11151C] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="all">All Themes (2)</option>
                    {MATRIX_THEMES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                {filteredMatrixConfigs.map((item) => {
                  const mergedConfig: GaugeMatrixConfig = {
                    ...item.config,
                    clusterMode: matrixConfig.clusterMode,
                    segmentCount: matrixConfig.segmentCount,
                    skeuomorphicBezel: matrixConfig.skeuomorphicBezel,
                    targetMarkerPct: matrixConfig.targetMarkerPct,
                    backgroundMode: matrixConfig.backgroundMode,
                  };
                  const isActive =
                    matrixConfig.geometry === item.config.geometry &&
                    matrixConfig.indicator === item.config.indicator &&
                    matrixConfig.scale === item.config.scale &&
                    matrixConfig.theme === item.config.theme;
                  return (
                    <div
                      key={item.code}
                      onClick={() => setMatrixConfig(mergedConfig)}
                      className={`flex flex-col rounded-lg border p-3 cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-red-600/15 border-red-500/60'
                          : 'bg-[#11151C] border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-2">
                        <span>{item.code}</span>
                        <span>{item.config.theme === 'dark' ? 'Dark' : 'Light'}</span>
                      </div>
                      <div
                        className="h-24 rounded-md flex items-center justify-center p-2 mb-2"
                        style={{ backgroundColor: matrixConfig.backgroundMode === 'opaque' ? '#394150' : matrixConfig.backgroundMode === 'transparent' ? 'transparent' : item.config.theme === 'light' ? '#F1F5F9' : '#07090D', backgroundImage: matrixConfig.backgroundMode === 'transparent' ? 'linear-gradient(45deg,#151922 25%,transparent 25%),linear-gradient(-45deg,#151922 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#151922 75%),linear-gradient(-45deg,transparent 75%,#151922 75%)' : undefined, backgroundSize: matrixConfig.backgroundMode === 'transparent' ? '16px 16px' : undefined, backgroundPosition: matrixConfig.backgroundMode === 'transparent' ? '0 0,0 8px,8px -8px,-8px 0' : undefined }}
                      >
                        <img
                          src={renderMatrixGaugeSvg(mergedConfig, testStateIdx)}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="text-[11px] font-medium text-slate-200 truncate mb-2">
                        {item.name}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSaveMatrixPack(mergedConfig, true);
                        }}
                        className="w-full py-1 px-2 rounded bg-[#161B24] hover:bg-red-600 hover:text-white border border-slate-800 text-[11px] font-medium text-slate-300 transition-colors"
                      >
                        + Add to Panel
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {importMode === 'multi-file' && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-100">Import 100-State Image Sequence</h3>
              <p className="text-sm text-slate-400 mt-1">
                Select or drop your numbered PNG, WebP, or SVG frames (e.g., gauge_00.png through gauge_99.png or 1.png through 100.png). Files are naturally sorted numerically and saved locally.
              </p>
            </div>

            <div className="space-y-4 bg-[#11151C] border border-slate-800 rounded-xl p-5">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={removeImportedBackground} onChange={(e) => setRemoveImportedBackground(e.target.checked)} className="accent-red-500" />
                <span>Remove flat edge background from each imported gauge frame</span>
                <InfoTooltip
                  label="Edge Alpha Cutout"
                  description="Flood-fills uniform solid corners/backgrounds to transparent PNG alpha on import. Increase tolerance if anti-aliased fringes remain."
                />
              </label>
              {removeImportedBackground && <div className="flex items-center gap-3 text-xs text-slate-400">Tolerance <input type="range" min={1} max={120} value={importBackgroundTolerance} onChange={(e) => setImportBackgroundTolerance(Number(e.target.value))} className="flex-1 accent-red-500" /><span className="font-mono">{importBackgroundTolerance}</span></div>}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Gauge Pack Name</label>
                <input
                  type="text"
                  value={multiName}
                  onChange={(e) => setMultiName(e.target.value)}
                  className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-red-500"
                />
              </div>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleMultiFileSelect(e.dataTransfer.files);
                }}
                className="border-2 border-dashed border-slate-700 hover:border-red-500/60 rounded-xl p-8 text-center bg-[#0D1016] transition-colors"
              >
                <Layers className="w-8 h-8 text-red-400 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-200">
                  Drag and drop up to 100+ gauge images here
                </p>
                <p className="text-xs text-slate-400 mt-1 mb-4">
                  Supports PNG with transparency, WebP, JPG, or SVG
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => multiInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Select Image Files</span>
                  </button>
                  <button
                    onClick={() => folderInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-slate-200 text-xs font-medium"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Select Folder</span>
                  </button>
                </div>
                <input
                  ref={multiInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => handleMultiFileSelect(e.target.files)}
                  className="hidden"
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  webkitdirectory=""
                  onChange={(e) => handleMultiFileSelect(e.target.files)}
                  className="hidden"
                />
              </div>

              {multiFiles.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-emerald-400">
                      {multiFiles.length} frames queued ({multiFiles[0].name} → {multiFiles[multiFiles.length - 1].name})
                    </span>
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={reverseOrder}
                        onChange={(e) => setReverseOrder(e.target.checked)}
                        className="accent-red-500"
                      />
                      <span>Reverse order (100 → 0)</span>
                    </label>
                  </div>

                  <div className="max-h-36 overflow-y-auto bg-[#0A0C10] border border-slate-800 rounded-lg p-2.5 grid grid-cols-4 gap-1.5 text-[11px] font-mono text-slate-400">
                    {(reverseOrder ? [...multiFiles].reverse() : multiFiles).slice(0, 40).map((f, i) => (
                      <div key={f.name + i} className="truncate">
                        {i}: {f.name}
                      </div>
                    ))}
                    {multiFiles.length > 40 && (
                      <div className="col-span-4 text-slate-500 pt-1">
                        + {multiFiles.length - 40} more frames...
                      </div>
                    )}
                  </div>
                </div>
              )}

              {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setImportMode('preview')}
                  className="px-4 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateMultiPack}
                  disabled={multiFiles.length < 2 || Boolean(busyMessage)}
                  className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-medium"
                >
                  {busyMessage ?? `Save ${multiFiles.length || ''}-State Gauge Pack`}
                </button>
              </div>
            </div>
          </div>
        )}

        {importMode === 'sprite-sheet' && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-100">Slice Sprite Sheet into Multi-State Gauge</h3>
              <p className="text-sm text-slate-400 mt-1">
                Upload a single grid sprite sheet (for example 10 columns × 10 rows = 100 states) and slice it into individual frames in-browser.
              </p>
            </div>

            <div className="bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-4">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={removeImportedBackground} onChange={(e) => setRemoveImportedBackground(e.target.checked)} className="accent-red-500" />
                Remove flat edge background from every sliced gauge state
              </label>
              {removeImportedBackground && <div className="flex items-center gap-3 text-xs text-slate-400">Tolerance <input type="range" min={1} max={120} value={importBackgroundTolerance} onChange={(e) => setImportBackgroundTolerance(Number(e.target.value))} className="flex-1 accent-red-500" /><span className="font-mono">{importBackgroundTolerance}</span></div>}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Gauge Pack Name</label>
                  <input
                    type="text"
                    value={spriteName}
                    onChange={(e) => setSpriteName(e.target.value)}
                    className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Scan Direction</label>
                  <select
                    value={spriteOrder}
                    onChange={(e) => setSpriteOrder(e.target.value as 'row-major' | 'column-major')}
                    className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="row-major">Left-to-Right, Top-to-Bottom</option>
                    <option value="column-major">Top-to-Bottom, Left-to-Right</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Columns</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={spriteCols}
                    onChange={(e) => setSpriteCols(Number(e.target.value))}
                    className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-sm font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Rows</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={spriteRows}
                    onChange={(e) => setSpriteRows(Number(e.target.value))}
                    className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-sm font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Total States</label>
                  <input
                    type="number"
                    min={2}
                    max={400}
                    value={spriteTotalFrames}
                    onChange={(e) => setSpriteTotalFrames(Number(e.target.value))}
                    className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-sm font-mono text-slate-100"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => spriteInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{spriteFile ? spriteFile.name : 'Choose Sprite Sheet Image'}</span>
                </button>
                <input
                  ref={spriteInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleSpriteSelect}
                  className="hidden"
                />
              </div>

              {spritePreviewUrl && (
                <div className="relative bg-[#07090D] border border-slate-800 rounded-lg overflow-hidden max-h-80 flex items-center justify-center">
                  <div className="relative inline-block">
                    <img
                      src={spritePreviewUrl}
                      alt="Sprite sheet preview"
                      referrerPolicy="no-referrer"
                      className="max-h-72 object-contain block"
                    />
                    <div
                      className="absolute inset-0 pointer-events-none grid"
                      style={{
                        gridTemplateColumns: `repeat(${Math.max(1, spriteCols)}, 1fr)`,
                        gridTemplateRows: `repeat(${Math.max(1, spriteRows)}, 1fr)`,
                      }}
                    >
                      {Array.from({ length: Math.max(1, spriteCols * spriteRows) }).map((_, i) => (
                        <div key={i} className="border border-red-500/40" />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setImportMode('preview')}
                  className="px-4 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSliceSpriteSheet}
                  disabled={!spriteFile || Boolean(busyMessage)}
                  className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-xs font-medium"
                >
                  {busyMessage ?? 'Slice & Save Gauge Pack'}
                </button>
              </div>
            </div>
          </div>
        )}

        {importMode === 'preview' && selectedPack && (
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-100">{selectedPack.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedPack.category ?? 'Custom'} · {selectedPack.description} · {selectedPack.frameCount} total frames
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setAutoSweep((v) => !v)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                    autoSweep
                      ? 'bg-slate-700 text-white'
                      : 'bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-slate-200'
                  }`}
                >
                  {autoSweep ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{autoSweep ? 'Stop Sweep' : 'Sweep 0 → 100%'}</span>
                </button>
                <button
                  onClick={() => onUsePackInDesigner(selectedPack)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add to Active Panel</span>
                </button>
              </div>
            </div>

            {/* Interactive Frame Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#11151C] border border-slate-800 rounded-xl p-6">
              <div className="lg:col-span-5 flex flex-col items-center justify-center bg-[#07090D] border border-slate-800 rounded-lg p-6 min-h-[280px]">
                <img
                  src={selectedPack.frames[testStateIdx] ?? selectedPack.frames[0]}
                  alt={`State ${testStateIdx}`}
                  referrerPolicy="no-referrer"
                  className="w-56 h-56 object-contain"
                />
                <div className="mt-4 text-center">
                  <div className="text-xl font-mono font-bold tabular-nums text-slate-100">
                    State {testStateIdx} / {selectedPack.frameCount - 1}
                  </div>
                  <div className="text-xs font-mono text-slate-400 mt-0.5">
                    {Math.round((testStateIdx / Math.max(1, selectedPack.frameCount - 1)) * 100)}% Sensor Scale
                  </div>
                </div>
                <LiveActivityLogPanel
                  scope="gauges"
                  title="Gauge Preview & Build Feed"
                  variant="preview-dock"
                  defaultCollapsed
                  className="w-full mt-4 rounded-md border border-slate-800"
                />
              </div>

              <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300">Scrub State Index</label>
                    <span className="text-xs font-mono tabular-nums text-red-400">
                      Frame #{testStateIdx}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, selectedPack.frameCount - 1)}
                    value={testStateIdx}
                    onChange={(e) => {
                      setAutoSweep(false);
                      setTestStateIdx(Number(e.target.value));
                    }}
                    className="w-full accent-red-500"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-slate-500">
                    <span>0% (Frame 0)</span>
                    <span>50% (Frame {Math.floor((selectedPack.frameCount - 1) / 2)})</span>
                    <span>100% (Frame {selectedPack.frameCount - 1})</span>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-300 mb-2">
                    Contact Sheet (Click any state to inspect)
                  </div>
                  <div className="max-h-56 overflow-y-auto bg-[#07090D] border border-slate-800 rounded-lg p-2 grid grid-cols-10 gap-1">
                    {selectedPack.frames.map((frame, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setAutoSweep(false);
                          setTestStateIdx(idx);
                        }}
                        className={`aspect-square rounded p-0.5 border transition-colors ${
                          idx === testStateIdx
                            ? 'border-red-500 bg-red-500/20'
                            : 'border-slate-800/70 hover:border-slate-600 bg-[#0C1016]'
                        }`}
                        title={`State ${idx}`}
                      >
                        <img
                          src={frame}
                          alt={`Frame ${idx}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
