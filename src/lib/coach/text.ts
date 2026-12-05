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

  // Bound the alignment work during live coaching. Count any later words as insertions.
  const comparedWords = Math.min(hyp.length, ref.length + 64);
  // One edit costs more than all possible matching words. On tied edit counts, prefer more matches.
  const editCost = ref.length + 1;
  const costs = Array.from({ length: comparedWords + 1 }, () => new Float64Array(ref.length + 1));
  for (let column = 1; column <= ref.length; column++) costs[0][column] = column * editCost;
  for (let index = 1; index <= comparedWords; index++) {
    const row = costs[index];
    const previous = costs[index - 1];
    const word = hyp[index - 1];
    row[0] = index * editCost;
    for (let column = 1; column <= ref.length; column++) {
      const diagonal = previous[column - 1] + (word === ref[column - 1] ? -1 : editCost);
      row[column] = Math.min(diagonal, previous[column] + editCost, row[column - 1] + editCost);
    }
  }

  // A pass may stop partway through the script. Leave any unread suffix out of the alignment.
  const lastRow = costs[comparedWords];
  let end = 0;
  for (let column = 1; column <= ref.length; column++) {
    if (lastRow[column] < lastRow[end]) end = column;
  }

  let heardIndex = comparedWords;
  let scriptIndex = end;
  let hits = 0;
  let substitutions = 0;
  let deletions = 0;
  let insertions = hyp.length - comparedWords;
  let firstMiss: string | null = null;

  while (heardIndex > 0 || scriptIndex > 0) {
    const current = costs[heardIndex][scriptIndex];
    const scriptWord = ref[scriptIndex - 1];
    const matches = hyp[heardIndex - 1] === scriptWord;
    if (heardIndex > 0 && scriptIndex > 0 && current === costs[heardIndex - 1][scriptIndex - 1] + (matches ? -1 : editCost)) {
      if (matches) {
        hits += 1;
      } else {
        substitutions += 1;
        firstMiss = scriptWord;
      }
      heardIndex -= 1;
      scriptIndex -= 1;
    } else if (heardIndex > 0 && current === costs[heardIndex - 1][scriptIndex] + editCost) {
      insertions += 1;
      heardIndex -= 1;
    } else {
      deletions += 1;
      firstMiss = scriptWord;
      scriptIndex -= 1;
    }
  }

  const coverage = end / ref.length;
  const fidelity = hits / (end + insertions);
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

export const WARMTH_MIN_WORDS = 18;

export function scoreWarmth(text: string): WarmthReport | null {
  const tokens = tokenize(text);
  if (tokens.length < WARMTH_MIN_WORDS) return null;

  const haystack = ` ${tokens.join(" ")} `;
  const acknowledgements = unique(
    ACKNOWLEDGEMENTS.filter((item) => haystack.includes(` ${item.phrase} `)).map((item) => item.label),
  );
  const harsh = unique(
    HARSH.filter((item) => haystack.includes(` ${item.phrase} `)).map((item) => item.label),
  );
  const markedQuestions = text.match(/\?+/g)?.length ?? 0;
  const questions = markedQuestions || Number(startsWithQuestion(tokens));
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
  if (harsh.length > 0) {
    notes.push(`The transcript includes “${harsh[0]}”. Try stating what happened without assigning blame.`);
  }
  if (acknowledgements.length > 0) {
    notes.push(`The transcript includes “${acknowledgements[0]}”, a phrase that can acknowledge the other person.`);
  }
  if (questions > 0) {
    notes.push("The wording suggests you asked a question.");
  }
  if (notes.length === 0) {
    notes.push("Try one sentence that names what the other person is dealing with.");
  }

  return { score, questions, acknowledgements, harsh, youCount, iCount, notes };
}

function startsWithQuestion(tokens: string[]): boolean {
  const opening = tokens.slice(0, 2).join(" ");
  return /^(how|what|when|where|why|who) (can|could|would|will|do|does|did|is|are|was|were|has|have|should)$/.test(opening)
    || /^(can|could|would|will|do|does|did|is|are|was|were|has|have|should) (i|you|we|they|he|she|it)$/.test(opening);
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
