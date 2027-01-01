import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// ==================== IN-MEMORY CACHE & RATE LIMITER ====================

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const responseCache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 200;

function getCached<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

// Fixed-window per-IP rate limiter to protect external API quotas
const rateWindowMap = new Map<string, { count: number; resetAt: number }>();

function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const record = rateWindowMap.get(key);

    if (!record || now > record.resetAt) {
      rateWindowMap.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (record.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    record.count += 1;
    next();
  };
}

// ==================== YOUTUBE QUOTA TRACKER & CIRCUIT BREAKER ====================

let ytQuotaDate = new Date().toISOString().slice(0, 10);
let ytQuotaUsedUnits = 0;
let ytQuotaCooldownUntilMs = 0;
const YT_DAILY_QUOTA_LIMIT = 10000;

function resetQuotaIfNewDay(): void {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== ytQuotaDate) {
    ytQuotaDate = today;
    ytQuotaUsedUnits = 0;
    ytQuotaCooldownUntilMs = 0;
  }
}

function addYouTubeQuotaUnits(units: number): void {
  resetQuotaIfNewDay();
  ytQuotaUsedUnits += units;
}

function markYouTubeQuotaExhausted(): void {
  resetQuotaIfNewDay();
  // Cooldown 15 minutes so we never hammer Google with automatic retries on quota exhaustion
  ytQuotaCooldownUntilMs = Date.now() + 15 * 60_000;
}

function isYouTubeQuotaInCooldown(): boolean {
  resetQuotaIfNewDay();
  return ytQuotaCooldownUntilMs > Date.now();
}

function getYouTubeQuotaSnapshot() {
  resetQuotaIfNewDay();
  const exhausted = isYouTubeQuotaInCooldown() || ytQuotaUsedUnits >= YT_DAILY_QUOTA_LIMIT;
  return {
    usedUnits: ytQuotaUsedUnits,
    dailyLimitUnits: YT_DAILY_QUOTA_LIMIT,
    exhausted,
    cooldownUntil:
      ytQuotaCooldownUntilMs > Date.now()
        ? new Date(ytQuotaCooldownUntilMs).toISOString()
        : null,
  };
}

// ==================== HELPERS & SANITIZATION ====================

const ALLOWED_REGIONS = new Set(['IN', 'US', 'GB', 'AE', 'CA', 'AU', 'PK', 'BD']);
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const PAGE_TOKEN_RE = /^[A-Za-z0-9_-]{1,64}$/;

const LANGUAGE_MUSIC_SUGGESTIONS: Record<string, string[]> = {
  hindi: [
    'Arijit Singh hits',
    'Shreya Ghoshal acoustic',
    'Pritam Bollywood songs',
    'Anuv Jain indie',
    'Monsoon Indie Hindi',
    'Bollywood Unplugged Sessions',
  ],
  punjabi: [
    'Diljit Dosanjh latest',
    'AP Dhillon',
    'Karan Aujla',
    'Punjabi Pop 2026',
    'Shubh Punjabi hits',
    'Sidhu Moose Wala classics',
  ],
  english: [
    'The Weeknd',
    'Coldplay live',
    'Midnight Chill Acoustic',
    'Billie Eilish acoustic',
    'Dua Lipa pop hits',
    'Lo-Fi Chill Beats',
  ],
  tamil: [
    'Anirudh Ravichander hits',
    'AR Rahman Tamil classics',
    'Sid Sriram Tamil melodies',
    'Harris Jayaraj unplugged',
  ],
  bengali: [
    'Anupam Roy acoustic',
    'Arijit Singh Bengali songs',
    'Fossils Bengali rock',
    'Rabindra Sangeet modern',
  ],
  marathi: [
    'Ajay-Atul Marathi hits',
    'Shreya Ghoshal Marathi songs',
    'Avadhoot Gupte unplugged',
  ],
  urdu: [
    'Atif Aslam unplugged',
    'Coke Studio Pakistan',
    'Rahat Fateh Ali Khan qawwali',
    'Sufi Ghazal live',
  ],
};

const CURATED_MUSIC_SUGGESTIONS = [
  'Arijit Singh hits',
  'AR Rahman classics',
  'Shreya Ghoshal acoustic',
  'Diljit Dosanjh latest',
  'Pritam Bollywood songs',
  'AP Dhillon',
  'Anuv Jain indie',
  'Prateek Kuhad',
  'Coke Studio India',
  'Lo-Fi Hindi beats',
  'Indian Classical Raga Yaman',
  'Sufi Ghazal live',
  'Karan Aujla',
  'Atif Aslam unplugged',
  'The Weeknd',
  'Coldplay live',
  'Midnight Chill Acoustic',
  'Monsoon Indie Hindi',
  'Punjabi Pop 2026',
  'Bollywood Unplugged Sessions',
];

