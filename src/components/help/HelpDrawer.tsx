import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import {
  FEATURE_CATALOG_ENTRIES,
  FEATURE_CATALOG_SECTIONS,
  FeatureCatalogSection,
} from '../../data/featureCatalog';

interface HelpDrawerProps {
  open: boolean;
  onClose: () => void;
  initialSection?: 'All' | FeatureCatalogSection;
}

export const HelpDrawer: React.FC<HelpDrawerProps> = ({
  open,
  onClose,
  initialSection = 'All',
}) => {
  const [section, setSection] = useState<'All' | FeatureCatalogSection>(initialSection);
  const [query, setQuery] = useState('');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FEATURE_CATALOG_ENTRIES.filter((entry) => {
      if (section !== 'All' && entry.section !== section) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.section.toLowerCase().includes(q) ||
        entry.whatItIs.toLowerCase().includes(q) ||
        entry.whatItDoes.toLowerCase().includes(q) ||
        entry.howToUseIt.toLowerCase().includes(q) ||
        entry.example.toLowerCase().includes(q)
      );
    });
  }, [query, section]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Jinkymark Studio Offline Help Guide"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-full bg-[#0D1017] border-l border-slate-800 flex flex-col text-slate-100 shadow-2xl"
      >
        <div className="px-5 py-4 bg-[#11151C] border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-red-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">Jinkymark Studio Offline Feature Guide</h2>
              <p className="text-[11px] text-slate-400">
                Showing {filtered.length} of {FEATURE_CATALOG_ENTRIES.length} entries · synced with PROJECT_FEATURE_CATALOG.md · Press Esc to close
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Help Drawer"
            className="p-1.5 rounded-lg border border-slate-700 bg-[#0A0C10] hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-800 bg-[#0F131B] space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search workspaces, widgets, Jinky roles, /commands, API routes, troubleshooting..."
              aria-label="Search offline feature guide"
              autoFocus
              className="w-full bg-[#0A0C10] border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-red-500"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(['All', ...FEATURE_CATALOG_SECTIONS] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setSection(sec)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  section === sec
                    ? 'bg-red-600/20 text-red-300 border border-red-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent hover:bg-slate-800/60'
                }`}
              >
                {sec}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs text-slate-300">No guide entries matched "{query}".</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSection('All');
                }}
                className="px-3 py-1.5 rounded border border-slate-700 bg-[#11151C] hover:bg-slate-800 text-xs text-slate-200"
              >
                Show All Entries
              </button>
            </div>
          ) : (
            filtered.map((entry) => (
              <article
                key={entry.id}
                className="rounded-lg border border-slate-800 bg-[#11151C] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-100">{entry.name}</h3>
                  <span className="px-2 py-0.5 rounded border border-slate-700 bg-[#0A0C10] text-[10px] font-medium text-slate-300 whitespace-nowrap shrink-0">
                    {entry.section}
                  </span>
                </div>
                <dl className="grid grid-cols-1 gap-1.5 text-[11px] leading-relaxed">
                  <div>
                    <dt className="inline font-semibold text-slate-300">What it is: </dt>
                    <dd className="inline text-slate-400">{entry.whatItIs}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-300">What it does: </dt>
                    <dd className="inline text-slate-400">{entry.whatItDoes}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-300">How to use: </dt>
                    <dd className="inline text-slate-400">{entry.howToUseIt}</dd>
                  </div>
                  <div className="pt-0.5 font-mono text-[10px] text-slate-300 bg-[#0A0C10] border border-slate-800/80 rounded px-2 py-1">
                    <span className="text-slate-500">Example: </span>
                    {entry.example}
                  </div>
                </dl>
              </article>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
