import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareTakes, type Change, type Measures } from "./compare";
import { hear, VOICES, type Voice } from "./fixtures/voices";
import { reviewSession, type Sample } from "./metrics";
import { drillById } from "../drills";
import { SWING_LIMIT_DB, volumeReport } from "./volume";

const BAND = [120, 175] as const;
const none: Measures = { swingDb: null, stretchMs: null, pauses: null, paceWpm: null, melodySpread: null, spokenMs: 20000 };

type Gain = (share: number, seconds: number) => number;
const even: Gain = () => 0;
const uneven: Gain[] = [(_, seconds) => 6 * Math.sin((2 * Math.PI * seconds) / 8), (share) => -10 * share, (share) => (share > 0.5 ? 9 : 0)];

/** Two takes by one person: the first and the second half of their reading. */
function halves(voice: Voice): [Voice, Voice] {
  const middle = Math.floor(voice.level.length / 2);
  const cut = (from: number, to?: number) => ({ ...voice, level: voice.level.slice(from, to), pitch: voice.pitch.slice(from, to) });
  return [cut(0, middle), cut(middle)];
}
const take = (voice: Voice, gain: Gain): Measures => ({ ...none, swingDb: volumeReport(hear(voice, { gain }))?.swingDb ?? null });

/** Every first take that would get a volume note, and what is said about the second. */
function verdicts(first: Gain, second: Gain): (Change | null)[] {
  return VOICES.flatMap((voice) => {
    const [a, b] = halves(voice);
    const before = take(a, first);
    return (before.swingDb ?? 0) > SWING_LIMIT_DB ? [compareTakes(before, take(b, second), "volume", BAND)] : [];
  });
}

describe("the second take against the first, on 40 real readers", () => {
  it("claims no change when nothing changed", () => {
    const said = [even, ...uneven].flatMap((gain) => verdicts(gain, gain));
    const wrong = said.filter((change) => change !== "same").length;
    assert.ok(said.length > 90, `${said.length} noted`);
    assert.ok(wrong / said.length <= 0.05, `${wrong} of ${said.length}`);
  });

  it("notices most voices that became steady", () => {
    const said = uneven.flatMap((gain) => verdicts(gain, even));
    const seen = said.filter((change) => change === "better").length;
    assert.ok(seen / said.length >= 0.6, `${seen} of ${said.length}`);
    assert.equal(said.includes("worse"), false);
  });
});

describe("the other notes", () => {
  const pace = (from: number, to: number) => compareTakes({ ...none, paceWpm: from }, { ...none, paceWpm: to }, "pace", BAND);

  it("reads pace towards the range, from either side", () => {
    assert.equal(pace(210, 160), "better");
    assert.equal(pace(90, 125), "better");
    assert.equal(pace(180, 210), "worse");
    assert.equal(pace(178, 172), "same");
    assert.equal(pace(210, 90), "same");
  });

  it("reads a shorter longest stretch and a wider melody as better", () => {
    assert.equal(compareTakes({ ...none, stretchMs: 21000 }, { ...none, stretchMs: 9000 }, "pauses", BAND), "better");
    assert.equal(compareTakes({ ...none, melodySpread: 0.8 }, { ...none, melodySpread: 2.1 }, "melody", BAND), "better");
    assert.equal(compareTakes({ ...none, melodySpread: 0.8 }, { ...none, melodySpread: 1.2 }, "melody", BAND), "same");
  });

  it("does not take stopping sooner for a pause", () => {
    const long = { ...none, stretchMs: 20000, pauses: 0 };
    assert.equal(compareTakes(long, { ...none, stretchMs: 11000, pauses: 0, spokenMs: 11000 }, "pauses", BAND), "same");
    assert.equal(compareTakes({ ...none, swingDb: 9 }, { ...none, swingDb: 2, spokenMs: 6000 }, "volume", BAND), null);
  });

  it("says nothing when a take could not measure it", () => {
    assert.equal(compareTakes({ ...none, paceWpm: 210 }, none, "pace", BAND), null);
  });
});

describe("a second take that sinks just as much, in a bad recording", () => {
  const sink: Gain = (share) => -10 * share;
  const measured = (samples: Sample[]) =>
    reviewSession({ samples, words: [], transcript: "", drill: drillById("own"), pinnedLevel: null }).measures;
  const spoiled: [string, (voice: Voice) => Sample[]][] = [
    ["clips", (voice) => hear(voice, { gain: sink }).map((s) => (s.dbfs > -30 ? { ...s, dbfs: -30, clipped: true } : s))],
    ["is close to the room", (voice) => hear(voice, { gain: sink, voiceDb: -40, roomDb: -48 })],
    ["is in a loud room", (voice) => hear(voice, { gain: sink, voiceDb: -32, roomDb: -48 })],
  ];
  for (const [name, record] of spoiled) {
    it(`is never called steadier when it ${name}`, () => {
      const said = VOICES.map((voice) => compareTakes(measured(hear(voice, { gain: sink })), measured(record(voice)), "volume", BAND));
      assert.equal(said.filter((change) => change === "better").length, 0, said.join(" "));
    });
  }

  it("has no pauses to compare in a loud room or with a hole in the sound", () => {
    assert.equal(measured(hear(VOICES[0], { voiceDb: -32, roomDb: -48 })).stretchMs, null);
    assert.equal(measured(hear(VOICES[0]).filter((s) => s.t < 5000 || s.t > 6000)).stretchMs, null);
  });
});
