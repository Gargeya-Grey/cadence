import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DRILLS, drillById } from "../drills";
import { spreadWords } from "../format";
import { makeExample } from "../example";
import { deriveLive, edgeScore, findJumps, reviewSession, type Sample } from "./metrics";

function steady(seconds: number, dbfs = -30): Sample[] {
  const samples: Sample[] = [];
  const frames = Math.round((seconds * 1000) / 50);
  for (let i = 0; i < frames; i++) {
    const t = i * 50;
    const speaking = t > 400;
    samples.push({
      t,
      dbfs: speaking ? dbfs + Math.sin(t / 240) * 0.6 : -62,
      speaking,
      pitchHz: speaking ? 150 + Math.sin(t / 500) * 20 : null,
      consonantRatio: speaking ? 0.3 : 0,
      clipped: false,
      noiseDb: -62,
    });
  }
  return samples;
}

describe("edgeScore", () => {
  it("maps consonant energy onto a 0-100 scale that only rises", () => {
    assert.equal(edgeScore(0), 0);
    assert.equal(edgeScore(-1), 0);
    const dull = edgeScore(0.05);
    const bright = edgeScore(0.5);
    assert.ok(bright > dull, "more high-band energy reads as more edge");
    assert.ok(dull >= 0 && bright <= 100);
    assert.equal(edgeScore(10), 100, "very bright energy clamps at the top");
  });
});

describe("findJumps", () => {
  it("counts a sudden attack and ignores a steady voice", () => {
    const calm = steady(6);
    assert.equal(findJumps(calm).length, 0);

    const rash = calm.map((sample) =>
      sample.t >= 2000 && sample.t < 2300 ? { ...sample, dbfs: -16 } : sample,
    );
    assert.equal(findJumps(rash).length, 1);
  });
});

