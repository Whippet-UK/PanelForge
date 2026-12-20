import React, { useCallback, useEffect, useId, useRef, useState } from 'react';

export interface InlineConfirmOptions {
  title: string;
  message?: string;
  details?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'default';
}

interface ActiveConfirm extends InlineConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

export function useInlineConfirm() {
  const [active, setActive] = useState<ActiveConfirm | null>(null);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const descId = useId();

  const settle = useCallback((confirmed: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setActive(null);
    if (resolve) resolve(confirmed);
  }, []);

  const requestConfirm = useCallback((options: InlineConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      if (resolverRef.current) {
        const previous = resolverRef.current;
        resolverRef.current = null;
        previous(false);
      }
      resolverRef.current = resolve;
      setActive({ ...options, resolve });
    });
  }, []);

  useEffect(() => {
    return () => {
      if (resolverRef.current) {
        const pending = resolverRef.current;
        resolverRef.current = null;
        pending(false);
      }
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    cancelBtnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        settle(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, settle]);

  const tone = active?.tone ?? 'warning';
  const borderTone = tone === 'danger'
    ? 'border-red-500/60'
    : tone === 'default'
      ? 'border-slate-600'
      : 'border-amber-500/60';
  const titleTone = tone === 'danger'
    ? 'text-red-200'
    : tone === 'default'
      ? 'text-slate-100'
      : 'text-amber-200';
  const confirmTone = tone === 'danger'
    ? 'border-red-500/70 bg-red-600/30 text-red-100 hover:bg-red-600/50'
    : tone === 'default'
      ? 'border-emerald-500/70 bg-emerald-600/30 text-emerald-100 hover:bg-emerald-600/50'
      : 'border-amber-500/70 bg-amber-600/30 text-amber-100 hover:bg-amber-600/50';

  const confirmDialog: React.ReactNode = active ? (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) settle(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className={`w-full max-w-md rounded-xl border ${borderTone} bg-[#11151C] p-4 shadow-2xl`}
      >
        <h3 id={titleId} className={`text-sm font-semibold ${titleTone}`}>{active.title}</h3>
        <div id={descId} className="mt-2 space-y-2 text-xs text-slate-300">
          {active.message && <p className="whitespace-pre-line break-words">{active.message}</p>}
          {active.details && active.details.length > 0 && (
            <ul className="space-y-1 rounded border border-slate-800 bg-[#090D13] p-2 text-[11px] text-slate-200">
              {active.details.map((line, index) => (
                <li key={index} className="break-all">{line}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={() => settle(false)}
            className="rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            {active.cancelLabel ?? 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => settle(true)}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold cursor-pointer ${confirmTone}`}
          >
            {active.confirmLabel ?? 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { confirmDialog, requestConfirm };
}
