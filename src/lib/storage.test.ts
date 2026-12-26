import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { drillById } from "./drills";
import {
  clearSessions,
  getComparableScores,
  getSessionsSnapshot,
  isStorageFull,
  saveSession,
  writeHistory,
  withFallbackLock,
  sessionsToJSON,
  type SavedSession,
} from "./storage";

const key = "cadence.sessions.v1";
const existing: SavedSession = {
  id: "existing",
  drillId: "open",
  createdAt: "2026-11-22T10:00:00.000Z",
  durationMs: 7800,
  overall: 84,
  headline: "Repeat the same pace.",
  transcript: "An earlier pass, saved with a transcript.",
  dimensions: [
    { id: "loudness", label: "Loudness", score: 84 },
    { id: "pace", label: "Pace", score: null },
  ],
};

describe("browser practice history", () => {
  let raw: string | null;
  let blocked: "read" | "write" | "clear" | null;
  const storage = {
    getItem(name: string) {
      assert.equal(name, key);
      if (blocked === "read") throw new DOMException("Storage is blocked", "SecurityError");
      return raw;
    },
    setItem(name: string, value: string) {
      assert.equal(name, key);
      if (blocked === "write") throw new DOMException("Storage is full", "QuotaExceededError");
      raw = value;
    },
    removeItem(name: string) {
      assert.equal(name, key);
      if (blocked === "clear") throw new DOMException("Storage is blocked", "SecurityError");
      raw = null;
    },
  };

  beforeEach(() => {
    raw = null;
    blocked = null;
    Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage } });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  it("shows usable version-one passes and skips invalid stored rows", () => {
    raw = JSON.stringify([
      existing,
      { ...existing, id: "unknown-drill", drillId: "unknown" },
      { ...existing, id: "bad-date", createdAt: "invalid" },
      { ...existing, id: "bad-duration", durationMs: -1 },
      { ...existing, id: "bad-overall", overall: 101 },
      { ...existing, id: "bad-headline", headline: {} },
      { ...existing, id: "bad-transcript", transcript: [] },
      { ...existing, id: "bad-dimensions", dimensions: [null] },
      { ...existing, id: "bad-score", dimensions: [{ id: "pace", label: "Pace", score: "84" }] },
    ]);
    assert.deepEqual(getSessionsSnapshot(), { status: "ready", sessions: [existing], skipped: 8 });
  });

  it("distinguishes empty, unreadable, and unavailable history", () => {
    assert.deepEqual(getSessionsSnapshot(), { status: "ready", sessions: [], skipped: 0 });
    raw = "broken history";
    assert.deepEqual(getSessionsSnapshot(), { status: "unreadable" });
    assert.throws(() => saveSession(existing));
    assert.equal(raw, "broken history");
    blocked = "read";
    assert.deepEqual(getSessionsSnapshot(), { status: "unavailable" });
    assert.throws(() => saveSession(existing));
    assert.equal(raw, "broken history");
  });

  it("preserves rows from an unknown scoring version when appending a new pass", () => {
    const future = { ...existing, id: "future", scoringVersion: 4, futureNote: "keep this" };
    raw = JSON.stringify([future, existing]);
    const next: SavedSession = { ...existing, id: "new", scoringVersion: 2 };
    saveSession(next);
    const stored = JSON.parse(raw) as { id: string }[];
    assert.deepEqual(stored.find((row) => row.id === "future"), future);
    assert.deepEqual(getSessionsSnapshot(), { status: "ready", sessions: [next, existing], skipped: 1 });
  });

  it("retains existing passes when saving or clearing fails and reflects a successful retry", () => {
    raw = JSON.stringify([existing]);
    const earlier = getSessionsSnapshot();
    const next: SavedSession = {
      ...existing,
      id: "new",
      createdAt: "2026-11-22T10:01:00.000Z",
      scoringVersion: 2,
      transcript: "",
    };
    blocked = "write";
    assert.throws(() => saveSession(next), { name: "QuotaExceededError" });
    assert.strictEqual(getSessionsSnapshot(), earlier);
    blocked = null;
    saveSession(next);
    assert.deepEqual(getSessionsSnapshot(), { status: "ready", sessions: [next, existing], skipped: 0 });
    blocked = "clear";
    assert.throws(() => clearSessions(), { name: "SecurityError" });
    assert.deepEqual(getSessionsSnapshot(), { status: "ready", sessions: [next, existing], skipped: 0 });
    blocked = null;
    clearSessions();
    assert.deepEqual(getSessionsSnapshot(), { status: "ready", sessions: [], skipped: 0 });
  });

  it("compares scores only within a drill with the same scoring rules and measured dimensions", () => {
    const latest: SavedSession = {
      ...existing,
      id: "latest",
      createdAt: "2026-11-22T10:06:00.000Z",
      overall: 90,
      scoringVersion: 2,
    };
    const earlier: SavedSession = {
      ...latest,
      id: "earlier",
      createdAt: "2026-11-22T10:01:00.000Z",
      overall: 79,
    };
    const different = [
      latest,
      { ...latest, id: "other-drill", drillId: "level" } satisfies SavedSession,
      { ...latest, id: "unscored", overall: null },
      {
        ...latest,
        id: "more-evidence",
        dimensions: [latest.dimensions[0], { id: "pace", label: "Pace", score: 90 }],
      } satisfies SavedSession,
      existing,
    ];
    assert.equal(getComparableScores(drillById("open"), different), null);
    const comparison = getComparableScores(drillById("open"), [...different, earlier]);
    assert.equal(comparison?.earlier.overall, 79);
    assert.equal(comparison.latest.overall, 90);
  });

  it("keeps every pass, also the forty-first", () => {
    for (let i = 0; i < 45; i++) {
      saveSession({ ...existing, id: `pass-${i}`, createdAt: new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString() });
    }
    const history = getSessionsSnapshot();
    assert.equal(history.status === "ready" && history.sessions.length, 45);
    assert.equal(history.status === "ready" && history.sessions.at(-1)?.id, "pass-0");
  });

  it("tells a full browser from any other failure", () => {
    assert.equal(isStorageFull(new DOMException("full", "QuotaExceededError")), true);
    assert.equal(isStorageFull(new DOMException("blocked", "SecurityError")), false);
    assert.equal(isStorageFull(new Error("QuotaExceededError")), false);
  });

  it("opens passes saved with the scores that are gone", () => {
    const old: SavedSession = {
      ...existing,
      scoringVersion: 2,
      dimensions: [{ id: "control", label: "Control", score: 12 }, { id: "warmth", label: "Warmth", score: 42 }],
    };
    raw = JSON.stringify([old]);
    assert.deepEqual(getSessionsSnapshot(), { status: "ready", sessions: [old], skipped: 0 });
  });

  it("does not compare across versions, languages, or a pass with words and one without", () => {
    const latest: SavedSession = {
      ...existing, id: "latest", createdAt: "2026-12-26T10:00:00.000Z", scoringVersion: 3, language: "en-US",
    };
    const older = { ...latest, id: "older", createdAt: "2026-12-25T10:00:00.000Z", overall: 70 };
    const open = drillById("open");
    assert.equal(getComparableScores(open, [latest, { ...older, scoringVersion: 2 }]), null);
    assert.equal(getComparableScores(open, [latest, { ...older, language: "de-DE" }]), null);
    assert.equal(getComparableScores(open, [latest, { ...older, transcript: "" }]), null);
    assert.equal(getComparableScores(open, [latest, { ...older, transcriptInterrupted: true }]), null);
    assert.equal(getComparableScores(open, [latest, older])?.earlier.overall, 70);
  });

  it("exports the saved passes as a portable, versioned snapshot", () => {
    raw = JSON.stringify([existing]);
    const sessions = getSessionsSnapshot();
    assert.ok(sessions && sessions.status === "ready");
    if (!sessions || sessions.status !== "ready") return;
    const parsed = JSON.parse(sessionsToJSON(sessions.sessions, "2026-12-05T00:00:00.000Z")) as {
      app: string;
      schema: number;
      exportedAt: string;
      sessions: SavedSession[];
    };
    assert.equal(parsed.app, "cadence");
    assert.equal(parsed.schema, 1);
    assert.equal(parsed.exportedAt, "2026-12-05T00:00:00.000Z");
    assert.deepEqual(parsed.sessions, [existing]);
  });
});

