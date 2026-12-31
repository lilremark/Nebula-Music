import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  ListMusic,
  ListPlus,
  Mic2,
  MoreHorizontal,
  Play,
  Plus,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import type { IAlbum, IArtist, IPlaylist, ISong, View } from '@/types';
import { ArtworkImage } from '@/components/ArtworkImage';
import { HiFiPlaylistImportModal } from './HiFiPlaylistImportModal';
import { Input } from '@/components/shadcn/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import { formatDurationClock } from './colorUtils';

const ITEMS_PER_PAGE = 60;

const TITLES: Partial<Record<View, string>> = {
  ALBUMS: 'Albums',
  SONGS: 'Songs',
  ARTISTS: 'Artists',
  PLAYLISTS: 'Playlists',
  LIKED_SONGS: 'Liked Songs',
  LIKED_ALBUMS: 'Liked Albums',
};

const SORT_OPTIONS = [
  { value: 'alphabeticalByName', label: 'A–Z' },
  { value: 'newest', label: 'Recently Added' },
  { value: 'recent', label: 'Recently Played' },
  { value: 'frequent', label: 'Most Played' },
  { value: 'byYear', label: 'By Year' },
  { value: 'random', label: 'Random' },
] as const;

export const HiFiLibraryView: React.FC = () => {
  const {
    currentView,
    viewData,
    setView,
    service,
    playSong,
    togglePlay,
    isPlaying,
    addToQueue,
    openPlaylistModal,
    playlists,
    createPlaylist,
    cachedArtists,
    fetchArtists,
    queue,
    currentSongIndex,
    toggleLike,
  } = useStore();

  const [items, setItems] = useState<any[]>([]);
  const [cachedList, setCachedList] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [sortType, setSortType] = useState('alphabeticalByName');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [genres, setGenres] = useState<string[]>([]);
  const [page, setPage] = useState(0);

  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [importOpen, setImportOpen] = useState(false);

  const storageKey = (view: string, kind: string) => `nebula_lib_${view}_${kind}`;

  useEffect(() => {
    setPage(0);
    setFilter('');
    setItems([]);
    setCachedList(null);
    const savedGenre = localStorage.getItem(storageKey(currentView, 'genre')) || '';
    const savedYear = localStorage.getItem(storageKey(currentView, 'year')) || '';
    let savedSort = localStorage.getItem(storageKey(currentView, 'sort')) || 'alphabeticalByName';
    if (currentView === 'ALBUMS' && viewData && typeof viewData === 'object' && viewData.sort) {
      savedSort = viewData.sort;
    }
    setSelectedGenre(savedGenre);
    setSelectedYear(savedYear);
    setSortType(savedSort);
  }, [currentView, viewData]);

  useEffect(() => {
    void service.getGenres().then(setGenres).catch(() => undefined);
  }, [service]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        if (currentView === 'PLAYLISTS') {
          if (active) setItems(playlists);
        } else if (currentView === 'ARTISTS') {
          if (cachedArtists.length > 0) {
            if (active) setCachedList(cachedArtists);
          } else {
            await fetchArtists();
          }
        } else if (currentView === 'ALBUMS') {
          let res: IAlbum[] = [];
          if (filter) {
            res = await service.searchAlbums(filter, ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);
          } else if (selectedGenre) {
            res = await service.getAlbumList('byGenre', ITEMS_PER_PAGE, page * ITEMS_PER_PAGE, {
              genre: selectedGenre,
            });
          } else if (selectedYear) {
            res = await service.getAlbumList('byYear', ITEMS_PER_PAGE, page * ITEMS_PER_PAGE, {
              fromYear: selectedYear,
              toYear: selectedYear,
            });
          } else {
            res = await service.getAlbumList(sortType, ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);
          }
          if (active) {
            setItems(res);
            setCachedList(null);
          }
        } else if (currentView === 'SONGS') {
          const queryParts = [filter, selectedGenre, selectedYear].filter(Boolean);
          const res = await service.searchSongs(
            queryParts.join(' '),
            ITEMS_PER_PAGE,
            page * ITEMS_PER_PAGE
          );
          if (active) {
            setItems(res);
            setCachedList(null);
          }
        } else if (currentView === 'LIKED_SONGS' || currentView === 'LIKED_ALBUMS') {
          const res = await service.getStarred();
          if (active) {
            setCachedList(currentView === 'LIKED_SONGS' ? res.songs : res.albums);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [
    currentView,
    service,
    playlists,
    page,
    filter,
    selectedGenre,
    selectedYear,
    sortType,
    cachedArtists,
    fetchArtists,
  ]);

  const displayItems = useMemo(() => {
    if (currentView === 'PLAYLISTS') {
      const q = filter.trim().toLowerCase();
      return q ? items.filter((p: IPlaylist) => p.name.toLowerCase().includes(q)) : items;
    }
    const clientSide =
      currentView === 'ARTISTS' ||
      currentView === 'LIKED_SONGS' ||
      currentView === 'LIKED_ALBUMS';
    if (clientSide && cachedList) {
      const q = filter.trim().toLowerCase();
      const filtered = q
        ? cachedList.filter((item) => {
            const title = (item.title || item.name || '').toLowerCase();
            const artist = (item.artist || '').toLowerCase();
            return title.includes(q) || artist.includes(q);
          })
        : cachedList;
      return filtered.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);
    }
    return items;
  }, [currentView, items, cachedList, filter, page]);

  const currentPlayingSong = queue[currentSongIndex];
  const isSongView = currentView === 'SONGS' || currentView === 'LIKED_SONGS';
  const isAlbumView = currentView === 'ALBUMS' || currentView === 'LIKED_ALBUMS';

  const handleSortChange = (val: string) => {
    setSortType(val);
    setPage(0);
    localStorage.setItem(storageKey(currentView, 'sort'), val);
  };

  const handleGenreChange = (val: string) => {
    setSelectedGenre(val);
    setPage(0);
    localStorage.setItem(storageKey(currentView, 'genre'), val);
  };

  const handleYearChange = (val: string) => {
    setSelectedYear(val);
    setPage(0);
    localStorage.setItem(storageKey(currentView, 'year'), val);
  };

  const resetFilters = () => {
    setFilter('');
    handleGenreChange('');
    handleYearChange('');
    handleSortChange('alphabeticalByName');
  };

  const hasFilters = Boolean(filter || selectedGenre || selectedYear);
  const canGoNext = cachedList
    ? (page + 1) * ITEMS_PER_PAGE < cachedList.length
    : displayItems.length >= ITEMS_PER_PAGE;

  const commitNewPlaylist = () => {
    const trimmed = newPlaylistName.trim();
    if (trimmed) createPlaylist(trimmed);
    setNewPlaylistName('');
    setCreatingPlaylist(false);
  };

  return (
    <div className="px-7 pb-36 pt-4">
      {/* Clean Header & Controls */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <h1 className="hifi-font-display text-[30px] font-bold leading-tight text-[var(--hf-text)]">
            {TITLES[currentView] || 'Library'}
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--hf-text-muted)]">
            {loading
              ? 'Loading collection…'
              : `${cachedList ? cachedList.length : displayItems.length} ${
                  isSongView
                    ? 'tracks'
                    : isAlbumView
                      ? 'albums'
                      : currentView === 'ARTISTS'
                        ? 'artists'
                        : 'playlists'
                }`}
          </p>
        </div>

        {/* Right Controls Cluster */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Play / Shuffle for Song Views */}
          {isSongView && displayItems.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => playSong(displayItems[0] as ISong, displayItems as ISong[])}
                className="hifi-cta-primary !h-8 !px-4 !text-[12.5px]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Play</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const shuffled = [...(displayItems as ISong[])].sort(() => Math.random() - 0.5);
                  if (shuffled[0]) playSong(shuffled[0], shuffled);
                }}
                className="hifi-cta-secondary !h-8 !px-3.5 !text-[12.5px]"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>Shuffle</span>
              </button>
            </>
          )}

          {/* Playlists Create & Import */}
          {currentView === 'PLAYLISTS' && (
            <>
              <button
                type="button"
                onClick={() => setCreatingPlaylist((v) => !v)}
                className="hifi-cta-primary !h-8 !px-3.5 !text-[12.5px]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Playlist</span>
              </button>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="hifi-cta-secondary !h-8 !px-3.5 !text-[12.5px]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Import</span>
              </button>
            </>
          )}

          {/* Inline Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hf-text-muted)]" />
            <Input
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
              placeholder="Filter…"
              className="h-8 w-44 rounded-lg border-[var(--hf-border)] bg-[var(--hf-well)] pl-8 pr-7 text-[12.5px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]"
                aria-label="Clear filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Sort dropdown for Albums */}
          {currentView === 'ALBUMS' && !filter && !selectedGenre && !selectedYear && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--hf-border)] bg-[var(--hf-well)] px-3 text-[12px] font-medium text-[var(--hf-text)] hover:border-[var(--hf-border-strong)]"
                >
                  <ArrowDownUp className="h-3.5 w-3.5 opacity-70" />
                  <span>
                    {SORT_OPTIONS.find((o) => o.value === sortType)?.label || 'Sort'}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="hifi-popover w-44">
                {SORT_OPTIONS.map((opt) => (
                  <DropdownMenuItem
                    key={opt.value}
                    onClick={() => handleSortChange(opt.value)}
                    className="flex items-center justify-between focus:bg-[var(--hf-hover)]"
                  >
                    <span>{opt.label}</span>
                    {sortType === opt.value && (
                      <Check className="h-3.5 w-3.5" style={{ color: 'var(--hf-accent)' }} />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Genre Filter for Albums & Songs */}
          {(currentView === 'ALBUMS' || currentView === 'SONGS') && genres.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-8 max-w-[140px] items-center gap-1.5 rounded-lg border border-[var(--hf-border)] bg-[var(--hf-well)] px-3 text-[12px] font-medium text-[var(--hf-text)] hover:border-[var(--hf-border-strong)]"
                >
                  <span className="truncate">{selectedGenre || 'All Genres'}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="hifi-popover max-h-72 w-48 overflow-y-auto">
                <DropdownMenuItem
                  onClick={() => handleGenreChange('')}
                  className="focus:bg-[var(--hf-hover)]"
                >
                  All Genres
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-[var(--hf-border)]" />
                {genres.slice(0, 60).map((g) => (
                  <DropdownMenuItem
                    key={g}
                    onClick={() => handleGenreChange(g)}
                    className="flex items-center justify-between focus:bg-[var(--hf-hover)]"
                  >
                    <span className="truncate">{g}</span>
                    {selectedGenre === g && (
                      <Check className="h-3.5 w-3.5" style={{ color: 'var(--hf-accent)' }} />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Year Input for Albums */}
          {currentView === 'ALBUMS' && (
            <Input
              value={selectedYear}
              onChange={(e) => handleYearChange(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
              placeholder="Year"
              aria-label="Filter by year"
              className="h-8 w-20 rounded-lg border-[var(--hf-border)] bg-[var(--hf-well)] text-center text-[12px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
            />
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--hf-border)] bg-[var(--hf-well)] text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
              title="Reset filters"
              aria-label="Reset filters"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline New Playlist Drawer */}
      {creatingPlaylist && currentView === 'PLAYLISTS' && (
        <div className="hifi-well mb-5 flex items-center gap-2.5 p-3">
          <Input
            autoFocus
            value={newPlaylistName}
            onChange={(e) => setNewPlaylistName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitNewPlaylist();
              if (e.key === 'Escape') setCreatingPlaylist(false);
            }}
            placeholder="Playlist name…"
            className="h-9 flex-1 border-[var(--hf-border)] bg-[var(--hf-stage)] text-sm text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
          />
          <button type="button" onClick={commitNewPlaylist} className="hifi-cta-primary !h-9">
            Create
          </button>
          <button
            type="button"
            onClick={() => setCreatingPlaylist(false)}
            className="hifi-cta-secondary !h-9"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        isSongView ? (
          <div className="space-y-2">
            {Array.from({ length: 10 }, (_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-[var(--hf-hover)]" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 15 }, (_, i) => (
              <div key={i} className="space-y-2.5 p-2">
                <div className="aspect-square animate-pulse rounded-[10px] bg-[var(--hf-hover)]" />
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-[var(--hf-active)]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--hf-hover)]" />
              </div>
            ))}
          </div>
        )
      ) : displayItems.length === 0 ? (
        <div className="hifi-well mt-6 flex flex-col items-center p-12 text-center">
          <p className="text-[15px] font-semibold text-[var(--hf-text)]">Nothing matches here</p>
          <p className="mt-1 text-[13px] text-[var(--hf-text-muted)]">
            {hasFilters ? 'Try clearing your active search or filters.' : 'Your collection is empty.'}
          </p>
          {hasFilters && (
            <button type="button" onClick={resetFilters} className="hifi-cta-secondary mt-4">
              Clear Filters
            </button>
          )}
        </div>
      ) : isAlbumView ? (
        /* ALBUMS & LIKED ALBUMS — Borderless Sleeve Grid (pure CSS for 60fps large catalogs) */
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {(displayItems as IAlbum[]).map((album) => (
            <button
              key={album.id}
              type="button"
              onClick={() => setView('ALBUM_DETAIL', album.id)}
              className="hifi-sleeve-clean group text-left active:scale-[0.98]"
            >
              <div className="relative mb-2.5 aspect-square overflow-hidden rounded-[10px] bg-[var(--hf-well)] shadow-[0_12px_26px_rgba(0,0,0,0.22)]">
                <ArtworkImage
                  src={service.getCoverArtUrl(album.coverArt || album.id, 420)}
                  alt={album.name}
                  fallbackIcon="disc"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  loading="lazy"
                />
                <span
                  className="absolute bottom-2.5 right-2.5 flex h-9 w-9 translate-y-1.5 items-center justify-center rounded-full opacity-0 shadow-xl transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                  style={{
                    backgroundColor: 'var(--hf-accent)',
                    color: 'var(--hf-accent-ink)',
                  }}
                >
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                </span>
              </div>
              <div className="truncate text-[13.5px] font-semibold text-[var(--hf-text)]">
                {album.name}
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2 text-[12px] text-[var(--hf-text-muted)]">
                <span className="truncate">{album.artist}</span>
                {album.year && (
                  <span className="hifi-tabular shrink-0 text-[11px] text-[var(--hf-text-faint)]">
                    {album.year}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      ) : isSongView ? (
        /* SONGS & LIKED SONGS — Clean Tabular Track Ledger */
        <div>
          <div className="mb-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-[var(--hf-border)] px-3 pb-2 text-[11px] font-medium text-[var(--hf-text-faint)]">
            <span>Track</span>
            <div className="hidden grid-cols-[72px_64px_50px_34px] items-center gap-[10px] text-right sm:grid">
              <span>Format</span>
              <span>Bitrate</span>
              <span>Time</span>
              <span />
            </div>
          </div>
          <div className="space-y-0.5">
            {(displayItems as ISong[]).map((song, idx) => {
              const isCurrent = currentPlayingSong?.id === song.id;
              return (
                <div
                  key={`${song.id}-${idx}`}
                  role="button"
                  tabIndex={0}
                  data-playing={isCurrent}
                  className="hifi-track-row group"
                  onClick={() =>
                    isCurrent ? togglePlay() : playSong(song, displayItems as ISong[])
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (isCurrent) togglePlay();
                      else playSong(song, displayItems as ISong[]);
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
                          {page * ITEMS_PER_PAGE + idx + 1}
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
                          onClick={() => playSong(song, displayItems as ISong[])}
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
                        {song.albumId && (
                          <DropdownMenuItem
                            className="focus:bg-[var(--hf-hover)]"
                            onClick={() => setView('ALBUM_DETAIL', song.albumId)}
                          >
                            Go to Album
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator className="bg-[var(--hf-border)]" />
                        <DropdownMenuItem
                          className="focus:bg-[var(--hf-hover)]"
                          onClick={() => toggleLike(song)}
                        >
                          <Heart className="mr-2 h-3.5 w-3.5" />
                          {song.starred ? 'Remove Like' : 'Like Song'}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : currentView === 'ARTISTS' ? (
        /* ARTISTS — Clean Circular Portrait Grid */
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {(displayItems as IArtist[]).map((artist) => (
            <button
              key={artist.id}
              type="button"
              onClick={() => setView('ARTIST_DETAIL', artist.id)}
              className="hifi-sleeve-clean group flex flex-col items-center text-center active:scale-[0.98]"
            >
              <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-full border border-[var(--hf-border)] bg-[var(--hf-well)] shadow-[0_12px_26px_rgba(0,0,0,0.22)]">
                {artist.coverArt || artist.largeImageUrl ? (
                  <ArtworkImage
                    src={
                      artist.coverArt
                        ? service.getCoverArtUrl(artist.coverArt, 360)
                        : artist.largeImageUrl
                    }
                    alt={artist.name}
                    fallbackIcon="artist"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--hf-text-faint)]">
                    <Mic2 className="h-10 w-10" />
                  </div>
                )}
              </div>
              <div className="w-full truncate text-[13.5px] font-semibold text-[var(--hf-text)]">
                {artist.name}
              </div>
              {artist.albumCount !== undefined && (
                <div className="mt-0.5 text-[11.5px] text-[var(--hf-text-muted)]">
                  {artist.albumCount} {artist.albumCount === 1 ? 'album' : 'albums'}
                </div>
              )}
            </button>
          ))}
        </div>
      ) : (
        /* PLAYLISTS — Clean Sleeve Grid */
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {(displayItems as IPlaylist[]).map((playlist) => (
            <button
              key={playlist.id}
              type="button"
              onClick={() => setView('PLAYLIST_DETAIL', playlist.id)}
              className="hifi-sleeve-clean group text-left active:scale-[0.98]"
            >
              <div className="relative mb-2.5 aspect-square overflow-hidden rounded-[10px] bg-[var(--hf-well)] shadow-[0_12px_26px_rgba(0,0,0,0.22)]">
                {playlist.coverArt ? (
                  <ArtworkImage
                    src={service.getCoverArtUrl(playlist.coverArt, 400)}
                    alt={playlist.name}
                    fallbackIcon="playlist"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--hf-text-faint)]">
                    <ListMusic className="h-10 w-10" />
                  </div>
                )}
                <span
                  className="absolute bottom-2.5 right-2.5 flex h-9 w-9 translate-y-1.5 items-center justify-center rounded-full opacity-0 shadow-xl transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
                  style={{
                    backgroundColor: 'var(--hf-accent)',
                    color: 'var(--hf-accent-ink)',
                  }}
                >
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                </span>
              </div>
              <div className="truncate text-[13.5px] font-semibold text-[var(--hf-text)]">
                {playlist.name}
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--hf-text-muted)]">
                {playlist.songCount} {playlist.songCount === 1 ? 'track' : 'tracks'}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Pagination */}
      {!loading && (page > 0 || canGoNext) && (
        <div className="mt-8 flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="hifi-cta-secondary !h-8 !px-3.5 !text-[12px] disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Previous</span>
          </button>
          <span className="hifi-tabular text-[12px] text-[var(--hf-text-muted)]">Page {page + 1}</span>
          <button
            type="button"
            disabled={!canGoNext}
            onClick={() => setPage((p) => p + 1)}
            className="hifi-cta-secondary !h-8 !px-3.5 !text-[12px] disabled:opacity-30"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {importOpen && <HiFiPlaylistImportModal onClose={() => setImportOpen(false)} />}
    </div>
  );
};
