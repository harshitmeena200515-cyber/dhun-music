export type RouteName =
  | 'splash'
  | 'welcome'
  | 'login'
  | 'signup'
  | 'home'
  | 'search'
  | 'library'
  | 'profile'
  | 'now-playing'
  | 'lyrics'
  | 'lyrics-live'
  | 'equalizer'
  | 'equalizer-presets'
  | 'sleep-timer'
  | 'album-details'
  | 'album-track-list'
  | 'artist-profile'
  | 'artist-discography'
  | 'playlist-details'
  | 'liked-songs'
  | 'downloads'
  | 'edit-profile'
  | 'notifications'
  | 'notification-prefs'
  | 'app-settings'
  | 'audio-settings'
  | 'theme-settings'
  | 'language-selection'
  | 'privacy-settings'
  | 'security-settings'
  | 'help-support'
  | 'faq'
  | 'contact-support'
  | 'live-media';

export interface RouteParams {
  albumId?: string;
  artistId?: string;
  playlistId?: string;
  mediaPlaylistId?: string;
  category?: string;
  mediaSource?: 'youtube' | 'instagram';
  initialQuery?: string;
  mediaEra?: 'latest' | '2021-2024' | 'classic-2021';
}

export interface YouTubeMusicItem {
  videoId: string;
  title: string;
  channelTitle: string;
  channelId: string;
  thumbnail: string;
  publishedAt: string;
  durationSec: number;
  isShort: boolean;
  isLive: boolean;
  embeddable: boolean;
  viewCount: number;
  viewsLabel: string;
  watchUrl: string;
  regionCode: string;
  source: 'youtube';
  isOfficialChannel?: boolean;
}

export interface YouTubePageResponse {
  items: YouTubeMusicItem[];
  nextPageToken: string | null;
  totalResults?: number;
  fetchedAt: string;
  cached?: boolean;
  quota?: MediaApiStatus['youtube']['quota'];
}

export interface InstagramAudioItem {
  id: string;
  title: string;
  artistName: string;
  audioType: 'music' | 'original_sound';
  durationSec: number;
  coverArtwork: string;
  isExplicit: boolean;
  trendingRank?: number;
}

export interface MediaApiStatus {
  youtube: {
    configured: boolean;
    quota: {
      usedUnits: number;
      dailyLimitUnits: number;
      exhausted: boolean;
      cooldownUntil: string | null;
    };
  };
  instagram: {
    configured: boolean;
    hasAccessToken: boolean;
    hasAccountId: boolean;
  };
}

export interface RouteEntry {
  screen: RouteName;
  params?: RouteParams;
}

export interface LyricLine {
  timeSec: number;
  en: string;
  hi: string;
  translation?: string;
}

export interface SynthProfile {
  rootHz: number;
  scaleRatios: number[];
  bpm: number;
  wave: OscillatorType;
  padWarmth: number;
  pulse: boolean;
}

export interface Track {
  id: string;
  title: string;
  hindiTitle?: string;
  artistId: string;
  artistName: string;
  albumId: string;
  albumTitle: string;
  durationSec: number;
  artwork: string;
  category: 'Indie Soul' | 'Lo-Fi' | 'Classical' | 'Electronic' | 'Local MP3';
  qualityLabel: string;
  playsLabel?: string;
  sizeMb: number;
  isLocalUpload?: boolean;
  streamUrl?: string;
  synthProfile: SynthProfile;
  lyrics: LyricLine[];
}

export interface Album {
  id: string;
  title: string;
  hindiTitle?: string;
  artistId: string;
  artistName: string;
  year: number;
  kind: 'album' | 'ep';
  kindLabel: string;
  artwork: string;
  qualityLabel: string;
  trackIds: string[];
  sizeMb: number;
}

export interface Artist {
  id: string;
  name: string;
  verified: boolean;
  monthlyListeners: string;
  genre: string;
  avatar: string;
  popularTrackIds: string[];
  albumIds: string[];
}

export interface Playlist {
  id: string;
  title: string;
  hindiTitle?: string;
  subtitle: string;
  badge: string;
  artwork: string;
  category: 'Indie Soul' | 'Lo-Fi' | 'Classical' | 'Electronic';
  trackIds: string[];
  sizeMb: number;
  isUserCreated?: boolean;
}

export interface EqPreset {
  id: string;
  name: string;
  description: string;
  bands: [number, number, number, number, number];
}

export interface NotificationItem {
  id: string;
  tag: string;
  tagAccent: 'secondary' | 'primary' | 'muted';
  timeAgo: string;
  title: string;
  subtitle: string;
  artwork: string;
  roundAvatar?: boolean;
  unread: boolean;
  targetRoute: RouteEntry;
}

export interface SupportTicket {
  id: string;
  topic: string;
  subject: string;
  message: string;
  includeDiagnostics: boolean;
  createdAt: string;
}

export interface UserProfile {
  name: string;
  handle: string;
  email: string;
  bio: string;
  moods: string[];
  isGuest: boolean;
  memberSince: string;
  planLabel: string;
}

export type StreamingQuality = 'data-saver' | 'high' | 'lossless';
export type SurfaceStyle = 'obsidian' | 'amoled';
export type AccentHighlight = 'violet' | 'rose';
export type AppLanguage = 'en' | 'hi' | 'hinglish';
export type SleepTimerMode = 'off' | '15' | '30' | '45' | '60' | 'track';
export type SpatialAudioMode = 'off' | '8d' | '16d';
export type SpatialSpeed = 'slow' | 'normal' | 'fast';
export type LimiterEngineMode = 'worklet' | 'compressor';

export interface AudioTelemetry {
  inputPeakDb: number;
  outputPeakDb: number;
  gainReductionDb: number;
  headroomDb: number;
  limiterActive: boolean;
  limiterMode: LimiterEngineMode;
  autoTrimDb: number;
  effectiveBoostDb: number;
}

export interface PersistedState {
  profile: UserProfile;
  likedTrackIds: string[];
  savedAlbumIds: string[];
  savedPlaylistIds: string[];
  followedArtistIds: string[];
  downloadedTrackIds: string[];
  offlineMode: boolean;
  recentlyPlayedIds: string[];
  searchHistoryCount: number;
  customPlaylists: Playlist[];
  playlistTrackOverrides: Record<string, string[]>;
  audio: {
    quality: StreamingQuality;
    gapless: boolean;
    normalizeVolume: boolean;
    monoAudio: boolean;
    eqEnabled: boolean;
    eqPresetId: string;
    eqBands: [number, number, number, number, number];
    volume: number;
    volumeBoostPct: number;
    bassBoostPct: number;
    loudnessEnhancerPct: number;
    softClipGuard: boolean;
    spatialMode: SpatialAudioMode;
    spatialSpeed: SpatialSpeed;
  };
  theme: {
    surface: SurfaceStyle;
    accent: AccentHighlight;
    liteUi: boolean;
  };
  app: {
    wifiOnlyDownloads: boolean;
    cacheMb: number;
    appLanguage: AppLanguage;
    musicLanguages: string[];
  };
  privacy: {
    privateSession: boolean;
    publicPlaylists: boolean;
    tastePersonalization: boolean;
  };
  security: {
    twoFactor: boolean;
    biometricLock: boolean;
  };
  notificationPrefs: {
    newReleases: boolean;
    curatedDrops: boolean;
    collaborations: boolean;
    offlineSync: boolean;
    quietHours: boolean;
  };
  notifications: NotificationItem[];
  tickets: SupportTicket[];
  listeningMinutesMonth: number;
}
