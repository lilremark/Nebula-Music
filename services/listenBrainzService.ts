import type { ISong, ListenBrainzSettings } from '../types';
import type { Platform } from '../platform/types';
import { APP_VERSION } from '../constants';
import { db } from './db';

export const DEFAULT_LISTENBRAINZ_URL = 'https://api.listenbrainz.org';
export const LISTENBRAINZ_TOKEN_KEY = 'listenbrainz_user_token';
export const LISTENBRAINZ_PENDING_KEY = 'nebula_listenbrainz_pending_v1';
const MAX_PENDING_LISTENS = 500;
const BATCH_SIZE = 100;

export const DEFAULT_LISTENBRAINZ_SETTINGS: ListenBrainzSettings = {
  enabled: false,
  username: '',
  serverUrl: DEFAULT_LISTENBRAINZ_URL,
  scrobbleNowPlaying: true,
  useRecommendations: true,
};

export interface ListenBrainzTrackMetadata {
  artist_name: string;
  track_name: string;
  release_name?: string;
  additional_info: {
    media_player: string;
    media_player_version: string;
    submission_client: string;
    submission_client_version: string;
    duration_ms?: number;
    tracknumber?: number;
    discnumber?: number;
  };
}

export interface PendingListen {
  listened_at: number;
  track_metadata: ListenBrainzTrackMetadata;
}

export interface ListenBrainzValidationResult {
  valid: boolean;
  userName?: string;
  message?: string;
}

export interface ListenBrainzPlaylistSummary {
  mbid: string;
  title: string;
  annotation?: string;
  date?: string;
  trackCount?: number;
}

export interface ListenBrainzPlaylistTrack {
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
}

export const normalizeListenBrainzServerUrl = (raw?: string | null): string => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return DEFAULT_LISTENBRAINZ_URL;
  try {
    const parsed = new URL(trimmed);
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) {
      return DEFAULT_LISTENBRAINZ_URL;
    }
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return DEFAULT_LISTENBRAINZ_URL;
  }
};

export const normalizeListenBrainzSettings = (value: unknown): ListenBrainzSettings => {
  const src = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    enabled: Boolean(src.enabled),
    username: typeof src.username === 'string' ? src.username.trim() : '',
    serverUrl: normalizeListenBrainzServerUrl(typeof src.serverUrl === 'string' ? src.serverUrl : undefined),
    scrobbleNowPlaying: src.scrobbleNowPlaying !== false,
    useRecommendations: src.useRecommendations !== false,
  };
};

export const loadListenBrainzToken = async (platform: Platform | null): Promise<string | null> => {
  try {
    if (platform?.info.kind === 'desktop') {
      return await platform.vault.getSecret(LISTENBRAINZ_TOKEN_KEY);
    }
    const stored = await db.get('settings', LISTENBRAINZ_TOKEN_KEY);
    return typeof stored === 'string' && stored.trim().length > 0 ? stored.trim() : null;
  } catch {
    return null;
  }
};

export const saveListenBrainzToken = async (platform: Platform | null, token: string): Promise<void> => {
  const trimmed = token.trim();
  if (!trimmed) return;
  if (platform?.info.kind === 'desktop') {
    await platform.vault.setSecret(LISTENBRAINZ_TOKEN_KEY, trimmed);
    await db.remove('settings', LISTENBRAINZ_TOKEN_KEY).catch(() => {});
  } else {
    await db.set('settings', LISTENBRAINZ_TOKEN_KEY, trimmed);
  }
};

export const clearListenBrainzToken = async (platform: Platform | null): Promise<void> => {
  if (platform?.info.kind === 'desktop') {
    await platform.vault.clearSecret(LISTENBRAINZ_TOKEN_KEY).catch(() => {});
  }
  await db.remove('settings', LISTENBRAINZ_TOKEN_KEY).catch(() => {});
};

export const buildTrackMetadata = (song: ISong): ListenBrainzTrackMetadata => {
  const additional_info: ListenBrainzTrackMetadata['additional_info'] = {
    media_player: 'Nebula Music',
    media_player_version: APP_VERSION,
    submission_client: 'Nebula Music',
    submission_client_version: APP_VERSION,
  };
  if (song.duration && Number.isFinite(song.duration) && song.duration > 0) {
    additional_info.duration_ms = Math.round(song.duration * 1000);
  }
  if (song.track && Number.isFinite(song.track) && song.track > 0) {
    additional_info.tracknumber = Math.floor(song.track);
  }
  if (song.discNumber && Number.isFinite(song.discNumber) && song.discNumber > 0) {
    additional_info.discnumber = Math.floor(song.discNumber);
  }
  return {
    artist_name: (song.artist || 'Unknown Artist').trim() || 'Unknown Artist',
    track_name: (song.title || 'Unknown Track').trim() || 'Unknown Track',
    ...(song.album?.trim() ? { release_name: song.album.trim() } : {}),
    additional_info,
  };
};

