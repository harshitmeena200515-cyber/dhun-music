import React, { useMemo, useState } from 'react';
import { ArtworkImg, Icon, ScreenHeader } from '../components/SharedUI';
import { useDhun } from '../context/DhunContext';
import { EQ_PRESETS, formatTime } from '../data/catalog';
import type { SleepTimerMode } from '../types';

const BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'];

export const NowPlayingScreen: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    repeat,
    sleepMode,
    sleepRemainingSec,
    state,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    toggleShuffle,
    toggleRepeat,
    toggleLikeTrack,
    openMoreOptions,
    navigate,
    goBack,
  } = useDhun();

  const isLiked = state.likedTrackIds.includes(currentTrack.id);
  const progress = duration > 0 ? Math.min(duration, Math.max(0, currentTime)) : 0;

  return (
    <div className="min-h-screen flex flex-col justify-between bg-dark-surface px-5 pt-5 pb-7 relative overflow-hidden">
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-dark-primary/14 blur-3xl pointer-events-none" />

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => goBack('home')}
          aria-label="Minimize player"
          className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface cursor-pointer"
        >
          <Icon name="keyboard_arrow_down" className="text-[24px]" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (!currentTrack.isLocalUpload) {
              navigate('album-details', { albumId: currentTrack.albumId });
            } else {
              navigate('downloads');
            }
          }}
          className="text-center min-w-0 flex-1 cursor-pointer"
        >
          <p className="font-mono text-mono-sm uppercase tracking-widest text-dark-secondary">
            Playing From
          </p>
          <p className="text-label-lg text-dark-on-surface truncate">
            {currentTrack.albumTitle}
          </p>
        </button>

        <button
          type="button"
          onClick={() => openMoreOptions(currentTrack)}
          aria-label="More options"
          className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface cursor-pointer"
        >
          <Icon name="more_vert" className="text-[20px]" />
        </button>
      </header>

      {/* Center Artwork */}
      <div className="relative z-10 my-5 flex flex-col items-center">
        <div className="w-full max-w-[308px] aspect-square rounded-[28px] overflow-hidden shadow-2xl border border-dark-outline-variant/50">
          <ArtworkImg
            src={currentTrack.artwork}
            alt={currentTrack.title}
            className="w-full h-full"
          />
        </div>
      </div>

      {/* Track Info + Controls */}
      <div className="relative z-10 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-dark-surface-container-high text-dark-primary border border-dark-primary/30">
                {currentTrack.qualityLabel}
              </span>
              {state.audio.eqEnabled && (
                <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-dark-surface-container text-dark-secondary">
                  EQ ON
                </span>
              )}
            </div>
            <h1 className="font-headline text-headline-lg-mobile text-dark-on-surface truncate">
              {currentTrack.title}
            </h1>
            <button
              type="button"
              onClick={() => {
                if (!currentTrack.isLocalUpload) {
                  navigate('artist-profile', { artistId: currentTrack.artistId });
                }
              }}
              className="text-body-md text-dark-on-surface-variant hover:text-dark-primary truncate block cursor-pointer"
            >
              {currentTrack.artistName}
            </button>
          </div>

          <button
            type="button"
            onClick={() => toggleLikeTrack(currentTrack.id)}
            aria-label={isLiked ? 'Unlike song' : 'Like song'}
            className="w-11 h-11 rounded-full bg-dark-surface-container flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Icon
              name="favorite"
              filled={isLiked}
              className={`text-[23px] ${isLiked ? 'text-dark-secondary' : 'text-dark-on-surface-variant'}`}
            />
          </button>
        </div>

        {/* Scrubber */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.round(duration))}
            step={1}
            value={Math.round(progress)}
            aria-label="Seek track position"
            onChange={(e) => seekTo(Number(e.target.value))}
            className="w-full dhun-range cursor-pointer"
          />
          <div className="flex items-center justify-between font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
            <span>{formatTime(progress)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Main Transport */}
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={toggleShuffle}
            aria-label="Toggle shuffle"
            className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
              shuffle ? 'text-dark-primary bg-dark-primary/15' : 'text-dark-on-surface-variant'
            }`}
          >
            <Icon name="shuffle" className="text-[22px]" />
          </button>

          <button
            type="button"
            onClick={prevTrack}
            aria-label="Previous track"
            className="w-12 h-12 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface active:scale-95 transition cursor-pointer"
          >
            <Icon name="skip_previous" filled className="text-[28px]" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-16 h-16 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center shadow-xl active:scale-95 transition cursor-pointer"
          >
            <Icon name={isPlaying ? 'pause' : 'play_arrow'} filled className="text-[34px]" />
          </button>

          <button
            type="button"
            onClick={nextTrack}
            aria-label="Next track"
            className="w-12 h-12 rounded-full bg-dark-surface-container flex items-center justify-center text-dark-on-surface active:scale-95 transition cursor-pointer"
          >
            <Icon name="skip_next" filled className="text-[28px]" />
          </button>

          <button
            type="button"
            onClick={toggleRepeat}
            aria-label="Toggle repeat"
            className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${
              repeat ? 'text-dark-primary bg-dark-primary/15' : 'text-dark-on-surface-variant'
            }`}
          >
            <Icon name={repeat ? 'repeat_one' : 'repeat'} className="text-[22px]" />
          </button>
        </div>

        {/* Bottom 3-Tool Strip: Lyrics, Equalizer, Sleep Timer */}
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => navigate('lyrics-live')}
            className="py-2.5 px-2 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col items-center gap-1 hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <Icon name="lyrics" className="text-[20px] text-dark-primary" />
            <span className="text-label-sm text-dark-on-surface">Lyrics</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('equalizer')}
            className="py-2.5 px-2 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col items-center gap-1 hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <Icon name="equalizer" className="text-[20px] text-dark-secondary" />
            <span className="text-label-sm text-dark-on-surface">Equalizer</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('sleep-timer')}
            className="py-2.5 px-2 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col items-center gap-1 hover:bg-dark-surface-container-high transition cursor-pointer"
          >
            <Icon
              name="bedtime"
              className={`text-[20px] ${sleepMode !== 'off' ? 'text-dark-primary' : 'text-dark-on-surface-variant'}`}
            />
            <span className="text-label-sm text-dark-on-surface tabular-nums">
              {sleepMode !== 'off' && sleepRemainingSec !== null
                ? formatTime(sleepRemainingSec)
                : 'Sleep Timer'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const LyricsScreen: React.FC = () => {
  const { currentTrack, currentTime, duration, isPlaying, togglePlay, seekTo, navigate } =
    useDhun();

  const activeIdx = useMemo(() => {
    let idx = 0;
    currentTrack.lyrics.forEach((line, i) => {
      if (currentTime >= line.timeSec) idx = i;
    });
    return idx;
  }, [currentTrack.lyrics, currentTime]);

  return (
    <div className="min-h-screen flex flex-col bg-dark-surface">
      <ScreenHeader
        title="Lyrics"
        backFallback="now-playing"
        rightSlot={
          <button
            type="button"
            onClick={() => navigate('lyrics-live')}
            className="h-9 px-3.5 rounded-full bg-dark-primary/20 border border-dark-primary/40 text-label-sm text-dark-primary flex items-center gap-1 cursor-pointer"
          >
            <Icon name="sync" className="text-[16px]" />
            <span>Live Sync</span>
          </button>
        }
      />

      <main className="flex-1 px-5 pt-2 pb-32 space-y-5">
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-dark-surface-container border border-dark-outline-variant/40">
          <ArtworkImg
            src={currentTrack.artwork}
            alt={currentTrack.title}
            className="w-12 h-12 rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <p className="text-title-md text-dark-on-surface truncate">{currentTrack.title}</p>
            <p className="text-body-sm text-dark-on-surface-variant truncate">
              {currentTrack.artistName} · Tap any verse to seek
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {currentTrack.lyrics.map((line, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={line.timeSec}
                type="button"
                onClick={() => seekTo(line.timeSec)}
                className={`w-full text-left p-4 rounded-2xl transition cursor-pointer ${
                  active
                    ? 'bg-dark-surface-container-high border border-dark-primary/50'
                    : 'bg-dark-surface-container/40 hover:bg-dark-surface-container'
                }`}
              >
                <span className="font-mono text-mono-sm text-dark-outline tabular-nums">
                  {formatTime(line.timeSec)}
                </span>
                <p
                  className={`mt-1 font-headline text-headline-md leading-snug ${
                    active ? 'text-dark-primary' : 'text-dark-on-surface/80'
                  }`}
                >
                  {line.en}
                </p>
                <p className="mt-1 text-body-md text-dark-on-surface-variant">{line.hi}</p>
                {line.translation && (
                  <p className="mt-1 text-body-sm italic text-dark-outline">
                    {line.translation}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </main>

      <CompactPlayerFooter
        currentTime={currentTime}
        duration={duration}
        isPlaying={isPlaying}
        onTogglePlay={togglePlay}
        onSeek={seekTo}
      />
    </div>
  );
};

export const LyricsLiveScreen: React.FC = () => {
  const { currentTrack, currentTime, duration, isPlaying, togglePlay, seekTo, navigate } =
    useDhun();
  const [script, setScript] = useState<'en' | 'hi'>('en');

  const activeIdx = useMemo(() => {
    let idx = 0;
    currentTrack.lyrics.forEach((line, i) => {
      if (currentTime >= line.timeSec) idx = i;
    });
    return idx;
  }, [currentTrack.lyrics, currentTime]);

  return (
    <div className="min-h-screen flex flex-col bg-dark-surface">
      <ScreenHeader
        title="Live Lyrics"
        backFallback="now-playing"
        rightSlot={
          <button
            type="button"
            onClick={() => navigate('lyrics')}
            className="h-9 px-3 rounded-full bg-dark-surface-container text-label-sm text-dark-on-surface border border-dark-outline-variant/50 cursor-pointer"
          >
            Full View
          </button>
        }
      />

      <main className="flex-1 px-5 pt-2 pb-32 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-title-md text-dark-on-surface truncate">{currentTrack.title}</p>
            <p className="text-body-sm text-dark-on-surface-variant truncate">
              {currentTrack.artistName}
            </p>
          </div>
          <div className="flex rounded-full bg-dark-surface-container p-1 border border-dark-outline-variant/40 shrink-0">
            <button
              type="button"
              onClick={() => setScript('en')}
              className={`px-3 py-1 rounded-full text-label-sm transition cursor-pointer ${
                script === 'en'
                  ? 'bg-dark-primary text-dark-on-primary'
                  : 'text-dark-on-surface-variant'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setScript('hi')}
              className={`px-3 py-1 rounded-full text-label-sm transition cursor-pointer ${
                script === 'hi'
                  ? 'bg-dark-primary text-dark-on-primary'
                  : 'text-dark-on-surface-variant'
              }`}
            >
              हिन्दी
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {currentTrack.lyrics.map((line, idx) => {
            const active = idx === activeIdx;
            const past = idx < activeIdx;
            return (
              <button
                key={line.timeSec}
                type="button"
                onClick={() => seekTo(line.timeSec)}
                className={`w-full text-left rounded-3xl transition-all cursor-pointer ${
                  active
                    ? 'p-5 bg-gradient-to-br from-dark-primary/20 via-dark-surface-container-high to-dark-surface-container border border-dark-primary/60 shadow-lg'
                    : 'px-4 py-3 bg-transparent hover:bg-dark-surface-container/50'
                }`}
              >
                {active && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-dark-secondary uppercase tracking-wider mb-2">
                    <Icon name="graphic_eq" className="text-[14px]" />
                    <span>Live · {formatTime(line.timeSec)}</span>
                  </span>
                )}
                <p
                  className={`font-headline transition-all ${
                    active
                      ? 'text-headline-lg-mobile text-dark-on-surface'
                      : past
                        ? 'text-title-lg text-dark-on-surface/40'
                        : 'text-title-lg text-dark-on-surface/65'
                  }`}
                >
                  {script === 'hi' ? line.hi : line.en}
                </p>
                {active && line.translation && (
                  <p className="mt-2 text-body-md text-dark-on-surface-variant">
                    {line.translation}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </main>

      <CompactPlayerFooter
        currentTime={currentTime}
        duration={duration}
        isPlaying={isPlaying}
        onTogglePlay={togglePlay}
        onSeek={seekTo}
      />
    </div>
  );
};

const CompactPlayerFooter: React.FC<{
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
}> = ({ currentTime, duration, isPlaying, onTogglePlay, onSeek }) => (
  <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] bg-dark-surface-container-lowest/95 backdrop-blur-md border-t border-dark-outline-variant/40 px-5 py-3.5 z-30">
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        className="w-11 h-11 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center shrink-0 cursor-pointer"
      >
        <Icon name={isPlaying ? 'pause' : 'play_arrow'} filled className="text-[24px]" />
      </button>
      <div className="flex-1 space-y-1">
        <input
          type="range"
          min={0}
          max={Math.max(1, Math.round(duration))}
          step={1}
          value={Math.round(currentTime)}
          aria-label="Track progress"
          onChange={(e) => onSeek(Number(e.target.value))}
          className="w-full dhun-range cursor-pointer"
        />
        <div className="flex justify-between font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>
    </div>
  </div>
);

export const EqualizerScreen: React.FC = () => {
  const { state, toggleEqEnabled, setEqBand, applyEqPreset, navigate } = useDhun();
  const { eqEnabled, eqPresetId, eqBands } = state.audio;

  return (
    <div className="min-h-screen bg-dark-surface pb-10">
      <ScreenHeader
        title="Equalizer"
        backFallback="now-playing"
        rightSlot={
          <button
            type="button"
            onClick={toggleEqEnabled}
            className={`h-9 px-3.5 rounded-full font-mono text-mono-sm border transition cursor-pointer ${
              eqEnabled
                ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                : 'bg-dark-surface-container text-dark-on-surface-variant border-dark-outline-variant'
            }`}
          >
            {eqEnabled ? 'EQ ON' : 'EQ OFF'}
          </button>
        }
      />

      <main className="px-5 pt-2 space-y-6">
        {/* Quick Preset Chips */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
              Sound Curve
            </p>
            <button
              type="button"
              onClick={() => navigate('equalizer-presets')}
              className="text-label-lg text-dark-primary hover:underline cursor-pointer"
            >
              All Sound Presets
            </button>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">
            {EQ_PRESETS.map((preset) => {
              const active = eqPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyEqPreset(preset.id)}
                  className={`px-3.5 py-2 rounded-full text-label-lg whitespace-nowrap border transition cursor-pointer ${
                    active
                      ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                      : 'bg-dark-surface-container text-dark-on-surface border-dark-outline-variant/50'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </section>

        {/* Live 5-Band Visual Curve + Sliders */}
        <section className="p-5 rounded-3xl bg-dark-surface-container border border-dark-outline-variant/40 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-headline text-title-lg text-dark-on-surface">
                5-Band Studio DSP
              </p>
              <p className="text-body-sm text-dark-on-surface-variant">
                Real-time Web Audio filter curve (-12 dB to +12 dB)
              </p>
            </div>
            <button
              type="button"
              onClick={() => applyEqPreset('studio-flat')}
              className="text-label-sm text-dark-secondary hover:underline cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div className="space-y-4">
            {BAND_LABELS.map((freq, idx) => {
              const val = eqBands[idx];
              return (
                <div key={freq} className="space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-mono-sm tabular-nums">
                    <span className="text-dark-on-surface">{freq}</span>
                    <span className={val > 0 ? 'text-dark-primary' : val < 0 ? 'text-dark-secondary' : 'text-dark-on-surface-variant'}>
                      {val > 0 ? `+${val}` : val} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={val}
                    aria-label={`${freq} equalizer gain`}
                    onChange={(e) => setEqBand(idx, Number(e.target.value))}
                    className={`w-full dhun-range cursor-pointer ${!eqEnabled ? 'opacity-45' : ''}`}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <button
          type="button"
          onClick={() => navigate('equalizer-presets')}
          className="w-full h-12 rounded-full bg-dark-surface-container-high border border-dark-outline-variant/50 text-label-lg text-dark-on-surface flex items-center justify-center gap-2 cursor-pointer"
        >
          <Icon name="tune" className="text-[19px] text-dark-primary" />
          <span>Explore Curated Equalizer Presets</span>
        </button>
      </main>
    </div>
  );
};

export const EqualizerPresetsScreen: React.FC = () => {
  const { state, applyEqPreset, goBack } = useDhun();
  const [selectedId, setSelectedId] = useState<string>(
    EQ_PRESETS.some((p) => p.id === state.audio.eqPresetId)
      ? state.audio.eqPresetId
      : EQ_PRESETS[0].id,
  );

  const handleApply = () => {
    applyEqPreset(selectedId);
    goBack('equalizer');
  };

  return (
    <div className="min-h-screen bg-dark-surface pb-28">
      <ScreenHeader title="Equalizer Presets" backFallback="equalizer" />

      <main className="px-5 pt-2 space-y-3">
        {EQ_PRESETS.map((preset) => {
          const active = selectedId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setSelectedId(preset.id);
                applyEqPreset(preset.id);
              }}
              className={`w-full p-4 rounded-3xl border text-left transition cursor-pointer ${
                active
                  ? 'bg-dark-surface-container-high border-dark-primary'
                  : 'bg-dark-surface-container border-dark-outline-variant/40 hover:border-dark-outline-variant'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-headline text-title-lg text-dark-on-surface">
                    {preset.name}
                  </p>
                  <p className="text-body-sm text-dark-on-surface-variant mt-0.5">
                    {preset.description}
                  </p>
                </div>
                <Icon
                  name={active ? 'radio_button_checked' : 'radio_button_unchecked'}
                  className={`text-[22px] shrink-0 ${
                    active ? 'text-dark-primary' : 'text-dark-outline'
                  }`}
                />
              </div>

              {/* Visual 5-band curve preview */}
              <div className="mt-4 grid grid-cols-5 gap-2 items-end h-14 px-2 py-2 rounded-2xl bg-dark-surface-container-lowest">
                {preset.bands.map((db, idx) => {
                  const pct = Math.max(15, Math.min(100, Math.round(((db + 12) / 24) * 100)));
                  return (
                    <div key={BAND_LABELS[idx]} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div className="w-2.5 flex-1 flex items-end bg-dark-surface-container rounded-full overflow-hidden">
                        <div
                          className={`w-full rounded-full ${active ? 'bg-dark-primary' : 'bg-dark-secondary/70'}`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[9px] text-dark-outline">
                        {BAND_LABELS[idx].split(' ')[0]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </main>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] px-5 py-4 bg-dark-surface/95 backdrop-blur-md border-t border-dark-outline-variant/40">
        <button
          type="button"
          onClick={handleApply}
          className="w-full h-12 rounded-full bg-dark-primary text-dark-on-primary text-label-lg font-semibold cursor-pointer"
        >
          Apply Preset
        </button>
      </div>
    </div>
  );
};

const SLEEP_OPTIONS: { mode: SleepTimerMode; label: string; sub: string }[] = [
  { mode: '15', label: '15 Minutes', sub: 'Short unwind session' },
  { mode: '30', label: '30 Minutes', sub: 'Standard bedtime fade' },
  { mode: '45', label: '45 Minutes', sub: 'Deep evening listening' },
  { mode: '60', label: '60 Minutes', sub: 'Full nocturnal album' },
  { mode: 'track', label: 'End of Current Track', sub: 'Stop softly after this song' },
];

export const SleepTimerScreen: React.FC = () => {
  const { sleepMode, sleepRemainingSec, setSleepPreset } = useDhun();

  return (
    <div className="min-h-screen bg-dark-surface pb-10">
      <ScreenHeader title="Sleep Timer" backFallback="now-playing" />

      <main className="px-5 pt-2 space-y-6">
        {/* Live Countdown Card */}
        <section className="p-6 rounded-3xl bg-gradient-to-br from-dark-primary/18 via-dark-surface-container to-dark-surface-container border border-dark-primary/35 text-center">
          <Icon name="bedtime" className="text-[36px] text-dark-primary mb-2" />
          <p className="font-mono text-mono-sm uppercase tracking-widest text-dark-secondary">
            {sleepMode === 'off' ? 'Timer Inactive' : 'Audio Will Fade Gently In'}
          </p>
          <p className="mt-2 font-mono text-[38px] leading-none font-semibold text-dark-on-surface tabular-nums">
            {sleepMode !== 'off' && sleepRemainingSec !== null
              ? formatTime(sleepRemainingSec)
              : '00:00'}
          </p>
          <p className="mt-2 text-body-sm text-dark-on-surface-variant">
            {sleepMode === 'track'
              ? 'Scheduled to pause at end of current track'
              : sleepMode === 'off'
                ? 'Choose a duration below for automatic 5-second fade-out'
                : 'Volume eases down smoothly over the final 5 seconds'}
          </p>
        </section>

        {/* Presets */}
        <section className="space-y-2.5">
          {SLEEP_OPTIONS.map((opt) => {
            const active = sleepMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => setSleepPreset(opt.mode)}
                className={`w-full flex items-center justify-between p-4 rounded-2xl border text-left transition cursor-pointer ${
                  active
                    ? 'bg-dark-surface-container-high border-dark-primary'
                    : 'bg-dark-surface-container border-dark-outline-variant/40 hover:bg-dark-surface-container-high/60'
                }`}
              >
                <div>
                  <p className="text-title-md text-dark-on-surface">{opt.label}</p>
                  <p className="text-body-sm text-dark-on-surface-variant">{opt.sub}</p>
                </div>
                <Icon
                  name={active ? 'check_circle' : 'radio_button_unchecked'}
                  filled={active}
                  className={`text-[22px] ${active ? 'text-dark-primary' : 'text-dark-outline'}`}
                />
              </button>
            );
          })}
        </section>

        {sleepMode !== 'off' && (
          <button
            type="button"
            onClick={() => setSleepPreset('off')}
            className="w-full h-12 rounded-full bg-dark-error-container text-dark-on-error-container text-label-lg font-semibold cursor-pointer"
          >
            Turn Off Sleep Timer
          </button>
        )}
      </main>
    </div>
  );
};
