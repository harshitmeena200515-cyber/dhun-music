import type { SpatialAudioMode, SpatialSpeed } from '../types';

const SPEED_RAD_PER_SEC: Record<SpatialSpeed, number> = {
  slow: (Math.PI * 2) / 14,   // ~14s full orbit
  normal: (Math.PI * 2) / 9,  // ~9s full orbit
  fast: (Math.PI * 2) / 5.5,  // ~5.5s full orbit
};

/**
 * 8D & 16D Spatial Audio Processor with 120 Hz Bass-Mono Crossover.
 * - Sub-bass (< 120 Hz) stays centered to preserve punch and prevent ear fatigue.
 * - 8D: Single HRTF (or StereoPanner fallback) circular orbit + early reflections.
 * - 16D: Dual counter-rotating layers + elevation shimmer + micro-Haas ambience
 *   with automatic -2.5 dB level compensation.
 * - Clean 60 ms wet/dry crossfade; zero idle CPU when paused, hidden, or Off.
 */
export class SpatialProcessor {
  public readonly input: GainNode;
  public readonly output: GainNode;

  private readonly ctx: AudioContext;
  private readonly dryGain: GainNode;
  private readonly wetInputGain: GainNode;

  // 120 Hz Bass-Mono Crossover (24 dB/oct Linkwitz-style cascade)
  private readonly lowPass1: BiquadFilterNode;
  private readonly lowPass2: BiquadFilterNode;
  private readonly lowCenterGain: GainNode;

  private readonly highPass1: BiquadFilterNode;
  private readonly highPass2: BiquadFilterNode;

  // Primary orbit layer (8D + 16D primary)
  private readonly primaryPanner: PannerNode | StereoPannerNode;
  private readonly usesHrtf: boolean;
  private readonly primaryGain: GainNode;

  // Early reflections (lightweight stereo room externalization)
  private readonly reflDelayL: DelayNode;
  private readonly reflDelayR: DelayNode;
  private readonly reflFilter: BiquadFilterNode;
  private readonly reflMerger: ChannelMergerNode;
  private readonly reflGain: GainNode;

  // Secondary counter-orbit layer (16D only)
  private readonly secBandLow: BiquadFilterNode;
  private readonly secBandHigh: BiquadFilterNode;
  private readonly secPanner: StereoPannerNode;
  private readonly secSplitter: ChannelSplitterNode;
  private readonly secHaasL: DelayNode;
  private readonly secHaasR: DelayNode;
  private readonly secMerger: ChannelMergerNode;
  private readonly secGain: GainNode;

  private readonly spatialSumGain: GainNode;

  private mode: SpatialAudioMode = 'off';
  private speed: SpatialSpeed = 'normal';
  private playing = false;
  private angle = 0;
  private lastTickMs = 0;
  private orbitTimer: number | null = null;
  private disposed = false;

  private readonly handleVisibilityChange = () => {
    this.syncOrbitLoop();
  };

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;

    this.wetInputGain = ctx.createGain();
    this.wetInputGain.gain.value = 0;

    this.spatialSumGain = ctx.createGain();
    this.spatialSumGain.gain.value = 0.94;

    // 1. Dry bypass path
    this.input.connect(this.dryGain);
    this.dryGain.connect(this.output);

    // 2. Wet path -> 120 Hz crossover
    this.input.connect(this.wetInputGain);

    this.lowPass1 = ctx.createBiquadFilter();
    this.lowPass1.type = 'lowpass';
    this.lowPass1.frequency.value = 120;
    this.lowPass1.Q.value = 0.707;

    this.lowPass2 = ctx.createBiquadFilter();
    this.lowPass2.type = 'lowpass';
    this.lowPass2.frequency.value = 120;
    this.lowPass2.Q.value = 0.707;

    this.lowCenterGain = ctx.createGain();
    this.lowCenterGain.gain.value = 1;

    this.wetInputGain.connect(this.lowPass1);
    this.lowPass1.connect(this.lowPass2);
    this.lowPass2.connect(this.lowCenterGain);
    this.lowCenterGain.connect(this.spatialSumGain);

    this.highPass1 = ctx.createBiquadFilter();
    this.highPass1.type = 'highpass';
    this.highPass1.frequency.value = 120;
    this.highPass1.Q.value = 0.707;

    this.highPass2 = ctx.createBiquadFilter();
    this.highPass2.type = 'highpass';
    this.highPass2.frequency.value = 120;
    this.highPass2.Q.value = 0.707;

