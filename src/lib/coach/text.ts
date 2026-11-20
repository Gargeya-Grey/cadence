export type FillerHit = {
  word: string;
  definite: boolean;
  index: number;
};

export type ScriptAlignment = {
  hits: number;
  substitutions: number;
  deletions: number;
  insertions: number;
  coverage: number;
  fidelity: number;
  score: number;
  firstMiss: string | null;
};

export type WarmthReport = {
  score: number;
  questions: number;
  acknowledgements: string[];
  harsh: string[];
  youCount: number;
  iCount: number;
  notes: string[];
};

const DEFINITE = /^(um+|uh+|er+|erm+|hmm+|mm+)$/;

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z0-9'\s]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

export function findFillers(text: string): FillerHit[] {
  const tokens = tokenize(text);
  const hits: FillerHit[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (DEFINITE.test(token)) {
      hits.push({ word: token.replace(/(.)\1{2,}/g, "$1$1"), definite: true, index: i });
      continue;
    }

    const pair = i + 1 < tokens.length ? `${token} ${tokens[i + 1]}` : "";
    if (pair === "you know" || pair === "sort of" || pair === "kind of") {
      hits.push({ word: pair, definite: false, index: i });
      i += 1;
      continue;
    }

    if (token === "kinda" || token === "sorta" || token === "basically" || token === "literally") {
      hits.push({ word: token, definite: false, index: i });
    }
  }

  return hits;
}

export function transcriptParts(text: string): { text: string; filler: boolean }[] {
  const pattern =
    /\b(um+|uh+|er+|erm+|hmm+|you know|sort of|kind of|kinda|sorta|basically|literally)\b/gi;
  const parts: { text: string; filler: boolean }[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: text.slice(last, index), filler: false });
    parts.push({ text: match[0], filler: true });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), filler: false });
  if (parts.length === 0) parts.push({ text, filler: false });
  return parts;
}

export function alignScript(reference: string, heard: string): ScriptAlignment | null {
  const ref = tokenize(reference);
  const hyp = tokenize(heard);
  if (ref.length === 0 || hyp.length < 4) return null;

  // Walk forward from the start of the script. Matching from the end pins a
  // repeated word, or one extra word, onto a later copy and calls the gap a miss.
  let index = 0;
  let hits = 0;
  let substitutions = 0;
  let deletions = 0;
  let insertions = 0;
  let firstMiss: string | null = null;

  for (const word of hyp) {
    let found = -1;
    const windowEnd = Math.min(ref.length, index + 3);
    for (let cursor = index; cursor < windowEnd; cursor += 1) {
      if (ref[cursor] === word) {
        found = cursor;
        break;
      }
    }
    if (found >= 0) {
      if (found > index && !firstMiss) firstMiss = ref[index];
      deletions += found - index;
      index = found + 1;
      hits += 1;
      continue;
    }
    if (index < ref.length) {
      if (!firstMiss) firstMiss = ref[index];
      substitutions += 1;
      index += 1;
    } else {
      insertions += 1;
    }
  }

  const attempted = hits + substitutions + deletions;
  const coverage = attempted / ref.length;
  const fidelityBase = hits + substitutions + deletions + insertions;
  const fidelity = fidelityBase === 0 ? 0 : hits / fidelityBase;
  const score = Math.round(clamp01(fidelity * 0.72 + coverage * 0.28) * 100);

  return {
    hits,
    substitutions,
    deletions,
    insertions,
    coverage,
    fidelity,
    score,
    firstMiss,
  };
}

export function originalWord(script: string, token: string): string {
  const match = script.match(new RegExp(`\\b${escapeRegExp(token)}\\b`, "i"));
  return match?.[0] ?? token;
}

