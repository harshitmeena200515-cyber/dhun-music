import type { Track } from '../types';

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
