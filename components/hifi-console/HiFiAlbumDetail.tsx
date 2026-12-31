import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  AudioLines,
  Check,
  Clock3,
  Heart,
  Layers,
  List,
  ListPlus,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  Shuffle,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import type { IAlbum, ISong } from '@/types';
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

export const HiFiAlbumDetail: React.FC<{ onAlbumArtResolved?: (url?: string) => void }> = ({
  onAlbumArtResolved,
}) => {
  const {
    viewData,
    setView,
    service,
    playSong,
    togglePlay,
    isPlaying,
    queue,
    currentSongIndex,
    addToQueue,
    openPlaylistModal,
    toggleLike,
  } = useStore();
  const reducedMotion = useReducedMotion();

  const [album, setAlbum] = useState<IAlbum | null>(null);
  const [relatedAlbums, setRelatedAlbums] = useState<IAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'coverflow'>('list');
  const [filterText, setFilterText] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setAlbum(null);
    setRelatedAlbums([]);
    setFilterText('');
    setFilterOpen(false);

    const load = async () => {
      if (!viewData) {
        setLoading(false);
        return;
      }
      const data = await service.getAlbum(String(viewData));
      if (cancelled) return;
      setAlbum(data);
      setLoading(false);

      if (data) {
        onAlbumArtResolved?.(service.getCoverArtUrl(data.coverArt || data.id, 300));
        if (data.artistId) {
          try {
            const artist = await service.getArtist(data.artistId);
            if (!cancelled) {
              setRelatedAlbums(artist.albums.filter((a) => a.id !== data.id).slice(0, 5));
            }
          } catch {
            // Optional related shelf
          }
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [viewData, service, onAlbumArtResolved]);

  const songs = album?.songs || [];
  const currentPlayingSong = queue[currentSongIndex];
  const activeIdxInAlbum = useMemo(
    () => (currentPlayingSong ? songs.findIndex((s) => s.id === currentPlayingSong.id) : -1),
    [songs, currentPlayingSong]
  );
  const isAlbumActive = activeIdxInAlbum >= 0;

  const filteredSongs = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        (s.suffix || '').toLowerCase().includes(q)
    );
  }, [songs, filterText]);

  const coverFlowItems: CoverFlowItem[] = useMemo(
    () =>
      songs.map((song) => ({
        id: song.id,
        title: song.title,
        subtitle: song.artist,
        artworkUrl: service.getCoverArtUrl(song.coverArt || album?.coverArt || song.id, 500),
        song,
      })),
    [songs, album?.coverArt, service]
  );

  const totalDurationSec = useMemo(
    () =>
      songs.length > 0
        ? songs.reduce((sum, s) => sum + (s.duration || 0), 0)
        : album?.duration || 0,
    [songs, album]
  );

  const dominantFormat = useMemo(() => {
    const suffix = songs.find((s) => s.suffix)?.suffix?.toUpperCase();
    const avgBitrate = songs.find((s) => s.bitRate)?.bitRate;
    if (!suffix) return null;
    return avgBitrate ? `${suffix} · ${avgBitrate}k` : suffix;
  }, [songs]);

  if (loading) {
    return (
      <div className="px-7 pt-6">
        <div className="flex items-end gap-6">
          <div className="h-52 w-52 animate-pulse rounded-xl bg-[var(--hf-hover)]" />
          <div className="flex-1 space-y-3 pb-2">
            <div className="h-9 w-72 animate-pulse rounded-lg bg-[var(--hf-active)]" />
            <div className="h-4 w-44 animate-pulse rounded bg-[var(--hf-hover)]" />
          </div>
        </div>
      </div>
    );
  }

  if (!album) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-12 text-center">
        <p className="text-sm font-semibold text-[var(--hf-text)]">Album not found</p>
        <button
          type="button"
          onClick={() => setView('ALBUMS')}
          className="hifi-cta-secondary mt-3"
        >
          Back to Albums
        </button>
      </div>
    );
  }

  const coverUrl = service.getCoverArtUrl(album.coverArt || album.id, 600);

  const handlePlayAlbum = () => {
    if (isAlbumActive) {
      togglePlay();
      return;
    }
    if (songs.length > 0) playSong(songs[0], songs);
  };

  const handleShuffleAlbum = () => {
    if (songs.length === 0) return;
    const shuffled = [...songs].sort(() => Math.random() - 0.5);
    playSong(shuffled[0], shuffled);
  };

  const handleToggleAlbumLike = async () => {
    const next = !album.starred;
    setAlbum({ ...album, starred: next });
    try {
      await service.toggleStar(album.id, next, 'album');
    } catch {
      setAlbum({ ...album, starred: !next });
    }
  };

  const formatTotalTime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.max(1, Math.round((sec % 3600) / 60));
    return h > 0 ? `${h} hr ${m} min` : `${m} min`;
  };

  return (
    <div className="px-7 pb-36 pt-5">
      {/* Album Hero — Choreographed Sleeve + Metadata Entrance */}
      <div className="flex flex-col items-start gap-6 md:flex-row md:items-end">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.9, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          className="relative h-52 w-52 shrink-0 overflow-hidden rounded-[12px] border border-[var(--hf-border-strong)] bg-[var(--hf-well)] shadow-[0_24px_56px_rgba(0,0,0,0.34)]"
        >
          <ArtworkImage
            src={coverUrl}
            alt={album.name}
            fallbackIcon="disc"
            className="h-full w-full object-cover"
          />
        </motion.div>

        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
          className="flex min-w-0 flex-1 flex-col gap-2.5"
        >
          <h1 className="hifi-font-display text-[32px] font-bold leading-[1.06] text-[var(--hf-text)] lg:text-[40px]">
            {album.name}
          </h1>

          <div className="flex items-center gap-2 text-[14.5px] font-semibold text-[var(--hf-text)]">
            <button
              type="button"
              onClick={() => album.artistId && setView('ARTIST_DETAIL', album.artistId)}
              disabled={!album.artistId}
              className="hover:underline disabled:no-underline"
            >
              {album.artist}
            </button>
            <Check className="h-3.5 w-3.5" style={{ color: 'var(--hf-accent)' }} />
          </div>

          {/* Clean Metadata Pill */}
          <div className="inline-flex flex-wrap items-center self-start overflow-hidden rounded-full border border-[var(--hf-border)] bg-[var(--hf-well)] backdrop-blur-md">
            {album.genre && (
              <span className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold text-[var(--hf-text)]">
                <AudioLines className="h-3 w-3 opacity-65" />
                {album.genre}
              </span>
            )}
            {album.year && (
              <span className="hifi-tabular flex items-center gap-1.5 border-l border-[var(--hf-border)] px-3 py-1 text-[11px] font-medium text-[var(--hf-text-muted)]">
                <Clock3 className="h-3 w-3 opacity-65" />
                {album.year}
              </span>
            )}
            <span className="hifi-tabular flex items-center gap-1.5 border-l border-[var(--hf-border)] px-3 py-1 text-[11px] font-medium text-[var(--hf-text-muted)]">
              <Music2 className="h-3 w-3 opacity-65" />
              {songs.length || album.songCount} tracks · {formatTotalTime(totalDurationSec)}
            </span>
            {dominantFormat && (
              <span
                className="hifi-font-mono border-l border-[var(--hf-border)] px-3 py-1 text-[10.5px] font-semibold"
                style={{ color: 'var(--hf-accent)' }}
              >
                {dominantFormat}
              </span>
            )}
          </div>

          {/* Action Strip + Cover Flow Switch */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button type="button" onClick={handlePlayAlbum} className="hifi-cta-primary">
                {isAlbumActive && isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
                <span>{isAlbumActive && isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button type="button" onClick={handleShuffleAlbum} className="hifi-cta-secondary">
                <Shuffle className="h-4 w-4" />
                <span>Shuffle</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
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

              <button
                type="button"
                onClick={() => void handleToggleAlbumLike()}
                className="hifi-cta-secondary !px-3.5"
                aria-label={album.starred ? 'Unlike album' : 'Like album'}
              >
                <Heart
                  className="h-4 w-4"
                  style={
                    album.starred
                      ? { fill: 'var(--hf-accent)', color: 'var(--hf-accent)' }
                      : undefined
                  }
                />
              </button>
              <button
                type="button"
                onClick={() => songs.forEach((s) => addToQueue(s))}
                className="hifi-cta-secondary !px-3.5"
                aria-label="Add album to queue"
                title="Append album to queue"
              >
                <Plus className="h-4 w-4" />
                <span>Add</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {/* 3D Cover Flow Stage for Album Plays */}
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
              activeIndex={activeIdxInAlbum >= 0 ? activeIdxInAlbum : 0}
              isPlaying={isAlbumActive && isPlaying}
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

      {/* Filter Bar & Aligned Column Headers */}
      <div className="mt-7 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-[var(--hf-border)] px-3 pb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterOpen((o) => !o)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
            aria-label="Filter tracklist"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          {filterOpen && (
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter tracks…"
              className="h-7 w-52 border-[var(--hf-border)] bg-[var(--hf-well)] text-[12px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
            />
          )}
        </div>
        <div className="hidden grid-cols-[72px_64px_50px_34px] items-center gap-[10px] text-right text-[11px] font-medium text-[var(--hf-text-faint)] sm:grid">
          <span>Format</span>
          <span>Bitrate</span>
          <span>Time</span>
          <span />
        </div>
      </div>

      {/* Track Ledger */}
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
              key={song.id}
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
                    <span className="hifi-tabular text-[12.5px] text-[var(--hf-text-faint)] group-hover:hidden">
                      {song.track || idx + 1}
                    </span>
                    <Play className="hidden h-3.5 w-3.5 fill-current text-[var(--hf-text)] group-hover:block" />
                  </>
                )}
              </div>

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
                {song.artist !== album.artist && (
                  <div className="truncate text-[12px] text-[var(--hf-text-muted)]">{song.artist}</div>
                )}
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

      {/* More by Artist */}
      {relatedAlbums.length > 0 && (
        <section className="mt-10">
          <h2 className="hifi-font-display mb-3 px-2 text-[19px] font-bold text-[var(--hf-text)]">
            More by {album.artist}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {relatedAlbums.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => setView('ALBUM_DETAIL', rel.id)}
                className="hifi-sleeve-clean group text-left"
              >
                <div className="relative mb-2.5 aspect-square overflow-hidden rounded-[10px] bg-[var(--hf-well)] shadow-md">
                  <ArtworkImage
                    src={service.getCoverArtUrl(rel.coverArt || rel.id, 360)}
                    alt={rel.name}
                    fallbackIcon="disc"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    loading="lazy"
                  />
                </div>
                <div className="truncate text-[13px] font-semibold text-[var(--hf-text)]">
                  {rel.name}
                </div>
                <div className="hifi-tabular mt-0.5 text-[11.5px] text-[var(--hf-text-muted)]">
                  {rel.year || rel.artist}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