const ACKNOWLEDGEMENTS: { phrase: string; label: string }[] = [
  { phrase: "i hear", label: "I hear" },
  { phrase: "i understand", label: "I understand" },
  { phrase: "i can see", label: "I can see" },
  { phrase: "that makes sense", label: "that makes sense" },
  { phrase: "thank you", label: "thank you" },
  { phrase: "thanks for", label: "thanks" },
  { phrase: "i appreciate", label: "I appreciate" },
  { phrase: "sounds like", label: "sounds like" },
  { phrase: "must have been", label: "must have been" },
  { phrase: "i'm sorry", label: "I'm sorry" },
  { phrase: "i am sorry", label: "I am sorry" },
  { phrase: "we'll figure", label: "we'll figure" },
  { phrase: "we can", label: "we can" },
  { phrase: "let's", label: "let's" },
  { phrase: "how can i", label: "how can I" },
  { phrase: "what do you need", label: "what do you need" },
  { phrase: "what would help", label: "what would help" },
  { phrase: "i know this", label: "I know this" },
];

const HARSH: { phrase: string; label: string }[] = [
  { phrase: "you always", label: "you always" },
  { phrase: "you never", label: "you never" },
  { phrase: "you should have", label: "you should have" },
  { phrase: "you should've", label: "you should've" },
  { phrase: "your fault", label: "your fault" },
  { phrase: "obviously", label: "obviously" },
  { phrase: "whatever", label: "whatever" },
  { phrase: "just calm", label: "just calm" },
  { phrase: "not my problem", label: "not my problem" },
  { phrase: "i don't care", label: "I don't care" },
  { phrase: "you failed", label: "you failed" },
  { phrase: "you didn't", label: "you didn't" },
];

export function scoreWarmth(text: string): WarmthReport | null {
  const tokens = tokenize(text);
  if (tokens.length < 18) return null;

  const haystack = ` ${tokens.join(" ")} `;
  const acknowledgements = unique(
    ACKNOWLEDGEMENTS.filter((item) => haystack.includes(` ${item.phrase} `)).map((item) => item.label),
  );
  const harsh = unique(
    HARSH.filter((item) => haystack.includes(` ${item.phrase} `)).map((item) => item.label),
  );
  const questions = (text.match(/\?/g)?.length ?? 0) + leadingQuestions(tokens);
  const youCount = tokens.filter((token) => token === "you" || token === "your").length;
  const iCount = tokens.filter((token) => token === "i" || token === "i'm" || token === "i've").length;

  let score = 56;
  score += Math.min(3, acknowledgements.length) * 9;
  score += Math.min(2, questions) * 6;
  score += Math.min(2, (haystack.match(/ we /g)?.length ?? 0)) * 3;
  if (youCount >= 2 && harsh.length === 0) score += 4;
  if (iCount > youCount * 3 && youCount === 0) score -= 6;
  score -= harsh.length * 14;
  score = Math.round(clamp01(score / 100) * 100);

  const notes: string[] = [];
  if (acknowledgements.length > 0) {
    notes.push(`You made room with “${acknowledgements[0]}”.`);
  }
  if (questions > 0) {
    notes.push(questions === 1 ? "You asked a question." : `You asked ${questions} questions.`);
  }
  if (harsh.length > 0) {
    notes.push(`“${harsh[0]}” puts the weight on them. Name the problem without the verdict.`);
  } else if (youCount === 0 && iCount > 6) {
    notes.push("Most of the sentences orbit you. Give one line to what they need.");
  } else if (acknowledgements.length === 0 && questions === 0) {
    notes.push("Nothing yet acknowledges their side. One sentence of recognition changes the temperature.");
  }

  return { score, questions, acknowledgements, harsh, youCount, iCount, notes };
}

function leadingQuestions(tokens: string[]): number {
  const starters = new Set(["how", "what", "could", "would", "can", "do"]);
  let count = 0;
  if (tokens.length > 0 && starters.has(tokens[0])) count += 1;
  for (let i = 1; i < tokens.length; i++) {
    if (starters.has(tokens[i]) && tokens[i - 1].length > 0) {
      // Count a fresh question only when the previous token looks like a boundary.
      // tokenize() has already stripped punctuation, so this stays conservative.
    }
  }
  return count;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
