import { median, percentile } from "../audio/signal";
import type { Sample } from "./metrics";

/** Beyond this gap between a loud and a quiet stretch, a pass is called uneven. */
export const SWING_LIMIT_DB = 5;
/** The green band: this far either side of a person's own level still counts as on it. */
export const BAND_DB = 3.5;
/** Breaths and echo sit this far under a voice in a quiet room. */
const BREATH_DB = 25;

export type VolumeReport = {
  /** Gap in decibels between the louder and the quieter stretches of the pass. */
  swingDb: number;
  /** How far the last quarter sits above (+) or below (-) the first quarter. */
  driftDb: number;
  /** The quietest and loudest stretches: when they were, and how far from the middle. */
  low: { t: number; db: number };
  high: { t: number; db: number };
};

/**
 * The loudness of a stretch of speech. Syllables rise and fall by 6 to 7 dB in a
 * perfectly steady voice, so this reads the louder part and ignores the dips.
 */
export function levelOf(speechDb: number[]): number {
  return percentile(speechDb, 0.75);
}

/** Where a moment sits against the green band. The meter, its caption and the live line all ask here. */
export function sideOf(relativeDb: number | null): "above" | "below" | "inside" | null {
  if (relativeDb == null) return null;
  return relativeDb > BAND_DB ? "above" : relativeDb < -BAND_DB ? "below" : "inside";
}

/** Tells the voice from breaths and echo, which also open the gate in a quiet room. */
export function voiceIn(samples: Sample[]): (sample: Sample) => boolean {
  const heard = samples.filter((sample) => sample.speaking).map((sample) => sample.dbfs);
  const floor = percentile(heard, 0.9) - BREATH_DB;
  return (sample) => sample.speaking && sample.dbfs > floor;
}

/**
 * How much the volume wandered, read over a few seconds of speech at a time.
 * Frame by frame, every syllable looks like a change and all readers score alike.
 * Returns null when there is too little speech to compare stretches.
 */
export function volumeReport(samples: Sample[]): VolumeReport | null {
  const speech = samples.filter(voiceIn(samples));
  const window = speech.length < 250 ? 40 : 60;
  const stretches: { t: number; db: number }[] = [];
  for (let start = 0; start + window <= speech.length; start += 5) {
    const stretch = speech.slice(start, start + window);
    stretches.push({ t: stretch[window / 2].t, db: levelOf(stretch.map((sample) => sample.dbfs)) });
  }
  if (stretches.length < 3) return null;

  const levels = stretches.map((stretch) => stretch.db);
  const middle = median(levels);
  const quarter = Math.max(1, Math.floor(levels.length / 4));
  const low = stretches.reduce((a, b) => (b.db < a.db ? b : a));
  const high = stretches.reduce((a, b) => (b.db > a.db ? b : a));
  return {
    swingDb: percentile(levels, 0.9) - percentile(levels, 0.1),
    driftDb: median(levels.slice(-quarter)) - median(levels.slice(0, quarter)),
    low: { t: low.t, db: low.db - middle },
    high: { t: high.t, db: high.db - middle },
  };
}
