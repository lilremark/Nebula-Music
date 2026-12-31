/** @vitest-environment jsdom */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ISong } from '../types';
import {
  buildTrackMetadata,
  flushPendingListens,
  getCreatedForPlaylists,
  getListenBrainzPlaylistTracks,
  loadPendingListens,
  normalizeListenBrainzServerUrl,
  resetListenBrainzBackoffForTests,
  submitListen,
  submitNowPlaying,
  validateListenBrainzToken,
} from './listenBrainzService';

const sampleSong: ISong = {
  id: 'song-1',
  title: 'Nightcall',
  artist: 'Kavinsky',
  album: 'OutRun',
  duration: 258,
  track: 3,
  discNumber: 1,
};

beforeEach(() => {
  localStorage.clear();
  resetListenBrainzBackoffForTests();
});

describe('listenBrainzService', () => {
  it('normalizes valid server URLs and rejects invalid ones', () => {
    expect(normalizeListenBrainzServerUrl('https://lb.example.org///')).toBe('https://lb.example.org');
    expect(normalizeListenBrainzServerUrl('not-a-url')).toBe('https://api.listenbrainz.org');
    expect(normalizeListenBrainzServerUrl('javascript:alert(1)')).toBe('https://api.listenbrainz.org');
  });

  it('builds valid ListenBrainz track metadata', () => {
    const meta = buildTrackMetadata(sampleSong);
    expect(meta.artist_name).toBe('Kavinsky');
    expect(meta.track_name).toBe('Nightcall');
    expect(meta.release_name).toBe('OutRun');
    expect(meta.additional_info.duration_ms).toBe(258000);
    expect(meta.additional_info.tracknumber).toBe(3);
  });

  it('validates tokens via /1/validate-token', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ valid: true, user_name: 'nebula_user' }), { status: 200 }));
    const res = await validateListenBrainzToken('secret-tok', 'https://api.listenbrainz.org', fetchMock as unknown as typeof fetch);
    expect(res).toEqual({ valid: true, userName: 'nebula_user', message: 'Token valid.' });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.listenbrainz.org/1/validate-token',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Token secret-tok' }),
      }),
    );
  });

  it('submits playing_now payloads', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 }));
    const ok = await submitNowPlaying(sampleSong, 'tok', 'https://api.listenbrainz.org', fetchMock);
    expect(ok).toBe(true);
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.listen_type).toBe('playing_now');
    expect(body.payload[0].track_metadata.track_name).toBe('Nightcall');
  });

  it('queues listens on offline/5xx error and flushes via import batch', async () => {
    const offlineFetch = vi.fn<typeof fetch>(async () => { throw new Error('offline'); });
    const first = await submitListen(sampleSong, 'tok', 'https://api.listenbrainz.org', 1700000000, offlineFetch);
    expect(first).toEqual({ ok: false, queued: true });
    expect(loadPendingListens()).toHaveLength(1);

    const onlineFetch = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 }));
    const flushed = await flushPendingListens('tok', 'https://api.listenbrainz.org', onlineFetch);
    expect(flushed).toEqual({ flushed: 1, remaining: 0 });
    expect(loadPendingListens()).toHaveLength(0);
    const body = JSON.parse(String(onlineFetch.mock.calls[0]?.[1]?.body));
    expect(body.listen_type).toBe('import');
    expect(body.payload[0].listened_at).toBe(1700000000);
  });

  it('drops HTTP 400 payloads instead of queueing forever', async () => {
    const badFetch = vi.fn(async () => new Response('bad request', { status: 400 }));
    const res = await submitListen(sampleSong, 'tok', 'https://api.listenbrainz.org', 1700000000, badFetch as unknown as typeof fetch);
    expect(res).toEqual({ ok: false, queued: false, status: 400 });
    expect(loadPendingListens()).toHaveLength(0);
  });

  it('parses Created-For playlists and JSPF tracks', async () => {
    const mbid = '12345678-1234-1234-1234-123456789abc';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          playlists: [{
            playlist: {
              identifier: `https://listenbrainz.org/playlist/${mbid}`,
              title: 'Weekly Exploration for nebula_user',
              annotation: '<p>Fresh tracks</p>',
              track: [],
            },
          }],
        }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          playlist: {
            track: [{ title: 'Nightcall', creator: 'Kavinsky', album: 'OutRun', duration: 258000 }],
          },
        }), { status: 200 }),
      );

    const lists = await getCreatedForPlaylists('nebula_user', 'tok', 'https://api.listenbrainz.org', fetchMock as unknown as typeof fetch);
    expect(lists).toHaveLength(1);
    expect(lists[0].mbid).toBe(mbid);
    expect(lists[0].annotation).toBe('Fresh tracks');

    const tracks = await getListenBrainzPlaylistTracks(mbid, 'tok', 'https://api.listenbrainz.org', fetchMock as unknown as typeof fetch);
    expect(tracks).toEqual([{ title: 'Nightcall', artist: 'Kavinsky', album: 'OutRun', durationSec: 258 }]);
  });
});