function parseIsoDurationSec(iso: string | undefined): number {
  if (!iso) return 0;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!match) return 0;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

function formatCompactCount(raw: string | number | undefined): string {
  const n = Number(raw || 0);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function sanitizeRegion(raw: unknown): string {
  const code = String(raw || 'IN').trim().toUpperCase();
  return ALLOWED_REGIONS.has(code) ? code : 'IN';
}

function sanitizeMaxResults(raw: unknown, fallback: number, maxCap: number): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.min(maxCap, Math.floor(parsed)));
}

function sanitizeQuery(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .slice(0, 100);
}

function sanitizePageToken(raw: unknown): string | null {
  const token = String(raw || '').trim();
  if (!token) return null;
  return PAGE_TOKEN_RE.test(token) ? token : null;
}

interface NormalizedYouTubeItem {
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
  isOfficialChannel: boolean;
}

const OFFICIAL_CHANNEL_RE =
  /(t-series|sony\s*music|zee\s*music|\byrf\b|saregama|tips\s*official|tips\s*industries|speed\s*records|aditya\s*music|lahari\s*music|times\s*music|desi\s*melodies|white\s*hill|coke\s*studio|vevo|warner\s*music|universal\s*music|atlantic\s*records|republic\s*records|interscope|columbia\s*records|def\s*jam|eros\s*now|shemaroo|geet\s*mp3|jass\s*records|tseries|wyb|vyrlofficials|-\s*topic$)/i;

const UGC_SPAM_TITLE_RE =
  /(whatsapp\s*status|full\s*screen\s*status|\bstatus\s*video\b|reaction\s*video|how\s*to\s*play|piano\s*tutorial|guitar\s*lesson|karaoke|instrumental\s*cover|\bcover\s*by\b|ai\s*cover|ringtone|8d\s*audio|slowed\s*[\+&]?\s*reverb|mashup\s*mix|fan\s*made|\bvlog\b|unboxing|aesthetic\s*lyrics)/i;

function isOfficialMusicChannel(channelTitle: string): boolean {
  return OFFICIAL_CHANNEL_RE.test(channelTitle);
}

function scoreOfficialMusicItem(
  item: NormalizedYouTubeItem,
  rawQuery: string,
  era: string = 'latest',
): number {
  let score = 0;
  const qLower = rawQuery.trim().toLowerCase();
  const titleLower = item.title.toLowerCase();
  const channelLower = item.channelTitle.toLowerCase();

  if (qLower.length >= 2) {
    const tokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
    const hits = tokens.filter((t) => titleLower.includes(t) || channelLower.includes(t)).length;
    if (titleLower.includes(qLower)) score += 60;
    else if (tokens.length > 0) score += Math.round((hits / tokens.length) * 45);
  }

  if (item.isOfficialChannel) score += 65;
  if (/-\s*topic$/i.test(item.channelTitle) || /vevo$/i.test(channelLower)) score += 22;
  if (/(official\s*(music\s*)?video|official\s*audio|lyrical|full\s*video|song)/i.test(titleLower)) {
    score += 22;
  }

  // Era-aware release freshness boost
  if (item.publishedAt) {
    const pubMs = Date.parse(item.publishedAt);
    const ageDays = (Date.now() - pubMs) / 86_400_000;
    const pubYear = Number.isFinite(pubMs) ? new Date(pubMs).getUTCFullYear() : 0;
    if (era === '2021-2024') {
      if (pubYear >= 2021 && pubYear <= 2024) score += 45;
    } else if (era === 'classic-2021') {
      if (pubYear > 0 && pubYear <= 2021) score += 45;
    } else if (item.isOfficialChannel || item.viewCount >= 500_000) {
      if (Number.isFinite(ageDays) && ageDays >= 0) {
        if (ageDays <= 30) score += 38;
        else if (ageDays <= 90) score += 26;
        else if (ageDays <= 180) score += 14;
      }
    }
  }

  // Strong view-count authority signal so official label releases outrank user uploads
  if (item.viewCount > 0) {
    score += Math.min(35, Math.log10(item.viewCount + 1) * 4.5);
  }

  // Prefer full songs/music videos over Shorts
  if (!item.isShort && item.durationSec >= 90) score += 20;
  else if (item.isShort || (item.durationSec > 0 && item.durationSec <= 60)) score -= 50;

  // Demote fan covers / creator uploads / tutorials / status spam unless explicitly queried
  const wantsAlt = /(lofi|slowed|cover|karaoke|status|remix|tutorial|shorts)/i.test(qLower);
  if (!wantsAlt && UGC_SPAM_TITLE_RE.test(item.title)) {
    score -= 65;
  }

  return score;
}

