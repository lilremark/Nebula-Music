import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Clock3,
  Copy,
  Infinity as InfinityIcon,
  ListMusic,
  Minus,
  Plus,
  Quote,
  Repeat,
  Repeat1,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import { usePlatform } from '@/platform/PlatformContext';
import { ScrollArea } from '@/components/shadcn/scroll-area';
import { Switch } from '@/components/shadcn/switch';
import { Slider } from '@/components/shadcn/slider';
import { ArtworkImage } from '@/components/ArtworkImage';
import { HiFiVisualizer } from './HiFiVisualizer';
import { useSyncedLyrics } from './useSyncedLyrics';
import { formatDurationClock, formatQueueRemaining } from './colorUtils';

export type InspectorTab = 'queue' | 'lyrics' | 'console';

interface HiFiInspectorProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
}

const EQ_BAND_KEYS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'] as const;

const EQ_PRESETS: Record<
  'flat' | 'electronic' | 'bass-boost' | 'vocal' | 'jazz',
  Record<(typeof EQ_BAND_KEYS)[number], number>
> = {
  flat: { '32': 0, '64': 0, '125': 0, '250': 0, '500': 0, '1k': 0, '2k': 0, '4k': 0, '8k': 0, '16k': 0 },
  electronic: { '32': 4.5, '64': 3.5, '125': 1.5, '250': 0, '500': -1, '1k': 1, '2k': 2, '4k': 3.5, '8k': 4, '16k': 3 },
  'bass-boost': { '32': 6, '64': 5, '125': 3.5, '250': 1.5, '500': 0, '1k': 0, '2k': 0, '4k': 0.5, '8k': 1, '16k': 1 },
  vocal: { '32': -2, '64': -1.5, '125': 0, '250': 1.5, '500': 3, '1k': 4, '2k': 3.5, '4k': 2, '8k': 0.5, '16k': -1 },
  jazz: { '32': 2.5, '64': 2, '125': 1, '250': 1.5, '500': -1, '1k': -0.5, '2k': 1, '4k': 2.5, '8k': 3, '16k': 2 },
};

