import React, { useEffect, useState } from 'react';
import { useDhun } from '../context/DhunContext';
import { useYouTubePlayer } from '../context/YouTubePlayerContext';
import type { RouteName, YouTubeMusicItem } from '../types';
import {
  addTrackToMediaPlaylist,
  createUserMediaPlaylist,
  getUserMediaPlaylists,
  removeTrackFromMediaPlaylist,
  type UserMediaPlaylist,
} from '../utils/recommendations';

export function openAddToMediaPlaylist(item: YouTubeMusicItem): void {
  window.dispatchEvent(
    new CustomEvent<YouTubeMusicItem>('dhun:open-add-to-media-playlist', { detail: item }),
  );
}

export const Icon: React.FC<{
  name: string;
  className?: string;
  filled?: boolean;
}> = ({ name, className = '', filled = false }) => (
  <span
    aria-hidden="true"
    className={`material-symbols-outlined ${filled ? 'icon-filled' : ''} ${className}`}
  >
    {name}
  </span>
);

export const ArtworkImg: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-gradient-to-br from-dark-primary/30 via-dark-surface-container-highest to-dark-secondary/20 text-dark-primary ${className}`}
      >
        <Icon name="graphic_eq" className="text-[28px]" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
};

export const SwitchControl: React.FC<{
  checked: boolean;
  onChange: () => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className={`relative w-12 h-7 rounded-full transition-colors duration-200 flex items-center px-1 shrink-0 cursor-pointer ${
      checked
        ? 'bg-dark-primary'
        : 'bg-dark-surface-container-highest border border-dark-outline-variant/60'
    }`}
  >
    <span
      className={`w-5 h-5 rounded-full transition-transform duration-200 ${
        checked
          ? 'translate-x-5 bg-dark-on-primary'
          : 'translate-x-0 bg-dark-on-surface-variant'
      }`}
    />
  </button>
);

export const ScreenHeader: React.FC<{
  title: string;
  onBack?: () => void;
  backFallback?: RouteName;
  rightSlot?: React.ReactNode;
}> = ({ title, onBack, backFallback = 'home', rightSlot }) => {
  const { goBack } = useDhun();

  return (
    <header className="sticky top-0 z-20 px-4 pt-5 pb-3 bg-dark-surface/95 backdrop-blur-md flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onBack ?? (() => goBack(backFallback))}
          aria-label="Go back"
          className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface hover:bg-dark-surface-container-high active:scale-95 transition shrink-0 cursor-pointer"
        >
          <Icon name="arrow_back" className="text-[20px]" />
        </button>
        <h1 className="font-headline text-headline-md text-dark-on-surface truncate">
          {title}
        </h1>
      </div>
      {rightSlot && <div className="shrink-0 flex items-center gap-2">{rightSlot}</div>}
    </header>
  );
};

export const MiniPlayerAndNav: React.FC<{
  activeTab: 'home' | 'search' | 'library' | 'profile';
  variant?: 'default' | 'search-center-play';
}> = ({ activeTab, variant = 'default' }) => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    nextTrack,
    navigate,
  } = useDhun();

  const yt = useYouTubePlayer();
  const isYouTubeActive = yt.activeSource === 'youtube' && Boolean(yt.currentVideo);

  const activeTitle = isYouTubeActive ? yt.currentVideo!.title : currentTrack.title;
  const activeSubtitle = isYouTubeActive
    ? `${yt.currentVideo!.channelTitle} · Live`
    : `${currentTrack.artistName}${currentTrack.isLocalUpload ? ' · Local MP3' : ''}`;
  const activeArtwork = isYouTubeActive ? yt.currentVideo!.thumbnail : currentTrack.artwork;
  const activePlaying = isYouTubeActive ? yt.isPlaying : isPlaying;

  const ytDur = yt.duration > 0 ? yt.duration : yt.currentVideo?.durationSec || 0;
  const progressPct = isYouTubeActive
    ? ytDur > 0
      ? Math.min(100, (yt.currentTime / ytDur) * 100)
      : 0
    : duration > 0
      ? Math.min(100, (currentTime / duration) * 100)
      : 0;

  return (
    <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] z-30 pointer-events-none">
      <div className="px-3 pb-2 pointer-events-auto">
        <div
          className={`relative overflow-hidden rounded-2xl bg-dark-surface-container-high/95 backdrop-blur-md border shadow-lg ${
            isYouTubeActive ? 'border-dark-primary/60' : 'border-dark-outline-variant/60'
          }`}
        >
          <div className="flex items-center gap-2.5 p-2.5">
            <button
              type="button"
              onClick={() =>
                isYouTubeActive ? yt.setExpandedOpen(true) : navigate('now-playing')
              }
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
            >
              <ArtworkImg
                src={activeArtwork}
                alt={activeTitle}
                className="w-11 h-11 rounded-xl shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-title-md text-dark-on-surface truncate">
                  {activeTitle}
                </p>
                <p className="text-body-sm text-dark-on-surface-variant truncate">
                  {activeSubtitle}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              {isYouTubeActive && (
                <button
                  type="button"
                  onClick={yt.toggleShowVideo}
                  aria-label={yt.showVideo ? 'Hide video viewport' : 'Show video viewport'}
                  title={yt.showVideo ? 'Hide video' : 'Show video'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center active:scale-95 transition cursor-pointer ${
                    yt.showVideo
                      ? 'bg-dark-primary/20 text-dark-primary'
                      : 'text-dark-on-surface-variant hover:bg-dark-surface-container-highest'
                  }`}
                >
                  <Icon
                    name={yt.showVideo ? 'videocam' : 'videocam_off'}
                    filled={yt.showVideo}
                    className="text-[20px]"
                  />
                </button>
              )}

              <button
                type="button"
                onClick={isYouTubeActive ? yt.togglePlay : togglePlay}
                aria-label={activePlaying ? 'Pause' : 'Play'}
                className="w-10 h-10 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center active:scale-95 transition cursor-pointer"
              >
                <Icon
                  name={activePlaying ? 'pause' : 'play_arrow'}
                  filled
                  className="text-[22px]"
                />
              </button>

              <button
                type="button"
                onClick={isYouTubeActive ? yt.nextVideo : nextTrack}
                aria-label="Next track"
                className="w-10 h-10 rounded-full text-dark-on-surface hover:bg-dark-surface-container-highest flex items-center justify-center active:scale-95 transition cursor-pointer"
              >
                <Icon name="skip_next" className="text-[22px]" />
              </button>
            </div>
          </div>

          <div className="h-[3px] w-full bg-dark-surface-container-lowest">
            <div
              className="h-full bg-dark-primary transition-[width] duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto bg-dark-surface-container-lowest/95 backdrop-blur-md border-t border-dark-outline-variant/40 px-2 pt-1.5 pb-3"
      >
        {variant === 'search-center-play' ? (
          <div className="grid grid-cols-5 items-center">
            <NavTabButton
              icon="home"
              label="Home"
              active={activeTab === 'home'}
              onClick={() => navigate('home')}
            />
            <NavTabButton
              icon="search"
              label="Search"
              active={activeTab === 'search'}
              onClick={() => navigate('search')}
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() =>
                  isYouTubeActive ? yt.setExpandedOpen(true) : navigate('now-playing')
                }
                aria-label="Open Now Playing"
                className="w-12 h-12 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center shadow-md active:scale-95 transition cursor-pointer"
              >
                <Icon
                  name={activePlaying ? 'graphic_eq' : 'play_arrow'}
                  filled
                  className="text-[24px]"
                />
              </button>
            </div>
            <NavTabButton
              icon="library_music"
              label="Library"
              active={activeTab === 'library'}
              onClick={() => navigate('library')}
            />
            <NavTabButton
              icon="person"
              label="Profile"
              active={activeTab === 'profile'}
              onClick={() => navigate('profile')}
            />
          </div>
        ) : (
          <div className="grid grid-cols-4 items-center">
            <NavTabButton
              icon="home"
              label="Home"
              active={activeTab === 'home'}
              onClick={() => navigate('home')}
            />
            <NavTabButton
              icon="search"
              label="Search"
              active={activeTab === 'search'}
              onClick={() => navigate('search')}
            />
            <NavTabButton
              icon="library_music"
              label="Library"
              active={activeTab === 'library'}
              onClick={() => navigate('library')}
            />
            <NavTabButton
              icon="person"
              label="Profile"
              active={activeTab === 'profile'}
              onClick={() => navigate('profile')}
            />
          </div>
        )}
      </nav>
    </div>
  );
};

