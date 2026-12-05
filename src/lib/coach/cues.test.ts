import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pickCue, rememberCue, shouldShowCue, type Cue } from "./cues";
import { blankLive } from "./metrics";

describe("cue pacing", () => {
  const cue = (id: string, priority: number): Cue => ({ id, priority, text: id });

  it("shows the first cue with no memory", () => {
    assert.equal(shouldShowCue(null, cue("rash", 74), 1000), true);
  });

  it("does not repeat the same cue inside seven seconds", () => {
    const last = rememberCue(cue("rash", 74), 1000);
    assert.equal(shouldShowCue(last, cue("rash", 74), 7500), false);
    assert.equal(shouldShowCue(last, cue("rash", 74), 8001), true);
  });

  it("lets a different cue through sooner, but only if it is stronger", () => {
    const last = rememberCue(cue("rash", 74), 1000);
    assert.equal(shouldShowCue(last, cue("clip", 100), 2000), true, "a stronger cue interrupts early");
    assert.equal(shouldShowCue(last, cue("filler", 52), 2000), false, "a weaker cue waits");
    assert.equal(shouldShowCue(last, cue("filler", 52), 5600), true, "a weaker cue shows after 4.5s");
  });

  it("remembers the cue identity, time, and priority", () => {
    assert.deepEqual(rememberCue(cue("rush", 68), 4200), { id: "rush", at: 4200, priority: 68 });
  });
});

describe("pickCue", () => {
  it("puts clipping ahead of everything else", () => {
    const cue = pickCue(
      blankLive({
        elapsedMs: 2000,
        clippedRecently: true,
        speakingNow: true,
        relativeDb: 12,
        speechMs: 2000,
      }),
      "level",
    );
    assert.equal(cue?.id, "clip");
  });

  it("names a rash jump while it is still in the ear", () => {
    const cue = pickCue(
      blankLive({
        elapsedMs: 4000,
        speakingNow: true,
        lastJumpAgeMs: 400,
        speechMs: 3000,
        levelDb: -30,
      }),
      "open",
    );
    assert.equal(cue?.id, "rash");
    assert.match(cue?.text ?? "", /rash/i);
  });

  it("tells a settled voice to stay", () => {
    const cue = pickCue(
      blankLive({
        elapsedMs: 8000,
        speakingNow: true,
        inPocket: true,
        speechMs: 6000,
        levelDb: -30,
        relativeDb: 0.4,
      }),
      "level",
    );
    assert.equal(cue?.id, "pocket");
    assert.match(cue?.text ?? "", /same volume/i);
    assert.doesNotMatch(cue?.text ?? "", /pace/i);
  });

  it("describes a Diction difference as a transcript match issue", () => {
    const cue = pickCue(blankLive({
      elapsedMs: 4000,
      speechMs: 3000,
      scriptScore: 75,
      scriptMiss: "leather",
    }), "diction");
    assert.equal(cue?.id, "diction");
    assert.match(cue?.text ?? "", /transcript.*leather/i);
  });
});
