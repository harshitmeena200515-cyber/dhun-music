import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArtworkImg, Icon, MiniPlayerAndNav, ScreenHeader } from '../components/SharedUI';
import { useDhun } from '../context/DhunContext';
import { useYouTubePlayer } from '../context/YouTubePlayerContext';
import { formatTime } from '../data/catalog';
import type {
  InstagramAudioItem,
  MediaApiStatus,
  YouTubeMusicItem,
  YouTubePageResponse,
} from '../types';
import {
  buildPersonalizedQueries,
  getYouTubeListeningHistory,
  MUSIC_LANGUAGE_CATALOG,
  OFFICIAL_MUSIC_CHANNELS,
  rankYouTubeItemsByTaste,
  resolveActiveLanguages,
  type YouTubeHistoryEntry,
} from '../utils/recommendations';

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

const REGIONS = [
  { code: 'IN', label: 'India' },
  { code: 'US', label: 'Global (US)' },
  { code: 'GB', label: 'UK' },
] as const;

interface CachedYtPage {
  items: YouTubeMusicItem[];
  nextPageToken: string | null;
  storedAt: number;
}

const clientPageCache = new Map<string, CachedYtPage>();
const CLIENT_CACHE_TTL_MS = 1000 * 60 * 5;

function mergeUniqueVideos(
  prev: YouTubeMusicItem[],
  incoming: YouTubeMusicItem[],
): YouTubeMusicItem[] {
  const seen = new Set(prev.map((v) => v.videoId));
  const merged = [...prev];
  for (const item of incoming) {
    if (!seen.has(item.videoId)) {
      seen.add(item.videoId);
      merged.push(item);
    }
  }
  return merged;
}

