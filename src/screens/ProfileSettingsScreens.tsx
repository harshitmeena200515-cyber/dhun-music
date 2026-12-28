import React, { useState } from 'react';
import {
  ArtworkImg,
  Icon,
  MiniPlayerAndNav,
  ScreenHeader,
  SwitchControl,
} from '../components/SharedUI';
import { useDhun } from '../context/DhunContext';
import { getInitials } from '../data/catalog';
import type { AccentHighlight, AppLanguage, StreamingQuality, SurfaceStyle } from '../types';

export const UserProfileScreen: React.FC = () => {
  const {
    state,
    allPlaylists,
    navigate,
    authUser,
    cloudSyncStatus,
    resendVerificationEmail,
    refreshVerificationStatus,
  } = useDhun();
  const initials = getInitials(state.profile.name);
  const hoursMonth = Math.max(1, Math.round(state.listeningMinutesMonth / 60));
  const unreadCount = state.notifications.filter((n) => n.unread).length;

  return (
    <div className="min-h-screen bg-dark-surface pb-44">
      <header className="px-5 pt-6 pb-4 flex items-center justify-between">
        <h1 className="font-headline text-display-lg-mobile text-dark-on-surface">Profile</h1>
        <button
          type="button"
          onClick={() => navigate('edit-profile')}
          className="h-10 px-4 rounded-full bg-dark-surface-container-high border border-dark-outline-variant/60 text-label-lg text-dark-primary cursor-pointer"
        >
          Edit Profile
        </button>
      </header>

      <main className="px-5 space-y-6">
        {/* Listener Card */}
        <section className="p-5 rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 flex items-center gap-4">
          <div className="w-18 h-18 rounded-full bg-dark-primary text-dark-on-primary font-headline text-headline-lg-mobile font-bold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="font-headline text-headline-md text-dark-on-surface truncate">
                {state.profile.name}
              </h2>
            </div>
            <p className="font-mono text-mono-sm text-dark-secondary mt-0.5">
              {state.profile.handle} · {state.profile.isGuest ? 'Guest Session' : state.profile.planLabel}
            </p>
            <p className="text-body-sm text-dark-on-surface-variant mt-1 line-clamp-2">
              {state.profile.bio}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-dark-primary/15 text-dark-primary">
                {authUser
                  ? cloudSyncStatus === 'synced'
                    ? 'Cloud Synced (Firestore)'
                    : cloudSyncStatus === 'syncing'
                      ? 'Syncing Cloud...'
                      : 'Cloud Offline'
                  : 'Local Session'}
              </span>
              {authUser && !authUser.isAnonymous && (
                <span
                  className={`font-mono text-[10px] px-2 py-0.5 rounded-full ${
                    authUser.emailVerified
                      ? 'bg-dark-secondary/20 text-dark-secondary'
                      : 'bg-dark-error/20 text-dark-error'
                  }`}
                >
                  {authUser.emailVerified ? 'Verified Email' : 'Email Unverified'}
                </span>
              )}
            </div>
          </div>
        </section>

        {authUser && !authUser.isAnonymous && !authUser.emailVerified && (
          <section className="p-4 rounded-2xl bg-dark-surface-container border border-dark-error/40 space-y-2.5">
            <p className="text-label-lg text-dark-on-surface">
              Verify your email ({authUser.email})
            </p>
            <p className="text-body-sm text-dark-on-surface-variant">
              Open the Firebase verification link in your email inbox so fake/unverified accounts are blocked.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void resendVerificationEmail()}
                className="h-9 px-3.5 rounded-xl bg-dark-primary text-dark-on-primary text-label-sm font-semibold cursor-pointer"
              >
                Resend Link
              </button>
              <button
                type="button"
                onClick={() => void refreshVerificationStatus()}
                className="h-9 px-3.5 rounded-xl bg-dark-surface-container-high border border-dark-outline-variant/50 text-label-sm text-dark-on-surface cursor-pointer"
              >
                I&apos;ve Verified
              </button>
            </div>
          </section>
        )}

        {/* Stats Trio */}
        <section className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => navigate('liked-songs')}
            className="p-3.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35 text-center cursor-pointer"
          >
            <p className="font-mono text-title-lg text-dark-primary tabular-nums">
              {state.likedTrackIds.length}
            </p>
            <p className="text-label-sm text-dark-on-surface-variant mt-0.5">Liked</p>
          </button>
          <button
            type="button"
            onClick={() => navigate('library')}
            className="p-3.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35 text-center cursor-pointer"
          >
            <p className="font-mono text-title-lg text-dark-secondary tabular-nums">
              {allPlaylists.length}
            </p>
            <p className="text-label-sm text-dark-on-surface-variant mt-0.5">Playlists</p>
          </button>
          <div className="p-3.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35 text-center">
            <p className="font-mono text-title-lg text-dark-on-surface tabular-nums">
              {hoursMonth}h
            </p>
            <p className="text-label-sm text-dark-on-surface-variant mt-0.5">This Month</p>
          </div>
        </section>

        {/* Menu Links */}
        <section className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 divide-y divide-dark-outline-variant/30 overflow-hidden">
          <MenuRow
            icon="graphic_eq"
            title="Audio Settings"
            subtitle="Lossless FLAC, gapless, normalize & mono"
            onClick={() => navigate('audio-settings')}
          />
          <MenuRow
            icon="equalizer"
            title="Equalizer & Sound Presets"
            subtitle={state.audio.eqEnabled ? '5-band DSP active' : 'Bypassed'}
            onClick={() => navigate('equalizer-presets')}
          />
          <MenuRow
            icon="settings"
            title="App Settings"
            subtitle="Theme, languages, privacy, security & cache"
            onClick={() => navigate('app-settings')}
          />
          <MenuRow
            icon="notifications"
            title="Notifications"
            subtitle={unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up'}
            badge={unreadCount > 0 ? String(unreadCount) : undefined}
            onClick={() => navigate('notifications')}
          />
          <MenuRow
            icon="help_outline"
            title="Help & Support"
            subtitle="FAQ, audio troubleshooting & tickets"
            onClick={() => navigate('help-support')}
          />
          <a
            href="https://github.com/harshitmeena200515-cyber/dhun-music/releases/download/v1.0/Dhun-Music-v1.0.apk"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full p-4 flex items-center gap-3.5 text-left hover:bg-dark-surface-container-high transition"
          >
            <div className="w-10 h-10 rounded-xl bg-dark-primary/15 text-dark-primary flex items-center justify-center shrink-0">
              <Icon name="android" className="text-[20px]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-title-md text-dark-on-surface">Download Android App (APK)</p>
              <p className="text-body-sm text-dark-on-surface-variant truncate">
                Dhun-Music-v1.0.apk · 11.4 MB
              </p>
            </div>
            <Icon name="download" className="text-[20px] text-dark-primary" />
          </a>
        </section>
      </main>

      <MiniPlayerAndNav activeTab="profile" />
    </div>
  );
};

