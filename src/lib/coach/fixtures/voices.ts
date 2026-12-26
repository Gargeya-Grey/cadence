import { createGate, stepGate } from "../../audio/signal";
import type { Sample } from "../metrics";
import file from "./voices.json";

const NORMAL_DB = -26;

export type Voice = {
  reader: string;
  words: number;
  /** Silences of 400 ms or more, counted on the recording itself. */
  silences: number;
  /** Loudness every 50 ms, in decibels from the reader's own speaking level. */
  level: number[];
  /** Pitch every 50 ms in Hz, 0 where there is none. */
  pitch: number[];
};

/** 40 people reading aloud for about 50 seconds each. Built by scripts/voices.ts. */
export const VOICES: Voice[] = file.voices.map(({ reader, words, silences, level, pitch }) => ({
  reader,
  words,
  silences,
  level: Array.from(Buffer.from(level, "base64"), (byte) => byte / 2 - 100),
  pitch: Array.from(Buffer.from(pitch, "base64"), (byte) => (byte ? 70 * 2 ** ((byte - 1) / 96) : 0)),
}));

/**
 * One reader in a room: a second of room noise, the voice, then a little more
 * noise, all through the app's own speech gate. `gain` changes the volume, in
 * decibels, at each moment of the reading (0 is the first frame, 1 the last).
 */
export function hear(
  voice: Voice,
  { voiceDb = NORMAL_DB, roomDb = -62, gain = () => 0 }: {
    voiceDb?: number;
    roomDb?: number;
    gain?: (share: number, seconds: number) => number;
  } = {},
): Sample[] {
  const power = (db: number) => 10 ** (db / 10);
  const frames = voice.level.map((db, i) => ({
    db: db + voiceDb + gain(i / voice.level.length, i / 20),
    hz: voice.pitch[i],
  }));
  const room = (count: number) => Array.from({ length: count }, () => ({ db: -200, hz: 0 }));
  let gate = createGate();
  return [...room(20), ...frames, ...room(12)].map(({ db, hz }, i) => {
    const dbfs = 10 * Math.log10(power(db) + power(roomDb));
    const pitched = hz > 0 && db > roomDb + 3;
    gate = stepGate(gate, dbfs, 50, pitched);
    return {
      t: (i + 1) * 50,
      dbfs,
      speaking: gate.speaking,
      pitchHz: gate.speaking && pitched ? hz : null,
      consonantRatio: 0,
      clipped: false,
      noiseDb: gate.noiseDb,
    };
  });
}
