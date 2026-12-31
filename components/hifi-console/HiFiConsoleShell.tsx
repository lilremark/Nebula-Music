import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ChevronLeft,
  ListMusic,
  PanelLeft,
  Quote,
  SlidersHorizontal,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import { useTheme } from '@/context/ThemeContext';
import { usePlatform } from '@/platform/PlatformContext';
import { isLocalDjPlatform } from '@/platform/aiDjAvailability';
import { useAdaptiveColors } from '@/hooks/useAdaptiveColors';
import { defaultAccent } from '@/design-system/tokens';
import { VISUALIZER_MODES, type View } from '@/types';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '@/components/shadcn/tooltip';
import { WindowControls } from '@/components/window/WindowControls';
import { RadioFullPlayer } from '@/components/radio/RadioPlayers';
import { PlaylistModal } from '@/components/PlaylistModal';
import { WhatsNewModal } from '@/components/WhatsNewModal';
import { UpdateBanner } from '@/components/UpdateBanner';
import { CrashReportsBanner } from '@/components/CrashReportsBanner';
import { ServerConnectionBanner } from '@/components/ServerConnectionBanner';
import { ViewErrorBoundary } from '@/components/ViewErrorBoundary';
import { HiFiSetupScreen } from './HiFiSetupScreen';
import { HiFiRail } from './HiFiRail';
import { HiFiTransportDock } from './HiFiTransportDock';
import { HiFiInspector, type InspectorTab } from './HiFiInspector';
import { HiFiHomeView } from './HiFiHomeView';
import { HiFiAlbumDetail } from './HiFiAlbumDetail';
import { HiFiPlaylistDetail } from './HiFiPlaylistDetail';
import { HiFiLibraryView } from './HiFiLibraryView';
import { HiFiNowPlayingView, type ExpandedMode } from './HiFiNowPlayingView';
import { HiFiSearchModal } from './HiFiSearchModal';
import { HiFiRadioView } from './HiFiRadioView';
import { HiFiAiDjView } from './HiFiAiDjView';
import { HiFiSettingsView } from './HiFiSettingsView';
import { deriveHiFiPalette } from './colorUtils';
import './HiFiConsole.css';

const AppBackground = lazy(() => import('@/components/backgrounds/AppBackground'));
const BrowseView = lazy(() => import('@/views/Browse').then((m) => ({ default: m.BrowseView })));
const ArtistDetailView = lazy(() => import('@/views/ArtistDetailView').then((m) => ({ default: m.ArtistDetailView })));
const SearchView = lazy(() => import('@/views/Search').then((m) => ({ default: m.SearchView })));

const VIEW_LABELS: Record<View, string> = {
  HOME: 'Home',
  BROWSE: 'Browse',
  AI_DJ: 'AI DJ',
  RADIO: 'Radio',
  ARTISTS: 'Artists',
  ALBUMS: 'Albums',
  SONGS: 'Songs',
  PLAYLISTS: 'Playlists',
  LIKED_SONGS: 'Liked Songs',
  LIKED_ALBUMS: 'Liked Albums',
  ALBUM_DETAIL: 'Album',
  ARTIST_DETAIL: 'Artist',
  PLAYLIST_DETAIL: 'Playlist',
  SEARCH: 'Search',
  SETTINGS: 'Settings',
};

