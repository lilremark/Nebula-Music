import { describe, expect, it } from 'vitest';
import {
  isAppleMusicPlaylistUrl,
  parseAppleMusicHtml,
  parseAppleMusicXml,
  parsePlaylistFile,
  parseSpotifyHtml,
  parseSpotifyPlaylistUrl,
} from './playlistParsers';

describe('playlistParsers', () => {
  it('parses Spotify playlist URLs and URIs into embed URLs', () => {
    expect(parseSpotifyPlaylistUrl('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc')).toEqual({
      playlistId: '37i9dQZF1DXcBWIGoYBM5M',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M',
    });
    expect(parseSpotifyPlaylistUrl('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M')?.playlistId).toBe('37i9dQZF1DXcBWIGoYBM5M');
    expect(parseSpotifyPlaylistUrl('https://evil.example/playlist/123456789012')).toBeNull();
  });

  it('validates Apple Music playlist URLs', () => {
    expect(isAppleMusicPlaylistUrl('https://music.apple.com/us/playlist/chill-mix/pl.u-12345')).toBe(true);
    expect(isAppleMusicPlaylistUrl('https://music.apple.com/us/album/12345')).toBe(false);
    expect(isAppleMusicPlaylistUrl('http://music.apple.com/us/playlist/chill/pl.1')).toBe(false);
  });

  it('parses Spotify embed HTML __NEXT_DATA__', () => {
    const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
      props: {
        pageProps: {
          state: {
            data: {
              entity: {
                name: 'Late Night Drive',
                trackList: [
                  { title: 'Nightcall', subtitle: 'Kavinsky', duration: 258000 },
                  { title: 'Midnight City', subtitle: 'M83', duration: 243000 },
                ],
              },
            },
          },
        },
      },
    })}</script></body></html>`;

    const parsed = parseSpotifyHtml(html);
    expect(parsed).toEqual({
      name: 'Late Night Drive',
      source: 'spotify',
      tracks: [
        { title: 'Nightcall', artist: 'Kavinsky', durationSec: 258 },
        { title: 'Midnight City', artist: 'M83', durationSec: 243 },
      ],
    });
  });

  it('parses Apple Music public HTML serialized-server-data', () => {
    const html = `<html><head><meta property="og:title" content="Synth Essentials on Apple Music" /></head><body>
      <script id="serialized-server-data" type="application/json">${JSON.stringify([
        {
          data: {
            sections: [{
              items: [
                {
                  title: 'Resonance',
                  artistName: 'HOME',
                  albumName: 'Odyssey',
                  duration: 212000,
                },
              ],
            }],
          },
        },
      ])}</script></body></html>`;

    const parsed = parseAppleMusicHtml(html);
    expect(parsed).toEqual({
      name: 'Synth Essentials',
      source: 'apple-music',
      tracks: [{ title: 'Resonance', artist: 'HOME', album: 'Odyssey', durationSec: 212 }],
    });
  });

  it('parses Exportify Spotify CSV with quoted commas', () => {
    const csv = [
      'Track URI,Track Name,Artist Name(s),Album Name,Duration (ms),ISRC',
      'spotify:track:1,"Hello, World","Daft Punk; Pharrell","Random Access Memories",240000,US123',
    ].join('\n');

    const playlists = parsePlaylistFile(csv, 'My_Favorites.csv');
    expect(playlists).toHaveLength(1);
    expect(playlists[0].name).toBe('My Favorites');
    expect(playlists[0].tracks[0]).toEqual({
      title: 'Hello, World',
      artist: 'Daft Punk, Pharrell',
      album: 'Random Access Memories',
      durationSec: 240,
      isrc: 'US123',
    });
  });

  it('parses Spotify Privacy JSON with multiple playlists', () => {
    const json = JSON.stringify({
      playlists: [
        {
          name: 'Gym Mix',
          items: [{ track: { trackName: 'Harder Better', artistName: 'Daft Punk', albumName: 'Discovery' } }],
        },
        {
          name: 'Chill Mix',
          items: [{ track: { trackName: 'Teardrop', artistName: 'Massive Attack', albumName: 'Mezzanine' } }],
        },
      ],
    });
    const playlists = parsePlaylistFile(json, 'Playlist1.json');
    expect(playlists.map(p => p.name)).toEqual(['Gym Mix', 'Chill Mix']);
    expect(playlists[1].tracks[0].artist).toBe('Massive Attack');
  });

  it('parses Apple Music XML plist playlists', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>Tracks</key><dict>
    <key>101</key><dict>
      <key>Name</key><string>Windowlicker</string>
      <key>Artist</key><string>Aphex Twin</string>
      <key>Album</key><string>Windowlicker EP</string>
      <key>Total Time</key><integer>367000</integer>
    </dict>
  </dict>
  <key>Playlists</key><array>
    <dict>
      <key>Name</key><string>IDM Gems</string>
      <key>Playlist Items</key><array>
        <dict><key>Track ID</key><integer>101</integer></dict>
      </array>
    </dict>
  </array>
</dict></plist>`;

    const playlists = parseAppleMusicXml(xml);
    expect(playlists).toEqual([{
      name: 'IDM Gems',
      source: 'apple-music',
      tracks: [{ title: 'Windowlicker', artist: 'Aphex Twin', album: 'Windowlicker EP', durationSec: 367 }],
    }]);
  });

  it('parses Apple Music TSV, M3U, and plain text tracklists', () => {
    const tsv = 'Name\tArtist\tAlbum\tTime\nNude\tRadiohead\tIn Rainbows\t255\n';
    expect(parsePlaylistFile(tsv, 'Export.txt')[0].tracks[0]).toEqual({
      title: 'Nude',
      artist: 'Radiohead',
      album: 'In Rainbows',
      durationSec: 255,
    });

    const m3u = '#EXTM3U\n#PLAYLIST:Roadtrip\n#EXTINF:210,Boards of Canada - Roygbiv\n/music/roygbiv.flac';
    expect(parsePlaylistFile(m3u, 'road.m3u')[0]).toEqual({
      name: 'Roadtrip',
      source: 'm3u',
      tracks: [{ artist: 'Boards of Canada', title: 'Roygbiv', durationSec: 210 }],
    });

    const text = '1. Daft Punk - Veridis Quo\n2. Aphex Twin - Xtal';
    expect(parsePlaylistFile(text)[0].tracks).toHaveLength(2);
  });
});
