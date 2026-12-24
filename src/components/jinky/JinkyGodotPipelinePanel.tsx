import React, { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';

interface PipelineStepLog {
  step: string;
  status: 'ok' | 'skipped' | 'error';
  durationMs: number;
  message: string;
  detail?: string;
}

interface RoverPipelineResult {
  ok: boolean;
  projectDir: string;
  assetsDir: string;
  generatedFiles: string[];
  glbFiles: string[];
  blenderExecuted: boolean;
  godotImportExecuted: boolean;
  openedGodot: boolean;
  openedVscode: boolean;
  steps: PipelineStepLog[];
  summary: string;
}

export const JinkyGodotPipelinePanel: React.FC<{
  projectId: string;
  record: (type: string, data: Record<string, unknown>) => Promise<void>;
}> = ({ projectId, record }) => {
  const [title, setTitle] = useState('Rover Delivery');
  const [renderer, setRenderer] = useState<'gl_compatibility' | 'forward_plus'>('gl_compatibility');
  const [startingTime, setStartingTime] = useState(45);
  const [bonusTime, setBonusTime] = useState(10);
  const [openInGodot, setOpenInGodot] = useState(true);
  const [openInVscode, setOpenInVscode] = useState(false);
  const [running, setRunning] = useState(false);
  const [openingTool, setOpeningTool] = useState<'godot' | 'vscode' | null>(null);
  const [result, setResult] = useState<RoverPipelineResult | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const runPipeline = async () => {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        `/api/jinky/projects/${encodeURIComponent(projectId)}/godot-pipeline/rover`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            renderer,
            startingTime,
            bonusTime,
            runBlender: true,
            runGodotImport: true,
            openInGodot,
            openInVscode,
          }),
        },
      );
      const payload = (await response.json()) as RoverPipelineResult & { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Automated game pipeline failed.');
      setResult(payload);
      setNotice(payload.summary);
      try {
        await record('godot.pipeline.rover.completed', {
          ok: payload.ok,
          projectDir: payload.projectDir,
          glbCount: payload.glbFiles.length,
          fileCount: payload.generatedFiles.length,
          blenderExecuted: payload.blenderExecuted,
          godotImportExecuted: payload.godotImportExecuted,
        });
      } catch {
        // Keep pipeline log visible even if history recording fails.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Automated game pipeline failed.');
    } finally {
      setRunning(false);
    }
  };

  const openTool = async (toolId: 'godot' | 'vscode') => {
    setOpeningTool(toolId);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        `/api/jinky/projects/${encodeURIComponent(projectId)}/godot-pipeline/open`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ toolId }),
        },
      );
      const payload = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) throw new Error(payload.error || `Could not open ${toolId}.`);
      setNotice(payload.message || `Opened ${toolId}.`);
      try {
        await record('godot.pipeline.opened', { toolId, projectDir: result?.projectDir ?? null });
      } catch {
        // Ignore history logging errors.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not open ${toolId}.`);
    } finally {
      setOpeningTool(null);
    }
  };

  return (
    <details className="mt-3 rounded border border-sky-500/40 bg-sky-500/5 p-2">
      <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-sky-100">
        <span>Automated 3D game pipeline (Blender 5.3 → Godot 4.8)</span>
        <InfoTooltip
          label="Automated 3D game pipeline"
          description="Runs headless Blender 5.3 to create rover.glb, ground_block.glb, package.glb, and rover_delivery.blend, closes Blender automatically, writes the complete Godot 4.8 project (project.godot Input Map, PlayerRover.tscn, Package.tscn, Main.tscn, player_rover.gd, game_manager.gd), runs Godot headless asset import and closes it, and optionally opens the finished game in Godot or VS Code."
        />
      </summary>
      <p className="mt-2 text-[10px] text-slate-300">
        No clicking through Blender or Godot menus. One click runs <strong>Blender headless → exports .glb &amp; closes → writes Godot 4.8 scenes &amp; GDScript → imports in Godot headless &amp; closes</strong>. Press <strong>F5</strong> in Godot to play.
      </p>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="block text-[11px] text-slate-300">
          Game title
          <input
            value={title}
            maxLength={80}
            onChange={(event) => setTitle(event.target.value)}
            className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
          />
        </label>
        <label className="block text-[11px] text-slate-300">
          Godot renderer
          <select
            value={renderer}
            onChange={(event) => setRenderer(event.target.value as 'gl_compatibility' | 'forward_plus')}
            className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
          >
            <option value="gl_compatibility">GL Compatibility (lightest VRAM)</option>
            <option value="forward_plus">Forward+ (richer lighting)</option>
          </select>
        </label>
        <label className="block text-[11px] text-slate-300">
          Starting time ({startingTime}s)
          <input
            type="range"
            min={15}
            max={120}
            step={5}
            value={startingTime}
            onChange={(event) => setStartingTime(Number(event.target.value))}
            className="mt-1 w-full accent-sky-400"
          />
        </label>
        <label className="block text-[11px] text-slate-300">
          Bonus time per delivery (+{bonusTime}s)
          <input
            type="range"
            min={5}
            max={30}
            step={1}
            value={bonusTime}
            onChange={(event) => setBonusTime(Number(event.target.value))}
            className="mt-1 w-full accent-sky-400"
          />
        </label>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={openInGodot}
            onChange={(event) => setOpenInGodot(event.target.checked)}
            className="accent-sky-400"
          />
          <span>Open in Godot when finished</span>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={openInVscode}
            onChange={(event) => setOpenInVscode(event.target.checked)}
            className="accent-sky-400"
          />
          <span>Open folder in VS Code when finished</span>
        </label>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={running || !title.trim()}
          onClick={() => void runPipeline()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-sky-400/70 bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-100 hover:bg-sky-500/30 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" />
          {running ? 'Building (Blender → Godot)…' : 'Build Rover Delivery game automatically'}
        </button>
        {result && (
          <>
            <button
              type="button"
              disabled={openingTool !== null}
              onClick={() => void openTool('godot')}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-600 px-2.5 py-1 text-xs text-slate-100 hover:bg-slate-800 disabled:opacity-40"
            >
              <ExternalLink className="h-3 w-3" />
              {openingTool === 'godot' ? 'Opening…' : 'Open in Godot'}
            </button>
            <button
              type="button"
              disabled={openingTool !== null}
              onClick={() => void openTool('vscode')}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-600 px-2.5 py-1 text-xs text-slate-100 hover:bg-slate-800 disabled:opacity-40"
            >
              <ExternalLink className="h-3 w-3" />
              {openingTool === 'vscode' ? 'Opening…' : 'Open in VS Code'}
            </button>
          </>
        )}
      </div>

      {result && (
        <div className="mt-2 space-y-1.5 rounded border border-slate-800 bg-[#0B0F15] p-2">
          <p className="text-[10px] text-slate-300">
            Output folder: <code className="break-all text-sky-300">{result.projectDir}</code>
          </p>
          <ul className="space-y-1">
            {result.steps.map((step, index) => (
              <li key={index} className="rounded border border-slate-800/80 px-2 py-1 text-[10px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-200">{step.step}</span>
                  <span
                    className={
                      step.status === 'ok'
                        ? 'font-medium text-emerald-300'
                        : step.status === 'error'
                          ? 'font-medium text-rose-300'
                          : 'text-amber-200'
                    }
                  >
                    {step.status.toUpperCase()} · {(step.durationMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <p className="mt-0.5 text-slate-400">{step.message}</p>
                {step.detail && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[9px] text-slate-500">Process output</summary>
                    <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap rounded bg-black/40 p-1 text-[9px] text-slate-400">
                      {step.detail}
                    </pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {notice && (
        <p role="status" className="mt-2 text-[10px] text-emerald-300">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[10px] text-rose-300">
          {error}
        </p>
      )}
    </details>
  );
};
