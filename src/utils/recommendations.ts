import type { Track, YouTubeMusicItem } from '../types';

export interface YouTubeHistoryEntry {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  durationSec: number;
  watchUrl: string;
  regionCode: string;
  playedAt: number;
}

const YT_HISTORY_KEY = 'dhun_yt_history_v1';
const USER_ACTIVITY_KEY = 'dhun_user_activity_v1';
const USER_MEDIA_PLAYLISTS_KEY = 'dhun_media_playlists_v1';
const LIKED_PROFILE_PUBLIC_KEY = 'dhun_liked_profile_public_v1';

export const LIKED_MEDIA_PLAYLIST_ID = '__liked_videos__';

export type MusicEraFilter = 'latest' | '2021-2024' | 'classic-2021' | 'all';

export interface MusicEraOption {
  id: MusicEraFilter;
  label: string;
  subtitle: string;
}

export const MUSIC_ERA_OPTIONS: MusicEraOption[] = [
  { id: 'latest', label: 'New Launches', subtitle: 'Fresh official releases' },
  { id: '2021-2024', label: '2021–2024', subtitle: 'Modern hits' },
  { id: 'classic-2021', label: '2021 & Older', subtitle: 'Evergreen classics' },
];

export interface UserMediaPlaylist {
  id: string;
  name: string;
  ownerName: string;
  isPublic: boolean;
  createdAt: number;
  updatedAt: number;
  tracks: YouTubeHistoryEntry[];
  isCommunityCurated?: boolean;
  discoveryQuery?: string;
}

export type MoodTag = 'romantic' | 'sad' | 'party' | 'chill' | 'sufi';

export interface MoodPreset {
  id: MoodTag;
  label: string;
  query: string;
}

export const MOOD_DISCOVERY_PRESETS: MoodPreset[] = [
  { id: 'romantic', label: 'Romantic', query: 'Hindi Romantic Hits official' },
  { id: 'party', label: 'Party', query: 'Latest Punjabi Bollywood Party Songs official' },
  { id: 'sad', label: 'Sad & Soul', query: 'Hindi Sad Heartbreak Songs Arijit Singh' },
  { id: 'chill', label: 'Lo-Fi Chill', query: 'Bollywood Lo-Fi Chill Acoustic' },
  { id: 'sufi', label: 'Sufi & Ghazal', query: 'Coke Studio Sufi Ghazal live' },
];

export interface UserActivityState {
  likedVideoIds: string[];
  likedVideos: YouTubeHistoryEntry[];
  playCounts: Record<string, number>;
  completedCounts: Record<string, number>;
  skippedCounts: Record<string, number>;
  notInterestedIds: string[];
  notInterestedArtists: string[];
  artistScores: Record<string, number>;
  moodScores: Record<MoodTag, number>;
  recentSearches: string[];
}

const DEFAULT_ACTIVITY: UserActivityState = {
  likedVideoIds: [],
  likedVideos: [],
  playCounts: {},
  completedCounts: {},
  skippedCounts: {},
  notInterestedIds: [],
  notInterestedArtists: [],
  artistScores: {},
  moodScores: { romantic: 0, sad: 0, party: 0, chill: 0, sufi: 0 },
  recentSearches: [],
};

const MOOD_PATTERNS: Record<MoodTag, RegExp> = {
  romantic: /romantic|love|ishq|pyar|dil|mohabbat|sanam|kesariya|tum hi|sajni|khwab/i,
  sad: /sad|judai|dard|tadap|bewafa|broken|heartbreak|tanha|aansoo|alvida/i,
  party: /party|dance|club|dj|bhangra|bass|remix|swag|patiala|tauba/i,
  chill: /lofi|lo-fi|acoustic|unplugged|rain|monsoon|midnight|chill|slow|ambient/i,
  sufi: /sufi|ghazal|qawwali|coke studio|raga|classical|nusrat|rahat|atif/i,
};

export function extractYouTubeMoodTags(title: string, channelTitle: string): MoodTag[] {
  const hay = `${title} ${channelTitle}`;
  const tags: MoodTag[] = [];
  (Object.keys(MOOD_PATTERNS) as MoodTag[]).forEach((tag) => {
    if (MOOD_PATTERNS[tag].test(hay)) tags.push(tag);
  });
  return tags;
}

export function getUserActivityState(): UserActivityState {
  try {
    const raw = localStorage.getItem(USER_ACTIVITY_KEY);
    if (!raw) return DEFAULT_ACTIVITY;
    const parsed = JSON.parse(raw) as Partial<UserActivityState>;
    return {
      ...DEFAULT_ACTIVITY,
      ...parsed,
      moodScores: { ...DEFAULT_ACTIVITY.moodScores, ...(parsed.moodScores || {}) },
    };
  } catch {
    return DEFAULT_ACTIVITY;
  }
}

function saveUserActivityState(next: UserActivityState): void {
  try {
    localStorage.setItem(USER_ACTIVITY_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('dhun:yt-history-updated'));
  } catch {
    // Ignore storage quota failures
  }
}

export function toYouTubeHistoryEntry(video: YouTubeMusicItem): YouTubeHistoryEntry {
  return {
    videoId: video.videoId,
    title: video.title,
    channelTitle: video.channelTitle,
    thumbnail: video.thumbnail,
    durationSec: video.durationSec,
    watchUrl: video.watchUrl,
    regionCode: video.regionCode || 'IN',
    playedAt: Date.now(),
  };
}

