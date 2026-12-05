import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loudnessMeterAria } from "./meter-a11y";

describe("loudnessMeterAria", () => {
  it("stays decorative until there is a measured level", () => {
    // Not ready yet: no meter role at all.
    assert.deepEqual(loudnessMeterAria(false, null, 0, "Finding your level", false), {});
    // Ready (a pinned level makes levelDb non-null) but no recent speech, so
    // relativeDb is still null. Emitting role="meter" here without a value is
    // the aria-required-attr bug; the helper must stay decorative instead.
    assert.deepEqual(loudnessMeterAria(true, null, 0, "Finding your level", false), {});
  });

  it("is a complete meter once a relative level exists", () => {
    const aria = loudnessMeterAria(true, 3.2, 3.2, "In the pocket", false);
    assert.equal(aria.role, "meter");
    assert.equal(aria["aria-valuenow"], 3);
    assert.equal(aria["aria-valuemin"], -12);
    assert.equal(aria["aria-valuemax"], 12);
    assert.equal(aria["aria-label"], "Loudness relative to your level");
    assert.equal(aria["aria-valuetext"], "In the pocket, 3.2 decibels above your level");
  });

  it("reads quiet, holding, and centered values cleanly", () => {
    assert.equal(
      loudnessMeterAria(true, -7.4, -7.4, "Falling away", true)["aria-valuetext"],
      "Falling away, holding, 7.4 decibels below your level",
    );
    assert.equal(
      loudnessMeterAria(true, 0, 0, "In the pocket", false)["aria-valuetext"],
      "In the pocket, right at your level",
    );
    assert.equal(loudnessMeterAria(true, 8, 8, "Pushing", false)["aria-valuenow"], 8);
  });
});
