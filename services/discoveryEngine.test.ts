import { describe, expect, it, vi } from 'vitest';
import type { IAlbum, ISong } from '../types';
import type { ListeningEvent } from '../playback/djTypes';
import {
  buildGeneratedPlaylists,
  buildTasteProfile,
  curateDailyDiscoveryAlbums,
  separateAdjacentArtists,
} from './discoveryEngine';
import { parseLocalCuration } from '../electron/aiDj/localProtocol';

const makeSong = (id: string, artist: string, genre: string, extra: Partial<ISong> = {}): ISong => ({
  id,
  title: `Track ${id}`,
  album: `Album ${id}`,
  artist,
  genre,
  duration: 210,
  year: 2021,
  ...extra,
});

const makeAlbum = (id: string, artist: string, genre: string, extra: Partial<IAlbum> = {}): IAlbum => ({
  id,
  name: `Album ${id}`,
  artist,
  genre,
  songCount: 10,
  duration: 2100,
  created: '2024-01-01T00:00:00Z',
  year: 2022,
  ...extra,
});

describe('discoveryEngine', () => {
  it('builds recency-decayed taste profile, excludes quick-skips, and detects artist fatigue', () => {
    const now = Date.now();
    const events: ListeningEvent[] = [
      // 4 recent plays of Artist A within 48h -> fatigued
      ...Array.from({ length: 4 }, (_, i) => ({
        id: `ev-a-${i}`,
        profile: 'p',
        song: makeSong(`s-a-${i}`, 'Artist A', 'Electronic', { year: 2020 }),
        at: now - (i + 1) * 3600_000,
        listened: 200,
        qualified: true,
        completed: true,
        skipped: false,
      })),
      // Quick skip within 14d -> excluded
      {
        id: 'ev-skip',
        profile: 'p',
        song: makeSong('s-skipped', 'Artist Skip', 'Pop'),
        at: now - 2 * 86400_000,
        listened: 8,
        qualified: false,
        completed: false,
        skipped: true,
      },
    ];

    const profile = buildTasteProfile({
      listeningEvents: events,
      starredSongs: [makeSong('s-star', 'Artist B', 'Ambient', { year: 2018 })],
      now,
    });

    expect(profile.topGenres[0]?.genre).toBe('Electronic');
    expect(profile.topGenres.some(g => g.genre === 'Ambient')).toBe(true);
    expect(profile.fatiguedArtists.has('artist a')).toBe(true);
    expect(profile.recentlySkippedSongIds.has('s-skipped')).toBe(true);
    expect(profile.tasteSummary).toContain('Electronic');
  });

  it('enforces max 1 album per artist and balances lanes in Daily Discovery', async () => {
    const profile = buildTasteProfile({
      starredSongs: [
        makeSong('st1', 'Core Artist', 'Electronic', { year: 2022 }),
        makeSong('st2', 'Core Artist 2', 'Electronic', { year: 2022 }),
        makeSong('st3', 'Sec Artist', 'Ambient', { year: 2021 }),
        makeSong('st4', 'Third Artist', 'Jazz', { year: 2020 }),
      ],
    });

    const candidates: IAlbum[] = [
      makeAlbum('al-1', 'Dup Artist', 'Electronic'),
      makeAlbum('al-2', 'Dup Artist', 'Electronic'),
      makeAlbum('al-3', 'Dup Artist', 'Electronic'),
      makeAlbum('al-4', 'New Elec', 'Electronic'),
      makeAlbum('al-5', 'Jazz Band', 'Jazz'),
      makeAlbum('al-6', 'Folk Trio', 'Folk'),
      makeAlbum('al-7', 'Synth Duo', 'Synthpop'),
      makeAlbum('al-8', 'Metal Act', 'Metal'),
    ];

    const { albums, aiCurated } = await curateDailyDiscoveryAlbums({
      candidates,
      profile,
      memory: { seenAlbumIds: {}, seenSongIds: {} },
      count: 6,
      rng: () => 0.5,
    });

    expect(aiCurated).toBe(false);
    expect(albums).toHaveLength(6);
    const artists = albums.map(a => a.artist);
    expect(new Set(artists).size).toBe(artists.length);
    expect(albums.every(a => typeof a.discoveryReason === 'string' && a.discoveryReason.length > 0)).toBe(true);
  });

  it('uses optional local SmolLM3 curator when available and preserves max 1/artist', async () => {
    const profile = buildTasteProfile({
      starredSongs: [makeSong('st1', 'Core', 'Electronic')],
    });
    const candidates = [
      makeAlbum('a1', 'Artist 1', 'Electronic'),
      makeAlbum('a2', 'Artist 2', 'Jazz'),
      makeAlbum('a3', 'Artist 2', 'Jazz'), // duplicate artist from model must be filtered
      makeAlbum('a4', 'Artist 3', 'Ambient'),
      makeAlbum('a5', 'Artist 4', 'Rock'),
    ];
    const curator = {
      curate: vi.fn(async () => ({ selectedIds: ['a2', 'a3', 'a1', 'a4'], usedModel: true })),
    };

    const { albums, aiCurated } = await curateDailyDiscoveryAlbums({
      candidates,
      profile,
      memory: { seenAlbumIds: {}, seenSongIds: {} },
      count: 3,
      curator,
      rng: () => 0.5,
    });

    expect(aiCurated).toBe(true);
    expect(curator.curate).toHaveBeenCalledTimes(1);
    expect(albums.map(a => a.id)).toEqual(['a2', 'a1', 'a4']);
  });

  it('builds 5 distinct mixes with cross-mix dedup, skip exclusion, and adjacent-artist separation', async () => {
    const now = Date.now();
    const skipped = makeSong('skip-me', 'Bad Artist', 'Electronic');
    const pool: ISong[] = [
      skipped,
      ...Array.from({ length: 40 }, (_, i) =>
        makeSong(`e-${i}`, `Artist ${i % 15}`, i % 3 === 0 ? 'Electronic' : i % 3 === 1 ? 'Jazz' : 'Rock', {
          year: i % 4 === 0 ? 2005 : 2022,
          playCount: i % 5 === 0 ? 10 : 0,
          track: (i % 9) + 1,
        }),
      ),
    ];

    const profile = buildTasteProfile({
      listeningEvents: [
        {
          id: 'sk1',
          profile: 'p',
          song: skipped,
          at: now - 86400_000,
          listened: 5,
          qualified: false,
          completed: false,
          skipped: true,
        },
      ],
      starredSongs: [pool[1], pool[4]],
      now,
    });

    const mixes = await buildGeneratedPlaylists({
      libraryPool: pool,
      similarSongs: pool.slice(1, 15),
      starredSongs: [pool[1], pool[4]],
      mostPlayed: pool.filter(s => (s.playCount || 0) > 0),
      oldiesPool: pool.filter(s => (s.year || 2022) <= 2010),
      freshPool: pool.filter(s => (s.year || 2022) >= 2020),
      profile,
      memory: { seenAlbumIds: {}, seenSongIds: {} },
      mixSize: 6,
      now,
      rng: () => 0.4,
    });

    expect(mixes).toHaveLength(5);
    expect(mixes.map(m => m.mixKind)).toEqual([
      'daily-discovery',
      'deep-cuts',
      'sonic-horizons',
      'flow-state',
      'time-capsule',
    ]);

    const allIds = mixes.flatMap(m => (m.songs || []).map(s => s.id));
    expect(allIds).not.toContain('skip-me');
    // With 40 songs and 5 * 6 = 30 slots, every track across all 5 mixes should be unique!
    expect(new Set(allIds).size).toBe(allIds.length);

    for (const mix of mixes) {
      const songs = mix.songs || [];
      for (let i = 1; i < songs.length; i++) {
        expect(songs[i].artist).not.toBe(songs[i - 1].artist);
      }
    }
  });

  it('separateAdjacentArtists breaks consecutive duplicates', () => {
    const ordered = separateAdjacentArtists([
      makeSong('1', 'Same', 'Pop'),
      makeSong('2', 'Same', 'Pop'),
      makeSong('3', 'Other', 'Pop'),
    ]);
    expect(ordered.map(s => s.artist)).toEqual(['Same', 'Other', 'Same']);
  });

  it('parseLocalCuration strictly filters hallucinated IDs', () => {
    const valid = parseLocalCuration(
      { choices: [{ message: { content: JSON.stringify({ selectedIds: ['id-2', 'fake-id', 'id-1', 'id-2'] }) } }] },
      ['id-1', 'id-2', 'id-3'],
      3,
    );
    expect(valid).toEqual(['id-2', 'id-1']);
  });
});