export function toggleLikeYouTubeVideo(video: YouTubeMusicItem): boolean {
  const act = getUserActivityState();
  const exists = act.likedVideoIds.includes(video.videoId);
  const artist = cleanArtistChannelName(video.channelTitle).toLowerCase();
  const moods = extractYouTubeMoodTags(video.title, video.channelTitle);

  const nextArtistScores = { ...act.artistScores };
  if (artist) {
    nextArtistScores[artist] = (nextArtistScores[artist] || 0) + (exists ? -3 : 4);
  }
  const nextMoodScores = { ...act.moodScores };
  for (const m of moods) {
    nextMoodScores[m] = (nextMoodScores[m] || 0) + (exists ? -2 : 3);
  }

  const next: UserActivityState = {
    ...act,
    likedVideoIds: exists
      ? act.likedVideoIds.filter((id) => id !== video.videoId)
      : [video.videoId, ...act.likedVideoIds].slice(0, 200),
    likedVideos: exists
      ? act.likedVideos.filter((v) => v.videoId !== video.videoId)
      : [toYouTubeHistoryEntry(video), ...act.likedVideos.filter((v) => v.videoId !== video.videoId)].slice(0, 100),
    artistScores: nextArtistScores,
    moodScores: nextMoodScores,
  };
  saveUserActivityState(next);
  return !exists;
}

export function markYouTubeNotInterested(video: YouTubeMusicItem): void {
  const act = getUserActivityState();
  const artist = cleanArtistChannelName(video.channelTitle).toLowerCase();
  const nextArtistScores = { ...act.artistScores };
  if (artist) {
    nextArtistScores[artist] = (nextArtistScores[artist] || 0) - 5;
  }
  saveUserActivityState({
    ...act,
    notInterestedIds: Array.from(new Set([video.videoId, ...act.notInterestedIds])).slice(0, 200),
    notInterestedArtists:
      artist && !act.notInterestedArtists.includes(artist)
        ? [artist, ...act.notInterestedArtists].slice(0, 50)
        : act.notInterestedArtists,
    artistScores: nextArtistScores,
  });
}

export function recordYouTubeCompletion(video: YouTubeMusicItem): void {
  const act = getUserActivityState();
  const artist = cleanArtistChannelName(video.channelTitle).toLowerCase();
  const moods = extractYouTubeMoodTags(video.title, video.channelTitle);
  const nextArtistScores = { ...act.artistScores };
  if (artist) nextArtistScores[artist] = (nextArtistScores[artist] || 0) + 3;
  const nextMoodScores = { ...act.moodScores };
  for (const m of moods) nextMoodScores[m] = (nextMoodScores[m] || 0) + 2;

  saveUserActivityState({
    ...act,
    completedCounts: {
      ...act.completedCounts,
      [video.videoId]: (act.completedCounts[video.videoId] || 0) + 1,
    },
    artistScores: nextArtistScores,
    moodScores: nextMoodScores,
  });
}

export function recordYouTubeQuickSkip(video: YouTubeMusicItem): void {
  const act = getUserActivityState();
  const artist = cleanArtistChannelName(video.channelTitle).toLowerCase();
  const nextArtistScores = { ...act.artistScores };
  if (artist) nextArtistScores[artist] = (nextArtistScores[artist] || 0) - 1.5;

  saveUserActivityState({
    ...act,
    skippedCounts: {
      ...act.skippedCounts,
      [video.videoId]: (act.skippedCounts[video.videoId] || 0) + 1,
    },
    artistScores: nextArtistScores,
  });
}

