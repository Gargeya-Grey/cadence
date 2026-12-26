import { clamp, median, stdev } from "../audio/signal";
import type { Measures } from "./compare";
import { drillById, type DimensionId, type Drill, type DrillId } from "../drills";
import { formatClock } from "../format";
import { FRAME_GAP_MS, pauseReport, STRETCH_LIMIT_MS, type PauseReport } from "./pauses";
import { alignScript, countSentences, findFillers, openingWords, originalWord } from "./text";
import { levelOf, SWING_LIMIT_DB, voiceIn, volumeReport, type VolumeReport } from "./volume";

export type Sample = {
  t: number;
  dbfs: number;
  speaking: boolean;
  pitchHz: number | null;
  consonantRatio: number;
  clipped: boolean;
  noiseDb: number;
};

export type TimedWord = {
  t: number;
  text: string;
};

export type MelodyLabel = "flat" | "narrow" | "open" | "lively" | "listening";

/** What a second try can work on while the person speaks. */
export type Practising = "volume" | "pace" | "pauses" | "melody";

export type LiveSnapshot = {
  elapsedMs: number;
  speakingNow: boolean;
  /** How long the microphone has delivered nothing at all, not even room noise. */
  deadMs: number;
  /** Time inside the pass when the browser delivered no sound to measure. */
  unheardMs: number;
  levelDb: number | null;
  relativeDb: number | null;
  snrDb: number | null;
  paceWpm: number | null;
  melodySpread: number | null;
  melodyLabel: MelodyLabel;
  /** Null until a voice is heard, and when the room is too loud to count. */
  pauseCount: number | null;
  tooLoudToCount: boolean;
  /** How long the person has now spoken without a pause, once that is too long. */
  overrunMs: number;
  edge: number | null;
  scriptScore: number | null;
  scriptMiss: string | null;
  definiteFillers: number;
  lastFiller: string | null;
  clippedRecently: boolean;
  speechMs: number;
  wave: number[];
  waveRelative: boolean;
};

export type DimensionScore = {
  id: DimensionId;
  label: string;
  score: number | null;
  detail: string;
};

export type Review = {
  drillId: DrillId;
  durationMs: number;
  speechMs: number;
  unheardMs: number;
  headline: string;
  /** Null when there is nothing to change, so a second try carries no note. */
  carriedNote: string | null;
  practising: Practising | null;
  nextDrillId: DrillId;
  nextReason: string;
  notes: string[];
  overall: number | null;
  dimensions: DimensionScore[];
  /** What a later take of the same words is compared on. */
  measures: Measures;
  transcript: string;
  insufficient: boolean;
};

export type PassInput = {
  samples: Sample[];
  words: TimedWord[];
  transcript: string;
  drill: Drill;
  pinnedLevel: number | null;
  script?: string | null;
  transcriptInterrupted?: boolean;
  /** Fillers, script match and the words-a-minute targets are built for English. */
  english?: boolean;
  /** Whether the person's words could be written down during this pass. */
  transcription?: "on" | "off" | "unavailable";
};

/** Everything under this is a muted or dead input. Real rooms are louder. */
const DEAD_DB = -85;
/** A second of speech, at 20 frames a second. */
const SECOND = 20;
/** Closer to the room noise than this, the room is part of what is measured. */
const CLEAR_OF_ROOM_DB = 17;
/** Below this a measurement is worth a note. An even voice at the limit scores exactly this. */
const GOOD = 82;

/** Where the voice sits now, over the last second of speech, and over the pass. */
function levels(samples: Sample[], pinned: number | null) {
  const speech = samples.filter(voiceIn(samples)).map((sample) => sample.dbfs);
  const levelDb = pinned ?? (speech.length < SECOND ? null : levelOf(speech));
  const relativeDb = levelDb == null || speech.length === 0 ? null : levelOf(speech.slice(-SECOND)) - levelDb;
  return { speech, levelDb, relativeDb };
}

/** The level a person sets as their own: the last second they spoke. */
export function currentLevel(samples: Sample[]): number | null {
  const { speech } = levels(samples, null);
  return speech.length < SECOND ? null : levelOf(speech.slice(-SECOND));
}

