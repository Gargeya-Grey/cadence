import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeFrame, pitchFactorFor } from "./frame";
import { createGate } from "./signal";

const SAMPLE_RATE = 48000;
const FFT_SIZE = 4096;

function tone(hz: number, amplitude: number, length = FFT_SIZE): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = amplitude * Math.sin((2 * Math.PI * hz * i) / SAMPLE_RATE);
  return out;
}

function spectrum(peakDb = -70): Float32Array {
  const out = new Float32Array(FFT_SIZE / 2).fill(-100);
  for (let i = 1; i < out.length; i++) out[i] = peakDb;
  return out;
}

function primeGate(frames: number, level: Float32Array) {
  let gate = createGate();
  for (let i = 0; i < frames; i++) {
    gate = analyzeFrame({
      timeDomain: level,
      freqDb: spectrum(),
      sampleRate: SAMPLE_RATE,
      gate,
      t: i * 50,
      dtMs: 50,
      pitchFactor: pitchFactorFor(SAMPLE_RATE),
    }).gate;
  }
  return gate;
}

describe("analyzeFrame", () => {
  it("hears a voiced tone as speech with a pitch near the played frequency", () => {
    const quiet = tone(120, 0.0008);
    const gate = primeGate(12, quiet);
    const voiced = tone(180, 0.3);
    const { sample } = analyzeFrame({
      timeDomain: voiced,
      freqDb: spectrum(-50),
      sampleRate: SAMPLE_RATE,
      gate,
      t: 700,
      dtMs: 50,
      pitchFactor: pitchFactorFor(SAMPLE_RATE),
    });
    assert.equal(sample.speaking, true);
    assert.ok(sample.pitchHz != null && Math.abs(sample.pitchHz - 180) < 6, `pitch ~180, got ${sample.pitchHz}`);
    assert.equal(sample.clipped, false);
  });

  it("leaves a quiet frame unspeaking after the room is primed", () => {
    const quiet = tone(120, 0.0008);
    const gate = primeGate(12, quiet);
    const { sample } = analyzeFrame({
      timeDomain: quiet,
      freqDb: spectrum(),
      sampleRate: SAMPLE_RATE,
      gate,
      t: 700,
      dtMs: 50,
      pitchFactor: pitchFactorFor(SAMPLE_RATE),
    });
    assert.equal(sample.speaking, false);
    assert.equal(sample.pitchHz, null);
  });

  it("keeps the pitch of a voice on a very quiet microphone", () => {
    // About -65 dBFS over a room at about -84.
    const gate = primeGate(40, tone(120, 0.00009));
    const { sample } = analyzeFrame({
      timeDomain: tone(180, 0.0008),
      freqDb: spectrum(-90),
      sampleRate: SAMPLE_RATE,
      gate,
      t: 2100,
      dtMs: 50,
      pitchFactor: pitchFactorFor(SAMPLE_RATE),
    });
    assert.equal(sample.speaking, true);
    assert.ok(sample.pitchHz != null && Math.abs(sample.pitchHz - 180) < 6, `got ${sample.pitchHz}`);
  });

  it("flags a clipped frame", () => {
    const loud = tone(180, 0.3);
    loud[10] = 1.2;
    const { sample } = analyzeFrame({
      timeDomain: loud,
      freqDb: spectrum(-20),
      sampleRate: SAMPLE_RATE,
      gate: createGate(),
      t: 0,
      dtMs: 50,
      pitchFactor: 1,
    });
    assert.equal(sample.clipped, true);
  });

  it("keeps one frame well inside a millisecond-scale budget (regression guard)", () => {
    const voiced = tone(180, 0.3);
    const freq = spectrum(-50);
    const pitchFactor = pitchFactorFor(SAMPLE_RATE);
    let gate = primeGate(12, tone(120, 0.0008));
    const run = (frames: number) => {
      const start = process.hrtime.bigint();
      for (let i = 0; i < frames; i++) {
        gate = analyzeFrame({
          timeDomain: voiced,
          freqDb: freq,
          sampleRate: SAMPLE_RATE,
          gate,
          t: i * 50,
          dtMs: 50,
          pitchFactor,
        }).gate;
      }
      return Number(process.hrtime.bigint() - start) / 1e6 / frames;
    };
    run(200); // warm up the JIT
    const median = [run(500), run(500), run(500)].sort((a, b) => a - b)[1];
    // Measured ~0.2 ms/frame on a desktop CPU. The budget is deliberately
    // generous so it never flakes on slow CI but still fails a catastrophic
    // regression (an added O(n^2) pass, a much larger FFT, or lost downsampling).
    assert.ok(median < 8, `per-frame cost regressed to ${median.toFixed(3)} ms`);
  });
});

describe("pitchFactorFor", () => {
  it("downsamples fast rates and leaves slow rates alone", () => {
    assert.equal(pitchFactorFor(48000), 3);
    assert.equal(pitchFactorFor(44100), 3);
    assert.equal(pitchFactorFor(16000), 1);
  });
});
