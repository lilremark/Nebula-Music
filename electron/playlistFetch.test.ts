import { describe, expect, it, vi } from 'vitest';
import { fetchAllowedPlaylistPage, isAllowedPlaylistFetchUrl } from './playlistFetch';
import type { TrustedFetch } from './trustedFetch';

describe('playlistFetch', () => {
  it('strictly allowlists only HTTPS Spotify and Apple Music playlist URLs', () => {
    expect(isAllowedPlaylistFetchUrl('https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M')).toBe(true);
    expect(isAllowedPlaylistFetchUrl('https://music.apple.com/us/playlist/favorites/pl.u-1234')).toBe(true);
    expect(isAllowedPlaylistFetchUrl('http://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M')).toBe(false);
    expect(isAllowedPlaylistFetchUrl('https://open.spotify.com/user/someone')).toBe(false);
    expect(isAllowedPlaylistFetchUrl('https://127.0.0.1/playlist/123')).toBe(false);
  });

  it('fetches allowed playlist pages and blocks untrusted redirects', async () => {
    const okFetch = vi.fn<TrustedFetch>(async () => new Response('<html>ok</html>', { status: 200 }));
    const res = await fetchAllowedPlaylistPage('https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M', okFetch);
    expect(res.ok).toBe(true);
    expect(res.text).toBe('<html>ok</html>');

    const redirectFetch = vi.fn<TrustedFetch>(
      async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } }),
    );
    const blocked = await fetchAllowedPlaylistPage('https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M', redirectFetch);
    expect(blocked.ok).toBe(false);
    expect(blocked.status).toBe(403);
  });
});
