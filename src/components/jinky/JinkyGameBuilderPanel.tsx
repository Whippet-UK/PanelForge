import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Cpu,
  Hammer,
  Plug,
  Rocket,
  Wrench,
} from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';
import { JinkyBlenderPreset } from './JinkyBlenderPreset.tsx';
import { JinkyC2cPipelineCard } from './JinkyC2cPipelineCard';
import { JinkyExternalToolsPanel } from './JinkyExternalToolsPanel.tsx';
import { JinkyMcpAdapterPanel } from './JinkyMcpAdapterPanel';
import { JinkyUnrealMcpPanel } from './JinkyUnrealMcpPanel';

type SectionId = 'pipeline' | 'unreal' | 'blender' | 'mcp' | 'tools';

type SectionState = Record<SectionId, boolean>;

const STORAGE_KEY = 'panelforge.gameBuilder.sections.v1';

const DEFAULT_SECTIONS: SectionState = {
  pipeline: true,
  unreal: false,
  blender: false,
  mcp: false,
  tools: false,
};

function loadSavedSections(): SectionState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SECTIONS;
    const parsed = JSON.parse(raw) as Partial<SectionState>;
    return {
      pipeline: typeof parsed.pipeline === 'boolean' ? parsed.pipeline : DEFAULT_SECTIONS.pipeline,
      unreal: typeof parsed.unreal === 'boolean' ? parsed.unreal : DEFAULT_SECTIONS.unreal,
      blender: typeof parsed.blender === 'boolean' ? parsed.blender : DEFAULT_SECTIONS.blender,
      mcp: typeof parsed.mcp === 'boolean' ? parsed.mcp : DEFAULT_SECTIONS.mcp,
      tools: typeof parsed.tools === 'boolean' ? parsed.tools : DEFAULT_SECTIONS.tools,
    };
  } catch {
    return DEFAULT_SECTIONS;
  }
}

function slugifyProjectName(name?: string | null): string {
  const clean = (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean || 'my-ue59-game';
}

interface CollapsibleSectionProps {
  id: SectionId;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: (id: SectionId) => void;
  children: React.ReactNode;
}

const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  id,
  title,
  subtitle,
  icon,
  open,
  onToggle,
  children,
}) => (
  <div className="rounded-md border border-slate-800 bg-[#0A0D12]">
    <button
      type="button"
      aria-expanded={open}
      onClick={() => onToggle(id)}
      className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left hover:bg-slate-900/60"
    >
      <div className="flex min-w-0 items-center gap-2">
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        )}
        <span className="shrink-0">{icon}</span>
        <div className="min-w-0">
          <div className="truncate text-[11px] font-semibold text-slate-100">{title}</div>
          <div className="truncate text-[9px] text-slate-500">{subtitle}</div>
        </div>
      </div>
    </button>
    {open && <div className="border-t border-slate-800/80 p-2.5">{children}</div>}
  </div>
);

