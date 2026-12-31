import React, { Suspense, lazy, useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence } from 'framer-motion';
import { StoreProvider, useStore } from './context/Store';
import { SplitLayout, TopBar, MacTitleBar, WindowsTitleBar } from './components/layout';
import { NavDrawer } from './components/navigation';
import { DesktopRail } from './components/navigation/DesktopRail';
import { BlurFade } from './components/vendor/magic-blur-fade';
import { NowPlayingPanel } from './components/player/NowPlayingPanel';
import { FloatingMiniPlayer } from './components/player/FloatingMiniPlayer';
import { DesktopPlaybackBar } from './components/player/DesktopPlaybackBar';
import { RadioFloatingMiniPlayer, RadioFullPlayer, RadioSidebarPanel } from './components/radio/RadioPlayers';
import { Player } from './components/Player';
import { PlaylistModal } from './components/PlaylistModal';
import { SearchModal } from './components/SearchModal';
import { SetupScreen } from './components/SetupScreen';
import { WhatsNewModal } from './components/WhatsNewModal';
import { UpdateBanner } from './components/UpdateBanner';
import { CrashReportsBanner } from './components/CrashReportsBanner';
import { ServerConnectionBanner } from './components/ServerConnectionBanner';

import { VISUALIZER_MODES } from './types';
import { StreamDeckBridgeProvider } from './context/StreamDeckBridgeContext';
import { DesktopOwnerBridgeProvider } from './playback/ownerBridge';
import { usePlatform } from './platform/PlatformContext';
import { isLocalDjPlatform } from './platform/aiDjAvailability';
import { NebulaDesignPrototype } from './components/design-prototype/NebulaDesignPrototype';
import { ViewErrorBoundary } from './components/ViewErrorBoundary';
import { HiFiConsoleShell } from './components/hifi-console/HiFiConsoleShell';

const CiderConcepts = lazy(() =>
  import('./components/design-prototype/CiderConcepts').then(module => ({ default: module.CiderConcepts }))
);

// Keep the playback owner and controls mounted while loading only the view
// being visited. Library and settings code need not delay first paint.
const HomeView = lazy(() => import('./views/Home').then(module => ({ default: module.HomeView })));
const LibraryView = lazy(() => import('./views/Library').then(module => ({ default: module.LibraryView })));
const AiDjView = lazy(() => import('./views/AiDj').then(module => ({ default: module.AiDjView })));
const BrowseView = lazy(() => import('./views/Browse').then(module => ({ default: module.BrowseView })));
const InternetRadioView = lazy(() => import('./views/InternetRadio').then(module => ({ default: module.InternetRadioView })));
const SettingsView = lazy(() => import('./views/Settings').then(module => ({ default: module.SettingsView })));
const ArtistDetailView = lazy(() => import('./views/ArtistDetailView').then(module => ({ default: module.ArtistDetailView })));
const AlbumDetailView = lazy(() => import('./views/AlbumDetail').then(module => ({ default: module.AlbumDetailView })));
const PlaylistDetailView = lazy(() => import('./views/PlaylistDetail').then(module => ({ default: module.PlaylistDetailView })));
const SearchView = lazy(() => import('./views/Search').then(module => ({ default: module.SearchView })));
// Animated content-pane background (Settings > Appearance); its chunk loads only when one is selected.
const AppBackground = lazy(() => import('./components/backgrounds/AppBackground'));

/** Scroll distance after which the page heading counts as gone (desktop top-bar title). */
const TOP_BAR_TITLE_REVEAL_OFFSET = 72;

/**
 * The production shell is also composed by the isolated Studio preview.  The
 * default drawer preserves the desktop application's behaviour; Studio opts
 * into its accessible preview drawer without forking any view or player code.
 */
