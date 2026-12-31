import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Disc3, Mic2, Music2, Play, Search, X } from 'lucide-react';
import { useStore } from '@/context/Store';
import { ArtworkImage } from '@/components/ArtworkImage';
import type { IAlbum, IArtist, ISong } from '@/types';
import { formatDurationClock } from './colorUtils';

type FlatItem =
  | { kind: 'artist'; data: IArtist }
  | { kind: 'album'; data: IAlbum }
  | { kind: 'song'; data: ISong };

export const HiFiSearchModal: React.FC = () => {
  const {
    isSearchModalOpen,
    closeSearchModal,
    openSearchModal,
    service,
    setView,
    playSong,
    performSearch,
  } = useStore();
  const reducedMotion = useReducedMotion();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{
    artists: IArtist[];
    albums: IAlbum[];
    songs: ISong[];
  }>({ artists: [], albums: [], songs: [] });
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    setQuery('');
    setResults({ artists: [], albums: [], songs: [] });
    setActiveIndex(0);
    closeSearchModal();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isSearchModalOpen) closeSearchModal();
        else openSearchModal();
      } else if (e.key === 'Escape' && isSearchModalOpen) {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSearchModalOpen, closeSearchModal, openSearchModal]);

  useEffect(() => {
    if (!isSearchModalOpen) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [isSearchModalOpen]);

  useEffect(() => {
    let cancelled = false;
    if (!isSearchModalOpen || query.trim().length <= 1) {
      setResults({ artists: [], albums: [], songs: [] });
      setLoading(false);
      setActiveIndex(0);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await service.search(query.trim());
        if (!cancelled) {
          setResults(res);
          setActiveIndex(0);
        }
      } catch {
        if (!cancelled) setResults({ artists: [], albums: [], songs: [] });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, service, isSearchModalOpen]);

  const flatItems = useMemo<FlatItem[]>(() => {
    const out: FlatItem[] = [];
    results.artists.slice(0, 4).forEach((data) => out.push({ kind: 'artist', data }));
    results.albums.slice(0, 4).forEach((data) => out.push({ kind: 'album', data }));
    results.songs.slice(0, 8).forEach((data) => out.push({ kind: 'song', data }));
    return out;
  }, [results]);

  const activateItem = (item: FlatItem) => {
    if (item.kind === 'artist') setView('ARTIST_DETAIL', item.data.id);
    else if (item.kind === 'album') setView('ALBUM_DETAIL', item.data.id);
    else playSong(item.data, results.songs);
    handleClose();
  };

  const hasResults = flatItems.length > 0;

  return (
    <AnimatePresence>
      {isSearchModalOpen && (
        <motion.div
          key="hifi-search-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={handleClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[11vh] backdrop-blur-md"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search library"
            initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[72vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--hf-border-strong)] bg-[var(--hf-popover-bg)] text-[var(--hf-text)] shadow-[0_28px_72px_rgba(0,0,0,0.52)]"
          >
            {/* Clean Command Input Header */}
            <div className="flex items-center gap-3 border-b border-[var(--hf-border)] px-4 py-3.5">
              <Search
                className="h-4 w-4 shrink-0"
                style={{ color: query ? 'var(--hf-accent)' : 'var(--hf-text-muted)' }}
              />
              <input
                ref={inputRef}
                data-nebula-search-input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && flatItems.length > 0) {
                    e.preventDefault();
                    setActiveIndex((i) => (i + 1) % flatItems.length);
                  } else if (e.key === 'ArrowUp' && flatItems.length > 0) {
                    e.preventDefault();
                    setActiveIndex((i) => (i - 1 + flatItems.length) % flatItems.length);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (flatItems[activeIndex]) activateItem(flatItems[activeIndex]);
                    else if (query.trim().length > 1) {
                      performSearch(query.trim());
                      handleClose();
                    }
                  }
                }}
                placeholder="Search artists, albums, or songs…"
                aria-label="Search library"
                className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[var(--hf-text)] outline-none placeholder:text-[var(--hf-text-faint)]"
              />
              {loading && (
                <span
                  className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-t-transparent"
                  style={{ borderColor: 'var(--hf-accent)', borderTopColor: 'transparent' }}
                />
              )}
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="hifi-font-mono rounded-md border border-[var(--hf-border)] bg-[var(--hf-well)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]"
                aria-label="Close search"
              >
                ESC
              </button>
            </div>

            {/* Results List */}
            <div className="min-h-0 flex-1 overflow-y-auto p-2.5 [scrollbar-width:thin]">
              {!hasResults && query.trim().length <= 1 && (
                <div className="px-4 py-12 text-center">
                  <p className="text-[13.5px] font-medium text-[var(--hf-text-muted)]">
                    Type to search your entire library
                  </p>
                  <p className="mt-1 text-[12px] text-[var(--hf-text-faint)]">
                    Use ↑ ↓ to navigate and Enter to open or play
                  </p>
                </div>
              )}

              {!hasResults && query.trim().length > 1 && !loading && (
                <div className="px-4 py-12 text-center">
                  <p className="text-[14px] font-semibold text-[var(--hf-text)]">
                    No matches for “{query}”
                  </p>
                  <p className="mt-1 text-[12.5px] text-[var(--hf-text-muted)]">
                    Try a different artist, album, or track title.
                  </p>
                </div>
              )}

              {/* Artists */}
              {results.artists.length > 0 && (
                <div className="mb-3">
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--hf-text-muted)]">
                    <Mic2 className="h-3.5 w-3.5 opacity-70" />
                    Artists
                  </div>
                  <div className="space-y-0.5">
                    {results.artists.slice(0, 4).map((artist, i) => {
                      const flatIdx = i;
                      const selected = activeIndex === flatIdx;
                      return (
                        <button
                          key={artist.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={() => activateItem({ kind: 'artist', data: artist })}
                          className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                            selected ? 'bg-[var(--hf-active)]' : 'hover:bg-[var(--hf-hover)]'
                          }`}
                        >
                          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[var(--hf-border)] bg-[var(--hf-well)]">
                            {artist.coverArt ? (
                              <ArtworkImage
                                src={service.getCoverArtUrl(artist.coverArt, 96)}
                                alt=""
                                fallbackIcon="artist"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[var(--hf-text-faint)]">
                                <Mic2 className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[var(--hf-text)]">
                            {artist.name}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-[var(--hf-text-faint)]" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Albums */}
              {results.albums.length > 0 && (
                <div className="mb-3">
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--hf-text-muted)]">
                    <Disc3 className="h-3.5 w-3.5 opacity-70" />
                    Albums
                  </div>
                  <div className="space-y-0.5">
                    {results.albums.slice(0, 4).map((album, i) => {
                      const flatIdx = Math.min(4, results.artists.length) + i;
                      const selected = activeIndex === flatIdx;
                      return (
                        <button
                          key={album.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={() => activateItem({ kind: 'album', data: album })}
                          className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                            selected ? 'bg-[var(--hf-active)]' : 'hover:bg-[var(--hf-hover)]'
                          }`}
                        >
                          <ArtworkImage
                            src={service.getCoverArtUrl(album.coverArt || album.id, 96)}
                            alt=""
                            fallbackIcon="disc"
                            className="h-9 w-9 shrink-0 rounded-lg border border-[var(--hf-border)] object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13.5px] font-semibold text-[var(--hf-text)]">
                              {album.name}
                            </div>
                            <div className="truncate text-[11.5px] text-[var(--hf-text-muted)]">
                              {album.artist}
                            </div>
                          </div>
                          {album.year && (
                            <span className="hifi-tabular text-[11px] text-[var(--hf-text-faint)]">
                              {album.year}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Songs */}
              {results.songs.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--hf-text-muted)]">
                    <Music2 className="h-3.5 w-3.5 opacity-70" />
                    Songs
                  </div>
                  <div className="space-y-0.5">
                    {results.songs.slice(0, 8).map((song, i) => {
                      const flatIdx =
                        Math.min(4, results.artists.length) +
                        Math.min(4, results.albums.length) +
                        i;
                      const selected = activeIndex === flatIdx;
                      return (
                        <button
                          key={song.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={() => activateItem({ kind: 'song', data: song })}
                          className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                            selected ? 'bg-[var(--hf-active)]' : 'hover:bg-[var(--hf-hover)]'
                          }`}
                        >
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-[var(--hf-border)] bg-[var(--hf-well)]">
                            <ArtworkImage
                              src={service.getCoverArtUrl(song.coverArt || song.id, 96)}
                              alt=""
                              fallbackIcon="music"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                              <Play className="ml-0.5 h-3.5 w-3.5 fill-current text-white" />
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13.5px] font-semibold text-[var(--hf-text)]">
                              {song.title}
                            </div>
                            <div className="truncate text-[11.5px] text-[var(--hf-text-muted)]">
                              {song.artist} · {song.album}
                            </div>
                          </div>
                          <span className="hifi-tabular text-[11.5px] text-[var(--hf-text-faint)]">
                            {formatDurationClock(song.duration)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            {hasResults && (
              <div className="flex items-center justify-between border-t border-[var(--hf-border)] px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    performSearch(query.trim());
                    handleClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors hover:bg-[var(--hf-hover)]"
                  style={{ color: 'var(--hf-accent)' }}
                >
                  <span>View all results</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <span className="text-[11px] text-[var(--hf-text-faint)]">
                  Enter to select
                </span>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