const MOOD_CHOICES = [
  'Indian Indie',
  'Classical Fusion',
  'Monsoon Lo-Fi',
  'Ghazal',
  'Ambient Synth',
  'Acoustic Unplugged',
];

export const EditProfileScreen: React.FC = () => {
  const { state, updateProfile, goBack } = useDhun();
  const [name, setName] = useState(state.profile.name);
  const [handle, setHandle] = useState(state.profile.handle);
  const [bio, setBio] = useState(state.profile.bio);
  const [moods, setMoods] = useState<string[]>(state.profile.moods);

  const toggleMood = (mood: string) => {
    setMoods((prev) =>
      prev.includes(mood) ? prev.filter((m) => m !== mood) : [...prev, mood],
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      name: name.trim() || state.profile.name,
      handle: handle.trim() || state.profile.handle,
      bio: bio.trim(),
      moods,
    });
    goBack('profile');
  };

  return (
    <div className="min-h-screen bg-dark-surface pb-10">
      <ScreenHeader title="Edit Profile" backFallback="profile" />

      <form onSubmit={handleSave} className="px-5 pt-2 space-y-5">
        <div className="flex flex-col items-center py-2">
          <div className="w-22 h-22 rounded-full bg-dark-primary text-dark-on-primary font-headline text-display-lg-mobile font-bold flex items-center justify-center shadow-lg">
            {getInitials(name || state.profile.name)}
          </div>
          <p className="mt-2 font-mono text-mono-sm text-dark-on-surface-variant">
            Member since {state.profile.memberSince}
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="prof-name" className="text-label-lg text-dark-on-surface-variant block">
            Display Name
          </label>
          <input
            id="prof-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-12 px-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="prof-handle" className="text-label-lg text-dark-on-surface-variant block">
            Listener Handle
          </label>
          <input
            id="prof-handle"
            type="text"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            className="w-full h-12 px-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 font-mono text-body-md text-dark-on-surface"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="prof-bio" className="text-label-lg text-dark-on-surface-variant block">
            Bio
          </label>
          <textarea
            id="prof-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full p-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface resize-none"
          />
        </div>

        <div className="space-y-2">
          <p className="text-label-lg text-dark-on-surface-variant">Preferred Moods</p>
          <div className="flex flex-wrap gap-2">
            {MOOD_CHOICES.map((mood) => {
              const active = moods.includes(mood);
              return (
                <button
                  key={mood}
                  type="button"
                  onClick={() => toggleMood(mood)}
                  className={`px-3.5 py-2 rounded-full text-label-sm border transition cursor-pointer ${
                    active
                      ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                      : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant/50'
                  }`}
                >
                  {mood}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          className="w-full h-12 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold cursor-pointer"
        >
          Save Profile
        </button>
      </form>
    </div>
  );
};

export const NotificationsScreen: React.FC = () => {
  const { state, markAllNotificationsRead, markNotificationRead, navigate } = useDhun();

  return (
    <div className="min-h-screen bg-dark-surface pb-10">
      <ScreenHeader
        title="Notifications"
        backFallback="profile"
        rightSlot={
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="text-label-sm text-dark-primary hover:underline px-2 cursor-pointer"
          >
            Mark read
          </button>
        }
      />

      <main className="px-5 pt-2 space-y-4">
        <button
          type="button"
          onClick={() => navigate('notification-prefs')}
          className="w-full p-3.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 flex items-center justify-between text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <Icon name="tune" className="text-[20px] text-dark-primary" />
            <div>
              <p className="text-title-md text-dark-on-surface">Alerts &amp; Push Preferences</p>
              <p className="text-body-sm text-dark-on-surface-variant">
                Configure quiet hours &amp; artist alerts
              </p>
            </div>
          </div>
          <Icon name="chevron_right" className="text-[20px] text-dark-outline" />
        </button>

        <div className="space-y-2.5">
          {state.notifications.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                markNotificationRead(item.id);
                navigate(item.targetRoute.screen, item.targetRoute.params);
              }}
              className={`w-full p-3.5 rounded-2xl border flex items-center gap-3 text-left transition cursor-pointer ${
                item.unread
                  ? 'bg-dark-surface-container-high border-dark-primary/45'
                  : 'bg-dark-surface-container border-dark-outline-variant/35'
              }`}
            >
              <ArtworkImg
                src={item.artwork}
                alt={item.title}
                className={`w-13 h-13 shrink-0 ${item.roundAvatar ? 'rounded-full' : 'rounded-xl'}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-mono-sm uppercase ${
                      item.tagAccent === 'secondary'
                        ? 'text-dark-secondary'
                        : item.tagAccent === 'primary'
                          ? 'text-dark-primary'
                          : 'text-dark-on-surface-variant'
                    }`}
                  >
                    {item.tag}
                  </span>
                  <span className="font-mono text-mono-sm text-dark-outline">{item.timeAgo}</span>
                </div>
                <p className="text-title-md text-dark-on-surface truncate mt-0.5">{item.title}</p>
                <p className="text-body-sm text-dark-on-surface-variant truncate">
                  {item.subtitle}
                </p>
              </div>
              {item.unread && (
                <span className="w-2.5 h-2.5 rounded-full bg-dark-secondary shrink-0" />
              )}
            </button>
          ))}
        </div>
      </main>
    </div>
  );
};

