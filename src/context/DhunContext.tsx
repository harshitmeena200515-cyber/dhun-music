import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import {
  deleteLocalAudioTrack,
  loadAllLocalAudioTracks,
  saveLocalAudioTrack,
} from '../audio/localAudioDb';
import {
  ALBUMS,
  ARTISTS,
  ARTWORK,
  CURATED_PLAYLISTS,
  DEFAULT_PERSISTED_STATE,
  EQ_PRESETS,
  INITIAL_TRACKS,
} from '../data/catalog';
import type {
  AccentHighlight,
  AppLanguage,
  PersistedState,
  Playlist,
  RouteEntry,
  RouteName,
  RouteParams,
  SleepTimerMode,
  StreamingQuality,
  SurfaceStyle,
  Track,
} from '../types';
import {
  checkGoogleRedirectResult,
  firebaseAuth,
  formatFirebaseAuthError,
  loadUserFromFirestore,
  saveSupportTicketToFirestore,
  saveUserToFirestore,
  sendCurrentUserVerification,
  sendFirebasePasswordReset,
  signInGuestFirebase,
  signInWithFirebase,
  signInWithGoogleFirebase,
  signOutFirebase,
  signUpWithFirebase,
  subscribeToAuth,
} from '../lib/firebase';

export interface AuthUserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
}

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline';

const STORAGE_KEY = 'dhun_app_state_v1';
const SESSION_MODE_KEY = 'dhun_session_mode_v1';

function readSavedSessionMode(): 'account' | 'guest' | null {
  try {
    const val = localStorage.getItem(SESSION_MODE_KEY);
    return val === 'account' || val === 'guest' ? val : null;
  } catch {
    return null;
  }
}

function writeSavedSessionMode(mode: 'account' | 'guest' | null): void {
  try {
    if (mode) localStorage.setItem(SESSION_MODE_KEY, mode);
    else localStorage.removeItem(SESSION_MODE_KEY);
  } catch {
    // Ignore storage failures
  }
}

function loadPersistedState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PERSISTED_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      ...DEFAULT_PERSISTED_STATE,
      ...parsed,
      profile: { ...DEFAULT_PERSISTED_STATE.profile, ...(parsed.profile || {}) },
      audio: { ...DEFAULT_PERSISTED_STATE.audio, ...(parsed.audio || {}) },
      theme: { ...DEFAULT_PERSISTED_STATE.theme, ...(parsed.theme || {}) },
      app: { ...DEFAULT_PERSISTED_STATE.app, ...(parsed.app || {}) },
      privacy: { ...DEFAULT_PERSISTED_STATE.privacy, ...(parsed.privacy || {}) },
      security: { ...DEFAULT_PERSISTED_STATE.security, ...(parsed.security || {}) },
      notificationPrefs: {
        ...DEFAULT_PERSISTED_STATE.notificationPrefs,
        ...(parsed.notificationPrefs || {}),
      },
      notifications:
        Array.isArray(parsed.notifications) && parsed.notifications.length > 0
          ? parsed.notifications
          : DEFAULT_PERSISTED_STATE.notifications,
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
    };
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

interface DhunContextValue {
  // Navigation
  route: RouteEntry;
  navigate: (screen: RouteName, params?: RouteParams) => void;
  replaceRoute: (screen: RouteName, params?: RouteParams) => void;
  goBack: (fallback?: RouteName) => void;
  moreOptionsTrack: Track | null;
  openMoreOptions: (track: Track) => void;
  closeMoreOptions: () => void;

  // Catalog + Local MP3s
  allTracks: Track[];
  localTracks: Track[];
  allPlaylists: Playlist[];
  getPlaylistTracks: (playlistId: string) => Track[];
  getTrackById: (id: string) => Track | undefined;

  // Playback
  currentTrack: Track;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: boolean;
  playTrack: (track: Track, queueIds?: string[]) => void;
  playTrackById: (trackId: string, queueIds?: string[]) => void;
  playQueue: (trackIds: string[], shuffleStart?: boolean) => void;
  togglePlay: () => void;
  pausePlayback: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (sec: number) => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;

  // Sleep Timer
  sleepMode: SleepTimerMode;
  sleepRemainingSec: number | null;
  setSleepPreset: (mode: SleepTimerMode) => void;

  // Persisted User State & Mutators
  state: PersistedState;
  toggleLikeTrack: (trackId: string) => void;
  toggleSaveAlbum: (albumId: string) => void;
  toggleDownloadAlbum: (albumId: string) => void;
  toggleDownloadTrack: (trackId: string) => void;
  toggleOfflineMode: () => void;
  toggleFollowArtist: (artistId: string) => void;
  toggleSavePlaylist: (playlistId: string) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  addTrackToPlaylist: (playlistId: string, trackId: string) => void;
  createUserPlaylist: (title: string, initialTrackId?: string) => Playlist;
  uploadLocalMp3Files: (files: FileList | null) => Promise<void>;
  deleteUploadedTrack: (trackId: string) => Promise<void>;

