import React, { useEffect, useState, useCallback } from 'react';
import { useStore } from '../context/Store';
import { usePlatform } from '../platform/PlatformContext';
import { ISong, IAlbum, IPlaylist } from '../types';
import { Play, Pause, ChevronLeft, ChevronRight, Music, RefreshCw, Heart, Radio, Zap, Calendar, Sparkles, Loader2, Compass, Gem } from 'lucide-react';
import { ArtworkImage } from '../components/ArtworkImage';
import { db } from '../services/db';
import {
    buildGeneratedPlaylists,
    buildTasteProfile,
    curateDailyDiscoveryAlbums,
    loadDiscoveryMemory,
    recordDiscoveryMemory,
    type GeneratedMixKind,
} from '../services/discoveryEngine';
import {
    getCreatedForPlaylists,
    getListenBrainzPlaylistTracks,
    loadListenBrainzToken,
} from '../services/listenBrainzService';
import { matchPlaylistTracks } from '../services/playlistMatcher';

// Mix Card Component
const MixCard: React.FC<{
    mix: IPlaylist & { icon: any };
    onOpen: () => void;
    onPlay: () => void;
}> = ({ mix, onOpen, onPlay }) => {
    const Icon = mix.icon;
    const { service } = useStore();

    return (
        <div
            data-nebula-mix-card
            className="group cursor-pointer bg-neutral-100 dark:bg-neutral-900/50 rounded-lg overflow-hidden transition-all duration-300 hover:bg-neutral-200 dark:hover:bg-neutral-800"
            onClick={onOpen}
        >
            {/* Cover Art Grid */}
            <div className="aspect-square relative overflow-hidden isolate bg-neutral-300 dark:bg-neutral-800">
                {mix.songs && mix.songs.length >= 4 ? (
                    <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
                        {mix.songs.slice(0, 4).map((song, i) => (
                            <div key={`${song.id}-${i}`} className="min-w-0 min-h-0 overflow-hidden">
                                <ArtworkImage
                                    src={service.getCoverArtUrl(song.coverArt || song.id, 200)}
                                    alt=""
                                    fallbackIcon="music"
                                    className="w-full h-full object-cover"
                                />
                            </div>
                        ))}
                    </div>
                ) : mix.songs && mix.songs.length > 0 ? (
                    <ArtworkImage
                        src={service.getCoverArtUrl(mix.songs[0].coverArt || mix.songs[0].id, 400)}
                        alt=""
                        fallbackIcon="music"
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <div className="w-full h-full flex items-center justify-center">
                        <Icon className="w-16 h-16 text-neutral-400 dark:text-white/50" />
                    </div>
                )}
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all pointer-events-none" />

                {/* Play Button */}
                <button
                    onClick={(e) => { e.stopPropagation(); onPlay(); }}
                    className="absolute bottom-3 right-3 z-10 w-12 h-12 rounded-lg bg-white text-black flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-xl hover:scale-105"
                    aria-label="Play mix"
                >
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                </button>

                {/* Icon Badge (shares inset and radius with the Daily Picks badge) */}
                <div data-nebula-card-badge className="absolute z-10 pointer-events-none w-10 h-10 bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-lg">
                    <Icon className="w-5 h-5 text-white" />
                </div>
            </div>

            {/* Info */}
            <div className="p-4">
                <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-bold text-neutral-900 dark:text-white text-base truncate">{mix.name}</h3>
                    {mix.aiCurated && (
                        <span className="shrink-0 px-1.5 py-0.5 rounded bg-primary/15 text-primary text-[10px] font-bold uppercase tracking-wider">Local AI</span>
                    )}
                </div>
                {mix.comment && (
                    <p className="text-xs text-neutral-600 dark:text-white/60 line-clamp-2">{mix.comment}</p>
                )}
            </div>
        </div>
    );
};

