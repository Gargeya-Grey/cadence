import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hear, VOICES, type Voice } from "./fixtures/voices";
import type { Sample } from "./metrics";
import { pauseReport, STRETCH_LIMIT_MS } from "./pauses";

/** Seconds of speech and silence in turn, silence first. */
function turns(...seconds: number[]): Sample[] {
  const speaking = seconds.flatMap((length, i) => Array<boolean>(Math.round(length * 20)).fill(i % 2 === 1));
  return speaking.map((on, i) => ({
    t: (i + 1) * 50,
    dbfs: on ? -30 : -62,
    speaking: on,
    pitchHz: on ? 150 : null,
    consonantRatio: 0,
    clipped: false,
    noiseDb: -62,
  }));
}

describe("pauseReport", () => {
  it("counts the silence between words and not the silence around them", () => {
    assert.deepEqual(pauseReport(turns(1, 3, 0.8, 2, 0.5, 4, 2)), {
      startMs: 1000,
      endMs: 11300,
      count: 2,
      longestMs: 800,
      stretch: { startMs: 7300, ms: 4000 },
    });
  });

  it("keeps a short gap inside the words around it", () => {
    const report = pauseReport(turns(1, 3, 0.3, 2, 1));
    assert.equal(report?.count, 0);
    assert.deepEqual(report?.stretch, { startMs: 1000, ms: 5300 });
  });

  it("does not take a click for a word", () => {
    const report = pauseReport(turns(0.5, 0.1, 0.5, 3, 0.5, 0.1, 0.5, 2, 1));
    assert.equal(report?.startMs, 1100);
    assert.equal(report?.count, 1);
    assert.equal(report?.longestMs, 1100);
  });

  it("does not fill a part the browser did not hear with speech or with a pause", () => {
    const missing = (samples: Sample[], from: number, to: number) => samples.filter(({ t }) => t <= from || t >= to);
    const middle = pauseReport(missing(turns(1, 15, 1), 5000, 9000));
    assert.equal(middle?.count, 0);
    assert.deepEqual(middle?.stretch, { startMs: 9000, ms: 7000 });
    // The hole starts in a silence and ends in the next words.
    assert.equal(pauseReport(missing(turns(1, 3, 2, 3, 1), 5000, 7000))?.count, 0);
    const start = pauseReport(missing(turns(5, 4, 1), 100, 5050));
    assert.equal(start?.startMs, 5050);
  });

  it("has nothing to say about silence", () => {
    assert.equal(pauseReport([]), null);
    assert.equal(pauseReport(turns(5)), null);
  });
});

describe("pauseReport on 40 real readers", () => {
  /** The same voice for 14 seconds with its silences cut out. */
  const nonstop = (voice: Voice): Voice => {
    const spoken = voice.level.flatMap((db, i) => (db > -25 ? [i] : [])).slice(0, 280);
    return { ...voice, level: spoken.map((i) => voice.level[i]), pitch: spoken.map((i) => voice.pitch[i]) };
  };
  const longStretches = (voices: Voice[]) =>
    voices.filter((voice) => (pauseReport(hear(voice))?.stretch.ms ?? 0) > STRETCH_LIMIT_MS).length;

  it("finds the pauses that are in the recording", () => {
    const close = VOICES.filter((voice) => Math.abs((pauseReport(hear(voice))?.count ?? 0) - voice.silences) <= 2);
    assert.ok(close.length >= 38, `${close.length} of 40`);
  });

  it("gives no count when the room is too loud for one", () => {
    for (const voice of VOICES) {
      const report = pauseReport(hear(voice, { roomDb: -40 }));
      assert.equal(report?.count, null);
      assert.ok((report?.stretch.ms ?? 0) > 0);
    }
  });

  it("tells a voice that never pauses from one that does", () => {
    assert.ok(longStretches(VOICES) <= 4, `${longStretches(VOICES)} of 40 as read`);
    assert.ok(longStretches(VOICES.map(nonstop)) >= 38, `${longStretches(VOICES.map(nonstop))} of 40 without pauses`);
  });
});
