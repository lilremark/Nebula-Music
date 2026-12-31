import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDurationClock } from './colorUtils';

interface HiFiWaveformProps {
  /** Decoded PCM peak array (0..1) from useTrackWaveform, or null while decoding */
  peaks: number[] | null;
  /** Deterministic seed (song.id) for smooth musical fallback envelope while decoding */
  seedKey?: string;
  /** Playback progress ratio 0..1 */
  progress: number;
  /** Total duration in seconds (used for hover timecode tooltip) */
  duration: number;
  /** Accent hex/css color for played region (falls back to CSS --hf-accent or white) */
  accentColor?: string;
  /** Height in CSS pixels (default 30) */
  height?: number;
  /** Scrub callback receiving new position in seconds */
  onSeek: (seconds: number) => void;
  className?: string;
}

/** Deterministic realistic musical waveform fallback while real audio decodes */
const buildFallbackEnvelope = (seed: string, count = 200): number[] => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h ^= h >>> 13;
    return ((h >>> 0) % 10000) / 10000;
  };

  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const macro =
      0.28 +
      0.34 * Math.sin(t * Math.PI) +
      0.2 * Math.sin(t * Math.PI * 3.2 - 0.6) +
      0.12 * Math.cos(t * Math.PI * 7.5);
    const transient = 0.25 + rand() * 0.75;
    const edgeFade = Math.min(1, t * 14, (1 - t) * 14);
    const val = Math.max(0.08, Math.min(0.98, macro * transient * (0.45 + 0.55 * edgeFade)));
    out.push(val);
  }
  return out;
};

const resamplePeaks = (source: number[], targetCount: number): number[] => {
  if (source.length === 0 || targetCount <= 0) return [];
  if (source.length === targetCount) return source;

  const out = new Array<number>(targetCount);
  const step = source.length / targetCount;
  for (let i = 0; i < targetCount; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let sum = 0;
    let peak = 0;
    for (let j = start; j < end && j < source.length; j++) {
      const v = source[j] ?? 0;
      sum += v;
      if (v > peak) peak = v;
    }
    const avg = sum / Math.max(1, end - start);
    out[i] = Math.max(0.06, Math.min(1, peak * 0.65 + avg * 0.35));
  }
  return out;
};

const renderBarLayer = (
  target: HTMLCanvasElement,
  bars: number[],
  width: number,
  height: number,
  dpr: number,
  upperFill: string,
  lowerFill: string
) => {
  target.width = Math.round(width * dpr);
  target.height = Math.round(height * dpr);
  const ctx = target.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const splitY = Math.round(height * 0.68);
  const upperMax = splitY - 2;
  const lowerMax = height - splitY - 2;
  const barPitch = width / bars.length;
  const barW = Math.max(1.4, barPitch - 1.35);

  ctx.fillStyle = upperFill;
  ctx.beginPath();
  for (let i = 0; i < bars.length; i++) {
    const amp = bars[i] ?? 0.1;
    const x = i * barPitch;
    const upH = Math.max(2, amp * upperMax);
    ctx.roundRect(x, splitY - upH, barW, upH, [1.5, 1.5, 0, 0]);
  }
  ctx.fill();

  ctx.fillStyle = lowerFill;
  ctx.beginPath();
  for (let i = 0; i < bars.length; i++) {
    const amp = bars[i] ?? 0.1;
    const x = i * barPitch;
    const dnH = Math.max(1.5, amp * lowerMax * 0.85);
    ctx.roundRect(x, splitY + 1, barW, dnH, [0, 0, 1.5, 1.5]);
  }
  ctx.fill();
};

