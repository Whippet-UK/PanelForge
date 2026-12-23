import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppWindow, Check, Code, Copy, Download, Eye, Maximize2, Minimize2, PanelBottom, PanelRight, RotateCcw, X } from 'lucide-react';

export interface PreviewArtifact {
  html: string;
  kindLabel: string;
  characterCount: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function extractPreviewArtifact(content: string): PreviewArtifact | null {
  if (!content.trim()) return null;

  const fenceRegex = /```([a-zA-Z0-9_-]*)[ \t]*\r?\n([\s\S]*?)```/g;
  const htmlDocs: string[] = [];
  const htmlFragments: string[] = [];
  const svgBlocks: string[] = [];
  const cssBlocks: string[] = [];
  const jsBlocks: string[] = [];

  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(content)) !== null) {
    const lang = match[1].trim().toLowerCase();
    const code = match[2].trim();
    if (!code) continue;

    const looksLikeHtmlDoc = /<!doctype\s+html|<html[\s>]/i.test(code);
    const looksLikeHtmlFragment = /<(?:div|main|section|header|footer|form|button|input|table|canvas|h[1-6]|p|ul|ol|style|script)\b/i.test(code);
    const looksLikeSvg = /^<svg[\s>]/i.test(code) && /<\/svg>\s*$/i.test(code);

    if (lang === 'html' || lang === 'htm' || (!lang && looksLikeHtmlDoc)) {
      if (looksLikeHtmlDoc) htmlDocs.push(code);
      else htmlFragments.push(code);
    } else if (lang === 'svg' || (!lang && looksLikeSvg)) {
      svgBlocks.push(code);
    } else if (lang === 'css') {
      cssBlocks.push(code);
    } else if (lang === 'js' || lang === 'javascript') {
      jsBlocks.push(code);
    } else if (!lang && looksLikeHtmlFragment) {
      htmlFragments.push(code);
    }
  }

  if (htmlDocs.length > 0) {
    const bestDoc = htmlDocs.reduce((longest, current) => current.length >= longest.length ? current : longest, '');
    return {
      html: bestDoc,
      kindLabel: 'Single-file HTML',
      characterCount: bestDoc.length,
    };
  }

  if (htmlFragments.length > 0 || (cssBlocks.length > 0 && jsBlocks.length > 0)) {
    const styleBlock = cssBlocks.length > 0 ? `<style>\n${cssBlocks.join('\n\n')}\n</style>\n` : '';
    const bodyBlock = htmlFragments.join('\n');
    const scriptBlock = jsBlocks.length > 0
      ? `\n<script>\n${jsBlocks.join('\n\n').replace(/<\/script>/gi, '<\/script>')}\n</script>`
      : '';
    const combined = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="UTF-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n<title>Jinky Preview</title>\n${styleBlock}</head>\n<body>\n${bodyBlock}${scriptBlock}\n</body>\n</html>`;
    return {
      html: combined,
      kindLabel: cssBlocks.length > 0 || jsBlocks.length > 0 ? 'HTML + CSS/JS' : 'HTML fragment',
      characterCount: combined.length,
    };
  }

  if (svgBlocks.length > 0) {
    const svgDoc = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="UTF-8" />\n<style>html,body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0A0C10;color:#E2E8F0;}</style>\n</head>\n<body>\n${svgBlocks.join('\n')}\n</body>\n</html>`;
    return {
      html: svgDoc,
      kindLabel: 'SVG graphic',
      characterCount: svgDoc.length,
    };
  }

  const rawDocMatch = content.match(/(?:<!doctype\s+html[\s\S]*?<\/html>|<html[\s\S]*?<\/html>)/i);
  if (rawDocMatch) {
    const rawHtml = rawDocMatch[0].trim();
    return {
      html: rawHtml,
      kindLabel: 'HTML document',
      characterCount: rawHtml.length,
    };
  }

  // Some local models emit a complete HTML fragment without Markdown fences.
  // Accept only clearly markup-led content; ordinary prose and JSX/TSX are not treated as runnable HTML.
  const rawFragment = content.trim();
  if (/^<(?:main|div|section|header|footer|form|button|input|table|canvas|h[1-6]|p|ul|ol|style|script)\b/i.test(rawFragment) &&
      /<\/(?:main|div|section|header|footer|form|button|table|canvas|h[1-6]|p|ul|ol|style|script)>/i.test(rawFragment)) {
    const wrapped = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="UTF-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n<title>Jinky Preview</title>\n</head>\n<body>\n${rawFragment}\n</body>\n</html>`;
    return { html: wrapped, kindLabel: 'Unfenced HTML fragment', characterCount: wrapped.length };
  }

  return null;
}