export const AppContent: React.FC<{
  navDrawer?: React.ComponentType<{ isOpen: boolean; onClose: () => void }>;
  initialSidebarCollapsed?: boolean;
  initialPlayerExpanded?: boolean;
}> = ({ navDrawer: Drawer = NavDrawer, initialSidebarCollapsed = true, initialPlayerExpanded = false }) => {
  const {
    currentView, setView, viewData, credentials, isDemoMode, queue, currentSongIndex,
    currentRadioStation,
    togglePlay, nextSong, prevSong, toggleRepeat, isPlaying,
    visualizerMode, setVisualizerMode, isZenMode, setZenMode,
    settings, updateSettings, volume, setVolume, getMostPlayedSongs, refreshMostPlayed
  } = useStore();

  const [isNavOpen, setIsNavOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(initialPlayerExpanded);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(initialSidebarCollapsed);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const mainRef = useRef<HTMLElement>(null);
  const topBarShellRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const updateViewportWidth = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', updateViewportWidth);
    return () => window.removeEventListener('resize', updateViewportWidth);
  }, []);

  // Development-only concept lab. It is intentionally isolated from the
  // production app so visual exploration cannot alter playback behavior.
  const designPrototypeParam = import.meta.env.DEV
    ? new URLSearchParams(window.location.search).get('designPrototype')
    : null;

  if (designPrototypeParam === 'cider') {
    return (
      <Suspense fallback={<div className="h-screen w-screen bg-[#050507]" />}>
        <CiderConcepts />
      </Suspense>
    );
  }

  if (designPrototypeParam === '1') {
    return <NebulaDesignPrototype />;
  }

  // On this design branch, Hi-Fi Console is the active desktop shell unless
  // the isolated Studio preview explicitly supplies a custom navDrawer.
  if (Drawer === NavDrawer) {
    return <HiFiConsoleShell />;
  }

  const handleGlobalShortcuts = useCallback((e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    // Range inputs own their arrow keys. Handling them here as volume
    // shortcuts makes keyboard slider adjustment apply twice.
    if (['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const { shortcuts } = settings;
    const key = e.key;

    if (key === 'Escape') {
      if (isZenMode) setZenMode(false);
      else if (isExpanded) setIsExpanded(false);
      else if (isNavOpen) setIsNavOpen(false);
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
      const nextIndex = (VISUALIZER_MODES.indexOf(visualizerMode) + 1) % VISUALIZER_MODES.length;
      setVisualizerMode(VISUALIZER_MODES[nextIndex]);
    } else if (key === 'ArrowUp') {
      e.preventDefault();
      setVolume(Math.min(1, volume + 0.05));
    } else if (key === 'ArrowDown') {
      e.preventDefault();
      setVolume(Math.max(0, volume - 0.05));
    }
  }, [settings, togglePlay, nextSong, prevSong, toggleRepeat, visualizerMode, setVisualizerMode, isZenMode, setZenMode, isPlaying, volume, setVolume, isExpanded, isNavOpen]);

  useEffect(() => {
    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, [handleGlobalShortcuts]);

  // Scroll to top on navigation. The view alone is not enough: clicking a
  // related album in "More by" keeps the same view and only changes viewData,
  // so the effect must also key off viewData to land on the new album's header.
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentView, viewData]);

  // Large-title pattern: on desktop the top bar shows the page title only once
  // the page's own heading has scrolled away. A passive listener flips one data
  // attribute (CSS does the rest), so scrolling never re-renders the app.
  useEffect(() => {
    const main = mainRef.current;
    const shell = topBarShellRef.current;
    if (!main || !shell) return;
    let revealed = false;
    // The navigation effect above may still be smooth-scrolling the previous
    // page back up; ignore that travel so the title does not flash.
    let settling = main.scrollTop > TOP_BAR_TITLE_REVEAL_OFFSET;
    shell.dataset.nebulaScrolled = 'false';
    const sync = () => {
      const past = main.scrollTop > TOP_BAR_TITLE_REVEAL_OFFSET;
      if (settling) {
        if (past) return;
        settling = false;
      }
      if (past !== revealed) {
        revealed = past;
        shell.dataset.nebulaScrolled = past ? 'true' : 'false';
      }
    };
    const settle = () => { settling = false; sync(); };
    main.addEventListener('scroll', sync, { passive: true });
    main.addEventListener('scrollend', settle, { passive: true });
    return () => {
      main.removeEventListener('scroll', sync);
      main.removeEventListener('scrollend', settle);
    };
  }, [currentView, viewData, credentials, isDemoMode]);

  const platform = usePlatform();

  useEffect(() => {
    if (!platform) return;
    return platform.app.onOpenSettings(() => setView('SETTINGS'));
  }, [platform, setView]);

  if (!credentials && !isDemoMode) {
    return <SetupScreen />;
  }

  let ViewComponent;
  switch (currentView) {
    case 'HOME': ViewComponent = HomeView; break;
    case 'BROWSE': ViewComponent = BrowseView; break;
    case 'AI_DJ': ViewComponent = isLocalDjPlatform(platform?.info) ? AiDjView : HomeView; break;
    case 'RADIO': ViewComponent = InternetRadioView; break;
    case 'SETTINGS': ViewComponent = SettingsView; break;
    case 'ARTISTS':
    case 'ALBUMS':
    case 'SONGS':
    case 'PLAYLISTS':
    case 'LIKED_SONGS':
    case 'LIKED_ALBUMS': ViewComponent = LibraryView; break;
    case 'ARTIST_DETAIL': ViewComponent = ArtistDetailView; break;
    case 'ALBUM_DETAIL': ViewComponent = AlbumDetailView; break;
    case 'PLAYLIST_DETAIL': ViewComponent = PlaylistDetailView; break;
    case 'SEARCH': ViewComponent = SearchView; break;
    default: ViewComponent = HomeView;
  }

  const isMusicPlayerVisible = queue.length > 0 && currentSongIndex >= 0;
  const isRadioPlayerVisible = !!currentRadioStation;
  const isPlayerVisible = isMusicPlayerVisible || isRadioPlayerVisible;

  // Determine player display mode based on settings
  const useSidebarPlayer = settings.miniPlayerMode === 'sidebar';
  const useFloatingPlayer = settings.miniPlayerMode === 'floating';
  const collapsePlayerPanel = () => setIsSidebarCollapsed(true);
  const showSidebarPlayer = useSidebarPlayer && isPlayerVisible && !isSidebarCollapsed;
  const showFloatingPlayer = viewportWidth >= 1024 && useFloatingPlayer;
  const showDesktopPlaybackBar = isPlayerVisible && !showSidebarPlayer && !showFloatingPlayer && (!isNavOpen || viewportWidth >= 768);

  return (
    <div data-nebula-rail-collapsed={settings.sidebar.collapsed ? 'true' : 'false'} data-nebula-sidebar-player-open={showSidebarPlayer ? 'true' : 'false'} className="nebula-next relative flex h-screen flex-col overflow-hidden bg-neutral-200 dark:bg-neutral-950 text-neutral-900 dark:text-white">
      <WindowsTitleBar />
      <MacTitleBar />

      {/* Navigation Drawer */}
      {isNavOpen && <Drawer isOpen={isNavOpen} onClose={() => setIsNavOpen(false)} />}

      {/* Top-level update banner (desktop only) */}
      <UpdateBanner />
      <CrashReportsBanner />
      {!isExpanded && !isZenMode && <ServerConnectionBanner />}

      {/* Split Screen Layout */}
      <div className="flex-1 min-h-0">
        <SplitLayout
        leftPanel={<DesktopRail collapsed={settings.sidebar.collapsed} onToggle={() => updateSettings({ sidebar: { ...settings.sidebar, collapsed: !settings.sidebar.collapsed } })} />}
        isPlayerVisible={isPlayerVisible}
        isCollapsed={isSidebarCollapsed || useFloatingPlayer}
        rightPanel={
          showSidebarPlayer ? (
            isRadioPlayerVisible ? (
              <RadioSidebarPanel
                onExpand={() => setIsExpanded(true)}
                onCollapse={collapsePlayerPanel}
              />
            ) : (
              <NowPlayingPanel
                onExpand={() => setIsExpanded(true)}
                onCollapse={collapsePlayerPanel}
              />
            )
          ) : null
        }
        floatingPlayer={
          showFloatingPlayer ? (
            isRadioPlayerVisible ? (
              <RadioFloatingMiniPlayer
                onExpand={() => setIsExpanded(true)}
                onRestoreSidebar={() => {
                  updateSettings({ miniPlayerMode: 'sidebar' });
                  setIsSidebarCollapsed(false);
                }}
              />
            ) : (
              <FloatingMiniPlayer
                onExpand={() => setIsExpanded(true)}
                onRestoreSidebar={() => {
                  updateSettings({ miniPlayerMode: 'sidebar' });
                  setIsSidebarCollapsed(false);
                }}
              />
            )
          ) : null
        }
      >
        {/* Animated background behind the top bar and scroller; unmounted with the full-screen player. */}
        {settings.theme.background !== 'none' && !isExpanded && !isZenMode && (
          <Suspense fallback={null}>
            <AppBackground variant={settings.theme.background} />
          </Suspense>
        )}

        {/* Top Bar */}
        <header ref={topBarShellRef} data-nebula-topbar-shell data-nebula-scrolled="false" className="flex flex-col shrink-0">
          <TopBar onMenuClick={() => setIsNavOpen(true)} isNavOpen={isNavOpen} />
        </header>

        {/* Scrollable Content */}
        <main
          ref={mainRef}
          data-nebula-main-scroll
          className="flex-1 overflow-y-auto custom-scrollbar"
        >
          <div className={`min-h-full nebula-player-content-space ${showDesktopPlaybackBar ? 'nebula-content-with-dock' : isPlayerVisible ? 'pb-24 lg:pb-8' : 'pb-8'}`}>
            <BlurFade key={`${currentView}-${String(viewData ?? '')}`} duration={0.3} blur="4px" offset={10}>
              <ViewErrorBoundary key={currentView} view={currentView}>
                <Suspense fallback={<div className="p-8 text-neutral-500" role="status">Loading view…</div>}>
                  <ViewComponent />
                </Suspense>
              </ViewErrorBoundary>
            </BlurFade>
          </div>
        </main>

      </SplitLayout>
      </div>

      <AnimatePresence initial={false}>
      {showDesktopPlaybackBar && <DesktopPlaybackBar key="bottom-player"
        onExpand={() => setIsExpanded(true)}
        panelOpen={showSidebarPlayer}
        onTogglePanel={() => {
          updateSettings({ miniPlayerMode: 'sidebar' });
          setIsSidebarCollapsed(false);
        }}
      />}
      </AnimatePresence>

      {/* Full Screen Player (expanded mode) */}
      {isRadioPlayerVisible ? (
        <RadioFullPlayer isExpanded={isExpanded} onClose={() => setIsExpanded(false)} />
      ) : (
        <Player isExpanded={isExpanded} onClose={() => setIsExpanded(false)} />
      )}

      {/* Modals */}
      <PlaylistModal />
      <SearchModal />
      <WhatsNewModal />

    </div>
  );
};

const App: React.FC = () => {
  return (
    <StoreProvider>
      <DesktopOwnerBridgeProvider>
        <StreamDeckBridgeProvider>
          <AppContent />
        </StreamDeckBridgeProvider>
      </DesktopOwnerBridgeProvider>
    </StoreProvider>
  );
};

export default App;
