import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { useStore } from '../context/Store';
import { usePlatform } from '../platform/PlatformContext';
import type { ISong } from '../types';
import { ContentModal } from './ContentModal';
import { ArtworkImage } from './ArtworkImage';
import {
  isAppleMusicPlaylistUrl,
  parseAppleMusicHtml,
  parsePlainTextTracklist,
  parsePlaylistFile,
  parseSpotifyHtml,
  parseSpotifyPlaylistUrl,
  type ParsedExternalPlaylist,
} from '../services/playlistParsers';
import {
  matchPlaylistTracks,
  type MatchStatus,
  type PlaylistTrackMatchResult,
} from '../services/playlistMatcher';

type SourceTab = 'link' | 'file' | 'paste';
type ReviewFilter = 'all' | 'matched' | 'uncertain' | 'unmatched';

interface ReviewRow {
  id: number;
  result: PlaylistTrackMatchResult;
  selectedSong: ISong | null;
  included: boolean;
}

export const PlaylistImportModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { service, importPlaylist, setView, credentials, isDemoMode } = useStore();
  const platform = usePlatform();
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

  // Step 2: Matching & Review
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
    return () => {
      abortRef.current?.abort();
    };
  }, []);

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
      setRows(results.map((result, idx) => ({
        id: idx,
        result,
        selectedSong: result.bestMatch,
        included: result.status === 'matched',
      })));
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Failed while matching tracks against your library.');
      }
    } finally {
      if (!controller.signal.aborted) setIsMatching(false);
    }
  };

  const handleFetchLink = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const raw = urlInput.trim();
    if (!raw) {
      setError('Paste a public Spotify or Apple Music playlist URL.');
      return;
    }

    const spotify = parseSpotifyPlaylistUrl(raw);
    const isApple = isAppleMusicPlaylistUrl(raw);
    if (!spotify && !isApple) {
      setError('Enter a valid Spotify (open.spotify.com/playlist/...) or Apple Music (music.apple.com/.../playlist/...) link.');
      return;
    }

    if (!platform?.fetchPlaylistPage) {
      setError('Direct URL fetching requires the Nebula desktop app. Use "Upload File" (Spotify CSV/JSON or Apple Music XML/TXT) or "Paste List" in the web app.');
      return;
    }

    setIsFetching(true);
    try {
      const targetUrl = spotify ? spotify.embedUrl : raw;
      const fetched = await platform.fetchPlaylistPage(targetUrl);
      if (!fetched.ok || !fetched.text) {
        setError(fetched.error || 'Could not load that playlist. Confirm it is public, or export it as CSV/XML.');
        return;
      }
      const parsed = spotify ? parseSpotifyHtml(fetched.text) : parseAppleMusicHtml(fetched.text);
      if (!parsed || parsed.tracks.length === 0) {
        setError('No tracks were found on that page. Private or region-locked playlists can be imported via Exportify CSV or Apple Music XML.');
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
        setError('Could not recognize tracks in that file. Supported: Spotify CSV/JSON, Apple Music XML/TXT, M3U/M3U8, JSPF.');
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
      setError('Enter at least one track line formatted as "Artist - Title" or "Title by Artist".');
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
    return rows.filter(r => r.result.status === reviewFilter);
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
      const songs = await service.searchSongs(query.trim(), 10, 0);
      setManualResults(songs);
    } finally {
      setIsManualSearching(false);
    }
  };

  const assignSongToRow = (rowId: number, song: ISong) => {
    setRows(prev => prev.map(row => row.id === rowId
      ? { ...row, selectedSong: song, included: true }
      : row));
    setManualSearchRowId(null);
    setManualResults([]);
  };

  const handleConfirmImport = async () => {
    const selectedSongs = rows
      .filter(r => r.included && r.selectedSong)
      .map(r => r.selectedSong!);
    if (selectedSongs.length === 0) {
      setError('Select at least one matched track to import.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const created = await importPlaylist(playlistName.trim() || 'Imported Playlist', selectedSongs, saveToServer);
      onClose();
      setView('PLAYLIST_DETAIL', created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save imported playlist.');
      setIsSaving(false);
    }
  };

  const statusBadge = (status: MatchStatus, hasCustom: boolean) => {
    if (hasCustom && status === 'unmatched') {
      return <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold uppercase">Picked</span>;
    }
    if (status === 'matched') {
      return <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold uppercase">Matched</span>;
    }
    if (status === 'uncertain') {
      return <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase">Review</span>;
    }
    return <span className="px-2 py-0.5 rounded bg-neutral-500/15 text-neutral-600 dark:text-white/50 text-[10px] font-bold uppercase">Missing</span>;
  };

  return (
    <ContentModal kind="playlist-import" onDismiss={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="playlist-import-modal-title"
        data-nebula-playlist-import-modal
        className="nebula-modal relative z-10 w-full max-w-3xl max-h-full animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nebula-modal-header">
          <div className="nebula-modal-heading">
            <h2 id="playlist-import-modal-title" className="nebula-modal-title flex items-center gap-2">
              <Download className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              Import Playlist
            </h2>
            <p className="nebula-modal-subtitle">
              Import from Spotify or Apple Music and match tracks to your music server.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="nebula-modal-close"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="nebula-modal-body custom-scrollbar p-5 space-y-5">
          {step === 'source' && (
            <>
              <div role="tablist" aria-label="Import method" className="grid grid-cols-3 gap-2">
                {([
                  ['link', 'Playlist Link', Link2],
                  ['file', 'Upload File', FileUp],
                  ['paste', 'Paste List', ClipboardList],
                ] as const).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => { setTab(id); setError(''); }}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-semibold transition ${
                      tab === id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-white/70 hover:bg-neutral-100 dark:hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>

              {tab === 'link' && (
                <form onSubmit={handleFetchLink} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 dark:text-white/70 mb-1.5">
                      Public Spotify or Apple Music playlist URL
                    </label>
                    <input
                      type="url"
                      value={urlInput}
                      onChange={e => setUrlInput(e.target.value)}
                      placeholder="https://open.spotify.com/playlist/... or https://music.apple.com/.../playlist/..."
                      className="nebula-control-input w-full"
                    />
                    <p className="text-xs text-neutral-500 dark:text-white/50 mt-2">
                      {canFetchLinks
                        ? 'Public playlists are fetched directly from Spotify or Apple Music and mapped to songs on your server.'
                        : 'Browser security blocks fetching Spotify/Apple Music directly in the web app. Use the Desktop app for links, or switch to Upload File / Paste List.'}
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={isFetching || !urlInput.trim()}
                    className="nebula-control-button"
                    data-variant="primary"
                  >
                    {isFetching ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
                    {isFetching ? 'Loading playlist…' : 'Fetch & Match Tracks'}
                  </button>
                </form>
              )}

              {tab === 'file' && (
                <div className="space-y-4">
                  <label className="flex flex-col items-center justify-center gap-2 p-8 rounded-xl border-2 border-dashed border-neutral-300 dark:border-white/15 hover:border-primary/60 cursor-pointer transition bg-neutral-50 dark:bg-white/[0.02]">
                    <FileUp className="w-8 h-8 text-primary" aria-hidden="true" />
                    <span className="text-sm font-semibold">Choose a playlist export file</span>
                    <span className="text-xs text-neutral-500 dark:text-white/50 text-center">
                      Supports Spotify CSV (Exportify), Spotify JSON (Playlist1.json), Apple Music XML / TXT, M3U/M3U8, and ListenBrainz JSPF.
                    </span>
                    <input
                      type="file"
                      accept=".csv,.json,.jspf,.xml,.txt,.tsv,.m3u,.m3u8"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>

                  {parsedChoices.length > 1 && (
                    <div className="space-y-3 p-4 rounded-xl border border-neutral-200 dark:border-white/10">
                      <p className="text-xs font-semibold text-neutral-600 dark:text-white/70">
                        This file contains {parsedChoices.length} playlists. Pick one to import:
                      </p>
                      <select
                        aria-label="Choose playlist from file"
                        value={selectedChoiceIdx}
                        onChange={e => setSelectedChoiceIdx(Number(e.target.value))}
                        className="nebula-control-input w-full"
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
                        className="nebula-control-button"
                        data-variant="primary"
                      >
                        Match Selected Playlist
                      </button>
                    </div>
                  )}
                </div>
              )}

              {tab === 'paste' && (
                <form onSubmit={handlePasteSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 dark:text-white/70 mb-1.5">
                      Playlist name
                    </label>
                    <input
                      type="text"
                      value={pasteName}
                      onChange={e => setPasteName(e.target.value)}
                      className="nebula-control-input w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 dark:text-white/70 mb-1.5">
                      Tracks (one per line: Artist - Track Title)
                    </label>
                    <textarea
                      rows={7}
                      value={pasteInput}
                      onChange={e => setPasteInput(e.target.value)}
                      placeholder={'Daft Punk - Instant Crush\nM83 - Midnight City\nRadiohead - Nude'}
                      className="nebula-control-input w-full font-mono text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!pasteInput.trim()}
                    className="nebula-control-button"
                    data-variant="primary"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    Match Tracks
                  </button>
                </form>
              )}
            </>
          )}

          {step === 'review' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 dark:text-white/70 mb-1">
                    Playlist name
                  </label>
                  <input
                    type="text"
                    value={playlistName}
                    onChange={e => setPlaylistName(e.target.value)}
                    className="nebula-control-input w-full"
                  />
                </div>
                {canSaveToServer && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer pb-2">
                    <input
                      type="checkbox"
                      checked={saveToServer}
                      onChange={e => setSaveToServer(e.target.checked)}
                    />
                    Save to music server
                  </label>
                )}
              </div>

              {isMatching ? (
                <div className="p-6 rounded-xl border border-neutral-200 dark:border-white/10 text-center space-y-3">
                  <Loader2 className="w-7 h-7 text-primary animate-spin mx-auto" />
                  <p className="text-sm font-semibold">
                    Matching tracks against your library ({progress.done} / {progress.total})…
                  </p>
                  <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-200"
                      style={{ width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%` }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {([
                        ['all', `All (${rows.length})`],
                        ['matched', `Matched (${counts.matched})`],
                        ['uncertain', `Review (${counts.uncertain})`],
                        ['unmatched', `Missing (${counts.unmatched})`],
                      ] as const).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setReviewFilter(id)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                            reviewFilter === id
                              ? 'bg-primary text-black'
                              : 'bg-neutral-100 dark:bg-white/10 text-neutral-700 dark:text-white/75'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs text-neutral-500 dark:text-white/55">
                      {counts.included} tracks selected for import
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--next-line)] border border-[var(--next-line)] rounded-xl overflow-hidden">
                    {filteredRows.map(row => (
                      <div key={row.id} className="p-3 flex flex-col gap-2 bg-[var(--next-surface)]">
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            aria-label={`Include ${row.result.external.title}`}
                            disabled={!row.selectedSong}
                            checked={row.included && Boolean(row.selectedSong)}
                            onChange={e => {
                              const checked = e.target.checked;
                              setRows(prev => prev.map(item => item.id === row.id ? { ...item, included: checked } : item));
                            }}
                          />
                          <div className="w-10 h-10 rounded overflow-hidden isolate shrink-0 bg-[var(--next-raised)]">
                            <ArtworkImage
                              src={row.selectedSong ? service.getCoverArtUrl(row.selectedSong.coverArt || row.selectedSong.id, 80) : ''}
                              fallbackIcon="music"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold truncate">{row.result.external.title}</span>
                              {statusBadge(row.result.status, Boolean(row.selectedSong))}
                            </div>
                            <p className="text-[11px] text-neutral-500 dark:text-white/55 truncate">
                              Source: {row.result.external.artist}
                              {row.result.external.album ? ` · ${row.result.external.album}` : ''}
                            </p>
                            {row.selectedSong ? (
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate flex items-center gap-1 mt-0.5">
                                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                Local: {row.selectedSong.title} — {row.selectedSong.artist}
                              </p>
                            ) : (
                              <p className="text-[11px] text-neutral-400 dark:text-white/40 mt-0.5">
                                Not found automatically in your library
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (manualSearchRowId === row.id) {
                                setManualSearchRowId(null);
                              } else {
                                void runManualSearch(row.id, `${row.result.external.title} ${row.result.external.artist}`);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-neutral-100 dark:bg-white/10 hover:bg-neutral-200 dark:hover:bg-white/20 transition shrink-0 inline-flex items-center gap-1"
                          >
                            <Search className="w-3.5 h-3.5" aria-hidden="true" />
                            {row.selectedSong ? 'Swap' : 'Find'}
                          </button>
                        </div>

                        {row.result.alternatives.length > 1 && manualSearchRowId !== row.id && (
                          <div className="pl-7 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] uppercase tracking-wider text-neutral-400">Matches:</span>
                            {row.result.alternatives.slice(0, 3).map(alt => {
                              const active = row.selectedSong?.id === alt.song.id;
                              return (
                                <button
                                  key={alt.song.id}
                                  type="button"
                                  onClick={() => assignSongToRow(row.id, alt.song)}
                                  className={`px-2 py-0.5 rounded text-[11px] truncate max-w-[220px] border transition ${
                                    active
                                      ? 'border-primary bg-primary/15 text-primary font-semibold'
                                      : 'border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-white/70 hover:border-primary/40'
                                  }`}
                                >
                                  {alt.song.title} · {alt.song.artist} ({Math.round(alt.score * 100)}%)
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {manualSearchRowId === row.id && (
                          <div className="pl-7 pt-1 space-y-2">
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={manualQuery}
                                onChange={e => setManualQuery(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void runManualSearch(row.id, manualQuery);
                                  }
                                }}
                                placeholder="Search your library…"
                                className="nebula-control-input flex-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => void runManualSearch(row.id, manualQuery)}
                                className="nebula-control-button text-xs"
                              >
                                Search
                              </button>
                            </div>
                            {isManualSearching ? (
                              <p className="text-xs text-neutral-500">Searching…</p>
                            ) : manualResults.length > 0 ? (
                              <div className="max-h-36 overflow-y-auto divide-y divide-neutral-200 dark:divide-white/10 rounded-lg border border-neutral-200 dark:border-white/10">
                                {manualResults.map(song => (
                                  <button
                                    key={song.id}
                                    type="button"
                                    onClick={() => assignSongToRow(row.id, song)}
                                    className="w-full px-3 py-1.5 text-left text-xs hover:bg-primary/10 flex items-center justify-between gap-2"
                                  >
                                    <span className="truncate">{song.title} — <span className="text-neutral-500 dark:text-white/55">{song.artist}</span></span>
                                    <Check className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-neutral-500">No matching tracks found in your library.</p>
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
            <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="nebula-modal-footer justify-between">
          {step === 'review' ? (
            <button
              type="button"
              onClick={() => { abortRef.current?.abort(); setStep('source'); setIsMatching(false); setError(''); }}
              className="nebula-control-button"
              data-variant="quiet"
            >
              Back
            </button>
          ) : <span />}

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="nebula-control-button" data-variant="quiet">
              Cancel
            </button>
            {step === 'review' && (
              <button
                type="button"
                disabled={isMatching || isSaving || counts.included === 0}
                onClick={() => void handleConfirmImport()}
                className="nebula-control-button"
                data-variant="primary"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />}
                {isSaving ? 'Importing…' : `Import ${counts.included} ${counts.included === 1 ? 'track' : 'tracks'}`}
              </button>
            )}
          </div>
        </div>
      </div>
    </ContentModal>
  );
};