describe("writeHistory lock fallback", () => {
  const lockKey = "cadence.sessions.v1.lock";
  let store: Map<string, string>;

  function memoryStorage() {
    return {
      getItem: (name: string) => (store.has(name) ? store.get(name)! : null),
      setItem: (name: string, value: string) => void store.set(name, value),
      removeItem: (name: string) => void store.delete(name),
    };
  }

  beforeEach(() => {
    store = new Map();
    Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: memoryStorage() } });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  it("acquires the lock, runs the change, and releases the lock", async () => {
    let ran = false;
    await withFallbackLock(() => {
      ran = true;
    });
    assert.equal(ran, true);
    assert.equal(store.has(lockKey), false, "lock must be released after the change");
  });

  it("steals a lock abandoned by a tab that crashed mid-write", async () => {
    store.set(lockKey, `${Date.now() - 60_000}:stale`);
    let ran = false;
    await withFallbackLock(() => {
      ran = true;
    });
    assert.equal(ran, true);
    assert.equal(store.has(lockKey), false, "a reclaimed lock is released too");
  });

  it("releases the lock even when the change throws", async () => {
    await assert.rejects(
      withFallbackLock(() => {
        throw new Error("quota");
      }),
      /quota/,
    );
    assert.equal(store.has(lockKey), false);
  });

  it("routes writeHistory through the fallback when Web Locks are unavailable", async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} });
    let ran = false;
    await writeHistory(() => {
      ran = true;
    });
    assert.equal(ran, true);
    assert.equal(store.has(lockKey), false);
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else Reflect.deleteProperty(globalThis, "navigator");
  });
});
