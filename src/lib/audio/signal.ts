export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) return (sorted[mid - 1] + sorted[mid]) / 2;
  return sorted[mid];
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const idx = clamp((sorted.length - 1) * p, 0, sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] * (1 - (idx - lo)) + sorted[hi] * (idx - lo);
}

export function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  let mean = 0;
  for (const value of values) mean += value;
  mean /= values.length;
  let acc = 0;
  for (const value of values) {
    const d = value - mean;
    acc += d * d;
  }
  return Math.sqrt(acc / values.length);
}

export function rmsOf(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / Math.max(1, samples.length));
}

export function peakOf(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const mag = Math.abs(samples[i]);
    if (mag > peak) peak = mag;
  }
  return peak;
}

export function dbFromRms(rms: number): number {
  return 20 * Math.log10(Math.max(rms, 1e-8));
}

export function downsample(samples: Float32Array, factor: number): Float32Array {
  if (factor <= 1) return samples;
  const outLen = Math.floor(samples.length / factor);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    let sum = 0;
    const base = i * factor;
    for (let j = 0; j < factor; j++) sum += samples[base + j];
    out[i] = sum / factor;
  }
  return out;
}

/** Under this a buffer holds no voice, not even on a very quiet microphone. */
export const QUIETEST_VOICE_DB = -85;

/**
 * YIN fundamental-frequency estimate for a speech-range voice.
 * Returns null when the buffer is quiet, noisy, or outside 75–420 Hz.
 */
export function detectPitch(
  samples: Float32Array,
  sampleRate: number,
): { hz: number; clarity: number } | null {
  const n = samples.length;
  if (n < 256 || sampleRate < 1000) return null;

  let energy = 0;
  for (let i = 0; i < n; i++) energy += samples[i] * samples[i];
  if (dbFromRms(Math.sqrt(energy / n)) < QUIETEST_VOICE_DB) return null;

  const minHz = 75;
  const maxHz = 420;
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxLag = Math.min(Math.floor(n / 2) - 1, Math.floor(sampleRate / minHz));
  if (maxLag <= minLag + 1) return null;

  const diff = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0;
    const limit = n - tau;
    for (let i = 0; i < limit; i++) {
      const delta = samples[i] - samples[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  const yin = new Float32Array(maxLag + 1);
  yin[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    running += diff[tau];
    yin[tau] = running === 0 ? 1 : (diff[tau] * tau) / running;
  }

  const threshold = 0.15;
  let tau = -1;
  for (let t = minLag; t <= maxLag; t++) {
    if (yin[t] < threshold) {
      while (t + 1 <= maxLag && yin[t + 1] < yin[t]) t++;
      tau = t;
      break;
    }
  }

  if (tau < 0) {
    let best = minLag;
    for (let t = minLag + 1; t <= maxLag; t++) {
      if (yin[t] < yin[best]) best = t;
    }
    if (yin[best] > 0.32) return null;
    tau = best;
  }

  let refined = tau;
  if (tau > minLag && tau < maxLag) {
    const s0 = yin[tau - 1];
    const s1 = yin[tau];
    const s2 = yin[tau + 1];
    const denom = 2 * s1 - s2 - s0;
    if (denom !== 0) refined = tau + (s2 - s0) / (2 * denom);
  }

  if (!Number.isFinite(refined) || refined <= 0) return null;
  const hz = sampleRate / refined;
  if (hz < minHz || hz > maxHz) return null;
  const clarity = clamp(1 - yin[tau], 0, 1);
  if (clarity < 0.6) return null;
  return { hz, clarity };
}

export function spectrumShape(
  freqDb: Float32Array,
  sampleRate: number,
  fftSize: number,
): { consonantRatio: number; centroidHz: number } {
  const binHz = sampleRate / Math.max(1, fftSize);
  let low = 0;
  let high = 0;
  let weighted = 0;
  let total = 0;

  for (let i = 1; i < freqDb.length; i++) {
    const hz = i * binHz;
    if (hz > 8000) break;
    const db = freqDb[i];
    if (!Number.isFinite(db) || db < -100) continue;
    const power = 10 ** (db / 10);
    if (hz >= 250 && hz <= 1200) low += power;
    if (hz >= 2000 && hz <= 6000) high += power;
    if (hz >= 150 && hz <= 8000) {
      weighted += power * hz;
      total += power;
    }
  }

  return {
    consonantRatio: high / (low + 1e-12),
    centroidHz: total > 0 ? weighted / total : 0,
  };
}

export type GateState = {
  noiseDb: number;
  recent: number[];
  hangMs: number;
  speaking: boolean;
  elapsedMs: number;
  primed: boolean;
};

export function createGate(): GateState {
  return {
    noiseDb: -68,
    recent: [],
    hangMs: 0,
    speaking: false,
    elapsedMs: 0,
    primed: false,
  };
}

/** A pitched sound counts as voice from this far above the room noise. */
export const PITCHED_DB = 4;

/**
 * Tracks a room-noise floor and decides whether the current frame is voice.
 * A flat, loud opening is treated as speech with the floor placed under it,
 * so talking immediately still registers. Quieter moments pull the floor down.
 */
export function stepGate(
  state: GateState,
  dbfs: number,
  dtMs: number,
  pitched: boolean,
): GateState {
  const elapsedMs = state.elapsedMs + Math.max(0, dtMs);
  // A single dead buffer is about -160 dB. Keep it out of the floor.
  const audible = dbfs < -90 ? state.noiseDb : dbfs;
  const recent = state.recent.concat(audible).slice(-80);

  if (!state.primed) {
    if (elapsedMs < 400 || recent.length < 6) {
      return { ...state, recent, elapsedMs, speaking: false, hangMs: 0 };
    }
    const floor = percentile(recent, 0.25);
    const spread = Math.max(...recent) - Math.min(...recent);
    const noiseDb = spread < 6 && floor > -36 ? floor - 16 : floor;
    return classify(
      { ...state, recent, elapsedMs, noiseDb, primed: true, speaking: false, hangMs: 0 },
      audible,
      pitched,
    );
  }

  let noiseDb = state.noiseDb;
  if (recent.length >= 6) {
    const spread = Math.max(...recent) - Math.min(...recent);
    const floor = percentile(recent, 0.25);
    if (floor < noiseDb) {
      noiseDb = noiseDb + (floor - noiseDb) * 0.45;
    } else if (!pitched && spread < 8 && floor > noiseDb + 3) {
      noiseDb = noiseDb + (floor - noiseDb) * 0.015;
    } else if (audible < noiseDb + 7) {
      noiseDb = noiseDb + (audible - noiseDb) * 0.12;
    }
  }

  return classify({ ...state, recent, elapsedMs, noiseDb }, audible, pitched);
}

function classify(state: GateState, dbfs: number, pitched: boolean): GateState {
  const levelSpeech = dbfs > state.noiseDb + 10;
  const pitchedSpeech = pitched && dbfs > state.noiseDb + PITCHED_DB;
  return { ...state, speaking: levelSpeech || pitchedSpeech, hangMs: 0 };
}
