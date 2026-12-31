import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  AudioLines,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Compass,
  Disc3,
  Folder,
  Heart,
  Home,
  Infinity as InfinityIcon,
  LayoutGrid,
  ListMusic,
  Maximize2,
  Mic2,
  Minus,
  Moon,
  MoreHorizontal,
  Music2,
  PanelLeft,
  Pause,
  PictureInPicture2,
  Pin,
  Play,
  Plus,
  Quote,
  Radio,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Button } from '@/components/shadcn/button';
import { Input } from '@/components/shadcn/input';
import { Slider } from '@/components/shadcn/slider';
import { ScrollArea } from '@/components/shadcn/scroll-area';
import { Badge } from '@/components/shadcn/badge';
import { Separator } from '@/components/shadcn/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/shadcn/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/shadcn/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/shadcn/collapsible';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/shadcn/avatar';
import { Toggle } from '@/components/shadcn/toggle';
import {
  CONCEPTS,
  CONCEPT_ALBUMS,
  SIDEBAR_PLAYLISTS,
  formatClock,
  type CiderConceptId,
} from './ciderData';
import './CiderConcepts.css';

const parseInitialConcept = (): CiderConceptId => {
  const param = new URLSearchParams(window.location.search).get('concept')?.toLowerCase();
  if (param === '1' || param === 'obsidian') return 'obsidian';
  if (param === '2' || param === 'atmospheric') return 'atmospheric';
  if (param === '3' || param === 'console') return 'console';
  if (param === '4' || param === 'horizon') return 'horizon';
  return 'obsidian';
};

