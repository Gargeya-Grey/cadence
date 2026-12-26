export type DrillId = "own" | "level" | "unrush" | "diction" | "warmth" | "open";

/** What a drill can score. Diction alone scores articulation. */
export type DimensionId = "loudness" | "pace" | "melody" | "articulation";

export type Drill = {
  id: DrillId;
  name: string;
  promise: string;
  kicker: string;
  instruction: string;
  passages: string[];
  prompts: string[];
  scoreScript: boolean;
  paceBand: [number, number];
  /** All zero means the drill gives a note and no score. */
  weights: Record<DimensionId, number>;
};

export const DRILLS: Drill[] = [
  {
    // The person brings the words, so there is no passage and no prompt here.
    id: "own",
    name: "Your words",
    promise: "Say it the way you want it heard.",
    kicker: "Rehearsal",
    instruction: "Say it as you would to the person in front of you.",
    passages: [],
    prompts: [],
    scoreScript: false,
    paceBand: [120, 175],
    weights: { loudness: 0.4, pace: 0.35, melody: 0.25, articulation: 0 },
  },
  {
    id: "level",
    name: "Level",
    promise: "Hold one volume.",
    kicker: "Loudness",
    instruction:
      "Read this at the volume you would use with someone across a table. Do not push, and do not fade when the sentence ends.",
    passages: [
      "Good morning. I want to walk you through where this stands, what changed, and the one decision I need from you. I'll keep it short, and I'll leave room for your questions.",
    ],
    prompts: [],
    scoreScript: false,
    paceBand: [120, 170],
    weights: { loudness: 0.62, pace: 0.2, melody: 0.18, articulation: 0 },
  },
  {
    id: "unrush",
    name: "Unrush",
    promise: "Leave the silences in.",
    kicker: "Pace",
    instruction:
      "Read so a listener can arrive. Pause at the periods. The aim is about 130 to 160 words a minute, with a real gap between ideas.",
    passages: [
      "When we slow the first sentence, people can hear the second. Pause after the idea, not in the middle of a word. Let the listener arrive before you move on.",
    ],
    prompts: [],
    scoreScript: false,
    paceBand: [125, 160],
    weights: { loudness: 0.2, pace: 0.64, melody: 0.16, articulation: 0 },
  },
  {
    id: "diction",
    name: "Diction",
    promise: "Finish the edges.",
    kicker: "Articulation",
    instruction:
      "Read exactly what is written. Land the last consonant of each word before you start the next one. Cadence compares what it heard with the script.",
    passages: [
      "Red leather, yellow leather. Unique New York. The crisp black cat sat on the stacked sack. Specificity is a kindness: people cannot follow what they cannot hear.",
      "Black coffee, bright copper, crisp copy. Keep the final consonants, and the sentence will keep its shape.",
    ],
    prompts: [],
    scoreScript: true,
    paceBand: [100, 155],
    weights: { loudness: 0.16, pace: 0.16, melody: 0.1, articulation: 0.58 },
  },
  {
    id: "warmth",
    name: "Warmth",
    promise: "Be clear, and be kind.",
    kicker: "Empathy in the words",
    instruction:
      "There is no script. Say what you would actually say. Be plain about the work, and leave the other person their dignity.",
    passages: [],
    prompts: [
      "A teammate tells you they missed the deadline because they were overwhelmed and did not ask for help. Answer them out loud.",
    ],
    scoreScript: false,
    paceBand: [120, 170],
    weights: { loudness: 0, pace: 0, melody: 0, articulation: 0 },
  },
  {
    id: "open",
    name: "Open",
    promise: "Your words. Every meter.",
    kicker: "Free practice",
    instruction:
      "Talk as you would to a person in the room. Cadence listens to your volume, pace, pauses, and melody, and gives you one note.",
    passages: [],
    prompts: [
      "Explain a decision you made recently to someone who disagrees with it. Give them a reason they can repeat later.",
      "Describe a problem you are in the middle of, as if the listener has to help you tomorrow.",
      "Ask for something you need. Be specific, and do not apologize for needing it.",
      "Teach a curious stranger something you know well. A minute is enough.",
    ],
    scoreScript: false,
    paceBand: [120, 175],
    weights: { loudness: 0.4, pace: 0.35, melody: 0.25, articulation: 0 },
  },
];

export function drillById(id: string): Drill {
  return DRILLS.find((drill) => drill.id === id) ?? DRILLS[0];
}
