import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  motion,
  AnimatePresence,
  animate,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion';
import {
  AudioLines,
  ChevronDown,
  Copy,
  Disc3,
  Layers,
  ListMusic,
  Maximize2,
  Minimize2,
  Minus,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Quote,
  Repeat,
  Repeat1,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Star,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import { usePlatform } from '@/platform/PlatformContext';
import { useAudioProgress } from '@/hooks/useAudioProgress';
import { useTrackWaveform } from '@/hooks/useTrackWaveform';
import { useAdaptiveColors } from '@/hooks/useAdaptiveColors';
import { ArtworkImage } from '@/components/ArtworkImage';
import { Slider } from '@/components/shadcn/slider';
import { Switch } from '@/components/shadcn/switch';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import { EQ_PRESETS } from '@/constants/eqPresets';
import { HiFiWaveform } from './HiFiWaveform';
import { HiFiCoverFlow, type CoverFlowItem } from './HiFiCoverFlow';
import { HiFiVisualizer } from './HiFiVisualizer';
import { useSyncedLyrics } from './useSyncedLyrics';
import { deriveHiFiPalette, formatDurationClock } from './colorUtils';

const QUICK_EQ_PRESETS = ['flat', 'electronic', 'bass-boost', 'vocal', 'jazz'] as const;

export type ExpandedMode = 'player' | 'lyrics' | 'queue' | 'coverflow';

interface HiFiNowPlayingViewProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: ExpandedMode;
}