function buildSandboxedPreviewHtml(rawHtml: string, previewId: string): string {
  const safeId = escapeHtml(previewId);
  const helperScript = `<script data-panelforge-preview-shim="1">
(function(){
  var previewId = ${JSON.stringify(safeId)};
  function reportError(message) {
    try {
      window.parent.postMessage({ source: 'panelforge-jinky-preview', previewId: previewId, message: String(message) }, '*');
    } catch (_) {}
  }
  try {
    var probe = window.localStorage;
    probe.setItem('__pf_probe', '1');
    probe.removeItem('__pf_probe');
  } catch (err) {
    var mem = Object.create(null);
    var storageShim = {
      getItem: function(key) { return Object.prototype.hasOwnProperty.call(mem, String(key)) ? mem[String(key)] : null; },
      setItem: function(key, value) { mem[String(key)] = String(value); },
      removeItem: function(key) { delete mem[String(key)]; },
      clear: function() { mem = Object.create(null); },
      key: function(index) { var keys = Object.keys(mem); return index >= 0 && index < keys.length ? keys[index] : null; },
      get length() { return Object.keys(mem).length; }
    };
    try { Object.defineProperty(window, 'localStorage', { value: storageShim, configurable: true }); } catch (_) {}
    try { Object.defineProperty(window, 'sessionStorage', { value: storageShim, configurable: true }); } catch (_) {}
  }
  window.addEventListener('error', function(event) {
    var msg = event && event.message ? event.message : 'Uncaught script error';
    if (event && typeof event.lineno === 'number' && event.lineno > 0) msg += ' (line ' + event.lineno + ')';
    reportError(msg);
  });
  window.addEventListener('unhandledrejection', function(event) {
    var reason = event && event.reason ? (event.reason.message || String(event.reason)) : 'Unhandled promise rejection';
    reportError(reason);
  });
  var origConsoleError = console.error;
  console.error = function() {
    try {
      var text = Array.prototype.slice.call(arguments).map(function(arg) { return typeof arg === 'string' ? arg : String(arg); }).join(' ');
      if (text) reportError(text);
    } catch (_) {}
    if (origConsoleError) return origConsoleError.apply(console, arguments);
  };
})();
</script>`;

  if (/<head[^>]*>/i.test(rawHtml)) {
    return rawHtml.replace(/<head([^>]*)>/i, '<head$1>\n' + helperScript);
  }
  if (/<html[^>]*>/i.test(rawHtml)) {
    return rawHtml.replace(/<html([^>]*)>/i, '<html$1>\n<head>' + helperScript + '</head>');
  }
  return helperScript + '\n' + rawHtml;
}

interface JinkyCodePreviewPanelProps {
  artifact: PreviewArtifact;
  previewId: string;
  autoPreview: boolean;
  onAutoPreviewChange: (enabled: boolean) => void;
  dockMode: 'right' | 'bottom';
  onDockModeChange: (mode: 'right' | 'bottom') => void;
  heightPx: number;
  onHeightChange: (height: number) => void;
  isParentResizing?: boolean;
  canFixWithJinky?: boolean;
  onAskJinkyToFix?: (errors: string[]) => void;
  onClose: () => void;
}

