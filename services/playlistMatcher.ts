import type { ISong } from '../types';
import type { ExternalPlaylistTrack } from './playlistParsers';

export type MatchStatus = 'matched' | 'uncertain' | 'unmatched';

export interface TrackMatchCandidate {
  song: ISong;
  score: number;
}

export interface PlaylistTrackMatchResult {
  external: ExternalPlaylistTrack;
  status: MatchStatus;
  bestMatch: ISong | null;
  score: number;
  alternatives: TrackMatchCandidate[];
}

export interface SongSearchAdapter {
  searchSongs(query: string, size?: number, offset?: number): Promise<ISong[]>;
}

/** Strips diacritics, featured suffixes, remaster tags, and punctuation for resilient matching. */
export const normalizeMatchText = (raw?: string | null): string => {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\((?:feat\.?|ft\.?|featuring|with|remaster(?:ed)?[^)]*|deluxe[^)]*|radio edit|album version|explicit|clean|bonus track|live[^)]*|mono|stereo|version[^)]*)\)/gi, ' ')
    .replace(/\[(?:feat\.?|ft\.?|featuring|remaster(?:ed)?[^\]]*|deluxe[^\]]*|explicit|clean|bonus track|live[^\]]*)\]/gi, ' ')
    .replace(/\s+[-–—]\s+(?:remaster(?:ed)?.*|radio edit|album version|live.*|single version|bonus track|mono|stereo|\d{4}\s+remaster.*)$/i, '')
    .replace(/\b(?:feat\.?|ft\.?|featuring)\s+.+$/i, '')
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const bigrams = (text: string): Set<string> => {
  const out = new Set<string>();
  const compact = text.replace(/\s+/g, '');
  if (compact.length < 2) {
    if (compact) out.add(compact);
    return out;
  }
  for (let i = 0; i < compact.length - 1; i++) {
    out.add(compact.slice(i, i + 2));
  }
  return out;
};

export const stringSimilarity = (aRaw: string, bRaw: string): number => {
  const a = normalizeMatchText(aRaw);
  const b = normalizeMatchText(bRaw);
  if (!a || !b) return 0;
  if (a === b) return 1;

  // Token Jaccard
  const aTokens = new Set(a.split(' ').filter(Boolean));
  const bTokens = new Set(b.split(' ').filter(Boolean));
  let tokenIntersect = 0;
  for (const t of aTokens) {
    if (bTokens.has(t)) tokenIntersect++;
  }
  const tokenUnion = aTokens.size + bTokens.size - tokenIntersect;
  const jaccard = tokenUnion > 0 ? tokenIntersect / tokenUnion : 0;

  // Dice bigram similarity
  const aBi = bigrams(a);
  const bBi = bigrams(b);
  let biIntersect = 0;
  for (const bg of aBi) {
    if (bBi.has(bg)) biIntersect++;
  }
  const dice = (aBi.size + bBi.size) > 0 ? (2 * biIntersect) / (aBi.size + bBi.size) : 0;

  const containmentBonus = (a.includes(b) || b.includes(a)) && Math.min(a.length, b.length) >= 4 ? 0.12 : 0;
  return Math.min(0.99, jaccard * 0.45 + dice * 0.55 + containmentBonus);
};

