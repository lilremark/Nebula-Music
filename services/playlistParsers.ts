export interface ExternalPlaylistTrack {
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
  isrc?: string;
}

export interface ParsedExternalPlaylist {
  name: string;
  source: 'spotify' | 'apple-music' | 'm3u' | 'jspf' | 'text';
  tracks: ExternalPlaylistTrack[];
}

export const parseSpotifyPlaylistUrl = (rawUrl: string): { playlistId: string; embedUrl: string } | null => {
  const trimmed = rawUrl.trim();
  const uriMatch = trimmed.match(/^spotify:playlist:([A-Za-z0-9]{10,40})$/i);
  if (uriMatch) {
    return {
      playlistId: uriMatch[1],
      embedUrl: `https://open.spotify.com/embed/playlist/${uriMatch[1]}`,
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname !== 'open.spotify.com' && parsed.hostname !== 'play.spotify.com') return null;
    const match = parsed.pathname.match(/\/(?:embed\/)?playlist\/([A-Za-z0-9]{10,40})/i);
    if (!match) return null;
    return {
      playlistId: match[1],
      embedUrl: `https://open.spotify.com/embed/playlist/${match[1]}`,
    };
  } catch {
    return null;
  }
};

export const isAppleMusicPlaylistUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:'
      && (parsed.hostname === 'music.apple.com' || parsed.hostname === 'embed.music.apple.com')
      && /\/playlist\//i.test(parsed.pathname);
  } catch {
    return false;
  }
};

const decodeHtmlEntities = (value: string): string =>
  value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&nbsp;/g, ' ');

const parseDurationToSec = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value > 10_000 ? Math.round(value / 1000) : Math.round(value);
  }
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  // ISO 8601 duration: PT3M42S
  const iso = trimmed.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (iso) {
    const h = Number(iso[1] || 0);
    const m = Number(iso[2] || 0);
    const s = Number(iso[3] || 0);
    const total = h * 3600 + m * 60 + s;
    return total > 0 ? total : undefined;
  }
  // mm:ss or hh:mm:ss
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').map(Number);
    if (parts.every(n => Number.isFinite(n))) {
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }
  const asNum = Number(trimmed);
  if (Number.isFinite(asNum) && asNum > 0) {
    return asNum > 10_000 ? Math.round(asNum / 1000) : Math.round(asNum);
  }
  return undefined;
};

/** Parses Spotify embed/public playlist HTML (`__NEXT_DATA__` or JSON-LD). */
export const parseSpotifyHtml = (html: string): ParsedExternalPlaylist | null => {
  const nextDataMatch = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (nextDataMatch) {
    try {
      const json = JSON.parse(nextDataMatch[1]);
      const entity = json?.props?.pageProps?.state?.data?.entity;
      const trackList = Array.isArray(entity?.trackList) ? entity.trackList : [];
      const tracks: ExternalPlaylistTrack[] = trackList
        .map((item: any) => ({
          title: String(item?.title || item?.name || '').trim(),
          artist: String(item?.subtitle || item?.artist || '').replace(/\u00a0/g, ' ').trim(),
          durationSec: parseDurationToSec(item?.duration),
        }))
        .filter((t: ExternalPlaylistTrack) => Boolean(t.title && t.artist));
      if (tracks.length > 0) {
        return {
          name: String(entity?.name || entity?.title || 'Spotify Playlist').trim(),
          source: 'spotify',
          tracks,
        };
      }
    } catch {
      // Fall through to alternate script patterns.
    }
  }

  // Fallback: OpenGraph / meta title + JSON-LD tracks
  const ldMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) {
    try {
      const data = JSON.parse(m[1]);
      const rawTracks = Array.isArray(data?.track) ? data.track : [];
      const tracks: ExternalPlaylistTrack[] = rawTracks
        .map((item: any) => ({
          title: String(item?.name || '').trim(),
          artist: String(
            Array.isArray(item?.byArtist)
              ? item.byArtist.map((a: any) => a?.name).filter(Boolean).join(', ')
              : (item?.byArtist?.name || ''),
          ).trim(),
          album: typeof item?.inAlbum?.name === 'string' ? item.inAlbum.name.trim() : undefined,
          durationSec: parseDurationToSec(item?.duration),
        }))
        .filter((t: ExternalPlaylistTrack) => Boolean(t.title && t.artist));
      if (tracks.length > 0) {
        return {
          name: String(data?.name || 'Spotify Playlist').trim(),
          source: 'spotify',
          tracks,
        };
      }
    } catch {
      // Continue.
    }
  }

  return null;
};

