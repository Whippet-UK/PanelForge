import React, { useEffect, useMemo, useState } from 'react';
import {
  buildGameStarter,
  DEFAULT_GAME_STARTER_CONFIG,
  GAME_STARTER_DIFFICULTIES,
  GAME_STARTER_PALETTES,
  GAME_STARTER_TEMPLATES,
  sanitizeGameStarterConfig,
  type GameStarterConfig,
  type GameStarterDifficulty,
  type GameStarterPalette,
  type GameStarterTemplate,
} from '../../../server/services/jinky-game-starter.ts';
import type { JinkyProjectHistoryEvent } from './JinkyProjectManager.tsx';
import { InfoTooltip } from '../help/InfoTooltip';

const TEMPLATE_LABELS: Record<GameStarterTemplate, string> = {
  platformer: '2D Platformer',
  'arena-dodger': 'Arena Dodger',
  'brick-breaker': 'Brick Breaker',
};

const PALETTE_LABELS: Record<GameStarterPalette, string> = {
  sky: 'Sky',
  crimson: 'Crimson Carbon',
  forest: 'Forest',
  sunset: 'Sunset',
  midnight: 'Midnight',
};

const DIFFICULTY_LABELS: Record<GameStarterDifficulty, string> = {
  chill: 'Chill',
  normal: 'Normal',
  hard: 'Hard',
};

const OBJECTIVE_LABELS: Record<GameStarterTemplate, string> = {
  platformer: 'Tokens to collect',
  'arena-dodger': 'Stars to collect',
  'brick-breaker': 'Brick density (1-20)',
};

