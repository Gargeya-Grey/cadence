import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hear, VOICES } from "./fixtures/voices";
import { SWING_LIMIT_DB, volumeReport } from "./volume";

type Room = Parameters<typeof hear>[1];

const swings = (room?: Room) =>
  VOICES.map((voice) => volumeReport(hear(voice, room))?.swingDb ?? NaN);
const calledEven = (values: number[]) => values.filter((swing) => swing <= SWING_LIMIT_DB).length;

describe("volumeReport on 40 real readers", () => {
  const asRead = swings();

  it("leaves most of them alone", () => {
    assert.ok(calledEven(asRead) >= 34, `${calledEven(asRead)} of 40`);
  });

  for (const [name, room] of [
    ["a quiet microphone", { voiceDb: -50, roomDb: -84 }],
    ["a noisy room", { voiceDb: -26, roomDb: -45 }],
    ["a loud voice in a silent room", { voiceDb: -16, roomDb: -75 }],
  ] as const) {
    it(`leaves most of them alone with ${name}`, () => {
      const even = calledEven(swings(room));
      assert.ok(even >= 34, `${even} of 40`);
    });
  }

  for (const [name, gain] of [
    ["swells and dips", (_: number, seconds: number) => 6 * Math.sin((2 * Math.PI * seconds) / 8)],
    ["sinks from start to end", (share: number) => -10 * share],
    ["gets louder halfway", (share: number) => (share > 0.5 ? 9 : 0)],
  ] as const) {
    it(`notices when the same voice ${name}`, () => {
      const wandering = swings({ gain });
      assert.ok(calledEven(wandering) <= 1, `${calledEven(wandering)} of 40 were called even`);
      wandering.forEach((swing, i) => {
        const wasEven = asRead[i] <= SWING_LIMIT_DB;
        assert.ok(!wasEven || swing > asRead[i], `${asRead[i]} became ${swing}`);
      });
    });
  }

  it("points at the loud stretch", () => {
    for (const voice of VOICES) {
      const samples = hear(voice, { gain: (share) => (share > 0.5 && share < 0.62 ? 12 : 0) });
      const at = ((volumeReport(samples)?.high.t ?? 0) - 1000) / (voice.level.length * 50);
      assert.ok(at > 0.47 && at < 0.65, `reader ${voice.reader}: ${at}`);
    }
  });

  it("sees a voice sink, with its quietest stretch in the second half", () => {
    for (const voice of VOICES) {
      const report = volumeReport(hear(voice, { gain: (share) => -10 * share }));
      const at = ((report?.low.t ?? 0) - 1000) / (voice.level.length * 50);
      assert.ok(at > 0.5 && (report?.driftDb ?? 0) < -2, `reader ${voice.reader}: ${at}, ${report?.driftDb} dB`);
    }
  });

  it("does not let one loud click change the answer", () => {
    const clicked = swings({ gain: (_, seconds) => (seconds >= 20 && seconds < 20.1 ? 18 : 0) });
    clicked.forEach((swing, i) => assert.ok(Math.abs(swing - asRead[i]) < 1, `${asRead[i]} became ${swing}`));
  });
});

it("needs a few seconds of speech before it compares anything", () => {
  assert.equal(volumeReport([]), null);
  assert.equal(volumeReport(hear(VOICES[0]).slice(0, 50)), null);
});
