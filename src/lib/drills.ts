export type DrillId = "level" | "unrush" | "diction" | "warmth" | "open";

export type DrillWeights = {
  loudness: number;
  control: number;
  pace: number;
  melody: number;
  articulation: number;
  warmth: number;
};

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
  weights: DrillWeights;
};

export const DRILLS: Drill[] = [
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
    weights: { loudness: 0.38, control: 0.24, pace: 0.16, melody: 0.12, articulation: 0.1, warmth: 0 },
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
    weights: { loudness: 0.14, control: 0.18, pace: 0.42, melody: 0.14, articulation: 0.12, warmth: 0 },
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
    weights: { loudness: 0.12, control: 0.1, pace: 0.14, melody: 0.08, articulation: 0.56, warmth: 0 },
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
    weights: { loudness: 0.12, control: 0.14, pace: 0.14, melody: 0.12, articulation: 0.08, warmth: 0.4 },
  },
  {
    id: "open",
    name: "Open",
    promise: "Your words. Every meter.",
    kicker: "Free practice",
    instruction:
      "Talk as you would to a person in the room. Cadence will watch the whole delivery: level, pace, rashness, melody, edges, and warmth.",
    passages: [],
    prompts: [
      "Explain a decision you made recently to someone who disagrees with it. Give them a reason they can repeat later.",
      "Describe a problem you are in the middle of, as if the listener has to help you tomorrow.",
      "Ask for something you need. Be specific, and do not apologize for needing it.",
      "Teach a curious stranger something you know well. A minute is enough.",
    ],
    scoreScript: false,
    paceBand: [120, 175],
    weights: { loudness: 0.18, control: 0.18, pace: 0.18, melody: 0.16, articulation: 0.12, warmth: 0.18 },
  },
];

export function drillById(id: string): Drill {
  return DRILLS.find((drill) => drill.id === id) ?? DRILLS[0];
}
