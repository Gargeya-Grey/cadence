"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { TranscriptText } from "@/components/transcript-text";
import Link from "next/link";
import type { SaveResult } from "@/hooks/use-voice-session";
import type { Review } from "@/lib/coach/metrics";
import { drillById } from "@/lib/drills";
import { formatClock, scoreWord } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What happened to the pass itself. The person needs this before anything else. */
export function PassNotices({ review, inputEnded, timedOut, partialTranscript, wordsFirst = false }: {
  review: Review;
  inputEnded: boolean;
  timedOut: boolean;
  partialTranscript: boolean;
  wordsFirst?: boolean;
}) {
  return (
    <>
      {partialTranscript && <p role="status" className="mt-3 text-sm">{wordsFirst
        ? "Transcription was interrupted. Some of your words may be missing here."
        : "Transcription was interrupted. Only acoustic measurements count for this review."}</p>}
      {inputEnded && <p role="status" className="mt-3 text-sm">Microphone input ended. This review covers the part captured.</p>}
      {timedOut && <p role="status" className="mt-3 text-sm">This pass ended by itself at six minutes, the longest Cadence listens at one time.</p>}
      {review.unheardMs > 1000 && !review.insufficient && (
        <p role="status" className="mt-3 text-sm">
          The browser delivered no sound for about {Math.round(review.unheardMs / 1000)} seconds. This review covers the rest.
        </p>
      )}
    </>
  );
}

export function SessionReview({
  review,
  example,
  saved,
  inputEnded,
  timedOut,
  english,
  partialTranscript,
  focus = true,
  onAgain,
  onNext,
  onNewWords,
}: {
  review: Review;
  example: boolean;
  saved: SaveResult;
  inputEnded: boolean;
  /** The pass reached the longest Cadence listens for. */
  timedOut: boolean;
  english: boolean;
  partialTranscript: boolean;
  onAgain: () => void;
  onNext: () => void;
  /** Only for the person's own words. */
  onNewWords?: () => void;
  /** False when the note opens below something the person is reading. */
  focus?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focus) heading.current?.focus(); }, [focus]);
  const drill = drillById(review.drillId);
  const next = drillById(review.nextDrillId);

  const transcript = review.transcript ? (
    <>
      <h3 className="label text-xs tracking-[0.16em] text-muted-foreground uppercase">What was heard</h3>
      <p className="mt-3 text-base leading-relaxed">
        <TranscriptText text={review.transcript} english={english} />
      </p>
    </>
  ) : null;
  /** Warmth is about the person's own words, so they are in view without a click. */
  const wordsFirst = drill.id === "warmth";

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
      {!onNewWords && (
        <PassNotices review={review} inputEnded={inputEnded} timedOut={timedOut} partialTranscript={partialTranscript} wordsFirst={wordsFirst} />
      )}
      <h2 ref={heading} tabIndex={-1} className="mt-3 font-medium text-3xl leading-snug tracking-tight sm:text-4xl">{review.headline}</h2>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">{review.nextReason}</p>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button type="button" className="h-11 rounded-full px-5" onClick={onAgain}>
          {onNewWords ? "Say it again" : `Practice ${drill.name} again`}
        </Button>
        {onNewWords && <Button type="button" variant="outline" className="h-11 rounded-full px-5" onClick={onNewWords}>
          New words
        </Button>}
        {next.id !== drill.id && <Button type="button" variant="outline" className="h-11 rounded-full px-5" onClick={onNext}>
          Try {next.name}
        </Button>}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {example
          ? "Run it with your own voice when you are ready."
          : saved === "saved"
            ? "Saved in this browser. Open Progress to see the run beside the others."
            : saved === "full"
              ? <>This browser’s storage is full, so this pass was not saved. <Link href="/progress" className="underline underline-offset-2">Export your passes</Link>, then clear them to make room.</>
              : review.insufficient ? "Too little speech to save this pass." : "This browser could not save the pass. You can still read your review here."}
      </p>

      {wordsFirst && transcript && <div className="mt-8">{transcript}</div>}

      <details className="mt-8 border-t border-border pt-4">
        <summary className="cursor-pointer font-medium pointer-coarse:py-2.5">{wordsFirst ? "Measurements" : "Measurements and transcript"}</summary>
        <div className="mt-8 flex items-end gap-4">
          <p className="font-mono text-6xl leading-none tabular-nums">{review.overall ?? "—"}</p>
          <p className="max-w-xs pb-1 text-sm leading-relaxed text-muted-foreground">
            {wordsFirst
              ? "Warmth has no score. No number can tell you how your words land."
              : review.overall == null ? "This pass has no score. The note above says why." : `Practice score, weighted for ${drill.name}.`}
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

        {transcript && !wordsFirst && <div className="mt-10">{transcript}</div>}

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
