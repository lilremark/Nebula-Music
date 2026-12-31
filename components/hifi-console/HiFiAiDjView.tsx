import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Info,
  ListMusic,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SkipForward,
  Sparkles,
  Square,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import { usePlatform } from '@/platform/PlatformContext';
import { DjCover } from '@/components/player/DjCover';
import { ArtworkImage } from '@/components/ArtworkImage';
import { formatDurationClock } from './colorUtils';

export const HiFiAiDjView: React.FC = () => {
  const {
    dj,
    service,
    queue,
    currentSongIndex,
    playQueueIndex,
    setView,
    isPlaying,
    togglePlay,
  } = useStore();
  const platform = usePlatform();
  const reducedMotion = useReducedMotion();

  const { state, presentation } = dj;
  const tracks = state.active ? queue : [];
  const totalSec = tracks.reduce((sum, s) => sum + (s.duration || 0), 0);

  const statusText =
    state.phase === 'preparing'
      ? 'Preparing your local AI DJ session…'
      : presentation.speech
        ? presentation.playing
          ? 'Your DJ is speaking'
          : 'DJ interlude paused'
        : state.active
          ? `${state.completed} of ${dj.config.interval} tracks · ${isPlaying ? 'Listening' : 'Paused'}`
          : platform?.aiDj
            ? dj.readiness?.ready
              ? 'Ready to curate a personalized mix from your library'
              : dj.readiness?.error || 'Checking local AI DJ models…'
            : 'AI DJ runs locally in the Windows desktop app.';

  const startDisabled =
    !platform?.aiDj ||
    !dj.readiness?.ready ||
    state.phase === 'preparing' ||
    presentation.speech;

  return (
    <div className="px-7 pb-36 pt-5">
      {/* AI DJ Hero matching HiFiAlbumDetail & HiFiPlaylistDetail */}
      <div className="flex flex-col items-start gap-6 md:flex-row md:items-end">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.92, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          className="relative h-48 w-48 shrink-0 overflow-hidden rounded-2xl border border-[var(--hf-border-strong)] bg-black/50 shadow-[0_24px_56px_rgba(0,0,0,0.42)]"
        >
          <DjCover
            animateIdle
            playing={presentation.playing}
            analyser={dj.voiceAnalyser}
          />
        </motion.div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.04 }}
          className="flex min-w-0 flex-1 flex-col gap-2.5"
        >
          <div className="inline-flex items-center gap-1.5 self-start rounded-full border border-[var(--hf-accent-border)] bg-[var(--hf-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold" style={{ color: 'var(--hf-accent)' }}>
            <Sparkles className="h-3 w-3" />
            <span>Local AI DJ</span>
          </div>

          <h1 className="hifi-font-display text-[34px] font-bold leading-[1.06] text-[var(--hf-text)] lg:text-[40px]">
            AI DJ
          </h1>

          <p className="max-w-xl text-[13.5px] text-[var(--hf-text-muted)]">
            A continuous, voice-hosted mix curated locally from your listening history and liked tracks.
          </p>

          {tracks.length > 0 && (
            <div className="hifi-tabular text-[12px] font-medium text-[var(--hf-text-faint)]">
              {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} · {Math.max(1, Math.round(totalSec / 60))} min
            </div>
          )}

          {/* Action Strip */}
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            {state.active ? (
              <>
                <button type="button" onClick={togglePlay} className="hifi-cta-primary">
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                  <span>{isPlaying ? 'Pause' : 'Resume'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => dj.stop()}
                  className="hifi-cta-secondary"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={startDisabled}
                onClick={() => void dj.start()}
                className="hifi-cta-primary disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start AI DJ</span>
              </button>
            )}

            {state.active && presentation.speech && (
              <button
                type="button"
                onClick={dj.skipInterlude}
                className="hifi-cta-secondary"
              >
                <SkipForward className="h-4 w-4" />
                <span>Skip Interlude</span>
              </button>
            )}

            {dj.canRestore && (
              <button
                type="button"
                onClick={dj.restore}
                className="hifi-cta-secondary"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restore Queue</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setView('SETTINGS', 'settings-ai-dj')}
              className="hifi-cta-secondary !px-3.5"
              aria-label="AI DJ settings"
            >
              <Settings2 className="h-4 w-4" />
              <span>Settings</span>
            </button>
          </div>
        </motion.div>
      </div>

      {/* Status Banner */}
      <div
        role="status"
        className="hifi-well mt-6 flex items-center justify-between gap-3 px-4 py-3 text-[13px] text-[var(--hf-text-muted)]"
      >
        <div className="flex items-center gap-2.5">
          <Info className="h-4 w-4 shrink-0" style={{ color: 'var(--hf-accent)' }} />
          <span>{statusText}</span>
        </div>
        {state.active && state.preparingNext && (
          <span className="text-[12px] font-medium" style={{ color: 'var(--hf-accent)' }}>
            Preparing next interlude…
          </span>
        )}
      </div>

      {state.error && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13px] text-red-400"
        >
          {state.error}
        </div>
      )}

      {/* Live DJ Transcript Card */}
      {dj.config.showTranscript && state.transcript && (
        <section
          aria-label="DJ transcription"
          className="hifi-well mt-5 p-5"
        >
          <div className="mb-2 flex items-center gap-2 text-[11.5px] font-semibold text-[var(--hf-text-muted)]">
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--hf-accent)' }} />
            <span>Your DJ</span>
          </div>
          <blockquote className="text-[15px] font-medium leading-relaxed text-[var(--hf-text)]">
            “{state.transcript}”
          </blockquote>
        </section>
      )}

      {/* AI DJ Mix Queue */}
      <section className="mt-8" aria-label="AI DJ mix">
        <div className="mb-3 flex items-baseline justify-between border-b border-[var(--hf-border)] pb-2">
          <h2 className="hifi-font-display text-[19px] font-bold text-[var(--hf-text)]">
            Your Mix
          </h2>
          <span className="hifi-tabular text-[12px] text-[var(--hf-text-muted)]">
            {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
          </span>
        </div>

        {tracks.length === 0 ? (
          <div className="hifi-well flex flex-col items-center p-12 text-center">
            <ListMusic className="h-8 w-8 text-[var(--hf-text-faint)]" />
            <p className="mt-3 text-[14.5px] font-semibold text-[var(--hf-text)]">
              Your mix will appear here
            </p>
            <p className="mt-1 text-[12.5px] text-[var(--hf-text-muted)]">
              Start AI DJ and the curated tracks will line up below.
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {tracks.map((song, idx) => {
              const isCurrent = idx === currentSongIndex;
              return (
                <div
                  key={`${song.id}:${idx}`}
                  role="button"
                  tabIndex={0}
                  data-playing={isCurrent}
                  className="hifi-track-row group"
                  onClick={() => playQueueIndex(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      playQueueIndex(idx);
                    }
                  }}
                >
                  <div className="flex justify-center">
                    {isCurrent ? (
                      <span className="hifi-vu" data-paused={!isPlaying}>
                        <i />
                        <i />
                        <i />
                      </span>
                    ) : (
                      <>
                        <span className="hifi-tabular text-[12px] text-[var(--hf-text-faint)] group-hover:hidden">
                          {idx + 1}
                        </span>
                        <Play className="hidden h-3.5 w-3.5 fill-current text-[var(--hf-text)] group-hover:block" />
                      </>
                    )}
                  </div>

                  <div className="flex min-w-0 items-center gap-3">
                    <ArtworkImage
                      src={service.getCoverArtUrl(song.coverArt || song.id, 80)}
                      alt={song.title}
                      fallbackIcon="music"
                      className="h-9 w-9 shrink-0 rounded-md border border-[var(--hf-border)] object-cover"
                    />
                    <div className="min-w-0">
                      <div
                        className={`truncate text-[13.5px] text-[var(--hf-text)] ${
                          isCurrent ? 'font-semibold' : 'font-medium'
                        }`}
                      >
                        {song.title}
                      </div>
                      <div className="truncate text-[12px] text-[var(--hf-text-muted)]">
                        {song.artist}
                      </div>
                    </div>
                  </div>

                  <div className="hidden truncate text-right text-[12px] text-[var(--hf-text-muted)] sm:block">
                    {song.album}
                  </div>

                  <div className="hifi-font-mono text-right text-[10.5px] text-[var(--hf-text-faint)]">
                    {song.suffix?.toUpperCase() || ''}
                  </div>

                  <div className="hifi-tabular text-right text-[12px] text-[var(--hf-text-muted)]">
                    {formatDurationClock(song.duration)}
                  </div>

                  <div />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
