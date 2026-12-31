import type { IAlbum, IPlaylist, ISong } from '../types';
import type { ListeningEvent } from '../playback/djTypes';
import type { DjCurateRequest, DjCurateResult } from '../electron/aiDj/localProtocol';

export interface GenreWeight {
  genre: string;
  weight: number;
}

export interface TasteProfile {
  topGenres: GenreWeight[];
  genreWeights: Map<string, number>;
  artistAffinity: Map<string, number>;
  fatiguedArtists: Set<string>;
  knownArtists: Set<string>;
  knownAlbumIds: Set<string>;
  recentlySkippedSongIds: Set<string>;
  preferredYear: number | null;
  tasteSummary: string;
}

export interface DiscoveryMemory {
  seenAlbumIds: Record<string, number>;
  seenSongIds: Record<string, number>;
}

export type GeneratedMixKind =
  | 'daily-discovery'
  | 'deep-cuts'
  | 'sonic-horizons'
  | 'flow-state'
  | 'time-capsule';

export interface GeneratedMix extends IPlaylist {
  mixKind: GeneratedMixKind;
  aiCurated?: boolean;
}

export interface LocalCurator {
  curate(request: DjCurateRequest): Promise<DjCurateResult>;
}

const DISCOVERY_MEMORY_KEY = 'nebula_discovery_memory_v1';
const MEMORY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SKIP_EXCLUSION_MS = 14 * 24 * 60 * 60 * 1000;
const FATIGUE_WINDOW_MS = 48 * 60 * 60 * 1000;
const DECAY_DAYS = 21;

const normalizeKey = (value?: string | null): string =>
  (value || '').trim().toLowerCase();

const normalizeGenre = (value?: string | null): string =>
  (value || '').trim();

