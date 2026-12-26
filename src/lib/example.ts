import { tokenize } from "./coach/text";
import type { Sample, TimedWord } from "./coach/metrics";

export function makeExample(): {
  drillId: "level";
  samples: Sample[];
  words: TimedWord[];
  transcript: string;
} {
  // Two parts, one mistake: the last sentence is about 9 dB quieter than the rest.
  const strong = "Good morning. I want to walk you through where this stands, what changed, and the one decision I need from you.";
  const faded = "Um I'll keep it short, and I'll leave room for your questions.";
  const partAt = (t: number) => (t >= 500 && t < 8700 ? "strong" : t >= 9400 && t < 14000 ? "faded" : null);

  const samples: Sample[] = [];
  for (let t = 0; t <= 14500; t += 50) {
    const part = partAt(t);
    samples.push({
      t,
      dbfs: part ? (part === "faded" ? -39 : -30) + Math.sin(t / 280) * 1.1 : -61,
      speaking: part != null,
      pitchHz: part && 146 + Math.sin(t / 640) * 24 + Math.sin(t / 180) * 5,
      consonantRatio: part ? 0.34 : 0,
      clipped: false,
      noiseDb: -61,
    });
  }

  const transcript = `${strong} ${faded}`;
  const speechTimes = samples.filter((sample) => sample.speaking).map((sample) => sample.t);
  const tokens = tokenize(transcript);
  const words = tokens.map((text, index) => ({
    text,
    t: speechTimes[Math.min(speechTimes.length - 1, Math.floor((index / tokens.length) * speechTimes.length))],
  }));

  return { drillId: "level", samples, words, transcript };
}
