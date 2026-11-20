import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pickCue } from "./cues";
import { blankLive } from "./metrics";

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
  });
});