export function deriveLive(input: PassInput): LiveSnapshot {
  const { samples, drill, pinnedLevel, english = true } = input;
  const words = input.transcriptInterrupted ? [] : input.words;
  const transcript = input.transcriptInterrupted ? "" : input.transcript;
  const script = english ? activeScript(drill, input.script) : "";
  const last = samples[samples.length - 1];
  const elapsedMs = last?.t ?? 0;
  const { speech, levelDb, relativeDb } = levels(samples, pinnedLevel);
  const pauses = pauseReport(samples);
  const melody = melodyOf(samples);
  const ratios = samples
    .filter((sample) => sample.speaking && sample.consonantRatio > 0)
    .map((sample) => sample.consonantRatio);
  const fillers = english ? findFillers(transcript).filter((hit) => hit.definite) : [];
  const alignment = script ? alignScript(script, transcript) : null;
  let lastHeard = samples.length - 1;
  while (lastHeard >= 0 && samples[lastHeard].dbfs < DEAD_DB) lastHeard -= 1;
  const stretch = pauses?.stretch;
  const stillGoing = pauses != null && stretch != null
    && stretch.startMs + stretch.ms === pauses.endMs && elapsedMs - pauses.endMs < 400;

  return {
    elapsedMs,
    speakingNow: Boolean(last?.speaking),
    deadMs: elapsedMs - (samples[lastHeard]?.t ?? 0),
    unheardMs: unheard(samples),
    levelDb,
    relativeDb,
    snrDb: speech.length > 0 ? median(speech) - median(samples.map((sample) => sample.noiseDb)) : null,
    paceWpm: paceOf(words, pauses),
    melodySpread: melody?.spread ?? null,
    melodyLabel: melody?.label ?? "listening",
    pauseCount: pauses?.count ?? null,
    tooLoudToCount: pauses != null && pauses.count == null,
    overrunMs: stillGoing && stretch.ms > STRETCH_LIMIT_MS ? stretch.ms : 0,
    edge: ratios.length >= 10 ? edgeScore(median(ratios)) : null,
    scriptScore: alignment == null ? null : Math.round(alignment.fidelity * 100),
    scriptMiss: alignment?.firstMiss ? originalWord(script, alignment.firstMiss) : null,
    definiteFillers: fillers.length,
    lastFiller: fillers.length ? fillers[fillers.length - 1].word : null,
    clippedRecently: samples.some((sample) => sample.clipped && elapsedMs - sample.t < 900),
    speechMs: speechDuration(samples),
    wave: samples.slice(-140).map((sample) => (levelDb == null ? sample.dbfs : sample.dbfs - levelDb)),
    waveRelative: levelDb != null,
  };
}

/** One measurement, with the note it would give if it is the thing to work on. */
type Reading = DimensionScore & { note: string; practising: Practising | null };

/** The one note, before the drill's own advice about what to do next. */
type Verdict = {
  headline: string;
  reason?: string;
  carry: boolean;
  practising?: Practising | null;
  /** False when the pass did not show what its drill is about. It then stays on that drill. */
  scored?: boolean;
};