const SERVER_REGIONAL_FILTERS: Array<{ key: string; re: RegExp }> = [
  {
    key: 'telugu',
    re: /[\u0C00-\u0C7F]|\b(telugu|tollywood|t-series\s*telugu|saregama\s*telugu|aditya\s*music|lahari\s*music|mango\s*music|zee\s*music\s*south|tips\s*telugu|geetha\s*arts|mythri|allu\s*arjun|mahesh\s*babu|prabhas|jr\s*ntr|ram\s*charan|pawan\s*kalyan|chiranjeevi|thaman|devi\s*sri\s*prasad)\b/i,
  },
  {
    key: 'tamil',
    re: /[\u0B80-\u0BFF]|\b(tamil|kollywood|sony\s*music\s*south|saregama\s*tamil|think\s*music|tips\s*tamil|anirudh|vijay\s*antony|thalapathy|dhanush|ilayaraja|gv\s*prakash)\b/i,
  },
  {
    key: 'malayalam',
    re: /[\u0D00-\u0D7F]|\b(malayalam|mollywood|saregama\s*malayalam|manorama\s*music|satyam\s*audios|mohanlal|mammootty|dulquer)\b/i,
  },
  {
    key: 'kannada',
    re: /[\u0C80-\u0CFF]|\b(kannada|sandalwood|anand\s*audio|jhankar\s*music|ashwini\s*recording|saregama\s*kannada|kiccha)\b/i,
  },
  {
    key: 'bhojpuri',
    re: /\b(bhojpuri|maghi|magahi|khortha|maithili|awadhi|angika|nagpuri|haryanvi|hariyanvi|wave\s*music|worldwide\s*records\s*bhojpuri|team\s*films|pawan\s*singh|khesari|nirahua|ritesh\s*pandey|amrapali|akanksha\s*dubey|arkestra|chhath|raushan\s*rohi|srishti\s*bharti|aashish\s*yadav|masoom\s*sharma|ban\s*kafila|sultanpuriya|pranjal\s*dahiya)\b/i,
  },
];

function sanitizeEra(raw: unknown): 'latest' | '2021-2024' | 'classic-2021' | 'all' {
  if (raw === '2021-2024' || raw === 'classic-2021' || raw === 'all') return raw;
  return 'latest';
}

