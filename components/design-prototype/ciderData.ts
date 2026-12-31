export type CiderConceptId = 'obsidian' | 'atmospheric' | 'console' | 'horizon';

export interface ConceptMeta {
  id: CiderConceptId;
  code: string;
  name: string;
  tagline: string;
  summary: string;
  signatureTouches: string[];
}

export interface ConceptTrack {
  id: string;
  number: number;
  title: string;
  artist: string;
  album: string;
  bpm: number;
  musicalKey: string;
  durationSec: number;
  duration: string;
  format: string;
  bitrate: string;
  liked?: boolean;
  popular?: boolean;
  explicit?: boolean;
}

export interface ConceptAlbum {
  id: string;
  title: string;
  artist: string;
  genre: string;
  year: number;
  formatLabel: string;
  serverLabel: string;
  artDataUri: string;
  artistAvatarUri: string;
  palette: {
    washPrimary: string;
    washSecondary: string;
    washDeep: string;
    accentPill: string;
    accentPillHover: string;
    accentInk: string;
    accentSoft: string;
    accentBorder: string;
    ringGlow: string;
  };
  tracks: ConceptTrack[];
  lyrics: Array<{ time: string; line: string; active?: boolean }>;
  waveform: number[];
}

export const CONCEPTS: ConceptMeta[] = [
  {
    id: 'obsidian',
    code: '01',
    name: 'Obsidian Stage',
    tagline: 'Cider fidelity, tuned for Nebula',
    summary:
      'Closest to Cider’s iconic layout: pitch-obsidian outer chrome, 16px inset stage with lush album-art wash, warm artwork-tinted Play/Shuffle pills, stacked BPM/Key ledger, smoked-glass dock, and right queue drawer.',
    signatureTouches: [
      'Inset 16px stage + top floating chrome',
      'Full-width edge seekbar on smoked-glass dock',
      'Lossless FLAC + BPM/Key tracklist metadata',
      'Subsonic live server pill & AI DJ AutoPlay bar',
    ],
  },
  {
    id: 'atmospheric',
    code: '02',
    name: 'Nebula Atmospheric',
    tagline: 'Waveform dock & tabbed right inspector',
    summary:
      'Lets the artwork’s ambient light kiss the top toolbar and dock bezel while upgrading the dock progress bar to Nebula’s live micro-waveform and turning the right rail into a Queue / Lyrics / AI DJ tabbed inspector.',
    signatureTouches: [
      'Live micro-waveform scrubber inside floating dock',
      'Shadcn Tabs right inspector (Queue · Lyrics · AI DJ)',
      'Tinted acrylic toolbar & subtle artwork rim light',
      'Soft editorial display typography (Manrope)',
    ],
  },
  {
    id: 'console',
    code: '03',
    name: 'Hi-Fi Console',
    tagline: 'Audiophile precision meets Cider ergonomics',
    summary:
      'Combines Cider’s 3-panel flow with Nebula’s hardware-grade precision: crisp 10px radii, restrained monochrome controls with one deliberate artwork accent, live signal-path telemetry in the dock, and a pinned AutoEQ card.',
    signatureTouches: [
      'Architectural 10px framing & razor hairline rules',
      'Signal-path pill (FLAC 24/96 · AutoEQ · WASAPI)',
      'Pinned AutoEQ / output profile card in right rail',
      'High-contrast tabular ledger with animated level bars',
    ],
  },
  {
    id: 'horizon',
    code: '04',
    name: 'Velvet Horizon',
    tagline: 'Warm charcoal & detached dual-capsule dock',
    summary:
      'Trades stark black for warm velvet-charcoal surfaces, casts an ambient cover halo behind the hero sleeve, and splits the floating player into sleek detached capsules so the tracklist breathes underneath.',
    signatureTouches: [
      'Detached dual-capsule floating dock layout',
      'Warm charcoal surfaces & subtle album cover halo',
      'Soft pill-shaped active states in the sidebar',
      'Seamless Album / Home view toggle preview',
    ],
  },
];

