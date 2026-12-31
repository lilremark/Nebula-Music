import { fetchWithTrustedRedirects, UntrustedTargetError, type TrustedFetch } from './trustedFetch';

const MAX_PLAYLIST_PAGE_BYTES = 5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;

export interface PlaylistPageFetchResult {
  ok: boolean;
  status: number;
  finalUrl: string;
  text: string;
  error?: string;
}

/**
 * Strict allowlist for public playlist metadata fetches from the desktop main process.
 * Only HTTPS playlist URLs on Spotify and Apple Music are permitted.
 */
export const isAllowedPlaylistFetchUrl = (rawUrl: string): boolean => {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
  if (parsed.hostname === 'open.spotify.com') {
    return /^\/(?:embed\/)?playlist\/[A-Za-z0-9]{10,40}\/?$/i.test(parsed.pathname);
  }
  if (parsed.hostname === 'music.apple.com' || parsed.hostname === 'embed.music.apple.com') {
    return /\/playlist\//i.test(parsed.pathname);
  }
  return false;
};

const readLimitedText = async (response: Response, maxBytes: number): Promise<string> => {
  const reader = response.body?.getReader();
  if (!reader) return response.text();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        received += value.byteLength;
        if (received > maxBytes) {
          await reader.cancel();
          throw new Error('Playlist page exceeded the 5 MB safety limit.');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(merged);
};

export const fetchAllowedPlaylistPage = async (
  rawUrl: string,
  fetchImpl: TrustedFetch,
): Promise<PlaylistPageFetchResult> => {
  if (!isAllowedPlaylistFetchUrl(rawUrl)) {
    return {
      ok: false,
      status: 403,
      finalUrl: rawUrl,
      text: '',
      error: 'Only public Spotify and Apple Music playlist HTTPS links are supported.',
    };
  }

  try {
    const response = await fetchWithTrustedRedirects(fetchImpl, isAllowedPlaylistFetchUrl, rawUrl, {
      headers: new Headers({
        Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return {
        ok: false,
        status: response.status,
        finalUrl: response.url || rawUrl,
        text: '',
        error: `Playlist server returned HTTP ${response.status}. Make sure the playlist is public.`,
      };
    }

    const text = await readLimitedText(response, MAX_PLAYLIST_PAGE_BYTES);
    return {
      ok: true,
      status: response.status,
      finalUrl: response.url || rawUrl,
      text,
    };
  } catch (error) {
    if (error instanceof UntrustedTargetError) {
      return {
        ok: false,
        status: 403,
        finalUrl: rawUrl,
        text: '',
        error: 'Blocked redirect to an untrusted host.',
      };
    }
    return {
      ok: false,
      status: 502,
      finalUrl: rawUrl,
      text: '',
      error: error instanceof Error ? error.message : 'Unable to fetch playlist page.',
    };
  }
};