export const HiFiConsoleShell: React.FC = () => {
  const {
    currentView,
    viewData,
    setView,
    goBack,
    canGoBack,
    credentials,
    isDemoMode,
    queue,
    currentSongIndex,
    currentRadioStation,
    radioMetadata,
    service,
    togglePlay,
    nextSong,
    prevSong,
    toggleRepeat,
    isPlaying,
    visualizerMode,
    setVisualizerMode,
    isZenMode,
    setZenMode,
    settings,
    updateSettings,
    volume,
    setVolume,
    openSearchModal,
    homeData,
  } = useStore();
  const { mode: themeMode } = useTheme();
  const platform = usePlatform();
  const reducedMotion = useReducedMotion();

  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('queue');
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedMode, setExpandedMode] = useState<ExpandedMode>('player');
  const [stageArtOverride, setStageArtOverride] = useState<string | undefined>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isDetailRoute =
    currentView === 'ALBUM_DETAIL' ||
    currentView === 'PLAYLIST_DETAIL' ||
    currentView === 'ARTIST_DETAIL';

  // Sync desktop native app menu "Open Settings"
  useEffect(() => {
    if (!platform) return;
    return platform.app.onOpenSettings(() => setView('SETTINGS'));
  }, [platform, setView]);

  // Reset stage art override when leaving album/playlist detail and scroll stage to top
  useEffect(() => {
    if (currentView !== 'ALBUM_DETAIL' && currentView !== 'PLAYLIST_DETAIL') {
      setStageArtOverride(undefined);
    }
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentView, viewData]);

  // Global desktop keyboard shortcuts (including Ctrl/Cmd+K command search)
  const handleGlobalShortcuts = useCallback(
    (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearchModal();
        return;
      }

      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const { shortcuts } = settings;
      const key = e.key;

      if (key === 'Escape') {
        if (isZenMode) setZenMode(false);
        else if (isExpanded) setIsExpanded(false);
        return;
      }

      if (key === shortcuts.playPause || key === 'MediaPlayPause') {
        e.preventDefault();
        togglePlay();
      } else if (key === shortcuts.next || key === 'MediaTrackNext') {
        e.preventDefault();
        nextSong();
      } else if (key === shortcuts.prev || key === 'MediaTrackPrevious') {
        e.preventDefault();
        prevSong();
      } else if (key === 'MediaStop') {
        e.preventDefault();
        if (isPlaying) togglePlay();
      } else if (key === shortcuts.loop) {
        toggleRepeat();
      } else if (key === shortcuts.zen) {
        setZenMode(!isZenMode);
      } else if (key === shortcuts.visualizer) {
        const nextIdx =
          (VISUALIZER_MODES.indexOf(visualizerMode) + 1) % VISUALIZER_MODES.length;
        setVisualizerMode(VISUALIZER_MODES[nextIdx]);
      } else if (key === 'ArrowUp') {
        e.preventDefault();
        setVolume(Math.min(1, volume + 0.05));
      } else if (key === 'ArrowDown') {
        e.preventDefault();
        setVolume(Math.max(0, volume - 0.05));
      }
    },
    [
      settings,
      openSearchModal,
      togglePlay,
      nextSong,
      prevSong,
      toggleRepeat,
      visualizerMode,
      setVisualizerMode,
      isZenMode,
      setZenMode,
      isPlaying,
      volume,
      setVolume,
      isExpanded,
    ]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, [handleGlobalShortcuts]);

  // Resolve active artwork for live adaptive Hi-Fi Console studio lighting
  const activeSong = queue[currentSongIndex];
  const featuredHomeAlbum = homeData.recentAlbums[0] || homeData.newestAlbums[0];
  const activeArtUrl = useMemo(() => {
    if ((currentView === 'ALBUM_DETAIL' || currentView === 'PLAYLIST_DETAIL') && stageArtOverride) {
      return stageArtOverride;
    }
    if (currentRadioStation) {
      const raw = radioMetadata?.artworkUrl || currentRadioStation.imageUrl;
      return raw ? platform?.resolveMediaUrl(raw) ?? raw : undefined;
    }
    if (activeSong) {
      return service.getCoverArtUrl(activeSong.coverArt || activeSong.id, 240);
    }
    if (featuredHomeAlbum) {
      return service.getCoverArtUrl(featuredHomeAlbum.coverArt || featuredHomeAlbum.id, 240);
    }
    return undefined;
  }, [
    currentView,
    stageArtOverride,
    currentRadioStation,
    radioMetadata,
    platform,
    activeSong,
    featuredHomeAlbum,
    service,
  ]);

  const { colors: adaptive } = useAdaptiveColors(activeArtUrl);
  const palette = useMemo(
    () => deriveHiFiPalette(adaptive.primary, adaptive.secondary),
    [adaptive.primary, adaptive.secondary]
  );

  if (!credentials && !isDemoMode) {
    return <HiFiSetupScreen />;
  }

  const isMusicPlayerVisible = queue.length > 0 && currentSongIndex >= 0;
  const isRadioPlayerVisible = Boolean(currentRadioStation);
  const isPlayerVisible = isMusicPlayerVisible || isRadioPlayerVisible;

  const openInspectorAt = (tab: InspectorTab) => {
    if (inspectorOpen && inspectorTab === tab) {
      setInspectorOpen(false);
    } else {
      setInspectorTab(tab);
      setInspectorOpen(true);
    }
  };

  const renderMainView = () => {
    switch (currentView) {
      case 'HOME':
        return <HiFiHomeView />;
      case 'ALBUM_DETAIL':
        return <HiFiAlbumDetail onAlbumArtResolved={setStageArtOverride} />;
      case 'BROWSE':
        return <BrowseView />;
      case 'AI_DJ':
        return isLocalDjPlatform(platform?.info) ? <HiFiAiDjView /> : <HiFiHomeView />;
      case 'RADIO':
        return <HiFiRadioView />;
      case 'SETTINGS':
        return <HiFiSettingsView />;
      case 'ARTISTS':
      case 'ALBUMS':
      case 'SONGS':
      case 'PLAYLISTS':
      case 'LIKED_SONGS':
      case 'LIKED_ALBUMS':
        return <HiFiLibraryView />;
      case 'ARTIST_DETAIL':
        return <ArtistDetailView />;
      case 'PLAYLIST_DETAIL':
        return <HiFiPlaylistDetail onArtResolved={setStageArtOverride} />;
      case 'SEARCH':
        return <SearchView />;
      default:
        return <HiFiHomeView />;
    }
  };

  // Respect the user's selected color preset or custom primary color!
  // Only apply adaptive album artwork accent when on the default preset + default accent.
  const hasCustomThemePreset = settings.theme.preset !== 'default';
  const hasCustomPrimaryColor =
    settings.theme.primaryColor.toLowerCase() !== defaultAccent.primaryColor.toLowerCase();
  const useUserThemeColor = hasCustomThemePreset || hasCustomPrimaryColor;

  const isLightMode = themeMode === 'light';
  const cssVars: React.CSSProperties = useUserThemeColor
    ? ({
        // Let themes.css & Store.tsx's --color-primary drive --hf-accent directly
        '--hf-wash-1':
          currentView === 'ALBUM_DETAIL' || currentView === 'PLAYLIST_DETAIL'
            ? isLightMode
              ? `color-mix(in srgb, ${palette.accent} 22%, transparent)`
              : palette.washPrimary
            : undefined,
        '--hf-wash-2':
          currentView === 'ALBUM_DETAIL' || currentView === 'PLAYLIST_DETAIL'
            ? isLightMode
              ? `color-mix(in srgb, ${palette.accent} 10%, transparent)`
              : palette.washSecondary
            : undefined,
      } as React.CSSProperties)
    : ({
        '--hf-accent': palette.accent,
        '--hf-accent-ink': palette.accentInk,
        '--hf-accent-soft': palette.accentSoft,
        '--hf-accent-border': palette.accentBorder,
        '--hf-wash-1': isLightMode
          ? `color-mix(in srgb, ${palette.accent} 20%, transparent)`
          : palette.washPrimary,
        '--hf-wash-2': isLightMode
          ? `color-mix(in srgb, ${palette.accent} 10%, transparent)`
          : palette.washSecondary,
        '--hf-ring-glow': palette.ringGlow,
      } as React.CSSProperties);

  return (
    <TooltipProvider delayDuration={240}>
      <div className="nebula-next hifi-shell" style={cssVars}>
        {/* System Desktop Banners */}
        <UpdateBanner />
        <CrashReportsBanner />
        {!isExpanded && !isZenMode && <ServerConnectionBanner />}

        {/* 3-Panel Frameless Desktop Workspace */}
        <div
          className="hifi-grid"
          data-rail={settings.sidebar.collapsed ? 'collapsed' : 'expanded'}
          data-inspector={inspectorOpen ? 'open' : 'closed'}
        >
          {/* Left Navigation Rail */}
          <HiFiRail
            collapsed={settings.sidebar.collapsed}
            onExpandRail={() =>
              updateSettings({
                sidebar: { ...settings.sidebar, collapsed: false },
              })
            }
          />

          {/* Framed Center Stage */}
          <main className="hifi-stage-wrap">
            <section
              className="hifi-stage"
              data-has-backdrop={settings.theme.background !== 'none' ? 'true' : undefined}
              aria-label="Main stage"
            >
              {settings.theme.background !== 'none' && !isExpanded && !isZenMode && (
                <Suspense fallback={null}>
                  <AppBackground variant={settings.theme.background} />
                </Suspense>
              )}
              <div className="hifi-ambient-wash" aria-hidden="true" />
              <div className="hifi-grain" aria-hidden="true" />

              {/* Floating Top Chrome inside the Stage (middle area drags desktop window) */}
              <header className="hifi-topbar hifi-drag">
                <div className="hifi-no-drag flex items-center gap-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => goBack('HOME')}
                        disabled={!canGoBack}
                        className="hifi-icon-btn"
                        aria-label="Go back"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="hifi-popover">Back</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({
                            sidebar: {
                              ...settings.sidebar,
                              collapsed: !settings.sidebar.collapsed,
                            },
                          })
                        }
                        className="hifi-icon-btn nebula-topbar-menu"
                        aria-label="Toggle sidebar"
                      >
                        <PanelLeft className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="hifi-popover">Toggle Sidebar</TooltipContent>
                  </Tooltip>

                  {currentView !== 'HOME' && (
                    <span className="ml-1.5 text-[12.5px] font-semibold text-[var(--hf-text-muted)]">
                      {VIEW_LABELS[currentView]}
                    </span>
                  )}
                </div>

                {/* Right Toolbar Toggles (ordered Queue · Lyrics · Audio to match right sidebar) */}
                <div className="hifi-no-drag flex items-center gap-1.5">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => openInspectorAt('queue')}
                        data-active={inspectorOpen && inspectorTab === 'queue'}
                        className="hifi-icon-btn"
                        aria-label="Toggle Queue Drawer"
                      >
                        <ListMusic className="h-4 w-4" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="hifi-popover">Queue</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => openInspectorAt('lyrics')}
                        data-active={inspectorOpen && inspectorTab === 'lyrics'}
                        className="hifi-icon-btn"
                        aria-label="Lyrics"
                      >
                        <Quote className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="hifi-popover">Lyrics</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => openInspectorAt('console')}
                        data-active={inspectorOpen && inspectorTab === 'console'}
                        className="hifi-icon-btn"
                        aria-label="Audio EQ Console"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="hifi-popover">Audio</TooltipContent>
                  </Tooltip>

                  {!inspectorOpen && platform?.info.os === 'win32' && (
                    <WindowControls className="ml-1 gap-0.5" buttonClassName="rounded-md p-1.5" />
                  )}
                </div>
              </header>

              {/* Scrollable Stage Content with Choreographed Drill-In Transitions */}
              <div ref={scrollRef} className="hifi-stage-scroll">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${currentView}-${String(viewData ?? '')}`}
                    initial={
                      reducedMotion
                        ? false
                        : isDetailRoute
                          ? { opacity: 0, y: 18, scale: 0.97 }
                          : { opacity: 0, y: 8 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      reducedMotion
                        ? { opacity: 0 }
                        : isDetailRoute
                          ? { opacity: 0, y: -6, scale: 0.99 }
                          : { opacity: 0, y: -5 }
                    }
                    transition={{
                      duration: isDetailRoute ? 0.26 : 0.18,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className={
                      currentView === 'HOME' ||
                      currentView === 'ALBUM_DETAIL' ||
                      currentView === 'PLAYLIST_DETAIL' ||
                      currentView === 'ALBUMS' ||
                      currentView === 'SONGS' ||
                      currentView === 'ARTISTS' ||
                      currentView === 'PLAYLISTS' ||
                      currentView === 'LIKED_SONGS' ||
                      currentView === 'LIKED_ALBUMS' ||
                      currentView === 'SETTINGS' ||
                      currentView === 'AI_DJ' ||
                      currentView === 'RADIO'
                        ? 'min-h-full'
                        : 'min-h-full px-6 pb-36 pt-4'
                    }
                  >
                    <ViewErrorBoundary key={currentView} view={currentView}>
                      <Suspense
                        fallback={
                          <div className="p-8 text-xs text-[var(--hf-text-muted)]" role="status">
                            Loading view…
                          </div>
                        }
                      >
                        {renderMainView()}
                      </Suspense>
                    </ViewErrorBoundary>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Floating Smoked-Glass Transport Dock */}
              <AnimatePresence initial={false}>
                {isPlayerVisible && (
                  <HiFiTransportDock
                    key="hifi-dock"
                    suspended={isExpanded}
                    onExpand={(mode = 'player') => {
                      setExpandedMode(mode);
                      setIsExpanded(true);
                    }}
                    onOpenConsoleTab={() => {
                      setInspectorTab('console');
                      setInspectorOpen(true);
                    }}
                  />
                )}
              </AnimatePresence>
            </section>
          </main>

          {/* Right Desktop Inspector (Queue · Lyrics · Audio) */}
          {inspectorOpen && (
            <HiFiInspector
              activeTab={inspectorTab}
              onTabChange={setInspectorTab}
            />
          )}
        </div>

        {/* Redesigned Immersive Large Now Playing View */}
        {isRadioPlayerVisible ? (
          <RadioFullPlayer isExpanded={isExpanded} onClose={() => setIsExpanded(false)} />
        ) : (
          <HiFiNowPlayingView
            isOpen={isExpanded}
            onClose={() => setIsExpanded(false)}
            initialMode={expandedMode}
          />
        )}

        {/* Native App Modals */}
        <PlaylistModal />
        <HiFiSearchModal />
        <WhatsNewModal />
      </div>
    </TooltipProvider>
  );
};
