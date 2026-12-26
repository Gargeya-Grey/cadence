import assert from "node:assert/strict";
import { it } from "node:test";
import { answerTakes, type Choice, type Measures } from "./coach/compare";
import { hear, VOICES } from "./coach/fixtures/voices";
import { reviewSession } from "./coach/metrics";
import { drillById } from "./drills";
import { keepTake, outlineOf, type Take } from "./takes";

const samples = hear(VOICES[0]);
const review = reviewSession({ samples, words: [], transcript: "", drill: drillById("own"), pinnedLevel: null });

it("keeps the last two takes and goes on counting", () => {
  let takes: Take[] = [];
  for (let i = 0; i < 4; i++) takes = keepTake(takes, { sound: null, review, outline: [] });
  assert.deepEqual(takes.map((take) => take.number), [3, 4]);
});

it("draws a take between silence and its loudest moment", () => {
  const bars = outlineOf(samples);
  assert.equal(bars.length, 44);
  assert.equal(Math.max(...bars), 1);
  assert.ok(Math.min(...bars) >= 0);
  assert.deepEqual(outlineOf([]), []);
});

it("stays on the person's own words, whatever the note is about", () => {
  assert.equal(review.nextDrillId, "own");
  assert.doesNotMatch(`${review.headline} ${review.nextReason}`, /drill|passage/i);
});

const measures = (swingDb: number | null): Measures => ({ swingDb, stretchMs: null, pauses: null, paceWpm: null, melodySpread: null, spokenMs: 20000 });
const answer = (from: number | null, to: number, choice: Choice, practising: "volume" | null = "volume") =>
  answerTakes({ before: measures(from), after: measures(to), practising, paceBand: [120, 175], numbers: [1, 2], choice });

it("agrees, disagrees, or steps back, and always about the note", () => {
  assert.equal(answer(9, 3, "second").lead, "Cadence heard it too.");
  assert.equal(answer(9, 3, "first").lead, "Cadence heard it the other way.");
  assert.equal(answer(6, 12, "first").lead, "Cadence heard it too.");
  assert.equal(answer(9, 3, "neither").lead, "Cadence did hear a change.");
  assert.match(answer(6, 5, "second").lead, /no clear change/);
  assert.match(answer(6, 5, "neither").lead, /no clear difference either/);
  assert.equal(answer(9, 3, "second", null).lead, "This one is for your ear.");
  assert.equal(answer(null, 3, "second").lead, "This one is for your ear.");
});
