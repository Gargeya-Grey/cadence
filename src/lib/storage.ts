import type { DrillId } from "./drills";
import type { DimensionScore } from "./coach/metrics";

export type SavedSession = {
  id: string;
  drillId: DrillId;
  createdAt: string;
  durationMs: number;
  overall: number | null;
  headline: string;
  transcript: string;
  dimensions: Pick<DimensionScore, "id" | "label" | "score">[];
};

const KEY = "cadence.sessions.v1";
const EMPTY: SavedSession[] = [];
const listeners = new Set<() => void>();
let version = 0;
let cachedVersion = -1;
let cached: SavedSession[] = EMPTY;

export function subscribeSessions(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key && event.key !== KEY) return;
    touch();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getSessionsSnapshot(): SavedSession[] | null {
  if (cachedVersion === version) return cached;
  cachedVersion = version;
  const loaded = loadSessions();
  cached = loaded.length === 0 ? EMPTY : loaded;
  return cached;
}

export function getServerSessions(): SavedSession[] | null {
  return null;
}

export function loadSessions(): SavedSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSession);
  } catch {
    return [];
  }
}

export function saveSession(session: SavedSession): void {
  const next = [session, ...loadSessions().filter((item) => item.id !== session.id)].slice(0, 40);
  window.localStorage.setItem(KEY, JSON.stringify(next));
  touch();
}

export function clearSessions(): void {
  window.localStorage.removeItem(KEY);
  touch();
}

function touch(): void {
  version += 1;
  for (const listener of listeners) listener();
}

function isSession(value: unknown): value is SavedSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<SavedSession>;
  return typeof session.id === "string" && typeof session.drillId === "string" && typeof session.createdAt === "string";
}