    this.wetInputGain.connect(this.highPass1);
    this.highPass1.connect(this.highPass2);

    // 3. Primary Orbit (HRTF PannerNode with graceful StereoPanner fallback)
    let panner: PannerNode | StereoPannerNode;
    let hrtf = false;
    try {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 1;
      p.maxDistance = 10;
      p.rolloffFactor = 0.85;
      p.positionX.value = 0;
      p.positionY.value = 0.1;
      p.positionZ.value = 1.4;
      panner = p;
      hrtf = true;
    } catch {
      panner = ctx.createStereoPanner();
    }
    this.primaryPanner = panner;
    this.usesHrtf = hrtf;

    this.primaryGain = ctx.createGain();
    this.primaryGain.gain.value = 0.92;

    this.highPass2.connect(this.primaryPanner);
    this.primaryPanner.connect(this.primaryGain);
    this.primaryGain.connect(this.spatialSumGain);

    // 4. Subtle stereo early reflections (externalizes headphone stage)
    this.reflFilter = ctx.createBiquadFilter();
    this.reflFilter.type = 'lowpass';
    this.reflFilter.frequency.value = 4200;

    this.reflDelayL = ctx.createDelay(0.1);
    this.reflDelayL.delayTime.value = 0.017;

    this.reflDelayR = ctx.createDelay(0.1);
    this.reflDelayR.delayTime.value = 0.029;

    this.reflMerger = ctx.createChannelMerger(2);
    this.reflGain = ctx.createGain();
    this.reflGain.gain.value = 0.15;

    this.highPass2.connect(this.reflFilter);
    this.reflFilter.connect(this.reflDelayL);
    this.reflFilter.connect(this.reflDelayR);
    this.reflDelayL.connect(this.reflMerger, 0, 0);
    this.reflDelayR.connect(this.reflMerger, 0, 1);
    this.reflMerger.connect(this.reflGain);
    this.reflGain.connect(this.spatialSumGain);

    // 5. Secondary Counter-Orbit + Micro-Haas Air Layer (16D only)
    this.secBandLow = ctx.createBiquadFilter();
    this.secBandLow.type = 'highpass';
    this.secBandLow.frequency.value = 260;

    this.secBandHigh = ctx.createBiquadFilter();
    this.secBandHigh.type = 'lowpass';
    this.secBandHigh.frequency.value = 9800;

    this.secPanner = ctx.createStereoPanner();
    this.secSplitter = ctx.createChannelSplitter(2);
    this.secHaasL = ctx.createDelay(0.05);
    this.secHaasL.delayTime.value = 0.011;
    this.secHaasR = ctx.createDelay(0.05);
    this.secHaasR.delayTime.value = 0.019;
    this.secMerger = ctx.createChannelMerger(2);

    this.secGain = ctx.createGain();
    this.secGain.gain.value = 0;

    this.highPass2.connect(this.secBandLow);
    this.secBandLow.connect(this.secBandHigh);
    this.secBandHigh.connect(this.secPanner);
    this.secPanner.connect(this.secSplitter);
    this.secSplitter.connect(this.secHaasL, 0);
    this.secSplitter.connect(this.secHaasR, 1);
    this.secHaasL.connect(this.secMerger, 0, 0);
    this.secHaasR.connect(this.secMerger, 0, 1);
    this.secMerger.connect(this.secGain);
    this.secGain.connect(this.spatialSumGain);

    this.spatialSumGain.connect(this.output);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  public setMode(mode: SpatialAudioMode): void {
    this.mode = mode;
    if (this.disposed) return;

    const now = this.ctx.currentTime;
    const tc = 0.035; // ~60ms smooth crossfade settling

    if (mode === 'off') {
      this.dryGain.gain.setTargetAtTime(1, now, tc);
      this.wetInputGain.gain.setTargetAtTime(0, now, tc);
      this.secGain.gain.setTargetAtTime(0, now, tc);
      this.resetPanCenter(now);
    } else if (mode === '8d') {
      this.dryGain.gain.setTargetAtTime(0, now, tc);
      this.wetInputGain.gain.setTargetAtTime(1, now, tc);
      this.primaryGain.gain.setTargetAtTime(0.94, now, tc);
      this.reflGain.gain.setTargetAtTime(0.16, now, tc);
      this.secGain.gain.setTargetAtTime(0, now, tc);
      this.spatialSumGain.gain.setTargetAtTime(0.94, now, tc);
    } else {
      // 16D dual counter-orbit + elevation + micro-Haas ambience with -2.5 dB level compensation
      this.dryGain.gain.setTargetAtTime(0, now, tc);
      this.wetInputGain.gain.setTargetAtTime(1, now, tc);
      this.primaryGain.gain.setTargetAtTime(0.84, now, tc);
      this.reflGain.gain.setTargetAtTime(0.22, now, tc);
      this.secGain.gain.setTargetAtTime(0.52, now, tc);
      this.spatialSumGain.gain.setTargetAtTime(0.75, now, tc);
    }

    this.syncOrbitLoop();
  }