export function reviewSession(input: PassInput): Review {
  const live = deriveLive(input);
  const { drill, samples, english = true } = input;
  const transcript = input.transcriptInterrupted ? "" : input.transcript;
  const volume = volumeReport(samples);
  const pauses = pauseReport(samples);
  const insufficient = live.speechMs < 2500 || volume == null;
  const speaking = samples.filter((sample) => sample.speaking);
  const clipRate = speaking.filter((sample) => sample.clipped).length / Math.max(1, speaking.length);

  const readings: Reading[] = [
    readVolume(volume, live.snrDb, clipRate),
    readPace(live.paceWpm, pauses, drill, english, input.script),
    readMelody(live),
  ];
  const script = english ? activeScript(drill, input.script) : "";
  const alignment = script ? alignScript(script, transcript, { finished: true }) : null;
  if (drill.scoreScript) readings.push(readScript(script, alignment, english));
  if (insufficient) for (const reading of readings) reading.score = null;

  const focus = coachingFocus(readings, drill);
  const again = drill.id === "own" ? "Say it again" : "Repeat this drill";
  const verdict = insufficient
    ? tooLittle(live, samples, again)
    : clipRate > 0.03
      ? { ...CLIPPED, reason: `${again} to check the new microphone level.` }
      : drill.id === "warmth"
        ? readBack(input.transcript)
        : aboutTheDrill(readings, drill, live, input, alignment != null) ?? {
            headline: focus?.note ?? steadyLine(drill, live, readings),
            carry: focus != null,
            practising: focus?.practising,
            scored: true,
          };
  const nextDrillId = !verdict.scored || drill.id === "own" ? drill.id : focus ? DRILL_FOR[focus.id] : nextDrill(drill.id);
  const fillers = english ? findFillers(transcript).filter((hit) => hit.definite) : [];

  return {
    drillId: drill.id,
    durationMs: live.elapsedMs,
    speechMs: live.speechMs,
    unheardMs: live.unheardMs,
    headline: verdict.headline,
    carriedNote: verdict.carry ? verdict.headline : null,
    practising: verdict.practising ?? null,
    nextDrillId,
    nextReason: verdict.reason ?? reasonForNext(drill.id, nextDrillId, focus),
    notes: insufficient ? [] : [
      ...readings
        .filter((reading) => reading.score != null && reading.score < GOOD && reading.note !== verdict.headline)
        .map((reading) => reading.note),
      ...unscoredStretch(readings, pauses),
      ...fillerNote(fillers),
    ].slice(0, 3),
    overall: verdict.scored ? weightedOverall(readings, drill) : null,
    dimensions: readings.map(({ id, label, score, detail }) => ({ id, label, score, detail })),
    measures: {
      // Clipping and room noise both flatten the difference between loud and quiet.
      swingDb: clipRate > 0.03 || live.snrDb == null || live.snrDb < CLEAR_OF_ROOM_DB ? null : volume?.swingDb ?? null,
      // Soft syllables lost in the room, or a hole in the sound, look like pauses.
      stretchMs: pauses?.count == null || live.unheardMs > 0 ? null : pauses.stretch.ms,
      pauses: live.unheardMs > 0 ? null : pauses?.count ?? null,
      paceWpm: english && live.unheardMs < 1000 ? live.paceWpm : null,
      melodySpread: live.melodySpread,
      spokenMs: pauses ? pauses.endMs - pauses.startMs : 0,
    },
    transcript: input.transcript.trim(),
    insufficient,
  };
}

export function blankLive(overrides: Partial<LiveSnapshot> = {}): LiveSnapshot {
  return {
    elapsedMs: 0,
    speakingNow: false,
    deadMs: 0,
    unheardMs: 0,
    levelDb: null,
    relativeDb: null,
    snrDb: null,
    paceWpm: null,
    melodySpread: null,
    melodyLabel: "listening",
    pauseCount: null,
    tooLoudToCount: false,
    overrunMs: 0,
    edge: null,
    scriptScore: null,
    scriptMiss: null,
    definiteFillers: 0,
    lastFiller: null,
    clippedRecently: false,
    speechMs: 0,
    wave: [],
    waveRelative: false,
    ...overrides,
  };
}

export function edgeScore(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  return Math.round(clamp((Math.log10(ratio) + 1.7) * 62, 0, 100));
}

function speechDuration(samples: Sample[]): number {
  let ms = 0;
  for (let i = 1; i < samples.length; i++) {
    const dt = samples[i].t - samples[i - 1].t;
    if (samples[i].speaking && dt > 0 && dt < FRAME_GAP_MS) ms += dt;
  }
  return ms;
}

function unheard(samples: Sample[]): number {
  let ms = 0;
  for (let i = 1; i < samples.length; i++) {
    const dt = samples[i].t - samples[i - 1].t;
    if (dt >= FRAME_GAP_MS) ms += dt;
  }
  return ms;
}

/**
 * Words a minute from the first word to the last, pauses included, as listeners
 * count it. The newest words can still be missing, so a voice that runs ahead of
 * the transcript is not counted against it.
 */
function paceOf(words: TimedWord[], pauses: PauseReport | null): number | null {
  if (!pauses || words.length < 8) return null;
  const spanMs = Math.min(pauses.endMs, words[words.length - 1].t) - pauses.startMs;
  return spanMs < 2000 ? null : words.length / (spanMs / 60000);
}

function melodyOf(samples: Sample[]): { spread: number; label: MelodyLabel } | null {
  const stable = stablePitches(samples.flatMap((sample) => (sample.speaking && sample.pitchHz ? [sample.pitchHz] : [])));
  if (stable.length < 12) return null;
  const reference = median(stable);
  const spread = stdev(stable.map((hz) => 12 * Math.log2(hz / reference)));
  const label = spread < 0.9 ? "flat" : spread < 1.7 ? "narrow" : spread <= 5.2 ? "open" : "lively";
  return { spread, label };
}

function stablePitches(pitches: number[]): number[] {
  const voiced = pitches.filter((hz) => hz > 70 && hz < 450);
  if (voiced.length < 5) return voiced;
  const center = median(voiced);
  return voiced.filter((hz) => Math.abs(12 * Math.log2(hz / center)) <= 8);
}