// Album Card Component
const AlbumCard: React.FC<{
    album: IAlbum;
    badge?: string;
    showReason?: boolean;
    onClick: () => void;
}> = ({ album, badge, showReason = false, onClick }) => {
    const { service } = useStore();

    return (
        <div
            data-nebula-collection-card
            className="group cursor-pointer min-w-0"
            onClick={onClick}
        >
            <div className="relative isolate aspect-square rounded-lg overflow-hidden bg-neutral-200 dark:bg-neutral-900 mb-3 shadow-lg">
                <ArtworkImage
                    src={service.getCoverArtUrl(album.coverArt || album.id, 300)}
                    alt={album.name}
                    fallbackIcon="disc"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all pointer-events-none" />

                {/* Play Button */}
                <div
                    className="absolute bottom-3 right-3 z-10 w-12 h-12 rounded-lg bg-white text-black flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-xl pointer-events-none"
                >
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                </div>

                {/* Badge */}
                {badge && (
                    <div data-nebula-card-badge className="absolute z-10 pointer-events-none max-w-[calc(100%-24px)] truncate px-2 py-1 bg-primary text-black text-[10px] font-bold uppercase tracking-wide shadow">
                        {badge}
                    </div>
                )}
            </div>
            <h3 className="font-semibold text-neutral-900 dark:text-white text-sm truncate mb-1">{album.name}</h3>
            <p className="text-xs text-neutral-600 dark:text-white/70 truncate">{album.artist}</p>
            {showReason && album.discoveryReason && (
                <p className="text-[11px] text-primary/80 truncate mt-0.5" title={album.discoveryReason}>{album.discoveryReason}</p>
            )}
        </div>
    );
};


// Section Header: same treatment as Home (muted icon, 20px title).
const SectionHeader: React.FC<{
    icon: any;
    title: string;
}> = ({ icon: Icon, title }) => (
    <div className="nebula-section-header">
        <div className="nebula-section-heading">
            <Icon className="nebula-section-icon" aria-hidden="true" />
            <h2>{title}</h2>
        </div>
    </div>
);

const FeaturedCarousel: React.FC<{
    songs: ISong[];
    onPlay: (song: ISong) => void;
}> = ({ songs, onPlay }) => {
    const { service } = useStore();
    const [activeIndex, setActiveIndex] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const [isInteracting, setIsInteracting] = useState(false);

    const slideCount = songs.length;
    const activeSong = songs[activeIndex % Math.max(slideCount, 1)];

    useEffect(() => {
        if (slideCount < 2 || isPaused || isInteracting) return;
        const timer = window.setInterval(() => {
            setActiveIndex(index => (index + 1) % slideCount);
        }, 6500);
        return () => window.clearInterval(timer);
    }, [isInteracting, isPaused, slideCount]);

    useEffect(() => {
        if (activeIndex < slideCount) return;
        setActiveIndex(0);
    }, [activeIndex, slideCount]);

    if (!activeSong) return null;

    const goPrevious = () => setActiveIndex(index => (index - 1 + slideCount) % slideCount);
    const goNext = () => setActiveIndex(index => (index + 1) % slideCount);

    return (
        <section
            data-nebula-featured-carousel
            className="hidden"
            aria-label="Featured tracks"
            aria-roledescription="carousel"
            onMouseEnter={() => setIsInteracting(true)}
            onMouseLeave={() => setIsInteracting(false)}
            onFocusCapture={() => setIsInteracting(true)}
            onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsInteracting(false);
            }}
            onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') goPrevious();
                if (event.key === 'ArrowRight') goNext();
            }}
        >
            <ArtworkImage
                key={activeSong.id}
                data-nebula-featured-art=""
                src={service.getCoverArtUrl(activeSong.coverArt || activeSong.id, 900)}
                fallbackIcon="none"
                alt=""
            />
            <div data-nebula-featured-shade aria-hidden="true" />
            <div data-nebula-featured-copy>
                <p data-nebula-featured-context>
                    {activeSong.genre || activeSong.album}
                </p>
                <h2>{activeSong.title}</h2>
                <p data-nebula-featured-artist>{activeSong.artist}</p>
                <button type="button" onClick={() => onPlay(activeSong)} data-nebula-featured-play>
                    <Play className="h-5 w-5 fill-current" />
                    Play
                </button>
            </div>

            <button type="button" onClick={goPrevious} data-nebula-featured-previous aria-label="Previous featured track">
                <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" onClick={goNext} data-nebula-featured-next aria-label="Next featured track">
                <ChevronRight className="h-5 w-5" />
            </button>

            <div data-nebula-featured-pagination>
                {songs.map((song, index) => (
                    <button
                        key={song.id}
                        type="button"
                        onClick={() => setActiveIndex(index)}
                        aria-label={`Show featured track ${index + 1} of ${slideCount}: ${song.title}`}
                        aria-current={index === activeIndex ? 'true' : undefined}
                    />
                ))}
            </div>
            <button
                type="button"
                onClick={() => setIsPaused(value => !value)}
                data-nebula-featured-rotation
                aria-label={isPaused ? 'Resume featured track rotation' : 'Pause featured track rotation'}
                aria-pressed={isPaused}
            >
                {isPaused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4 fill-current" />}
            </button>
        </section>
    );
};

