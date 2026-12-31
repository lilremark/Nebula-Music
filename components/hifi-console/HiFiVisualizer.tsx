import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useStore } from '@/context/Store';

export type CleanVisualizerStyle = 'mesh' | 'studio-meter';

interface HiFiVisualizerProps {
  style: CleanVisualizerStyle;
  accentColor: string;
  secondaryColor?: string;
  isPlaying: boolean;
  className?: string;
}

const hexToRgb = (hex: string): [number, number, number] => {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [140, 165, 220];
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
};

/**
 * Clean, Apple Music–inspired audio-reactive visuals driven by Nebula's Web Audio AnalyserNode:
 * - `mesh`: Soft diffused radial light fields breathing organically with bass/mid energy.
 *   Renders at 0.45x internal resolution and ~30fps (visually identical for soft gradients,
 *   ~10x lighter on GPU) and automatically pauses when hidden or settled while paused.
 * - `studio-meter`: High-precision 32-band logarithmic studio spectrum with smooth decay
 *   and delicate peak-hold caps; pauses its rAF loop automatically when idle or hidden.
 */
export const HiFiVisualizer: React.FC<HiFiVisualizerProps> = React.memo(({
  style,
  accentColor,
  secondaryColor = '#64748b',
  isPlaying,
  className = '',
}) => {
  const { analyser } = useStore();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const [ar, ag, ab] = hexToRgb(accentColor);
    const [sr, sg, sb] = hexToRgb(secondaryColor);

    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    let raf = 0;
    let phase = 0;
    let bassSmooth = 0.08;
    let midSmooth = 0.08;
    let lastDrawTime = 0;
    let settledFrames = 0;

    // Cache theme-derived values outside the hot render loop
    let cachedAccent = accentColor;
    let cachedIsLight = !document.documentElement.classList.contains('dark');
    const refreshThemeCache = () => {
      cachedAccent =
        getComputedStyle(canvas).getPropertyValue('--hf-accent').trim() || accentColor;
      cachedIsLight = !document.documentElement.classList.contains('dark');
    };
    refreshThemeCache();

    const mo =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            refreshThemeCache();
            settledFrames = 0;
            schedule();
          })
        : null;
    mo?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-nebula-theme', 'style'],
    });

    const barCount = 32;
    const levels = new Float32Array(barCount);
    const peaks = new Float32Array(barCount);

    // Soft radial mesh looks identical at low internal resolution — massive GPU fill-rate savings
    const renderScale = style === 'mesh' ? 0.45 : Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = Math.max(120, parent.clientWidth);
      const h = Math.max(40, parent.clientHeight);
      const targetW = Math.max(64, Math.round(w * renderScale));
      const targetH = Math.max(32, Math.round(h * renderScale));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        settledFrames = 0;
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const schedule = () => {
      if (!raf && !document.hidden) {
        raf = window.requestAnimationFrame(renderFrame);
      }
    };

    const renderFrame = (now: number) => {
      raf = 0;
      if (document.hidden) return;

      // Cap mesh to ~30fps for calm, liquid movement with half the CPU/GPU cost
      if (style === 'mesh' && now - lastDrawTime < 30) {
        schedule();
        return;
      }
      lastDrawTime = now;

      const w = canvas.width / renderScale;
      const h = canvas.height / renderScale;

      ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (style === 'mesh') {
        let bass = 0.06;
        let mid = 0.06;

        if (analyser && freqData && isPlaying) {
          analyser.getByteFrequencyData(freqData);
          const len = freqData.length;
          const bassEnd = Math.max(4, Math.floor(len * 0.07));
          const midEnd = Math.max(12, Math.floor(len * 0.3));

          let bSum = 0;
          for (let i = 0; i < bassEnd; i++) bSum += freqData[i];
          bass = bSum / (bassEnd * 255);

          let mSum = 0;
          for (let i = bassEnd; i < midEnd; i++) mSum += freqData[i];
          mid = mSum / (Math.max(1, midEnd - bassEnd) * 255);
        } else if (isPlaying) {
          bass = 0.14 + 0.06 * Math.sin(phase * 0.9);
          mid = 0.12 + 0.05 * Math.cos(phase * 1.1);
        }

        bassSmooth = bassSmooth * 0.9 + bass * 0.1;
        midSmooth = midSmooth * 0.9 + mid * 0.1;
        phase += reducedMotion ? 0.002 : isPlaying ? 0.012 + bassSmooth * 0.01 : 0.002;

        const clouds = [
          {
            x: w * (0.28 + Math.sin(phase * 0.52) * 0.14),
            y: h * (0.36 + Math.cos(phase * 0.41) * 0.12),
            r: Math.max(w, h) * (0.52 + bassSmooth * 0.16),
            rgba: [ar, ag, ab, 0.24 + bassSmooth * 0.2] as const,
          },
          {
            x: w * (0.74 + Math.cos(phase * 0.46) * 0.14),
            y: h * (0.58 + Math.sin(phase * 0.38) * 0.14),
            r: Math.max(w, h) * (0.56 + midSmooth * 0.16),
            rgba: [sr, sg, sb, 0.22 + midSmooth * 0.18] as const,
          },
          {
            x: w * (0.56 + Math.sin(phase * 0.33 + 1.8) * 0.18),
            y: h * (0.24 + Math.cos(phase * 0.49 + 0.6) * 0.1),
            r: Math.max(w, h) * (0.42 + (bassSmooth + midSmooth) * 0.08),
            rgba: [255, 255, 255, 0.07 + bassSmooth * 0.08] as const,
          },
        ];

        for (const c of clouds) {
          const [r, g, b, a] = c.rgba;
          const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
          grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${(a * 0.36).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }

        // Stop spinning rAF once playback is paused and energy has smoothly settled
        if (!isPlaying && bassSmooth < 0.075 && midSmooth < 0.075) {
          settledFrames++;
          if (settledFrames > 18) return;
        } else {
          settledFrames = 0;
        }
      } else {
        let maxLevel = 0;

        if (analyser && freqData && isPlaying) {
          analyser.getByteFrequencyData(freqData);
          const maxBin = Math.floor(freqData.length * 0.72);
          for (let i = 0; i < barCount; i++) {
            const lo = Math.floor(Math.pow(maxBin, i / barCount));
            const hi = Math.max(lo + 1, Math.floor(Math.pow(maxBin, (i + 1) / barCount)));
            let sum = 0;
            for (let b = lo; b < hi && b < freqData.length; b++) sum += freqData[b];
            const avg = sum / (Math.max(1, hi - lo) * 255);
            const target = Math.pow(avg, 0.85);
            levels[i] =
              target > levels[i]
                ? levels[i] * 0.45 + target * 0.55
                : levels[i] * 0.86 + target * 0.14;
            if (levels[i] >= peaks[i]) peaks[i] = levels[i];
            else peaks[i] = Math.max(levels[i], peaks[i] - 0.008);
            if (peaks[i] > maxLevel) maxLevel = peaks[i];
          }
          settledFrames = 0;
        } else {
          for (let i = 0; i < barCount; i++) {
            levels[i] = levels[i] * 0.82 + 0.04 * 0.18;
            peaks[i] = Math.max(levels[i], peaks[i] - 0.015);
            if (peaks[i] > maxLevel) maxLevel = peaks[i];
          }
        }

        const gap = 3;
        const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);
        const usableH = h - 6;

        // Draw rails in a single batched path
        ctx.fillStyle = cachedIsLight
          ? 'rgba(20, 24, 40, 0.06)'
          : 'rgba(255, 255, 255, 0.05)';
        ctx.beginPath();
        for (let i = 0; i < barCount; i++) {
          ctx.roundRect(i * (barW + gap), 3, barW, usableH, barW / 2);
        }
        ctx.fill();

        // Draw active bars & peak-hold caps
        for (let i = 0; i < barCount; i++) {
          const val = Math.max(0.05, Math.min(1, levels[i]));
          const pk = Math.max(val, Math.min(1, peaks[i]));
          const bh = Math.max(2.5, val * usableH);
          const x = i * (barW + gap);
          const y = h - bh;

          ctx.fillStyle = cachedAccent;
          ctx.globalAlpha = val > 0.12 ? 0.55 + val * 0.45 : 0.28;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, bh, barW / 2);
          ctx.fill();

          if (pk > 0.12) {
            const pkY = Math.max(2, h - pk * usableH - 2);
            ctx.fillStyle = cachedIsLight
              ? 'rgba(20, 24, 40, 0.55)'
              : 'rgba(255, 255, 255, 0.75)';
            ctx.globalAlpha = 0.7;
            ctx.beginPath();
            ctx.roundRect(x, pkY, barW, 1.5, 1);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;

        if (!isPlaying && maxLevel <= 0.06) {
          settledFrames++;
          if (settledFrames > 12) return;
        }
      }

      schedule();
    };

    const onVisibility = () => {
      if (!document.hidden) {
        settledFrames = 0;
        schedule();
      } else if (raf) {
        window.cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    schedule();

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [analyser, style, accentColor, secondaryColor, isPlaying, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className={`block h-full w-full ${className}`}
      aria-label="Audio visualization"
    />
  );
});

HiFiVisualizer.displayName = 'HiFiVisualizer';
