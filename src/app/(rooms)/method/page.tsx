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
        and a half decibels either side of that level. The live line uses the same band.
        If you want a chosen level rather than the one the pass drifted toward, say a sentence and press “Set this as
        my level.” The review asks a different question: did the volume hold? Every syllable moves a voice by six or
        seven decibels, so Cadence looks at a few seconds of speech at a time and compares the louder stretches with
        the quieter ones. Up to five decibels apart counts as even. Of 40 recorded readers, 36 stayed inside that
        when they read normally, and all 40 were noticed when their recordings were made to swell, sink, or jump.
      </Section>

      <Section title="Pauses">
        A pause is a silence of at least four tenths of a second between words. Unrush counts them against the
        sentences in its passage, and no transcript is needed. In every drill, more than twelve seconds without a
        pause is worth a note. When your voice is less than about 22 decibels above the
        room, soft syllables look like pauses, so Cadence says the room was too loud and gives no count.
      </Section>

      <Section title="Pace">
        Pace is words per minute from your first word to your last, pauses included, because that is what a listener
        hears. It needs the transcript. Each drill has a practice range, made for English. In other languages the
        pace is shown and not scored. Choose a pace that fits your listener and situation.
      </Section>

      <Section title="Melody">
        Melody is how far the pitch moves, in semitones, while you are speaking. A flat reading gives the listener
        no place to put the important word. The useful middle is a
        voice that lifts the word that matters and lets the others sit. Pitch is measured on this device. It is not
        a mood detector.
      </Section>

      <Section title="Articulation">
        On the Diction drill, articulation is a comparison between the script and the words the recognizer heard.
        A difference can come from recognition, pronunciation, or a change of wording. Check the transcript
        before choosing a word to practice. The other drills do not score articulation. The Edge meter measures sound energy between two and six kilohertz.
        Microphone placement affects it. Keep the same setup when comparing takes.
      </Section>

      <Section title="Warmth">
        Warmth has no score. A list of kind words cannot tell a caring sentence from a sarcastic one. Cadence shows
        you the first words you said and asks what you would hear if someone said them to you. The answer is yours.
      </Section>

      <Section title="Your words and a second take">
        Bring a script or a question. After the first take, Cadence asks what you expect to hear before it plays,
        so you listen for something. After the next take, you choose the one you would keep first.
        Then Cadence compares one thing only: what the note asked you to change. Nobody speaks the same way twice, so a
        small difference is called no clear change. For volume that means less than four decibels. In tests on 40
        recorded readers, takes of 25 seconds spoken the same way were called different in about 1 of 100 pairs, and
        takes of 12 seconds in about 10 of 100. Longer takes give a better answer. When a take clips,
        sits close to the room noise, or is less than half as long as the other, Cadence says it cannot compare them. The limits for pace, pauses, and
        melody are estimates.
      </Section>

      <Section title="How to practice">
        Bring your own words, or pick one drill. Speak for under a minute. Read the single note before the scores. Do that drill again and
        change only that note. Level is for a voice that wanders. Unrush is for a voice that will not leave a silence.
        Diction is for words whose endings disappear. Warmth is for a hard conversation. Open is for when you want
        the whole picture on your own words.
      </Section>

      <Section title="What this is not">
        Cadence is not a medical evaluation, a lie detector, or a judgment of whether you are a kind person. A
        steady score can still belong to a sentence that should not have been said. A rough score can belong to
        someone telling the truth in a noisy room. Use it to train the instrument. Keep the judgment for yourself.
      </Section>

      <Section title="Where the numbers come from">
        The bands Cadence uses — the green band around your level, the five decibels that count as even, the
        words-per-minute ranges, the length of a pause, and the pitch buckets — are practice heuristics. They are
        chosen so a note is actionable. The volume and pause limits were tested on recordings of 40 people reading
        aloud. None are calibrated against listener judgment, and Cadence has not run a calibration study. The research below is why the meters are worded cautiously, not proof that a number is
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
        Loudness, pitch, and pauses are computed in the browser and are not uploaded by Cadence. When
        you rehearse your own words, your last two takes stay in the memory of the open page so you can listen back.
        Cadence does not save or send them. They are gone when you close or reload the page, choose a drill, or start new words.
        The drills keep no audio. The transcript uses the speech recognizer built into the browser. In Chrome, that recognizer sends audio to
        Google’s speech service. Transcription starts off. Turn it on before a pass to have your words counted. Saved
        sessions — scores, the note, the transcript, and the words you brought — live in local storage on this device. Clear them from
        Progress whenever you want. Cadence does not have an account and does not receive a copy.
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