  // Profile, Auth & Settings Mutators
  hasSavedSession: boolean;
  authUser: AuthUserInfo | null;
  authReady: boolean;
  cloudSyncStatus: CloudSyncStatus;
  signInWithEmailAccount: (
    email: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  signInWithGoogleAccount: () => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmailAccount: (
    email: string,
    password: string,
    name: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  signInDemo: (email: string, name?: string) => void;
  enterAsGuest: () => void;
  signOutAllDevices: () => void;
  updateProfile: (patch: Partial<PersistedState['profile']>) => void;
  setStreamingQuality: (q: StreamingQuality) => void;
  toggleAudioFlag: (key: 'gapless' | 'normalizeVolume' | 'monoAudio') => void;
  toggleEqEnabled: () => void;
  setEqBand: (idx: number, val: number) => void;
  applyEqPreset: (presetId: string) => void;
  setThemeSettings: (patch: Partial<{ surface: SurfaceStyle; accent: AccentHighlight; liteUi: boolean }>) => void;
  setAppFlag: (key: 'wifiOnlyDownloads') => void;
  clearAudioCache: () => void;
  setLanguages: (appLang: AppLanguage, musicLangs: string[]) => void;
  togglePrivacyFlag: (key: keyof PersistedState['privacy']) => void;
  clearSearchHistory: () => void;
  toggleSecurityFlag: (key: keyof PersistedState['security']) => void;
  toggleNotificationPref: (key: keyof PersistedState['notificationPrefs']) => void;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  submitSupportTicket: (topic: string, subject: string, message: string, includeDiagnostics: boolean) => string;

  // Toast
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const DhunContext = createContext<DhunContextValue | null>(null);

function parseAudioFileDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? Math.round(audio.duration) : 180;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(180);
    };
    audio.src = url;
  });
}

