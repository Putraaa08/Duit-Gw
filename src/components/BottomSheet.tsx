import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useSheetContext } from '../context/SheetContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  zIndexClass?: string;
  maxHeightClass?: string;
  contentClassName?: string;
  disableDismiss?: boolean;
  children: React.ReactNode;
}

const DISMISS_DISTANCE_PX = 120;
const DISMISS_VELOCITY_PX_PER_MS = 0.5;
const CLOSE_DURATION_MS = 270;

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  headerLeft,
  headerRight,
  headerExtra,
  footer,
  zIndexClass = 'z-[100]',
  maxHeightClass = 'max-h-[90dvh]',
  contentClassName = 'px-5 py-4',
  disableDismiss = false,
  children,
}: BottomSheetProps) {
  const { acquireSheet } = useSheetContext();
  const [rendered, setRendered] = useState(false);
  const [phase, setPhase] = useState<'entering' | 'open' | 'closing'>('entering');
  const [isDragging, setIsDragging] = useState(false);
  const [dragY, setDragY] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const closingRef = useRef(false);

  // Header pointer drag refs
  const pointerIdRef = useRef<number | null>(null);
  const startYRef = useRef(0);
  const lastYRef = useRef(0);
  const lastTimeRef = useRef(0);
  const velocityRef = useRef(0);

  // Content pull-down touch refs (for scrollTop <= 0 handoff)
  const contentTouchActiveRef = useRef(false);
  const contentDragEngagedRef = useRef(false);
  const contentStartYRef = useRef(0);
  const contentLastYRef = useRef(0);
  const contentLastTimeRef = useRef(0);

  useBodyScrollLock(rendered);

  // Notify global SheetContext while sheet is open (hides BottomNav & FAB cleanly)
  useEffect(() => {
    if (!open) return;
    const release = acquireSheet();
    return release;
  }, [open, acquireSheet]);

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const requestClose = useCallback(() => {
    if (disableDismiss || closingRef.current) return;
    closingRef.current = true;
    setIsDragging(false);
    setPhase('closing');
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setRendered(false);
      setDragY(0);
      closingRef.current = false;
      onClose();
    }, CLOSE_DURATION_MS);
  }, [disableDismiss, onClose]);

  useEffect(() => {
    return () => clearCloseTimer();
  }, []);

  useEffect(() => {
    if (open) {
      clearCloseTimer();
      closingRef.current = false;
      setRendered(true);
      setPhase('entering');
      setIsDragging(false);
      setDragY(0);

      let raf1 = 0;
      let raf2 = 0;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setPhase('open');
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    } else if (rendered && !closingRef.current) {
      closingRef.current = true;
      setIsDragging(false);
      setPhase('closing');
      clearCloseTimer();
      closeTimerRef.current = window.setTimeout(() => {
        setRendered(false);
        setDragY(0);
        closingRef.current = false;
      }, CLOSE_DURATION_MS);
    }
  }, [open, rendered]);

  useEffect(() => {
    if (!rendered || disableDismiss) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rendered, disableDismiss, requestClose]);

  // --- Zone 1: Handle Bar & Header Pointer Drag (touch-action: none) ---
  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disableDismiss || closingRef.current) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, a, label')) return;

    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    lastYRef.current = e.clientY;
    lastTimeRef.current = performance.now();
    velocityRef.current = 0;
    setIsDragging(true);
    setDragY(0);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;

    const now = performance.now();
    const dt = Math.max(1, now - lastTimeRef.current);
    const dy = e.clientY - lastYRef.current;
    velocityRef.current = velocityRef.current * 0.35 + (dy / dt) * 0.65;
    lastYRef.current = e.clientY;
    lastTimeRef.current = now;

    setDragY(Math.max(0, e.clientY - startYRef.current));
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const finalDragY = Math.max(0, e.clientY - startYRef.current);
    const finalVelocity = velocityRef.current;

    if (
      !cancelled &&
      (finalDragY > DISMISS_DISTANCE_PX || finalVelocity > DISMISS_VELOCITY_PX_PER_MS)
    ) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(8);
      }
      requestClose();
    } else {
      setIsDragging(false);
      setDragY(0);
    }
  };

  // --- Zone 2: Scrollable Content Pull-Down Handoff (only when scrollTop <= 0 & pulling down) ---
  const handleContentTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disableDismiss || closingRef.current || e.touches.length !== 1) return;
    const el = scrollRef.current;
    if (!el || el.scrollTop > 0) {
      contentTouchActiveRef.current = false;
      contentDragEngagedRef.current = false;
      return;
    }
    const y = e.touches[0].clientY;
    contentTouchActiveRef.current = true;
    contentDragEngagedRef.current = false;
    contentStartYRef.current = y;
    contentLastYRef.current = y;
    contentLastTimeRef.current = performance.now();
    velocityRef.current = 0;
  };

  const handleContentTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!contentTouchActiveRef.current || e.touches.length !== 1) return;
    const el = scrollRef.current;
    const y = e.touches[0].clientY;
    const totalDelta = y - contentStartYRef.current;

    // If user scrolls upward (down the list), yield immediately to native scroll
    if (!contentDragEngagedRef.current) {
      if (totalDelta < 0 || (el && el.scrollTop > 0)) {
        contentTouchActiveRef.current = false;
        return;
      }
      if (totalDelta > 8) {
        contentDragEngagedRef.current = true;
        setIsDragging(true);
      } else {
        return;
      }
    }

    const now = performance.now();
    const dt = Math.max(1, now - contentLastTimeRef.current);
    const dy = y - contentLastYRef.current;
    velocityRef.current = velocityRef.current * 0.35 + (dy / dt) * 0.65;
    contentLastYRef.current = y;
    contentLastTimeRef.current = now;

    setDragY(Math.max(0, totalDelta));
  };

  const handleContentTouchEnd = (cancelled = false) => {
    if (!contentTouchActiveRef.current) return;
    contentTouchActiveRef.current = false;

    if (!contentDragEngagedRef.current) return;
    contentDragEngagedRef.current = false;

    const finalDragY = Math.max(0, contentLastYRef.current - contentStartYRef.current);
    const finalVelocity = velocityRef.current;

    if (
      !cancelled &&
      (finalDragY > DISMISS_DISTANCE_PX || finalVelocity > DISMISS_VELOCITY_PX_PER_MS)
    ) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(8);
      }
      requestClose();
    } else {
      setIsDragging(false);
      setDragY(0);
    }
  };

  if (!rendered) return null;

  const backdropOpacity = isDragging
    ? Math.max(0.08, 1 - dragY / 380)
    : phase === 'open'
      ? 1
      : 0;

  const sheetTransform =
    phase === 'entering' || phase === 'closing'
      ? 'translate3d(0, 100%, 0)'
      : `translate3d(0, ${dragY}px, 0)`;

  const sheetTransition = isDragging
    ? 'none'
    : phase === 'closing'
      ? `transform ${CLOSE_DURATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`
      : 'transform 300ms cubic-bezier(0.32, 0.72, 0, 1)';

  const sheetContent = (
    <div
      className={`fixed inset-0 m-0 w-full min-h-[100dvh] ${zIndexClass} flex items-end justify-center overscroll-none`}
      style={{ top: 0, left: 0, right: 0, bottom: 0, margin: 0 }}
    >
      {/* Full-viewport Dark Frosted Backdrop (no top gap on mobile Chrome) */}
      <div
        aria-hidden="true"
        onClick={requestClose}
        className="fixed inset-0 m-0 w-full min-h-[100dvh] bg-black/65 backdrop-blur-md overscroll-none"
        style={{
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          margin: 0,
          opacity: backdropOpacity,
          transition: isDragging
            ? 'none'
            : `opacity ${CLOSE_DURATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`,
        }}
      />

      {/* Sheet Container */}
      <div
        className={`relative z-10 w-full max-w-md liquid-glass-sheet text-zinc-900 dark:text-zinc-100 rounded-t-3xl ${maxHeightClass} flex flex-col overflow-hidden will-change-transform overscroll-contain`}
        style={{
          transform: sheetTransform,
          transition: sheetTransition,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle & Header Zone */}
        <div
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={(e) => handleHeaderPointerUp(e, false)}
          onPointerCancel={(e) => handleHeaderPointerUp(e, true)}
          className="touch-none select-none cursor-grab active:cursor-grabbing px-4 pt-2.5 pb-2.5 border-b border-zinc-200/70 dark:border-white/10 shrink-0"
        >
          {/* Handle Bar */}
          <div className="flex justify-center pb-2.5">
            <div
              className={`h-1 rounded-full transition-all duration-150 ${
                isDragging
                  ? 'w-12 bg-emerald-400/85'
                  : 'w-10 bg-zinc-400/45 dark:bg-white/25'
              }`}
            />
          </div>

          {(title || headerLeft || headerRight) && (
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {headerLeft}
                {title && (
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 tracking-tight truncate">
                      {title}
                    </h2>
                    {subtitle && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {subtitle}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {headerRight}
                {!disableDismiss && (
                  <button
                    type="button"
                    onClick={requestClose}
                    aria-label="Tutup"
                    className="w-8 h-8 rounded-full bg-zinc-900/5 dark:bg-white/10 flex items-center justify-center text-zinc-600 dark:text-zinc-300 active:scale-90 transition-transform"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {headerExtra && <div className="mt-2.5">{headerExtra}</div>}
        </div>

        {/* Scrollable Sheet Content */}
        <div
          ref={scrollRef}
          onTouchStart={handleContentTouchStart}
          onTouchMove={handleContentTouchMove}
          onTouchEnd={() => handleContentTouchEnd(false)}
          onTouchCancel={() => handleContentTouchEnd(true)}
          className={`flex-1 overflow-y-auto overscroll-contain no-scrollbar ${contentClassName} ${
            footer ? '' : 'pb-[max(1.5rem,env(safe-area-inset-bottom))]'
          }`}
        >
          {children}
        </div>

        {/* Optional Fixed Footer */}
        {footer && <div className="shrink-0">{footer}</div>}
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(sheetContent, document.body);
}