const NavTabButton: React.FC<{
  icon: string;
  label: string;
  active: boolean;
  onClick: () => void;
}> = ({ icon, label, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex flex-col items-center justify-center py-1 min-h-[44px] gap-0.5 transition cursor-pointer ${
      active ? 'text-dark-primary' : 'text-dark-on-surface-variant hover:text-dark-on-surface'
    }`}
  >
    <Icon name={icon} filled={active} className="text-[22px]" />
    <span className="text-label-sm">{label}</span>
  </button>
);

export const MoreOptionsSheet: React.FC = () => {
  const {
    moreOptionsTrack,
    closeMoreOptions,
    state,
    allPlaylists,
    toggleLikeTrack,
    toggleDownloadTrack,
    addTrackToPlaylist,
    createUserPlaylist,
    playTrack,
    navigate,
    showToast,
  } = useDhun();

  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);
  const [newPlName, setNewPlName] = useState('');

  if (!moreOptionsTrack) return null;

  const isLiked = state.likedTrackIds.includes(moreOptionsTrack.id);
  const isDownloaded = state.downloadedTrackIds.includes(moreOptionsTrack.id);

  const handleShare = async () => {
    const text = `Listening to "${moreOptionsTrack.title}" by ${moreOptionsTrack.artistName} on Dhun`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      }
      showToast('Track link copied to clipboard');
    } catch {
      showToast('Ready to share track');
    }
    closeMoreOptions();
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    createUserPlaylist(newPlName.trim(), moreOptionsTrack.id);
    setNewPlName('');
    setShowPlaylistPicker(false);
    closeMoreOptions();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-xs"
      onClick={() => {
        setShowPlaylistPicker(false);
        closeMoreOptions();
      }}
    >
      <div
        className="w-full max-w-[390px] bg-dark-surface-container rounded-t-[28px] border-t border-dark-outline-variant/60 px-5 pt-3 pb-6 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-dark-outline-variant mx-auto mb-4" />

        {/* Track header */}
        <div className="flex items-center gap-3 pb-4 border-b border-dark-outline-variant/40">
          <ArtworkImg
            src={moreOptionsTrack.artwork}
            alt={moreOptionsTrack.title}
            className="w-12 h-12 rounded-xl shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-title-md text-dark-on-surface truncate">
              {moreOptionsTrack.title}
            </p>
            <p className="text-body-sm text-dark-on-surface-variant truncate">
              {moreOptionsTrack.artistName} · {moreOptionsTrack.qualityLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleLikeTrack(moreOptionsTrack.id)}
            aria-label={isLiked ? 'Unlike song' : 'Like song'}
            className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-dark-surface-container-high cursor-pointer"
          >
            <Icon
              name="favorite"
              filled={isLiked}
              className={`text-[22px] ${isLiked ? 'text-dark-secondary' : 'text-dark-on-surface-variant'}`}
            />
          </button>
        </div>

        {showPlaylistPicker ? (
          <div className="pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-title-md text-dark-on-surface">Choose a Playlist</p>
              <button
                type="button"
                onClick={() => setShowPlaylistPicker(false)}
                className="text-label-lg text-dark-primary cursor-pointer"
              >
                Back
              </button>
            </div>
            <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
              {allPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    addTrackToPlaylist(pl.id, moreOptionsTrack.id);
                    setShowPlaylistPicker(false);
                    closeMoreOptions();
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container-low hover:bg-dark-surface-container-high text-left transition cursor-pointer"
                >
                  <ArtworkImg
                    src={pl.artwork}
                    alt={pl.title}
                    className="w-10 h-10 rounded-lg shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-body-md font-medium text-dark-on-surface truncate">
                      {pl.title}
                    </p>
                    <p className="text-body-sm text-dark-on-surface-variant truncate">
                      {pl.badge}
                    </p>
                  </div>
                  <Icon name="add_circle" className="text-[20px] text-dark-primary" />
                </button>
              ))}
            </div>
            <form onSubmit={handleCreatePlaylist} className="flex gap-2 pt-1">
              <input
                type="text"
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                placeholder="New playlist name..."
                className="flex-1 h-11 px-3.5 rounded-xl bg-dark-surface-container-lowest border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-dark-primary text-dark-on-primary text-label-lg cursor-pointer"
              >
                Create
              </button>
            </form>
          </div>
        ) : (
          <div className="pt-2 divide-y divide-dark-outline-variant/25">
            <SheetActionRow
              icon="playlist_add"
              label="Add to Playlist"
              onClick={() => setShowPlaylistPicker(true)}
            />
            <SheetActionRow
              icon={isDownloaded ? 'download_done' : 'download'}
              label={isDownloaded ? 'Downloaded for Offline' : 'Download for Offline'}
              accent={isDownloaded}
              onClick={() => {
                toggleDownloadTrack(moreOptionsTrack.id);
                closeMoreOptions();
              }}
            />
            <SheetActionRow
              icon="share"
              label="Share Track Link"
              onClick={handleShare}
            />
            {!moreOptionsTrack.isLocalUpload && (
              <SheetActionRow
                icon="person"
                label={`Go to Artist · ${moreOptionsTrack.artistName.split(',')[0]}`}
                onClick={() => {
                  navigate('artist-profile', { artistId: moreOptionsTrack.artistId });
                }}
              />
            )}
            {!moreOptionsTrack.isLocalUpload && (
              <SheetActionRow
                icon="album"
                label={`View Album · ${moreOptionsTrack.albumTitle}`}
                onClick={() => {
                  navigate('album-details', { albumId: moreOptionsTrack.albumId });
                }}
              />
            )}
            <SheetActionRow
              icon="lyrics"
              label="About Song & Synced Lyrics"
              onClick={() => {
                playTrack(moreOptionsTrack);
                navigate('lyrics-live');
              }}
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setShowPlaylistPicker(false);
            closeMoreOptions();
          }}
          className="mt-4 w-full h-12 rounded-full bg-dark-surface-container-high text-dark-on-surface text-label-lg hover:bg-dark-surface-container-highest transition cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

const SheetActionRow: React.FC<{
  icon: string;
  label: string;
  accent?: boolean;
  onClick: () => void;
}> = ({ icon, label, accent = false, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full flex items-center gap-3.5 py-3.5 px-1 text-left hover:bg-dark-surface-container-high/50 rounded-xl transition cursor-pointer"
  >
    <Icon
      name={icon}
      className={`text-[22px] ${accent ? 'text-dark-primary' : 'text-dark-on-surface-variant'}`}
    />
    <span
      className={`text-body-md font-medium truncate ${
        accent ? 'text-dark-primary' : 'text-dark-on-surface'
      }`}
    >
      {label}
    </span>
  </button>
);

export const AddToMediaPlaylistSheet: React.FC = () => {
  const { state, showToast } = useDhun();
  const [targetItem, setTargetItem] = useState<YouTubeMusicItem | null>(null);
  const [playlists, setPlaylists] = useState<UserMediaPlaylist[]>(getUserMediaPlaylists);
  const [newName, setNewName] = useState('');
  const [newIsPublic, setNewIsPublic] = useState(true);

  useEffect(() => {
    const onOpen = (ev: Event) => {
      const custom = ev as CustomEvent<YouTubeMusicItem>;
      if (custom.detail) {
        setPlaylists(getUserMediaPlaylists());
        setTargetItem(custom.detail);
      }
    };
    const onUpdated = () => setPlaylists(getUserMediaPlaylists());
    window.addEventListener('dhun:open-add-to-media-playlist', onOpen);
    window.addEventListener('dhun:media-playlists-updated', onUpdated);
    return () => {
      window.removeEventListener('dhun:open-add-to-media-playlist', onOpen);
      window.removeEventListener('dhun:media-playlists-updated', onUpdated);
    };
  }, []);

  if (!targetItem) return null;

  const handleCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    const created = createUserMediaPlaylist(
      clean,
      state.profile.name || 'Dhun Listener',
      newIsPublic,
      targetItem,
    );
    setPlaylists(getUserMediaPlaylists());
    setNewName('');
    showToast(`Added to "${created.name}" (${created.isPublic ? 'Public' : 'Private'})`);
    setTargetItem(null);
  };

  const handleTogglePlaylistTrack = (pl: UserMediaPlaylist) => {
    const exists = pl.tracks.some((t) => t.videoId === targetItem.videoId);
    if (exists) {
      setPlaylists(removeTrackFromMediaPlaylist(pl.id, targetItem.videoId));
      showToast(`Removed from "${pl.name}"`);
    } else {
      setPlaylists(addTrackToMediaPlaylist(pl.id, targetItem));
      showToast(`Added to "${pl.name}"`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add song to playlist"
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/65 backdrop-blur-xs"
      onClick={() => setTargetItem(null)}
    >
      <div
        className="w-full max-w-[390px] rounded-t-3xl bg-dark-surface-container border-t border-dark-outline-variant/60 p-5 pb-8 max-h-[82vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-dark-outline-variant mx-auto mb-4" />
        <div className="flex items-center gap-3 pb-4 border-b border-dark-outline-variant/40">
          <ArtworkImg
            src={targetItem.thumbnail}
            alt={targetItem.title}
            className="w-12 h-12 rounded-xl shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-title-md text-dark-on-surface truncate">{targetItem.title}</p>
            <p className="text-body-sm text-dark-on-surface-variant truncate">
              {targetItem.channelTitle}
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateAndAdd} className="pt-4 space-y-2.5">
          <p className="text-label-sm uppercase tracking-wider text-dark-primary">
            Create New Playlist
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Playlist name (e.g. Night Vibes)"
              className="flex-1 h-11 px-3.5 rounded-xl bg-dark-surface-container-lowest border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline focus:border-dark-primary focus:outline-none"
            />
            <button
              type="submit"
              className="h-11 px-4 rounded-xl bg-dark-primary text-dark-on-primary text-label-lg font-semibold cursor-pointer shrink-0"
            >
              Save
            </button>
          </div>
          <label className="flex items-center justify-between pt-1 cursor-pointer">
            <span className="text-body-sm text-dark-on-surface-variant">
              Public (show in community suggestions)
            </span>
            <SwitchControl
              checked={newIsPublic}
              onChange={() => setNewIsPublic((v) => !v)}
              label="Make new playlist public"
            />
          </label>
        </form>

        <div className="pt-4 space-y-2">
          <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Your Playlists ({playlists.length})
          </p>
          {playlists.length === 0 ? (
            <p className="text-body-sm text-dark-on-surface-variant py-2">
              Create your first custom playlist above to save songs here.
            </p>
          ) : (
            playlists.map((pl) => {
              const hasTrack = pl.tracks.some((t) => t.videoId === targetItem.videoId);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => handleTogglePlaylistTrack(pl)}
                  className={`w-full flex items-center justify-between gap-3 p-3 rounded-2xl border text-left transition cursor-pointer ${
                    hasTrack
                      ? 'bg-dark-primary/15 border-dark-primary/50'
                      : 'bg-dark-surface-container-high/50 border-dark-outline-variant/35 hover:border-dark-primary/40'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-title-md text-dark-on-surface truncate">{pl.name}</p>
                    <p className="text-body-sm text-dark-on-surface-variant">
                      {pl.tracks.length} songs · {pl.isPublic ? 'Public' : 'Private'}
                    </p>
                  </div>
                  <Icon
                    name={hasTrack ? 'check_circle' : 'add_circle_outline'}
                    filled={hasTrack}
                    className={`text-[22px] ${hasTrack ? 'text-dark-primary' : 'text-dark-on-surface-variant'}`}
                  />
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={() => setTargetItem(null)}
          className="mt-4 w-full h-11 rounded-full bg-dark-surface-container-high text-dark-on-surface text-label-lg cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};

export const ToastBanner: React.FC = () => {
  const { toastMessage } = useDhun();
  if (!toastMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-[358px] pointer-events-none flex justify-center"
    >
      <div className="px-4 py-2.5 rounded-full bg-dark-surface-container-highest/95 border border-dark-primary/40 text-dark-on-surface text-label-lg shadow-xl backdrop-blur-md flex items-center gap-2">
        <Icon name="check_circle" filled className="text-[18px] text-dark-primary" />
        <span className="truncate">{toastMessage}</span>
      </div>
    </div>
  );
};
