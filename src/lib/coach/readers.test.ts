import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { drillById, type DrillId } from "../drills";
import { hear, VOICES, type Voice } from "./fixtures/voices";
import { reviewSession, type Review, type Sample, type TimedWord } from "./metrics";

/** The whole review, on 40 real people reading aloud. */
type Room = Parameters<typeof hear>[1];

function review(samples: Sample[], drillId: DrillId, words: TimedWord[] = []): Review {
  return reviewSession({
    samples,
    words,
    transcript: words.map((word) => word.text).join(" "),
    drill: drillById(drillId),
    pinnedLevel: null,
  });
}

/** Every word the reader really said, spread over the reading. */
function wordsOf(voice: Voice): TimedWord[] {
  const length = voice.level.length * 50;
  return Array.from({ length: voice.words }, (_, i) => ({ text: "word", t: 1000 + (length * (i + 1)) / voice.words }));
}

const scoreOf = (result: Review, id: string) => result.dimensions.find((item) => item.id === id)?.score ?? null;
const volumeNote = /quieter|louder|below the rest|above the rest/i;

const wandering = [
  ["swells and dips", (_: number, seconds: number) => 6 * Math.sin((2 * Math.PI * seconds) / 8)],
  ["sinks", (share: number) => -10 * share],
  ["gets louder halfway", (share: number) => (share > 0.5 ? 9 : 0)],
] as const;

describe("the Level review on 40 real readers", () => {
  const asRead = VOICES.map((voice) => review(hear(voice), "level"));

  it("tells most even readers that they held steady", () => {
    const steady = asRead.filter((result) => /held steady/i.test(result.headline));
    assert.ok(steady.length >= 32, `${steady.length} of 40`);
  });

  for (const [name, gain] of wandering) {
    it(`scores a voice that ${name} below the same voice left even`, () => {
      const wandered = VOICES.map((voice) => review(hear(voice, { gain }), "level"));
      const lower = wandered.filter((result, i) => (result.overall ?? 101) < (asRead[i].overall ?? 0));
      const named = wandered.filter((result) => volumeNote.test(result.headline));
      assert.ok(lower.length >= 39, `${lower.length} of 40 scored lower`);
      assert.ok(named.length >= 38, `${named.length} of 40 were told`);
    });
  }

  it("says which way a sinking voice went", () => {
    const told = VOICES.map((voice) => review(hear(voice, { gain: (share) => -10 * share }), "level")).filter((result) =>
      /ended quieter/i.test(result.headline),
    );
    assert.ok(told.length >= 34, `${told.length} of 40`);
  });

  it("follows the voice and not the microphone", () => {
    for (const room of [{ voiceDb: -50, roomDb: -84 }, { voiceDb: -16, roomDb: -75 }] satisfies Room[]) {
      const moved = VOICES.filter((voice, i) => {
        const there = scoreOf(review(hear(voice, room), "level"), "loudness") ?? 0;
        return Math.abs(there - (scoreOf(asRead[i], "loudness") ?? 0)) > 12;
      });
      assert.ok(moved.length <= 3, `${moved.length} of 40 moved by more than 12 points`);
    }
  });

  it("does not lose points for speaking longer", () => {
    const twice = VOICES.map((voice) => {
      const long = { ...voice, level: [...voice.level, ...voice.level], pitch: [...voice.pitch, ...voice.pitch] };
      return review(hear(long), "level").overall ?? 0;
    });
    const lost = twice.filter((score, i) => score < (asRead[i].overall ?? 0) - 10);
    assert.ok(lost.length <= 2, `${lost.length} of 40`);
  });

  it("finds an ordinary reading speed ordinary", () => {
    const paced = VOICES.map((voice) => scoreOf(review(hear(voice), "level", wordsOf(voice)), "pace") ?? 0);
    const good = paced.filter((score) => score >= 82).length;
    assert.ok(good >= 26, `${good} of 40: ${paced.join(" ")}`);
  });
});

describe("every pass with enough speech ends with a note", () => {
  for (const drillId of ["level", "unrush", "diction", "warmth", "open"] as const) {
    for (const roomDb of [-62, -40]) {
      it(`${drillId} without words, room at ${roomDb} dB`, () => {
        for (const voice of VOICES) {
          const result = review(hear(voice, { roomDb }), drillId);
          assert.equal(result.insufficient, false);
          assert.ok(result.headline.length > 20);
          assert.doesNotMatch(`${result.headline} ${result.nextReason}`, /needs more|recognized words|for a score/i);
        }
      });
    }
  }
});

describe("Unrush without a transcript", () => {
  /** The passage, three sentences long, with the given silences between them. */
  const passage = (...gaps: number[]) => {
    const spoken = VOICES[0].level.flatMap((db, i) => (db > -20 ? [i] : [])).slice(0, 240);
    const parts = [0, 1, 2].map((part) => spoken.slice(part * 80, part * 80 + 80));
    const frames = parts.flatMap((part, i) => [...part, ...Array<number>(Math.round((gaps[i] ?? 0) * 20)).fill(-1)]);
    return hear({
      ...VOICES[0],
      level: frames.map((i) => (i < 0 ? -100 : VOICES[0].level[i])),
      pitch: frames.map((i) => (i < 0 ? 0 : VOICES[0].pitch[i])),
    });
  };

  it("scores a reading with pauses above one without", () => {
    const scores = [passage(0, 0), passage(1, 0), passage(1, 1)].map((samples) => review(samples, "unrush"));
    assert.match(scores[0].headline, /three sentences and I heard no pauses/i);
    assert.match(scores[1].headline, /three sentences and I heard one pause\b/i);
    assert.match(scores[2].headline, /two pauses/i);
    const overall = scores.map((result) => result.overall ?? NaN);
    assert.ok(overall[0] < overall[1] && overall[1] < overall[2], overall.join(", "));
  });

  it("says so when the room is too loud to count", () => {
    const result = review(hear(VOICES[0], { roomDb: -40 }), "unrush");
    assert.match(result.headline, /too loud to count your pauses/i);
    assert.equal(result.overall, null);
  });
});
