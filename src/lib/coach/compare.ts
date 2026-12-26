import type { Practising } from "./metrics";

/** What two takes are compared on. A take that could not measure something says null. */
export type Measures = {
  swingDb: number | null;
  stretchMs: number | null;
  paceWpm: number | null;
  melodySpread: number | null;
};

export type Change = "better" | "same" | "worse";

/**
 * How far a measure must move before it counts as a change. Nobody speaks twice
 * alike. Among 40 readers whose volume was noted, a second stretch spoken the
 * same way moved by 4 dB or more in 1 of 100 pairs of 25-second takes, and in
 * 10 of 100 pairs of 12-second takes. A longest stretch moved by up to 6 seconds
 * in nine of ten readers, and melody by up to 0.8 semitones. Pace has not been
 * tested on readers: 15 words a minute is a tenth of ordinary speed.
 */
const STEP = { volume: 4, pauses: 6000, melody: 0.9, pace: 15 } as const;

/**
 * Did the one thing in the note change? Null when either take could not measure
 * it, so the person is never told something Cadence did not hear.
 */
export function compareTakes(
  before: Measures,
  after: Measures,
  practising: Practising,
  paceBand: readonly [number, number],
): Change | null {
  /** Distance from good: smaller is better. */
  const miss = (take: Measures): number | null => {
    switch (practising) {
      case "volume":
        return take.swingDb;
      case "pauses":
        return take.stretchMs;
      case "melody":
        return take.melodySpread == null ? null : -take.melodySpread;
      case "pace":
        return take.paceWpm == null ? null : Math.max(0, take.paceWpm - paceBand[1], paceBand[0] - take.paceWpm);
    }
  };
  const [first, second] = [miss(before), miss(after)];
  if (first == null || second == null) return null;
  const gain = first - second;
  // Someone just outside the range has little to gain, so entering it counts when the speed really moved.
  if (practising === "pace" && first > 0 && second === 0) {
    return Math.abs(before.paceWpm! - after.paceWpm!) >= STEP.pace ? "better" : "same";
  }
  return gain >= STEP[practising] ? "better" : gain <= -STEP[practising] ? "worse" : "same";
}
