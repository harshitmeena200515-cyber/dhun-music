import React, { useMemo } from 'react';
import { useDhun } from '../context/DhunContext';
import { useYouTubePlayer } from '../context/YouTubePlayerContext';
import { formatTime } from '../data/catalog';
import { ArtworkImg, Icon } from './SharedUI';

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

  const handleCopyVideoId = async (videoId: string) => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(videoId);
      }
      showToast(`Copied ID ${videoId}`);
    } catch {
      showToast(videoId);
    }
  };

  return (
    <>
      {/*
        SINGLE PERSISTENT YOUTUBE IFRAME CONTAINER:
        Never unmounted and never display:none, so full song playback persists smoothly
        while browsing any screen or toggling the video viewport on/off.
      */}
      <div
        aria-hidden={!isDockedVisible && !isExpandedVisible}
        className={
          isExpandedVisible
            ? 'fixed top-[68px] left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[358px] aspect-video z-[62] rounded-2xl overflow-hidden bg-black shadow-2xl border border-dark-outline-variant/60'
            : isDockedVisible
              ? 'fixed bottom-[152px] left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[366px] aspect-video z-[35] rounded-2xl overflow-hidden bg-black shadow-2xl border border-dark-primary/50'
              : 'fixed bottom-0 left-0 w-px h-px opacity-0 pointer-events-none overflow-hidden -z-10'
        }
      >
        <div ref={hostContainerRef} className="w-full h-full" />

        {/* Docked compact video controls overlay */}
        {isDockedVisible && currentVideo && (
          <>
            <div className="absolute top-0 inset-x-0 p-2 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between gap-2 pointer-events-none">
              <span className="text-[11px] font-medium text-white/95 truncate pl-1">
                {currentVideo.title}
              </span>
              <div className="flex items-center gap-1 shrink-0 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => setExpandedOpen(true)}
                  aria-label="Expand YouTube player"
                  className="w-8 h-8 rounded-full bg-black/65 text-white hover:bg-black/85 flex items-center justify-center cursor-pointer"
                >
                  <Icon name="open_in_full" className="text-[16px]" />
                </button>
                <button
                  type="button"
                  onClick={toggleShowVideo}
                  aria-label="Hide video preview"
                  className="w-8 h-8 rounded-full bg-black/65 text-white hover:bg-black/85 flex items-center justify-center cursor-pointer"
                >
                  <Icon name="videocam_off" className="text-[16px]" />
                </button>
                <button
                  type="button"
                  onClick={dismissPlayer}
                  aria-label="Stop and close YouTube player"
                  className="w-8 h-8 rounded-full bg-black/65 text-white hover:bg-black/85 flex items-center justify-center cursor-pointer"
                >
                  <Icon name="close" className="text-[16px]" />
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
                  <a
                    href={currentVideo.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl bg-dark-primary text-dark-on-primary text-label-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Icon name="open_in_new" className="text-[16px]" />
                    <span>Open on YouTube</span>
                  </a>
                  {queue.length > 1 && (
                    <button
                      type="button"
                      onClick={nextVideo}
                      className="h-9 px-3 rounded-xl bg-dark-surface-container-high text-dark-on-surface text-label-sm font-semibold cursor-pointer"
                    >
                      Skip Next
                    </button>
                  )}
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
                  YouTube Player
                </p>
                <p className="text-body-sm text-dark-on-surface-variant truncate">
                  Official IFrame · Full Playback
                </p>
              </div>

              <a
                href={currentVideo.watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open video on YouTube"
                className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-high transition"
              >
                <Icon name="open_in_new" className="text-[20px]" />
              </a>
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
                      <a
                        href={currentVideo.watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-11 px-4 rounded-xl bg-dark-primary text-dark-on-primary text-label-lg inline-flex items-center gap-1.5"
                      >
                        <Icon name="open_in_new" className="text-[18px]" />
                        <span>Watch on YouTube</span>
                      </a>
                      {queue.length > 1 && (
                        <button
                          type="button"
                          onClick={nextVideo}
                          className="h-11 px-4 rounded-xl bg-dark-surface-container-high text-dark-on-surface text-label-lg cursor-pointer"
                        >
                          Next Track
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Track Metadata */}
            <section className="px-5 pt-5 space-y-2">
              <h2 className="font-headline text-headline-md text-dark-on-surface leading-snug line-clamp-2">
                {currentVideo.title}
              </h2>
              <div className="flex items-center justify-between gap-2 text-body-sm text-dark-on-surface-variant">
                <p className="truncate">
                  {currentVideo.channelTitle}
                  {currentVideo.viewsLabel ? ` · ${currentVideo.viewsLabel}` : ''}
                </p>
                <span className="font-mono text-mono-sm text-dark-primary shrink-0">YouTube</span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5 text-body-sm text-dark-outline">
                <button
                  type="button"
                  onClick={() => void handleCopyVideoId(currentVideo.videoId)}
                  className="font-mono text-mono-sm text-dark-on-surface-variant hover:text-dark-primary inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>ID: {currentVideo.videoId}</span>
                  <Icon name="content_copy" className="text-[14px]" />
                </button>
                <a
                  href={currentVideo.watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-label-sm text-dark-secondary hover:underline inline-flex items-center gap-1"
                >
                  <span>youtube.com</span>
                  <Icon name="open_in_new" className="text-[14px]" />
                </a>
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
