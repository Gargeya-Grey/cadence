import { clamp, median, stdev } from "../audio/signal";
import { drillById, type Drill, type DrillId } from "../drills";
import { alignScript, findFillers, originalWord, scoreWarmth, tokenize } from "./text";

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
}): LiveSnapshot {
  const { samples, words, transcript, drill, pinnedLevel } = input;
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
    scriptScore: alignment?.score ?? null,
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
}): Review {
  const live = deriveLive(input);
  const { drill, transcript, samples } = input;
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
    insufficient || live.paceWpm == null
      ? null
      : scorePace(live.paceWpm, drill.paceBand, live.longestRunMs);
  const melody =
    insufficient || live.melodySpread == null || live.melodyLabel === "listening"
      ? null
      : scoreMelody(live.melodyLabel);
  const faithfulPrefix =
    alignment != null && alignment.fidelity >= 0.95 && alignment.firstMiss == null;
  const articulation = insufficient
    ? null
    : alignment
      ? faithfulPrefix
        ? Math.max(alignment.score, 90)
        : alignment.score
      : live.edge;
  const warmthScore = insufficient ? null : (warmth?.score ?? null);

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
          ? "Pace needs either a transcript or a longer stretch of voice."
          : live.paceSource === "words"
            ? `${Math.round(live.paceWpm)} words a minute, from the words we heard. This drill wants ${drill.paceBand[0]}–${drill.paceBand[1]}.`
            : `About ${Math.round(live.paceWpm)} words a minute, estimated from the rhythm because there is no transcript.`,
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
      detail: alignment
        ? `You covered ${Math.round(alignment.coverage * 100)}% of the script, and ${Math.round(alignment.fidelity * 100)}% of what you attempted matched.${
            alignment.firstMiss
              ? ` First miss: “${originalWord(script, alignment.firstMiss)}”.`
              : ""
          }`
        : live.edge == null
          ? "Consonant energy needs a little more voice."
          : `Consonant energy reads ${live.edge}. Same microphone, higher means the ends of words are more present.`,
    },
    {
      id: "warmth",
      label: "Warmth",
      score: warmthScore,
      detail:
        warmth == null
          ? "Warmth is read from the words. A few more sentences and it can be scored."
          : warmth.notes[0] ?? "The wording was measured for acknowledgement, questions, and blame.",
    },
  ];

  const overall = insufficient ? null : weightedOverall(dimensions, drill);
  const focus = lowestWeighted(dimensions, drill);
  const scriptMiss = alignment?.firstMiss ? originalWord(script, alignment.firstMiss) : null;
  const headline = insufficient
    ? "Too short to coach. Speak for a few full sentences, then stop and read the notes."
    : focus == null || (focus.score ?? 0) >= 82
      ? "That was controlled. Same level, same pace — the notes below are the small things."
      : headlineFor(focus.id, drill, {
          wpm: live.paceWpm,
          melodyLabel: live.melodyLabel,
          scriptMiss,
          faithfulPrefix,
        });

  const nextDrillId = insufficient ? drill.id : nextDrill(drill.id, dimensions, drill);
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
    nextReason: insufficient
      ? "Stay with this drill once the pass is long enough to hear."
      : reasonForNext(drill.id, nextDrillId, dimensions),
    notes,
    overall,
    dimensions,
    transcript: transcript.trim(),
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

function lowestWeighted(dimensions: DimensionScore[], drill: Drill): DimensionScore | null {
  let worst: DimensionScore | null = null;
  for (const dimension of dimensions) {
    if (drill.weights[dimension.id] <= 0 || dimension.score == null) continue;
    if (!worst || dimension.score < (worst.score ?? 100)) worst = dimension;
  }
  return worst;
}

function headlineFor(
  id: DimensionScore["id"],
  drill: Drill,
  ctx: { wpm: number | null; melodyLabel: MelodyLabel; scriptMiss: string | null; faithfulPrefix: boolean },
): string {
  switch (id) {
    case "loudness":
      return "The volume wandered. Choose a level on the first sentence and keep it through the last word.";
    case "control":
      return "The delivery jumped. Start each phrase at the volume you mean to finish it — that spike is what sounds rash.";
    case "pace":
      if ((ctx.wpm ?? 0) > drill.paceBand[1]) {
        return "You are rushing. Finish the sentence, then leave a silence long enough for someone to nod.";
      }
      if (ctx.wpm != null && ctx.wpm < drill.paceBand[0]) {
        return "The pace is dragging. Move through the phrase, and save the pause for the end of the idea.";
      }
      return "The words ran on without a breath. Put the silence where the sentence ends.";
    case "melody":
      if (ctx.melodyLabel === "scattered" || ctx.melodyLabel === "lively") {
        return "The melody is moving without a destination. Let one important word rise, and let the others sit.";
      }
      return "The pitch stayed in one place. Lift the word you want them to remember.";
    case "articulation":
      if (ctx.faithfulPrefix) {
        return "What you read matched the script. Continue through the rest of the passage.";
      }
      if (ctx.scriptMiss) {
        return `“${ctx.scriptMiss}” did not come through. Finish the ending of the word before you leave it.`;
      }
      return "The edges of the words are falling away. Land the last consonant, then move on.";
    case "warmth":
      return "The language stayed on your side of the table. Give one sentence to what they felt, then one to what happens next.";
    default:
      return "That was controlled. Keep this level and this pace.";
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

function nextDrill(current: DrillId, dimensions: DimensionScore[], drill: Drill): DrillId {
  const focus = lowestWeighted(dimensions, drill);
  if (focus && (focus.score ?? 100) < 82) return DRILL_FOR[focus.id];
  const order: DrillId[] = ["level", "unrush", "diction", "warmth", "open"];
  return order[(order.indexOf(current) + 1) % order.length];
}

function reasonForNext(current: DrillId, next: DrillId, dimensions: DimensionScore[]): string {
  const drill = drillById(current);
  const focus = lowestWeighted(dimensions, drill);
  if (next === current) return "Stay with this drill and change only the note above.";
  if (focus && DRILL_FOR[focus.id] === next && (focus.score ?? 100) < 82) {
    return `${focus.label} was the unsteady part. ${drillById(next).name} is the pass for it.`;
  }
  return `You have a baseline for ${drill.name}. ${drillById(next).name} is the next skill.`;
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
      `${input.jumps} rash jump${input.jumps === 1 ? "" : "s"} in loudness. Those spikes are what make a voice sound impatient.`,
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
    notes.push(`“${input.scriptMiss}” was the first word that did not match the script.`);
  }
  if (input.trails > 0) {
    notes.push(
      `${input.trails} phrase${input.trails === 1 ? "" : "s"} faded at the end. Land the last word at the same level as the first.`,
    );
  }
  if (input.snr != null && input.snr < 14) {
    notes.push("You stayed close to the noise floor. A little more air will carry the words.");
  }
  if (input.warmthNote) notes.push(input.warmthNote);
  return notes.slice(0, 3);
}

function activeScript(drill: Drill, script?: string | null): string {
  if (!drill.scoreScript) return "";
  return script ?? drill.passages[0] ?? "";
}
