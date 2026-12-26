export type Reference = {
  id: string;
  citation: string;
  link: string;
  why: string;
};

/**
 * Sources that shape how Cadence words its numbers, and the limits it states.
 *
 * Honesty rule for this file: every numeric band Cadence uses (the
 * +/-3.5 dB green band, the 5 dB swing limit, the 0.4 s pause, the 12 s stretch,
 * the per-drill words-per-minute ranges, the semitone melody buckets) is a
 * practice heuristic chosen to make a note actionable. The volume and pause
 * limits were tested on 40 LibriSpeech readers. None of them are calibrated against listener
 * judgment or a normative population, and Cadence has not run a calibration
 * study. The references below justify the *cautious framing* of the meters, not
 * the specific thresholds.
 */
export const REFERENCES: Reference[] = [
  {
    id: "koenecke2020",
    citation:
      "Koenecke, A., Nam, A., Lake, E., Nudell, J., Quartey, M., Mengesha, Z., Toups, C., Rickford, J. R., Jurafsky, D., & Goel, S. (2020). Racial disparities in automated speech recognition. PNAS, 117(14), 7684–7689.",
    link: "https://doi.org/10.1073/pnas.1915768117",
    why:
      "Five commercial speech recognizers showed an average word error rate of 0.35 for Black speakers versus 0.19 for white speakers. This is why Cadence treats a script mismatch as a difference in recognized words, never as a verdict on the speaker, and keeps its acoustic meters independent of transcription.",
  },
  {
    id: "yuan2006",
    citation:
      "Yuan, J., Liberman, M., & Cieri, C. (2006). Towards an integrated understanding of speaking rate in conversation. Proceedings of Interspeech 2006, 541–544.",
    link: "http://itre.cis.upenn.edu/myl/llog/icslp06_final.pdf",
    why:
      "Conversational English rate varies widely with topic, relationship, and speaker, and the figure changes depending on whether pauses are counted. Cadence counts from the first word to the last, pauses included, and its bands are per-drill practice targets, not a single universal speed.",
  },
  {
    id: "jacewicz2010",
    citation:
      "Jacewicz, E., Fox, R. A., & Wei, L. (2010). Between-speaker and within-speaker variation in speech tempo of American English. The Journal of the Acoustical Society of America, 128(2), 839–850.",
    link: "https://doi.org/10.1121/1.3459842",
    why:
      "Articulation rate differs systematically by dialect, age, and gender. A pace that reads as rushed for one speaker is normal for another, so Cadence frames pace as a range to choose from rather than a right answer.",
  },
  {
    id: "hattie2007",
    citation:
      "Hattie, J., & Timperley, H. (2007). The Power of Feedback. Review of Educational Research, 77(1), 81–112.",
    link: "https://doi.org/10.3102/003465430298487",
    why:
      "Feedback works best when it separates an observation about the task from guidance on the next attempt. Cadence follows that split: one measured note, then one thing to change, instead of a wall of scores.",
  },
  {
    id: "mdn-webspeech",
    citation:
      "MDN Web Docs. Web Speech API — SpeechRecognition interface.",
    link: "https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API",
    why:
      "The browser speech recognizer is a service, not a local model. In Chrome it sends audio to Google. Cadence therefore starts transcription off and says so before you enable it.",
  },
];

/**
 * The paired-rehearsal check Cadence recommends before anyone trusts a score as
 * evidence of better speaking. It is written for a person to run with a listener;
 * Cadence provides the export and the protocol, not the verdict.
 */
export const SELF_STUDY_PROTOCOL: string[] = [
  "Pick one drill and one passage. Use the same room, microphone, and distance for both takes.",
  "Record take A with your phone or another recorder — Cadence saves no audio you could hand on. Read your one note. Record take B changing only that note.",
  "Hand both takes to a listener who never sees the scores. Ask which better meets the aim you chose, and why.",
  "Write down any case where the number rose but the listener preferred the first take. Those are the cases that show the meter is wrong for you.",
  "Repeat across a few voices, accents, and rooms before treating any threshold as meaningful for your practice.",
];
