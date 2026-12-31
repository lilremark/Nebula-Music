import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SubsonicService } from './subsonicService';
import { db } from './db';
import type { SubsonicTransport } from './subsonicTransport';
import type { SubsonicCredentials } from '../types';

const makeTransport = () => {
  const resolveMediaUrl = vi.fn((u: string) => u);
  const fetchJson = vi.fn(async () => ({ status: 200, statusText: '', ok: true, body: {} }));
  return { resolveMediaUrl, fetchJson } as unknown as SubsonicTransport;
};

const creds: SubsonicCredentials = {
  serverUrl: 'https://music.example',
  username: 'user',
  token: 'tok',
  salt: 'salt',
};

afterEach(() => { vi.unstubAllGlobals(); });

beforeEach(() => {
  const crypto = globalThis.crypto as Crypto;
  vi.stubGlobal('window', { crypto });
});

describe('SubsonicService', () => {
  it('hashPassword returns a 32-hex salt and an md5 token', () => {
    const { token, salt } = SubsonicService.hashPassword('secret');
    expect(salt).toMatch(/^[0-9a-f]{32}$/);
    expect(token).toMatch(/^[0-9a-f]{32}$/);
  });

  it('in demo mode getStreamUrl returns a sampled pixabay URL and caches it', () => {
    const svc = new SubsonicService(null);
    const t = makeTransport();
    svc.setTransport(t);
    const first = svc.getStreamUrl('abc123');
    expect(first).toMatch(/^https:\/\/cdn\.pixabay\.com/);
    expect(t.resolveMediaUrl).toHaveBeenCalledTimes(1);
    const second = svc.getStreamUrl('abc123');
    expect(second).toBe(first);
    expect(t.resolveMediaUrl).toHaveBeenCalledTimes(1); // cached
  });

  it('with real credentials getStreamUrl builds a stream.view URL and caches', () => {
    const svc = new SubsonicService(null);
    const t = makeTransport();
    svc.setTransport(t);
    svc.setCredentials(creds);
    const url = svc.getStreamUrl('song-1', 'm4a');
    expect(url).toContain('/rest/stream.view');
    expect(url).toContain('id=song-1');
    expect(url).toContain('u=user');
    expect(url).toContain('t=tok');
    expect(url).toContain('s=salt');
    expect(url).toContain('format=mp3'); // m4a forced to mp3
    expect(svc.getStreamUrl('song-1', 'm4a')).toBe(url); // cached
  });

  it('forces a flac transcode for alac/aif/wav prefixes', () => {
    const svc = new SubsonicService(null);
    const t = makeTransport();
    svc.setTransport(t);
    svc.setCredentials(creds);
    expect(svc.getStreamUrl('x', 'alac')).toContain('format=flac');
  });

  it('getCoverArtUrl passes through absolute http ids and falls back to a placeholder in demo', () => {
    const svc = new SubsonicService(null);
    const t = makeTransport();
    svc.setTransport(t);
    expect(svc.getCoverArtUrl('https://cdn.example/a.jpg')).toBe('https://cdn.example/a.jpg');
    expect(svc.getCoverArtUrl('')).toBe('https://picsum.photos/300/300?grayscale');
  });

  it('getCoverArtUrl returns empty string for blank ids in real mode and resolves server-relative paths', () => {
    const svc = new SubsonicService(creds);
    const t = makeTransport();
    t.resolveMediaUrl = vi.fn((u: string) => `proxied:${u}`);
    svc.setTransport(t);
    expect(svc.getCoverArtUrl('')).toBe('');
    expect(svc.getCoverArtUrl('/share/img/cover.png')).toBe('proxied:https://music.example/share/img/cover.png');
  });

  it('getArtistInfo resolves relative URLs through transport and rejects Last.fm star placeholders', async () => {
    vi.spyOn(db, 'getCachedResponse').mockResolvedValue(null);
    vi.spyOn(db, 'cacheResponse').mockResolvedValue(undefined);
    const svc = new SubsonicService({ ...creds, serverUrl: 'http://lan.local:4533' });
    const t = makeTransport();
    t.resolveMediaUrl = vi.fn((u: string) => u.startsWith('http://') ? `app://nebula/proxy?u=${encodeURIComponent(u)}` : u);
    t.fetchJson = vi.fn(async () => ({
      status: 200,
      statusText: 'OK',
      ok: true,
      body: {
        'subsonic-response': {
          status: 'ok',
          artistInfo2: {
            biography: 'Test bio',
            largeImageUrl: 'https://lastfm.freetls.fastly.net/i/u/300x300/2a96cbd8b46e442fc41c2b86b821562f.png',
            mediumImageUrl: '/artist-art/123.jpg',
          },
        },
      },
    }));
    svc.setTransport(t);
    const info = await svc.getArtistInfo('ar-1', 'Artist One');
    expect(info.bio).toBe('Test bio');
    expect(info.image).toBe(`app://nebula/proxy?u=${encodeURIComponent('http://lan.local:4533/artist-art/123.jpg')}`);
  });

  it('getPing returns false when the request throws', async () => {
    const svc = new SubsonicService(creds);
    const t = makeTransport();
    t.fetchJson = vi.fn(async () => { throw new Error('nope'); });
    svc.setTransport(t);
    expect(await svc.getPing()).toBe(false);
  });

  it('createServerPlaylist sends repeated songId params and batches >50 tracks with updatePlaylist', async () => {
    const svc = new SubsonicService(creds);
    const t = makeTransport();
    const calls: string[] = [];
    t.fetchJson = vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes('createPlaylist.view')) {
        return { status: 200, statusText: 'OK', ok: true, body: { 'subsonic-response': { status: 'ok', playlist: { id: 'pl-99', name: 'Imported' } } } };
      }
      if (url.includes('updatePlaylist.view')) {
        return { status: 200, statusText: 'OK', ok: true, body: { 'subsonic-response': { status: 'ok' } } };
      }
      return {
        status: 200,
        statusText: 'OK',
        ok: true,
        body: { 'subsonic-response': { status: 'ok', playlist: { id: 'pl-99', name: 'Imported', songCount: 55, duration: 1000, entry: [] } } },
      };
    });
    svc.setTransport(t);

    const ids = Array.from({ length: 55 }, (_, i) => `s-${i}`);
    const created = await svc.createServerPlaylist('Imported', ids);
    expect(created?.id).toBe('pl-99');
    expect(calls[0]).toContain('createPlaylist.view');
    expect(calls[0]).toContain('songId=s-0');
    expect(calls[0]).toContain('songId=s-49');
    expect(calls[1]).toContain('updatePlaylist.view');
    expect(calls[1]).toContain('playlistId=pl-99');
    expect(calls[1]).toContain('songIdToAdd=s-50');
    expect(calls[1]).toContain('songIdToAdd=s-54');
  });
});
