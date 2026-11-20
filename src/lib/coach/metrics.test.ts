import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DRILLS, drillById } from "../drills";
import { makeExample } from "../example";
import { deriveLive, findJumps, reviewSession, type Sample } from "./metrics";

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
    const review = reviewSession({
      samples,
      words,
      transcript: heard,
      drill,
      pinnedLevel: null,
      script: drill.passages[0],
    });
    assert.doesNotMatch(review.headline, /falling away/i);
  });
});