const collectAppleMusicTracksDeep = (node: unknown, out: ExternalPlaylistTrack[], depth = 0): void => {
  if (!node || depth > 14) return;
  if (Array.isArray(node)) {
    for (const item of node) collectAppleMusicTracksDeep(item, out, depth + 1);
    return;
  }
  if (typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  // Apple Music serialized-server-data track lockups have `title` + `subtitleLinks` or `artistName` + `duration`
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const artistName = typeof obj.artistName === 'string'
    ? obj.artistName.trim()
    : Array.isArray(obj.subtitleLinks)
      ? obj.subtitleLinks
          .map((l: any) => (typeof l?.title === 'string' ? l.title.trim() : ''))
          .filter(Boolean)
          .join(', ')
      : '';
  const isTrackLike = (
    obj.contentDescriptor && typeof obj.contentDescriptor === 'object'
    && (obj.contentDescriptor as Record<string, unknown>).kind === 'song'
  ) || (typeof obj.duration === 'number' && obj.duration > 5000 && Boolean(title) && Boolean(artistName))
    || (obj.type === 'songs' && obj.attributes && typeof obj.attributes === 'object');

  if (obj.type === 'songs' && obj.attributes && typeof obj.attributes === 'object') {
    const attr = obj.attributes as Record<string, unknown>;
    const t = typeof attr.name === 'string' ? attr.name.trim() : '';
    const a = typeof attr.artistName === 'string' ? attr.artistName.trim() : '';
    if (t && a) {
      out.push({
        title: t,
        artist: a,
        album: typeof attr.albumName === 'string' ? attr.albumName.trim() : undefined,
        durationSec: parseDurationToSec(attr.durationInMillis),
        isrc: typeof attr.isrc === 'string' ? attr.isrc.trim() : undefined,
      });
      return;
    }
  } else if (isTrackLike && title && artistName) {
    const album = typeof obj.tertiaryLinks === 'object' && Array.isArray(obj.tertiaryLinks)
      ? String((obj.tertiaryLinks[0] as any)?.title || '').trim() || undefined
      : typeof obj.albumName === 'string'
        ? obj.albumName.trim()
        : undefined;
    out.push({
      title,
      artist: artistName,
      album,
      durationSec: parseDurationToSec(obj.duration),
    });
    return;
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') collectAppleMusicTracksDeep(val, out, depth + 1);
  }
};

/** Parses public Apple Music playlist HTML (`serialized-server-data` or JSON-LD). */
export const parseAppleMusicHtml = (html: string): ParsedExternalPlaylist | null => {
  const titleMatch = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)
    || html.match(/<title>([^<]+)<\/title>/i);
  const rawPageTitle = titleMatch
    ? decodeHtmlEntities(titleMatch[1]).replace(/\s+[-–—]\s+Apple Music.*$/i, '').replace(/\s+on Apple Music.*$/i, '').trim()
    : 'Apple Music Playlist';

  const ssrMatch = html.match(/<script[^>]*id=["']serialized-server-data["'][^>]*>([\s\S]*?)<\/script>/i);
  if (ssrMatch) {
    try {
      const data = JSON.parse(ssrMatch[1]);
      const found: ExternalPlaylistTrack[] = [];
      collectAppleMusicTracksDeep(data, found);
      // Deduplicate identical consecutive/exact entries from duplicate SSR sections.
      const seen = new Set<string>();
      const unique = found.filter(t => {
        const key = `${t.title.toLowerCase()}::${t.artist.toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (unique.length > 0) {
        return {
          name: rawPageTitle || 'Apple Music Playlist',
          source: 'apple-music',
          tracks: unique,
        };
      }
    } catch {
      // Fall through to JSON-LD.
    }
  }

  const ldMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) {
    try {
      const data = JSON.parse(m[1]);
      const rawTracks = Array.isArray(data?.track) ? data.track : [];
      const tracks: ExternalPlaylistTrack[] = rawTracks
        .map((item: any) => ({
          title: String(item?.name || '').trim(),
          artist: String(
            Array.isArray(item?.byArtist)
              ? item.byArtist.map((a: any) => a?.name).filter(Boolean).join(', ')
              : (item?.byArtist?.name || ''),
          ).trim(),
          album: typeof item?.inAlbum?.name === 'string' ? item.inAlbum.name.trim() : undefined,
          durationSec: parseDurationToSec(item?.duration),
        }))
        .filter((t: ExternalPlaylistTrack) => Boolean(t.title && t.artist));
      if (tracks.length > 0) {
        return {
          name: String(data?.name || rawPageTitle || 'Apple Music Playlist').trim(),
          source: 'apple-music',
          tracks,
        };
      }
    } catch {
      // Continue.
    }
  }

  return null;
};

/** RFC-4180 CSV parser supporting quoted fields, escaped quotes, and commas inside quotes. */
export const parseCsvRows = (input: string, delimiter = ','): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const clean = input.replace(/^\uFEFF/, '');

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some(c => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some(c => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some(c => c.trim().length > 0)) rows.push(row);
  return rows;
};

const stripExtension = (fileName?: string): string =>
  (fileName || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();

export const parseDelimitedPlaylist = (
  content: string,
  fileName?: string,
): ParsedExternalPlaylist | null => {
  const firstLine = content.replace(/^\uFEFF/, '').split(/\r?\n/)[0] || '';
  const isTsv = firstLine.includes('\t') && !firstLine.includes('","');
  const rows = parseCsvRows(content, isTsv ? '\t' : ',');
  if (rows.length < 2) return null;

  const headers = rows[0].map(h => h.trim().toLowerCase());
  const findCol = (patterns: RegExp[]) => headers.findIndex(h => patterns.some(p => p.test(h)));

  const titleCol = findCol([/^track\s*name$/, /^song\s*name$/, /^title$/, /^name$/]);
  const artistCol = findCol([/^artist\s*name(\(s\)|s)?$/, /^artists?$/, /^creator$/]);
  const albumCol = findCol([/^album\s*name$/, /^album$/, /^release$/]);
  const durationCol = findCol([/^duration(\s*\(ms\))?$/, /^time$/, /^length$/]);
  const isrcCol = findCol([/^isrc$/]);

  if (titleCol < 0 || artistCol < 0) return null;

  const tracks: ExternalPlaylistTrack[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = (r[titleCol] || '').trim();
    const artist = (r[artistCol] || '').replace(/\s*;\s*/g, ', ').trim();
    if (!title || !artist) continue;
    tracks.push({
      title,
      artist,
      album: albumCol >= 0 ? (r[albumCol] || '').trim() || undefined : undefined,
      durationSec: durationCol >= 0 ? parseDurationToSec(r[durationCol]) : undefined,
      isrc: isrcCol >= 0 ? (r[isrcCol] || '').trim() || undefined : undefined,
    });
  }
  if (tracks.length === 0) return null;

  return {
    name: stripExtension(fileName) || (isTsv ? 'Apple Music Playlist' : 'Imported Playlist'),
    source: isTsv ? 'apple-music' : 'spotify',
    tracks,
  };
};

export const parseJsonPlaylists = (content: string, fileName?: string): ParsedExternalPlaylist[] => {
  try {
    const data = JSON.parse(content);
    const results: ParsedExternalPlaylist[] = [];

    // 1. Spotify Privacy Export (`Playlist1.json`): { playlists: [{ name, items: [{ track: { trackName, artistName, albumName } }] }] }
    if (Array.isArray(data?.playlists)) {
      for (const pl of data.playlists) {
        const items = Array.isArray(pl?.items) ? pl.items : Array.isArray(pl?.tracks) ? pl.tracks : [];
        const tracks: ExternalPlaylistTrack[] = items
          .map((entry: any) => {
            const t = entry?.track || entry;
            return {
              title: String(t?.trackName || t?.title || t?.name || '').trim(),
              artist: String(t?.artistName || t?.artist || t?.creator || '').trim(),
              album: typeof (t?.albumName || t?.album) === 'string' ? String(t.albumName || t.album).trim() : undefined,
              durationSec: parseDurationToSec(t?.duration_ms ?? t?.duration),
            };
          })
          .filter((t: ExternalPlaylistTrack) => Boolean(t.title && t.artist));
        if (tracks.length > 0) {
          results.push({
            name: String(pl?.name || pl?.title || 'Spotify Playlist').trim(),
            source: 'spotify',
            tracks,
          });
        }
      }
      if (results.length > 0) return results;
    }

    // 2. ListenBrainz / JSPF format: { playlist: { title, track: [...] } }
    if (data?.playlist && Array.isArray(data.playlist.track)) {
      const tracks: ExternalPlaylistTrack[] = data.playlist.track
        .map((t: any) => ({
          title: String(t?.title || '').trim(),
          artist: String(t?.creator || t?.artist || '').trim(),
          album: typeof t?.album === 'string' ? t.album.trim() : undefined,
          durationSec: parseDurationToSec(t?.duration),
        }))
        .filter((t: ExternalPlaylistTrack) => Boolean(t.title && t.artist));
      if (tracks.length > 0) {
        return [{
          name: String(data.playlist.title || stripExtension(fileName) || 'JSPF Playlist').trim(),
          source: 'jspf',
          tracks,
        }];
      }
    }

    // 3. Generic array of tracks or { name, tracks: [...] }
    const rawList = Array.isArray(data) ? data : Array.isArray(data?.tracks) ? data.tracks : [];
    const tracks: ExternalPlaylistTrack[] = rawList
      .map((entry: any) => {
        const t = entry?.track || entry;
        return {
          title: String(t?.trackName || t?.title || t?.name || '').trim(),
          artist: String(
            t?.artistName || t?.artist || t?.creator
            || (Array.isArray(t?.artists) ? t.artists.map((a: any) => a?.name || a).join(', ') : ''),
          ).trim(),
          album: typeof (t?.albumName || t?.album?.name || t?.album) === 'string'
            ? String(t?.albumName || t?.album?.name || t?.album).trim()
            : undefined,
          durationSec: parseDurationToSec(t?.duration_ms ?? t?.duration),
        };
      })
      .filter((t: ExternalPlaylistTrack) => Boolean(t.title && t.artist));

    if (tracks.length > 0) {
      return [{
        name: String(data?.name || data?.title || stripExtension(fileName) || 'Imported Playlist').trim(),
        source: 'spotify',
        tracks,
      }];
    }
    return [];
  } catch {
    return [];
  }
};

/** Parses Apple Music / iTunes exported XML plist files. */
export const parseAppleMusicXml = (xml: string, fileName?: string): ParsedExternalPlaylist[] => {
  if (!/<plist\b/i.test(xml)) return [];

  const tracksIdx = xml.search(/<key>Tracks<\/key>/i);
  const playlistsIdx = xml.search(/<key>Playlists<\/key>/i);
  const tracksChunk = tracksIdx >= 0
    ? xml.slice(tracksIdx, playlistsIdx > tracksIdx ? playlistsIdx : undefined)
    : xml;
  const trackMap = new Map<string, ExternalPlaylistTrack>();

  const entryRegex = /<key>(\d+)<\/key>\s*<dict>([\s\S]*?)<\/dict>/gi;
  let entryMatch: RegExpExecArray | null;
  while ((entryMatch = entryRegex.exec(tracksChunk)) !== null) {
    const id = entryMatch[1];
    const body = entryMatch[2];
    const readField = (key: string) => {
      const m = body.match(new RegExp(`<key>${key}</key>\\s*<(?:string|integer)>([^<]*)</(?:string|integer)>`, 'i'));
      return m ? decodeHtmlEntities(m[1]).trim() : '';
    };
    const title = readField('Name');
    const artist = readField('Artist') || readField('Album Artist');
    if (title && artist) {
      trackMap.set(id, {
        title,
        artist,
        album: readField('Album') || undefined,
        durationSec: parseDurationToSec(readField('Total Time')),
      });
    }
  }

  const playlists: ParsedExternalPlaylist[] = [];
  if (playlistsIdx >= 0 && trackMap.size > 0) {
    const playlistsChunk = xml.slice(playlistsIdx);
    const plRegex = /<dict>([\s\S]*?)<key>Playlist Items<\/key>\s*<array>([\s\S]*?)<\/array>\s*<\/dict>/gi;
    let plMatch: RegExpExecArray | null;
    while ((plMatch = plRegex.exec(playlistsChunk)) !== null) {
      const header = plMatch[1];
      const itemsXml = plMatch[2];
      const nameMatch = header.match(/<key>Name<\/key>\s*<string>([^<]+)<\/string>/i);
      const name = nameMatch ? decodeHtmlEntities(nameMatch[1]).trim() : 'Apple Music Playlist';
      const ids = Array.from(itemsXml.matchAll(/<key>Track ID<\/key>\s*<integer>(\d+)<\/integer>/gi)).map(m => m[1]);
      const tracks = ids.map(id => trackMap.get(id)).filter((t): t is ExternalPlaylistTrack => Boolean(t));
      if (tracks.length > 0) {
        playlists.push({ name, source: 'apple-music', tracks });
      }
    }
  }

  if (playlists.length > 0) return playlists;
  if (trackMap.size > 0) {
    return [{
      name: stripExtension(fileName) || 'Apple Music Playlist',
      source: 'apple-music',
      tracks: Array.from(trackMap.values()),
    }];
  }
  return [];
};

export const parseM3uPlaylist = (content: string, fileName?: string): ParsedExternalPlaylist | null => {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  let name = stripExtension(fileName) || 'Imported M3U Playlist';
  const tracks: ExternalPlaylistTrack[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#PLAYLIST:')) {
      const parsedName = line.slice('#PLAYLIST:'.length).trim();
      if (parsedName) name = parsedName;
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      const rest = line.slice('#EXTINF:'.length);
      const comma = rest.indexOf(',');
      if (comma < 0) continue;
      const dur = Number(rest.slice(0, comma).trim());
      const label = rest.slice(comma + 1).trim();
      const dashMatch = label.match(/^(.+?)\s+[-–—]\s+(.+)$/);
      if (dashMatch) {
        tracks.push({
          artist: dashMatch[1].trim(),
          title: dashMatch[2].trim(),
          durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur) : undefined,
        });
      }
    }
  }

  return tracks.length > 0 ? { name, source: 'm3u', tracks } : null;
};

export const parsePlainTextTracklist = (content: string, defaultName = 'Imported Playlist'): ParsedExternalPlaylist | null => {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  const tracks: ExternalPlaylistTrack[] = [];

  for (const rawLine of lines) {
    const cleaned = rawLine.trim().replace(/^\d+[.)]\s+/, '').trim();
    if (!cleaned || cleaned.startsWith('#')) continue;

    // Tab-separated `Title\tArtist` or `Artist\tTitle`
    if (cleaned.includes('\t')) {
      const parts = cleaned.split('\t').map(p => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        tracks.push({ title: parts[0], artist: parts[1], album: parts[2] });
        continue;
      }
    }

    // `Artist - Title` (most common copy-paste format)
    const dashMatch = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (dashMatch) {
      tracks.push({ artist: dashMatch[1].trim(), title: dashMatch[2].trim() });
      continue;
    }

    // `Title by Artist`
    const byMatch = cleaned.match(/^(.+?)\s+by\s+(.+)$/i);
    if (byMatch) {
      tracks.push({ title: byMatch[1].trim(), artist: byMatch[2].trim() });
    }
  }

  return tracks.length > 0 ? { name: defaultName, source: 'text', tracks } : null;
};

/** Auto-detects file format (Spotify CSV/JSON, Apple Music XML/TSV, M3U/M3U8, JSPF, plain text). */
export const parsePlaylistFile = (content: string, fileName?: string): ParsedExternalPlaylist[] => {
  const trimmed = content.trim();
  if (!trimmed) return [];
  const lower = (fileName || '').toLowerCase();

  if (lower.endsWith('.xml') || trimmed.startsWith('<?xml') || trimmed.includes('<plist')) {
    const xmlPlaylists = parseAppleMusicXml(trimmed, fileName);
    if (xmlPlaylists.length > 0) return xmlPlaylists;
  }

  if (lower.endsWith('.json') || lower.endsWith('.jspf') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const jsonPlaylists = parseJsonPlaylists(trimmed, fileName);
    if (jsonPlaylists.length > 0) return jsonPlaylists;
  }

  if (lower.endsWith('.m3u') || lower.endsWith('.m3u8') || trimmed.startsWith('#EXTM3U')) {
    const m3u = parseM3uPlaylist(trimmed, fileName);
    if (m3u) return [m3u];
  }

  const delimited = parseDelimitedPlaylist(trimmed, fileName);
  if (delimited) return [delimited];

  const plain = parsePlainTextTracklist(trimmed, stripExtension(fileName) || 'Imported Playlist');
  return plain ? [plain] : [];
};
