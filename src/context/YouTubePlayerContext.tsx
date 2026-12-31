import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useDhun } from './DhunContext';
import type { YouTubeMusicItem } from '../types';
import {
  recordYouTubeCompletion,
  recordYouTubePlay,
  recordYouTubeQuickSkip,
} from '../utils/recommendations';

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const VOLUME_STORAGE_KEY = 'dhun_yt_volume_v1';

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTPlayerOptions {
  width?: string | number;
  height?: string | number;
  videoId?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
    onError?: (event: { data: number; target: YTPlayerInstance }) => void;
  };
}

interface YTNamespace {
  Player: new (element: HTMLElement | string, options: YTPlayerOptions) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requires a browser environment.'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        ytApiPromise = null;
        reject(new Error('YouTube IFrame Player API timed out. Check your connection or open on YouTube.'));
      }
    }, 12000);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      if (!settled && window.YT && typeof window.YT.Player === 'function') {
        settled = true;
        window.clearTimeout(timeoutId);
        resolve(window.YT);
      }
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeoutId);
          ytApiPromise = null;
          reject(new Error('Could not load official YouTube IFrame Player API script.'));
        }
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

function readSavedVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (!raw) return 85;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 85;
    return Math.max(0, Math.min(100, Math.round(parsed)));
  } catch {
    return 85;
  }
}

function mapYouTubeError(code: number): string {
  switch (code) {
    case 101:
    case 150:
      return 'Embedded playback is disabled by this video’s rights holder. Open it directly on YouTube or skip to the next track.';
    case 100:
      return 'This YouTube video is unavailable, private, or has been removed.';
    case 2:
      return 'Invalid YouTube video ID. Try another search result.';
    case 5:
      return 'HTML5 playback failed for this video in your browser. Try skipping or opening on YouTube.';
    default:
      return 'YouTube playback could not start for this video. You can open it directly on YouTube or skip ahead.';
  }
}

export interface YouTubePlayerErrorState {
  code: number;
  message: string;
  canSkip: boolean;
}