const shuffle = <T,>(items: T[]) => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

const uniqueSongs = (songs: ISong[]) => {
    const seen = new Set<string>();
    return songs.filter(song => {
        if (!song || song.isVideo || seen.has(song.id)) return false;
        seen.add(song.id);
        return true;
    });
};

const uniqueAlbums = (albums: IAlbum[]) => {
    const seen = new Set<string>();
    return albums.filter(album => {
        if (!album || seen.has(album.id)) return false;
        seen.add(album.id);
        return true;
    });
};

const weightedSongSample = (songs: ISong[], count: number, scoreSong: (song: ISong) => number) => {
    const pool = uniqueSongs(songs).map(song => ({
        song,
        weight: Math.max(0.05, scoreSong(song)) * (0.75 + Math.random() * 0.7),
    }));
    const selected: ISong[] = [];

    while (pool.length > 0 && selected.length < count) {
        const total = pool.reduce((sum, item) => sum + item.weight, 0);
        let cursor = Math.random() * total;
        const index = pool.findIndex(item => {
            cursor -= item.weight;
            return cursor <= 0;
        });
        const [picked] = pool.splice(index >= 0 ? index : pool.length - 1, 1);
        selected.push(picked.song);
    }

    return selected;
};

const pickRandomGenre = (songs: ISong[]) => {
    const genres = songs.map(song => song.genre).filter(Boolean) as string[];
    return genres.length > 0 ? shuffle(genres)[0] : '';
};

const iconForMix = (id: string, mixKind?: GeneratedMixKind) => {
    const key = mixKind || id;
    if (key.includes('flow')) return Zap;
    if (key.includes('time') || key.includes('oldies')) return Radio;
    if (key.includes('deep')) return Gem;
    if (key.includes('horizon')) return Compass;
    return Sparkles;
};

