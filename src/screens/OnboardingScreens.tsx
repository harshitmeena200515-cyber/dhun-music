import React, { useEffect, useState } from 'react';
import { ArtworkImg, Icon } from '../components/SharedUI';
import { useDhun } from '../context/DhunContext';
import { ARTWORK } from '../data/catalog';

export const SplashScreen: React.FC = () => {
  const { replaceRoute, authUser, authReady, hasSavedSession } = useDhun();

  const shouldEnterHome = Boolean(authUser) || hasSavedSession;

  useEffect(() => {
    // Keep returning logged-in / guest users signed in automatically instead of sending them back to Welcome.
    const delayMs = authReady ? 650 : 1850;
    const timer = window.setTimeout(() => {
      replaceRoute(shouldEnterHome ? 'home' : 'welcome');
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [replaceRoute, authReady, shouldEnterHome]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-between px-6 py-12 bg-dark-surface relative overflow-hidden">
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-dark-primary/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-dark-secondary/12 blur-3xl pointer-events-none" />

      <div className="h-6" />

      <div className="flex flex-col items-center text-center relative z-10">
        <img
          src="/dhun-logo.png"
          alt="Dhun Music"
          className="w-24 h-24 rounded-[28px] border border-dark-primary/35 shadow-2xl mb-6 object-cover"
        />
        <h1 className="font-headline text-[42px] leading-[46px] font-bold tracking-tight text-dark-on-surface">
          Dhun
        </h1>
        <p className="mt-1.5 font-mono text-mono-sm uppercase tracking-[0.26em] text-dark-secondary">
          धुन · HI-RES SANCTUARY
        </p>
        <p className="mt-4 text-body-md text-dark-on-surface-variant max-w-[260px]">
          Indian Indie, Late-Night Raga &amp; Lossless Acoustic Audio
        </p>
      </div>

      <div className="w-full max-w-[240px] flex flex-col items-center gap-4 relative z-10">
        <div className="w-full h-1 rounded-full bg-dark-surface-container-high overflow-hidden">
          <div className="h-full w-2/3 rounded-full bg-dark-primary animate-pulse" />
        </div>
        <button
          type="button"
          onClick={() => replaceRoute(shouldEnterHome ? 'home' : 'welcome')}
          className="text-label-lg text-dark-primary hover:underline cursor-pointer"
        >
          {shouldEnterHome ? 'Open Dhun' : 'Continue to Sanctuary'}
        </button>
      </div>
    </div>
  );
};

export const WelcomeScreen: React.FC = () => {
  const { navigate, enterAsGuest, signInWithGoogleAccount } = useDhun();
  const [googleBusy, setGoogleBusy] = useState(false);

  const handleGoogleContinue = async () => {
    setGoogleBusy(true);
    await signInWithGoogleAccount();
    setGoogleBusy(false);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between px-6 py-8 bg-dark-surface relative overflow-hidden">
      {/* Editorial artwork collage */}
      <div className="pt-2">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/dhun-logo.png"
              alt="Dhun Music"
              className="w-9 h-9 rounded-xl border border-dark-primary/30 object-cover"
            />
            <span className="font-headline text-title-lg text-dark-on-surface">Dhun</span>
          </div>
          <span className="font-mono text-mono-sm px-2.5 py-1 rounded-full bg-dark-surface-container text-dark-primary border border-dark-outline-variant/40">
            24-BIT FLAC
          </span>
        </div>

        <div className="grid grid-cols-12 gap-3 mb-7">
          <div className="col-span-7 relative rounded-3xl overflow-hidden aspect-[4/5] border border-dark-outline-variant/40">
            <ArtworkImg
              src={ARTWORK.velvet}
              alt="Velvet Horizon"
              className="w-full h-full"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-dark-surface/85 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3 right-3">
              <p className="font-mono text-mono-sm text-dark-secondary uppercase">Featured</p>
              <p className="font-headline text-title-lg text-dark-on-surface leading-tight">
                Velvet Horizon
              </p>
            </div>
          </div>
          <div className="col-span-5 flex flex-col gap-3">
            <div className="flex-1 rounded-2xl overflow-hidden border border-dark-outline-variant/40">
              <ArtworkImg src={ARTWORK.raga} alt="Midnight Raga" className="w-full h-full" />
            </div>
            <div className="flex-1 rounded-2xl overflow-hidden border border-dark-outline-variant/40">
              <ArtworkImg src={ARTWORK.noor} alt="Noor Acoustic" className="w-full h-full" />
            </div>
          </div>
        </div>

        <h1 className="font-headline text-display-lg-mobile text-dark-on-surface">
          Your nocturnal sanctuary for lossless music.
        </h1>
        <p className="mt-3 text-body-md text-dark-on-surface-variant leading-relaxed">
          Stream serene Indian indie, classical ragas, or import your own local MP3s with live 5-band studio EQ.
        </p>
      </div>

      <div className="pt-8 space-y-3">
        <button
          type="button"
          disabled={googleBusy}
          onClick={() => void handleGoogleContinue()}
          className="w-full h-13 rounded-full bg-white text-[#14121b] text-label-lg font-semibold flex items-center justify-center gap-2.5 shadow-md hover:brightness-95 active:scale-[0.98] disabled:opacity-60 transition cursor-pointer"
        >
          <Icon name="passkey" className="text-[20px] text-[#4285F4]" />
          <span>{googleBusy ? 'Connecting Google...' : 'Continue with Google'}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('login')}
          className="w-full h-13 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
        >
          <span>Sign In with Email</span>
          <Icon name="arrow_forward" className="text-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => navigate('signup')}
          className="w-full h-12 rounded-full bg-dark-surface-container-high border border-dark-outline-variant/60 text-dark-on-surface text-label-lg hover:bg-dark-surface-container-highest active:scale-[0.98] transition cursor-pointer"
        >
          Create Free Account
        </button>

        <button
          type="button"
          onClick={enterAsGuest}
          className="w-full h-11 rounded-full text-dark-on-surface-variant text-label-lg hover:text-dark-primary transition cursor-pointer"
        >
          Browse as Guest
        </button>
      </div>
    </div>
  );
};

export const LoginScreen: React.FC = () => {
  const {
    navigate,
    goBack,
    signInWithEmailAccount,
    signInWithGoogleAccount,
    requestPasswordReset,
    enterAsGuest,
  } = useDhun();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    const result = await signInWithEmailAccount(email, password);
    setSubmitting(false);
    if (!result.ok && result.error) {
      setAuthError(result.error);
    }
  };

  return (
    <div className="min-h-screen flex flex-col px-6 py-6 bg-dark-surface">
      <div className="flex items-center justify-between mb-8">
        <button
          type="button"
          onClick={() => goBack('welcome')}
          aria-label="Back to welcome"
          className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface cursor-pointer"
        >
          <Icon name="arrow_back" className="text-[20px]" />
        </button>
        <span className="font-mono text-mono-sm text-dark-on-surface-variant uppercase tracking-widest">
          Member Access
        </span>
        <div className="w-11" />
      </div>

      <div className="mb-8">
        <h1 className="font-headline text-display-lg-mobile text-dark-on-surface">
          Welcome back
        </h1>
        <p className="mt-2 text-body-md text-dark-on-surface-variant">
          Resume your lossless playlists, equalizer presets, and offline library.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="text-label-lg text-dark-on-surface-variant block"
          >
            Email Address
          </label>
          <div className="relative">
            <input
              id="login-email"
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-12 px-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="text-label-lg text-dark-on-surface-variant"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() => void requestPasswordReset(email)}
              className="text-label-sm text-dark-primary hover:underline cursor-pointer"
            >
              Forgot Password?
            </button>
          </div>
          <div className="relative flex items-center">
            <input
              id="login-password"
              type={showPass ? 'text' : 'password'}
              required
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-12 pl-4 pr-12 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              aria-label={showPass ? 'Hide password' : 'Show password'}
              className="absolute right-2 w-10 h-10 flex items-center justify-center text-dark-on-surface-variant cursor-pointer"
            >
              <Icon name={showPass ? 'visibility_off' : 'visibility'} className="text-[20px]" />
            </button>
          </div>
        </div>

        {authError && (
          <div className="p-3 rounded-2xl bg-dark-error/15 border border-dark-error/40 text-body-sm text-dark-error">
            {authError}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 w-full h-13 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold hover:brightness-105 active:scale-[0.98] disabled:opacity-60 transition cursor-pointer"
        >
          {submitting ? 'Signing In...' : 'Sign In'}
        </button>
      </form>

      <div className="my-7 flex items-center gap-3">
        <div className="h-px flex-1 bg-dark-outline-variant/40" />
        <span className="text-label-sm text-dark-outline uppercase">or continue with</span>
        <div className="h-px flex-1 bg-dark-outline-variant/40" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={submitting}
          onClick={() => {
            setAuthError(null);
            setSubmitting(true);
            void signInWithGoogleAccount().then((res) => {
              setSubmitting(false);
              if (!res.ok && res.error) setAuthError(res.error);
            });
          }}
          className="h-12 rounded-2xl bg-white text-[#14121b] font-semibold text-label-lg flex items-center justify-center gap-2 hover:brightness-95 transition cursor-pointer disabled:opacity-60"
        >
          <Icon name="passkey" className="text-[19px] text-[#4285F4]" />
          <span>Google</span>
        </button>
        <button
          type="button"
          onClick={enterAsGuest}
          className="h-12 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/50 text-label-lg text-dark-on-surface flex items-center justify-center gap-2 hover:bg-dark-surface-container-high transition cursor-pointer"
        >
          <Icon name="headphones" className="text-[19px] text-dark-secondary" />
          <span>Guest Mode</span>
        </button>
      </div>

      <p className="mt-auto pt-8 text-center text-body-sm text-dark-on-surface-variant">
        New to Dhun?{' '}
        <button
          type="button"
          onClick={() => navigate('signup')}
          className="text-dark-primary font-semibold hover:underline cursor-pointer"
        >
          Create Account
        </button>
      </p>
    </div>
  );
};

export const SignupScreen: React.FC = () => {
  const { navigate, goBack, signUpWithEmailAccount, signInWithGoogleAccount } = useDhun();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters long.');
      return;
    }
    setSubmitting(true);
    const res = await signUpWithEmailAccount(email, password, name);
    setSubmitting(false);
    if (!res.ok && res.error) {
      setAuthError(res.error);
    }
  };

  return (
    <div className="min-h-screen flex flex-col px-6 py-6 bg-dark-surface">
      <div className="flex items-center justify-between mb-8">
        <button
          type="button"
          onClick={() => goBack('welcome')}
          aria-label="Go back"
          className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface cursor-pointer"
        >
          <Icon name="arrow_back" className="text-[20px]" />
        </button>
        <span className="font-mono text-mono-sm text-dark-on-surface-variant uppercase tracking-widest">
          New Listener
        </span>
        <div className="w-11" />
      </div>

      <div className="mb-7">
        <h1 className="font-headline text-display-lg-mobile text-dark-on-surface">
          Create your sanctuary
        </h1>
        <p className="mt-2 text-body-md text-dark-on-surface-variant">
          Create your cloud-synced account with email verification — saved across Web and APK.
        </p>
      </div>

      <form onSubmit={handleCreate} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="signup-name" className="text-label-lg text-dark-on-surface-variant block">
            Full Name
          </label>
            <input
            id="signup-name"
            type="text"
            required
            placeholder="Your full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-12 px-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-email" className="text-label-lg text-dark-on-surface-variant block">
            Email Address
          </label>
          <input
            id="signup-email"
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full h-12 px-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-password"
            className="text-label-lg text-dark-on-surface-variant block"
          >
            Create Password
          </label>
          <input
            id="signup-password"
            type="password"
            required
            minLength={6}
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-12 px-4 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/60 text-body-md text-dark-on-surface placeholder:text-dark-outline focus:border-dark-primary focus:outline-none"
          />
        </div>

        {authError && (
          <div className="p-3 rounded-2xl bg-dark-error/15 border border-dark-error/40 text-body-sm text-dark-error">
            {authError}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 w-full h-13 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold hover:brightness-105 active:scale-[0.98] disabled:opacity-60 transition cursor-pointer"
        >
          {submitting ? 'Creating Account...' : 'Start Listening'}
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => {
            setAuthError(null);
            setSubmitting(true);
            void signInWithGoogleAccount().then((res) => {
              setSubmitting(false);
              if (!res.ok && res.error) setAuthError(res.error);
            });
          }}
          className="w-full h-12 rounded-full bg-white text-[#14121b] text-label-lg font-semibold flex items-center justify-center gap-2 hover:brightness-95 transition cursor-pointer disabled:opacity-60"
        >
          <Icon name="passkey" className="text-[19px] text-[#4285F4]" />
          <span>Continue with Google</span>
        </button>
      </form>

      <p className="mt-auto pt-8 text-center text-body-sm text-dark-on-surface-variant">
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => navigate('login')}
          className="text-dark-primary font-semibold hover:underline cursor-pointer"
        >
          Sign In
        </button>
      </p>
    </div>
  );
};
