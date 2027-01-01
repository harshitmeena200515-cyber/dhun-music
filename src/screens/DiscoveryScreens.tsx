import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArtworkImg, Icon, MiniPlayerAndNav, openAddToMediaPlaylist, SwitchControl } from '../components/SharedUI';
import { useDhun } from '../context/DhunContext';
import { useYouTubePlayer } from '../context/YouTubePlayerContext';
import { ALBUMS, ARTISTS, formatTime, getInitials } from '../data/catalog';
import type { MediaApiStatus, YouTubeMusicItem, YouTubePageResponse } from '../types';
import {
  buildEraQueryForLanguages,
  buildPersonalizedQueries,
  buildSuggestedPublicPlaylists,
  createUserMediaPlaylist,
  getUserActivityState,
  getUserMediaPlaylists,
  getYouTubeListeningHistory,
  isLikedProfilePublic,
  LIKED_MEDIA_PLAYLIST_ID,
  markYouTubeNotInterested,
  MOOD_DISCOVERY_PRESETS,
  MUSIC_ERA_OPTIONS,
  OFFICIAL_MUSIC_CHANNELS,
  rankYouTubeItemsByTaste,
  recordSearchIntent,
  resolveActiveLanguages,
  toggleLikeYouTubeVideo,
  toggleMediaPlaylistPublic,
  youtubeItemFromHistoryEntry,
  type MusicEraFilter,
  type UserActivityState,
  type UserMediaPlaylist,
  type YouTubeHistoryEntry,
} from '../utils/recommendations';

const homeEraFeedCache = new Map<string, { items: YouTubeMusicItem[]; storedAt: number }>();

