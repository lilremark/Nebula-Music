import React, { useEffect, useState, useRef } from 'react';
import { useStore } from '../context/Store';
import { ArtworkImage } from './ArtworkImage';
import { Search, X, Disc, Mic2, Music, Play, ArrowRight, Command } from 'lucide-react';
import { ISong, IAlbum, IArtist } from '../types';
import { ContentModal } from './ContentModal';

export const SearchModal: React.FC = () => {
    const { isSearchModalOpen, closeSearchModal, service, setView, playSong, openSearchModal, performSearch } = useStore();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<{ artists: IArtist[], albums: IAlbum[], songs: ISong[] }>({ artists: [], albums: [], songs: [] });
    const [loading, setLoading] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    // Handle Cmd/Ctrl + K to toggle
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                if (isSearchModalOpen) {
                    closeSearchModal();
                } else {
                    openSearchModal();
                }
            }
            if (e.key === 'Escape' && isSearchModalOpen) {
                closeSearchModal();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isSearchModalOpen, closeSearchModal, openSearchModal]);

    // Auto focus input when opened
    useEffect(() => {
        if (isSearchModalOpen) {
            // Small delay to ensure render
            const focusTimer = setTimeout(() => {
                inputRef.current?.focus();
            }, 50);
            return () => clearTimeout(focusTimer);
        }
    }, [isSearchModalOpen]);

    // Debounced Search
    useEffect(() => {
        let cancelled = false;
        if (!isSearchModalOpen || query.trim().length <= 1) {
            setResults({ artists: [], albums: [], songs: [] });
            setLoading(false);
            return;
        }
        const delayDebounceFn = setTimeout(async () => {
            if (query.trim().length > 1) {
                setLoading(true);
                try {
                    const res = await service.search(query);
                    if (!cancelled) setResults(res);
                } catch (e) {
                    if (!cancelled) console.error(e);
                } finally {
                    if (!cancelled) setLoading(false);
                }
            } else {
                setResults({ artists: [], albums: [], songs: [] });
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(delayDebounceFn);
        };
    }, [query, service, isSearchModalOpen]);

    const handleClose = () => {
        setQuery('');
        setResults({ artists: [], albums: [], songs: [] });
        closeSearchModal();
    };

    if (!isSearchModalOpen) return null;

    const hasResults = results.artists.length > 0 || results.albums.length > 0 || results.songs.length > 0;

    return (
        <ContentModal kind="search" onDismiss={handleClose}>
            {/* Command Palette Modal */}
            <div role="dialog" aria-modal="true" aria-label="Search music" className="nebula-search-dialog nebula-modal relative w-full max-w-3xl max-h-full animate-scale-in">
                {/* Search Input Header */}
                <div className="relative flex items-center p-5 border-b border-neutral-200 dark:border-white/10 bg-gradient-to-r from-primary/[0.03] to-secondary/[0.03]">
                    {/* Gradient overlay */}
                    <div className="absolute inset-0 bg-gradient-to-b from-white/40 to-transparent dark:from-white/5 pointer-events-none" />

                    <div className={`relative shrink-0 p-2.5 rounded-xl border transition-all duration-300 ${query.length > 0 ? 'bg-primary/20 border-primary/40 shadow-glow-sm' : 'bg-neutral-100 border-neutral-200 dark:bg-white/5 dark:border-white/10'
                        }`}>
                        <Search className={`w-5 h-5 transition-colors duration-300 ${query.length > 0 ? 'text-primary' : 'text-neutral-400'
                            }`} />
                    </div>

                    <input
                        ref={inputRef}
                        data-nebula-search-input
                        aria-label="Search music"
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search artists, albums, songs..."
                        className="relative flex-1 min-w-0 rounded-xl ml-3 mr-2 bg-transparent border-none text-xl font-medium text-neutral-900 dark:text-white px-4 py-2 placeholder-neutral-500 dark:placeholder-neutral-600"
                    />

                    {loading && (
                        <div className="shrink-0 w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin mr-3" />
                    )}

                    <button
                        onClick={handleClose}
                        className="nebula-modal-close"
                        aria-label="Close search"
                    >
                        <X aria-hidden="true" />
                    </button>
                </div>

                {/* Results Area */}
                <div className="overflow-y-auto py-3 custom-scrollbar">
                    {!hasResults && query.length > 1 && !loading && (
                        <div className="p-12 text-center text-neutral-600 dark:text-neutral-500 animate-fade-in">
                            <Search className="w-12 h-12 mx-auto mb-4 opacity-20" />
                            <p className="text-base font-medium">No results found for "{query}"</p>
                            <p className="text-sm mt-2 text-neutral-600 dark:text-neutral-500">Try a different search term</p>
                        </div>
                    )}

                    {!hasResults && query.length <= 1 && (
                        <div className="p-16 text-center">
                            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-100 border border-neutral-200 mb-4 dark:bg-white/5 dark:border-white/10">
                                <Command className="w-4 h-4 text-neutral-500" />
                                <span className="text-sm text-neutral-600 dark:text-neutral-400 font-medium">Start typing to search</span>
                            </div>
                        </div>
                    )}

                    {/* Artists */}
                    {results.artists.length > 0 && (
                        <div className="mb-6 px-3">
                            <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-widest px-3 py-2 mb-2 flex items-center gap-2">
                                <Mic2 className="w-3.5 h-3.5" />
                                Artists
                            </h3>
                            <div className="space-y-1">
                                {results.artists.slice(0, 4).map((artist, index) => (
                                    <div
                                        key={artist.id}
                                        onClick={() => { setView('ARTIST_DETAIL', artist.id); handleClose(); }}
                                        className={`flex items-center px-4 py-3 rounded-xl glass-subtle hover:bg-primary/10 
                                          border border-transparent hover:border-primary/30 transition-all duration-300 
                                          cursor-pointer group interactive-lift animate-slide-up stagger-${Math.min(index + 1, 8)}`}
                                    >
                                        <div className="w-10 h-10 shrink-0 rounded-full bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center overflow-hidden mr-4 ring-2 ring-transparent group-hover:ring-primary/30 transition-all">
                                            {artist.coverArt ? <ArtworkImage src={service.getCoverArtUrl(artist.coverArt, 100)} fallbackIcon="artist" className="w-full h-full object-cover" alt="" /> : <Mic2 className="w-5 h-5 text-neutral-500" />}
                                        </div>
                                        <span className="font-semibold text-neutral-900 dark:text-white group-hover:text-primary flex-1 transition-colors">{artist.name}</span>
                                        <ArrowRight className="w-4 h-4 text-neutral-500 dark:text-neutral-600 opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all" />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Albums */}
                    {results.albums.length > 0 && (
                        <div className="mb-6 px-3">
                            <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-widest px-3 py-2 mb-2 flex items-center gap-2">
                                <Disc className="w-3.5 h-3.5" />
                                Albums
                            </h3>
                            <div className="space-y-1">
                                {results.albums.slice(0, 4).map((album, index) => (
                                    <div
                                        key={album.id}
                                        onClick={() => { setView('ALBUM_DETAIL', album.id); handleClose(); }}
                                        className={`flex items-center px-4 py-3 rounded-xl glass-subtle hover:bg-primary/10 
                                          border border-transparent hover:border-primary/30 transition-all duration-300 
                                          cursor-pointer group interactive-lift animate-slide-up stagger-${Math.min(index + 1, 8)}`}
                                    >
                                        <div className="w-10 h-10 shrink-0 rounded-lg bg-neutral-200 dark:bg-neutral-800 overflow-hidden mr-4 ring-2 ring-transparent group-hover:ring-primary/30 transition-all shadow-md">
                                            <ArtworkImage src={service.getCoverArtUrl(album.coverArt || album.id, 100)} fallbackIcon="disc" className="w-full h-full object-cover" alt="" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="font-semibold text-neutral-900 dark:text-white group-hover:text-primary transition-colors truncate">{album.name}</div>
                                            <div className="text-xs text-neutral-600 dark:text-neutral-500 font-medium truncate mt-0.5">{album.artist}</div>
                                        </div>
                                        <Disc className="w-4 h-4 text-neutral-500 dark:text-neutral-600 opacity-0 group-hover:opacity-100 transition-all" />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Songs */}
                    {results.songs.length > 0 && (
                        <div className="mb-2 px-3">
                            <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-widest px-3 py-2 mb-2 flex items-center gap-2">
                                <Music className="w-3.5 h-3.5" />
                                Songs
                            </h3>
                            <div className="space-y-1">
                                {results.songs.slice(0, 8).map((song, index) => (
                                    <div
                                        key={song.id}
                                        onClick={() => { playSong(song, results.songs); handleClose(); }}
                                        className={`flex items-center px-4 py-2.5 rounded-xl glass-subtle hover:bg-primary/10 
                                          border border-transparent hover:border-primary/30 transition-all duration-300 
                                          cursor-pointer group interactive-lift animate-slide-up stagger-${Math.min(index + 1, 8)}`}
                                    >
                                        <div className="w-10 h-10 shrink-0 rounded-lg bg-neutral-200 dark:bg-neutral-800 overflow-hidden mr-4 relative ring-2 ring-transparent group-hover:ring-primary/30 transition-all shadow-xs">
                                            <ArtworkImage src={service.getCoverArtUrl(song.coverArt || song.id, 100)} fallbackIcon="music" className="w-full h-full object-cover" alt="" />
                                            <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Play className="w-4 h-4 text-white fill-current" />
                                            </div>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="font-semibold text-neutral-900 dark:text-white group-hover:text-primary truncate text-sm transition-colors">{song.title}</div>
                                            <div className="text-xs text-neutral-600 dark:text-neutral-500 truncate font-medium">{song.artist} • {song.album}</div>
                                        </div>
                                        <span className="nebula-time text-xs text-neutral-500 dark:text-neutral-400 ml-4">
                                            {Math.floor(song.duration / 60)}:{song.duration % 60 < 10 ? '0' : ''}{song.duration % 60}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                {hasResults && (
                    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--next-line)] px-4 py-3">
                        <button
                            onClick={() => {
                                performSearch(query);
                                handleClose();
                            }}
                            className="text-sm font-bold text-primary hover:text-neutral-900 dark:hover:text-white transition-colors flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-primary/10 interactive-scale"
                        >
                            View all results
                            <ArrowRight className="w-4 h-4" />
                        </button>

                        <div className="flex items-center gap-3 text-xs text-neutral-600 dark:text-neutral-500 font-medium">
                            <kbd className="rounded-md border border-[var(--next-line)] px-2 py-1 [font-family:inherit] font-semibold text-[var(--next-text)]">Esc</kbd>
                            <span>to close</span>
                        </div>
                    </div>
                )}
            </div>
        </ContentModal>
    );
};
