import type { Practising } from "./metrics";

/** What two takes are compared on. A take that could not measure something says null. */
export type Measures = {
  swingDb: number | null;
  stretchMs: number | null;
  pauses: number | null;
  paceWpm: number | null;
  melodySpread: number | null;
  /** From the first word to the last. */
  spokenMs: number;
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

/** A voice has less time to drift, or to run on, in a much shorter take. */
function lengthsDiffer(before: Measures, after: Measures, practising: Practising): boolean {
  const [short, long] = [before.spokenMs, after.spokenMs].sort((a, b) => a - b);
  return (practising === "volume" || practising === "pauses") && short < long / 2;
}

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
  if (lengthsDiffer(before, after, practising)) return null;
  // Stopping sooner is not pausing.
  if (practising === "pauses" && after.pauses === 0) return "same";
  const gain = first - second;
  // Someone just outside the range has little to gain, so entering it counts when the speed really moved.
  if (practising === "pace" && first > 0 && second === 0) {
    return Math.abs(before.paceWpm! - after.paceWpm!) >= STEP.pace ? "better" : "same";
  }
  return gain >= STEP[practising] ? "better" : gain <= -STEP[practising] ? "worse" : "same";
}

/** The person's own answer to "Which take would you keep?" */
export type Choice = "first" | "second" | "neither";

const SUBJECT: Record<Practising, string> = {
  volume: "how steady your volume was",
  pauses: "the pauses you left",
  pace: "your pace",
  melody: "how far your pitch moved",
};

type Heard = {
  before: Measures;
  after: Measures;
  /** What the note after the first take asked for. Null when it was not about the voice. */
  practising: Practising | null;
  paceBand: readonly [number, number];
  numbers: readonly [number, number];
  choice: Choice;
};

/** What Cadence says once the person has chosen. It answers for the one thing in the note and no more. */
export function answerTakes({ before, after, practising, paceBand, numbers: [first, second], choice }: Heard): {
  lead: string;
  detail: string;
} {
  if (!practising) {
    return {
      lead: "This one is for your ear.",
      detail: `The note after take ${first} did not name anything in your voice to change, so Cadence has nothing to compare.`,
    };
  }
  const change = compareTakes(before, after, practising, paceBand);
  if (!change && lengthsDiffer(before, after, practising)) {
    return { lead: "This one is for your ear.", detail: "One take is less than half as long as the other, so Cadence cannot compare them fairly." };
  }
  if (!change) {
    return { lead: "This one is for your ear.", detail: `Cadence could not measure ${SUBJECT[practising]} in both takes.` };
  }
  if (change === "same") {
    return choice === "neither"
      ? { lead: "Cadence heard no clear difference either.", detail: `It compared ${SUBJECT[practising]}, the thing you were working on.` }
      : {
          lead: `Cadence heard no clear change in ${SUBJECT[practising]}.`,
          detail: "Your ear can hear more than Cadence measures. Keep the take you chose.",
        };
  }
  const agrees = choice === (change === "better" ? "second" : "first");
  return {
    lead: agrees ? "Cadence heard it too." : choice === "neither" ? "Cadence did hear a change." : "Cadence heard it the other way.",
    detail: fact(before, after, practising, change, first, second),
  };
}

function fact(before: Measures, after: Measures, practising: Practising, change: Change, first: number, second: number): string {
  const better = change === "better";
  switch (practising) {
    case "volume":
      return `Take ${second} was ${better ? "steadier" : "less steady"}. Your louder and quieter parts were ${after.swingDb!.toFixed(1)} dB apart, and ${before.swingDb!.toFixed(1)} dB in take ${first}.`;
    case "pauses":
      return `Take ${second} had ${better ? "more" : "less"} room to breathe. Your longest stretch without a pause was ${seconds(after.stretchMs!)}, and ${seconds(before.stretchMs!)} in take ${first}.`;
    case "pace":
      return `Take ${second} was ${better ? "closer to" : "further from"} an easy pace. You spoke about ${Math.round(after.paceWpm!)} words a minute, and ${Math.round(before.paceWpm!)} in take ${first}.`;
    case "melody":
      return `Your pitch moved ${better ? "more" : "less"} in take ${second}: ${after.melodySpread!.toFixed(1)} semitones, and ${before.melodySpread!.toFixed(1)} in take ${first}.`;
  }
}

function seconds(ms: number): string {
  return `${Math.round(ms / 1000)} seconds`;
}