export const LiveMediaScreen: React.FC = () => {
  const { state, route, navigate, showToast } = useDhun();
  const ytPlayer = useYouTubePlayer();
  const activeLanguages = useMemo(
    () => resolveActiveLanguages(state.app.musicLanguages),
    [state.app.musicLanguages],
  );
  const langQueryParam = useMemo(
    () => activeLanguages.map((lang) => lang.key).join(','),
    [activeLanguages],
  );
  const [ytHistory, setYtHistory] = useState<YouTubeHistoryEntry[]>(getYouTubeListeningHistory);

  useEffect(() => {
    const refresh = () => setYtHistory(getYouTubeListeningHistory());
    window.addEventListener('dhun:yt-history-updated', refresh);
    return () => window.removeEventListener('dhun:yt-history-updated', refresh);
  }, []);

  const personalizedChips = useMemo(
    () =>
      buildPersonalizedQueries({
        ytHistory,
        musicLanguages: state.app.musicLanguages,
        likedTrackIds: state.likedTrackIds,
        recentlyPlayedIds: state.recentlyPlayedIds,
        allTracks: [],
        preferredMoods: state.profile.moods,
        tastePersonalization: state.privacy.tastePersonalization,
      }),
    [
      ytHistory,
      state.app.musicLanguages,
      state.likedTrackIds,
      state.recentlyPlayedIds,
      state.profile.moods,
      state.privacy.tastePersonalization,
    ],
  );

  const [sourceTab, setSourceTab] = useState<'youtube' | 'instagram'>(
    route.params?.mediaSource === 'instagram' ? 'instagram' : 'youtube',
  );
  const [region, setRegion] = useState<string>('IN');
  const [ytQuery, setYtQuery] = useState<string>(
    route.params?.mediaSource !== 'instagram' ? route.params?.initialQuery || '' : '',
  );
  const [ytActiveQuery, setYtActiveQuery] = useState<string>(
    route.params?.mediaSource !== 'instagram' ? route.params?.initialQuery || '' : '',
  );
  const [ytFilter, setYtFilter] = useState<'all' | 'videos' | 'shorts'>('videos');
  const [ytSuggestions, setYtSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);

  const [igAudioType, setIgAudioType] = useState<'music' | 'original_sound'>('music');
  const [igQuery, setIgQuery] = useState<string>(
    route.params?.mediaSource === 'instagram' ? route.params?.initialQuery || '' : '',
  );
  const [igSubmittedQuery, setIgSubmittedQuery] = useState<string>(
    route.params?.mediaSource === 'instagram' ? route.params?.initialQuery || '' : '',
  );

  const [status, setStatus] = useState<MediaApiStatus | null>(null);
  const [ytItems, setYtItems] = useState<YouTubeMusicItem[]>([]);
  const [ytNextPageToken, setYtNextPageToken] = useState<string | null>(null);
  const [ytLoading, setYtLoading] = useState<boolean>(false);
  const [ytLoadingMore, setYtLoadingMore] = useState<boolean>(false);
  const [ytError, setYtError] = useState<{ code?: string; message: string } | null>(null);

  const [igItems, setIgItems] = useState<InstagramAudioItem[]>([]);
  const [igLoading, setIgLoading] = useState<boolean>(false);
  const [igError, setIgError] = useState<string | null>(null);

  const ytAbortRef = useRef<AbortController | null>(null);
  const skipNextDebounceRef = useRef<boolean>(false);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/media/status');
      if (!res.ok) return;
      const data = (await res.json()) as MediaApiStatus;
      setStatus(data);
    } catch {
      // Handled gracefully by individual fetch calls
    }
  }, []);

  // Zero-quota suggestions (0 YouTube Data API units)
  useEffect(() => {
    if (sourceTab !== 'youtube') return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/media/youtube/suggestions?q=${encodeURIComponent(ytQuery.trim())}&langs=${encodeURIComponent(langQueryParam)}`,
          { signal: ctrl.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions?: string[] };
        if (Array.isArray(data.suggestions)) {
          setYtSuggestions(data.suggestions);
        }
      } catch {
        // Ignore aborted suggestion fetches
      }
    }, 150);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [sourceTab, ytQuery, langQueryParam]);

  // 550ms debounced search trigger (min 3 chars for search; empty string returns to trending)
  useEffect(() => {
    if (sourceTab !== 'youtube') return;
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }

    const trimmed = ytQuery.trim();
    if (trimmed.length === 0) {
      const timer = window.setTimeout(() => setYtActiveQuery(''), 250);
      return () => window.clearTimeout(timer);
    }
    if (trimmed.length < 3) {
      return;
    }

    const timer = window.setTimeout(() => {
      setYtActiveQuery(trimmed);
    }, 550);

    return () => window.clearTimeout(timer);
  }, [sourceTab, ytQuery]);

  const loadYouTubePage = useCallback(
    async (
      queryStr: string,
      regionCode: string,
      pageToken: string | null = null,
      bypassCache = false,
    ) => {
      const trimmed = queryStr.trim();
      const isSearch = trimmed.length >= 2;
      const isLoadMore = Boolean(pageToken);
      const cacheKey = `${isSearch ? `s:${trimmed.toLowerCase()}` : 't'}:${regionCode}`;

      // Use client cache for initial page unless explicitly refreshed
      if (!isLoadMore && !bypassCache) {
        const cached = clientPageCache.get(cacheKey);
        if (cached && Date.now() - cached.storedAt < CLIENT_CACHE_TTL_MS) {
          setYtItems(cached.items);
          setYtNextPageToken(cached.nextPageToken);
          setYtError(null);
          return;
        }
      }

      if (!isLoadMore) {
        ytAbortRef.current?.abort();
      }
      const ctrl = new AbortController();
      ytAbortRef.current = ctrl;

      if (isLoadMore) setYtLoadingMore(true);
      else setYtLoading(true);
      setYtError(null);

      try {
        const params = new URLSearchParams({
          region: regionCode,
          maxResults: isSearch ? '12' : '16',
        });
        if (isSearch) params.set('q', trimmed);
        if (pageToken) params.set('pageToken', pageToken);

        const endpoint = isSearch
          ? `/api/media/youtube/search?${params.toString()}`
          : `/api/media/youtube/trending?${params.toString()}`;

        const res = await fetch(endpoint, { signal: ctrl.signal });
        const data = (await res.json()) as Partial<YouTubePageResponse> & {
          error?: string;
          code?: string;
        };

        if (data.quota) {
          setStatus((prev) =>
            prev ? { ...prev, youtube: { configured: true, quota: data.quota! } } : prev,
          );
        }

        if (!res.ok) {
          if (!isLoadMore) {
            setYtItems([]);
            setYtNextPageToken(null);
          }
          if (data.code !== 'YOUTUBE_NOT_CONFIGURED') {
            setYtError({
              code: data.code,
              message: data.error || 'Could not load YouTube Music right now.',
            });
          }
          return;
        }

        const incoming = Array.isArray(data.items) ? data.items : [];
        const nextToken = data.nextPageToken ?? null;

        setYtItems((prev) => {
          const nextList = isLoadMore ? mergeUniqueVideos(prev, incoming) : incoming;
          clientPageCache.set(cacheKey, {
            items: nextList,
            nextPageToken: nextToken,
            storedAt: Date.now(),
          });
          return nextList;
        });
        setYtNextPageToken(nextToken);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setYtError({ message: 'Network error while contacting the server.' });
      } finally {
        setYtLoading(false);
        setYtLoadingMore(false);
      }
    },
    [],
  );

  const loadInstagram = useCallback(
    async (queryStr: string, audioType: 'music' | 'original_sound') => {
      setIgLoading(true);
      setIgError(null);
      try {
        const trimmed = queryStr.trim();
        const params = new URLSearchParams({ audioType });
        if (trimmed.length > 0) params.set('q', trimmed);

        const res = await fetch(`/api/media/instagram/music?${params.toString()}`);
        const data = (await res.json()) as {
          items?: InstagramAudioItem[];
          error?: string;
          code?: string;
        };

        if (!res.ok) {
          setIgItems([]);
          setIgError(
            data.code === 'INSTAGRAM_NOT_CONFIGURED'
              ? null
              : data.error || 'Could not load Instagram Music right now.',
          );
          return;
        }

        setIgItems(Array.isArray(data.items) ? data.items : []);
      } catch {
        setIgError('Network error while contacting the server.');
      } finally {
        setIgLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadStatus();
    return () => {
      ytAbortRef.current?.abort();
    };
  }, [loadStatus]);

  // Fetch YouTube results when configured and query/region changes (skip if quota already exhausted)
  useEffect(() => {
    if (!status) return;
    if (sourceTab !== 'youtube' || !status.youtube.configured) return;
    if (status.youtube.quota.exhausted) {
      setYtError({
        code: 'YOUTUBE_QUOTA_EXCEEDED',
        message:
          'YouTube Data API daily quota is currently exhausted. Requests are paused to avoid wasted calls — your Local MP3s and Dhun Library still work normally.',
      });
      return;
    }
    void loadYouTubePage(ytActiveQuery, region, null, false);
  }, [
    status?.youtube.configured,
    status?.youtube.quota.exhausted,
    sourceTab,
    ytActiveQuery,
    region,
    loadYouTubePage,
  ]);

  useEffect(() => {
    if (!status) return;
    if (sourceTab === 'instagram' && status.instagram.configured) {
      void loadInstagram(igSubmittedQuery, igAudioType);
    }
  }, [status?.instagram.configured, sourceTab, igSubmittedQuery, igAudioType, loadInstagram]);

  const filteredYtItems = useMemo(() => {
    const byType =
      ytFilter === 'videos'
        ? ytItems.filter((item) => !item.isShort)
        : ytFilter === 'shorts'
          ? ytItems.filter((item) => item.isShort)
          : ytItems;

    // Re-rank Trending feed so songs matching user's languages and played artists appear first
    if (ytActiveQuery.trim().length < 2) {
      return rankYouTubeItemsByTaste(
        byType,
        ytHistory,
        state.app.musicLanguages,
        state.privacy.tastePersonalization,
      );
    }
    return byType;
  }, [
    ytItems,
    ytFilter,
    ytActiveQuery,
    ytHistory,
    state.app.musicLanguages,
    state.privacy.tastePersonalization,
  ]);

  const spotlightItems = useMemo(() => {
    if (ytActiveQuery.trim().length >= 2) return [];
    return filteredYtItems.slice(0, 6);
  }, [ytActiveQuery, filteredYtItems]);

  const handlePlayVideo = (item: YouTubeMusicItem) => {
    if (!VIDEO_ID_RE.test(item.videoId)) return;
    if (
      ytPlayer.activeSource === 'youtube' &&
      ytPlayer.currentVideo?.videoId === item.videoId
    ) {
      ytPlayer.togglePlay();
      return;
    }
    ytPlayer.playVideo(item, filteredYtItems);
  };

  const handleYtSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = ytQuery.trim();
    setShowSuggestions(false);
    if (trimmed.length === 1) {
      showToast('Enter at least 2 characters to search YouTube');
      return;
    }
    skipNextDebounceRef.current = true;
    setYtActiveQuery(trimmed);
  };

  const handlePickSuggestion = (suggestion: string) => {
    skipNextDebounceRef.current = true;
    setYtQuery(suggestion);
    setYtActiveQuery(suggestion);
    setShowSuggestions(false);
  };

  const handleIgSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIgSubmittedQuery(igQuery.trim());
  };

  const handleFindOnYouTube = (track: InstagramAudioItem) => {
    const searchPhrase = `${track.title} ${track.artistName}`.trim();
    skipNextDebounceRef.current = true;
    setSourceTab('youtube');
    setYtQuery(searchPhrase);
    setYtActiveQuery(searchPhrase);
  };

  const handleCopyText = async (text: string, label = 'Copied') => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      }
      showToast(label);
    } catch {
      showToast(text);
    }
  };

  const isQuotaError = ytError?.code === 'YOUTUBE_QUOTA_EXCEEDED';
  const isInvalidKeyError = ytError?.code === 'YOUTUBE_KEY_INVALID';

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <ScreenHeader
        title="Music Discovery"
        backFallback="home"
        rightSlot={
          <button
            type="button"
            onClick={() => {
              void loadStatus();
              if (
                sourceTab === 'youtube' &&
                status?.youtube.configured &&
                !status.youtube.quota.exhausted
              ) {
                void loadYouTubePage(ytActiveQuery, region, null, true);
              } else if (sourceTab === 'instagram' && status?.instagram.configured) {
                void loadInstagram(igSubmittedQuery, igAudioType);
              }
            }}
            aria-label="Refresh live feed"
            className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <Icon name="refresh" className="text-[20px]" />
          </button>
        }
      />

      <main className="px-5 pt-2 space-y-5">
        {/* Source Switcher */}
        <div
          role="tablist"
          aria-label="Music discovery platform"
          className="grid grid-cols-2 p-1 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'youtube'}
            onClick={() => setSourceTab('youtube')}
            className={`h-11 rounded-xl text-label-lg flex items-center justify-center gap-2 transition cursor-pointer ${
              sourceTab === 'youtube'
                ? 'bg-dark-primary text-dark-on-primary shadow-sm'
                : 'text-dark-on-surface-variant hover:text-dark-on-surface'
            }`}
          >
            <Icon name="smart_display" filled={sourceTab === 'youtube'} className="text-[20px]" />
            <span>YouTube Music</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'instagram'}
            onClick={() => setSourceTab('instagram')}
            className={`h-11 rounded-xl text-label-lg flex items-center justify-center gap-2 transition cursor-pointer ${
              sourceTab === 'instagram'
                ? 'bg-dark-secondary text-dark-on-secondary shadow-sm'
                : 'text-dark-on-surface-variant hover:text-dark-on-surface'
            }`}
          >
            <Icon name="graphic_eq" className="text-[20px]" />
            <span>Instagram Music</span>
          </button>
        </div>

        {/* ==================== YOUTUBE MUSIC DISCOVERY TAB ==================== */}
        {sourceTab === 'youtube' && (
          <div className="space-y-5">
            {/* Search Bar + Zero-Quota Suggestions */}
            <form onSubmit={handleYtSearchSubmit} className="space-y-3">
              <div className="relative">
                <div className="relative flex items-center">
                  <Icon
                    name="search"
                    className="text-[20px] text-dark-on-surface-variant absolute left-3.5 pointer-events-none"
                  />
                  <input
                    type="search"
                    value={ytQuery}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => window.setTimeout(() => setShowSuggestions(false), 180)}
                    onChange={(e) => {
                      setYtQuery(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder="Song, artist, album, or keyword..."
                    className="w-full h-12 pl-11 pr-20 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline focus:border-dark-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="absolute right-1.5 h-9 px-3.5 rounded-xl bg-dark-primary text-dark-on-primary text-label-sm font-semibold cursor-pointer"
                  >
                    Search
                  </button>
                </div>

                {/* Live Zero-Quota Suggestion Dropdown */}
                {showSuggestions && ytSuggestions.length > 0 && ytQuery.trim().length > 0 && (
                  <div className="mt-1.5 rounded-2xl bg-dark-surface-container-high border border-dark-outline-variant/60 overflow-hidden shadow-xl">
                    {ytSuggestions.slice(0, 5).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handlePickSuggestion(item)}
                        className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left text-body-md text-dark-on-surface hover:bg-dark-surface-container-highest transition cursor-pointer"
                      >
                        <Icon name="search" className="text-[18px] text-dark-outline shrink-0" />
                        <span className="truncate flex-1">{item}</span>
                        <Icon name="north_west" className="text-[16px] text-dark-outline shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Suggestion Chips when search input is empty */}
              {ytQuery.trim().length === 0 && ytSuggestions.length > 0 && (
                <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">
                  {ytSuggestions.slice(0, 6).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handlePickSuggestion(s)}
                      className="h-9 px-3.5 rounded-xl bg-dark-surface-container border border-dark-outline-variant/40 text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface hover:border-dark-primary/50 shrink-0 transition cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {/* Language Quick Filter Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-5 px-5">
                <button
                  type="button"
                  onClick={() => {
                    skipNextDebounceRef.current = true;
                    setYtQuery('');
                    setYtActiveQuery('');
                  }}
                  className={`h-8 px-3 rounded-full text-label-sm border shrink-0 transition cursor-pointer ${
                    ytActiveQuery.trim().length === 0
                      ? 'bg-dark-secondary text-dark-on-secondary border-dark-secondary font-semibold'
                      : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant/40'
                  }`}
                >
                  Trending Charts
                </button>
                {(activeLanguages.length >= 3 ? activeLanguages : MUSIC_LANGUAGE_CATALOG.slice(0, 4)).map(
                  (lang) => {
                    const selected =
                      ytActiveQuery.trim().toLowerCase() === lang.youtubeQuery.toLowerCase();
                    return (
                      <button
                        key={lang.key}
                        type="button"
                        onClick={() => handlePickSuggestion(lang.youtubeQuery)}
                        className={`h-8 px-3 rounded-full text-label-sm border shrink-0 transition cursor-pointer ${
                          selected
                            ? 'bg-dark-primary text-dark-on-primary border-dark-primary font-semibold'
                            : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant/40 hover:border-dark-primary/50'
                        }`}
                      >
                        {lang.shortLabel}
                      </button>
                    );
                  },
                )}
                {personalizedChips
                  .filter((chip) => chip.kind === 'history')
                  .slice(0, 2)
                  .map((chip) => {
                    const selected =
                      ytActiveQuery.trim().toLowerCase() === chip.query.toLowerCase();
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => handlePickSuggestion(chip.query)}
                        className={`h-8 px-3 rounded-full text-label-sm border shrink-0 transition cursor-pointer ${
                          selected
                            ? 'bg-dark-primary text-dark-on-primary border-dark-primary font-semibold'
                            : 'bg-dark-primary/10 text-dark-primary border-dark-primary/35 hover:bg-dark-primary/20'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                <button
                  type="button"
                  onClick={() => navigate('language-selection')}
                  className="h-8 px-2.5 rounded-full text-label-sm bg-dark-surface-container border border-dashed border-dark-outline-variant/60 text-dark-primary shrink-0 flex items-center gap-1 cursor-pointer"
                >
                  <Icon name="tune" className="text-[14px]" />
                  <span>Languages</span>
                </button>
              </div>

              {/* Official Music Channels Quick Row */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-5 px-5">
                {OFFICIAL_MUSIC_CHANNELS.map((ch) => {
                  const selected = ytActiveQuery.trim().toLowerCase() === ch.query.toLowerCase();
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => handlePickSuggestion(ch.query)}
                      className={`h-8 px-3 rounded-xl text-label-sm border shrink-0 flex items-center gap-1 transition cursor-pointer ${
                        selected
                          ? 'bg-dark-primary text-dark-on-primary border-dark-primary font-semibold'
                          : 'bg-dark-surface-container text-dark-on-surface border-dark-outline-variant/40 hover:border-dark-primary/50'
                      }`}
                    >
                      <Icon name="verified" className="text-[13px] text-dark-primary shrink-0" />
                      <span>{ch.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {REGIONS.map((r) => (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => setRegion(r.code)}
                      className={`h-9 px-3 rounded-xl text-label-sm border transition cursor-pointer ${
                        region === r.code
                          ? 'bg-dark-primary/20 text-dark-primary border-dark-primary/50'
                          : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant/40'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                {ytActiveQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      skipNextDebounceRef.current = true;
                      setYtQuery('');
                      setYtActiveQuery('');
                    }}
                    className="text-label-sm text-dark-secondary hover:underline cursor-pointer"
                  >
                    Back to Trending
                  </button>
                )}
              </div>
            </form>

            {/* Setup Card if YOUTUBE_API_KEY is not configured yet */}
            {status && !status.youtube.configured ? (
              <section className="p-5 rounded-3xl bg-dark-surface-container border border-dark-outline-variant/50 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-dark-primary/15 text-dark-primary flex items-center justify-center shrink-0">
                    <Icon name="key" className="text-[22px]" />
                  </div>
                  <div>
                    <h2 className="font-headline text-title-lg text-dark-on-surface">
                      Connect YouTube Data API v3
                    </h2>
                    <p className="text-body-sm text-dark-on-surface-variant">
                      Server-side key via .env · 10,000 free units/day
                    </p>
                  </div>
                </div>
                <p className="text-body-sm text-dark-on-surface-variant leading-relaxed">
                  Set <code className="font-mono text-dark-primary">YOUTUBE_API_KEY</code> in your
                  local <code className="font-mono">.env</code> file or environment secrets to load
                  live YouTube Music search, charts, and full official IFrame playback. Your Local
                  MP3s and Dhun Library continue working offline anytime.
                </p>
                <div className="p-3.5 rounded-2xl bg-dark-surface-container-lowest border border-dark-outline-variant/40 text-body-sm text-dark-on-surface-variant space-y-1">
                  <p className="font-mono text-mono-sm text-dark-secondary uppercase tracking-wider">
                    Local .env Setup
                  </p>
                  <p>1. Enable YouTube Data API v3 in Google Cloud Console.</p>
                  <p>
                    2. Add <code className="font-mono">YOUTUBE_API_KEY=your_key</code> to{' '}
                    <code className="font-mono">.env</code> (never commit .env to Git).
                  </p>
                  <p>3. Restart the server and tap Refresh above.</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('downloads')}
                  className="w-full h-11 rounded-xl bg-dark-surface-container-high text-dark-on-surface text-label-lg flex items-center justify-center gap-2 hover:bg-dark-surface-container-highest transition cursor-pointer"
                >
                  <Icon name="library_music" className="text-[19px]" />
                  <span>Open Local MP3 &amp; Offline Library</span>
                </button>
              </section>
            ) : (
              <>
                {/* Type Filter + Quota Summary */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'videos', label: 'Music Videos' },
                        { id: 'shorts', label: 'Shorts' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setYtFilter(f.id)}
                        className={`h-8 px-2.5 rounded-lg text-label-sm transition cursor-pointer ${
                          ytFilter === f.id
                            ? 'bg-dark-surface-container-highest text-dark-on-surface'
                            : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {status?.youtube.quota && (
                    <span className="font-mono text-mono-sm text-dark-outline tabular-nums">
                      {status.youtube.quota.usedUnits} / {status.youtube.quota.dailyLimitUnits} u
                    </span>
                  )}
                </div>

                {/* Quota / Invalid Key / API Error Banner */}
                {ytError && (
                  <div className="p-4 rounded-2xl bg-dark-error-container/40 border border-dark-error/40 space-y-2">
                    <div className="flex items-center gap-2 text-dark-on-error-container">
                      <Icon
                        name={isQuotaError ? 'hourglass_disabled' : isInvalidKeyError ? 'vpn_key_off' : 'error_outline'}
                        className="text-[20px] shrink-0"
                      />
                      <p className="text-title-md">
                        {isQuotaError
                          ? 'Daily YouTube API Quota Reached'
                          : isInvalidKeyError
                            ? 'Invalid YouTube API Key'
                            : 'YouTube Request Failed'}
                      </p>
                    </div>
                    <p className="text-body-sm text-dark-on-error-container/90 leading-relaxed">
                      {ytError.message}
                    </p>
                    {isQuotaError && (
                      <button
                        type="button"
                        onClick={() => navigate('downloads')}
                        className="h-9 px-3 rounded-xl bg-dark-surface-container text-dark-on-surface text-label-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Icon name="headphones" className="text-[16px]" />
                        <span>Play Local MP3s Instead</span>
                      </button>
                    )}
                  </div>
                )}

                {ytLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-24 rounded-2xl bg-dark-surface-container animate-pulse"
                      />
                    ))}
                  </div>
                ) : filteredYtItems.length === 0 ? (
                  !ytError && (
                    <div className="p-6 rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 text-center">
                      <Icon name="music_video" className="text-[32px] text-dark-outline mb-2" />
                      <p className="text-title-md text-dark-on-surface">No YouTube music found</p>
                      <p className="text-body-sm text-dark-on-surface-variant mt-1">
                        Try another song or artist name, or switch regions.
                      </p>
                    </div>
                  )
                ) : (
                  <>
                    {/* Instagram-style Horizontal Trending / Recommended Spotlight */}
                    {spotlightItems.length > 0 && (
                      <section className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h2 className="font-headline text-title-lg text-dark-on-surface">
                            Trending &amp; Recommended
                          </h2>
                          <span className="font-mono text-mono-sm text-dark-primary">YouTube</span>
                        </div>
                        <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
                          {spotlightItems.map((item) => {
                            const isCurrent =
                              ytPlayer.activeSource === 'youtube' &&
                              ytPlayer.currentVideo?.videoId === item.videoId;
                            return (
                              <button
                                key={`spot-${item.videoId}`}
                                type="button"
                                onClick={() => handlePlayVideo(item)}
                                className={`w-44 shrink-0 rounded-2xl overflow-hidden bg-dark-surface-container border text-left transition active:scale-[0.98] cursor-pointer ${
                                  isCurrent
                                    ? 'border-dark-primary ring-1 ring-dark-primary/40'
                                    : 'border-dark-outline-variant/40 hover:border-dark-primary/50'
                                }`}
                              >
                                <div className="relative aspect-video bg-dark-surface-container-lowest">
                                  <ArtworkImg
                                    src={item.thumbnail}
                                    alt={item.title}
                                    className="w-full h-full"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                                  <span className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center shadow-md">
                                    <Icon
                                      name={isCurrent && ytPlayer.isPlaying ? 'pause' : 'play_arrow'}
                                      filled
                                      className="text-[20px]"
                                    />
                                  </span>
                                  {(item.durationSec > 0 || item.isLive) && (
                                    <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/80 font-mono text-[10px] text-white tabular-nums">
                                      {item.isLive ? 'LIVE' : formatTime(item.durationSec)}
                                    </span>
                                  )}
                                </div>
                                <div className="p-2.5">
                                  <p className="text-label-lg text-dark-on-surface line-clamp-1">
                                    {item.title}
                                  </p>
                                  <p className="text-body-sm text-dark-on-surface-variant flex items-center gap-1 truncate mt-0.5">
                                    {item.isOfficialChannel && (
                                      <Icon name="verified" className="text-[13px] text-dark-primary shrink-0" />
                                    )}
                                    <span className="truncate">{item.channelTitle}</span>
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {/* Scrollable Song List */}
                    <section className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h2 className="font-headline text-title-lg text-dark-on-surface">
                          {ytActiveQuery
                            ? `YouTube Results (${filteredYtItems.length})`
                            : `Top Music (${filteredYtItems.length})`}
                        </h2>
                        <span className="text-body-sm text-dark-on-surface-variant">
                          Full IFrame Playback
                        </span>
                      </div>

                      {filteredYtItems.map((item) => {
                        const isCurrent =
                          ytPlayer.activeSource === 'youtube' &&
                          ytPlayer.currentVideo?.videoId === item.videoId;
                        const isActivePlaying = isCurrent && ytPlayer.isPlaying;

                        return (
                          <article
                            key={item.videoId}
                            className={`rounded-2xl border p-2.5 transition ${
                              isCurrent
                                ? 'bg-dark-primary/15 border-dark-primary/60'
                                : 'bg-dark-surface-container border-dark-outline-variant/35 hover:bg-dark-surface-container-high/80'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => handlePlayVideo(item)}
                                className="relative w-24 aspect-video rounded-xl overflow-hidden shrink-0 bg-dark-surface-container-lowest cursor-pointer"
                              >
                                <ArtworkImg
                                  src={item.thumbnail}
                                  alt={item.title}
                                  className="w-full h-full"
                                />
                                {(item.durationSec > 0 || item.isLive) && (
                                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 font-mono text-[10px] text-white tabular-nums">
                                    {item.isLive ? 'LIVE' : formatTime(item.durationSec)}
                                  </span>
                                )}
                              </button>

                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => handlePlayVideo(item)}
                                  className="text-left w-full cursor-pointer"
                                >
                                  <p className="text-title-md text-dark-on-surface line-clamp-2 leading-snug">
                                    {item.title}
                                  </p>
                                  <p className="text-body-sm text-dark-on-surface-variant flex items-center gap-1 truncate mt-0.5">
                                    {item.isOfficialChannel && (
                                      <Icon
                                        name="verified"
                                        className="text-[14px] text-dark-primary shrink-0"
                                      />
                                    )}
                                    <span className="truncate">
                                      {item.channelTitle}
                                      {item.viewsLabel ? ` · ${item.viewsLabel}` : ''}
                                      {item.isShort ? ' · Short' : ''} · YouTube
                                    </span>
                                  </p>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => handlePlayVideo(item)}
                                aria-label={
                                  isActivePlaying
                                    ? `Pause ${item.title}`
                                    : `Play ${item.title}`
                                }
                                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer ${
                                  isCurrent
                                    ? 'bg-dark-primary text-dark-on-primary'
                                    : 'bg-dark-surface-container-high text-dark-primary hover:bg-dark-primary hover:text-dark-on-primary'
                                }`}
                              >
                                <Icon
                                  name={isActivePlaying ? 'pause' : 'play_arrow'}
                                  filled
                                  className="text-[22px]"
                                />
                              </button>
                            </div>

                            {/* Video ID, Embeddable notice, and Direct YouTube Link */}
                            <div className="mt-2 pt-2 border-t border-dark-outline-variant/25 flex items-center justify-between gap-2 text-body-sm">
                              <div className="flex items-center gap-2 min-w-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopyText(item.videoId, `Copied ID ${item.videoId}`)
                                  }
                                  className="font-mono text-[11px] text-dark-outline hover:text-dark-primary inline-flex items-center gap-1 truncate cursor-pointer"
                                >
                                  <span>ID: {item.videoId}</span>
                                  <Icon name="content_copy" className="text-[13px]" />
                                </button>
                                {item.embeddable === false && (
                                  <span className="text-[11px] text-dark-error shrink-0">
                                    · Embed disabled
                                  </span>
                                )}
                              </div>

                              <a
                                href={item.watchUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[12px] font-medium text-dark-secondary hover:underline inline-flex items-center gap-1 shrink-0"
                              >
                                <span>YouTube</span>
                                <Icon name="open_in_new" className="text-[14px]" />
                              </a>
                            </div>
                          </article>
                        );
                      })}

                      {/* Explicit Load More Pagination (preserves daily API quota) */}
                      {ytNextPageToken && !isQuotaError && (
                        <button
                          type="button"
                          disabled={ytLoadingMore}
                          onClick={() =>
                            void loadYouTubePage(ytActiveQuery, region, ytNextPageToken, false)
                          }
                          className="w-full h-12 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/50 text-label-lg text-dark-primary hover:bg-dark-surface-container-high disabled:opacity-50 flex items-center justify-center gap-2 transition cursor-pointer"
                        >
                          <Icon name="expand_more" className="text-[20px]" />
                          <span>{ytLoadingMore ? 'Loading more…' : 'Load More Results'}</span>
                        </button>
                      )}
                    </section>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== INSTAGRAM MUSIC TAB ==================== */}
        {sourceTab === 'instagram' && (
          <div className="space-y-4">
            <form onSubmit={handleIgSearchSubmit} className="space-y-3">
              <div className="relative flex items-center">
                <Icon
                  name="search"
                  className="text-[20px] text-dark-on-surface-variant absolute left-3.5 pointer-events-none"
                />
                <input
                  type="search"
                  value={igQuery}
                  onChange={(e) => setIgQuery(e.target.value)}
                  placeholder="Search Instagram trending music..."
                  className="w-full h-12 pl-11 pr-20 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline focus:border-dark-secondary focus:outline-none"
                />
                <button
                  type="submit"
                  className="absolute right-1.5 h-9 px-3.5 rounded-xl bg-dark-secondary text-dark-on-secondary text-label-sm font-semibold cursor-pointer"
                >
                  Go
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIgAudioType('music')}
                    className={`h-9 px-3 rounded-xl text-label-sm border transition cursor-pointer ${
                      igAudioType === 'music'
                        ? 'bg-dark-secondary/20 text-dark-secondary border-dark-secondary/50'
                        : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant/40'
                    }`}
                  >
                    Licensed Music
                  </button>
                  <button
                    type="button"
                    onClick={() => setIgAudioType('original_sound')}
                    className={`h-9 px-3 rounded-xl text-label-sm border transition cursor-pointer ${
                      igAudioType === 'original_sound'
                        ? 'bg-dark-secondary/20 text-dark-secondary border-dark-secondary/50'
                        : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant/40'
                    }`}
                  >
                    Original Sounds
                  </button>
                </div>

                {igSubmittedQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setIgQuery('');
                      setIgSubmittedQuery('');
                    }}
                    className="text-label-sm text-dark-primary hover:underline cursor-pointer"
                  >
                    Trending
                  </button>
                )}
              </div>
            </form>

            {status && !status.instagram.configured ? (
              <section className="p-5 rounded-3xl bg-dark-surface-container border border-dark-outline-variant/50 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-dark-secondary/15 text-dark-secondary flex items-center justify-center shrink-0">
                    <Icon name="graphic_eq" className="text-[22px]" />
                  </div>
                  <div>
                    <h2 className="font-headline text-title-lg text-dark-on-surface">
                      Connect Instagram Music API
                    </h2>
                    <p className="text-body-sm text-dark-on-surface-variant">
                      Official Meta Graph API · GET /ig_audio
                    </p>
                  </div>
                </div>
                <p className="text-body-sm text-dark-on-surface-variant leading-relaxed">
                  Add <code className="font-mono text-dark-secondary">META_ACCESS_TOKEN</code> and{' '}
                  <code className="font-mono text-dark-secondary">IG_BUSINESS_ACCOUNT_ID</code> in
                  your server <code className="font-mono">.env</code> file to discover official
                  Instagram trending music and Reels audio metadata.
                </p>
                <div className="p-3 rounded-2xl bg-dark-surface-container-lowest border border-dark-outline-variant/40 text-body-sm text-dark-on-surface-variant space-y-1">
                  <p className="font-mono text-mono-sm text-dark-primary uppercase tracking-wider">
                    Official Meta Requirements
                  </p>
                  <p>1. Instagram Business or Creator account linked to a Facebook Page.</p>
                  <p>2. Generate a Meta Graph API token with Instagram permissions.</p>
                  <p>
                    3. Meta returns authorized third-party audio metadata only (no audio file
                    downloads).
                  </p>
                </div>
              </section>
            ) : (
              <>
                {igError && (
                  <div className="p-4 rounded-2xl bg-dark-error-container/40 border border-dark-error/40 text-body-sm text-dark-on-error-container">
                    {igError}
                  </div>
                )}

                {igLoading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-18 rounded-2xl bg-dark-surface-container animate-pulse"
                      />
                    ))}
                  </div>
                ) : igItems.length === 0 ? (
                  <div className="p-6 rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 text-center">
                    <Icon name="music_off" className="text-[32px] text-dark-outline mb-2" />
                    <p className="text-title-md text-dark-on-surface">No Instagram audio returned</p>
                    <p className="text-body-sm text-dark-on-surface-variant mt-1">
                      Try searching a different song title or switch to Original Sounds.
                    </p>
                  </div>
                ) : (
                  <section className="space-y-2.5">
                    {igItems.map((track) => (
                      <div
                        key={track.id}
                        className="flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35"
                      >
                        {track.trendingRank && (
                          <span className="font-mono text-mono-sm text-dark-secondary w-5 text-center tabular-nums shrink-0">
                            {track.trendingRank}
                          </span>
                        )}
                        <ArtworkImg
                          src={track.coverArtwork}
                          alt={track.title}
                          className="w-12 h-12 rounded-xl shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-title-md text-dark-on-surface truncate">
                            {track.title}
                          </p>
                          <p className="text-body-sm text-dark-on-surface-variant truncate">
                            {track.artistName}
                            {track.durationSec > 0 ? ` · ${formatTime(track.durationSec)}` : ''}
                            {track.isExplicit ? ' · Explicit' : ''} · Instagram
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleFindOnYouTube(track)}
                          aria-label={`Find ${track.title} on YouTube`}
                          className="w-10 h-10 rounded-full bg-dark-primary/15 text-dark-primary flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Icon name="smart_display" className="text-[20px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              `${track.title} - ${track.artistName}`,
                              'Copied track name',
                            )
                          }
                          aria-label={`Copy ${track.title}`}
                          className="w-10 h-10 rounded-full bg-dark-surface-container-high text-dark-on-surface-variant flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Icon name="content_copy" className="text-[18px]" />
                        </button>
                      </div>
                    ))}
                  </section>
                )}

                <p className="text-body-sm text-dark-outline text-center pt-1">
                  Powered by Meta Graph API (<span className="font-mono">GET /ig_audio</span>) ·
                  Licensed third-party metadata only
                </p>
              </>
            )}
          </div>
        )}
      </main>

      <MiniPlayerAndNav activeTab="search" />
    </div>
  );
};
