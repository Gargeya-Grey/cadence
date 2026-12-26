import { DRILLS, type DimensionId, type Drill, type DrillId } from "./drills";

/** Control and Warmth were scored until version 3. Passes saved with them still open. */
type SavedDimensionId = DimensionId | "control" | "warmth";

/** The rules behind new scores. Scores from other versions are never compared with them. */
export const SCORING_VERSION = 3;

export type SavedSession = {
  id: string;
  drillId: DrillId;
  createdAt: string;
  durationMs: number;
  overall: number | null;
  headline: string;
  transcript: string;
  dimensions: { id: SavedDimensionId; label: string; score: number | null }[];
  scoringVersion?: 2 | typeof SCORING_VERSION;
  /** The transcription language, saved since version 3. */
  language?: string;
  transcriptInterrupted?: boolean;
  /** The question or script the person brought, on passes of their own words. */
  ownWords?: string;
};

type ReadableHistory = { status: "ready"; sessions: SavedSession[]; skipped: number };

type HistorySnapshot =
  | ReadableHistory
  | { status: "unavailable" }
  | { status: "unreadable" };

type StoredHistory = { snapshot: ReadableHistory; skippedRows: unknown[] };

const KEY = "cadence.sessions.v1";
const DIMENSION_IDS = new Set<string>([...Object.keys(DRILLS[0].weights), "control", "warmth"]);
const EMPTY: StoredHistory = { snapshot: { status: "ready", sessions: [], skipped: 0 }, skippedRows: [] };
const UNAVAILABLE: HistorySnapshot = { status: "unavailable" };
const UNREADABLE: HistorySnapshot = { status: "unreadable" };
const listeners = new Set<() => void>();
let cached: { raw: string | null; history: StoredHistory | null } = { raw: null, history: EMPTY };

export function subscribeSessions(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getSessionsSnapshot(): HistorySnapshot {
  try {
    return readSessions(window.localStorage.getItem(KEY))?.snapshot ?? UNREADABLE;
  } catch {
    return UNAVAILABLE;
  }
}

export function getServerSessions(): HistorySnapshot | null {
  return null;
}

function readSessions(raw: string | null): StoredHistory | null {
  if (raw === cached.raw) return cached.history;
  const history = raw === null ? EMPTY : parseSessions(raw);
  cached = { raw, history };
  return history;
}

function parseSessions(raw: string): StoredHistory | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;

    const ids = new Set<string>();
    const sessions: SavedSession[] = [];
    const skippedRows: unknown[] = [];
    for (const value of parsed) {
      if (!isSession(value)) {
        skippedRows.push(value);
        continue;
      }
      if (ids.has(value.id)) continue;
      ids.add(value.id);
      sessions.push(value);
    }
    sessions.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return { snapshot: { status: "ready", sessions, skipped: skippedRows.length }, skippedRows };
  } catch {
    return null;
  }
}

// The same origin lock covers both append and clear across active Cadence tabs.
export async function writeHistory(change: () => void): Promise<void> {
  if (typeof navigator !== "undefined" && typeof navigator.locks?.request === "function") {
    await navigator.locks.request(KEY, change);
    return;
  }
  if (typeof window !== "undefined" && window.localStorage) {
    await withFallbackLock(change);
    return;
  }
  change();
}

// Narrow fallback for the rare browser without the Web Locks API (every current
// browser has shipped it since 2022). It is not a true mutex. It narrows the
// read-modify-write to a single synchronous step and reclaims a lock abandoned
// by a crashed tab. Two limits are honest about what it cannot do: if the wait
// window expires while another tab still holds the lock, the change runs anyway
// with no exclusion (a last resort, not a guarantee); and a lock is only treated
// as abandoned once it is older than the wait window, so a crashed tab's lock is
// reclaimable within that window. Kept small on purpose.
const LOCK_KEY = `${KEY}.lock`;
const LOCK_WAIT_MS = 2000;
// Matched to the wait window so a lock left by a crashed tab is reclaimable
// within the time a waiter is willing to wait.
const LOCK_STALE_MS = LOCK_WAIT_MS;
const LOCK_RETRY_MS = 25;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function withFallbackLock(change: () => void): Promise<void> {
  const storage = window.localStorage;
  const token = `${Date.now()}:${Math.random().toString(36).slice(2)}`;
  const deadline = Date.now() + LOCK_WAIT_MS;
  let acquired = false;
  while (!acquired) {
    const holder = storage.getItem(LOCK_KEY);
    if (holder == null) {
      storage.setItem(LOCK_KEY, token);
      acquired = true;
      break;
    }
    const age = Date.now() - Number(holder.split(":")[0]);
    if (!Number.isFinite(age) || age > LOCK_STALE_MS) {
      // The previous holder never released; assume it is gone and take over.
      storage.setItem(LOCK_KEY, token);
      acquired = true;
      break;
    }
    if (Date.now() >= deadline) break;
    await sleep(LOCK_RETRY_MS);
  }
  try {
    change();
  } finally {
    if (acquired && storage.getItem(LOCK_KEY) === token) storage.removeItem(LOCK_KEY);
  }
}

