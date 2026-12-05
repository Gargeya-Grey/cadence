import { clamp, median, stdev } from "../audio/signal";
import { drillById, type Drill, type DrillId } from "../drills";
import { alignScript, findFillers, originalWord, scoreWarmth, tokenize, WARMTH_MIN_WORDS } from "./text";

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

export type RashLabel = "smooth" | "edgy" | "rash";
export type MelodyLabel = "flat" | "narrow" | "open" | "lively" | "scattered" | "listening";

export type LiveSnapshot = {
  elapsedMs: number;
  speakingNow: boolean;
  audibleNow: boolean;
  levelDb: number | null;
  relativeDb: number | null;
  snrDb: number | null;
  paceWpm: number | null;
  paceSource: "words" | "rhythm" | null;
  recentPaceWpm: number | null;
  rushing: boolean;
  dragging: boolean;
  melodySpread: number | null;
  melodyLabel: MelodyLabel;
  rashJumps: number;
  rashLabel: RashLabel;
  lastJumpAgeMs: number | null;
  edge: number | null;
  warmth: number | null;
  scriptScore: number | null;
  scriptMiss: string | null;
  definiteFillers: number;
  lastFiller: string | null;
  fillerRecently: boolean;
  longestRunMs: number;
  trailingRecently: boolean;
  clippedRecently: boolean;
  inPocket: boolean;
  speechMs: number;
  wave: number[];
  waveRelative: boolean;
};

export type DimensionScore = {
  id: keyof Drill["weights"];
  label: string;
  score: number | null;
  detail: string;
};

export type Review = {
  drillId: DrillId;
  durationMs: number;
  speechMs: number;
  headline: string;
  nextDrillId: DrillId;
  nextReason: string;
  notes: string[];
  overall: number | null;
  dimensions: DimensionScore[];
  transcript: string;
  insufficient: boolean;
};

