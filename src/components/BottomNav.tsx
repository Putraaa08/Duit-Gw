import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Briefcase, Home, ListOrdered, Plus, Target } from 'lucide-react';
import { useSheetContext } from '../context/SheetContext';

export type TabKey = 'dashboard' | 'transactions' | 'assets' | 'targets';

interface BottomNavProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  onOpenQuickAdd: () => void;
}

const TABS: Array<{ key: TabKey; label: string; icon: typeof Home }> = [
  { key: 'dashboard', label: 'Beranda', icon: Home },
  { key: 'transactions', label: 'Riwayat', icon: ListOrdered },
  { key: 'assets', label: 'Aset', icon: Briefcase },
  { key: 'targets', label: 'Target', icon: Target },
];

const DRAG_THRESHOLD_PX = 5;
const MOVE_JITTER_PX = 1.5;
const HOLD_STILL_DELAY_MS = 140;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function BottomNav({ activeTab, onSelectTab, onOpenQuickAdd }: BottomNavProps) {
  const { isSheetOpen } = useSheetContext();
  const activeIndex = Math.max(
    0,
    TABS.findIndex((t) => t.key === activeTab)
  );

  const trackRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const lastMoveXRef = useRef(0);
  const didDragRef = useRef(false);
  const lastHoverRef = useRef(activeIndex);
  const pressedIndexRef = useRef(activeIndex);
  const idleTimerRef = useRef<number | null>(null);

  const [trackWidth, setTrackWidth] = useState(0);
  const [isPointerDown, setIsPointerDown] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [dragCenterX, setDragCenterX] = useState(0);
  const [pressedIndex, setPressedIndex] = useState(activeIndex);
  const [hoverIndex, setHoverIndex] = useState(activeIndex);

  const clearIdleTimer = () => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearIdleTimer();
  }, []);

  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => setTrackWidth(el.getBoundingClientRect().width);
    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const getGeometry = () => {
    const w = trackRef.current?.getBoundingClientRect().width || trackWidth || 280;
    const slotW = w / TABS.length;
    const dragPillW = Math.min(w, slotW * 1.12);
    return { w, slotW, dragPillW };
  };

  // Strictly X-only clamped inside track (zero Y offset)
  const computeClampedDrag = (clientX: number) => {
    const el = trackRef.current;
    const { w, slotW, dragPillW } = getGeometry();
    if (!el || slotW <= 0) {
      return { centerX: (activeIndex + 0.5) * slotW, nearest: activeIndex };
    }
    const rect = el.getBoundingClientRect();
    const rawCenter = clientX - rect.left;
    const minCenter = dragPillW / 2;
    const maxCenter = Math.max(minCenter, w - dragPillW / 2);
    const clampedCenter = clamp(rawCenter, minCenter, maxCenter);
    const nearest = clamp(Math.floor(clampedCenter / slotW), 0, TABS.length - 1);
    return { centerX: clampedCenter, nearest };
  };

  const computeTapIndex = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return activeIndex;
    const rect = el.getBoundingClientRect();
    const slotW = rect.width / TABS.length;
    if (slotW <= 0) return activeIndex;
    return clamp(Math.floor((clientX - rect.left) / slotW), 0, TABS.length - 1);
  };

  const scheduleHoldStillCheck = () => {
    clearIdleTimer();
    idleTimerRef.current = window.setTimeout(() => {
      idleTimerRef.current = null;
      // Finger is still holding down, but stopped moving -> expand smoothly back into bubble
      if (pointerIdRef.current !== null) {
        setIsMoving(false);
      }
    }, HOLD_STILL_DELAY_MS);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const { w, slotW } = getGeometry();
    if (w !== trackWidth) setTrackWidth(w);

    clearIdleTimer();

    // Target whichever tab was pressed (even if outside current active capsule!)
    const targetIdx = computeTapIndex(e.clientX);
    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    lastMoveXRef.current = e.clientX;
    didDragRef.current = false;
    pressedIndexRef.current = targetIdx;
    lastHoverRef.current = targetIdx;

    setPressedIndex(targetIdx);
    setHoverIndex(targetIdx);
    setDragCenterX((targetIdx + 0.5) * slotW);
    setIsPointerDown(true);
    setIsDragging(false);
    setIsMoving(false);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(5);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;

    const totalDeltaX = Math.abs(e.clientX - startXRef.current);
    if (!didDragRef.current && totalDeltaX < DRAG_THRESHOLD_PX) return;

    const stepDeltaX = Math.abs(e.clientX - lastMoveXRef.current);

    if (!didDragRef.current) {
      didDragRef.current = true;
      lastMoveXRef.current = e.clientX;
      setIsDragging(true);
      setIsMoving(true);
      scheduleHoldStillCheck();
    } else if (stepDeltaX >= MOVE_JITTER_PX) {
      lastMoveXRef.current = e.clientX;
      setIsMoving(true);
      scheduleHoldStillCheck();
    }

    const { centerX, nearest } = computeClampedDrag(e.clientX);
    setDragCenterX(centerX);

    if (nearest !== lastHoverRef.current) {
      lastHoverRef.current = nearest;
      setHoverIndex(nearest);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(5);
      }
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    clearIdleTimer();

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const wasDragging = didDragRef.current;
    didDragRef.current = false;
    setIsPointerDown(false);
    setIsDragging(false);
    setIsMoving(false);

    if (cancelled) {
      setPressedIndex(activeIndex);
      setHoverIndex(activeIndex);
      return;
    }

    if (wasDragging) {
      const { nearest } = computeClampedDrag(e.clientX);
      setPressedIndex(nearest);
      setHoverIndex(nearest);
      if (TABS[nearest].key !== activeTab) {
        onSelectTab(TABS[nearest].key);
      }
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(10);
      }
    } else {
      const targetIdx = pressedIndexRef.current;
      setPressedIndex(targetIdx);
      setHoverIndex(targetIdx);
      if (TABS[targetIdx].key !== activeTab) {
        onSelectTab(TABS[targetIdx].key);
      }
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(7);
      }
    }
  };

  const slotWidth = trackWidth > 0 ? trackWidth / TABS.length : 0;
  // Taper width slightly when actively moving; keep slot width when holding still or idle
  const pillWidth = isDragging && isMoving ? Math.min(trackWidth, slotWidth * 1.12) : slotWidth;
  const maxLeft = Math.max(0, trackWidth - pillWidth);

  // When pressing on another tab (before dragging), immediately target pressedIndex so the bubble glides & expands there!
  const targetSlotIndex = isPointerDown ? pressedIndex : activeIndex;
  const rawLeftPx = isDragging ? dragCenterX - pillWidth / 2 : targetSlotIndex * slotWidth;
  const pillLeftPx = clamp(rawLeftPx, 0, maxLeft);
  const visualActiveIndex = isPointerDown ? hoverIndex : activeIndex;

  // 3 organic Liquid Glass states:
  // 1) Idle (!isPointerDown): emerald resting pill, scale(1, 1)
  // 2) Holding still (isPointerDown && !isMoving): clear glass bubble swelling beyond bar height, scale(1.12, 1.18)
  // 3) Actively moving (isPointerDown && isMoving): clear glass tapered to bar contour, scale(1.02, 1.0)
  const glassActive = isPointerDown;
  const bubbleScale =
    isPointerDown && !isMoving
      ? 'scale(1.12, 1.18)'
      : isPointerDown && isMoving
        ? 'scale(1.02, 1.0)'
        : 'scale(1, 1)';

  const pillTrackStyle: React.CSSProperties =
    trackWidth > 0
      ? {
          width: `${pillWidth}px`,
          transform: `translate3d(${pillLeftPx}px, 0, 0)`,
          transition: isDragging
            ? 'width 240ms cubic-bezier(0.22, 1.25, 0.36, 1)'
            : isPointerDown
              ? 'transform 220ms cubic-bezier(0.22, 1.28, 0.36, 1), width 240ms cubic-bezier(0.22, 1.25, 0.36, 1)'
              : 'transform 340ms cubic-bezier(0.22, 1.32, 0.36, 1), width 280ms cubic-bezier(0.22, 1.25, 0.36, 1)',
        }
      : {
          width: '25%',
          transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
        };

  const bubbleMorphStyle: React.CSSProperties = {
    transform: bubbleScale,
    transition: 'transform 290ms cubic-bezier(0.22, 1.25, 0.36, 1)',
  };

  return (
    <>
      {/* Progressive Bottom Blur + Gradient Scrim (pointer-events-none, never blocks vertical scroll) */}
      <div
        aria-hidden="true"
        className={`fixed bottom-0 inset-x-0 h-32 z-20 pointer-events-none transition-opacity duration-200 ${
          isSheetOpen ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="absolute inset-0 bottom-fade-blur" />
        <div className="absolute inset-0 bottom-fade-gradient" />
      </div>

      {/* Floating Liquid Glass Nav + Detached Action Orb (smoothly hides while any BottomSheet is open) */}
      <div
        aria-hidden={isSheetOpen}
        className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 z-30 pointer-events-none transition-all duration-200 ease-out ${
          isSheetOpen ? 'opacity-0 translate-y-6' : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="max-w-md mx-auto flex items-center gap-3">
          {/* Interactive Draggable Liquid Glass Pill (overflow-visible so pressed bubble can bulge slightly above/below bar) */}
          <nav
            aria-label="Navigasi Utama"
            className={`flex-1 h-[60px] px-1 relative overflow-visible ${
              isSheetOpen ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            {/* Smoked Glass Pill Background Layer */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full liquid-glass pointer-events-none"
            />

            {/* Touch scrub & pointer capture scoped STRICTLY to this pill track */}
            <div
              ref={trackRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => finishPointer(e, false)}
              onPointerCancel={(e) => finishPointer(e, true)}
              className="relative h-full w-full flex items-center touch-none select-none cursor-grab active:cursor-grabbing"
            >
              {/* Underlay Capsule: smooth crossfade Emerald <-> Clear Liquid Glass + Bubble Scale */}
              <div
                aria-hidden="true"
                className="absolute left-0 inset-y-1 z-0 pointer-events-none will-change-transform"
                style={pillTrackStyle}
              >
                <div className="w-full h-full relative" style={bubbleMorphStyle}>
                  {/* Emerald Active Pill Layer */}
                  <div
                    className="absolute inset-0 rounded-full liquid-pill-emerald"
                    style={{
                      opacity: glassActive ? 0 : 1,
                      transition: 'opacity 280ms cubic-bezier(0.22, 1.25, 0.36, 1)',
                    }}
                  />
                  {/* Clear Liquid Glass Bubble Layer */}
                  <div
                    className="absolute inset-0 rounded-full liquid-pill-clear-glass"
                    style={{
                      opacity: glassActive ? 1 : 0,
                      transition: 'opacity 280ms cubic-bezier(0.22, 1.25, 0.36, 1)',
                    }}
                  />
                </div>
              </div>

              {/* Single Crisp Layer of 4 Tabs (ZERO duplicate / ZERO ghosting!) */}
              {TABS.map(({ key, label, icon: Icon }, idx) => {
                const isSelected = visualActiveIndex === idx;
                return (
                  <button
                    key={key}
                    type="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectTab(key);
                      }
                    }}
                    className={`relative z-10 flex-1 h-full flex flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 ${
                      isSelected
                        ? glassActive
                          ? 'text-emerald-600 dark:text-emerald-200'
                          : 'text-emerald-700 dark:text-emerald-300'
                        : 'text-zinc-600 dark:text-zinc-300/85'
                    }`}
                  >
                    <Icon
                      className={`w-[19px] h-[19px] transition-transform duration-200 ${
                        isSelected
                          ? glassActive
                            ? 'scale-110 stroke-[2.3]'
                            : 'scale-105 stroke-[2.2]'
                          : 'stroke-[1.9]'
                      }`}
                    />
                    <span className="leading-none">{label}</span>
                  </button>
                );
              })}

              {/* Top Pure Glass Specular & Chromatic Prism Rim Overlay (moves & morphs in lockstep) */}
              <div
                aria-hidden="true"
                className="absolute left-0 inset-y-1 z-20 pointer-events-none will-change-transform"
                style={pillTrackStyle}
              >
                <div
                  className="w-full h-full rounded-full relative liquid-prism-rim"
                  style={{
                    ...bubbleMorphStyle,
                    opacity: glassActive ? 1 : 0.28,
                    transition:
                      'transform 290ms cubic-bezier(0.22, 1.25, 0.36, 1), opacity 280ms cubic-bezier(0.22, 1.25, 0.36, 1)',
                  }}
                />
              </div>
            </div>
          </nav>

          {/* Detached Circular Floating Liquid Glass Orb (+) */}
          <button
            type="button"
            disabled={isSheetOpen}
            onClick={() => {
              if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                navigator.vibrate(10);
              }
              onOpenQuickAdd();
            }}
            aria-label="Catat Transaksi Cepat"
            className={`w-[60px] h-[60px] rounded-full liquid-glass-fab text-white flex items-center justify-center active:scale-90 hover:brightness-110 transition-all duration-200 shrink-0 ${
              isSheetOpen ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            <Plus className="w-7 h-7 stroke-[2.7]" />
          </button>
        </div>
      </div>
    </>
  );
}
