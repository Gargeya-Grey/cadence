import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { drillById } from "../drills";
import { PASS_LIMIT_MS, pickCue, QUIET, stepCue, type Cue } from "./cues";
import { hear, VOICES } from "./fixtures/voices";
import { blankLive, deriveLive, type Practising, type Sample } from "./metrics";

const practice = (id: string): Cue => ({ id, kind: "practice", text: id });
const alert = (id: string, holds = false): Cue => ({ id, kind: "alert", text: id, holds });

describe("stepCue", () => {
  const said = stepCue(QUIET, practice("drop"), 1000);

  it("shows a line for six seconds, then goes quiet", () => {
    assert.equal(said.showing?.id, "drop");
    assert.equal(stepCue(said, null, 6900).showing?.id, "drop");
    assert.equal(stepCue(said, null, 7000).showing, null);
  });

  it("keeps practice lines twenty seconds apart, also different ones", () => {
    const quiet = stepCue(said, null, 7000);
    assert.equal(stepCue(quiet, practice("drop"), 20_900).showing, null);
    assert.equal(stepCue(quiet, practice("rise"), 20_900).showing, null);
    assert.equal(stepCue(quiet, practice("rise"), 21_000).showing?.id, "rise");
  });

  it("lets a microphone problem speak over a practice line", () => {
    assert.equal(stepCue(said, alert("clip"), 1200).showing?.id, "clip");
  });

  it("holds a muted microphone on the screen until it is fixed", () => {
    const muted = stepCue(QUIET, alert("muted", true), 2500);
    assert.equal(stepCue(muted, alert("muted", true), 60_000).showing?.id, "muted");
    assert.equal(stepCue(muted, null, 2600).showing, null);
  });

  it("does not repeat an alert that comes and goes", () => {
    const quiet = stepCue(stepCue(QUIET, alert("clip"), 1000), null, 7000);
    assert.equal(stepCue(quiet, alert("clip"), 8000).showing, null);
    assert.equal(stepCue(quiet, alert("clip"), 21_000).showing?.id, "clip");
  });
});

describe("pickCue", () => {
  const level = drillById("level");
  const talking = { elapsedMs: 9000, speechMs: 8000, speakingNow: true, levelDb: -30 };

  it("puts clipping ahead of the practice", () => {
    const live = blankLive({ ...talking, clippedRecently: true, relativeDb: 12 });
    assert.equal(pickCue(live, level)?.id, "clip");
  });

  it("speaks about volume only outside the green band", () => {
    assert.equal(pickCue(blankLive({ ...talking, relativeDb: 3.5 }), level), null);
    assert.equal(pickCue(blankLive({ ...talking, relativeDb: -3.6 }), level)?.id, "drop");
    assert.equal(pickCue(blankLive({ ...talking, relativeDb: 3.6 }), level)?.id, "rise");
  });

  it("stays quiet in Diction, Warmth, and Open, whatever the voice does", () => {
    const live = blankLive({ ...talking, relativeDb: -9, overrunMs: 20_000, paceWpm: 260, melodyLabel: "flat" });
    for (const id of ["diction", "warmth", "open"]) assert.equal(pickCue(live, drillById(id)), null);
  });

  it("follows the note of the last take instead of the drill", () => {
    const live = blankLive({ ...talking, relativeDb: -9, paceWpm: 260 });
    assert.equal(pickCue(live, drillById("open"), "volume")?.id, "drop");
    assert.equal(pickCue(live, level, "pace")?.id, "rush");
    assert.equal(pickCue(live, level, "pauses"), null);
  });

  it("warns before a pass ends by itself", () => {
    assert.equal(pickCue(blankLive({ ...talking, elapsedMs: PASS_LIMIT_MS - 31_000 }), level), null);
    assert.match(pickCue(blankLive({ ...talking, elapsedMs: PASS_LIMIT_MS - 30_000 }), level)?.text ?? "", /thirty seconds/i);
  });
});

/** Plays a pass through the live screen, eleven times a second like the app. */
function linesDuring(samples: Sample[], drillId: string, note: Practising | null = null): string[] {
  const drill = drillById(drillId);
  const lines: string[] = [];
  let memory = QUIET;
  for (let end = 2; end <= samples.length; end += 2) {
    const live = deriveLive({ samples: samples.slice(0, end), words: [], transcript: "", drill, pinnedLevel: null });
    const next = stepCue(memory, pickCue(live, drill, note), live.elapsedMs);
    if (next.showing && next.showing !== memory.showing) lines.push(next.showing.id);
    memory = next;
  }
  return lines;
}

it("says the time that is left once, while it is true", () => {
  let memory = QUIET;
  const said: number[] = [];
  for (let now = PASS_LIMIT_MS - 40_000; now < PASS_LIMIT_MS; now += 90) {
    const live = blankLive({ elapsedMs: now, speechMs: 300_000, speakingNow: true });
    const next = stepCue(memory, pickCue(live, drillById("open")), now);
    if (next.showing?.id === "time" && memory.showing?.id !== "time") said.push(PASS_LIMIT_MS - now);
    memory = next;
  }
  assert.equal(said.length, 1);
  assert.ok(said[0] > 29_000 && said[0] <= 30_000, `${said[0]}`);
});

describe("the screen while 40 real readers speak", () => {
  it("says at most three lines a minute", () => {
    for (const drillId of ["level", "unrush", "open"]) {
      for (const voice of VOICES) {
        const samples = hear(voice);
        const lines = linesDuring(samples, drillId);
        const minutes = samples[samples.length - 1].t / 60_000;
        assert.ok(lines.length <= Math.ceil(3 * minutes), `${drillId} ${voice.reader}: ${lines.join(", ")}`);
        if (drillId === "open") assert.deepEqual(lines, []);
      }
    }
  });
});

describe("a microphone that gives nothing", () => {
  const silence = (db: number, seconds: number): Sample[] =>
    Array.from({ length: seconds * 20 }, (_, i) => ({
      t: (i + 1) * 50, dbfs: db, speaking: false, pitchHz: null, consonantRatio: 0, clipped: false, noiseDb: -68,
    }));

  it("is called muted within three seconds", () => {
    assert.deepEqual(linesDuring(silence(-160, 2), "level"), []);
    assert.deepEqual(linesDuring(silence(-160, 3), "level"), ["muted"]);
  });

  it("gets a gentle hint when there is a room and no voice", () => {
    assert.deepEqual(linesDuring(silence(-62, 7), "warmth"), []);
    assert.deepEqual(linesDuring(silence(-62, 20), "warmth"), ["silent"]);
  });
});
