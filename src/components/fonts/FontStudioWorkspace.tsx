import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import { ensureFontLoaded, getFreeFontDownloadUrl } from '../../data/freeFonts';
import { CustomFontRecord } from '../../types/panel';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import { pushWorkspaceActivity } from '../../utils/liveActivityLog';
import { InfoTooltip } from '../help/InfoTooltip';

interface FontStudioWorkspaceProps {
  fonts: CustomFontRecord[];
  onToggleFontActive: (id: string) => void;
  onUploadCustomFont: (font: CustomFontRecord) => Promise<void>;
  onDeleteUploadedFont: (id: string) => Promise<void>;
}

const FONT_CATEGORIES: Array<'All' | CustomFontRecord['category']> = [
  'All',
  'LCD & Sci-Fi',
  'Monospace Telemetry',
  'Condensed Display',
  'Uploaded',
];

export const FontStudioWorkspace: React.FC<FontStudioWorkspaceProps> = ({
  fonts,
  onToggleFontActive,
  onUploadCustomFont,
  onDeleteUploadedFont,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | CustomFontRecord['category']>('All');
  const [previewText, setPreviewText] = useState('CPU 64°C · 5.35 GHz · 144 FPS · +12.02V');
  const [previewSize, setPreviewSize] = useState(28);
  const [previewColor, setPreviewColor] = useState('#F87171');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredFonts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fonts.filter((f) => {
      if (category !== 'All' && f.category !== category) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q);
    });
  }, [fonts, category, search]);

  // Dynamically load visible font stylesheets so every card previews in its actual typeface
  const loadedBatchKeyRef = useRef<string>('');
  useEffect(() => {
    for (const f of filteredFonts) {
      ensureFontLoaded(f);
    }
    const key = `${category}|${filteredFonts.length}`;
    if (key !== loadedBatchKeyRef.current && filteredFonts.length > 0) {
      loadedBatchKeyRef.current = key;
      pushWorkspaceActivity({
        scope: 'fonts',
        source: 'Fonts',
        title: `Loaded ${filteredFonts.length} font preview stylesheets (${category})`,
      });
    }
  }, [filteredFonts, category]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(ttf|otf|woff|woff2)$/i.test(file.name)) {
      const err = 'Please upload a .ttf, .otf, .woff, or .woff2 font file.';
      setUploadError(err);
      pushWorkspaceActivity({ scope: 'fonts', source: 'Upload', tone: 'error', title: 'Invalid font file rejected', detail: `${file.name}: ${err}` });
      return;
    }
    setUploadError(null);
    pushWorkspaceActivity({ scope: 'fonts', source: 'Upload', title: `Reading custom font ${file.name}`, detail: `${(file.size / 1024).toFixed(1)} KB` });
    const reader = new FileReader();
    reader.onload = async () => {
      const cleanName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[_-]+/g, ' ');
      const familyName = `PF_${cleanName.replace(/[^a-zA-Z0-9]/g, '')}_${Date.now().toString(36)}`;
      const record: CustomFontRecord = {
        id: `uploaded-${Date.now()}`,
        name: cleanName,
        family: familyName,
        category: 'Uploaded',
        source: 'upload',
        dataUrl: String(reader.result),
        activeInDesigner: true,
      };
      ensureFontLoaded(record);
      await onUploadCustomFont(record);
      pushWorkspaceActivity({ scope: 'fonts', source: 'IndexedDB', tone: 'success', title: `Installed custom font "${cleanName}"`, detail: 'Saved locally & enabled in Designer' });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#0A0C10]">
      {/* Studio Header & Live Preview Controls */}
      <div className="bg-[#11151C] border-b border-slate-800 px-6 py-4 space-y-4 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-100">Free Font Library & Uploader</h2>
              <InfoTooltip label="Font Studio" description="Preview open-source fonts, toggle which ones appear inside the Designer, or upload local .ttf/.otf/.woff/.woff2 files stored in browser storage without altering system fonts." />
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Preview open-source LCD, monospace, and condensed display fonts, activate them in the Designer, download free TTF packs, or upload your own .ttf/.otf/.woff2 files.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .TTF / .OTF / .WOFF2</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}

        {/* Live Preview Playground Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center bg-[#0D1016] border border-slate-800 rounded-lg p-3">
          <div className="lg:col-span-6">
            <label className="block text-[11px] text-slate-400 mb-1">Live Telemetry Preview Text</label>
            <input
              type="text"
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              className="w-full bg-[#11151C] border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-red-500"
            />
          </div>
          <div className="lg:col-span-3">
            <div className="flex justify-between text-[11px] text-slate-400 mb-1">
              <span>Preview Size</span>
              <span className="font-mono">{previewSize}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={48}
              value={previewSize}
              onChange={(e) => setPreviewSize(Number(e.target.value))}
              className="w-full accent-red-500"
            />
          </div>
          <div className="lg:col-span-3 flex items-center gap-3">
            <div className="flex-1">
              <label className="block text-[11px] text-slate-400 mb-1">LCD Text Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={previewColor}
                  onChange={(e) => setPreviewColor(e.target.value)}
                  className="w-9 h-7 bg-[#11151C] border border-slate-800 rounded cursor-pointer"
                />
                {['#F87171', '#F8FAFC', '#38BDF8', '#FBBF24', '#34D399'].map((swatch) => (
                  <button
                    key={swatch}
                    onClick={() => setPreviewColor(swatch)}
                    className="w-5 h-5 rounded-sm border border-slate-700"
                    style={{ backgroundColor: swatch }}
                    title={swatch}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-12 rounded-lg border border-slate-800 bg-[#07090D] overflow-hidden">
            <div className="px-4 py-2.5 flex items-center justify-between gap-4 overflow-hidden">
              <div
                className="truncate tabular-nums"
                style={{
                  fontFamily: `"${filteredFonts[0]?.family || 'Orbitron'}", sans-serif`,
                  fontSize: `${Math.min(34, previewSize)}px`,
                  color: previewColor,
                  lineHeight: 1.2,
                }}
              >
                {previewText || 'CPU 64°C · 144 FPS'}
              </div>
              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                Sample: {filteredFonts[0]?.name ?? 'Default'}
              </span>
            </div>
            <LiveActivityLogPanel
              scope="fonts"
              title="Font Preview & Loader Feed"
              variant="preview-dock"
              defaultCollapsed
              emptyText="Stylesheet loads, custom font installs, and Designer toggles appear here."
            />
          </div>
        </div>

        {/* Filter & Search Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 flex-wrap">
            {FONT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  category === cat
                    ? 'bg-red-600/20 text-red-300 border border-red-500/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search free fonts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#0A0C10] border border-slate-800 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-red-500"
            />
          </div>
        </div>
      </div>

      {/* Font Cards Grid */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-6xl mx-auto">
          {filteredFonts.map((font) => {
            const downloadUrl = getFreeFontDownloadUrl(font);
            return (
              <div
                key={font.id}
                className={`bg-[#11151C] border rounded-xl p-4 flex flex-col justify-between gap-4 transition-colors ${
                  font.activeInDesigner ? 'border-red-500/40' : 'border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{font.name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {font.category} · {font.source === 'upload' ? 'Local Font File' : 'Free Open Source (Google Fonts)'}
                    </div>
                    <div className="mt-2">
                      <ModelLicenseNotice models={[{ name: font.name, role: font.source === 'upload' ? 'Uploaded font file' : 'Google Fonts asset' }]} compact />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {downloadUrl && (
                      <a
                        href={downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={font.source === 'upload' ? `${font.name}.ttf` : undefined}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs text-slate-200 transition-colors"
                        title="Download font files for free"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    )}

                    <button
                      onClick={() => {
                        onToggleFontActive(font.id);
                        pushWorkspaceActivity({
                          scope: 'fonts',
                          source: 'Designer',
                          tone: font.activeInDesigner ? 'normal' : 'success',
                          title: `${font.activeInDesigner ? 'Removed from' : 'Activated in'} Designer: ${font.name}`,
                        });
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        font.activeInDesigner
                          ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-red-600 hover:bg-red-500 text-white'
                      }`}
                    >
                      {font.activeInDesigner ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{font.activeInDesigner ? 'In Designer' : 'Add to Designer'}</span>
                    </button>

                    {font.source === 'upload' && (
                      <button
                        onClick={() => {
                          pushWorkspaceActivity({ scope: 'fonts', source: 'IndexedDB', tone: 'warn', title: `Deleted uploaded font "${font.name}"` });
                          return onDeleteUploadedFont(font.id);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-400 rounded hover:bg-slate-800"
                        title="Remove uploaded font"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className="bg-[#07090D] border border-slate-800/80 rounded-lg px-4 py-3 overflow-hidden"
                  style={{
                    fontFamily: `"${font.family}", sans-serif`,
                    fontSize: `${previewSize}px`,
                    color: previewColor,
                    lineHeight: 1.25,
                  }}
                >
                  <div className="truncate tabular-nums">{previewText || '64°C · 144 FPS'}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
