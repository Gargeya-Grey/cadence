"use client";

import { useEffect, useRef, useState } from "react";
import { MeterWell } from "@/components/meter-well";
import { OwnWordsReview } from "@/components/own-words-review";
import { PassNotices, SessionReview } from "@/components/session-review";
import { TranscriptText } from "@/components/transcript-text";
import { Button } from "@/components/ui/button";
import { useVoiceSession } from "@/hooks/use-voice-session";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PracticeRoom() {
  const session = useVoiceSession();
  const startButton = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const previousPhase = useRef(session.phase);
  const box = useRef<HTMLTextAreaElement>(null);
  /** Words typed before the page's code arrived. React empties the box as it takes over, so read it first. */
  const [early] = useState(() => (typeof document === "undefined" ? "" : document.querySelector<HTMLTextAreaElement>("#own-words")?.value ?? ""));
  const { setOwnWords } = session;
  useEffect(() => {
    if (early) setOwnWords((words) => words || early);
  }, [early, setOwnWords]);
  useEffect(() => {
    if (previousPhase.current !== "ready" && session.phase === "ready") (box.current ?? startButton.current)?.focus();
    // On a phone the passage starts below the introduction. Bring it up to read from.
    if (previousPhase.current !== "live" && session.phase === "live" && window.matchMedia("(max-width: 1023px)").matches) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      card.current?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    }
    previousPhase.current = session.phase;
  }, [session.phase]);

  /** Until the page's code arrives, a tap does nothing. */
  const waking = session.canTranscribe === null;
  const own = session.drill.id === "own";
  /** The words are fixed from the first note until the person asks for new ones, so two takes can be compared. */
  const writing = own && session.phase === "ready" && session.takes.length === 0 && !session.retryNote;
  const [needsText, setNeedsText] = useState(false);
  function begin(withWords?: boolean) {
    if (own && !session.ownWords.trim()) {
      setNeedsText(true);
      box.current?.focus();
      return;
    }
    void session.start(withWords);
  }

  const stand = own ? session.ownWords : session.passage ?? session.prompt;
  const standLabel = own ? "Your words" : session.passage ? "Read aloud" : "Situation";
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

  const drillButtons = (
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Drills">
        {session.drills.filter((item) => !own || item.id !== "own").map((item) => {
          const selected = item.id === session.drill.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              disabled={waking || (session.phase === "live" && !selected)}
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
  );
  const note = (focus: boolean) => session.review && (
        <SessionReview
          review={session.review}
          focus={focus}
          onNewWords={own ? session.newWords : undefined}
          example={session.example}
          saved={session.saved}
          inputEnded={session.inputEnded}
          timedOut={session.timedOut}
          english={session.example || session.wordingFeedback}
          partialTranscript={session.partialTranscript}
          onAgain={() => session.practiceAgain()}
          onNext={session.practiceNext}
        />
  );

  return (
    <div className="mx-auto max-w-6xl px-5 py-5 sm:py-7">
      {(!own || session.phase !== "review") && (
        <div className="max-w-2xl">
          <h1 className="font-medium text-3xl leading-[1.05] tracking-tight sm:text-[2.7rem]">
            {!own ? "Practice one speaking skill at a time."
              : writing ? "What do you need to say?"
                : session.retryNote || session.takes.length > 0 ? "Say it again." : "Say it out loud."}
          </h1>
          {(!own || writing) && (
            <p className="mt-2 max-w-xl text-base leading-relaxed text-muted-foreground">
              {own
                ? "Paste your script, or type the question you expect. Say it, listen back, and change one thing."
                : "Choose a drill and speak for about a minute. Read your coaching note, then try the same passage or prompt again."}
            </p>
          )}
        </div>
      )}

      {!own && drillButtons}

      {session.phase === "review" && session.review ? (
        own ? (
          <OwnWordsReview
            words={session.ownWords}
            targetMs={session.targetMs}
            takes={session.takes}
            heard={!session.review.insufficient}
            notices={<PassNotices review={session.review} inputEnded={session.inputEnded} timedOut={session.timedOut} partialTranscript={session.partialTranscript} />}
            note={note}
          />
        ) : note(true)
      ) : (
        <div className={cn("mt-5 grid items-start gap-5", own && session.phase === "ready" ? "max-w-3xl" : "lg:grid-cols-[minmax(0,1fr)_340px]")}>
          <section>
            <article ref={card} className="rounded-[28px] border border-border bg-paper px-6 py-6 sm:px-7">
              {!own && <><div className="flex items-start justify-between gap-3">
                <div>
                  <p className="label text-xs tracking-[0.18em] text-muted-foreground uppercase">{session.drill.kicker}</p>
                  <h2 className="mt-1 text-base font-medium">{session.drill.name}</h2>
                </div>
                <p className="pt-1 text-right text-sm text-muted-foreground">{session.drill.promise}</p>
              </div>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">{session.drill.instruction}</p></>}
              {session.retryNote && (
                <p className={cn("rounded-xl bg-accent px-4 py-3 text-base leading-relaxed text-accent-foreground", own ? "mb-5" : "mt-5")}>
                  <strong className="font-medium">{session.drill.id === "warmth" ? "Last time:" : "This time:"}</strong> {session.retryNote}
                </p>
              )}
              {writing ? (
                <OwnWordsForm
                  box={box}
                  words={session.ownWords}
                  onWords={(words) => { setNeedsText(false); session.setOwnWords(words); }}
                  targetMs={session.targetMs}
                  onTarget={session.setTargetMs}
                  missing={needsText}
                  waking={waking}
                />
              ) : (
                <>
                  <div className={cn("flex flex-wrap items-baseline justify-between gap-x-4", !own && "mt-5")}>
                    <p className="label text-xs tracking-[0.16em] text-muted-foreground uppercase">{standLabel}</p>
                    {own && session.targetMs != null && (
                      <p className="font-mono text-sm text-muted-foreground tabular-nums">
                        {session.phase === "live" ? `${formatClock(session.live.elapsedMs)} of ` : "Target "}{formatClock(session.targetMs)}
                      </p>
                    )}
                  </div>
                  <p className={cn("reading mt-2 font-serif leading-snug whitespace-pre-line wrap-anywhere",
                    own && session.ownWords.length > 320 ? "text-lg" : "text-[1.45rem] sm:text-[1.7rem]")}>{stand}</p>
                  {own && session.phase === "ready" && (
                    <button
                      type="button"
                      className="mt-5 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground pointer-coarse:min-h-11"
                      onClick={session.newWords}
                    >
                      New words
                    </button>
                  )}
                </>
              )}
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
                        disabled={waking}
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
                          ? `Turn this on for words a minute${own ? " and filler words." : ", filler words, and the script match."}`
                          : comparesScript
                            ? "Diction compares words in English only. In this language you get a note about your voice."
                            : `Words a minute is counted in this language, without a target. Filler words${own ? "" : " and the script match"} are built for English.`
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
                        onClick={() => begin(true)} disabled={session.busy}>
                        Turn on transcription and start
                      </Button>
                      <Button type="button" variant="outline" className="h-11 rounded-full px-5 text-base"
                        onClick={() => begin(false)} disabled={session.busy}>
                        Start without it
                      </Button>
                      {exampleButton("max-lg:hidden")}
                    </>
                  ) : (
                    <>
                      <Button type="button" ref={startButton} className="h-11 rounded-full px-5 text-base"
                        onClick={() => begin()} disabled={session.busy || waking}>
                        {session.busy ? "Opening the microphone…" : "Start microphone"}
                      </Button>
                      {!own && exampleButton("")}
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

          {(!own || session.phase === "live") && <div className="lg:sticky lg:top-4">
            <MeterWell
              live={session.live}
              pinned={session.pinned}
              clockMs={session.live.elapsedMs}
              onPin={session.pinLevel}
              pinEnabled={session.phase === "live" && !session.busy && !session.example}
            />
          </div>}
        </div>
      )}

      {writing && (
        <div className="mt-8 max-w-3xl border-t border-border pt-5">
          <h2 className="text-base font-medium">Or practice one skill</h2>
          {drillButtons}
        </div>
      )}
    </div>
  );
}

const TARGETS = [30, 60, 90, 120, 180, 300];

function OwnWordsForm({ box, words, onWords, targetMs, onTarget, missing, waking }: {
  box: React.Ref<HTMLTextAreaElement>;
  words: string;
  onWords: (words: string) => void;
  targetMs: number | null;
  onTarget: (ms: number | null) => void;
  missing: boolean;
  waking: boolean;
}) {
  return (
    <>
      <label htmlFor="own-words" className="text-sm font-medium">Your script, or the question you expect</label>
      <textarea
        id="own-words"
        ref={box}
        value={words}
        rows={4}
        aria-invalid={missing}
        aria-describedby={missing ? "own-words-missing" : "own-words-kept"}
        onChange={(event) => onWords(event.target.value)}
        placeholder="Tell me about a time you failed."
        className="mt-2 block field-sizing-content max-h-[50vh] min-h-32 w-full resize-y rounded-xl border border-input bg-background px-4 py-3 font-serif text-[1.3rem] leading-snug placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      />
      {missing && (
        <p id="own-words-missing" role="alert" className="mt-2 text-sm text-clay">
          Type the question or paste your script first.
        </p>
      )}
      <label className="mt-3 inline-flex items-center gap-2 text-sm pointer-coarse:min-h-11">
        <span className="text-muted-foreground">Target time</span>
        <select
          value={targetMs ?? ""}
          disabled={waking}
          onChange={(event) => onTarget(event.target.value ? Number(event.target.value) : null)}
          className="rounded-md border border-border bg-paper px-2 py-1 text-sm pointer-coarse:min-h-11"
        >
          <option value="">None</option>
          {TARGETS.map((seconds) => <option key={seconds} value={seconds * 1000}>{formatClock(seconds * 1000)}</option>)}
        </select>
      </label>
      <p id="own-words-kept" className="mt-3 max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
        Your last two takes stay in this page so you can listen back. Cadence does not save or send them, and they are
        gone when you close it. Your words are saved with your review in this browser.
      </p>
    </>
  );
}
