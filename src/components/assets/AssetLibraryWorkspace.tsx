import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Film,
  FolderOpen,
  GitBranch,
  Grid,
  Headphones,
  Image as ImageIcon,
  Layers,
  List,
  Music,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import type { CreativeAssetMediaFamily, CreativeAssetPublicRecord } from '../../types/creativeAssets';
import { InfoTooltip } from '../help/InfoTooltip';
import { formatBytes } from '../../utils/globalShell';

interface AssetAnnotation {
  favorite: boolean;
  tags: string[];
  notes: string;
  updatedAt: string;
}

interface DependencyResult {
  assetId: string;
  version: number;
  parent: { assetId: string; version: number } | null;
  derivedAssets: Array<{ assetId: string; version: number; name: string; studio: string; mediaFamily: string }>;
  audioDeckProjects: Array<{ projectId: string; title: string; roles?: Array<'project-asset' | 'timeline' | 'speaker-reference' | 'generated-take'> }>;
  streamInjectProjects?: Array<{ projectId: string; name: string; roles: Array<'layer' | 'primary-audio' | 'bgm-audio'> }>;
  jinkyProjects?: Array<{ projectId: string; name: string; roles: Array<'project-asset'> }>;
  jinkyTaskJobs?: Array<{ jobId: string; summary: string; status: string; nodeIds: string[] }>;
  totalReferences: number;
}

interface VerifyResult {
  valid: boolean;
  expectedSha256?: string;
  actualSha256?: string;
  error?: string;
}

interface FeedEntry {
  id: string;
  timestamp: string;
  severity: 'info' | 'success' | 'warn' | 'error';
  stage: string;
  message: string;
  detail?: string;
}

export interface AssetLibraryWorkspaceProps {
  onSendImageToDesignerLayer: (imageUrl: string, name: string) => void;
  onSetPanelBackground: (imageUrl: string) => void;
  onSendAudioToAudioDeck: (assetName: string) => void;
  onSendToStreamInject?: (asset: CreativeAssetPublicRecord, role: 'media' | 'primary-audio' | 'bgm-audio') => void;
}

const MEDIA_FAMILIES: Array<{ id: 'all' | CreativeAssetMediaFamily; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'animation', label: 'Animation' },
  { id: 'audio', label: 'Audio' },
  { id: 'music', label: 'Music' },
  { id: 'video', label: 'Video' },
  { id: 'text', label: 'Text' },
  { id: 'document', label: 'Docs' },
];

function annotationKey(assetId: string, version: number): string {
  return `${assetId}@v${version}`;
}

function contentUrl(asset: CreativeAssetPublicRecord): string {
  return `/api/creative-assets/${encodeURIComponent(asset.assetId)}/${asset.version}/content`;
}

function familyIcon(family: CreativeAssetMediaFamily) {
  switch (family) {
    case 'image':
    case 'animation':
      return ImageIcon;
    case 'audio':
      return Headphones;
    case 'music':
      return Music;
    case 'video':
      return Film;
    case 'text':
    case 'document':
      return FileText;
    default:
      return FolderOpen;
  }
}