export const HiFiWaveform: React.FC<HiFiWaveformProps> = React.memo(({
  peaks,
  seedKey = 'nebula',
  progress,
  duration,
  accentColor,
  height = 30,
  onSeek,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cacheRef = useRef<{
    base: HTMLCanvasElement;
    hover: HTMLCanvasElement;
    played: HTMLCanvasElement;
    isLight: boolean;
    dpr: number;
  } | null>(null);

  const [width, setWidth] = useState(520);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [themeRevision, setThemeRevision] = useState(0);

  // Watch container width
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const next = Math.max(140, Math.floor(el.clientWidth));
      setWidth((prev) => (prev === next ? prev : next));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Re-cache bar buffers if Light/Dark mode or theme preset attribute changes
  useEffect(() => {
    if (accentColor || typeof MutationObserver === 'undefined') return;
    const mo = new MutationObserver(() => setThemeRevision((r) => r + 1));
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-nebula-theme', 'style'],
    });
    return () => mo.disconnect();
  }, [accentColor]);

  const rawSource = useMemo(() => {
    if (peaks && peaks.length > 8) return peaks;
    return buildFallbackEnvelope(seedKey, 220);
  }, [peaks, seedKey]);

  const barCount = useMemo(() => Math.max(60, Math.floor(width / 3.0)), [width]);
  const bars = useMemo(() => resamplePeaks(rawSource, barCount), [rawSource, barCount]);

  // Pre-render the 3 static bar layers once per song/resize/theme change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || bars.length === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const resolvedAccent =
      accentColor ||
      getComputedStyle(canvas).getPropertyValue('--hf-accent').trim() ||
      '#ffffff';
    const isLight =
      !accentColor && !document.documentElement.classList.contains('dark');

    const base = cacheRef.current?.base ?? document.createElement('canvas');
    const hover = cacheRef.current?.hover ?? document.createElement('canvas');
    const played = cacheRef.current?.played ?? document.createElement('canvas');

    renderBarLayer(
      base,
      bars,
      width,
      height,
      dpr,
      isLight ? 'rgba(20, 24, 40, 0.22)' : 'rgba(255, 255, 255, 0.22)',
      isLight ? 'rgba(20, 24, 40, 0.08)' : 'rgba(255, 255, 255, 0.085)'
    );
    renderBarLayer(
      hover,
      bars,
      width,
      height,
      dpr,
      isLight ? 'rgba(20, 24, 40, 0.42)' : 'rgba(255, 255, 255, 0.44)',
      isLight ? 'rgba(20, 24, 40, 0.16)' : 'rgba(255, 255, 255, 0.16)'
    );
    renderBarLayer(
      played,
      bars,
      width,
      height,
      dpr,
      resolvedAccent,
      isLight ? 'rgba(20, 24, 40, 0.22)' : 'rgba(255, 255, 255, 0.28)'
    );

    cacheRef.current = { base, hover, played, isLight, dpr };
  }, [bars, width, height, accentColor, themeRevision]);

  // Ultra-fast blit pass on progress/hover updates (just drawImage clips — zero geometry rebuilds)
  useEffect(() => {
    const canvas = canvasRef.current;
    const cache = cacheRef.current;
    if (!canvas || !cache) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { base, hover, played, isLight, dpr } = cache;
    const safeProgress = Math.max(0, Math.min(1, progress));
    const playX = safeProgress * width;
    const hoverX = hoverRatio !== null ? hoverRatio * width : null;
    const splitY = Math.round(height * 0.68);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 1) Base unplayed waveform
    ctx.drawImage(base, 0, 0, width, height);

    // 2) Hover preview ghost region
    if (hoverX !== null) {
      const startX = Math.min(playX, hoverX);
      const spanW = Math.abs(hoverX - playX);
      if (spanW > 0.5) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(startX, 0, spanW, height);
        ctx.clip();
        ctx.drawImage(hover, 0, 0, width, height);
        ctx.restore();
      }
    }

    // 3) Played waveform (sub-pixel accurate clip)
    if (playX > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, playX, height);
      ctx.clip();
      ctx.drawImage(played, 0, 0, width, height);
      ctx.restore();
    }

    // 4) Whisper-thin horizon seam
    ctx.fillStyle = isLight ? 'rgba(20, 24, 40, 0.1)' : 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(0, splitY, width, 0.75);

    // 5) Playhead hairline needle
    if (playX > 1 && playX < width - 1) {
      ctx.fillStyle = isLight ? '#171923' : '#ffffff';
      ctx.globalAlpha = 0.92;
      ctx.fillRect(playX - 0.75, 1, 1.5, height - 2);
      ctx.globalAlpha = 1;
    }
  }, [bars, width, height, progress, hoverRatio, accentColor, themeRevision]);

  const ratioFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    const r = ratioFromClientX(e.clientX);
    setHoverRatio(r);
    if (duration > 0) onSeek(r * duration);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = ratioFromClientX(e.clientX);
    setHoverRatio(r);
    if (isDragging && duration > 0) {
      onSeek(r * duration);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      setIsDragging(false);
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label="Audio waveform scrubber"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(progress * duration)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        if (!isDragging) setHoverRatio(null);
      }}
      onKeyDown={(e) => {
        if (!duration) return;
        const cur = progress * duration;
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onSeek(Math.min(duration, cur + 5));
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onSeek(Math.max(0, cur - 5));
        }
      }}
      className={`relative min-w-0 flex-1 cursor-pointer select-none touch-none ${className}`}
      style={{ height }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{ width: '100%', height }}
      />

      {hoverRatio !== null && duration > 0 && (
        <div
          className={`hifi-font-mono pointer-events-none absolute -top-6 -translate-x-1/2 rounded-md px-1.5 py-0.5 text-[10px] shadow-lg ${
            accentColor
              ? 'border border-white/15 bg-[#121218]/95 text-white'
              : 'hifi-popover'
          }`}
          style={{
            left: `${Math.max(5, Math.min(95, hoverRatio * 100))}%`,
          }}
        >
          {formatDurationClock(hoverRatio * duration)}
        </div>
      )}
    </div>
  );
});

HiFiWaveform.displayName = 'HiFiWaveform';
