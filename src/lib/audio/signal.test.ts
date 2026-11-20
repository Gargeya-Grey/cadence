import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createGate, detectPitch, spectrumShape, stepGate } from "./signal";

function sine(hz: number, sampleRate: number, length: number, amplitude = 0.4): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = amplitude * Math.sin((2 * Math.PI * hz * i) / sampleRate);
  }
  return out;
}

function runGate(frames: { db: number; pitched?: boolean }[], dt = 50) {
  let gate = createGate();
  const trace = [];
  for (const frame of frames) {
    gate = stepGate(gate, frame.db, dt, Boolean(frame.pitched));
    trace.push(gate);
  }
  return trace;
}

describe("detectPitch", () => {
  it("finds a steady speech tone", () => {
    const pitch = detectPitch(sine(180, 16000, 2048), 16000);
    assert.ok(pitch);
    assert.ok(Math.abs(pitch.hz - 180) < 3, `expected ~180 Hz, got ${pitch.hz}`);
    assert.ok(pitch.clarity > 0.8);
  });

  it("ignores silence", () => {
    assert.equal(detectPitch(new Float32Array(2048), 16000), null);
  });
});

describe("spectrumShape", () => {
  it("hears more edge when energy sits in the consonants", () => {
    const dull = new Float32Array(512).fill(-90);
    const bright = new Float32Array(512).fill(-90);
    const sampleRate = 16000;
    const fftSize = 1024;
    const binHz = sampleRate / fftSize;
    for (let i = 0; i < dull.length; i++) {
      const hz = i * binHz;
      if (hz >= 300 && hz <= 800) dull[i] = -20;
      if (hz >= 2500 && hz <= 4500) bright[i] = -18;
      if (hz >= 400 && hz <= 700) bright[i] = -35;
    }
    const dullShape = spectrumShape(dull, sampleRate, fftSize);
    const brightShape = spectrumShape(bright, sampleRate, fftSize);
    assert.ok(brightShape.consonantRatio > dullShape.consonantRatio * 3);
  });
});

describe("stepGate", () => {
  it("treats a quiet room as silence", () => {
    const trace = runGate(Array.from({ length: 30 }, () => ({ db: -62 })));
    assert.equal(trace[trace.length - 1].speaking, false);
  });

  it("hears speech after a quiet opening", () => {
    const frames = [
      ...Array.from({ length: 12 }, () => ({ db: -60 })),
      ...Array.from({ length: 20 }, () => ({ db: -28 })),
    ];
    const trace = runGate(frames);
    assert.equal(trace[14].speaking, true);
    assert.ok(trace[14].noiseDb < -50);
  });

  it("hears someone who starts speaking immediately", () => {
    const trace = runGate(Array.from({ length: 24 }, () => ({ db: -28 })));
    assert.equal(trace[trace.length - 1].speaking, true);
    assert.ok(trace[trace.length - 1].noiseDb < -35);
  });

  it("does not let one silent buffer become the noise floor", () => {
    const frames = [
      ...Array.from({ length: 12 }, () => ({ db: -58 })),
      { db: -160 },
      ...Array.from({ length: 20 }, () => ({ db: -58 })),
    ];
    const trace = runGate(frames);
    const last = trace[trace.length - 1];
    assert.ok(last.noiseDb > -70, `floor stuck at ${last.noiseDb}`);
    assert.equal(last.speaking, false);
  });

  it("stops calling a pause speech", () => {
    const frames = [
      ...Array.from({ length: 12 }, () => ({ db: -60 })),
      ...Array.from({ length: 20 }, () => ({ db: -30 })),
      ...Array.from({ length: 8 }, () => ({ db: -60 })),
    ];
    const trace = runGate(frames);
    assert.equal(trace[trace.length - 1].speaking, false);
    assert.equal(trace[20].speaking, true);
  });

  it("lets a steady louder room stop counting as speech", () => {
    const frames = [
      ...Array.from({ length: 20 }, () => ({ db: -65 })),
      ...Array.from({ length: 220 }, () => ({ db: -48 })),
    ];
    const trace = runGate(frames);
    assert.equal(trace[trace.length - 1].speaking, false);
  });

  it("uses pitch to catch a quiet voice", () => {
    const frames = [
      ...Array.from({ length: 12 }, () => ({ db: -64 })),
      ...Array.from({ length: 10 }, () => ({ db: -44, pitched: true })),
    ];
    const trace = runGate(frames);
    assert.equal(trace[trace.length - 1].speaking, true);
  });
});
