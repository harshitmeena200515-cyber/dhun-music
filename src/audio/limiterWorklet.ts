import type { LimiterEngineMode } from '../types';

export interface LimiterTelemetrySample {
  inputPeakDb: number;
  outputPeakDb: number;
  gainReductionDb: number;
  headroomDb: number;
  limiterActive: boolean;
  limiterMode: LimiterEngineMode;
}

const CEILING_DB = -0.5;
const CEILING_LINEAR = Math.pow(10, CEILING_DB / 20); // ~0.94406

/**
 * Self-contained AudioWorkletProcessor implementing a 5 ms stereo-linked
 * lookahead brickwall limiter with -0.5 dBFS ceiling and ~15 Hz metering.
 */
const LOOKAHEAD_LIMITER_PROCESSOR_CODE = `
class DhunLookaheadLimiterProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ceiling = ${CEILING_LINEAR};
    this.ceilingDb = ${CEILING_DB};
    this.lookaheadSamples = Math.max(16, Math.round(sampleRate * 0.005));
    this.bufL = new Float32Array(this.lookaheadSamples);
    this.bufR = new Float32Array(this.lookaheadSamples);
    this.peakRing = new Float32Array(this.lookaheadSamples);
    this.writeIdx = 0;
    this.windowMax = 0;
    this.currentGain = 1.0;

    // Attack reaches target within lookahead window; smooth 80ms release
    this.attackCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.0012));
    this.releaseCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.08));

    // Throttled telemetry (~15 Hz)
    this.reportIntervalSamples = Math.max(1024, Math.round(sampleRate / 15));
    this.sampleCounter = 0;
    this.maxInPeak = 0;
    this.maxOutPeak = 0;
    this.minGain = 1.0;
  }

  recomputeWindowMax() {
    let m = 0;
    const ring = this.peakRing;
    for (let j = 0; j < ring.length; j++) {
      if (ring[j] > m) m = ring[j];
    }
    this.windowMax = m;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const outL = output[0];
    const outR = output.length > 1 ? output[1] : null;
    const inL = input && input.length > 0 ? input[0] : null;
    const inR = input && input.length > 1 ? input[1] : inL;
    const frameCount = outL.length;

    const len = this.lookaheadSamples;
    const bufL = this.bufL;
    const bufR = this.bufR;
    const peakRing = this.peakRing;
    const ceiling = this.ceiling;
    const attackCoeff = this.attackCoeff;
    const releaseCoeff = this.releaseCoeff;

    let writeIdx = this.writeIdx;
    let windowMax = this.windowMax;
    let currentGain = this.currentGain;
    let maxInPeak = this.maxInPeak;
    let maxOutPeak = this.maxOutPeak;
    let minGain = this.minGain;

    for (let i = 0; i < frameCount; i++) {
      const sL = inL ? inL[i] : 0;
      const sR = inR ? inR[i] : 0;

      // Stereo-linked peak detection (preserves 8D/16D stereo image)
      const absL = sL < 0 ? -sL : sL;
      const absR = sR < 0 ? -sR : sR;
      const samplePeak = absL > absR ? absL : absR;
      if (samplePeak > maxInPeak) maxInPeak = samplePeak;

      // Read oldest delayed sample before overwriting circular slot
      const delayedL = bufL[writeIdx];
      const delayedR = bufR[writeIdx];
      const evictedPeak = peakRing[writeIdx];

      bufL[writeIdx] = sL;
      bufR[writeIdx] = sR;
      peakRing[writeIdx] = samplePeak;

      if (samplePeak >= windowMax) {
        windowMax = samplePeak;
      } else if (evictedPeak >= windowMax - 1e-7) {
        let m = 0;
        for (let j = 0; j < len; j++) {
          if (peakRing[j] > m) m = peakRing[j];
        }
        windowMax = m;
      }

      const targetGain = windowMax > ceiling ? ceiling / windowMax : 1.0;
      if (targetGain < currentGain) {
        currentGain = targetGain + (currentGain - targetGain) * attackCoeff;
      } else {
        currentGain = targetGain + (currentGain - targetGain) * releaseCoeff;
      }
      if (currentGain < minGain) minGain = currentGain;

      // Apply stereo-linked gain + absolute brickwall ceiling safety clamp
      let yL = delayedL * currentGain;
      let yR = delayedR * currentGain;
      if (yL > ceiling) yL = ceiling;
      else if (yL < -ceiling) yL = -ceiling;
      if (yR > ceiling) yR = ceiling;
      else if (yR < -ceiling) yR = -ceiling;

      outL[i] = yL;
      if (outR) outR[i] = yR;

      const outAbsL = yL < 0 ? -yL : yL;
      const outAbsR = yR < 0 ? -yR : yR;
      const outPeak = outAbsL > outAbsR ? outAbsL : outAbsR;
      if (outPeak > maxOutPeak) maxOutPeak = outPeak;

      writeIdx++;
      if (writeIdx >= len) writeIdx = 0;
    }

    this.writeIdx = writeIdx;
    this.windowMax = windowMax;
    this.currentGain = currentGain;
    this.maxInPeak = maxInPeak;
    this.maxOutPeak = maxOutPeak;
    this.minGain = minGain;

    this.sampleCounter += frameCount;
    if (this.sampleCounter >= this.reportIntervalSamples) {
      const toDb = (lin) => (lin > 1e-5 ? 20 * Math.log10(lin) : -60);
      const inputPeakDb = Math.max(-60, Math.min(18, toDb(this.maxInPeak)));
      const outputPeakDb = Math.max(-60, Math.min(0, toDb(this.maxOutPeak)));
      const gainReductionDb = Math.min(0, toDb(this.minGain));
      const headroomDb = Math.max(0, this.ceilingDb - outputPeakDb);

      this.port.postMessage({
        inputPeakDb,
        outputPeakDb,
        gainReductionDb,
        headroomDb,
        limiterActive: gainReductionDb <= -0.35,
      });

      this.sampleCounter = 0;
      this.maxInPeak = 0;
      this.maxOutPeak = 0;
      this.minGain = 1.0;
    }

    return true;
  }
}

registerProcessor('dhun-lookahead-limiter', DhunLookaheadLimiterProcessor);
`;

