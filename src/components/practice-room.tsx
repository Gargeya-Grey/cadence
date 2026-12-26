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
  const card = useRef<HTMLElement>(null);
  const previousPhase = useRef(session.phase);
  useEffect(() => {
    if (previousPhase.current !== "ready" && session.phase === "ready") startButton.current?.focus();
    // On a phone the passage starts below the introduction. Bring it up to read from.
    if (previousPhase.current !== "live" && session.phase === "live" && window.matchMedia("(max-width: 1023px)").matches) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      card.current?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    }
    previousPhase.current = session.phase;
  }, [session.phase]);

  const stand = session.passage ?? session.prompt;
  const standLabel = session.passage ? "Read aloud" : "Situation";
  const comparesScript = session.drill.scoreScript;
  const needsWords = comparesScript || session.drill.id === "warmth";
  const wordsHelp = !comparesScript || session.wordingFeedback;
  /** These drills are about the words, so the choice comes before the pass and not as a refusal after it. */
  const askForWords = needsWords && wordsHelp && !session.transcriptOn && session.canTranscribe !== false;
  const exampleButton = (className: string) => (
    <Button type="button" variant="outline" className={cn("h-11 rounded-full px-5 text-base", className)} onClick={session.startExample} disabled={session.busy}>
      Watch the Level example
    </Button>
  );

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
                "rounded-full border px-3 py-1.5 text-sm transition disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:px-4",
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
          timedOut={session.timedOut}
          english={session.example || session.wordingFeedback}
          partialTranscript={session.partialTranscript}
          onAgain={() => session.practiceAgain()}
          onNext={session.practiceNext}
        />
      ) : (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section>
            <article ref={card} className="rounded-[28px] border border-border bg-paper px-6 py-6 sm:px-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="label text-xs tracking-[0.18em] text-muted-foreground uppercase">{session.drill.kicker}</p>
                  <h2 className="mt-1 text-base font-medium">{session.drill.name}</h2>
                </div>
                <p className="pt-1 text-right text-sm text-muted-foreground">{session.drill.promise}</p>
              </div>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">{session.drill.instruction}</p>
              {session.retryNote && (
                <p className="mt-5 rounded-xl bg-accent px-4 py-3 text-base leading-relaxed text-accent-foreground">
                  <strong className="font-medium">{session.drill.id === "warmth" ? "Last time:" : "This time:"}</strong> {session.retryNote}
                </p>
              )}
              <p className="mt-5 label text-xs tracking-[0.16em] text-muted-foreground uppercase">{standLabel}</p>
              <p className="reading mt-2 font-serif text-[1.45rem] leading-snug sm:text-[1.7rem]">{stand}</p>
              {session.drill.passages.length > 1 ? (
                <button
                  type="button"
                  className="mt-5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-40 pointer-coarse:min-h-11"
                  disabled={session.phase === "live"}
                  onClick={session.nextPassage}
                >
                  Another passage
                </button>
              ) : null}
              {session.drill.prompts.length > 1 ? (
                <button
                  type="button"
                  className="mt-5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-40 pointer-coarse:min-h-11"
                  disabled={session.phase === "live"}
                  onClick={session.nextPrompt}
                >
                  Another prompt
                </button>
              ) : null}
              {session.phase === "ready" && (
                <div className="mt-5 space-y-2 border-t border-border pt-4">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <label className="inline-flex items-center gap-2 text-sm font-medium pointer-coarse:min-h-11">
                      <input type="checkbox" checked={session.transcriptOn} disabled={!session.canTranscribe}
                        aria-describedby="transcript-help" onChange={(event) => session.setTranscriptOn(event.target.checked)} />
                      Transcribe my words
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm pointer-coarse:min-h-11">
                      <span className="text-muted-foreground">Language</span>
                      <select
                        value={session.language}
                        aria-describedby="transcript-help"
                        onChange={(event) => session.changeLanguage(event.target.value)}
                        className="rounded-md border border-border bg-paper px-2 py-1 text-sm pointer-coarse:min-h-11"
                      >
                        {session.languageOptions.map((option) => (
                          <option key={option.code} value={option.code}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p id="transcript-help" className="max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
                    {session.canTranscribe === false
                      ? `This browser cannot write down your words. ${
                          comparesScript ? "Diction gives you a note about your voice instead."
                            : needsWords ? "Warmth asks about the words you remember."
                              : "You still get a note about your voice."}`
                      : `${session.wordingFeedback
                          ? "Turn this on for words a minute, filler words, and the script match."
                          : comparesScript
                            ? "Diction compares words in English only. In this language you get a note about your voice."
                            : "Words a minute is counted in this language, without a target. Filler words and the script match are built for English."
                        } In Chrome, the browser sends the audio to Google to write down your words. The transcript stays with your saved review in this browser.`}
                  </p>
                </div>
              )}
              {askForWords && session.phase === "ready" && <div className="mt-4 lg:hidden">{exampleButton("")}</div>}
              <div className="dock mt-5">
                <p className={cn("text-base font-medium leading-relaxed", session.phase === "live" && "mb-3 min-h-13 lg:min-h-7")} aria-live="polite">
                  {session.phase !== "live" ? "" : session.finishing ? "Writing down your last words…" : session.coach}
                </p>
                {askForWords && session.phase === "ready" && (
                  <p id="words-choice" className="mb-3 max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
                    {session.drill.name} works best with your words. In Chrome, transcription sends the audio to Google.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3 max-lg:gap-2 max-lg:[&>*]:grow">
                  {session.phase === "live" ? (
                    session.finishing ? (
                      <Button type="button" className="h-11 rounded-full px-5 text-base" onClick={session.showReviewNow}>
                        Show my review now
                      </Button>
                    ) : (
                      <Button type="button" className="h-11 rounded-full px-5 text-base" onClick={session.stop}>
                        {session.busy ? "Cancel microphone request" : "Stop and review"}
                      </Button>
                    )
                  ) : askForWords ? (
                    <>
                      <Button type="button" ref={startButton} aria-describedby="words-choice" className="h-auto min-h-11 rounded-full px-5 py-2 text-base whitespace-normal"
                        onClick={() => void session.start(true)} disabled={session.busy}>
                        Turn on transcription and start
                      </Button>
                      <Button type="button" variant="outline" className="h-11 rounded-full px-5 text-base"
                        onClick={() => void session.start(false)} disabled={session.busy}>
                        Start without it
                      </Button>
                      {exampleButton("max-lg:hidden")}
                    </>
                  ) : (
                    <>
                      <Button type="button" ref={startButton} className="h-11 rounded-full px-5 text-base"
                        onClick={() => void session.start()} disabled={session.busy}>
                        {session.busy ? "Opening the microphone…" : "Start microphone"}
                      </Button>
                      {exampleButton("")}
                    </>
                  )}
                </div>
              </div>
            </article>

            {session.phase === "live" && (session.example || session.transcriptOn) && <div className="mt-5">
                <p className="label text-xs tracking-[0.16em] text-muted-foreground uppercase">Heard</p>
              <p className="mt-2 min-h-12 text-base leading-relaxed">
                {session.transcript ? (
                  <TranscriptText text={session.transcript} english={session.example || session.wordingFeedback} />
                ) : (
                  <span className="text-muted-foreground">
                    {session.canTranscribe === false && !session.example
                      ? "This browser cannot write down your words. You still get a note about your voice."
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
              Leave a short silence before your first word.
              <span className="hidden pointer-fine:inline"> Press Escape to end the pass.</span>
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
