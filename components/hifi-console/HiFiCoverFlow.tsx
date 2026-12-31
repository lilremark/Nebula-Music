import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Layers, Pause, Play } from 'lucide-react';
import type { ISong } from '@/types';
import { ArtworkImage } from '@/components/ArtworkImage';

export interface CoverFlowItem {
  id: string;
  title: string;
  subtitle: string;
  artworkUrl?: string;
  song?: ISong;
}

interface HiFiCoverFlowProps {
  items: CoverFlowItem[];
  activeIndex: number;
  isPlaying?: boolean;
  onSelectIndex: (index: number) => void;
  onTogglePlay?: () => void;
  /** Compact fits inside Album/Playlist headers; immersive fills the large Now Playing stage */
  size?: 'compact' | 'immersive';
  showStyleToggle?: boolean;
  /** Set true on dark fullscreen backdrops so captions stay pure white regardless of Light mode */
  onDarkBackdrop?: boolean;
}

export const HiFiCoverFlow: React.FC<HiFiCoverFlowProps> = ({
  items,
  activeIndex,
  isPlaying = false,
  onSelectIndex,
  onTogglePlay,
  size = 'compact',
  showStyleToggle = true,
  onDarkBackdrop = false,
}) => {
  const reducedMotion = useReducedMotion();
  const [styleMode, setStyleMode] = useState<'3d' | 'flat'>('3d');
  const [focusedIndex, setFocusedIndex] = useState(Math.max(0, activeIndex));
  const [isDragging, setIsDragging] = useState(false);

  // Refs for click-and-hold drag scrubbing & rapid hold-to-slide chevrons
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startIndex: number;
    lastIndex: number;
    moved: boolean;
    lastX: number;
    lastTime: number;
    velocity: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startIndex: 0,
    lastIndex: 0,
    moved: false,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
  });

  const stageRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);
  const focusedRef = useRef(focusedIndex);
  focusedRef.current = focusedIndex;

  useEffect(() => {
    if (!dragRef.current.active && activeIndex >= 0 && activeIndex < items.length) {
      setFocusedIndex(activeIndex);
    }
  }, [activeIndex, items.length]);

  const stopHoldRepeat = useCallback(() => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdIntervalRef.current) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => stopHoldRepeat, [stopHoldRepeat]);

  const step = useCallback(
    (delta: number, commit = true) => {
      if (items.length === 0) return;
      const next = Math.max(0, Math.min(items.length - 1, focusedRef.current + delta));
      if (next !== focusedRef.current) {
        setFocusedIndex(next);
        focusedRef.current = next;
        if (commit) onSelectIndex(next);
      }
    },
    [items.length, onSelectIndex]
  );

  // Click-and-hold on left/right buttons rapidly glides through covers
  const startHoldRepeat = (delta: number) => {
    stopHoldRepeat();
    step(delta, true);
    holdTimerRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        step(delta, false);
      }, 95);
    }, 240);
  };

  const endHoldRepeat = () => {
    const wasRepeating = holdIntervalRef.current !== null;
    stopHoldRepeat();
    if (wasRepeating) {
      onSelectIndex(focusedRef.current);
    }
  };

  // Register non-passive wheel listener so preventDefault works without browser warnings
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 16) return;
      e.preventDefault();
      step(delta > 0 ? 1 : -1, true);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [step]);

  // Click-and-hold anywhere on the Cover Flow stage to rapidly slide left/right
  const pixelsPerCover = size === 'immersive' ? 74 : 56;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // Don't hijack clicks on control buttons
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startIndex: focusedRef.current,
      lastIndex: focusedRef.current,
      moved: false,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocity: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;

    const dx = e.clientX - d.startX;
    if (!d.moved && Math.abs(dx) > 8) {
      d.moved = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(d.pointerId);
      } catch {
        // Ignore if pointer already ended
      }
    }
    if (!d.moved) return;

    const now = performance.now();
    const dt = Math.max(1, now - d.lastTime);
    d.velocity = (e.clientX - d.lastX) / dt; // px/ms
    d.lastX = e.clientX;
    d.lastTime = now;

    // Dragging left moves forward through covers; dragging right moves backward
    const indexOffset = Math.round(-dx / pixelsPerCover);
    const nextIdx = Math.max(0, Math.min(items.length - 1, d.startIndex + indexOffset));
    if (nextIdx !== d.lastIndex) {
      d.lastIndex = nextIdx;
      setFocusedIndex(nextIdx);
      focusedRef.current = nextIdx;
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    if (e.currentTarget.hasPointerCapture(d.pointerId)) {
      e.currentTarget.releasePointerCapture(d.pointerId);
    }
    setIsDragging(false);

    if (d.moved) {
      // Gentle flick momentum if user released while sliding fast
      const flickBonus =
        Math.abs(d.velocity) > 0.55
          ? Math.round(-Math.sign(d.velocity) * Math.min(3, Math.abs(d.velocity) * 2.2))
          : 0;
      const finalIdx = Math.max(0, Math.min(items.length - 1, d.lastIndex + flickBonus));
      setFocusedIndex(finalIdx);
      focusedRef.current = finalIdx;
      onSelectIndex(finalIdx);

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 120);
    }
  };

  if (items.length === 0) return null;

  const isImmersive = size === 'immersive';
  const cardPx = isImmersive ? 290 : 214;
  const stageH = isImmersive ? 410 : 316;
  const spacing = isImmersive ? 236 : 176;

  const visibleIndices: number[] = [];
  for (
    let i = Math.max(0, focusedIndex - 3);
    i <= Math.min(items.length - 1, focusedIndex + 3);
    i++
  ) {
    visibleIndices.push(i);
  }

  const textPrimary = onDarkBackdrop ? '#ffffff' : 'var(--hf-text)';
  const textSecondary = onDarkBackdrop ? 'rgba(255,255,255,0.62)' : 'var(--hf-text-muted)';

  return (
    <div
      ref={stageRef}
      className={`hifi-coverflow-stage flex flex-col items-center justify-center rounded-2xl ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      style={{ height: stageH }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          step(1, true);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          step(-1, true);
        }
      }}
      aria-label="3D Cover Flow — click and drag to slide quickly"
    >
      {/* Top-right style switch (3D / Flat) */}
      {showStyleToggle && (
        <div
          className={`absolute right-3 top-3 z-30 flex items-center gap-1 rounded-full border p-0.5 backdrop-blur-md ${
            onDarkBackdrop
              ? 'border-white/15 bg-black/40'
              : 'border-[var(--hf-border)] bg-[var(--hf-glass-btn)]'
          }`}
        >
          <button
            type="button"
            onClick={() => setStyleMode('3d')}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              styleMode === '3d'
                ? onDarkBackdrop
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--hf-active)] text-[var(--hf-text)]'
                : onDarkBackdrop
                  ? 'text-white/60 hover:text-white'
                  : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
            }`}
          >
            <Layers className="h-3 w-3" />
            3D
          </button>
          <button
            type="button"
            onClick={() => setStyleMode('flat')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              styleMode === 'flat'
                ? onDarkBackdrop
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--hf-active)] text-[var(--hf-text)]'
                : onDarkBackdrop
                  ? 'text-white/60 hover:text-white'
                  : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
            }`}
          >
            Flat
          </button>
        </div>
      )}

      {/* Left / Right Nav Chevrons (Click OR Press-and-Hold for rapid slide) */}
      <button
        type="button"
        disabled={focusedIndex <= 0}
        onPointerDown={(e) => {
          e.stopPropagation();
          startHoldRepeat(-1);
        }}
        onPointerUp={endHoldRepeat}
        onPointerLeave={endHoldRepeat}
        onPointerCancel={endHoldRepeat}
        className={`absolute left-3 top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border backdrop-blur-md transition-all disabled:opacity-20 ${
          onDarkBackdrop
            ? 'border-white/15 bg-black/45 text-white/85 hover:bg-white/15 hover:text-white'
            : 'border-[var(--hf-border)] bg-[var(--hf-glass-btn)] text-[var(--hf-text)] hover:bg-[var(--hf-active)]'
        }`}
        aria-label="Previous cover (hold to slide quickly)"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <button
        type="button"
        disabled={focusedIndex >= items.length - 1}
        onPointerDown={(e) => {
          e.stopPropagation();
          startHoldRepeat(1);
        }}
        onPointerUp={endHoldRepeat}
        onPointerLeave={endHoldRepeat}
        onPointerCancel={endHoldRepeat}
        className={`absolute right-3 top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border backdrop-blur-md transition-all disabled:opacity-20 ${
          onDarkBackdrop
            ? 'border-white/15 bg-black/45 text-white/85 hover:bg-white/15 hover:text-white'
            : 'border-[var(--hf-border)] bg-[var(--hf-glass-btn)] text-[var(--hf-text)] hover:bg-[var(--hf-active)]'
        }`}
        aria-label="Next cover (hold to slide quickly)"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      {/* 3D Perspective Cards */}
      <div
        className="relative flex h-full w-full items-center justify-center"
        style={{ perspective: '1250px', transformStyle: 'preserve-3d' }}
      >
        {visibleIndices.map((idx) => {
          const item = items[idx];
          const offset = idx - focusedIndex;
          const abs = Math.abs(offset);
          const isCenter = offset === 0;
          const isActivePlaying = idx === activeIndex && isPlaying;

          const x = offset * spacing;
          const z = isCenter ? 0 : styleMode === '3d' ? -85 - abs * 36 : -40;
          const rotateY =
            styleMode === '3d' ? (isCenter ? 0 : offset < 0 ? 34 : -34) : 0;
          const scale = isCenter ? 1 : Math.max(0.72, 0.86 - (abs - 1) * 0.08);
          const opacity = isCenter ? 1 : Math.max(0.28, 0.86 - (abs - 1) * 0.28);

          return (
            <motion.div
              key={`${item.id}-${idx}`}
              initial={false}
              animate={{ x, z, rotateY, scale, opacity }}
              transition={
                reducedMotion
                  ? { duration: 0.08 }
                  : isDragging
                    ? { type: 'spring', stiffness: 480, damping: 38, mass: 0.65 }
                    : { type: 'spring', stiffness: 320, damping: 32, mass: 0.85 }
              }
              style={{
                position: 'absolute',
                width: cardPx,
                zIndex: 20 - abs,
                transformStyle: 'preserve-3d',
              }}
              className="group"
              onClick={() => {
                if (suppressClickRef.current) return;
                if (isCenter && onTogglePlay) {
                  onTogglePlay();
                } else {
                  setFocusedIndex(idx);
                  focusedRef.current = idx;
                  onSelectIndex(idx);
                }
              }}
            >
              {/* Album Sleeve */}
              <div
                className="relative overflow-hidden rounded-[12px] border border-white/15 bg-black/30 transition-shadow duration-300"
                style={{
                  width: cardPx,
                  height: cardPx,
                  boxShadow: isCenter
                    ? '0 26px 56px rgba(0, 0, 0, 0.44), 0 0 0 1px rgba(255,255,255,0.12)'
                    : '0 16px 34px rgba(0, 0, 0, 0.32)',
                }}
              >
                <ArtworkImage
                  src={item.artworkUrl}
                  alt={item.title}
                  fallbackIcon="disc"
                  className="pointer-events-none h-full w-full object-cover"
                  draggable={false}
                />

                {isCenter && !isDragging && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-full shadow-xl"
                      style={{
                        backgroundColor: 'var(--hf-accent)',
                        color: 'var(--hf-accent-ink)',
                      }}
                    >
                      {isActivePlaying ? (
                        <Pause className="h-5 w-5 fill-current" />
                      ) : (
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      )}
                    </span>
                  </div>
                )}
              </div>

              {/* Caption beneath cover */}
              <div className="mt-3 px-2 text-center">
                <div className="flex items-center justify-center gap-1.5">
                  {isCenter && isActivePlaying && (
                    <span className="hifi-vu">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  <span
                    className={`truncate font-semibold ${
                      isCenter ? (isImmersive ? 'text-[16px]' : 'text-[14px]') : 'text-[13px]'
                    }`}
                    style={{ color: textPrimary, opacity: isCenter ? 1 : 0.78 }}
                  >
                    {item.title}
                  </span>
                </div>
                <div
                  className="mt-0.5 truncate text-[12px]"
                  style={{ color: textSecondary }}
                >
                  {item.subtitle}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Subtle position indicator while scrubbing */}
      {items.length > 1 && (
        <div
          className="hifi-tabular pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[10.5px] font-medium transition-opacity duration-200"
          style={{
            color: textSecondary,
            opacity: isDragging ? 0.9 : 0.4,
          }}
        >
          {focusedIndex + 1} / {items.length}
        </div>
      )}
    </div>
  );
};
