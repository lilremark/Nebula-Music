import { describe, expect, it, vi } from 'vitest';
import type { ISong } from '../types';
import {
  matchPlaylistTracks,
  normalizeMatchText,
  scoreTrackCandidate,
} from './playlistMatcher';

const library: ISong[] = [
  { id: 's1', title: 'Instant Crush', artist: 'Daft Punk', album: 'Random Access Memories', duration: 337 },
  { id: 's2', title: 'Midnight City', artist: 'M83', album: "Hurry Up, We're Dreaming", duration: 243 },
  { id: 's3', title: 'Midnight City (Eric Prydz Private Remix)', artist: 'M83', album: 'Midnight City Remixes', duration: 360 },
  { id: 's4', title: 'Paranoid Android', artist: 'Radiohead', album: 'OK Computer', duration: 387 },
];

describe('playlistMatcher', () => {
  it('normalizes remaster, featured, diacritic, and punctuation variants', () => {
    expect(normalizeMatchText('Instant Crush (feat. Julian Casablancas) - 2013 Remaster')).toBe('instant crush');
    expect(normalizeMatchText('Café del Mar [Deluxe Edition]')).toBe('cafe del mar');
  });

  it('prefers the original track over a longer remix when duration matches', () => {
    const ext = { title: 'Midnight City', artist: 'M83', album: "Hurry Up, We're Dreaming", durationSec: 244 };
    const origScore = scoreTrackCandidate(ext, library[1]);
    const remixScore = scoreTrackCandidate(ext, library[2]);
    expect(origScore).toBeGreaterThan(remixScore);
    expect(origScore).toBeGreaterThanOrEqual(0.9);
  });

  it('matches tracks across multi-pass queries and reports unmatched songs cleanly', async () => {
    const searchSongs = vi.fn(async (query: string) => {
      const q = query.toLowerCase();
      return library.filter(s =>
        s.title.toLowerCase().includes(q)
        || s.artist.toLowerCase().includes(q)
        || `${s.title} ${s.artist}`.toLowerCase().includes(q),
      );
    });
    const onProgress = vi.fn();

    const matches = await matchPlaylistTracks({
      tracks: [
        { title: 'Instant Crush (feat. Julian Casablancas)', artist: 'Daft Punk, Julian Casablancas', durationSec: 337 },
        { title: 'Nonexistent Song', artist: 'Unknown Band', durationSec: 180 },
      ],
      searcher: { searchSongs },
      onProgress,
    });

    expect(matches[0].status).toBe('matched');
    expect(matches[0].bestMatch?.id).toBe('s1');
    expect(matches[1].status).toBe('unmatched');
    expect(matches[1].bestMatch).toBeNull();
    expect(onProgress).toHaveBeenCalledWith(2, 2);
  });
});
