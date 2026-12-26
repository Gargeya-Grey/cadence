"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { TranscriptText } from "@/components/transcript-text";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DRILLS } from "@/lib/drills";
import { formatClock, scoreWord } from "@/lib/format";
import { languageSupportsWording } from "@/lib/settings";
import {
  clearSessions,
  writeHistory,
  getComparableScores,
  getServerSessions,
  getSessionsSnapshot,
  subscribeSessions,
  sessionsToJSON,
  SCORING_VERSION,
  type SavedSession,
} from "@/lib/storage";

export function ProgressBoard() {
  const history = useSyncExternalStore(subscribeSessions, getSessionsSnapshot, getServerSessions);
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const clearButton = useRef<HTMLButtonElement>(null);
  const sessions = history?.status === "ready" ? history.sessions : [];
  const skipped = history?.status === "ready" ? history.skipped : 0;
  const unreadable = history?.status === "unreadable";
  const canClear = sessions.length > 0 || skipped > 0 || unreadable;

  function changeConfirmation(open: boolean) {
    if (clearing) return;
    setClearError(false);
    setConfirming(open);
  }

  async function confirmClear() {
    setClearing(true);
    setClearError(false);
    try {
      await writeHistory(clearSessions);
      setConfirming(false);
    } catch {
      setClearError(true);
    } finally {
      setClearing(false);
    }
  }

  function exportSessions() {
    const blob = new Blob([sessionsToJSON(sessions, new Date().toISOString())], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `cadence-sessions-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // Revoke on the next tick; revoking synchronously can cancel the download
    // in some Safari and Firefox versions.
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:py-12">
      <h1 ref={heading} tabIndex={-1} className="font-serif text-4xl tracking-tight sm:text-5xl">
        Practice history
      </h1>
      <p className="mt-3 max-w-[70ch] text-base leading-relaxed text-muted-foreground">
        Saved passes stay in this browser. Cadence compares scores from the same drill and language when both
        passes used the same scoring rules and measurements. Your own words are compared only with the same words.
      </p>

      {sessions.length > 0 && (
        <div className="mt-4">
          <Button type="button" variant="outline" onClick={exportSessions}>
            Export as JSON
          </Button>
          <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
            Take your passes out of this browser to check the scores against a listener, the way the
            {" "}
            <Link href="/method" className="underline underline-offset-2 hover:text-foreground">Method</Link> page suggests.
          </p>
        </div>
      )}

      {history === null && <p className="mt-6 text-muted-foreground">Loading saved sessions…</p>}
      <div role="status">
        {history?.status === "unavailable" && (
          <p className="mt-6 text-clay">
            Cadence cannot open or save practice history. Allow site storage in this browser, then reload.
          </p>
        )}
        {unreadable && (
          <p className="mt-6 text-clay">
            Cadence cannot read saved history. To save new passes, clear the stored sessions below.
          </p>
        )}
        {skipped > 0 && (
          <p className="mt-6 text-clay">
            Cadence could not read {skipped === 1 ? "one saved session" : `${skipped} saved sessions`}. Your browser
            still holds those entries.
          </p>
        )}
      </div>

      {history?.status === "ready" && sessions.length === 0 && skipped === 0 && (
        <div className="mt-10 rounded-xl border border-dashed border-border bg-paper px-6 py-8">
          <p className="text-lg font-medium">No sessions yet.</p>
          <p className="mt-2 text-muted-foreground">
            Finish a practice pass of a few sentences to start your history.
          </p>
        </div>
      )}

      {DRILLS.map((drill) => {
        const passes = sessions.filter((session) => session.drillId === drill.id);
        if (passes.length === 0) return null;
        const comparison = getComparableScores(drill, passes);
        return (
          <section key={drill.id} className="mt-8 border-t border-border pt-4">
            <h2 className="flex flex-wrap items-baseline gap-x-3 text-lg font-medium">
              {drill.name}
              <span className="text-sm font-normal text-muted-foreground">
                {passes.length} {passes.length === 1 ? "pass" : "passes"}
              </span>
            </h2>
            {comparison && (
              <p className="mt-2 text-muted-foreground">
                The latest comparable scores were <span className="font-mono">{comparison.earlier.overall}</span> on{" "}
                <SessionTime createdAt={comparison.earlier.createdAt} /> and{" "}
                <span className="font-mono">{comparison.latest.overall}</span> on{" "}
                <SessionTime createdAt={comparison.latest.createdAt} />.
              </p>
            )}
            <ol className="divide-y divide-border" role="list">
              {passes.map((pass) => <SessionRow key={pass.id} session={pass} />)}
            </ol>
          </section>
        );
      })}

      <Dialog open={confirming} onOpenChange={changeConfirmation}>
        {canClear && (
          <DialogTrigger render={<Button ref={clearButton} type="button" variant="outline" className="mt-6" />}>
            Clear saved sessions
          </DialogTrigger>
        )}
        <DialogContent finalFocus={() => clearButton.current ?? heading.current ?? true}>
          <DialogHeader>
            <DialogTitle>Clear saved sessions?</DialogTitle>
            <DialogDescription>This removes every practice pass from this browser, with its words and transcript.</DialogDescription>
          </DialogHeader>
          <div role="status">
            {clearError && (
              <p className="text-clay">Cadence could not clear the sessions. Allow site storage and try again.</p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={clearing} onClick={() => changeConfirmation(false)}>
              Keep them
            </Button>
            <Button type="button" disabled={clearing} onClick={confirmClear}>{clearing ? "Clearing?" : "Clear"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SessionRow({ session }: { session: SavedSession }) {
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <SessionTime createdAt={session.createdAt} />
        <p className="text-sm">
          {session.overall === null ? "No overall score" : (
            <>
              {session.scoringVersion === SCORING_VERSION ? "Overall" : "Earlier scoring"}{" "}
              <span className="font-mono text-base">{session.overall}</span> / 100
            </>
          )}
        </p>
      </div>
      {session.ownWords && <p className="mt-1 line-clamp-2 wrap-anywhere">{session.ownWords}</p>}
      <p className="mt-1 wrap-anywhere text-muted-foreground">
        <span className="font-mono">{formatClock(session.durationMs)}</span> · {session.headline}
      </p>
      <details className="mt-2">
        <summary className="w-fit cursor-pointer py-2 text-sm">Scores and transcript</summary>
        <ul className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3" role="list">
          {session.dimensions.map((dimension) => (
            <li key={dimension.id} className="wrap-anywhere border-t border-border py-2">
              <span className="block text-muted-foreground">{dimension.label}</span>
              {dimension.score !== null && <><span className="font-mono">{dimension.score}</span> · </>}
              {scoreWord(dimension.score)}
            </li>
          ))}
        </ul>
        {session.transcriptInterrupted && <p className="mt-2 text-sm">Transcription was interrupted. Only acoustic measurements counted.</p>}
        {session.transcript ? (
          <p className="mt-3 wrap-anywhere text-sm leading-relaxed">
            <TranscriptText
              text={session.transcript}
              english={session.language === undefined || languageSupportsWording(session.language)}
            />
          </p>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No transcript was saved for this pass.</p>
        )}
      </details>
    </li>
  );
}

function SessionTime({ createdAt }: { createdAt: string }) {
  const label = new Date(createdAt).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return <time dateTime={createdAt} className="font-mono text-sm text-muted-foreground">{label}</time>;
}
