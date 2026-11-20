import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Method — Cadence",
  description: "How Cadence listens, what each score means, and what it refuses to pretend.",
};

export default function MethodPage() {
  return (
    <article className="mx-auto max-w-2xl px-5 py-8 sm:py-12">
      <p className="text-[11px] tracking-[0.2em] text-muted-foreground uppercase">Method</p>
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
        that included your silences. Clear conversation usually lives around 130 to 160 words a minute. Faster than
        that and the listener is chasing you. Slower, and the phrase stalls. If this browser cannot transcribe, pace
        is estimated from the rhythm of the voice and labeled as an estimate.
      </Section>

      <Section title="Melody">
        Melody is how far the pitch moves, in semitones, while you are speaking. A flat reading gives the listener
        no place to put the important word. A scattered one moves without a destination. The useful middle is a
        voice that lifts the word that matters and lets the others sit. Pitch is measured on this device. It is not
        a mood detector.
      </Section>

      <Section title="Articulation">
        On the Diction drill, articulation is a comparison between the script and the words the recognizer heard.
        Stopping halfway through a clean reading is not treated as a failure to finish the page. Missing the middle
        of a word is. On the other drills, the Edge number is consonant energy — the brightness of the sound between
        two and six kilohertz. It is colored by the microphone, so use it to compare takes on the same mic, not as a
        grade of your mouth across days.
      </Section>

      <Section title="Warmth">
        Warmth is read from the words, not from a guess about your character. Acknowledgement, a real question, and
        language that includes the other person raise it. Blame frames — “you always,” “you should have,”
        “obviously” — lower it. It needs a few sentences before it will score. Empathy as a feeling cannot be
        measured from a microphone. The choice of language can.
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

      <Section title="Privacy">
        Loudness, pitch, rashness, and rhythm are computed in the browser and are not uploaded by Cadence. The
        transcript uses the speech recognizer built into the browser. In Chrome, that recognizer sends audio to
        Google’s speech service. You can turn Transcript off before a pass and keep the acoustic coaching. Saved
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
