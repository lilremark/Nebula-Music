import React, { useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  AudioLines,
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import { usePlatform } from '@/platform/PlatformContext';
import { useAudioProgress } from '@/hooks/useAudioProgress';
import { useTrackWaveform } from '@/hooks/useTrackWaveform';
import { Slider } from '@/components/shadcn/slider';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/shadcn/tooltip';
import { ArtworkImage } from '@/components/ArtworkImage';
import { HiFiWaveform } from './HiFiWaveform';
import { formatDurationClock } from './colorUtils';

interface HiFiTransportDockProps {
  onExpand: (mode?: 'player' | 'lyrics' | 'queue' | 'coverflow') => void;
  onOpenConsoleTab: () => void;
  /** Pauses live progress tracking while covered by Fullscreen Now Playing */
  suspended?: boolean;
}

export const HiFiTransportDock: React.FC<HiFiTransportDockProps> = React.memo(({
  onExpand,
  onOpenConsoleTab,
  suspended = false,
}) => {
  const {
    queue,
    currentSongIndex,
    currentRadioStation,
    radioMetadata,
    isRadioPlaying,
    isPlaying,
    service,
    audioRef,
    togglePlay,
    toggleRadioPlay,
    prevSong,
    nextSong,
    repeatMode,
    toggleRepeat,
    toggleLike,
    volume,
    setVolume,
    setView,
    settings,
    updateSettings,
  } = useStore();
  const platform = usePlatform();
  const reducedMotion = useReducedMotion();

  const song = queue[currentSongIndex];
  const isRadio = Boolean(currentRadioStation);
  const streamUrl = !isRadio && song ? service.getStreamUrl(song.id, song.suffix) : null;
  const progressMode = settings.progressVisualization;

  const waveform = useTrackWaveform(
    isRadio ? undefined : song?.id,
    progressMode === 'waveform' ? streamUrl : null
  );

  const {
    currentTime: position,
    duration,
    setCurrentTime: setPosition,
  } = useAudioProgress(audioRef, {
    enabled: !suspended && !isRadio && Boolean(song),
    fallbackDuration: song?.duration || 0,
    resetKey: song?.id,
  });

  const resolvedDuration = duration || song?.duration || 0;

  const seekToSeconds = useCallback(
    (sec: number) => {
      const audio = audioRef.current;
      if (isRadio || !audio || !resolvedDuration) return;
      const clamped = Math.max(0, Math.min(resolvedDuration, sec));
      audio.currentTime = clamped;
      setPosition(clamped);
    },
    [audioRef, isRadio, resolvedDuration, setPosition]
  );

  if (!song && !currentRadioStation) return null;

  const remaining = Math.max(0, resolvedDuration - position);
  const ratio = resolvedDuration > 0 ? Math.min(1, position / resolvedDuration) : 0;

  const rawRadioArtwork = radioMetadata?.artworkUrl || currentRadioStation?.imageUrl;
  const artwork = isRadio
    ? rawRadioArtwork
      ? platform?.resolveMediaUrl(rawRadioArtwork) ?? rawRadioArtwork
      : undefined
    : song
      ? service.getCoverArtUrl(song.coverArt || song.id, 128)
      : undefined;

  const title = isRadio
    ? radioMetadata?.title || currentRadioStation?.name || 'Live Stream'
    : song?.title || '';
  const subtitle = isRadio
    ? radioMetadata?.artist || currentRadioStation?.genre || 'Internet Radio'
    : `${song?.artist || ''} — ${song?.album || ''}`;
  const playing = isRadio ? isRadioPlaying : isPlaying;

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="hifi-dock-anchor"
    >
      <div className="hifi-dock hifi-no-drag">
        {/* Top Edge Full-Span HiDPI Waveform / Linear Scrubber */}
        <div className="mb-2 flex items-center gap-2">
          <span className="hifi-font-mono w-9 shrink-0 text-[10.5px] text-[var(--hf-text-muted)]">
            {isRadio ? 'LIVE' : formatDurationClock(position)}
          </span>

          {isRadio ? (
            <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--hf-border)]">
              <div
                className="h-full w-full opacity-80"
                style={{ background: 'linear-gradient(90deg, var(--hf-accent), transparent)' }}
              />
            </div>
          ) : progressMode === 'waveform' ? (
            <HiFiWaveform
              peaks={waveform}
              seedKey={song?.id}
              progress={ratio}
              duration={resolvedDuration}
              height={32}
              onSeek={seekToSeconds}
            />
          ) : (
            <div className="hifi-slider flex-1 py-1.5">
              <Slider
                value={[Math.min(resolvedDuration, position)]}
                max={Math.max(1, resolvedDuration)}
                step={0.5}
                onValueChange={(vals) => seekToSeconds(vals[0] ?? 0)}
                aria-label="Playback position"
              />
            </div>
          )}

          <span className="hifi-font-mono w-10 shrink-0 text-right text-[10.5px] text-[var(--hf-text-muted)]">
            {isRadio ? 'RADIO' : `-${formatDurationClock(remaining)}`}
          </span>
        </div>

        {/* Bottom Transport Row — Responsive auto/flex/auto grid prevents any button clipping */}
        <div className="grid grid-cols-[auto_minmax(130px,1fr)_auto] items-center gap-2.5">
          {/* Left: Transport & Quick Actions */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            {!isRadio && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={prevSong}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--hf-text)] opacity-80 transition-colors hover:bg-[var(--hf-hover)] hover:opacity-100 active:scale-95"
                    aria-label="Previous track"
                  >
                    <SkipBack className="h-4 w-4 fill-current" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="hifi-popover">Previous</TooltipContent>
              </Tooltip>
            )}

            <motion.button
              type="button"
              whileTap={reducedMotion ? undefined : { scale: 0.92 }}
              onClick={isRadio ? toggleRadioPlay : togglePlay}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-md transition-all hover:brightness-110"
              style={{
                backgroundColor: 'var(--hf-accent)',
                color: 'var(--hf-accent-ink)',
              }}
              aria-label={playing ? 'Pause' : 'Play'}
            >
              <AnimatePresence mode="wait" initial={false}>
                {playing ? (
                  <motion.span
                    key="pause"
                    initial={reducedMotion ? false : { scale: 0.7, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.7, opacity: 0 }}
                    transition={{ duration: 0.12 }}
                  >
                    <Pause className="h-4 w-4 fill-current" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="play"
                    initial={reducedMotion ? false : { scale: 0.7, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.7, opacity: 0 }}
                    transition={{ duration: 0.12 }}
                  >
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>

            {!isRadio && (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={nextSong}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--hf-text)] opacity-80 transition-colors hover:bg-[var(--hf-hover)] hover:opacity-100 active:scale-95"
                      aria-label="Next track"
                    >
                      <SkipForward className="h-4 w-4 fill-current" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="hifi-popover">Next</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={toggleRepeat}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                      style={
                        repeatMode !== 'OFF' ? { color: 'var(--hf-accent)' } : undefined
                      }
                      aria-label={`Repeat mode: ${repeatMode}`}
                    >
                      {repeatMode === 'ONE' ? (
                        <Repeat1 className="h-3.5 w-3.5" />
                      ) : (
                        <Repeat className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="hifi-popover">
                    Repeat: {repeatMode}
                  </TooltipContent>
                </Tooltip>

                {song && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <motion.button
                        type="button"
                        whileTap={reducedMotion ? undefined : { scale: 0.85 }}
                        onClick={() => toggleLike(song)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                        aria-label={song.starred ? 'Unlike track' : 'Like track'}
                      >
                        <Heart
                          className="h-3.5 w-3.5"
                          style={
                            song.starred
                              ? {
                                  fill: 'var(--hf-accent)',
                                  color: 'var(--hf-accent)',
                                }
                              : undefined
                          }
                        />
                      </motion.button>
                    </TooltipTrigger>
                    <TooltipContent className="hifi-popover">
                      {song.starred ? 'Remove Like' : 'Like Track'}
                    </TooltipContent>
                  </Tooltip>
                )}

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          progressVisualization:
                            progressMode === 'waveform' ? 'bar' : 'waveform',
                        })
                      }
                      className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)] md:flex"
                      style={
                        progressMode === 'waveform'
                          ? { color: 'var(--hf-accent)' }
                          : undefined
                      }
                      aria-label="Toggle waveform scrubber"
                    >
                      <AudioLines className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="hifi-popover">
                    {progressMode === 'waveform' ? 'Linear Scrubber' : 'Waveform Scrubber'}
                  </TooltipContent>
                </Tooltip>
              </>
            )}
          </div>

          {/* Center: Clean Track Capsule (artwork + song title + artist/album only) */}
          <div className="hifi-well mx-auto flex w-full max-w-[360px] min-w-0 items-center gap-2.5 px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => onExpand('player')}
              className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md border border-[var(--hf-border)] bg-[var(--hf-hover)] transition-transform hover:scale-[1.04]"
              aria-label="Open Now Playing view"
            >
              {artwork ? (
                <ArtworkImage
                  src={artwork}
                  alt={title}
                  fallbackIcon={isRadio ? 'radio' : 'disc'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[var(--hf-text-faint)]">
                  {isRadio ? <Radio className="h-4 w-4" /> : <ListMusic className="h-4 w-4" />}
                </span>
              )}
            </button>

            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => song?.albumId && setView('ALBUM_DETAIL', song.albumId)}
                disabled={isRadio || !song?.albumId}
                className="block w-full truncate text-left text-[12.5px] font-semibold leading-tight text-[var(--hf-text)] hover:underline disabled:no-underline"
              >
                {title}
              </button>
              {isRadio ? (
                <div className="truncate text-[11px] text-[var(--hf-text-muted)]">{subtitle}</div>
              ) : (
                <div className="flex min-w-0 items-center gap-1 text-[11px] text-[var(--hf-text-muted)]">
                  <button
                    type="button"
                    onClick={() => song?.artistId && setView('ARTIST_DETAIL', song.artistId)}
                    disabled={!song?.artistId}
                    className="min-w-0 truncate text-left transition-colors hover:text-[var(--hf-text)] hover:underline disabled:no-underline"
                  >
                    {song?.artist}
                  </button>
                  {song?.album && (
                    <>
                      <span className="shrink-0 opacity-55">—</span>
                      <button
                        type="button"
                        onClick={() => song?.albumId && setView('ALBUM_DETAIL', song.albumId)}
                        disabled={!song?.albumId}
                        className="min-w-0 truncate text-left transition-colors hover:text-[var(--hf-text)] hover:underline disabled:no-underline"
                      >
                        {song.album}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Volume, Audio Controls, Mini Player, Fullscreen (zero clipping when right sidebar is open) */}
          <div className="flex shrink-0 items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
              aria-label={volume === 0 ? 'Unmute' : 'Mute'}
            >
              {volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : volume < 0.5 ? (
                <Volume1 className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <div className="hifi-slider w-16 shrink-0 xl:w-20">
              <Slider
                value={[Math.round(volume * 100)]}
                max={100}
                step={1}
                onValueChange={(vals) => setVolume((vals[0] ?? 75) / 100)}
                aria-label="Volume"
              />
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onOpenConsoleTab}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                  aria-label="Audio & EQ"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="hifi-popover">Audio, Speed &amp; Pitch</TooltipContent>
            </Tooltip>

            {platform?.info.kind === 'desktop' && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => void platform.miniPlayer.toggle()}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                    aria-label="Desktop Mini Player"
                  >
                    <PictureInPicture2 className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="hifi-popover">Mini Player</TooltipContent>
              </Tooltip>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onExpand('player')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                  aria-label="Expand Now Playing"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="hifi-popover">Full Now Playing</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
    </motion.div>
  );
});

HiFiTransportDock.displayName = 'HiFiTransportDock';
