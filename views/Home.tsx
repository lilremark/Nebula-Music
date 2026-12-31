import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useStore } from '../context/Store';
import { StepPlayer } from '../components/vendor/rare-step-player';
import { Tabs } from '../components/vendor/aceternity-tabs';
import SpotlightCard from '../components/vendor/reactbits-spotlight-card';
import { ISong, IAlbum } from '../types';
import { Play, Plus, Clock, Flame, Compass, ListPlus, RefreshCw, ChevronLeft, ChevronRight, BarChart2 } from 'lucide-react';
import { ArtworkImage } from '../components/ArtworkImage';

// Album Card Component - Square, minimal rounding
const AlbumCard: React.FC<{ album: IAlbum; onClick: () => void; showReason?: boolean }> = ({ album, onClick, showReason = false }) => {
    const { service } = useStore();

    return (
        <div
            className="group cursor-pointer min-w-0"
            onClick={onClick}
        >
            <div className="relative isolate aspect-square rounded-lg overflow-hidden bg-neutral-200 dark:bg-neutral-900 mb-3 shadow-lg">
                <ArtworkImage
                    src={service.getCoverArtUrl(album.coverArt || album.id, 400)}
                    alt={album.name}
                    fallbackIcon="disc"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all duration-300" />
                <div
                    className="absolute bottom-3 right-3 w-12 h-12 rounded-lg bg-white text-black flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 shadow-xl pointer-events-none"
                >
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                </div>
            </div>
            <h3 className="font-semibold text-neutral-900 dark:text-white text-sm truncate mb-1">{album.name}</h3>
            <p className="text-xs text-neutral-600 dark:text-white/70 truncate">{album.artist}</p>
            {showReason && album.discoveryReason && (
                <p className="text-[11px] text-primary/80 truncate mt-0.5">{album.discoveryReason}</p>
            )}
        </div>
    );
};


// Song Card Component - Square with overlay
const SongCard: React.FC<{ song: ISong; songs: ISong[] }> = ({ song, songs }) => {
    const { service, playSong, openPlaylistModal } = useStore();

    return (
        <SpotlightCard
            className="nebula-quick-song group"
            spotlightColor="rgba(255, 255, 255, 0.16)"
        >
            <ArtworkImage
                src={service.getCoverArtUrl(song.coverArt || song.id, 400)}
                fallbackIcon="music"
                className="nebula-quick-song-art"
                alt=""
            />
            <div className="nebula-quick-song-copy">
                <h3>{song.title}</h3>
                <p>{song.artist}</p>
            </div>
            <button type="button" className="nebula-quick-song-play" onClick={() => playSong(song, songs)} aria-label={`Play ${song.title}`}>
                <Play size={17} fill="currentColor" aria-hidden="true" />
            </button>
            <button
                type="button"
                onClick={() => openPlaylistModal(song)}
                className="nebula-quick-song-add"
                aria-label={`Add ${song.title} to playlist`}
            >
                <ListPlus size={16} aria-hidden="true" />
            </button>
        </SpotlightCard>
    );
};

// Section Header: one treatment for every Home section (muted icon, 20px
// title, 32px actions). The accent colour stays reserved for state/action.
const SectionHeader: React.FC<{
    title: string;
    icon: any;
    onShowMore?: () => void;
    onRefresh?: () => void;
    refreshLabel?: string;
    loading?: boolean;
    className?: string;
}> = ({ title, icon: Icon, onShowMore, onRefresh, refreshLabel, loading, className = 'mt-12' }) => (
    <div className={`nebula-section-header ${className}`}>
        <div className="nebula-section-heading">
            <Icon className="nebula-section-icon" aria-hidden="true" />
            <h2>{title}</h2>
        </div>
        {(onRefresh || onShowMore) && (
            <div className="nebula-section-actions">
                {onRefresh && (
                    <button
                        type="button"
                        onClick={onRefresh}
                        className="nebula-section-action"
                        data-icon-only
                        aria-label={refreshLabel ?? `Refresh ${title}`}
                        aria-busy={loading || undefined}
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                    </button>
                )}
                {onShowMore && (
                    <button type="button" onClick={onShowMore} className="nebula-section-action">
                        View All <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                )}
            </div>
        )}
    </div>
);