const loadedContexts = new WeakSet<AudioContext>();

/**
 * Always-on dedicated safety limiter stage.
 * Boots immediately with a tightly tuned DynamicsCompressorNode fallback so
 * audio plays with zero latency, then upgrades seamlessly via 30 ms crossfade
 * to the 5 ms lookahead AudioWorklet limiter when supported.
 */
export class SafetyLimiterStage {
  public readonly input: GainNode;
  public readonly output: GainNode;

  private readonly ctx: AudioContext;
  private readonly fallbackCompressor: DynamicsCompressorNode;
  private readonly fallbackGain: GainNode;
  private workletNode: AudioWorkletNode | null = null;
  private workletGain: GainNode | null = null;
  private mode: LimiterEngineMode = 'compressor';
  private disposed = false;

  private latestWorkletTelemetry: LimiterTelemetrySample = {
    inputPeakDb: -60,
    outputPeakDb: -60,
    gainReductionDb: 0,
    headroomDb: 59.5,
    limiterActive: false,
    limiterMode: 'compressor',
  };

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();

    // Always-on fallback limiter (active immediately on frame 0)
    this.fallbackCompressor = ctx.createDynamicsCompressor();
    this.fallbackCompressor.threshold.value = -1.5;
    this.fallbackCompressor.knee.value = 0;
    this.fallbackCompressor.ratio.value = 20;
    this.fallbackCompressor.attack.value = 0.001;
    this.fallbackCompressor.release.value = 0.08;

    this.fallbackGain = ctx.createGain();
    this.fallbackGain.gain.value = 1;

    this.input.connect(this.fallbackCompressor);
    this.fallbackCompressor.connect(this.fallbackGain);
    this.fallbackGain.connect(this.output);