const NEAR_THE_ROOM = "Your voice was close to the room noise. Move closer to the microphone or try a quieter spot.";

function readVolume(report: VolumeReport | null, snr: number | null, clipRate: number): Reading {
  const base = { id: "loudness", label: "Loudness", practising: "volume" } as const;
  if (!report) return { ...base, score: null, detail: "Not enough speech in this pass.", note: "" };

  let score = 100 - Math.max(0, report.swingDb - 3) * 9;
  if (snr != null && snr < 12) score = Math.min(score, 50);
  else if (snr != null && snr < CLEAR_OF_ROOM_DB) score -= 8;
  if (clipRate > 0.03) score -= 22;
  else if (clipRate > 0) score -= 8;

  const uneven = report.swingDb > SWING_LIMIT_DB;
  const note =
    snr != null && snr < 12
      ? NEAR_THE_ROOM
      : uneven
        ? volumeNote(report)
        : snr != null && snr < CLEAR_OF_ROOM_DB
          ? NEAR_THE_ROOM
          : "The microphone clipped for a moment. Move back a little.";
  const room = snr != null && snr < CLEAR_OF_ROOM_DB ? ` You stayed about ${snr.toFixed(0)} dB above the room noise.` : "";
  return {
    ...base,
    score: Math.round(clamp(score, 0, 100)),
    detail: `Your louder and quieter stretches were ${report.swingDb.toFixed(1)} dB apart. Up to ${SWING_LIMIT_DB} dB counts as even.${room}`,
    note,
    practising: note === NEAR_THE_ROOM || !uneven ? null : "volume",
  };
}

/** What happened to the volume, and when. */
function volumeNote({ driftDb, low, high }: VolumeReport): string {
  if (driftDb <= -4) return "Your voice ended quieter than it began. Bring the last sentence up to the level of the first.";
  if (driftDb >= 4) return "Your voice ended louder than it began. Start at the level you want to finish with.";
  return Math.abs(low.db) >= high.db
    ? `Around ${formatClock(low.t)} your voice dropped well below the rest. Keep that part as strong as your first sentence.`
    : `Around ${formatClock(high.t)} your voice rose well above the rest. Keep that part at the level of your first sentence.`;
}

function readPace(
  wpm: number | null,
  pauses: PauseReport | null,
  drill: Drill,
  english: boolean,
  script?: string | null,
): Reading {
  const base = { id: "pace", label: "Pace" } as const;
  const [slow, fast] = drill.paceBand;
  const count = pauses?.count ?? null;
  const stretchMs = pauses?.stretch.ms ?? 0;
  const aim = drill.id === "own" ? "Cadence aims for" : "this drill aims for";
  const options: { score: number; note: string; practising: Practising }[] = [];

  if (wpm != null && english) {
    const off = wpm > fast ? (wpm - fast) * 1.65 : wpm < slow ? (slow - wpm) * 1.45 : 0;
    options.push({
      score: 96 - off,
      note: wpm > fast
        ? `You spoke about ${Math.round(wpm)} words a minute, faster than the ${slow} to ${fast} ${aim}. Take the next sentence a little more slowly.`
        : `You spoke about ${Math.round(wpm)} words a minute, slower than the ${slow} to ${fast} ${aim}. Say a whole thought before you pause.`,
      practising: "pace",
    });
  }
  const measuresPauses = drill.id === "unrush";
  if (stretchMs > STRETCH_LIMIT_MS && (measuresPauses || options.length > 0)) {
    options.push({
      score: 78 - (stretchMs - STRETCH_LIMIT_MS) / 400,
      note: stretchNote(stretchMs),
      practising: "pauses",
    });
  }
  if (measuresPauses && count != null) {
    const sentences = countSentences(script || drill.passages[0]);
    const missing = Math.max(0, sentences - 1 - count);
    options.push({
      score: 96 - missing * 28,
      note: `${pauseFact(sentences, count)} Leave a silence after each full stop.`,
      practising: "pauses",
    });
  }

  const worst = options.reduce<(typeof options)[number] | null>((a, b) => (a && a.score <= b.score ? a : b), null);
  const speed = wpm == null
    ? "Words a minute needs transcription."
    : `About ${Math.round(wpm)} words a minute, pauses included. ${
        english ? `${capitalize(aim)} ${slow} to ${fast}.` : "The targets are for English, so this is not scored."
      }`;
  const silence = !pauses
    ? ""
    : count == null
      ? " The room was too loud to count pauses."
      : count === 0
        ? " No pauses."
        : ` ${capitalize(countWord(count))} pause${count === 1 ? "" : "s"}, the longest ${(pauses.longestMs / 1000).toFixed(1)} seconds.`;
  return {
    ...base,
    score: worst && Math.round(clamp(worst.score, 8, 98)),
    detail: `${speed}${silence}`,
    note: worst?.note ?? "",
    practising: worst?.practising ?? null,
  };
}