// Hero Section - Featured Track
const HeroSection: React.FC<{ songs: ISong[] }> = ({ songs }) => {
    const { service, playSong, setView } = useStore();
    const [currentIndex, setCurrentIndex] = useState(0);
    const [carouselPlaying, setCarouselPlaying] = useState(true);
    const reducedMotion = useReducedMotion();
    const heroSongs = songs.slice(0, 5);

    if (heroSongs.length === 0) return null;

    const featured = heroSongs[currentIndex];
    const artUrl = service.getCoverArtUrl(featured.coverArt || featured.id, 800);

    return (
        <div data-nebula-home-hero className="relative rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-900 mb-10">
            {/* Background */}
            <div className="absolute inset-0">
                <ArtworkImage src={artUrl} fallbackIcon="none" className="w-full h-full object-cover opacity-30 blur-2xl scale-110" alt="" />
                <div className="absolute inset-0 bg-gradient-to-r from-white/75 via-neutral-100/90 to-transparent dark:from-black dark:via-black/80" />
            </div>

            <div className="relative flex flex-col md:flex-row items-center gap-8 p-8 md:p-12">
                {/* Album Art */}
                <div
                    className="shrink-0 w-48 h-48 md:w-64 md:h-64 rounded-lg overflow-hidden isolate shadow-2xl cursor-pointer"
                    onClick={() => { if (featured.albumId) setView('ALBUM_DETAIL', featured.albumId); }}
                >
                    <ArtworkImage src={artUrl} alt={featured.album} fallbackIcon="disc" className="w-full h-full object-cover" />
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0 text-center md:text-left">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-primary/20 text-primary text-xs font-bold uppercase tracking-wider mb-4">
                        <Flame className="w-3 h-3 fill-current" /> Featured
                    </div>
                    <h2
                        className="text-3xl md:text-5xl font-black text-neutral-900 dark:text-white mb-3 cursor-pointer hover:text-neutral-700 dark:hover:text-white/80 transition line-clamp-2 break-words"
                        title={featured.title}
                        onClick={() => { if (featured.albumId) setView('ALBUM_DETAIL', featured.albumId); }}
                    >
                        {featured.title}
                    </h2>
                    <p className="text-lg text-neutral-600 dark:text-white/50 mb-6 truncate">
                        <span
                            className="hover:text-neutral-900 cursor-pointer transition dark:hover:text-white"
                            onClick={() => { if (featured.artistId) setView('ARTIST_DETAIL', featured.artistId); }}
                        >
                            {featured.artist}
                        </span>
                        <span className="mx-2">•</span>
                        {featured.album}
                    </p>
                    <div className="flex flex-wrap justify-center md:justify-start gap-3">
                        <button
                            onClick={() => playSong(featured, heroSongs)}
                            className="flex items-center gap-2 px-8 py-3 bg-neutral-900 text-white rounded font-bold hover:bg-neutral-800 transition shadow-lg dark:bg-white dark:text-black dark:hover:bg-primary dark:hover:text-white"
                        >
                            <Play className="w-5 h-5 fill-current" /> Play Now
                        </button>
                        <button
                            onClick={() => { if (featured.albumId) setView('ALBUM_DETAIL', featured.albumId); }}
                            className="flex items-center gap-2 px-6 py-3 bg-neutral-200 text-neutral-900 rounded font-medium hover:bg-neutral-300 transition dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                        >
                            View Album
                        </button>
                    </div>
                </div>
            </div>

            <StepPlayer
                className="nebula-featured-steps"
                steps={heroSongs.map(song => ({ label: `Show ${song.title}` }))}
                value={currentIndex}
                onValueChange={setCurrentIndex}
                playing={!reducedMotion && carouselPlaying}
                onPlayingChange={setCarouselPlaying}
                duration={8000}
                loop
                seekable
                controlPosition="left"
                size={27}
            />
        </div>
    );
};

// Helper
const formatDuration = (seconds?: number) => {
    if (!seconds) return '--:--';
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60);
    return `${min}:${sec.toString().padStart(2, '0')}`;
};

