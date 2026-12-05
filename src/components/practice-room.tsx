"use client";

import { useEffect, useRef } from "react";
import { MeterWell } from "@/components/meter-well";
import { SessionReview } from "@/components/session-review";
import { TranscriptText } from "@/components/transcript-text";
import { Button } from "@/components/ui/button";
import { useVoiceSession } from "@/hooks/use-voice-session";
import { cn } from "@/lib/utils";

export function PracticeRoom() {
  const session = useVoiceSession();
  const startButton = useRef<HTMLButtonElement>(null);
  const previousPhase = useRef(session.phase);
  useEffect(() => {
    if (previousPhase.current !== "ready" && session.phase === "ready") startButton.current?.focus();
    previousPhase.current = session.phase;
  }, [session.phase]);

  const stand = session.passage ?? session.prompt;
  const standLabel = session.passage ? "Read aloud" : "Situation";

  return (
    <div className="mx-auto max-w-6xl px-5 py-5 sm:py-7">
      <div className="max-w-2xl">
        <h1 className="font-medium text-3xl leading-[1.05] tracking-tight sm:text-[2.7rem]">
          Practice one speaking skill at a time.
        </h1>
        <p className="mt-2 max-w-xl text-base leading-relaxed text-muted-foreground">
          Choose a drill and speak for about a minute. Read your coaching note, then try the same passage or prompt again.
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Drills">
        {session.drills.map((item) => {
          const selected = item.id === session.drill.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              disabled={session.phase === "live" && !selected}
              onClick={() => session.chooseDrill(item.id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm transition disabled:opacity-50",
                selected
                  ? "border-input bg-accent text-accent-foreground"
                  : "border-border bg-paper/80 hover:border-foreground/30",
              )}
            >
              {item.name}
            </button>
          );
        })}
      </div>

      {session.phase === "review" && session.review ? (
        <SessionReview
          review={session.review}
          example={session.example}
          saved={session.saved}
          inputEnded={session.inputEnded}
          partialTranscript={session.partialTranscript}
          onAgain={() => session.practiceAgain()}
          onNext={session.practiceNext}
        />
      ) : (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section>
            <article className="rounded-[28px] border border-border bg-paper px-6 py-6 sm:px-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="label text-xs tracking-[0.18em] text-muted-foreground uppercase">{session.drill.kicker}</p>
                  <h2 className="mt-1 text-base font-medium">{session.drill.name}</h2>
                </div>
                <p className="pt-1 text-right text-sm text-muted-foreground">{session.drill.promise}</p>
              </div>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">{session.drill.instruction}</p>
              <p className="mt-5 label text-xs tracking-[0.16em] text-muted-foreground uppercase">{standLabel}</p>
              <p className="reading mt-2 font-serif text-[1.45rem] leading-snug sm:text-[1.7rem]">{stand}</p>
              {session.drill.passages.length > 1 ? (
                <button
                  type="button"
                  className="mt-5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-40"
                  disabled={session.phase === "live"}
                  onClick={session.nextPassage}
                >
                  Another passage
                </button>
              ) : null}
              {session.drill.prompts.length > 1 ? (
                <button
                  type="button"
                  className="mt-5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-40"
                  disabled={session.phase === "live"}
                  onClick={session.nextPrompt}
                >
                  Another prompt
                </button>
              ) : null}
              {session.phase === "ready" && (
                <div className="mt-5 space-y-2 border-t border-border pt-4">
                  {session.retryNote && <p className="text-sm"><strong>This time:</strong> {session.retryNote}</p>}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <label className="inline-flex items-center gap-2 text-sm font-medium">
                      <input type="checkbox" checked={session.transcriptOn} disabled={!session.canTranscribe}
                        aria-describedby="transcript-help" onChange={(event) => session.setTranscriptOn(event.target.checked)} />
                      Transcribe my words
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm">
                      <span className="text-muted-foreground">Language</span>
                      <select
                        value={session.language}
                        aria-describedby="transcript-help"
                        onChange={(event) => session.changeLanguage(event.target.value)}
                        className="rounded-md border border-border bg-paper px-2 py-1 text-sm"
                      >
                        {session.languageOptions.map((option) => (
                          <option key={option.code} value={option.code}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p id="transcript-help" className="max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
                    {session.canTranscribe === false ? "Transcription is unavailable in this browser. You can still practice with the acoustic meters."
                      : session.wordingFeedback
                        ? "Enable for word pace, script matching, and wording feedback. Your browser may send audio to its speech service. The transcript stays with your saved review in this browser."
                        : "Word pace and the acoustic meters work in this language. Wording feedback — warmth, fillers, and script match — is built for English, so it stays off for this language."}
                  </p>
                </div>
              )}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {session.phase === "live" ? (
                  <Button type="button" className="h-11 rounded-full px-5 text-base" onClick={session.stop}>
                    {session.busy ? "Cancel microphone request" : "Stop and review"}
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      className="h-11 rounded-full px-5 text-base"
                      ref={startButton}
                      onClick={() => void session.start()}
                      disabled={session.busy}
                    >
                      {session.busy ? "Opening the microphone…" : "Start microphone"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 rounded-full px-5 text-base"
                      onClick={session.startExample}
                      disabled={session.busy}
                    >
                      Watch the Level example
                    </Button>
                  </>
                )}
              </div>
            </article>

            <p className="mt-4 text-base font-medium leading-relaxed" aria-live="polite">
              {session.phase === "live" ? session.coach : ""}
            </p>

            {session.phase === "live" && (session.example || session.transcriptOn) && <div className="mt-5">
                <p className="label text-xs tracking-[0.16em] text-muted-foreground uppercase">Heard</p>
              <p className="mt-2 min-h-12 text-base leading-relaxed">
                {session.transcript ? (
                  <TranscriptText text={session.transcript} />
                ) : (
                  <span className="text-muted-foreground">
                    {session.canTranscribe === false && !session.example
                      ? "This browser has no speech recognizer. The meters still hear loudness, rashness, and melody."
                      : "Words land here when the recognizer catches them."}
                  </span>
                )}
                {session.interim ? <span className="text-muted-foreground"> {session.interim}</span> : null}
              </p>
            </div>}

            {session.error ? (
              <p role="alert" className="mt-3 max-w-xl text-sm leading-relaxed text-clay">
                {session.error}
              </p>
            ) : null}
            {session.status && !session.error ? (
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">{session.status}</p>
            ) : null}
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Leave a short silence before your first word. Press Escape to end the pass.
            </p>
          </section>

          <div className="lg:sticky lg:top-4">
            <MeterWell
              live={session.live}
              pinned={session.pinned}
              clockMs={session.live.elapsedMs}
              onPin={session.pinLevel}
              pinEnabled={session.phase === "live" && !session.busy && !session.example}
            />
          </div>
        </div>
      )}
    </div>
  );
}
