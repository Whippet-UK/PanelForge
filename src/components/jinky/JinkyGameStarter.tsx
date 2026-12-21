import React, { useEffect, useMemo, useState } from 'react';
import {
  buildGameStarter,
  DEFAULT_GAME_STARTER_CONFIG,
  GAME_ASSET_ROLES,
  GAME_STARTER_DIFFICULTIES,
  GAME_STARTER_PALETTES,
  GAME_STARTER_TEMPLATES,
  sanitizeGameAssetPlan,
  sanitizeGameStarterConfig,
  type GameAssetPlan,
  type GameAssetRole,
  type GameStarterConfig,
  type GameStarterDifficulty,
  type GameStarterPalette,
  type GameStarterTemplate,
} from '../../../server/services/jinky-game-starter.ts';
import type { JinkyProjectAsset, JinkyProjectHistoryEvent } from './JinkyProjectManager.tsx';
import { validateCustomGameJs } from '../../utils/jinkyGameCodeEdit';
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

const ASSET_ROLE_LABELS: Record<GameAssetRole, string> = {
  player: 'Player / paddle sprite',
  collectible: 'Collectible / brick sprite',
  background: 'Background image',
  audio: 'Background music',
};

const MAX_PREVIEW_ASSET_BYTES = 16 * 1024 * 1024;
const PREVIEW_IMAGE_MIME_RE = /^image\/(png|jpeg|webp|gif|avif|bmp)$/i;
const PREVIEW_AUDIO_MIME_RE = /^audio\/[a-z0-9.+-]+$/i;

function isCompatibleAsset(asset: JinkyProjectAsset, role: GameAssetRole): boolean {
  if (role === 'audio') {
    return asset.mediaFamily === 'audio' || asset.mediaFamily === 'music' || PREVIEW_AUDIO_MIME_RE.test(asset.mimeType);
  }
  return asset.mediaFamily === 'image' || PREVIEW_IMAGE_MIME_RE.test(asset.mimeType);
}