export const BrowseView: React.FC = () => {
    const { service, playSong, setView, getMostPlayedSongs, playInstantMix, dj, credentials, isDemoMode, settings } = useStore();
    const platform = usePlatform();
    const isStudioPreview = typeof document !== 'undefined' && document.body.classList.contains('studio-preview');
    const [generatedMixes, setGeneratedMixes] = useState<(IPlaylist & { icon: any; mixKind?: GeneratedMixKind })[]>([]);
    const [listenBrainzMixes, setListenBrainzMixes] = useState<(IPlaylist & { icon: any })[]>([]);
    const [featuredSongs, setFeaturedSongs] = useState<ISong[]>([]);
    const [dailyAlbums, setDailyAlbums] = useState<IAlbum[]>([]);
    const [recommendedAlbums, setRecommendedAlbums] = useState<IAlbum[]>([]);
    const [newAlbums, setNewAlbums] = useState<IAlbum[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isInstantMixLoading, setIsInstantMixLoading] = useState(false);
    const [instantMixError, setInstantMixError] = useState('');

    const loadData = useCallback(async (force = false) => {
        setIsLoading(true);
        const CACHE_KEY = isStudioPreview ? 'nebula_browse_cache_v5_studio' : 'nebula_browse_cache_v5';
        const TS_KEY = isStudioPreview ? 'nebula_browse_ts_v5_studio' : 'nebula_browse_ts_v5';
        const ONE_DAY = 24 * 60 * 60 * 1000;
        const cached = localStorage.getItem(CACHE_KEY);
        const ts = localStorage.getItem(TS_KEY);

        if (!force && cached && ts) {
            const age = Date.now() - parseInt(ts, 10);
            if (age < ONE_DAY) {
                try {
                    const data = JSON.parse(cached);
                    const mixes = (data.mixes || []).map((m: any) => ({
                        ...m,
                        icon: iconForMix(m.id || '', m.mixKind),
                    }));
                    setGeneratedMixes(mixes);
                    setFeaturedSongs(isStudioPreview ? data.featured || [] : []);
                    setDailyAlbums(data.daily || []);
                    setNewAlbums(data.new || []);
                    setRecommendedAlbums(data.recommended || []);
                    setIsLoading(false);
                    return;
                } catch (e) {
                    console.error("Cache parse error", e);
                }
            }
        }

        const profileKey = credentials
            ? `${credentials.serverUrl.replace(/\/$/, '')}:${credentials.username || 'apiKey'}`
            : isDemoMode ? 'demo' : 'default';
        const mostPlayed = getMostPlayedSongs();
        const [listeningEvents, starred] = await Promise.all([
            db.getListeningEvents(profileKey).catch(() => []),
            service.getStarred().catch(() => ({ songs: [], albums: [], artists: [] })),
        ]);

        const tasteProfile = buildTasteProfile({
            listeningEvents,
            mostPlayed,
            starredSongs: starred.songs,
            starredAlbums: starred.albums,
        });
        const memory = loadDiscoveryMemory(profileKey);
        const topGenre = tasteProfile.topGenres[0]?.genre || '';
        const secondaryGenre = tasteProfile.topGenres[1]?.genre || pickRandomGenre(mostPlayed);
        const thirdGenre = tasteProfile.topGenres[2]?.genre || '';

        const currentYear = new Date().getFullYear();
        const seedSongs = shuffle(uniqueSongs([...starred.songs, ...mostPlayed])).slice(0, 8);
        const similarGroups = await Promise.all(
            seedSongs.slice(0, 4).map(song => service.getSimilarSongs(song.id, 14).catch(() => []))
        );
        const [randomA, randomB, oldiesRandom, topGenreRandom, secondGenreSongs, thirdGenreSongs, freshRandom] = await Promise.all([
            service.getRandomSongs(45),
            service.getRandomSongs(45),
            service.getRandomSongs(50, { toYear: currentYear - 8 }),
            service.getRandomSongs(40, topGenre ? { genre: topGenre } : {}),
            service.getRandomSongs(35, secondaryGenre ? { genre: secondaryGenre } : {}),
            thirdGenre ? service.getRandomSongs(30, { genre: thirdGenre }) : Promise.resolve([]),
            service.getRandomSongs(40, { fromYear: currentYear - 5 }),
        ]);

        const similarSongs = similarGroups.flat();
        const libraryPool = uniqueSongs([
            ...shuffle(randomA),
            ...shuffle(randomB),
            ...shuffle(similarSongs),
            ...shuffle(starred.songs),
            ...shuffle(mostPlayed),
            ...shuffle(topGenreRandom),
            ...shuffle(secondGenreSongs),
            ...shuffle(thirdGenreSongs),
        ]);

        const curateFn = platform?.aiDj?.curate;
        const canUseLocalAi = Boolean(
            curateFn
            && dj?.readiness?.ready
            && dj?.config?.curateDiscovery !== false
            && !dj?.state?.active,
        );
        const curator = canUseLocalAi && curateFn
            ? { curate: (req: Parameters<typeof curateFn>[0]) => curateFn(req) }
            : null;

        const builtMixes = await buildGeneratedPlaylists({
            libraryPool,
            similarSongs,
            starredSongs: starred.songs,
            mostPlayed,
            oldiesPool: oldiesRandom,
            freshPool: freshRandom,
            profile: tasteProfile,
            memory,
            curator,
            mixSize: 24,
        });

        const mixes = builtMixes.map(m => ({
            ...m,
            icon: iconForMix(m.id, m.mixKind),
        }));

        const featured = isStudioPreview
            ? weightedSongSample(
                [...builtMixes.flatMap(m => m.songs || []), ...libraryPool],
                5,
                song => {
                    const artworkFit = song.coverArt ? 1.6 : 1;
                    const familiarity = song.playCount ? Math.min(2.2, 1 + song.playCount / 24) : 1;
                    return artworkFit * familiarity;
                },
            )
            : [];

        const albumOffset = () => Math.floor(Math.random() * 35);
        const [dailyRandom, dailyGenre, dailySecondGenre, dailyFresh, recGenre, recFrequent, recRandom, newRes] = await Promise.all([
            service.getAlbumList('random', 12, albumOffset()),
            topGenre ? service.getAlbumList('byGenre', 10, albumOffset(), { genre: topGenre }) : Promise.resolve([]),
            secondaryGenre ? service.getAlbumList('byGenre', 10, albumOffset(), { genre: secondaryGenre }) : Promise.resolve([]),
            service.getAlbumList('newest', 8, albumOffset()),
            topGenre ? service.getAlbumList('byGenre', 10, albumOffset(), { genre: topGenre }) : Promise.resolve([]),
            service.getAlbumList('frequent', 10, albumOffset()),
            service.getAlbumList('random', 10, albumOffset()),
            service.getAlbumList('newest', 10),
        ]);

        const { albums: daily } = await curateDailyDiscoveryAlbums({
            candidates: [...dailyGenre, ...dailySecondGenre, ...dailyRandom, ...dailyFresh],
            profile: tasteProfile,
            memory,
            count: 5,
            curator,
        });

        const recRes = shuffle(uniqueAlbums([
            ...shuffle(recGenre).slice(0, 6),
            ...shuffle(recFrequent).slice(0, 5),
            ...shuffle(recRandom).slice(0, 6),
        ])).slice(0, 10);

        recordDiscoveryMemory(profileKey, {
            albumIds: daily.map(a => a.id),
            songIds: builtMixes.flatMap(m => (m.songs || []).slice(0, 12).map(s => s.id)),
        });

        setGeneratedMixes(mixes);
        setFeaturedSongs(featured);
        setDailyAlbums(daily);
        setNewAlbums(newRes);
        setRecommendedAlbums(recRes);

        const cacheMixes = mixes.map(({ icon, ...rest }) => rest);
        localStorage.setItem(CACHE_KEY, JSON.stringify(isStudioPreview
            ? { mixes: cacheMixes, featured, daily, new: newRes, recommended: recRes }
            : { mixes: cacheMixes, daily, new: newRes, recommended: recRes }));
        localStorage.setItem(TS_KEY, Date.now().toString());
        setIsLoading(false);
    }, [service, getMostPlayedSongs, isStudioPreview, credentials, isDemoMode, platform, dj]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Optional ListenBrainz Created-For playlists matched against the local library.
    useEffect(() => {
        let cancelled = false;
        const lb = settings.listenBrainz;
        if (isDemoMode || !lb?.enabled || !lb.useRecommendations || !lb.username) {
            setListenBrainzMixes([]);
            return;
        }
        const loadLbMixes = async () => {
            const token = await loadListenBrainzToken(platform);
            const summaries = await getCreatedForPlaylists(lb.username, token, lb.serverUrl);
            if (cancelled || summaries.length === 0) return;

            const built: (IPlaylist & { icon: any })[] = [];
            for (const summary of summaries.slice(0, 2)) {
                if (cancelled) return;
                const externalTracks = await getListenBrainzPlaylistTracks(summary.mbid, token, lb.serverUrl);
                if (cancelled || externalTracks.length === 0) continue;
                const matches = await matchPlaylistTracks({
                    tracks: externalTracks.slice(0, 35),
                    searcher: service,
                    concurrency: 4,
                });
                const localSongs = matches
                    .filter(m => m.status === 'matched' && m.bestMatch)
                    .map(m => m.bestMatch!);
                if (localSongs.length >= 3) {
                    built.push({
                        id: `listenbrainz-${summary.mbid}`,
                        name: summary.title,
                        comment: summary.annotation || `Matched ${localSongs.length} of ${externalTracks.length} ListenBrainz tracks in your library.`,
                        songCount: localSongs.length,
                        duration: localSongs.reduce((sum, s) => sum + (s.duration || 0), 0),
                        created: summary.date || new Date().toISOString(),
                        coverArt: localSongs[0]?.coverArt || localSongs[0]?.id,
                        songs: localSongs,
                        icon: Radio,
                    });
                }
            }
            if (!cancelled) setListenBrainzMixes(built);
        };
        void loadLbMixes();
        return () => { cancelled = true; };
    }, [isDemoMode, settings.listenBrainz?.enabled, settings.listenBrainz?.useRecommendations, settings.listenBrainz?.username, settings.listenBrainz?.serverUrl, platform, service]);

    const handleInstantMix = async () => {
        setIsInstantMixLoading(true);
        setInstantMixError('');
        try {
            const mix = await playInstantMix();
            if (mix.length === 0) setInstantMixError('No listening history found yet.');
        } catch (e) {
            setInstantMixError('Could not build an instant mix.');
        } finally {
            setIsInstantMixLoading(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] text-neutral-600 dark:text-white/60">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mb-4" />
                <p className="text-xs uppercase tracking-widest font-medium">Loading...</p>
            </div>
        );
    }

    return (
        <div data-nebula-view="browse" className="nebula-page pb-32">
            {/* Header: Instant Mix is the page's primary action, Refresh the quiet secondary. */}
            <div data-nebula-view-header className="nebula-page-header">
                <h1 className="nebula-page-title">Browse</h1>
                <div className="nebula-page-actions">
                    <button
                        type="button"
                        onClick={handleInstantMix}
                        disabled={isInstantMixLoading}
                        aria-busy={isInstantMixLoading || undefined}
                        data-nebula-instant-mix-trigger
                        className="nebula-header-action"
                    >
                        {isInstantMixLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4 fill-current" aria-hidden="true" />}
                        Instant Mix
                    </button>
                    <button
                        type="button"
                        onClick={() => loadData(true)}
                        className="nebula-header-action"
                        data-variant="quiet"
                    >
                        <RefreshCw className="w-4 h-4" aria-hidden="true" /> Refresh
                    </button>
                </div>
            </div>

            {instantMixError && <p data-nebula-instant-mix-error role="status" className="-mt-2 mb-6 text-sm text-red-500 dark:text-red-400">{instantMixError}</p>}

            {isStudioPreview && (
                <>
                    <div data-nebula-featured-heading>
                        <SectionHeader icon={Sparkles} title="Featured" />
                    </div>
                    <FeaturedCarousel
                        songs={featuredSongs}
                        onPlay={(song) => playSong(song, featuredSongs)}
                    />
                </>
            )}

            {/* Generated Mixes */}
            <div data-nebula-generated-heading>
                <SectionHeader icon={Sparkles} title="Generated For You" />
            </div>

            <div data-nebula-mix-grid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
                {generatedMixes.map((mix) => (
                    <MixCard
                        key={mix.id}
                        mix={mix}
                        onOpen={() => setView('PLAYLIST_DETAIL', mix)}
                        onPlay={() => { if (mix.songs && mix.songs.length > 0) playSong(mix.songs[0], mix.songs); }}
                    />
                ))}
            </div>

            {listenBrainzMixes.length > 0 && (
                <>
                    <SectionHeader icon={Radio} title="From ListenBrainz" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-12">
                        {listenBrainzMixes.map((mix) => (
                            <MixCard
                                key={mix.id}
                                mix={mix}
                                onOpen={() => setView('PLAYLIST_DETAIL', mix)}
                                onPlay={() => { if (mix.songs && mix.songs.length > 0) playSong(mix.songs[0], mix.songs); }}
                            />
                        ))}
                    </div>
                </>
            )}

            {/* Daily Recommendations */}
            <SectionHeader icon={Calendar} title="Daily Picks" />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 mb-12">
                {dailyAlbums.map((album) => (
                    <AlbumCard
                        key={album.id}
                        album={album}
                        badge="Pick"
                        showReason
                        onClick={() => setView('ALBUM_DETAIL', album.id)}
                    />
                ))}
            </div>

            {/* New Arrivals */}
            <SectionHeader icon={Sparkles} title="New Arrivals" />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 mb-12">
                {newAlbums.map((album) => (
                    <AlbumCard
                        key={album.id}
                        album={album}
                        onClick={() => setView('ALBUM_DETAIL', album.id)}
                    />
                ))}
            </div>

            {/* Recommended */}
            <SectionHeader icon={Heart} title="Recommended For You" />
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {recommendedAlbums.map((album) => (
                    <AlbumCard
                        key={album.id}
                        album={album}
                        onClick={() => setView('ALBUM_DETAIL', album.id)}
                    />
                ))}
            </div>
        </div>
    );
};