export const JinkyCodePreviewPanel: React.FC<JinkyCodePreviewPanelProps> = ({
  artifact,
  previewId,
  autoPreview,
  onAutoPreviewChange,
  dockMode,
  onDockModeChange,
  heightPx,
  onHeightChange,
  isParentResizing = false,
  canFixWithJinky = false,
  onAskJinkyToFix,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'preview' | 'code'>('preview');
  const [expanded, setExpanded] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [copied, setCopied] = useState(false);
  const [runtimeErrors, setRuntimeErrors] = useState<string[]>([]);
  const [resizingHeight, setResizingHeight] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const heightDragStartRef = useRef<{ y: number; startHeight: number } | null>(null);

  const sandboxedHtml = useMemo(
    () => buildSandboxedPreviewHtml(artifact.html, previewId + ':' + String(reloadNonce)),
    [artifact.html, previewId, reloadNonce],
  );

  const downloadUrl = useMemo(() => {
    const blob = new Blob([artifact.html], { type: 'text/html;charset=utf-8' });
    return URL.createObjectURL(blob);
  }, [artifact.html]);

  useEffect(() => () => URL.revokeObjectURL(downloadUrl), [downloadUrl]);

  useEffect(() => {
    setRuntimeErrors([]);
  }, [previewId, reloadNonce, artifact.html]);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  useEffect(() => {
    const expectedId = previewId + ':' + String(reloadNonce);
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { source?: unknown; previewId?: unknown; message?: unknown } | null;
      if (!data || data.source !== 'panelforge-jinky-preview' || data.previewId !== expectedId) return;
      if (typeof data.message !== 'string' || !data.message.trim()) return;
      setRuntimeErrors((current) => {
        if (current.includes(data.message as string)) return current;
        return [...current, data.message as string].slice(-5);
      });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [previewId, reloadNonce]);

  useEffect(() => {
    if (!resizingHeight) return;
    const onPointerMove = (event: PointerEvent) => {
      const drag = heightDragStartRef.current;
      if (!drag) return;
      const next = Math.max(320, Math.min(900, Math.round(drag.startHeight + (event.clientY - drag.y))));
      onHeightChange(next);
    };
    const onPointerUp = () => {
      heightDragStartRef.current = null;
      setResizingHeight(false);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [resizingHeight, onHeightChange]);

  const startHeightResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    heightDragStartRef.current = { y: event.clientY, startHeight: heightPx };
    setResizingHeight(true);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.html);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1800);
    } catch {
      // Ignore denied clipboard write errors cleanly.
    }
  };

  const containerClass = expanded
    ? 'fixed inset-4 z-50 flex flex-col rounded-xl border border-slate-700 bg-[#11151C] p-4 shadow-2xl'
    : 'rounded-xl border border-slate-800 bg-[#11151C] p-4 space-y-3';

  return (
    <>
      {expanded && <div className="fixed inset-0 z-40 bg-black/75" onClick={() => setExpanded(false)} />}
      <section className={containerClass} aria-label="Live app preview">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AppWindow className="h-4 w-4 text-red-300" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Live App Preview</h2>
              <p className="text-[11px] text-slate-400">
                {artifact.kindLabel} · {artifact.characterCount.toLocaleString()} characters · Sandboxed local iframe (isolated from Jinkymark Studio storage and local APIs)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 mr-1">
              <input
                type="checkbox"
                checked={autoPreview}
                onChange={(event) => onAutoPreviewChange(event.target.checked)}
              />
              Auto-preview
            </label>

            <div className="inline-flex rounded-md border border-slate-700 bg-[#0D1016] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={'inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] ' + (viewMode === 'preview' ? 'bg-red-600 text-white font-medium' : 'text-slate-300 hover:text-white')}
              >
                <Eye className="h-3 w-3" /> Preview
              </button>
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className={'inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] ' + (viewMode === 'code' ? 'bg-red-600 text-white font-medium' : 'text-slate-300 hover:text-white')}
              >
                <Code className="h-3 w-3" /> Source
              </button>
            </div>

            {viewMode === 'preview' && (
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800"
                title="Reload preview"
              >
                <RotateCcw className="h-3 w-3" /> Reload
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800"
            >
              {copied ? <><Check className="h-3 w-3 text-emerald-300" /> Copied</> : <><Copy className="h-3 w-3" /> Copy HTML</>}
            </button>

            <a
              href={downloadUrl}
              download="jinky-app.html"
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-3 w-3" /> Save .html
            </a>

            {!expanded && (
              <button
                type="button"
                onClick={() => onDockModeChange(dockMode === 'right' ? 'bottom' : 'right')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800"
                title={dockMode === 'right' ? 'Move preview below conversation' : 'Dock preview beside conversation'}
              >
                {dockMode === 'right' ? <><PanelBottom className="h-3 w-3" /> Dock bottom</> : <><PanelRight className="h-3 w-3" /> Dock side</>}
              </button>
            )}

            <button
              type="button"
              onClick={() => setExpanded((current) => !current)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800"
              title={expanded ? 'Exit expanded view (Esc)' : 'Expand preview'}
            >
              {expanded ? <><Minimize2 className="h-3 w-3" /> Restore</> : <><Maximize2 className="h-3 w-3" /> Expand</>}
            </button>

            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2 py-1.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              title="Close preview panel"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {runtimeErrors.length > 0 && (
          <div role="alert" className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
            <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
              <span>Preview runtime error reported by the generated code</span>
              <div className="flex items-center gap-2">
                {onAskJinkyToFix && (
                  <button
                    type="button"
                    disabled={!canFixWithJinky}
                    onClick={() => onAskJinkyToFix(runtimeErrors)}
                    className="rounded border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-40"
                    title={canFixWithJinky ? 'Send these exact preview errors to Jinky to return a fixed full HTML file' : 'Start Jinky and wait for the current turn to finish first'}
                  >
                    Ask Jinky to fix
                  </button>
                )}
                <button type="button" onClick={() => setRuntimeErrors([])} className="text-[10px] text-amber-300 hover:underline">Dismiss</button>
              </div>
            </div>
            <ul className="mt-1 list-disc pl-4 space-y-0.5 font-mono text-[10px]">
              {runtimeErrors.map((err, index) => <li key={index}>{err}</li>)}
            </ul>
          </div>
        )}

        <div
          className={expanded ? 'mt-3 flex-1 min-h-0 overflow-hidden rounded-lg border border-slate-800 bg-[#0D1016]' : 'overflow-hidden rounded-lg border border-slate-800 bg-[#0D1016]'}
          style={expanded ? undefined : { height: heightPx }}
        >
          {viewMode === 'preview' ? (
            <iframe
              ref={iframeRef}
              key={previewId + ':' + String(reloadNonce)}
              title="Jinky live app preview"
              sandbox="allow-scripts allow-forms"
              srcDoc={sandboxedHtml}
              className={'h-full w-full bg-white' + (resizingHeight || isParentResizing ? ' pointer-events-none select-none' : '')}
            />
          ) : (
            <pre className="h-full overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-[11px] leading-relaxed text-slate-200">
              {artifact.html}
            </pre>
          )}
        </div>

        {!expanded && (
          <div
            onPointerDown={startHeightResize}
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize preview height"
            title="Drag to resize preview height"
            className="flex h-3 cursor-row-resize items-center justify-center rounded hover:bg-slate-800/60"
          >
            <div className="h-1 w-14 rounded-full bg-slate-700" />
          </div>
        )}
      </section>
    </>
  );
};
