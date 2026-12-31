
export interface ReplayGainInfo {
  trackGain?: number;
  albumGain?: number;
  trackPeak?: number;
  albumPeak?: number;
  baseGain?: number;
  fallbackGain?: number;
}

export interface ReplayGainSettings {
  mode: 'off' | 'track' | 'album';
  preampDb: number;
  preventClipping: boolean;
}

export interface ISong {
  id: string;
  parent?: string;
  title: string;
  album: string;
  artist: string;
  coverArt?: string;
  duration: number; // seconds
  track?: number;
  discNumber?: number;
  year?: number;
  genre?: string;
  size?: number;
  suffix?: string;
  contentType?: string;
  isVideo?: boolean;
  path?: string;
  albumId?: string;
  artistId?: string;
  created?: string; // ISO date
  starred?: boolean;
  bitRate?: number;
  playCount?: number;
  replayGain?: ReplayGainInfo;
}

export interface IAlbum {
  id: string;
  name: string;
  artist: string;
  artistId?: string;
  coverArt?: string;
  songCount: number;
  duration: number;
  created: string;
  year?: number;
  genre?: string;
  songs?: ISong[]; // Extended for detail view
  starred?: boolean;
  discoveryReason?: string;
  info?: {
    notes?: string;
    musicBrainzId?: string;
    lastFmUrl?: string;
  }
}

export interface IArtist {
  id: string;
  name: string;
  coverArt?: string;
  albumCount?: number;
  bio?: string;
  largeImageUrl?: string;
}

export interface IPlaylist {
  id: string;
  name: string;
  comment?: string;
  owner?: string;
  public?: boolean;
  songCount: number;
  duration: number;
  created: string;
  coverArt?: string;
  songs?: ISong[];
  aiCurated?: boolean;
}

export interface IRadioStation {
  id: string;
  name: string;
  streamUrl: string;
  homepageUrl?: string;
  genre?: string;
  imageUrl?: string;
  created: string;
  lastPlayed?: string;
}

export interface IRadioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  rawTitle?: string;
  updatedAt: number;
}

export interface HomeData {
  randomSongs: ISong[];
  recentAlbums: IAlbum[];
  newestAlbums: IAlbum[];
  exploreAlbums: IAlbum[];
  recommendedTracks: ISong[];
  lastFetched: number;
}

export interface SubsonicTokenCredentials {
  authType?: 'token';
  serverUrl: string;
  username: string;
  token: string; // md5(password + salt)
  salt: string;
}

export interface SubsonicApiKeyCredentials {
  authType: 'apiKey';
  serverUrl: string;
  apiKey: string;
  username?: never;
  token?: never;
  salt?: never;
}

export type SubsonicCredentials = SubsonicTokenCredentials | SubsonicApiKeyCredentials;

export interface ShortcutBindings {
  playPause: string;
  prev: string;
  next: string;
  loop: string;
  visualizer: string;
  zen: string;
}

export interface AutoEqProfileSelection {
  name: string;
  source: string;
  path: string;
  /** Gain in dB before the EQ filters; applied only while custom EQ is enabled. */
  preamp?: number;
  appliedAt: number;
}

export type SidebarSectionId = 'discover' | 'library' | 'playlists';
export type SidebarSectionState = Record<SidebarSectionId, boolean>;

export interface ListenBrainzSettings {
  enabled: boolean;
  username: string;
  serverUrl: string;
  scrobbleNowPlaying: boolean;
  useRecommendations: boolean;
}

export interface AppSettings {
  theme: {
    primaryColor: string; // hex
    secondaryColor: string; // hex
    backgroundColor: string; // hex - for background tint
    /** Theme preset id (constants/appearance.ts); unknown ids fall back to 'default'. */
    preset: import('./constants/appearance').ThemePresetId;
    /** UI font id; ASCII presets override it with JetBrains Mono while active. */
    font: import('./constants/appearance').FontId;
    /** Animated content-pane background id; 'none' mounts nothing. */
    background: import('./constants/appearance').BackgroundId;
  };
  sidebar: {
    collapsed: boolean;
    showHome: boolean;
    showBrowse: boolean;
    showRadio: boolean;
    showArtists: boolean;
    showAlbums: boolean;
    showSongs: boolean;
    showPlaylists: boolean;
    /** Disclosure state of the navigation groups; `true` means expanded. */
    sections: SidebarSectionState;
  };
  shortcuts: ShortcutBindings;
  eq: {
    enabled: boolean;
    preset: 'flat' | 'rock' | 'pop' | 'jazz' | 'classical' | 'electronic' | 'bass-boost' | 'treble-boost' | 'vocal' | 'custom';
    autoEq?: AutoEqProfileSelection | null;
    autoEqIndexFetchedAt?: number | null;
    bands: {
      '32': number;
      '64': number;
      '125': number;
      '250': number;
      '500': number;
      '1k': number;
      '2k': number;
      '4k': number;
      '8k': number;
      '16k': number;
    };
  };
  miniPlayerMode: 'floating' | 'sidebar'; // sidebar layout uses the bottom bar only while the side panel is closed
  progressVisualization: 'bar' | 'waveform';
  magicCrossfade: boolean;
  replayGain: ReplayGainSettings;
  streamDeck: {
    enabled: boolean;
    port: number;
  };
  listenBrainz: ListenBrainzSettings;
}

export type PlaybackMode = 'normal' | 'shuffle';
export type RepeatMode = 'OFF' | 'ALL' | 'ONE';
export const VISUALIZER_MODES = ['BARS', 'WAVE', 'CIRCLE', 'MIRROR', 'SPECTRUM'] as const;
export type VisualizerMode = typeof VISUALIZER_MODES[number];
export type View = 'HOME' | 'AI_DJ' | 'BROWSE' | 'RADIO' | 'ARTISTS' | 'ALBUMS' | 'SONGS' | 'PLAYLISTS' | 'SETTINGS' | 'PLAYLIST_DETAIL' | 'ARTIST_DETAIL' | 'ALBUM_DETAIL' | 'SEARCH' | 'LIKED_SONGS' | 'LIKED_ALBUMS';
export interface NavigationTarget {
  view: View;
  data?: any;
}

export interface AppState {
  currentView: View;
  viewData?: any; // ID for playlist or album drill-down
  queue: ISong[];
  currentSongIndex: number;
  isPlaying: boolean;
  radioStations: IRadioStation[];
  currentRadioStation: IRadioStation | null;
  isRadioPlaying: boolean;
  radioMetadata: IRadioMetadata | null;
  isRadioMetadataLoading: boolean;
  radioPitch: number;
  volume: number;
  playbackRate: number;
  pitch: number; // Semitones adjustment for audio pitch
  pitchCorrection: boolean; // If false, speed affects pitch (vinyl mode)
  repeatMode: RepeatMode;
  visualizerMode: VisualizerMode;
  credentials: SubsonicCredentials | null;
  isDemoMode: boolean;
  isInitialized: boolean;
  settings: AppSettings;

  // Playlist Logic
  playlists: IPlaylist[];
  modalOpen: boolean;
  songToAddToPlaylist: ISong | null;

  // Search
  searchResults: { artists: IArtist[], albums: IAlbum[], songs: ISong[] };
  isSearching: boolean;
  lastSearchQuery: string;

  // Zen Mode State (Global to allow shortcuts)
  isZenMode: boolean;
  setZenMode: (enabled: boolean) => void;

  // Caching
  homeData: HomeData;
  cachedArtists: IArtist[];
}
