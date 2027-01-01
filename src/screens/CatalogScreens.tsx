import React, { useEffect, useRef, useState } from 'react';
import {
  ArtworkImg,
  Icon,
  MiniPlayerAndNav,
  openAddToMediaPlaylist,
  ScreenHeader,
  SwitchControl,
} from '../components/SharedUI';
import { useDhun } from '../context/DhunContext';
import { useYouTubePlayer } from '../context/YouTubePlayerContext';
import { ALBUMS, ARTISTS, formatTime } from '../data/catalog';
import {
  buildSuggestedPublicPlaylists,
  deleteUserMediaPlaylist,
  getUserActivityState,
  getUserMediaPlaylists,
  isLikedProfilePublic,
  LIKED_MEDIA_PLAYLIST_ID,
  removeTrackFromMediaPlaylist,
  setLikedProfilePublic,
  toggleLikeYouTubeVideo,
  toggleMediaPlaylistPublic,
  youtubeItemFromHistoryEntry,
  type UserActivityState,
  type UserMediaPlaylist,
} from '../utils/recommendations';

export const AlbumDetailsScreen: React.FC = () => {
  const {
    route,
    state,
    getTrackById,
    playTrack,
    playQueue,
    toggleSaveAlbum,
    toggleDownloadAlbum,
    openMoreOptions,
    navigate,
  } = useDhun();

  const album = ALBUMS.find((a) => a.id === route.params?.albumId) || ALBUMS[0];
  const tracks = album.trackIds
    .map((id) => getTrackById(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const isSaved = state.savedAlbumIds.includes(album.id);
  const isDownloaded = album.trackIds.every((id) => state.downloadedTrackIds.includes(id));

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <ScreenHeader
        title="Album"
        backFallback="home"
        rightSlot={
          <button
            type="button"
            onClick={() => navigate('album-track-list', { albumId: album.id })}
            className="h-9 px-3 rounded-full bg-dark-surface-container text-label-sm text-dark-primary border border-dark-outline-variant/50 cursor-pointer"
          >
            Tracklist
          </button>
        }
      />

      <main className="px-5 pt-2 space-y-6">
        <div className="flex flex-col items-center text-center">
          <ArtworkImg
            src={album.artwork}
            alt={album.title}
            className="w-56 h-56 rounded-3xl shadow-2xl border border-dark-outline-variant/50"
          />
          <span className="mt-4 font-mono text-mono-sm uppercase tracking-widest text-dark-secondary">
            {album.kindLabel} · {album.year} · {album.qualityLabel}
          </span>
          <h2 className="mt-1 font-headline text-display-lg-mobile text-dark-on-surface">
            {album.title}
          </h2>
          <button
            type="button"
            onClick={() => navigate('artist-profile', { artistId: album.artistId })}
            className="mt-1 text-title-md text-dark-primary hover:underline cursor-pointer"
          >
            {album.artistName}
          </button>
        </div>

        {/* Action Strip */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => toggleSaveAlbum(album.id)}
            aria-label={isSaved ? 'Remove album from library' : 'Save album'}
            className="w-12 h-12 rounded-full bg-dark-surface-container border border-dark-outline-variant/50 flex items-center justify-center cursor-pointer"
          >
            <Icon
              name="favorite"
              filled={isSaved}
              className={`text-[22px] ${isSaved ? 'text-dark-secondary' : 'text-dark-on-surface'}`}
            />
          </button>
          <button
            type="button"
            onClick={() => playQueue(album.trackIds, false)}
            className="h-12 px-7 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold flex items-center gap-2 active:scale-95 transition cursor-pointer"
          >
            <Icon name="play_arrow" filled className="text-[22px]" />
            <span>Play Album</span>
          </button>
          <button
            type="button"
            onClick={() => playQueue(album.trackIds, true)}
            aria-label="Shuffle album"
            className="w-12 h-12 rounded-full bg-dark-surface-container border border-dark-outline-variant/50 flex items-center justify-center text-dark-on-surface cursor-pointer"
          >
            <Icon name="shuffle" className="text-[20px]" />
          </button>
          <button
            type="button"
            onClick={() => toggleDownloadAlbum(album.id)}
            aria-label="Download album"
            className="w-12 h-12 rounded-full bg-dark-surface-container border border-dark-outline-variant/50 flex items-center justify-center cursor-pointer"
          >
            <Icon
              name={isDownloaded ? 'download_done' : 'download'}
              className={`text-[20px] ${isDownloaded ? 'text-dark-primary' : 'text-dark-on-surface'}`}
            />
          </button>
        </div>

        {/* Tracklist preview */}
        <section className="space-y-1.5">
          {tracks.map((track, idx) => (
            <div
              key={track.id}
              className="flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container/60 hover:bg-dark-surface-container transition"
            >
              <button
                type="button"
                onClick={() => playTrack(track, album.trackIds)}
                className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
              >
                <span className="font-mono text-mono-sm text-dark-outline w-5 text-center tabular-nums">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-title-md text-dark-on-surface truncate">{track.title}</p>
                  <p className="text-body-sm text-dark-on-surface-variant truncate">
                    {track.artistName}
                  </p>
                </div>
                <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                  {formatTime(track.durationSec)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => openMoreOptions(track)}
                aria-label={`More options for ${track.title}`}
                className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant cursor-pointer"
              >
                <Icon name="more_vert" className="text-[18px]" />
              </button>
            </div>
          ))}
        </section>
      </main>

      <MiniPlayerAndNav activeTab="library" />
    </div>
  );
};

export const AlbumTrackListScreen: React.FC = () => {
  const {
    route,
    currentTrack,
    isPlaying,
    getTrackById,
    playTrack,
    playQueue,
    openMoreOptions,
  } = useDhun();

  const album = ALBUMS.find((a) => a.id === route.params?.albumId) || ALBUMS[0];
  const tracks = album.trackIds
    .map((id) => getTrackById(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const totalSec = tracks.reduce((sum, t) => sum + t.durationSec, 0);

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <ScreenHeader
        title="Track List"
        backFallback="album-details"
        rightSlot={
          <button
            type="button"
            onClick={() => playQueue(album.trackIds, false)}
            className="h-9 px-3.5 rounded-full bg-dark-primary text-dark-on-primary text-label-sm flex items-center gap-1 cursor-pointer"
          >
            <Icon name="play_arrow" filled className="text-[16px]" />
            <span>Play All</span>
          </button>
        }
      />

      <main className="px-5 pt-2 space-y-5">
        <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40">
          <ArtworkImg src={album.artwork} alt={album.title} className="w-16 h-16 rounded-xl" />
          <div className="min-w-0 flex-1">
            <p className="font-headline text-title-lg text-dark-on-surface truncate">
              {album.title}
            </p>
            <p className="text-body-sm text-dark-on-surface-variant truncate">
              {album.artistName} · {tracks.length} tracks · {Math.round(totalSec / 60)} min
            </p>
            <p className="font-mono text-mono-sm text-dark-primary mt-0.5">
              {album.qualityLabel}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {tracks.map((track, idx) => {
            const active = currentTrack.id === track.id;
            return (
              <div
                key={track.id}
                className={`flex items-center gap-3 p-3 rounded-2xl border transition ${
                  active
                    ? 'bg-dark-surface-container-high border-dark-primary/50'
                    : 'bg-dark-surface-container/60 border-dark-outline-variant/30'
                }`}
              >
                <button
                  type="button"
                  onClick={() => playTrack(track, album.trackIds)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="w-7 text-center shrink-0">
                    {active && isPlaying ? (
                      <Icon name="graphic_eq" className="text-[18px] text-dark-primary" />
                    ) : (
                      <span className="font-mono text-mono-sm text-dark-outline tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-title-md truncate ${
                        active ? 'text-dark-primary' : 'text-dark-on-surface'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-body-sm text-dark-on-surface-variant truncate">
                      {track.artistName} · {track.qualityLabel}
                    </p>
                  </div>
                  <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                    {formatTime(track.durationSec)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => openMoreOptions(track)}
                  aria-label={`Options for ${track.title}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant cursor-pointer"
                >
                  <Icon name="more_vert" className="text-[18px]" />
                </button>
              </div>
            );
          })}
        </div>
      </main>

      <MiniPlayerAndNav activeTab="library" />
    </div>
  );
};

export const ArtistProfileScreen: React.FC = () => {
  const {
    route,
    state,
    getTrackById,
    playTrack,
    playQueue,
    toggleFollowArtist,
    openMoreOptions,
    navigate,
  } = useDhun();

  const artist = ARTISTS.find((a) => a.id === route.params?.artistId) || ARTISTS[0];
  const isFollowing = state.followedArtistIds.includes(artist.id);
  const popularTracks = artist.popularTrackIds
    .map((id) => getTrackById(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const artistAlbums = ALBUMS.filter((a) => artist.albumIds.includes(a.id));

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <ScreenHeader title="Artist" backFallback="home" />

      <main className="px-5 pt-2 space-y-6">
        {/* Hero */}
        <div className="relative rounded-3xl overflow-hidden bg-dark-surface-container border border-dark-outline-variant/40 p-5 flex flex-col items-center text-center">
          <ArtworkImg
            src={artist.avatar}
            alt={artist.name}
            className="w-28 h-28 rounded-full border-2 border-dark-primary/60 shadow-xl"
          />
          <div className="mt-3 flex items-center gap-1.5">
            <h2 className="font-headline text-display-lg-mobile text-dark-on-surface">
              {artist.name}
            </h2>
            {artist.verified && (
              <Icon name="verified" filled className="text-[20px] text-dark-primary" />
            )}
          </div>
          <p className="text-body-sm text-dark-on-surface-variant mt-0.5">
            {artist.monthlyListeners} · {artist.genre}
          </p>

          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={() => toggleFollowArtist(artist.id)}
              className={`h-11 px-6 rounded-full text-label-lg border transition cursor-pointer ${
                isFollowing
                  ? 'bg-dark-surface-container-high text-dark-primary border-dark-primary/60'
                  : 'bg-dark-primary text-dark-on-primary border-dark-primary'
              }`}
            >
              {isFollowing ? 'Following' : 'Follow'}
            </button>
            <button
              type="button"
              onClick={() => playQueue(artist.popularTrackIds, true)}
              className="h-11 px-5 rounded-full bg-dark-surface-container-highest text-dark-on-surface text-label-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Icon name="shuffle" className="text-[18px]" />
              <span>Mix</span>
            </button>
          </div>
        </div>

        {/* Popular Tracks */}
        <section>
          <h3 className="font-headline text-headline-md text-dark-on-surface mb-3">
            Popular
          </h3>
          <div className="space-y-2">
            {popularTracks.map((track, idx) => (
              <div
                key={track.id}
                className="flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container/70"
              >
                <button
                  type="button"
                  onClick={() => playTrack(track, artist.popularTrackIds)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <span className="font-mono text-mono-sm text-dark-outline w-5 text-center tabular-nums">
                    {idx + 1}
                  </span>
                  <ArtworkImg
                    src={track.artwork}
                    alt={track.title}
                    className="w-11 h-11 rounded-xl shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-title-md text-dark-on-surface truncate">{track.title}</p>
                    <p className="text-body-sm text-dark-on-surface-variant truncate">
                      {track.playsLabel || track.qualityLabel}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => openMoreOptions(track)}
                  aria-label={`More options for ${track.title}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant cursor-pointer"
                >
                  <Icon name="more_vert" className="text-[18px]" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Discography Preview */}
        {artistAlbums.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-headline text-headline-md text-dark-on-surface">
                Discography
              </h3>
              <button
                type="button"
                onClick={() => navigate('artist-discography', { artistId: artist.id })}
                className="text-label-lg text-dark-primary hover:underline cursor-pointer"
              >
                See all
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {artistAlbums.slice(0, 4).map((album) => (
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
                    <p className="font-mono text-mono-sm text-dark-on-surface-variant mt-0.5">
                      {album.year} · {album.kindLabel}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      <MiniPlayerAndNav activeTab="search" />
    </div>
  );
};

export const ArtistDiscographyScreen: React.FC = () => {
  const { route, navigate } = useDhun();
  const [filter, setFilter] = useState<'all' | 'album' | 'ep'>('all');

  const artist = ARTISTS.find((a) => a.id === route.params?.artistId) || ARTISTS[0];
  const allReleases = ALBUMS.filter((a) => a.artistId === artist.id || artist.albumIds.includes(a.id));
  const visible =
    filter === 'all' ? allReleases : allReleases.filter((a) => a.kind === filter);

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <ScreenHeader title={`${artist.name}`} backFallback="artist-profile" />

      <main className="px-5 pt-2 space-y-5">
        <div>
          <p className="font-mono text-mono-sm uppercase tracking-wider text-dark-secondary">
            Complete Discography
          </p>
          <div className="mt-3 flex gap-2">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'album', label: 'Albums' },
                { id: 'ep', label: 'Singles & EPs' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-4 py-2 rounded-full text-label-lg border transition cursor-pointer ${
                  filter === tab.id
                    ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                    : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant/50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="p-6 rounded-2xl bg-dark-surface-container text-center text-body-md text-dark-on-surface-variant">
            No releases in this category yet.
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => navigate('album-details', { albumId: rel.id })}
                className="w-full flex items-center gap-3.5 p-3 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35 text-left hover:bg-dark-surface-container-high transition cursor-pointer"
              >
                <ArtworkImg
                  src={rel.artwork}
                  alt={rel.title}
                  className="w-18 h-18 rounded-xl shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-mono-sm text-dark-secondary uppercase">
                    {rel.year} · {rel.kindLabel}
                  </span>
                  <p className="font-headline text-title-lg text-dark-on-surface truncate">
                    {rel.title}
                  </p>
                  <p className="text-body-sm text-dark-on-surface-variant mt-0.5">
                    {rel.trackIds.length} tracks · {rel.qualityLabel}
                  </p>
                </div>
                <Icon name="chevron_right" className="text-[20px] text-dark-outline" />
              </button>
            ))}
          </div>
        )}
      </main>

      <MiniPlayerAndNav activeTab="library" />
    </div>
  );
};

export const PlaylistDetailsScreen: React.FC = () => {
  const {
    route,
    state,
    allPlaylists,
    getPlaylistTracks,
    playTrack,
    playQueue,
    toggleSavePlaylist,
    removeTrackFromPlaylist,
    openMoreOptions,
    navigate,
    showToast,
  } = useDhun();
  const ytPlayer = useYouTubePlayer();
  const [mediaPlaylists, setMediaPlaylists] = useState<UserMediaPlaylist[]>(getUserMediaPlaylists);
  const [userActivity, setUserActivity] = useState<UserActivityState>(getUserActivityState);
  const [likedPublic, setLikedPublic] = useState<boolean>(isLikedProfilePublic);

  useEffect(() => {
    const refresh = () => {
      setMediaPlaylists(getUserMediaPlaylists());
      setUserActivity(getUserActivityState());
      setLikedPublic(isLikedProfilePublic());
    };
    window.addEventListener('dhun:media-playlists-updated', refresh);
    window.addEventListener('dhun:yt-history-updated', refresh);
    return () => {
      window.removeEventListener('dhun:media-playlists-updated', refresh);
      window.removeEventListener('dhun:yt-history-updated', refresh);
    };
  }, []);

  const mediaPlaylistId = route.params?.mediaPlaylistId;
  if (mediaPlaylistId) {
    const communityList = buildSuggestedPublicPlaylists(state.profile.name, []);
    const activeMediaPl: UserMediaPlaylist | undefined =
      mediaPlaylistId === LIKED_MEDIA_PLAYLIST_ID
        ? {
            id: LIKED_MEDIA_PLAYLIST_ID,
            name: `${state.profile.name || 'My'} Liked Hits`,
            ownerName: state.profile.name || 'You',
            isPublic: likedPublic,
            createdAt: 0,
            updatedAt: 0,
            tracks: userActivity.likedVideos,
          }
        : mediaPlaylists.find((p) => p.id === mediaPlaylistId) ||
          communityList.find((p) => p.id === mediaPlaylistId);

    if (activeMediaPl) {
      const ytItems = activeMediaPl.tracks.map(youtubeItemFromHistoryEntry);
      const isUserOwned = !activeMediaPl.isCommunityCurated;
      const coverArtwork = ytItems[0]?.thumbnail || '/dhun-logo.png';

      const handlePlayMediaMix = (shuffle: boolean) => {
        if (ytItems.length === 0) {
          if (activeMediaPl.discoveryQuery) {
            navigate('live-media', { mediaSource: 'youtube', initialQuery: activeMediaPl.discoveryQuery });
          } else {
            navigate('search');
          }
          return;
        }
        const ordered = shuffle
          ? [...ytItems].sort(() => Math.random() - 0.5)
          : ytItems;
        ytPlayer.playVideo(ordered[0], ordered);
      };

      return (
        <div className="min-h-screen bg-dark-surface pb-44">
          <ScreenHeader
            title="Playlist"
            backFallback="library"
            rightSlot={
              isUserOwned && activeMediaPl.id !== LIKED_MEDIA_PLAYLIST_ID ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteUserMediaPlaylist(activeMediaPl.id);
                    showToast(`Deleted "${activeMediaPl.name}"`);
                    navigate('library');
                  }}
                  aria-label="Delete playlist"
                  className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-error cursor-pointer"
                >
                  <Icon name="delete_outline" className="text-[20px]" />
                </button>
              ) : undefined
            }
          />

          <main className="px-5 pt-2 space-y-6">
            <div className="flex flex-col items-center text-center">
              <ArtworkImg
                src={coverArtwork}
                alt={activeMediaPl.name}
                className="w-52 h-52 rounded-3xl shadow-2xl border border-dark-outline-variant/50"
              />
              <span className="mt-4 font-mono text-mono-sm uppercase tracking-widest text-dark-secondary">
                {activeMediaPl.isPublic ? 'Public Playlist' : 'Private Playlist'} · {ytItems.length} songs
              </span>
              <h2 className="mt-1 font-headline text-display-lg-mobile text-dark-on-surface">
                {activeMediaPl.name}
              </h2>
              <p className="mt-1 text-body-md text-dark-on-surface-variant">
                By {activeMediaPl.ownerName}
              </p>

              {isUserOwned && (
                <div className="mt-3 inline-flex items-center gap-3 px-4 py-2 rounded-full bg-dark-surface-container border border-dark-outline-variant/40">
                  <span className="text-body-sm text-dark-on-surface-variant">
                    {activeMediaPl.isPublic ? 'Visible in Community Suggestions' : 'Private (Only you)'}
                  </span>
                  <SwitchControl
                    checked={activeMediaPl.isPublic}
                    onChange={() => {
                      if (activeMediaPl.id === LIKED_MEDIA_PLAYLIST_ID) {
                        const nextPub = setLikedProfilePublic(!likedPublic);
                        setLikedPublic(nextPub);
                        showToast(nextPub ? 'Liked Profile is now Public' : 'Liked Profile set to Private');
                      } else {
                        setMediaPlaylists(toggleMediaPlaylistPublic(activeMediaPl.id));
                        showToast(!activeMediaPl.isPublic ? 'Playlist is now Public' : 'Playlist set to Private');
                      }
                    }}
                    label="Toggle playlist visibility"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handlePlayMediaMix(false)}
                className="h-12 px-7 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Icon name="play_arrow" filled className="text-[22px]" />
                <span>{ytItems.length > 0 ? 'Play Mix' : 'Explore Mix'}</span>
              </button>
              {ytItems.length > 1 && (
                <button
                  type="button"
                  onClick={() => handlePlayMediaMix(true)}
                  className="h-12 px-5 rounded-full bg-dark-surface-container border border-dark-outline-variant/50 text-dark-on-surface text-label-lg flex items-center gap-2 cursor-pointer"
                >
                  <Icon name="shuffle" className="text-[19px]" />
                  <span>Shuffle</span>
                </button>
              )}
            </div>

            <section className="space-y-2">
              {ytItems.length === 0 ? (
                <div className="p-6 rounded-2xl bg-dark-surface-container text-center space-y-3">
                  <p className="text-body-md text-dark-on-surface-variant">
                    No songs saved here yet. Tap the playlist icon on any song to add it here.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      activeMediaPl.discoveryQuery
                        ? navigate('live-media', { mediaSource: 'youtube', initialQuery: activeMediaPl.discoveryQuery })
                        : navigate('search')
                    }
                    className="h-10 px-5 rounded-full bg-dark-primary text-dark-on-primary text-label-md font-semibold cursor-pointer"
                  >
                    Find Songs
                  </button>
                </div>
              ) : (
                ytItems.map((item) => {
                  const isCurrent =
                    ytPlayer.activeSource === 'youtube' && ytPlayer.currentVideo?.videoId === item.videoId;
                  return (
                    <div
                      key={item.videoId}
                      className={`flex items-center gap-3 p-2.5 rounded-2xl border ${
                        isCurrent
                          ? 'bg-dark-primary/15 border-dark-primary/60'
                          : 'bg-dark-surface-container/70 border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => ytPlayer.playVideo(item, ytItems)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <ArtworkImg
                          src={item.thumbnail}
                          alt={item.title}
                          className="w-12 h-12 rounded-xl shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-title-md text-dark-on-surface truncate">{item.title}</p>
                          <p className="text-body-sm text-dark-on-surface-variant truncate">
                            {item.channelTitle}
                            {item.durationSec > 0 ? ` · ${formatTime(item.durationSec)}` : ''}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddToMediaPlaylist(item)}
                        aria-label={`Add ${item.title} to another playlist`}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary cursor-pointer"
                      >
                        <Icon name="playlist_add" className="text-[19px]" />
                      </button>
                      {isUserOwned && (
                        <button
                          type="button"
                          onClick={() => {
                            if (activeMediaPl.id === LIKED_MEDIA_PLAYLIST_ID) {
                              toggleLikeYouTubeVideo(item);
                            } else {
                              setMediaPlaylists(removeTrackFromMediaPlaylist(activeMediaPl.id, item.videoId));
                            }
                            showToast(`Removed ${item.title}`);
                          }}
                          aria-label={`Remove ${item.title}`}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-error cursor-pointer"
                        >
                          <Icon name="remove_circle_outline" className="text-[19px]" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </main>

          <MiniPlayerAndNav activeTab="library" />
        </div>
      );
    }
  }

  const playlist =
    allPlaylists.find((p) => p.id === route.params?.playlistId) || allPlaylists[0];
  const tracks = getPlaylistTracks(playlist.id);
  const isSaved = state.savedPlaylistIds.includes(playlist.id);

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <ScreenHeader
        title="Playlist"
        backFallback="home"
        rightSlot={
          <button
            type="button"
            onClick={() => toggleSavePlaylist(playlist.id)}
            aria-label={isSaved ? 'Remove bookmark' : 'Bookmark playlist'}
            className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center cursor-pointer"
          >
            <Icon
              name={isSaved ? 'bookmark' : 'bookmark_border'}
              filled={isSaved}
              className={`text-[21px] ${isSaved ? 'text-dark-primary' : 'text-dark-on-surface'}`}
            />
          </button>
        }
      />

      <main className="px-5 pt-2 space-y-6">
        <div className="flex flex-col items-center text-center">
          <ArtworkImg
            src={playlist.artwork}
            alt={playlist.title}
            className="w-52 h-52 rounded-3xl shadow-2xl border border-dark-outline-variant/50"
          />
          <span className="mt-4 font-mono text-mono-sm uppercase tracking-widest text-dark-secondary">
            {playlist.badge} · {tracks.length} tracks
          </span>
          <h2 className="mt-1 font-headline text-display-lg-mobile text-dark-on-surface">
            {playlist.title}
          </h2>
          <p className="mt-1 text-body-md text-dark-on-surface-variant max-w-[280px]">
            {playlist.subtitle}
          </p>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => playQueue(tracks.map((t) => t.id), false)}
            className="h-12 px-7 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Icon name="play_arrow" filled className="text-[22px]" />
            <span>Play Mix</span>
          </button>
          <button
            type="button"
            onClick={() => playQueue(tracks.map((t) => t.id), true)}
            className="h-12 px-5 rounded-full bg-dark-surface-container border border-dark-outline-variant/50 text-dark-on-surface text-label-lg flex items-center gap-2 cursor-pointer"
          >
            <Icon name="shuffle" className="text-[19px]" />
            <span>Shuffle</span>
          </button>
        </div>

        <section className="space-y-2">
          {tracks.length === 0 ? (
            <div className="p-6 rounded-2xl bg-dark-surface-container text-center text-body-md text-dark-on-surface-variant">
              This playlist is empty. Use the three-dot menu on any song to add tracks here.
            </div>
          ) : (
            tracks.map((track) => (
              <div
                key={track.id}
                className="flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container/70"
              >
                <button
                  type="button"
                  onClick={() => playTrack(track, tracks.map((t) => t.id))}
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
                      {track.artistName} · {formatTime(track.durationSec)}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => removeTrackFromPlaylist(playlist.id, track.id)}
                  aria-label={`Remove ${track.title}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-error cursor-pointer"
                >
                  <Icon name="remove_circle_outline" className="text-[19px]" />
                </button>
                <button
                  type="button"
                  onClick={() => openMoreOptions(track)}
                  aria-label={`More options for ${track.title}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant cursor-pointer"
                >
                  <Icon name="more_vert" className="text-[18px]" />
                </button>
              </div>
            ))
          )}
        </section>
      </main>

      <MiniPlayerAndNav activeTab="library" />
    </div>
  );
};

export const LikedSongsScreen: React.FC = () => {
  const {
    state,
    getTrackById,
    playTrack,
    playQueue,
    toggleLikeTrack,
    toggleDownloadTrack,
    openMoreOptions,
    showToast,
  } = useDhun();
  const ytPlayer = useYouTubePlayer();
  const [userActivity, setUserActivity] = useState<UserActivityState>(getUserActivityState);
  const [likedPublic, setLikedPublic] = useState<boolean>(isLikedProfilePublic);

  useEffect(() => {
    const refresh = () => {
      setUserActivity(getUserActivityState());
      setLikedPublic(isLikedProfilePublic());
    };
    window.addEventListener('dhun:yt-history-updated', refresh);
    window.addEventListener('dhun:media-playlists-updated', refresh);
    return () => {
      window.removeEventListener('dhun:yt-history-updated', refresh);
      window.removeEventListener('dhun:media-playlists-updated', refresh);
    };
  }, []);

  const liveLikedItems = userActivity.likedVideos.map(youtubeItemFromHistoryEntry);

  const likedTracks = state.likedTrackIds
    .map((id) => getTrackById(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const totalLikedCount = liveLikedItems.length + likedTracks.length;

  const allDownloaded =
    likedTracks.length > 0 &&
    likedTracks.every((t) => state.downloadedTrackIds.includes(t.id));

  const handleToggleAllOffline = () => {
    likedTracks.forEach((t) => {
      const has = state.downloadedTrackIds.includes(t.id);
      if (allDownloaded && has) toggleDownloadTrack(t.id);
      if (!allDownloaded && !has) toggleDownloadTrack(t.id);
    });
  };

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <ScreenHeader title="Liked Songs" backFallback="library" />

      <main className="px-5 pt-2 space-y-5">
        <div className="p-5 rounded-3xl bg-gradient-to-br from-dark-secondary-container/70 via-dark-surface-container to-dark-surface-container border border-dark-secondary/35 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-mono text-mono-sm uppercase tracking-wider text-dark-secondary">
                {state.profile.name || 'My'} Liked Collection
              </p>
              <h2 className="font-headline text-headline-lg-mobile text-dark-on-surface mt-1">
                {totalLikedCount} Songs
              </h2>
              {likedTracks.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAllOffline}
                  className="mt-1.5 inline-flex items-center gap-1.5 text-label-sm text-dark-primary cursor-pointer"
                >
                  <Icon
                    name={allDownloaded ? 'download_done' : 'download'}
                    className="text-[16px]"
                  />
                  <span>{allDownloaded ? 'Saved offline' : 'Download all offline'}</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                if (liveLikedItems.length > 0) {
                  const shuffled = [...liveLikedItems].sort(() => Math.random() - 0.5);
                  ytPlayer.playVideo(shuffled[0], shuffled);
                } else {
                  playQueue(likedTracks.map((t) => t.id), true);
                }
              }}
              disabled={totalLikedCount === 0}
              className="h-12 px-5 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Icon name="shuffle" className="text-[19px]" />
              <span>Shuffle</span>
            </button>
          </div>

          <div className="pt-2 border-t border-dark-outline-variant/30 flex items-center justify-between gap-3">
            <div>
              <p className="text-label-md text-dark-on-surface">Public Liked Profile</p>
              <p className="text-body-sm text-dark-on-surface-variant">
                Show your Liked playlist in bottom community suggestions
              </p>
            </div>
            <SwitchControl
              checked={likedPublic}
              onChange={() => {
                const nextPub = setLikedProfilePublic(!likedPublic);
                setLikedPublic(nextPub);
                showToast(nextPub ? 'Liked Profile is now Public' : 'Liked Profile set to Private');
              }}
              label="Share liked playlist publicly"
            />
          </div>
        </div>

        {/* Live Liked Songs */}
        {liveLikedItems.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-headline text-title-lg text-dark-on-surface">
              Liked Online Songs ({liveLikedItems.length})
            </h3>
            {liveLikedItems.map((item) => {
              const isCurrent =
                ytPlayer.activeSource === 'youtube' && ytPlayer.currentVideo?.videoId === item.videoId;
              return (
                <div
                  key={`liked-yt-${item.videoId}`}
                  className={`flex items-center gap-3 p-2.5 rounded-2xl border ${
                    isCurrent
                      ? 'bg-dark-primary/15 border-dark-primary/60'
                      : 'bg-dark-surface-container/70 border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => ytPlayer.playVideo(item, liveLikedItems)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <ArtworkImg
                      src={item.thumbnail}
                      alt={item.title}
                      className="w-12 h-12 rounded-xl shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-title-md text-dark-on-surface truncate">{item.title}</p>
                      <p className="text-body-sm text-dark-on-surface-variant truncate">
                        {item.channelTitle}
                        {item.durationSec > 0 ? ` · ${formatTime(item.durationSec)}` : ''}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddToMediaPlaylist(item)}
                    aria-label={`Add ${item.title} to playlist`}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary cursor-pointer"
                  >
                    <Icon name="playlist_add" className="text-[19px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleLikeYouTubeVideo(item);
                      showToast('Removed from Liked Songs');
                    }}
                    aria-label={`Unlike ${item.title}`}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-dark-secondary cursor-pointer"
                  >
                    <Icon name="favorite" filled className="text-[20px]" />
                  </button>
                </div>
              );
            })}
          </section>
        )}

        <section className="space-y-2">
          {likedTracks.length > 0 && (
            <h3 className="font-headline text-title-lg text-dark-on-surface">
              Saved Library Tracks ({likedTracks.length})
            </h3>
          )}
          {totalLikedCount === 0 ? (
            <div className="p-6 rounded-2xl bg-dark-surface-container text-center text-body-md text-dark-on-surface-variant">
              Tap the heart icon on any track to keep it in your Liked Songs.
            </div>
          ) : (
            likedTracks.map((track) => (
              <div
                key={track.id}
                className="flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container/70"
              >
                <button
                  type="button"
                  onClick={() => playTrack(track, likedTracks.map((t) => t.id))}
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
                      {track.artistName} · {formatTime(track.durationSec)}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => toggleLikeTrack(track.id)}
                  aria-label={`Unlike ${track.title}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-dark-secondary cursor-pointer"
                >
                  <Icon name="favorite" filled className="text-[20px]" />
                </button>
                <button
                  type="button"
                  onClick={() => openMoreOptions(track)}
                  aria-label={`More options for ${track.title}`}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant cursor-pointer"
                >
                  <Icon name="more_vert" className="text-[18px]" />
                </button>
              </div>
            ))
          )}
        </section>
      </main>

      <MiniPlayerAndNav activeTab="library" />
    </div>
  );
};

export const DownloadsScreen: React.FC = () => {
  const {
    state,
    localTracks,
    getTrackById,
    playTrack,
    playQueue,
    toggleOfflineMode,
    toggleDownloadTrack,
    uploadLocalMp3Files,
    deleteUploadedTrack,
    openMoreOptions,
  } = useDhun();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);

  const downloadedCatalogTracks = state.downloadedTrackIds
    .map((id) => getTrackById(id))
    .filter((t): t is NonNullable<typeof t> => t !== undefined && !t.isLocalUpload);

  const totalMb =
    downloadedCatalogTracks.reduce((sum, t) => sum + t.sizeMb, 0) +
    localTracks.reduce((sum, t) => sum + t.sizeMb, 0);
  const storageCapMb = 2048;
  const pct = Math.min(100, Math.round((totalMb / storageCapMb) * 100));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImporting(true);
    try {
      await uploadLocalMp3Files(e.target.files);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <ScreenHeader title="Downloaded Music" backFallback="library" />

      <main className="px-5 pt-2 space-y-6">
        {/* Offline Storage Bar */}
        <section className="p-4 rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-mono-sm uppercase tracking-wider text-dark-secondary">
                Device Storage
              </p>
              <p className="font-headline text-headline-md text-dark-on-surface tabular-nums mt-0.5">
                {(totalMb / 1024).toFixed(2)} GB{' '}
                <span className="text-body-sm font-body text-dark-on-surface-variant">
                  / 2.00 GB
                </span>
              </p>
            </div>
            <span className="font-mono text-mono-sm px-2.5 py-1 rounded-full bg-dark-surface-container-high text-dark-primary tabular-nums">
              {downloadedCatalogTracks.length + localTracks.length} tracks
            </span>
          </div>

          <div className="h-2 rounded-full bg-dark-surface-container-lowest overflow-hidden">
            <div
              className="h-full rounded-full bg-dark-primary transition-[width] duration-300"
              style={{ width: `${Math.max(6, pct)}%` }}
            />
          </div>

          <div className="pt-2 border-t border-dark-outline-variant/30 flex items-center justify-between gap-3">
            <div>
              <p className="text-title-md text-dark-on-surface">Offline Mode</p>
              <p className="text-body-sm text-dark-on-surface-variant">
                Play only downloaded &amp; local tracks
              </p>
            </div>
            <SwitchControl
              checked={state.offlineMode}
              onChange={toggleOfflineMode}
              label="Toggle Offline Mode"
            />
          </div>
        </section>

        {/* Android App APK Download Card */}
        <section className="p-4 rounded-3xl bg-dark-surface-container border border-dark-secondary/35 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-title-md text-dark-on-surface">Dhun Music Android App</p>
            <p className="text-body-sm text-dark-on-surface-variant">
              Dhun-Music-v1.0.apk · 11.4 MB
            </p>
          </div>
          <a
            href="https://github.com/harshitmeena200515-cyber/dhun-music/releases/download/v1.0/Dhun-Music-v1.0.apk"
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-4 rounded-full bg-dark-secondary text-dark-on-secondary text-label-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Icon name="download" className="text-[18px]" />
            <span>Get APK</span>
          </a>
        </section>

        {/* Local MP3 Upload Card */}
        <section className="p-4 rounded-3xl bg-gradient-to-br from-dark-primary/18 to-dark-surface-container border border-dark-primary/35 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-headline text-title-lg text-dark-on-surface">
                Local MP3 &amp; Audio Import
              </p>
              <p className="text-body-sm text-dark-on-surface-variant mt-0.5">
                Import MP3, WAV, M4A, or FLAC files from your device. They save locally and run through Dhun&apos;s live 5-band Equalizer.
              </p>
            </div>
            <Icon name="audio_file" className="text-[28px] text-dark-primary shrink-0" />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-12 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
          >
            <Icon name="upload_file" className="text-[20px]" />
            <span>{importing ? 'Importing audio...' : 'Upload Local MP3'}</span>
          </button>
        </section>

        {/* Uploaded Local MP3 List */}
        {localTracks.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Your Local MP3s
              </h2>
              <button
                type="button"
                onClick={() => playQueue(localTracks.map((t) => t.id), false)}
                className="text-label-lg text-dark-primary cursor-pointer"
              >
                Play all
              </button>
            </div>
            <div className="space-y-2">
              {localTracks.map((track) => (
                <div
                  key={track.id}
                  className="flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container border border-dark-primary/30"
                >
                  <button
                    type="button"
                    onClick={() => playTrack(track, localTracks.map((t) => t.id))}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-xl bg-dark-primary/20 text-dark-primary flex items-center justify-center shrink-0">
                      <Icon name="music_note" className="text-[22px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-title-md text-dark-on-surface truncate">{track.title}</p>
                      <p className="text-body-sm text-dark-on-surface-variant truncate">
                        Local MP3 · {formatTime(track.durationSec)} · {track.sizeMb} MB
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteUploadedTrack(track.id)}
                    aria-label={`Delete ${track.title}`}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-error cursor-pointer"
                  >
                    <Icon name="delete_outline" className="text-[19px]" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Saved for Offline Tracks */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Saved for Offline
            </h2>
            {downloadedCatalogTracks.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  playQueue(downloadedCatalogTracks.map((t) => t.id), false)
                }
                className="text-label-lg text-dark-primary cursor-pointer"
              >
                Play all
              </button>
            )}
          </div>

          {downloadedCatalogTracks.length === 0 ? (
            <div className="p-5 rounded-2xl bg-dark-surface-container text-center text-body-sm text-dark-on-surface-variant">
              No catalog tracks downloaded yet. Open any song&apos;s menu or album to save offline.
            </div>
          ) : (
            <div className="space-y-2">
              {downloadedCatalogTracks.map((track) => (
                <div
                  key={track.id}
                  className="flex items-center gap-3 p-2.5 rounded-2xl bg-dark-surface-container/70"
                >
                  <button
                    type="button"
                    onClick={() =>
                      playTrack(
                        track,
                        downloadedCatalogTracks.map((t) => t.id),
                      )
                    }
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
                        {track.artistName} · {track.sizeMb} MB
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleDownloadTrack(track.id)}
                    aria-label={`Remove ${track.title} from offline`}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-dark-primary cursor-pointer"
                  >
                    <Icon name="download_done" className="text-[20px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openMoreOptions(track)}
                    aria-label={`More options for ${track.title}`}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-dark-on-surface-variant cursor-pointer"
                  >
                    <Icon name="more_vert" className="text-[18px]" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <MiniPlayerAndNav activeTab="library" />
    </div>
  );
};
