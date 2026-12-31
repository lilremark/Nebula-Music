import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ChevronDown,
  Compass,
  Disc3,
  Heart,
  Home,
  ListMusic,
  Mic2,
  Music2,
  Plus,
  Radio,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import { usePlatform } from '@/platform/PlatformContext';
import { isLocalDjPlatform } from '@/platform/aiDjAvailability';
import type { View } from '@/types';
import { ScrollArea } from '@/components/shadcn/scroll-area';
import { Separator } from '@/components/shadcn/separator';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/shadcn/collapsible';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/shadcn/tooltip';
import { Input } from '@/components/shadcn/input';
import { ArtworkImage } from '@/components/ArtworkImage';
import logo from '@/logo.svg';

interface HiFiRailProps {
  collapsed: boolean;
  onExpandRail: () => void;
}

const normalizeParentView = (view: View): View => {
  if (view === 'ALBUM_DETAIL') return 'ALBUMS';
  if (view === 'ARTIST_DETAIL') return 'ARTISTS';
  if (view === 'PLAYLIST_DETAIL') return 'PLAYLISTS';
  return view;
};

export const HiFiRail: React.FC<HiFiRailProps> = React.memo(({ collapsed, onExpandRail }) => {
  const {
    currentView,
    viewData,
    setView,
    openSearchModal,
    playlists,
    createPlaylist,
    credentials,
    isDemoMode,
    serverConnection,
    service,
    settings,
    updateSettings,
  } = useStore();
  const platform = usePlatform();
  const reducedMotion = useReducedMotion();

  const libraryOpen = settings.sidebar.sections?.library ?? true;
  const playlistsOpen = settings.sidebar.sections?.playlists ?? true;
  const setSectionOpen = (section: 'library' | 'playlists', next: boolean) => {
    updateSettings({
      sidebar: {
        ...settings.sidebar,
        sections: {
          discover: settings.sidebar.sections?.discover ?? true,
          library: section === 'library' ? next : libraryOpen,
          playlists: section === 'playlists' ? next : playlistsOpen,
        },
      },
    });
  };
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [playlistDraft, setPlaylistDraft] = useState('');
  const draftInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (creatingPlaylist) draftInputRef.current?.focus();
  }, [creatingPlaylist]);

  const activeParent = normalizeParentView(currentView);
  const showAiDj = isLocalDjPlatform(platform?.info);
  const activePlaylistId = currentView === 'PLAYLIST_DETAIL' ? String(viewData ?? '') : null;

  const commitPlaylist = () => {
    const trimmed = playlistDraft.trim();
    if (trimmed) createPlaylist(trimmed);
    setPlaylistDraft('');
    setCreatingPlaylist(false);
  };

  const primaryNav: Array<{ view: View; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    ...(settings.sidebar.showHome ? [{ view: 'HOME' as View, label: 'Home', icon: Home }] : []),
    ...(settings.sidebar.showBrowse ? [{ view: 'BROWSE' as View, label: 'Browse', icon: Compass }] : []),
    ...(settings.sidebar.showRadio ? [{ view: 'RADIO' as View, label: 'Radio', icon: Radio }] : []),
    ...(showAiDj ? [{ view: 'AI_DJ' as View, label: 'AI DJ', icon: Sparkles }] : []),
  ];

  const libraryNav: Array<{ view: View; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    ...(settings.sidebar.showAlbums ? [{ view: 'ALBUMS' as View, label: 'Albums', icon: Disc3 }] : []),
    ...(settings.sidebar.showArtists ? [{ view: 'ARTISTS' as View, label: 'Artists', icon: Mic2 }] : []),
    ...(settings.sidebar.showSongs ? [{ view: 'SONGS' as View, label: 'Songs', icon: Music2 }] : []),
    { view: 'LIKED_SONGS', label: 'Liked Songs', icon: Heart },
    { view: 'LIKED_ALBUMS', label: 'Liked Albums', icon: Disc3 },
    ...(settings.sidebar.showPlaylists ? [{ view: 'PLAYLISTS' as View, label: 'Playlists', icon: ListMusic }] : []),
  ];
  const isMac = platform?.info.os === 'darwin';

  const serverHost = isDemoMode
    ? 'Demo Library'
    : credentials?.serverUrl
      ? credentials.serverUrl.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
      : 'Disconnected';

  const statusColor = isDemoMode
    ? '#f59e0b'
    : serverConnection === 'connected'
      ? '#34d399'
      : '#f87171';

  const renderNavButton = (
    key: string,
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
    isActive: boolean,
    onClick: () => void
  ) => {
    const btn = (
      <button
        key={key}
        type="button"
        aria-label={label}
        data-active={isActive}
        onClick={onClick}
        className="hifi-rail-item hifi-no-drag"
        style={collapsed ? { justifyContent: 'center', padding: 0 } : undefined}
      >
        {isActive && (
          <motion.span
            layoutId="hifi-rail-active"
            className="hifi-rail-indicator"
            transition={
              reducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 520, damping: 38 }
            }
          />
        )}
        <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[var(--hf-text)]' : 'opacity-70'}`} />
        <span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
      </button>
    );

    if (!collapsed) return btn;
    return (
      <Tooltip key={key}>
        <TooltipTrigger asChild>{btn}</TooltipTrigger>
        <TooltipContent side="right" className="hifi-popover">
          {label}
        </TooltipContent>
      </Tooltip>
    );
  };

  return (
    <aside id="app-navigation" className="hifi-rail nebula-rail" aria-label="Primary navigation">
      {/* Top Brand Strip (Draggable for frameless desktop window) */}
      <div
        className={`hifi-brand-row hifi-drag ${
          collapsed ? '!h-9 !justify-center !px-0' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => setView('HOME')}
          className={`hifi-no-drag flex items-center text-left transition-transform hover:scale-105 ${
            collapsed ? 'h-9 w-9 justify-center rounded-lg' : 'gap-2.5'
          }`}
          aria-label="Nebula Home"
        >
          <img
            src={logo}
            alt="Nebula"
            className={`shrink-0 ${collapsed ? 'h-7 w-7' : 'h-5 w-5'}`}
          />
          {!collapsed && (
            <span className="hifi-font-display text-[15px] font-bold tracking-tight text-[var(--hf-text)]">
              Nebula
            </span>
          )}
        </button>
      </div>

      {/* Command Search Trigger */}
      {!collapsed ? (
        <button
          type="button"
          onClick={openSearchModal}
          className="hifi-well hifi-no-drag flex h-9 w-full items-center justify-between px-2.5 text-[12.5px] text-[var(--hf-text-muted)] transition-colors hover:border-[var(--hf-border-strong)] hover:text-[var(--hf-text)]"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 opacity-75" />
            <span>Search library…</span>
          </span>
          <kbd className="hifi-font-mono rounded border border-[var(--hf-border)] bg-[var(--hf-hover)] px-1.5 py-0.5 text-[9.5px] text-[var(--hf-text-muted)]">
            {isMac ? '⌘K' : 'Ctrl K'}
          </kbd>
        </button>
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => {
                onExpandRail();
                openSearchModal();
              }}
              className="hifi-icon-btn hifi-no-drag mx-auto h-9 w-9"
              aria-label="Search library"
            >
              <Search className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" className="hifi-popover">
            Search Library
          </TooltipContent>
        </Tooltip>
      )}

      {/* Scrollable Navigation Sections */}
      <ScrollArea className="flex-1 -mx-1 px-1">
        <nav className="space-y-0.5 py-1">
          {primaryNav.map((item) =>
            renderNavButton(
              item.view,
              item.label,
              item.icon,
              activeParent === item.view,
              () => setView(item.view)
            )
          )}
        </nav>

        <Separator className="my-2.5 bg-[var(--hf-border)]" />

        {!collapsed ? (
          <Collapsible
            open={libraryOpen}
            onOpenChange={(open) => setSectionOpen('library', open)}
          >
            <CollapsibleTrigger
              className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
              aria-label={libraryOpen ? 'Minimize library' : 'Expand library'}
            >
              <span>Library</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  libraryOpen ? '' : '-rotate-90'
                }`}
              />
            </CollapsibleTrigger>
            <AnimatePresence initial={false}>
              {libraryOpen && (
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <CollapsibleContent forceMount className="space-y-0.5 pt-1">
                    {libraryNav.map((item) =>
                      renderNavButton(
                        item.view,
                        item.label,
                        item.icon,
                        activeParent === item.view && !activePlaylistId,
                        () => setView(item.view)
                      )
                    )}
                  </CollapsibleContent>
                </motion.div>
              )}
            </AnimatePresence>
          </Collapsible>
        ) : (
          <div className="space-y-0.5">
            {libraryNav.slice(0, 4).map((item) =>
              renderNavButton(
                item.view,
                item.label,
                item.icon,
                activeParent === item.view,
                () => setView(item.view)
              )
            )}
          </div>
        )}

        {!collapsed && settings.sidebar.showPlaylists && (
          <>
            <Separator className="my-2.5 bg-[var(--hf-border)]" />
            <Collapsible
              open={playlistsOpen}
              onOpenChange={(open) => setSectionOpen('playlists', open)}
            >
              <div className="flex items-center justify-between gap-1 px-1 py-0.5">
                <CollapsibleTrigger
                  className="flex flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] font-semibold tracking-wide text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                  aria-label={playlistsOpen ? 'Minimize playlists' : 'Expand playlists'}
                  title={playlistsOpen ? 'Minimize playlists' : 'Expand playlists'}
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                      playlistsOpen ? '' : '-rotate-90'
                    }`}
                  />
                  <span>Playlists</span>
                  <span className="hifi-tabular ml-auto text-[10px] text-[var(--hf-text-faint)]">
                    {playlists.length}
                  </span>
                </CollapsibleTrigger>
                <button
                  type="button"
                  onClick={() => {
                    setSectionOpen('playlists', true);
                    setCreatingPlaylist(true);
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--hf-text-muted)] transition-colors hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
                  aria-label="Create playlist"
                  title="New playlist"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <AnimatePresence initial={false}>
                {playlistsOpen && (
                  <motion.div
                    initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <CollapsibleContent forceMount className="space-y-0.5 pt-1">
                      <AnimatePresence initial={false}>
                        {creatingPlaylist && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden px-1 pb-1.5"
                          >
                            <Input
                              ref={draftInputRef}
                              value={playlistDraft}
                              onChange={(e) => setPlaylistDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitPlaylist();
                                if (e.key === 'Escape') {
                                  setPlaylistDraft('');
                                  setCreatingPlaylist(false);
                                }
                              }}
                              onBlur={commitPlaylist}
                              placeholder="New playlist name…"
                              className="h-8 rounded-md border-[var(--hf-border-strong)] bg-[var(--hf-stage)] text-[12px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {playlists.slice(0, 18).map((playlist) => {
                        const isActive = activePlaylistId === playlist.id;
                        const thumb = playlist.coverArt
                          ? service.getCoverArtUrl(playlist.coverArt, 64)
                          : undefined;
                        return (
                          <button
                            key={playlist.id}
                            type="button"
                            data-active={isActive}
                            onClick={() => setView('PLAYLIST_DETAIL', playlist.id)}
                            className="hifi-rail-item hifi-no-drag"
                          >
                            {isActive && (
                              <motion.span
                                layoutId="hifi-rail-active"
                                className="hifi-rail-indicator"
                              />
                            )}
                            {thumb ? (
                              <ArtworkImage
                                src={thumb}
                                alt=""
                                fallbackIcon="music"
                                className="h-5 w-5 shrink-0 rounded border border-[var(--hf-border)] object-cover"
                              />
                            ) : (
                              <ListMusic className="h-3.5 w-3.5 shrink-0 opacity-60" />
                            )}
                            <span className="flex-1 truncate text-[12.5px]">
                              {playlist.name}
                            </span>
                            <span className="hifi-tabular text-[10px] text-[var(--hf-text-faint)]">
                              {playlist.songCount}
                            </span>
                          </button>
                        );
                      })}
                    </CollapsibleContent>
                  </motion.div>
                )}
              </AnimatePresence>
            </Collapsible>
          </>
        )}
      </ScrollArea>

      {/* Bottom Server & Settings Console Footer */}
      <div className="mt-auto pt-1">
        <div
          className={`hifi-well flex items-center gap-2 p-2 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {!collapsed && (
            <div className="min-w-0 flex-1 pl-0.5">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: statusColor }}
                />
                <span className="truncate text-[12px] font-semibold text-[var(--hf-text)]">
                  {serverHost}
                </span>
              </div>
              <div className="mt-0.5 truncate text-[10.5px] text-[var(--hf-text-muted)]">
                {settings.eq.enabled
                  ? settings.eq.autoEq?.name
                    ? `AutoEQ · ${settings.eq.autoEq.name}`
                    : `EQ · ${settings.eq.preset}`
                  : 'Direct audio'}
              </div>
            </div>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setView('SETTINGS')}
                data-active={currentView === 'SETTINGS'}
                className="hifi-icon-btn hifi-no-drag h-8 w-8 shrink-0"
                aria-label="Settings"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" className="hifi-popover">
              Settings &amp; Audio Engine
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </aside>
  );
});

HiFiRail.displayName = 'HiFiRail';
