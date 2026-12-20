import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import {
  DEFAULT_VISUAL_STYLE_ID,
  SHARED_VISUAL_STYLES,
  VISUAL_STYLE_CATEGORIES,
  VISUAL_STYLE_CATEGORY_META,
  buildVisualStylePrompt,
  type VisualStyle,
} from '../../../../src/data/visualStyles';
import type { StoryProject } from '../types';

export type GifVisualStyle = VisualStyle;

export const GIF_VISUAL_STYLES: GifVisualStyle[] = [...SHARED_VISUAL_STYLES];

export function buildGifMakerStylePrompt(styleIds: string[] = []): string {
  return buildVisualStylePrompt(styleIds);
}

interface Props {
  project: StoryProject;
  onUpdateProject: (patch: Partial<StoryProject>) => void;
}

export const GifMakerStyleSelector: React.FC<Props> = ({ project, onUpdateProject }) => {
  const [expanded, setExpanded] = useState(false);
  const [category, setCategory] = useState<'All' | VisualStyle['category']>('All');
  const [search, setSearch] = useState('');
  const selected = project.settings_json?.style_ids || [];

  const visible = useMemo(
    () =>
      GIF_VISUAL_STYLES.filter(
        (style) =>
          (category === 'All' || style.category === category) &&
          (!search.trim() ||
            `${style.name} ${style.category} ${style.description} ${style.prompt}`
              .toLowerCase()
              .includes(search.toLowerCase())),
      ),
    [category, search],
  );

  const toggle = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter((value) => value !== id)
      : [...selected, id];
    onUpdateProject({ settings_json: { ...(project.settings_json || {}), style_ids: next } });
  };

  return (
    <section className="rounded-xl border border-[#3A2424] bg-[#090B10] p-2.5">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
      >
        <div className="flex items-start gap-1.5">
          {expanded ? (
            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fuchsia-300" />
          ) : (
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fuchsia-300" />
          )}
          <div>
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-fuchsia-300">
              Visual Style Library
            </h3>
            <p className="mt-0.5 text-[9px] text-slate-500">
              {expanded
                ? 'Shared with Image Studio. Optional multi-select styles apply only at generation time.'
                : `Click to browse ${GIF_VISUAL_STYLES.length} shared visual styles. Optional multi-select applies only at generation time.`}
            </p>
          </div>
        </div>
        <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold text-emerald-200 tabular-nums">
          {selected.length} selected · {GIF_VISUAL_STYLES.length}
        </span>
      </button>

      {!expanded && selected.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {selected
            .map((id) => GIF_VISUAL_STYLES.find((style) => style.id === id))
            .filter((style): style is GifVisualStyle => Boolean(style))
            .map((style) => {
              const meta = VISUAL_STYLE_CATEGORY_META[style.category];
              return (
                <button
                  type="button"
                  key={style.id}
                  onClick={() => toggle(style.id)}
                  title={style.description}
                  className={`rounded border px-1.5 py-0.5 text-[8px] font-medium ${meta.badgeClass}`}
                >
                  {style.name} <X className="ml-0.5 inline h-2.5 w-2.5" />
                </button>
              );
            })}
        </div>
      )}

      {expanded && (
        <div className="mt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-2 top-2 h-3 w-3 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${GIF_VISUAL_STYLES.length} visual styles…`}
                className="w-full rounded-md border border-[#3A2424] bg-[#070A10] py-1.5 pl-7 pr-2 text-[10px] text-slate-100 outline-none focus:border-sky-500/70"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const isOnlyDefault =
                  selected.length === 1 && selected[0] === DEFAULT_VISUAL_STYLE_ID;
                onUpdateProject({
                  settings_json: {
                    ...(project.settings_json || {}),
                    style_ids: isOnlyDefault ? [] : [DEFAULT_VISUAL_STYLE_ID],
                  },
                });
              }}
              className="rounded-md border border-emerald-500/45 bg-emerald-500/10 px-2 py-1.5 text-[9px] font-semibold text-emerald-200 hover:bg-emerald-500/20 whitespace-nowrap"
            >
              Default (Gina V2)
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateProject({ settings_json: { ...(project.settings_json || {}), style_ids: [] } });
              }}
              disabled={!selected.length}
              className="rounded-md border border-slate-700 px-2 py-1.5 text-[9px] text-slate-400 disabled:opacity-40 whitespace-nowrap"
            >
              <X className="mr-0.5 inline h-3 w-3" />
              Clear
            </button>
          </div>

      <div className="my-2 flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setCategory('All')}
          className={`rounded border px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide ${
            category === 'All'
              ? 'border-sky-500/70 bg-sky-500/20 text-sky-200'
              : 'border-slate-800 bg-[#070A10] text-slate-500 hover:text-slate-200'
          }`}
        >
          All
        </button>
        {VISUAL_STYLE_CATEGORIES.map((value) => {
          const meta = VISUAL_STYLE_CATEGORY_META[value];
          return (
            <button
              type="button"
              key={value}
              onClick={() => setCategory(value)}
              className={`rounded border px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide ${
                category === value
                  ? meta.activeTabClass
                  : 'border-slate-800 bg-[#070A10] text-slate-500 hover:text-slate-200'
              }`}
            >
              {meta.shortLabel}
            </button>
          );
        })}
      </div>

      {selected.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {selected
            .map((id) => GIF_VISUAL_STYLES.find((style) => style.id === id))
            .filter((style): style is GifVisualStyle => Boolean(style))
            .map((style) => {
              const meta = VISUAL_STYLE_CATEGORY_META[style.category];
              return (
                <button
                  type="button"
                  key={style.id}
                  onClick={() => toggle(style.id)}
                  title={style.description}
                  className={`rounded border px-1.5 py-0.5 text-[8px] font-medium ${meta.badgeClass}`}
                >
                  {style.name} <X className="ml-0.5 inline h-2.5 w-2.5" />
                </button>
              );
            })}
        </div>
      )}

      <div className="grid max-h-52 grid-cols-1 gap-1 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((style) => {
          const isSelected = selected.includes(style.id);
          const meta = VISUAL_STYLE_CATEGORY_META[style.category];
          return (
            <button
              type="button"
              key={style.id}
              onClick={() => toggle(style.id)}
              title={style.description}
              aria-pressed={isSelected}
              className={`rounded-md border px-2 py-1.5 text-left transition-colors ${
                isSelected
                  ? 'border-sky-500/80 bg-sky-500/12'
                  : 'border-slate-800 bg-[#070A10] hover:border-slate-600'
              }`}
            >
              <div className="flex items-start gap-1.5">
                <span
                  className={`mt-0.5 flex h-3 w-3 shrink-0 items-center justify-center rounded-[2px] border ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500 text-slate-950'
                      : 'border-slate-600 bg-slate-900 text-transparent'
                  }`}
                >
                  <Check className="h-2 w-2 stroke-[3]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-[9px] font-semibold leading-tight text-slate-100">
                      {style.name}
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1 py-px text-[7px] font-bold uppercase tracking-wider leading-none ${meta.badgeClass}`}
                    >
                      {meta.shortLabel}
                    </span>
                  </div>
                  <span className="mt-0.5 block line-clamp-1 text-[8px] text-slate-500">
                    {style.description}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
        {!visible.length && (
          <p className="col-span-full p-4 text-center text-[9px] text-slate-500">
            No matching styles.
          </p>
        )}
      </div>
      <p className="mt-1.5 text-[8px] text-slate-500">
        Styles affect newly generated AI media. Imported assets are not altered.
      </p>
        </div>
      )}
    </section>
  );
};
