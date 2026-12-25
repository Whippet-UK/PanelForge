import React, { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';

type PipelineTemplate = 'survivor3d' | 'survivor' | 'rover' | 'syndicate';
type SurvivorAtmosphere = 'moonlit' | 'blood_moon' | 'fog_crypt';
type SyndicateDifficulty = 'street_rookie' | 'cartel_standard' | 'kingpin_heat';
type SyndicateToneBias = 'dynamic' | 'gritty' | 'satirical';

interface PipelineStepLog {
  step: string;
  status: 'ok' | 'skipped' | 'error';
  durationMs: number;
  message: string;
  detail?: string;
}

interface PipelineDisplayResult {
  template: PipelineTemplate;
  ok: boolean;
  projectDir: string;
  steps: PipelineStepLog[];
  summary: string;
}

export const JinkyGodotPipelinePanel: React.FC<{
  projectId: string;
  record: (type: string, data: Record<string, unknown>) => Promise<void>;
}> = ({ projectId, record }) => {
  const [template, setTemplate] = useState<PipelineTemplate>('survivor3d');
  const [renderer, setRenderer] = useState<'gl_compatibility' | 'forward_plus'>('forward_plus');

  // 3D Nightfall Survivor settings
  const [survivor3dTitle, setSurvivor3dTitle] = useState('Nightfall Survivor 3D');
  const [survivor3dDifficulty, setSurvivor3dDifficulty] = useState<'chill' | 'normal' | 'intense'>('normal');
  const [survivor3dAtmosphere, setSurvivor3dAtmosphere] = useState<SurvivorAtmosphere>('moonlit');
  const [survivor3dOpenMode, setSurvivor3dOpenMode] = useState<'play' | 'editor' | 'none'>('play');

  // 2D Nightfall Survivor settings
  const [survivorTitle, setSurvivorTitle] = useState('Nightfall Survivor');
  const [survivorDifficulty, setSurvivorDifficulty] = useState<'chill' | 'normal' | 'intense'>('normal');
  const [survivorOpenMode, setSurvivorOpenMode] = useState<'play' | 'editor' | 'none'>('play');

  // Rover Delivery settings
  const [roverTitle, setRoverTitle] = useState('Rover Delivery');
  const [startingTime, setStartingTime] = useState(45);
  const [bonusTime, setBonusTime] = useState(10);
  const [openInGodot, setOpenInGodot] = useState(true);

  // Couch to Cartel settings
  const [syndicateTitle, setSyndicateTitle] = useState('Couch to Cartel');
  const [syndicateDifficulty, setSyndicateDifficulty] = useState<SyndicateDifficulty>('cartel_standard');
  const [syndicateToneBias, setSyndicateToneBias] = useState<SyndicateToneBias>('dynamic');
  const [syndicateRunBlender, setSyndicateRunBlender] = useState(true);
  const [syndicateOpenMode, setSyndicateOpenMode] = useState<'play' | 'editor' | 'none'>('editor');

  const [openInVscode, setOpenInVscode] = useState(false);
  const [running, setRunning] = useState(false);
  const [openingAction, setOpeningAction] = useState<string | null>(null);
  const [result, setResult] = useState<PipelineDisplayResult | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const runSurvivor3d = async () => {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        `/api/jinky/projects/${encodeURIComponent(projectId)}/godot-pipeline/survivor-3d`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: survivor3dTitle,
            renderer,
            difficulty: survivor3dDifficulty,
            atmosphere: survivor3dAtmosphere,
            runGodotImport: true,
            openMode: survivor3dOpenMode,
            openInVscode,
          }),
        },
      );
      const payload = (await response.json()) as {
        ok: boolean;
        projectDir: string;
        textureFiles: string[];
        generatedFiles: string[];
        godotImportExecuted: boolean;
        steps: PipelineStepLog[];
        summary: string;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error || '3D Nightfall Survivor build failed.');
      setResult({
        template: 'survivor3d',
        ok: payload.ok,
        projectDir: payload.projectDir,
        steps: payload.steps,
        summary: payload.summary,
      });
      setNotice(payload.summary);
      try {
        await record('godot.pipeline.survivor3d.completed', {
          ok: payload.ok,
          projectDir: payload.projectDir,
          textureCount: payload.textureFiles.length,
          fileCount: payload.generatedFiles.length,
          atmosphere: survivor3dAtmosphere,
          godotImportExecuted: payload.godotImportExecuted,
        });
      } catch {
        // Keep pipeline log visible even if history recording fails.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '3D Nightfall Survivor build failed.');
    } finally {
      setRunning(false);
    }
  };

  const runSurvivor = async () => {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        `/api/jinky/projects/${encodeURIComponent(projectId)}/godot-pipeline/survivor`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: survivorTitle,
            renderer,
            difficulty: survivorDifficulty,
            runGodotImport: true,
            openMode: survivorOpenMode,
            openInVscode,
          }),
        },
      );
      const payload = (await response.json()) as {
        ok: boolean;
        projectDir: string;
        spriteFiles: string[];
        generatedFiles: string[];
        godotImportExecuted: boolean;
        steps: PipelineStepLog[];
        summary: string;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error || 'Nightfall Survivor build failed.');
      setResult({
        template: 'survivor',
        ok: payload.ok,
        projectDir: payload.projectDir,
        steps: payload.steps,
        summary: payload.summary,
      });
      setNotice(payload.summary);
      try {
        await record('godot.pipeline.survivor.completed', {
          ok: payload.ok,
          projectDir: payload.projectDir,
          spriteCount: payload.spriteFiles.length,
          fileCount: payload.generatedFiles.length,
          godotImportExecuted: payload.godotImportExecuted,
        });
      } catch {
        // Keep pipeline log visible even if history recording fails.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Nightfall Survivor build failed.');
    } finally {
      setRunning(false);
    }
  };

  const runRover = async () => {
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
            title: roverTitle,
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
      const payload = (await response.json()) as {
        ok: boolean;
        projectDir: string;
        glbFiles: string[];
        generatedFiles: string[];
        blenderExecuted: boolean;
        godotImportExecuted: boolean;
        steps: PipelineStepLog[];
        summary: string;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error || 'Automated game pipeline failed.');
      setResult({
        template: 'rover',
        ok: payload.ok,
        projectDir: payload.projectDir,
        steps: payload.steps,
        summary: payload.summary,
      });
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

  const runSyndicate = async () => {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(
        `/api/jinky/projects/${encodeURIComponent(projectId)}/godot-pipeline/syndicate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: syndicateTitle,
            renderer,
            difficulty: syndicateDifficulty,
            toneBias: syndicateToneBias,
            runBlender: syndicateRunBlender,
            runGodotImport: true,
            openMode: syndicateOpenMode,
            openInVscode,
          }),
        },
      );
      const payload = (await response.json()) as {
        ok: boolean;
        projectDir: string;
        glbFiles: string[];
        generatedFiles: string[];
        blenderExecuted: boolean;
        godotImportExecuted: boolean;
        steps: PipelineStepLog[];
        summary: string;
        error?: string;
      };
      if (!response.ok) throw new Error(payload.error || 'Couch to Cartel build failed.');
      setResult({
        template: 'syndicate',
        ok: payload.ok,
        projectDir: payload.projectDir,
        steps: payload.steps,
        summary: payload.summary,
      });
      setNotice(payload.summary);
      try {
        await record('godot.pipeline.syndicate.completed', {
          ok: payload.ok,
          projectDir: payload.projectDir,
          glbCount: payload.glbFiles.length,
          fileCount: payload.generatedFiles.length,
          difficulty: syndicateDifficulty,
          toneBias: syndicateToneBias,
          blenderExecuted: payload.blenderExecuted,
          godotImportExecuted: payload.godotImportExecuted,
        });
      } catch {
        // Keep pipeline log visible even if history recording fails.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Couch to Cartel build failed.');
    } finally {
      setRunning(false);
    }
  };

  const openAction = async (targetTemplate: PipelineTemplate, mode: 'play' | 'godot' | 'vscode') => {
    setOpeningAction(`${targetTemplate}:${mode}`);
    setError('');
    setNotice('');
    try {
      const endpoint =
        targetTemplate === 'survivor3d'
          ? `/api/jinky/projects/${encodeURIComponent(projectId)}/godot-pipeline/survivor-3d/open`
          : targetTemplate === 'survivor'
            ? `/api/jinky/projects/${encodeURIComponent(projectId)}/godot-pipeline/survivor/open`
            : targetTemplate === 'syndicate'
              ? `/api/jinky/projects/${encodeURIComponent(projectId)}/godot-pipeline/syndicate/open`
              : `/api/jinky/projects/${encodeURIComponent(projectId)}/godot-pipeline/open`;
      const body =
        targetTemplate === 'rover'
          ? { toolId: mode === 'vscode' ? 'vscode' : 'godot' }
          : { mode };
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) throw new Error(payload.error || `Could not open ${mode}.`);
      setNotice(payload.message || `Opened ${mode}.`);
      try {
        await record('godot.pipeline.opened', { template: targetTemplate, mode });
      } catch {
        // Ignore history logging errors.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not open ${mode}.`);
    } finally {
      setOpeningAction(null);
    }
  };

  return (
    <details className="mt-3 rounded border border-sky-500/40 bg-sky-500/5 p-2">
      <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-sky-100">
        <span>Automated Godot 4.8 game pipelines (Survivor, Rover, Couch to Cartel)</span>
        <InfoTooltip
          label="Automated Godot 4.8 game pipelines"
          description="Builds complete, ready-to-play Godot 4.8 projects automatically with zero menu clicking. 3D Nightfall Survivor generates procedural PBR cobblestone/masonry/metal textures (albedo, normal, roughness), Forward+ moonlight/fog/glow/ACES lighting, flickering braziers, multi-part 3D characters, 4 enemy types including Dread Lord mini-bosses, Arcane Dash, Consecrated Nova, particles, floating damage popups, and a live radar. 2D Nightfall Survivor creates 8 pixel-art PNG sprites. 3D Rover Delivery exports Blender 5.3 .glb models into Godot. 3D Couch to Cartel builds a 5-tier underground empire RPG with typed GDScript 2.0 resources, dual-cash laundering, market events, named rivals, snitch timers, tactical turf wars, and Blender .glb dioramas with standardized slot_* empties."
        />
      </summary>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setTemplate('survivor3d')}
          className={
            template === 'survivor3d'
              ? 'cursor-pointer rounded border border-sky-400 bg-sky-500/20 px-2.5 py-1 text-[11px] font-medium text-sky-100'
              : 'cursor-pointer rounded border border-slate-700 bg-[#0B0F15] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800'
          }
        >
          3D: Nightfall Survivor (PBR)
        </button>
        <button
          type="button"
          onClick={() => setTemplate('survivor')}
          className={
            template === 'survivor'
              ? 'cursor-pointer rounded border border-sky-400 bg-sky-500/20 px-2.5 py-1 text-[11px] font-medium text-sky-100'
              : 'cursor-pointer rounded border border-slate-700 bg-[#0B0F15] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800'
          }
        >
          2D: Nightfall Survivor (Horde)
        </button>
        <button
          type="button"
          onClick={() => setTemplate('rover')}
          className={
            template === 'rover'
              ? 'cursor-pointer rounded border border-sky-400 bg-sky-500/20 px-2.5 py-1 text-[11px] font-medium text-sky-100'
              : 'cursor-pointer rounded border border-slate-700 bg-[#0B0F15] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800'
          }
        >
          3D: Rover Delivery (Blender → Godot)
        </button>
        <button
          type="button"
          onClick={() => setTemplate('syndicate')}
          className={
            template === 'syndicate'
              ? 'cursor-pointer rounded border border-sky-400 bg-sky-500/20 px-2.5 py-1 text-[11px] font-medium text-sky-100'
              : 'cursor-pointer rounded border border-slate-700 bg-[#0B0F15] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800'
          }
        >
          3D: Couch to Cartel (RPG + Blender → Godot)
        </button>
      </div>

      {template === 'survivor3d' ? (
        <div className="mt-2 space-y-2">
          <p className="text-[10px] text-slate-300">
            Full 3D Action-RPG gothic survivor with <strong>4 selectable heroes</strong> (Wizard, Titan Robot, Knight, Rogue), <strong>procedural PBR textures</strong>, <strong>loot chests &amp; boss drops</strong> (5 gear slots · Green 1–2, Blue 3–5, Epic 6–8, Golden 9–15 random stats), <strong>Magnet All orbs</strong>, <strong>11 RPG stats</strong> (<code>I/Tab</code>), upgradable <strong>multi-charge damaging Dash</strong>, <strong>modular spellcrafting</strong> (Splitter, Ricochet Bounce, Distance Scaling, On-Kill Parasite), <strong>elemental reactions</strong> (Melt, Superconduct, Ignite + volatile Oil Barrels &amp; Frost Crystals), <strong>Time/Space spells</strong> (Gravity Well, Chrono Warp, Doom Mark), <strong>high-risk Pacts</strong> &amp; <strong>Cursed Reroll</strong> (<code>R</code>). Camera: <code>Q/E</code> or <code>Right-Drag</code> rotate, <code>Scroll</code> zoom.
          </p>
          <div className="grid gap-2 sm:grid-cols-4">
            <label className="block text-[11px] text-slate-300">
              Game title
              <input
                value={survivor3dTitle}
                maxLength={80}
                onChange={(event) => setSurvivor3dTitle(event.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              />
            </label>
            <label className="block text-[11px] text-slate-300">
              Atmosphere
              <select
                value={survivor3dAtmosphere}
                onChange={(event) => setSurvivor3dAtmosphere(event.target.value as SurvivorAtmosphere)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              >
                <option value="moonlit">Moonlit Courtyard</option>
                <option value="blood_moon">Blood Moon Eclipse</option>
                <option value="fog_crypt">Foggy Crypt</option>
              </select>
            </label>
            <label className="block text-[11px] text-slate-300">
              Wave intensity
              <select
                value={survivor3dDifficulty}
                onChange={(event) => setSurvivor3dDifficulty(event.target.value as 'chill' | 'normal' | 'intense')}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              >
                <option value="chill">Chill</option>
                <option value="normal">Normal</option>
                <option value="intense">Intense</option>
              </select>
            </label>
            <label className="block text-[11px] text-slate-300">
              When finished
              <select
                value={survivor3dOpenMode}
                onChange={(event) => setSurvivor3dOpenMode(event.target.value as 'play' | 'editor' | 'none')}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              >
                <option value="play">Play game immediately (no editor)</option>
                <option value="editor">Open in Godot editor</option>
                <option value="none">Just build files</option>
              </select>
            </label>
          </div>
        </div>
      ) : template === 'survivor' ? (
        <div className="mt-2 space-y-2">
          <p className="text-[10px] text-slate-300">
            Vampire Survivors-style 2D game: infinite gothic floor, auto-aimed silver bolts, orbiting lantern orbs, escalating bat &amp; brute waves, XP gems, hearts, and 3-choice level-up cards (<strong>1 / 2 / 3</strong>). Creates 8 transparent PNG sprites automatically so you can play immediately—and swap any PNG later with <strong>Pixelorama</strong> or <strong>Krita</strong>.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block text-[11px] text-slate-300">
              Game title
              <input
                value={survivorTitle}
                maxLength={80}
                onChange={(event) => setSurvivorTitle(event.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              />
            </label>
            <label className="block text-[11px] text-slate-300">
              Wave intensity
              <select
                value={survivorDifficulty}
                onChange={(event) => setSurvivorDifficulty(event.target.value as 'chill' | 'normal' | 'intense')}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              >
                <option value="chill">Chill</option>
                <option value="normal">Normal</option>
                <option value="intense">Intense</option>
              </select>
            </label>
            <label className="block text-[11px] text-slate-300">
              When finished
              <select
                value={survivorOpenMode}
                onChange={(event) => setSurvivorOpenMode(event.target.value as 'play' | 'editor' | 'none')}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              >
                <option value="play">Play game immediately (no editor)</option>
                <option value="editor">Open in Godot editor</option>
                <option value="none">Just build files</option>
              </select>
            </label>
          </div>
        </div>
      ) : template === 'syndicate' ? (
        <div className="mt-2 space-y-2">
          <p className="text-[10px] text-slate-300">
            Underground empire diorama RPG (<strong>C2C</strong>): dual economy (<strong>Dirty vs. Clean Cash</strong>, laundering fronts &amp; transit assets), <strong>market events</strong>, <strong>named rival syndicates</strong>, <strong>boss perks</strong>, typed GDScript 2.0 <code>Resource</code> schemas, <code>world_seed.json</code>, <strong>auto-save on exit / resume on launch</strong>, <strong><code>F12</code> Debug Menu</strong> (<code>give</code>, sliders, God Mode, OHK, story flags, quest jumps, warps &amp; save snapshots), <strong>3-day HOLDING_CELL snitch timer</strong>, recruit stat allocation, 4-outcome smuggling resolver, tactical turf wars (<strong>2 mid-battle calls</strong>), heat-reactive lighting, and headless <strong>Blender → .glb</strong> dioramas (<strong>5 property tiers + 6 dynamic props</strong> with <code>slot_*</code> empties) parsed by <code>EditorScenePostImport</code>.
          </p>
          <div className="grid gap-2 sm:grid-cols-4">
            <label className="block text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1">
                <span>Game title</span>
                <InfoTooltip label="Game title" description="Sets the Godot project name, window title bar, and generated README heading." />
              </span>
              <input
                value={syndicateTitle}
                maxLength={80}
                onChange={(event) => setSyndicateTitle(event.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              />
            </label>
            <label className="block text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1">
                <span>Starting profile</span>
                <InfoTooltip label="Starting profile" description="Adjusts Day 1 Dirty/Clean Cash, initial stash, and baseline district heat in world_seed.json." />
              </span>
              <select
                value={syndicateDifficulty}
                onChange={(event) => setSyndicateDifficulty(event.target.value as SyndicateDifficulty)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              >
                <option value="street_rookie">Street Rookie (low heat)</option>
                <option value="cartel_standard">Cartel Standard</option>
                <option value="kingpin_heat">Kingpin Heat (high risk)</option>
              </select>
            </label>
            <label className="block text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1">
                <span>Tone direction</span>
                <InfoTooltip label="Tone direction" description="Weights recruit personality tags and incident log writing toward a dynamic mix, gritty realism, or dark satire." />
              </span>
              <select
                value={syndicateToneBias}
                onChange={(event) => setSyndicateToneBias(event.target.value as SyndicateToneBias)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              >
                <option value="dynamic">Dynamic Mix (default)</option>
                <option value="gritty">Gritty Realism</option>
                <option value="satirical">Dark Satire</option>
              </select>
            </label>
            <label className="block text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1">
                <span>When finished</span>
                <InfoTooltip label="When finished" description="Choose whether Jinky launches the playable game, opens the Godot 4.8 editor, or only writes the project files." />
              </span>
              <select
                value={syndicateOpenMode}
                onChange={(event) => setSyndicateOpenMode(event.target.value as 'play' | 'editor' | 'none')}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              >
                <option value="play">Play game immediately</option>
                <option value="editor">Open in Godot editor</option>
                <option value="none">Just build files</option>
              </select>
            </label>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={syndicateRunBlender}
              onChange={(event) => setSyndicateRunBlender(event.target.checked)}
              className="accent-sky-400"
            />
            <span>Run Blender headless to export 5 diorama tiers + 6 prop .glb files (falls back cleanly if Blender is missing)</span>
          </label>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <p className="text-[10px] text-slate-300">
            No clicking through Blender or Godot menus. One click runs <strong>Blender headless → exports .glb &amp; closes → writes Godot 4.8 scenes &amp; GDScript → imports in Godot headless &amp; closes</strong>. Press <strong>F5</strong> in Godot to play.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-[11px] text-slate-300">
              Game title
              <input
                value={roverTitle}
                maxLength={80}
                onChange={(event) => setRoverTitle(event.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1 text-xs text-slate-100"
              />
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
            <label className="inline-flex cursor-pointer items-center gap-1.5 self-end pb-1 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={openInGodot}
                onChange={(event) => setOpenInGodot(event.target.checked)}
                className="accent-sky-400"
              />
              <span>Open in Godot when finished</span>
            </label>
          </div>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
        <label className="flex items-center gap-1.5">
          <span>Renderer:</span>
          <select
            value={renderer}
            onChange={(event) => setRenderer(event.target.value as 'gl_compatibility' | 'forward_plus')}
            className="rounded border border-slate-700 bg-[#0B0F15] px-1.5 py-0.5 text-[11px] text-slate-100"
          >
            <option value="gl_compatibility">GL Compatibility (lightest VRAM)</option>
            <option value="forward_plus">Forward+</option>
          </select>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={openInVscode}
            onChange={(event) => setOpenInVscode(event.target.checked)}
            className="accent-sky-400"
          />
          <span>Open folder in VS Code too</span>
        </label>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={
            running ||
            (template === 'survivor3d'
              ? !survivor3dTitle.trim()
              : template === 'survivor'
                ? !survivorTitle.trim()
                : template === 'syndicate'
                  ? !syndicateTitle.trim()
                  : !roverTitle.trim())
          }
          onClick={() =>
            void (template === 'survivor3d'
              ? runSurvivor3d()
              : template === 'survivor'
                ? runSurvivor()
                : template === 'syndicate'
                  ? runSyndicate()
                  : runRover())
          }
          className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-sky-400/70 bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-100 hover:bg-sky-500/30 disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" />
          {running
            ? 'Building game…'
            : template === 'survivor3d'
              ? 'Build 3D Nightfall Survivor automatically'
              : template === 'survivor'
                ? 'Build 2D Nightfall Survivor automatically'
                : template === 'syndicate'
                  ? 'Build Couch to Cartel automatically'
                  : 'Build Rover Delivery game automatically'}
        </button>

        {result && (result.template === 'survivor3d' || result.template === 'survivor' || result.template === 'syndicate') && (
          <button
            type="button"
            disabled={openingAction !== null}
            onClick={() => void openAction(result.template, 'play')}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-emerald-500/60 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <Play className="h-3 w-3" />
            {openingAction === `${result.template}:play` ? 'Launching…' : 'Play game (no editor)'}
          </button>
        )}

        {result && (
          <>
            <button
              type="button"
              disabled={openingAction !== null}
              onClick={() => void openAction(result.template, 'godot')}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-600 px-2.5 py-1 text-xs text-slate-100 hover:bg-slate-800 disabled:opacity-40"
            >
              <ExternalLink className="h-3 w-3" />
              {openingAction === `${result.template}:godot` ? 'Opening…' : 'Open in Godot'}
            </button>
            <button
              type="button"
              disabled={openingAction !== null}
              onClick={() => void openAction(result.template, 'vscode')}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-600 px-2.5 py-1 text-xs text-slate-100 hover:bg-slate-800 disabled:opacity-40"
            >
              <ExternalLink className="h-3 w-3" />
              {openingAction === `${result.template}:vscode` ? 'Opening…' : 'Open in VS Code'}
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
        <p
          role="status"
          className={
            result && !result.ok ? 'mt-2 text-[10px] text-rose-300' : 'mt-2 text-[10px] text-emerald-300'
          }
        >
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