interface YouTubeApiVideoRecord {
  id?: string | { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    channelId?: string;
    publishedAt?: string;
    liveBroadcastContent?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  contentDetails?: {
    duration?: string;
  };
  statistics?: {
    viewCount?: string;
  };
  status?: {
    embeddable?: boolean;
  };
}

interface YouTubeErrorPayload {
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
}

function normalizeYouTubeRecord(
  item: YouTubeApiVideoRecord,
  regionCode: string,
): NormalizedYouTubeItem | null {
  const rawId = typeof item.id === 'string' ? item.id : item.id?.videoId || '';
  if (!VIDEO_ID_RE.test(rawId)) return null;

  const durationSec = parseIsoDurationSec(item.contentDetails?.duration);
  const viewCount = Number(item.statistics?.viewCount || 0) || 0;
  const isLive =
    item.snippet?.liveBroadcastContent === 'live' ||
    (item.contentDetails?.duration === 'P0D' && durationSec === 0);
  const thumb =
    item.snippet?.thumbnails?.high?.url ||
    item.snippet?.thumbnails?.medium?.url ||
    item.snippet?.thumbnails?.default?.url ||
    '';

  const channelTitle = item.snippet?.channelTitle || 'YouTube Artist';
  return {
    videoId: rawId,
    title: item.snippet?.title || 'Untitled Music Video',
    channelTitle,
    channelId: item.snippet?.channelId || '',
    thumbnail: thumb,
    publishedAt: item.snippet?.publishedAt || '',
    durationSec,
    isShort: !isLive && durationSec > 0 && durationSec <= 60,
    isLive,
    embeddable: item.status?.embeddable !== false,
    viewCount,
    viewsLabel: viewCount > 0 ? `${formatCompactCount(viewCount)} views` : '',
    watchUrl: `https://www.youtube.com/watch?v=${rawId}`,
    regionCode,
    source: 'youtube',
    isOfficialChannel: isOfficialMusicChannel(channelTitle),
  };
}

function classifyYouTubeApiError(
  httpStatus: number,
  payload: YouTubeErrorPayload,
): { status: number; code: string; error: string } {
  const reason = payload.error?.errors?.[0]?.reason || '';
  const msg = (payload.error?.message || '').toLowerCase();

  if (
    reason === 'quotaExceeded' ||
    reason === 'dailyLimitExceeded' ||
    reason === 'rateLimitExceeded' ||
    msg.includes('quota')
  ) {
    markYouTubeQuotaExhausted();
    return {
      status: 429,
      code: 'YOUTUBE_QUOTA_EXCEEDED',
      error:
        'YouTube Data API daily quota limit reached (10,000 units/day). Automatic retries are paused—your local music library remains fully playable.',
    };
  }

  if (
    reason === 'keyInvalid' ||
    reason === 'accessNotConfigured' ||
    reason === 'ipRefererBlocked' ||
    msg.includes('api key not valid') ||
    httpStatus === 400 ||
    httpStatus === 403
  ) {
    return {
      status: 403,
      code: 'YOUTUBE_KEY_INVALID',
      error:
        'YouTube API key is invalid or YouTube Data API v3 is not enabled for this key. Verify YOUTUBE_API_KEY in .env or Secrets.',
    };
  }

  return {
    status: 502,
    code: 'YOUTUBE_API_ERROR',
    error: 'Unable to fetch results from YouTube Data API v3 right now. Please try again later.',
  };
}

interface NormalizedInstagramAudioItem {
  id: string;
  title: string;
  artistName: string;
  audioType: 'music' | 'original_sound';
  durationSec: number;
  coverArtwork: string;
  isExplicit: boolean;
  trendingRank?: number;
}

function getYouTubeApiKey(): string {
  const direct = process.env.YOUTUBE_API_KEY;
  const fallbackKey =
    direct !== undefined
      ? direct
      : Object.entries(process.env).find(([k]) => k.toLowerCase() === 'youtube_api_key')?.[1];

  let cleaned = (fallbackKey || '').trim().replace(/^['"]|['"]$/g, '');
  if (/^youtube_api_key\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/^youtube_api_key\s*=/i, '').trim().replace(/^['"]|['"]$/g, '');
  }
  if (!cleaned || /PASTE_YOUR|YOUR_.*KEY/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

// ==================== EXPRESS APP & API ROUTES ====================

/**
 * Creates the Express application with all `/api/*` routes registered,
 * suitable for both local/container server execution and Vercel serverless.
 */
export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  const mediaLimiter = createRateLimiter(35, 60_000);
  const searchLimiter = createRateLimiter(18, 60_000);

  // 1. Configuration & Quota Status (never exposes secret values)
  app.get('/api/media/status', (_req: Request, res: Response) => {
    const youtubeConfigured = Boolean(getYouTubeApiKey());
    const instagramConfigured = Boolean(
      process.env.META_ACCESS_TOKEN?.trim() && process.env.IG_BUSINESS_ACCOUNT_ID?.trim(),
    );

    res.json({
      youtube: {
        configured: youtubeConfigured,
        quota: getYouTubeQuotaSnapshot(),
      },
      instagram: {
        configured: instagramConfigured,
        hasAccessToken: Boolean(process.env.META_ACCESS_TOKEN?.trim()),
        hasAccountId: Boolean(process.env.IG_BUSINESS_ACCOUNT_ID?.trim()),
      },
    });
  });

  // 2. Zero-Quota Search Suggestions (0 API units — protects 100-unit search.list budget)
  app.get('/api/media/youtube/suggestions', (req: Request, res: Response) => {
    const q = sanitizeQuery(req.query.q).toLowerCase();
    const rawLangs = sanitizeQuery(req.query.langs).toLowerCase();
    const langKeys = rawLangs
      .split(',')
      .map((item) => item.trim())
      .filter((key) => Boolean(LANGUAGE_MUSIC_SUGGESTIONS[key]));

    const langPool =
      langKeys.length > 0
        ? Array.from(
            new Set([
              ...langKeys.flatMap((key) => LANGUAGE_MUSIC_SUGGESTIONS[key] || []),
              ...CURATED_MUSIC_SUGGESTIONS,
            ]),
          )
        : CURATED_MUSIC_SUGGESTIONS;

    if (!q) {
      res.json({ suggestions: langPool.slice(0, 8) });
      return;
    }

    const matched = langPool.filter((s) => s.toLowerCase().includes(q));
    const derived = [
      `${q} official song`,
      `${q} acoustic live`,
      `${q} full album`,
      `${q} slowed reverb`,
    ];

    const merged = Array.from(new Set([...matched, ...derived])).slice(0, 6);
    res.json({ suggestions: merged });
  });

  // 3. YouTube Data API v3 — Trending Music Charts (1 quota unit/page, 10-min cache)
  app.get('/api/media/youtube/trending', mediaLimiter, async (req: Request, res: Response) => {
    const apiKey = getYouTubeApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: 'YOUTUBE_NOT_CONFIGURED',
        error: 'YOUTUBE_API_KEY is not configured on the server. Add it in .env or Secrets.',
      });
      return;
    }

    const regionCode = sanitizeRegion(req.query.region);
    const maxResults = sanitizeMaxResults(req.query.maxResults, 16, 25);
    const pageToken = sanitizePageToken(req.query.pageToken);
    const langsParam = typeof req.query.langs === 'string' ? req.query.langs.toLowerCase().trim() : 'hindi,english,punjabi';
    const era = sanitizeEra(req.query.era);
    const cacheKey = `yt:trending:${regionCode}:${maxResults}:${langsParam || 'default'}:${era}:${pageToken || 'first'}`;

    const cached = getCached<{
      items: NormalizedYouTubeItem[];
      nextPageToken: string | null;
      totalResults: number;
      fetchedAt: string;
    }>(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true, quota: getYouTubeQuotaSnapshot() });
      return;
    }

    if (isYouTubeQuotaInCooldown() || getYouTubeQuotaSnapshot().usedUnits + 1 > YT_DAILY_QUOTA_LIMIT) {
      res.status(429).json({
        code: 'YOUTUBE_QUOTA_EXCEEDED',
        error:
          'YouTube Data API daily quota limit reached. Automatic retries are paused to protect quota.',
        quota: getYouTubeQuotaSnapshot(),
      });
      return;
    }

    try {
      // Fetch 50 trending candidates (same 1 quota unit flat) so Hindi/English/Punjabi curation stays rich after regional filtering
      const url = new URL('https://www.googleapis.com/youtube/v3/videos');
      url.searchParams.set('part', 'snippet,contentDetails,statistics,status');
      url.searchParams.set('chart', 'mostPopular');
      url.searchParams.set('videoCategoryId', '10'); // Music category
      url.searchParams.set('regionCode', regionCode);
      url.searchParams.set('maxResults', '50');
      if (pageToken) {
        url.searchParams.set('pageToken', pageToken);
      }
      url.searchParams.set('key', apiKey);

      const apiRes = await fetch(url.toString(), {
        signal: AbortSignal.timeout(10_000),
      });
      addYouTubeQuotaUnits(1);

      if (!apiRes.ok) {
        const errBody = (await apiRes.json().catch(() => ({}))) as YouTubeErrorPayload;
        const classified = classifyYouTubeApiError(apiRes.status, errBody);
        res.status(classified.status).json({
          code: classified.code,
          error: classified.error,
          quota: getYouTubeQuotaSnapshot(),
        });
        return;
      }

      const payload = (await apiRes.json()) as {
        items?: YouTubeApiVideoRecord[];
        nextPageToken?: string;
        pageInfo?: { totalResults?: number };
      };
      const rawItems = (payload.items || [])
        .map((it) => normalizeYouTubeRecord(it, regionCode))
        .filter((it): it is NormalizedYouTubeItem => Boolean(it));

      const requestedLangSet = new Set(langsParam.split(',').map((s) => s.trim()).filter(Boolean));
      const allowAllRegions = requestedLangSet.has('all');
      const passesRegionFilter = (item: NormalizedYouTubeItem) => {
        if (allowAllRegions) return true;
        const hay = `${item.title} ${item.channelTitle}`;
        return !SERVER_REGIONAL_FILTERS.some(
          (rule) => !requestedLangSet.has(rule.key) && rule.re.test(hay),
        );
      };

      const regionOfficialFiltered = rawItems.filter(
        (item) => passesRegionFilter(item) && (item.isOfficialChannel || allowAllRegions),
      );

      let combinedPool = [...regionOfficialFiltered];

      // If national IN trending is dominated by regional folk/South tracks, supplement with hourly-cached official Hindi/Pop releases
      if (!allowAllRegions && combinedPool.length < 10) {
        const supplementCacheKey = `yt:trending:supplement:${regionCode}:${Array.from(requestedLangSet).sort().join(',')}`;
        let extra = getCached<NormalizedYouTubeItem[]>(supplementCacheKey);
        if (!extra && !isYouTubeQuotaInCooldown() && getYouTubeQuotaSnapshot().usedUnits + 101 <= YT_DAILY_QUOTA_LIMIT) {
          try {
            const langTerms = requestedLangSet.has('punjabi') && !requestedLangSet.has('hindi')
              ? 'Latest Punjabi Hit Songs official Speed Records'
              : requestedLangSet.has('english') && !requestedLangSet.has('hindi')
                ? 'Top Pop Official Music Video VEVO'
                : 'Latest Hindi Bollywood New Song T-Series Zee Music Sony Music';
            const supSearchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
            supSearchUrl.searchParams.set('part', 'snippet');
            supSearchUrl.searchParams.set('type', 'video');
            supSearchUrl.searchParams.set('videoCategoryId', '10');
            supSearchUrl.searchParams.set('regionCode', regionCode);
            supSearchUrl.searchParams.set('maxResults', '18');
            supSearchUrl.searchParams.set('q', langTerms);
            supSearchUrl.searchParams.set('key', apiKey);

            const supRes = await fetch(supSearchUrl.toString(), { signal: AbortSignal.timeout(8_000) });
            addYouTubeQuotaUnits(100);
            if (supRes.ok) {
              const supData = (await supRes.json()) as { items?: YouTubeApiVideoRecord[] };
              const supIds = (supData.items || [])
                .map((it) => (typeof it.id === 'string' ? it.id : it.id?.videoId || ''))
                .filter((id) => VIDEO_ID_RE.test(id));
              if (supIds.length > 0) {
                const detUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
                detUrl.searchParams.set('part', 'snippet,contentDetails,statistics,status');
                detUrl.searchParams.set('id', supIds.join(','));
                detUrl.searchParams.set('key', apiKey);
                const detRes = await fetch(detUrl.toString(), { signal: AbortSignal.timeout(8_000) });
                addYouTubeQuotaUnits(1);
                if (detRes.ok) {
                  const detJson = (await detRes.json()) as { items?: YouTubeApiVideoRecord[] };
                  extra = (detJson.items || [])
                    .map((it) => normalizeYouTubeRecord(it, regionCode))
                    .filter((it): it is NormalizedYouTubeItem => Boolean(it && !it.isShort && it.isOfficialChannel && passesRegionFilter(it)));
                  setCached(supplementCacheKey, extra, 60 * 60_000);
                }
              }
            }
          } catch {
            // Non-fatal fallback
          }
        }
        if (extra && extra.length > 0) {
          const seenIds = new Set(combinedPool.map((it) => it.videoId));
          for (const it of extra) {
            if (!seenIds.has(it.videoId)) {
              seenIds.add(it.videoId);
              combinedPool.push(it);
            }
          }
        }
      }

      const candidatePool =
        combinedPool.length >= 4
          ? combinedPool
          : rawItems.filter(passesRegionFilter).length >= 4
            ? rawItems.filter(passesRegionFilter)
            : rawItems;
      const items = [...candidatePool]
        .sort((a, b) => scoreOfficialMusicItem(b, '', era) - scoreOfficialMusicItem(a, '', era))
        .slice(0, maxResults);

      const result = {
        items,
        nextPageToken: payload.nextPageToken || null,
        totalResults: payload.pageInfo?.totalResults || items.length,
        fetchedAt: new Date().toISOString(),
      };
      setCached(cacheKey, result, 10 * 60_000);
      res.json({ ...result, cached: false, quota: getYouTubeQuotaSnapshot() });
    } catch {
      res.status(502).json({
        code: 'YOUTUBE_NETWORK_ERROR',
        error: 'Could not reach YouTube Data API v3. Check your internet connection and retry.',
      });
    }
  });

