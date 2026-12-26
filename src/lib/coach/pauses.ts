import { median } from "../audio/signal";
import type { Sample } from "./metrics";
import { voiceIn } from "./volume";

/** Beyond this long without a pause, a listener gets no time to take it in. */
export const STRETCH_LIMIT_MS = 12000;
/** A silence a listener can notice. Shorter gaps belong to the words around them. */
const PAUSE_MS = 400;
/** Readings of the microphone further apart than this have a part between them that nobody heard. */
export const FRAME_GAP_MS = 400;
/** A cough, a click or a door between two silences is not a word. */
const BLIP_MS = 150;
/** Closer to the room noise than this, soft syllables are lost and look like pauses. */
const COUNTABLE_DB = 22;

export type PauseReport = {
  /** The first word and the last. The silence around them is not part of the speaking. */
  startMs: number;
  endMs: number;
  /** Null when the room is too loud to tell a pause from a soft syllable. */
  count: number | null;
  longestMs: number;
  /** The longest time spoken without a pause. In a loud room the real one can be longer. */
  stretch: { startMs: number; ms: number };
};

export function pauseReport(samples: Sample[]): PauseReport | null {
  const isVoice = voiceIn(samples);
  const phrases: { from: number; to: number }[] = [];
  const unheard: number[] = [];
  let open = false;
  samples.forEach((sample, i) => {
    const voiced = isVoice(sample);
    const before = samples[i - 1]?.t ?? sample.t;
    const hole = sample.t - before >= FRAME_GAP_MS;
    if (hole) {
      unheard.push(sample.t);
      open = false;
    }
    if (voiced) {
      const from = hole ? sample.t : before;
      const last = phrases[phrases.length - 1];
      if (open || (last && from - last.to < PAUSE_MS)) last.to = sample.t;
      else phrases.push({ from, to: sample.t });
    }
    open = voiced;
  });
  const spoken = phrases.filter((phrase) => phrase.to - phrase.from > BLIP_MS);
  if (spoken.length === 0) return null;

  // A silence with an unheard part in it may have been speech.
  const gaps = spoken.slice(1).flatMap((phrase, i) => {
    const since = spoken[i].to;
    return unheard.some((t) => t > since && t <= phrase.from) ? [] : [phrase.from - since];
  });
  const longest = spoken.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  const aboveRoom =
    median(samples.filter(isVoice).map((sample) => sample.dbfs)) - median(samples.map((sample) => sample.noiseDb));
  return {
    startMs: spoken[0].from,
    endMs: spoken[spoken.length - 1].to,
    count: aboveRoom < COUNTABLE_DB ? null : gaps.length,
    longestMs: Math.max(0, ...gaps),
    stretch: { startMs: longest.from, ms: longest.to - longest.from },
  };
}
