import React, { useEffect } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AddToMediaPlaylistSheet, MoreOptionsSheet, ToastBanner } from './components/SharedUI';
import { YouTubePlayerHost } from './components/YouTubePlayerHost';
import { DhunProvider, useDhun } from './context/DhunContext';
import { YouTubePlayerProvider } from './context/YouTubePlayerContext';
import {
  AlbumDetailsScreen,
  AlbumTrackListScreen,
  ArtistDiscographyScreen,
  ArtistProfileScreen,
  DownloadsScreen,
  LikedSongsScreen,
  PlaylistDetailsScreen,
} from './screens/CatalogScreens';
import {
  HomeBentoScreen,
  LibraryHubScreen,
  SearchScreen,
} from './screens/DiscoveryScreens';
import { LiveMediaScreen } from './screens/LiveMediaScreen';
import {
  LoginScreen,
  SignupScreen,
  SplashScreen,
  WelcomeScreen,
} from './screens/OnboardingScreens';
import {
  EqualizerPresetsScreen,
  EqualizerScreen,
  LyricsLiveScreen,
  LyricsScreen,
  NowPlayingScreen,
  SleepTimerScreen,
} from './screens/PlayerScreens';
import {
  AppSettingsScreen,
  AudioSettingsScreen,
  ContactSupportScreen,
  EditProfileScreen,
  FaqScreen,
  HelpSupportScreen,
  LanguageSelectionScreen,
  NotificationPrefsScreen,
  NotificationsScreen,
  PrivacySettingsScreen,
  SecuritySettingsScreen,
  ThemeSettingsScreen,
  UserProfileScreen,
} from './screens/ProfileSettingsScreens';

const DhunRouter: React.FC = () => {
  const { route } = useDhun();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [route.screen, route.params]);

  const renderScreen = () => {
    switch (route.screen) {
      case 'splash':
        return <SplashScreen />;
      case 'welcome':
        return <WelcomeScreen />;
      case 'login':
        return <LoginScreen />;
      case 'signup':
        return <SignupScreen />;
      case 'home':
        return <HomeBentoScreen />;
      case 'search':
        return <SearchScreen />;
      case 'library':
        return <LibraryHubScreen />;
      case 'profile':
        return <UserProfileScreen />;
      case 'now-playing':
        return <NowPlayingScreen />;
      case 'lyrics':
        return <LyricsScreen />;
      case 'lyrics-live':
        return <LyricsLiveScreen />;
      case 'equalizer':
        return <EqualizerScreen />;
      case 'equalizer-presets':
        return <EqualizerPresetsScreen />;
      case 'sleep-timer':
        return <SleepTimerScreen />;
      case 'album-details':
        return <AlbumDetailsScreen />;
      case 'album-track-list':
        return <AlbumTrackListScreen />;
      case 'artist-profile':
        return <ArtistProfileScreen />;
      case 'artist-discography':
        return <ArtistDiscographyScreen />;
      case 'playlist-details':
        return <PlaylistDetailsScreen />;
      case 'liked-songs':
        return <LikedSongsScreen />;
      case 'downloads':
        return <DownloadsScreen />;
      case 'edit-profile':
        return <EditProfileScreen />;
      case 'notifications':
        return <NotificationsScreen />;
      case 'notification-prefs':
        return <NotificationPrefsScreen />;
      case 'app-settings':
        return <AppSettingsScreen />;
      case 'audio-settings':
        return <AudioSettingsScreen />;
      case 'theme-settings':
        return <ThemeSettingsScreen />;
      case 'language-selection':
        return <LanguageSelectionScreen />;
      case 'privacy-settings':
        return <PrivacySettingsScreen />;
      case 'security-settings':
        return <SecuritySettingsScreen />;
      case 'help-support':
        return <HelpSupportScreen />;
      case 'faq':
        return <FaqScreen />;
      case 'contact-support':
        return <ContactSupportScreen />;
      case 'live-media':
        return <LiveMediaScreen />;
      default:
        return <HomeBentoScreen />;
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#090710] flex justify-center">
      <div className="w-full max-w-[390px] min-h-screen bg-dark-surface relative shadow-[0_0_60px_rgba(0,0,0,0.7)] border-x border-dark-outline-variant/30 overflow-x-hidden">
        {renderScreen()}
        <YouTubePlayerHost />
        <MoreOptionsSheet />
        <AddToMediaPlaylistSheet />
        <ToastBanner />
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <DhunProvider>
        <YouTubePlayerProvider>
          <DhunRouter />
        </YouTubePlayerProvider>
      </DhunProvider>
    </ErrorBoundary>
  );
}
