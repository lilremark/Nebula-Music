import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  FileUp,
  Link2,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useStore } from '@/context/Store';
import { usePlatform } from '@/platform/PlatformContext';
import type { ISong } from '@/types';
import { ArtworkImage } from '@/components/ArtworkImage';
import { Input } from '@/components/shadcn/input';
import { Switch } from '@/components/shadcn/switch';
import {
  isAppleMusicPlaylistUrl,
  parseAppleMusicHtml,
  parsePlainTextTracklist,
  parsePlaylistFile,
  parseSpotifyHtml,
  parseSpotifyPlaylistUrl,
  type ParsedExternalPlaylist,
} from '@/services/playlistParsers';
import {
  matchPlaylistTracks,
  type MatchStatus,
  type PlaylistTrackMatchResult,
} from '@/services/playlistMatcher';

type SourceTab = 'link' | 'file' | 'paste';
type ReviewFilter = 'all' | 'matched' | 'uncertain' | 'unmatched';

interface ReviewRow {
  id: number;
  result: PlaylistTrackMatchResult;
  selectedSong: ISong | null;
  included: boolean;
}

export const HiFiPlaylistImportModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { service, importPlaylist, setView, credentials, isDemoMode } = useStore();
  const platform = usePlatform();
  const reducedMotion = useReducedMotion();
  const canFetchLinks = Boolean(platform?.fetchPlaylistPage);
  const canSaveToServer = Boolean(credentials && !isDemoMode);

  const [step, setStep] = useState<'source' | 'review'>('source');
  const [tab, setTab] = useState<SourceTab>(canFetchLinks ? 'link' : 'file');
  const [urlInput, setUrlInput] = useState('');
  const [pasteInput, setPasteInput] = useState('');
  const [pasteName, setPasteName] = useState('Imported Playlist');
  const [parsedChoices, setParsedChoices] = useState<ParsedExternalPlaylist[]>([]);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState(0);
  const [error, setError] = useState('');
  const [isFetching, setIsFetching] = useState(false);

  const [playlistName, setPlaylistName] = useState('');
  const [saveToServer, setSaveToServer] = useState(canSaveToServer);
  const [isMatching, setIsMatching] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [isSaving, setIsSaving] = useState(false);
  const [manualSearchRowId, setManualSearchRowId] = useState<number | null>(null);
  const [manualQuery, setManualQuery] = useState('');
  const [manualResults, setManualResults] = useState<ISong[]>([]);
  const [isManualSearching, setIsManualSearching] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      abortRef.current?.abort();
    };
  }, [onClose]);

  const startMatching = async (playlist: ParsedExternalPlaylist) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPlaylistName(playlist.name);
    setStep('review');
    setIsMatching(true);
    setError('');
    setProgress({ done: 0, total: playlist.tracks.length });
    setRows([]);

    try {
      const results = await matchPlaylistTracks({
        tracks: playlist.tracks,
        searcher: service,
        signal: controller.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      if (controller.signal.aborted) return;
      setRows(
        results.map((result, idx) => ({
          id: idx,
          result,
          selectedSong: result.bestMatch,
          included: result.status === 'matched',
        }))
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Track matching failed.');
      }
    } finally {
      if (!controller.signal.aborted) setIsMatching(false);
    }
  };

  const handleFetchLink = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const raw = urlInput.trim();
    if (!raw) return;

    const spotify = parseSpotifyPlaylistUrl(raw);
    const isApple = isAppleMusicPlaylistUrl(raw);
    if (!spotify && !isApple) {
      setError('Enter a valid Spotify or Apple Music playlist URL.');
      return;
    }

    if (!platform?.fetchPlaylistPage) {
      setError('Direct URL fetching requires the desktop app. Use Upload File or Paste List instead.');
      return;
    }

    setIsFetching(true);
    try {
      const targetUrl = spotify ? spotify.embedUrl : raw;
      const fetched = await platform.fetchPlaylistPage(targetUrl);
      if (!fetched.ok || !fetched.text) {
        setError(fetched.error || 'Could not load that playlist. Confirm it is public.');
        return;
      }
      const parsed = spotify ? parseSpotifyHtml(fetched.text) : parseAppleMusicHtml(fetched.text);
      if (!parsed || parsed.tracks.length === 0) {
        setError('No tracks found on that page. Try exporting as CSV or XML.');
        return;
      }
      await startMatching(parsed);
    } finally {
      setIsFetching(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parsePlaylistFile(content, file.name);
      if (parsed.length === 0) {
        setError('Unsupported or empty file. Supports CSV, JSON, XML, TXT, M3U/M3U8, and JSPF.');
        return;
      }
      if (parsed.length === 1) {
        await startMatching(parsed[0]);
      } else {
        setParsedChoices(parsed);
        setSelectedChoiceIdx(0);
      }
    } catch {
      setError('Unable to read the selected file.');
    }
  };

  const handlePasteSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const parsed = parsePlainTextTracklist(pasteInput, pasteName.trim() || 'Imported Playlist');
    if (!parsed || parsed.tracks.length === 0) {
      setError('Enter at least one track as "Artist - Title".');
      return;
    }
    await startMatching(parsed);
  };

  const counts = useMemo(() => {
    let matched = 0;
    let uncertain = 0;
    let unmatched = 0;
    let included = 0;
    for (const r of rows) {
      if (r.result.status === 'matched') matched++;
      else if (r.result.status === 'uncertain') uncertain++;
      else unmatched++;
      if (r.included && r.selectedSong) included++;
    }
    return { matched, uncertain, unmatched, included };
  }, [rows]);

  const filteredRows = useMemo(() => {
    if (reviewFilter === 'all') return rows;
    return rows.filter((r) => r.result.status === reviewFilter);
  }, [rows, reviewFilter]);

  const runManualSearch = async (rowId: number, query: string) => {
    setManualSearchRowId(rowId);
    setManualQuery(query);
    if (!query.trim()) {
      setManualResults([]);
      return;
    }
    setIsManualSearching(true);
    try {
      setManualResults(await service.searchSongs(query.trim(), 10, 0));
    } finally {
      setIsManualSearching(false);
    }
  };

  const assignSongToRow = (rowId: number, song: ISong) => {
    setRows((prev) =>
      prev.map((row) =>
        row.id === rowId ? { ...row, selectedSong: song, included: true } : row
      )
    );
    setManualSearchRowId(null);
    setManualResults([]);
  };

  const handleConfirmImport = async () => {
    const selectedSongs = rows.filter((r) => r.included && r.selectedSong).map((r) => r.selectedSong!);
    if (selectedSongs.length === 0) return;
    setIsSaving(true);
    setError('');
    try {
      const created = await importPlaylist(
        playlistName.trim() || 'Imported Playlist',
        selectedSongs,
        saveToServer
      );
      onClose();
      setView('PLAYLIST_DETAIL', created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save imported playlist.');
      setIsSaving(false);
    }
  };

  const statusBadge = (status: MatchStatus, hasCustom: boolean) => {
    if (hasCustom && status === 'unmatched') {
      return (
        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
          Picked
        </span>
      );
    }
    if (status === 'matched') {
      return (
        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
          Matched
        </span>
      );
    }
    if (status === 'uncertain') {
      return (
        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
          Review
        </span>
      );
    }
    return (
      <span className="rounded-full bg-[var(--hf-hover)] px-2 py-0.5 text-[10px] font-semibold text-[var(--hf-text-muted)]">
        Missing
      </span>
    );
  };

  return (
    <AnimatePresence>
      <motion.div
        key="hifi-import-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hifi-playlist-import-title"
          initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--hf-border-strong)] bg-[var(--hf-popover-bg)] text-[var(--hf-text)] shadow-[0_28px_72px_rgba(0,0,0,0.52)]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--hf-border)] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-lg border"
                style={{
                  background: 'var(--hf-accent-soft)',
                  borderColor: 'var(--hf-accent-border)',
                  color: 'var(--hf-accent)',
                }}
              >
                <Download className="h-4 w-4" />
              </div>
              <h2
                id="hifi-playlist-import-title"
                className="text-[15px] font-bold tracking-tight text-[var(--hf-text)]"
              >
                Import Playlist
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close import modal"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--hf-text-muted)] hover:bg-[var(--hf-hover)] hover:text-[var(--hf-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 [scrollbar-width:thin]">
            {step === 'source' && (
              <>
                <div
                  role="tablist"
                  aria-label="Import source"
                  className="hifi-well grid grid-cols-3 gap-1 rounded-xl p-1"
                >
                  {(
                    [
                      ['link', 'Playlist Link', Link2],
                      ['file', 'Upload File', FileUp],
                      ['paste', 'Paste List', ClipboardList],
                    ] as const
                  ).map(([id, label, Icon]) => {
                    const active = tab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setTab(id);
                          setError('');
                        }}
                        className={`relative flex h-9 items-center justify-center gap-2 rounded-lg text-[12.5px] font-semibold transition-colors ${
                          active
                            ? 'text-[var(--hf-text)]'
                            : 'text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="hifi-import-tab"
                            className="absolute inset-0 rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)] shadow-xs"
                            transition={
                              reducedMotion
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 480, damping: 36 }
                            }
                          />
                        )}
                        <Icon className="relative z-10 h-3.5 w-3.5" />
                        <span className="relative z-10">{label}</span>
                      </button>
                    );
                  })}
                </div>

                {tab === 'link' && (
                  <form onSubmit={handleFetchLink} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-[12px] font-semibold text-[var(--hf-text-muted)]">
                        Spotify or Apple Music URL
                      </label>
                      <Input
                        autoFocus
                        type="url"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="https://open.spotify.com/playlist/…"
                        className="h-10 rounded-xl border-[var(--hf-border)] bg-[var(--hf-well)] text-[13px] text-[var(--hf-text)] placeholder:text-[var(--hf-text-faint)]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isFetching || !urlInput.trim()}
                      className="hifi-cta-primary h-9 px-5 text-[12.5px] disabled:opacity-40"
                    >
                      {isFetching ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      {isFetching ? 'Loading…' : 'Fetch & Match'}
                    </button>
                  </form>
                )}

                {tab === 'file' && (
                  <div className="space-y-4">
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--hf-border-strong)] bg-[var(--hf-well)] p-8 text-center transition-colors hover:border-[var(--hf-accent)]">
                      <FileUp className="h-7 w-7" style={{ color: 'var(--hf-accent)' }} />
                      <span className="text-[13.5px] font-semibold text-[var(--hf-text)]">
                        Choose a playlist file
                      </span>
                      <span className="text-[11.5px] text-[var(--hf-text-muted)]">
                        CSV, JSON, Apple Music XML/TXT, M3U/M3U8, or JSPF
                      </span>
                      <input
                        type="file"
                        accept=".csv,.json,.jspf,.xml,.txt,.tsv,.m3u,.m3u8"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>

                    {parsedChoices.length > 1 && (
                      <div className="hifi-well space-y-3 p-4">
                        <p className="text-[12px] font-semibold text-[var(--hf-text-muted)]">
                          {parsedChoices.length} playlists found:
                        </p>
                        <select
                          aria-label="Choose playlist from file"
                          value={selectedChoiceIdx}
                          onChange={(e) => setSelectedChoiceIdx(Number(e.target.value))}
                          className="h-9 w-full rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)] px-3 text-[13px] text-[var(--hf-text)]"
                        >
                          {parsedChoices.map((pl, idx) => (
                            <option key={`${pl.name}-${idx}`} value={idx}>
                              {pl.name} ({pl.tracks.length} tracks)
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void startMatching(parsedChoices[selectedChoiceIdx])}
                          className="hifi-cta-primary h-9 px-4 text-[12.5px]"
                        >
                          Match Selected
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {tab === 'paste' && (
                  <form onSubmit={handlePasteSubmit} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-[12px] font-semibold text-[var(--hf-text-muted)]">
                        Playlist Name
                      </label>
                      <Input
                        type="text"
                        value={pasteName}
                        onChange={(e) => setPasteName(e.target.value)}
                        className="h-9 rounded-lg border-[var(--hf-border)] bg-[var(--hf-well)] text-[13px] text-[var(--hf-text)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[12px] font-semibold text-[var(--hf-text-muted)]">
                        Tracks (Artist - Title)
                      </label>
                      <textarea
                        rows={6}
                        value={pasteInput}
                        onChange={(e) => setPasteInput(e.target.value)}
                        placeholder={'Daft Punk - Instant Crush\nM83 - Midnight City\nRadiohead - Nude'}
                        className="hifi-font-mono w-full rounded-xl border border-[var(--hf-border)] bg-[var(--hf-well)] p-3 text-[12px] text-[var(--hf-text)] outline-none placeholder:text-[var(--hf-text-faint)] focus:border-[var(--hf-accent)]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!pasteInput.trim()}
                      className="hifi-cta-primary h-9 px-5 text-[12.5px] disabled:opacity-40"
                    >
                      <Sparkles className="h-4 w-4" />
                      Match Tracks
                    </button>
                  </form>
                )}
              </>
            )}

            {step === 'review' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-[200px] flex-1">
                    <label className="mb-1.5 block text-[12px] font-semibold text-[var(--hf-text-muted)]">
                      Playlist Name
                    </label>
                    <Input
                      type="text"
                      value={playlistName}
                      onChange={(e) => setPlaylistName(e.target.value)}
                      className="h-9 rounded-lg border-[var(--hf-border)] bg-[var(--hf-well)] text-[13px] text-[var(--hf-text)]"
                    />
                  </div>
                  {canSaveToServer && (
                    <div className="flex items-center gap-2.5 pb-1.5">
                      <span className="text-[12px] font-medium text-[var(--hf-text-muted)]">
                        Save to server
                      </span>
                      <Switch checked={saveToServer} onCheckedChange={setSaveToServer} />
                    </div>
                  )}
                </div>

                {isMatching ? (
                  <div className="hifi-well space-y-3 p-6 text-center">
                    <Loader2
                      className="mx-auto h-6 w-6 animate-spin"
                      style={{ color: 'var(--hf-accent)' }}
                    />
                    <p className="text-[13px] font-semibold text-[var(--hf-text)]">
                      Matching tracks ({progress.done} / {progress.total})…
                    </p>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hf-hover)]">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          background: 'var(--hf-accent)',
                          width: `${
                            progress.total ? Math.round((progress.done / progress.total) * 100) : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['all', `All (${rows.length})`],
                            ['matched', `Matched (${counts.matched})`],
                            ['uncertain', `Review (${counts.uncertain})`],
                            ['unmatched', `Missing (${counts.unmatched})`],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setReviewFilter(id)}
                            className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                              reviewFilter === id
                                ? 'border-[var(--hf-accent)] bg-[var(--hf-accent)] text-[var(--hf-accent-ink)]'
                                : 'border-[var(--hf-border)] bg-[var(--hf-well)] text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <span className="hifi-tabular text-[11.5px] text-[var(--hf-text-muted)]">
                        {counts.included} selected
                      </span>
                    </div>

                    <div className="divide-y divide-[var(--hf-border)] overflow-hidden rounded-xl border border-[var(--hf-border)] bg-[var(--hf-well)]">
                      {filteredRows.map((row) => (
                        <div key={row.id} className="space-y-2 p-3">
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              aria-label={`Include ${row.result.external.title}`}
                              disabled={!row.selectedSong}
                              checked={row.included && Boolean(row.selectedSong)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setRows((prev) =>
                                  prev.map((item) =>
                                    item.id === row.id ? { ...item, included: checked } : item
                                  )
                                );
                              }}
                              className="h-4 w-4 rounded accent-[var(--hf-accent)]"
                            />
                            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)]">
                              <ArtworkImage
                                src={
                                  row.selectedSong
                                    ? service.getCoverArtUrl(
                                        row.selectedSong.coverArt || row.selectedSong.id,
                                        80
                                      )
                                    : ''
                                }
                                fallbackIcon="music"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-[12.5px] font-semibold text-[var(--hf-text)]">
                                  {row.result.external.title}
                                </span>
                                {statusBadge(row.result.status, Boolean(row.selectedSong))}
                              </div>
                              <p className="truncate text-[11px] text-[var(--hf-text-muted)]">
                                {row.result.external.artist}
                              </p>
                              {row.selectedSong && (
                                <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                                  {row.selectedSong.title} — {row.selectedSong.artist}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (manualSearchRowId === row.id) {
                                  setManualSearchRowId(null);
                                } else {
                                  void runManualSearch(
                                    row.id,
                                    `${row.result.external.title} ${row.result.external.artist}`
                                  );
                                }
                              }}
                              className="hifi-cta-secondary h-7 shrink-0 px-2.5 text-[11.5px]"
                            >
                              <Search className="h-3 w-3" />
                              {row.selectedSong ? 'Swap' : 'Find'}
                            </button>
                          </div>

                          {row.result.alternatives.length > 1 && manualSearchRowId !== row.id && (
                            <div className="flex flex-wrap items-center gap-1.5 pl-7">
                              {row.result.alternatives.slice(0, 3).map((alt) => {
                                const active = row.selectedSong?.id === alt.song.id;
                                return (
                                  <button
                                    key={alt.song.id}
                                    type="button"
                                    onClick={() => assignSongToRow(row.id, alt.song)}
                                    className={`max-w-[210px] truncate rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                                      active
                                        ? 'border-[var(--hf-accent)] bg-[var(--hf-accent-soft)] font-semibold text-[var(--hf-text)]'
                                        : 'border-[var(--hf-border)] bg-[var(--hf-stage)] text-[var(--hf-text-muted)] hover:text-[var(--hf-text)]'
                                    }`}
                                  >
                                    {alt.song.title} · {alt.song.artist} ({Math.round(alt.score * 100)}%)
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {manualSearchRowId === row.id && (
                            <div className="space-y-2 pl-7 pt-1">
                              <div className="flex gap-2">
                                <Input
                                  type="text"
                                  value={manualQuery}
                                  onChange={(e) => setManualQuery(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void runManualSearch(row.id, manualQuery);
                                    }
                                  }}
                                  placeholder="Search library…"
                                  className="h-8 flex-1 rounded-lg border-[var(--hf-border)] bg-[var(--hf-stage)] text-[12px] text-[var(--hf-text)]"
                                />
                                <button
                                  type="button"
                                  onClick={() => void runManualSearch(row.id, manualQuery)}
                                  className="hifi-cta-secondary h-8 px-3 text-[11.5px]"
                                >
                                  Search
                                </button>
                              </div>
                              {isManualSearching ? (
                                <p className="text-[11.5px] text-[var(--hf-text-muted)]">Searching…</p>
                              ) : manualResults.length > 0 ? (
                                <div className="max-h-36 divide-y divide-[var(--hf-border)] overflow-y-auto rounded-lg border border-[var(--hf-border)] bg-[var(--hf-stage)]">
                                  {manualResults.map((song) => (
                                    <button
                                      key={song.id}
                                      type="button"
                                      onClick={() => assignSongToRow(row.id, song)}
                                      className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-[var(--hf-hover)]"
                                    >
                                      <span className="truncate">
                                        {song.title} —{' '}
                                        <span className="text-[var(--hf-text-muted)]">
                                          {song.artist}
                                        </span>
                                      </span>
                                      <Check
                                        className="h-3.5 w-3.5 shrink-0"
                                        style={{ color: 'var(--hf-accent)' }}
                                      />
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-[11.5px] text-[var(--hf-text-muted)]">
                                  No matches found.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-[12px] text-red-500"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-[var(--hf-border)] px-5 py-3.5">
            {step === 'review' ? (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setStep('source');
                  setIsMatching(false);
                  setError('');
                }}
                className="hifi-cta-secondary h-9 px-4 text-[12.5px]"
              >
                Back
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="hifi-cta-secondary h-9 px-4 text-[12.5px]"
              >
                Cancel
              </button>
              {step === 'review' && (
                <button
                  type="button"
                  disabled={isMatching || isSaving || counts.included === 0}
                  onClick={() => void handleConfirmImport()}
                  className="hifi-cta-primary h-9 px-4 text-[12.5px] disabled:opacity-40"
                >
                  {isSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  {isSaving
                    ? 'Importing…'
                    : `Import ${counts.included} ${counts.included === 1 ? 'track' : 'tracks'}`}
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