export const NotificationPrefsScreen: React.FC = () => {
  const { state, toggleNotificationPref } = useDhun();
  const prefs = state.notificationPrefs;

  return (
    <div className="min-h-screen bg-dark-surface pb-10">
      <ScreenHeader title="Notification Alerts" backFallback="notifications" />

      <main className="px-5 pt-2 space-y-3">
        <div className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 divide-y divide-dark-outline-variant/30">
          <ToggleRow
            title="New Artist Releases"
            subtitle="Alerts when followed artists drop singles or albums"
            checked={prefs.newReleases}
            onChange={() => toggleNotificationPref('newReleases')}
          />
          <ToggleRow
            title="Curated Soundscape Drops"
            subtitle="Weekly editorial playlists & Monsoon Analog refreshes"
            checked={prefs.curatedDrops}
            onChange={() => toggleNotificationPref('curatedDrops')}
          />
          <ToggleRow
            title="Playlist Collaborations"
            subtitle="When shared mixes receive new tracks"
            checked={prefs.collaborations}
            onChange={() => toggleNotificationPref('collaborations')}
          />
          <ToggleRow
            title="Offline Download Sync"
            subtitle="Notify when lossless albums finish saving"
            checked={prefs.offlineSync}
            onChange={() => toggleNotificationPref('offlineSync')}
          />
          <ToggleRow
            title="Quiet Hours (22:30 – 07:30)"
            subtitle="Silence non-essential push banners overnight"
            checked={prefs.quietHours}
            onChange={() => toggleNotificationPref('quietHours')}
          />
        </div>
      </main>
    </div>
  );
};