export const HiFiInspector: React.FC<HiFiInspectorProps> = React.memo(({
  activeTab,
  onTabChange,
}) => {
  const {
    queue,
    currentSongIndex,
    isPlaying,
    playQueueIndex,
    playInstantMix,
    repeatMode,
    toggleRepeat,
    service,
    audioRef,
    settings,
    updateSettings,
    playbackRate,
    setPlaybackRate,
    pitch,
    setPitch,
    pitchCorrection,
    setPitchCorrection,
  } = useStore();
  const platform = usePlatform();
  const reducedMotion = useReducedMotion();

  const [isMaximized, setIsMaximized] = useState(false);
  const activeLyricRef = useRef<HTMLButtonElement>(null);

  const isWindows = platform?.info.os === 'win32';
  const currentSong = queue[currentSongIndex];

  const {
    syncedLines: syncedLyrics,
    plainLyrics,
    loading: loadingLyrics,
    activeIndex: activeLyricIndex,
    userScrolled,
    markManualScroll,
    resyncScroll,
  } = useSyncedLyrics({ enabled: activeTab === 'lyrics' });

  useEffect(() => {
    if (!isWindows || !platform) return;
    void platform.window.isMaximized().then(setIsMaximized);
    return platform.window.onMaximizeChanged(setIsMaximized);
  }, [platform, isWindows]);

  // Smooth auto-scroll sidebar lyrics to active line
  useEffect(() => {
    if (activeTab !== 'lyrics' || activeLyricIndex < 0 || userScrolled) return;
    activeLyricRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [activeTab, activeLyricIndex, userScrolled, reducedMotion]);

  const clampStep = (v: number, delta: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round((v + delta) * 100) / 100));

  const upcomingSongs = useMemo(() => {
    if (currentSongIndex < 0) return queue;
    return queue.slice(currentSongIndex + 1);
  }, [queue, currentSongIndex]);

  const remainingTotalSeconds = useMemo(() => {
    return upcomingSongs.reduce((acc, s) => acc + (s.duration || 0), currentSong?.duration || 0);
  }, [upcomingSongs, currentSong]);

  // Compute smooth SVG path for 10-band EQ curve
  const eqPath = useMemo(() => {
    const w = 240;
    const h = 64;
    const mid = h / 2;
    const pts = EQ_BAND_KEYS.map((key, idx) => {
      const db = settings.eq.enabled ? settings.eq.bands[key] ?? 0 : 0;
      const x = (idx / (EQ_BAND_KEYS.length - 1)) * w;
      const y = mid - (Math.max(-12, Math.min(12, db)) / 12) * (mid - 7);
      return [x, y] as const;
    });

    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const cx = (x0 + x1) / 2;
      d += ` C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    const fill = `${d} L ${w} ${h} L 0 ${h} Z`;
    return { stroke: d, fill, pts };
  }, [settings.eq.bands, settings.eq.enabled]);

  const applyEqPreset = (preset: keyof typeof EQ_PRESETS) => {
    updateSettings({
      eq: {
        ...settings.eq,
        enabled: true,
        preset,
        autoEq: null,
        bands: { ...EQ_PRESETS[preset] },
      },
    });
  };

  return (
    <aside className="hifi-inspector" aria-label="Queue and Audio Console">
      {/* Native Frameless Desktop Titlebar Strip */}
      <div className="hifi-drag mb-2 flex h-7 items-center justify-end">
        {isWindows && platform && (
          <div className="hifi-no-drag flex items-center gap-0.5 text-[var(--hf-text-muted)]">
            <button
              type="button"
              onClick={() => void platform.window.minimize()}
              className="flex h-7 w-8 items-center justify-center rounded-md transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
              aria-label="Minimize window"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void platform.window.toggleMaximize()}
              className="flex h-7 w-8 items-center justify-center rounded-md transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
              aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
            >
              {isMaximized ? (
                <Copy className="h-3 w-3" />
              ) : (
                <Square className="h-3 w-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void platform.window.close()}
              className="flex h-7 w-8 items-center justify-center rounded-md transition-colors hover:bg-red-500/85 hover:text-white"
              aria-label="Close window"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Animated 3-Tab Segmented Switcher */}
      <div
        className="hifi-well hifi-no-drag mb-3 grid grid-cols-3 gap-1 p-1"
        role="tablist"
        aria-label="Inspector views"
      >
        {(
          [
            { id: 'queue', label: 'Queue', icon: ListMusic },
            { id: 'lyrics', label: 'Lyrics', icon: Quote },
            { id: 'console', label: 'Audio', icon: SlidersHorizontal },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={`relative flex h-7 items-center justify-center gap-1.5 rounded-md text-[11.5px] font-semibold transition-colors ${
                isActive ? 'text-[var(--hf-text)]' : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="hifi-inspector-tab"
                  className="absolute inset-0 rounded-md border border-[var(--hf-border)] bg-[var(--hf-stage)] shadow-xs"
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 500, damping: 36 }
                  }
                />
              )}
              <Icon className="relative z-10 h-3 w-3" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          {activeTab === 'queue' && (
            <motion.div
              key="queue"
              initial={reducedMotion ? false : { opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
              transition={{ duration: 0.16 }}
              className="flex min-h-0 flex-1 flex-col"
            >
              {/* Queue Action Strip */}
              <div className="mb-3 flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void playInstantMix()}
                    className="hifi-well flex h-7 items-center gap-1.5 px-2.5 text-[11px] font-semibold text-[var(--hf-text-muted)] transition-colors hover:border-[var(--hf-border-strong)] hover:text-[var(--hf-text)]"
                    title="Start Instant Mix"
                  >
                    <Sparkles className="h-3 w-3" style={{ color: 'var(--hf-accent)' }} />
                    <span>Mix</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleRepeat}
                    className="hifi-well flex h-7 w-7 items-center justify-center text-[var(--hf-text-muted)] transition-colors hover:border-[var(--hf-border-strong)] hover:text-[var(--hf-text)]"
                    style={repeatMode !== 'OFF' ? { color: 'var(--hf-accent)' } : undefined}
                    aria-label="Cycle repeat mode"
                  >
                    {repeatMode === 'ONE' ? (
                      <Repeat1 className="h-3.5 w-3.5" />
                    ) : (
                      <Repeat className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <span className="hifi-font-mono rounded-md border border-[var(--hf-border)] bg-[var(--hf-well)] px-2 py-0.5 text-[10.5px] text-[var(--hf-text-muted)]">
                  {queue.length} {queue.length === 1 ? 'track' : 'tracks'}
                </span>
              </div>

              {/* Now Playing */}
              {currentSong ? (
                <div className="mb-3">
                  <div className="mb-1.5 flex items-center justify-between px-1">
                    <span className="text-[11px] font-semibold text-[var(--hf-text-muted)]">
                      Now Playing
                    </span>
                    <span className="hifi-font-mono text-[10px] text-[var(--hf-text-faint)]">
                      #{currentSongIndex + 1}
                    </span>
                  </div>
                  <div className="hifi-well flex items-center gap-2.5 p-2">
                    <ArtworkImage
                      src={service.getCoverArtUrl(currentSong.coverArt || currentSong.id, 100)}
                      alt={currentSong.title}
                      fallbackIcon="disc"
                      className="h-10 w-10 shrink-0 rounded-md border border-[var(--hf-border)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-semibold text-[var(--hf-text)]">
                        {currentSong.title}
                      </div>
                      <div className="truncate text-[11px] text-[var(--hf-text-muted)]">
                        {currentSong.artist} — {currentSong.album}
                      </div>
                    </div>
                    <span className="hifi-vu mr-1" data-paused={!isPlaying}>
                      <i />
                      <i />
                      <i />
                    </span>
                  </div>
                </div>
              ) : (
                <div className="hifi-well mb-3 p-4 text-center">
                  <div className="text-[12px] font-semibold text-[var(--hf-text)]">
                    Nothing playing
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--hf-text-muted)]">
                    Select any album or track to start listening.
                  </p>
                </div>
              )}

              {/* Playing Next */}
              <div className="mb-1.5 flex items-center justify-between px-1">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[var(--hf-text-muted)]">
                    Playing Next
                  </div>
                  {currentSong?.album && (
                    <div className="truncate text-[11px] text-[var(--hf-text-faint)]">
                      From {currentSong.album}
                    </div>
                  )}
                </div>
                {queue.length > 0 && (
                  <span className="hifi-font-mono text-[10.5px] text-[var(--hf-text-faint)]">
                    {currentSongIndex + 1} / {queue.length}
                  </span>
                )}
              </div>

              <ScrollArea className="min-h-0 flex-1 -mx-1 px-1">
                <div className="space-y-0.5 pb-2">
                  {upcomingSongs.map((song, offset) => {
                    const queueIdx = currentSongIndex + 1 + offset;
                    return (
                      <div
                        key={`${song.id}-${queueIdx}`}
                        role="button"
                        tabIndex={0}
                        className="hifi-queue-row"
                        onClick={() => playQueueIndex(queueIdx)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            playQueueIndex(queueIdx);
                          }
                        }}
                      >
                        <span className="hifi-tabular text-center text-[10.5px] text-[var(--hf-text-faint)]">
                          {queueIdx + 1}
                        </span>
                        <ArtworkImage
                          src={service.getCoverArtUrl(song.coverArt || song.id, 80)}
                          alt={song.title}
                          fallbackIcon="music"
                          className="h-9 w-9 rounded-md border border-[var(--hf-border)] object-cover"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[12px] font-medium text-[var(--hf-text)]">
                            {song.title}
                          </div>
                          <div className="truncate text-[10.5px] text-[var(--hf-text-muted)]">
                            {song.artist}
                          </div>
                        </div>
                        <span className="hifi-tabular text-[10px] text-[var(--hf-text-faint)]">
                          {formatDurationClock(song.duration)}
                        </span>
                      </div>
                    );
                  })}
                  {upcomingSongs.length === 0 && currentSong && (
                    <div className="rounded-lg border border-[var(--hf-border)] bg-[var(--hf-well)] p-3 text-center text-[11px] text-[var(--hf-text-muted)]">
                      End of queue · Use Mix to keep listening.
                    </div>
                  )}
                </div>
              </ScrollArea>

              {/* Pinned Signal Path Card */}
              <button
                type="button"
                onClick={() => onTabChange('console')}
                className="hifi-well mt-2 w-full p-2.5 text-left transition-colors hover:border-[var(--hf-border-strong)]"
              >
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="flex items-center gap-1.5 font-medium text-[var(--hf-text-muted)]">
                    <Activity className="h-3 w-3" style={{ color: 'var(--hf-accent)' }} />
                    Audio Engine
                  </span>
                  <span
                    className="hifi-font-mono text-[10px] font-semibold"
                    style={{
                      color: settings.eq.enabled
                        ? 'var(--hf-accent)'
                        : 'var(--hf-text-faint)',
                    }}
                  >
                    {settings.eq.enabled ? 'EQ ON' : 'DIRECT'}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11.5px] font-medium text-[var(--hf-text)]">
                  <span className="truncate">
                    {settings.eq.autoEq?.name ||
                      (settings.eq.enabled
                        ? `Preset · ${settings.eq.preset}`
                        : 'Direct Lossless Output')}
                  </span>
                  <span className="hifi-font-mono ml-2 shrink-0 text-[10px] text-[var(--hf-text-muted)]">
                    {currentSong?.suffix?.toUpperCase() || 'PCM'}
                  </span>
                </div>
              </button>
            </motion.div>
          )}

          {activeTab === 'lyrics' && (
            <motion.div
              key="lyrics"
              initial={reducedMotion ? false : { opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
              transition={{ duration: 0.16 }}
              className="relative flex min-h-0 flex-1 flex-col"
            >
              {userScrolled && syncedLyrics.length > 0 && (
                <button
                  type="button"
                  onClick={resyncScroll}
                  className="hifi-popover absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full px-3 py-1 text-[11px] font-semibold shadow-lg backdrop-blur-md"
                >
                  Sync to current line
                </button>
              )}
              <div
                onWheel={markManualScroll}
                onTouchStart={markManualScroll}
                className="flex-1 overflow-y-auto pr-1 [scrollbar-width:thin]"
              >
                {!currentSong ? (
                  <div className="hifi-well p-4 text-center text-[12px] text-[var(--hf-text-muted)]">
                    Start playback to load synced lyrics.
                  </div>
                ) : loadingLyrics ? (
                  <div className="space-y-3 py-4">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className="h-4 animate-pulse rounded bg-[var(--hf-hover)]"
                        style={{ width: `${55 + ((i * 17) % 38)}%` }}
                      />
                    ))}
                  </div>
                ) : syncedLyrics.length > 0 ? (
                  <div className="space-y-2 py-8">
                    {syncedLyrics.map((line, idx) => {
                      const isActive = idx === activeLyricIndex;
                      const isPast = activeLyricIndex >= 0 && idx < activeLyricIndex;
                      return (
                        <button
                          key={`${line.time}-${idx}`}
                          ref={isActive ? activeLyricRef : undefined}
                          type="button"
                          onClick={() => {
                            if (audioRef.current) audioRef.current.currentTime = line.time;
                            resyncScroll();
                          }}
                          className={`block w-full rounded-lg px-2.5 py-2 text-left transition-all duration-200 ${
                            isActive
                              ? 'bg-[var(--hf-active)] text-[14.5px] font-semibold text-[var(--hf-text)]'
                              : isPast
                                ? 'text-[12.5px] text-[var(--hf-text-faint)] hover:text-[var(--hf-text)]'
                                : 'text-[12.5px] text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                          }`}
                        >
                          <div
                            className="hifi-font-mono mb-0.5 text-[9.5px]"
                            style={{ color: isActive ? 'var(--hf-accent)' : 'var(--hf-text-faint)' }}
                          >
                            {formatDurationClock(line.time)}
                          </div>
                          {line.text}
                        </button>
                      );
                    })}
                  </div>
                ) : plainLyrics ? (
                  <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-[var(--hf-text-muted)]">
                    {plainLyrics}
                  </pre>
                ) : (
                  <div className="hifi-well p-4 text-center">
                    <div className="text-[12px] font-semibold text-[var(--hf-text)]">
                      No lyrics available
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--hf-text-muted)]">
                      {currentSong.title} appears to be instrumental or unindexed on LRCLIB.
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'console' && (
            <motion.div
              key="console"
              initial={reducedMotion ? false : { opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
              transition={{ duration: 0.16 }}
              className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5"
            >
              {/* Live Real-Time Spectrum Analyzer */}
              <div className="hifi-well p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-[var(--hf-text)]">
                    Spectrum
                  </span>
                  <span
                    className="hifi-font-mono text-[10px] font-medium"
                    style={{ color: isPlaying ? 'var(--hf-accent)' : 'var(--hf-text-faint)' }}
                  >
                    {isPlaying ? 'Live' : 'Idle'}
                  </span>
                </div>
                <div className="h-12 w-full">
                  <HiFiVisualizer
                    style="studio-meter"
                    accentColor="var(--hf-accent)"
                    isPlaying={isPlaying}
                  />
                </div>
              </div>

              {/* Interactive Parametric / 10-Band EQ Curve */}
              <div className="hifi-well p-3">
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <div className="text-[12px] font-semibold text-[var(--hf-text)]">
                      Equalizer
                    </div>
                    <div className="text-[10.5px] capitalize text-[var(--hf-text-muted)]">
                      {settings.eq.autoEq?.name || settings.eq.preset.replace('-', ' ')}
                    </div>
                  </div>
                  <Switch
                    checked={settings.eq.enabled}
                    onCheckedChange={(checked) =>
                      updateSettings({ eq: { ...settings.eq, enabled: checked } })
                    }
                    aria-label="Toggle Equalizer"
                  />
                </div>

                {/* SVG Frequency Response Plot */}
                <div className="my-2 rounded-md border border-[var(--hf-border)] bg-[var(--hf-stage)] p-2">
                  <svg viewBox="0 0 240 64" className="h-16 w-full overflow-visible">
                    <line
                      x1="0"
                      y1="32"
                      x2="240"
                      y2="32"
                      stroke="var(--hf-border-strong)"
                      strokeDasharray="3 3"
                    />
                    <path
                      d={eqPath.fill}
                      fill="var(--hf-accent)"
                      fillOpacity={settings.eq.enabled ? 0.16 : 0.04}
                    />
                    <path
                      d={eqPath.stroke}
                      fill="none"
                      stroke={settings.eq.enabled ? 'var(--hf-accent)' : 'var(--hf-text-faint)'}
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    {eqPath.pts.map(([x, y], i) => (
                      <circle
                        key={i}
                        cx={x}
                        cy={y}
                        r="2.4"
                        fill={settings.eq.enabled ? 'var(--hf-accent)' : 'var(--hf-text-faint)'}
                      />
                    ))}
                  </svg>
                  <div className="hifi-font-mono mt-1 flex justify-between text-[8.5px] text-[var(--hf-text-faint)]">
                    <span>32Hz</span>
                    <span>250Hz</span>
                    <span>1kHz</span>
                    <span>4kHz</span>
                    <span>16kHz</span>
                  </div>
                </div>

                {/* Quick Hardware Presets */}
                <div className="mt-2 flex flex-wrap gap-1">
                  {(['flat', 'electronic', 'bass-boost', 'vocal', 'jazz'] as const).map(
                    (preset) => {
                      const active =
                        settings.eq.enabled &&
                        !settings.eq.autoEq &&
                        settings.eq.preset === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => applyEqPreset(preset)}
                          className={`rounded-md border px-2 py-1 text-[10.5px] font-medium capitalize transition-colors ${
                            active
                              ? 'border-[var(--hf-accent-border)] bg-[var(--hf-accent-soft)] text-[var(--hf-text)]'
                              : 'border-[var(--hf-border)] bg-[var(--hf-stage)] text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                          }`}
                        >
                          {preset.replace('-', ' ')}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Full Speed & Pitch Controls */}
              <div className="hifi-well space-y-3.5 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--hf-text)]">
                    Speed &amp; Pitch
                  </span>
                  <button
                    type="button"
                    disabled={playbackRate === 1 && pitch === 0}
                    onClick={() => {
                      setPlaybackRate(1);
                      setPitch(0);
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)] disabled:opacity-30"
                    title="Reset speed and pitch"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                </div>

                {/* Speed Control (0.50x – 2.00x) */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[var(--hf-text-muted)]">Speed</span>
                    <span
                      className="hifi-font-mono text-[11px] font-semibold"
                      style={{
                        color: playbackRate !== 1 ? 'var(--hf-accent)' : 'var(--hf-text)',
                      }}
                    >
                      {playbackRate.toFixed(2)}×
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={playbackRate <= 0.5}
                      onClick={() => setPlaybackRate(clampStep(playbackRate, -0.05, 0.5, 2))}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--hf-border)] bg-[var(--hf-stage)] text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)] disabled:opacity-30"
                      aria-label="Decrease speed"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <div className="hifi-slider flex-1">
                      <Slider
                        value={[Math.round(playbackRate * 100)]}
                        min={50}
                        max={200}
                        step={5}
                        onValueChange={(vals) => setPlaybackRate((vals[0] ?? 100) / 100)}
                        aria-label="Playback speed"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={playbackRate >= 2}
                      onClick={() => setPlaybackRate(clampStep(playbackRate, 0.05, 0.5, 2))}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--hf-border)] bg-[var(--hf-stage)] text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)] disabled:opacity-30"
                      aria-label="Increase speed"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-1">
                    {[0.75, 1, 1.25, 1.5].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setPlaybackRate(spd)}
                        className={`hifi-font-mono rounded border py-0.5 text-[10px] transition-colors ${
                          Math.abs(playbackRate - spd) < 0.01
                            ? 'border-[var(--hf-accent-border)] bg-[var(--hf-accent-soft)] text-[var(--hf-text)]'
                            : 'border-[var(--hf-border)] bg-[var(--hf-stage)] text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                        }`}
                      >
                        {spd}×
                      </button>
                    ))}
                  </div>
                </div>

                {/* Pitch Control (-12 to +12 semitones) */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[var(--hf-text-muted)]">Pitch</span>
                    <span
                      className="hifi-font-mono text-[11px] font-semibold"
                      style={{ color: pitch !== 0 ? 'var(--hf-accent)' : 'var(--hf-text)' }}
                    >
                      {pitch > 0 ? '+' : ''}
                      {pitch.toFixed(1)} st
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={pitch <= -12}
                      onClick={() => setPitch(clampStep(pitch, -0.5, -12, 12))}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--hf-border)] bg-[var(--hf-stage)] text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)] disabled:opacity-30"
                      aria-label="Lower pitch"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <div className="hifi-slider flex-1">
                      <Slider
                        value={[Math.round(pitch * 10)]}
                        min={-120}
                        max={120}
                        step={5}
                        onValueChange={(vals) => setPitch((vals[0] ?? 0) / 10)}
                        aria-label="Playback pitch in semitones"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={pitch >= 12}
                      onClick={() => setPitch(clampStep(pitch, 0.5, -12, 12))}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--hf-border)] bg-[var(--hf-stage)] text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)] disabled:opacity-30"
                      aria-label="Raise pitch"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-0.5">
                  <div>
                    <div className="text-[11.5px] font-medium text-[var(--hf-text)]">
                      Independent Pitch
                    </div>
                    <div className="text-[10px] text-[var(--hf-text-muted)]">
                      {pitchCorrection ? 'Preserve pitch on speed change' : 'Vinyl mode (linked pitch)'}
                    </div>
                  </div>
                  <Switch
                    checked={pitchCorrection}
                    onCheckedChange={setPitchCorrection}
                    aria-label="Independent pitch"
                  />
                </div>

                <div className="flex items-center justify-between border-t border-[var(--hf-border)] pt-2.5">
                  <div>
                    <div className="text-[11.5px] font-medium text-[var(--hf-text)]">
                      Waveform Scrubber
                    </div>
                    <div className="text-[10px] text-[var(--hf-text-muted)]">
                      Mirrored peaks inside dock
                    </div>
                  </div>
                  <Switch
                    checked={settings.progressVisualization === 'waveform'}
                    onCheckedChange={(checked) =>
                      updateSettings({
                        progressVisualization: checked ? 'waveform' : 'bar',
                      })
                    }
                    aria-label="Toggle waveform scrubber"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11.5px] font-medium text-[var(--hf-text)]">
                      ReplayGain Loudness
                    </div>
                    <div className="text-[10px] text-[var(--hf-text-muted)]">
                      Normalize gain ({settings.replayGain.mode})
                    </div>
                  </div>
                  <Switch
                    checked={settings.replayGain.mode !== 'off'}
                    onCheckedChange={(checked) =>
                      updateSettings({
                        replayGain: {
                          ...settings.replayGain,
                          mode: checked ? 'track' : 'off',
                        },
                      })
                    }
                    aria-label="Toggle ReplayGain"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom AutoPlay / Queue Remaining Footer */}
      <div className="mt-2 flex items-center justify-between border-t border-[var(--hf-border)] pt-2">
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--hf-text)]">
          <InfinityIcon className="h-3.5 w-3.5" style={{ color: 'var(--hf-accent)' }} />
          <span>Queue</span>
        </span>
        <span className="hifi-font-mono inline-flex items-center gap-1.5 rounded-md border border-[var(--hf-border)] bg-[var(--hf-well)] px-2 py-0.5 text-[10px] text-[var(--hf-text-muted)]">
          <Clock3 className="h-3 w-3 opacity-60" />
          <span>{formatQueueRemaining(remainingTotalSeconds)}</span>
        </span>
      </div>
    </aside>
  );
});

HiFiInspector.displayName = 'HiFiInspector';