export const JinkyGameBuilderPanel: React.FC<{
  projectId?: string;
  projectName?: string;
  onActivity?: (message: string, detail?: string, tone?: 'normal' | 'error') => void;
  onBlenderRecord?: (type: string, data: Record<string, unknown>) => Promise<void>;
  onToolsRecord?: (type: string, data: Record<string, unknown>) => Promise<void>;
  refreshTrigger?: number;
  onMcpRegistered?: () => void;
}> = ({
  projectId,
  projectName,
  onActivity,
  onBlenderRecord,
  onToolsRecord,
  refreshTrigger = 0,
  onMcpRegistered,
}) => {
  const [sections, setSections] = useState<SectionState>(loadSavedSections);
  const [internalRefreshTick, setInternalRefreshTick] = useState(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sections));
    } catch {
      // Ignore storage quota errors
    }
  }, [sections]);

  const toggleSection = useCallback((id: SectionId) => {
    setSections((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const setAllSections = useCallback((open: boolean) => {
    setSections({
      pipeline: open,
      unreal: open,
      blender: open,
      mcp: open,
      tools: open,
    });
  }, []);

  const handleMcpRegistered = useCallback(() => {
    setInternalRefreshTick((n) => n + 1);
    onMcpRegistered?.();
  }, [onMcpRegistered]);

  const defaultSlug = slugifyProjectName(projectName);

  return (
    <section
      aria-label="Game Builder"
      className="mt-3 space-y-2 rounded-lg border border-slate-700/80 bg-[#07090E] p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
          <Hammer className="h-3.5 w-3.5 text-violet-400" />
          <span>Game Builder</span>
          <InfoTooltip
            label="Game Builder"
            description="Unified local game-production workspace for any project: run the full Blender + UE 5.9 build pipeline, configure engine paths, manage Blender assets/presets, wire local MCP servers, and launch external creative tools — each section collapses independently."
          />
          {projectName && (
            <span className="rounded border border-slate-700 bg-slate-900/70 px-1.5 py-0.5 text-[9px] font-normal text-slate-300">
              {projectName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 text-[9px]">
          <button
            type="button"
            onClick={() => setAllSections(true)}
            className="rounded border border-slate-700 px-1.5 py-0.5 text-slate-300 hover:bg-slate-800"
          >
            Expand all
          </button>
          <button
            type="button"
            onClick={() => setAllSections(false)}
            className="rounded border border-slate-700 px-1.5 py-0.5 text-slate-300 hover:bg-slate-800"
          >
            Collapse all
          </button>
        </div>
      </div>

      <p className="text-[10px] text-slate-400">
        Reusable pipeline for UE 5.9, Blender 5.x, and local MCP bridges across any project. Once <code>.glb</code> assets are exported, Blender does not need to stay open.
      </p>

      <CollapsibleSection
        id="pipeline"
        title="Build Full Project"
        subtitle="Select your project & recipe, run Blender + UE 5.9 (or UE 5.9 only), and monitor live steps."
        icon={<Rocket className="h-3.5 w-3.5 text-violet-400" />}
        open={sections.pipeline}
        onToggle={toggleSection}
      >
        <JinkyC2cPipelineCard onActivity={onActivity} />
      </CollapsibleSection>

      <CollapsibleSection
        id="unreal"
        title="UE 5.9 Bridge & Project Settings"
        subtitle="Unreal install folder, .uproject path, loopback MCP endpoint, create/launch project, and starter prompts."
        icon={<Box className="h-3.5 w-3.5 text-indigo-400" />}
        open={sections.unreal}
        onToggle={toggleSection}
      >
        <JinkyUnrealMcpPanel
          hidePipelineCard
          defaultProjectSlug={defaultSlug}
          onActivity={onActivity}
          onMcpRegistered={handleMcpRegistered}
        />
      </CollapsibleSection>

      <CollapsibleSection
        id="blender"
        title="Blender Settings & Asset Presets"
        subtitle="Blender does not need to stay open after exporting GLBs — headless CLI runs automatically when needed."
        icon={<Wrench className="h-3.5 w-3.5 text-amber-400" />}
        open={sections.blender}
        onToggle={toggleSection}
      >
        <div className="space-y-2">
          <p className="text-[10px] text-slate-400">
            Keep Blender open only when creating or editing 3D assets live via Blender Lab MCP (<code>127.0.0.1:9876</code>). When Blender is closed, builds fall back to headless CLI or reuse your exported <code>.glb</code> files.
          </p>
          {projectId && onBlenderRecord ? (
            <JinkyBlenderPreset projectId={projectId} record={onBlenderRecord} />
          ) : (
            <p className="rounded border border-slate-800 bg-[#0D1016] px-2.5 py-2 text-[10px] text-slate-500">
              Select a project in <strong>Project Manager</strong> to generate primitive Blender presets directly into its asset folder.
            </p>
          )}
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        id="mcp"
        title="MCP Servers & Tool Adapter"
        subtitle="Register, discover, enable, and allowlist Blender (9876), UE 5.9 (8000), and future local MCP servers."
        icon={<Plug className="h-3.5 w-3.5 text-sky-400" />}
        open={sections.mcp}
        onToggle={toggleSection}
      >
        <JinkyMcpAdapterPanel
          onActivity={onActivity}
          refreshTrigger={refreshTrigger + internalRefreshTick}
        />
      </CollapsibleSection>

      {onToolsRecord && (
        <CollapsibleSection
          id="tools"
          title="Local Creative Tools"
          subtitle="Check, launch, or close Blender, Unreal Engine, Godot, Pixelorama, Krita, and VS Code."
          icon={<Cpu className="h-3.5 w-3.5 text-emerald-400" />}
          open={sections.tools}
          onToggle={toggleSection}
        >
          <JinkyExternalToolsPanel record={onToolsRecord} />
        </CollapsibleSection>
      )}
    </section>
  );
};