export function saveSession(session: SavedSession): void {
  const storage = window.localStorage;
  const history = readSessions(storage.getItem(KEY));
  if (!history) throw new Error("Saved sessions could not be read.");
  if (!isSession(session)) throw new Error("This session could not be saved.");
  const next = [session, ...history.snapshot.sessions.filter((item) => item.id !== session.id)];
  storage.setItem(KEY, JSON.stringify([...next, ...history.skippedRows]));
  for (const listener of listeners) listener();
}

/** A full browser is the one failure the person can fix: export the passes, then clear them. */
export function isStorageFull(error: unknown): boolean {
  return error instanceof DOMException && /^(QuotaExceededError|NS_ERROR_DOM_QUOTA_REACHED)$/.test(error.name);
}

export function clearSessions(): void {
  window.localStorage.removeItem(KEY);
  readSessions(null);
  for (const listener of listeners) listener();
}

export function getComparableScores(drill: Drill, sessions: SavedSession[]) {
  const scored = sessions.flatMap((session) => {
    if (session.drillId !== drill.id || session.scoringVersion === undefined || session.overall === null) return [];
    const measured = session.dimensions
      .filter(({ id, score }) => score !== null && (drill.weights as Partial<Record<string, number>>)[id])
      .map(({ id }) => id)
      .sort();
    if (measured.length === 0) return [];
    // A pass with words is measured on more than a pass without them.
    const withWords = session.transcript !== "" && !session.transcriptInterrupted;
    const rules = JSON.stringify([session.scoringVersion, session.language, withWords, session.ownWords, ...measured]);
    return [{ createdAt: session.createdAt, overall: session.overall, rules }];
  });
  const [latest, ...older] = scored;
  if (!latest) return null;
  const earlier = older.find((pass) => pass.rules === latest.rules);
  return earlier ? { latest, earlier } : null;
}

/**
 * A stable, portable snapshot of the saved passes. Exporting is how a speaker
 * (or a small study) moves Cadence data out of this browser to check the scores
 * against a listener, which the Method page recommends before trusting a number.
 */
export function sessionsToJSON(sessions: SavedSession[], exportedAt: string): string {
  return JSON.stringify({ app: "cadence", schema: 1, exportedAt, sessions }, null, 2);
}

function isSession(value: unknown): value is SavedSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<SavedSession>;
  return (
    typeof session.id === "string" &&
    session.id.length > 0 &&
    DRILLS.some((drill) => drill.id === session.drillId) &&
    typeof session.createdAt === "string" &&
    Number.isFinite(Date.parse(session.createdAt)) &&
    typeof session.durationMs === "number" &&
    Number.isFinite(session.durationMs) &&
    session.durationMs >= 0 &&
    isScore(session.overall) &&
    typeof session.headline === "string" &&
    typeof session.transcript === "string" &&
    (session.transcriptInterrupted === undefined || typeof session.transcriptInterrupted === "boolean") &&
    (session.scoringVersion === undefined || session.scoringVersion === 2 || session.scoringVersion === SCORING_VERSION) &&
    (session.ownWords === undefined || typeof session.ownWords === "string") &&
    (session.language === undefined || typeof session.language === "string") &&
    Array.isArray(session.dimensions) &&
    session.dimensions.every(isDimension) &&
    new Set(session.dimensions.map(({ id }) => id)).size === session.dimensions.length
  );
}

function isDimension(value: unknown): value is SavedSession["dimensions"][number] {
  if (!value || typeof value !== "object") return false;
  const dimension = value as Partial<SavedSession["dimensions"][number]>;
  return (
    typeof dimension.id === "string" &&
    DIMENSION_IDS.has(dimension.id) &&
    typeof dimension.label === "string" &&
    isScore(dimension.score)
  );
}

function isScore(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && value >= 0 && value <= 100);
}
