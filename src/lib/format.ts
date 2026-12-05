export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function scoreWord(score: number | null): string {
  if (score == null) return "Not enough yet";
  if (score >= 85) return "Held";
  if (score >= 70) return "Close";
  if (score >= 55) return "Uneven";
  return "Work this";
}

export function spreadWords(tokens: string[], previous: { t: number }[], atMs: number, speechStartMs: number) {
  const last = previous.length > 0 ? previous[previous.length - 1].t : speechStartMs;
  const span = Math.max(0, atMs - last);
  return tokens.map((text, index) => ({
    text,
    t: last + (span * (index + 1)) / tokens.length,
  }));
}
