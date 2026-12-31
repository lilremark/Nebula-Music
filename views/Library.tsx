import React, { useEffect, useState, useMemo, useRef, useLayoutEffect } from 'react';
import { useStore } from '../context/Store';
import { IAlbum, ISong, IArtist, View } from '../types';
import { Play, Music, Mic2, MoreVertical, Plus, ListPlus, Search, Disc, ChevronLeft, ChevronRight, ArrowUp, Filter, X, Calendar, Tag, ArrowDownUp, ChevronDown, Heart, ListMusic, Download } from 'lucide-react';
import { CustomDropdown } from '../components/CustomDropdown';
import { ArtworkImage } from '../components/ArtworkImage';
import { PlaylistImportModal } from '../components/PlaylistImportModal';

const ITEMS_PER_PAGE = 60;

const YearPicker: React.FC<{ value: string, onChange: (val: string) => void }> = ({ value, onChange }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [viewYear, setViewYear] = useState(new Date().getFullYear());
    const pickerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({ top: '100%', left: 0, marginTop: '0.5rem' });

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (value && !isNaN(parseInt(value))) {
            setViewYear(parseInt(value));
        }
    }, [value]);

    useLayoutEffect(() => {
        if (isOpen && pickerRef.current) {
            const rect = pickerRef.current.getBoundingClientRect();
            // Simple flip logic
            const style: React.CSSProperties = { top: '100%', left: 0, marginTop: '8px' };
            if (rect.bottom + 250 > window.innerHeight) {
                style.top = 'auto';
                style.bottom = '100%';
                style.marginTop = '0';
                style.marginBottom = '8px';
            }
            if (rect.left + 240 > window.innerWidth) {
                style.left = 'auto';
                style.right = 0;
            }
            setDropdownStyle(style);
        }
    }, [isOpen]);

    const currentYear = new Date().getFullYear();
    const startYear = Math.floor(viewYear / 12) * 12;
    const years = Array.from({ length: 12 }, (_, i) => startYear + i);

    return (
        <div data-nebula-year-picker className="relative" ref={pickerRef}>
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none" />
            <input
                ref={inputRef}
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onFocus={() => setIsOpen(true)}
                aria-label="Filter by year"
                placeholder="Year"
                className="w-full pl-10 pr-8 text-sm transition-all"
            />
            <button
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-900 z-10 dark:hover:text-white"
                onClick={() => {
                    if (!isOpen) inputRef.current?.focus();
                    setIsOpen(!isOpen);
                }}
                aria-label="Toggle year picker"
            >
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            {isOpen && (
                <div
                    data-nebula-year-picker-menu
                    className="absolute w-64 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-white/10 rounded-2xl shadow-float-3 z-50 overflow-hidden animate-scale-in"
                    style={dropdownStyle}
                >
                    <div className="flex items-center justify-between p-3 bg-neutral-100 dark:bg-white/5 border-b border-neutral-200 dark:border-white/5">
                        <button onClick={(e) => { e.preventDefault(); setViewYear(y => y - 12); }} className="p-1.5 hover:bg-neutral-200 rounded-lg text-neutral-600 hover:text-neutral-900 transition dark:hover:bg-white/10 dark:text-neutral-400 dark:hover:text-white" aria-label="Previous 12 years"><ChevronLeft className="w-4 h-4" /></button>
                        <span className="text-sm font-bold text-neutral-900 dark:text-white">{startYear} - {startYear + 11}</span>
                        <button onClick={(e) => { e.preventDefault(); setViewYear(y => y + 12); }} className="p-1.5 hover:bg-neutral-200 rounded-lg text-neutral-600 hover:text-neutral-900 transition dark:hover:bg-white/10 dark:text-neutral-400 dark:hover:text-white" aria-label="Next 12 years"><ChevronRight className="w-4 h-4" /></button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 p-3">
                        {years.map(y => (
                            <button
                                key={y}
                                onClick={() => { onChange(y.toString()); setIsOpen(false); }}
                                disabled={y > currentYear + 5}
                                className={`py-3 rounded-xl text-xs font-bold transition-all ${y === parseInt(value) ? 'bg-primary text-black shadow-glow-sm' : 'text-neutral-600 hover:bg-neutral-200 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white'} ${y > currentYear + 5 ? 'opacity-20 cursor-not-allowed' : ''}`}
                            >
                                {y}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

const LIBRARY_TITLES: Partial<Record<View, string>> = {
    ARTISTS: 'Artists',
    ALBUMS: 'Albums',
    SONGS: 'Songs',
    PLAYLISTS: 'Playlists',
    LIKED_SONGS: 'Liked Songs',
    LIKED_ALBUMS: 'Liked Albums',
};

const pluralize = (count: number | undefined, singular: string) => {
    const n = count ?? 0;
    return `${n} ${n === 1 ? singular : `${singular}s`}`;
};

/**
 * Title on the left, one right-aligned controls cluster on the same row. The
 * header is positioned with its own z-index so filter menus always paint above
 * the collection grid below it (see next-ui.css).
 */
const ViewHeader = ({ currentView, children }: { currentView: View, children?: React.ReactNode }) => (
    <div data-nebula-view-header className="nebula-page-header">
        {/* On phones the library tabs act as the heading. */}
        <h1 className="nebula-page-title hidden md:block">
            {LIBRARY_TITLES[currentView] ?? currentView.toLowerCase()}
        </h1>
        {children}
    </div>
);

const MobileLibraryTabs = () => {
    const { currentView, setView } = useStore();
    const tabs = [
        { id: 'ALBUMS', label: 'Albums', icon: Disc },
        { id: 'PLAYLISTS', label: 'Playlists', icon: ListMusic },
        { id: 'ARTISTS', label: 'Artists', icon: Mic2 },
        { id: 'SONGS', label: 'Songs', icon: Music },
        { id: 'LIKED_SONGS', label: 'Liked', icon: Heart },
    ];

    return (
        <div data-nebula-library-tabs className="md:hidden w-full overflow-x-auto pb-6 -mx-4 px-4 scrollbar-hide">
            <div className="flex items-center gap-2">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setView(tab.id as any)}
                        className={`flex items-center px-5 py-2.5 rounded-full text-sm font-bold whitespace-nowrap border transition-all shadow-xs ${currentView === tab.id
                            ? 'bg-white text-black border-white shadow-glow-sm'
                            : 'bg-neutral-800/80 text-neutral-400 border-white/5 backdrop-blur-md'
                            }`}
                    >
                        <tab.icon className={`w-4 h-4 mr-2 ${currentView === tab.id ? 'text-black' : ''}`} />
                        {tab.label}
                    </button>
                ))}
            </div>
        </div>
    );
};

const FilterBar: React.FC<{
    currentView: View;
    filter: string;
    setFilter: (val: string) => void;
    setPage: (val: number) => void;
    sortType: string;
    setSortType: (val: string) => void;
    selectedGenre: string;
    setSelectedGenre: (val: string) => void;
    selectedYear: string;
    setSelectedYear: (val: string) => void;
    genres: string[];
    resetFilters: () => void;
    /** Extra view action rendered as the last control of the cluster (Playlists "New"). */
    trailing?: React.ReactNode;
}> = ({ currentView, filter, setFilter, setPage, sortType, setSortType, selectedGenre, setSelectedGenre, selectedYear, setSelectedYear, genres, resetFilters, trailing }) => (
    <div data-nebula-library-filters className="flex items-center gap-2">
        {/* Text Search */}
        <div data-nebula-library-search className="relative group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 group-focus-within:text-neutral-900 transition-colors dark:group-focus-within:text-white pointer-events-none" />
            <input
                type="text"
                value={filter}
                onChange={(e) => { setFilter(e.target.value); setPage(0); }}
                aria-label="Search collection"
                placeholder="Search collection..."
                className="w-full pl-10 pr-8 text-sm transition-all"
            />
            {filter && (
                <button onClick={() => setFilter('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-900 p-1 rounded-full hover:bg-neutral-200 transition dark:hover:text-white dark:hover:bg-white/10" aria-label="Clear search">
                    <X className="w-3.5 h-3.5" />
                </button>
            )}
        </div>

        {/* Sorting */}
        {currentView === 'ALBUMS' && !filter && !selectedGenre && !selectedYear && (
            <CustomDropdown
                value={sortType}
                onChange={(val) => { setSortType(val); setPage(0); }}
                options={[
                    { value: 'alphabeticalByName', label: 'A-Z' },
                    { value: 'newest', label: 'Recently Added' },
                    { value: 'recent', label: 'Recently Played' },
                    { value: 'frequent', label: 'Most Played' },
                    { value: 'random', label: 'Random' },
                    { value: 'byYear', label: 'By Year' }
                ]}
                icon={<ArrowDownUp className="w-4 h-4" />}
                ariaLabel="Sort albums"
                clearable={false}
            />
        )}

        {/* Advanced Filters */}
        {(currentView === 'ALBUMS' || currentView === 'SONGS') && (
            <>
                <CustomDropdown
                    value={selectedGenre}
                    onChange={(val) => { setSelectedGenre(val); setPage(0); }}
                    options={[
                        { value: '', label: 'All Genres' },
                        ...genres.map(g => ({ value: g, label: g }))
                    ]}
                    placeholder="All Genres"
                    icon={<Tag className="w-4 h-4" />}
                    ariaLabel="Filter by genre"
                />

                <YearPicker value={selectedYear} onChange={(val) => { setSelectedYear(val); setPage(0); }} />

                {(selectedGenre || selectedYear) && (
                    <button
                        type="button"
                        onClick={resetFilters}
                        data-nebula-library-clear
                        title="Clear Filters"
                        aria-label="Clear filters"
                    >
                        <X className="w-4 h-4" />
                    </button>
                )}
            </>
        )}
        {trailing}
    </div>
);

export const LibraryView: React.FC = () => {
    const { currentView, setView, viewData, service, playSong, openPlaylistModal, playlists, createPlaylist, cachedArtists, fetchArtists, queue, currentSongIndex, toggleLike } = useStore();
    const [items, setItems] = useState<any[]>([]);
    const [newPlName, setNewPlName] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    // Filters
    const [filter, setFilter] = useState('');
    const [selectedGenre, setSelectedGenre] = useState('');
    const [selectedYear, setSelectedYear] = useState('');
    const [genres, setGenres] = useState<string[]>([]);
    const [sortType, setSortType] = useState<string>('alphabeticalByName');

    // Pagination
    const [page, setPage] = useState(0);
    const [allItemsCached, setAllItemsCached] = useState<any[] | null>(null);

    const getStorageKey = (view: string, type: string) => `nebula_lib_${view}_${type}`;

    useEffect(() => {
        setPage(0); setFilter(''); setItems([]); setAllItemsCached(null);
        const savedGenre = localStorage.getItem(getStorageKey(currentView, 'genre')) || '';
        const savedYear = localStorage.getItem(getStorageKey(currentView, 'year')) || '';
        let savedSort = localStorage.getItem(getStorageKey(currentView, 'sort')) || 'alphabeticalByName';
        if (currentView === 'ALBUMS' && viewData && typeof viewData === 'object' && viewData.sort) savedSort = viewData.sort;
        setSelectedGenre(savedGenre); setSelectedYear(savedYear); setSortType(savedSort);
    }, [currentView, viewData]);

    const handleSetSortType = (val: string) => { setSortType(val); localStorage.setItem(getStorageKey(currentView, 'sort'), val); };
    const handleSetSelectedGenre = (val: string) => { setSelectedGenre(val); localStorage.setItem(getStorageKey(currentView, 'genre'), val); };
    const handleSetSelectedYear = (val: string) => { setSelectedYear(val); localStorage.setItem(getStorageKey(currentView, 'year'), val); };
    const resetFilters = () => { setFilter(''); handleSetSelectedGenre(''); handleSetSelectedYear(''); handleSetSortType('alphabeticalByName'); setPage(0); };

    useEffect(() => { service.getGenres().then(setGenres); }, [service]);

    useEffect(() => {
        let isActive = true;
        const load = async () => {
            setIsLoading(true);
            if (currentView === 'PLAYLISTS') {
                if (isActive) setItems(playlists);
            } else if (currentView === 'ARTISTS') {
                if (cachedArtists.length > 0) { if (isActive) setAllItemsCached(cachedArtists); }
                else { await fetchArtists(); }
            } else if (currentView === 'ALBUMS') {
                let res = [];
                if (filter) res = await service.searchAlbums(filter, ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);
                else if (selectedGenre) res = await service.getAlbumList('byGenre', ITEMS_PER_PAGE, page * ITEMS_PER_PAGE, { genre: selectedGenre });
                else if (selectedYear) res = await service.getAlbumList('byYear', ITEMS_PER_PAGE, page * ITEMS_PER_PAGE, { fromYear: selectedYear, toYear: selectedYear });
                else {
                    res = await service.getAlbumList(sortType, ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);
                    if (isActive) { setItems(res); setAllItemsCached(null); }
                }
                if (isActive && (filter || selectedGenre || selectedYear)) setItems(res);
            } else if (currentView === 'SONGS') {
                let queryParts = []; if (filter) queryParts.push(filter); if (selectedGenre) queryParts.push(selectedGenre); if (selectedYear) queryParts.push(selectedYear);
                const res = await service.searchSongs(queryParts.join(' '), ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);
                if (isActive) { setItems(res); setAllItemsCached(null); }
            } else if (currentView === 'LIKED_SONGS' || currentView === 'LIKED_ALBUMS') {
                const res = await service.getStarred();
                if (isActive) setAllItemsCached(currentView === 'LIKED_SONGS' ? res.songs : res.albums);
            }
            if (isActive) setIsLoading(false);
        };
        load();
        return () => { isActive = false; };
    }, [currentView, service, playlists, page, filter, selectedGenre, selectedYear, sortType, cachedArtists, fetchArtists]);

    const displayItems = useMemo(() => {
        if (currentView === 'PLAYLISTS') return !filter ? items : items.filter(p => p.name.toLowerCase().includes(filter.toLowerCase()));
        const isClientSideView = currentView === 'ARTISTS' || currentView === 'LIKED_SONGS' || currentView === 'LIKED_ALBUMS';
        if (isClientSideView && allItemsCached) {
            let filtered = allItemsCached;
            if (filter) {
                const q = filter.toLowerCase();
                filtered = allItemsCached.filter(item => {
                    if (currentView === 'ARTISTS') return item.name.toLowerCase().includes(q);
                    const title = item.title || item.name || '';
                    const artist = item.artist || '';
                    return title.toLowerCase().includes(q) || artist.toLowerCase().includes(q);
                });
                return filtered;
            }
            return filtered.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);
        }
        return items;
    }, [items, filter, currentView, allItemsCached, page, playlists]);

    const PaginationControls = () => (
        <div className="flex justify-center items-center space-x-2 my-8">
            <button
                onClick={() => { setPage(p => p - 1); document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' }); }}
                disabled={page === 0}
                className="flex items-center px-6 py-2.5 rounded-full bg-neutral-100 hover:bg-neutral-200 disabled:opacity-30 disabled:cursor-not-allowed transition border border-neutral-200 font-bold text-sm text-neutral-700 dark:bg-white/5 dark:hover:bg-white/10 dark:border-white/5 dark:text-white"
            >
                <ChevronLeft className="w-4 h-4 mr-2" /> Prev
            </button>

            <div className="px-6 font-mono text-sm text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-black/20 rounded-full py-2.5 border border-neutral-200 dark:border-white/5 mx-2">
                Page <span className="text-neutral-900 dark:text-white font-bold">{page + 1}</span>
            </div>

            <button
                onClick={() => { setPage(p => p + 1); document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' }); }}
                disabled={displayItems.length < ITEMS_PER_PAGE}
                className="flex items-center px-6 py-2.5 rounded-full bg-neutral-100 hover:bg-neutral-200 disabled:opacity-30 disabled:cursor-not-allowed transition border border-neutral-200 font-bold text-sm text-neutral-700 dark:bg-white/5 dark:hover:bg-white/10 dark:border-white/5 dark:text-white"
            >
                Next <ChevronRight className="w-4 h-4 ml-2" />
            </button>
        </div>
    );

    const isClientSideView = currentView === 'ARTISTS' || currentView === 'LIKED_SONGS' || currentView === 'LIKED_ALBUMS';
    const shouldShowPagination = (!isClientSideView && currentView !== 'PLAYLISTS' && (displayItems.length > 0 || page > 0)) || (isClientSideView && !filter && (allItemsCached?.length || 0) > ITEMS_PER_PAGE);
    const isSongView = currentView === 'SONGS' || currentView === 'LIKED_SONGS';

    return (
        <div data-nebula-view="library" data-nebula-library={currentView.toLowerCase()} className="nebula-page pb-12 min-h-full flex flex-col animate-fade-in">
            <MobileLibraryTabs />

            <ViewHeader currentView={currentView}>
                <FilterBar
                    currentView={currentView} filter={filter} setFilter={setFilter} setPage={setPage} sortType={sortType} setSortType={handleSetSortType} selectedGenre={selectedGenre} setSelectedGenre={handleSetSelectedGenre} selectedYear={selectedYear} setSelectedYear={handleSetSelectedYear} genres={genres} resetFilters={resetFilters}
                    trailing={currentView === 'PLAYLISTS' && (isCreating ? (
                        <div data-nebula-library-new-form className="flex items-center overflow-hidden">
                            <input autoFocus aria-label="Playlist name" className="bg-transparent px-3 text-sm focus:outline-hidden w-40" placeholder="Playlist Name" value={newPlName} onChange={(e) => setNewPlName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newPlName.trim()) { createPlaylist(newPlName); setNewPlName(''); setIsCreating(false); } else if (e.key === 'Escape') setIsCreating(false); }} />
                            <button type="button" onClick={() => setIsCreating(false)} aria-label="Cancel create playlist"><X className="w-4 h-4" /></button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2">
                            <button type="button" data-nebula-library-import onClick={() => setIsImportOpen(true)} className="nebula-header-action" data-variant="quiet">
                                <Download className="w-4 h-4" aria-hidden="true" /> Import
                            </button>
                            <button type="button" data-nebula-library-new onClick={() => setIsCreating(true)} className="nebula-header-action">
                                <Plus className="w-4 h-4" aria-hidden="true" /> New
                            </button>
                        </div>
                    ))}
                />
            </ViewHeader>

            {shouldShowPagination && page > 0 && <PaginationControls />}

            {isLoading && !displayItems.length ? (
                <div className="flex flex-col items-center justify-center h-64 text-neutral-500">
                    <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mb-6"></div>
                    <p className="font-medium animate-pulse">Loading collection...</p>
                </div>
            ) : (
                <>
                    {isSongView ? (
                        <div data-nebula-track-ledger data-nebula-track-list className="nebula-song-list">
                            {displayItems.map((song: ISong, idx) => <div key={song.id} data-nebula-track-row data-active={queue[currentSongIndex]?.id === song.id} className="nebula-song-row group">
                                <button type="button" data-nebula-track-play aria-label={`Play ${song.title}`} onClick={() => playSong(song, displayItems as ISong[])} className="nebula-song-play">
                                    <span>{page * ITEMS_PER_PAGE + idx + 1}</span><Play size={18} fill="currentColor" />
                                </button>
                                <ArtworkImage src={service.getCoverArtUrl(song.coverArt || song.id, 80)} alt="" loading="lazy" fallbackIcon="music" className="nebula-song-art" />
                                <div className="nebula-song-copy">
                                    <button type="button" data-nebula-track-title onClick={() => playSong(song, displayItems as ISong[])} title={song.title}>{song.title}</button>
                                    <div><button type="button" disabled={!song.artistId} onClick={() => song.artistId && setView('ARTIST_DETAIL', song.artistId)}>{song.artist}</button>
                                        {song.album && <><span> · </span><button type="button" disabled={!song.albumId} onClick={() => song.albumId && setView('ALBUM_DETAIL', song.albumId)}>{song.album}</button></>}</div>
                                </div>
                                <span data-nebula-track-duration>{Math.floor(song.duration / 60)}:{String(Math.floor(song.duration % 60)).padStart(2, '0')}</span>
                                <div data-nebula-track-actions className="nebula-song-actions">
                                    {song.suffix && <span data-nebula-track-quality>{song.suffix.toUpperCase()}</span>}
                                    <button type="button" aria-label={song.starred ? 'Unlike song' : 'Like song'} aria-pressed={!!song.starred} onClick={() => {
                                        toggleLike(song);
                                        if (currentView === 'LIKED_SONGS') setAllItemsCached(previous => previous?.filter(item => item.id !== song.id) || null);
                                        setItems(previous => previous.map(item => item.id === song.id ? { ...item, starred: !song.starred } : item));
                                    }}><Heart size={18} fill={song.starred ? 'currentColor' : 'none'} /></button>
                                    <button type="button" aria-label="Add to playlist" onClick={() => openPlaylistModal(song)}><ListPlus size={18} /></button>
                                </div>
                            </div>)}
                        </div>
                    ) : (
                        <div data-nebula-collection-grid className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6 content-start">
                            {displayItems.map((item: any, i) => (
                                <div
                                    key={item.id}
                                    data-nebula-collection-card
                                    className="group cursor-pointer bg-transparent min-w-0"
                                    onClick={() => {
                                        if (currentView === 'ARTISTS') setView('ARTIST_DETAIL', item.id);
                                        else if (currentView === 'ALBUMS' || currentView === 'LIKED_ALBUMS') setView('ALBUM_DETAIL', item.id);
                                        else if (currentView === 'PLAYLISTS') setView('PLAYLIST_DETAIL', item.id);
                                    }}
                                >
                                    <div className={`aspect-square overflow-hidden isolate mb-3 relative shadow-lg bg-neutral-200 dark:bg-neutral-900 ${currentView === 'ARTISTS' ? 'rounded-full' : 'rounded-lg'}`}>
                                        <ArtworkImage
                                            src={currentView === 'ARTISTS' ? (item.coverArt ? service.getCoverArtUrl(item.coverArt, 400) : '') : service.getCoverArtUrl(item.coverArt || item.id, 400)}
                                            alt={item.name}
                                            fallbackIcon={currentView === 'ARTISTS' ? 'artist' : currentView === 'PLAYLISTS' ? 'playlist' : 'disc'}
                                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                            loading="lazy"
                                        />
                                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center">
                                            {currentView === 'ARTISTS' ? <span className="px-3 py-1.5 bg-white text-black rounded text-[10px] font-bold uppercase tracking-wide opacity-0 group-hover:opacity-100 transition-opacity">View</span> : (
                                                <div className="w-12 h-12 bg-white text-black rounded-lg shadow-xl flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all"><Play className="w-5 h-5 fill-current ml-0.5" /></div>
                                            )}
                                        </div>
                                    </div>
                                    <div className={currentView === 'ARTISTS' ? 'text-center' : ''}>
                                        <h3 className="font-semibold text-neutral-900 dark:text-white truncate text-sm mb-1">{item.name}</h3>
                                        {currentView !== 'ARTISTS' && currentView !== 'PLAYLISTS' && <p className="text-xs text-neutral-600 dark:text-white/60 truncate">{item.artist}</p>}
                                        {currentView === 'ARTISTS' && <p className="text-xs text-neutral-600 dark:text-white/60">{pluralize(item.albumCount, 'Album')}</p>}
                                        {currentView === 'PLAYLISTS' && <p className="text-xs text-neutral-600 dark:text-white/60">{pluralize(item.songCount, 'Song')}</p>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    {displayItems.length === 0 && !isLoading && (
                        <div className="text-center py-32 text-neutral-500 animate-fade-in">
                            <Search className="w-12 h-12 mx-auto mb-4 opacity-20" />
                            <p className="text-lg font-bold text-neutral-400">No matches found</p>
                            <p className="text-sm mt-2 mb-6">Try adjusting your filters or search terms</p>
                            <button onClick={resetFilters} className="px-6 py-2.5 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-900 font-bold text-sm transition border border-neutral-200 dark:bg-white/5 dark:hover:bg-white/10 dark:text-white dark:border-white/5">Clear all filters</button>
                        </div>
                    )}
                </>
            )}
            {shouldShowPagination && <PaginationControls />}
            {isImportOpen && <PlaylistImportModal onClose={() => setIsImportOpen(false)} />}
        </div>
    );
};

