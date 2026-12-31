import { DjBadge, DjHaze, PlayerCover, useDjPlayback } from './player/DjPresentation';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { CSSProperties } from 'react';
import {
    Play, Pause, SkipBack, SkipForward,
    Volume2, Volume1, VolumeX, ChevronDown,
    Heart, Repeat, Repeat1, Activity, Eye, EyeOff, Disc3, AudioWaveform
} from 'lucide-react';
import { useStore } from '../context/Store';
import { Visualizer } from './Visualizer';
import { useAudioProgress } from '../hooks/useAudioProgress';
import { useAdaptiveColors } from '../hooks/useAdaptiveColors';
import { useArtistImage } from '../hooks/useArtistImage';
import { useTrackWaveform } from '../hooks/useTrackWaveform';
import { PlaybackProgress } from './player/PlaybackProgress';
import { PlaybackStatus } from './player/PlaybackStatus';
import { ServerConnectionBanner } from './ServerConnectionBanner';
import { SpeedPitchControls } from './player/SpeedPitchControls';
import { VISUALIZER_MODES } from '../types';
import { useTheme } from '../context/ThemeContext';
import { WindowControls } from './window/WindowControls';
import { usePlatform } from '../platform/PlatformContext';
import { ArtworkImage } from './ArtworkImage';

interface SyncedLine {
    time: number;
    text: string;
}

interface PlayerProps {
    isExpanded: boolean;
    onClose: () => void;
}

const appRegion = (region: 'drag' | 'no-drag'): CSSProperties =>
    ({ WebkitAppRegion: region }) as CSSProperties;