    void this.upgradeToAudioWorklet();
  }

  private async upgradeToAudioWorklet(): Promise<void> {
    if (this.disposed) return;
    if (
      typeof window === 'undefined' ||
      typeof AudioWorkletNode === 'undefined' ||
      !this.ctx.audioWorklet
    ) {
      return;
    }

    let blobUrl: string | null = null;
    try {
      if (!loadedContexts.has(this.ctx)) {
        const blob = new Blob([LOOKAHEAD_LIMITER_PROCESSOR_CODE], {
          type: 'application/javascript',
        });
        blobUrl = URL.createObjectURL(blob);
        await this.ctx.audioWorklet.addModule(blobUrl);
        loadedContexts.add(this.ctx);
      }

      if (this.disposed) return;

      const node = new AudioWorkletNode(this.ctx, 'dhun-lookahead-limiter', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });

      const workletGain = this.ctx.createGain();
      workletGain.gain.setValueAtTime(0, this.ctx.currentTime);

      node.port.onmessage = (evt: MessageEvent) => {
        if (this.disposed) return;
        const d = evt.data as Partial<LimiterTelemetrySample> | undefined;
        if (!d) return;
        this.latestWorkletTelemetry = {
          inputPeakDb: typeof d.inputPeakDb === 'number' ? d.inputPeakDb : -60,
          outputPeakDb: typeof d.outputPeakDb === 'number' ? d.outputPeakDb : -60,
          gainReductionDb: typeof d.gainReductionDb === 'number' ? d.gainReductionDb : 0,
          headroomDb: typeof d.headroomDb === 'number' ? d.headroomDb : 59.5,
          limiterActive: Boolean(d.limiterActive),
          limiterMode: 'worklet',
        };
      };

      this.input.connect(node);
      node.connect(workletGain);
      workletGain.connect(this.output);

      // Glitch-free 30ms crossfade from fallback compressor to lookahead AudioWorklet
      const now = this.ctx.currentTime;
      workletGain.gain.setTargetAtTime(1, now, 0.012);
      this.fallbackGain.gain.setTargetAtTime(0, now, 0.012);

      this.workletNode = node;
      this.workletGain = workletGain;
      this.mode = 'worklet';
      this.latestWorkletTelemetry.limiterMode = 'worklet';

      window.setTimeout(() => {
        if (this.disposed || this.mode !== 'worklet') return;
        try {
          this.fallbackCompressor.disconnect();
          this.fallbackGain.disconnect();
        } catch {
          // Already disconnected
        }
      }, 150);
    } catch {
      // Remain transparently on fallback DynamicsCompressorNode
      this.mode = 'compressor';
    } finally {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    }
  }

  public getMode(): LimiterEngineMode {
    return this.mode;
  }

  public readTelemetry(postPeakDb: number, isPlaying: boolean): LimiterTelemetrySample {
    if (!isPlaying) {
      return {
        inputPeakDb: -60,
        outputPeakDb: -60,
        gainReductionDb: 0,
        headroomDb: 59.5,
        limiterActive: false,
        limiterMode: this.mode,
      };
    }

    if (this.mode === 'worklet') {
      return { ...this.latestWorkletTelemetry, limiterMode: 'worklet' };
    }

    const reductionDb = Math.min(0, this.fallbackCompressor.reduction || 0);
    const outDb = Math.max(-60, Math.min(0, postPeakDb));
    const inDb = Math.max(-60, Math.min(18, outDb - reductionDb));
    const headroomDb = Math.max(0, CEILING_DB - outDb);

    return {
      inputPeakDb: inDb,
      outputPeakDb: outDb,
      gainReductionDb: reductionDb,
      headroomDb,
      limiterActive: reductionDb <= -0.35,
      limiterMode: 'compressor',
    };
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.input.disconnect();
      this.fallbackCompressor.disconnect();
      this.fallbackGain.disconnect();
      if (this.workletNode) {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      }
      this.workletGain?.disconnect();
      this.output.disconnect();
    } catch {
      // Ignore cleanup errors
    }
  }
}
