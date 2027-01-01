import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDhun } from '../context/DhunContext';
import { useYouTubePlayer } from '../context/YouTubePlayerContext';
import { formatTime } from '../data/catalog';
import {
  getUserActivityState,
  markYouTubeNotInterested,
  toggleLikeYouTubeVideo,
  type UserActivityState,
} from '../utils/recommendations';
import { ArtworkImg, Icon, openAddToMediaPlaylist } from './SharedUI';

const HIDE_DOCKED_ROUTES = new Set([
  'splash',
  'welcome',
  'login',
  'signup',
  'now-playing',
  'lyrics',
  'lyrics-live',
]);

export const YouTubePlayerHost: React.FC = () => {
  const { route, showToast } = useDhun();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [userActivity, setUserActivity] = useState<UserActivityState>(getUserActivityState);
  const videoWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const refresh = () => setUserActivity(getUserActivityState());
    window.addEventListener('dhun:yt-history-updated', refresh);
    return () => window.removeEventListener('dhun:yt-history-updated', refresh);
  }, []);
  const {
    activeSource,
    queue,
    currentIndex,
    currentVideo,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    isMuted,
    showVideo,
    expandedOpen,
    playerError,
    scriptError,
    hostContainerRef,
    playVideo,
    togglePlay,
    nextVideo,
    prevVideo,
    seekTo,
    setVolume,
    toggleMute,
    toggleShowVideo,
    setExpandedOpen,
    dismissPlayer,
  } = useYouTubePlayer();

  const hideDocked = HIDE_DOCKED_ROUTES.has(route.screen);
  const isDockedVisible =
    !expandedOpen &&
    activeSource === 'youtube' &&
    Boolean(currentVideo) &&
    showVideo &&
    !hideDocked;
  const isExpandedVisible = expandedOpen && Boolean(currentVideo);
  const hasPlaybackError = Boolean(playerError || scriptError);

  const safeDuration = duration > 0 ? duration : currentVideo?.durationSec || 0;
  const safeCurrentTime = Math.min(currentTime, safeDuration || currentTime);

  const upcomingQueue = useMemo(() => {
    if (queue.length <= 1) return [];
    return queue.slice(0, 12);
  }, [queue]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!currentVideo && isFullscreen) setIsFullscreen(false);
  }, [currentVideo, isFullscreen]);

  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      setExpandedOpen(true);
      try {
        await videoWrapperRef.current?.requestFullscreen?.();
      } catch {
        // CSS fixed-inset fullscreen stays active on WebView/mobile
      }
    } else {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
      } catch {
        // Ignore
      }
    }
  };

  return (
    <>
      {/*
        SINGLE PERSISTENT MEDIA IFRAME CONTAINER:
        Never unmounted and never display:none, so playback persists smoothly
        across mini-popup, expanded view, and fullscreen without interrupting audio.
      */}
      <div
        ref={videoWrapperRef}
        aria-hidden={!isDockedVisible && !isExpandedVisible}
        className={
          isFullscreen && Boolean(currentVideo)
            ? 'fixed inset-0 w-screen h-screen z-[85] bg-black'
            : isExpandedVisible
              ? 'fixed top-[68px] left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[358px] aspect-video z-[62] rounded-2xl overflow-hidden bg-black shadow-2xl border border-dark-outline-variant/60'
              : isDockedVisible
                ? 'fixed bottom-[110px] right-3 sm:right-[calc(50%-183px)] w-48 aspect-video z-[45] rounded-xl overflow-hidden bg-black shadow-2xl border border-dark-primary/50'
                : 'fixed bottom-0 left-0 w-px h-px opacity-0 pointer-events-none overflow-hidden -z-10'
        }
      >
        <div ref={hostContainerRef} className="w-full h-full" />

        {isFullscreen && currentVideo && (
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label="Exit fullscreen"
            className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
          >
            <Icon name="fullscreen_exit" className="text-[22px]" />
          </button>
        )}

        {/* Docked compact video controls overlay */}
        {isDockedVisible && !isFullscreen && currentVideo && (
          <>
            <div className="absolute top-0 inset-x-0 p-1.5 bg-gradient-to-b from-black/80 via-black/35 to-transparent flex items-center justify-between gap-1 pointer-events-none">
              <span className="text-[10px] font-medium text-white/95 truncate pl-1">
                {currentVideo.title}
              </span>
              <div className="flex items-center gap-0.5 shrink-0 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label="Fullscreen video"
                  className="w-7 h-7 rounded-full bg-black/65 text-white hover:bg-black/85 flex items-center justify-center cursor-pointer"
                >
                  <Icon name="fullscreen" className="text-[15px]" />
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedOpen(true)}
                  aria-label="Expand player"
                  className="w-7 h-7 rounded-full bg-black/65 text-white hover:bg-black/85 flex items-center justify-center cursor-pointer"
                >
                  <Icon name="open_in_full" className="text-[14px]" />
                </button>
                <button
                  type="button"
                  onClick={dismissPlayer}
                  aria-label="Stop and close player"
                  className="w-7 h-7 rounded-full bg-black/65 text-white hover:bg-black/85 flex items-center justify-center cursor-pointer"
                >
                  <Icon name="close" className="text-[14px]" />
                </button>
              </div>
            </div>

            {hasPlaybackError && (
              <div className="absolute inset-0 bg-dark-surface/95 p-4 flex flex-col items-center justify-center text-center gap-2.5">
                <Icon name="error_outline" className="text-[28px] text-dark-error" />
                <p className="text-body-sm text-dark-on-surface line-clamp-3">
                  {playerError?.message || scriptError}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  {queue.length > 1 && (
                    <button
                      type="button"
                      onClick={nextVideo}
                      className="h-9 px-3 rounded-xl bg-dark-primary text-dark-on-primary text-label-sm font-semibold cursor-pointer"
                    >
                      Skip Next
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={dismissPlayer}
                    className="h-9 px-3 rounded-xl bg-dark-surface-container-high text-dark-on-surface text-label-sm font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* EXPANDED YOUTUBE NOW PLAYING SHEET */}
      {isExpandedVisible && currentVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="YouTube Now Playing"
          className="fixed inset-0 z-[60] flex justify-center bg-black/80 backdrop-blur-md"
        >
          <div className="w-full max-w-[390px] h-full bg-dark-surface flex flex-col overflow-y-auto pb-8">
            {/* Top Bar */}
            <header className="h-[64px] px-4 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setExpandedOpen(false)}
                aria-label="Collapse YouTube player"
                className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-high transition cursor-pointer"
              >
                <Icon name="keyboard_arrow_down" className="text-[24px]" />
              </button>

              <div className="text-center min-w-0">
                <p className="font-mono text-mono-sm uppercase tracking-widest text-dark-primary">
                  Now Playing
                </p>
                <p className="text-body-sm text-dark-on-surface-variant truncate">
                  Dhun Music Player
                </p>
              </div>

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label="Toggle fullscreen video"
                className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-high transition cursor-pointer"
              >
                <Icon name="fullscreen" className="text-[22px]" />
              </button>
            </header>

            {/* Video Slot Spacer (aligns with fixed z-[62] persistent YouTube IFrame above) */}
            <div className="px-4 shrink-0">
              <div className="relative w-full aspect-video rounded-2xl bg-black/70 overflow-hidden">
                {hasPlaybackError && (
                  <div className="absolute inset-0 z-[64] bg-dark-surface-container/95 p-5 flex flex-col items-center justify-center text-center gap-3 border border-dark-error/40 rounded-2xl">
                    <div className="w-12 h-12 rounded-2xl bg-dark-error/15 text-dark-error flex items-center justify-center">
                      <Icon name="videocam_off" className="text-[26px]" />
                    </div>
                    <p className="text-title-md text-dark-on-surface">
                      Cannot Embed This Video
                    </p>
                    <p className="text-body-sm text-dark-on-surface-variant leading-relaxed">
                      {playerError?.message || scriptError}
                    </p>
                    <div className="flex items-center gap-2.5 pt-1">
                      {queue.length > 1 && (
                        <button
                          type="button"
                          onClick={nextVideo}
                          className="h-11 px-4 rounded-xl bg-dark-primary text-dark-on-primary text-label-lg cursor-pointer"
                        >
                          Next Track
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={dismissPlayer}
                        className="h-11 px-4 rounded-xl bg-dark-surface-container-high text-dark-on-surface text-label-lg cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Track Metadata + Like / Not Interested Controls */}
            <section className="px-5 pt-5 space-y-2.5">
              <h2 className="font-headline text-headline-md text-dark-on-surface leading-snug line-clamp-2">
                {currentVideo.title}
              </h2>
              <div className="flex items-center justify-between gap-2 text-body-sm text-dark-on-surface-variant">
                <p className="truncate">
                  {currentVideo.channelTitle}
                  {currentVideo.viewsLabel ? ` · ${currentVideo.viewsLabel}` : ''}
                </p>
                {currentVideo.isOfficialChannel && (
                  <span className="font-mono text-mono-sm text-dark-primary inline-flex items-center gap-1 shrink-0">
                    <Icon name="verified" className="text-[14px]" />
                    <span>Official</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const liked = toggleLikeYouTubeVideo(currentVideo);
                    showToast(liked ? 'Liked · Feed personalized' : 'Removed like');
                  }}
                  className={`h-9 px-3.5 rounded-full border text-label-sm inline-flex items-center gap-1.5 cursor-pointer ${
                    userActivity.likedVideoIds.includes(currentVideo.videoId)
                      ? 'bg-dark-secondary/20 border-dark-secondary text-dark-secondary'
                      : 'bg-dark-surface-container border-dark-outline-variant/50 text-dark-on-surface'
                  }`}
                >
                  <Icon
                    name="favorite"
                    filled={userActivity.likedVideoIds.includes(currentVideo.videoId)}
                    className="text-[16px]"
                  />
                  <span>
                    {userActivity.likedVideoIds.includes(currentVideo.videoId) ? 'Liked' : 'Like'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddToMediaPlaylist(currentVideo)}
                  className="h-9 px-3.5 rounded-full bg-dark-surface-container border border-dark-primary/40 text-label-sm text-dark-primary inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name="playlist_add" className="text-[17px]" />
                  <span>Playlist</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    markYouTubeNotInterested(currentVideo);
                    showToast('Hidden · Skipping to next song');
                    if (queue.length > 1) nextVideo();
                    else dismissPlayer();
                  }}
                  className="h-9 px-3.5 rounded-full bg-dark-surface-container border border-dark-outline-variant/50 text-label-sm text-dark-on-surface-variant hover:text-dark-error inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name="thumb_down" className="text-[16px]" />
                  <span>Not Interested</span>
                </button>
              </div>
            </section>

            {/* Interactive Seek Bar */}
            <section className="px-5 pt-5 space-y-2">
              <input
                type="range"
                aria-label="Seek YouTube playback"
                min={0}
                max={safeDuration > 0 ? Math.floor(safeDuration) : 100}
                value={safeDuration > 0 ? Math.floor(safeCurrentTime) : 0}
                disabled={currentVideo.isLive || safeDuration <= 0 || hasPlaybackError}
                onChange={(e) => seekTo(Number(e.target.value))}
                className="w-full accent-dark-primary cursor-pointer disabled:opacity-40"
              />
              <div className="flex items-center justify-between font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                <span>{currentVideo.isLive ? 'LIVE' : formatTime(Math.floor(safeCurrentTime))}</span>
                <span>
                  {isBuffering
                    ? 'Buffering…'
                    : currentVideo.isLive
                      ? 'Live Stream'
                      : safeDuration > 0
                        ? formatTime(Math.floor(safeDuration))
                        : '--:--'}
                </span>
              </div>
            </section>

            {/* Primary Transport Controls */}
            <section className="px-5 pt-4 flex items-center justify-center gap-6">
              <button
                type="button"
                onClick={prevVideo}
                disabled={queue.length === 0}
                aria-label="Previous YouTube track"
                className="w-12 h-12 rounded-full bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high flex items-center justify-center active:scale-95 transition disabled:opacity-40 cursor-pointer"
              >
                <Icon name="skip_previous" filled className="text-[28px]" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause YouTube video' : 'Play YouTube video'}
                className="w-16 h-16 rounded-full bg-dark-primary text-dark-on-primary shadow-lg flex items-center justify-center active:scale-95 transition cursor-pointer"
              >
                <Icon
                  name={isPlaying ? 'pause' : 'play_arrow'}
                  filled
                  className="text-[34px]"
                />
              </button>

              <button
                type="button"
                onClick={nextVideo}
                disabled={queue.length <= 1}
                aria-label="Next YouTube track"
                className="w-12 h-12 rounded-full bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high flex items-center justify-center active:scale-95 transition disabled:opacity-40 cursor-pointer"
              >
                <Icon name="skip_next" filled className="text-[28px]" />
              </button>
            </section>

            {/* Volume Control */}
            <section className="px-5 pt-5">
              <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute YouTube player' : 'Mute YouTube player'}
                  className="w-10 h-10 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface shrink-0 cursor-pointer"
                >
                  <Icon
                    name={
                      isMuted || volume === 0
                        ? 'volume_off'
                        : volume < 50
                          ? 'volume_down'
                          : 'volume_up'
                    }
                    className="text-[22px]"
                  />
                </button>
                <input
                  type="range"
                  aria-label="YouTube player volume"
                  min={0}
                  max={100}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="flex-1 accent-dark-secondary cursor-pointer"
                />
                <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums w-9 text-right">
                  {isMuted ? 0 : volume}%
                </span>
              </div>
            </section>

            {/* Quick Mini-Player Dock Toggle + Stop */}
            <section className="px-5 pt-4 flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  toggleShowVideo();
                  setExpandedOpen(false);
                }}
                className="flex-1 h-11 px-3 rounded-xl bg-dark-surface-container border border-dark-outline-variant/50 text-label-lg text-dark-on-surface flex items-center justify-center gap-2 hover:bg-dark-surface-container-high transition cursor-pointer"
              >
                <Icon name={showVideo ? 'videocam_off' : 'videocam'} className="text-[19px]" />
                <span>{showVideo ? 'Mini Audio Mode' : 'Dock Video on Browse'}</span>
              </button>
              <button
                type="button"
                onClick={dismissPlayer}
                className="h-11 px-4 rounded-xl bg-dark-surface-container border border-dark-outline-variant/50 text-label-lg text-dark-on-surface-variant hover:text-dark-error transition cursor-pointer"
              >
                Stop
              </button>
            </section>

            {/* Up Next Queue */}
            {upcomingQueue.length > 0 && (
              <section className="px-5 pt-6 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-headline text-title-lg text-dark-on-surface">
                    Session Queue
                  </h3>
                  <span className="font-mono text-mono-sm text-dark-outline tabular-nums">
                    {currentIndex + 1} / {queue.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {upcomingQueue.map((item) => {
                    const active = item.videoId === currentVideo.videoId;
                    return (
                      <button
                        key={item.videoId}
                        type="button"
                        onClick={() => playVideo(item, queue)}
                        className={`w-full flex items-center gap-3 p-2 rounded-2xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-dark-primary/15 border-dark-primary/50'
                            : 'bg-dark-surface-container border-dark-outline-variant/35 hover:bg-dark-surface-container-high'
                        }`}
                      >
                        <ArtworkImg
                          src={item.thumbnail}
                          alt={item.title}
                          className="w-16 aspect-video rounded-lg shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-label-lg text-dark-on-surface truncate">{item.title}</p>
                          <p className="text-body-sm text-dark-on-surface-variant truncate">
                            {item.channelTitle}
                            {item.durationSec > 0 ? ` · ${formatTime(item.durationSec)}` : ''}
                          </p>
                        </div>
                        <Icon
                          name={active ? 'graphic_eq' : 'play_arrow'}
                          filled
                          className={`text-[20px] shrink-0 ${
                            active ? 'text-dark-primary' : 'text-dark-on-surface-variant'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </>
  );
};
