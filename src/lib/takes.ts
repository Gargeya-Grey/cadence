import type { Review, Sample } from "./coach/metrics";

/** One time through the person's own words. Only the last two are kept, in memory. */
export type Take = {
  number: number;
  /** Null when the browser could not record it. */
  sound: Blob | null;
  review: Review;
  /** Bar heights from 0 to 1, for the small picture of the take. */
  outline: number[];
};

const BARS = 44;

export function keepTake(takes: Take[], next: Omit<Take, "number">): Take[] {
  const number = (takes[takes.length - 1]?.number ?? 0) + 1;
  return [...takes.slice(-1), { ...next, number }];
}

/** The loudest moment in each slice, against the loudest of the take. */
export function outlineOf(samples: Sample[]): number[] {
  if (samples.length === 0) return [];
  const peak = samples.reduce((top, sample) => Math.max(top, sample.dbfs), -Infinity);
  const bars = Math.min(BARS, samples.length);
  return Array.from({ length: bars }, (_, bar) => {
    const slice = samples.slice(Math.floor((bar * samples.length) / bars), Math.floor(((bar + 1) * samples.length) / bars));
    const loudest = slice.reduce((top, sample) => Math.max(top, sample.dbfs), -Infinity);
    // As a sound editor draws it: 6 dB quieter is half as tall.
    return 10 ** ((loudest - peak) / 20);
  });
}
