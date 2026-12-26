/**
 * Rebuilds src/lib/coach/fixtures/voices.json: how loud and how high 40 people
 * are, every 50 ms, while they read aloud. Needs macOS (afconvert) and the
 * dev-clean set from https://www.openslr.org/12.
 *
 *   node --import tsx scripts/voices.ts <LibriSpeech/dev-clean folder>
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dbFromRms, detectPitch, downsample, percentile, rmsOf } from "../src/lib/audio/signal";

const RATE = 48000;
const FFT = 4096;
const SECONDS = 45;
const NORMAL_DB = -26;

const root = process.argv[2];
const work = mkdtempSync(join(tmpdir(), "voices-"));

function chapter(reader: string): { folder: string; lines: [string, string][] } {
  const chapters = readdirSync(join(root, reader)).map((name) => {
    const folder = join(root, reader, name);
    const file = readdirSync(folder).find((entry) => entry.endsWith(".trans.txt")) ?? "";
    const lines = readFileSync(join(folder, file), "utf8").trim().split("\n");
    return { folder, lines: lines.map((line) => line.split(/ (.*)/, 2) as [string, string]) };
  });
  return chapters.reduce((a, b) => (b.lines.length > a.lines.length ? b : a));
}

function decode(flac: string): Float32Array {
  const wav = join(work, "one.wav");
  execFileSync("afconvert", ["-f", "WAVE", "-d", `LEI16@${RATE}`, flac, wav]);
  const file = readFileSync(wav);
  const from = file.indexOf("data") + 8;
  return Float32Array.from({ length: (file.length - from) >> 1 }, (_, i) => file.readInt16LE(from + i * 2) / 32768);
}

function loudness(audio: Float32Array, stepS: number, windowSize: number): number[] {
  const step = Math.round(RATE * stepS);
  return Array.from({ length: Math.floor(audio.length / step) }, (_, i) =>
    dbFromRms(rmsOf(audio.subarray(Math.max(0, (i + 1) * step - windowSize), (i + 1) * step))),
  );
}

/** Silences of 400 ms or more between the first and the last word, found at 10 ms steps. */
function silencesIn(audio: Float32Array): number {
  const fine = loudness(audio, 0.01, RATE / 100);
  const floor = percentile(fine, 0.95) - 25;
  const voiced = fine.flatMap((db, i) => (db > floor ? [i] : []));
  return voiced.slice(1).filter((at, i) => at - voiced[i] > 40).length;
}

const voices = readdirSync(root).filter((name) => /^\d+$/.test(name)).sort().map((reader) => {
  const { folder, lines } = chapter(reader);
  const parts: Float32Array[] = [];
  let words = 0;
  for (const [id, text] of lines) {
    if (parts.reduce((sum, part) => sum + part.length, 0) >= SECONDS * RATE) break;
    parts.push(decode(join(folder, `${id}.flac`)));
    words += text.split(/\s+/).length;
  }
  const gap = Math.round(RATE * 0.6);
  const audio = new Float32Array(parts.reduce((sum, part) => sum + part.length + gap, -gap));
  let at = 0;
  for (const part of parts) {
    audio.set(part, at);
    at += part.length + gap;
  }
  const gain = 10 ** ((NORMAL_DB - percentile(loudness(audio, 0.05, FFT), 0.75)) / 20);
  const voice = audio.map((sample) => sample * gain);

  const level = loudness(voice, 0.05, FFT);
  const pitch = level.map((_, i) => {
    const end = (i + 1) * (RATE / 20);
    const window = new Float32Array(FFT);
    window.set(voice.subarray(Math.max(0, end - FFT), end), Math.max(0, FFT - end));
    const found = detectPitch(downsample(window, 3), RATE / 3);
    return found && found.clarity >= 0.62 ? found.hz : 0;
  });
  return {
    reader,
    words,
    silences: silencesIn(voice),
    level: Buffer.from(level.map((db) => Math.max(0, Math.min(255, Math.round((db - NORMAL_DB + 100) * 2))))).toString("base64"),
    pitch: Buffer.from(pitch.map((hz) => (hz ? 1 + Math.round(96 * Math.log2(hz / 70)) : 0))).toString("base64"),
  };
});
rmSync(work, { recursive: true });

writeFileSync(
  new URL("../src/lib/coach/fixtures/voices.json", import.meta.url),
  `${JSON.stringify(
    {
      credit:
        "LibriSpeech (c) 2014 by Vassil Panayotov, CC BY 4.0, https://www.openslr.org/12. Changed: only loudness and pitch every 50 ms are kept, not the recordings.",
      voices,
    },
    null,
    1,
  )}\n`,
);
console.log(voices.map(({ reader, words, silences, level }) => `${reader}: ${words} words, ${silences} silences, ${(level.length * 0.75) / 20} s`).join("\n"));
