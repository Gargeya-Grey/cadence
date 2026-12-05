import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatClock, scoreWord, spreadWords } from "./format";

describe("formatClock", () => {
  it("renders minutes and padded seconds, never negative", () => {
    assert.equal(formatClock(0), "0:00");
    assert.equal(formatClock(59_000), "0:59");
    assert.equal(formatClock(65_000), "1:05");
    assert.equal(formatClock(125_400), "2:05");
    assert.equal(formatClock(-500), "0:00");
  });
});

describe("scoreWord", () => {
  it("maps a score to a practice word across the bands", () => {
    assert.equal(scoreWord(null), "Not enough yet");
    assert.equal(scoreWord(90), "Held");
    assert.equal(scoreWord(85), "Held");
    assert.equal(scoreWord(84), "Close");
    assert.equal(scoreWord(70), "Close");
    assert.equal(scoreWord(69), "Uneven");
    assert.equal(scoreWord(55), "Uneven");
    assert.equal(scoreWord(54), "Work this");
  });
});

describe("spreadWords", () => {
  it("distributes a batch of words between the last word and the arrival time", () => {
    const spread = spreadWords(["one", "two", "three"], [], 1000, 0);
    assert.deepEqual(
      spread.map((word) => word.t),
      [1000 / 3, (2 * 1000) / 3, 1000],
    );
    assert.deepEqual(
      spread.map((word) => word.text),
      ["one", "two", "three"],
    );
  });

  it("continues from the previous word when one already exists", () => {
    const previous = [{ t: 500 }];
    const spread = spreadWords(["a", "b"], previous, 900, 0);
    assert.deepEqual(
      spread.map((word) => word.t),
      [700, 900],
    );
  });

  it("never moves a word backwards in time", () => {
    const spread = spreadWords(["a", "b"], [{ t: 1000 }], 800, 0);
    assert.ok(spread[0].t >= 1000 && spread[1].t >= spread[0].t);
  });
});
