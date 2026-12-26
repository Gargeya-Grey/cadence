import type { LiveSnapshot, Practising } from "./metrics";
import { sideOf } from "./volume";

export type Cue = {
  id: string;
  /** An alert is about the microphone or the clock and may speak at any time. */
  kind: "alert" | "practice";
  text: string;
  /** Stays up for as long as it is true. */
  holds?: boolean;
};

/** A pass ends here. Nobody should lose a sentence without being told why. */
export const PASS_LIMIT_MS = 6 * 60 * 1000;
const LAST_CALL_MS = 30_000;

const SHOWN_MS = 6000;
const PRACTICE_GAP_MS = 20_000;

export type CueMemory = {
  showing: Cue | null;
  since: number;
  /** When each line was last put up, and when any practice line was. */
  saidAt: Record<string, number>;
  practisedAt: number | null;
};

export const QUIET: CueMemory = { showing: null, since: 0, saidAt: {}, practisedAt: null };

/**
 * Decides what the screen says next. The speaker is busy speaking, so a line
 * stays about six seconds and then leaves, and practice lines come at least
 * twenty seconds apart. Pure, so the pacing can be tested on real readers.
 */
export function stepCue(memory: CueMemory, cue: Cue | null, now: number): CueMemory {
  const { showing, since } = memory;
  if (showing?.holds && cue?.id === showing.id) return memory;
  const alert = cue?.kind === "alert" && cue.id !== showing?.id;
  const settled = !showing || showing.holds || now - since >= SHOWN_MS;
  const allowed =
    cue != null &&
    (alert ? showing?.kind !== "alert" || settled : settled) &&
    (cue.holds || now - (memory.saidAt[cue.id] ?? -Infinity) >= PRACTICE_GAP_MS) &&
    (cue.kind === "alert" || now - (memory.practisedAt ?? -Infinity) >= PRACTICE_GAP_MS);
  if (allowed) {
    return {
      showing: cue,
      since: now,
      saidAt: { ...memory.saidAt, [cue.id]: now },
      practisedAt: cue.kind === "practice" ? now : memory.practisedAt,
    };
  }
  return showing && settled ? { ...memory, showing: null, since: now } : memory;
}

/** What a drill works on while the person speaks. The others stay quiet. */
const DRILL_PRACTISES: Partial<Record<string, Practising>> = { level: "volume", unrush: "pauses" };

export function pickCue(
  live: LiveSnapshot,
  drill: { id: string; paceBand: [number, number] },
  note: Practising | null = null,
): Cue | null {
  if (live.deadMs >= 2500) {
    return alert("muted", "I hear nothing from this microphone. Check that it is not muted.", true);
  }
  if (live.clippedRecently) return alert("clip", "The microphone is clipping. Move back a little.");
  const left = PASS_LIMIT_MS - live.elapsedMs;
  if (left <= LAST_CALL_MS && left > LAST_CALL_MS - SHOWN_MS) {
    return alert("time", "Thirty seconds left. A pass ends at six minutes.");
  }
  if (live.elapsedMs >= 8000 && live.speechMs < 400) {
    return alert("silent", "I cannot hear a voice yet. Speak when you are ready, a little closer to the microphone.", true);
  }
  if (live.speakingNow && live.speechMs > 1200 && live.snrDb != null && live.snrDb < 11) {
    return alert("room", "Your voice is close to the room noise. Move closer to the microphone.");
  }
  return live.speakingNow && live.speechMs > 5000 ? practise(note ?? DRILL_PRACTISES[drill.id], live, drill.paceBand) : null;
}

function practise(work: Practising | undefined, live: LiveSnapshot, band: [number, number]): Cue | null {
  switch (work) {
    case "volume": {
      const side = sideOf(live.relativeDb);
      if (side === "below") return line("drop", "You dropped below your level there. Bring the next sentence back up.");
      if (side === "above") return line("rise", "You rose above your level there. Ease the next sentence back down.");
      return null;
    }
    case "pauses":
      return live.overrunMs > 0 ? line("breath", "You have not paused for a while. Finish the sentence and leave a silence.") : null;
    case "pace":
      return live.paceWpm != null && live.paceWpm > band[1] + 18
        ? line("rush", `About ${Math.round(live.paceWpm)} words a minute. Finish this thought, then stop for a breath.`)
        : null;
    case "melody":
      return live.melodyLabel === "flat" || live.melodyLabel === "narrow"
        ? line("flat", "Choose one word in the next sentence and let it lift.")
        : null;
    default:
      return null;
  }
}

function alert(id: string, text: string, holds = false): Cue {
  return { id, kind: "alert", text, holds };
}

function line(id: string, text: string): Cue {
  return { id, kind: "practice", text };
}