interface SongRowProps {
    song: ISong;
    onClick: () => void;
    getCoverArtUrl: (id: string, size?: number) => string;
}

const SongRow: React.FC<SongRowProps> = ({ song, onClick, getCoverArtUrl }) => (
    <button
        type="button"
        className="flex w-full items-center gap-3 p-2 text-left hover:bg-neutral-100 dark:hover:bg-white/5 rounded cursor-pointer group transition"
        onClick={onClick}
        aria-label={`Play ${song.title} by ${song.artist}`}
    >
        <div className="w-10 h-10 relative shrink-0 rounded overflow-hidden isolate">
            <ArtworkImage
                src={getCoverArtUrl(song.coverArt || song.id, 100)}
                fallbackIcon="music"
                className="w-full h-full object-cover bg-neutral-200 dark:bg-neutral-800"
                alt=""
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition pointer-events-none">
                <Play className="w-4 h-4 text-white fill-white" />
            </div>
        </div>
        <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-neutral-900 dark:text-white truncate">{song.title}</div>
            <div className="text-xs text-neutral-600 dark:text-white/60 truncate">{song.artist}</div>
        </div>

        {/* Play Count & Duration */}
        <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-white/50 font-mono">
            {(song.playCount !== undefined && song.playCount > 0) && (
                <div className="flex items-center gap-1" title={`${song.playCount} plays`}>
                    <BarChart2 className="w-3 h-3" />
                    <span>{song.playCount}</span>
                </div>
            )}
            {song.duration && <span>{formatDuration(song.duration)}</span>}
        </div>
    </button>
);

const ROTATION_PAGE_SIZE = 6;

