"use client";

import { useState, useSyncExternalStore } from "react";
import { TranscriptText } from "@/components/transcript-text";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { drillById } from "@/lib/drills";
import { formatClock, scoreWord } from "@/lib/format";
import { clearSessions, getServerSessions, getSessionsSnapshot, subscribeSessions } from "@/lib/storage";

export function ProgressBoard() {
  const sessions = useSyncExternalStore(subscribeSessions, getSessionsSnapshot, getServerSessions);
  const [confirming, setConfirming] = useState(false);

  if (sessions === null) {
    return <p className="mx-auto max-w-3xl px-5 py-10 text-sm text-muted-foreground">Loading sessions…</p>;
  }

  const recent = sessions.slice(0, 12);

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:py-12">
      <p className="text-[11px] tracking-[0.2em] text-muted-foreground uppercase">Progress</p>
      <h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">What the voice has been doing.</h1>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
        Each saved pass stays in this browser. The first one is a baseline, not a verdict. Compare the note, not
        only the number.
      </p>

      {sessions.length === 0 ? (
        <div className="mt-10 rounded-[28px] border border-dashed border-border bg-paper px-6 py-10">
          <p className="font-serif text-2xl">No sessions yet.</p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Finish a practice pass of a few sentences and it will land here. The example in the practice room is not
            saved.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-8 flex h-28 items-end gap-1.5" aria-hidden="true">
            {recent
              .slice()
              .reverse()
              .map((session) => (
                <div key={session.id} className="flex h-full flex-1 items-end">
                  <div
                    className="w-full rounded-t-md bg-foreground/80"
                    style={{ height: `${Math.max(8, session.overall ?? 8)}%` }}
                  />
                </div>
              ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Latest {recent.length} session scores, oldest to newest.</p>

          <ul className="mt-8 divide-y divide-border">
            {sessions.map((session) => {
              const drill = drillById(session.drillId);
              const when = new Date(session.createdAt).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              });
              return (
                <li key={session.id} className="py-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium">
                      {drill.name}
                      <span className="ml-2 text-sm font-normal text-muted-foreground">{when}</span>
                    </p>
                    <p className="font-serif text-2xl tabular-nums">{session.overall ?? "—"}</p>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {formatClock(session.durationMs)} · {session.headline}
                  </p>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm text-foreground">Scores and transcript</summary>
                    <ul className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                      {session.dimensions.map((dimension) => (
                        <li key={dimension.id} className="rounded-xl bg-paper px-3 py-2">
                          <span className="block text-muted-foreground">{dimension.label}</span>
                          <span className="tabular-nums">
                            {dimension.score ?? "—"} · {scoreWord(dimension.score)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {session.transcript ? (
                      <p className="mt-3 text-sm leading-relaxed">
                        <TranscriptText text={session.transcript} />
                      </p>
                    ) : (
                      <p className="mt-3 text-sm text-muted-foreground">No transcript for this pass.</p>
                    )}
                  </details>
                </li>
              );
            })}
          </ul>

          <Button type="button" variant="outline" className="mt-6 rounded-full" onClick={() => setConfirming(true)}>
            Clear saved sessions
          </Button>
        </>
      )}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear saved sessions?</DialogTitle>
            <DialogDescription>
              This removes every session stored in this browser. It does not change anything else.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
              Keep them
            </Button>
            <Button
              type="button"
              onClick={() => {
                clearSessions();
                setConfirming(false);
              }}
            >
              Clear
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
