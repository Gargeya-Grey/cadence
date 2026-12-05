import type { Metadata } from "next";
import { REFERENCES, SELF_STUDY_PROTOCOL } from "@/lib/coach/references";

export const metadata: Metadata = {
  title: "Method — Cadence",
  description: "How Cadence listens, what each score means, and what it refuses to pretend.",
};

export default function MethodPage() {
  return (
    <article className="mx-auto max-w-[75ch] px-5 py-8 sm:py-12">
      <p className="label text-xs tracking-[0.2em] text-muted-foreground uppercase">Method</p>
      <h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">What the room is actually hearing.</h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">
        Cadence is a practice instrument, not a diagnosis. It turns the voice into a few measurements you can change
        on the next sentence. The numbers are there so the note can be specific.
      </p>

      <Section title="Loudness">
        The meter is not an absolute grade of “too loud for life.” Microphones differ. Cadence finds the level you
        are actually using, then shows how far each moment sits from it, in decibels. The green band is about three
        and a half decibels either side of that level. Inside it, a listener does not have to lean in or lean back.
        If you want a chosen level rather than the one the pass drifted toward, say a sentence and press “Set this as
        my level.”
      </Section>

      <Section title="Rashness">
        A rash delivery is a sudden jump in loudness after the phrase has already started. The onset of a sentence
        is not counted. What is counted is an attack: the voice leaping more than about seven decibels once you were
        already speaking. Smooth means those jumps are absent. Edgy means one showed up. Rash means they are the
        habit. Control, on the review, is the same idea scored so that higher is steadier.
      </Section>

      <Section title="Pace">
        When the transcript is on, pace is words per minute of time you were actually speaking, not the clock time
        that included your silences. Each drill has a practice range. Choose a pace that fits your listener and situation. If this browser cannot transcribe, pace
        is estimated from rhythm. That estimate does not count toward a word-pace score.
      </Section>

      <Section title="Melody">
        Melody is how far the pitch moves, in semitones, while you are speaking. A flat reading gives the listener
        no place to put the important word. A scattered one moves without a destination. The useful middle is a
        voice that lifts the word that matters and lets the others sit. Pitch is measured on this device. It is not
        a mood detector.
      </Section>

      <Section title="Articulation">
        On the Diction drill, articulation is a comparison between the script and the words the recognizer heard.
        A difference can come from recognition, pronunciation, or a change of wording. Check the transcript
        before choosing a word to practice. The Edge meter measures sound energy between two and six kilohertz.
        Microphone placement affects it. Keep the same setup when comparing takes.
      </Section>

      <Section title="Warmth">
        Cadence looks for English wording patterns such as acknowledgements, questions, and blame phrases.
        It can miss context, quotations, and unfamiliar phrasing. Read the transcript and decide whether
        the suggestion fits what you meant and whom you were addressing.
      </Section>

      <Section title="How to practice">
        Pick one drill. Speak for under a minute. Read the single note, not all six scores. Do that drill again and
        change only that note. Level is for a voice that jumps. Unrush is for a voice that will not leave a silence.
        Diction is for words whose endings disappear. Warmth is for a hard conversation. Open is for when you want
        the whole picture on your own words.
      </Section>

      <Section title="What this is not">
        Cadence is not a medical evaluation, a lie detector, or a judgment of whether you are a kind person. A
        steady score can still belong to a sentence that should not have been said. A rough score can belong to
        someone telling the truth in a noisy room. Use it to train the instrument. Keep the judgment for yourself.
      </Section>

      <Section title="Where the numbers come from">
        The bands Cadence uses — the decibel jump that counts as rash, the pocket around your level, the
        words-per-minute ranges, the pitch buckets, and the warmth word lists — are practice heuristics. They are
        chosen so a note is actionable. They are not calibrated against listener judgment, and Cadence has not run
        a calibration study. The research below is why the meters are worded cautiously, not proof that a number is
        a truth about you.
      </Section>

      <ul className="mt-4 space-y-4">
        {REFERENCES.map((reference) => (
          <li key={reference.id} className="border-l-2 border-border pl-4">
            <p className="text-sm leading-relaxed">
              <a href={reference.link} className="underline underline-offset-2 hover:text-foreground" target="_blank" rel="noreferrer noopener">
                {reference.citation}
              </a>
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{reference.why}</p>
          </li>
        ))}
      </ul>

      <Section title="How to check us">
        Do not take a score as evidence that you spoke better. Run a paired rehearsal and let a listener decide:
      </Section>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-base leading-relaxed">
        {SELF_STUDY_PROTOCOL.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>

      <Section title="Privacy">
        Loudness, pitch, rashness, and rhythm are computed in the browser and are not uploaded by Cadence. The
        transcript uses the speech recognizer built into the browser. In Chrome, that recognizer sends audio to
        Google’s speech service. Transcription starts off. Enable it before a pass for English wording feedback. Saved
        sessions — scores, the note, and the transcript — live in local storage on this device. Clear them from
        Progress whenever you want. Cadence does not have an account and does not keep a copy.
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: string }) {
  return (
    <section className="mt-9">
      <h2 className="font-serif text-2xl tracking-tight">{title}</h2>
      <p className="mt-2 text-base leading-relaxed">{children}</p>
    </section>
  );
}