export const HomeView: React.FC = () => {
    const { service, playSong, setView, getMostPlayedSongs, homeData, refreshHomeData, refreshQuickPicks, refreshDiscovery, isInitialized } = useStore();
    const [loadingExplore, setLoadingExplore] = useState(false);
    const [loadingQuickPicks, setLoadingQuickPicks] = useState(false);
    const [activeTab, setActiveTab] = useState<'played' | 'recommended'>('played');
    const [rotationPage, setRotationPage] = useState(0);

    useEffect(() => {
        // Wait for Store initialization to complete before fetching data
        // This prevents demo data from being loaded when real server credentials are stored
        if (!isInitialized) return;

        const init = async () => {
            setLoadingExplore(true);
            await refreshHomeData();
            setLoadingExplore(false);
        };
        init();
    }, [refreshHomeData, isInitialized]);

    const { randomSongs, exploreAlbums, recentAlbums, newestAlbums } = homeData;
    const mostPlayedSongs = getMostPlayedSongs();
    const rotationSongs = activeTab === 'played'
        ? mostPlayedSongs.slice(0, 50)
        : homeData.recommendedTracks.slice(0, 20);
    const rotationPageCount = Math.ceil(rotationSongs.length / ROTATION_PAGE_SIZE);
    const currentRotationPage = Math.min(rotationPage, Math.max(0, rotationPageCount - 1));
    const rotationStart = currentRotationPage * ROTATION_PAGE_SIZE;

    return (
        <div data-nebula-view="home" className="nebula-page pb-32">
            <div className="nebula-home-intro">
                <div>
                    <h1 className="nebula-page-title">Home</h1>
                </div>
            </div>
            <HeroSection songs={randomSongs} />

            {/* Quick Picks & Most Played */}
            <div data-nebula-home-picks className="grid grid-cols-1 items-start gap-6 mb-12">
                {/* Quick Picks Grid */}
                <div>
                    <SectionHeader
                        title="Quick Picks"
                        icon={Flame}
                        className=""
                        refreshLabel="Refresh quick picks"
                        onRefresh={async () => { setLoadingQuickPicks(true); await refreshQuickPicks(); setLoadingQuickPicks(false); }}
                        loading={loadingQuickPicks}
                    />
                    <div className="nebula-quick-grid">
                        {randomSongs.slice(0, 12).map((song, i) => (
                            <SongCard key={`${song.id}-${i}`} song={song} songs={randomSongs} />
                        ))}
                    </div>
                </div>

                {/* Listening history and personal recommendations */}
                <section className="nebula-home-rotation" aria-labelledby="nebula-home-rotation-heading">
                    <div className="nebula-home-rotation-heading">
                        <h2 id="nebula-home-rotation-heading">Your rotation</h2>
                    </div>
                    <div id="most-played-panel">
                            <Tabs
                                tabs={[{ title: 'Most Played', value: 'played' }, { title: 'For You', value: 'recommended' }]}
                                value={activeTab}
                                onValueChange={value => {
                                    setActiveTab(value as 'played' | 'recommended');
                                    setRotationPage(0);
                                }}
                                showContent={false}
                                containerClassName="nebula-home-tabs"
                                tabClassName="nebula-home-tab"
                                activeTabClassName="nebula-home-tab-active"
                            />

                            <div id="nebula-home-rotation-tracks" className="p-3 space-y-1">
                                {rotationSongs.slice(rotationStart, rotationStart + ROTATION_PAGE_SIZE).map(song => (
                                    <SongRow
                                        key={song.id}
                                        song={song}
                                        onClick={() => playSong(song, activeTab === 'played' ? mostPlayedSongs : homeData.recommendedTracks)}
                                        getCoverArtUrl={(id, size) => service.getCoverArtUrl(id, size)}
                                    />
                                ))}
                                {rotationSongs.length === 0 && (
                                    <div className="text-center py-8 text-neutral-600 dark:text-white/60 text-sm">
                                        {activeTab === 'played' ? 'No played tracks yet.' : 'No recommendations yet.'}
                                    </div>
                                )}
                            </div>
                            {rotationPageCount > 1 && (
                                <nav className="nebula-home-rotation-pagination" aria-label="Rotation pages">
                                    <span aria-live="polite" aria-atomic="true">
                                        {rotationStart + 1}–{Math.min(rotationStart + ROTATION_PAGE_SIZE, rotationSongs.length)} of {rotationSongs.length}
                                    </span>
                                    <div>
                                        <button
                                            type="button"
                                            aria-label="Previous tracks"
                                            aria-controls="nebula-home-rotation-tracks"
                                            disabled={currentRotationPage === 0}
                                            onClick={() => setRotationPage(currentRotationPage - 1)}
                                        >
                                            <ChevronLeft size={16} aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            aria-label="Next tracks"
                                            aria-controls="nebula-home-rotation-tracks"
                                            disabled={currentRotationPage === rotationPageCount - 1}
                                            onClick={() => setRotationPage(currentRotationPage + 1)}
                                        >
                                            <ChevronRight size={16} aria-hidden="true" />
                                        </button>
                                    </div>
                                </nav>
                            )}
                    </div>
                </section>
            </div>


            {/* Discovery */}
            <SectionHeader
                title="Daily Discovery"
                icon={Compass}
                onShowMore={() => setView('ALBUMS', { sort: 'random' })}
                onRefresh={async () => { setLoadingExplore(true); await refreshDiscovery(); setLoadingExplore(false); }}
                loading={loadingExplore}
            />
            {loadingExplore && exploreAlbums.length === 0 ? (
                <div className="flex justify-center py-16">
                    <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
            ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                    {exploreAlbums.slice(0, 6).map((album) => (
                        <AlbumCard key={album.id} album={album} showReason onClick={() => setView('ALBUM_DETAIL', album.id)} />
                    ))}
                </div>
            )}



            {/* Recently Played */}
            <SectionHeader
                title="Recently Played"
                icon={Clock}
                onShowMore={() => setView('ALBUMS', { sort: 'recent' })}
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {recentAlbums.slice(0, 6).map((album) => (
                    <AlbumCard key={album.id} album={album} onClick={() => setView('ALBUM_DETAIL', album.id)} />
                ))}
            </div>

            {/* Recently Added */}
            <SectionHeader
                title="Recently Added"
                icon={Plus}
                onShowMore={() => setView('ALBUMS', { sort: 'newest' })}
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {newestAlbums.slice(0, 6).map((album) => (
                    <AlbumCard key={album.id} album={album} onClick={() => setView('ALBUM_DETAIL', album.id)} />
                ))}
            </div>
        </div>
    );
};