export const JinkyGameStarter: React.FC<{
  projectId: string;
  sessionId?: string;
  assets?: JinkyProjectAsset[];
  loadHistory?: (projectId: string, sessionId: string) => Promise<JinkyProjectHistoryEvent[]>;
  record: (type: string, data: Record<string, unknown>) => Promise<void>;
}> = ({ projectId, sessionId, assets = [], loadHistory, record }) => {
  const [config, setConfig] = useState<GameStarterConfig>(DEFAULT_GAME_STARTER_CONFIG);
  const [assetPlan, setAssetPlan] = useState<GameAssetPlan>({});
  const [previewAssetFiles, setPreviewAssetFiles] = useState<Partial<Record<GameAssetRole, string>>>({});
  const [assetNotice, setAssetNotice] = useState('');
  const [show, setShow] = useState(false);
  const [compactPreview, setCompactPreview] = useState(false);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [customGameJs, setCustomGameJs] = useState<string | null>(null);
  const [customJsHistory, setCustomJsHistory] = useState<string[]>([]);
  const [draftGameJs, setDraftGameJs] = useState<string>('');
  const [editPrompt, setEditPrompt] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editNotice, setEditNotice] = useState('');
  const [editErrors, setEditErrors] = useState<string[]>([]);
  const [showCodeEditor, setShowCodeEditor] = useState(false);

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
        if (last?.data?.assetPlan) {
          setAssetPlan(sanitizeGameAssetPlan(last.data.assetPlan));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectId, sessionId, loadHistory]);

  const assetPlanKey = JSON.stringify([
    assetPlan,
    assets.map((a) => [a.assetId, a.version, a.mimeType, a.sizeBytes, a.mediaFamily]),
  ]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setPreviewAssetFiles({});
    setAssetNotice('');
    const entries = Object.entries(assetPlan) as Array<[GameAssetRole, { assetId: string; version: number }]>;
    if (entries.length === 0) return () => controller.abort();
    void (async () => {
      const resolved: Partial<Record<GameAssetRole, string>> = {};
      const warnings: string[] = [];
      for (const [role, ref] of entries) {
        const asset = assets.find((a) => a.assetId === ref.assetId && a.version === ref.version);
        const mimeOk = asset
          ? role === 'audio'
            ? PREVIEW_AUDIO_MIME_RE.test(asset.mimeType)
            : PREVIEW_IMAGE_MIME_RE.test(asset.mimeType)
          : false;
        if (!asset || !isCompatibleAsset(asset, role) || !mimeOk || asset.sizeBytes > MAX_PREVIEW_ASSET_BYTES) {
          warnings.push(`${ASSET_ROLE_LABELS[role]}: unavailable, unsupported, or over the 16 MB preview limit`);
          continue;
        }
        try {
          const response = await fetch(
            `/api/creative-assets/${encodeURIComponent(ref.assetId)}/${ref.version}/content`,
            { signal: controller.signal },
          );
          if (!response.ok) throw new Error('Asset unavailable');
          const blob = await response.blob();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Could not read asset'));
            reader.readAsDataURL(blob);
          });
          resolved[role] = dataUrl;
        } catch {
          if (controller.signal.aborted) return;
          warnings.push(`${ASSET_ROLE_LABELS[role]}: could not load for preview (using fallback)`);
        }
      }
      if (!cancelled) {
        setPreviewAssetFiles(resolved);
        setAssetNotice(warnings.join('; '));
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
    // assetPlanKey tracks exact pinned versions and relevant metadata.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetPlanKey]);

  const files = useMemo(
    () => buildGameStarter(config, { assetFiles: previewAssetFiles }),
    [config, previewAssetFiles],
  );
  const activeGameJs = customGameJs ?? files['game.js'];
  const preview = useMemo(
    () => files['index.html'].replace('<script src="game.js"></script>', () => '<script>' + activeGameJs + '</script>'),
    [files, activeGameJs],
  );

  const openCodeEditor = () => {
    const nextOpen = !showCodeEditor;
    setShowCodeEditor(nextOpen);
    if (nextOpen && !draftGameJs) setDraftGameJs(activeGameJs);
  };

  const applyDraftGameJs = () => {
    setEditErrors([]);
    setEditNotice('');
    const result = validateCustomGameJs(draftGameJs);
    if (!result.valid) {
      setEditErrors(result.errors);
      return;
    }
    if (customGameJs !== null) setCustomJsHistory((prev) => [...prev.slice(-9), customGameJs]);
    setCustomGameJs(result.code);
    setDraftGameJs(result.code);
    setEditNotice('Validated custom game.js applied to preview and ZIP export.');
  };

  const undoCustomGameJs = () => {
    setEditErrors([]);
    setCustomJsHistory((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setCustomGameJs(previous);
      setDraftGameJs(previous);
      setEditNotice('Restored previous custom game.js edit.');
      return prev.slice(0, -1);
    });
  };

  const revertToTemplateJs = () => {
    setEditErrors([]);
    setCustomGameJs(null);
    setCustomJsHistory([]);
    setDraftGameJs(files['game.js']);
    setEditNotice('Reverted to built-in template game.js.');
  };

  const proposeAiGameEdit = async () => {
    const instruction = editPrompt.trim();
    if (!instruction) return;
    setEditBusy(true);
    setEditErrors([]);
    setEditNotice('');
    try {
      const response = await fetch('/api/jinky/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: 'build',
          profile: 'implementer',
          jobMode: 'game-builder',
          responseStyle: 'direct',
          enableThinking: false,
          messages: [
            {
              role: 'user',
              content: `Update this offline HTML5 Canvas game.js according to the request. Return ONLY the complete updated JavaScript file with no Markdown explanation and no external URLs, fetch, eval, localStorage, or window.parent calls.\n\nRequest: ${instruction}\n\nCurrent game.js:\n${(draftGameJs || activeGameJs).slice(0, 24000)}`,
            },
          ],
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({ error: 'Local Jinky is unavailable.' })) as { error?: string };
        throw new Error(data.error || 'Local Jinky is unavailable.');
      }
      const rawText = await response.text();
      let assembled = '';
      for (const line of rawText.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as { content?: string; delta?: string; choices?: Array<{ delta?: { content?: string } }> };
          const chunk = parsed.content ?? parsed.delta ?? parsed.choices?.[0]?.delta?.content ?? '';
          if (typeof chunk === 'string') assembled += chunk;
        } catch {
          // Ignore non-JSON SSE control frames.
        }
      }
      const candidate = assembled.trim() || rawText.trim();
      const validation = validateCustomGameJs(candidate);
      setDraftGameJs(validation.code || candidate);
      if (!validation.valid) {
        setEditErrors(validation.errors);
        setEditNotice('Proposal loaded for review, but failed safety/syntax validation. Fix errors before applying.');
      } else {
        setEditNotice('Validated proposal loaded into editor. Review the code and click "Apply to preview" to activate it.');
      }
    } catch (cause) {
      setEditErrors([cause instanceof Error ? cause.message : 'Could not reach local Jinky model.']);
    } finally {
      setEditBusy(false);
    }
  };

  const setRoleAsset = (role: GameAssetRole, rawValue: string) => {
    setAssetPlan((prev) => {
      const next: GameAssetPlan = { ...prev };
      if (!rawValue) {
        delete next[role];
        return next;
      }
      const sep = rawValue.lastIndexOf('@');
      if (sep <= 0) return prev;
      const assetId = rawValue.slice(0, sep);
      const version = Number(rawValue.slice(sep + 1));
      const sanitized = sanitizeGameAssetPlan({ [role]: { assetId, version } });
      if (sanitized[role]) next[role] = sanitized[role];
      return next;
    });
  };

  const saveConfig = async () => {
    setSaving(true);
    setNotice('');
    try {
      await record('game.starter.saved', { config, assetPlan });
      setNotice('Game starter configuration and asset bindings saved to this session.');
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
        body: JSON.stringify({ ...config, assetPlan, ...(customGameJs ? { customGameJs } : {}) }),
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
          boundAssetRoles: Object.keys(assetPlan),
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
          description="Customize and preview deterministic offline HTML5 Canvas game starters (Platformer, Arena Dodger, or Brick Breaker) with color palettes, difficulty physics, speed scaling, goal counts, and optional version-pinned sprite, background, and music assets. Unbound roles use built-in shapes."
        />
      </summary>
      <p className="mt-2 text-[10px] text-slate-400">
        Choose a playable offline Canvas template, tune theme and gameplay parameters, optionally bind version-pinned project image and audio assets, save to project history, preview live in an isolated sandbox, or export a self-contained ZIP. Uses deterministic templates, not model-generated code.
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
      <div className="mt-2 rounded border border-slate-800 bg-[#0B0F15]/60 p-2">
        <div className="flex items-center gap-1.5 text-[11px] text-slate-200">
          <span>Pinned project assets (optional)</span>
          <InfoTooltip
            label="Pinned project assets"
            description="Bind exact linked asset versions from this project to replace built-in shapes or add click-to-play looping background music. Preview loads up to 16 MB per file as data URLs; ZIP exports bundle originals under assets/."
          />
        </div>
        <p className="mt-0.5 text-[10px] text-slate-500">
          Unbound or unavailable slots automatically fall back to built-in Canvas shapes and silence. Review asset licences before sharing exported ZIPs.
        </p>
        <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
          {GAME_ASSET_ROLES.map((role) => {
            const ref = assetPlan[role];
            const selectedValue = ref ? `${ref.assetId}@${ref.version}` : '';
            const compatible = assets.filter((asset) => isCompatibleAsset(asset, role));
            const missingPinned = Boolean(
              selectedValue && !compatible.some((asset) => `${asset.assetId}@${asset.version}` === selectedValue),
            );
            return (
              <label key={role} className="block text-[10px] text-slate-300">
                {ASSET_ROLE_LABELS[role]}
                <select
                  value={selectedValue}
                  onChange={(e) => setRoleAsset(role, e.target.value)}
                  className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-[11px] text-slate-100"
                >
                  <option value="">{role === 'audio' ? 'No background music' : 'Use built-in fallback'}</option>
                  {missingPinned && ref && (
                    <option value={selectedValue}>
                      Missing pinned asset ({ref.assetId.slice(0, 8)} v{ref.version})
                    </option>
                  )}
                  {compatible.map((asset) => (
                    <option key={`${asset.assetId}@${asset.version}`} value={`${asset.assetId}@${asset.version}`}>
                      {asset.name} (v{asset.version}, {(asset.sizeBytes / 1048576).toFixed(2)} MB)
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
        {assetNotice && (
          <p role="status" className="mt-1.5 text-[10px] text-amber-200">
            {assetNotice}
          </p>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={openCodeEditor}
          className="rounded border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
        >
          {showCodeEditor ? 'Close code editor' : customGameJs ? 'Edit custom game.js (active)' : 'Edit game.js / AI tweak'}
        </button>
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
      {showCodeEditor && (
        <div className="mt-2 rounded border border-slate-700 bg-[#0B0F15] p-2 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span>Custom game.js editor &amp; AI proposal</span>
              <InfoTooltip
                label="Custom game.js Editor"
                description="Ask your running local Jinky model for a reviewed code tweak or edit game.js directly. Every edit is statically checked (no network, storage, eval, frame escape, or external URLs) and syntax-parsed before you apply it to the sandboxed preview or ZIP export."
              />
            </span>
            {customGameJs && <span className="text-[10px] text-emerald-300">Custom code active</span>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <input
              value={editPrompt}
              maxLength={400}
              placeholder="Ask local Jinky (e.g. 'Add double jump and a trail effect')"
              onChange={(e) => setEditPrompt(e.target.value)}
              className="min-w-[200px] flex-1 rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-[11px] text-slate-100"
            />
            <button
              type="button"
              disabled={editBusy || !editPrompt.trim()}
              onClick={() => void proposeAiGameEdit()}
              className="rounded border border-sky-500/50 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-100 hover:bg-sky-500/25 disabled:opacity-40 cursor-pointer"
            >
              {editBusy ? 'Drafting…' : 'Propose edit'}
            </button>
          </div>
          <textarea
            value={draftGameJs}
            rows={10}
            spellCheck={false}
            aria-label="Editable game.js source"
            onChange={(e) => setDraftGameJs(e.target.value)}
            className="w-full rounded border border-slate-800 bg-[#080B10] p-2 font-mono text-[10px] text-slate-200"
          />
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={applyDraftGameJs}
              className="rounded border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-500/25 cursor-pointer"
            >
              Validate &amp; apply to preview
            </button>
            <button
              type="button"
              disabled={customJsHistory.length === 0}
              onClick={undoCustomGameJs}
              className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Undo edit
            </button>
            <button
              type="button"
              disabled={!customGameJs}
              onClick={revertToTemplateJs}
              className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Revert to template
            </button>
          </div>
          {editNotice && <p role="status" className="text-[10px] text-emerald-300">{editNotice}</p>}
          {editErrors.length > 0 && (
            <ul role="alert" className="list-disc pl-4 text-[10px] text-rose-300">
              {editErrors.map((err, i) => <li key={i}>{err}</li>)}
            </ul>
          )}
        </div>
      )}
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
