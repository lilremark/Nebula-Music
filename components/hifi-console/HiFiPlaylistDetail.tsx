import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Check,
  Clock3,
  Layers,
  List,
  ListMusic,
  ListPlus,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Save,
  Search,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import type { IPlaylist, ISong } from '@/types';
import { ArtworkImage } from '@/components/ArtworkImage';
import { Input } from '@/components/shadcn/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import { HiFiCoverFlow, type CoverFlowItem } from './HiFiCoverFlow';
import { formatDurationClock } from './colorUtils';

export const HiFiPlaylistDetail: React.FC<{ onArtResolved?: (url?: string) => void }> = ({
  onArtResolved,
}) => {
  const {
    viewData,
    setView,
    playSong,
    togglePlay,
    isPlaying,
    queue,
    currentSongIndex,
    playlists,
    deletePlaylist,
    savePlaylist,
    service,
    openPlaylistModal,
    addToQueue,
    isDemoMode,
    toggleLike,
  } = useStore();
  const reducedMotion = useReducedMotion();

  const [playlist, setPlaylist] = useState<IPlaylist | null>(null);
  const [isSaved, setIsSaved] = useState(true);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'coverflow'>('list');
  const [filterText, setFilterText] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!confirmDelete) return;
    const t = window.setTimeout(() => setConfirmDelete(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDelete]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPlaylist(null);
    setFilterText('');
    setFilterOpen(false);
    setConfirmDelete(false);

    const load = async () => {
      if (typeof viewData === 'string') {
        const existing = playlists.find((p) => p.id === viewData);
        if (!existing || ((!existing.songs || existing.songs.length === 0) && !isDemoMode)) {
          const full = await service.getPlaylist(viewData);
          if (cancelled) return;
          if (full) {
            setPlaylist(full);
            setIsSaved(true);
            setLoading(false);
            const art = full.coverArt || full.songs?.[0]?.coverArt || full.songs?.[0]?.id;
            if (art) onArtResolved?.(service.getCoverArtUrl(art, 300));
            return;
          }
        }
        if (existing) {
          setPlaylist(existing);
          setIsSaved(true);
          const art = existing.coverArt || existing.songs?.[0]?.coverArt || existing.songs?.[0]?.id;
          if (art) onArtResolved?.(service.getCoverArtUrl(art, 300));
        }
      } else if (typeof viewData === 'object' && viewData !== null) {
        setPlaylist(viewData as IPlaylist);
        setIsSaved(playlists.some((p) => p.id === (viewData as IPlaylist).id));
      }
      if (!cancelled) setLoading(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [viewData, playlists, service, isDemoMode, onArtResolved]);

  const songs = playlist?.songs || [];
  const currentPlayingSong = queue[currentSongIndex];
  const activeIdxInPlaylist = useMemo(
    () => (currentPlayingSong ? songs.findIndex((s) => s.id === currentPlayingSong.id) : -1),
    [songs, currentPlayingSong]
  );

  const filteredSongs = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.album.toLowerCase().includes(q)
    );
  }, [songs, filterText]);

  const coverFlowItems: CoverFlowItem[] = useMemo(
    () =>
      songs.map((song) => ({
        id: song.id,
        title: song.title,
        subtitle: song.artist,
        artworkUrl: service.getCoverArtUrl(song.coverArt || song.id, 500),
        song,
      })),
    [songs, service]
  );

  const totalDurationSec = useMemo(
    () =>
      songs.length > 0
        ? songs.reduce((sum, s) => sum + (s.duration || 0), 0)
        : playlist?.duration || 0,
    [songs, playlist]
  );

  if (loading) {
    return (
      <div className="px-7 pt-6">
        <div className="flex items-end gap-6">
          <div className="h-48 w-48 animate-pulse rounded-xl bg-[var(--hf-hover)]" />
          <div className="flex-1 space-y-3 pb-2">
            <div className="h-9 w-64 animate-pulse rounded-lg bg-[var(--hf-active)]" />
            <div className="h-4 w-44 animate-pulse rounded bg-[var(--hf-hover)]" />
          </div>
        </div>
      </div>
    );
  }

  if (!playlist) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-12 text-center">
        <p className="text-sm font-semibold text-[var(--hf-text)]">Playlist not found</p>
        <button
          type="button"
          onClick={() => setView('PLAYLISTS')}
          className="hifi-cta-secondary mt-3"
        >
          Back to Playlists
        </button>
      </div>
    );
  }

  const coverArtId = playlist.coverArt || songs[0]?.coverArt || songs[0]?.id;
  const coverUrl = coverArtId ? service.getCoverArtUrl(coverArtId, 500) : undefined;
  const isPlaylistPlaying = activeIdxInPlaylist >= 0 && isPlaying;

  const handlePlay = () => {
    if (activeIdxInPlaylist >= 0) {
      togglePlay();
      return;
    }
    if (songs.length > 0) playSong(songs[0], songs);
  };

  const handleShuffle = () => {
    if (songs.length === 0) return;
    const shuffled = [...songs].sort(() => Math.random() - 0.5);
    playSong(shuffled[0], shuffled);
  };

  const formatTotalTime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.max(1, Math.round((sec % 3600) / 60));
    return h > 0 ? `${h} hr ${m} min` : `${m} min`;
  };

  return (
    <div className="px-7 pb-36 pt-5">
      {/* Playlist Header — Choreographed Cover + Copy Entrance */}
      <div className="flex flex-col items-start gap-6 md:flex-row md:items-end">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.9, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          className="relative h-48 w-48 shrink-0 overflow-hidden rounded-xl border border-[var(--hf-border-strong)] bg-[var(--hf-well)] shadow-[0_24px_56px_rgba(0,0,0,0.34)]"
        >
          {coverUrl ? (
            <ArtworkImage
              src={coverUrl}
              alt={playlist.name}
              fallbackIcon="playlist"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--hf-text-faint)]">
              <ListMusic className="h-14 w-14" />
            </div>
          )}
        </motion.div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
          className="flex min-w-0 flex-1 flex-col gap-2.5"
        >
          <h1 className="hifi-font-display text-[32px] font-bold leading-[1.05] text-[var(--hf-text)] lg:text-[38px]">
            {playlist.name}
          </h1>

          {playlist.comment && (
            <p className="max-w-2xl text-[13.5px] text-[var(--hf-text-muted)]">{playlist.comment}</p>
          )}

          <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-[var(--hf-text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Music2 className="h-3.5 w-3.5 opacity-70" />
              {songs.length || playlist.songCount} tracks
            </span>
            <span className="opacity-35">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="h-3.5 w-3.5 opacity-70" />
              {formatTotalTime(totalDurationSec)}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button type="button" onClick={handlePlay} className="hifi-cta-primary">
                {isPlaylistPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
                <span>{isPlaylistPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button type="button" onClick={handleShuffle} className="hifi-cta-secondary">
                <Shuffle className="h-4 w-4" />
                <span>Shuffle</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {/* List / 3D Cover Flow Segmented Switch */}
              <div className="inline-flex items-center rounded-full border border-[var(--hf-border)] bg-[var(--hf-well)] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[var(--hf-active)] text-[var(--hf-text)]'
                      : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('coverflow')}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                    viewMode === 'coverflow'
                      ? 'bg-[var(--hf-active)] text-[var(--hf-text)]'
                      : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  Cover Flow
                </button>
              </div>

              {!isSaved ? (
                <button
                  type="button"
                  onClick={() => {
                    savePlaylist(playlist);
                    setIsSaved(true);
                  }}
                  className="hifi-cta-secondary"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmDelete) {
                      setConfirmDelete(true);
                      return;
                    }
                    deletePlaylist(playlist.id);
                    setView('PLAYLISTS');
                  }}
                  className={`hifi-cta-secondary !px-3 ${
                    confirmDelete ? '!border-red-500/45 !bg-red-500/15 !text-red-500' : ''
                  }`}
                  title={confirmDelete ? 'Click again to delete playlist' : 'Delete playlist'}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {confirmDelete && <span>Confirm</span>}
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* 3D Cover Flow Stage for Playlist Plays */}
      <AnimatePresence initial={false}>
        {viewMode === 'coverflow' && songs.length > 0 && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24 }}
            className="mt-6 overflow-hidden rounded-2xl border border-[var(--hf-border)] bg-[var(--hf-well)]"
          >
            <HiFiCoverFlow
              items={coverFlowItems}
              activeIndex={activeIdxInPlaylist >= 0 ? activeIdxInPlaylist : 0}
              isPlaying={isPlaylistPlaying}
              onSelectIndex={(idx) => {
                const target = songs[idx];
                if (target) playSong(target, songs);
              }}
              onTogglePlay={togglePlay}
              size="compact"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter Bar */}
      <div className="mt-6 flex items-center justify-between border-b border-[var(--hf-border)] pb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterOpen((o) => !o)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
            aria-label="Filter playlist tracks"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          {filterOpen && (
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter playlist…"
              className="h-7 w-56 border-[var(--hf-border)] bg-[var(--hf-well)] text-[12px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
            />
          )}
        </div>
        <span className="hifi-tabular pr-11 text-[11px] font-medium text-[var(--hf-text-faint)]">
          Duration
        </span>
      </div>

      {/* Track List */}
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.09, ease: [0.22, 1, 0.36, 1] }}
        className="mt-1 space-y-0.5"
      >
        {filteredSongs.map((song: ISong, idx: number) => {
          const isCurrent = currentPlayingSong?.id === song.id;
          return (
            <div
              key={`${song.id}-${idx}`}
              role="button"
              tabIndex={0}
              data-playing={isCurrent}
              className="hifi-track-row group"
              onClick={() => (isCurrent ? togglePlay() : playSong(song, songs))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (isCurrent) togglePlay();
                  else playSong(song, songs);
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
                  loading="lazy"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`truncate text-[13.5px] text-[var(--hf-text)] ${
                        isCurrent ? 'font-semibold' : 'font-medium'
                      }`}
                    >
                      {song.title}
                    </span>
                    {song.starred && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--hf-accent)' }}
                      />
                    )}
                  </div>
                  <div className="truncate text-[12px] text-[var(--hf-text-muted)]">
                    {song.artist} · {song.album}
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                {song.suffix && (
                  <span className="hifi-font-mono rounded border border-[var(--hf-border)] bg-[var(--hf-well)] px-1.5 py-0.5 text-[9.5px] uppercase text-[var(--hf-text-muted)]">
                    {song.suffix}
                  </span>
                )}
              </div>

              <div className="hifi-font-mono text-right text-[11px] text-[var(--hf-text-faint)]">
                {song.bitRate ? `${song.bitRate}k` : '—'}
              </div>

              <div className="hifi-tabular text-right text-[12px] text-[var(--hf-text-muted)]">
                {formatDurationClock(song.duration)}
              </div>

              <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--hf-text-muted)] opacity-65 hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)] group-hover:opacity-100"
                      aria-label={`Actions for ${song.title}`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="hifi-popover w-44">
                    <DropdownMenuItem
                      className="focus:bg-[var(--hf-hover)]"
                      onClick={() => playSong(song, songs)}
                    >
                      Play Now
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="focus:bg-[var(--hf-hover)]"
                      onClick={() => addToQueue(song)}
                    >
                      Add to Queue
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="focus:bg-[var(--hf-hover)]"
                      onClick={() => openPlaylistModal(song)}
                    >
                      <ListPlus className="mr-2 h-3.5 w-3.5" />
                      Add to Playlist
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="bg-[var(--hf-border)]" />
                    <DropdownMenuItem
                      className="focus:bg-[var(--hf-hover)]"
                      onClick={() => toggleLike(song)}
                    >
                      {song.starred ? 'Remove Like' : 'Like Song'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          );
        })}
      </motion.div>
    </div>
  );
};