  public setSpeed(speed: SpatialSpeed): void {
    this.speed = speed;
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    this.syncOrbitLoop();
  }

  public getHeadroomDemandDb(): number {
    if (this.mode === '16d') return 3.5;
    if (this.mode === '8d') return 1.5;
    return 0;
  }

  private resetPanCenter(now: number): void {
    if (this.usesHrtf) {
      const p = this.primaryPanner as PannerNode;
      p.positionX.setTargetAtTime(0, now, 0.05);
      p.positionY.setTargetAtTime(0.1, now, 0.05);
      p.positionZ.setTargetAtTime(1.4, now, 0.05);
    } else {
      (this.primaryPanner as StereoPannerNode).pan.setTargetAtTime(0, now, 0.05);
    }
    this.secPanner.pan.setTargetAtTime(0, now, 0.05);
  }

  private syncOrbitLoop(): void {
    const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const shouldRun = !this.disposed && this.mode !== 'off' && this.playing && !isHidden;

    if (!shouldRun) {
      if (this.orbitTimer !== null) {
        window.clearInterval(this.orbitTimer);
        this.orbitTimer = null;
      }
      return;
    }

    if (this.orbitTimer !== null) return;
    this.lastTickMs = performance.now();

    this.orbitTimer = window.setInterval(() => {
      if (this.disposed || this.mode === 'off' || !this.playing) return;
      const nowMs = performance.now();
      const dt = Math.min(0.1, Math.max(0.005, (nowMs - this.lastTickMs) / 1000));
      this.lastTickMs = nowMs;

      const omega = SPEED_RAD_PER_SEC[this.speed] || SPEED_RAD_PER_SEC.normal;
      this.angle = (this.angle + omega * dt) % (Math.PI * 200);

      const audioNow = this.ctx.currentTime;
      const radius = this.mode === '16d' ? 1.55 : 1.35;
      const x = Math.sin(this.angle) * radius;
      const z = Math.cos(this.angle) * radius;
      const y = this.mode === '16d' ? Math.sin(this.angle * 2) * 0.45 : 0.1;

      if (this.usesHrtf) {
        const p = this.primaryPanner as PannerNode;
        p.positionX.setTargetAtTime(x, audioNow, 0.04);
        p.positionY.setTargetAtTime(y, audioNow, 0.04);
        p.positionZ.setTargetAtTime(z, audioNow, 0.04);
      } else {
        (this.primaryPanner as StereoPannerNode).pan.setTargetAtTime(
          Math.sin(this.angle) * 0.88,
          audioNow,
          0.04,
        );
      }

      if (this.mode === '16d') {
        const counterPan = Math.sin(-this.angle * 0.75 + Math.PI * 0.5) * 0.92;
        this.secPanner.pan.setTargetAtTime(counterPan, audioNow, 0.04);
      }
    }, 33); // ~30 Hz control rate smoothed to audio rate by setTargetAtTime
  }

  public dispose(): void {
    this.disposed = true;
    if (this.orbitTimer !== null) {
      window.clearInterval(this.orbitTimer);
      this.orbitTimer = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    const nodes: AudioNode[] = [
      this.input,
      this.dryGain,
      this.wetInputGain,
      this.lowPass1,
      this.lowPass2,
      this.lowCenterGain,
      this.highPass1,
      this.highPass2,
      this.primaryPanner,
      this.primaryGain,
      this.reflFilter,
      this.reflDelayL,
      this.reflDelayR,
      this.reflMerger,
      this.reflGain,
      this.secBandLow,
      this.secBandHigh,
      this.secPanner,
      this.secSplitter,
      this.secHaasL,
      this.secHaasR,
      this.secMerger,
      this.secGain,
      this.spatialSumGain,
      this.output,
    ];
    nodes.forEach((n) => {
      try {
        n.disconnect();
      } catch {
        // Already disconnected
      }
    });
  }
}