export const loadPendingListens = (): PendingListen[] => {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LISTENBRAINZ_PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PendingListen =>
        Boolean(item)
        && typeof item.listened_at === 'number'
        && Boolean(item.track_metadata?.track_name)
        && Boolean(item.track_metadata?.artist_name),
    );
  } catch {
    return [];
  }
};

export const savePendingListens = (listens: PendingListen[]): void => {
  if (typeof localStorage === 'undefined') return;
  try {
    const trimmed = listens.slice(-MAX_PENDING_LISTENS);
    if (trimmed.length === 0) {
      localStorage.removeItem(LISTENBRAINZ_PENDING_KEY);
    } else {
      localStorage.setItem(LISTENBRAINZ_PENDING_KEY, JSON.stringify(trimmed));
    }
  } catch {
    // Ignore storage quota errors.
  }
};

export const enqueuePendingListen = (listen: PendingListen): PendingListen[] => {
  const existing = loadPendingListens();
  const next = [...existing, listen].slice(-MAX_PENDING_LISTENS);
  savePendingListens(next);
  return next;
};

let retryAfterUntilMs = 0;

export const resetListenBrainzBackoffForTests = () => {
  retryAfterUntilMs = 0;
};

export const validateListenBrainzToken = async (
  token: string,
  serverUrl: string = DEFAULT_LISTENBRAINZ_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<ListenBrainzValidationResult> => {
  const trimmed = token.trim();
  if (!trimmed) return { valid: false, message: 'Enter a ListenBrainz user token.' };
  const base = normalizeListenBrainzServerUrl(serverUrl);
  try {
    const res = await fetchImpl(`${base}/1/validate-token`, {
      method: 'GET',
      headers: {
        Authorization: `Token ${trimmed}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(12_000),
    });
    const data = await res.json().catch(() => null) as { valid?: boolean; user_name?: string; message?: string } | null;
    if (!res.ok || !data?.valid) {
      return {
        valid: false,
        message: data?.message || `Token rejected (HTTP ${res.status}).`,
      };
    }
    return {
      valid: true,
      userName: data.user_name,
      message: data.message || 'Token valid.',
    };
  } catch (error) {
    return {
      valid: false,
      message: error instanceof Error ? error.message : 'Unable to reach ListenBrainz.',
    };
  }
};

export const submitNowPlaying = async (
  song: ISong,
  token: string,
  serverUrl: string = DEFAULT_LISTENBRAINZ_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> => {
  const trimmed = token.trim();
  if (!trimmed || Date.now() < retryAfterUntilMs) return false;
  const base = normalizeListenBrainzServerUrl(serverUrl);
  try {
    const res = await fetchImpl(`${base}/1/submit-listens`, {
      method: 'POST',
      headers: {
        Authorization: `Token ${trimmed}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        listen_type: 'playing_now',
        payload: [{ track_metadata: buildTrackMetadata(song) }],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 429) {
      const retrySec = Number(res.headers.get('Retry-After')) || 30;
      retryAfterUntilMs = Date.now() + retrySec * 1000;
      return false;
    }
    return res.ok;
  } catch {
    return false;
  }
};

export const submitListen = async (
  song: ISong,
  token: string,
  serverUrl: string = DEFAULT_LISTENBRAINZ_URL,
  listenedAtSec: number = Math.floor(Date.now() / 1000),
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; queued: boolean; status?: number }> => {
  const entry: PendingListen = {
    listened_at: listenedAtSec,
    track_metadata: buildTrackMetadata(song),
  };
  const trimmed = token.trim();
  if (!trimmed) return { ok: false, queued: false };

  if (Date.now() < retryAfterUntilMs) {
    enqueuePendingListen(entry);
    return { ok: false, queued: true };
  }

  const base = normalizeListenBrainzServerUrl(serverUrl);
  try {
    const res = await fetchImpl(`${base}/1/submit-listens`, {
      method: 'POST',
      headers: {
        Authorization: `Token ${trimmed}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        listen_type: 'single',
        payload: [entry],
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (res.ok) return { ok: true, queued: false, status: res.status };
    if (res.status === 400) {
      // Malformed payload: drop instead of retrying forever.
      return { ok: false, queued: false, status: 400 };
    }
    if (res.status === 429) {
      const retrySec = Number(res.headers.get('Retry-After')) || 30;
      retryAfterUntilMs = Date.now() + retrySec * 1000;
    }
    enqueuePendingListen(entry);
    return { ok: false, queued: true, status: res.status };
  } catch {
    enqueuePendingListen(entry);
    return { ok: false, queued: true };
  }
};

export const flushPendingListens = async (
  token: string,
  serverUrl: string = DEFAULT_LISTENBRAINZ_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<{ flushed: number; remaining: number; error?: string }> => {
  const pending = loadPendingListens();
  if (pending.length === 0) return { flushed: 0, remaining: 0 };
  const trimmed = token.trim();
  if (!trimmed) return { flushed: 0, remaining: pending.length, error: 'Missing token.' };
  if (Date.now() < retryAfterUntilMs) {
    return { flushed: 0, remaining: pending.length, error: 'Rate limited; will retry shortly.' };
  }

  const base = normalizeListenBrainzServerUrl(serverUrl);
  let remaining = [...pending];
  let flushed = 0;

  while (remaining.length > 0) {
    const batch = remaining.slice(0, BATCH_SIZE);
    try {
      const res = await fetchImpl(`${base}/1/submit-listens`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${trimmed}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          listen_type: 'import',
          payload: batch,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        flushed += batch.length;
        remaining = remaining.slice(batch.length);
        savePendingListens(remaining);
        continue;
      }
      if (res.status === 400) {
        // Drop invalid batch so the queue doesn't wedge forever.
        remaining = remaining.slice(batch.length);
        savePendingListens(remaining);
        continue;
      }
      if (res.status === 429) {
        const retrySec = Number(res.headers.get('Retry-After')) || 30;
        retryAfterUntilMs = Date.now() + retrySec * 1000;
      }
      return { flushed, remaining: remaining.length, error: `Sync paused (HTTP ${res.status}).` };
    } catch (error) {
      return {
        flushed,
        remaining: remaining.length,
        error: error instanceof Error ? error.message : 'Network error.',
      };
    }
  }

  return { flushed, remaining: 0 };
};

export const getListenCount = async (
  username: string,
  serverUrl: string = DEFAULT_LISTENBRAINZ_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<number | null> => {
  const user = username.trim();
  if (!user) return null;
  const base = normalizeListenBrainzServerUrl(serverUrl);
  try {
    const res = await fetchImpl(`${base}/1/user/${encodeURIComponent(user)}/listen-count`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null) as { payload?: { count?: number } } | null;
    return typeof data?.payload?.count === 'number' ? data.payload.count : null;
  } catch {
    return null;
  }
};

const extractMbid = (identifier?: string): string => {
  if (!identifier) return '';
  const match = identifier.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  return match ? match[1] : identifier.trim();
};

export const getCreatedForPlaylists = async (
  username: string,
  token?: string | null,
  serverUrl: string = DEFAULT_LISTENBRAINZ_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<ListenBrainzPlaylistSummary[]> => {
  const user = username.trim();
  if (!user) return [];
  const base = normalizeListenBrainzServerUrl(serverUrl);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token?.trim()) headers.Authorization = `Token ${token.trim()}`;
  try {
    const res = await fetchImpl(`${base}/1/user/${encodeURIComponent(user)}/playlists/createdfor?count=6`, {
      headers,
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null) as { playlists?: Array<{ playlist?: any }> } | null;
    const list = Array.isArray(data?.playlists) ? data.playlists : [];
    return list
      .map(entry => entry?.playlist)
      .filter(Boolean)
      .map(pl => ({
        mbid: extractMbid(pl.identifier),
        title: String(pl.title || 'ListenBrainz Mix').trim(),
        annotation: typeof pl.annotation === 'string' ? pl.annotation.replace(/<[^>]+>/g, '').trim() : undefined,
        date: typeof pl.date === 'string' ? pl.date : undefined,
        trackCount: Array.isArray(pl.track) ? pl.track.length : undefined,
      }))
      .filter(pl => Boolean(pl.mbid));
  } catch {
    return [];
  }
};

export const getListenBrainzPlaylistTracks = async (
  mbid: string,
  token?: string | null,
  serverUrl: string = DEFAULT_LISTENBRAINZ_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<ListenBrainzPlaylistTrack[]> => {
  const cleaned = extractMbid(mbid);
  if (!cleaned) return [];
  const base = normalizeListenBrainzServerUrl(serverUrl);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token?.trim()) headers.Authorization = `Token ${token.trim()}`;
  try {
    const res = await fetchImpl(`${base}/1/playlist/${encodeURIComponent(cleaned)}`, {
      headers,
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null) as { playlist?: { track?: any[] } } | null;
    const tracks = Array.isArray(data?.playlist?.track) ? data.playlist.track : [];
    return tracks
      .map(t => ({
        title: String(t?.title || '').trim(),
        artist: String(t?.creator || '').trim(),
        album: typeof t?.album === 'string' ? t.album.trim() : undefined,
        durationSec: typeof t?.duration === 'number' && t.duration > 0 ? Math.round(t.duration / 1000) : undefined,
      }))
      .filter(t => Boolean(t.title && t.artist));
  } catch {
    return [];
  }
};