export function deriveLive(input: {
  samples: Sample[];
  words: TimedWord[];
  transcript: string;
  drill: Drill;
  pinnedLevel: number | null;
  script?: string | null;
  transcriptInterrupted?: boolean;
}): LiveSnapshot {
  const { samples, drill, pinnedLevel } = input;
  const words = input.transcriptInterrupted ? [] : input.words;
  const transcript = input.transcriptInterrupted ? "" : input.transcript;
  const script = activeScript(drill, input.script);
  const last = samples[samples.length - 1];
  const elapsedMs = last?.t ?? 0;
  const speechDb = samples.filter((sample) => sample.speaking).map((sample) => sample.dbfs);
  const levelDb = comfortLevel(speechDb, pinnedLevel);
  const speechMs = speechDuration(samples, 0, elapsedMs);
  const snrDb =
    speechDb.length > 0 ? median(speechDb) - median(samples.map((sample) => sample.noiseDb)) : null;
  const recentSpeech = speechDb.slice(-4);
  const relativeDb =
    levelDb != null && recentSpeech.length > 0
      ? recentSpeech.reduce((sum, value) => sum + value, 0) / recentSpeech.length - levelDb
      : null;

  const jumpTimes = findJumps(samples);
  const rashLabel = labelRash(jumpTimes.length, speechMs);
  const lastJumpAgeMs =
    jumpTimes.length > 0 ? elapsedMs - jumpTimes[jumpTimes.length - 1] : null;

  const wordPace = paceFromWords(words, samples, 0, elapsedMs, 8, 2000);
  const recentWordPace = paceFromWords(words, samples, Math.max(0, elapsedMs - 8000), elapsedMs, 6, 1500);
  const rhythm = wordPace == null ? rhythmWpm(samples) : null;
  const paceWpm = wordPace ?? rhythm;
  const paceSource = wordPace != null ? "words" : rhythm != null ? "rhythm" : null;
  const recentPaceWpm = recentWordPace;

  const melody = melodyOf(samples.filter((sample) => sample.speaking && sample.pitchHz).map((sample) => sample.pitchHz as number));
  const ratios = samples
    .filter((sample) => sample.speaking && sample.consonantRatio > 0)
    .map((sample) => sample.consonantRatio);
  const edge = ratios.length >= 10 ? edgeScore(median(ratios)) : null;

  const fillers = findFillers(transcript);
  const definite = fillers.filter((hit) => hit.definite);
  const tail = tokenize(transcript).slice(-14).join(" ");
  const fillerRecently = findFillers(tail).some((hit) => hit.definite);
  const warmthReport = scoreWarmth(transcript);
  const alignment = script ? alignScript(script, transcript) : null;
  const scriptMiss = alignment?.firstMiss ? originalWord(script, alignment.firstMiss) : null;

  const longestRunMs = longestSpeechRun(samples);
  const trails = phraseReport(samples, elapsedMs);
  const clippedRecently = samples.some((sample) => sample.clipped && elapsedMs - sample.t < 900);
  const rushing =
    paceSource === "words" && recentPaceWpm != null && recentPaceWpm > drill.paceBand[1] + 18;
  const dragging =
    paceSource === "words" &&
    recentPaceWpm != null &&
    recentPaceWpm < drill.paceBand[0] - 12 &&
    speechMs > 5000;

  const inPocket =
    speechMs > 3500 &&
    levelDb != null &&
    relativeDb != null &&
    Math.abs(relativeDb) <= 3.2 &&
    rashLabel === "smooth" &&
    !clippedRecently &&
    !fillerRecently &&
    !trails.recent &&
    !rushing &&
    !dragging &&
    melody?.label !== "flat";

  return {
    elapsedMs,
    speakingNow: Boolean(last?.speaking),
    audibleNow: Boolean(last && (last.speaking || last.dbfs > -50)),
    levelDb,
    relativeDb,
    snrDb,
    paceWpm,
    paceSource,
    recentPaceWpm,
    rushing,
    dragging,
    melodySpread: melody?.spread ?? null,
    melodyLabel: melody?.label ?? "listening",
    rashJumps: jumpTimes.length,
    rashLabel,
    lastJumpAgeMs,
    edge,
    warmth: warmthReport?.score ?? null,
    scriptScore: alignment == null ? null : Math.round(alignment.fidelity * 100),
    scriptMiss,
    definiteFillers: definite.length,
    lastFiller: definite.length ? definite[definite.length - 1].word : null,
    fillerRecently,
    longestRunMs,
    trailingRecently: trails.recent,
    clippedRecently,
    inPocket,
    speechMs,
    wave: samples.slice(-140).map((sample) => (levelDb == null ? sample.dbfs : sample.dbfs - levelDb)),
    waveRelative: levelDb != null,
  };
}