export const HiFiNowPlayingView: React.FC<HiFiNowPlayingViewProps> = ({
  isOpen,
  onClose,
  initialMode = 'player',
}) => {
  const {
    queue,
    currentSongIndex,
    isPlaying,
    togglePlay,
    nextSong,
    prevSong,
    playQueueIndex,
    repeatMode,
    toggleRepeat,
    toggleLike,
    volume,
    setVolume,
    audioRef,
    service,
    openPlaylistModal,
    setView,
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

  const [mode, setMode] = useState<ExpandedMode>(initialMode);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const activeLineRef = useRef<HTMLButtonElement>(null);

  // Interactive click-and-hold drag-down-to-dismiss state for top grab pill
  const dragY = useMotionValue(0);
  const sheetScale = useTransform(dragY, [0, 320], [1, 0.94]);
  const sheetRadius = useTransform(dragY, [0, 120], [0, 22]);
  const dragGestureRef = useRef({
    active: false,
    pointerId: -1,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocity: 0,
    moved: false,
  });

  const currentSong = queue[currentSongIndex];
  const isWindows = platform?.info.os === 'win32';

  const closeNowPlaying = useCallback(() => {
    dragGestureRef.current.active = false;
    setIsDraggingSheet(false);
    dragY.set(0);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined);
    }
    onClose();
  }, [dragY, onClose]);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setControlsOpen(false);
      setIsDraggingSheet(false);
      dragY.set(0);
    }
  }, [isOpen, initialMode, dragY]);

  useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const resetDrag = () => {
      if (dragGestureRef.current.active) {
        dragGestureRef.current.active = false;
        setIsDraggingSheet(false);
        dragY.set(0);
      }
    };
    document.addEventListener('fullscreenchange', syncFs);
    window.addEventListener('blur', resetDrag);
    document.addEventListener('visibilitychange', resetDrag);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      window.removeEventListener('blur', resetDrag);
      document.removeEventListener('visibilitychange', resetDrag);
    };
  }, [dragY]);

  const handleGrabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragGestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocity: 0,
      moved: false,
    };
    setIsDraggingSheet(true);
  };

  const handleGrabPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = dragGestureRef.current;
    if (!g.active) return;
    const dy = Math.max(0, e.clientY - g.startY);
    if (dy > 5) g.moved = true;
    const now = performance.now();
    const dt = Math.max(1, now - g.lastTime);
    g.velocity = (e.clientY - g.lastY) / dt;
    g.lastY = e.clientY;
    g.lastTime = now;
    dragY.set(dy);
  };

  const handleGrabPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = dragGestureRef.current;
    if (!g.active) return;
    g.active = false;
    setIsDraggingSheet(false);
    if (e.currentTarget.hasPointerCapture(g.pointerId)) {
      e.currentTarget.releasePointerCapture(g.pointerId);
    }

    const currentPull = dragY.get();
    if (!g.moved) {
      // Quick click on the bar collapses cleanly
      closeNowPlaying();
      return;
    }

    if (currentPull > 110 || g.velocity > 0.55) {
      void animate(dragY, window.innerHeight * 0.45, {
        duration: 0.18,
        ease: [0.32, 0.72, 0, 1],
        onComplete: () => {
          closeNowPlaying();
        },
      });
    } else {
      void animate(dragY, 0, {
        type: 'spring',
        stiffness: 460,
        damping: 36,
      });
    }
  };

  useEffect(() => {
    if (!isWindows || !platform) return;
    void platform.window.isMaximized().then(setIsMaximized);
    return platform.window.onMaximizeChanged(setIsMaximized);
  }, [platform, isWindows]);

  const { currentTime, duration, setCurrentTime } = useAudioProgress(audioRef, {
    enabled: isOpen && Boolean(currentSong),
    fallbackDuration: currentSong?.duration || 0,
    resetKey: currentSong?.id,
  });

  const streamUrl = currentSong ? service.getStreamUrl(currentSong.id, currentSong.suffix) : null;
  const waveform = useTrackWaveform(isOpen ? currentSong?.id : undefined, isOpen ? streamUrl : null);

  const coverUrlForColors = currentSong
    ? service.getCoverArtUrl(currentSong.coverArt || currentSong.id, 300)
    : undefined;
  const { colors: adaptive } = useAdaptiveColors(isOpen ? coverUrlForColors : undefined);
  const palette = useMemo(
    () => deriveHiFiPalette(adaptive.primary, adaptive.secondary),
    [adaptive.primary, adaptive.secondary]
  );

  const {
    syncedLines: syncedLyrics,
    plainLyrics,
    loading: loadingLyrics,
    activeIndex: activeLineIndex,
    activeLineProgress: activeLineWordRatio,
    userScrolled,
    markManualScroll,
    resyncScroll,
  } = useSyncedLyrics({ enabled: isOpen && mode === 'lyrics', trackWordProgress: true });

  useEffect(() => {
    if (mode !== 'lyrics' || activeLineIndex < 0 || userScrolled) return;
    activeLineRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  }, [activeLineIndex, mode, userScrolled, reducedMotion]);

  const coverFlowItems: CoverFlowItem[] = useMemo(
    () =>
      queue.map((song) => ({
        id: song.id,
        title: song.title,
        subtitle: song.artist,
        artworkUrl: service.getCoverArtUrl(song.coverArt || song.id, 600),
        song,
      })),
    [queue, service]
  );

  const toggleBrowserFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
      setIsFullscreen(false);
    }
  };

  const resolvedDuration = duration || currentSong?.duration || 0;

  const seekTo = useCallback(
    (sec: number) => {
      const audio = audioRef.current;
      if (!audio || !resolvedDuration) return;
      const clamped = Math.max(0, Math.min(resolvedDuration, sec));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [audioRef, resolvedDuration, setCurrentTime]
  );

  if (!currentSong) return null;

  const coverUrl = service.getCoverArtUrl(currentSong.coverArt || currentSong.id, 900);
  const bgBlurCoverUrl = service.getCoverArtUrl(currentSong.coverArt || currentSong.id, 120);
  const remaining = Math.max(0, resolvedDuration - currentTime);
  const progress = resolvedDuration > 0 ? Math.min(1, currentTime / resolvedDuration) : 0;
  const hasActiveAudioTweaks =
    playbackRate !== 1 || pitch !== 0 || settings.eq.enabled;

  const clampStep = (v: number, delta: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round((v + delta) * 100) / 100));

  const applyQuickEq = (preset: (typeof QUICK_EQ_PRESETS)[number]) => {
    updateSettings({
      eq: {
        ...settings.eq,
        enabled: true,
        preset,
        autoEq: null,
        bands: { ...settings.eq.bands, ...EQ_PRESETS[preset] },
      },
    });
  };

  const toggleMode = (target: 'lyrics' | 'queue' | 'coverflow') => {
    setMode((prev) => (prev === target ? 'player' : target));
  };

  const formatLabel = currentSong.suffix
    ? `${currentSong.suffix.toUpperCase()}${currentSong.bitRate ? ` · ${currentSong.bitRate} kbps` : ''}`
    : 'Lossless';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="hifi-now-playing"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 28 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          style={
            reducedMotion
              ? undefined
              : {
                  y: dragY,
                  scale: sheetScale,
                  borderRadius: sheetRadius,
                }
          }
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0a0c12] text-white select-none shadow-[0_-12px_48px_rgba(0,0,0,0.5)]"
          role="dialog"
          aria-modal="true"
          aria-label="Now Playing"
        >
          {/* FULL-BLEED LIVING ATMOSPHERIC BACKGROUND + AMBIENT AUDIO VISUALIZER */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {/* Soft deeply blurred low-res artwork base spanning 100% (50x lighter GPU blur) */}
            <img
              src={bgBlurCoverUrl}
              alt=""
              className="absolute inset-0 h-full w-full scale-125 object-cover blur-[56px] saturate-[1.45] brightness-[0.62] will-change-transform transition-all duration-700"
            />

            {/* Seamless Left-Bleed Hero Artwork in Default Player Mode (Apple Music reference!) */}
            <AnimatePresence>
              {mode === 'player' && (
                <motion.div
                  key="fullbleed-art"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4 }}
                  className="absolute inset-y-0 left-0 w-[62%] overflow-hidden"
                  style={{
                    maskImage:
                      'linear-gradient(to right, #000000 0%, #000000 54%, rgba(0,0,0,0.45) 78%, transparent 100%)',
                    WebkitMaskImage:
                      'linear-gradient(to right, #000000 0%, #000000 54%, rgba(0,0,0,0.45) 78%, transparent 100%)',
                  }}
                >
                  <motion.img
                    src={coverUrl}
                    alt=""
                    animate={{ scale: isPlaying ? 1.03 : 1 }}
                    transition={{ duration: 1.2, ease: 'easeOut' }}
                    className="h-full w-full object-cover object-center"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Natural Full-Bleed Soft Mesh Light reacting organically to audio energy */}
            <div className="absolute inset-0 opacity-85 mix-blend-screen">
              <HiFiVisualizer
                style="mesh"
                accentColor={palette.accent}
                secondaryColor={adaptive.secondary}
                isPlaying={isPlaying}
              />
            </div>

            {/* Gentle readability vignette on the right controls half */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  mode === 'player'
                    ? 'linear-gradient(90deg, rgba(0,0,0,0.06) 0%, rgba(12,16,22,0.28) 48%, rgba(12,16,22,0.48) 100%)'
                    : 'radial-gradient(ellipse 80% 80% at 50% 45%, rgba(8,10,16,0.22) 0%, rgba(6,8,14,0.58) 100%)',
              }}
            />
          </div>

          {/* Minimal Frameless Top Bar + Apple Music Pill Handle */}
          <header className="hifi-drag relative z-20 flex h-12 shrink-0 items-center justify-between px-5">
            <div className="hifi-no-drag flex items-center gap-2">
              <button
                type="button"
                onClick={closeNowPlaying}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                aria-label="Collapse Now Playing"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={toggleBrowserFullscreen}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/15 hover:text-white"
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Interactive Center Grab Pill — Click or Hold & Drag Down to Dismiss */}
            <button
              type="button"
              onPointerDown={handleGrabPointerDown}
              onPointerMove={handleGrabPointerMove}
              onPointerUp={handleGrabPointerUp}
              onPointerCancel={handleGrabPointerUp}
              className={`hifi-no-drag group flex touch-none items-center justify-center px-8 py-3 ${
                isDraggingSheet ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              aria-label="Drag down or click to dismiss Now Playing"
              title="Drag down to close"
            >
              <span
                className={`block h-1.5 rounded-full transition-all duration-150 ${
                  isDraggingSheet
                    ? 'w-20 bg-white/90'
                    : 'w-14 bg-white/45 group-hover:w-16 group-hover:bg-white/75'
                }`}
              />
            </button>

            <div className="hifi-no-drag flex items-center gap-1 text-white/80">
              {isWindows && platform && (
                <>
                  <button
                    type="button"
                    onClick={() => void platform.window.minimize()}
                    className="flex h-8 w-9 items-center justify-center rounded-md hover:bg-white/15 hover:text-white"
                    aria-label="Minimize"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void platform.window.toggleMaximize()}
                    className="flex h-8 w-9 items-center justify-center rounded-md hover:bg-white/15 hover:text-white"
                    aria-label={isMaximized ? 'Restore' : 'Maximize'}
                  >
                    {isMaximized ? (
                      <Copy className="h-3.5 w-3.5" />
                    ) : (
                      <Square className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void platform.window.close()}
                    className="flex h-8 w-9 items-center justify-center rounded-md hover:bg-red-500/85 hover:text-white"
                    aria-label="Close"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </header>

          {/* Main Stage Body */}
          <div className="relative z-10 flex min-h-0 flex-1 flex-col">
            <AnimatePresence mode="wait" initial={false}>
              {mode === 'player' ? (
                /* DEFAULT APPLE MUSIC FULL-BLEED SPLIT STAGE (Reference Image Match) */
                <motion.div
                  key="player-stage"
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.24 }}
                  className="grid min-h-0 flex-1 grid-cols-1 items-center px-8 pb-10 lg:grid-cols-2 lg:px-14"
                >
                  {/* Left half lets the seamless full-bleed artwork & living aurora breathe */}
                  <div className="hidden lg:block" />

                  {/* Right half: Clean Apple Music Controls (widened for longer waveform) */}
                  <div className="mx-auto flex w-full max-w-[540px] flex-col">
                    {/* Title + Artist + Star & Menu */}
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <h1 className="truncate text-[26px] font-bold leading-tight tracking-[-0.025em] text-white drop-shadow-sm">
                          {currentSong.title}
                        </h1>
                        <button
                          type="button"
                          onClick={() => {
                            if (currentSong.artistId) {
                              onClose();
                              setView('ARTIST_DETAIL', currentSong.artistId);
                            }
                          }}
                          disabled={!currentSong.artistId}
                          className="mt-0.5 block max-w-full truncate text-[20px] font-medium leading-snug text-white/80 transition-colors hover:text-white hover:underline disabled:no-underline"
                        >
                          {currentSong.artist}
                        </button>
                        {currentSong.album && (
                          <button
                            type="button"
                            onClick={() => {
                              if (currentSong.albumId) {
                                onClose();
                                setView('ALBUM_DETAIL', currentSong.albumId);
                              }
                            }}
                            disabled={!currentSong.albumId}
                            className="mt-0.5 block max-w-full truncate text-[14px] font-medium leading-snug text-white/55 transition-colors hover:text-white hover:underline disabled:no-underline"
                          >
                            {currentSong.album}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1 pt-1">
                        <motion.button
                          type="button"
                          whileTap={reducedMotion ? undefined : { scale: 0.84 }}
                          onClick={() => toggleLike(currentSong)}
                          className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/12"
                          aria-label={currentSong.starred ? 'Remove favorite' : 'Favorite song'}
                        >
                          <Star
                            className="h-5 w-5"
                            style={
                              currentSong.starred
                                ? { fill: '#ffffff', color: '#ffffff' }
                                : undefined
                            }
                          />
                        </motion.button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/12"
                              aria-label="More options"
                            >
                              <MoreHorizontal className="h-5 w-5" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-48 border-white/15 bg-[#12141f]/95 text-white backdrop-blur-xl"
                          >
                            <DropdownMenuItem
                              className="focus:bg-white/10 focus:text-white"
                              onClick={() => openPlaylistModal(currentSong)}
                            >
                              Add to Playlist
                            </DropdownMenuItem>
                            {currentSong.albumId && (
                              <DropdownMenuItem
                                className="focus:bg-white/10 focus:text-white"
                                onClick={() => {
                                  onClose();
                                  setView('ALBUM_DETAIL', currentSong.albumId);
                                }}
                              >
                                Go to Album
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Longer Progress Waveform / Bar + Elapsed / Format / Remaining */}
                    <div className="mt-7">
                      {settings.progressVisualization === 'waveform' ? (
                        <HiFiWaveform
                          peaks={waveform}
                          seedKey={currentSong.id}
                          progress={progress}
                          duration={resolvedDuration}
                          accentColor="#ffffff"
                          height={38}
                          onSeek={seekTo}
                        />
                      ) : (
                        <div className="hifi-np-slider py-1.5">
                          <Slider
                            value={[Math.min(resolvedDuration, currentTime)]}
                            max={Math.max(1, resolvedDuration)}
                            step={0.5}
                            onValueChange={(vals) => seekTo(vals[0] ?? 0)}
                            aria-label="Playback position"
                          />
                        </div>
                      )}

                      <div className="mt-2 flex items-center justify-between text-[12px] font-medium text-white/65">
                        <span className="hifi-tabular">{formatDurationClock(currentTime)}</span>
                        <span className="text-[11.5px] font-semibold tracking-wide text-white/75">
                          {formatLabel}
                        </span>
                        <span className="hifi-tabular">-{formatDurationClock(remaining)}</span>
                      </div>
                    </div>

                    {/* Large Apple Music Transport Controls */}
                    <div className="mt-8 flex items-center justify-center gap-12">
                      <motion.button
                        type="button"
                        whileTap={reducedMotion ? undefined : { scale: 0.86 }}
                        onClick={prevSong}
                        className="flex h-12 w-12 items-center justify-center rounded-full text-white/95 transition-colors hover:bg-white/12"
                        aria-label="Previous"
                      >
                        <SkipBack className="h-8 w-8 fill-current" />
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={reducedMotion ? undefined : { scale: 0.88 }}
                        onClick={togglePlay}
                        className="flex h-16 w-16 items-center justify-center rounded-full text-white transition-transform hover:scale-105"
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                      >
                        {isPlaying ? (
                          <Pause className="h-11 w-11 fill-current" />
                        ) : (
                          <Play className="ml-1 h-11 w-11 fill-current" />
                        )}
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={reducedMotion ? undefined : { scale: 0.86 }}
                        onClick={nextSong}
                        className="flex h-12 w-12 items-center justify-center rounded-full text-white/95 transition-colors hover:bg-white/12"
                        aria-label="Next"
                      >
                        <SkipForward className="h-8 w-8 fill-current" />
                      </motion.button>
                    </div>

                    {/* Clean Full-Width Volume Row */}
                    <div className="mt-9 flex items-center gap-3.5">
                      <button
                        type="button"
                        onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
                        className="text-white/75 transition-colors hover:text-white"
                        aria-label="Mute"
                      >
                        {volume === 0 ? (
                          <VolumeX className="h-4 w-4" />
                        ) : (
                          <Volume1 className="h-4 w-4" />
                        )}
                      </button>
                      <div className="hifi-np-slider flex-1">
                        <Slider
                          value={[Math.round(volume * 100)]}
                          max={100}
                          step={1}
                          onValueChange={(vals) => setVolume((vals[0] ?? 75) / 100)}
                          aria-label="Volume"
                        />
                      </div>
                      <Volume2 className="h-4 w-4 text-white/75" />
                    </div>

                    {/* Bottom Minimal Mode Icons (Lyrics · Audio Controls · Cover Flow · Queue) */}
                    <div className="mt-9 flex items-center justify-between px-3">
                      <button
                        type="button"
                        onClick={() => toggleMode('lyrics')}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/12 hover:text-white"
                        aria-label="Synced Lyrics"
                        title="Lyrics"
                      >
                        <Quote className="h-5 w-5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setControlsOpen((o) => !o)}
                        className={`relative flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                          controlsOpen
                            ? 'bg-white/22 text-white'
                            : 'text-white/75 hover:bg-white/12 hover:text-white'
                        }`}
                        aria-label="Playback & Audio Settings"
                        title="Speed, Pitch & EQ"
                      >
                        <SlidersHorizontal className="h-5 w-5" />
                        {hasActiveAudioTweaks && (
                          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-white shadow" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleMode('coverflow')}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/12 hover:text-white"
                        aria-label="3D Cover Flow"
                        title="3D Cover Flow"
                      >
                        <Layers className="h-5 w-5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleMode('queue')}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/12 hover:text-white"
                        aria-label="Queue"
                        title="Playing Next"
                      >
                        <ListMusic className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              ) : mode === 'coverflow' ? (
                /* 3D COVER FLOW OVER THE LIVING AMBIENT VISUALIZER BACKGROUND */
                <motion.div
                  key="coverflow-stage"
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 pb-20"
                >
                  <div className="w-full max-w-5xl">
                    <HiFiCoverFlow
                      items={coverFlowItems}
                      activeIndex={currentSongIndex}
                      isPlaying={isPlaying}
                      onSelectIndex={(idx) => playQueueIndex(idx)}
                      onTogglePlay={togglePlay}
                      size="immersive"
                      onDarkBackdrop
                    />
                  </div>

                  <div className="mt-4 w-full max-w-4xl rounded-2xl border border-white/14 bg-black/35 px-5 py-3 backdrop-blur-2xl">
                    <div className="mb-2 flex items-center gap-2.5">
                      <span className="hifi-font-mono w-9 text-[11px] text-white/65">
                        {formatDurationClock(currentTime)}
                      </span>
                      <HiFiWaveform
                        peaks={waveform}
                        seedKey={currentSong.id}
                        progress={progress}
                        duration={resolvedDuration}
                        accentColor="#ffffff"
                        height={34}
                        onSeek={seekTo}
                      />
                      <span className="hifi-font-mono w-10 text-right text-[11px] text-white/65">
                        -{formatDurationClock(remaining)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={prevSong}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:bg-white/12"
                          aria-label="Previous"
                        >
                          <SkipBack className="h-4 w-4 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={togglePlay}
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black shadow-lg transition-transform hover:scale-105"
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                        >
                          {isPlaying ? (
                            <Pause className="h-4 w-4 fill-current" />
                          ) : (
                            <Play className="ml-0.5 h-4 w-4 fill-current" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={nextSong}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:bg-white/12"
                          aria-label="Next"
                        >
                          <SkipForward className="h-4 w-4 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={toggleRepeat}
                          className={`flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/12 ${
                            repeatMode !== 'OFF' ? 'text-white' : 'text-white/55'
                          }`}
                          aria-label="Repeat"
                        >
                          {repeatMode === 'ONE' ? (
                            <Repeat1 className="h-4 w-4" />
                          ) : (
                            <Repeat className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
                          className="text-white/75 hover:text-white"
                          aria-label="Mute"
                        >
                          {volume === 0 ? (
                            <VolumeX className="h-4 w-4" />
                          ) : (
                            <Volume2 className="h-4 w-4" />
                          )}
                        </button>
                        <div className="hifi-np-slider w-24">
                          <Slider
                            value={[Math.round(volume * 100)]}
                            max={100}
                            step={1}
                            onValueChange={(vals) => setVolume((vals[0] ?? 75) / 100)}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ) : (
                /* LYRICS / QUEUE SPLIT OVER THE LIVING AMBIENT VISUALIZER BACKGROUND */
                <motion.div
                  key="split-stage"
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="mx-auto grid min-h-0 w-full max-w-[1280px] flex-1 grid-cols-1 items-center gap-10 px-10 pb-14 lg:grid-cols-[minmax(310px,410px)_minmax(0,1fr)] lg:gap-16 lg:px-16"
                >
                  {/* Left Column: Crisp Artwork + Title + Waveform Transport */}
                  <div className="flex flex-col items-center lg:items-start">
                    <motion.div
                      animate={{ scale: isPlaying ? 1 : 0.94 }}
                      transition={
                        reducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 260, damping: 28 }
                      }
                      onClick={() => setMode('player')}
                      className="aspect-square w-full max-w-[400px] cursor-pointer overflow-hidden rounded-[16px] border border-white/15 bg-black/30 shadow-[0_32px_80px_rgba(0,0,0,0.52)]"
                      title="Return to full-bleed player"
                    >
                      <ArtworkImage
                        src={coverUrl}
                        alt={currentSong.title}
                        fallbackIcon="disc"
                        className="h-full w-full object-cover"
                      />
                    </motion.div>

                    <div className="mt-5 w-full max-w-[420px]">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h1 className="truncate text-[19px] font-bold tracking-[-0.02em] text-white">
                            {currentSong.title}
                          </h1>
                          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[14px] font-medium text-white/70">
                            <button
                              type="button"
                              onClick={() => {
                                if (currentSong.albumId) {
                                  onClose();
                                  setView('ALBUM_DETAIL', currentSong.albumId);
                                }
                              }}
                              disabled={!currentSong.albumId}
                              className="truncate transition-colors hover:text-white hover:underline disabled:no-underline"
                            >
                              {currentSong.album}
                            </button>
                            <span className="shrink-0 opacity-50">—</span>
                            <button
                              type="button"
                              onClick={() => {
                                if (currentSong.artistId) {
                                  onClose();
                                  setView('ARTIST_DETAIL', currentSong.artistId);
                                }
                              }}
                              disabled={!currentSong.artistId}
                              className="truncate transition-colors hover:text-white hover:underline disabled:no-underline"
                            >
                              {currentSong.artist}
                            </button>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleLike(currentSong)}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/12"
                          aria-label="Favorite song"
                        >
                          <Star
                            className="h-4 w-4"
                            style={
                              currentSong.starred
                                ? { fill: '#ffffff', color: '#ffffff' }
                                : undefined
                            }
                          />
                        </button>
                      </div>

                      <div className="mt-4">
                        <HiFiWaveform
                          peaks={waveform}
                          seedKey={currentSong.id}
                          progress={progress}
                          duration={resolvedDuration}
                          accentColor="#ffffff"
                          height={34}
                          onSeek={seekTo}
                        />
                        <div className="hifi-font-mono mt-1 flex justify-between text-[10.5px] text-white/60">
                          <span>{formatDurationClock(currentTime)}</span>
                          <span>-{formatDurationClock(remaining)}</span>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-center gap-6">
                        <button
                          type="button"
                          onClick={prevSong}
                          className="flex h-9 w-9 items-center justify-center rounded-full text-white/90 hover:bg-white/12"
                          aria-label="Previous"
                        >
                          <SkipBack className="h-5 w-5 fill-current" />
                        </button>
                        <motion.button
                          type="button"
                          whileTap={reducedMotion ? undefined : { scale: 0.9 }}
                          onClick={togglePlay}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-black shadow-lg transition-transform hover:scale-105"
                          aria-label={isPlaying ? 'Pause' : 'Play'}
                        >
                          {isPlaying ? (
                            <Pause className="h-5 w-5 fill-current" />
                          ) : (
                            <Play className="ml-0.5 h-5 w-5 fill-current" />
                          )}
                        </motion.button>
                        <button
                          type="button"
                          onClick={nextSong}
                          className="flex h-9 w-9 items-center justify-center rounded-full text-white/90 hover:bg-white/12"
                          aria-label="Next"
                        >
                          <SkipForward className="h-5 w-5 fill-current" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Hero Synced Lyrics or Translucent Up Next Queue */}
                  <div className="relative flex h-[68vh] max-h-[640px] min-h-0 flex-col justify-center overflow-hidden">
                    {mode === 'lyrics' ? (
                      <>
                        {userScrolled && syncedLyrics.length > 0 && (
                          <button
                            type="button"
                            onClick={resyncScroll}
                            className="absolute bottom-4 left-2 z-20 rounded-full border border-white/18 bg-black/45 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-lg backdrop-blur-xl transition-colors hover:bg-white/20"
                          >
                            Sync to current lyric
                          </button>
                        )}
                        <div
                          onWheel={markManualScroll}
                          onTouchStart={markManualScroll}
                          className="hifi-lyrics-mask h-full overflow-y-auto px-2 py-24 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                        >
                          {loadingLyrics ? (
                            <div className="space-y-6">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <div
                                  key={n}
                                  className="h-8 animate-pulse rounded-lg bg-white/12"
                                  style={{ width: `${45 + ((n * 17) % 45)}%` }}
                                />
                              ))}
                            </div>
                          ) : syncedLyrics.length > 0 ? (
                            <div className="space-y-5">
                              {syncedLyrics.map((line, idx) => {
                                const isActive = idx === activeLineIndex;
                                const isPast = activeLineIndex >= 0 && idx < activeLineIndex;
                                const distance = Math.abs(idx - activeLineIndex);
                                const words = line.text.split(' ');
                                const litWordCount = Math.max(
                                  1,
                                  Math.ceil(words.length * activeLineWordRatio)
                                );

                                return (
                                  <button
                                    key={`${line.time}-${idx}`}
                                    ref={isActive ? activeLineRef : undefined}
                                    type="button"
                                    onClick={() => {
                                      seekTo(line.time);
                                      resyncScroll();
                                    }}
                                    className="block w-full origin-left text-left transition-all duration-300 hover:opacity-95"
                                    style={{
                                      opacity: isActive
                                        ? 1
                                        : isPast
                                          ? Math.max(0.18, 0.34 - distance * 0.04)
                                          : Math.max(0.22, 0.44 - distance * 0.05),
                                      filter:
                                        !isActive && distance > 2 ? 'blur(0.6px)' : 'none',
                                      transform: isActive ? 'scale(1.02)' : 'scale(1)',
                                    }}
                                  >
                                    <span className="block text-[26px] font-bold leading-[1.24] tracking-[-0.025em] lg:text-[34px]">
                                      {isActive ? (
                                        <>
                                          <span className="text-white">
                                            {words.slice(0, litWordCount).join(' ')}
                                          </span>
                                          {litWordCount < words.length && (
                                            <span className="text-white/55">
                                              {' '}
                                              {words.slice(litWordCount).join(' ')}
                                            </span>
                                          )}
                                        </>
                                      ) : (
                                        <span className="text-white">{line.text}</span>
                                      )}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : plainLyrics ? (
                            <div className="space-y-4">
                              {plainLyrics.split(/\r?\n/).map((line, idx) =>
                                line.trim() ? (
                                  <p
                                    key={idx}
                                    className="text-[24px] font-bold leading-[1.35] tracking-[-0.02em] text-white/85 lg:text-[28px]"
                                  >
                                    {line}
                                  </p>
                                ) : (
                                  <div key={idx} className="h-4" />
                                )
                              )}
                            </div>
                          ) : (
                            <div className="flex h-full flex-col items-start justify-center">
                              <p className="text-[28px] font-bold tracking-[-0.025em] text-white/60">
                                No synced lyrics for this track
                              </p>
                              <p className="mt-2 text-[14px] text-white/45">
                                Click the cover art to return to full-bleed player mode.
                              </p>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="flex h-full flex-col overflow-hidden">
                        <div className="mb-4 flex items-baseline justify-between">
                          <h2 className="text-[20px] font-bold tracking-[-0.02em] text-white">
                            Playing Next
                          </h2>
                          <span className="hifi-font-mono text-[12px] text-white/60">
                            {currentSongIndex + 1} of {queue.length}
                          </span>
                        </div>
                        <div className="flex-1 space-y-1.5 overflow-y-auto pr-2 [scrollbar-width:thin]">
                          {queue.map((song, idx) => {
                            const isCur = idx === currentSongIndex;
                            return (
                              <button
                                key={`${song.id}-${idx}`}
                                type="button"
                                onClick={() => playQueueIndex(idx)}
                                className={`flex w-full items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors ${
                                  isCur
                                    ? 'bg-white/18 text-white'
                                    : 'text-white/78 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <ArtworkImage
                                  src={service.getCoverArtUrl(song.coverArt || song.id, 96)}
                                  alt={song.title}
                                  fallbackIcon="music"
                                  className="h-11 w-11 shrink-0 rounded-lg border border-white/12 object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[14px] font-semibold">
                                    {song.title}
                                  </div>
                                  <div className="truncate text-[12px] text-white/60">
                                    {song.artist} — {song.album}
                                  </div>
                                </div>
                                <span className="hifi-font-mono text-[11.5px] text-white/60">
                                  {formatDurationClock(song.duration)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Translucent Fullscreen Audio & Playback Settings Drawer */}
          <AnimatePresence>
            {controlsOpen && (
              <motion.aside
                key="hifi-np-audio-controls"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 20, scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                style={
                  {
                    '--hf-switch-off': 'rgba(255, 255, 255, 0.24)',
                    '--hf-border-strong': 'rgba(255, 255, 255, 0.28)',
                  } as React.CSSProperties
                }
                className="pointer-events-auto absolute bottom-20 right-6 z-40 w-[332px] max-w-[calc(100vw-3rem)] overflow-hidden rounded-2xl border border-white/16 bg-[#0f111a]/88 text-white shadow-[0_28px_70px_rgba(0,0,0,0.65)] backdrop-blur-2xl"
                aria-label="Fullscreen Audio and Playback Controls"
              >
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-white/80" />
                    <span className="text-[13px] font-semibold">Audio &amp; Playback</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={playbackRate === 1 && pitch === 0}
                      onClick={() => {
                        setPlaybackRate(1);
                        setPitch(0);
                      }}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
                      title="Reset speed and pitch"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setControlsOpen(false)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white"
                      aria-label="Close audio controls"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="max-h-[68vh] space-y-4 overflow-y-auto p-4 [scrollbar-width:thin]">
                  {/* Speed Control */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-white/75">Speed</span>
                      <span className="hifi-font-mono font-semibold text-white">
                        {playbackRate.toFixed(2)}×
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={playbackRate <= 0.5}
                        onClick={() => setPlaybackRate(clampStep(playbackRate, -0.05, 0.5, 2))}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/6 text-white/80 hover:bg-white/14 disabled:opacity-30"
                        aria-label="Decrease speed"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <div className="hifi-np-slider flex-1">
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
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/6 text-white/80 hover:bg-white/14 disabled:opacity-30"
                        aria-label="Increase speed"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {[0.75, 1, 1.25, 1.5].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setPlaybackRate(spd)}
                          className={`hifi-font-mono rounded-md border py-1 text-[10.5px] font-semibold transition-colors ${
                            Math.abs(playbackRate - spd) < 0.01
                              ? 'border-white/40 bg-white/20 text-white'
                              : 'border-white/10 bg-white/5 text-white/65 hover:bg-white/12 hover:text-white'
                          }`}
                        >
                          {spd}×
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Pitch Control */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[12px]">
                      <span className="font-medium text-white/75">Pitch</span>
                      <span className="hifi-font-mono font-semibold text-white">
                        {pitch > 0 ? '+' : ''}
                        {pitch.toFixed(1)} st
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={pitch <= -12}
                        onClick={() => setPitch(clampStep(pitch, -0.5, -12, 12))}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/6 text-white/80 hover:bg-white/14 disabled:opacity-30"
                        aria-label="Lower pitch"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <div className="hifi-np-slider flex-1">
                        <Slider
                          value={[Math.round(pitch * 10)]}
                          min={-120}
                          max={120}
                          step={5}
                          onValueChange={(vals) => setPitch((vals[0] ?? 0) / 10)}
                          aria-label="Playback pitch"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={pitch >= 12}
                        onClick={() => setPitch(clampStep(pitch, 0.5, -12, 12))}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/6 text-white/80 hover:bg-white/14 disabled:opacity-30"
                        aria-label="Raise pitch"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-1.5">
                      {[-2, 0, 2, 4].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setPitch(st)}
                          className={`hifi-font-mono rounded-md border py-1 text-[10.5px] font-semibold transition-colors ${
                            Math.abs(pitch - st) < 0.05
                              ? 'border-white/40 bg-white/20 text-white'
                              : 'border-white/10 bg-white/5 text-white/65 hover:bg-white/12 hover:text-white'
                          }`}
                        >
                          {st > 0 ? `+${st}` : st} st
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Independent Pitch Toggle */}
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                    <div>
                      <div className="text-[12px] font-semibold text-white">Independent Pitch</div>
                      <div className="text-[10.5px] text-white/60">
                        Keep pitch steady when changing speed
                      </div>
                    </div>
                    <Switch
                      checked={pitchCorrection}
                      onCheckedChange={setPitchCorrection}
                      aria-label="Independent pitch"
                    />
                  </div>

                  {/* Quick Equalizer */}
                  <div className="space-y-2.5 border-t border-white/10 pt-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[12px] font-semibold text-white">Equalizer</div>
                        <div className="text-[10.5px] capitalize text-white/60">
                          {settings.eq.autoEq?.name || settings.eq.preset.replace('-', ' ')}
                        </div>
                      </div>
                      <Switch
                        checked={settings.eq.enabled}
                        onCheckedChange={(enabled) =>
                          updateSettings({ eq: { ...settings.eq, enabled } })
                        }
                        aria-label="Toggle Equalizer"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_EQ_PRESETS.map((preset) => {
                        const active =
                          settings.eq.enabled &&
                          !settings.eq.autoEq &&
                          settings.eq.preset === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => applyQuickEq(preset)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                              active
                                ? 'border-white/40 bg-white/20 text-white'
                                : 'border-white/10 bg-white/5 text-white/65 hover:bg-white/12 hover:text-white'
                            }`}
                          >
                            {preset.replace('-', ' ')}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Playback Preferences */}
                  <div className="space-y-2.5 border-t border-white/10 pt-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-white/80">Repeat Mode</span>
                      <button
                        type="button"
                        onClick={toggleRepeat}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/16"
                      >
                        {repeatMode === 'ONE' ? (
                          <Repeat1 className="h-3.5 w-3.5" />
                        ) : (
                          <Repeat className="h-3.5 w-3.5" />
                        )}
                        <span>{repeatMode}</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-white/80">Scrubber</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            progressVisualization:
                              settings.progressVisualization === 'waveform' ? 'bar' : 'waveform',
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/16"
                      >
                        <AudioLines className="h-3.5 w-3.5" />
                        <span>
                          {settings.progressVisualization === 'waveform' ? 'Waveform' : 'Linear'}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-white/80">Magic Crossfade</span>
                      <Switch
                        checked={settings.magicCrossfade}
                        onCheckedChange={(magicCrossfade) => updateSettings({ magicCrossfade })}
                        aria-label="Magic Crossfade"
                      />
                    </div>
                  </div>
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Bottom-Right Mode Pill (shown in Lyrics / Queue / Cover Flow; includes direct return to Player) */}
          {mode !== 'player' && (
            <div className="pointer-events-auto absolute bottom-6 right-8 z-30 flex items-center gap-1 rounded-xl border border-white/14 bg-black/35 p-1 backdrop-blur-xl">
              <button
                type="button"
                onClick={() => setMode('player')}
                className="flex h-8 w-10 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/14 hover:text-white"
                aria-label="Back to Now Playing"
                title="Now Playing"
              >
                <Disc3 className="h-4 w-4" />
              </button>
              <span className="mx-0.5 h-4 w-px bg-white/14" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setControlsOpen((o) => !o)}
                className={`relative flex h-8 w-10 items-center justify-center rounded-lg transition-colors ${
                  controlsOpen
                    ? 'bg-white/22 text-white'
                    : 'text-white/65 hover:bg-white/10 hover:text-white'
                }`}
                aria-label="Playback & Audio Settings"
                title="Speed, Pitch & EQ"
              >
                <SlidersHorizontal className="h-4 w-4" />
                {hasActiveAudioTweaks && (
                  <span className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-white" />
                )}
              </button>
              <button
                type="button"
                onClick={() => toggleMode('queue')}
                className={`flex h-8 w-10 items-center justify-center rounded-lg transition-colors ${
                  mode === 'queue'
                    ? 'bg-white/22 text-white'
                    : 'text-white/65 hover:bg-white/10 hover:text-white'
                }`}
                aria-label="Queue"
                title="Queue"
              >
                <ListMusic className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => toggleMode('lyrics')}
                className={`flex h-8 w-10 items-center justify-center rounded-lg transition-colors ${
                  mode === 'lyrics'
                    ? 'bg-white/22 text-white'
                    : 'text-white/65 hover:bg-white/10 hover:text-white'
                }`}
                aria-label="Lyrics"
                title="Lyrics"
              >
                <Quote className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => toggleMode('coverflow')}
                className={`flex h-8 w-10 items-center justify-center rounded-lg transition-colors ${
                  mode === 'coverflow'
                    ? 'bg-white/22 text-white'
                    : 'text-white/65 hover:bg-white/10 hover:text-white'
                }`}
                aria-label="3D Cover Flow"
                title="3D Cover Flow"
              >
                <Layers className="h-4 w-4" />
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
