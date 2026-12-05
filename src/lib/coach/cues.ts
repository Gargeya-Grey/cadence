import type { LiveSnapshot } from "./metrics";

export type Cue = {
  id: string;
  priority: number;
  text: string;
};

export type CueMemory = { id: string; at: number; priority: number };

/**
 * Decides whether a cue should interrupt the room. The same cue is not repeated
 * for seven seconds, and a weaker or equal cue has to wait 4.5 seconds before it
 * can replace a stronger one. Kept pure so the pacing rules can be tested
 * without a microphone or a React render loop.
 */
export function shouldShowCue(last: CueMemory | null, cue: Cue, elapsedMs: number): boolean {
  if (!last) return true;
  const age = elapsedMs - last.at;
  if (last.id === cue.id && age < 7000) return false;
  if (cue.priority <= last.priority && age < 4500) return false;
  return true;
}

export function rememberCue(cue: Cue, elapsedMs: number): CueMemory {
  return { id: cue.id, at: elapsedMs, priority: cue.priority };
}

export function pickCue(live: LiveSnapshot, drillId: string): Cue | null {
  if (live.elapsedMs < 250) return null;

  if (live.clippedRecently) {
    return {
      id: "clip",
      priority: 100,
      text: "The microphone is clipping. Move back a little, or ease the volume. A clipped voice cannot be shaped.",
    };
  }

  if (live.speakingNow && live.relativeDb != null && live.relativeDb > 8) {
    return {
      id: "hot",
      priority: 90,
      text: `That is ${live.relativeDb.toFixed(0)} dB above your level. Bring the next sentence back down.`,
    };
  }

  if (live.speakingNow && live.snrDb != null && live.snrDb < 11 && live.speechMs > 1200) {
    return {
      id: "quiet",
      priority: 86,
      text: "You are barely above the room. Give the voice a little more air so the words can leave you.",
    };
  }

  if (live.speakingNow && live.relativeDb != null && live.relativeDb < -7) {
    return {
      id: "drop",
      priority: 80,
      text: "The volume dropped away. Come back to the level you started with.",
    };
  }

  if (live.lastJumpAgeMs != null && live.lastJumpAgeMs < 1600) {
    return {
      id: "rash",
      priority: 74,
      text: "That attack was rash — the loudness jumped. Begin the next phrase where you intend to stay.",
    };
  }

  if (live.rushing) {
    return {
      id: "rush",
      priority: 68,
      text:
        live.recentPaceWpm != null
          ? `About ${Math.round(live.recentPaceWpm)} words a minute. Finish this thought, then stop for a breath.`
          : "You are rushing. Finish this thought, then stop for a breath.",
    };
  }

  if (live.longestRunMs > 12000 && live.speakingNow) {
    return {
      id: "breath",
      priority: 64,
      text: "You have been going without a silence. Land the sentence and leave a gap.",
    };
  }

  if (live.dragging) {
    return {
      id: "drag",
      priority: 60,
      text: "The phrase is stalling. Move through the words, and save the pause for the end of the idea.",
    };
  }

  if (live.melodyLabel === "flat" && live.speechMs > 7000) {
    return {
      id: "flat",
      priority: 56,
      text: "The pitch has not moved. Choose one word in the next sentence and let it lift.",
    };
  }

  if (live.fillerRecently && live.lastFiller) {
    return {
      id: "filler",
      priority: 52,
      text: `“${live.lastFiller}” is standing in for a pause. Leave the silence instead.`,
    };
  }

  if (live.trailingRecently) {
    return {
      id: "trail",
      priority: 48,
      text: "The end of that phrase fell away. Put the last word on the same level as the first.",
    };
  }

  if (drillId === "diction" && live.scriptMiss && (live.scriptScore ?? 100) < 92 && live.speechMs > 2500) {
    return {
      id: "diction",
      priority: 46,
      text: `The transcript differs from the script near “${live.scriptMiss}”. Try that phrase again.`,
    };
  }

  if (drillId === "warmth" && live.warmth != null && live.warmth < 52) {
    return {
      id: "warmth",
      priority: 44,
      text: "Try one sentence that names what they might be feeling, before you talk about the work.",
    };
  }

  if (live.inPocket) {
    return {
      id: "pocket",
      priority: 12,
      text: "Keep the same volume through the end of your next sentence.",
    };
  }

  if (!live.speakingNow && live.speechMs < 400 && live.audibleNow) {
    return {
      id: "room",
      priority: 8,
      text: "I can hear the room. Leave a short pause, then start the sentence at the volume you want to keep.",
    };
  }

  if (live.speechMs < 400) {
    return {
      id: "wait",
      priority: 4,
      text: "I'm listening. Start when you are ready, at the volume you want to keep.",
    };
  }

  return null;
}