export const CiderConcepts: React.FC = () => {
  const [concept, setConcept] = useState<CiderConceptId>(parseInitialConcept);
  const [albumIndex, setAlbumIndex] = useState(0);
  const [activeTrackIndex, setActiveTrackIndex] = useState(6);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progressSec, setProgressSec] = useState(134);
  const [volume, setVolume] = useState(74);
  const [muted, setMuted] = useState(false);
  const [shuffleOn, setShuffleOn] = useState(false);
  const [repeatOn, setRepeatOn] = useState(false);
  const [autoPlayOn, setAutoPlayOn] = useState(true);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [queueOpen, setQueueOpen] = useState(true);
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [playlistsOpen, setPlaylistsOpen] = useState(true);
  const [activeNav, setActiveNav] = useState<'album' | 'home' | 'browse' | 'radio' | 'aidj'>('album');
  const [rightTab, setRightTab] = useState<'queue' | 'lyrics' | 'aidj'>('queue');
  const [trackFilter, setTrackFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const album of CONCEPT_ALBUMS) {
      for (const track of album.tracks) {
        if (track.liked) initial[track.id] = true;
      }
    }
    return initial;
  });

  const album = CONCEPT_ALBUMS[albumIndex] ?? CONCEPT_ALBUMS[0];
  const currentTrack = album.tracks[activeTrackIndex] ?? album.tracks[0];
  const conceptMeta = CONCEPTS.find((c) => c.id === concept) ?? CONCEPTS[0];

  // Keep URL query synced for bookmarking / sharing a concept
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('designPrototype', 'cider');
    url.searchParams.set('concept', concept);
    window.history.replaceState({}, '', url.toString());
  }, [concept]);

  // Subtle playback clock when playing
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setProgressSec((prev) => {
        if (prev + 1 >= currentTrack.durationSec) return 0;
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, currentTrack.durationSec]);

  const selectAlbum = (nextIndex: number) => {
    setAlbumIndex(nextIndex);
    setActiveTrackIndex(0);
    setProgressSec(48);
    setActiveNav('album');
  };

  const selectTrack = (index: number) => {
    if (index === activeTrackIndex) {
      setIsPlaying((p) => !p);
      return;
    }
    setActiveTrackIndex(index);
    setProgressSec(0);
    setIsPlaying(true);
  };

  const toggleTrackLike = (id: string, event?: React.MouseEvent) => {
    event?.stopPropagation();
    setLikedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredTracks = useMemo(() => {
    const q = trackFilter.trim().toLowerCase();
    if (!q) return album.tracks;
    return album.tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.musicalKey.toLowerCase().includes(q) ||
        String(t.bpm).includes(q)
    );
  }, [album.tracks, trackFilter]);

  const upcomingTracks = useMemo(() => {
    return album.tracks.slice(activeTrackIndex + 1);
  }, [album.tracks, activeTrackIndex]);

  const progressRatio = currentTrack.durationSec > 0
    ? Math.min(1, progressSec / currentTrack.durationSec)
    : 0;

  const remainingSec = Math.max(0, currentTrack.durationSec - progressSec);

  const cssVars = {
    '--nc-wash-primary': album.palette.washPrimary,
    '--nc-wash-secondary': album.palette.washSecondary,
    '--nc-wash-deep': album.palette.washDeep,
    '--nc-accent-pill': album.palette.accentPill,
    '--nc-accent-pill-hover': album.palette.accentPillHover,
    '--nc-accent-ink': album.palette.accentInk,
    '--nc-accent-soft': album.palette.accentSoft,
    '--nc-accent-border': album.palette.accentBorder,
    '--nc-ring-glow': album.palette.ringGlow,
  } as React.CSSProperties;

  return (
    <TooltipProvider delayDuration={250}>
      <div className="nebula-cider-lab" data-concept={concept} style={cssVars}>
        {/* Top Concept Selector Bar (Dev Preview Chrome) */}
        <header className="nc-lab-switcher">
          <div className="nc-lab-brand">
            <Badge
              variant="outline"
              className="border-white/15 bg-white/5 text-[11px] font-semibold tracking-wide text-white/90"
            >
              Nebula × Cider Lab
            </Badge>
            <div className="nc-lab-pills" role="tablist" aria-label="Design concepts">
              {CONCEPTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={concept === item.id}
                  data-active={concept === item.id}
                  className="nc-lab-pill"
                  onClick={() => setConcept(item.id)}
                >
                  <span className="opacity-65">{item.code}</span>
                  <span>{item.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-white/45 xl:inline">
              Test Adaptive Wash:
            </span>
            <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-0.5">
              {CONCEPT_ALBUMS.map((alb, idx) => (
                <button
                  key={alb.id}
                  type="button"
                  onClick={() => selectAlbum(idx)}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    albumIndex === idx
                      ? 'bg-white/14 text-white'
                      : 'text-white/55 hover:text-white/85'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: alb.palette.accentPill }}
                  />
                  <span>{alb.artist}</span>
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Main 3-Column Cider-Style Desktop Shell */}
        <div
          className="nc-shell"
          data-rail={railCollapsed ? 'collapsed' : 'expanded'}
          data-queue={queueOpen ? 'open' : 'closed'}
        >
          {/* LEFT NAVIGATION RAIL */}
          <aside className="nc-rail" aria-label="Primary navigation">
            {!railCollapsed ? (
              <div className="relative">
                <Input
                  placeholder="Search"
                  aria-label="Search library"
                  className="h-9 rounded-lg border-white/10 bg-white/[0.05] pr-8 text-[13px] text-white placeholder:text-white/40 focus-visible:ring-white/20"
                />
                <Search className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-white/40" />
              </div>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mx-auto h-9 w-9 rounded-lg text-white/70 hover:bg-white/10 hover:text-white"
                    onClick={() => setRailCollapsed(false)}
                  >
                    <Search className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right" className="bg-neutral-900 text-white border border-white/10">
                  Search
                </TooltipContent>
              </Tooltip>
            )}

            <ScrollArea className="flex-1 -mx-1 px-1">
              <nav className="space-y-0.5 py-1">
                {[
                  { id: 'home' as const, label: 'Home', icon: Home },
                  { id: 'browse' as const, label: 'Browse', icon: LayoutGrid },
                  { id: 'radio' as const, label: 'Radio', icon: Radio },
                  { id: 'aidj' as const, label: 'AI DJ', icon: Sparkles },
                  { id: 'album' as const, label: 'Discovery', icon: Compass },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="nc-nav-item"
                      data-active={activeNav === item.id}
                      onClick={() => setActiveNav(item.id)}
                      title={item.label}
                    >
                      <Icon className="h-4 w-4 shrink-0 opacity-85" />
                      {!railCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </nav>

              {!railCollapsed && (
                <>
                  <Separator className="my-2.5 bg-white/[0.06]" />

                  <Collapsible open={libraryOpen} onOpenChange={setLibraryOpen}>
                    <CollapsibleTrigger className="flex w-full items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-white/45 hover:text-white/75">
                      <span>Library</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          libraryOpen ? '' : '-rotate-90'
                        }`}
                      />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="space-y-0.5 pt-0.5">
                      {[
                        { label: 'Pins', icon: Pin, chevron: true },
                        { label: 'Recently Added', icon: Clock3 },
                        { label: 'Songs', icon: Music2 },
                        { label: 'Albums', icon: Disc3, active: activeNav === 'album' },
                        { label: 'Artists', icon: Mic2 },
                        { label: 'Liked Songs', icon: Heart },
                      ].map((row) => {
                        const Icon = row.icon;
                        return (
                          <button
                            key={row.label}
                            type="button"
                            className="nc-nav-item"
                            data-active={Boolean(row.active)}
                            onClick={() => setActiveNav('album')}
                          >
                            <Icon className="h-4 w-4 shrink-0 opacity-75" />
                            <span className="flex-1 truncate">{row.label}</span>
                            {row.chevron && (
                              <ChevronRight className="h-3.5 w-3.5 opacity-35" />
                            )}
                          </button>
                        );
                      })}
                    </CollapsibleContent>
                  </Collapsible>

                  <Separator className="my-2.5 bg-white/[0.06]" />

                  <Collapsible open={playlistsOpen} onOpenChange={setPlaylistsOpen}>
                    <div className="flex items-center justify-between px-2.5 py-1.5">
                      <CollapsibleTrigger className="flex flex-1 items-center justify-between text-[11px] font-semibold tracking-wide text-white/45 hover:text-white/75">
                        <span>Playlists</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            playlistsOpen ? '' : '-rotate-90'
                          }`}
                        />
                      </CollapsibleTrigger>
                    </div>
                    <CollapsibleContent className="space-y-0.5 pt-0.5">
                      <button type="button" className="nc-nav-item">
                        <Plus className="h-4 w-4 shrink-0 opacity-75" />
                        <span>Create New</span>
                      </button>
                      <button type="button" className="nc-nav-item">
                        <ListMusic className="h-4 w-4 shrink-0 opacity-75" />
                        <span>All Playlists</span>
                      </button>
                      <button type="button" className="nc-nav-item">
                        <Star className="h-4 w-4 shrink-0 opacity-75" />
                        <span>Favorite Songs</span>
                      </button>
                      {SIDEBAR_PLAYLISTS.map((pl) => (
                        <button key={pl.id} type="button" className="nc-nav-item">
                          <Folder className="h-4 w-4 shrink-0 opacity-65" />
                          <span className="flex-1 truncate">{pl.name}</span>
                          <ChevronRight className="h-3.5 w-3.5 opacity-30" />
                        </button>
                      ))}
                    </CollapsibleContent>
                  </Collapsible>
                </>
              )}
            </ScrollArea>

            {/* Bottom Pinned Profile / Subsonic Server Pill */}
            <div className="mt-auto pt-1">
              <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.035] px-2.5 py-2">
                <Avatar className="h-7 w-7 border border-white/15">
                  <AvatarImage src={album.artistAvatarUri} alt="User profile" />
                  <AvatarFallback className="bg-white/10 text-[11px] font-semibold text-white">
                    NM
                  </AvatarFallback>
                </Avatar>
                {!railCollapsed && (
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-semibold leading-tight text-white/90">
                      Nebula Desktop
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-white/50">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      <span className="truncate">{album.serverLabel}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>

          {/* CENTER FRAMED STAGE */}
          <main className="nc-stage-wrap">
            <section className="nc-stage" aria-label="Album canvas">
              <div className="nc-ambient-wash" aria-hidden="true" />

              {/* Floating Top Chrome inside the Stage */}
              <div className="nc-stage-topbar">
                <div className="flex items-center gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className="nc-glass-btn" aria-label="Window menu">
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="start"
                      className="w-48 border-white/10 bg-[#121216] text-white"
                    >
                      <DropdownMenuItem
                        className="focus:bg-white/10 focus:text-white"
                        onClick={() => setActiveNav('album')}
                      >
                        Album Detail View
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="focus:bg-white/10 focus:text-white"
                        onClick={() => setActiveNav('home')}
                      >
                        Home Shelf Preview
                      </DropdownMenuItem>
                      <DropdownMenuSeparator className="bg-white/10" />
                      <DropdownMenuItem
                        className="focus:bg-white/10 focus:text-white"
                        onClick={() => setQueueOpen((q) => !q)}
                      >
                        {queueOpen ? 'Hide Queue Panel' : 'Show Queue Panel'}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <div className="inline-flex items-center rounded-full border border-white/10 bg-black/25 p-0.5 backdrop-blur-md">
                    <button
                      type="button"
                      className="flex h-6 w-7 items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                      aria-label="Previous album"
                      onClick={() =>
                        selectAlbum((albumIndex - 1 + CONCEPT_ALBUMS.length) % CONCEPT_ALBUMS.length)
                      }
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="flex h-6 w-7 items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                      aria-label="Next album"
                      onClick={() => selectAlbum((albumIndex + 1) % CONCEPT_ALBUMS.length)}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className="nc-glass-btn"
                        aria-label="Toggle sidebar"
                        onClick={() => setRailCollapsed((c) => !c)}
                      >
                        <PanelLeft className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="bg-neutral-900 text-white border border-white/10">
                      Toggle Sidebar
                    </TooltipContent>
                  </Tooltip>

                  {/* Concept Summary Pill */}
                  <div className="ml-2 hidden items-center gap-2 rounded-full border border-white/10 bg-black/25 px-3 py-1 text-[11px] text-white/75 backdrop-blur-md lg:inline-flex">
                    <span className="font-semibold text-white">{conceptMeta.name}</span>
                    <span className="opacity-45">·</span>
                    <span className="opacity-75">{conceptMeta.tagline}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button type="button" className="nc-glass-btn" aria-label="Import playlist">
                        <Plus className="h-4 w-4" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="bg-neutral-900 text-white border border-white/10">
                      Add / Import Playlist
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className="nc-glass-btn"
                        data-active={queueOpen && rightTab === 'lyrics'}
                        aria-label="Lyrics"
                        onClick={() => {
                          setQueueOpen(true);
                          setRightTab('lyrics');
                        }}
                      >
                        <Quote className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="bg-neutral-900 text-white border border-white/10">
                      Synced Lyrics
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        className="nc-glass-btn"
                        data-active={queueOpen && rightTab === 'queue'}
                        aria-label="Toggle queue"
                        onClick={() => {
                          if (queueOpen && rightTab === 'queue') {
                            setQueueOpen(false);
                          } else {
                            setQueueOpen(true);
                            setRightTab('queue');
                          }
                        }}
                      >
                        <ListMusic className="h-4 w-4" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="bg-neutral-900 text-white border border-white/10">
                      Toggle Queue Drawer
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>

              {/* Scrollable Stage Body */}
              <ScrollArea className="relative z-5 flex-1">
                {activeNav === 'home' ? (
                  <div className="px-7 pb-32 pt-4">
                    <div className="mb-6 flex items-end justify-between">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                          Jump Back In
                        </p>
                        <h1 className="nc-album-title mt-1">Listening Room</h1>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs text-white/70 hover:bg-white/10 hover:text-white"
                        onClick={() => setActiveNav('album')}
                      >
                        Back to Album View
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      {CONCEPT_ALBUMS.map((alb, idx) => (
                        <button
                          key={alb.id}
                          type="button"
                          onClick={() => selectAlbum(idx)}
                          className="group rounded-2xl border border-white/10 bg-black/30 p-3.5 text-left transition-all hover:border-white/20 hover:bg-white/[0.06]"
                        >
                          <div className="relative mb-3 overflow-hidden rounded-xl">
                            <img
                              src={alb.artDataUri}
                              alt={alb.title}
                              className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </div>
                          <div className="truncate text-[14px] font-semibold text-white">
                            {alb.title}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between text-[12px] text-white/55">
                            <span>{alb.artist}</span>
                            <span className="text-[10px] font-semibold tracking-wider text-white/40">
                              {alb.formatLabel}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>

                    <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                      <div className="text-[12px] font-semibold text-white/90">
                        Concept {conceptMeta.code} — {conceptMeta.name}
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-white/60">
                        {conceptMeta.summary}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {conceptMeta.signatureTouches.map((touch) => (
                          <Badge
                            key={touch}
                            variant="outline"
                            className="border-white/12 bg-white/[0.04] text-[11px] font-normal text-white/80"
                          >
                            {touch}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="pb-32">
                    {/* ALBUM HERO */}
                    <div className="nc-hero">
                      <div className="nc-cover-wrap">
                        <img
                          src={album.artDataUri}
                          alt={`${album.title} cover art`}
                          className="nc-cover-img"
                        />
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col gap-3">
                        <h1 className="nc-album-title truncate">{album.title}</h1>

                        <div className="flex items-center gap-2 text-[14px] font-medium text-white/90">
                          <img
                            src={album.artistAvatarUri}
                            alt={album.artist}
                            className="h-5 w-5 rounded-full border border-white/15"
                          />
                          <span>{album.artist}</span>
                          <Check className="h-3.5 w-3.5 opacity-80" />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="nc-meta-group">
                            <span className="nc-meta-chip">
                              <AudioLines className="h-3 w-3 opacity-70" />
                              {album.genre}
                            </span>
                            <span className="nc-meta-chip">
                              <Clock3 className="h-3 w-3 opacity-70" />
                              {album.year}
                            </span>
                            <span className="nc-meta-chip">
                              <Music2 className="h-3 w-3 opacity-70" />
                              {album.tracks.length} TRACKS
                            </span>
                            <span className="nc-meta-chip text-white/95">
                              {album.formatLabel}
                            </span>
                          </div>
                        </div>

                        <div className="mt-1 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              className="nc-accent-pill-btn"
                              onClick={() => setIsPlaying((p) => !p)}
                            >
                              {isPlaying ? (
                                <Pause className="h-4 w-4 fill-current" />
                              ) : (
                                <Play className="h-4 w-4 fill-current" />
                              )}
                              <span>{isPlaying ? 'Pause' : 'Play'}</span>
                            </button>

                            <button
                              type="button"
                              className="nc-accent-pill-btn"
                              onClick={() => {
                                setShuffleOn((s) => !s);
                                setActiveTrackIndex(
                                  Math.floor(Math.random() * album.tracks.length)
                                );
                                setProgressSec(0);
                                setIsPlaying(true);
                              }}
                            >
                              <Shuffle className="h-4 w-4" />
                              <span>Shuffle</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              className="nc-accent-pill-btn !h-9 !px-4"
                              onClick={() => toggleTrackLike(currentTrack.id)}
                            >
                              <Plus className="h-4 w-4" />
                              <span>Add</span>
                            </button>
                            <button
                              type="button"
                              className="nc-accent-pill-btn !h-9 !w-9 !justify-center !px-0"
                              aria-label="More album actions"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* TRACKLIST FILTER BAR */}
                    <div className="flex items-center justify-between px-7 pb-2">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 rounded-md text-white/45 hover:bg-white/10 hover:text-white"
                          onClick={() => setFilterOpen((v) => !v)}
                          aria-label="Filter tracks"
                        >
                          <Search className="h-3.5 w-3.5" />
                        </Button>
                        {filterOpen && (
                          <Input
                            value={trackFilter}
                            onChange={(e) => setTrackFilter(e.target.value)}
                            placeholder="Filter by title, BPM, or key..."
                            className="h-7 w-56 border-white/10 bg-white/[0.05] text-[12px] text-white placeholder:text-white/35"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-white/40">
                        {concept === 'console' && (
                          <span className="font-mono uppercase tracking-wider">
                            Lossless · Tabular
                          </span>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 rounded-md text-white/45 hover:bg-white/10 hover:text-white"
                          aria-label="Sort tracks"
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* TRACKLIST ROWS */}
                    <div className="px-4">
                      {filteredTracks.map((track) => {
                        const originalIdx = album.tracks.findIndex((t) => t.id === track.id);
                        const isCurrent = originalIdx === activeTrackIndex;
                        const isLiked = Boolean(likedIds[track.id]);
                        return (
                          <div
                            key={track.id}
                            role="button"
                            tabIndex={0}
                            data-playing={isCurrent}
                            className="nc-track-row"
                            onClick={() => selectTrack(originalIdx)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                selectTrack(originalIdx);
                              }
                            }}
                          >
                            {/* Popular / Active Dot */}
                            <div className="flex justify-center">
                              {track.popular && (
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{
                                    backgroundColor: isCurrent
                                      ? album.palette.accentPill
                                      : 'rgba(255,255,255,0.68)',
                                  }}
                                />
                              )}
                            </div>

                            {/* Track Number or Animated Equalizer */}
                            <div className="flex justify-center text-[13px] tabular-nums text-white/55">
                              {isCurrent ? (
                                <span className="nc-eq" data-paused={!isPlaying}>
                                  <i />
                                  <i />
                                  <i />
                                </span>
                              ) : (
                                track.number
                              )}
                            </div>

                            {/* Track Title + Liked Check */}
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`truncate text-[14px] ${
                                  isCurrent
                                    ? 'font-semibold text-white'
                                    : 'font-normal text-white/90'
                                }`}
                              >
                                {track.title}
                              </span>
                              {isLiked && (
                                <Check
                                  className="h-3.5 w-3.5 shrink-0"
                                  style={{ color: album.palette.accentPill }}
                                />
                              )}
                              {concept === 'console' && (
                                <span className="ml-1 hidden rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] text-white/50 sm:inline">
                                  {track.format}
                                </span>
                              )}
                            </div>

                            {/* Artist / Credits Icon */}
                            <div className="flex justify-center text-white/35">
                              <User className="h-3.5 w-3.5" />
                            </div>

                            {/* Cider-style Stacked BPM & Key */}
                            <div className="text-right leading-tight tabular-nums">
                              <div className="text-[11px] font-semibold text-white/80">
                                {track.bpm}
                              </div>
                              <div className="text-[10px] font-medium text-white/45">
                                {track.musicalKey}
                              </div>
                            </div>

                            {/* Duration */}
                            <div className="text-right text-[12px] tabular-nums text-white/60">
                              {track.duration}
                            </div>

                            {/* Row Actions */}
                            <div
                              className="flex justify-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button
                                    type="button"
                                    className="flex h-7 w-7 items-center justify-center rounded-md text-white/45 hover:bg-white/10 hover:text-white"
                                    aria-label={`More actions for ${track.title}`}
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                  align="end"
                                  className="w-44 border-white/10 bg-[#141418] text-white"
                                >
                                  <DropdownMenuItem
                                    className="focus:bg-white/10 focus:text-white"
                                    onClick={() => selectTrack(originalIdx)}
                                  >
                                    {isCurrent && isPlaying ? 'Pause' : 'Play Now'}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    className="focus:bg-white/10 focus:text-white"
                                    onClick={() => toggleTrackLike(track.id)}
                                  >
                                    {isLiked ? 'Remove from Liked' : 'Like Song'}
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator className="bg-white/10" />
                                  <DropdownMenuItem className="focus:bg-white/10 focus:text-white">
                                    Seed AI DJ from Track
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </ScrollArea>

              {/* FLOATING TRANSPORT DOCK (Signature Cider Focal Point — adapted per concept) */}
              <div className="nc-dock-anchor">
                {concept === 'horizon' ? (
                  /* Concept 04: Detached Dual-Capsule Dock */
                  <div className="nc-dock-detached">
                    <div className="nc-dock-capsule flex items-center gap-1.5">
                      <Toggle
                        size="sm"
                        pressed={shuffleOn}
                        onPressedChange={setShuffleOn}
                        aria-label="Shuffle"
                        className="h-8 w-8 rounded-full p-0 text-white/60 hover:bg-white/10 hover:text-white data-[state=on]:bg-white/12 data-[state=on]:text-white"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                      </Toggle>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-full text-white/85 hover:bg-white/10 hover:text-white"
                        onClick={() =>
                          selectTrack(
                            (activeTrackIndex - 1 + album.tracks.length) % album.tracks.length
                          )
                        }
                      >
                        <SkipBack className="h-4 w-4 fill-current" />
                      </Button>
                      <Button
                        size="icon"
                        className="h-9 w-9 rounded-full border-0 text-black hover:opacity-90"
                        style={{
                          backgroundColor: album.palette.accentPill,
                          color: album.palette.accentInk,
                        }}
                        onClick={() => setIsPlaying((p) => !p)}
                      >
                        {isPlaying ? (
                          <Pause className="h-4 w-4 fill-current" />
                        ) : (
                          <Play className="h-4 w-4 fill-current ml-0.5" />
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-full text-white/85 hover:bg-white/10 hover:text-white"
                        onClick={() => selectTrack((activeTrackIndex + 1) % album.tracks.length)}
                      >
                        <SkipForward className="h-4 w-4 fill-current" />
                      </Button>
                      <Toggle
                        size="sm"
                        pressed={repeatOn}
                        onPressedChange={setRepeatOn}
                        aria-label="Repeat"
                        className="h-8 w-8 rounded-full p-0 text-white/60 hover:bg-white/10 hover:text-white data-[state=on]:bg-white/12 data-[state=on]:text-white"
                      >
                        <Repeat className="h-3.5 w-3.5" />
                      </Toggle>
                    </div>

                    <div className="nc-dock-capsule flex items-center gap-3 px-3.5 py-2">
                      <img
                        src={album.artDataUri}
                        alt={currentTrack.title}
                        className="h-9 w-9 rounded-full border border-white/15 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13px] font-semibold text-white">
                            {currentTrack.title}
                          </span>
                          <span className="shrink-0 text-[10px] tabular-nums text-white/45">
                            {formatClock(progressSec)} / -{formatClock(remainingSec)}
                          </span>
                        </div>
                        <div className="mt-1 nc-slider">
                          <Slider
                            value={[progressSec]}
                            max={currentTrack.durationSec}
                            step={1}
                            onValueChange={(v) => setProgressSec(v[0] ?? 0)}
                            aria-label="Playback position"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        className="text-white/60 hover:text-white"
                        onClick={() => toggleTrackLike(currentTrack.id)}
                        aria-label="Like current track"
                      >
                        <Heart
                          className="h-4 w-4"
                          style={
                            likedIds[currentTrack.id]
                              ? {
                                  fill: album.palette.accentPill,
                                  color: album.palette.accentPill,
                                }
                              : undefined
                          }
                        />
                      </button>
                    </div>

                    <div className="nc-dock-capsule flex items-center gap-2.5">
                      <button
                        type="button"
                        className="text-white/70 hover:text-white"
                        onClick={() => setMuted((m) => !m)}
                      >
                        {muted || volume === 0 ? (
                          <VolumeX className="h-4 w-4" />
                        ) : (
                          <Volume2 className="h-4 w-4" />
                        )}
                      </button>
                      <div className="w-20 nc-slider">
                        <Slider
                          value={[muted ? 0 : volume]}
                          max={100}
                          step={1}
                          onValueChange={(v) => {
                            setMuted(false);
                            setVolume(v[0] ?? 70);
                          }}
                          aria-label="Volume"
                        />
                      </div>
                      <button
                        type="button"
                        className="text-white/60 hover:text-white"
                        aria-label="Mini player"
                      >
                        <PictureInPicture2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Concepts 01, 02, 03: Unified Smoked-Glass Cider Dock */
                  <div className="nc-dock">
                    {/* Top Edge Progress Bar (or Micro-Waveform in Concept 02) */}
                    <div className="mb-2 flex items-center gap-3">
                      <span className="w-8 text-[11px] tabular-nums text-white/50">
                        {formatClock(progressSec)}
                      </span>

                      {concept === 'atmospheric' ? (
                        <div
                          className="nc-waveform-bar"
                          role="slider"
                          aria-label="Waveform progress"
                          aria-valuemin={0}
                          aria-valuemax={currentTrack.durationSec}
                          aria-valuenow={progressSec}
                          tabIndex={0}
                          onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const ratio = Math.max(
                              0,
                              Math.min(1, (e.clientX - rect.left) / rect.width)
                            );
                            setProgressSec(Math.round(ratio * currentTrack.durationSec));
                          }}
                        >
                          {album.waveform.map((amp, i) => {
                            const barRatio = i / album.waveform.length;
                            return (
                              <span
                                key={i}
                                data-filled={barRatio <= progressRatio}
                                style={{ height: `${Math.max(22, amp)}%` }}
                              />
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex-1 nc-slider">
                          <Slider
                            value={[progressSec]}
                            max={currentTrack.durationSec}
                            step={1}
                            onValueChange={(v) => setProgressSec(v[0] ?? 0)}
                            aria-label="Playback position"
                          />
                        </div>
                      )}

                      <span className="w-9 text-right text-[11px] tabular-nums text-white/50">
                        -{formatClock(remainingSec)}
                      </span>
                    </div>

                    {/* Bottom Control Row */}
                    <div className="grid grid-cols-[1fr_minmax(260px,1.25fr)_1fr] items-center gap-3">
                      {/* Left Transport Cluster */}
                      <div className="flex items-center gap-1">
                        <Toggle
                          size="sm"
                          pressed={shuffleOn}
                          onPressedChange={setShuffleOn}
                          aria-label="Shuffle"
                          className="h-8 w-8 rounded-full p-0 text-white/55 hover:bg-white/10 hover:text-white data-[state=on]:bg-white/12 data-[state=on]:text-white"
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                        </Toggle>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-full text-white/85 hover:bg-white/10 hover:text-white"
                          onClick={() =>
                            selectTrack(
                              (activeTrackIndex - 1 + album.tracks.length) % album.tracks.length
                            )
                          }
                        >
                          <SkipBack className="h-4 w-4 fill-current" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 rounded-full text-white hover:bg-white/12"
                          onClick={() => setIsPlaying((p) => !p)}
                        >
                          {isPlaying ? (
                            <Pause className="h-5 w-5 fill-current" />
                          ) : (
                            <Play className="h-5 w-5 fill-current ml-0.5" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-full text-white/85 hover:bg-white/10 hover:text-white"
                          onClick={() => selectTrack((activeTrackIndex + 1) % album.tracks.length)}
                        >
                          <SkipForward className="h-4 w-4 fill-current" />
                        </Button>
                        <Toggle
                          size="sm"
                          pressed={repeatOn}
                          onPressedChange={setRepeatOn}
                          aria-label="Repeat"
                          className="h-8 w-8 rounded-full p-0 text-white/55 hover:bg-white/10 hover:text-white data-[state=on]:bg-white/12 data-[state=on]:text-white"
                        >
                          <Repeat className="h-3.5 w-3.5" />
                        </Toggle>

                        <Separator orientation="vertical" className="mx-1.5 h-4 bg-white/10" />

                        <button
                          type="button"
                          onClick={() => toggleTrackLike(currentTrack.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
                          aria-label="Like song"
                        >
                          <Check
                            className="h-3.5 w-3.5"
                            style={
                              likedIds[currentTrack.id]
                                ? { color: album.palette.accentPill }
                                : undefined
                            }
                          />
                        </button>
                        <button
                          type="button"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-white/55 hover:bg-white/10 hover:text-white"
                          aria-label="Favorite"
                        >
                          <Star className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-white/55 hover:bg-white/10 hover:text-white"
                          aria-label="Audio EQ"
                          onClick={() => {
                            setQueueOpen(true);
                            setRightTab('aidj');
                          }}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Center Recessed Track Capsule */}
                      <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.05] px-2.5 py-1.5">
                        <img
                          src={album.artDataUri}
                          alt={currentTrack.title}
                          className="h-9 w-9 shrink-0 rounded-md border border-white/10 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-semibold leading-tight text-white">
                            {currentTrack.title}
                          </div>
                          <div className="truncate text-[11px] text-white/55">
                            {currentTrack.album} — {currentTrack.artist}
                          </div>
                        </div>
                        {concept === 'console' ? (
                          <span className="hidden shrink-0 rounded border border-white/12 bg-black/35 px-1.5 py-0.5 font-mono text-[9.5px] text-white/75 xl:inline">
                            {album.formatLabel} · AutoEQ
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5 text-white/45">
                            <AudioLines className="h-3.5 w-3.5" />
                            <Quote className="h-3.5 w-3.5" />
                          </div>
                        )}
                      </div>

                      {/* Right Volume & Output Cluster */}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          className="text-white/65 hover:text-white"
                          onClick={() => setMuted((m) => !m)}
                          aria-label="Toggle mute"
                        >
                          {muted || volume === 0 ? (
                            <VolumeX className="h-4 w-4" />
                          ) : (
                            <Volume2 className="h-4 w-4" />
                          )}
                        </button>
                        <div className="w-24 nc-slider">
                          <Slider
                            value={[muted ? 0 : volume]}
                            max={100}
                            step={1}
                            onValueChange={(v) => {
                              setMuted(false);
                              setVolume(v[0] ?? 70);
                            }}
                            aria-label="Volume"
                          />
                        </div>
                        <button
                          type="button"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-white/55 hover:bg-white/10 hover:text-white"
                          aria-label="Mini player"
                        >
                          <PictureInPicture2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-white/55 hover:bg-white/10 hover:text-white"
                          aria-label="Fullscreen visualizer"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </main>

          {/* RIGHT QUEUE / INSPECTOR DRAWER */}
          {queueOpen && (
            <aside className="nc-queue-panel" aria-label="Queue and Inspector">
              {/* Native Windows Desktop Titlebar Controls */}
              <div className="mb-2 flex items-center justify-end gap-1 text-white/55">
                <button
                  type="button"
                  className="flex h-6 w-8 items-center justify-center rounded hover:bg-white/10 hover:text-white"
                  aria-label="Minimize"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className="flex h-6 w-8 items-center justify-center rounded hover:bg-white/10 hover:text-white"
                  aria-label="Maximize"
                >
                  <Square className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  className="flex h-6 w-8 items-center justify-center rounded hover:bg-red-500/80 hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Concept 02 uses Shadcn Tabs (Queue | Lyrics | AI DJ); others keep Cider pill bar */}
              {concept === 'atmospheric' ? (
                <Tabs
                  value={rightTab}
                  onValueChange={(v) => setRightTab(v as 'queue' | 'lyrics' | 'aidj')}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <TabsList className="mb-3 grid h-8 w-full grid-cols-3 rounded-full border border-white/10 bg-white/[0.04] p-0.5">
                    <TabsTrigger
                      value="queue"
                      className="rounded-full text-[11px] text-white/60 data-[state=active]:bg-white/12 data-[state=active]:text-white"
                    >
                      Queue
                    </TabsTrigger>
                    <TabsTrigger
                      value="lyrics"
                      className="rounded-full text-[11px] text-white/60 data-[state=active]:bg-white/12 data-[state=active]:text-white"
                    >
                      Lyrics
                    </TabsTrigger>
                    <TabsTrigger
                      value="aidj"
                      className="rounded-full text-[11px] text-white/60 data-[state=active]:bg-white/12 data-[state=active]:text-white"
                    >
                      AI DJ
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="queue" className="mt-0 flex min-h-0 flex-1 flex-col">
                    <QueuePanelContent
                      album={album}
                      currentTrack={currentTrack}
                      activeTrackIndex={activeTrackIndex}
                      upcomingTracks={upcomingTracks}
                      onSelectTrack={selectTrack}
                      showAutoEqCard={false}
                    />
                  </TabsContent>

                  <TabsContent value="lyrics" className="mt-0 flex min-h-0 flex-1 flex-col">
                    <ScrollArea className="flex-1 pr-2">
                      <div className="space-y-4 py-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-white/40">
                          Synced Lyrics · {currentTrack.title}
                        </div>
                        {album.lyrics.map((item) => (
                          <div
                            key={item.time}
                            className={`rounded-xl p-2.5 transition-colors ${
                              item.active
                                ? 'bg-white/[0.07] text-[15px] font-semibold text-white'
                                : 'text-[13px] text-white/45'
                            }`}
                          >
                            <div className="mb-0.5 font-mono text-[10px] opacity-55">
                              {item.time}
                            </div>
                            {item.line}
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="aidj" className="mt-0 flex min-h-0 flex-1 flex-col">
                    <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.035] p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-semibold text-white">
                          Local AI DJ Deck
                        </span>
                        <Badge
                          variant="outline"
                          className="border-emerald-400/30 bg-emerald-400/10 text-[10px] text-emerald-300"
                        >
                          Ready
                        </Badge>
                      </div>
                      <p className="text-[12px] leading-relaxed text-white/55">
                        Crossfade transitions matched around {currentTrack.bpm} BPM ({currentTrack.musicalKey}) using your local Subsonic library.
                      </p>
                      <Button
                        size="sm"
                        className="w-full rounded-full text-xs font-semibold"
                        style={{
                          backgroundColor: album.palette.accentPill,
                          color: album.palette.accentInk,
                        }}
                      >
                        <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                        Queue 5 Harmonic Matches
                      </Button>
                    </div>
                  </TabsContent>
                </Tabs>
              ) : (
                <>
                  {/* Cider Queue Toolbar */}
                  <div className="mb-3 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.07] text-white"
                      aria-label="Queue view"
                      onClick={() => setRightTab('queue')}
                    >
                      <ListMusic className="h-3.5 w-3.5" />
                    </button>

                    <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1">
                      <button
                        type="button"
                        className={`p-1 transition-colors ${
                          shuffleOn ? 'text-white' : 'text-white/45 hover:text-white'
                        }`}
                        onClick={() => setShuffleOn((s) => !s)}
                        aria-label="Shuffle queue"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className={`p-1 transition-colors ${
                          repeatOn ? 'text-white' : 'text-white/45 hover:text-white'
                        }`}
                        onClick={() => setRepeatOn((r) => !r)}
                        aria-label="Repeat queue"
                      >
                        <Repeat className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className="p-1 transition-colors"
                        style={{
                          color: autoPlayOn ? album.palette.accentPill : 'rgba(255,255,255,0.45)',
                        }}
                        onClick={() => setAutoPlayOn((a) => !a)}
                        aria-label="Toggle AutoPlay"
                      >
                        <InfinityIcon className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium tabular-nums text-white/75">
                      {album.tracks.length} items
                    </div>
                  </div>

                  <QueuePanelContent
                    album={album}
                    currentTrack={currentTrack}
                    activeTrackIndex={activeTrackIndex}
                    upcomingTracks={upcomingTracks}
                    onSelectTrack={selectTrack}
                    showAutoEqCard={concept === 'console'}
                  />
                </>
              )}

              {/* Bottom AutoPlay + Remaining Time Bar */}
              <div className="mt-2 pt-2 border-t border-white/[0.07]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-white/85">
                    <InfinityIcon className="h-4 w-4 text-white/60" />
                    <span>AutoPlay</span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10.5px] tabular-nums text-white/75">
                    <Clock3 className="h-3 w-3 opacity-65" />
                    <span>1h 25m → 11:08 PM</span>
                    <Moon className="h-3 w-3 opacity-65" />
                  </div>
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
};

interface QueuePanelContentProps {
  album: (typeof CONCEPT_ALBUMS)[number];
  currentTrack: (typeof CONCEPT_ALBUMS)[number]['tracks'][number];
  activeTrackIndex: number;
  upcomingTracks: (typeof CONCEPT_ALBUMS)[number]['tracks'];
  onSelectTrack: (index: number) => void;
  showAutoEqCard: boolean;
}

const QueuePanelContent: React.FC<QueuePanelContentProps> = ({
  album,
  currentTrack,
  activeTrackIndex,
  upcomingTracks,
  onSelectTrack,
  showAutoEqCard,
}) => {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Now Playing Card */}
      <div className="mb-3">
        <div className="mb-1.5 flex items-center justify-between px-1">
          <span className="text-[12px] font-semibold text-white/90">Now Playing</span>
          <span className="inline-flex items-center gap-1 text-[11px] tabular-nums text-white/45">
            <Clock3 className="h-3 w-3" />
            {activeTrackIndex + 1}
          </span>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.09] bg-white/[0.06] p-2">
          <img
            src={album.artDataUri}
            alt={currentTrack.title}
            className="h-10 w-10 shrink-0 rounded-md object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-semibold text-white">
              {currentTrack.title}
            </div>
            <div className="truncate text-[11px] text-white/55">
              {currentTrack.artist} — {currentTrack.album}
            </div>
          </div>
        </div>
      </div>

      {/* Playing Next Header */}
      <div className="mb-1.5 flex items-center justify-between px-1">
        <div>
          <div className="text-[12px] font-semibold text-white/90">Playing Next</div>
          <div className="text-[11px] text-white/45">From {album.title}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] tabular-nums text-white/45">
            {activeTrackIndex + 1} of {album.tracks.length}
          </span>
          <img
            src={album.artDataUri}
            alt={album.title}
            className="h-6 w-6 rounded border border-white/10 object-cover"
          />
        </div>
      </div>

      {/* Queue List */}
      <ScrollArea className="min-h-0 flex-1 -mx-1 px-1">
        <div className="space-y-0.5 pb-2">
          {upcomingTracks.map((track) => {
            const idx = album.tracks.findIndex((t) => t.id === track.id);
            return (
              <div
                key={track.id}
                role="button"
                tabIndex={0}
                className="nc-queue-row"
                onClick={() => onSelectTrack(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTrack(idx);
                  }
                }}
              >
                <span className="text-center text-[11px] tabular-nums text-white/40">
                  {track.number}
                </span>
                <img
                  src={album.artDataUri}
                  alt={track.title}
                  className="h-9 w-9 rounded-md border border-white/10 object-cover"
                />
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-medium text-white/90">
                    {track.title}
                  </div>
                  <div className="truncate text-[10.5px] text-white/45">
                    {track.artist} — {track.album}
                  </div>
                </div>
              </div>
            );
          })}
          {upcomingTracks.length === 0 && (
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-center text-[11.5px] text-white/45">
              End of album · AutoPlay will continue with similar tracks.
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Concept 03: Pinned AutoEQ & Signal Chain Card */}
      {showAutoEqCard && (
        <div className="mt-2 rounded-lg border border-white/10 bg-white/[0.035] p-2.5">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-mono uppercase tracking-wider text-white/55">
              Signal Path
            </span>
            <span
              className="font-mono font-semibold"
              style={{ color: album.palette.accentPill }}
            >
              AutoEQ ON
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-white/80">
            <span>Sennheiser HD 650</span>
            <span className="font-mono text-[10px] text-white/50">
              {currentTrack.bitrate}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
