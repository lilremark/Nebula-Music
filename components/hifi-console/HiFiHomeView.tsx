import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ChevronRight,
  Compass,
  Layers,
  LayoutGrid,
  ListPlus,
  Play,
  RefreshCw,
  Shuffle,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import type { IAlbum, ISong } from '@/types';
import { ArtworkImage } from '@/components/ArtworkImage';
import { HiFiCoverFlow, type CoverFlowItem } from './HiFiCoverFlow';
import { formatDurationClock } from './colorUtils';

const getGreeting = () => {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 18) return 'Good afternoon';
  return 'Good evening';
};

export const HiFiHomeView: React.FC = () => {
  const {
    homeData,
    refreshHomeData,
    refreshQuickPicks,
    playSong,
    playInstantMix,
    openPlaylistModal,
    setView,
    service,
  } = useStore();
  const reducedMotion = useReducedMotion();
  const [heroMode, setHeroMode] = useState<'coverflow' | 'shelf'>('coverflow');
  const [flowIndex, setFlowIndex] = useState(0);

  useEffect(() => {
    if (
      homeData.recentAlbums.length === 0 &&
      homeData.newestAlbums.length === 0 &&
      homeData.randomSongs.length === 0
    ) {
      void refreshHomeData();
    }
  }, [homeData, refreshHomeData]);

  const showcaseAlbums = useMemo(() => {
    const merged: IAlbum[] = [];
    const seen = new Set<string>();
    for (const album of [
      ...homeData.recentAlbums,
      ...homeData.newestAlbums,
      ...homeData.exploreAlbums,
    ]) {
      if (!seen.has(album.id)) {
        seen.add(album.id);
        merged.push(album);
      }
      if (merged.length >= 12) break;
    }
    return merged;
  }, [homeData]);

  const coverFlowItems: CoverFlowItem[] = useMemo(
    () =>
      showcaseAlbums.map((album) => ({
        id: album.id,
        title: album.name,
        subtitle: album.artist,
        artworkUrl: service.getCoverArtUrl(album.coverArt || album.id, 600),
      })),
    [showcaseAlbums, service]
  );

  const quickSongs: ISong[] = (
    homeData.recommendedTracks.length > 0 ? homeData.recommendedTracks : homeData.randomSongs
  ).slice(0, 6);

  const renderAlbumShelf = (
    title: string,
    albums: IAlbum[],
    onMore?: () => void
  ) => {
    if (albums.length === 0) return null;
    return (
      <section className="mt-10">
        <div className="mb-3 flex items-center justify-between px-2">
          <h2 className="hifi-font-display text-[20px] font-bold text-[var(--hf-text)]">
            {title}
          </h2>
          {onMore && (
            <button
              type="button"
              onClick={onMore}
              className="flex items-center gap-0.5 rounded-full px-2.5 py-1 text-[12px] font-semibold text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
            >
              <span>See all</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {albums.slice(0, 5).map((album) => (
            <button
              key={album.id}
              type="button"
              onClick={() => setView('ALBUM_DETAIL', album.id)}
              className="hifi-sleeve-clean group text-left"
            >
              <div className="relative mb-2.5 aspect-square overflow-hidden rounded-[10px] bg-[var(--hf-well)] shadow-[0_12px_28px_rgba(0,0,0,0.22)]">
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
              <div className="mt-0.5 truncate text-[12px] text-[var(--hf-text-muted)]">
                {album.artist}
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="px-7 pb-36 pt-4">
      {/* Clean Editorial Header */}
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="nebula-home-intro mb-5 flex flex-wrap items-end justify-between gap-4 px-2"
      >
        <div>
          <h1 className="hifi-font-display text-[30px] font-bold leading-tight text-[var(--hf-text)] lg:text-[34px]">
            {getGreeting()}
          </h1>
          <p className="mt-0.5 text-[13.5px] text-[var(--hf-text-muted)]">
            Jump back into your albums and playlists
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void playInstantMix()}
            className="hifi-cta-primary !h-8 !px-4 !text-[12.5px]"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Shuffle Mix</span>
          </button>

          {showcaseAlbums.length > 0 && (
            <div className="inline-flex items-center rounded-full border border-[var(--hf-border)] bg-[var(--hf-well)] p-0.5">
              <button
                type="button"
                onClick={() => setHeroMode('coverflow')}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                  heroMode === 'coverflow'
                    ? 'bg-[var(--hf-active)] text-[var(--hf-text)]'
                    : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                }`}
              >
                <Layers className="h-3 w-3" />
                Cover Flow
              </button>
              <button
                type="button"
                onClick={() => setHeroMode('shelf')}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                  heroMode === 'shelf'
                    ? 'bg-[var(--hf-active)] text-[var(--hf-text)]'
                    : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                Grid
              </button>
            </div>
          )}
        </div>
      </motion.div>

      {/* Borderless 3D Cover Flow Stage for Albums */}
      {showcaseAlbums.length > 0 && heroMode === 'coverflow' && (
        <section className="mb-4">
          <HiFiCoverFlow
            items={coverFlowItems}
            activeIndex={Math.min(flowIndex, coverFlowItems.length - 1)}
            onSelectIndex={(idx) => {
              if (idx === flowIndex && showcaseAlbums[idx]) {
                setView('ALBUM_DETAIL', showcaseAlbums[idx].id);
              } else {
                setFlowIndex(idx);
              }
            }}
            onTogglePlay={() => {
              const target = showcaseAlbums[Math.min(flowIndex, showcaseAlbums.length - 1)];
              if (target) setView('ALBUM_DETAIL', target.id);
            }}
            size="compact"
          />
        </section>
      )}

      {/* Quick Picks — Clean Borderless Track Rows */}
      {quickSongs.length > 0 && (
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between px-2">
            <h2 className="hifi-font-display text-[20px] font-bold text-[var(--hf-text)]">
              Quick Picks
            </h2>
            <button
              type="button"
              onClick={() => void refreshQuickPicks()}
              className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Refresh</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-1 md:grid-cols-2">
            {quickSongs.map((song) => (
              <div
                key={song.id}
                role="button"
                tabIndex={0}
                onClick={() => playSong(song, quickSongs)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    playSong(song, quickSongs);
                  }
                }}
                className="group flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-[var(--hf-hover)]"
              >
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-[var(--hf-well)] shadow-sm">
                  <ArtworkImage
                    src={service.getCoverArtUrl(song.coverArt || song.id, 140)}
                    alt={song.title}
                    fallbackIcon="music"
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                    <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-semibold text-[var(--hf-text)]">
                    {song.title}
                  </div>
                  <div className="truncate text-[12px] text-[var(--hf-text-muted)]">
                    {song.artist} · {song.album}
                  </div>
                </div>

                <span className="hifi-tabular text-[11.5px] text-[var(--hf-text-faint)]">
                  {formatDurationClock(song.duration)}
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openPlaylistModal(song);
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--hf-text-muted)] opacity-0 transition-all hover:bg-[var(--hf-active)] hover:text-[var(--hf-text)] group-hover:opacity-100"
                  aria-label={`Add ${song.title} to playlist`}
                >
                  <ListPlus className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Borderless Art-Led Shelves */}
      {renderAlbumShelf('Recently Played', homeData.recentAlbums, () => setView('ALBUMS'))}
      {renderAlbumShelf('Newest Additions', homeData.newestAlbums, () => setView('ALBUMS'))}
      {renderAlbumShelf('Explore', homeData.exploreAlbums, () => setView('BROWSE'))}

      {showcaseAlbums.length === 0 && quickSongs.length === 0 && (
        <div className="mt-16 flex flex-col items-center text-center">
          <Compass className="h-8 w-8 text-[var(--hf-text-faint)]" />
          <h3 className="mt-3 text-[16px] font-semibold text-[var(--hf-text)]">Your library is ready</h3>
          <p className="mt-1 max-w-sm text-[13px] text-[var(--hf-text-muted)]">
            Browse your catalog or sync your server to populate Listen Now.
          </p>
          <button
            type="button"
            onClick={() => void refreshHomeData(true)}
            className="hifi-cta-primary mt-4"
          >
            Sync Library
          </button>
        </div>
      )}
    </div>
  );
};