interface YouTubePlayerContextValue {
  activeSource: 'local' | 'youtube';
  queue: YouTubeMusicItem[];
  currentIndex: number;
  currentVideo: YouTubeMusicItem | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  showVideo: boolean;
  expandedOpen: boolean;
  playerReady: boolean;
  playerError: YouTubePlayerErrorState | null;
  scriptError: string | null;
  hostContainerRef: React.RefObject<HTMLDivElement | null>;
  playVideo: (video: YouTubeMusicItem, queueList?: YouTubeMusicItem[]) => void;
  togglePlay: () => void;
  pause: () => void;
  nextVideo: () => void;
  prevVideo: () => void;
  seekTo: (sec: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShowVideo: () => void;
  setExpandedOpen: (open: boolean) => void;
  dismissPlayer: () => void;
  clearError: () => void;
}

const YouTubePlayerContext = createContext<YouTubePlayerContextValue | null>(null);

export const YouTubePlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state, pausePlayback, showToast } = useDhun();

  const [activeSource, setActiveSource] = useState<'local' | 'youtube'>('local');
  const [queue, setQueue] = useState<YouTubeMusicItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [currentVideo, setCurrentVideo] = useState<YouTubeMusicItem | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolumeState] = useState<number>(readSavedVolume);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [showVideo, setShowVideo] = useState<boolean>(true);
  const [expandedOpen, setExpandedOpen] = useState<boolean>(false);
  const [playerReady, setPlayerReady] = useState<boolean>(false);
  const [playerError, setPlayerError] = useState<YouTubePlayerErrorState | null>(null);
  const [scriptError, setScriptError] = useState<string | null>(null);

  const hostContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const creatingPlayerRef = useRef<boolean>(false);
  const pendingVideoIdRef = useRef<string | null>(null);

  // Refs to prevent stale closures inside YT.Player event handlers
  const queueRef = useRef<YouTubeMusicItem[]>(queue);
  const currentIndexRef = useRef<number>(currentIndex);
  const volumeRef = useRef<number>(volume);
  const isMutedRef = useRef<boolean>(isMuted);
  const currentTimeRef = useRef<number>(currentTime);
  const currentVideoRef = useRef<YouTubeMusicItem | null>(currentVideo);
  const playStartedAtRef = useRef<number>(0);
  const completionRecordedForRef = useRef<string | null>(null);
  const nextVideoRef = useRef<() => void>(() => {});

  useEffect(() => {
    currentVideoRef.current = currentVideo;
  }, [currentVideo]);

  useEffect(() => {
    queueRef.current = queue;
    currentIndexRef.current = currentIndex;
    volumeRef.current = volume;
    isMutedRef.current = isMuted;
    currentTimeRef.current = currentTime;
  }, [queue, currentIndex, volume, isMuted, currentTime]);

  // Listen for Dhun local audio starting -> pause YouTube & switch active source back to local
  useEffect(() => {
    const handleLocalStart = () => {
      try {
        playerRef.current?.pauseVideo();
      } catch {
        // Ignore if player not mounted yet
      }
      setIsPlaying(false);
      setIsBuffering(false);
      setExpandedOpen(false);
      setActiveSource('local');
    };

    window.addEventListener('dhun:local-playback-start', handleLocalStart);
    useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentVideo) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentVideo.title,
        artist: currentVideo.channelTitle,
        album: 'Dhun Music',
        artwork: currentVideo.thumbnail
          ? [{ src: currentVideo.thumbnail, sizes: '480x360', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        try {
          playerRef.current?.playVideo();
          setIsPlaying(true);
        } catch {
          // Ignore
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        try {
          playerRef.current?.pauseVideo();
          setIsPlaying(false);
        } catch {
          // Ignore
        }
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        nextVideoRef.current();
      });
    } catch {
      // MediaSession not supported in some environments
    }
  }, [currentVideo, isPlaying]);

  return () => {
      window.removeEventListener('dhun:local-playback-start', handleLocalStart);
    };
  }, []);

  // Poll playback progress every 500ms while playing
  useEffect(() => {
    if (!isPlaying || activeSource !== 'youtube') return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      try {
        const t = player.getCurrentTime();
        const d = player.getDuration();
        if (Number.isFinite(t) && t >= 0) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } catch {
        // Player may be transitioning
      }
    }, 500);
    useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentVideo) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentVideo.title,
        artist: currentVideo.channelTitle,
        album: 'Dhun Music',
        artwork: currentVideo.thumbnail
          ? [{ src: currentVideo.thumbnail, sizes: '480x360', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        try {
          playerRef.current?.playVideo();
          setIsPlaying(true);
        } catch {
          // Ignore
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        try {
          playerRef.current?.pauseVideo();
          setIsPlaying(false);
        } catch {
          // Ignore
        }
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        nextVideoRef.current();
      });
    } catch {
      // MediaSession not supported in some environments
    }
  }, [currentVideo, isPlaying]);

  return () => window.clearInterval(timer);
  }, [isPlaying, activeSource]);

  // Destroy player on provider unmount
  useEffect(() => {
    useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentVideo) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentVideo.title,
        artist: currentVideo.channelTitle,
        album: 'Dhun Music',
        artwork: currentVideo.thumbnail
          ? [{ src: currentVideo.thumbnail, sizes: '480x360', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        try {
          playerRef.current?.playVideo();
          setIsPlaying(true);
        } catch {
          // Ignore
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        try {
          playerRef.current?.pauseVideo();
          setIsPlaying(false);
        } catch {
          // Ignore
        }
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        nextVideoRef.current();
      });
    } catch {
      // MediaSession not supported in some environments
    }
  }, [currentVideo, isPlaying]);

  return () => {
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown issues
      }
      playerRef.current = null;
    };
  }, []);

  const ensurePlayerAndLoad = useCallback(
    async (videoId: string) => {
      if (!VIDEO_ID_RE.test(videoId)) return;

      // If player is already mounted and ready, load immediately
      if (playerRef.current && playerReady) {
        try {
          playerRef.current.loadVideoById(videoId);
          playerRef.current.setVolume(volumeRef.current);
          if (isMutedRef.current) playerRef.current.mute();
          else playerRef.current.unMute();
          return;
        } catch {
          // Fall through to re-create if instance broke
        }
      }

      pendingVideoIdRef.current = videoId;
      if (creatingPlayerRef.current) return;
      creatingPlayerRef.current = true;
      setScriptError(null);

      try {
        const YT = await loadYouTubeIframeApi();
        const container = hostContainerRef.current;
        if (!container) {
          creatingPlayerRef.current = false;
          return;
        }

        // Create fresh mount child inside host container
        container.innerHTML = '';
        const mountEl = document.createElement('div');
        mountEl.className = 'w-full h-full';
        container.appendChild(mountEl);

        const initialVideoId = pendingVideoIdRef.current || videoId;
        const origin = typeof window !== 'undefined' ? window.location.origin : '';

        const player = new YT.Player(mountEl, {
          width: '100%',
          height: '100%',
          videoId: initialVideoId,
          playerVars: {
            autoplay: 1,
            controls: 1,
            fs: 1,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            ...(origin && origin.startsWith('http') ? { origin } : {}),
          },
          events: {
            onReady: (event) => {
              playerRef.current = event.target;
              creatingPlayerRef.current = false;
              setPlayerReady(true);
              try {
                event.target.setVolume(volumeRef.current);
                if (isMutedRef.current) event.target.mute();
                else event.target.unMute();

                const targetId = pendingVideoIdRef.current;
                pendingVideoIdRef.current = null;
                if (targetId && targetId !== initialVideoId) {
                  event.target.loadVideoById(targetId);
                } else {
                  event.target.playVideo();
                }
              } catch {
                // Autoplay policy may wait for user click
              }
            },
            onStateChange: (event) => {
              const state = event.data;
              if (state === YT.PlayerState.PLAYING) {
                setIsPlaying(true);
                setIsBuffering(false);
                setPlayerError(null);
                try {
                  const d = event.target.getDuration();
                  if (Number.isFinite(d) && d > 0) setDuration(d);
                } catch {
                  // Ignore
                }
              } else if (state === YT.PlayerState.PAUSED) {
                setIsPlaying(false);
                setIsBuffering(false);
              } else if (state === YT.PlayerState.BUFFERING) {
                setIsBuffering(true);
              } else if (state === YT.PlayerState.ENDED) {
                setIsPlaying(false);
                setIsBuffering(false);
                const finished = currentVideoRef.current;
                if (finished && completionRecordedForRef.current !== finished.videoId) {
                  completionRecordedForRef.current = finished.videoId;
                  recordYouTubeCompletion(finished);
                }
                if (queueRef.current.length > 1) {
                  nextVideoRef.current();
                }
              }
            },
            onError: (event) => {
              setIsPlaying(false);
              setIsBuffering(false);
              const code = Number(event.data) || 0;
              setPlayerError({
                code,
                message: mapYouTubeError(code),
                canSkip: queueRef.current.length > 1,
              });
            },
          },
        });

        playerRef.current = player;
      } catch (err) {
        creatingPlayerRef.current = false;
        setIsBuffering(false);
        setIsPlaying(false);
        setScriptError(
          err instanceof Error
            ? err.message
            : 'Could not initialize the official YouTube IFrame Player.',
        );
      }
    },
    [playerReady],
  );

  const playVideo = useCallback(
    (video: YouTubeMusicItem, queueList?: YouTubeMusicItem[]) => {
      if (!VIDEO_ID_RE.test(video.videoId)) {
        showToast('Invalid YouTube video ID');
        return;
      }

      // Pause Dhun local audio engine cleanly
      pausePlayback();

      if (!state.privacy.privateSession) {
        // Track engagement from the outgoing video: quick skip (<=15s) vs completion (>=45s)
        const prevVideo = currentVideoRef.current;
        if (prevVideo && prevVideo.videoId !== video.videoId && playStartedAtRef.current > 0) {
          const elapsedSec = (Date.now() - playStartedAtRef.current) / 1000;
          if (elapsedSec >= 2 && elapsedSec <= 15) {
            recordYouTubeQuickSkip(prevVideo);
          } else if (elapsedSec >= 45 && completionRecordedForRef.current !== prevVideo.videoId) {
            completionRecordedForRef.current = prevVideo.videoId;
            recordYouTubeCompletion(prevVideo);
          }
        }
        playStartedAtRef.current = Date.now();
        completionRecordedForRef.current = null;
        recordYouTubePlay(video);
      }

      // Update queue & active index
      let nextQueue = queueList && queueList.length > 0 ? queueList : queueRef.current;
      let idx = nextQueue.findIndex((item) => item.videoId === video.videoId);
      if (idx === -1) {
        nextQueue = [video, ...nextQueue.filter((item) => item.videoId !== video.videoId)];
        idx = 0;
      }

      setQueue(nextQueue);
      setCurrentIndex(idx);
      setCurrentVideo(video);
      setActiveSource('youtube');
      setCurrentTime(0);
      setDuration(video.durationSec > 0 ? video.durationSec : 0);
      setPlayerError(null);
      setScriptError(null);

      // Handle videos already known from YouTube API to disallow embedding
      if (video.embeddable === false) {
        try {
          playerRef.current?.pauseVideo();
        } catch {
          // Ignore
        }
        setIsPlaying(false);
        setIsBuffering(false);
        setPlayerError({
          code: 150,
          message: mapYouTubeError(150),
          canSkip: nextQueue.length > 1,
        });
        setExpandedOpen(true);
        return;
      }

      setIsBuffering(true);
      void ensurePlayerAndLoad(video.videoId);
    },
    [state.privacy.privateSession, pausePlayback, ensurePlayerAndLoad, showToast],
  );

  const nextVideo = useCallback(() => {
    const q = queueRef.current;
    if (q.length === 0) return;
    const nextIdx = (currentIndexRef.current + 1) % q.length;
    const target = q[nextIdx];
    if (target) {
      playVideo(target, q);
    }
  }, [playVideo]);

  useEffect(() => {
    nextVideoRef.current = nextVideo;
  }, [nextVideo]);

  const prevVideo = useCallback(() => {
    if (currentTimeRef.current > 4 && playerRef.current && playerReady) {
      try {
        playerRef.current.seekTo(0, true);
        setCurrentTime(0);
        return;
      } catch {
        // Fall through
      }
    }
    const q = queueRef.current;
    if (q.length === 0) return;
    const prevIdx = (currentIndexRef.current - 1 + q.length) % q.length;
    const target = q[prevIdx];
    if (target) {
      playVideo(target, q);
    }
  }, [playerReady, playVideo]);

  const pause = useCallback(() => {
    try {
      playerRef.current?.pauseVideo();
    } catch {
      // Ignore
    }
    setIsPlaying(false);
    setIsBuffering(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (!currentVideo) return;
    if (playerError) {
      // Retry current video if user explicitly taps play
      playVideo(currentVideo, queueRef.current);
      return;
    }
    const player = playerRef.current;
    if (!player || !playerReady) {
      void ensurePlayerAndLoad(currentVideo.videoId);
      return;
    }
    try {
      if (isPlaying) {
        player.pauseVideo();
        setIsPlaying(false);
      } else {
        pausePlayback();
        setActiveSource('youtube');
        player.playVideo();
        setIsPlaying(true);
      }
    } catch {
      // Ignore transient IFrame states
    }
  }, [currentVideo, playerError, playerReady, isPlaying, pausePlayback, ensurePlayerAndLoad, playVideo]);

  const seekTo = useCallback((sec: number) => {
    const clamped = Math.max(0, sec);
    setCurrentTime(clamped);
    try {
      playerRef.current?.seekTo(clamped, true);
    } catch {
      // Ignore
    }
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(vol)));
    setVolumeState(clamped);
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage failures
    }
    if (clamped > 0 && isMutedRef.current) {
      setIsMuted(false);
      try {
        playerRef.current?.unMute();
      } catch {
        // Ignore
      }
    }
    try {
      playerRef.current?.setVolume(clamped);
    } catch {
      // Ignore
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      try {
        if (next) playerRef.current?.mute();
        else playerRef.current?.unMute();
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const toggleShowVideo = useCallback(() => {
    setShowVideo((prev) => !prev);
  }, []);

  const dismissPlayer = useCallback(() => {
    try {
      playerRef.current?.stopVideo();
    } catch {
      // Ignore
    }
    setIsPlaying(false);
    setIsBuffering(false);
    setExpandedOpen(false);
    setCurrentVideo(null);
    setPlayerError(null);
    setScriptError(null);
    setActiveSource('local');
  }, []);

  const clearError = useCallback(() => {
    setPlayerError(null);
    setScriptError(null);
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentVideo) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentVideo.title,
        artist: currentVideo.channelTitle,
        album: 'Dhun Music',
        artwork: currentVideo.thumbnail
          ? [{ src: currentVideo.thumbnail, sizes: '480x360', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        try {
          playerRef.current?.playVideo();
          setIsPlaying(true);
        } catch {
          // Ignore
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        try {
          playerRef.current?.pauseVideo();
          setIsPlaying(false);
        } catch {
          // Ignore
        }
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        nextVideoRef.current();
      });
    } catch {
      // MediaSession not supported in some environments
    }
  }, [currentVideo, isPlaying]);

  return (
    <YouTubePlayerContext.Provider
      value={{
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
        playerReady,
        playerError,
        scriptError,
        hostContainerRef,
        playVideo,
        togglePlay,
        pause,
        nextVideo,
        prevVideo,
        seekTo,
        setVolume,
        toggleMute,
        toggleShowVideo,
        setExpandedOpen,
        dismissPlayer,
        clearError,
      }}
    >
      {children}
    </YouTubePlayerContext.Provider>
  );
};

export function useYouTubePlayer(): YouTubePlayerContextValue {
  const ctx = useContext(YouTubePlayerContext);
  if (!ctx) throw new Error('useYouTubePlayer must be used inside YouTubePlayerProvider');
  return ctx;
}
