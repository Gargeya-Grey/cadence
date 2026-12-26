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

const DEFINITE = /^(um+|uh+|er+|erm+|hmm+|mm+)$/;

export function tokenize(text: string): string[] {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^\p{L}\p{M}\p{N}'\s]/gu, " ")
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

/** Reading this much of a script is a complete reading. What is missing after it was missed. */
const COMPLETE = 0.85;

export function alignScript(
  reference: string,
  heard: string,
  { finished = false }: { finished?: boolean } = {},
): ScriptAlignment | null {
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
  if (finished && end >= ref.length * COMPLETE) end = ref.length;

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

/** How many sentences a written passage has. */
export function countSentences(text: string): number {
  return text.match(/[.!?]+(?=\s|$)/g)?.length ?? 0;
}

/** The first thing a person said: their first sentence, or its first eight words. */
export function openingWords(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const sentence = words.findIndex((word, i) => i >= 2 && /[.!?।]$/.test(word)) + 1;
  const end = sentence > 0 && sentence <= 12 ? sentence : 8;
  const opening = words.slice(0, end).join(" ").replace(/[.,;:।]+$/, "");
  return end < words.length && end !== sentence ? `${opening}…` : opening;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