const withAlpha = (color: string, alpha: number) => {
    if (color.startsWith('#')) {
        const hex = color.slice(1);
        const normalized = hex.length === 3
            ? hex.split('').map(char => char + char).join('')
            : hex;

        if (normalized.length === 6) {
            const r = parseInt(normalized.slice(0, 2), 16);
            const g = parseInt(normalized.slice(2, 4), 16);
            const b = parseInt(normalized.slice(4, 6), 16);
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
    }

    return color;
};

export const Player: React.FC<PlayerProps> = ({ isExpanded, onClose }) => {
    const { mode } = useTheme();
    const {
        queue, currentSongIndex, isPlaying, togglePlay, nextSong, prevSong,
        volume, setVolume, playSong,
        service, setView, audioRef,
        visualizerMode, setVisualizerMode,
        repeatMode, toggleRepeat, toggleLike,
        isZenMode, setZenMode,
        settings, updateSettings
    } = useStore();

    const { dj, playQueueIndex } = useStore();
    const voice = useDjPlayback();
    const [activeTab, setActiveTab] = useState<'playing' | 'queue' | 'lyrics'>('playing');
    useEffect(() => { if (dj.state.active && activeTab === 'lyrics') setActiveTab('queue'); }, [dj.state.active, activeTab]);
    const [lyrics, setLyrics] = useState('');
    const [syncedLyrics, setSyncedLyrics] = useState<SyncedLine[]>([]);
    const [loadingLyrics, setLoadingLyrics] = useState(false);
    const { currentTime, duration, setCurrentTime } = useAudioProgress(audioRef);
    const [visualProgress, setVisualProgress] = useState(0); // For immediate visual feedback
    const [showZenControls, setShowZenControls] = useState(false);

    const lyricsContainerRef = useRef<HTMLDivElement>(null);
    const activeLineRef = useRef<HTMLParagraphElement>(null);

    const currentSong = queue[currentSongIndex];
    const coverArt = currentSong ? service.getCoverArtUrl(currentSong.coverArt || currentSong.id, 800) : '';
    const streamUrl = currentSong ? service.getStreamUrl(currentSong.id, currentSong.suffix) : null;
    const progressMode = voice.speech ? 'bar' : settings.progressVisualization;
    const waveform = useTrackWaveform(currentSong?.id, progressMode === 'waveform' ? streamUrl : null);
    const { colors } = useAdaptiveColors(coverArt);
    const { image: artistImage } = useArtistImage(currentSong?.artistId, currentSong?.artist);
    const isLightMode = mode === 'light';
    const platform = usePlatform();
    const isWindows = platform?.info.os === 'win32';

    const parseLyrics = useCallback((lrc: string) => {
        if (!lrc) return [];
        const lines = lrc.split('\n');
        const result: SyncedLine[] = [];
        const timeRegex = /\[(\d+):(\d{2})(?:\.(\d{2,3}))?\]/g;
        for (const line of lines) {
            timeRegex.lastIndex = 0;
            const matches = [...line.matchAll(timeRegex)];
            if (matches.length > 0) {
                const text = line.replace(timeRegex, '').trim();
                if (!text) continue;
                matches.forEach(match => {
                    const minutes = parseInt(match[1]);
                    const seconds = parseInt(match[2]);
                    const msStr = match[3];
                    let ms = 0;
                    if (msStr) ms = parseInt(msStr.padEnd(3, '0'));
                    const time = minutes * 60 + seconds + ms / 1000;
                    result.push({ time, text });
                });
            }
        }
        return result.sort((a, b) => a.time - b.time);
    }, []);

    useEffect(() => {
        setSyncedLyrics([]); setLyrics('');
        const fetchLyrics = async () => {
            if (activeTab === 'lyrics' && currentSong) {
                setLoadingLyrics(true);
                const text = await service.getLyrics(currentSong.artist, currentSong.title, currentSong.album, currentSong.duration, currentSong.id);
                const parsed = parseLyrics(text);
                if (parsed.length > 0) { setSyncedLyrics(parsed); setLyrics(''); }
                else { setSyncedLyrics([]); setLyrics(text || "No lyrics found."); }
                setLoadingLyrics(false);
            }
        };
        fetchLyrics();
    }, [activeTab, currentSong, service, parseLyrics]);

    const activeLineIndex = syncedLyrics.findIndex((line, index) => {
        const nextLine = syncedLyrics[index + 1];
        return currentTime >= line.time && (!nextLine || currentTime < nextLine.time);
    });

    useEffect(() => {
        if (activeLineRef.current && activeTab === 'lyrics') {
            activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [activeLineIndex, activeTab]);

    const cycleVisualizerMode = useCallback(() => {
        const nextIndex = (VISUALIZER_MODES.indexOf(visualizerMode) + 1) % VISUALIZER_MODES.length;
        setVisualizerMode(VISUALIZER_MODES[nextIndex]);
    }, [visualizerMode, setVisualizerMode]);

    useEffect(() => {
        setShowZenControls(isZenMode);
    }, [isZenMode]);

    if (!currentSong) return null;

    const progress = duration ? (currentTime / duration) * 100 : 0;
    const displayProgress = voice.speech ? voice.progress : visualProgress || progress; // Use visual progress if actively seeking
    const formatTime = (s: number) => {
        const min = Math.floor(s / 60);
        const sec = Math.floor(s % 60);
        return `${min}:${sec < 10 ? '0' + sec : sec}`;
    };

    const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (voice.speech) return;
        const newProgress = parseFloat(e.target.value);
        setVisualProgress(newProgress); // Immediate visual update
        const newTime = (newProgress / 100) * duration;
        const audio = audioRef.current;
        if (audio) audio.currentTime = newTime;
        setCurrentTime(newTime);
        // Clear visual progress after a brief delay
        setTimeout(() => setVisualProgress(0), 50);
    };

    const toggleProgressMode = () => {
        updateSettings({ progressVisualization: progressMode === 'waveform' ? 'bar' : 'waveform' });
    };

    const playerBackground = isLightMode
        ? {
            backgroundColor: '#f4f4f5',
            backgroundImage: [
                `radial-gradient(circle at 18% 18%, ${withAlpha(colors.primary, 0.18)}, transparent 34%)`,
                `radial-gradient(circle at 78% 82%, ${withAlpha(colors.secondary || colors.primary, 0.14)}, transparent 36%)`,
                'linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(244,244,245,0.94) 44%, rgba(229,229,229,0.92) 100%)'
            ].join(', '),
        }
        : {
            backgroundColor: '#0a0a0a',
            backgroundImage: colors.gradient,
        };

    return (
        <div className={`fixed inset-0 z-[60] flex flex-col bg-neutral-200 dark:bg-[#0a0a0a] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${isExpanded || isZenMode ? 'translate-y-0' : 'translate-y-full'}`}
            data-nebula-player="fullscreen"
            inert={!isExpanded && !isZenMode}
            aria-hidden={!isExpanded && !isZenMode}
            style={playerBackground}
        >
            <DjHaze speech={voice.speech} />
            {isWindows && (
                <div
                    className="relative z-20 h-8 flex items-center justify-between px-3 border-b border-white/10"
                    style={appRegion('drag')}
                >
                    <div className="pointer-events-none absolute inset-0 -z-10 bg-black/40 backdrop-blur-xl" />
                    <div className="w-24 shrink-0" aria-hidden="true" />
                    <span className="text-sm font-bold tracking-tight text-white">
                        Nebula
                    </span>
                    <div className="w-24 shrink-0 flex justify-end">
                        <WindowControls />
                    </div>
                </div>
            )}
            <ServerConnectionBanner />
            {/* Dot pattern background */}
            <div
                className={`absolute inset-0 pointer-events-none ${isLightMode ? 'opacity-45' : 'opacity-30'}`}
                data-nebula-player-atmosphere="dots"
                style={{
                    backgroundImage: `radial-gradient(circle, ${withAlpha(colors.primary, isLightMode ? 0.14 : 0.18)} 1px, transparent 1px)`,
                    backgroundSize: '24px 24px'
                }}
            />

            {isLightMode && (
                <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-white/50 via-white/25 to-neutral-200/55" />
            )}

            {/* Subtle album color orbs */}
            <div
                className={`absolute top-0 left-1/4 w-[500px] h-[500px] rounded-full blur-[180px] pointer-events-none ${isLightMode ? 'opacity-[0.16]' : 'opacity-[0.05]'}`}
                data-nebula-player-atmosphere="primary"
                style={{ backgroundColor: colors.primary }}
            />
            <div
                className={`absolute bottom-0 right-1/4 w-[400px] h-[400px] rounded-full blur-[160px] pointer-events-none ${isLightMode ? 'opacity-[0.12]' : 'opacity-[0.04]'}`}
                data-nebula-player-atmosphere="secondary"
                style={{ backgroundColor: colors.secondary || colors.primary }}
            />

            {/* Ambient Visualizer with gaussian blur */}
            {isPlaying && !voice.speech && !isZenMode && (
                <div className="absolute inset-0 z-0 pointer-events-none" style={{ filter: 'blur(8px)' }}>
                    <Visualizer className={`w-full h-full ${isLightMode ? 'opacity-10' : 'opacity-15'}`} primaryColor={colors.primary} secondaryColor={colors.secondary || colors.primary} />
                </div>
            )}

            {/* Zen Mode Visualizer */}
            {isZenMode && !voice.speech && (
                <div className="absolute inset-0 z-0">
                    <Visualizer className="w-full h-full opacity-80" primaryColor={colors.primary} secondaryColor={colors.secondary || colors.primary} />
                </div>
            )}

            {/* Top Navigation */}
            <header className={`relative z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-2 p-4 md:p-6 transition-opacity duration-500 ${isZenMode ? 'opacity-0 hover:opacity-100' : ''}`} data-nebula-fullscreen-header>
                <div className="flex items-center justify-start" style={appRegion('no-drag')}>
                    <button
                        onClick={onClose}
                        className="w-10 h-10 rounded-lg bg-neutral-200 dark:bg-white/10 flex items-center justify-center hover:bg-neutral-300 dark:hover:bg-white/20 transition-all active:scale-95"
                        aria-label="Close player"
                    >
                        <ChevronDown className="w-5 h-5 text-neutral-900 dark:text-white" />
                    </button>
                </div>

                {/* Tab Navigation */}
                {!isZenMode ? (
                    <div
                        className="flex items-center justify-center gap-1 bg-neutral-200 dark:bg-white/5 rounded-lg p-1 max-w-full"
                        data-nebula-fullscreen-tabs
                        style={appRegion('no-drag')}
                    >
                        {(dj.state.active ? ['playing', 'queue'] as const : ['playing', 'lyrics', 'queue'] as const).map(tab => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                aria-pressed={activeTab === tab}
                                className={`min-w-[76px] sm:w-[104px] px-2.5 py-2 rounded-md text-[12px] font-[650] whitespace-nowrap transition-all ${activeTab === tab
                                    ? 'bg-white text-black shadow-sm'
                                    : 'text-neutral-600 dark:text-white/50 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/5'
                                    }`}
                            >
                                {tab === 'playing' ? 'Now Playing' : tab === 'lyrics' ? 'Lyrics' : 'Queue'}
                            </button>
                        ))}
                    </div>
                ) : <div />}

                <div className="flex items-center justify-end gap-2" style={appRegion('no-drag')}>
                    <button
                        onClick={cycleVisualizerMode}
                        className="w-10 h-10 rounded-lg bg-neutral-200 dark:bg-white/10 flex items-center justify-center hover:bg-neutral-300 dark:hover:bg-white/20 transition-all active:scale-95"
                        title={`Visualizer: ${visualizerMode}`}
                        aria-label={`Change visualizer mode (current: ${visualizerMode})`}
                    >
                        <Activity className="w-5 h-5 text-neutral-900 dark:text-white" />
                    </button>
                    <button
                        onClick={() => setZenMode(!isZenMode)}
                        className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all active:scale-95 ${isZenMode ? 'bg-white text-black' : 'bg-neutral-200 dark:bg-white/10 hover:bg-neutral-300 dark:hover:bg-white/20 text-neutral-900 dark:text-white'}`}
                        aria-label={isZenMode ? 'Exit zen mode' : 'Enter zen mode'}
                    >
                        {isZenMode ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                </div>
            </header>
            <div className="relative z-20 flex justify-center px-6">
                <PlaybackStatus />
            </div>

            {/* Main Content Area */}
            <div className={`relative z-10 flex-1 flex flex-col overflow-hidden ${isZenMode ? 'opacity-0 hover:opacity-100 transition-opacity duration-700' : ''}`} data-nebula-fullscreen-main>

                {/* Now Playing Tab */}
                {activeTab === 'playing' && !isZenMode && (
                    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                        {/* Side by side down to 760px wide; artwork is sized from both
                            viewport dimensions so art, progress, transport and volume fit
                            without scrolling at any window >= 760x560. */}
                        <div className="flex min-h-full w-full flex-col min-[760px]:flex-row items-center justify-center gap-6 min-[760px]:gap-[clamp(24px,4.5vw,80px)] px-6 min-[760px]:px-[clamp(24px,4vw,48px)] pb-[clamp(12px,3vh,32px)]" data-nebula-fullscreen-playing>
                        {/* Album Art */}
                        <div className="relative shrink-0 w-[min(380px,80vw,38vh)] min-[760px]:w-[min(480px,40vw,62vh)]" data-nebula-fullscreen-art>
                            <div className={`relative isolate aspect-square rounded-xl overflow-hidden shadow-2xl transition-all duration-700 w-full ${isPlaying ? 'scale-100' : 'scale-95 opacity-70'}`}>
                                <PlayerCover src={coverArt}
                                    alt={voice.speech ? 'AI DJ' : currentSong.title}
                                    className="w-full h-full object-cover"
                                />
                                {/* Vinyl spinning indicator */}
                                {isPlaying && (
                                    <div className="absolute bottom-4 right-4 w-10 h-10 rounded-full bg-black/60 flex items-center justify-center">
                                        <Disc3 className="w-6 h-6 text-white animate-spin" style={{ animationDuration: '3s' }} />
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Song Info & Controls */}
                        <div className="relative min-w-0 flex-1 flex flex-col items-center min-[760px]:items-start text-center min-[760px]:text-left w-full max-w-lg" data-nebula-fullscreen-info>
                            {/* Title & Artist */}
                            <DjBadge />
                            <h1 className="line-clamp-2 text-[length:clamp(22px,6vw,30px)] min-[760px]:text-[length:clamp(24px,min(3.8vw,6.4vh),48px)] font-black text-neutral-900 dark:text-white mb-[clamp(4px,1vh,8px)] leading-tight" title={voice.speech ? 'AI DJ' : currentSong.title}>
                                {voice.speech ? 'AI DJ' : currentSong.title}
                            </h1>
                            <p
                                className="text-[length:clamp(15px,2.6vh,20px)] text-neutral-600 dark:text-white/50 font-medium mb-1 cursor-pointer hover:text-neutral-900 dark:hover:text-white transition-colors"
                                onClick={() => { if (voice.speech) return; setView('ARTIST_DETAIL', currentSong.artistId); onClose(); }}
                            >
                                {voice.speech ? voice.subtitle : currentSong.artist}
                            </p>
                            <p
                                className="text-sm text-neutral-500 dark:text-white/50 mb-[clamp(12px,3.4vh,32px)] cursor-pointer hover:text-neutral-900 dark:hover:text-white transition-colors"
                                onClick={() => { if (voice.speech) return; setView('ALBUM_DETAIL', currentSong.albumId); onClose(); }}
                            >
                                {voice.speech ? '' : currentSong.album}
                                {!voice.speech && currentSong.suffix && (
                                    <>
                                        <span aria-hidden="true"> · </span>
                                        {currentSong.suffix.toUpperCase()}
                                        {currentSong.bitRate ? ` · ${currentSong.bitRate} kbps` : ''}
                                    </>
                                )}
                            </p>

                            {/* Progress Bar */}
                            <div className="w-full mb-[clamp(10px,3.4vh,32px)]">
                                <div className="flex justify-end mb-[clamp(4px,1vh,8px)]">
                                    <button
                                        onClick={toggleProgressMode}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-semibold uppercase tracking-wider text-neutral-600 hover:text-neutral-900 bg-neutral-200 hover:bg-neutral-300 transition-all dark:text-white/70 dark:bg-white/10 dark:hover:bg-white/20 dark:hover:text-white"
                                        title={`Progress style: ${progressMode}`}
                                        aria-label={`Switch progress style (current: ${progressMode})`}
                                    >
                                        <AudioWaveform className="w-3.5 h-3.5" />
                                        {progressMode === 'waveform' ? 'Waveform' : 'Bar'}
                                    </button>
                                </div>
                                <PlaybackProgress
                                    progress={displayProgress}
                                    mode={progressMode}
                                    accentColor={colors.primary}
                                    secondaryColor={colors.secondary}
                                    baseColor={withAlpha(colors.primary, progressMode === 'waveform' ? 0.24 : 0.16)}
                                    markerColor={colors.secondary || colors.primary}
                                    waveform={waveform}
                                    onScrub={handleScrub}
                                    scrubbable={!voice.speech}
                                    trackClassName={`cursor-pointer transition-all duration-300 ${progressMode === 'waveform'
                                        ? 'h-[clamp(48px,12vh,112px)] bg-transparent rounded-none'
                                        : 'h-2 dark:bg-white/10 rounded'
                                        }`}
                                />
                                <div className="nebula-time flex justify-between mt-2 text-xs text-neutral-600 dark:text-white/60">
                                    <span>{formatTime(voice.speech ? voice.position : currentTime)}</span>
                                    <span>{formatTime(voice.speech ? voice.duration : duration)}</span>
                                </div>
                            </div>

                            {/* Main Controls */}
                            <div className="flex items-center justify-center gap-[clamp(8px,2vw,24px)] mb-[clamp(10px,3.4vh,32px)] w-full" data-nebula-fullscreen-transport>
                                <button
                                    onClick={toggleRepeat}
                                    disabled={dj.state.active}
                                    title={dj.state.active ? "Repeat is unavailable during AI DJ" : undefined}
                                    className={`p-3 rounded-lg transition-all ${repeatMode === 'OFF' ? 'text-neutral-500 dark:text-white/50 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-white/5' : 'text-neutral-900 dark:text-white bg-neutral-200 dark:bg-white/10'}`}
                                    aria-label={`Repeat mode: ${repeatMode}`}
                                >
                                    {repeatMode === 'ONE' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
                                </button>

                                <button
                                    onClick={prevSong}
                                    className="p-4 text-neutral-700 dark:text-white/70 hover:text-neutral-900 dark:hover:text-white transition-all hover:scale-110 active:scale-95"
                                    aria-label="Previous track"
                                >
                                    <SkipBack className="w-8 h-8" fill="currentColor" />
                                </button>

                                <button
                                    onClick={togglePlay}
                                    className="size-[clamp(56px,10vh,80px)] shrink-0 rounded-lg bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-xl"
                                    aria-label={voice.playing ? 'Pause' : 'Play'}
                                >
                                    {voice.playing ? (
                                        <Pause className="w-8 h-8" fill="currentColor" />
                                    ) : (
                                        <Play className="w-8 h-8 ml-1" fill="currentColor" />
                                    )}
                                </button>

                                <button
                                    onClick={nextSong}
                                    className="p-4 text-neutral-700 dark:text-white/70 hover:text-neutral-900 dark:hover:text-white transition-all hover:scale-110 active:scale-95"
                                    aria-label="Next track"
                                >
                                    <SkipForward className="w-8 h-8" fill="currentColor" />
                                </button>

                                <button
                                    disabled={voice.speech}
                                    onClick={() => toggleLike(currentSong)}
                                    className={`p-3 rounded-lg transition-all ${currentSong.starred ? 'text-red-500 bg-red-500/10' : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200 dark:text-white/50 dark:hover:text-white dark:hover:bg-white/5'}`}
                                    aria-label={currentSong.starred ? 'Unlike' : 'Like'}
                                >
                                    <Heart className={`w-5 h-5 ${currentSong.starred ? 'fill-current' : ''}`} />
                                </button>
                            </div>

                            {/* Volume + Speed & Pitch share one row to keep the composition short */}
                            <div className="flex w-full flex-wrap items-center justify-center min-[760px]:justify-start gap-x-4 gap-y-2" data-nebula-fullscreen-volume>
                                <div className="nebula-playback-volume flex w-[220px] max-w-full">
                                    <button
                                        type="button"
                                        onClick={() => setVolume(volume === 0 ? 0.5 : 0)}
                                        aria-label={volume === 0 ? 'Unmute' : 'Mute'}
                                        title={volume === 0 ? 'Unmute' : 'Mute'}
                                    >
                                        {volume === 0 ? <VolumeX className="w-5 h-5" /> :
                                            volume < 0.5 ? <Volume1 className="w-5 h-5" /> :
                                                <Volume2 className="w-5 h-5" />}
                                    </button>
                                    <input
                                        type="range"
                                        aria-label="Volume"
                                        title={`Volume ${Math.round(volume * 100)}%`}
                                        min="0"
                                        max="1"
                                        step="0.01"
                                        value={volume}
                                        onChange={(e) => setVolume(parseFloat(e.target.value))}
                                        style={{ '--progress': `${volume * 100}%` } as React.CSSProperties}
                                    />
                                </div>
                                <SpeedPitchControls showLabel />
                            </div>
                        </div>
                        </div>
                    </div>
                )}

                {/* Lyrics Tab */}
                {activeTab === 'lyrics' && !dj.state.active && !isZenMode && (
                    <div className="flex-1 overflow-hidden relative" data-nebula-fullscreen-lyrics>
                        <div className="absolute inset-0 overflow-y-auto custom-scrollbar scroll-smooth" ref={lyricsContainerRef}>
                            <div className="min-h-full flex flex-col items-center justify-center py-20 px-6 text-center">
                                {loadingLyrics ? (
                                    <div className="flex flex-col items-center">
                                        <div className="w-10 h-10 border-4 border-neutral-300 dark:border-white border-t-transparent rounded-full animate-spin mb-4" />
                                        <span className="text-neutral-600 dark:text-white/60">Loading lyrics...</span>
                                    </div>
                                ) : syncedLyrics.length > 0 ? (
                                    <div className="space-y-6 w-full max-w-4xl">
                                        {syncedLyrics.map((line, i) => {
                                            const isActive = i === activeLineIndex;
                                            return (
                                                <p
                                                    key={i}
                                                    ref={isActive ? activeLineRef : null}
                                                    className={`transition-all duration-500 cursor-pointer leading-relaxed ${isActive
                                                        ? 'text-3xl md:text-5xl font-bold text-neutral-900 dark:text-white'
                                                        : 'text-xl md:text-2xl font-medium text-neutral-500 dark:text-white/50 hover:text-neutral-700 dark:hover:text-white/70'
                                                        }`}
                                                    onClick={() => {
                                                        const audio = audioRef.current;
                                                        if (audio) audio.currentTime = line.time;
                                                        setCurrentTime(line.time);
                                                    }}
                                                >
                                                    {line.text}
                                                </p>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="text-lg text-neutral-600 dark:text-white/60 max-w-2xl whitespace-pre-line">
                                        {lyrics || "No lyrics found for this song."}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
                {/* Queue Tab */}
                {activeTab === 'queue' && !isZenMode && (
                    <div className="flex-1 overflow-hidden px-4 md:px-8 pb-8" data-nebula-fullscreen-queue>
                        <div className="max-w-3xl mx-auto h-full flex flex-col">
                            {(dj.state.active || voice.speech) && <div className="nebula-dj-queue-player">
                                <div><PlayerCover src={coverArt} className="w-full h-full object-cover" /></div>
                                <div className="nebula-dj-queue-player-copy"><DjBadge /><strong>{voice.speech ? 'AI DJ' : currentSong.title}</strong><span>{voice.speech ? voice.subtitle : currentSong.artist}</span></div>
                                <button type="button" onClick={togglePlay} aria-label={voice.playing ? 'Pause' : 'Play'}>{voice.playing ? <Pause size={20} /> : <Play size={20} />}</button>
                                <button type="button" onClick={nextSong} aria-label="Next track"><SkipForward size={20} /></button>
                            </div>}
                            <div className="flex items-center justify-between py-4">
                                <h2 className="text-lg font-bold text-neutral-900 dark:text-white">Up Next</h2>
                                <span className="nebula-time text-sm text-neutral-600 dark:text-white/60">{queue.length === 1 ? '1 song' : `${queue.length} songs`}</span>
                            </div>
                            <div className="flex-1 overflow-y-auto custom-scrollbar">
                                {queue.map((song, idx) => (
                                    <div
                                        data-nebula-fullscreen-queue-row
                                        key={`${song.id}-${idx}`}
                                        onClick={() => playQueueIndex(idx)}
                                        className={`flex items-center p-3 rounded-lg transition-all cursor-pointer hover:bg-neutral-100 dark:hover:bg-white/5 mb-1 ${idx === currentSongIndex ? 'bg-neutral-200 dark:bg-white/10' : ''
                                            }`}
                                    >
                                        <div className="nebula-time w-8 text-center text-sm mr-4 text-neutral-500 dark:text-white/60">
                                            {idx === currentSongIndex && isPlaying ? (
                                                <div className="flex justify-center gap-0.5">
                                                    <div className="w-0.5 h-3 bg-neutral-900 dark:bg-white animate-pulse" />
                                                    <div className="w-0.5 h-3 bg-neutral-900 dark:bg-white animate-pulse delay-75" />
                                                    <div className="w-0.5 h-3 bg-neutral-900 dark:bg-white animate-pulse delay-150" />
                                                </div>
                                            ) : idx + 1}
                                        </div>
                                        <div className="w-12 h-12 rounded overflow-hidden bg-neutral-200 dark:bg-neutral-800 mr-4 shrink-0">
                                            <ArtworkImage src={service.getCoverArtUrl(song.coverArt || song.id, 100)} fallbackIcon="music" className="w-full h-full object-cover" alt="" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className={`font-semibold truncate ${idx === currentSongIndex ? 'text-neutral-900 dark:text-white' : 'text-neutral-700 dark:text-white/80'}`}>
                                                {song.title}
                                            </div>
                                            <div className="text-sm text-neutral-600 dark:text-white/60 truncate">{song.artist}</div>
                                        </div>
                                        <span className="nebula-time text-sm text-neutral-500 dark:text-white/50 ml-4">
                                            {formatTime(song.duration)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Zen Mode Controls */}
            {
                isZenMode && (
                    <div className={`absolute bottom-0 left-0 right-0 z-50 transition-all duration-300 ${showZenControls ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'}`}>
                        <div className="bg-gradient-to-t from-black via-black/90 to-transparent px-6 pb-8 pt-24 md:px-10">
                            <div className="grid items-end gap-6 md:grid-cols-[minmax(220px,320px)_1fr_minmax(220px,320px)]">
                                <div className="flex min-w-0 items-center gap-4">
                                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-white/10 shadow-2xl md:h-24 md:w-24">
                                        <PlayerCover src={coverArt} alt={voice.speech ? 'AI DJ' : currentSong.title} className="h-full w-full object-cover" />
                                    </div>
                                    <div className="min-w-0 text-left">
                                        <DjBadge />
                                        <div className="relative max-w-full overflow-hidden">
                                            {!voice.speech && currentSong.title.length > 34 ? (
                                                <h2 className="zen-title-marquee text-lg font-black text-white md:text-2xl">
                                                    <span>{voice.speech ? 'AI DJ' : currentSong.title}</span>
                                                    <span aria-hidden="true">{voice.speech ? 'AI DJ' : currentSong.title}</span>
                                                </h2>
                                            ) : (
                                                <h2 className="truncate text-lg font-black text-white md:text-2xl">{voice.speech ? 'AI DJ' : currentSong.title}</h2>
                                            )}
                                        </div>
                                        <p className="mt-1 truncate text-sm font-medium text-white/55 md:text-base">{voice.speech ? voice.subtitle : currentSong.artist}</p>
                                    </div>
                                </div>

                                <div className="min-w-0">
                                    <div className="mb-5 flex items-center justify-center gap-8">
                                        <button onClick={prevSong} className="p-4 text-white/50 transition hover:text-white" aria-label="Previous track">
                                            <SkipBack className="h-7 w-7" fill="currentColor" />
                                        </button>
                                        <button
                                            onClick={togglePlay}
                                            className="flex h-16 w-16 items-center justify-center rounded-lg bg-white text-black shadow-xl transition hover:scale-105"
                                            aria-label={voice.playing ? 'Pause' : 'Play'}
                                        >
                                            {voice.playing ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="ml-0.5 h-7 w-7" fill="currentColor" />}
                                        </button>
                                        <button onClick={nextSong} className="p-4 text-white/50 transition hover:text-white" aria-label="Next track">
                                            <SkipForward className="h-7 w-7" fill="currentColor" />
                                        </button>
                                    </div>

                                    <div className="flex items-center gap-4">
                                        <span className="nebula-time w-12 text-right text-sm text-white/60">{formatTime(voice.speech ? voice.position : currentTime)}</span>
                                        <PlaybackProgress
                                            progress={displayProgress}
                                            mode={progressMode}
                                            accentColor={colors.primary}
                                            secondaryColor={colors.secondary}
                                            baseColor={withAlpha(colors.primary, progressMode === 'waveform' ? 0.28 : 0.18)}
                                            markerColor={colors.secondary || colors.primary}
                                            waveform={waveform}
                                            onScrub={handleScrub}
                                            scrubbable={!voice.speech}
                                            surface="dark"
                                            trackClassName={`flex-1 cursor-pointer transition-all duration-300 ${progressMode === 'waveform'
                                                ? 'h-16 bg-transparent rounded-none'
                                                : 'h-1.5 bg-white/10 rounded'
                                                }`}
                                        />
                                        <span className="nebula-time w-12 text-sm text-white/60">{formatTime(voice.speech ? voice.duration : duration)}</span>
                                    </div>
                                </div>

                                <div className="hidden md:block" />
                            </div>
                        </div>
                    </div>
                )
            }
        </div >
    );
};
