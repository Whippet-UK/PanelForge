import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  label: string;
  description: string;
  delayMs?: number;
  className?: string;
}

export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  label,
  description,
  delayMs = 200,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeBelow: boolean }>({
    top: 0,
    left: 0,
    placeBelow: false,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearHoverTimer();
  }, [clearHoverTimer]);

  const computePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estWidth = 272;
    const padding = 12;
    const placeBelow = rect.top < 120;
    const top = placeBelow ? rect.bottom + 8 : rect.top - 8;
    const rawLeft = rect.left + rect.width / 2 - estWidth / 2;
    const left = Math.max(padding, Math.min(window.innerWidth - estWidth - padding, rawLeft));
    setCoords({ top, left, placeBelow });
  }, []);

  const handleMouseEnter = () => {
    clearHoverTimer();
    hoverTimerRef.current = window.setTimeout(() => {
      computePosition();
      setOpen(true);
    }, delayMs);
  };

  const handleMouseLeave = () => {
    clearHoverTimer();
    setOpen(false);
  };

  const handleFocus = () => {
    clearHoverTimer();
    computePosition();
    setOpen(true);
  };

  const handleBlur = () => {
    clearHoverTimer();
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onScrollOrResize = () => {
      computePosition();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [computePosition, open]);

  return (
    <span className={`inline-flex items-center ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          computePosition();
          setOpen((prev) => !prev);
        }}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-slate-400 hover:text-slate-100 focus:text-white focus:outline-none focus:ring-1 focus:ring-red-500/70 transition-colors cursor-help shrink-0"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            width: 272,
            transform: coords.placeBelow ? 'translateY(0)' : 'translateY(-100%)',
          }}
          className="z-50 pointer-events-none rounded-lg border border-slate-700 bg-[#11151C] px-3 py-2 text-left shadow-xl"
        >
          <p className="text-[11px] font-semibold text-slate-100 leading-snug">{label}</p>
          <p className="mt-1 text-[11px] font-normal text-slate-300 leading-relaxed">{description}</p>
        </div>
      )}
    </span>
  );
};