export const AppSettingsScreen: React.FC = () => {
  const { state, setThemeSettings, setAppFlag, clearAudioCache, navigate } = useDhun();

  return (
    <div className="min-h-screen bg-dark-surface pb-12">
      <ScreenHeader title="App Settings" backFallback="profile" />

      <main className="px-5 pt-2 space-y-5">
        <section className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 divide-y divide-dark-outline-variant/30 overflow-hidden">
          <MenuRow
            icon="graphic_eq"
            title="Audio Quality & Playback"
            subtitle={`Current: ${state.audio.quality === 'lossless' ? 'Hi-Res Lossless' : state.audio.quality === 'high' ? 'High 320 kbps' : 'Data Saver'}`}
            onClick={() => navigate('audio-settings')}
          />
          <MenuRow
            icon="palette"
            title="Theme & Surface"
            subtitle={`${state.theme.surface === 'amoled' ? 'AMOLED Deep' : 'Obsidian Plum'} · ${state.theme.accent === 'rose' ? 'Rose Pink' : 'Violet'}`}
            onClick={() => navigate('theme-settings')}
          />
          <MenuRow
            icon="translate"
            title="Languages"
            subtitle={`App: ${state.app.appLanguage.toUpperCase()} · ${state.app.musicLanguages.length} music languages`}
            onClick={() => navigate('language-selection')}
          />
          <MenuRow
            icon="notifications_active"
            title="Notification Preferences"
            subtitle="Artist alerts & quiet hours"
            onClick={() => navigate('notification-prefs')}
          />
          <MenuRow
            icon="visibility_off"
            title="Privacy Settings"
            subtitle="Private session, playlists & history"
            onClick={() => navigate('privacy-settings')}
          />
          <MenuRow
            icon="shield"
            title="Security & Devices"
            subtitle="2FA, biometric lock & active sessions"
            onClick={() => navigate('security-settings')}
          />
          <a
            href="https://github.com/harshitmeena200515-cyber/dhun-music/releases/download/v1.0/Dhun-Music-v1.0.apk"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full p-4 flex items-center gap-3.5 text-left hover:bg-dark-surface-container-high transition"
          >
            <div className="w-10 h-10 rounded-xl bg-dark-primary/15 text-dark-primary flex items-center justify-center shrink-0">
              <Icon name="android" className="text-[20px]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-title-md text-dark-on-surface">Install Android APK (v1.0)</p>
              <p className="text-body-sm text-dark-on-surface-variant truncate">
                Direct download · Dhun-Music-v1.0.apk
              </p>
            </div>
            <Icon name="download" className="text-[20px] text-dark-primary" />
          </a>
        </section>

        <section className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 divide-y divide-dark-outline-variant/30">
          <ToggleRow
            title="Lite UI Mode"
            subtitle="Reduce motion & heavy visual transitions"
            checked={state.theme.liteUi}
            onChange={() => setThemeSettings({ liteUi: !state.theme.liteUi })}
          />
          <ToggleRow
            title="Wi-Fi Only Downloads"
            subtitle="Save cellular data when syncing lossless tracks"
            checked={state.app.wifiOnlyDownloads}
            onChange={() => setAppFlag('wifiOnlyDownloads')}
          />
          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-title-md text-dark-on-surface">Audio Cache</p>
              <p className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                {state.app.cacheMb} MB cached locally
              </p>
            </div>
            <button
              type="button"
              onClick={clearAudioCache}
              disabled={state.app.cacheMb === 0}
              className="h-9 px-4 rounded-full bg-dark-surface-container-high border border-dark-outline-variant/60 text-label-sm text-dark-primary disabled:opacity-40 cursor-pointer"
            >
              Clear Cache
            </button>
          </div>
        </section>

        <section className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 overflow-hidden">
          <MenuRow
            icon="help_outline"
            title="Help & Support"
            subtitle="FAQ and contact our studio team"
            onClick={() => navigate('help-support')}
          />
        </section>
      </main>
    </div>
  );
};

const QUALITY_OPTIONS: {
  id: StreamingQuality;
  title: string;
  spec: string;
  desc: string;
}[] = [
  {
    id: 'data-saver',
    title: 'Data Saver',
    spec: '96 kbps AAC',
    desc: 'Light mobile streaming with minimal data use',
  },
  {
    id: 'high',
    title: 'High Quality',
    spec: '320 kbps AAC',
    desc: 'Crisp everyday listening for wireless headphones',
  },
  {
    id: 'lossless',
    title: 'Hi-Res Lossless',
    spec: '24-bit / 96 kHz FLAC',
    desc: 'Studio-master acoustic detail & wide dynamic range',
  },
];

