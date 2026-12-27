import type { AudioTelemetry, SpatialAudioMode, SpatialSpeed, Track } from '../types';
import { SafetyLimiterStage } from './limiterWorklet';
import { SpatialProcessor } from './spatialProcessor';

const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

function createSoftClipCurve(samples = 1024): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  // Transparent below ~0.78 (-2.1 dBFS), gently rounds peaks toward 0.96
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const absX = Math.abs(x);
    if (absX <= 0.78) {
      curve[i] = x;
    } else {
      const sign = x < 0 ? -1 : 1;
      const excess = (absX - 0.78) / 0.22;
      curve[i] = sign * (0.78 + 0.18 * Math.tanh(excess * 1.4));
    }
  }
  return curve;
}

export class DhunAudioEngine {
  private ctx: AudioContext | null = null;

  // Core DSP nodes
  private sourceBus: GainNode | null = null;
  private inputTrimGain: GainNode | null = null;
  private subsonicFilter: BiquadFilterNode | null = null;
  private bassBoostFilter: BiquadFilterNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private spatialProcessor: SpatialProcessor | null = null;

  // Loudness Enhancer + Normalize Volume stage
  private loudnessLowContour: BiquadFilterNode | null = null;
  private loudnessPresenceContour: BiquadFilterNode | null = null;
  private loudnessCompressor: DynamicsCompressorNode | null = null;
  private loudnessMakeupGain: GainNode | null = null;

  // Volume Booster (100%–200% -> 1.0x–2.0x)
  private volumeBoostGain: GainNode | null = null;

  // Optional Soft-Clip Guard (OFF by default)
  private softClipDryGain: GainNode | null = null;
  private softClipWetGain: GainNode | null = null;
  private softClipShaper: WaveShaperNode | null = null;
  private preLimiterSum: GainNode | null = null;

  // Always-on Dedicated Safety Limiter (AudioWorklet 5ms Lookahead + Compressor Fallback)
  private safetyLimiter: SafetyLimiterStage | null = null;

  // Output stage
  private monoMixer: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private postAnalyser: AnalyserNode | null = null;
  private analyserBuf: Float32Array<ArrayBuffer> | null = null;

  // Media element source (local uploads & direct streams)
  private audioEl: HTMLAudioElement | null = null;
  private mediaSourceNode: MediaElementAudioSourceNode | null = null;

  private currentTrack: Track | null = null;
  private currentBlobUrl: string | null = null;
  private isPlayingState = false;
  private isLocalFile = false;

  // Synth playback state
  private synthElapsedSec = 0;
  private synthTickTimer: number | null = null;
  private synthStepTimer: number | null = null;
  private synthStepIndex = 0;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  // DSP parameter state
  private eqEnabled = true;
  private eqBands: [number, number, number, number, number] = [3, 2, 0, 2, 4];
  private normalizeEnabled = true;
  private monoEnabled = false;
  private volume = 0.85;
  private sleepFadeFactor = 1.0;
  private volumeBoostPct = 100;
  private bassBoostPct = 0;
  private loudnessEnhancerPct = 0;
  private softClipGuard = false;
  private spatialMode: SpatialAudioMode = 'off';
  private spatialSpeed: SpatialSpeed = 'normal';
  private currentAutoTrimDb = 0;

  // Callbacks & live telemetry subscribers
  private onTimeUpdateCb: ((timeSec: number, durationSec: number) => void) | null = null;
  private onEndedCb: (() => void) | null = null;
  private telemetryListeners = new Set<(telemetry: AudioTelemetry) => void>();
  private telemetryTimer: number | null = null;