export const JinkyGameStarter: React.FC<{
  projectId: string;
  sessionId?: string;
  loadHistory?: (projectId: string, sessionId: string) => Promise<JinkyProjectHistoryEvent[]>;
  record: (type: string, data: Record<string, unknown>) => Promise<void>;
}> = ({ projectId, sessionId, loadHistory, record }) => {
  const [config, setConfig] = useState<GameStarterConfig>(DEFAULT_GAME_STARTER_CONFIG);
  const [show, setShow] = useState(false);
  const [compactPreview, setCompactPreview] = useState(false);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!sessionId || !loadHistory) return;
    let cancelled = false;
    void loadHistory(projectId, sessionId)
      .then((events) => {
        if (cancelled) return;
        const last = [...events].reverse().find((event) => event.type === 'game.starter.saved');
        if (last?.data?.config) {
          setConfig(sanitizeGameStarterConfig(last.data.config));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectId, sessionId, loadHistory]);

  const files = useMemo(() => buildGameStarter(config), [config]);
  const preview = useMemo(
    () => files['index.html'].replace('<script src="game.js"></script>', () => '<script>' + files['game.js'] + '</script>'),
    [files],
  );

  const saveConfig = async () => {
    setSaving(true);
    setNotice('');
    try {
      await record('game.starter.saved', { config });
      setNotice('Game starter configuration saved to this session.');
    } catch {
      setNotice('Could not save game starter configuration.');
    } finally {
      setSaving(false);
    }
  };

  const exportGame = async () => {
    setExporting(true);
    setNotice('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/game-starter/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!response.ok) throw new Error((await response.json()).error || 'Export failed.');
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `${config.template}.zip`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      try {
        await record('game.starter.exported', {
          title: config.title,
          template: config.template,
          palette: config.palette,
          difficulty: config.difficulty,
        });
        setNotice(`${TEMPLATE_LABELS[config.template]} ZIP prepared.`);
      } catch {
        setNotice('ZIP prepared, but history recording failed.');
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <details className="mt-3 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer text-xs text-slate-200 flex items-center gap-1.5">
        <span>2D Game Builder starter (3 offline templates)</span>
        <InfoTooltip
          label="2D Game Builder starter"
          description="Customize and preview deterministic offline HTML5 Canvas game starters (Platformer, Arena Dodger, or Brick Breaker) with color palettes, difficulty physics, speed scaling, and goal counts, then save the config or export a standalone ZIP."
        />
      </summary>
      <p className="mt-2 text-[10px] text-slate-400">
        Choose a playable offline Canvas template, tune theme and gameplay parameters, save to project history, preview live in an isolated sandbox, or export a self-contained ZIP. Uses deterministic templates, not model-generated code.
      </p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="block text-[11px] text-slate-300">
          Game template
          <select
            value={config.template}
            onChange={(e) => setConfig((prev) => sanitizeGameStarterConfig({ ...prev, template: e.target.value }))}
            className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
          >
            {GAME_STARTER_TEMPLATES.map((template) => (
              <option key={template} value={template}>
                {TEMPLATE_LABELS[template]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[11px] text-slate-300">
          Game title
          <input
            value={config.title}
            maxLength={100}
            onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value }))}
            className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
          />
        </label>
        <label className="block text-[11px] text-slate-300">
          Color palette
          <select
            value={config.palette}
            onChange={(e) => setConfig((prev) => sanitizeGameStarterConfig({ ...prev, palette: e.target.value }))}
            className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
          >
            {GAME_STARTER_PALETTES.map((palette) => (
              <option key={palette} value={palette}>
                {PALETTE_LABELS[palette]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[11px] text-slate-300">
          Difficulty
          <select
            value={config.difficulty}
            onChange={(e) => setConfig((prev) => sanitizeGameStarterConfig({ ...prev, difficulty: e.target.value }))}
            className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
          >
            {GAME_STARTER_DIFFICULTIES.map((difficulty) => (
              <option key={difficulty} value={difficulty}>
                {DIFFICULTY_LABELS[difficulty]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[11px] text-slate-300">
          Speed multiplier ({config.speedScale.toFixed(1)}x)
          <input
            type="range"
            min={0.6}
            max={1.6}
            step={0.1}
            value={config.speedScale}
            onChange={(e) => setConfig((prev) => sanitizeGameStarterConfig({ ...prev, speedScale: Number(e.target.value) }))}
            className="mt-1 w-full accent-sky-400"
          />
        </label>
        <label className="block text-[11px] text-slate-300">
          {OBJECTIVE_LABELS[config.template]} ({config.objectiveCount})
          <input
            type="range"
            min={1}
            max={20}
            step={1}
            value={config.objectiveCount}
            onChange={(e) => setConfig((prev) => sanitizeGameStarterConfig({ ...prev, objectiveCount: Number(e.target.value) }))}
            className="mt-1 w-full accent-sky-400"
          />
        </label>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setShow(!show)}
          className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
        >
          {show ? 'Close preview' : 'Open preview'}
        </button>
        {show && (
          <button
            type="button"
            onClick={() => setCompactPreview((prev) => !prev)}
            className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            {compactPreview ? 'Desktop preview' : 'Compact preview'}
          </button>
        )}
        <button
          type="button"
          disabled={saving}
          onClick={() => void saveConfig()}
          className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Saving…' : 'Save config'}
        </button>
        <button
          type="button"
          disabled={exporting || !config.title.trim()}
          onClick={() => void exportGame()}
          className="rounded border border-sky-500/60 bg-sky-500/10 px-2 py-1 text-xs text-sky-200 hover:bg-sky-500/20 disabled:opacity-50 cursor-pointer"
        >
          {exporting ? 'Exporting…' : 'Export ZIP'}
        </button>
      </div>
      {show && (
        <div className={`mt-2 ${compactPreview ? 'max-w-[420px]' : 'w-full'}`}>
          <iframe
            title={`Isolated ${TEMPLATE_LABELS[config.template]} preview`}
            sandbox="allow-scripts"
            srcDoc={preview}
            className="h-96 w-full rounded border border-slate-700"
          />
        </div>
      )}
      {notice && (
        <p role="status" className="mt-1.5 text-xs text-slate-300">
          {notice}
        </p>
      )}
    </details>
  );
};