  // 4. YouTube Data API v3 — Paginated Music Search (100 + 1 quota units/page, 15-min cache)
  app.get('/api/media/youtube/search', searchLimiter, async (req: Request, res: Response) => {
    const q = sanitizeQuery(req.query.q);
    if (q.length < 2) {
      res.status(400).json({
        code: 'INVALID_QUERY',
        error: 'Enter at least 2 characters to search YouTube music.',
      });
      return;
    }

    const apiKey = getYouTubeApiKey();
    if (!apiKey) {
      res.status(503).json({
        code: 'YOUTUBE_NOT_CONFIGURED',
        error: 'YOUTUBE_API_KEY is not configured on the server. Add it in .env or Secrets.',
      });
      return;
    }

    const regionCode = sanitizeRegion(req.query.region);
    const maxResults = sanitizeMaxResults(req.query.maxResults, 12, 20);
    const pageToken = sanitizePageToken(req.query.pageToken);
    const era = sanitizeEra(req.query.era);
    const cacheKey = `yt:search:${regionCode}:${maxResults}:${era}:${pageToken || 'first'}:${q.toLowerCase()}`;

    const cached = getCached<{
      items: NormalizedYouTubeItem[];
      nextPageToken: string | null;
      totalResults: number;
      fetchedAt: string;
    }>(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true, quota: getYouTubeQuotaSnapshot() });
      return;
    }

