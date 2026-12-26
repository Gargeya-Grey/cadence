import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DRILLS, drillById } from "../drills";
import { spreadWords } from "../format";
import { makeExample } from "../example";
import { deriveLive, edgeScore, reviewSession, type Sample } from "./metrics";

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

describe("reviewSession", () => {
  it("scores a steady pass well", () => {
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
    const loudness = review.dimensions.find((item) => item.id === "loudness");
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
    assert.match(review.headline, /ended quieter than it began/i);
    assert.ok((review.overall ?? 100) < 75, `${review.overall}`);
    assert.ok(review.notes.some((note) => /filler/i.test(note)));
    assert.equal(review.nextDrillId, "level");
    assert.match(review.nextReason, /this drill/i);
    assert.ok((review.dimensions.find((item) => item.id === "pace")?.score ?? 0) >= 82);
    assert.ok((review.dimensions.find((item) => item.id === "melody")?.score ?? 0) >= 82);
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

  for (const transcript of ["", "Red leather yellow"]) {
    it(`gives a Diction pass with ${transcript ? "too few words" : "no words"} a note about the voice and no score`, () => {
      const review = reviewSession({ samples: steady(6), words: [], transcript, drill: drillById("diction"), pinnedLevel: null });
      assert.equal(review.overall, null);
      assert.equal(review.dimensions.find(({ id }) => id === "articulation")?.score, null);
      assert.match(review.headline, /volume held steady/i);
      assert.match(review.nextReason, /turn on transcription/i);
      assert.equal(review.nextDrillId, "diction");
    });
  }

  it("never tells a person to turn on what is on already, or what their browser lacks", () => {
    const pass = (transcript: string, transcription: "on" | "off" | "unavailable") => reviewSession({
      samples: steady(6), words: [], transcript, drill: drillById("diction"), pinnedLevel: null, transcription,
    }).nextReason;
    assert.match(pass("", "off"), /turn on transcription/i);
    assert.match(pass("Red leather", "on"), /too few words/i);
    assert.match(pass("", "unavailable"), /this browser cannot/i);
    for (const reason of [pass("Red leather", "on"), pass("", "unavailable")]) {
      assert.doesNotMatch(reason, /turn on|no words were written/i);
    }
  });

  it("notices twenty seconds without a pause in every drill and language", () => {
    const words = Array.from({ length: 40 }, (_, i) => ({ text: "word", t: 450 + (i + 1) * 480 }));
    for (const [english, said] of [[true, words], [false, words], [true, []]] as const) {
      for (const id of ["level", "unrush", "warmth", "open"]) {
        const review = reviewSession({
          samples: steady(20), words: [...said], transcript: said.map((word) => word.text).join(" "),
          drill: drillById(id), pinnedLevel: null, english,
        });
        assert.ok([review.headline, ...review.notes].some((note) => /seconds without a pause|no pauses/i.test(note)), `${id} ${english}`);
      }
    }
  });

  it("asks one question about a person's own first words, and never scores them", () => {
    const warm = (transcript: string) =>
      reviewSession({ samples: steady(8), words: [], transcript, drill: drillById("warmth"), pinnedLevel: null });
    const kind = warm("whatever you need from me this week just ask");
    assert.match(kind.headline, /You began with “whatever you need from me this week just…”/);
    assert.match(kind.headline, /what would you hear\?$/);
    assert.match(warm("Thank you for telling me. I had no idea.").headline, /“Thank you for telling me”/);
    assert.match(warm("मुझे खेद है कि आप अकेले थे").headline, /“मुझे खेद है कि आप अकेले थे”/);
    assert.match(warm("").headline, /first thing you said/);
    for (const review of [kind, warm("")]) {
      assert.equal(review.overall, null);
      assert.equal(review.nextDrillId, "warmth");
      assert.equal(review.carriedNote, review.headline);
    }
  });

  it("does not judge another language by English rules", () => {
    const words = Array.from({ length: 24 }, (_, i) => ({ text: "er", t: 700 + i * 300 }));
    const input = { samples: steady(8), words, transcript: words.map((word) => word.text).join(" "), pinnedLevel: null, english: false };
    const level = reviewSession({ ...input, drill: drillById("level") });
    assert.deepEqual(level.notes, []);
    assert.equal(level.dimensions.find(({ id }) => id === "pace")?.score, null);
    assert.match(level.dimensions.find(({ id }) => id === "pace")?.detail ?? "", /200 words a minute.*not scored/i);
    const diction = reviewSession({ ...input, drill: drillById("diction") });
    assert.match(diction.nextReason, /works in English/i);
    assert.doesNotMatch(diction.nextReason, /turn on transcription/i);
  });

  it("counts silence as part of the pace", () => {
    const spoken = steady(20);
    const words = Array.from({ length: 40 }, (_, i) => ({ text: "word", t: 450 + ((i + 1) * 19_500) / 40 }));
    const wpm = (samples: Sample[], ws: typeof words) =>
      deriveLive({ samples, words: ws, transcript: "", drill: drillById("unrush"), pinnedLevel: null }).paceWpm ?? 0;
    const paused = spoken.flatMap((sample) =>
      sample.t < 10_000 ? [sample] : [{ ...sample, t: sample.t + 5000 }]);
    const silence = Array.from({ length: 100 }, (_, i) => ({ ...spoken[0], t: 10_000 + i * 50 }));
    const withPause = [...paused, ...silence].sort((a, b) => a.t - b.t);
    const later = words.map((word) => (word.t < 10_000 ? word : { ...word, t: word.t + 5000 }));
    assert.ok(Math.abs(wpm(spoken, words) - 122) < 4, `${wpm(spoken, words)}`);
    assert.ok(Math.abs(wpm(withPause, later) - 98) < 4, `${wpm(withPause, later)}`);
  });

  it("says which part of a pass the browser did not hear", () => {
    const samples = steady(12).filter((sample) => sample.t < 5000 || sample.t > 9000);
    const review = reviewSession({ samples, words: [], transcript: "", drill: drillById("level"), pinnedLevel: null });
    assert.ok(Math.abs(review.unheardMs - 4000) <= 100, `${review.unheardMs}`);
    assert.equal(review.insufficient, false);
  });

  it("tells a muted microphone from a short pass", () => {
    const samples = steady(6).map((sample) => ({ ...sample, dbfs: -160, speaking: false }));
    const review = reviewSession({ samples, words: [], transcript: "", drill: drillById("level"), pinnedLevel: null });
    assert.match(review.headline, /not muted/i);
  });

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

  it("still scores a Diction reading that misses the last words, and counts them", () => {
    const drill = drillById("diction");
    const script = drill.passages[0];
    const without = (count: number) => reviewSession({
      samples: steady(6), words: [], drill, pinnedLevel: null, script, transcript: script.split(" ").slice(0, -count).join(" "),
    });
    const scores = [1, 3].map((count) => without(count).dimensions.find(({ id }) => id === "articulation")?.score ?? 0);
    assert.ok(scores[0] < 100 && scores[0] > scores[1] && scores[1] >= 85, scores.join(", "));
    assert.equal(typeof without(1).overall, "number");
    assert.match(without(1).dimensions.find(({ id }) => id === "articulation")?.detail ?? "", /near “hear”/);
    assert.equal(without(8).overall, null);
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
  assert.match(result.dimensions.find((d) => d.id === "pace")?.detail ?? "", /needs transcription/i);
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
