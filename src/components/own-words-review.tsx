"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { TakePlayer } from "@/components/take-player";
import { Button } from "@/components/ui/button";
import { answerTakes, type Choice } from "@/lib/coach/compare";
import { drillById } from "@/lib/drills";
import { formatClock } from "@/lib/format";
import type { Take } from "@/lib/takes";
import { cn } from "@/lib/utils";

const EXPECTATIONS = ["Clear and steady", "Too fast", "Too quiet in places", "Too flat", "I am not sure"];

/**
 * After the first take: say what you expect, listen, then read the note. After
 * a second: choose the take you would keep, then hear what Cadence measured.
 * The person's own judgement always comes first.
 */
export function OwnWordsReview({
  words,
  targetMs,
  takes,
  heard,
  notices,
  note,
}: {
  words: string;
  targetMs: number | null;
  takes: Take[];
  /** False when this pass had too little speech to become a take. */
  heard: boolean;
  /** What happened to the pass itself, such as a lost microphone. */
  notices: ReactNode;
  /** The one note, shown last. */
  note: (focus: boolean) => ReactNode;
}) {
  const [expected, setExpected] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [before, after] = takes.length === 2 ? takes : [null, takes[0]];
  const comparing = heard && before != null && after != null;
  const listening = heard && !comparing && after?.sound != null && !noteOpen;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  const context = (
    <div className="mt-6 max-w-3xl">
      <h1 className="sr-only">Your words</h1>
      <p className="line-clamp-2 wrap-anywhere font-serif text-lg leading-snug">{words}</p>
      {heard && after && targetMs != null && (
        <p className="mt-1 text-sm text-muted-foreground">
          You spoke for {formatClock(after.review.measures.spokenMs)}. You aimed for {formatClock(targetMs)}.
        </p>
      )}
      {notices}
    </div>
  );

  if (comparing) {
    const answer = choice && answerTakes({
      before: before.review.measures,
      after: after.review.measures,
      practising: before.review.practising,
      paceBand: drillById("own").paceBand,
      numbers: [before.number, after.number],
      choice,
    });
    const choices: [Choice, string][] = [["first", `Take ${before.number}`], ["second", `Take ${after.number}`], ["neither", "No difference"]];
    return (
      <>
        {context}
        <section className="mt-6 max-w-3xl">
          <Question ref={heading}>Which take would you keep?</Question>
          <div className="mt-5 space-y-3">
            {takes.map((take) => <TakePlayer key={take.number} take={take} />)}
          </div>
          <Choices label="The take you would keep">
            {choices.map(([id, label]) => (
              <Pick key={id} chosen={choice === id} onClick={() => setChoice(id)}>{label}</Pick>
            ))}
          </Choices>
          <div role="status">
            {answer && (
              <div className="mt-5 rounded-xl bg-accent px-4 py-3 text-base leading-relaxed text-accent-foreground">
                <p><strong className="font-medium">{answer.lead}</strong> {answer.detail}</p>
              </div>
            )}
          </div>
        </section>
        {choice ? note(false) : (
          <p className="mt-5 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            {before.sound && after.sound ? "Listen to both and choose." : "Choose the take that felt better."} Then Cadence tells you what it heard.
          </p>
        )}
      </>
    );
  }

  if (listening) {
    return (
      <>
        {context}
        <section className="mt-6 max-w-3xl">
          <Question ref={heading}>What do you expect to hear?</Question>
          <Choices label="What you expect to hear">
            {EXPECTATIONS.map((label) => (
              <Pick key={label} chosen={expected === label} onClick={() => setExpected(label)}>{label}</Pick>
            ))}
          </Choices>
          {expected && <div className="mt-5"><TakePlayer take={after} autoPlay /></div>}
          <Button type="button" variant={expected ? "default" : "outline"} className="mt-6 h-11 rounded-full px-5 text-base" onClick={() => setNoteOpen(true)}>
            {expected ? "Show my note" : "Skip to my note"}
          </Button>
        </section>
      </>
    );
  }

  return (
    <>
      {context}
      {heard && after && (
        <div className="mt-6 max-w-3xl space-y-3">
          <TakePlayer take={after} />
          {expected && <p className="text-sm text-muted-foreground">You expected: {expected.toLowerCase().replace(/^i /, "I ")}.</p>}
        </div>
      )}
      {note(true)}
    </>
  );
}

function Question({ ref, children }: { ref: React.Ref<HTMLHeadingElement>; children: ReactNode }) {
  return (
    <h2 ref={ref} tabIndex={-1} className="font-medium text-3xl leading-snug tracking-tight focus:outline-none sm:text-4xl">
      {children}
    </h2>
  );
}

function Choices({ label, children }: { label: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className="mt-5 flex flex-wrap gap-2">{children}</div>;
}

function Pick({ chosen, onClick, children }: { chosen: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-full border px-4 text-base transition",
        chosen ? "border-input bg-accent text-accent-foreground" : "border-border bg-paper hover:border-foreground/30",
      )}
    >
      {children}
    </button>
  );
}