export function AssetLibraryWorkspace({
  onSendImageToDesignerLayer,
  onSetPanelBackground,
  onSendAudioToAudioDeck,
  onSendToStreamInject,
}: AssetLibraryWorkspaceProps) {
  const [assets, setAssets] = useState<CreativeAssetPublicRecord[]>([]);
  const [annotations, setAnnotations] = useState<Record<string, AssetAnnotation>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [familyFilter, setFamilyFilter] = useState<'all' | CreativeAssetMediaFamily>('all');
  const [studioFilter, setStudioFilter] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'size'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [verifyMap, setVerifyMap] = useState<Record<string, VerifyResult>>({});
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [depMap, setDepMap] = useState<Record<string, DependencyResult>>({});
  const [depBusy, setDepBusy] = useState(false);

  const [draftTags, setDraftTags] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [saveBusy, setSaveBusy] = useState(false);

  const [feedOpen, setFeedOpen] = useState(true);
  const [feed, setFeed] = useState<FeedEntry[]>([]);

  const pushLog = useCallback((severity: FeedEntry['severity'], stage: string, message: string, detail?: string) => {
    setFeed((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        severity,
        stage,
        message,
        detail,
      },
      ...prev.slice(0, 99),
    ]);
  }, []);

  const refreshLibrary = useCallback(async () => {
    setLoading(true);
    setError(null);
    const started = performance.now();
    try {
      const [assetsRes, annRes] = await Promise.all([
        fetch('/api/creative-assets', { cache: 'no-store' }),
        fetch('/api/creative-assets/annotations', { cache: 'no-store' }),
      ]);
      if (!assetsRes.ok) {
        const body = (await assetsRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || `Asset registry returned HTTP ${assetsRes.status}`);
      }
      const assetsPayload = (await assetsRes.json()) as { assets?: CreativeAssetPublicRecord[] };
      const list = Array.isArray(assetsPayload.assets) ? assetsPayload.assets : [];
      setAssets(list);
      if (annRes.ok) {
        const annPayload = (await annRes.json()) as { annotations?: Record<string, AssetAnnotation> };
        setAnnotations(annPayload.annotations ?? {});
      }
      const elapsed = Math.round(performance.now() - started);
      pushLog('success', 'Registry', `Loaded ${list.length} exact asset version(s) in ${elapsed} ms`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load Creative Asset Registry.';
      setError(message);
      pushLog('error', 'Registry', 'Failed to load Creative Asset Registry', message);
    } finally {
      setLoading(false);
    }
  }, [pushLog]);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  const studios = useMemo(() => {
    const set = new Set<string>();
    for (const asset of assets) {
      if (asset.source.studio) set.add(asset.source.studio);
    }
    return Array.from(set).sort();
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets
      .filter((asset) => {
        if (familyFilter !== 'all' && asset.mediaFamily !== familyFilter) return false;
        if (studioFilter !== 'all' && asset.source.studio !== studioFilter) return false;
        const key = annotationKey(asset.assetId, asset.version);
        const ann = annotations[key];
        if (favoritesOnly && !ann?.favorite) return false;
        if (!q) return true;
        const tagText = (ann?.tags ?? []).join(' ').toLowerCase();
        const noteText = (ann?.notes ?? '').toLowerCase();
        return (
          asset.name.toLowerCase().includes(q) ||
          asset.originalFileName.toLowerCase().includes(q) ||
          asset.source.studio.toLowerCase().includes(q) ||
          asset.assetId.toLowerCase().includes(q) ||
          tagText.includes(q) ||
          noteText.includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
        return b.registeredAt.localeCompare(a.registeredAt);
      });
  }, [annotations, assets, familyFilter, favoritesOnly, search, sortBy, studioFilter]);

  const selectedAsset = useMemo(
    () => filteredAssets.find((item) => annotationKey(item.assetId, item.version) === selectedKey)
      ?? assets.find((item) => annotationKey(item.assetId, item.version) === selectedKey)
      ?? null,
    [assets, filteredAssets, selectedKey],
  );

  const selectedAnnotation = useMemo<AssetAnnotation>(
    () =>
      (selectedAsset && annotations[annotationKey(selectedAsset.assetId, selectedAsset.version)]) || {
        favorite: false,
        tags: [],
        notes: '',
        updatedAt: '',
      },
    [annotations, selectedAsset],
  );

  useEffect(() => {
    setDraftTags(selectedAnnotation.tags.join(', '));
    setDraftNotes(selectedAnnotation.notes);
  }, [selectedAnnotation.notes, selectedAnnotation.tags, selectedKey]);

  const totalBytes = useMemo(
    () => filteredAssets.reduce((sum, item) => sum + (Number.isFinite(item.sizeBytes) ? item.sizeBytes : 0), 0),
    [filteredAssets],
  );

  const saveAnnotation = useCallback(
    async (asset: CreativeAssetPublicRecord, next: { favorite: boolean; tags: string[]; notes: string }) => {
      setSaveBusy(true);
      try {
        const res = await fetch(
          `/api/creative-assets/${encodeURIComponent(asset.assetId)}/${asset.version}/annotation`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(next),
          },
        );
        const body = (await res.json().catch(() => ({}))) as { key?: string; annotation?: AssetAnnotation; error?: string };
        if (!res.ok || !body.annotation) throw new Error(body.error || `HTTP ${res.status}`);
        const key = annotationKey(asset.assetId, asset.version);
        setAnnotations((prev) => ({ ...prev, [key]: body.annotation as AssetAnnotation }));
        pushLog('success', 'Metadata', `Saved tags/notes for ${asset.name} v${asset.version}`);
      } catch (err) {
        pushLog('error', 'Metadata', `Could not save annotation for ${asset.name}`, err instanceof Error ? err.message : undefined);
      } finally {
        setSaveBusy(false);
      }
    },
    [pushLog],
  );

  const verifyAsset = useCallback(
    async (asset: CreativeAssetPublicRecord) => {
      const key = annotationKey(asset.assetId, asset.version);
      setVerifyBusy(true);
      try {
        const res = await fetch(`/api/creative-assets/${encodeURIComponent(asset.assetId)}/${asset.version}/verify`, {
          cache: 'no-store',
        });
        const body = (await res.json().catch(() => ({}))) as VerifyResult;
        setVerifyMap((prev) => ({ ...prev, [key]: body }));
        if (body.valid) {
          pushLog('success', 'SHA-256', `Integrity verified for ${asset.name} v${asset.version}`, body.actualSha256);
        } else {
          pushLog('warn', 'SHA-256', `Integrity issue on ${asset.name} v${asset.version}`, body.error || 'Digest mismatch');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Verification request failed.';
        setVerifyMap((prev) => ({ ...prev, [key]: { valid: false, error: msg } }));
        pushLog('error', 'SHA-256', `Verification failed for ${asset.name}`, msg);
      } finally {
        setVerifyBusy(false);
      }
    },
    [pushLog],
  );

  const inspectDependencies = useCallback(
    async (asset: CreativeAssetPublicRecord) => {
      const key = annotationKey(asset.assetId, asset.version);
      setDepBusy(true);
      try {
        const res = await fetch(`/api/creative-assets/${encodeURIComponent(asset.assetId)}/${asset.version}/dependencies`, {
          cache: 'no-store',
        });
        const body = (await res.json().catch(() => ({}))) as DependencyResult & { error?: string };
        if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
        setDepMap((prev) => ({ ...prev, [key]: body }));
        pushLog(
          'info',
          'Dependencies',
          `Found ${body.totalReferences} downstream reference(s) for ${asset.name} v${asset.version}`,
        );
      } catch (err) {
        pushLog('error', 'Dependencies', `Dependency scan failed for ${asset.name}`, err instanceof Error ? err.message : undefined);
      } finally {
        setDepBusy(false);
      }
    },
    [pushLog],
  );

  const selectedVerify = selectedAsset ? verifyMap[annotationKey(selectedAsset.assetId, selectedAsset.version)] : undefined;
  const selectedDeps = selectedAsset ? depMap[annotationKey(selectedAsset.assetId, selectedAsset.version)] : undefined;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0A0C10] text-slate-100">
      {/* Header Toolbar */}
      <div className="shrink-0 border-b border-slate-800 bg-[#0F131A] px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
                Creative Asset Library
              </h2>
              <InfoTooltip
                label="Creative Asset Library"
                description="Browse immutable exact-version assets registered by PanelForge studios. Favorites, tags, and notes are stored in a separate sidecar so original files are never modified."
              />
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              {filteredAssets.length} of {assets.length} exact asset version(s) · {formatBytes(totalBytes)} shown · Originals preserved read-only
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid preview view"
              aria-label="Grid view"
              className={`rounded-md border px-2.5 py-1.5 text-xs cursor-pointer ${
                viewMode === 'grid'
                  ? 'border-red-500/50 bg-red-600/15 text-red-200'
                  : 'border-slate-700 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="Compact list view"
              aria-label="List view"
              className={`rounded-md border px-2.5 py-1.5 text-xs cursor-pointer ${
                viewMode === 'list'
                  ? 'border-red-500/50 bg-red-600/15 text-red-200'
                  : 'border-slate-700 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void refreshLibrary()}
              disabled={loading}
              title="Reload exact asset versions and annotations from the local registry"
              className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#141A24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, studio, tag, or note..."
              className="w-full rounded-md border border-slate-700 bg-[#0A0C10] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {MEDIA_FAMILIES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFamilyFilter(item.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  familyFilter === item.id
                    ? 'bg-red-600/20 text-red-200 border border-red-500/40'
                    : 'bg-[#0A0C10] text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            value={studioFilter}
            onChange={(e) => setStudioFilter(e.target.value)}
            aria-label="Filter by source studio"
            className="rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All studios</option>
            {studios.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'size')}
            aria-label="Sort assets"
            className="rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="newest">Sort: Newest</option>
            <option value="name">Sort: Name</option>
            <option value="size">Sort: Size</option>
          </select>

          <button
            type="button"
            onClick={() => setFavoritesOnly((prev) => !prev)}
            className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
              favoritesOnly
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-amber-300 text-amber-300' : ''}`} />
            Favorites
          </button>
        </div>
      </div>

      {/* Main Split: Gallery + Inspector */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="min-w-0 flex-1 overflow-y-auto p-4">
          {error && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">
              {error}
            </div>
          )}

          {filteredAssets.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#0D1118] px-6 text-center">
              <FolderOpen className="mb-2 h-8 w-8 text-slate-600" />
              <p className="text-sm font-medium text-slate-300">
                {assets.length === 0 ? 'No registered creative assets yet' : 'No assets match your current filters'}
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                {assets.length === 0
                  ? 'Generate or import audio in Music Studio / AudioDeck, generate images in Image Studio, or pin project assets in Jinky to see them indexed here automatically.'
                  : 'Try clearing the search box, media-family filter, or Favorites filter.'}
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredAssets.map((asset) => {
                const key = annotationKey(asset.assetId, asset.version);
                const ann = annotations[key];
                const isSelected = key === selectedKey;
                const Icon = familyIcon(asset.mediaFamily);
                const isImg = asset.mediaFamily === 'image' || asset.mediaFamily === 'animation';
                const licenceStatus = asset.licensing?.status ?? 'unverified';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedKey(key)}
                    className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-red-500/70 bg-[#171C26]'
                        : 'border-slate-800 bg-[#0F131A] hover:border-slate-600'
                    }`}
                  >
                    <div className="relative flex h-32 w-full items-center justify-center overflow-hidden bg-[#080A0E]">
                      {isImg ? (
                        <img
                          src={contentUrl(asset)}
                          alt={asset.name}
                          loading="lazy"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Icon className="h-9 w-9 text-slate-600 group-hover:text-slate-400" />
                      )}
                      {ann?.favorite && (
                        <Star className="absolute right-2 top-2 h-4 w-4 fill-amber-400 text-amber-400" />
                      )}
                      <span className="absolute bottom-1.5 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-300">
                        {asset.mediaFamily} · v{asset.version}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col gap-1 p-3">
                      <p className="truncate text-xs font-semibold text-slate-100">{asset.name}</p>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span className="truncate">{asset.source.studio}</span>
                        <span className="shrink-0 tabular-nums">{formatBytes(asset.sizeBytes)}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                        <span
                          className={
                            licenceStatus === 'reviewed'
                              ? 'text-emerald-300'
                              : licenceStatus === 'non-commercial-only'
                              ? 'text-amber-300'
                              : 'text-slate-500'
                          }
                        >
                          Licence: {licenceStatus}
                        </span>
                        {ann && ann.tags.length > 0 && (
                          <span className="truncate text-slate-500">#{ann.tags[0]}</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0F131A]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#141923] text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Asset</th>
                    <th className="px-3 py-2">Family</th>
                    <th className="px-3 py-2">Studio</th>
                    <th className="px-3 py-2">Version</th>
                    <th className="px-3 py-2">Size</th>
                    <th className="px-3 py-2">Licence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredAssets.map((asset) => {
                    const key = annotationKey(asset.assetId, asset.version);
                    const ann = annotations[key];
                    const isSelected = key === selectedKey;
                    return (
                      <tr
                        key={key}
                        onClick={() => setSelectedKey(key)}
                        className={`cursor-pointer ${isSelected ? 'bg-red-950/25' : 'hover:bg-slate-800/40'}`}
                      >
                        <td className="px-3 py-2 font-medium text-slate-100">
                          <span className="inline-flex items-center gap-1.5">
                            {ann?.favorite && <Star className="h-3 w-3 fill-amber-400 text-amber-400" />}
                            {asset.name}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-400">{asset.mediaFamily}</td>
                        <td className="px-3 py-2 text-slate-400">{asset.source.studio}</td>
                        <td className="px-3 py-2 tabular-nums text-slate-400">v{asset.version}</td>
                        <td className="px-3 py-2 tabular-nums text-slate-400">{formatBytes(asset.sizeBytes)}</td>
                        <td className="px-3 py-2 text-slate-400">{asset.licensing?.status ?? 'unverified'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Side Inspector */}
        <aside className="w-[340px] shrink-0 overflow-y-auto border-l border-slate-800 bg-[#0E1219] p-4">
          {!selectedAsset ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-500">
              <Layers className="mb-2 h-7 w-7 text-slate-700" />
              <p>Select any asset to preview, verify SHA-256, inspect dependencies, add tags/notes, or send it to a compatible studio.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-100">{selectedAsset.name}</h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {selectedAsset.mediaFamily} · v{selectedAsset.version} · {formatBytes(selectedAsset.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saveBusy}
                  onClick={() =>
                    void saveAnnotation(selectedAsset, {
                      favorite: !selectedAnnotation.favorite,
                      tags: selectedAnnotation.tags,
                      notes: selectedAnnotation.notes,
                    })
                  }
                  title="Toggle favorite (saved in sidecar metadata only)"
                  className="rounded-md border border-slate-700 bg-[#141A24] p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  <Star className={`h-4 w-4 ${selectedAnnotation.favorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                </button>
              </div>

              {/* Media Preview */}
              <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#080A0E] p-2">
                {(selectedAsset.mediaFamily === 'image' || selectedAsset.mediaFamily === 'animation') && (
                  <img src={contentUrl(selectedAsset)} alt={selectedAsset.name} className="max-h-48 w-full object-contain" />
                )}
                {(selectedAsset.mediaFamily === 'audio' || selectedAsset.mediaFamily === 'music') && (
                  <audio controls src={contentUrl(selectedAsset)} className="w-full" />
                )}
                {selectedAsset.mediaFamily === 'video' && (
                  <video controls src={contentUrl(selectedAsset)} className="max-h-48 w-full" />
                )}
                {!['image', 'animation', 'audio', 'music', 'video'].includes(selectedAsset.mediaFamily) && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Preview not available inline for {selectedAsset.extension || selectedAsset.mimeType}. Download to inspect safely.
                  </p>
                )}
              </div>

              {/* Capability-aware Hand-offs */}
              <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                  <Send className="h-3.5 w-3.5 text-red-400" />
                  Send to studio
                </p>
                <div className="flex flex-col gap-1.5">
                  {(selectedAsset.mediaFamily === 'image' || selectedAsset.mediaFamily === 'animation') && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSendImageToDesignerLayer(contentUrl(selectedAsset), selectedAsset.name);
                          pushLog('info', 'Hand-off', `Sent ${selectedAsset.name} v${selectedAsset.version} to Designer layer`);
                        }}
                        className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-left text-xs font-medium text-slate-100 hover:bg-slate-800 cursor-pointer"
                      >
                        Send to Designer (new image layer)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetPanelBackground(contentUrl(selectedAsset));
                          pushLog('info', 'Hand-off', `Applied ${selectedAsset.name} v${selectedAsset.version} as Designer background`);
                        }}
                        className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-left text-xs font-medium text-slate-100 hover:bg-slate-800 cursor-pointer"
                      >
                        Set as Designer panel background
                      </button>
                    </>
                  )}
                  {onSendToStreamInject && ['image', 'animation', 'video'].includes(selectedAsset.mediaFamily) && (
                    <button
                      type="button"
                      title="Pins this exact immutable asset version as a new StreamInject media layer without altering the source file or licence metadata."
                      onClick={() => {
                        onSendToStreamInject(selectedAsset, 'media');
                        pushLog('info', 'Hand-off', `Pinned ${selectedAsset.name} v${selectedAsset.version} to StreamInject media layer`);
                      }}
                      className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-left text-xs font-medium text-slate-100 hover:bg-slate-800 cursor-pointer"
                    >
                      Send to StreamInject (media layer)
                    </button>
                  )}
                  {(selectedAsset.mediaFamily === 'audio' || selectedAsset.mediaFamily === 'music') && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSendAudioToAudioDeck(selectedAsset.name);
                          pushLog('info', 'Hand-off', `Opened ${selectedAsset.name} v${selectedAsset.version} in AudioDeck`);
                        }}
                        className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-left text-xs font-medium text-slate-100 hover:bg-slate-800 cursor-pointer"
                      >
                        Open in AudioDeck
                      </button>
                      {onSendToStreamInject && (
                        <>
                          <button
                            type="button"
                            title="Pins this exact immutable version as StreamInject Primary Audio (sidechain trigger for BGM auto-ducking)."
                            onClick={() => {
                              onSendToStreamInject(selectedAsset, 'primary-audio');
                              pushLog('info', 'Hand-off', `Pinned ${selectedAsset.name} v${selectedAsset.version} as StreamInject Primary Audio`);
                            }}
                            className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-left text-xs font-medium text-slate-100 hover:bg-slate-800 cursor-pointer"
                          >
                            Send to StreamInject (primary audio)
                          </button>
                          <button
                            type="button"
                            title="Pins this exact immutable version as StreamInject BGM (auto-ducked under primary audio via sidechaincompress)."
                            onClick={() => {
                              onSendToStreamInject(selectedAsset, 'bgm-audio');
                              pushLog('info', 'Hand-off', `Pinned ${selectedAsset.name} v${selectedAsset.version} as StreamInject BGM`);
                            }}
                            className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-left text-xs font-medium text-slate-100 hover:bg-slate-800 cursor-pointer"
                          >
                            Send to StreamInject (BGM auto-duck)
                          </button>
                        </>
                      )}
                    </>
                  )}
                  <a
                    href={contentUrl(selectedAsset)}
                    download={selectedAsset.originalFileName || selectedAsset.name}
                    className="flex w-full items-center justify-between rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <span>Download exact v{selectedAsset.version}</span>
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                  </a>
                </div>
                <p className="text-[10px] text-slate-500">
                  Source file stays untouched. Hand-offs pass an exact immutable version reference.
                </p>
              </div>

              {/* Verification & Dependencies */}
              <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={verifyBusy}
                    onClick={() => void verifyAsset(selectedAsset)}
                    className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    {verifyBusy ? 'Verifying…' : 'Verify SHA-256'}
                  </button>
                  <button
                    type="button"
                    disabled={depBusy}
                    onClick={() => void inspectDependencies(selectedAsset)}
                    className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <GitBranch className="h-3.5 w-3.5 text-sky-400" />
                    {depBusy ? 'Scanning…' : 'Check dependencies'}
                  </button>
                </div>

                {selectedVerify && (
                  <p className={`flex items-center gap-1.5 text-[11px] ${selectedVerify.valid ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {selectedVerify.valid ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <ShieldAlert className="h-3.5 w-3.5 shrink-0" />}
                    <span>{selectedVerify.valid ? 'SHA-256 matches recorded digest.' : selectedVerify.error || 'Digest mismatch.'}</span>
                  </p>
                )}

                {selectedDeps && (
                  <div className="rounded border border-slate-800 bg-[#0A0C10] p-2 text-[11px] text-slate-300">
                    <p>Downstream references: <strong>{selectedDeps.totalReferences}</strong></p>
                    {selectedDeps.parent && (
                      <p className="mt-1 text-slate-400">Parent: {selectedDeps.parent.assetId.slice(0, 8)}… v{selectedDeps.parent.version}</p>
                    )}
                    {selectedDeps.derivedAssets.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-slate-400">
                        {selectedDeps.derivedAssets.map((d) => (
                          <li key={`${d.assetId}@${d.version}`}>Derived: {d.name} ({d.studio})</li>
                        ))}
                      </ul>
                    )}
                    {selectedDeps.audioDeckProjects.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-slate-400">
                        {selectedDeps.audioDeckProjects.map((p) => (
                          <li key={p.projectId}>
                            AudioDeck: {p.title}{p.roles && p.roles.length > 0 ? ` (${p.roles.join(', ')})` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                    {selectedDeps.streamInjectProjects && selectedDeps.streamInjectProjects.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-slate-400">
                        {selectedDeps.streamInjectProjects.map((p) => (
                          <li key={p.projectId}>StreamInject: {p.name} ({p.roles.join(', ')})</li>
                        ))}
                      </ul>
                    )}
                    {selectedDeps.jinkyProjects && selectedDeps.jinkyProjects.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-slate-400">
                        {selectedDeps.jinkyProjects.map((p) => (
                          <li key={p.projectId}>Jinky project: {p.name} ({p.roles.join(', ')})</li>
                        ))}
                      </ul>
                    )}
                    {selectedDeps.jinkyTaskJobs && selectedDeps.jinkyTaskJobs.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-slate-400">
                        {selectedDeps.jinkyTaskJobs.map((j) => (
                          <li key={j.jobId}>
                            Jinky task: {j.summary || `${j.jobId.slice(0, 8)}…`} [{j.status}] ({j.nodeIds.join(', ')})
                          </li>
                        ))}
                      </ul>
                    )}
                    {selectedDeps.totalReferences > 0 && (
                      <p className="mt-1.5 text-[10px] text-amber-300">
                        Pinned references exist — replacing or deleting this version will not silently update downstream projects or task history.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Tags & Notes */}
              <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                  <Tag className="h-3.5 w-3.5 text-amber-400" />
                  Tags & Notes (sidecar)
                </p>
                <label className="block text-[10px] text-slate-400">
                  Comma-separated tags
                  <input
                    type="text"
                    value={draftTags}
                    onChange={(e) => setDraftTags(e.target.value)}
                    placeholder="hero, cyberpunk, voice"
                    className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100"
                  />
                </label>
                <label className="block text-[10px] text-slate-400">
                  Notes
                  <textarea
                    rows={3}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder="Usage notes, reminders, scene placement..."
                    className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100"
                  />
                </label>
                <button
                  type="button"
                  disabled={saveBusy}
                  onClick={() =>
                    void saveAnnotation(selectedAsset, {
                      favorite: selectedAnnotation.favorite,
                      tags: draftTags.split(',').map((t) => t.trim()).filter(Boolean),
                      notes: draftNotes,
                    })
                  }
                  className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
                >
                  {saveBusy ? 'Saving…' : 'Save metadata'}
                </button>
              </div>

              {/* Technical & Licence Metadata */}
              <div className="space-y-1 rounded-lg border border-slate-800 bg-[#121721] p-3 text-[11px] text-slate-400">
                <p><span className="text-slate-500">Asset ID:</span> <span className="font-mono text-slate-300">{selectedAsset.assetId}</span></p>
                <p><span className="text-slate-500">Origin:</span> {selectedAsset.origin} ({selectedAsset.source.studio})</p>
                <p><span className="text-slate-500">MIME:</span> {selectedAsset.mimeType}</p>
                <p><span className="text-slate-500">SHA-256:</span> <span className="font-mono text-[10px] break-all text-slate-300">{selectedAsset.sha256}</span></p>
                <p>
                  <span className="text-slate-500">Licence:</span>{' '}
                  <span className={selectedAsset.licensing?.status === 'reviewed' ? 'text-emerald-300' : 'text-amber-300'}>
                    {selectedAsset.licensing?.status ?? 'unverified'}
                  </span>
                </p>
                <p className="text-[10px] text-slate-500">
                  Local creation does not automatically grant commercial-use rights.
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Docked Live Action Feed */}
      <div className="shrink-0 border-t border-slate-800 bg-[#0D1117]">
        <div className="flex items-center justify-between px-4 py-1.5">
          <button
            type="button"
            onClick={() => setFeedOpen((o) => !o)}
            className="flex items-center gap-2 text-[11px] font-semibold text-slate-300 hover:text-slate-100 cursor-pointer"
          >
            {feedOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>Live Action Feed — Asset Library ({feed.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setFeed([])}
            className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>
        {feedOpen && (
          <div className="max-h-28 overflow-y-auto border-t border-slate-800/80 px-4 py-1.5 font-mono text-[10px]">
            {feed.length === 0 ? (
              <p className="text-slate-500">No actions recorded yet.</p>
            ) : (
              <ul className="space-y-0.5">
                {feed.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap gap-2">
                    <span className="text-slate-500">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                    <span
                      className={
                        entry.severity === 'error'
                          ? 'text-red-300'
                          : entry.severity === 'warn'
                          ? 'text-amber-300'
                          : entry.severity === 'success'
                          ? 'text-emerald-300'
                          : 'text-sky-300'
                      }
                    >
                      [{entry.stage}]
                    </span>
                    <span className="text-slate-200">{entry.message}</span>
                    {entry.detail && <span className="text-slate-500">— {entry.detail}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