    if (
      isYouTubeQuotaInCooldown() ||
      getYouTubeQuotaSnapshot().usedUnits + 101 > YT_DAILY_QUOTA_LIMIT
    ) {
      res.status(429).json({
        code: 'YOUTUBE_QUOTA_EXCEEDED',
        error:
          'Daily YouTube search quota reached (search.list costs 100 units/page). Try cached searches, trending charts, or local music.',
        quota: getYouTubeQuotaSnapshot(),
      });
      return;
    }

    try {
      // Fetch 25 candidates (same 100 units) without limiting to videoEmbeddable=true so official
      // music labels (T-Series, Sony Music, Zee Music, VEVO, YRF) are never omitted in favor of UGC.
      const fetchPoolSize = Math.max(maxResults, 24);
      const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
      searchUrl.searchParams.set('part', 'snippet');
      searchUrl.searchParams.set('type', 'video');
      searchUrl.searchParams.set('videoCategoryId', '10'); // Music
      searchUrl.searchParams.set('videoLicense', 'any');
      searchUrl.searchParams.set('regionCode', regionCode);
      searchUrl.searchParams.set('maxResults', String(fetchPoolSize));
      searchUrl.searchParams.set('q', q);
      if (era === '2021-2024') {
        searchUrl.searchParams.set('publishedAfter', '2021-01-01T00:00:00Z');
        searchUrl.searchParams.set('publishedBefore', '2024-12-31T23:59:59Z');
      } else if (era === 'classic-2021') {
        searchUrl.searchParams.set('publishedBefore', '2021-12-31T23:59:59Z');
      }
      if (pageToken) {
        searchUrl.searchParams.set('pageToken', pageToken);
      }
      searchUrl.searchParams.set('key', apiKey);

      const searchRes = await fetch(searchUrl.toString(), {
        signal: AbortSignal.timeout(10_000),
      });
      addYouTubeQuotaUnits(100);

      if (!searchRes.ok) {
        const errBody = (await searchRes.json().catch(() => ({}))) as YouTubeErrorPayload;
        const classified = classifyYouTubeApiError(searchRes.status, errBody);
        res.status(classified.status).json({
          code: classified.code,
          error: classified.error,
          quota: getYouTubeQuotaSnapshot(),
        });
        return;
      }

      const searchData = (await searchRes.json()) as {
        items?: YouTubeApiVideoRecord[];
        nextPageToken?: string;
        pageInfo?: { totalResults?: number };
      };
      const rawSearchItems = searchData.items || [];
      const ids = rawSearchItems
        .map((it) => (typeof it.id === 'string' ? it.id : it.id?.videoId || ''))
        .filter((id) => VIDEO_ID_RE.test(id));

      let items: NormalizedYouTubeItem[] = [];

      if (ids.length > 0) {
        // Batched videos.list costs only 1 quota unit for up to 50 video IDs
        const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
        detailsUrl.searchParams.set('part', 'snippet,contentDetails,statistics,status');
        detailsUrl.searchParams.set('id', ids.join(','));
        detailsUrl.searchParams.set('key', apiKey);

        const detailsRes = await fetch(detailsUrl.toString(), {
          signal: AbortSignal.timeout(10_000),
        });
        addYouTubeQuotaUnits(1);

        if (detailsRes.ok) {
          const detailsData = (await detailsRes.json()) as { items?: YouTubeApiVideoRecord[] };
          const detailById = new Map<string, NormalizedYouTubeItem>();
          for (const rec of detailsData.items || []) {
            const norm = normalizeYouTubeRecord(rec, regionCode);
            if (norm) detailById.set(norm.videoId, norm);
          }
          // Rank official music channels, official music videos, exact query matches, and era fit first
          items = ids
            .map((id) => detailById.get(id))
            .filter((it): it is NormalizedYouTubeItem => Boolean(it))
            .sort((a, b) => scoreOfficialMusicItem(b, q, era) - scoreOfficialMusicItem(a, q, era))
            .slice(0, maxResults);
        } else {
          // Graceful fallback to snippet-only metadata if detail enrichment fails
          items = rawSearchItems
            .map((it) => normalizeYouTubeRecord(it, regionCode))
            .filter((it): it is NormalizedYouTubeItem => Boolean(it))
            .slice(0, maxResults);
        }
      }

      const result = {
        items,
        nextPageToken: searchData.nextPageToken || null,
        totalResults: searchData.pageInfo?.totalResults || items.length,
        fetchedAt: new Date().toISOString(),
      };
      setCached(cacheKey, result, 15 * 60_000);
      res.json({ ...result, cached: false, quota: getYouTubeQuotaSnapshot() });
    } catch {
      res.status(502).json({
        code: 'YOUTUBE_NETWORK_ERROR',
        error: 'Could not reach YouTube Data API v3. Check your internet connection and retry.',
      });
    }
  });

  // 5. Official Instagram Music Discovery (Meta Graph API — GET /ig_audio, metadata only)
  app.get('/api/media/instagram/music', mediaLimiter, async (req: Request, res: Response) => {
    const accessToken = process.env.META_ACCESS_TOKEN?.trim();
    const igAccountId = process.env.IG_BUSINESS_ACCOUNT_ID?.trim();

    if (!accessToken || !igAccountId) {
      res.status(503).json({
        code: 'INSTAGRAM_NOT_CONFIGURED',
        error:
          'Instagram Music API requires META_ACCESS_TOKEN and IG_BUSINESS_ACCOUNT_ID in server Secrets.',
      });
      return;
    }

    if (!/^\d{5,30}$/.test(igAccountId)) {
      res.status(400).json({
        code: 'INVALID_IG_ACCOUNT_ID',
        error: 'IG_BUSINESS_ACCOUNT_ID must be a numeric Instagram Business/Creator Account ID.',
      });
      return;
    }

    const audioType =
      req.query.audioType === 'original_sound' ? 'original_sound' : 'music';
    const q = sanitizeQuery(req.query.q);
    const cacheKey = `ig:audio:${audioType}:${q.toLowerCase()}`;
    const cached = getCached<{ items: NormalizedInstagramAudioItem[]; fetchedAt: string }>(
      cacheKey,
    );
    if (cached) {
      res.json({ ...cached, cached: true });
      return;
    }

    try {
      const url = new URL('https://graph.facebook.com/v21.0/ig_audio');
      url.searchParams.set('audio_type', audioType);
      url.searchParams.set('user_id', igAccountId);
      if (q.length > 0) {
        url.searchParams.set('q', q);
      }

      const igRes = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        signal: AbortSignal.timeout(10_000),
      });

      if (!igRes.ok) {
        const errPayload = (await igRes.json().catch(() => ({}))) as {
          error?: { message?: string; code?: number };
        };
        const metaCode = errPayload.error?.code;
        res.status(igRes.status === 401 || igRes.status === 403 ? 403 : 502).json({
          code: metaCode ? `META_ERR_${metaCode}` : 'INSTAGRAM_API_ERROR',
          error:
            metaCode === 190
              ? 'Meta access token expired or invalid. Refresh META_ACCESS_TOKEN in Secrets.'
              : 'Instagram Graph API rejected the request. Confirm Business/Creator scopes and token permissions.',
        });
        return;
      }

      const payload = (await igRes.json()) as {
        data?: Array<{
          id?: string;
          audio_cluster_id?: string;
          title?: string;
          display_artist?: string;
          artist_name?: string;
          duration_in_ms?: number;
          cover_artwork_thumbnail_uri?: string;
          cover_artwork_uri?: string;
          is_explicit?: boolean;
        }>;
      };

      const items: NormalizedInstagramAudioItem[] = (payload.data || []).map((row, idx) => ({
        id: String(row.audio_cluster_id || row.id || `ig-${idx}`),
        title: row.title || 'Instagram Audio Track',
        artistName: row.display_artist || row.artist_name || 'Instagram Creator',
        audioType,
        durationSec: row.duration_in_ms ? Math.round(row.duration_in_ms / 1000) : 0,
        coverArtwork: row.cover_artwork_thumbnail_uri || row.cover_artwork_uri || '',
        isExplicit: Boolean(row.is_explicit),
        trendingRank: q.length === 0 ? idx + 1 : undefined,
      }));

      const result = { items, fetchedAt: new Date().toISOString() };
      setCached(cacheKey, result, 10 * 60_000);
      res.json({ ...result, cached: false });
    } catch {
      res.status(502).json({
        code: 'INSTAGRAM_NETWORK_ERROR',
        error: 'Could not reach Meta Graph API. Please try again.',
      });
    }
  });

  return app;
}

async function createServer() {
  const app = createApiApp();

  // ==================== VITE DEV / PROD STATIC MOUNTING ====================

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dhun server running on http://0.0.0.0:${PORT}`);
  });
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule && !process.env.VERCEL) {
  void createServer();
}