const svgToUri = (svg: string) =>
  `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;

const CHROMEO_ART = svgToUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
  <defs>
    <radialGradient id="g1" cx="50%" cy="38%" r="68%">
      <stop offset="0%" stop-color="#d6384b"/>
      <stop offset="48%" stop-color="#6c131d"/>
      <stop offset="100%" stop-color="#19080a"/>
    </radialGradient>
    <linearGradient id="win" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ff6b7c"/>
      <stop offset="55%" stop-color="#a81d30"/>
      <stop offset="100%" stop-color="#430912"/>
    </linearGradient>
    <linearGradient id="desk" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2c1d1f"/>
      <stop offset="100%" stop-color="#100b0c"/>
    </linearGradient>
  </defs>
  <rect width="600" height="600" fill="url(#g1)"/>
  <rect x="148" y="106" width="304" height="224" rx="8" fill="#2c0b10" stroke="#e4576b" stroke-opacity="0.35" stroke-width="3"/>
  <rect x="164" y="122" width="272" height="192" rx="4" fill="url(#win)"/>
  <ellipse cx="300" cy="212" rx="56" ry="74" fill="#ffb899" fill-opacity="0.28"/>
  <path d="M286 154c14-12 30 0 26 22l-8 42 18 52-18 4-14-36-14 36-16-6 18-54-6-38c-2-10 4-16 14-22z" fill="#ffd9c4" fill-opacity="0.88"/>
  <rect x="140" y="346" width="320" height="254" fill="url(#desk)"/>
  <g fill="#f0b68a" fill-opacity="0.35">
    <rect x="165" y="366" width="14" height="8" rx="2"/><rect x="188" y="366" width="14" height="8" rx="2"/>
    <rect x="211" y="366" width="14" height="8" rx="2"/><rect x="234" y="366" width="14" height="8" rx="2"/>
    <rect x="257" y="366" width="14" height="8" rx="2"/><rect x="280" y="366" width="14" height="8" rx="2"/>
    <rect x="303" y="366" width="14" height="8" rx="2"/><rect x="326" y="366" width="14" height="8" rx="2"/>
    <rect x="349" y="366" width="14" height="8" rx="2"/><rect x="372" y="366" width="14" height="8" rx="2"/>
    <rect x="395" y="366" width="14" height="8" rx="2"/><rect x="418" y="366" width="14" height="8" rx="2"/>
  </g>
  <g fill="#6d1c23">
    <path d="M40 600c8-126 52-206 118-206 54 0 92 48 112 206z"/>
    <ellipse cx="152" cy="316" rx="46" ry="56" fill="#d99d7c"/>
    <path d="M104 282c12-30 88-34 98-2 0 0-20 14-50 14s-48-12-48-12z" fill="#9c1e2a"/>
    <rect x="116" y="302" width="32" height="18" rx="6" fill="#231214"/>
    <rect x="156" y="302" width="32" height="18" rx="6" fill="#231214"/>
    <rect x="130" y="394" width="44" height="206" fill="#c98548"/>
  </g>
  <g>
    <path d="M352 600c14-132 54-208 118-208 62 0 98 62 112 208z" fill="#2e2a2c"/>
    <polygon points="444,394 494,394 468,546" fill="#ede4dc"/>
    <polygon points="463,404 475,404 480,536 468,554 456,536" fill="#411b1e"/>
    <ellipse cx="464" cy="304" rx="44" ry="54" fill="#d9a182"/>
    <path d="M416 292c-2-52 38-74 68-62 24 10 38 38 28 70-12-26-34-36-58-34-18 2-28 12-38 26z" fill="#171214"/>
    <rect x="424" y="294" width="34" height="16" rx="5" fill="#0f0c0d"/>
    <rect x="466" y="294" width="34" height="16" rx="5" fill="#0f0c0d"/>
  </g>
</svg>`);