export function reviewSession(input: {
  samples: Sample[];
  words: TimedWord[];
  transcript: string;
  drill: Drill;
  pinnedLevel: number | null;
  script?: string | null;
  transcriptInterrupted?: boolean;
}): Review {
  const live = deriveLive(input);
  const { drill, samples } = input;
  const transcript = input.transcriptInterrupted ? "" : input.transcript;
  const script = activeScript(drill, input.script);
  const speechDb = samples.filter((sample) => sample.speaking).map((sample) => sample.dbfs);
  const insufficient = live.speechMs < 2500;
  const sd = speechDb.length > 3 ? stdev(speechDb) : 0;
  const clipRate =
    speechDb.length === 0
      ? 0
      : samples.filter((sample) => sample.speaking && sample.clipped).length / speechDb.length;
  const trails = phraseReport(samples, live.elapsedMs);
  const alignment = script ? alignScript(script, transcript) : null;
  const warmth = scoreWarmth(transcript);
  const fillers = findFillers(transcript).filter((hit) => hit.definite);

  const loudness = insufficient
    ? null
    : scoreLoudness(sd, live.snrDb, clipRate, trails.count);
  const control = insufficient ? null : scoreControl(live.rashJumps);
  const pace =
    insufficient || live.paceWpm == null || live.paceSource !== "words"
      ? null
      : scorePace(live.paceWpm, drill.paceBand, live.longestRunMs);
  const melody =
    insufficient || live.melodySpread == null || live.melodyLabel === "listening"
      ? null
      : scoreMelody(live.melodyLabel);
  const incompleteScript = alignment != null && alignment.coverage < 1;
  const scriptMiss = live.scriptMiss;
  const dictionDetail = alignment == null
    ? "Diction needs enough recognized words to compare with the script."
    : `The transcript reached ${Math.round(alignment.coverage * 100)}% of the script. ${Math.round(alignment.fidelity * 100)}% of the compared words matched.${
        scriptMiss ? ` First difference near “${scriptMiss}”.` : ""
      }`;
  const articulation = insufficient || incompleteScript
    ? null
    : drill.scoreScript
      ? (alignment?.score ?? null)
      : live.edge;
  const warmthScore = insufficient ? null : (warmth?.score ?? null);
  const warmthDetail = warmth == null
    ? `Warmth needs at least ${WARMTH_MIN_WORDS} recognized words to look for acknowledgement, questions, and blame.`
    : warmth.notes[0] ?? "The transcript was checked for acknowledgement, questions, and blame.";

  const dimensions: DimensionScore[] = [
    {
      id: "loudness",
      label: "Loudness",
      score: loudness,
      detail: insufficient
        ? "Not enough speech in this pass."
        : live.snrDb != null && live.snrDb < 14
          ? `You stayed close to the room noise, about ${live.snrDb.toFixed(0)} dB above it. Volume varied ±${sd.toFixed(1)} dB.`
          : `Volume varied ±${sd.toFixed(1)} dB around your own level.`,
    },
    {
      id: "control",
      label: "Control",
      score: control,
      detail: insufficient
        ? "Not enough speech in this pass."
        : live.rashJumps === 0
          ? "No rash jumps in loudness."
          : `${live.rashJumps} rash jump${live.rashJumps === 1 ? "" : "s"} in loudness. The reading was ${live.rashLabel}.`,
    },
    {
      id: "pace",
      label: "Pace",
      score: pace,
      detail:
        live.paceWpm == null
          ? "Word pace needs more recognized words. A longer stretch of voice can give a rhythm estimate."
          : live.paceSource === "words"
            ? `${Math.round(live.paceWpm)} recognized words a minute. This drill aims for ${drill.paceBand[0]}–${drill.paceBand[1]}.`
            : `About ${Math.round(live.paceWpm)} words a minute, estimated from rhythm. The pace score needs recognized words.`,
    },
    {
      id: "melody",
      label: "Melody",
      score: melody,
      detail:
        live.melodySpread == null
          ? "Pitch needs a longer voiced stretch."
          : `${live.melodySpread.toFixed(1)} semitones of movement — ${live.melodyLabel}.`,
    },
    {
      id: "articulation",
      label: "Articulation",
      score: articulation,
      detail: drill.scoreScript
        ? dictionDetail
        : live.edge == null
          ? "Consonant energy needs a little more voice."
          : `Consonant energy reads ${live.edge}. Compare it on the same microphone.`,
    },
    {
      id: "warmth",
      label: "Warmth",
      score: warmthScore,
      detail: warmthDetail,
    },
  ];

  const missingWords = (drill.scoreScript && alignment == null)
    || (drill.id === "warmth" && warmth == null)
    || (drill.id === "unrush" && pace == null);
  const retry = retryAdvice({ insufficient, clipRate, missingWords, incompleteScript, drill, live });
  const overall = retry == null ? weightedOverall(dimensions, drill) : null;
  const focus = coachingFocus(dimensions, drill);
  const headline = retry?.headline ?? (focus
    ? headlineFor(focus.id, drill, live, warmth?.harsh[0])
    : "The measured signals were steady. Keep the same volume through the ends of your sentences.");
  const nextDrillId = retry ? drill.id : focus ? DRILL_FOR[focus.id] : nextDrill(drill.id);
  const notes = insufficient
    ? ["Give the microphone one clean breath of quiet, then speak the whole passage."]
    : buildNotes({
        jumps: live.rashJumps,
        fillers,
        wpm: live.paceWpm,
        paceSource: live.paceSource,
        band: drill.paceBand,
        spread: live.melodySpread,
        scriptMiss,
        warmthNote: warmth?.notes[0] ?? null,
        trails: trails.count,
        snr: live.snrDb,
      });

  return {
    drillId: drill.id,
    durationMs: live.elapsedMs,
    speechMs: live.speechMs,
    headline,
    nextDrillId,
    nextReason: retry?.reason ?? reasonForNext(drill.id, nextDrillId, focus),
    notes,
    overall,
    dimensions,
    transcript: input.transcript.trim(),
    insufficient,
  };
}