function stretchNote(ms: number): string {
  return `You spoke for ${Math.round(ms / 1000)} seconds without a pause. Stop for a breath where a sentence ends.`;
}

/** Without counted English words the pace has no score, and a long stretch is still worth saying. */
function unscoredStretch(readings: Reading[], pauses: PauseReport | null): string[] {
  const unscored = readings.some((reading) => reading.id === "pace" && reading.score == null);
  return unscored && pauses && pauses.stretch.ms > STRETCH_LIMIT_MS ? [stretchNote(pauses.stretch.ms)] : [];
}

function pauseFact(sentences: number, count: number): string {
  return `The passage has ${countWord(sentences)} sentences and I heard ${countWord(count)} pause${count === 1 ? "" : "s"}.`;
}

function countWord(count: number): string {
  return ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][count] ?? String(count);
}

function capitalize(text: string): string {
  return text[0].toUpperCase() + text.slice(1);
}

const MELODY_SCORE: Record<MelodyLabel, number | null> = { open: 94, lively: 84, narrow: 70, flat: 46, listening: null };

function readMelody({ melodyLabel, melodySpread }: LiveSnapshot): Reading {
  return {
    id: "melody",
    label: "Melody",
    score: MELODY_SCORE[melodyLabel],
    detail: melodySpread == null
      ? "Pitch needs a longer voiced stretch."
      : `${melodySpread.toFixed(1)} semitones of movement — ${melodyLabel}.`,
    note: "Your pitch moved over a narrow range. Lift the word you want them to remember.",
    practising: "melody",
  };
}

function readScript(script: string, alignment: ReturnType<typeof alignScript>, english: boolean): Reading {
  const base = { id: "articulation", label: "Articulation", practising: null } as const;
  if (!alignment) {
    return {
      ...base,
      score: null,
      detail: english
        ? "There were too few written words to compare with the passage."
        : "Comparing your reading with the passage works in English only.",
      note: "",
    };
  }
  const miss = alignment.firstMiss ? originalWord(script, alignment.firstMiss) : null;
  const complete = alignment.coverage === 1;
  return {
    ...base,
    score: complete ? alignment.score : null,
    detail: `The transcript reached ${Math.round(alignment.coverage * 100)}% of the script. ${Math.round(
      alignment.fidelity * 100,
    )}% of the compared words matched.${miss ? ` First difference near “${miss}”.` : ""}`,
    note: complete
      ? miss
        ? `The transcript differed from the script near “${miss}”. Compare that phrase and try it again.`
        : "The transcript had words that are not in the script. Compare the two and read the passage again."
      : miss
        ? `The transcript reached part of the script. Check the first difference near “${miss}”.`
        : alignment.fidelity === 1
          ? "The opening matched the script in the transcript."
          : "The transcript reached part of the script. Compare the words before you try again.",
  };
}

const CLIPPED: Verdict = {
  headline: "The microphone clipped. Move back a little or lower the microphone gain.",
  carry: true,
};

function tooLittle(live: LiveSnapshot, samples: Sample[], again: string): Verdict {
  if (samples.length > 0 && samples.every((sample) => sample.dbfs < DEAD_DB)) {
    return {
      headline: "I heard nothing from this microphone. Check that it is not muted.",
      reason: `${again} when it is on.`,
      carry: false,
    };
  }
  if (live.unheardMs > 3000) {
    return {
      headline: "The browser stopped listening for part of this pass. Keep this tab in view and try again.",
      reason: "Some browsers pause a page while you look at another one.",
      carry: false,
    };
  }
  return {
    headline: "Too little speech for a review. Try a few full sentences.",
    reason: `${again} to give the microphone a longer sample.`,
    carry: false,
  };
}

