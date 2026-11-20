"use client";

import { MeterWell } from "@/components/meter-well";
import { SessionReview } from "@/components/session-review";
import { TranscriptText } from "@/components/transcript-text";
import { Button } from "@/components/ui/button";
import { useVoiceSession } from "@/hooks/use-voice-session";
import { cn } from "@/lib/utils";

export function PracticeRoom() {
  const session = useVoiceSession();
  const stand = session.passage ?? session.prompt;
  const standLabel = session.passage ? "Read aloud" : "Situation";

  return (
    <div className="mx-auto max-w-6xl px-5 py-5 sm:py-7">
      <div className="max-w-2xl">
        <p className="text-[11px] tracking-[0.2em] text-muted-foreground uppercase">Practice room</p>
        <h1 className="mt-2 font-serif text-4xl leading-[1.05] tracking-tight sm:text-[2.7rem]">
          Say it so the other person can hold it.
        </h1>
        <p className="mt-2 max-w-xl text-base leading-relaxed text-muted-foreground">
          Speak, and Cadence measures loudness, pace, rash jumps, melody, the edges of the words, and whether
          the language makes room for someone else.
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Drills">
        {session.drills.map((item) => {
          const selected = item.id === session.drill.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              disabled={session.phase === "live" && !selected}
              onClick={() => session.chooseDrill(item.id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm transition disabled:opacity-50",
                selected
                  ? "border-foreground bg-foreground text-background"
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
          onAgain={session.practiceAgain}
          onNext={session.practiceNext}
        />
      ) : (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section>
            <article className="rounded-[28px] border border-border bg-paper px-6 py-6 shadow-[0_20px_40px_-30px_rgba(70,45,15,0.55)] sm:px-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">{session.drill.kicker}</p>
                  <h2 className="mt-1 font-serif text-3xl tracking-tight">{session.drill.name}</h2>
                </div>
                <p className="pt-1 text-right text-sm text-muted-foreground">{session.drill.promise}</p>
              </div>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">{session.drill.instruction}</p>
              <p className="mt-5 text-[11px] tracking-[0.16em] text-muted-foreground uppercase">{standLabel}</p>
              <p className="mt-2 font-serif text-[1.45rem] leading-snug sm:text-[1.7rem]">{stand}</p>
              {session.drill.passages.length > 1 ? (
                <button
                  type="button"
                  className="mt-5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-40"
                  disabled={session.phase === "live"}
                  onClick={() => session.setPassageIndex((index) => index + 1)}
                >
                  Another passage
                </button>
              ) : null}
              {session.drill.prompts.length > 1 ? (
                <button
                  type="button"
                  className="mt-5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-40"
                  disabled={session.phase === "live"}
                  onClick={() => session.setPromptIndex((index) => index + 1)}
                >
                  Another prompt
                </button>
              ) : null}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                {session.phase === "live" ? (
                  <Button type="button" className="h-11 rounded-full px-5 text-base" onClick={session.stop}>
                    Stop and review
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      className="h-11 rounded-full px-5 text-base"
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
                      Watch an example
                    </Button>
                  </>
                )}
              </div>
            </article>

            <p className="mt-4 font-serif text-xl leading-snug sm:text-2xl" aria-live="polite">
              {session.coach}
            </p>

            <div className="mt-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Heard</p>
                <button
                  type="button"
                  role="switch"
                  aria-checked={session.transcriptOn}
                  disabled={session.phase === "live"}
                  onClick={() => session.setTranscriptOn((value) => !value)}
                  className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
                >
                  Transcript {session.transcriptOn ? "on" : "off"}
                </button>
              </div>
              <p className="mt-2 min-h-12 text-base leading-relaxed">
                {session.transcript ? (
                  <TranscriptText text={session.transcript} />
                ) : (
                  <span className="text-muted-foreground">
                    {session.canTranscribe === false
                      ? "This browser has no speech recognizer. The meters still hear loudness, rashness, and melody."
                      : "Words land here when the recognizer catches them."}
                  </span>
                )}
                {session.interim ? <span className="text-muted-foreground"> {session.interim}</span> : null}
              </p>
            </div>

            {session.error ? (
              <p role="alert" className="mt-3 max-w-xl text-sm leading-relaxed text-clay">
                {session.error}
              </p>
            ) : null}
            {session.status && !session.error ? (
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">{session.status}</p>
            ) : null}
            <p className="mt-4 max-w-xl text-xs leading-relaxed text-muted-foreground">
              Loudness, pitch, rashness, and rhythm stay on this device. Transcript, fillers, and warmth use your
              browser’s speech recognizer. In Chrome, that recognizer sends audio to Google. Cadence does not upload
              or store your voice. Leave a short silence before the first word so the room level can be heard. Escape
              stops the pass.
            </p>
          </section>

          <div className="lg:sticky lg:top-4">
            <MeterWell
              live={session.live}
              pinned={session.pinned}
              clockMs={session.live.elapsedMs}
              onPin={session.pinLevel}
              pinEnabled={session.phase === "live" && !session.example}
            />
          </div>
        </div>
      )}
    </div>
  );
}