export const loadDiscoveryMemory = (
  profileKey: string = 'default',
  now: number = Date.now(),
): DiscoveryMemory => {
  const empty: DiscoveryMemory = { seenAlbumIds: {}, seenSongIds: {} };
  if (typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(`${DISCOVERY_MEMORY_KEY}:${profileKey}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<DiscoveryMemory>;
    const cutoff = now - MEMORY_WINDOW_MS;
    const prune = (record?: Record<string, number>) => {
      const out: Record<string, number> = {};
      if (!record || typeof record !== 'object') return out;
      for (const [id, ts] of Object.entries(record)) {
        if (typeof ts === 'number' && ts >= cutoff) out[id] = ts;
      }
      return out;
    };
    return {
      seenAlbumIds: prune(parsed.seenAlbumIds),
      seenSongIds: prune(parsed.seenSongIds),
    };
  } catch {
    return empty;
  }
};

export const recordDiscoveryMemory = (
  profileKey: string = 'default',
  updates: { albumIds?: string[]; songIds?: string[] },
  now: number = Date.now(),
): DiscoveryMemory => {
  const mem = loadDiscoveryMemory(profileKey, now);
  for (const id of updates.albumIds || []) {
    if (id) mem.seenAlbumIds[id] = now;
  }
  for (const id of updates.songIds || []) {
    if (id) mem.seenSongIds[id] = now;
  }
  // Keep memory bounded.
  const trim = (record: Record<string, number>, max: number) => {
    const entries = Object.entries(record);
    if (entries.length <= max) return record;
    return Object.fromEntries(entries.sort((a, b) => b[1] - a[1]).slice(0, max));
  };
  mem.seenAlbumIds = trim(mem.seenAlbumIds, 180);
  mem.seenSongIds = trim(mem.seenSongIds, 450);

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(`${DISCOVERY_MEMORY_KEY}:${profileKey}`, JSON.stringify(mem));
    } catch {
      // Ignore storage quota issues.
    }
  }
  return mem;
};

export const buildTasteProfile = (params: {
  listeningEvents?: ListeningEvent[];
  mostPlayed?: ISong[];
  starredSongs?: ISong[];
  starredAlbums?: IAlbum[];
  now?: number;
}): TasteProfile => {
  const now = params.now ?? Date.now();
  const listeningEvents = params.listeningEvents ?? [];
  const mostPlayed = params.mostPlayed ?? [];
  const starredSongs = params.starredSongs ?? [];
  const starredAlbums = params.starredAlbums ?? [];

  const genreDisplay = new Map<string, string>();
  const genreWeights = new Map<string, number>();
  const artistAffinity = new Map<string, number>();
  const recentArtistPlays = new Map<string, number>();
  const knownArtists = new Set<string>();
  const knownAlbumIds = new Set<string>();
  const recentlySkippedSongIds = new Set<string>();
  const weightedYears: Array<{ year: number; weight: number }> = [];

  const addGenre = (raw: string | undefined, delta: number) => {
    const cleaned = normalizeGenre(raw);
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (!genreDisplay.has(key)) genreDisplay.set(key, cleaned);
    genreWeights.set(key, (genreWeights.get(key) || 0) + delta);
  };

  const addArtist = (raw: string | undefined, delta: number) => {
    const key = normalizeKey(raw);
    if (!key) return;
    artistAffinity.set(key, (artistAffinity.get(key) || 0) + delta);
  };

  for (const ev of listeningEvents) {
    if (!ev?.song) continue;
    const ageMs = Math.max(0, now - ev.at);
    const ageDays = ageMs / (24 * 60 * 60 * 1000);
    const decay = Math.exp(-ageDays / DECAY_DAYS);
    const artistKey = normalizeKey(ev.song.artist);

    if (ev.skipped && ev.listened < 30) {
      if (ageMs <= SKIP_EXCLUSION_MS) recentlySkippedSongIds.add(ev.song.id);
      addGenre(ev.song.genre, -0.6 * decay);
      addArtist(ev.song.artist, -0.9 * decay);
      continue;
    }

    const weight = (ev.completed ? 1.8 : ev.qualified ? 1.2 : 0.4) * decay;
    addGenre(ev.song.genre, weight);
    addArtist(ev.song.artist, weight);
    if (artistKey) knownArtists.add(artistKey);
    if (ev.song.albumId) knownAlbumIds.add(ev.song.albumId);
    if (ev.song.year && ev.song.year >= 1900 && ev.song.year <= 2100) {
      weightedYears.push({ year: ev.song.year, weight });
    }
    if (ageMs <= FATIGUE_WINDOW_MS && artistKey) {
      recentArtistPlays.set(artistKey, (recentArtistPlays.get(artistKey) || 0) + 1);
    }
  }

  for (const song of mostPlayed) {
    const boost = Math.min(3.0, 0.7 + Math.log1p(song.playCount || 1) * 0.6);
    addGenre(song.genre, boost);
    addArtist(song.artist, boost);
    const artistKey = normalizeKey(song.artist);
    if (artistKey) knownArtists.add(artistKey);
    if (song.albumId) knownAlbumIds.add(song.albumId);
    if (song.year && song.year >= 1900 && song.year <= 2100) {
      weightedYears.push({ year: song.year, weight: boost });
    }
  }

  for (const song of starredSongs) {
    addGenre(song.genre, 2.2);
    addArtist(song.artist, 2.2);
    const artistKey = normalizeKey(song.artist);
    if (artistKey) knownArtists.add(artistKey);
    if (song.albumId) knownAlbumIds.add(song.albumId);
    if (song.year && song.year >= 1900 && song.year <= 2100) {
      weightedYears.push({ year: song.year, weight: 2.0 });
    }
  }

  for (const album of starredAlbums) {
    addGenre(album.genre, 2.0);
    addArtist(album.artist, 2.0);
    const artistKey = normalizeKey(album.artist);
    if (artistKey) knownArtists.add(artistKey);
    knownAlbumIds.add(album.id);
    if (album.year && album.year >= 1900 && album.year <= 2100) {
      weightedYears.push({ year: album.year, weight: 1.8 });
    }
  }

  const fatiguedArtists = new Set<string>();
  for (const [artistKey, count] of recentArtistPlays.entries()) {
    if (count >= 4) fatiguedArtists.add(artistKey);
  }

  const topGenres: GenreWeight[] = Array.from(genreWeights.entries())
    .filter(([, weight]) => weight > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([key, weight]) => ({ genre: genreDisplay.get(key) || key, weight }));

  let preferredYear: number | null = null;
  if (weightedYears.length > 0) {
    let sumY = 0;
    let sumW = 0;
    for (const item of weightedYears) {
      sumY += item.year * item.weight;
      sumW += item.weight;
    }
    if (sumW > 0) preferredYear = Math.round(sumY / sumW);
  }

  const topArtistsText = Array.from(artistAffinity.entries())
    .filter(([, w]) => w > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([a]) => a);

  const tasteSummaryParts: string[] = [];
  if (topGenres.length > 0) {
    tasteSummaryParts.push(`Top genres: ${topGenres.slice(0, 4).map(g => g.genre).join(', ')}`);
  }
  if (topArtistsText.length > 0) {
    tasteSummaryParts.push(`Favorite artists: ${topArtistsText.join(', ')}`);
  }
  if (preferredYear) {
    tasteSummaryParts.push(`Core era around ${preferredYear}`);
  }
  const tasteSummary = tasteSummaryParts.length > 0
    ? tasteSummaryParts.join('. ').slice(0, 400)
    : 'Still learning listener taste; emphasize quality variety across genres and eras.';

  return {
    topGenres,
    genreWeights,
    artistAffinity,
    fatiguedArtists,
    knownArtists,
    knownAlbumIds,
    recentlySkippedSongIds,
    preferredYear,
    tasteSummary,
  };
};

const uniqueById = <T extends { id: string }>(items: T[]): T[] => {
  const seen = new Set<string>();
  return items.filter(item => {
    if (!item?.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
};

/** Reorders a song list so consecutive tracks avoid sharing the same artist whenever possible. */
export const separateAdjacentArtists = (songs: ISong[]): ISong[] => {
  const remaining = [...songs];
  const result: ISong[] = [];
  while (remaining.length > 0) {
    const prevArtist = result.length > 0 ? normalizeKey(result[result.length - 1].artist) : '';
    const nextIdx = remaining.findIndex(song => normalizeKey(song.artist) !== prevArtist);
    const pickIdx = nextIdx >= 0 ? nextIdx : 0;
    result.push(remaining.splice(pickIdx, 1)[0]);
  }
  return result;
};

const selectSongsWithRules = (params: {
  candidates: ISong[];
  count: number;
  scoreSong: (song: ISong) => number;
  excludeSongIds: Set<string>;
  maxPerArtist?: number;
  rng?: () => number;
}): ISong[] => {
  const {
    candidates,
    count,
    scoreSong,
    excludeSongIds,
    maxPerArtist = 2,
    rng = Math.random,
  } = params;

  const playable = uniqueById(candidates).filter(song => !song.isVideo);
  const pickFrom = (poolInput: ISong[], enforceMaxArtist: boolean, selected: ISong[], artistCounts: Map<string, number>) => {
    const selectedIds = new Set(selected.map(s => s.id));
    const scored = poolInput
      .filter(song => !selectedIds.has(song.id))
      .map(song => ({
        song,
        weight: Math.max(0.02, scoreSong(song)) * (0.8 + rng() * 0.45),
      }));

    while (scored.length > 0 && selected.length < count) {
      const eligible = enforceMaxArtist
        ? scored.filter(item => (artistCounts.get(normalizeKey(item.song.artist)) || 0) < maxPerArtist)
        : scored;
      if (eligible.length === 0) break;

      const total = eligible.reduce((sum, item) => sum + item.weight, 0);
      let cursor = rng() * total;
      let picked = eligible[eligible.length - 1];
      for (const item of eligible) {
        cursor -= item.weight;
        if (cursor <= 0) {
          picked = item;
          break;
        }
      }
      const rawIdx = scored.indexOf(picked);
      if (rawIdx >= 0) scored.splice(rawIdx, 1);

      selected.push(picked.song);
      const artistKey = normalizeKey(picked.song.artist);
      if (artistKey) artistCounts.set(artistKey, (artistCounts.get(artistKey) || 0) + 1);
    }
  };

  const selected: ISong[] = [];
  const artistCounts = new Map<string, number>();

  // Pass 1: strictly exclude cross-mix used & skipped songs + artist cap.
  const freshPool = playable.filter(song => !excludeSongIds.has(song.id));
  pickFrom(freshPool, true, selected, artistCounts);

  // Pass 2: if library is small, relax artist cap before allowing duplicates from other mixes.
  if (selected.length < count) {
    pickFrom(freshPool, false, selected, artistCounts);
  }
  // Pass 3: only if the entire library has fewer tracks than needed, allow overflow from non-skipped tracks.
  if (selected.length < count) {
    pickFrom(playable, true, selected, artistCounts);
  }

  return separateAdjacentArtists(selected);
};

export interface DailyDiscoveryResult {
  albums: IAlbum[];
  aiCurated: boolean;
}

/**
 * Curates Daily Discovery albums across three balanced lanes:
 * 1. Taste Anchor (top genres, unheard albums)
 * 2. Adjacent Exploration (secondary genres / era peers / hidden library gems)
 * 3. Fresh Horizon (new sounds outside familiar genres/artists)
 * Enforces max 1 album per artist and 7-day rolling freshness memory.
 */
export const curateDailyDiscoveryAlbums = async (params: {
  candidates: IAlbum[];
  profile: TasteProfile;
  memory: DiscoveryMemory;
  count?: number;
  curator?: LocalCurator | null;
  rng?: () => number;
}): Promise<DailyDiscoveryResult> => {
  const { candidates, profile, memory, count = 6, curator = null, rng = Math.random } = params;
  const unique = uniqueById(candidates);
  if (unique.length === 0) return { albums: [], aiCurated: false };

  const topGenreKeys = new Set(profile.topGenres.slice(0, 2).map(g => g.genre.toLowerCase()));
  const secondaryGenreKeys = new Set(profile.topGenres.slice(2, 6).map(g => g.genre.toLowerCase()));

  const classify = (album: IAlbum): { lane: 'anchor' | 'adjacent' | 'fresh'; score: number; reason: string } => {
    const genreKey = normalizeKey(album.genre);
    const artistKey = normalizeKey(album.artist);
    const isKnownAlbum = profile.knownAlbumIds.has(album.id);
    const isSeenRecently = Boolean(memory.seenAlbumIds[album.id]);
    const isFatigued = profile.fatiguedArtists.has(artistKey);
    const isKnownArtist = profile.knownArtists.has(artistKey);
    const currentYear = new Date().getFullYear();

    let score = 1.0;
    if (isSeenRecently) score *= 0.12;
    if (isFatigued) score *= 0.18;
    if (isKnownAlbum) score *= 0.45;
    if (album.coverArt) score *= 1.1;

    if (genreKey && topGenreKeys.has(genreKey)) {
      const reason = isKnownArtist
        ? `More from ${album.genre || 'your top genre'}`
        : `Matches your ${album.genre} taste`;
      return { lane: 'anchor', score: score * (isKnownArtist ? 1.15 : 1.75), reason };
    }

    if (genreKey && secondaryGenreKeys.has(genreKey)) {
      return {
        lane: 'adjacent',
        score: score * (isKnownArtist ? 1.05 : 1.55),
        reason: `Adjacent · ${album.genre}`,
      };
    }

    if (profile.preferredYear && album.year && Math.abs(album.year - profile.preferredYear) <= 6) {
      return {
        lane: 'adjacent',
        score: score * 1.35,
        reason: album.genre ? `${album.year} · ${album.genre}` : `From your ${Math.floor(album.year / 10) * 10}s era`,
      };
    }

    const isRecentRelease = Boolean(album.year && album.year >= currentYear - 2);
    return {
      lane: 'fresh',
      score: score * (isKnownArtist ? 0.75 : 1.5),
      reason: album.genre
        ? `Fresh sound · ${album.genre}`
        : isRecentRelease
          ? `Fresh arrival · ${album.year}`
          : 'New sound from your library',
    };
  };

  const annotated = unique.map(album => ({
    album,
    ...classify(album),
    jitter: 0.8 + rng() * 0.4,
  }));

  const pickFromLane = (
    lane: 'anchor' | 'adjacent' | 'fresh',
    quota: number,
    usedIds: Set<string>,
    usedArtists: Set<string>,
  ): IAlbum[] => {
    const sorted = annotated
      .filter(item => item.lane === lane && !usedIds.has(item.album.id))
      .sort((a, b) => (b.score * b.jitter) - (a.score * a.jitter));
    const picks: IAlbum[] = [];
    for (const item of sorted) {
      const artistKey = normalizeKey(item.album.artist);
      if (artistKey && usedArtists.has(artistKey)) continue;
      picks.push({ ...item.album, discoveryReason: item.reason });
      usedIds.add(item.album.id);
      if (artistKey) usedArtists.add(artistKey);
      if (picks.length >= quota) break;
    }
    return picks;
  };

  // Optional local SmolLM3 curation over the top-ranked shortlist.
  if (curator && annotated.length > count) {
    const shortlist = [...annotated]
      .sort((a, b) => (b.score * b.jitter) - (a.score * a.jitter))
      .slice(0, Math.min(24, annotated.length));
    const noveltyMap = { anchor: 'familiar', adjacent: 'adjacent', fresh: 'fresh' } as const;
    try {
      const res = await curator.curate({
        kind: 'albums',
        goal: 'Pick a diverse Daily Discovery album shelf: ~40% aligned with core taste, ~35% adjacent exploration, ~25% fresh new sounds. Never pick two albums by the same artist.',
        taste: profile.tasteSummary,
        limit: count,
        candidates: shortlist.map(item => ({
          id: item.album.id,
          title: item.album.name,
          artist: item.album.artist,
          genre: item.album.genre,
          year: item.album.year,
          novelty: noveltyMap[item.lane],
        })),
      });
      if (res.usedModel && res.selectedIds.length > 0) {
        const byId = new Map(shortlist.map(item => [item.album.id, item]));
        const usedIds = new Set<string>();
        const usedArtists = new Set<string>();
        const aiAlbums: IAlbum[] = [];
        for (const id of res.selectedIds) {
          const entry = byId.get(id);
          if (!entry || usedIds.has(id)) continue;
          const artistKey = normalizeKey(entry.album.artist);
          if (artistKey && usedArtists.has(artistKey)) continue;
          aiAlbums.push({ ...entry.album, discoveryReason: entry.reason });
          usedIds.add(id);
          if (artistKey) usedArtists.add(artistKey);
          if (aiAlbums.length >= count) break;
        }
        // Top up any remaining slots using deterministic rules (still max 1/artist).
        if (aiAlbums.length < count) {
          for (const entry of shortlist) {
            if (usedIds.has(entry.album.id)) continue;
            const artistKey = normalizeKey(entry.album.artist);
            if (artistKey && usedArtists.has(artistKey)) continue;
            aiAlbums.push({ ...entry.album, discoveryReason: entry.reason });
            usedIds.add(entry.album.id);
            if (artistKey) usedArtists.add(artistKey);
            if (aiAlbums.length >= count) break;
          }
        }
        if (aiAlbums.length > 0) {
          return { albums: aiAlbums.slice(0, count), aiCurated: true };
        }
      }
    } catch {
      // Silently fall back to deterministic rules.
    }
  }

  const usedIds = new Set<string>();
  const usedArtists = new Set<string>();
  const anchorQuota = Math.max(1, Math.round(count * 0.4));
  const adjacentQuota = Math.max(1, Math.round(count * 0.35));
  const freshQuota = Math.max(1, count - anchorQuota - adjacentQuota);

  const selected: IAlbum[] = [
    ...pickFromLane('anchor', anchorQuota, usedIds, usedArtists),
    ...pickFromLane('adjacent', adjacentQuota, usedIds, usedArtists),
    ...pickFromLane('fresh', freshQuota, usedIds, usedArtists),
  ];

  // Fill remaining slots from highest-scoring remaining candidates while keeping max 1/artist.
  if (selected.length < count) {
    const rest = [...annotated]
      .filter(item => !usedIds.has(item.album.id))
      .sort((a, b) => (b.score * b.jitter) - (a.score * a.jitter));
    for (const item of rest) {
      const artistKey = normalizeKey(item.album.artist);
      if (artistKey && usedArtists.has(artistKey)) continue;
      selected.push({ ...item.album, discoveryReason: item.reason });
      usedIds.add(item.album.id);
      if (artistKey) usedArtists.add(artistKey);
      if (selected.length >= count) break;
    }
  }

  return { albums: selected.slice(0, count), aiCurated: false };
};

export interface BuildMixesInput {
  libraryPool: ISong[];
  similarSongs: ISong[];
  starredSongs: ISong[];
  mostPlayed: ISong[];
  oldiesPool: ISong[];
  freshPool: ISong[];
  profile: TasteProfile;
  memory: DiscoveryMemory;
  curator?: LocalCurator | null;
  mixSize?: number;
  now?: number;
  rng?: () => number;
}

/**
 * Generates five genuinely distinct mixes with cross-mix deduplication,
 * max 2 tracks per artist, adjacent-artist separation, and 14-day quick-skip exclusion.
 */
export const buildGeneratedPlaylists = async (input: BuildMixesInput): Promise<GeneratedMix[]> => {
  const {
    libraryPool,
    similarSongs,
    starredSongs,
    mostPlayed,
    oldiesPool,
    freshPool,
    profile,
    memory,
    curator = null,
    mixSize = 24,
    now = Date.now(),
    rng = Math.random,
  } = input;

  const currentYear = new Date(now).getFullYear();
  const topGenreKeys = new Set(profile.topGenres.slice(0, 2).map(g => g.genre.toLowerCase()));
  const allTasteGenreKeys = new Set(profile.topGenres.map(g => g.genre.toLowerCase()));
  const usedAcrossMixes = new Set<string>(profile.recentlySkippedSongIds);
  const createdIso = new Date(now).toISOString();

  const makeMix = (
    mixKind: GeneratedMixKind,
    name: string,
    comment: string,
    songs: ISong[],
    aiCurated = false,
  ): GeneratedMix => ({
    id: `generated-${mixKind}-${now}`,
    mixKind,
    name,
    comment,
    aiCurated,
    songCount: songs.length,
    duration: songs.reduce((sum, s) => sum + (s.duration || 0), 0),
    created: createdIso,
    coverArt: songs[0]?.coverArt || songs[0]?.id,
    songs,
  });

  // 1. Daily Discovery (60% taste-adjacent unheard + 40% fresh sounds)
  const discoveryCandidates = uniqueById([...freshPool, ...similarSongs, ...libraryPool]);
  let dailySongs = selectSongsWithRules({
    candidates: discoveryCandidates,
    count: mixSize,
    excludeSongIds: usedAcrossMixes,
    maxPerArtist: 2,
    rng,
    scoreSong: (song) => {
      const genreKey = normalizeKey(song.genre);
      const artistKey = normalizeKey(song.artist);
      const isSeen = Boolean(memory.seenSongIds[song.id]);
      const isFatigued = profile.fatiguedArtists.has(artistKey);
      const isUnplayed = !song.playCount || song.playCount === 0;
      const isNewArtist = !profile.knownArtists.has(artistKey);

      let score = isUnplayed ? 2.2 : 0.7;
      if (isSeen) score *= 0.25;
      if (isFatigued) score *= 0.2;
      if (genreKey && allTasteGenreKeys.has(genreKey)) score *= 1.55;
      else if (isNewArtist) score *= 1.35;
      if (song.duration >= 110 && song.duration <= 540) score *= 1.15;
      return score;
    },
  });

  let dailyAiCurated = false;
  if (curator && discoveryCandidates.length >= 8) {
    const shortlist = selectSongsWithRules({
      candidates: discoveryCandidates,
      count: Math.min(30, discoveryCandidates.length),
      excludeSongIds: usedAcrossMixes,
      maxPerArtist: 2,
      rng,
      scoreSong: (song) => {
        const genreKey = normalizeKey(song.genre);
        const isUnplayed = !song.playCount || song.playCount === 0;
        return (isUnplayed ? 1.8 : 0.9) * (genreKey && allTasteGenreKeys.has(genreKey) ? 1.4 : 1.1);
      },
    });
    try {
      const res = await curator.curate({
        kind: 'tracks',
        goal: 'Sequence a Daily Discovery playlist focused on the listener taste while surfacing fresh unheard artists and tracks. Maximize variety.',
        taste: profile.tasteSummary,
        limit: Math.min(mixSize, shortlist.length),
        candidates: shortlist.map(song => ({
          id: song.id,
          title: song.title,
          artist: song.artist,
          genre: song.genre,
          year: song.year,
          novelty: !profile.knownArtists.has(normalizeKey(song.artist))
            ? 'fresh'
            : (!song.playCount ? 'adjacent' : 'familiar'),
        })),
      });
      if (res.usedModel && res.selectedIds.length >= Math.min(6, shortlist.length)) {
        const byId = new Map(shortlist.map(s => [s.id, s]));
        const aiSelected = res.selectedIds.map(id => byId.get(id)).filter((s): s is ISong => Boolean(s));
        // Fill any shortfall from deterministic dailySongs without duplicates.
        const pickedSet = new Set(aiSelected.map(s => s.id));
        for (const fallback of dailySongs) {
          if (aiSelected.length >= mixSize) break;
          if (!pickedSet.has(fallback.id)) {
            aiSelected.push(fallback);
            pickedSet.add(fallback.id);
          }
        }
        dailySongs = separateAdjacentArtists(aiSelected.slice(0, mixSize));
        dailyAiCurated = true;
      }
    } catch {
      // Silently use rule-based dailySongs.
    }
  }
  dailySongs.forEach(s => usedAcrossMixes.add(s.id));

  // 2. Deep Cuts & Hidden Gems (low-play tracks from loved artists & genres)
  const deepCutsSongs = selectSongsWithRules({
    candidates: [...libraryPool, ...similarSongs, ...starredSongs],
    count: mixSize,
    excludeSongIds: usedAcrossMixes,
    maxPerArtist: 2,
    rng,
    scoreSong: (song) => {
      const artistKey = normalizeKey(song.artist);
      const genreKey = normalizeKey(song.genre);
      const artistScore = profile.artistAffinity.get(artistKey) || 0;
      const isLowPlay = !song.playCount || song.playCount <= 2;
      const isDeepTrackNum = (song.track || 0) >= 4;
      let score = isLowPlay ? 2.4 : 0.4;
      if (artistScore > 0) score *= 1 + Math.min(2.2, artistScore * 0.5);
      if (genreKey && allTasteGenreKeys.has(genreKey)) score *= 1.35;
      if (isDeepTrackNum) score *= 1.25;
      if (profile.fatiguedArtists.has(artistKey)) score *= 0.35;
      return score;
    },
  });
  deepCutsSongs.forEach(s => usedAcrossMixes.add(s.id));

  // 3. Sonic Horizons (deliberate exploration outside top 2 genres & known artists)
  const horizonsSongs = selectSongsWithRules({
    candidates: [...freshPool, ...libraryPool, ...similarSongs],
    count: mixSize,
    excludeSongIds: usedAcrossMixes,
    maxPerArtist: 2,
    rng,
    scoreSong: (song) => {
      const genreKey = normalizeKey(song.genre);
      const artistKey = normalizeKey(song.artist);
      const outsideCoreGenre = !genreKey || !topGenreKeys.has(genreKey);
      const isUnfamiliarArtist = !profile.knownArtists.has(artistKey);
      const isUnplayed = !song.playCount || song.playCount === 0;
      let score = 1.0;
      if (outsideCoreGenre) score *= 2.4;
      else score *= 0.35;
      if (isUnfamiliarArtist) score *= 2.1;
      else score *= 0.45;
      if (isUnplayed) score *= 1.5;
      if (memory.seenSongIds[song.id]) score *= 0.25;
      if (profile.preferredYear && song.year && Math.abs(song.year - profile.preferredYear) <= 10) {
        score *= 1.2;
      }
      return score;
    },
  });
  horizonsSongs.forEach(s => usedAcrossMixes.add(s.id));

  // 4. Flow State (cohesive medium-long tracks in your core taste)
  const flowSongs = selectSongsWithRules({
    candidates: [...similarSongs, ...starredSongs, ...mostPlayed, ...libraryPool],
    count: mixSize,
    excludeSongIds: usedAcrossMixes,
    maxPerArtist: 2,
    rng,
    scoreSong: (song) => {
      const genreKey = normalizeKey(song.genre);
      const artistKey = normalizeKey(song.artist);
      const durationFit = song.duration >= 150 && song.duration <= 480 ? 1.8 : 0.65;
      const genreFit = genreKey && topGenreKeys.has(genreKey)
        ? 2.6
        : genreKey && allTasteGenreKeys.has(genreKey)
          ? 1.5
          : 0.7;
      const artistFit = (profile.artistAffinity.get(artistKey) || 0) > 0 ? 1.45 : 0.95;
      const fatiguePenalty = profile.fatiguedArtists.has(artistKey) ? 0.5 : 1.0;
      return durationFit * genreFit * artistFit * fatiguePenalty;
    },
  });
  flowSongs.forEach(s => usedAcrossMixes.add(s.id));

  // 5. Time Capsule (older releases & signature eras from your library)
  const timeCapsuleSongs = selectSongsWithRules({
    candidates: [...oldiesPool, ...mostPlayed, ...libraryPool],
    count: mixSize,
    excludeSongIds: usedAcrossMixes,
    maxPerArtist: 2,
    rng,
    scoreSong: (song) => {
      const year = song.year || currentYear;
      const age = currentYear - year;
      const ageFit = age >= 12 ? 3.2 : age >= 8 ? 2.2 : age >= 5 ? 1.1 : 0.3;
      const genreKey = normalizeKey(song.genre);
      const tasteFit = genreKey && allTasteGenreKeys.has(genreKey) ? 1.4 : 1.0;
      const favBoost = song.starred ? 1.5 : song.playCount ? Math.min(1.8, 1 + song.playCount / 25) : 1.05;
      return ageFit * tasteFit * favBoost;
    },
  });

  const topGenreLabel = profile.topGenres[0]?.genre;
  const secondGenreLabel = profile.topGenres[1]?.genre;
  const genrePair = [topGenreLabel, secondGenreLabel].filter(Boolean).join(' & ');

  return [
    makeMix(
      'daily-discovery',
      'Daily Discovery',
      genrePair
        ? `Tailored around ${genrePair} with fresh unheard sounds and zero repeats from your recent sessions.`
        : 'Fresh tracks tailored to your listening history with room for new discoveries.',
      dailySongs,
      dailyAiCurated,
    ),
    makeMix(
      'deep-cuts',
      'Deep Cuts & Hidden Gems',
      'Overlooked album tracks and low-play gems from artists and genres you love.',
      deepCutsSongs,
    ),
    makeMix(
      'sonic-horizons',
      'Sonic Horizons',
      'Curated outside your usual rotation to surface new artists and adjacent genres.',
      horizonsSongs,
    ),
    makeMix(
      'flow-state',
      'Flow State',
      genrePair
        ? `Uninterrupted groove built around ${genrePair} with balanced pacing.`
        : 'Cohesive medium-to-long tracks sequenced for focus and flow.',
      flowSongs,
    ),
    makeMix(
      'time-capsule',
      'Time Capsule',
      'Throwbacks, earlier eras, and timeless library classics.',
      timeCapsuleSongs,
    ),
  ];
};