export const DhunProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(loadPersistedState);
  const [history, setHistory] = useState<RouteEntry[]>([{ screen: 'splash' }]);
  const [moreOptionsTrack, setMoreOptionsTrack] = useState<Track | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Local uploaded MP3 tracks + blob URLs
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const blobUrlMapRef = useRef<Record<string, string>>({});

  // Playback state
  const [currentTrackId, setCurrentTrackId] = useState<string>('velvet-horizon');
  const [queueIds, setQueueIds] = useState<string[]>(() => INITIAL_TRACKS.map((t) => t.id));
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(38);
  const [duration, setDuration] = useState<number>(222);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeat, setRepeat] = useState<boolean>(false);

  // Sleep Timer state
  const [sleepMode, setSleepMode] = useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  // Firebase Auth & Firestore Cloud Sync state
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null);
  const [hasSavedSession, setHasSavedSession] = useState<boolean>(() => Boolean(readSavedSessionMode()));
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('idle');
  const cloudHydratedUidRef = useRef<string | null>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const stateRef = useRef<PersistedState>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  // Clean up pending toast timer and created blob URLs on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      Object.values(blobUrlMapRef.current).forEach((url) => URL.revokeObjectURL(url));
      blobUrlMapRef.current = {};
    };
  }, []);

  // Persist state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota fallback
    }
  }, [state]);

  // Sync theme attributes to DOM
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-surface', state.theme.surface);
    root.setAttribute('data-accent', state.theme.accent);
    if (state.theme.liteUi) {
      root.classList.add('lite-ui');
    } else {
      root.classList.remove('lite-ui');
    }
  }, [state.theme.surface, state.theme.accent, state.theme.liteUi]);

  // Sync Audio DSP settings with engine
  useEffect(() => {
    audioEngine.setEq(state.audio.eqEnabled, state.audio.eqBands);
    audioEngine.setNormalize(state.audio.normalizeVolume);
    audioEngine.setMono(state.audio.monoAudio);
  }, [
    state.audio.eqEnabled,
    state.audio.eqBands,
    state.audio.normalizeVolume,
    state.audio.monoAudio,
  ]);

  // Hydrate uploaded MP3 tracks from IndexedDB on mount
  useEffect(() => {
    let active = true;
    void loadAllLocalAudioTracks().then((records) => {
      if (!active || records.length === 0) return;
      const hydrated: Track[] = records.map((rec) => {
        const blobUrl = URL.createObjectURL(rec.blob);
        blobUrlMapRef.current[rec.id] = blobUrl;
        return {
          id: rec.id,
          title: rec.title,
          artistId: 'local-upload',
          artistName: rec.artistName,
          albumId: 'local-uploads',
          albumTitle: 'Local MP3 Imports',
          durationSec: rec.durationSec,
          artwork: ARTWORK.monsoon,
          category: 'Local MP3',
          qualityLabel: 'Local MP3',
          sizeMb: rec.sizeMb,
          isLocalUpload: true,
          synthProfile: INITIAL_TRACKS[0].synthProfile,
          lyrics: [
            {
              timeSec: 0,
              en: 'Local audio file playing through Dhun 5-band DSP.',
              hi: 'धुन 5-बैंड इक्वलाइज़र के साथ लोकल ऑडियो चल रहा है।',
              translation: 'Adjust Equalizer or Sleep Timer anytime',
            },
          ],
        };
      });
      setLocalTracks(hydrated);
    });
    return () => {
      active = false;
    };
  }, []);

  const allTracks = useMemo(() => [...localTracks, ...INITIAL_TRACKS], [localTracks]);

  const getTrackById = useCallback(
    (id: string) => allTracks.find((t) => t.id === id),
    [allTracks],
  );

  const currentTrack = useMemo(
    () => getTrackById(currentTrackId) || INITIAL_TRACKS[0],
    [currentTrackId, getTrackById],
  );

  const allPlaylists = useMemo(
    () => [...state.customPlaylists, ...CURATED_PLAYLISTS],
    [state.customPlaylists],
  );

  const getPlaylistTracks = useCallback(
    (playlistId: string): Track[] => {
      const playlist = allPlaylists.find((p) => p.id === playlistId);
      if (!playlist) return [];
      const ids = state.playlistTrackOverrides[playlistId] ?? playlist.trackIds;
      return ids.map((id) => getTrackById(id)).filter((t): t is Track => Boolean(t));
    },
    [allPlaylists, state.playlistTrackOverrides, getTrackById],
  );

  // Refs for audioEngine and sleep timer callbacks to prevent stale closures & interval restarts
  const nextTrackRef = useRef<() => void>(() => {});
  const repeatRef = useRef(repeat);
  const sleepModeRef = useRef(sleepMode);
  const currentTrackRef = useRef(currentTrack);
  const currentTimeRef = useRef(currentTime);
  const durationRef = useRef(duration);

  useEffect(() => {
    repeatRef.current = repeat;
    sleepModeRef.current = sleepMode;
    currentTrackRef.current = currentTrack;
    currentTimeRef.current = currentTime;
    durationRef.current = duration;
  }, [repeat, sleepMode, currentTrack, currentTime, duration]);

  // Initial track load (paused at 00:38 so lyric highlight looks alive right away)
  const initializedEngineRef = useRef(false);
  useEffect(() => {
    if (!initializedEngineRef.current) {
      initializedEngineRef.current = true;
      audioEngine.loadTrack(INITIAL_TRACKS[0], undefined, 38, false);
    }
    audioEngine.setCallbacks(
      (timeSec, durSec) => {
        setCurrentTime(timeSec);
        setDuration(durSec);
      },
      () => {
        if (sleepModeRef.current === 'track') {
          audioEngine.pause();
          setIsPlaying(false);
          setSleepMode('off');
          setSleepRemainingSec(null);
          showToast('Sleep timer paused playback at end of track');
          return;
        }
        if (repeatRef.current) {
          audioEngine.seek(0);
          audioEngine.play();
          setIsPlaying(true);
        } else {
          nextTrackRef.current();
        }
      },
    );
  }, [showToast]);

  const recordRecent = useCallback((trackId: string) => {
    setState((prev) => {
      if (prev.privacy.privateSession) return prev;
      const nextRecent = [trackId, ...prev.recentlyPlayedIds.filter((id) => id !== trackId)].slice(
        0,
        10,
      );
      return {
        ...prev,
        recentlyPlayedIds: nextRecent,
        listeningMinutesMonth: prev.listeningMinutesMonth + 1,
      };
    });
  }, []);

  const playTrack = useCallback(
    (track: Track, newQueueIds?: string[]) => {
      if (newQueueIds && newQueueIds.length > 0) {
        setQueueIds(newQueueIds);
      }
      setCurrentTrackId(track.id);
      setCurrentTime(0);
      setDuration(track.durationSec);
      const blobUrl = track.isLocalUpload ? blobUrlMapRef.current[track.id] : undefined;
      window.dispatchEvent(new CustomEvent('dhun:local-playback-start'));
      audioEngine.loadTrack(track, blobUrl, 0, true);
      setIsPlaying(true);
      recordRecent(track.id);
    },
    [recordRecent],
  );

  const playTrackById = useCallback(
    (trackId: string, newQueueIds?: string[]) => {
      const found = getTrackById(trackId);
      if (found) playTrack(found, newQueueIds);
    },
    [getTrackById, playTrack],
  );

  const playQueue = useCallback(
    (ids: string[], shuffleStart = false) => {
      const validIds = ids.filter((id) => Boolean(getTrackById(id)));
      if (validIds.length === 0) return;
      const ordered = shuffleStart
        ? [...validIds].sort(() => Math.random() - 0.5)
        : validIds;
      if (shuffleStart) setShuffle(true);
      const first = getTrackById(ordered[0]);
      if (first) playTrack(first, ordered);
    },
    [getTrackById, playTrack],
  );

  const pausePlayback = useCallback(() => {
    audioEngine.pause();
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      audioEngine.pause();
      setIsPlaying(false);
    } else {
      window.dispatchEvent(new CustomEvent('dhun:local-playback-start'));
      audioEngine.play();
      setIsPlaying(true);
    }
  }, [isPlaying]);

  const nextTrack = useCallback(() => {
    const pool = queueIds.length > 0 ? queueIds : allTracks.map((t) => t.id);
    if (pool.length === 0) return;
    let nextIdx = 0;
    if (shuffle && pool.length > 1) {
      const currIdx = pool.indexOf(currentTrackId);
      do {
        nextIdx = Math.floor(Math.random() * pool.length);
      } while (nextIdx === currIdx);
    } else {
      const currIdx = pool.indexOf(currentTrackId);
      nextIdx = (currIdx + 1) % pool.length;
    }
    const target = getTrackById(pool[nextIdx]);
    if (target) playTrack(target);
  }, [queueIds, allTracks, shuffle, currentTrackId, getTrackById, playTrack]);

  useEffect(() => {
    nextTrackRef.current = nextTrack;
  }, [nextTrack]);

  const prevTrack = useCallback(() => {
    if (currentTime > 4) {
      audioEngine.seek(0);
      setCurrentTime(0);
      return;
    }
    const pool = queueIds.length > 0 ? queueIds : allTracks.map((t) => t.id);
    if (pool.length === 0) return;
    const currIdx = pool.indexOf(currentTrackId);
    const prevIdx = (currIdx - 1 + pool.length) % pool.length;
    const target = getTrackById(pool[prevIdx]);
    if (target) playTrack(target);
  }, [currentTime, queueIds, allTracks, currentTrackId, getTrackById, playTrack]);

  const seekTo = useCallback((sec: number) => {
    audioEngine.seek(sec);
    setCurrentTime(sec);
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      showToast(!prev ? 'Shuffle enabled' : 'Shuffle off');
      return !prev;
    });
  }, [showToast]);

  const toggleRepeat = useCallback(() => {
    setRepeat((prev) => {
      showToast(!prev ? 'Repeat track enabled' : 'Repeat off');
      return !prev;
    });
  }, [showToast]);

  // Sleep Timer countdown interval with smooth 5-second fade out
  const setSleepPreset = useCallback(
    (mode: SleepTimerMode) => {
      setSleepMode(mode);
      audioEngine.setMasterFade(1);
      if (mode === 'off') {
        setSleepRemainingSec(null);
        showToast('Sleep timer turned off');
      } else if (mode === 'track') {
        const rem = Math.max(1, Math.round(duration - currentTime));
        setSleepRemainingSec(rem);
        showToast('Will pause at end of current track');
      } else {
        const mins = parseInt(mode, 10);
        setSleepRemainingSec(mins * 60);
        showToast(`Sleep timer set for ${mins} minutes`);
      }
    },
    [currentTime, duration, showToast],
  );

  useEffect(() => {
    if (sleepMode === 'off') return;
    const id = window.setInterval(() => {
      if (sleepMode === 'track') {
        setSleepRemainingSec(Math.max(0, Math.round(durationRef.current - currentTimeRef.current)));
        return;
      }
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          audioEngine.pause();
          audioEngine.setMasterFade(1);
          setIsPlaying(false);
          setSleepMode('off');
          showToast('Sleep timer faded out playback');
          return null;
        }
        if (prev <= 6) {
          audioEngine.setMasterFade((prev - 1) / 5);
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepMode, showToast]);

  // Navigation helpers
  const route = history[history.length - 1];

  const navigate = useCallback((screen: RouteName, params?: RouteParams) => {
    setMoreOptionsTrack(null);
    setHistory((prev) => {
      const top = prev[prev.length - 1];
      if (top.screen === screen && JSON.stringify(top.params || {}) === JSON.stringify(params || {})) {
        return prev;
      }
      return [...prev.slice(-24), { screen, params }];
    });
  }, []);

  const replaceRoute = useCallback((screen: RouteName, params?: RouteParams) => {
    setMoreOptionsTrack(null);
    setHistory([{ screen, params }]);
  }, []);

  const goBack = useCallback((fallback: RouteName = 'home') => {
    setMoreOptionsTrack(null);
    setHistory((prev) => {
      if (prev.length > 1) return prev.slice(0, -1);
      return [{ screen: fallback }];
    });
  }, []);

  // Library & Catalog mutators
  const toggleLikeTrack = useCallback(
    (trackId: string) => {
      setState((prev) => {
        const exists = prev.likedTrackIds.includes(trackId);
        showToast(exists ? 'Removed from Liked Songs' : 'Added to Liked Songs');
        return {
          ...prev,
          likedTrackIds: exists
            ? prev.likedTrackIds.filter((id) => id !== trackId)
            : [trackId, ...prev.likedTrackIds],
        };
      });
    },
    [showToast],
  );

  const toggleSaveAlbum = useCallback(
    (albumId: string) => {
      setState((prev) => {
        const exists = prev.savedAlbumIds.includes(albumId);
        showToast(exists ? 'Removed album from Library' : 'Album saved to Library');
        return {
          ...prev,
          savedAlbumIds: exists
            ? prev.savedAlbumIds.filter((id) => id !== albumId)
            : [albumId, ...prev.savedAlbumIds],
        };
      });
    },
    [showToast],
  );

  const toggleDownloadTrack = useCallback(
    (trackId: string) => {
      setState((prev) => {
        const exists = prev.downloadedTrackIds.includes(trackId);
        showToast(exists ? 'Removed offline download' : 'Saved for offline listening');
        return {
          ...prev,
          downloadedTrackIds: exists
            ? prev.downloadedTrackIds.filter((id) => id !== trackId)
            : [trackId, ...prev.downloadedTrackIds],
        };
      });
    },
    [showToast],
  );

  const toggleDownloadAlbum = useCallback(
    (albumId: string) => {
      const album = ALBUMS.find((a) => a.id === albumId);
      if (!album) return;
      setState((prev) => {
        const allSaved = album.trackIds.every((id) => prev.downloadedTrackIds.includes(id));
        const nextIds = allSaved
          ? prev.downloadedTrackIds.filter((id) => !album.trackIds.includes(id))
          : Array.from(new Set([...album.trackIds, ...prev.downloadedTrackIds]));
        showToast(allSaved ? `Removed ${album.title} from Downloads` : `Downloaded ${album.title} for offline`);
        return { ...prev, downloadedTrackIds: nextIds };
      });
    },
    [showToast],
  );

  const toggleOfflineMode = useCallback(() => {
    setState((prev) => {
      const next = !prev.offlineMode;
      showToast(next ? 'Offline Mode enabled' : 'Offline Mode off');
      return { ...prev, offlineMode: next };
    });
  }, [showToast]);

  const toggleFollowArtist = useCallback(
    (artistId: string) => {
      const artist = ARTISTS.find((a) => a.id === artistId);
      setState((prev) => {
        const exists = prev.followedArtistIds.includes(artistId);
        showToast(exists ? `Unfollowed ${artist?.name || 'artist'}` : `Following ${artist?.name || 'artist'}`);
        return {
          ...prev,
          followedArtistIds: exists
            ? prev.followedArtistIds.filter((id) => id !== artistId)
            : [artistId, ...prev.followedArtistIds],
        };
      });
    },
    [showToast],
  );

  const toggleSavePlaylist = useCallback(
    (playlistId: string) => {
      setState((prev) => {
        const exists = prev.savedPlaylistIds.includes(playlistId);
        showToast(exists ? 'Removed from saved playlists' : 'Playlist bookmarked');
        return {
          ...prev,
          savedPlaylistIds: exists
            ? prev.savedPlaylistIds.filter((id) => id !== playlistId)
            : [playlistId, ...prev.savedPlaylistIds],
        };
      });
    },
    [showToast],
  );

  const removeTrackFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setState((prev) => {
        const base =
          prev.playlistTrackOverrides[playlistId] ??
          allPlaylists.find((p) => p.id === playlistId)?.trackIds ??
          [];
        return {
          ...prev,
          playlistTrackOverrides: {
            ...prev.playlistTrackOverrides,
            [playlistId]: base.filter((id) => id !== trackId),
          },
        };
      });
      showToast('Track removed from playlist');
    },
    [allPlaylists, showToast],
  );

  const addTrackToPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setState((prev) => {
        const base =
          prev.playlistTrackOverrides[playlistId] ??
          allPlaylists.find((p) => p.id === playlistId)?.trackIds ??
          [];
        if (base.includes(trackId)) {
          showToast('Track is already in this playlist');
          return prev;
        }
        showToast('Added to playlist');
        return {
          ...prev,
          playlistTrackOverrides: {
            ...prev.playlistTrackOverrides,
            [playlistId]: [...base, trackId],
          },
        };
      });
    },
    [allPlaylists, showToast],
  );

  const createUserPlaylist = useCallback(
    (title: string, initialTrackId?: string): Playlist => {
      const id = `pl-${Date.now()}`;
      const newPl: Playlist = {
        id,
        title: title.trim() || 'My Sanctuary Mix',
        subtitle: 'Custom listener playlist',
        badge: 'Personal Mix',
        artwork: ARTWORK.silk,
        category: 'Indie Soul',
        trackIds: initialTrackId ? [initialTrackId] : ['velvet-horizon'],
        sizeMb: 48,
        isUserCreated: true,
      };
      setState((prev) => ({
        ...prev,
        customPlaylists: [newPl, ...prev.customPlaylists],
        savedPlaylistIds: [id, ...prev.savedPlaylistIds],
      }));
      showToast(`Created "${newPl.title}"`);
      return newPl;
    },
    [showToast],
  );

  const uploadLocalMp3Files = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const validFiles = Array.from(files).filter((file) => {
        const isAudioMime = file.type.startsWith('audio/');
        const isAudioExt = /\.(mp3|wav|flac|m4a|ogg|aac)$/i.test(file.name);
        return isAudioMime || isAudioExt;
      });

      if (validFiles.length === 0) {
        showToast('Please select valid audio files (MP3, WAV, FLAC, M4A)');
        return;
      }

      const added: Track[] = [];
      for (const file of validFiles) {
        const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Local Track';
        const durationSec = await parseAudioFileDuration(file);
        const sizeMb = Math.max(1, Math.round((file.size / (1024 * 1024)) * 10) / 10);
        const blobUrl = URL.createObjectURL(file);
        blobUrlMapRef.current[id] = blobUrl;

        await saveLocalAudioTrack({
          id,
          title: cleanTitle,
          artistName: 'Local Device Audio',
          durationSec,
          sizeMb,
          mimeType: file.type || 'audio/mpeg',
          blob: file,
          createdAt: Date.now(),
        });

        added.push({
          id,
          title: cleanTitle,
          artistId: 'local-upload',
          artistName: 'Local Device Audio',
          albumId: 'local-uploads',
          albumTitle: 'Local MP3 Imports',
          durationSec,
          artwork: ARTWORK.monsoon,
          category: 'Local MP3',
          qualityLabel: 'Local MP3',
          sizeMb,
          isLocalUpload: true,
          synthProfile: INITIAL_TRACKS[0].synthProfile,
          lyrics: [
            {
              timeSec: 0,
              en: 'Playing your local audio file through Dhun 5-band Equalizer.',
              hi: 'धुन 5-बैंड इक्वलाइज़र के साथ आपकी लोकल ऑडियो फ़ाइल चल रही है।',
              translation: 'Shape bass, mids, and treble live in Equalizer',
            },
          ],
        });
      }

      if (added.length > 0) {
        setLocalTracks((prev) => [...added, ...prev]);
        setState((prev) => ({
          ...prev,
          downloadedTrackIds: [...added.map((t) => t.id), ...prev.downloadedTrackIds],
        }));
        playTrack(added[0], [added[0].id, ...queueIds]);
        showToast(
          added.length === 1
            ? `Imported "${added[0].title}" & playing now`
            : `Imported ${added.length} local tracks`,
        );
      }
    },
    [playTrack, queueIds, showToast],
  );

  const deleteUploadedTrack = useCallback(
    async (trackId: string) => {
      if (currentTrackRef.current.id === trackId) {
        const fallback = INITIAL_TRACKS[0];
        audioEngine.loadTrack(fallback, undefined, 0, false);
        setCurrentTrackId(fallback.id);
        setCurrentTime(0);
        setDuration(fallback.durationSec);
        setIsPlaying(false);
      }
      await deleteLocalAudioTrack(trackId);
      const url = blobUrlMapRef.current[trackId];
      if (url) {
        URL.revokeObjectURL(url);
        delete blobUrlMapRef.current[trackId];
      }
      setLocalTracks((prev) => prev.filter((t) => t.id !== trackId));
      setQueueIds((prev) => prev.filter((id) => id !== trackId));
      setState((prev) => ({
        ...prev,
        downloadedTrackIds: prev.downloadedTrackIds.filter((id) => id !== trackId),
        likedTrackIds: prev.likedTrackIds.filter((id) => id !== trackId),
        recentlyPlayedIds: prev.recentlyPlayedIds.filter((id) => id !== trackId),
      }));
      showToast('Removed local MP3 track');
    },
    [showToast],
  );

  // Handle returning OAuth redirect login (e.g. Android WebView / mobile Safari)
  useEffect(() => {
    void checkGoogleRedirectResult().then((user) => {
      if (user) {
        writeSavedSessionMode('account');
        setHasSavedSession(true);
      }
    });
  }, []);

  // Subscribe to Firebase Auth state and hydrate/initialize Firestore user document
  useEffect(() => {
    const unsubscribe = subscribeToAuth(async (user) => {
      if (!user) {
        cloudHydratedUidRef.current = null;
        setAuthUser(null);
        setAuthReady(true);
        setCloudSyncStatus('idle');
        return;
      }

      const info: AuthUserInfo = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        emailVerified: user.emailVerified,
        isAnonymous: user.isAnonymous,
      };
      writeSavedSessionMode(user.isAnonymous ? 'guest' : 'account');
      setHasSavedSession(true);
      setAuthUser(info);
      setAuthReady(true);

      try {
        setCloudSyncStatus('syncing');
        const cloud = await loadUserFromFirestore(user.uid);
        if (cloud) {
          setState((prev) => ({
            ...prev,
            profile: {
              ...prev.profile,
              ...(cloud.profile || {}),
              email: user.email || cloud.profile?.email || prev.profile.email,
              name: user.displayName || cloud.profile?.name || prev.profile.name,
              isGuest: user.isAnonymous,
            },
            likedTrackIds: cloud.likedTrackIds ?? prev.likedTrackIds,
            savedAlbumIds: cloud.savedAlbumIds ?? prev.savedAlbumIds,
            savedPlaylistIds: cloud.savedPlaylistIds ?? prev.savedPlaylistIds,
            followedArtistIds: cloud.followedArtistIds ?? prev.followedArtistIds,
            recentlyPlayedIds: cloud.recentlyPlayedIds ?? prev.recentlyPlayedIds,
            customPlaylists: cloud.customPlaylists ?? prev.customPlaylists,
            playlistTrackOverrides: cloud.playlistTrackOverrides ?? prev.playlistTrackOverrides,
            audio: { ...prev.audio, ...(cloud.audio || {}) },
            theme: { ...prev.theme, ...(cloud.theme || {}) },
            app: { ...prev.app, ...(cloud.app || {}) },
            privacy: { ...prev.privacy, ...(cloud.privacy || {}) },
            listeningMinutesMonth: cloud.listeningMinutesMonth ?? prev.listeningMinutesMonth,
          }));
        } else {
          const initialSnapshot: PersistedState = {
            ...stateRef.current,
            profile: {
              ...stateRef.current.profile,
              email: user.email || stateRef.current.profile.email,
              name: user.displayName || stateRef.current.profile.name,
              isGuest: user.isAnonymous,
            },
          };
          await saveUserToFirestore(user.uid, initialSnapshot);
        }
        cloudHydratedUidRef.current = user.uid;
        setCloudSyncStatus('synced');
      } catch {
        cloudHydratedUidRef.current = user.uid;
        setCloudSyncStatus('offline');
      }
    });

    return () => {
      unsubscribe();
      if (cloudSaveTimerRef.current) window.clearTimeout(cloudSaveTimerRef.current);
    };
  }, []);

  // Debounced cloud sync whenever persisted user state changes while authenticated
  useEffect(() => {
    if (!authUser || cloudHydratedUidRef.current !== authUser.uid) return;
    if (cloudSaveTimerRef.current) window.clearTimeout(cloudSaveTimerRef.current);
    setCloudSyncStatus('syncing');
    cloudSaveTimerRef.current = window.setTimeout(() => {
      void saveUserToFirestore(authUser.uid, state)
        .then(() => setCloudSyncStatus('synced'))
        .catch(() => setCloudSyncStatus('offline'));
    }, 1200);
  }, [authUser, state]);

  // Auth & Profile
  const signInWithEmailAccount = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const user = await signInWithFirebase(email, password);
        writeSavedSessionMode('account');
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            email: user.email || email.trim(),
            name: user.displayName || prev.profile.name,
            isGuest: false,
          },
        }));
        replaceRoute('home');
        showToast(
          user.emailVerified
            ? 'Welcome back to Dhun'
            : 'Signed in · Please verify your email inbox',
        );
        return { ok: true };
      } catch (err) {
        const msg = formatFirebaseAuthError(err);
        showToast(msg);
        return { ok: false, error: msg };
      }
    },
    [replaceRoute, showToast],
  );

  const signInWithGoogleAccount = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const user = await signInWithGoogleFirebase();
      if (user) {
        writeSavedSessionMode('account');
        setHasSavedSession(true);
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            email: user.email || prev.profile.email,
            name: user.displayName || prev.profile.name,
            isGuest: false,
          },
        }));
        replaceRoute('home');
        showToast(`Signed in as ${user.displayName || user.email || 'Google user'}`);
      }
      return { ok: true };
    } catch (err) {
      const msg = formatFirebaseAuthError(err);
      showToast(msg);
      return { ok: false, error: msg };
    }
  }, [replaceRoute, showToast]);

  const signUpWithEmailAccount = useCallback(
    async (
      email: string,
      password: string,
      name: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const { user, verificationSent } = await signUpWithFirebase(email, password, name);
        writeSavedSessionMode('account');
        const cleanName = name.trim() || 'Dhun Listener';
        const handleSlug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14) || 'dhun';
        setState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            email: user.email || email.trim(),
            name: cleanName,
            handle: `@${handleSlug}.dhun`,
            isGuest: false,
          },
        }));
        replaceRoute('home');
        showToast(
          verificationSent
            ? 'Account created! Verification link sent to your email'
            : 'Account created and synced to cloud',
        );
        return { ok: true };
      } catch (err) {
        const msg = formatFirebaseAuthError(err);
        showToast(msg);
        return { ok: false, error: msg };
      }
    },
    [replaceRoute, showToast],
  );

  const resendVerificationEmail = useCallback(async () => {
    try {
      await sendCurrentUserVerification();
      showToast('Verification link re-sent to your email');
    } catch (err) {
      showToast(formatFirebaseAuthError(err));
    }
  }, [showToast]);

  const refreshVerificationStatus = useCallback(async () => {
    if (!firebaseAuth?.currentUser) return;
    try {
      await firebaseAuth.currentUser.reload();
      const updated = firebaseAuth.currentUser;
      setAuthUser({
        uid: updated.uid,
        email: updated.email,
        displayName: updated.displayName,
        emailVerified: updated.emailVerified,
        isAnonymous: updated.isAnonymous,
      });
      showToast(updated.emailVerified ? 'Email verified!' : 'Not verified yet — check spam folder');
    } catch {
      showToast('Could not refresh verification status right now');
    }
  }, [showToast]);

  const requestPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      if (!email.trim()) {
        const msg = 'Enter your email address first to reset password.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      try {
        await sendFirebasePasswordReset(email);
        showToast('Password reset email sent to your inbox');
        return { ok: true };
      } catch (err) {
        const msg = formatFirebaseAuthError(err);
        showToast(msg);
        return { ok: false, error: msg };
      }
    },
    [showToast],
  );

  const signInDemo = useCallback(
    (email: string, name?: string) => {
      writeSavedSessionMode('account');
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          email: email.trim() || prev.profile.email,
          name: name?.trim() || prev.profile.name,
          isGuest: false,
        },
      }));
      replaceRoute('home');
      showToast('Welcome back to Dhun');
    },
    [replaceRoute, showToast],
  );

  const enterAsGuest = useCallback(() => {
    writeSavedSessionMode('guest');
    setState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        isGuest: true,
      },
    }));
    void signInGuestFirebase().catch(() => {
      // Fallback gracefully to local guest session
    });
    replaceRoute('home');
  }, [replaceRoute]);

  const signOutAllDevices = useCallback(() => {
    writeSavedSessionMode(null);
    audioEngine.pause();
    setIsPlaying(false);
    cloudHydratedUidRef.current = null;
    void signOutFirebase().catch(() => {});
    replaceRoute('welcome');
    showToast('Signed out of all devices');
  }, [replaceRoute, showToast]);

  const updateProfile = useCallback(
    (patch: Partial<PersistedState['profile']>) => {
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      showToast('Profile saved');
    },
    [showToast],
  );

  // Settings Mutators
  const setStreamingQuality = useCallback(
    (q: StreamingQuality) => {
      setState((prev) => ({ ...prev, audio: { ...prev.audio, quality: q } }));
      showToast('Streaming quality updated');
    },
    [showToast],
  );

  const toggleAudioFlag = useCallback((key: 'gapless' | 'normalizeVolume' | 'monoAudio') => {
    setState((prev) => ({
      ...prev,
      audio: { ...prev.audio, [key]: !prev.audio[key] },
    }));
  }, []);

  const toggleEqEnabled = useCallback(() => {
    setState((prev) => ({
      ...prev,
      audio: { ...prev.audio, eqEnabled: !prev.audio.eqEnabled },
    }));
  }, []);

  const setEqBand = useCallback((idx: number, val: number) => {
    setState((prev) => {
      const nextBands = [...prev.audio.eqBands] as [number, number, number, number, number];
      nextBands[idx] = val;
      return {
        ...prev,
        audio: {
          ...prev.audio,
          eqEnabled: true,
          eqPresetId: 'custom',
          eqBands: nextBands,
        },
      };
    });
  }, []);

  const applyEqPreset = useCallback(
    (presetId: string) => {
      const preset = EQ_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setState((prev) => ({
        ...prev,
        audio: {
          ...prev.audio,
          eqEnabled: true,
          eqPresetId: preset.id,
          eqBands: [...preset.bands] as [number, number, number, number, number],
        },
      }));
      showToast(`Applied ${preset.name}`);
    },
    [showToast],
  );

  const setThemeSettings = useCallback(
    (patch: Partial<{ surface: SurfaceStyle; accent: AccentHighlight; liteUi: boolean }>) => {
      setState((prev) => ({
        ...prev,
        theme: { ...prev.theme, ...patch },
      }));
    },
    [],
  );

  const setAppFlag = useCallback((key: 'wifiOnlyDownloads') => {
    setState((prev) => ({
      ...prev,
      app: { ...prev.app, [key]: !prev.app[key] },
    }));
  }, []);

  const clearAudioCache = useCallback(() => {
    setState((prev) => ({
      ...prev,
      app: { ...prev.app, cacheMb: 0 },
    }));
    showToast('Audio cache cleared');
  }, [showToast]);

  const setLanguages = useCallback(
    (appLanguage: AppLanguage, musicLanguages: string[]) => {
      setState((prev) => ({
        ...prev,
        app: { ...prev.app, appLanguage, musicLanguages },
      }));
      showToast('Language preferences saved');
    },
    [showToast],
  );

  const togglePrivacyFlag = useCallback((key: keyof PersistedState['privacy']) => {
    setState((prev) => ({
      ...prev,
      privacy: { ...prev.privacy, [key]: !prev.privacy[key] },
    }));
  }, []);

  const clearSearchHistory = useCallback(() => {
    setState((prev) => ({ ...prev, searchHistoryCount: 0 }));
    showToast('Search history cleared');
  }, [showToast]);

  const toggleSecurityFlag = useCallback((key: keyof PersistedState['security']) => {
    setState((prev) => ({
      ...prev,
      security: { ...prev.security, [key]: !prev.security[key] },
    }));
  }, []);

  const toggleNotificationPref = useCallback((key: keyof PersistedState['notificationPrefs']) => {
    setState((prev) => ({
      ...prev,
      notificationPrefs: { ...prev.notificationPrefs, [key]: !prev.notificationPrefs[key] },
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, unread: false })),
    }));
    showToast('All notifications marked read');
  }, [showToast]);

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, unread: false } : n)),
    }));
  }, []);

  const submitSupportTicket = useCallback(
    (topic: string, subject: string, message: string, includeDiagnostics: boolean): string => {
      const ticketId = `DHN-${4821 + state.tickets.length}`;
      const newTicket = {
        id: ticketId,
        topic,
        subject,
        message,
        includeDiagnostics,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        tickets: [newTicket, ...prev.tickets],
      }));
      if (authUser?.uid) {
        void saveSupportTicketToFirestore(authUser.uid, newTicket).catch(() => {});
      }
      showToast(`Ticket #${ticketId} created`);
      return ticketId;
    },
    [authUser?.uid, state.tickets.length, showToast],
  );

  const value: DhunContextValue = {
    route,
    navigate,
    replaceRoute,
    goBack,
    moreOptionsTrack,
    openMoreOptions: (track) => setMoreOptionsTrack(track),
    closeMoreOptions: () => setMoreOptionsTrack(null),
    allTracks,
    localTracks,
    allPlaylists,
    getPlaylistTracks,
    getTrackById,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    repeat,
    playTrack,
    playTrackById,
    playQueue,
    togglePlay,
    pausePlayback,
    nextTrack,
    prevTrack,
    seekTo,
    toggleShuffle,
    toggleRepeat,
    sleepMode,
    sleepRemainingSec,
    setSleepPreset,
    state,
    toggleLikeTrack,
    toggleSaveAlbum,
    toggleDownloadAlbum,
    toggleDownloadTrack,
    toggleOfflineMode,
    toggleFollowArtist,
    toggleSavePlaylist,
    removeTrackFromPlaylist,
    addTrackToPlaylist,
    createUserPlaylist,
    uploadLocalMp3Files,
    deleteUploadedTrack,
    hasSavedSession,
    authUser,
    authReady,
    cloudSyncStatus,
    signInWithEmailAccount,
    signInWithGoogleAccount,
    signUpWithEmailAccount,
    resendVerificationEmail,
    refreshVerificationStatus,
    requestPasswordReset,
    signInDemo,
    enterAsGuest,
    signOutAllDevices,
    updateProfile,
    setStreamingQuality,
    toggleAudioFlag,
    toggleEqEnabled,
    setEqBand,
    applyEqPreset,
    setThemeSettings,
    setAppFlag,
    clearAudioCache,
    setLanguages,
    togglePrivacyFlag,
    clearSearchHistory,
    toggleSecurityFlag,
    toggleNotificationPref,
    markAllNotificationsRead,
    markNotificationRead,
    submitSupportTicket,
    toastMessage,
    showToast,
  };

  return <DhunContext.Provider value={value}>{children}</DhunContext.Provider>;
};

export function useDhun(): DhunContextValue {
  const ctx = useContext(DhunContext);
  if (!ctx) throw new Error('useDhun must be used inside DhunProvider');
  return ctx;
}