/** Warmth has no score. It hands the person their own first words and one question. */
function readBack(transcript: string): Verdict {
  const opening = openingWords(transcript);
  return opening
    ? {
        headline: `You began with “${opening}”. If someone said that to you, what would you hear?`,
        reason: "Read your words below, then say it again the way you would want to hear it.",
        carry: true,
      }
    : {
        headline: "Think of the first thing you said. If someone said that to you, what would you hear?",
        reason: "Your words were not written down for this pass. Say it again the way you would want to hear it.",
        carry: true,
      };
}

/** When a pass could not show what its drill is about, the note says what it did show. */
function aboutTheDrill(
  readings: Reading[],
  drill: Drill,
  live: LiveSnapshot,
  { english = true, transcription = "off" }: PassInput,
  compared: boolean,
): Verdict | null {
  const pace = readings.find((reading) => reading.id === "pace");
  if (drill.id === "unrush" && pace?.score == null) {
    return {
      headline: "The room was too loud to count your pauses. Move closer to the microphone or try a quieter spot.",
      reason: "Then read the passage again and leave a silence after each full stop.",
      carry: true,
    };
  }
  const words = readings.find((reading) => reading.id === "articulation");
  if (!drill.scoreScript || words?.score != null) return null;
  if (compared && words) {
    return { headline: words.note, reason: "Read the full passage on the next pass for a Diction score.", carry: true };
  }
  const focus = coachingFocus(readings, drill);
  return {
    headline: focus?.note ?? steadyLine(drill, live, readings),
    reason: `This note is about your voice only. ${
      !english
        ? "Comparing your reading with the passage works in English."
        : {
            on: "Too few words were written down to compare your reading with the passage.",
            off: "Turn on transcription to compare your reading with the passage.",
            unavailable: "This browser cannot write down your words to compare them with the passage.",
          }[transcription]
    }`,
    carry: focus != null,
    practising: focus?.practising,
  };
}

function steadyLine(drill: Drill, live: LiveSnapshot, readings: Reading[]): string {
  if (drill.id === "unrush" && live.pauseCount) {
    return `I heard ${countWord(live.pauseCount)} pause${live.pauseCount === 1 ? "" : "s"}. That gives a listener time to follow.`;
  }
  const words = readings.find((reading) => reading.id === "articulation");
  if (words?.score != null) {
    return words.score === 100
      ? "Every word in the transcript matched the script."
      : "Nearly every word in the transcript matched the script.";
  }
  return "Your volume held steady from the first word to the last.";
}

function weightedOverall(readings: Reading[], drill: Drill): number | null {
  let weight = 0;
  let total = 0;
  for (const { id, score } of readings) {
    const share = drill.weights[id];
    if (share <= 0 || score == null) continue;
    weight += share;
    total += share * score;
  }
  return weight <= 0 ? null : Math.round(total / weight);
}

function coachingFocus(readings: Reading[], drill: Drill): Reading | null {
  let focus: Reading | null = null;
  let largestLoss = 0;
  for (const reading of readings) {
    if (reading.score == null) continue;
    const loss = drill.weights[reading.id] * (GOOD - reading.score);
    if (loss > largestLoss) {
      largestLoss = loss;
      focus = reading;
    }
  }
  return focus;
}

const DRILL_FOR: Record<DimensionId, DrillId> = {
  loudness: "level",
  pace: "unrush",
  melody: "open",
  articulation: "diction",
};

function nextDrill(current: DrillId): DrillId {
  const order: DrillId[] = ["level", "unrush", "diction", "warmth", "open"];
  return order[(order.indexOf(current) + 1) % order.length];
}

function reasonForNext(current: DrillId, next: DrillId, focus: Reading | null): string {
  if (current === "own") {
    return focus ? "Say it again and change only this." : "Nothing stood out to change. Say it again, or bring new words.";
  }
  if (next === current) return "Stay with this drill and change only the note above.";
  if (focus) return `Try ${drillById(next).name} to work on ${focus.label.toLowerCase()}.`;
  return `You have a baseline for ${drillById(current).name}. Try ${drillById(next).name} next.`;
}

function fillerNote(fillers: { word: string }[]): string[] {
  if (fillers.length === 0) return [];
  const shown = [...new Set(fillers.map((hit) => hit.word))].slice(0, 3).join(", ");
  return [`${fillers.length} filler${fillers.length === 1 ? "" : "s"} (${shown}). Leave the silence instead.`];
}

function activeScript(drill: Drill, script?: string | null): string {
  if (!drill.scoreScript) return "";
  return script ?? drill.passages[0] ?? "";
}