export function recordSearchIntent(query: string): void {
  const clean = query.trim();
  if (clean.length < 2) return;
  const act = getUserActivityState();
  saveUserActivityState({
    ...act,
    recentSearches: [
      clean,
      ...act.recentSearches.filter((q) => q.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, 12),
  });
}

export function getYouTubeListeningHistory(): YouTubeHistoryEntry[] {
  try {
    const raw = localStorage.getItem(YT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is YouTubeHistoryEntry =>
        Boolean(item && typeof item.videoId === 'string' && typeof item.title === 'string'),
    );
  } catch {
    return [];
  }
}

export function recordYouTubePlay(video: YouTubeMusicItem): void {
  try {
    const current = getYouTubeListeningHistory();
    const entry: YouTubeHistoryEntry = {
      videoId: video.videoId,
      title: video.title,
      channelTitle: video.channelTitle,
      thumbnail: video.thumbnail,
      durationSec: video.durationSec,
      watchUrl: video.watchUrl,
      regionCode: video.regionCode || 'IN',
      playedAt: Date.now(),
    };
    const next = [entry, ...current.filter((item) => item.videoId !== video.videoId)].slice(0, 25);
    localStorage.setItem(YT_HISTORY_KEY, JSON.stringify(next));

    const act = getUserActivityState();
    const artist = cleanArtistChannelName(video.channelTitle).toLowerCase();
    const nextArtistScores = { ...act.artistScores };
    if (artist) nextArtistScores[artist] = (nextArtistScores[artist] || 0) + 1;
    saveUserActivityState({
      ...act,
      playCounts: {
        ...act.playCounts,
        [video.videoId]: (act.playCounts[video.videoId] || 0) + 1,
      },
      artistScores: nextArtistScores,
    });
  } catch {
    // Ignore storage quota failures
  }
}

export function cleanArtistChannelName(rawChannel: string): string {
  return rawChannel
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\b(Official|VEVO|Music|Records|India)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export interface OfficialChannelPreset {
  id: string;
  name: string;
  subtitle: string;
  query: string;
}

export const OFFICIAL_MUSIC_CHANNELS: OfficialChannelPreset[] = [
  { id: 't-series', name: 'T-Series', subtitle: 'Hindi Official', query: 'T-Series official song' },
  { id: 'sony-music-india', name: 'Sony Music India', subtitle: 'Bollywood & Pop', query: 'Sony Music India official song' },
  { id: 'zee-music', name: 'Zee Music', subtitle: 'Official Videos', query: 'Zee Music Company official song' },
  { id: 'speed-records', name: 'Speed Records', subtitle: 'Punjabi Hits', query: 'Speed Records Punjabi official song' },
  { id: 'saregama', name: 'Saregama Music', subtitle: 'Evergreen & New', query: 'Saregama Music official song' },
  { id: 'yrf', name: 'YRF Music', subtitle: 'Film Soundtracks', query: 'YRF official song' },
  { id: 'coke-studio', name: 'Coke Studio', subtitle: 'Live Sessions', query: 'Coke Studio India live session' },
  { id: 'tips-official', name: 'Tips Official', subtitle: 'Classic & Indie', query: 'Tips Official music video' },
];

export interface MusicLanguageMeta {
  key: 'hindi' | 'english' | 'punjabi' | 'tamil' | 'bengali' | 'marathi' | 'urdu';
  storedLabel: string;
  shortLabel: string;
  youtubeQuery: string;
}

export const MUSIC_LANGUAGE_CATALOG: MusicLanguageMeta[] = [
  {
    key: 'hindi',
    storedLabel: 'हिन्दी · Hindi',
    shortLabel: 'Hindi',
    youtubeQuery: 'Latest Hindi Hit Songs',
  },
  {
    key: 'english',
    storedLabel: 'English',
    shortLabel: 'English',
    youtubeQuery: 'Top English Pop Hit Songs',
  },
  {
    key: 'punjabi',
    storedLabel: 'ਪੰਜਾਬੀ · Punjabi',
    shortLabel: 'Punjabi',
    youtubeQuery: 'Latest Punjabi Hit Songs',
  },
  {
    key: 'tamil',
    storedLabel: 'தமிழ் · Tamil',
    shortLabel: 'Tamil',
    youtubeQuery: 'Latest Tamil Hit Songs',
  },
  {
    key: 'bengali',
    storedLabel: 'বাংলা · Bengali',
    shortLabel: 'Bengali',
    youtubeQuery: 'Best Bengali Songs Acoustic',
  },
  {
    key: 'marathi',
    storedLabel: 'मराठी · Marathi',
    shortLabel: 'Marathi',
    youtubeQuery: 'Latest Marathi Hit Songs',
  },
  {
    key: 'urdu',
    storedLabel: 'اردو · Urdu',
    shortLabel: 'Urdu',
    youtubeQuery: 'Urdu Sufi Ghazal Songs',
  },
];

export function normalizeLanguageKey(raw: string): MusicLanguageMeta['key'] | null {
  const lower = raw.toLowerCase();
  if (lower.includes('hindi') || lower.includes('हिन्दी')) return 'hindi';
  if (lower.includes('punjabi') || lower.includes('ਪੰਜਾਬੀ')) return 'punjabi';
  if (lower.includes('english')) return 'english';
  if (lower.includes('tamil') || lower.includes('தமிழ்')) return 'tamil';
  if (lower.includes('bengali') || lower.includes('বাংলা')) return 'bengali';
  if (lower.includes('marathi') || lower.includes('मराठी')) return 'marathi';
  if (lower.includes('urdu') || lower.includes('اردو')) return 'urdu';
  return null;
}

export function resolveActiveLanguages(musicLanguages: string[]): MusicLanguageMeta[] {
  const keys = new Set(
    musicLanguages
      .map(normalizeLanguageKey)
      .filter((k): k is MusicLanguageMeta['key'] => Boolean(k)),
  );
  if (keys.size === 0) {
    return MUSIC_LANGUAGE_CATALOG.slice(0, 3);
  }
  return MUSIC_LANGUAGE_CATALOG.filter((item) => keys.has(item.key));
}

export function getTrackLanguageKeys(track: Track): MusicLanguageMeta['key'][] {
  const combined = `${track.title} ${track.hindiTitle || ''} ${track.albumTitle} ${track.artistName}`.toLowerCase();
  const matched: MusicLanguageMeta['key'][] = [];

  if (
    track.hindiTitle ||
    /neeli|roshni|shaam|ghazal|dil|khwab|sukun|raga|taal|noor|baat/.test(combined)
  ) {
    matched.push('hindi');
  }
  if (/ghazal|sufi|khwab|noor|shaam|dil/.test(combined)) {
    matched.push('urdu');
  }
  if (/punjabi|bhangra|jatt|patiala|lahore/.test(combined)) {
    matched.push('punjabi');
  }
  if (/tamil|chennai|kuthu/.test(combined)) {
    matched.push('tamil');
  }
  if (/bengali|kolkata|rabindra/.test(combined)) {
    matched.push('bengali');
  }
  if (/marathi|lavani|pune/.test(combined)) {
    matched.push('marathi');
  }
  if (/[a-z]{3,}/.test(track.title.toLowerCase()) && !/^\s*[\u0900-\u097F]/.test(track.title)) {
    if (/velvet|horizon|dusk|marine|monsoon|amber|silk|echoes|pulse|midnight|analog|interlude/.test(combined)) {
      matched.push('english');
    }
  }

  return matched.length > 0 ? Array.from(new Set(matched)) : ['hindi', 'english'];
}

export interface RecommendedTrackItem {
  track: Track;
  reason: string;
}

export function getRecommendedTracks(params: {
  allTracks: Track[];
  likedTrackIds: string[];
  recentlyPlayedIds: string[];
  followedArtistIds: string[];
  musicLanguages: string[];
  preferredMoods: string[];
  tastePersonalization: boolean;
  limit?: number;
}): RecommendedTrackItem[] {
  const {
    allTracks,
    likedTrackIds,
    recentlyPlayedIds,
    followedArtistIds,
    musicLanguages,
    preferredMoods,
    tastePersonalization,
    limit = 6,
  } = params;

  const activeLangs = resolveActiveLanguages(musicLanguages);
  const activeLangKeys = new Set(activeLangs.map((l) => l.key));
  const likedSet = new Set(likedTrackIds);
  const recentSet = new Set(recentlyPlayedIds);
  const followedSet = new Set(followedArtistIds);
  const moodStr = preferredMoods.join(' ').toLowerCase();

  // Build category and artist weights from user's listening & liked tracks
  const categoryScore = new Map<string, number>();
  const artistScore = new Map<string, number>();

  if (tastePersonalization) {
    for (const t of allTracks) {
      if (likedSet.has(t.id)) {
        categoryScore.set(t.category, (categoryScore.get(t.category) || 0) + 3);
        artistScore.set(t.artistId, (artistScore.get(t.artistId) || 0) + 3);
      }
      if (recentSet.has(t.id)) {
        categoryScore.set(t.category, (categoryScore.get(t.category) || 0) + 2);
        artistScore.set(t.artistId, (artistScore.get(t.artistId) || 0) + 2);
      }
    }
  }

  const scored = allTracks
    .filter((t) => !t.isLocalUpload)
    .map((track) => {
      let score = 0;
      const trackLangs = getTrackLanguageKeys(track);
      const matchingLang = trackLangs.find((k) => activeLangKeys.has(k));

      if (matchingLang) {
        score += 12;
      }

      if (tastePersonalization) {
        score += (categoryScore.get(track.category) || 0) * 2;
        score += artistScore.get(track.artistId) || 0;
        if (followedSet.has(track.artistId)) score += 4;
        if (likedSet.has(track.id)) score += 2;
        if (moodStr.includes(track.category.toLowerCase())) score += 3;
        if (moodStr.includes('ghazal') && /ghazal|shaam|khwab/i.test(track.title)) score += 4;
        if (moodStr.includes('raga') || moodStr.includes('classical')) {
          if (track.category === 'Classical') score += 4;
        }
      }

      // Slightly de-prioritize the single most recently played track so recommendations feel fresh
      if (recentlyPlayedIds[0] === track.id) {
        score -= 4;
      }

      const langMeta = matchingLang
        ? MUSIC_LANGUAGE_CATALOG.find((l) => l.key === matchingLang)
        : undefined;
      const reason = langMeta
        ? `${langMeta.shortLabel} · ${track.category}`
        : tastePersonalization && (likedSet.has(track.id) || (categoryScore.get(track.category) || 0) > 0)
          ? `Taste Match · ${track.category}`
          : track.category;

      return { track, score, reason };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map(({ track, reason }) => ({ track, reason }));
}

export interface PersonalizedQueryChip {
  id: string;
  label: string;
  query: string;
  kind: 'history' | 'language' | 'taste';
}

const LANGUAGE_HINTS: Record<MusicLanguageMeta['key'], RegExp> = {
  hindi: /hindi|bollywood|arijit|shreya|pritam|jubin|atul|t-series|sony music india|zee music|tips|saregama/i,
  punjabi: /punjabi|diljit|ap dhillon|karan aujla|shubh|moose wala|speed records|jass manak|guru randhawa/i,
  english: /vevo|pop|official music video|billie|weeknd|coldplay|dua lipa|taylor|taylor swift|ed sheeran/i,
  tamil: /tamil|anirudh|kollywood|sony music south|saregama tamil|aditya music/i,
  bengali: /bengali|bangla|svf|rabindra|anupam/i,
  marathi: /marathi|ajay atul|everest marathi/i,
  urdu: /coke studio|sufi|ghazal|atif|rahat|qawwali|pakistani/i,
};

export function buildPersonalizedQueries(params: {
  ytHistory: YouTubeHistoryEntry[];
  musicLanguages: string[];
  likedTrackIds: string[];
  recentlyPlayedIds: string[];
  allTracks: Track[];
  preferredMoods: string[];
  tastePersonalization: boolean;
}): PersonalizedQueryChip[] {
  const {
    ytHistory,
    musicLanguages,
    likedTrackIds,
    recentlyPlayedIds,
    allTracks,
    preferredMoods,
    tastePersonalization,
  } = params;

  const chips: PersonalizedQueryChip[] = [];
  const seenQueries = new Set<string>();

  const pushChip = (chip: PersonalizedQueryChip) => {
    const key = chip.query.trim().toLowerCase();
    if (!key || seenQueries.has(key)) return;
    seenQueries.add(key);
    chips.push(chip);
  };

  const act = getUserActivityState();

  if (tastePersonalization) {
    // Boost top engaged artists from completion/like/repeat scores first
    const rankedArtists = Object.entries(act.artistScores)
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
    for (const [artistLower] of rankedArtists) {
      pushChip({
        id: `engaged-artist-${artistLower}`,
        label: `Like ${artistLower.replace(/\b\w/g, (c) => c.toUpperCase())}`,
        query: `${artistLower} official songs`,
        kind: 'history',
      });
    }
  }

  if (tastePersonalization && ytHistory.length > 0) {
    for (const item of ytHistory.slice(0, 4)) {
      const artist = cleanArtistChannelName(item.channelTitle);
      if (artist.length >= 2) {
        pushChip({
          id: `yt-artist-${artist.toLowerCase()}`,
          label: `Like ${artist}`,
          query: `${artist} hit songs mix`,
          kind: 'history',
        });
      }
    }
  }

  for (const lang of resolveActiveLanguages(musicLanguages)) {
    pushChip({
      id: `lang-${lang.key}`,
      label: `${lang.shortLabel} Hits`,
      query: lang.youtubeQuery,
      kind: 'language',
    });
  }

  if (tastePersonalization) {
    const trackMap = new Map(allTracks.map((t) => [t.id, t]));
    const favoredArtists = new Set<string>();
    for (const id of [...recentlyPlayedIds.slice(0, 3), ...likedTrackIds.slice(0, 3)]) {
      const track = trackMap.get(id);
      if (track && !track.isLocalUpload) {
        favoredArtists.add(track.artistName.split(',')[0].trim());
      }
    }
    for (const artist of Array.from(favoredArtists).slice(0, 2)) {
      pushChip({
        id: `local-artist-${artist.toLowerCase()}`,
        label: artist,
        query: `${artist} songs`,
        kind: 'taste',
      });
    }
    for (const mood of preferredMoods.slice(0, 2)) {
      pushChip({
        id: `mood-${mood.toLowerCase()}`,
        label: mood,
        query: `${mood} hindi songs`,
        kind: 'taste',
      });
    }
  }

  return chips.slice(0, 8);
}

const REGIONAL_LANGUAGE_RULES: Array<{
  langKey: string;
  pattern: RegExp;
}> = [
  {
    langKey: 'telugu',
    pattern:
      /[\u0C00-\u0C7F]|\b(telugu|tollywood|t-series\s*telugu|saregama\s*telugu|aditya\s*music|lahari\s*music|mango\s*music|zee\s*music\s*south|tips\s*telugu|geetha\s*arts|mythri|allu\s*arjun|mahesh\s*babu|prabhas|jr\s*ntr|ram\s*charan|pawan\s*kalyan|chiranjeevi|thaman|devi\s*sri\s*prasad)\b/i,
  },
  {
    langKey: 'tamil',
    pattern:
      /[\u0B80-\u0BFF]|\b(tamil|kollywood|sony\s*music\s*south|saregama\s*tamil|think\s*music|tips\s*tamil|anirudh|vijay\s*antony|thalapathy|dhanush|ilayaraja|gv\s*prakash)\b/i,
  },
  {
    langKey: 'malayalam',
    pattern:
      /[\u0D00-\u0D7F]|\b(malayalam|mollywood|saregama\s*malayalam|manorama\s*music|satyam\s*audios|mohanlal|mammootty|dulquer)\b/i,
  },
  {
    langKey: 'kannada',
    pattern:
      /[\u0C80-\u0CFF]|\b(kannada|sandalwood|anand\s*audio|jhankar\s*music|ashwini\s*recording|saregama\s*kannada|kiccha)\b/i,
  },
  {
    langKey: 'bhojpuri',
    pattern:
      /\b(bhojpuri|maghi|magahi|khortha|maithili|awadhi|angika|nagpuri|haryanvi|hariyanvi|wave\s*music|worldwide\s*records\s*bhojpuri|team\s*films|pawan\s*singh|khesari|nirahua|ritesh\s*pandey|amrapali|akanksha\s*dubey|arkestra|chhath|raushan\s*rohi|srishti\s*bharti|aashish\s*yadav|masoom\s*sharma|ban\s*kafila|sultanpuriya|pranjal\s*dahiya)\b/i,
  },
  {
    langKey: 'bengali',
    pattern: /[\u0980-\u09FF]|\b(bengali|bangla|svf|rabindra|anupam\s*roy)\b/i,
  },
  {
    langKey: 'marathi',
    pattern: /\b(marathi|everest\s*marathi|fountain\s*music\s*marathi|lavani)\b/i,
  },
];

/** Filters out regional South Indian / Bhojpuri / unselected regional songs from default suggestions. */
export function filterUnwantedRegionalYouTubeItems(
  items: YouTubeMusicItem[],
  musicLanguages: string[],
): YouTubeMusicItem[] {
  const activeSet = new Set(resolveActiveLanguages(musicLanguages).map((l) => l.key as string));
  for (const raw of musicLanguages) {
    const lower = raw.toLowerCase();
    for (const rule of REGIONAL_LANGUAGE_RULES) {
      if (lower.includes(rule.langKey)) activeSet.add(rule.langKey);
    }
  }

  return items.filter((item) => {
    const text = `${item.title} ${item.channelTitle}`;
    for (const rule of REGIONAL_LANGUAGE_RULES) {
      if (!activeSet.has(rule.langKey) && rule.pattern.test(text)) {
        return false;
      }
    }
    return true;
  });
}

/** Builds a language-aware search query for a chosen music release era. */
export function buildEraQueryForLanguages(
  era: MusicEraFilter,
  musicLanguages: string[],
): string {
  const active = resolveActiveLanguages(musicLanguages);
  const primary = active[0]?.shortLabel || 'Hindi';
  const langLead = primary === 'Hindi' ? 'Hindi Bollywood' : primary;
  if (era === 'classic-2021') {
    return `${langLead} evergreen hit songs official`;
  }
  if (era === '2021-2024') {
    return `${langLead} superhit songs 2022 2023 official`;
  }
  return `Latest ${langLead} new release songs official`;
}

/** Converts a saved YouTube history or playlist entry back into a playable YouTubeMusicItem. */
export function youtubeItemFromHistoryEntry(entry: YouTubeHistoryEntry): YouTubeMusicItem {
  return {
    videoId: entry.videoId,
    title: entry.title,
    channelTitle: entry.channelTitle,
    channelId: '',
    thumbnail: entry.thumbnail,
    publishedAt: '',
    durationSec: entry.durationSec,
    isShort: false,
    isLive: false,
    embeddable: true,
    viewCount: 0,
    viewsLabel: '',
    watchUrl: entry.watchUrl,
    regionCode: entry.regionCode || 'IN',
    source: 'youtube',
    isOfficialChannel: true,
  };
}

export interface RankYouTubeOptions {
  excludePlayed?: boolean;
  filterUnrequestedRegions?: boolean;
  era?: MusicEraFilter;
}

/**
 * Instagram-style Multi-Stage Recommendation Pipeline:
 * 1) Filter out Not Interested, unwanted regional tracks, and (optionally) already-played songs
 * 2) Hybrid weighted scoring across Taste, Mood Similarity, Official Quality, Collaborative/Search, and Era Freshness
 * 3) Final Artist Diversity reranking so no single artist floods back-to-back slots
 */
export function rankYouTubeItemsByTaste(
  items: YouTubeMusicItem[],
  ytHistory: YouTubeHistoryEntry[],
  musicLanguages: string[],
  tastePersonalization: boolean,
  options: RankYouTubeOptions = {},
): YouTubeMusicItem[] {
  if (items.length === 0) return items;

  const {
    excludePlayed = false,
    filterUnrequestedRegions = true,
    era = 'latest',
  } = options;

  const activity = getUserActivityState();
  const notInterestedSet = new Set(activity.notInterestedIds);
  const notInterestedArtistSet = new Set(activity.notInterestedArtists);
  const playedSet = new Set(ytHistory.map((h) => h.videoId));

  let candidates = items.filter((item) => !notInterestedSet.has(item.videoId));
  if (filterUnrequestedRegions) {
    candidates = filterUnwantedRegionalYouTubeItems(candidates, musicLanguages);
  }
  if (excludePlayed) {
    candidates = candidates.filter((item) => !playedSet.has(item.videoId));
  }
  if (candidates.length === 0) return excludePlayed ? [] : items;

  const activeLangKeys = resolveActiveLanguages(musicLanguages).map((l) => l.key);
  const likedSet = new Set(activity.likedVideoIds);
  const recentArtistTokens = tastePersonalization
    ? ytHistory
        .slice(0, 8)
        .map((h) => cleanArtistChannelName(h.channelTitle).toLowerCase())
        .filter((name) => name.length >= 3)
    : [];
  const lastPlayedId = ytHistory[0]?.videoId;
  const recentSearchTokens = activity.recentSearches
    .slice(0, 6)
    .flatMap((q) => q.toLowerCase().split(/\s+/))
    .filter((w) => w.length >= 3);

  const scored = candidates
    .map((item, idx) => {
      const hay = `${item.title} ${item.channelTitle}`.toLowerCase();
      const artistKey = cleanArtistChannelName(item.channelTitle).toLowerCase();

      // 1. Taste & Behaviour signal [0..1]
      let tasteRaw = 0;
      if (tastePersonalization) {
        if (likedSet.has(item.videoId)) tasteRaw += 0.45;
        tasteRaw += Math.min(0.4, (activity.completedCounts[item.videoId] || 0) * 0.25);
        tasteRaw += Math.min(0.35, Math.max(0, (activity.artistScores[artistKey] || 0) * 0.08));
        if (recentArtistTokens.some((tok) => hay.includes(tok))) tasteRaw += 0.35;
      }
      if (activeLangKeys.some((key) => LANGUAGE_HINTS[key]?.test(hay))) {
        tasteRaw += 0.4;
      }
      const tasteScore = Math.min(1, tasteRaw);

      // 2. Mood / Content similarity [0..1]
      const moods = extractYouTubeMoodTags(item.title, item.channelTitle);
      let moodRaw = 0;
      if (tastePersonalization && moods.length > 0) {
        moodRaw = moods.reduce((acc, m) => acc + Math.max(0, activity.moodScores[m] || 0) * 0.1, 0);
      }
      const moodScore = Math.min(1, moodRaw);

      // 3. Collaborative / Search intent affinity [0..1]
      const searchHits = recentSearchTokens.filter((tok) => hay.includes(tok)).length;
      const collabScore = Math.min(1, searchHits * 0.25);

      // 4. Official channel & view popularity [0..1]
      const viewScore = item.viewCount > 0 ? Math.min(0.5, Math.log10(item.viewCount + 1) / 16) : 0.15;
      const officialScore = (item.isOfficialChannel ? 0.5 : 0) + viewScore;

      // 5. Era & Release Freshness [0..1]
      let freshnessScore = item.videoId === lastPlayedId ? 0 : 0.55;
      const pubMs = item.publishedAt ? Date.parse(item.publishedAt) : NaN;
      if (Number.isFinite(pubMs)) {
        const pubYear = new Date(pubMs).getUTCFullYear();
        const ageDays = Math.max(0, (Date.now() - pubMs) / 86_400_000);
        if (era === 'latest') {
          freshnessScore = ageDays <= 90 ? 1.0 : ageDays <= 365 ? 0.8 : 0.35;
        } else if (era === '2021-2024') {
          freshnessScore = pubYear >= 2021 && pubYear <= 2024 ? 1.0 : 0.2;
        } else if (era === 'classic-2021') {
          freshnessScore = pubYear <= 2021 ? 1.0 : 0.15;
        }
      }

      const skipCount = activity.skippedCounts[item.videoId] || 0;
      const skipPenalty =
        skipCount * 0.35 + (notInterestedArtistSet.has(artistKey) ? 0.5 : 0);

      const finalScore =
        0.28 * tasteScore +
        0.18 * moodScore +
        0.14 * collabScore +
        0.22 * officialScore +
        0.18 * freshnessScore -
        skipPenalty;

      return { item, idx, artistKey, finalScore };
    })
    .sort((a, b) => (b.finalScore !== a.finalScore ? b.finalScore - a.finalScore : a.idx - b.idx));

  // Final Stage: Artist Diversity Reranking (avoid > 2 same-artist tracks consecutively)
  const result: YouTubeMusicItem[] = [];
  const pool = [...scored];
  while (pool.length > 0) {
    let pickIndex = 0;
    if (result.length >= 2) {
      const prev1 = cleanArtistChannelName(result[result.length - 1].channelTitle).toLowerCase();
      const prev2 = cleanArtistChannelName(result[result.length - 2].channelTitle).toLowerCase();
      if (prev1 && prev1 === prev2) {
        const altIdx = pool.findIndex((entry) => entry.artistKey !== prev1);
        if (altIdx !== -1) pickIndex = altIdx;
      }
    }
    const [chosen] = pool.splice(pickIndex, 1);
    if (chosen) result.push(chosen.item);
  }

  return result;
}

// ==================== Custom Media Playlists & Public Profiles ====================

function emitPlaylistUpdate(): void {
  window.dispatchEvent(new CustomEvent('dhun:media-playlists-updated'));
}

export function isLikedProfilePublic(): boolean {
  try {
    const raw = localStorage.getItem(LIKED_PROFILE_PUBLIC_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setLikedProfilePublic(isPublic: boolean): boolean {
  try {
    localStorage.setItem(LIKED_PROFILE_PUBLIC_KEY, String(isPublic));
    emitPlaylistUpdate();
  } catch {
    // Ignore storage errors
  }
  return isPublic;
}

export function getUserMediaPlaylists(): UserMediaPlaylist[] {
  try {
    const raw = localStorage.getItem(USER_MEDIA_PLAYLISTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is UserMediaPlaylist =>
        Boolean(p && typeof p === 'object' && 'id' in p && 'name' in p && Array.isArray((p as UserMediaPlaylist).tracks)),
    );
  } catch {
    return [];
  }
}

function saveUserMediaPlaylists(playlists: UserMediaPlaylist[]): void {
  try {
    localStorage.setItem(USER_MEDIA_PLAYLISTS_KEY, JSON.stringify(playlists));
    emitPlaylistUpdate();
  } catch {
    // Ignore storage errors
  }
}

export function createUserMediaPlaylist(
  name: string,
  ownerName: string,
  isPublic = true,
  initialTrack?: YouTubeMusicItem,
): UserMediaPlaylist {
  const cleanName = name.trim() || 'My Mix';
  const now = Date.now();
  const next: UserMediaPlaylist = {
    id: `mpl-${now}`,
    name: cleanName,
    ownerName: ownerName.trim() || 'Dhun Listener',
    isPublic,
    createdAt: now,
    updatedAt: now,
    tracks: initialTrack ? [toYouTubeHistoryEntry(initialTrack)] : [],
  };
  const current = getUserMediaPlaylists();
  saveUserMediaPlaylists([next, ...current].slice(0, 40));
  return next;
}

export function addTrackToMediaPlaylist(
  playlistId: string,
  item: YouTubeMusicItem,
): UserMediaPlaylist[] {
  const current = getUserMediaPlaylists();
  const entry = toYouTubeHistoryEntry(item);
  const next = current.map((pl) => {
    if (pl.id !== playlistId) return pl;
    const deduped = [entry, ...pl.tracks.filter((t) => t.videoId !== item.videoId)].slice(0, 100);
    return { ...pl, updatedAt: Date.now(), tracks: deduped };
  });
  saveUserMediaPlaylists(next);
  return next;
}

export function removeTrackFromMediaPlaylist(
  playlistId: string,
  videoId: string,
): UserMediaPlaylist[] {
  const next = getUserMediaPlaylists().map((pl) =>
    pl.id !== playlistId
      ? pl
      : { ...pl, updatedAt: Date.now(), tracks: pl.tracks.filter((t) => t.videoId !== videoId) },
  );
  saveUserMediaPlaylists(next);
  return next;
}

export function toggleMediaPlaylistPublic(playlistId: string): UserMediaPlaylist[] {
  const next = getUserMediaPlaylists().map((pl) =>
    pl.id !== playlistId ? pl : { ...pl, isPublic: !pl.isPublic, updatedAt: Date.now() },
  );
  saveUserMediaPlaylists(next);
  return next;
}

export function renameUserMediaPlaylist(
  playlistId: string,
  newName: string,
): UserMediaPlaylist[] {
  const clean = newName.trim();
  if (!clean) return getUserMediaPlaylists();
  const next = getUserMediaPlaylists().map((pl) =>
    pl.id !== playlistId ? pl : { ...pl, name: clean, updatedAt: Date.now() },
  );
  saveUserMediaPlaylists(next);
  return next;
}

export function deleteUserMediaPlaylist(playlistId: string): UserMediaPlaylist[] {
  const next = getUserMediaPlaylists().filter((pl) => pl.id !== playlistId);
  saveUserMediaPlaylists(next);
  return next;
}

/**
 * Builds the bottom-of-Home Suggested Public Playlists showcase:
 * combines the user's Public Liked Songs Profile, Public custom playlists, and curated mixes from verified live tracks.
 */
export function buildSuggestedPublicPlaylists(
  ownerName: string,
  trendingPool: YouTubeMusicItem[],
): UserMediaPlaylist[] {
  const act = getUserActivityState();
  const userPlaylists = getUserMediaPlaylists();
  const result: UserMediaPlaylist[] = [];

  if (isLikedProfilePublic() && act.likedVideos.length > 0) {
    result.push({
      id: LIKED_MEDIA_PLAYLIST_ID,
      name: `${ownerName || 'My'} Liked Hits`,
      ownerName: ownerName || 'You',
      isPublic: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      tracks: act.likedVideos,
    });
  }

  for (const pl of userPlaylists) {
    if (pl.isPublic) result.push(pl);
  }

  const normalizedPool = trendingPool.map(toYouTubeHistoryEntry);
  const bollywoodTracks = trendingPool
    .filter((i) => /hindi|bollywood|t-series|zee music|sony music india|saregama|yrf/i.test(`${i.title} ${i.channelTitle}`))
    .slice(0, 8)
    .map(toYouTubeHistoryEntry);
  const punjabiOrPop = trendingPool
    .filter((i) => /punjabi|speed records|desi melodies|pop|vevo|english/i.test(`${i.title} ${i.channelTitle}`))
    .slice(0, 8)
    .map(toYouTubeHistoryEntry);

  const communitySeeds: Array<{
    id: string;
    name: string;
    ownerName: string;
    tracks: YouTubeHistoryEntry[];
    discoveryQuery: string;
  }> = [
    {
      id: 'community-new-drops',
      name: 'Bollywood New Drops',
      ownerName: 'Riya M. · Public',
      tracks: bollywoodTracks.length >= 2 ? bollywoodTracks : normalizedPool.slice(0, 6),
      discoveryQuery: 'Latest Hindi Bollywood New Songs official',
    },
    {
      id: 'community-drive-mix',
      name: 'Punjabi & Pop Drive',
      ownerName: 'Kabir S. · Public',
      tracks: punjabiOrPop.length >= 2 ? punjabiOrPop : normalizedPool.slice(2, 8),
      discoveryQuery: 'Latest Punjabi Pop Hit Songs official',
    },
    {
      id: 'community-arijit-sufi',
      name: 'Romantic & Late Night',
      ownerName: 'Ananya D. · Public',
      tracks: normalizedPool.filter((t) => MOOD_PATTERNS.romantic.test(t.title)).slice(0, 6),
      discoveryQuery: 'Arijit Singh Atif Aslam Romantic Hit Songs',
    },
  ];

  for (const seed of communitySeeds) {
    result.push({
      id: seed.id,
      name: seed.name,
      ownerName: seed.ownerName,
      isPublic: true,
      createdAt: 0,
      updatedAt: 0,
      tracks: seed.tracks,
      isCommunityCurated: true,
      discoveryQuery: seed.discoveryQuery,
    });
  }

  return result;
}