const KIASMOS_ART = svgToUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
  <defs>
    <radialGradient id="k1" cx="38%" cy="32%" r="72%">
      <stop offset="0%" stop-color="#39a2bd"/>
      <stop offset="48%" stop-color="#0d3b4f"/>
      <stop offset="100%" stop-color="#051118"/>
    </radialGradient>
    <linearGradient id="k2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#a8ecff" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#196982" stop-opacity="0.08"/>
    </linearGradient>
  </defs>
  <rect width="600" height="600" fill="url(#k1)"/>
  <circle cx="300" cy="300" r="196" fill="none" stroke="url(#k2)" stroke-width="2.5"/>
  <circle cx="300" cy="300" r="144" fill="none" stroke="#8adff5" stroke-opacity="0.36" stroke-width="1.5"/>
  <circle cx="300" cy="300" r="92" fill="#77d4ec" fill-opacity="0.16" stroke="#c3f3ff" stroke-opacity="0.55" stroke-width="2"/>
  <path d="M84 410 Q210 290 300 356 T520 264" fill="none" stroke="#b6f1ff" stroke-opacity="0.65" stroke-width="4"/>
  <path d="M84 442 Q220 330 318 392 T528 310" fill="none" stroke="#5cc3dd" stroke-opacity="0.4" stroke-width="2"/>
  <circle cx="300" cy="300" r="22" fill="#dff9ff"/>
</svg>`);

const KHRUANGBIN_ART = svgToUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
  <defs>
    <linearGradient id="s1" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#b85d26"/>
      <stop offset="52%" stop-color="#5d2c14"/>
      <stop offset="100%" stop-color="#170c07"/>
    </linearGradient>
    <radialGradient id="sun" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffe2a8"/>
      <stop offset="65%" stop-color="#e59a4b"/>
      <stop offset="100%" stop-color="#b65822" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="600" height="600" fill="url(#s1)"/>
  <circle cx="300" cy="246" r="142" fill="url(#sun)"/>
  <circle cx="300" cy="246" r="96" fill="#f7c87e"/>
  <path d="M0 368 Q150 326 300 364 T600 352 L600 600 L0 600 Z" fill="#23120b"/>
  <path d="M0 420 Q180 392 330 432 T600 416 L600 600 L0 600 Z" fill="#140905"/>
  <line x1="112" y1="246" x2="488" y2="246" stroke="#2c1409" stroke-opacity="0.22" stroke-width="5"/>
  <line x1="142" y1="274" x2="458" y2="274" stroke="#2c1409" stroke-opacity="0.25" stroke-width="6"/>
  <line x1="176" y1="302" x2="424" y2="302" stroke="#2c1409" stroke-opacity="0.28" stroke-width="7"/>
</svg>`);

