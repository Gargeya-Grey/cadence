"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { TranscriptText } from "@/components/transcript-text";
import type { Review } from "@/lib/coach/metrics";
import { drillById } from "@/lib/drills";
import { formatClock, scoreWord } from "@/lib/format";
import { cn } from "@/lib/utils";

export function SessionReview({
  review,
  example,
  saved,
  inputEnded,
  partialTranscript,
  onAgain,
  onNext,
}: {
  review: Review;
  example: boolean;
  saved: boolean;
  inputEnded: boolean;
  partialTranscript: boolean;
  onAgain: () => void;
  onNext: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const drill = drillById(review.drillId);
  const next = drillById(review.nextDrillId);

  return (
    <section className="mt-8 max-w-3xl">
      {example ? (
        <p className="label text-xs tracking-[0.18em] text-muted-foreground uppercase">
          Simulated example — not your voice, and not saved
        </p>
      ) : (
        <p className="label text-xs tracking-[0.18em] text-muted-foreground uppercase">
          {drill.name} · {formatClock(review.durationMs)}
        </p>
      )}
      {partialTranscript && <p role="status" className="mt-3 text-sm">Transcription was interrupted. Only acoustic measurements count for this review.</p>}
      {inputEnded && <p role="status" className="mt-3 text-sm">Microphone input ended. This review covers the part captured.</p>}
      <h2 ref={heading} tabIndex={-1} className="mt-3 font-medium text-3xl leading-snug tracking-tight sm:text-4xl">{review.headline}</h2>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">{review.nextReason}</p>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button type="button" className="h-11 rounded-full px-5" onClick={onAgain}>
          Practice {drill.name} again
        </Button>
        {next.id !== drill.id && <Button type="button" variant="outline" className="h-11 rounded-full px-5" onClick={onNext}>
          Try {next.name}
        </Button>}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {example
          ? "Run it with your own voice when you are ready."
          : saved
            ? "Saved in this browser. Open Progress to see the run beside the others."
            : review.insufficient ? "Too little speech to save this pass." : "This browser could not save the pass. You can still read your review here."}
      </p>

      <details className="mt-8 border-t border-border pt-4">
        <summary className="cursor-pointer font-medium">Measurements and transcript</summary>
        <div className="mt-8 flex items-end gap-4">
          <p className="font-mono text-6xl leading-none tabular-nums">{review.overall ?? "—"}</p>
          <p className="max-w-xs pb-1 text-sm leading-relaxed text-muted-foreground">
            {review.overall == null ? "There was not enough evidence for a drill score." : `Practice score, weighted for ${drill.name}.`}
          </p>
        </div>

        <ul className="mt-8 space-y-5">
          {review.dimensions.map((dimension) => (
            <li key={dimension.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">{dimension.label}</span>
                <span className="text-muted-foreground tabular-nums">
                  {dimension.score ?? "—"} · {scoreWord(dimension.score)}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/10">
                <div
                  className={cn("h-full rounded-full", barTone(dimension.score))}
                  style={{ width: `${dimension.score ?? 0}%` }}
                />
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{dimension.detail}</p>
            </li>
          ))}
        </ul>

        {review.notes.length > 0 ? (
          <div className="mt-10">
            <h3 className="font-serif text-2xl">Notes</h3>
            <ul className="mt-3 space-y-2 text-base leading-relaxed">
              {review.notes.map((note) => (
                <li key={note} className="border-l-2 border-amber/70 pl-3">
                  {note}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {review.transcript ? (
          <div className="mt-10">
            <h3 className="label text-xs tracking-[0.16em] text-muted-foreground uppercase">What was heard</h3>
            <p className="mt-3 text-base leading-relaxed">
              <TranscriptText text={review.transcript} />
            </p>
          </div>
        ) : null}

      </details>
    </section>
  );
}

function barTone(score: number | null): string {
  if (score == null) return "bg-transparent";
  if (score >= 80) return "bg-sage";
  if (score >= 60) return "bg-amber";
  return "bg-clay";
}
