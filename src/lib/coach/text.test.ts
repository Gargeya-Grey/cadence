import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { alignScript, findFillers, scoreWarmth, tokenize } from "./text";
import { DRILLS } from "../drills";

describe("findFillers", () => {
  it("catches definite fillers and leaves real words alone", () => {
    const hits = findFillers("Um I think the umbrella is, you know, basically ready.");
    const words = hits.map((hit) => hit.word);
    assert.ok(words.includes("um"));
    assert.ok(words.includes("you know"));
    assert.ok(words.includes("basically"));
    assert.equal(tokenize("the umbrella").includes("um"), false);
    assert.equal(
      hits.find((hit) => hit.word === "um")?.definite,
      true,
    );
  });
});

describe("alignScript", () => {
  const script = "Red leather yellow leather unique New York";

  it("scores an exact reading as faithful", () => {
    const aligned = alignScript(script, "Red leather, yellow leather. Unique New York.");
    assert.ok(aligned);
    assert.equal(aligned.fidelity, 1);
    assert.equal(aligned.firstMiss, null);
    assert.ok(aligned.score >= 95);
  });

  it("does not punish a clean reading that stops early", () => {
    const aligned = alignScript(script, "Red leather yellow leather");
    assert.ok(aligned);
    assert.equal(aligned.fidelity, 1);
    assert.ok(aligned.coverage < 0.8);
    assert.ok(aligned.score > 70);
  });

  it("names the first missed word", () => {
    const aligned = alignScript(script, "Red weather yellow leather unique New York");
    assert.ok(aligned);
    assert.equal(aligned.firstMiss, "leather");
    assert.ok(aligned.substitutions >= 1);
  });

  it("does not call a correct diction opening a miss", () => {
    const passage = DRILLS.find((drill) => drill.id === "diction")?.passages[0] ?? "";
    const opening = "Red leather yellow leather unique New York the";
    const aligned = alignScript(passage, opening);
    assert.ok(aligned);
    assert.equal(aligned.firstMiss, null);
    assert.equal(aligned.fidelity, 1);
    assert.ok(aligned.coverage < 0.6);
  });

  it("does not treat one extra word as the whole script", () => {
    const passage = DRILLS.find((drill) => drill.id === "diction")?.passages[0] ?? "";
    const aligned = alignScript(passage, "Red leather yellow leather banana");
    assert.ok(aligned);
    assert.ok(aligned.coverage < 0.5);
    assert.notEqual(aligned.fidelity, 1);
  });

  const fullPassage = DRILLS.find((drill) => drill.id === "diction")!.passages[0];

  for (const [position, heard] of [
    ["before", `Um ${fullPassage}`],
    ["within", fullPassage.replace("Unique New York", "Unique um New York")],
  ] as const) {
    it(`counts a single insertion ${position} a full reading without shifting matches`, () => {
      const aligned = alignScript(fullPassage, heard);
      assert.ok(aligned);
      assert.equal(aligned.hits, 27);
      assert.equal(aligned.insertions, 1);
      assert.equal(aligned.deletions, 0);
      assert.equal(aligned.substitutions, 0);
      assert.equal(aligned.firstMiss, null);
      assert.equal(aligned.coverage, 1);
    });
  }

  it("recovers the full suffix after three consecutive omissions", () => {
    const aligned = alignScript(fullPassage, fullPassage.replace("crisp black cat ", ""));
    assert.ok(aligned);
    assert.equal(aligned.hits, 24);
    assert.equal(aligned.deletions, 3);
    assert.equal(aligned.insertions, 0);
    assert.equal(aligned.substitutions, 0);
    assert.equal(aligned.firstMiss, "crisp");
    assert.equal(aligned.coverage, 1);
  });

  it("matches repeated words in order without treating a repetition as an omission", () => {
    const aligned = alignScript(script, "Red leather leather yellow leather unique New York");
    assert.ok(aligned);
    assert.equal(aligned.hits, 7);
    assert.equal(aligned.insertions, 1);
    assert.equal(aligned.deletions, 0);
    assert.equal(aligned.firstMiss, null);
  });

  it("does not count unread repeated words as omissions at the end of an incomplete pass", () => {
    const aligned = alignScript(script, "Red leather leather yellow leather");
    assert.ok(aligned);
    assert.equal(aligned.coverage, 4 / 7);
    assert.equal(aligned.hits, 4);
    assert.equal(aligned.insertions, 1);
    assert.equal(aligned.deletions, 0);
    assert.equal(aligned.substitutions, 0);
    assert.equal(aligned.firstMiss, null);
  });

  it("accounts for excess transcript words after a complete reading", () => {
    const aligned = alignScript(script, `${script}${" unrelated".repeat(500)}`);
    assert.ok(aligned);
    assert.equal(aligned.hits, 7);
    assert.equal(aligned.insertions, 500);
    assert.equal(aligned.coverage, 1);
  });
});

describe("scoreWarmth", () => {
  it("rates acknowledgement above blame", () => {
    const kind = scoreWarmth(
      "I hear that you were overwhelmed, and that makes sense. What do you need from me so we can finish this together?",
    );
    const harsh = scoreWarmth(
      "You never ask for help and you always miss the deadline. You should have told me. Obviously this is your fault and I don't care why.",
    );
    assert.ok(kind);
    assert.ok(harsh);
    assert.ok(kind.score > harsh.score + 20);
    assert.ok(kind.acknowledgements.length > 0);
    assert.ok(harsh.harsh.length > 0);
  });

  it("waits until there are enough words", () => {
    assert.equal(scoreWarmth("Thanks, I hear you."), null);
  });

  it("counts an opening question once whether the recognizer includes punctuation or leaves it out", () => {
    const question = "Could you let me know what would make it easier to ask for help with a deadline next time";
    assert.equal(scoreWarmth(question)?.questions, 1);
    assert.equal(scoreWarmth(`${question}?`)?.questions, 1);
  });

  it("does not treat an opening statement as a question", () => {
    const statement = "What I need is a clear plan for the rest of the work so we can decide together what we need to change.";
    assert.equal(scoreWarmth(statement)?.questions, 0);
  });

  it("does not treat longer words as blame", () => {
    const calm =
      "Please just calmly walk me through the timeline and the shipment status before we choose a date for the next review meeting together.";
    const report = scoreWarmth(calm);
    assert.ok(report);
    assert.deepEqual(report.harsh, []);
  });
});
