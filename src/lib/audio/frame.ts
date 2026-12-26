import {
  dbFromRms,
  detectPitch,
  downsample,
  peakOf,
  PITCHED_DB,
  QUIETEST_VOICE_DB,
  rmsOf,
  spectrumShape,
  stepGate,
  type GateState,
} from "./signal";
import type { Sample } from "../coach/metrics";

export type FrameInput = {
  /** One AnalyserNode time-domain buffer, length equal to the FFT size. */
  timeDomain: Float32Array;
  /** One AnalyserNode frequency-domain buffer in dB, length fftSize / 2. */
  freqDb: Float32Array;
  sampleRate: number;
  gate: GateState;
  /** Milliseconds since the pass started. */
  t: number;
  /** Milliseconds since the previous frame. */
  dtMs: number;
  /** Downsample factor used for the pitch estimate (1 when already cheap). */
  pitchFactor: number;
};

export type FrameResult = {
  sample: Sample;
  gate: GateState;
};

/**
 * Turns one analyser frame into a coach sample and the next gate state.
 * Pure and DOM-free so the whole per-frame path can be unit-tested and
 * benchmarked off a live microphone. The fftSize is taken from the time buffer
 * length, which the AnalyserNode guarantees equals `fftSize`.
 */
export function analyzeFrame(input: FrameInput): FrameResult {
  const { timeDomain, freqDb, sampleRate, gate, t, dtMs, pitchFactor } = input;
  const rms = rmsOf(timeDomain);
  const dbfs = dbFromRms(rms);
  const clipped = peakOf(timeDomain) > 0.97;

  const pitchedBuffer = pitchFactor > 1 ? downsample(timeDomain, pitchFactor) : timeDomain;
  const pitchRate = sampleRate / (pitchFactor > 1 ? pitchFactor : 1);
  // The gate ignores pitch this close to the room noise, so there is no need to look for it.
  const pitch = dbfs > Math.max(QUIETEST_VOICE_DB, gate.noiseDb + PITCHED_DB) ? detectPitch(pitchedBuffer, pitchRate) : null;
  const nextGate = stepGate(gate, dbfs, dtMs, Boolean(pitch && pitch.clarity >= 0.62));

  const shape = spectrumShape(freqDb, sampleRate, timeDomain.length);

  return {
    sample: {
      t,
      dbfs,
      speaking: nextGate.speaking,
      pitchHz: nextGate.speaking && pitch ? pitch.hz : null,
      consonantRatio: nextGate.speaking ? shape.consonantRatio : 0,
      clipped,
      noiseDb: nextGate.noiseDb,
    },
    gate: nextGate,
  };
}

/** Picks a pitch downsample factor that keeps YIN work bounded on fast rates. */
export function pitchFactorFor(sampleRate: number): number {
  return sampleRate > 32000 ? 3 : 1;
}