export const HomeBentoScreen: React.FC = () => {
  const {
    state,
    allTracks,
    currentTrack,
    isPlaying,
    playTrack,
    navigate,
    showToast,
  } = useDhun();

  const [homeEra, setHomeEra] = useState<MusicEraFilter>('latest');
  const ytPlayer = useYouTubePlayer();
  const [ytHistory, setYtHistory] = useState<YouTubeHistoryEntry[]>(getYouTubeListeningHistory);
  const [userActivity, setUserActivity] = useState<UserActivityState>(getUserActivityState);
  const [mediaPlaylists, setMediaPlaylists] = useState<UserMediaPlaylist[]>(getUserMediaPlaylists);
  const [likedPublic, setLikedPublic] = useState<boolean>(isLikedProfilePublic);

  const activeLanguages = useMemo(
    () => resolveActiveLanguages(state.app.musicLanguages),
    [state.app.musicLanguages],
  );
  const langKey = useMemo(
    () => activeLanguages.map((l) => l.key).join(','),
    [activeLanguages],
  );

  const initialCacheKey = `${langKey || 'default'}:${homeEra}`;
  const [homeVideos, setHomeVideos] = useState<YouTubeMusicItem[]>(
    () => homeEraFeedCache.get(initialCacheKey)?.items || [],
  );
  const [homeVideosLoading, setHomeVideosLoading] = useState<boolean>(
    () => !homeEraFeedCache.get(initialCacheKey),
  );

  useEffect(() => {
    const refreshActivity = () => {
      setYtHistory(getYouTubeListeningHistory());
      setUserActivity(getUserActivityState());
    };
    const refreshPlaylists = () => {
      setMediaPlaylists(getUserMediaPlaylists());
      setLikedPublic(isLikedProfilePublic());
    };
    window.addEventListener('dhun:yt-history-updated', refreshActivity);
    window.addEventListener('dhun:media-playlists-updated', refreshPlaylists);
    return () => {
      window.removeEventListener('dhun:yt-history-updated', refreshActivity);
      window.removeEventListener('dhun:media-playlists-updated', refreshPlaylists);
    };
  }, []);

  useEffect(() => {
    const cacheKey = `${langKey || 'default'}:${homeEra}`;
    const cached = homeEraFeedCache.get(cacheKey);
    if (cached && Date.now() - cached.storedAt < 5 * 60_000) {
      setHomeVideos(cached.items);
      setHomeVideosLoading(false);
      return;
    }
    let active = true;
    setHomeVideosLoading(true);
    const endpoint =
      homeEra === 'latest'
        ? `/api/media/youtube/trending?region=IN&maxResults=25&langs=${encodeURIComponent(langKey || 'hindi,english,punjabi')}`
        : `/api/media/youtube/search?region=IN&maxResults=16&era=${homeEra}&q=${encodeURIComponent(buildEraQueryForLanguages(homeEra, state.app.musicLanguages))}`;

    void fetch(endpoint)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: YouTubePageResponse | null) => {
        if (!active || !data || !Array.isArray(data.items)) return;
        const nonShorts = data.items.filter((item) => !item.isShort);
        const verifiedOfficial = nonShorts.filter((item) => item.isOfficialChannel);
        const famous =
          verifiedOfficial.length >= 4
            ? verifiedOfficial
            : nonShorts.filter((item) => item.isOfficialChannel || item.viewCount >= 500_000);
        const officialVideos = famous.length >= 4 ? famous : nonShorts;
        homeEraFeedCache.set(cacheKey, { items: officialVideos, storedAt: Date.now() });
        setHomeVideos(officialVideos);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHomeVideosLoading(false);
      });
    return () => {
      active = false;
    };
  }, [langKey, homeEra, state.app.musicLanguages]);

  // Separate New Fresh Suggestions (exclude already played!) from Recently Played
  const rankedHomeVideos = useMemo(
    () =>
      rankYouTubeItemsByTaste(
        homeVideos,
        ytHistory,
        state.app.musicLanguages,
        state.privacy.tastePersonalization,
        { excludePlayed: true, filterUnrequestedRegions: true, era: homeEra },
      ),
    [homeVideos, ytHistory, state.app.musicLanguages, state.privacy.tastePersonalization, homeEra],
  );

  const publicSuggestedPlaylists = useMemo(
    () => buildSuggestedPublicPlaylists(state.profile.name, rankedHomeVideos.length > 0 ? rankedHomeVideos : homeVideos),
    [state.profile.name, rankedHomeVideos, homeVideos, mediaPlaylists, userActivity.likedVideos, likedPublic],
  );

  const recentTracks = useMemo(() => {
    const resolved = state.recentlyPlayedIds
      .map((id) => allTracks.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    return resolved.length >= 3 ? resolved.slice(0, 3) : allTracks.slice(0, 3);
  }, [state.recentlyPlayedIds, allTracks]);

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

        {/* New Launches & Fresh Unplayed Suggestions — First Priority */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                {homeEra === 'latest'
                  ? 'New Releases & Fresh Mix'
                  : homeEra === '2021-2024'
                    ? '2021–2024 Hits'
                    : '2021 & Older Classics'}
              </h2>
              <p className="text-body-sm text-dark-on-surface-variant">
                Fresh {activeLanguages.map((l) => l.shortLabel).join(', ')} songs · Played hidden
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('live-media', { mediaSource: 'youtube', mediaEra: homeEra === 'all' ? 'latest' : homeEra })}
              className="text-label-lg text-dark-primary hover:underline cursor-pointer shrink-0"
            >
              See All
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-5 px-5 pb-3">
            {MUSIC_ERA_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHomeEra(opt.id)}
                className={`h-8 px-3 rounded-full border text-label-sm shrink-0 transition cursor-pointer ${
                  homeEra === opt.id
                    ? 'bg-dark-primary text-dark-on-primary border-dark-primary font-semibold'
                    : 'bg-dark-surface-container border-dark-outline-variant/45 text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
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
                const isLiked = userActivity.likedVideoIds.includes(item.videoId);
                return (
                  <div
                    key={`home-yt-${item.videoId}`}
                    className={`w-56 shrink-0 rounded-2xl overflow-hidden bg-dark-surface-container border transition ${
                      isCurrent
                        ? 'border-dark-primary ring-1 ring-dark-primary/40'
                        : 'border-dark-outline-variant/40 hover:border-dark-primary/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        isCurrent
                          ? ytPlayer.togglePlay()
                          : ytPlayer.playVideo(item, rankedHomeVideos)
                      }
                      className="w-full text-left block cursor-pointer"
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
                      <div className="px-3 pt-2.5 pb-1">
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
                    <div className="px-2.5 pb-2 pt-1 flex items-center justify-between border-t border-dark-outline-variant/20 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const liked = toggleLikeYouTubeVideo(item);
                          showToast(liked ? 'Liked · Added to Liked Mix' : 'Removed like');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-dark-on-surface-variant hover:text-dark-secondary cursor-pointer"
                      >
                        <Icon
                          name="favorite"
                          filled={isLiked}
                          className={`text-[15px] ${isLiked ? 'text-dark-secondary' : ''}`}
                        />
                        <span>{isLiked ? 'Liked' : 'Like'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddToMediaPlaylist(item)}
                        className="inline-flex items-center gap-1 text-[11px] text-dark-primary hover:underline cursor-pointer"
                      >
                        <Icon name="playlist_add" className="text-[15px]" />
                        <span>Playlist</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          markYouTubeNotInterested(item);
                          showToast('Hidden · Fewer songs like this');
                        }}
                        aria-label={`Not interested in ${item.title}`}
                        className="inline-flex items-center text-[11px] text-dark-on-surface-variant hover:text-dark-error cursor-pointer"
                      >
                        <Icon name="thumb_down" className="text-[14px]" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => navigate('live-media', { mediaSource: 'youtube', mediaEra: homeEra === 'all' ? 'latest' : homeEra })}
              className="w-full p-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 text-left flex items-center justify-between cursor-pointer"
            >
              <div>
                <p className="text-title-md text-dark-on-surface">
                  {homeVideos.length > 0 ? 'You played all trending picks!' : 'Browse Official Music & Videos'}
                </p>
                <p className="text-body-sm text-dark-on-surface-variant">
                  Switch era above or open Discovery for new songs
                </p>
              </div>
              <Icon name="arrow_forward" className="text-[20px] text-dark-primary" />
            </button>
          )}
        </section>

        {/* Discovery Navigation */}
        <section>
          <button
            type="button"
            onClick={() => navigate('live-media', { mediaSource: 'youtube' })}
            className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-dark-surface-container border border-dark-primary/30 text-left hover:bg-dark-surface-container-high active:scale-[0.98] transition cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-dark-primary/20 text-dark-primary flex items-center justify-center shrink-0">
                <Icon name="smart_display" filled className="text-[22px]" />
              </div>
              <div className="min-w-0">
                <p className="text-title-md text-dark-on-surface truncate">Official Music Discovery</p>
                <p className="text-body-sm text-dark-on-surface-variant truncate">
                  Explore new releases, 2021–2024 &amp; classic eras
                </p>
              </div>
            </div>
            <Icon name="chevron_right" className="text-[20px] text-dark-primary shrink-0" />
          </button>
        </section>

        {/* Separate Already-Played History Section */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Recently Played
              </h2>
              <p className="text-body-sm text-dark-on-surface-variant">
                Separated from fresh suggestions above
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="text-label-lg text-dark-primary hover:underline cursor-pointer"
            >
              Library
            </button>
          </div>

          {ytHistory.length > 0 ? (
            <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-5 px-5">
              {ytHistory.slice(0, 8).map((entry) => {
                const ytItem = youtubeItemFromHistoryEntry(entry);
                const queueItems = ytHistory.slice(0, 8).map(youtubeItemFromHistoryEntry);
                const isLiked = userActivity.likedVideoIds.includes(entry.videoId);
                return (
                  <div
                    key={entry.videoId}
                    className="w-48 shrink-0 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => ytPlayer.playVideo(ytItem, queueItems)}
                      className="w-full flex items-center gap-2.5 p-2 text-left hover:bg-dark-surface-container-high transition cursor-pointer"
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
                    <div className="px-2.5 py-1.5 border-t border-dark-outline-variant/20 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          const nowLiked = toggleLikeYouTubeVideo(ytItem);
                          showToast(nowLiked ? 'Liked' : 'Removed like');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-dark-on-surface-variant hover:text-dark-secondary cursor-pointer"
                      >
                        <Icon
                          name="favorite"
                          filled={isLiked}
                          className={`text-[14px] ${isLiked ? 'text-dark-secondary' : ''}`}
                        />
                        <span>{isLiked ? 'Liked' : 'Like'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddToMediaPlaylist(ytItem)}
                        className="inline-flex items-center gap-1 text-[11px] text-dark-primary hover:underline cursor-pointer"
                      >
                        <Icon name="playlist_add" className="text-[14px]" />
                        <span>Playlist</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-12 gap-3">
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
          )}
        </section>

        {/* Recommended For You (Moods & Personalized Tastes) */}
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

          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
            {MOOD_DISCOVERY_PRESETS.map((mood) => (
              <button
                key={mood.id}
                type="button"
                onClick={() =>
                  navigate('live-media', {
                    mediaSource: 'youtube',
                    initialQuery: mood.query,
                  })
                }
                className="h-9 px-3.5 rounded-full bg-dark-surface-container border border-dark-outline-variant/50 text-label-md text-dark-on-surface hover:border-dark-primary/50 shrink-0 transition cursor-pointer"
              >
                {mood.label}
              </button>
            ))}
          </div>

          {userActivity.likedVideos.length > 0 && (
            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-label-sm text-dark-on-surface-variant">
                  Your Liked Official Songs
                </p>
                <button
                  type="button"
                  onClick={() =>
                    navigate('playlist-details', { mediaPlaylistId: LIKED_MEDIA_PLAYLIST_ID })
                  }
                  className="text-label-sm text-dark-secondary hover:underline cursor-pointer"
                >
                  Open Playlist
                </button>
              </div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-5 px-5">
                {userActivity.likedVideos.slice(0, 6).map((entry) => {
                  const ytItem = youtubeItemFromHistoryEntry(entry);
                  return (
                    <button
                      key={`liked-${entry.videoId}`}
                      type="button"
                      onClick={() =>
                        ytPlayer.playVideo(
                          ytItem,
                          userActivity.likedVideos.map(youtubeItemFromHistoryEntry),
                        )
                      }
                      className="w-44 shrink-0 flex items-center gap-2.5 p-2 rounded-2xl bg-dark-surface-container border border-dark-secondary/35 text-left hover:border-dark-secondary transition cursor-pointer"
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
        </section>

        {/* Public & Community Playlists — Shown at Bottom of Home */}
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Public &amp; Community Playlists
              </h2>
              <p className="text-body-sm text-dark-on-surface-variant">
                Shared liked mixes &amp; listener playlists
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="text-label-sm text-dark-primary hover:underline cursor-pointer shrink-0"
            >
              + Create
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
            {publicSuggestedPlaylists.map((pl) => {
              const cover = pl.tracks[0]?.thumbnail || '/dhun-logo.png';
              return (
                <div
                  key={pl.id}
                  className="w-44 shrink-0 rounded-2xl overflow-hidden bg-dark-surface-container border border-dark-outline-variant/40 hover:border-dark-primary/50 transition"
                >
                  <button
                    type="button"
                    onClick={() => navigate('playlist-details', { mediaPlaylistId: pl.id })}
                    className="w-full text-left block cursor-pointer"
                  >
                    <div className="relative aspect-square bg-dark-surface-container-lowest">
                      <ArtworkImg
                        src={cover}
                        alt={pl.name}
                        className="w-full h-full"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-dark-surface/85 text-[10px] font-mono text-dark-primary">
                        Public
                      </span>
                      <span className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center shadow">
                        <Icon name="playlist_play" className="text-[18px]" />
                      </span>
                    </div>
                    <div className="p-2.5">
                      <p className="text-label-lg text-dark-on-surface truncate">{pl.name}</p>
                      <p className="text-body-sm text-dark-on-surface-variant truncate">
                        {pl.ownerName}
                        {pl.tracks.length > 0 ? ` · ${pl.tracks.length} songs` : ''}
                      </p>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Local & Offline Quick Card */}
        <section>
          <button
            type="button"
            onClick={() => navigate('downloads')}
            className="w-full p-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 flex items-center justify-between text-left hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-dark-primary/15 text-dark-primary flex items-center justify-center shrink-0">
                <Icon name="library_music" className="text-[20px]" />
              </div>
              <div className="min-w-0">
                <p className="text-title-md text-dark-on-surface truncate">
                  Your Local &amp; Offline MP3s
                </p>
                <p className="text-body-sm text-dark-on-surface-variant truncate">
                  Play downloaded files &amp; custom device audio offline
                </p>
              </div>
            </div>
            <Icon name="chevron_right" className="text-[20px] text-dark-outline shrink-0" />
          </button>
        </section>
      </main>

      <MiniPlayerAndNav activeTab="home" />
    </div>
  );
};

const searchScreenYtCache = new Map<
  string,
  { items: YouTubeMusicItem[]; nextPageToken: string | null; storedAt: number }
>();

export const SearchScreen: React.FC = () => {
  const { state, navigate, showToast } = useDhun();
  const ytPlayer = useYouTubePlayer();
  const [ytHistory, setYtHistory] = useState<YouTubeHistoryEntry[]>(getYouTubeListeningHistory);
  const [userActivity, setUserActivity] = useState<UserActivityState>(getUserActivityState);
  useEffect(() => {
    const refresh = () => {
      setYtHistory(getYouTubeListeningHistory());
      setUserActivity(getUserActivityState());
    };
    window.addEventListener('dhun:yt-history-updated', refresh);
    return () => window.removeEventListener('dhun:yt-history-updated', refresh);
  }, []);
  const langQueryParam = useMemo(
    () => resolveActiveLanguages(state.app.musicLanguages).map((l) => l.key).join(','),
    [state.app.musicLanguages],
  );

  const [query, setQuery] = useState('');
  const [searchEra, setSearchEra] = useState<MusicEraFilter>('latest');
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

  // Check server streaming status once
  useEffect(() => {
    let active = true;
    void fetch('/api/media/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: MediaApiStatus | null) => {
        if (active && data?.youtube) setYtStatus(data.youtube);
      })
      .catch(() => {});
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  // Zero-quota suggestions when typing >= 2 chars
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
    async (searchText: string, eraFilter: MusicEraFilter, pageToken: string | null = null) => {
      const clean = searchText.trim();
      const usesTrending = clean.length < 2 && eraFilter === 'latest';
      const effectiveQuery =
        clean.length >= 2
          ? clean
          : buildEraQueryForLanguages(eraFilter, state.app.musicLanguages);

      const cacheKey = usesTrending
        ? `t:${langQueryParam || 'default'}`
        : `s:${eraFilter}:${effectiveQuery.toLowerCase()}`;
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
        const params = new URLSearchParams({
          region: 'IN',
          maxResults: usesTrending ? '25' : '14',
          era: eraFilter,
          langs: langQueryParam || 'hindi,english,punjabi',
        });
        if (!usesTrending) params.set('q', effectiveQuery);
        if (pageToken) params.set('pageToken', pageToken);

        const endpoint = usesTrending
          ? `/api/media/youtube/trending?${params.toString()}`
          : `/api/media/youtube/search?${params.toString()}`;

        const res = await fetch(endpoint, { signal: ctrl.signal });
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
              message: data.error || 'Could not load music right now.',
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
        setYtError({ message: 'Network error while fetching live music.' });
      } finally {
        setYtLoading(false);
        setYtLoadingMore(false);
      }
    },
    [langQueryParam, state.app.musicLanguages],
  );

  // Immediately show live API music on open, and debounce manual searches cleanly
  useEffect(() => {
    if (!ytStatus?.configured || ytStatus.quota.exhausted) return;
    if (trimmed.length === 1) return;

    const delay = trimmed.length === 0 ? 0 : 480;
    const timer = window.setTimeout(() => {
      if (trimmed.length >= 2) recordSearchIntent(trimmed);
      void fetchYouTubeSearch(trimmed, searchEra, null);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [trimmed, searchEra, ytStatus?.configured, ytStatus?.quota.exhausted, fetchYouTubeSearch]);

  const rankedResults = useMemo(() => {
    const isManualSearch = trimmed.length >= 2;
    return rankYouTubeItemsByTaste(
      ytItems.filter((item) => !item.isShort),
      ytHistory,
      state.app.musicLanguages,
      state.privacy.tastePersonalization,
      {
        excludePlayed: !isManualSearch,
        filterUnrequestedRegions: !isManualSearch,
        era: searchEra,
      },
    );
  }, [ytItems, trimmed.length, ytHistory, state.app.musicLanguages, state.privacy.tastePersonalization, searchEra]);

  const matchingArtists = useMemo(() => {
    if (!trimmedLower) return [];
    return ARTISTS.filter(
      (a) =>
        a.name.toLowerCase().includes(trimmedLower) ||
        a.genre.toLowerCase().includes(trimmedLower),
    );
  }, [trimmedLower]);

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
            placeholder="Search any song, singer, 2021 hits, or regional..."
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

        {/* Era filter pills right inside Search */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2.5">
          {MUSIC_ERA_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSearchEra(opt.id)}
              className={`h-8 px-3 rounded-full border text-label-sm shrink-0 transition cursor-pointer ${
                searchEra === opt.id
                  ? 'bg-dark-primary text-dark-on-primary border-dark-primary font-semibold'
                  : 'bg-dark-surface-container border-dark-outline-variant/45 text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Zero-quota inline suggestions */}
        {ytSuggestions.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-2">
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
        {/* ==================== LIVE API MUSIC RESULTS SECTION (ALWAYS ACTIVE FIRST) ==================== */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon name="smart_display" filled className="text-[20px] text-dark-primary" />
              <h2 className="font-headline text-title-lg text-dark-on-surface">
                {trimmed.length >= 2
                  ? `Live Matches (${rankedResults.length})`
                  : searchEra === 'latest'
                    ? 'Live Official Stream'
                    : `${MUSIC_ERA_OPTIONS.find((e) => e.id === searchEra)?.label || 'Official'} Stream`}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                navigate('live-media', {
                  mediaSource: 'youtube',
                  initialQuery: trimmed || undefined,
                  mediaEra: searchEra === 'all' ? 'latest' : searchEra,
                })
              }
              className="text-label-sm text-dark-primary hover:underline cursor-pointer"
            >
              Open Discovery
            </button>
          </div>

          {ytStatus && !ytStatus.configured ? (
            <div className="p-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 text-body-sm text-dark-on-surface-variant space-y-1.5">
              <p className="text-title-md text-dark-on-surface">Live Streaming API Not Configured</p>
              <p>
                Configure the streaming key on the server to browse and play live online music here.
              </p>
            </div>
          ) : ytStatus?.quota.exhausted || ytError ? (
            <div className="p-4 rounded-2xl bg-dark-error-container/35 border border-dark-error/40 text-body-sm text-dark-on-error-container">
              {ytError?.message ||
                'Daily live music API quota is reached. Your Offline MP3s in Library continue working normally.'}
            </div>
          ) : ytLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-20 rounded-2xl bg-dark-surface-container animate-pulse"
                />
              ))}
            </div>
          ) : rankedResults.length === 0 ? (
            <p className="text-body-sm text-dark-on-surface-variant">
              {trimmed.length >= 2
                ? `No songs matched "${trimmed}". Try a singer or song title.`
                : 'Tap above or type a song name to stream live music.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {rankedResults.map((item) => {
                const isCurrent =
                  ytPlayer.activeSource === 'youtube' &&
                  ytPlayer.currentVideo?.videoId === item.videoId;
                const isActivePlaying = isCurrent && ytPlayer.isPlaying;
                const isLiked = userActivity.likedVideoIds.includes(item.videoId);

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
                            : ytPlayer.playVideo(item, rankedResults)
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
                            : ytPlayer.playVideo(item, rankedResults)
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
                            {item.viewsLabel ? ` · ${item.viewsLabel}` : ''}
                          </span>
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const nowLiked = toggleLikeYouTubeVideo(item);
                            showToast(nowLiked ? 'Liked · Added to Liked Mix' : 'Removed like');
                          }}
                          aria-label="Like song"
                          className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-secondary cursor-pointer"
                        >
                          <Icon
                            name="favorite"
                            filled={isLiked}
                            className={`text-[18px] ${isLiked ? 'text-dark-secondary' : ''}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => openAddToMediaPlaylist(item)}
                          aria-label="Add to playlist"
                          className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary cursor-pointer"
                        >
                          <Icon name="playlist_add" className="text-[19px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            isCurrent
                              ? ytPlayer.togglePlay()
                              : ytPlayer.playVideo(item, rankedResults)
                          }
                          aria-label={isActivePlaying ? `Pause ${item.title}` : `Play ${item.title}`}
                          className="w-10 h-10 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer"
                        >
                          <Icon
                            name={isActivePlaying ? 'pause' : 'play_arrow'}
                            filled
                            className="text-[20px]"
                          />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}

              {ytNextPageToken && (
                <button
                  type="button"
                  disabled={ytLoadingMore}
                  onClick={() => void fetchYouTubeSearch(trimmed, searchEra, ytNextPageToken)}
                  className="w-full h-11 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/50 text-label-lg text-dark-primary hover:bg-dark-surface-container-high disabled:opacity-50 transition cursor-pointer"
                >
                  {ytLoadingMore ? 'Loading more…' : 'Load More Results'}
                </button>
              )}
            </div>
          )}
        </section>

        {matchingArtists.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="font-headline text-title-lg text-dark-on-surface">
              Dhun Artists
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
                    {artist.genre}
                  </p>
                </div>
                <Icon name="chevron_right" className="text-[20px] text-dark-outline" />
              </button>
            ))}
          </section>
        )}

        {/* Local / Offline MP3s separated neatly to Library -> Downloads */}
        <section>
          <button
            type="button"
            onClick={() => navigate('downloads')}
            className="w-full p-3.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 flex items-center justify-between text-left hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Icon name="folder_open" className="text-[20px] text-dark-on-surface-variant shrink-0" />
              <div className="min-w-0">
                <p className="text-label-lg text-dark-on-surface">Device &amp; Offline MP3s</p>
                <p className="text-body-sm text-dark-on-surface-variant truncate">
                  Saved files live inside Library &gt; Downloads
                </p>
              </div>
            </div>
            <Icon name="chevron_right" className="text-[19px] text-dark-outline shrink-0" />
          </button>
        </section>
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
    navigate,
    showToast,
  } = useDhun();

  const [showCreate, setShowCreate] = useState(false);
  const [playlistTitle, setPlaylistTitle] = useState('');
  const [playlistPublic, setPlaylistPublic] = useState(true);
  const [mediaPlaylists, setMediaPlaylists] = useState<UserMediaPlaylist[]>(getUserMediaPlaylists);
  const [userActivity, setUserActivity] = useState<UserActivityState>(getUserActivityState);

  useEffect(() => {
    const refresh = () => {
      setMediaPlaylists(getUserMediaPlaylists());
      setUserActivity(getUserActivityState());
    };
    window.addEventListener('dhun:media-playlists-updated', refresh);
    window.addEventListener('dhun:yt-history-updated', refresh);
    return () => {
      window.removeEventListener('dhun:media-playlists-updated', refresh);
      window.removeEventListener('dhun:yt-history-updated', refresh);
    };
  }, []);

  const savedAlbums = ALBUMS.filter((a) => state.savedAlbumIds.includes(a.id));
  const followedArtists = ARTISTS.filter((a) => state.followedArtistIds.includes(a.id));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistTitle.trim()) return;
    const pl = createUserMediaPlaylist(
      playlistTitle.trim(),
      state.profile.name || 'Dhun Listener',
      playlistPublic,
    );
    setPlaylistTitle('');
    setShowCreate(false);
    showToast(`Created "${pl.name}"`);
    navigate('playlist-details', { mediaPlaylistId: pl.id });
  };

  const totalLikedCount = userActivity.likedVideos.length + state.likedTrackIds.length;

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
            <p className="text-title-md text-dark-on-surface">Create Custom Song Playlist</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={playlistTitle}
                onChange={(e) => setPlaylistTitle(e.target.value)}
                placeholder="e.g. Late Night Vibes"
                className="flex-1 h-11 px-3.5 rounded-xl bg-dark-surface-container-lowest border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-dark-primary text-dark-on-primary text-label-lg cursor-pointer"
              >
                Save
              </button>
            </div>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-body-sm text-dark-on-surface-variant">
                Public (Show in Home Community Suggestions)
              </span>
              <SwitchControl
                checked={playlistPublic}
                onChange={() => setPlaylistPublic((v) => !v)}
                label="Make playlist public"
              />
            </label>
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
              {totalLikedCount} songs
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

        {/* Custom Online Song Playlists */}
        {mediaPlaylists.length > 0 && (
          <section>
            <h2 className="font-headline text-headline-md text-dark-on-surface mb-3">
              Your Custom Playlists ({mediaPlaylists.length})
            </h2>
            <div className="space-y-2.5">
              {mediaPlaylists.map((pl) => (
                <div
                  key={pl.id}
                  className="flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35"
                >
                  <button
                    type="button"
                    onClick={() => navigate('playlist-details', { mediaPlaylistId: pl.id })}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <ArtworkImg
                      src={pl.tracks[0]?.thumbnail || '/dhun-logo.png'}
                      alt={pl.name}
                      className="w-13 h-13 rounded-xl shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-title-md text-dark-on-surface truncate">{pl.name}</p>
                      <p className="text-body-sm text-dark-on-surface-variant truncate">
                        {pl.tracks.length} songs · {pl.isPublic ? 'Public' : 'Private'}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMediaPlaylists(toggleMediaPlaylistPublic(pl.id));
                      showToast(pl.isPublic ? `"${pl.name}" set to Private` : `"${pl.name}" is now Public`);
                    }}
                    className={`h-8 px-2.5 rounded-full border text-[11px] font-medium cursor-pointer shrink-0 ${
                      pl.isPublic
                        ? 'bg-dark-primary/15 border-dark-primary/40 text-dark-primary'
                        : 'bg-dark-surface-container-high border-dark-outline-variant/40 text-dark-on-surface-variant'
                    }`}
                  >
                    {pl.isPublic ? 'Public' : 'Private'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('playlist-details', { mediaPlaylistId: pl.id })}
                    aria-label={`Open ${pl.name}`}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-dark-outline cursor-pointer"
                  >
                    <Icon name="chevron_right" className="text-[20px]" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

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