export function blankLive(overrides: Partial<LiveSnapshot> = {}): LiveSnapshot {
  return {
    elapsedMs: 0,
    speakingNow: false,
    audibleNow: false,
    levelDb: null,
    relativeDb: null,
    snrDb: null,
    paceWpm: null,
    paceSource: null,
    recentPaceWpm: null,
    rushing: false,
    dragging: false,
    melodySpread: null,
    melodyLabel: "listening",
    rashJumps: 0,
    rashLabel: "smooth",
    lastJumpAgeMs: null,
    edge: null,
    warmth: null,
    scriptScore: null,
    scriptMiss: null,
    definiteFillers: 0,
    lastFiller: null,
    fillerRecently: false,
    longestRunMs: 0,
    trailingRecently: false,
    clippedRecently: false,
    inPocket: false,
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

export function findJumps(samples: Sample[]): number[] {
  const times: number[] = [];
  let lastJump = -Infinity;
  for (let i = 0; i < samples.length; i++) {
    if (!samples[i].speaking) continue;
    const prev: number[] = [];
    let span = 0;
    for (let back = i - 1; back >= 0; back--) {
      if (!samples[back].speaking) break;
      prev.push(samples[back].dbfs);
      span = samples[i].t - samples[back].t;
      if (span >= 360) break;
    }
    if (span < 280 || prev.length < 4) continue;
    if (samples[i].dbfs > median(prev) + 7.5 && samples[i].t - lastJump > 280) {
      times.push(samples[i].t);
      lastJump = samples[i].t;
    }
  }
  return times;
}

function comfortLevel(speechDb: number[], pinned: number | null): number | null {
  if (pinned != null) return pinned;
  if (speechDb.length < 16) return null;
  const center = median(speechDb);
  const core = speechDb.filter((value) => Math.abs(value - center) <= 8);
  return median(core.length >= 8 ? core : speechDb);
}

function labelRash(jumps: number, speechMs: number): RashLabel {
  if (speechMs < 12000) {
    if (jumps >= 3) return "rash";
    if (jumps >= 1) return "edgy";
    return "smooth";
  }
  const perMin = jumps / (speechMs / 60000);
  if (perMin >= 6) return "rash";
  if (perMin >= 2) return "edgy";
  return "smooth";
}

function speechDuration(samples: Sample[], from: number, to: number): number {
  let ms = 0;
  for (let i = 1; i < samples.length; i++) {
    const sample = samples[i];
    if (sample.t < from || sample.t > to || !sample.speaking) continue;
    const dt = sample.t - samples[i - 1].t;
    if (dt > 0 && dt < 400) ms += dt;
  }
  return ms;
}

function paceFromWords(
  words: TimedWord[],
  samples: Sample[],
  from: number,
  to: number,
  minWords: number,
  minSpeech: number,
): number | null {
  const count = words.filter((word) => word.t >= from && word.t <= to).length;
  const speechMs = speechDuration(samples, from, to);
  if (count < minWords || speechMs < minSpeech) return null;
  return count / (speechMs / 60000);
}

function rhythmWpm(samples: Sample[]): number | null {
  if (samples.length < 24) return null;
  let peaks = 0;
  let lastPeak = -Infinity;
  for (let i = 2; i < samples.length - 2; i++) {
    const sample = samples[i];
    if (!sample.speaking) continue;
    const db = sample.dbfs;
    const localMax =
      db >= samples[i - 1].dbfs &&
      db > samples[i + 1].dbfs &&
      db >= samples[i - 2].dbfs - 0.4;
    if (localMax && sample.t - lastPeak > 150 && db - samples[i - 1].dbfs < 6) {
      peaks += 1;
      lastPeak = sample.t;
    }
  }
  const speechMs = speechDuration(samples, samples[0]?.t ?? 0, samples[samples.length - 1]?.t ?? 0);
  if (speechMs < 2000 || peaks < 5) return null;
  const syllablesPerSecond = peaks / (speechMs / 1000);
  return (syllablesPerSecond * 60) / 1.55;
}

function melodyOf(pitches: number[]): { spread: number; label: MelodyLabel } | null {
  const stable = stablePitches(pitches);
  if (stable.length < 12) return null;
  const reference = median(stable);
  if (reference <= 0) return null;
  const semitones = stable.map((hz) => 12 * Math.log2(hz / reference));
  const spread = stdev(semitones);
  let label: MelodyLabel = "open";
  if (spread < 0.9) label = "flat";
  else if (spread < 1.7) label = "narrow";
  else if (spread <= 5.2) label = "open";
  else if (spread <= 8) label = "lively";
  else label = "scattered";
  return { spread, label };
}

function stablePitches(pitches: number[]): number[] {
  const voiced = pitches.filter((hz) => hz > 70 && hz < 450);
  if (voiced.length < 5) return voiced;
  const center = median(voiced);
  return voiced.filter((hz) => Math.abs(12 * Math.log2(hz / center)) <= 8);
}

function longestSpeechRun(samples: Sample[]): number {
  let longest = 0;
  let run = 0;
  for (let i = 1; i < samples.length; i++) {
    const dt = samples[i].t - samples[i - 1].t;
    if (dt <= 0 || dt >= 400) {
      run = 0;
      continue;
    }
    if (samples[i].speaking) {
      run += dt;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }
  return longest;
}

function phraseReport(samples: Sample[], now: number): { count: number; recent: boolean } {
  const phrases: { dbs: number[]; endedAt: number }[] = [];
  let current: number[] = [];
  let silence = 0;
  let silenceStart = 0;

  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    const dt = i === 0 ? 50 : Math.min(400, Math.max(0, sample.t - samples[i - 1].t));
    const quiet = sample.dbfs < sample.noiseDb + 8;
    if (!quiet) {
      if (silence >= 280 && current.length >= 8) {
        phrases.push({ dbs: current, endedAt: silenceStart });
        current = [];
      }
      silence = 0;
      current.push(sample.dbfs);
    } else {
      if (silence === 0) silenceStart = sample.t;
      silence += dt;
    }
  }
  if (silence >= 280 && current.length >= 8) {
    phrases.push({ dbs: current, endedAt: silenceStart });
  }

  const trailed = phrases.filter((phrase) => trailedOff(phrase.dbs));
  return {
    count: trailed.length,
    recent: trailed.some((phrase) => now - phrase.endedAt < 2200),
  };
}

function trailedOff(dbs: number[]): boolean {
  if (dbs.length < 10) return false;
  const middle = dbs.slice(2, -4);
  const end = dbs.slice(-4);
  if (middle.length === 0) return false;
  return median(end) < median(middle) - 6;
}

function scoreLoudness(sd: number, snr: number | null, clipRate: number, trails: number): number {
  let score = 100 - Math.max(0, sd - 1.3) * 11;
  if (snr != null && snr < 12) score = Math.min(score, 50);
  else if (snr != null && snr < 17) score -= 8;
  if (clipRate > 0.03) score -= 22;
  else if (clipRate > 0) score -= 8;
  score -= Math.min(16, trails * 5);
  return Math.round(clamp(score, 0, 100));
}

function scoreControl(jumps: number): number {
  return Math.round(clamp(100 - jumps * 8, 0, 100));
}

function scorePace(wpm: number, band: [number, number], longestRunMs: number): number {
  let score = 96;
  if (wpm < band[0]) score -= (band[0] - wpm) * 1.45;
  if (wpm > band[1]) score -= (wpm - band[1]) * 1.65;
  if (longestRunMs > 14000) score -= 12;
  else if (longestRunMs > 10500) score -= 6;
  return Math.round(clamp(score, 8, 98));
}

function scoreMelody(label: MelodyLabel): number {
  if (label === "open") return 94;
  if (label === "lively") return 84;
  if (label === "narrow") return 70;
  if (label === "flat") return 46;
  if (label === "scattered") return 58;
  return 0;
}

function weightedOverall(dimensions: DimensionScore[], drill: Drill): number | null {
  let weight = 0;
  let total = 0;
  for (const dimension of dimensions) {
    const share = drill.weights[dimension.id];
    if (share <= 0 || dimension.score == null) continue;
    weight += share;
    total += share * dimension.score;
  }
  if (weight <= 0) return null;
  return Math.round(total / weight);
}

function coachingFocus(dimensions: DimensionScore[], drill: Drill): DimensionScore | null {
  let focus: DimensionScore | null = null;
  let largestLoss = 0;
  for (const dimension of dimensions) {
    if (dimension.score == null) continue;
    const loss = drill.weights[dimension.id] * (82 - dimension.score);
    if (loss > largestLoss) {
      largestLoss = loss;
      focus = dimension;
    }
  }
  return focus;
}

function retryAdvice(input: {
  insufficient: boolean;
  clipRate: number;
  missingWords: boolean;
  incompleteScript: boolean;
  drill: Drill;
  live: LiveSnapshot;
}): { headline: string; reason: string } | null {
  const { insufficient, clipRate, missingWords, incompleteScript, drill, live } = input;
  if (insufficient) {
    return {
      headline: "Too little speech for a review. Try a few full sentences.",
      reason: "Repeat this drill to give the microphone a longer sample.",
    };
  }
  if (clipRate > 0.03) {
    return {
      headline: "The microphone clipped. Move back a little or lower the microphone gain.",
      reason: "Repeat this drill to check the new microphone level.",
    };
  }
  if (missingWords) {
    const headline = drill.id === "unrush" && live.paceSource === "rhythm" && live.paceWpm != null
      ? `The rhythm suggests about ${Math.round(live.paceWpm)} words a minute. A pace score needs more recognized words.`
      : `${drill.name} needs more recognized words for a score.`;
    return {
      headline,
      reason: "Enable transcription and try this drill again for a word-based score. Choose Level for a scored microphone-only pass.",
    };
  }
  if (incompleteScript) {
    const headline = live.scriptMiss
      ? `The transcript reached part of the script. Check the first difference near “${live.scriptMiss}”.`
      : live.scriptScore === 100
        ? "The opening matched the script in the transcript."
        : "The transcript reached part of the script. Compare the words before you try again.";
    return {
      headline,
      reason: "Read the full passage on the next pass for a Diction score.",
    };
  }
  return null;
}

function headlineFor(
  id: DimensionScore["id"],
  drill: Drill,
  live: LiveSnapshot,
  harshPhrase?: string,
): string {
  switch (id) {
    case "loudness":
      if (live.snrDb != null && live.snrDb < 14) {
        return "Your voice was close to the room noise. Move closer to the microphone or try a quieter spot.";
      }
      return "The volume wandered. Choose a level on the first sentence and keep it through the last word.";
    case "control":
      return "The volume jumped. Start each phrase at the volume you want to keep.";
    case "pace":
      if ((live.paceWpm ?? 0) > drill.paceBand[1]) {
        return "The recognized words ran fast. Take the next phrase a little more slowly.";
      }
      if (live.paceWpm != null && live.paceWpm < drill.paceBand[0]) {
        return "The recognized words came slowly. Try saying a whole thought before pausing.";
      }
      return "The words ran on without a breath. Put the silence where the sentence ends.";
    case "melody":
      if (live.melodyLabel === "scattered") {
        return "The pitch moved over a wide range. Try lifting just one important word.";
      }
      return "The pitch moved over a narrow range. Lift the word you want them to remember.";
    case "articulation":
      if (drill.scoreScript) {
        return live.scriptMiss
          ? `The transcript differed from the script near “${live.scriptMiss}”. Compare that phrase and try it again.`
          : "The transcript differed from the script. Compare the words and read the passage again.";
      }
      return "Consonant energy was low on this microphone. Try landing the final consonant and compare another pass.";
    case "warmth":
      return harshPhrase
        ? `The transcript includes “${harshPhrase}”. Try naming what happened without assigning blame.`
        : "Try acknowledging what the other person is facing, then name one concrete next step.";
  }
}

const DRILL_FOR: Record<DimensionScore["id"], DrillId> = {
  loudness: "level",
  control: "level",
  pace: "unrush",
  melody: "open",
  articulation: "diction",
  warmth: "warmth",
};

function nextDrill(current: DrillId): DrillId {
  const order: DrillId[] = ["level", "unrush", "diction", "warmth", "open"];
  return order[(order.indexOf(current) + 1) % order.length];
}

function reasonForNext(current: DrillId, next: DrillId, focus: DimensionScore | null): string {
  const drill = drillById(current);
  if (next === current) return "Stay with this drill and change only the note above.";
  if (focus) return `Try ${drillById(next).name} to work on ${focus.label.toLowerCase()}.`;
  return `You have a baseline for ${drill.name}. Try ${drillById(next).name} next.`;
}

function buildNotes(input: {
  jumps: number;
  fillers: { word: string }[];
  wpm: number | null;
  paceSource: "words" | "rhythm" | null;
  band: [number, number];
  spread: number | null;
  scriptMiss: string | null;
  warmthNote: string | null;
  trails: number;
  snr: number | null;
}): string[] {
  const notes: string[] = [];
  if (input.jumps > 0) {
    notes.push(
      `${input.jumps} rash jump${input.jumps === 1 ? "" : "s"} in loudness. Start the next phrase at the volume you want to keep.`,
    );
  }
  if (input.fillers.length > 0) {
    const shown = [...new Set(input.fillers.map((hit) => hit.word))].slice(0, 3).join(", ");
    notes.push(
      `${input.fillers.length} filler${input.fillers.length === 1 ? "" : "s"} (${shown}). Leave the silence instead.`,
    );
  }
  if (input.wpm != null && input.paceSource === "words") {
    notes.push(
      `Pace sat near ${Math.round(input.wpm)} words a minute. For this drill, ${input.band[0]}–${input.band[1]} is the useful range.`,
    );
  }
  if (input.spread != null) {
    notes.push(`Pitch moved about ${input.spread.toFixed(1)} semitones.`);
  }
  if (input.scriptMiss) {
    notes.push(`The first difference between the transcript and script was near “${input.scriptMiss}”.`);
  }
  if (input.trails > 0) {
    notes.push(
      `${input.trails} phrase${input.trails === 1 ? "" : "s"} faded at the end. Land the last word at the same level as the first.`,
    );
  }
  if (input.snr != null && input.snr < 14) {
    notes.push("Your voice was close to the room noise. Try a quieter spot or move closer to the microphone.");
  }
  if (input.warmthNote) notes.push(input.warmthNote);
  return notes.slice(0, 3);
}

function activeScript(drill: Drill, script?: string | null): string {
  if (!drill.scoreScript) return "";
  return script ?? drill.passages[0] ?? "";
}
