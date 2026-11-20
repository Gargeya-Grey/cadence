import { drillById } from "./drills";
import { tokenize } from "./coach/text";
import type { Sample, TimedWord } from "./coach/metrics";

export function makeExample(): {
  drillId: "level";
  samples: Sample[];
  words: TimedWord[];
  transcript: string;
} {
  const samples: Sample[] = [];
  const speakingAt = (t: number) => (t >= 500 && t < 4700) || (t >= 5550 && t < 10800);

  for (let t = 0; t <= 11200; t += 50) {
    const speaking = speakingAt(t);
    let dbfs = -61;
    let pitchHz: number | null = null;
    let consonantRatio = 0;
    if (speaking) {
      dbfs = -30 + Math.sin(t / 280) * 1.1;
      if (t >= 2500 && t < 2750) dbfs = -18;
      if (t >= 10350) dbfs = -42;
      pitchHz = 146 + Math.sin(t / 640) * 24 + Math.sin(t / 180) * 5;
      consonantRatio = 0.34;
    }
    samples.push({
      t,
      dbfs,
      speaking,
      pitchHz,
      consonantRatio,
      clipped: false,
      noiseDb: -61,
    });
  }

  const transcript =
    "Good morning. Um I want to walk you through where this stands, what changed, and the one decision I need from you.";
  const speechTimes = samples.filter((sample) => sample.speaking).map((sample) => sample.t);
  const tokens = tokenize(transcript);
  const words = tokens.map((text, index) => ({
    text,
    t: speechTimes[Math.min(speechTimes.length - 1, Math.floor((index / tokens.length) * speechTimes.length))],
  }));

  return { drillId: "level", samples, words, transcript };
}

export function exampleDrill() {
  return drillById("level");
}