  public setCallbacks(
    onTimeUpdate: (timeSec: number, durationSec: number) => void,
    onEnded: () => void,
  ) {
    this.onTimeUpdateCb = onTimeUpdate;
    this.onEndedCb = onEnded;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.sourceBus = ctx.createGain();
      this.sourceBus.gain.value = 1;

      this.inputTrimGain = ctx.createGain();
      this.inputTrimGain.gain.value = 1;

      // Subsonic 28 Hz HPF prevents inaudible rumble from wasting limiter headroom
      this.subsonicFilter = ctx.createBiquadFilter();
      this.subsonicFilter.type = 'highpass';
      this.subsonicFilter.frequency.value = 28;
      this.subsonicFilter.Q.value = 0.707;

      // Dedicated Bass Boost low-shelf at 80 Hz (0 to +10 dB)
      this.bassBoostFilter = ctx.createBiquadFilter();
      this.bassBoostFilter.type = 'lowshelf';
      this.bassBoostFilter.frequency.value = 80;
      this.bassBoostFilter.gain.value = 0;

      // Existing 5-band Studio EQ
      this.filters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.frequency.value = freq;
        if (idx === 0) filter.type = 'lowshelf';
        else if (idx === EQ_FREQUENCIES.length - 1) filter.type = 'highshelf';
        else {
          filter.type = 'peaking';
          filter.Q.value = 1.15;
        }
        filter.gain.value = this.eqEnabled ? this.eqBands[idx] : 0;
        return filter;
      });

      // 8D / 16D Spatial Audio Processor (120 Hz bass-mono)
      this.spatialProcessor = new SpatialProcessor(ctx);

      // Loudness Enhancer & Normalize Volume Stage
      this.loudnessLowContour = ctx.createBiquadFilter();
      this.loudnessLowContour.type = 'lowshelf';
      this.loudnessLowContour.frequency.value = 95;
      this.loudnessLowContour.gain.value = 0;

      this.loudnessPresenceContour = ctx.createBiquadFilter();
      this.loudnessPresenceContour.type = 'peaking';
      this.loudnessPresenceContour.frequency.value = 3200;
      this.loudnessPresenceContour.Q.value = 0.9;
      this.loudnessPresenceContour.gain.value = 0;

      this.loudnessCompressor = ctx.createDynamicsCompressor();
      this.loudnessCompressor.threshold.value = -18;
      this.loudnessCompressor.knee.value = 22;
      this.loudnessCompressor.ratio.value = 4;
      this.loudnessCompressor.attack.value = 0.015;
      this.loudnessCompressor.release.value = 0.18;

      this.loudnessMakeupGain = ctx.createGain();
      this.loudnessMakeupGain.gain.value = 1;

      // Digital Volume Booster (1.0x to 2.0x)
      this.volumeBoostGain = ctx.createGain();
      this.volumeBoostGain.gain.value = 1;

      // Optional Soft-Clip Guard (transparent dry path by default)
      this.softClipDryGain = ctx.createGain();
      this.softClipDryGain.gain.value = 1;
      this.softClipWetGain = ctx.createGain();
      this.softClipWetGain.gain.value = 0;
      this.softClipShaper = ctx.createWaveShaper();
      this.softClipShaper.curve = createSoftClipCurve();
      this.softClipShaper.oversample = '2x';
      this.preLimiterSum = ctx.createGain();
      this.preLimiterSum.gain.value = 1;

      // Dedicated Always-On Safety Limiter (AudioWorklet 5ms Lookahead + Fallback)
      this.safetyLimiter = new SafetyLimiterStage(ctx);

      // Mono/Stereo Mixer (automatically stereo when Spatial != Off)
      this.monoMixer = ctx.createGain();

      // Master Volume * Sleep Fade
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.volume * this.sleepFadeFactor;

      // Real-time Output Peak Analyser
      this.postAnalyser = ctx.createAnalyser();
      this.postAnalyser.fftSize = 512;
      this.analyserBuf = new Float32Array(new ArrayBuffer(this.postAnalyser.fftSize * 4));

      // Wire complete DSP chain
      this.sourceBus.connect(this.inputTrimGain);
      this.inputTrimGain.connect(this.subsonicFilter);
      this.subsonicFilter.connect(this.bassBoostFilter);

      let prev: AudioNode = this.bassBoostFilter;
      for (const f of this.filters) {
        prev.connect(f);
        prev = f;
      }

      prev.connect(this.spatialProcessor.input);
      this.spatialProcessor.output.connect(this.loudnessLowContour);
      this.loudnessLowContour.connect(this.loudnessPresenceContour);
      this.loudnessPresenceContour.connect(this.loudnessCompressor);
      this.loudnessCompressor.connect(this.loudnessMakeupGain);
      this.loudnessMakeupGain.connect(this.volumeBoostGain);

      // Soft-clip parallel bypass
      this.volumeBoostGain.connect(this.softClipDryGain);
      this.softClipDryGain.connect(this.preLimiterSum);
      this.volumeBoostGain.connect(this.softClipShaper);
      this.softClipShaper.connect(this.softClipWetGain);
      this.softClipWetGain.connect(this.preLimiterSum);

      this.preLimiterSum.connect(this.safetyLimiter.input);
      this.safetyLimiter.output.connect(this.monoMixer);
      this.monoMixer.connect(this.masterGain);
      this.masterGain.connect(this.postAnalyser);
      this.postAnalyser.connect(ctx.destination);

      // Apply all persisted DSP parameters cleanly
      this.applyBassBoost();
      this.applyLoudnessStage();
      this.applyVolumeBoost();
      this.applySoftClipGuard();
      this.applySpatialState();
      this.applyMonoState();
      this.applyAutoHeadroomTrim();
      this.applyMasterGain(0.03);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof document === 'undefined') return null;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.preload = 'auto';
      this.audioEl.addEventListener('timeupdate', () => {
        if (this.isLocalFile && this.audioEl && this.onTimeUpdateCb) {
          const dur =
            Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
              ? this.audioEl.duration
              : this.currentTrack?.durationSec || 180;
          this.onTimeUpdateCb(this.audioEl.currentTime, dur);
        }
      });
      this.audioEl.addEventListener('ended', () => {
        if (this.isLocalFile && this.onEndedCb) {
          this.onEndedCb();
        }
      });
      this.audioEl.addEventListener('error', () => {
        if (this.isLocalFile) {
          this.isPlayingState = false;
          this.spatialProcessor?.setPlaying(false);
        }
      });
    }
    const ctx = this.ensureContext();
    if (ctx && this.sourceBus && !this.mediaSourceNode) {
      try {
        this.mediaSourceNode = ctx.createMediaElementSource(this.audioEl);
        this.mediaSourceNode.connect(this.sourceBus);
      } catch {
        // Already attached
      }
    }
    return this.audioEl;
  }

  private applyDeclickEnvelope(fadeIn: boolean) {
    if (!this.ctx || !this.sourceBus) return;
    const now = this.ctx.currentTime;
    this.sourceBus.gain.cancelScheduledValues(now);
    if (fadeIn) {
      this.sourceBus.gain.setValueAtTime(Math.max(0.001, this.sourceBus.gain.value), now);
      this.sourceBus.gain.setTargetAtTime(1.0, now, 0.015);
    } else {
      this.sourceBus.gain.setTargetAtTime(0.001, now, 0.012);
    }
  }

  public loadTrack(track: Track, blobUrl?: string, startSeconds = 0, autoPlay = false) {
    this.applyDeclickEnvelope(false);
    this.stopSynth();
    if (this.audioEl) {
      this.audioEl.pause();
    }

    const mediaSrc = blobUrl || track.streamUrl || null;
    this.currentTrack = track;
    this.currentBlobUrl = mediaSrc;
    this.isLocalFile = Boolean(mediaSrc);
    this.synthElapsedSec = Math.min(startSeconds, track.durationSec);
    this.synthStepIndex = 0;

    if (this.isLocalFile && mediaSrc) {
      const el = this.ensureAudioElement();
      if (el) {
        el.src = mediaSrc;
        el.currentTime = startSeconds;
      }
    }

    if (autoPlay) {
      this.play();
    } else {
      this.isPlayingState = false;
      this.spatialProcessor?.setPlaying(false);
      this.onTimeUpdateCb?.(this.synthElapsedSec, track.durationSec);
    }
  }

  public play() {
    if (!this.currentTrack) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.isPlayingState = true;
    this.spatialProcessor?.setPlaying(true);

    // Smoothly ramp master gain and source bus (zero clicks or sudden loudness jumps)
    this.applyMasterGain(0.035);
    if (this.sourceBus) {
      const now = ctx.currentTime;
      this.sourceBus.gain.cancelScheduledValues(now);
      this.sourceBus.gain.setValueAtTime(0.001, now);
      this.sourceBus.gain.setTargetAtTime(1.0, now, 0.018);
    }

    if (this.isLocalFile && this.currentBlobUrl) {
      const el = this.ensureAudioElement();
      if (el) {
        if (el.src !== this.currentBlobUrl) {
          el.src = this.currentBlobUrl;
        }
        void el.play().catch(() => {});
      }
    } else {
      this.startSynth();
    }
  }

  public pause() {
    this.isPlayingState = false;
    this.spatialProcessor?.setPlaying(false);
    this.applyDeclickEnvelope(false);
    if (this.isLocalFile && this.audioEl) {
      window.setTimeout(() => {
        if (!this.isPlayingState && this.audioEl) {
          this.audioEl.pause();
        }
      }, 28);
    }
    this.stopSynth();
  }

  public seek(seconds: number) {
    if (!this.currentTrack) return;
    const clamped = Math.max(0, Math.min(seconds, this.currentTrack.durationSec));
    if (this.isLocalFile && this.audioEl) {
      this.audioEl.currentTime = clamped;
    } else {
      this.synthElapsedSec = clamped;
      this.onTimeUpdateCb?.(this.synthElapsedSec, this.currentTrack.durationSec);
    }
  }

  // ==================== DSP PARAMETER SETTERS ====================

  public setEq(enabled: boolean, bands: [number, number, number, number, number]) {
    this.eqEnabled = enabled;
    this.eqBands = [...bands] as [number, number, number, number, number];
    if (this.ctx && this.filters.length === 5) {
      const now = this.ctx.currentTime;
      this.filters.forEach((f, idx) => {
        f.gain.setTargetAtTime(enabled ? this.eqBands[idx] : 0, now, 0.03);
      });
    }
    this.applyAutoHeadroomTrim();
  }

  public setBassBoost(pct: number) {
    this.bassBoostPct = Math.max(0, Math.min(100, Math.round(pct)));
    this.applyBassBoost();
    this.applyAutoHeadroomTrim();
  }

  private applyBassBoost() {
    if (!this.ctx || !this.bassBoostFilter) return;
    // 0–100% -> 0 to +10 dB at 80 Hz
    const db = (this.bassBoostPct / 100) * 10;
    this.bassBoostFilter.gain.setTargetAtTime(db, this.ctx.currentTime, 0.04);
  }

  public setLoudnessEnhancer(pct: number) {
    this.loudnessEnhancerPct = Math.max(0, Math.min(100, Math.round(pct)));
    this.applyLoudnessStage();
    this.applyAutoHeadroomTrim();
  }

  public setNormalize(enabled: boolean) {
    this.normalizeEnabled = enabled;
    this.applyLoudnessStage();
  }

  private applyLoudnessStage() {
    if (
      !this.ctx ||
      !this.loudnessCompressor ||
      !this.loudnessLowContour ||
      !this.loudnessPresenceContour ||
      !this.loudnessMakeupGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const tc = 0.045;
    const amt = this.loudnessEnhancerPct / 100; // 0..1

    // Subtle Fletcher-Munson clarity contour scaled by Loudness Enhancer intensity
    this.loudnessLowContour.gain.setTargetAtTime(amt * 2.5, now, tc);
    this.loudnessPresenceContour.gain.setTargetAtTime(amt * 2.2, now, tc);

    if (amt > 0.01) {
      // Active Loudness Enhancer (soft-knee compression + controlled makeup gain)
      const threshold = -16 - amt * 10; // -16 dB down to -26 dB
      const ratio = 2.5 + amt * 2.5;    // 2.5:1 up to 5:1
      const makeupDb = amt * 4.5;       // up to +4.5 dB perceived loudness lift
      const makeupLinear = Math.pow(10, makeupDb / 20);

      this.loudnessCompressor.threshold.setTargetAtTime(threshold, now, tc);
      this.loudnessCompressor.knee.setTargetAtTime(24, now, tc);
      this.loudnessCompressor.ratio.setTargetAtTime(ratio, now, tc);
      this.loudnessMakeupGain.gain.setTargetAtTime(makeupLinear, now, tc);
    } else if (this.normalizeEnabled) {
      // Standard Normalize Volume leveling (safety limiter stays separate downstream)
      this.loudnessCompressor.threshold.setTargetAtTime(-18, now, tc);
      this.loudnessCompressor.knee.setTargetAtTime(18, now, tc);
      this.loudnessCompressor.ratio.setTargetAtTime(4, now, tc);
      this.loudnessMakeupGain.gain.setTargetAtTime(1.12, now, tc);
    } else {
      // Bypass loudness/normalize stage cleanly (dedicated safetyLimiter still protects output!)
      this.loudnessCompressor.threshold.setTargetAtTime(0, now, tc);
      this.loudnessCompressor.ratio.setTargetAtTime(1, now, tc);
      this.loudnessMakeupGain.gain.setTargetAtTime(1.0, now, tc);
    }
  }

  public setVolumeBoost(pct: number) {
    this.volumeBoostPct = Math.max(100, Math.min(200, Math.round(pct)));
    this.applyVolumeBoost();
  }

  private applyVolumeBoost() {
    if (!this.ctx || !this.volumeBoostGain) return;
    // 100% -> 1.0x (0 dB), 200% -> 2.0x (+6.02 dB), ramped smoothly over 50ms
    const linearGain = this.volumeBoostPct / 100;
    this.volumeBoostGain.gain.setTargetAtTime(linearGain, this.ctx.currentTime, 0.05);
  }

  public setSoftClipGuard(enabled: boolean) {
    this.softClipGuard = enabled;
    this.applySoftClipGuard();
  }

  private applySoftClipGuard() {
    if (!this.ctx || !this.softClipDryGain || !this.softClipWetGain) return;
    const now = this.ctx.currentTime;
    this.softClipDryGain.gain.setTargetAtTime(this.softClipGuard ? 0 : 1, now, 0.025);
    this.softClipWetGain.gain.setTargetAtTime(this.softClipGuard ? 1 : 0, now, 0.025);
  }

  public setSpatialMode(mode: SpatialAudioMode) {
    this.spatialMode = mode;
    if (mode !== 'off' && this.monoEnabled) {
      this.monoEnabled = false;
      this.applyMonoState();
    }
    this.applySpatialState();
    this.applyAutoHeadroomTrim();
  }

  public setSpatialSpeed(speed: SpatialSpeed) {
    this.spatialSpeed = speed;
    this.spatialProcessor?.setSpeed(speed);
  }

  private applySpatialState() {
    if (!this.spatialProcessor) return;
    this.spatialProcessor.setSpeed(this.spatialSpeed);
    this.spatialProcessor.setMode(this.spatialMode);
    this.spatialProcessor.setPlaying(this.isPlayingState);
  }

  public setMono(enabled: boolean) {
    this.monoEnabled = enabled;
    if (enabled && this.spatialMode !== 'off') {
      this.spatialMode = 'off';
      this.applySpatialState();
      this.applyAutoHeadroomTrim();
    }
    this.applyMonoState();
  }

  private applyMonoState() {
    if (!this.monoMixer) return;
    const effectiveMono = this.monoEnabled && this.spatialMode === 'off';
    this.monoMixer.channelCountMode = effectiveMono ? 'explicit' : 'max';
    this.monoMixer.channelCount = effectiveMono ? 1 : 2;
  }

  /**
   * Automatic pre-stage headroom compensation prevents stacked EQ (+12dB),
   * Bass Boost (+10dB), and 16D layering from distorting before the limiter.
   */
  private applyAutoHeadroomTrim() {
    let positiveDemandDb = 0;
    if (this.eqEnabled) {
      const positiveEqSum = this.eqBands.reduce((acc, db) => acc + Math.max(0, db), 0);
      positiveDemandDb += positiveEqSum * 0.25;
    }
    positiveDemandDb += (this.bassBoostPct / 100) * 4.5;
    positiveDemandDb += this.spatialProcessor?.getHeadroomDemandDb() || 0;

    const excess = Math.max(0, positiveDemandDb - 3.0);
    const trimDb = -Math.min(9.0, Math.round(excess * 0.65 * 10) / 10);
    this.currentAutoTrimDb = trimDb;

    if (this.ctx && this.inputTrimGain) {
      const linear = Math.pow(10, trimDb / 20);
      this.inputTrimGain.gain.setTargetAtTime(linear, this.ctx.currentTime, 0.04);
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyMasterGain(0.04);
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMasterFade(factor: number) {
    this.sleepFadeFactor = Math.max(0, Math.min(1, factor));
    this.applyMasterGain(0.08);
  }

  private applyMasterGain(timeConstantSec: number) {
    if (!this.ctx || !this.masterGain) return;
    const target = this.volume * this.sleepFadeFactor;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstantSec);
  }

  public isPlaying(): boolean {
    return this.isPlayingState;
  }

  // ==================== REAL-TIME TELEMETRY & METERING ====================

  public getTelemetry(): AudioTelemetry {
    let postPeakDb = -60;
    if (this.isPlayingState && this.postAnalyser && this.analyserBuf) {
      this.postAnalyser.getFloatTimeDomainData(this.analyserBuf);
      let peak = 0;
      for (let i = 0; i < this.analyserBuf.length; i++) {
        const v = Math.abs(this.analyserBuf[i]);
        if (v > peak) peak = v;
      }
      postPeakDb = peak > 1e-5 ? Math.max(-60, Math.min(0, 20 * Math.log10(peak))) : -60;
    }

    const lim = this.safetyLimiter
      ? this.safetyLimiter.readTelemetry(postPeakDb, this.isPlayingState)
      : {
          inputPeakDb: -60,
          outputPeakDb: -60,
          gainReductionDb: 0,
          headroomDb: 59.5,
          limiterActive: false,
          limiterMode: 'compressor' as const,
        };

    const effectiveBoostDb = Math.round(20 * Math.log10(this.volumeBoostPct / 100) * 10) / 10;

    return {
      ...lim,
      autoTrimDb: this.currentAutoTrimDb,
      effectiveBoostDb,
    };
  }

  public subscribeTelemetry(listener: (telemetry: AudioTelemetry) => void): () => void {
    this.telemetryListeners.add(listener);
    listener(this.getTelemetry());

    if (this.telemetryTimer === null && typeof window !== 'undefined') {
      this.telemetryTimer = window.setInterval(() => {
        if (this.telemetryListeners.size === 0) return;
        const snapshot = this.getTelemetry();
        this.telemetryListeners.forEach((cb) => cb(snapshot));
      }, 75); // ~13–15 Hz smooth metering with minimal CPU overhead
    }

    return () => {
      this.telemetryListeners.delete(listener);
      if (this.telemetryListeners.size === 0 && this.telemetryTimer !== null) {
        window.clearInterval(this.telemetryTimer);
        this.telemetryTimer = null;
      }
    };
  }

  // ==================== BUILT-IN PROCEDURAL SYNTH ====================

  private startSynth() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sourceBus || !this.currentTrack) return;
    this.stopSynth();

    const profile = this.currentTrack.synthProfile;

    // Warm tanpura-inspired dual drone
    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.001, ctx.currentTime);
    droneGain.gain.exponentialRampToValueAtTime(0.11 * profile.padWarmth, ctx.currentTime + 0.6);

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 520;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = profile.rootHz;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = profile.rootHz * 1.5;

    osc1.connect(droneFilter);
    osc2.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(this.sourceBus);

    osc1.start();
    osc2.start();
    this.droneOsc1 = osc1;
    this.droneOsc2 = osc2;
    this.droneGain = droneGain;

    const stepMs = Math.round((60 / profile.bpm) * 1000 * 0.5);
    const playStep = () => {
      if (!this.ctx || !this.sourceBus || !this.isPlayingState || !this.currentTrack) return;
      const now = this.ctx.currentTime;
      const step = this.synthStepIndex++;
      const scale = profile.scaleRatios;

      const melodyPattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 4, 6, 5, 4, 2, 3, 0];
      if (step % 2 === 0 || step % 7 === 0) {
        const deg = melodyPattern[step % melodyPattern.length] % scale.length;
        const octave = step % 8 === 6 ? 2 : 1;
        const freq = profile.rootHz * 2 * scale[deg] * octave;

        const noteOsc = this.ctx.createOscillator();
        const noteGain = this.ctx.createGain();
        const noteFilter = this.ctx.createBiquadFilter();

        noteOsc.type = profile.wave;
        noteOsc.frequency.setValueAtTime(freq, now);

        noteFilter.type = 'lowpass';
        noteFilter.frequency.setValueAtTime(1900, now);
        noteFilter.frequency.exponentialRampToValueAtTime(420, now + 1.1);

        noteGain.gain.setValueAtTime(0.0008, now);
        noteGain.gain.linearRampToValueAtTime(0.11, now + 0.03);
        noteGain.gain.exponentialRampToValueAtTime(0.0008, now + 1.35);

        noteOsc.connect(noteFilter);
        noteFilter.connect(noteGain);
        noteGain.connect(this.sourceBus);

        noteOsc.start(now);
        noteOsc.stop(now + 1.4);
      }

      if (profile.pulse && step % 4 === 0) {
        const kickOsc = this.ctx.createOscillator();
        const kickGain = this.ctx.createGain();
        kickOsc.type = 'sine';
        kickOsc.frequency.setValueAtTime(108, now);
        kickOsc.frequency.exponentialRampToValueAtTime(48, now + 0.16);

        kickGain.gain.setValueAtTime(0.001, now);
        kickGain.gain.linearRampToValueAtTime(0.16, now + 0.012);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

        kickOsc.connect(kickGain);
        kickGain.connect(this.sourceBus);
        kickOsc.start(now);
        kickOsc.stop(now + 0.24);
      }
    };

    playStep();
    this.synthStepTimer = window.setInterval(playStep, stepMs);

    this.synthTickTimer = window.setInterval(() => {
      if (!this.isPlayingState || !this.currentTrack) return;
      this.synthElapsedSec += 0.25;
      if (this.synthElapsedSec >= this.currentTrack.durationSec) {
        this.synthElapsedSec = this.currentTrack.durationSec;
        this.onTimeUpdateCb?.(this.synthElapsedSec, this.currentTrack.durationSec);
        this.onEndedCb?.();
      } else {
        this.onTimeUpdateCb?.(this.synthElapsedSec, this.currentTrack.durationSec);
      }
    }, 250);
  }

  private stopSynth() {
    if (this.synthStepTimer !== null) {
      window.clearInterval(this.synthStepTimer);
      this.synthStepTimer = null;
    }
    if (this.synthTickTimer !== null) {
      window.clearInterval(this.synthTickTimer);
      this.synthTickTimer = null;
    }
    if (this.droneGain && this.ctx) {
      try {
        this.droneGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.droneGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
      } catch {
        // Ignore cleanup errors
      }
    }
    const o1 = this.droneOsc1;
    const o2 = this.droneOsc2;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.droneGain = null;
    window.setTimeout(() => {
      try {
        o1?.stop();
        o2?.stop();
      } catch {
        // Already stopped
      }
    }, 120);
  }

  // ==================== FULL CLEANUP & DISPOSAL ====================

  public dispose() {
    this.pause();
    if (this.telemetryTimer !== null) {
      window.clearInterval(this.telemetryTimer);
      this.telemetryTimer = null;
    }
    this.telemetryListeners.clear();
    this.spatialProcessor?.dispose();
    this.safetyLimiter?.dispose();

    const nodes: Array<AudioNode | null> = [
      this.mediaSourceNode,
      this.sourceBus,
      this.inputTrimGain,
      this.subsonicFilter,
      this.bassBoostFilter,
      ...this.filters,
      this.loudnessLowContour,
      this.loudnessPresenceContour,
      this.loudnessCompressor,
      this.loudnessMakeupGain,
      this.volumeBoostGain,
      this.softClipDryGain,
      this.softClipWetGain,
      this.softClipShaper,
      this.preLimiterSum,
      this.monoMixer,
      this.masterGain,
      this.postAnalyser,
    ];
    nodes.forEach((n) => {
      try {
        n?.disconnect();
      } catch {
        // Already disconnected
      }
    });

    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.mediaSourceNode = null;
    this.spatialProcessor = null;
    this.safetyLimiter = null;
    this.filters = [];
  }
}

export const audioEngine = new DhunAudioEngine();