const ARTIST_AVATAR = (bg: string, fg: string, initials: string) =>
  svgToUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="${bg}"/><text x="40" y="48" text-anchor="middle" fill="${fg}" font-family="Inter, sans-serif" font-size="26" font-weight="700">${initials}</text></svg>`
  );

export const CONCEPT_ALBUMS: ConceptAlbum[] = [
  {
    id: 'adult-contemporary',
    title: 'Adult Contemporary',
    artist: 'Chromeo',
    genre: 'ELECTRONIC',
    year: 2024,
    formatLabel: 'FLAC 24-BIT',
    serverLabel: 'Navidrome · Home',
    artDataUri: CHROMEO_ART,
    artistAvatarUri: ARTIST_AVATAR('#5e1620', '#ffd8c9', 'CH'),
    palette: {
      washPrimary: 'rgba(138, 22, 31, 0.92)',
      washSecondary: 'rgba(84, 14, 21, 0.68)',
      washDeep: 'rgba(20, 7, 9, 0.98)',
      accentPill: '#d89b86',
      accentPillHover: '#e5ad9a',
      accentInk: '#1c0c09',
      accentSoft: 'rgba(216, 155, 134, 0.16)',
      accentBorder: 'rgba(216, 155, 134, 0.34)',
      ringGlow: 'rgba(220, 72, 86, 0.42)',
    },
    tracks: [
      { id: 'ac-1', number: 1, title: '(I Don’t Need A) New Girl', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 127, musicalKey: 'Am', durationSec: 273, duration: '4:33', format: 'FLAC', bitrate: '1084 kbps', liked: true, popular: true },
      { id: 'ac-2', number: 2, title: 'Got it Good', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 127, musicalKey: 'A', durationSec: 242, duration: '4:02', format: 'FLAC', bitrate: '1042 kbps', liked: true, popular: true },
      { id: 'ac-3', number: 3, title: 'Lost And Found', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 130, musicalKey: 'C', durationSec: 214, duration: '3:34', format: 'FLAC', bitrate: '986 kbps', liked: true },
      { id: 'ac-4', number: 4, title: 'BTS', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 123, musicalKey: 'C#m', durationSec: 274, duration: '4:34', format: 'FLAC', bitrate: '1120 kbps', liked: true, popular: true },
      { id: 'ac-5', number: 5, title: 'Replacements (feat. La Roux) [Extended Version]', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 127, musicalKey: 'D', durationSec: 258, duration: '4:18', format: 'FLAC', bitrate: '1104 kbps', liked: false },
      { id: 'ac-6', number: 6, title: 'Lonesome Nights', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 118, musicalKey: 'Fm', durationSec: 229, duration: '3:49', format: 'FLAC', bitrate: '998 kbps', liked: false },
      { id: 'ac-7', number: 7, title: 'Personal Effects', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 124, musicalKey: 'Em', durationSec: 239, duration: '3:59', format: 'FLAC', bitrate: '1065 kbps', liked: true, popular: true },
      { id: 'ac-8', number: 8, title: 'She Knows It (Personal Effects, Pt. 2)', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 124, musicalKey: 'Em', durationSec: 215, duration: '3:35', format: 'FLAC', bitrate: '1030 kbps' },
      { id: 'ac-9', number: 9, title: 'Ballad Of The Insomniacs', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 112, musicalKey: 'Gm', durationSec: 251, duration: '4:11', format: 'FLAC', bitrate: '974 kbps' },
      { id: 'ac-10', number: 10, title: 'CODA', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 116, musicalKey: 'Am', durationSec: 174, duration: '2:54', format: 'FLAC', bitrate: '920 kbps' },
      { id: 'ac-11', number: 11, title: 'Words With You', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 122, musicalKey: 'Dm', durationSec: 226, duration: '3:46', format: 'FLAC', bitrate: '1052 kbps', liked: true },
      { id: 'ac-12', number: 12, title: 'A Cut Above', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 126, musicalKey: 'F#m', durationSec: 238, duration: '3:58', format: 'FLAC', bitrate: '1090 kbps' },
      { id: 'ac-13', number: 13, title: 'Friendsnlovers', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 120, musicalKey: 'Bm', durationSec: 204, duration: '3:24', format: 'FLAC', bitrate: '1012 kbps' },
      { id: 'ac-14', number: 14, title: 'Two of Us (Friendsnlovers, Pt. 2)', artist: 'Chromeo', album: 'Adult Contemporary', bpm: 119, musicalKey: 'Bm', durationSec: 196, duration: '3:16', format: 'FLAC', bitrate: '988 kbps' },
    ],
    lyrics: [
      { time: '1:58', line: 'Left your silver lighter on the marble counter' },
      { time: '2:06', line: 'Neon bleeding softly through the studio blinds' },
      { time: '2:14', line: 'All these personal effects still echo in the room', active: true },
      { time: '2:23', line: 'Analog bassline keeping midnight right on time' },
      { time: '2:31', line: 'Don’t need a promise when the groove already knows' },
      { time: '2:40', line: 'Turn the fader up and let the velvet speakers glow' },
    ],
    waveform: [22, 34, 48, 42, 68, 76, 54, 62, 84, 92, 70, 58, 78, 86, 64, 52, 74, 88, 96, 82, 66, 72, 90, 76, 58, 64, 82, 74, 54, 48, 62, 78, 84, 68, 52, 44, 66, 74, 58, 40, 32, 46, 54, 38, 28, 22],
  },
  {
    id: 'luminance-drift',
    title: 'Luminance Drift',
    artist: 'Kiasmos',
    genre: 'MINIMAL TECHNO',
    year: 2024,
    formatLabel: 'FLAC 24/96',
    serverLabel: 'Navidrome · Home',
    artDataUri: KIASMOS_ART,
    artistAvatarUri: ARTIST_AVATAR('#103f52', '#c8f4ff', 'KI'),
    palette: {
      washPrimary: 'rgba(18, 96, 128, 0.88)',
      washSecondary: 'rgba(10, 48, 68, 0.68)',
      washDeep: 'rgba(6, 14, 20, 0.98)',
      accentPill: '#85cee0',
      accentPillHover: '#9edbf0',
      accentInk: '#06181f',
      accentSoft: 'rgba(133, 206, 224, 0.16)',
      accentBorder: 'rgba(133, 206, 224, 0.34)',
      ringGlow: 'rgba(84, 194, 224, 0.42)',
    },
    tracks: [
      { id: 'ld-1', number: 1, title: 'Sailed', artist: 'Kiasmos', album: 'Luminance Drift', bpm: 122, musicalKey: 'Cm', durationSec: 312, duration: '5:12', format: 'FLAC', bitrate: '2840 kbps', liked: true, popular: true },
      { id: 'ld-2', number: 2, title: 'Flown', artist: 'Kiasmos', album: 'Luminance Drift', bpm: 124, musicalKey: 'Gm', durationSec: 344, duration: '5:44', format: 'FLAC', bitrate: '2910 kbps', liked: true, popular: true },
      { id: 'ld-3', number: 3, title: 'Burst', artist: 'Kiasmos', album: 'Luminance Drift', bpm: 126, musicalKey: 'Fm', durationSec: 289, duration: '4:49', format: 'FLAC', bitrate: '2760 kbps' },
      { id: 'ld-4', number: 4, title: 'Told', artist: 'Kiasmos', album: 'Luminance Drift', bpm: 120, musicalKey: 'Eb', durationSec: 318, duration: '5:18', format: 'FLAC', bitrate: '2890 kbps', liked: true },
      { id: 'ld-5', number: 5, title: 'Laced', artist: 'Kiasmos', album: 'Luminance Drift', bpm: 125, musicalKey: 'Bb', durationSec: 296, duration: '4:56', format: 'FLAC', bitrate: '2810 kbps', popular: true },
      { id: 'ld-6', number: 6, title: 'Dazed', artist: 'Kiasmos', album: 'Luminance Drift', bpm: 118, musicalKey: 'Dm', durationSec: 334, duration: '5:34', format: 'FLAC', bitrate: '2940 kbps' },
      { id: 'ld-7', number: 7, title: 'Squared', artist: 'Kiasmos', album: 'Luminance Drift', bpm: 123, musicalKey: 'Am', durationSec: 277, duration: '4:37', format: 'FLAC', bitrate: '2790 kbps', liked: true },
    ],
    lyrics: [
      { time: '0:00', line: '[Instrumental · Felt piano & modular pulse]' },
      { time: '1:40', line: 'Sub-bass swell enters · 124 BPM locked', active: true },
      { time: '2:55', line: 'Strings harmonic lift · Reykjavik room mic' },
      { time: '4:10', line: 'Percussion strips back to tape shimmer' },
    ],
    waveform: [18, 24, 30, 38, 44, 52, 60, 68, 74, 80, 86, 78, 70, 64, 72, 82, 90, 94, 88, 76, 68, 62, 74, 84, 92, 86, 78, 72, 66, 60, 54, 48, 56, 64, 70, 62, 52, 44, 38, 30, 26, 20, 18, 16, 14, 12],
  },
  {
    id: 'solaris-tape',
    title: 'Solaris Tape',
    artist: 'Khruangbin',
    genre: 'PSYCHEDELIC SOUL',
    year: 2024,
    formatLabel: 'FLAC 16/44',
    serverLabel: 'Navidrome · Home',
    artDataUri: KHRUANGBIN_ART,
    artistAvatarUri: ARTIST_AVATAR('#6e3615', '#ffe4bd', 'KH'),
    palette: {
      washPrimary: 'rgba(156, 82, 30, 0.88)',
      washSecondary: 'rgba(84, 42, 16, 0.68)',
      washDeep: 'rgba(18, 11, 7, 0.98)',
      accentPill: '#e6b274',
      accentPillHover: '#f0c38b',
      accentInk: '#1d1106',
      accentSoft: 'rgba(230, 178, 116, 0.16)',
      accentBorder: 'rgba(230, 178, 116, 0.34)',
      ringGlow: 'rgba(230, 152, 76, 0.42)',
    },
    tracks: [
      { id: 'st-1', number: 1, title: 'Fifteen Fifty-Three', artist: 'Khruangbin', album: 'Solaris Tape', bpm: 94, musicalKey: 'Em', durationSec: 246, duration: '4:06', format: 'FLAC', bitrate: '892 kbps', liked: true, popular: true },
      { id: 'st-2', number: 2, title: 'May Ninth', artist: 'Khruangbin', album: 'Solaris Tape', bpm: 88, musicalKey: 'G', durationSec: 192, duration: '3:12', format: 'FLAC', bitrate: '864 kbps', liked: true, popular: true },
      { id: 'st-3', number: 3, title: 'Ada Jean', artist: 'Khruangbin', album: 'Solaris Tape', bpm: 98, musicalKey: 'Am', durationSec: 205, duration: '3:25', format: 'FLAC', bitrate: '905 kbps' },
      { id: 'st-4', number: 4, title: 'Farolim de Felgueiras', artist: 'Khruangbin', album: 'Solaris Tape', bpm: 102, musicalKey: 'Dm', durationSec: 118, duration: '1:58', format: 'FLAC', bitrate: '840 kbps' },
      { id: 'st-5', number: 5, title: 'Pon Pón', artist: 'Khruangbin', album: 'Solaris Tape', bpm: 106, musicalKey: 'Bm', durationSec: 179, duration: '2:59', format: 'FLAC', bitrate: '918 kbps', liked: true, popular: true },
      { id: 'st-6', number: 6, title: 'Todavía Viva', artist: 'Khruangbin', album: 'Solaris Tape', bpm: 96, musicalKey: 'F#m', durationSec: 268, duration: '4:28', format: 'FLAC', bitrate: '934 kbps' },
      { id: 'st-7', number: 7, title: 'Juegos y Nubes', artist: 'Khruangbin', album: 'Solaris Tape', bpm: 91, musicalKey: 'C', durationSec: 122, duration: '2:02', format: 'FLAC', bitrate: '855 kbps' },
    ],
    lyrics: [
      { time: '1:12', line: 'Waiting for May to come around again' },
      { time: '1:34', line: 'Warm spring reverb curling off the porch', active: true },
      { time: '1:58', line: 'Slow dust floating through the afternoon gold' },
      { time: '2:24', line: 'Three chords steady while the shadows lengthen' },
    ],
    waveform: [30, 42, 36, 52, 60, 48, 56, 68, 62, 54, 46, 58, 72, 66, 58, 64, 78, 70, 60, 52, 64, 74, 68, 56, 48, 60, 66, 54, 46, 58, 68, 62, 50, 42, 54, 60, 48, 38, 44, 50, 42, 34, 28, 24, 20, 18],
  },
];

export const SIDEBAR_PLAYLISTS = [
  { id: 'pl-1', name: 'Late Night Synth', count: 42 },
  { id: 'pl-2', name: 'FLAC Reference', count: 28 },
  { id: 'pl-3', name: 'Focus Telemetry', count: 64 },
  { id: 'pl-4', name: 'Vinyl Warmth', count: 19 },
  { id: 'pl-5', name: 'AI DJ Seeds', count: 31 },
];

export const formatClock = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};
