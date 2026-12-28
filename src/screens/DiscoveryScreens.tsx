import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArtworkImg, Icon, MiniPlayerAndNav } from '../components/SharedUI';
import { useDhun } from '../context/DhunContext';
import { useYouTubePlayer } from '../context/YouTubePlayerContext';
import { ALBUMS, ARTISTS, formatTime, getInitials } from '../data/catalog';
import type { MediaApiStatus, YouTubeMusicItem, YouTubePageResponse } from '../types';
import {
  buildPersonalizedQueries,
  getRecommendedTracks,
  getYouTubeListeningHistory,
  OFFICIAL_MUSIC_CHANNELS,
  rankYouTubeItemsByTaste,
  resolveActiveLanguages,
  type YouTubeHistoryEntry,
} from '../utils/recommendations';

let homeOfficialFeedCache: { items: YouTubeMusicItem[]; storedAt: number } | null = null;

const BROWSE_CATEGORIES = [
  {
    id: 'Indie Soul',
    label: 'Indie Soul',
    sub: 'Warm acoustic & ghazal',
    icon: 'music_note',
    tint: 'from-dark-primary/20 to-dark-surface-container',
  },
  {
    id: 'Lo-Fi',
    label: 'Lo-Fi',
    sub: 'Monsoon rain & tape',
    icon: 'nights_stay',
    tint: 'from-dark-secondary/20 to-dark-surface-container',
  },
  {
    id: 'Classical',
    label: 'Classical',
    sub: 'Raga Yaman & sitar',
    icon: 'spatial_audio_off',
    tint: 'from-dark-tertiary/20 to-dark-surface-container',
  },
  {
    id: 'Electronic',
    label: 'Electronic',
    sub: 'Minimal taal & pulse',
    icon: 'equalizer',
    tint: 'from-dark-primary-container/25 to-dark-surface-container',
  },
] as const;

