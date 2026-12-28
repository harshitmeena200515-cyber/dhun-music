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
    window.dispatchEvent(new CustomEvent('dhun:yt-history-updated'));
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

export function rankYouTubeItemsByTaste(
  items: YouTubeMusicItem[],
  ytHistory: YouTubeHistoryEntry[],
  musicLanguages: string[],
  tastePersonalization: boolean,
): YouTubeMusicItem[] {
  if (items.length <= 1) return items;

  const activeLangKeys = resolveActiveLanguages(musicLanguages).map((l) => l.key);
  const recentArtistTokens = tastePersonalization
    ? ytHistory
        .slice(0, 8)
        .map((h) => cleanArtistChannelName(h.channelTitle).toLowerCase())
        .filter((name) => name.length >= 3)
    : [];
  const lastPlayedId = ytHistory[0]?.videoId;

  return [...items]
    .map((item, idx) => {
      let score = 0;
      const hay = `${item.title} ${item.channelTitle}`.toLowerCase();

      if (recentArtistTokens.some((token) => hay.includes(token))) {
        score += 20;
      }

      for (const key of activeLangKeys) {
        if (LANGUAGE_HINTS[key]?.test(hay)) {
          score += 10;
        }
      }

      if (item.videoId === lastPlayedId) {
        score -= 3;
      }

      return { item, idx, score };
    })
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx))
    .map((entry) => entry.item);
}