const splitArtists = (artist: string): string[] =>
  artist
    .split(/\s*(?:,|;|\/|&|\band\b|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)
    .map(a => normalizeMatchText(a))
    .filter(Boolean);

export const scoreTrackCandidate = (external: ExternalPlaylistTrack, candidate: ISong): number => {
  const titleSim = stringSimilarity(external.title, candidate.title);

  // Compare full artist string AND best primary artist overlap (handles "Artist A, Artist B" vs "Artist A").
  let artistSim = stringSimilarity(external.artist, candidate.artist);
  const extArtists = splitArtists(external.artist);
  const candArtists = splitArtists(candidate.artist);
  if (extArtists.length > 0 && candArtists.length > 0) {
    for (const ea of extArtists) {
      for (const ca of candArtists) {
        const sim = stringSimilarity(ea, ca);
        if (sim > artistSim) artistSim = sim;
      }
    }
  }

  // Hard guard: if either title or artist is completely unrelated, keep score low.
  if (titleSim < 0.35 || artistSim < 0.3) {
    return Math.min(0.45, titleSim * 0.5 + artistSim * 0.3);
  }

  let weightSum = 0.50 + 0.34;
  let score = titleSim * 0.50 + artistSim * 0.34;

  if (external.album && candidate.album) {
    const albumSim = stringSimilarity(external.album, candidate.album);
    score += albumSim * 0.08;
    weightSum += 0.08;
  }

  if (external.durationSec && external.durationSec > 0 && candidate.duration && candidate.duration > 0) {
    const diff = Math.abs(external.durationSec - candidate.duration);
    const durSim = diff <= 4 ? 1.0 : diff <= 12 ? 0.7 : diff <= 25 ? 0.35 : 0;
    score += durSim * 0.08;
    weightSum += 0.08;
  }

  return Math.min(1, score / weightSum);
};

export const matchPlaylistTracks = async (params: {
  tracks: ExternalPlaylistTrack[];
  searcher: SongSearchAdapter;
  signal?: AbortSignal;
  concurrency?: number;
  onProgress?: (completed: number, total: number) => void;
}): Promise<PlaylistTrackMatchResult[]> => {
  const { tracks, searcher, signal, concurrency = 4, onProgress } = params;
  const results = new Array<PlaylistTrackMatchResult>(tracks.length);
  const queryCache = new Map<string, Promise<ISong[]>>();

  const cachedSearch = (query: string, size: number): Promise<ISong[]> => {
    const q = query.trim();
    if (!q) return Promise.resolve([]);
    const key = `${q.toLowerCase()}::${size}`;
    let pending = queryCache.get(key);
    if (!pending) {
      pending = searcher.searchSongs(q, size, 0).catch(() => []);
      queryCache.set(key, pending);
    }
    return pending;
  };

  let nextIndex = 0;
  let completed = 0;

  const matchOne = async (track: ExternalPlaylistTrack): Promise<PlaylistTrackMatchResult> => {
    const cleanTitle = normalizeMatchText(track.title) || track.title.trim();
    const primaryArtist = splitArtists(track.artist)[0] || normalizeMatchText(track.artist) || track.artist.trim();
    const poolMap = new Map<string, ISong>();
    const addCandidates = (songs: ISong[]) => {
      for (const s of songs) {
        if (s?.id && !s.isVideo && !poolMap.has(s.id)) poolMap.set(s.id, s);
      }
    };

    const scorePool = (): TrackMatchCandidate[] =>
      Array.from(poolMap.values())
        .map(song => ({ song, score: scoreTrackCandidate(track, song) }))
        .sort((a, b) => b.score - a.score);

    // Pass 1: clean title + primary artist
    addCandidates(await cachedSearch(`${cleanTitle} ${primaryArtist}`, 15));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    let ranked = scorePool();

    // Pass 2: title only (catches servers whose search3 doesn't match combined artist+title queries)
    if (!ranked[0] || ranked[0].score < 0.8) {
      addCandidates(await cachedSearch(cleanTitle, 20));
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      ranked = scorePool();
    }

    // Pass 3: raw title (for non-Latin / punctuation titles) or artist + album
    if (!ranked[0] || ranked[0].score < 0.72) {
      const fallbackQuery = track.album
        ? `${primaryArtist} ${normalizeMatchText(track.album) || track.album}`
        : track.title.trim();
      addCandidates(await cachedSearch(fallbackQuery, 20));
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      ranked = scorePool();
    }

    const best = ranked[0] ?? null;
    const score = best?.score ?? 0;
    const status: MatchStatus = score >= 0.78 ? 'matched' : score >= 0.52 ? 'uncertain' : 'unmatched';
    const alternatives = ranked.filter(c => c.score >= 0.45).slice(0, 4);

    return {
      external: track,
      status,
      bestMatch: status === 'unmatched' ? null : (best?.song ?? null),
      score,
      alternatives,
    };
  };

  const worker = async () => {
    while (nextIndex < tracks.length) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const idx = nextIndex++;
      results[idx] = await matchOne(tracks[idx]);
      completed++;
      onProgress?.(completed, tracks.length);
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, tracks.length)) }, () => worker());
  await Promise.all(workers);
  return results;
};