export const HomeBentoScreen: React.FC = () => {
  const {
    state,
    allTracks,
    allPlaylists,
    currentTrack,
    isPlaying,
    playTrack,
    navigate,
    openMoreOptions,
  } = useDhun();

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const ytPlayer = useYouTubePlayer();
  const [ytHistory, setYtHistory] = useState<YouTubeHistoryEntry[]>(getYouTubeListeningHistory);
  const [homeVideos, setHomeVideos] = useState<YouTubeMusicItem[]>(
    () => homeOfficialFeedCache?.items || [],
  );
  const [homeVideosLoading, setHomeVideosLoading] = useState<boolean>(
    () => !homeOfficialFeedCache,
  );

  useEffect(() => {
    const refresh = () => setYtHistory(getYouTubeListeningHistory());
    window.addEventListener('dhun:yt-history-updated', refresh);
    return () => window.removeEventListener('dhun:yt-history-updated', refresh);
  }, []);

  useEffect(() => {
    if (homeOfficialFeedCache && Date.now() - homeOfficialFeedCache.storedAt < 5 * 60_000) {
      setHomeVideos(homeOfficialFeedCache.items);
      setHomeVideosLoading(false);
      return;
    }
    let active = true;
    setHomeVideosLoading(true);
    void fetch('/api/media/youtube/trending?region=IN&maxResults=16')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: YouTubePageResponse | null) => {
        if (!active || !data || !Array.isArray(data.items)) return;
        const officialVideos = data.items.filter((item) => !item.isShort);
        homeOfficialFeedCache = { items: officialVideos, storedAt: Date.now() };
        setHomeVideos(officialVideos);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHomeVideosLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const rankedHomeVideos = useMemo(
    () =>
      rankYouTubeItemsByTaste(
        homeVideos,
        ytHistory,
        state.app.musicLanguages,
        state.privacy.tastePersonalization,
      ),
    [homeVideos, ytHistory, state.app.musicLanguages, state.privacy.tastePersonalization],
  );

  const recentTracks = useMemo(() => {
    const resolved = state.recentlyPlayedIds
      .map((id) => allTracks.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    return resolved.length >= 3 ? resolved.slice(0, 3) : allTracks.slice(0, 3);
  }, [state.recentlyPlayedIds, allTracks]);

  const filteredPlaylists = useMemo(() => {
    if (!selectedCategory) return allPlaylists;
    const match = allPlaylists.filter((p) => p.category === selectedCategory);
    return match.length > 0 ? match : allPlaylists;
  }, [selectedCategory, allPlaylists]);

  const trendingTracks = useMemo(() => {
    const pool = selectedCategory
      ? allTracks.filter((t) => t.category === selectedCategory)
      : allTracks.filter((t) => !t.isLocalUpload);
    return (pool.length > 0 ? pool : allTracks).slice(0, 4);
  }, [selectedCategory, allTracks]);

  const activeLanguages = useMemo(
    () => resolveActiveLanguages(state.app.musicLanguages),
    [state.app.musicLanguages],
  );

  const personalizedChips = useMemo(
    () =>
      buildPersonalizedQueries({
        ytHistory,
        musicLanguages: state.app.musicLanguages,
        likedTrackIds: state.likedTrackIds,
        recentlyPlayedIds: state.recentlyPlayedIds,
        allTracks,
        preferredMoods: state.profile.moods,
        tastePersonalization: state.privacy.tastePersonalization,
      }),
    [
      ytHistory,
      state.app.musicLanguages,
      state.likedTrackIds,
      state.recentlyPlayedIds,
      allTracks,
      state.profile.moods,
      state.privacy.tastePersonalization,
    ],
  );

  const recommendedItems = useMemo(
    () =>
      getRecommendedTracks({
        allTracks,
        likedTrackIds: state.likedTrackIds,
        recentlyPlayedIds: state.recentlyPlayedIds,
        followedArtistIds: state.followedArtistIds,
        musicLanguages: state.app.musicLanguages,
        preferredMoods: state.profile.moods,
        tastePersonalization: state.privacy.tastePersonalization,
        limit: 6,
      }),
    [
      allTracks,
      state.likedTrackIds,
      state.recentlyPlayedIds,
      state.followedArtistIds,
      state.app.musicLanguages,
      state.profile.moods,
      state.privacy.tastePersonalization,
    ],
  );

  const unreadCount = state.notifications.filter((n) => n.unread).length;
  const initials = getInitials(state.profile.name);

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      {/* Top Bar */}
      <header className="px-5 pt-6 pb-4 flex items-center justify-between">
        <div>
          <p className="font-mono text-mono-sm uppercase tracking-widest text-dark-secondary">
            Good Evening
          </p>
          <h1 className="font-headline text-display-lg-mobile text-dark-on-surface">
            Dhun
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('notifications')}
            aria-label="Notifications"
            className="relative w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <Icon name="notifications" className="text-[20px]" />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-dark-secondary" />
            )}
          </button>
          <button
            type="button"
            onClick={() => navigate('audio-settings')}
            aria-label="Audio settings"
            className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <Icon name="tune" className="text-[20px]" />
          </button>
          <button
            type="button"
            onClick={() => navigate('profile')}
            aria-label="Open Profile"
            className="w-11 h-11 rounded-full bg-dark-primary text-dark-on-primary font-headline font-bold text-title-md flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            {initials}
          </button>
        </div>
      </header>

      <main className="px-5 space-y-7">
        {/* Official Music Channels — Always First */}
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Official Music Channels
              </h2>
              <p className="text-body-sm text-dark-on-surface-variant">
                Verified labels &amp; professional music videos
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('live-media', { mediaSource: 'youtube' })}
              className="text-label-lg text-dark-primary hover:underline cursor-pointer shrink-0"
            >
              Browse All
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
            {OFFICIAL_MUSIC_CHANNELS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() =>
                  navigate('live-media', {
                    mediaSource: 'youtube',
                    initialQuery: ch.query,
                  })
                }
                className="min-w-[132px] p-3 rounded-2xl bg-dark-surface-container border border-dark-primary/30 text-left hover:bg-dark-surface-container-high active:scale-[0.98] transition shrink-0 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <Icon name="verified" className="text-[16px] text-dark-primary shrink-0" />
                  <span className="text-label-lg text-dark-on-surface truncate">{ch.name}</span>
                </div>
                <p className="text-body-sm text-dark-on-surface-variant truncate">{ch.subtitle}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Official Songs & Music Videos (Live YouTube Feed First) */}
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Official Videos &amp; Songs
            </h2>
            <button
              type="button"
              onClick={() => navigate('live-media', { mediaSource: 'youtube' })}
              className="text-label-lg text-dark-primary hover:underline cursor-pointer"
            >
              YouTube Hub
            </button>
          </div>

          {homeVideosLoading && rankedHomeVideos.length === 0 ? (
            <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="w-56 h-40 shrink-0 rounded-2xl bg-dark-surface-container animate-pulse"
                />
              ))}
            </div>
          ) : rankedHomeVideos.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
              {rankedHomeVideos.slice(0, 10).map((item) => {
                const isCurrent =
                  ytPlayer.activeSource === 'youtube' &&
                  ytPlayer.currentVideo?.videoId === item.videoId;
                return (
                  <button
                    key={`home-yt-${item.videoId}`}
                    type="button"
                    onClick={() =>
                      isCurrent
                        ? ytPlayer.togglePlay()
                        : ytPlayer.playVideo(item, rankedHomeVideos)
                    }
                    className={`w-56 shrink-0 rounded-2xl overflow-hidden bg-dark-surface-container border text-left transition active:scale-[0.98] cursor-pointer ${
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
                    <div className="p-3">
                      <p className="text-label-lg text-dark-on-surface line-clamp-1">
                        {item.title}
                      </p>
                      <p className="text-body-sm text-dark-on-surface-variant flex items-center gap-1 truncate mt-0.5">
                        {item.isOfficialChannel && (
                          <Icon
                            name="verified"
                            className="text-[13px] text-dark-primary shrink-0"
                          />
                        )}
                        <span className="truncate">
                          {item.channelTitle}
                          {item.viewsLabel ? ` · ${item.viewsLabel}` : ''}
                        </span>
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => navigate('live-media', { mediaSource: 'youtube' })}
              className="w-full p-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 text-left flex items-center justify-between cursor-pointer"
            >
              <div>
                <p className="text-title-md text-dark-on-surface">Open YouTube Music &amp; Videos</p>
                <p className="text-body-sm text-dark-on-surface-variant">
                  Stream official music channels and search videos live
                </p>
              </div>
              <Icon name="arrow_forward" className="text-[20px] text-dark-primary" />
            </button>
          )}
        </section>

        {/* Live Platforms Strip: YouTube Music & Instagram Music */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => navigate('live-media', { mediaSource: 'youtube' })}
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-dark-surface-container border border-dark-primary/30 text-left hover:bg-dark-surface-container-high active:scale-[0.98] transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-dark-primary/20 text-dark-primary flex items-center justify-center shrink-0">
              <Icon name="smart_display" filled className="text-[22px]" />
            </div>
            <div className="min-w-0">
              <p className="text-title-md text-dark-on-surface truncate">YouTube</p>
              <p className="text-body-sm text-dark-on-surface-variant truncate">Music &amp; Charts</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('live-media', { mediaSource: 'instagram' })}
            className="flex items-center gap-2.5 p-3 rounded-2xl bg-dark-surface-container border border-dark-secondary/30 text-left hover:bg-dark-surface-container-high active:scale-[0.98] transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-dark-secondary/20 text-dark-secondary flex items-center justify-center shrink-0">
              <Icon name="graphic_eq" className="text-[22px]" />
            </div>
            <div className="min-w-0">
              <p className="text-title-md text-dark-on-surface truncate">Instagram</p>
              <p className="text-body-sm text-dark-on-surface-variant truncate">Reels Audio</p>
            </div>
          </button>
        </section>

        {/* Asymmetric Recently Played Bento Mosaic */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Recently Played
            </h2>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="text-label-lg text-dark-primary hover:underline cursor-pointer"
            >
              Library
            </button>
          </div>

          <div className="grid grid-cols-12 gap-3">
            {/* Hero large square-tall tile */}
            {recentTracks[0] && (
              <div className="col-span-7 relative rounded-3xl overflow-hidden bg-dark-surface-container border border-dark-outline-variant/40 aspect-[4/4.6] group">
                <button
                  type="button"
                  onClick={() => {
                    playTrack(recentTracks[0]);
                    navigate('now-playing');
                  }}
                  className="w-full h-full text-left block cursor-pointer"
                >
                  <ArtworkImg
                    src={recentTracks[0].artwork}
                    alt={recentTracks[0].title}
                    className="w-full h-full"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-dark-surface via-dark-surface/25 to-transparent" />
                  <div className="absolute top-3 left-3">
                    <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-dark-surface/80 backdrop-blur-xs text-dark-primary">
                      {recentTracks[0].qualityLabel}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3 right-3">
                    <p className="font-headline text-title-lg text-dark-on-surface leading-snug truncate">
                      {recentTracks[0].title}
                    </p>
                    <p className="text-body-sm text-dark-on-surface-variant truncate">
                      {recentTracks[0].artistName}
                    </p>
                  </div>
                </button>
              </div>
            )}

            {/* Right stacked 2 cards */}
            <div className="col-span-5 flex flex-col gap-3">
              {recentTracks.slice(1, 3).map((track) => {
                const active = currentTrack.id === track.id && isPlaying;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => playTrack(track)}
                    className="relative flex-1 rounded-2xl overflow-hidden bg-dark-surface-container border border-dark-outline-variant/40 text-left cursor-pointer"
                  >
                    <ArtworkImg
                      src={track.artwork}
                      alt={track.title}
                      className="w-full h-full"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-dark-surface/90 via-dark-surface/25 to-transparent" />
                    {active && (
                      <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center">
                        <Icon name="graphic_eq" className="text-[16px]" />
                      </span>
                    )}
                    <div className="absolute bottom-2.5 left-2.5 right-2.5">
                      <p className="text-label-lg text-dark-on-surface truncate">
                        {track.title}
                      </p>
                      <p className="text-body-sm text-dark-on-surface-variant truncate">
                        {track.artistName}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Recommended For You (Language + Listening Taste) */}
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                For You
              </h2>
              <p className="text-body-sm text-dark-on-surface-variant">
                Based on {activeLanguages.map((l) => l.shortLabel).join(', ')} &amp; listening taste
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('language-selection')}
              className="text-label-sm px-2.5 py-1 rounded-full bg-dark-surface-container border border-dark-outline-variant/50 text-dark-primary hover:bg-dark-surface-container-high cursor-pointer shrink-0"
            >
              Languages
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 mb-3">
            {personalizedChips.slice(0, 6).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() =>
                  navigate('live-media', {
                    mediaSource: 'youtube',
                    initialQuery: chip.query,
                  })
                }
                className={`h-8 px-3 rounded-full border text-label-sm flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                  chip.kind === 'history'
                    ? 'bg-dark-secondary/15 border-dark-secondary/40 text-dark-secondary hover:bg-dark-secondary/25'
                    : 'bg-dark-primary/15 border-dark-primary/35 text-dark-primary hover:bg-dark-primary/25'
                }`}
              >
                <Icon
                  name={chip.kind === 'history' ? 'auto_awesome' : 'smart_display'}
                  className="text-[15px]"
                />
                <span>{chip.label}</span>
              </button>
            ))}
          </div>

          {ytHistory.length > 0 && (
            <div className="mb-3">
              <p className="text-label-sm text-dark-on-surface-variant mb-2">
                Recently Played on YouTube
              </p>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-5 px-5">
                {ytHistory.slice(0, 5).map((entry) => {
                  const ytItem: YouTubeMusicItem = {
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
                    regionCode: entry.regionCode,
                    source: 'youtube',
                  };
                  return (
                    <button
                      key={entry.videoId}
                      type="button"
                      onClick={() =>
                        ytPlayer.playVideo(
                          ytItem,
                          ytHistory.slice(0, 5).map((h) => ({
                            videoId: h.videoId,
                            title: h.title,
                            channelTitle: h.channelTitle,
                            channelId: '',
                            thumbnail: h.thumbnail,
                            publishedAt: '',
                            durationSec: h.durationSec,
                            isShort: false,
                            isLive: false,
                            embeddable: true,
                            viewCount: 0,
                            viewsLabel: '',
                            watchUrl: h.watchUrl,
                            regionCode: h.regionCode,
                            source: 'youtube',
                          })),
                        )
                      }
                      className="w-44 shrink-0 flex items-center gap-2.5 p-2 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 text-left hover:border-dark-primary/50 transition cursor-pointer"
                    >
                      <ArtworkImg
                        src={entry.thumbnail}
                        alt={entry.title}
                        className="w-11 h-11 rounded-xl shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-label-md text-dark-on-surface truncate">{entry.title}</p>
                        <p className="text-body-sm text-dark-on-surface-variant truncate">
                          {entry.channelTitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
            {recommendedItems.map(({ track, reason }) => (
              <button
                key={track.id}
                type="button"
                onClick={() => {
                  playTrack(
                    track,
                    recommendedItems.map((item) => item.track.id),
                  );
                  navigate('now-playing');
                }}
                className="w-38 shrink-0 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 overflow-hidden text-left hover:border-dark-primary/50 transition cursor-pointer"
              >
                <div className="relative aspect-square">
                  <ArtworkImg src={track.artwork} alt={track.title} className="w-full h-full" />
                  <span className="absolute bottom-2 left-2 font-mono text-[10px] px-2 py-0.5 rounded-full bg-dark-surface/85 text-dark-primary truncate max-w-[85%]">
                    {reason}
                  </span>
                </div>
                <div className="p-2.5">
                  <p className="text-title-md text-dark-on-surface truncate">{track.title}</p>
                  <p className="text-body-sm text-dark-on-surface-variant truncate">
                    {track.artistName}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Browse Categories 2x2 Bento Grid */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Browse Categories
            </h2>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="text-label-sm text-dark-secondary hover:underline cursor-pointer"
              >
                Clear filter
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {BROWSE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setSelectedCategory((prev) => (prev === cat.id ? null : cat.id))
                  }
                  className={`p-3.5 rounded-2xl bg-gradient-to-br ${cat.tint} border text-left transition active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'border-dark-primary ring-1 ring-dark-primary/50'
                      : 'border-dark-outline-variant/40 hover:border-dark-outline-variant'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Icon
                      name={cat.icon}
                      className={`text-[22px] ${active ? 'text-dark-primary' : 'text-dark-on-surface-variant'}`}
                    />
                    {active && (
                      <span className="font-mono text-mono-sm text-dark-primary">ON</span>
                    )}
                  </div>
                  <p className="text-title-md text-dark-on-surface">{cat.label}</p>
                  <p className="text-body-sm text-dark-on-surface-variant truncate">
                    {cat.sub}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Daily Soundscapes Carousel */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Daily Soundscapes
            </h2>
            <span className="font-mono text-mono-sm text-dark-on-surface-variant">
              {selectedCategory ? selectedCategory : 'Curated'}
            </span>
          </div>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
            {filteredPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => navigate('playlist-details', { playlistId: pl.id })}
                className="w-40 shrink-0 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 overflow-hidden text-left hover:border-dark-primary/50 transition cursor-pointer"
              >
                <div className="relative aspect-square">
                  <ArtworkImg src={pl.artwork} alt={pl.title} className="w-full h-full" />
                  <span className="absolute top-2.5 left-2.5 font-mono text-mono-sm px-2 py-0.5 rounded-full bg-dark-surface/80 text-dark-on-surface">
                    {pl.badge}
                  </span>
                </div>
                <div className="p-3">
                  <p className="text-title-md text-dark-on-surface truncate">{pl.title}</p>
                  <p className="text-body-sm text-dark-on-surface-variant truncate mt-0.5">
                    {pl.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Trending Now 2x2 Chart Cards */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Dhun Offline Originals
            </h2>
            <button
              type="button"
              onClick={() => navigate('search')}
              className="text-label-lg text-dark-primary hover:underline cursor-pointer"
            >
              See all
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {trendingTracks.map((track, idx) => (
              <div
                key={track.id}
                className="rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 p-2.5 flex flex-col gap-2"
              >
                <button
                  type="button"
                  onClick={() => playTrack(track)}
                  className="relative aspect-square rounded-xl overflow-hidden text-left cursor-pointer"
                >
                  <ArtworkImg
                    src={track.artwork}
                    alt={track.title}
                    className="w-full h-full"
                  />
                  <span className="absolute top-2 left-2 font-mono text-mono-sm px-2 py-0.5 rounded-md bg-dark-surface/85 text-dark-secondary tabular-nums">
                    #0{idx + 1}
                  </span>
                </button>
                <div className="flex items-start justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => playTrack(track)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-label-lg text-dark-on-surface truncate">{track.title}</p>
                    <p className="text-body-sm text-dark-on-surface-variant truncate">
                      {track.artistName}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => openMoreOptions(track)}
                    aria-label={`More options for ${track.title}`}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface shrink-0 cursor-pointer"
                  >
                    <Icon name="more_vert" className="text-[18px]" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Popular Artists Strip */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Popular Artists
            </h2>
          </div>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar -mx-5 px-5 pb-2">
            {ARTISTS.map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => navigate('artist-profile', { artistId: artist.id })}
                className="flex flex-col items-center w-20 shrink-0 gap-2 cursor-pointer"
              >
                <ArtworkImg
                  src={artist.avatar}
                  alt={artist.name}
                  className="w-18 h-18 rounded-full border border-dark-outline-variant/60"
                />
                <span className="text-body-sm text-dark-on-surface text-center truncate w-full">
                  {artist.name}
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>

      <MiniPlayerAndNav activeTab="home" />
    </div>
  );
};

const TRENDING_TAGS = ['Arijit Singh', 'Meera Sen', 'Lo-Fi Beats', 'Acoustic', 'Raga', 'Monsoon'];

const searchScreenYtCache = new Map<
  string,
  { items: YouTubeMusicItem[]; nextPageToken: string | null; storedAt: number }
>();

export const SearchScreen: React.FC = () => {
  const { state, allTracks, playTrack, navigate, openMoreOptions, showToast } = useDhun();
  const ytPlayer = useYouTubePlayer();
  const [ytHistory, setYtHistory] = useState<YouTubeHistoryEntry[]>(getYouTubeListeningHistory);
  useEffect(() => {
    const refresh = () => setYtHistory(getYouTubeListeningHistory());
    window.addEventListener('dhun:yt-history-updated', refresh);
    return () => window.removeEventListener('dhun:yt-history-updated', refresh);
  }, []);
  const langQueryParam = useMemo(
    () => resolveActiveLanguages(state.app.musicLanguages).map((l) => l.key).join(','),
    [state.app.musicLanguages],
  );
  const dynamicTags = useMemo(() => {
    const custom = buildPersonalizedQueries({
      ytHistory,
      musicLanguages: state.app.musicLanguages,
      likedTrackIds: state.likedTrackIds,
      recentlyPlayedIds: state.recentlyPlayedIds,
      allTracks,
      preferredMoods: state.profile.moods,
      tastePersonalization: state.privacy.tastePersonalization,
    }).map((c) => c.query);
    return Array.from(new Set([...custom, ...TRENDING_TAGS])).slice(0, 8);
  }, [
    ytHistory,
    state.app.musicLanguages,
    state.likedTrackIds,
    state.recentlyPlayedIds,
    allTracks,
    state.profile.moods,
    state.privacy.tastePersonalization,
  ]);
  const [query, setQuery] = useState('');
  const [ytStatus, setYtStatus] = useState<MediaApiStatus['youtube'] | null>(null);
  const [ytSuggestions, setYtSuggestions] = useState<string[]>([]);
  const [ytItems, setYtItems] = useState<YouTubeMusicItem[]>([]);
  const [ytNextPageToken, setYtNextPageToken] = useState<string | null>(null);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytLoadingMore, setYtLoadingMore] = useState(false);
  const [ytError, setYtError] = useState<{ code?: string; message: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const trimmed = query.trim();
  const trimmedLower = trimmed.toLowerCase();

  // Check server YouTube availability once
  useEffect(() => {
    let active = true;
    void fetch('/api/media/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: MediaApiStatus | null) => {
        if (active && data?.youtube) setYtStatus(data.youtube);
      })
      .catch(() => {
        // Silent fallback: local search always remains available
      });
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  // Zero-quota suggestions when user types >= 2 chars
  useEffect(() => {
    if (trimmed.length < 2) {
      setYtSuggestions([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/media/youtube/suggestions?q=${encodeURIComponent(trimmed)}&langs=${encodeURIComponent(langQueryParam)}`,
          { signal: ctrl.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions?: string[] };
        if (Array.isArray(data.suggestions)) {
          setYtSuggestions(
            data.suggestions.filter((s) => s.toLowerCase() !== trimmedLower).slice(0, 4),
          );
        }
      } catch {
        // Ignore aborted requests
      }
    }, 180);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [trimmed, trimmedLower, langQueryParam]);

  const fetchYouTubeSearch = useCallback(
    async (searchText: string, pageToken: string | null = null) => {
      const clean = searchText.trim();
      if (clean.length < 3) return;
      const cacheKey = clean.toLowerCase();
      const isLoadMore = Boolean(pageToken);

      if (!isLoadMore) {
        const cached = searchScreenYtCache.get(cacheKey);
        if (cached && Date.now() - cached.storedAt < 1000 * 60 * 5) {
          setYtItems(cached.items);
          setYtNextPageToken(cached.nextPageToken);
          setYtError(null);
          return;
        }
        abortRef.current?.abort();
      }

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      if (isLoadMore) setYtLoadingMore(true);
      else setYtLoading(true);
      setYtError(null);

      try {
        const params = new URLSearchParams({ q: clean, region: 'IN', maxResults: '8' });
        if (pageToken) params.set('pageToken', pageToken);

        const res = await fetch(`/api/media/youtube/search?${params.toString()}`, {
          signal: ctrl.signal,
        });
        const data = (await res.json()) as Partial<YouTubePageResponse> & {
          error?: string;
          code?: string;
        };

        if (data.quota) {
          setYtStatus({ configured: true, quota: data.quota });
        }

        if (!res.ok) {
          if (!isLoadMore) {
            setYtItems([]);
            setYtNextPageToken(null);
          }
          if (data.code !== 'YOUTUBE_NOT_CONFIGURED') {
            setYtError({
              code: data.code,
              message: data.error || 'Could not search YouTube right now.',
            });
          }
          return;
        }

        const incoming = Array.isArray(data.items) ? data.items : [];
        const nextToken = data.nextPageToken ?? null;

        setYtItems((prev) => {
          const seen = new Set(isLoadMore ? prev.map((v) => v.videoId) : []);
          const nextList = isLoadMore
            ? [...prev, ...incoming.filter((v) => !seen.has(v.videoId))]
            : incoming;
          searchScreenYtCache.set(cacheKey, {
            items: nextList,
            nextPageToken: nextToken,
            storedAt: Date.now(),
          });
          return nextList;
        });
        setYtNextPageToken(nextToken);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setYtError({ message: 'Network error while searching YouTube.' });
      } finally {
        setYtLoading(false);
        setYtLoadingMore(false);
      }
    },
    [],
  );

  // 550ms debounced YouTube search (only when configured & not quota-exhausted)
  useEffect(() => {
    if (trimmed.length < 3) {
      setYtItems([]);
      setYtNextPageToken(null);
      setYtError(null);
      return;
    }
    if (!ytStatus?.configured || ytStatus.quota.exhausted) return;

    const timer = window.setTimeout(() => {
      void fetchYouTubeSearch(trimmed, null);
    }, 550);

    return () => window.clearTimeout(timer);
  }, [trimmed, ytStatus?.configured, ytStatus?.quota.exhausted, fetchYouTubeSearch]);

  const matchingTracks = useMemo(() => {
    if (!trimmedLower) return allTracks.slice(0, 7);
    return allTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(trimmedLower) ||
        t.artistName.toLowerCase().includes(trimmedLower) ||
        t.albumTitle.toLowerCase().includes(trimmedLower) ||
        t.category.toLowerCase().includes(trimmedLower) ||
        (t.hindiTitle && t.hindiTitle.toLowerCase().includes(trimmedLower)),
    );
  }, [trimmedLower, allTracks]);

  const matchingArtists = useMemo(() => {
    if (!trimmedLower) return [];
    return ARTISTS.filter(
      (a) =>
        a.name.toLowerCase().includes(trimmedLower) ||
        a.genre.toLowerCase().includes(trimmedLower),
    );
  }, [trimmedLower]);

  const handleCopyVideoId = async (videoId: string) => {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(videoId);
      showToast(`Copied ID ${videoId}`);
    } catch {
      showToast(videoId);
    }
  };

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <header className="px-5 pt-6 pb-3">
        <h1 className="font-headline text-display-lg-mobile text-dark-on-surface mb-4">
          Search
        </h1>
        <div className="relative flex items-center">
          <Icon
            name="search"
            className="text-[20px] text-dark-on-surface-variant absolute left-4 pointer-events-none"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Songs, artists, YouTube music, or local MP3s..."
            className="w-full h-12 pl-11 pr-11 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline focus:border-dark-primary focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant cursor-pointer"
            >
              <Icon name="close" className="text-[18px]" />
            </button>
          )}
        </div>

        {/* Zero-quota inline suggestions */}
        {ytSuggestions.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-2.5">
            {ytSuggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setQuery(s)}
                className="h-8 px-3 rounded-xl bg-dark-surface-container border border-dark-outline-variant/40 text-label-sm text-dark-on-surface-variant hover:text-dark-primary shrink-0 cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="px-5 space-y-6 pt-2">
        {/* Live YouTube & Instagram Discovery Launch */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              navigate('live-media', {
                mediaSource: 'youtube',
                initialQuery: trimmed || undefined,
              })
            }
            className="h-11 px-3 rounded-2xl bg-dark-surface-container border border-dark-primary/35 text-label-lg text-dark-primary flex items-center justify-center gap-1.5 hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <Icon name="smart_display" className="text-[19px]" />
            <span className="truncate">{trimmed ? 'YouTube Hub' : 'YouTube Discovery'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              navigate('live-media', {
                mediaSource: 'instagram',
                initialQuery: trimmed || undefined,
              })
            }
            className="h-11 px-3 rounded-2xl bg-dark-surface-container border border-dark-secondary/35 text-label-lg text-dark-secondary flex items-center justify-center gap-1.5 hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <Icon name="graphic_eq" className="text-[19px]" />
            <span className="truncate">{trimmed ? 'IG Audio' : 'Instagram Music'}</span>
          </button>
        </section>

        {/* Trending Search Tags */}
        <section>
          <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant mb-2.5">
            Trending Searches
          </p>
          <div className="flex flex-wrap gap-2">
            {dynamicTags.map((tag) => {
              const active = trimmedLower === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setQuery(active ? '' : tag)}
                  className={`px-3.5 py-2 rounded-full text-label-lg border transition cursor-pointer ${
                    active
                      ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                      : 'bg-dark-surface-container text-dark-on-surface border-dark-outline-variant/50 hover:border-dark-primary/50'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </section>

        {/* ==================== YOUTUBE MUSIC RESULTS SECTION (FIRST WHEN SEARCHING) ==================== */}
        {trimmed.length >= 3 && (
          <section className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Icon name="smart_display" filled className="text-[20px] text-dark-primary" />
                <h2 className="font-headline text-title-lg text-dark-on-surface">
                  Official Songs &amp; Videos
                </h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  navigate('live-media', { mediaSource: 'youtube', initialQuery: trimmed })
                }
                className="text-label-sm text-dark-primary hover:underline cursor-pointer"
              >
                Open Discovery
              </button>
            </div>

            {ytStatus && !ytStatus.configured ? (
              <div className="p-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 text-body-sm text-dark-on-surface-variant space-y-1.5">
                <p className="text-title-md text-dark-on-surface">YouTube API key not configured</p>
                <p>
                  Add <code className="font-mono text-dark-primary">YOUTUBE_API_KEY</code> in{' '}
                  <code className="font-mono">.env</code> on the server to include live YouTube
                  results here.
                </p>
              </div>
            ) : ytStatus?.quota.exhausted || ytError ? (
              <div className="p-4 rounded-2xl bg-dark-error-container/35 border border-dark-error/40 text-body-sm text-dark-on-error-container">
                {ytError?.message ||
                  'YouTube API daily quota is reached. Local MP3 and Dhun Library search continue working normally.'}
              </div>
            ) : ytLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-20 rounded-2xl bg-dark-surface-container animate-pulse"
                  />
                ))}
              </div>
            ) : ytItems.length === 0 ? (
              <p className="text-body-sm text-dark-on-surface-variant">
                No YouTube music videos matched &ldquo;{trimmed}&rdquo;.
              </p>
            ) : (
              <div className="space-y-2.5">
                {ytItems.map((item) => {
                  const isCurrent =
                    ytPlayer.activeSource === 'youtube' &&
                    ytPlayer.currentVideo?.videoId === item.videoId;
                  const isActivePlaying = isCurrent && ytPlayer.isPlaying;

                  return (
                    <article
                      key={item.videoId}
                      className={`p-2.5 rounded-2xl border transition ${
                        isCurrent
                          ? 'bg-dark-primary/15 border-dark-primary/60'
                          : 'bg-dark-surface-container border-dark-outline-variant/35'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            isCurrent
                              ? ytPlayer.togglePlay()
                              : ytPlayer.playVideo(item, ytItems)
                          }
                          className="relative w-22 aspect-video rounded-xl overflow-hidden shrink-0 bg-dark-surface-container-lowest cursor-pointer"
                        >
                          <ArtworkImg
                            src={item.thumbnail}
                            alt={item.title}
                            className="w-full h-full"
                          />
                          {(item.durationSec > 0 || item.isLive) && (
                            <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/80 font-mono text-[10px] text-white tabular-nums">
                              {item.isLive ? 'LIVE' : formatTime(item.durationSec)}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            isCurrent
                              ? ytPlayer.togglePlay()
                              : ytPlayer.playVideo(item, ytItems)
                          }
                          className="min-w-0 flex-1 text-left cursor-pointer"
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
                              {item.viewsLabel ? ` · ${item.viewsLabel}` : ''} · YouTube
                            </span>
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            isCurrent
                              ? ytPlayer.togglePlay()
                              : ytPlayer.playVideo(item, ytItems)
                          }
                          aria-label={isActivePlaying ? `Pause ${item.title}` : `Play ${item.title}`}
                          className="w-11 h-11 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer"
                        >
                          <Icon
                            name={isActivePlaying ? 'pause' : 'play_arrow'}
                            filled
                            className="text-[22px]"
                          />
                        </button>
                      </div>

                      <div className="mt-2 pt-1.5 border-t border-dark-outline-variant/25 flex items-center justify-between gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => void handleCopyVideoId(item.videoId)}
                          className="font-mono text-dark-outline hover:text-dark-primary inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>ID: {item.videoId}</span>
                          <Icon name="content_copy" className="text-[13px]" />
                        </button>
                        <a
                          href={item.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-dark-secondary hover:underline inline-flex items-center gap-1"
                        >
                          <span>Watch on YouTube</span>
                          <Icon name="open_in_new" className="text-[13px]" />
                        </a>
                      </div>
                    </article>
                  );
                })}

                {ytNextPageToken && (
                  <button
                    type="button"
                    disabled={ytLoadingMore}
                    onClick={() => void fetchYouTubeSearch(trimmed, ytNextPageToken)}
                    className="w-full h-11 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/50 text-label-lg text-dark-primary hover:bg-dark-surface-container-high disabled:opacity-50 transition cursor-pointer"
                  >
                    {ytLoadingMore ? 'Loading more…' : 'Load More YouTube Results'}
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* ==================== LOCAL & DHUN LIBRARY SECTION ==================== */}
        {matchingArtists.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="font-headline text-title-lg text-dark-on-surface">
              Dhun Library Artists
            </h2>
            {matchingArtists.map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => navigate('artist-profile', { artistId: artist.id })}
                className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35 text-left hover:bg-dark-surface-container-high transition cursor-pointer"
              >
                <ArtworkImg
                  src={artist.avatar}
                  alt={artist.name}
                  className="w-12 h-12 rounded-full shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-title-md text-dark-on-surface truncate">{artist.name}</p>
                  <p className="text-body-sm text-dark-on-surface-variant truncate">
                    {artist.genre} · Dhun Library
                  </p>
                </div>
                <Icon name="chevron_right" className="text-[20px] text-dark-outline" />
              </button>
            ))}
          </section>
        )}

        {(!trimmed || matchingTracks.length > 0) && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-headline text-title-lg text-dark-on-surface">
                {trimmed
                  ? `Local & Offline Tracks (${matchingTracks.length})`
                  : 'Local & Offline Library'}
              </h2>
              {!trimmed && (
                <button
                  type="button"
                  onClick={() => navigate('downloads')}
                  className="text-label-sm text-dark-primary hover:underline cursor-pointer"
                >
                  + Import MP3
                </button>
              )}
            </div>

            {matchingTracks.length === 0 ? (
              <div className="p-5 rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 text-center">
                <p className="text-title-md text-dark-on-surface">No local MP3 tracks yet</p>
                <p className="text-body-sm text-dark-on-surface-variant mt-1">
                  Import MP3 files from your device or search live official songs above.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {matchingTracks.map((track) => (
                  <div
                    key={track.id}
                    className="flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container/70 hover:bg-dark-surface-container transition"
                  >
                    <button
                      type="button"
                      onClick={() => playTrack(track)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <ArtworkImg
                        src={track.artwork}
                        alt={track.title}
                        className="w-12 h-12 rounded-xl shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-title-md text-dark-on-surface truncate">{track.title}</p>
                        <p className="text-body-sm text-dark-on-surface-variant truncate">
                          {track.artistName} · {formatTime(track.durationSec)} ·{' '}
                          {track.isLocalUpload ? 'Local MP3' : 'Offline Audio'}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => openMoreOptions(track)}
                      aria-label={`More options for ${track.title}`}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface shrink-0 cursor-pointer"
                    >
                      <Icon name="more_vert" className="text-[20px]" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <MiniPlayerAndNav activeTab="search" variant="search-center-play" />
    </div>
  );
};

export const LibraryHubScreen: React.FC = () => {
  const {
    state,
    localTracks,
    allPlaylists,
    createUserPlaylist,
    navigate,
  } = useDhun();

  const [showCreate, setShowCreate] = useState(false);
  const [playlistTitle, setPlaylistTitle] = useState('');

  const savedAlbums = ALBUMS.filter((a) => state.savedAlbumIds.includes(a.id));
  const followedArtists = ARTISTS.filter((a) => state.followedArtistIds.includes(a.id));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistTitle.trim()) return;
    const pl = createUserPlaylist(playlistTitle.trim());
    setPlaylistTitle('');
    setShowCreate(false);
    navigate('playlist-details', { playlistId: pl.id });
  };

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <header className="px-5 pt-6 pb-4 flex items-center justify-between">
        <div>
          <p className="font-mono text-mono-sm uppercase tracking-widest text-dark-secondary">
            Your Sanctuary
          </p>
          <h1 className="font-headline text-display-lg-mobile text-dark-on-surface">
            Library
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="h-10 px-3.5 rounded-full bg-dark-surface-container-high border border-dark-outline-variant/60 text-label-lg text-dark-primary flex items-center gap-1.5 cursor-pointer"
        >
          <Icon name="add" className="text-[18px]" />
          <span>New Mix</span>
        </button>
      </header>

      <main className="px-5 space-y-6">
        {showCreate && (
          <form
            onSubmit={handleCreate}
            className="p-4 rounded-2xl bg-dark-surface-container border border-dark-primary/40 space-y-3"
          >
            <p className="text-title-md text-dark-on-surface">Create New Playlist</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={playlistTitle}
                onChange={(e) => setPlaylistTitle(e.target.value)}
                placeholder="e.g. Midnight Chai Sessions"
                className="flex-1 h-11 px-3.5 rounded-xl bg-dark-surface-container-lowest border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-dark-primary text-dark-on-primary text-label-lg cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        )}

        {/* Quick Hub Cards: Liked Songs & Downloads/Local MP3 */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => navigate('liked-songs')}
            className="p-4 rounded-3xl bg-gradient-to-br from-dark-secondary-container/70 to-dark-surface-container border border-dark-secondary/30 text-left active:scale-[0.98] transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-2xl bg-dark-secondary/20 text-dark-secondary flex items-center justify-center mb-3">
              <Icon name="favorite" filled className="text-[22px]" />
            </div>
            <p className="font-headline text-title-lg text-dark-on-surface">Liked Songs</p>
            <p className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums mt-0.5">
              {state.likedTrackIds.length} tracks
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('downloads')}
            className="p-4 rounded-3xl bg-gradient-to-br from-dark-primary/20 to-dark-surface-container border border-dark-primary/30 text-left active:scale-[0.98] transition cursor-pointer"
          >
            <div className="w-10 h-10 rounded-2xl bg-dark-primary/20 text-dark-primary flex items-center justify-center mb-3">
              <Icon name="download_done" className="text-[22px]" />
            </div>
            <p className="font-headline text-title-lg text-dark-on-surface">Downloads</p>
            <p className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums mt-0.5">
              {state.downloadedTrackIds.length} offline · {localTracks.length} MP3
            </p>
          </button>
        </div>

        {/* Playlists */}
        <section>
          <h2 className="font-headline text-headline-md text-dark-on-surface mb-3">
            Playlists
          </h2>
          <div className="space-y-2.5">
            {allPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => navigate('playlist-details', { playlistId: pl.id })}
                className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35 text-left hover:bg-dark-surface-container-high transition cursor-pointer"
              >
                <ArtworkImg
                  src={pl.artwork}
                  alt={pl.title}
                  className="w-13 h-13 rounded-xl shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-title-md text-dark-on-surface truncate">{pl.title}</p>
                  <p className="text-body-sm text-dark-on-surface-variant truncate">
                    {pl.badge} · {pl.subtitle}
                  </p>
                </div>
                <Icon name="chevron_right" className="text-[20px] text-dark-outline" />
              </button>
            ))}
          </div>
        </section>

        {/* Saved Albums */}
        <section>
          <h2 className="font-headline text-headline-md text-dark-on-surface mb-3">
            Saved Albums
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {(savedAlbums.length > 0 ? savedAlbums : ALBUMS.slice(0, 2)).map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => navigate('album-details', { albumId: album.id })}
                className="rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35 overflow-hidden text-left cursor-pointer"
              >
                <ArtworkImg
                  src={album.artwork}
                  alt={album.title}
                  className="w-full aspect-square"
                />
                <div className="p-3">
                  <p className="text-label-lg text-dark-on-surface truncate">{album.title}</p>
                  <p className="text-body-sm text-dark-on-surface-variant truncate">
                    {album.artistName}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Followed Artists */}
        <section>
          <h2 className="font-headline text-headline-md text-dark-on-surface mb-3">
            Followed Artists
          </h2>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
            {(followedArtists.length > 0 ? followedArtists : ARTISTS.slice(0, 3)).map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => navigate('artist-profile', { artistId: artist.id })}
                className="flex flex-col items-center w-20 shrink-0 gap-2 cursor-pointer"
              >
                <ArtworkImg
                  src={artist.avatar}
                  alt={artist.name}
                  className="w-18 h-18 rounded-full border border-dark-primary/40"
                />
                <span className="text-body-sm text-dark-on-surface text-center truncate w-full">
                  {artist.name}
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>

      <MiniPlayerAndNav activeTab="library" />
    </div>
  );
};