export const AudioSettingsScreen: React.FC = () => {
  const { state, setStreamingQuality, toggleAudioFlag, navigate } = useDhun();

  return (
    <div className="min-h-screen bg-dark-surface pb-12">
      <ScreenHeader title="Audio Settings" backFallback="app-settings" />

      <main className="px-5 pt-2 space-y-6">
        <section className="space-y-2.5">
          <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Streaming Quality
          </p>
          {QUALITY_OPTIONS.map((opt) => {
            const active = state.audio.quality === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStreamingQuality(opt.id)}
                className={`w-full p-4 rounded-2xl border text-left flex items-start justify-between gap-3 transition cursor-pointer ${
                  active
                    ? 'bg-dark-surface-container-high border-dark-primary'
                    : 'bg-dark-surface-container border-dark-outline-variant/40'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-title-md text-dark-on-surface">{opt.title}</p>
                    <span className="font-mono text-mono-sm text-dark-secondary">{opt.spec}</span>
                  </div>
                  <p className="text-body-sm text-dark-on-surface-variant mt-0.5">{opt.desc}</p>
                </div>
                <Icon
                  name={active ? 'radio_button_checked' : 'radio_button_unchecked'}
                  className={`text-[22px] shrink-0 ${active ? 'text-dark-primary' : 'text-dark-outline'}`}
                />
              </button>
            );
          })}
        </section>

        <section className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 divide-y divide-dark-outline-variant/30">
          <ToggleRow
            title="Gapless Playback"
            subtitle="Seamless transitions between live album tracks"
            checked={state.audio.gapless}
            onChange={() => toggleAudioFlag('gapless')}
          />
          <ToggleRow
            title="Normalize Volume"
            subtitle="Balanced loudness via Web Audio compressor"
            checked={state.audio.normalizeVolume}
            onChange={() => toggleAudioFlag('normalizeVolume')}
          />
          <ToggleRow
            title="Mono Audio"
            subtitle="Combine left & right channels into one balanced feed"
            checked={state.audio.monoAudio}
            onChange={() => toggleAudioFlag('monoAudio')}
          />
        </section>

        <button
          type="button"
          onClick={() => navigate('equalizer')}
          className="w-full h-12 rounded-full bg-dark-surface-container-high border border-dark-primary/50 text-label-lg text-dark-primary flex items-center justify-center gap-2 cursor-pointer"
        >
          <Icon name="equalizer" className="text-[20px]" />
          <span>Open Live 5-Band Equalizer</span>
        </button>
      </main>
    </div>
  );
};

export const ThemeSettingsScreen: React.FC = () => {
  const { state, setThemeSettings, showToast, goBack } = useDhun();
  const [surface, setSurface] = useState<SurfaceStyle>(state.theme.surface);
  const [accent, setAccent] = useState<AccentHighlight>(state.theme.accent);
  const [liteUi, setLiteUi] = useState<boolean>(state.theme.liteUi);

  const previewUpdate = (patch: Partial<{ surface: SurfaceStyle; accent: AccentHighlight; liteUi: boolean }>) => {
    if (patch.surface) setSurface(patch.surface);
    if (patch.accent) setAccent(patch.accent);
    if (typeof patch.liteUi === 'boolean') setLiteUi(patch.liteUi);
    setThemeSettings(patch);
  };

  return (
    <div className="min-h-screen bg-dark-surface pb-28">
      <ScreenHeader title="Theme Settings" backFallback="app-settings" />

      <main className="px-5 pt-2 space-y-6">
        <section className="space-y-3">
          <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Surface Palette
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => previewUpdate({ surface: 'obsidian' })}
              className={`p-4 rounded-3xl border text-left transition cursor-pointer ${
                surface === 'obsidian'
                  ? 'border-dark-primary bg-dark-surface-container-high'
                  : 'border-dark-outline-variant/40 bg-dark-surface-container'
              }`}
            >
              <div className="w-full h-14 rounded-2xl bg-[#15121E] border border-[#494454] mb-3 flex items-center justify-center">
                <span className="w-5 h-5 rounded-full bg-[#D0BCFF]" />
              </div>
              <p className="text-title-md text-dark-on-surface">Obsidian Plum</p>
              <p className="text-body-sm text-dark-on-surface-variant">Warm nocturnal slate</p>
            </button>

            <button
              type="button"
              onClick={() => previewUpdate({ surface: 'amoled' })}
              className={`p-4 rounded-3xl border text-left transition cursor-pointer ${
                surface === 'amoled'
                  ? 'border-dark-primary bg-dark-surface-container-high'
                  : 'border-dark-outline-variant/40 bg-dark-surface-container'
              }`}
            >
              <div className="w-full h-14 rounded-2xl bg-[#050408] border border-[#342E40] mb-3 flex items-center justify-center">
                <span className="w-5 h-5 rounded-full bg-[#FFAFD3]" />
              </div>
              <p className="text-title-md text-dark-on-surface">AMOLED Deep</p>
              <p className="text-body-sm text-dark-on-surface-variant">True pitch OLED black</p>
            </button>
          </div>
        </section>

        <section className="space-y-3">
          <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Accent Highlight
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => previewUpdate({ accent: 'violet' })}
              className={`p-4 rounded-2xl border flex items-center gap-3 transition cursor-pointer ${
                accent === 'violet'
                  ? 'border-dark-primary bg-dark-surface-container-high'
                  : 'border-dark-outline-variant/40 bg-dark-surface-container'
              }`}
            >
              <span className="w-7 h-7 rounded-full bg-[#D0BCFF] shrink-0" />
              <div className="text-left">
                <p className="text-title-md text-dark-on-surface">Violet</p>
                <p className="font-mono text-mono-sm text-dark-outline">#D0BCFF</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => previewUpdate({ accent: 'rose' })}
              className={`p-4 rounded-2xl border flex items-center gap-3 transition cursor-pointer ${
                accent === 'rose'
                  ? 'border-dark-primary bg-dark-surface-container-high'
                  : 'border-dark-outline-variant/40 bg-dark-surface-container'
              }`}
            >
              <span className="w-7 h-7 rounded-full bg-[#FFAFD3] shrink-0" />
              <div className="text-left">
                <p className="text-title-md text-dark-on-surface">Rose Pink</p>
                <p className="font-mono text-mono-sm text-dark-outline">#FFAFD3</p>
              </div>
            </button>
          </div>
        </section>

        <section className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40">
          <ToggleRow
            title="Lightweight Effects"
            subtitle="Disable transition animations for snappier battery life"
            checked={liteUi}
            onChange={() => previewUpdate({ liteUi: !liteUi })}
          />
        </section>
      </main>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] px-5 py-4 bg-dark-surface/95 backdrop-blur-md border-t border-dark-outline-variant/40">
        <button
          type="button"
          onClick={() => {
            showToast('Theme saved');
            goBack('app-settings');
          }}
          className="w-full h-12 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold cursor-pointer"
        >
          Save Theme
        </button>
      </div>
    </div>
  );
};

const APP_LANGUAGES: { id: AppLanguage; label: string; sub: string }[] = [
  { id: 'en', label: 'English', sub: 'Default editorial interface' },
  { id: 'hi', label: 'हिन्दी · Hindi', sub: 'Devanagari song & lyric labels' },
  { id: 'hinglish', label: 'Hinglish', sub: 'Bilingual Roman Hindi + English' },
];

const MUSIC_LANGUAGES = [
  'हिन्दी · Hindi',
  'English',
  'ਪੰਜਾਬੀ · Punjabi',
  'தமிழ் · Tamil',
  'বাংলা · Bengali',
  'मराठी · Marathi',
  'اردو · Urdu',
];

export const LanguageSelectionScreen: React.FC = () => {
  const { state, setLanguages, goBack } = useDhun();
  const [appLang, setAppLang] = useState<AppLanguage>(state.app.appLanguage);
  const [musicLangs, setMusicLangs] = useState<string[]>(state.app.musicLanguages);

  const toggleMusicLang = (lang: string) => {
    setMusicLangs((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang],
    );
  };

  return (
    <div className="min-h-screen bg-dark-surface pb-28">
      <ScreenHeader title="Languages" backFallback="app-settings" />

      <main className="px-5 pt-2 space-y-6">
        <section className="space-y-2.5">
          <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            App Language
          </p>
          {APP_LANGUAGES.map((lang) => {
            const active = appLang === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => setAppLang(lang.id)}
                className={`w-full p-4 rounded-2xl border flex items-center justify-between text-left cursor-pointer ${
                  active
                    ? 'bg-dark-surface-container-high border-dark-primary'
                    : 'bg-dark-surface-container border-dark-outline-variant/40'
                }`}
              >
                <div>
                  <p className="text-title-md text-dark-on-surface">{lang.label}</p>
                  <p className="text-body-sm text-dark-on-surface-variant">{lang.sub}</p>
                </div>
                <Icon
                  name={active ? 'radio_button_checked' : 'radio_button_unchecked'}
                  className={`text-[22px] ${active ? 'text-dark-primary' : 'text-dark-outline'}`}
                />
              </button>
            );
          })}
        </section>

        <section className="space-y-2.5">
          <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Music Discovery Languages
          </p>
          <div className="flex flex-wrap gap-2">
            {MUSIC_LANGUAGES.map((lang) => {
              const active = musicLangs.includes(lang);
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => toggleMusicLang(lang)}
                  className={`px-3.5 py-2 rounded-full text-label-lg border transition cursor-pointer ${
                    active
                      ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                      : 'bg-dark-surface-container text-dark-on-surface border-dark-outline-variant/50'
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
        </section>
      </main>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] px-5 py-4 bg-dark-surface/95 backdrop-blur-md border-t border-dark-outline-variant/40">
        <button
          type="button"
          onClick={() => {
            setLanguages(appLang, musicLangs);
            goBack('app-settings');
          }}
          className="w-full h-12 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold cursor-pointer"
        >
          Apply Languages
        </button>
      </div>
    </div>
  );
};

export const PrivacySettingsScreen: React.FC = () => {
  const { state, togglePrivacyFlag, clearSearchHistory, showToast } = useDhun();

  return (
    <div className="min-h-screen bg-dark-surface pb-12">
      <ScreenHeader title="Privacy Settings" backFallback="app-settings" />

      <main className="px-5 pt-2 space-y-5">
        <section className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 divide-y divide-dark-outline-variant/30">
          <ToggleRow
            title="Private Session"
            subtitle="Pause listening history & recently played updates"
            checked={state.privacy.privateSession}
            onChange={() => togglePrivacyFlag('privateSession')}
          />
          <ToggleRow
            title="Public Playlists"
            subtitle="Allow newly created playlists to appear on your profile"
            checked={state.privacy.publicPlaylists}
            onChange={() => togglePrivacyFlag('publicPlaylists')}
          />
          <ToggleRow
            title="Taste Personalization"
            subtitle="Refine Daily Soundscapes from local playback patterns"
            checked={state.privacy.tastePersonalization}
            onChange={() => togglePrivacyFlag('tastePersonalization')}
          />
        </section>

        <section className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 divide-y divide-dark-outline-variant/30">
          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-title-md text-dark-on-surface">Search History</p>
              <p className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                {state.searchHistoryCount} recent entries stored locally
              </p>
            </div>
            <button
              type="button"
              onClick={clearSearchHistory}
              disabled={state.searchHistoryCount === 0}
              className="h-9 px-4 rounded-full bg-dark-surface-container-high border border-dark-outline-variant/60 text-label-sm text-dark-primary disabled:opacity-40 cursor-pointer"
            >
              Clear
            </button>
          </div>
          <MenuRow
            icon="download"
            title="Request Account Data"
            subtitle="Export a copy of your local playlists & listening stats"
            onClick={() => showToast('Account data export prepared for download')}
          />
        </section>
      </main>
    </div>
  );
};

export const SecuritySettingsScreen: React.FC = () => {
  const { state, toggleSecurityFlag, signOutAllDevices, showToast } = useDhun();

  return (
    <div className="min-h-screen bg-dark-surface pb-12">
      <ScreenHeader title="Security Settings" backFallback="app-settings" />

      <main className="px-5 pt-2 space-y-5">
        <section className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 divide-y divide-dark-outline-variant/30">
          <ToggleRow
            title="Two-Factor Authentication"
            subtitle="Require verification code on new sign-ins"
            checked={state.security.twoFactor}
            onChange={() => toggleSecurityFlag('twoFactor')}
          />
          <ToggleRow
            title="Biometric App Lock"
            subtitle="Unlock Dhun with device fingerprint or face ID"
            checked={state.security.biometricLock}
            onChange={() => toggleSecurityFlag('biometricLock')}
          />
          <MenuRow
            icon="lock_reset"
            title="Change Password"
            subtitle="Update your account sign-in credentials"
            onClick={() => showToast('Password update link sent to your email')}
          />
        </section>

        <section className="space-y-2.5">
          <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Active Devices
          </p>
          <div className="rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 divide-y divide-dark-outline-variant/30">
            <div className="p-4 flex items-center gap-3">
              <Icon name="smartphone" className="text-[22px] text-dark-primary" />
              <div className="flex-1 min-w-0">
                <p className="text-title-md text-dark-on-surface">This Browser · Dhun Mobile</p>
                <p className="text-body-sm text-dark-secondary">Active now · Hi-Res Audio</p>
              </div>
            </div>
            <div className="p-4 flex items-center gap-3">
              <Icon name="headphones" className="text-[22px] text-dark-on-surface-variant" />
              <div className="flex-1 min-w-0">
                <p className="text-title-md text-dark-on-surface">Living Room DAC</p>
                <p className="text-body-sm text-dark-on-surface-variant">Last played 2 days ago</p>
              </div>
            </div>
          </div>
        </section>

        <button
          type="button"
          onClick={signOutAllDevices}
          className="w-full h-12 rounded-full bg-dark-error-container text-dark-on-error-container text-label-lg font-semibold cursor-pointer"
        >
          Sign Out All Devices
        </button>
      </main>
    </div>
  );
};

const FAQ_ITEMS = [
  {
    category: 'Audio',
    q: 'How do I upload and play my own local MP3 files?',
    a: 'Open Library → Downloads and tap "Upload Local MP3". Selected MP3, WAV, M4A, or FLAC files save locally in your browser and play directly through Dhun’s 5-band Equalizer and Sleep Timer.',
  },
  {
    category: 'Audio',
    q: 'Does the 5-band Equalizer affect audio in real time?',
    a: 'Yes. Every slider (60 Hz to 14 kHz) and Sound Preset updates a live Web Audio API BiquadFilter chain instantaneously while tracks play.',
  },
  {
    category: 'Offline',
    q: 'Where are my liked songs, playlists, and settings saved?',
    a: 'All your playlists, liked tracks, theme choices, and EQ presets are saved locally in your browser storage for instant access with no account required.',
  },
  {
    category: 'Account',
    q: 'Can I switch between Obsidian Plum and true AMOLED black?',
    a: 'Yes! Go to Profile → App Settings → Theme & Surface to toggle Obsidian Plum or AMOLED Deep along with Violet or Rose Pink accents.',
  },
  {
    category: 'Offline',
    q: 'How does the Sleep Timer stop music?',
    a: 'When the countdown reaches its final 5 seconds, Dhun gently fades down the master gain before pausing playback automatically.',
  },
];

export const HelpSupportScreen: React.FC = () => {
  const { navigate } = useDhun();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-dark-surface pb-12">
      <ScreenHeader title="Help & Support" backFallback="profile" />

      <main className="px-5 pt-2 space-y-6">
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
              Common Questions
            </p>
            <button
              type="button"
              onClick={() => navigate('faq')}
              className="text-label-lg text-dark-primary hover:underline cursor-pointer"
            >
              Full FAQ
            </button>
          </div>

          <div className="space-y-2">
            {FAQ_ITEMS.slice(0, 3).map((item, idx) => {
              const open = openIdx === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenIdx(open ? null : idx)}
                    className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <span className="text-title-md text-dark-on-surface">{item.q}</span>
                    <Icon
                      name={open ? 'expand_less' : 'expand_more'}
                      className="text-[22px] text-dark-primary shrink-0"
                    />
                  </button>
                  {open && (
                    <div className="px-4 pb-4 text-body-sm text-dark-on-surface-variant leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="p-5 rounded-3xl bg-gradient-to-br from-dark-primary/18 to-dark-surface-container border border-dark-primary/35 space-y-3">
          <h2 className="font-headline text-headline-md text-dark-on-surface">
            Still Need Help?
          </h2>
          <p className="text-body-sm text-dark-on-surface-variant">
            Reach our audio support team for playback troubleshooting, lossless gear tips, or feedback.
          </p>
          <button
            type="button"
            onClick={() => navigate('contact-support')}
            className="w-full h-12 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold cursor-pointer"
          >
            Contact Support
          </button>
        </section>
      </main>
    </div>
  );
};

export const FaqScreen: React.FC = () => {
  const { navigate } = useDhun();
  const [cat, setCat] = useState<'All' | 'Audio' | 'Offline' | 'Account'>('All');
  const [openQ, setOpenQ] = useState<string | null>(FAQ_ITEMS[0].q);

  const visible = cat === 'All' ? FAQ_ITEMS : FAQ_ITEMS.filter((i) => i.category === cat);

  return (
    <div className="min-h-screen bg-dark-surface pb-12">
      <ScreenHeader title="FAQ" backFallback="help-support" />

      <main className="px-5 pt-2 space-y-5">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {(['All', 'Audio', 'Offline', 'Account'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`px-4 py-2 rounded-full text-label-lg border transition cursor-pointer ${
                cat === c
                  ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                  : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant/50'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {visible.map((item) => {
            const open = openQ === item.q;
            return (
              <div
                key={item.q}
                className="rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenQ(open ? null : item.q)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div>
                    <span className="font-mono text-mono-sm text-dark-secondary uppercase">
                      {item.category}
                    </span>
                    <p className="text-title-md text-dark-on-surface mt-0.5">{item.q}</p>
                  </div>
                  <Icon
                    name={open ? 'expand_less' : 'expand_more'}
                    className="text-[22px] text-dark-primary shrink-0"
                  />
                </button>
                {open && (
                  <div className="px-4 pb-4 text-body-sm text-dark-on-surface-variant leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => navigate('contact-support')}
          className="w-full h-12 rounded-full bg-dark-surface-container-high border border-dark-primary/50 text-label-lg text-dark-primary cursor-pointer"
        >
          Contact Support Team
        </button>
      </main>
    </div>
  );
};

const SUPPORT_TOPICS = ['Audio & EQ', 'Local MP3 Import', 'Offline Downloads', 'Account & Theme'];

export const ContactSupportScreen: React.FC = () => {
  const { state, submitSupportTicket } = useDhun();
  const [topic, setTopic] = useState(SUPPORT_TOPICS[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    const id = submitSupportTicket(topic, subject.trim(), message.trim(), includeDiagnostics);
    setSubmittedId(id);
    setSubject('');
    setMessage('');
  };

  return (
    <div className="min-h-screen bg-dark-surface pb-12">
      <ScreenHeader title="Contact Support" backFallback="help-support" />

      <main className="px-5 pt-2 space-y-5">
        {submittedId && (
          <div className="p-4 rounded-2xl bg-dark-primary/15 border border-dark-primary/50 flex items-start gap-3">
            <Icon name="check_circle" filled className="text-[22px] text-dark-primary shrink-0" />
            <div>
              <p className="text-title-md text-dark-on-surface">
                Ticket #{submittedId} Received
              </p>
              <p className="text-body-sm text-dark-on-surface-variant mt-0.5">
                Saved in your local support history. Our audio team will reply to {state.profile.email}.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <p className="text-label-lg text-dark-on-surface-variant">Topic</p>
            <div className="flex flex-wrap gap-2">
              {SUPPORT_TOPICS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopic(t)}
                  className={`px-3.5 py-2 rounded-full text-label-sm border transition cursor-pointer ${
                    topic === t
                      ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                      : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant/50'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sup-sub" className="text-label-lg text-dark-on-surface-variant block">
              Subject
            </label>
            <input
              id="sup-sub"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of your question"
              className="w-full h-12 px-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sup-msg" className="text-label-lg text-dark-on-surface-variant block">
              Details
            </label>
            <textarea
              id="sup-msg"
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us what happened or what you'd like help with..."
              className="w-full p-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline resize-none"
            />
          </div>

          <label className="flex items-center gap-3 p-3.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDiagnostics}
              onChange={(e) => setIncludeDiagnostics(e.target.checked)}
              className="w-5 h-5 accent-[var(--dhun-primary)]"
            />
            <span className="text-body-sm text-dark-on-surface">
              Include audio format &amp; EQ curve diagnostics
            </span>
          </label>

          <button
            type="submit"
            className="w-full h-12 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold cursor-pointer"
          >
            Submit Support Request
          </button>
        </form>

        {state.tickets.length > 0 && (
          <section className="space-y-2 pt-2">
            <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
              Recent Tickets
            </p>
            {state.tickets.slice(0, 3).map((t) => (
              <div
                key={t.id}
                className="p-3.5 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/35"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-sm text-dark-primary">#{t.id}</span>
                  <span className="font-mono text-mono-sm text-dark-secondary">{t.topic}</span>
                </div>
                <p className="text-title-md text-dark-on-surface mt-1">{t.subject}</p>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
};

const MenuRow: React.FC<{
  icon: string;
  title: string;
  subtitle: string;
  badge?: string;
  onClick: () => void;
}> = ({ icon, title, subtitle, badge, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full p-4 flex items-center gap-3.5 text-left hover:bg-dark-surface-container-high/70 transition cursor-pointer"
  >
    <div className="w-10 h-10 rounded-xl bg-dark-surface-container-high flex items-center justify-center text-dark-primary shrink-0">
      <Icon name={icon} className="text-[20px]" />
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-title-md text-dark-on-surface truncate">{title}</p>
      <p className="text-body-sm text-dark-on-surface-variant truncate">{subtitle}</p>
    </div>
    {badge && (
      <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-dark-secondary text-dark-on-secondary">
        {badge}
      </span>
    )}
    <Icon name="chevron_right" className="text-[20px] text-dark-outline shrink-0" />
  </button>
);

const ToggleRow: React.FC<{
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: () => void;
}> = ({ title, subtitle, checked, onChange }) => (
  <div className="p-4 flex items-center justify-between gap-3">
    <div className="min-w-0 flex-1">
      <p className="text-title-md text-dark-on-surface">{title}</p>
      <p className="text-body-sm text-dark-on-surface-variant">{subtitle}</p>
    </div>
    <SwitchControl checked={checked} onChange={onChange} label={title} />
  </div>
);