describe("reviewSession", () => {
  it("scores a steady pass as controlled", () => {
    const samples = steady(8);
    const words = Array.from({ length: 18 }, (_, index) => ({
      text: "word",
      t: 800 + index * 350,
    }));
    const review = reviewSession({
      samples,
      words,
      transcript: words.map((word) => word.text).join(" "),
      drill: drillById("level"),
      pinnedLevel: null,
    });
    const control = review.dimensions.find((item) => item.id === "control");
    const loudness = review.dimensions.find((item) => item.id === "loudness");
    assert.ok(control?.score != null && control.score >= 80);
    assert.ok(loudness?.score != null && loudness.score >= 75);
    assert.ok(review.overall != null && review.overall >= 70);
    assert.equal(review.insufficient, false);
  });

  it("builds a specific review from the example pass", () => {
    const example = makeExample();
    const review = reviewSession({
      samples: example.samples,
      words: example.words,
      transcript: example.transcript,
      drill: drillById(example.drillId),
      pinnedLevel: null,
    });
    assert.equal(review.insufficient, false);
    assert.match(review.headline, /controlled|jumped|wandered|rushing/i);
    assert.ok(review.notes.some((note) => /rash jump/i.test(note)));
    assert.ok(review.notes.some((note) => /filler/i.test(note)));
    assert.equal(review.nextDrillId, "level");
    assert.match(review.nextReason, /this drill/i);
    const pace = review.dimensions.find((item) => item.id === "pace");
    assert.ok(pace?.score != null && pace.score >= 70);
    const melody = review.dimensions.find((item) => item.id === "melody");
    assert.notEqual(melody?.detail.includes("flat"), true);
  });

  it("does not call a slow swell rash when nothing jumps", () => {
    const samples: Sample[] = [];
    for (let t = 0; t <= 16000; t += 50) {
      const speaking = t > 400;
      samples.push({
        t,
        dbfs: speaking ? -30 + Math.sin((2 * Math.PI * t) / 16000) * 8 : -62,
        speaking,
        pitchHz: speaking ? 150 : null,
        consonantRatio: speaking ? 0.3 : 0,
        clipped: false,
        noiseDb: -62,
      });
    }
    assert.equal(findJumps(samples).length, 0);
    const live = deriveLive({
      samples,
      words: [],
      transcript: "",
      drill: drillById("level"),
      pinnedLevel: null,
    });
    assert.equal(live.rashLabel, "smooth");
  });

  it("does not tell a correct diction opening that the words fell away", () => {
    const drill = DRILLS.find((item) => item.id === "diction") ?? drillById("diction");
    const samples = steady(6);
    const heard = "Red leather yellow leather unique New York";
    const words = heard.split(" ").map((text, index) => ({ text, t: 800 + index * 300 }));
    const input = {
      samples,
      words,
      transcript: heard,
      drill,
      pinnedLevel: null,
      script: drill.passages[0],
    };
    assert.equal(deriveLive(input).scriptScore, 100);
    const review = reviewSession(input);
    assert.match(review.headline, /opening.*matched/i);
    assert.match(review.nextReason, /full passage/i);
    assert.equal(review.nextDrillId, "diction");
    assert.equal(review.overall, null);
  });

  for (const [drillId, dimensionId, transcript] of [
    ["diction", "articulation", ""],
    ["diction", "articulation", "Red leather yellow"],
    ["warmth", "warmth", ""],
    ["warmth", "warmth", "I hear you."],
  ] as const) {
    it(`keeps ${drillId} on the same drill with ${transcript ? "too few words" : "no words"}`, () => {
      const review = reviewSession({
        samples: steady(6),
        words: [],
        transcript,
        drill: drillById(drillId),
        pinnedLevel: null,
      });
      const focus = review.dimensions.find(({ id }) => id === dimensionId);
      const level = review.dimensions.find(({ id }) => id === "loudness");

      assert.equal(review.insufficient, false);
      assert.equal(review.overall, null);
      assert.equal(focus?.score, null);
      assert.match(focus?.detail ?? "", /recognized words/i);
      assert.equal(typeof level?.score, "number");
      assert.equal(review.nextDrillId, drillId);
      assert.match(review.headline, /recognized words/i);
      assert.match(review.nextReason, /transcript/i);
    });
  }

  it("checks a full Diction read against the transcript and treats a difference as a match issue", () => {
    const drill = drillById("diction");
    const script = drill.passages[0];
    const input = { samples: steady(6), words: [], drill, pinnedLevel: null, script };
    const matched = reviewSession({ ...input, transcript: script });
    assert.equal(matched.dimensions.find(({ id }) => id === "articulation")?.score, 100);
    assert.equal(typeof matched.overall, "number");

    const transcript = script.replace(/\b(leather|black|cat|stacked|sack|specificity|kindness|people)\b/gi, "weather");
    const mismatch = reviewSession({ ...input, transcript });
    assert.match(mismatch.dimensions.find(({ id }) => id === "articulation")?.detail ?? "", /transcript.*leather/i);
    assert.match(mismatch.headline, /transcript differed.*leather/i);
    assert.equal(mismatch.nextDrillId, "diction");
  });

  it("scores a complete Diction reading with one filler and identifies a partial one", () => {
    const drill = drillById("diction");
    const input = { samples: steady(6), words: [], drill, pinnedLevel: null, script: drill.passages[0] };
    const full = reviewSession({ ...input, transcript: `Um ${input.script}` });
    assert.equal(full.dimensions.find(({ id }) => id === "articulation")?.score, 97);
    assert.equal(typeof full.overall, "number");

    const partial = reviewSession({ ...input, transcript: "Um red leather yellow leather" });
    assert.equal(partial.overall, null);
    assert.match(partial.headline, /the transcript reached part of the script/i);
    assert.match(partial.nextReason, /full passage/i);
    assert.equal(partial.nextDrillId, "diction");
  });

  it("gives a clipped pass a microphone correction", () => {
    const review = reviewSession({
      samples: steady(6).map((sample) => ({ ...sample, clipped: sample.speaking })),
      words: [],
      transcript: "",
      drill: drillById("level"),
      pinnedLevel: null,
    });
    assert.match(review.headline, /clipped/i);
    assert.match(review.headline, /move back|gain/i);
    assert.equal(review.nextDrillId, "level");
    assert.equal(review.overall, null);
  });

  it("prioritizes a Warmth wording cue when another measured dimension has a lower score", () => {
    const review = reviewSession({
      samples: steady(6).map((sample) => ({ ...sample, pitchHz: sample.speaking ? 150 : null })),
      words: [],
      transcript: "You always miss the deadline. We can talk tomorrow about how to plan the next part and what you need from me.",
      drill: drillById("warmth"),
      pinnedLevel: null,
    });
    const melody = review.dimensions.find(({ id }) => id === "melody")?.score ?? Infinity;
    const warmth = review.dimensions.find(({ id }) => id === "warmth")?.score ?? -Infinity;
    assert.ok(melody < warmth);
    assert.equal(typeof review.overall, "number");
    assert.match(review.headline, /transcript.*you always/i);
    assert.equal(review.nextDrillId, "warmth");
  });

  it("labels a rhythm-only pace correction as an estimate", () => {
    const review = reviewSession({
      samples: steady(8).map((sample) =>
        sample.speaking ? { ...sample, dbfs: -30 + Math.cos((2 * Math.PI * sample.t) / 700) } : sample,
      ),
      words: [],
      transcript: "",
      drill: drillById("unrush"),
      pinnedLevel: null,
    });
    const pace = review.dimensions.find(({ id }) => id === "pace");
    assert.match(pace?.detail ?? "", /estimated from rhythm/i);
    assert.equal(pace?.score, null);
    assert.equal(review.overall, null);
    assert.match(review.headline, /rhythm suggests/i);
    assert.equal(review.nextDrillId, "unrush");
  });
});

it("keeps interrupted words visible but excludes them from whole-pass scoring", () => {
  const transcript = Array(25).fill("word").join(" ");
  const result = reviewSession({
    samples: steady(60),
    words: Array.from({ length: 25 }, (_, i) => ({ text: "word", t: i * 400 })),
    transcript,
    transcriptInterrupted: true,
    drill: drillById("unrush"),
    pinnedLevel: null,
  });
  assert.equal(result.transcript, transcript);
  assert.equal(result.overall, null);
  assert.equal(result.dimensions.find((d) => d.id === "pace")?.score, null);
  assert.equal(typeof result.dimensions.find((d) => d.id === "loudness")?.score, "number");
});

it("includes final words that arrive close together as the microphone stops", () => {
  const samples = steady(6);
  const end = samples.at(-1)!.t;
  const first = spreadWords(Array(7).fill("word"), [], end - 200, 450);
  const words = [...first, ...spreadWords(["last"], first, end, 450)];
  assert.equal(words.at(-1)?.t, end);
  const input = { samples, words, transcript: words.map(w => w.text).join(" "), drill: drillById("unrush"), pinnedLevel: null };
  assert.equal(typeof reviewSession(input).dimensions.find(d => d.id === "pace")?.score, "number");
});
