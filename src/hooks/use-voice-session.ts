"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { VoiceEngine, micErrorMessage } from "@/lib/audio/engine";
import {
  recognitionAvailable,
  recognitionServerSnapshot,
  recognitionSnapshot,
  startRecognition,
  subscribeRecognition,
  type RecognitionHandle,
} from "@/lib/audio/recognition";
import { PASS_LIMIT_MS, pickCue, QUIET, stepCue } from "@/lib/coach/cues";
import {
  blankLive,
  currentLevel,
  deriveLive,
  reviewSession,
  type LiveSnapshot,
  type Practising,
  type Review,
  type Sample,
  type TimedWord,
} from "@/lib/coach/metrics";
import { tokenize } from "@/lib/coach/text";
import { DRILLS, drillById, type DrillId } from "@/lib/drills";
import { makeExample } from "@/lib/example";
import { spreadWords } from "@/lib/format";
import { keepTake, outlineOf, type Take } from "@/lib/takes";
import { isStorageFull, saveSession, SCORING_VERSION, writeHistory } from "@/lib/storage";
import {
  LANGUAGES,
  languageSupportsWording,
  setLanguage as persistLanguage,
  getLanguageSnapshot,
  getServerLanguageSnapshot,
  subscribeLanguage,
} from "@/lib/settings";

/** A take that is slow to arrive must not hold back the review. */
const SOUND_WAIT_MS = 800;

const READY_LINE = "Leave a short silence, then begin your first sentence.";

export type SaveResult = "saved" | "full" | "failed" | null;

export function useVoiceSession() {
  const [drillId, setDrillId] = useState<DrillId>("own");
  const [ownWords, setOwnWords] = useState("");
  const [targetMs, setTargetMs] = useState<number | null>(null);
  const [takes, setTakes] = useState<Take[]>([]);
  const [passageIndex, setPassageIndex] = useState(0);
  const [promptIndex, setPromptIndex] = useState(0);
  const [phase, setPhase] = useState<"ready" | "live" | "review">("ready");
  const [transcriptOn, setTranscriptOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const canTranscribe = useSyncExternalStore(
    subscribeRecognition,
    recognitionSnapshot,
    recognitionServerSnapshot,
  );
  const [live, setLive] = useState<LiveSnapshot>(blankLive());
  const [interim, setInterim] = useState("");
  const [transcript, setTranscript] = useState("");
  const [coach, setCoach] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [example, setExample] = useState(false);
  const [inputEnded, setInputEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [saved, setSaved] = useState<SaveResult>(null);
  const [finishing, setFinishing] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const language = useSyncExternalStore(subscribeLanguage, getLanguageSnapshot, getServerLanguageSnapshot);

  const drill = drillById(drillId);
  const passage = drill.passages.length ? drill.passages[passageIndex % drill.passages.length] : null;
  const prompt = drill.prompts.length ? drill.prompts[promptIndex % drill.prompts.length] : null;
  const script = passage ?? "";

  const samplesRef = useRef<Sample[]>([]);
  const wordsRef = useRef<TimedWord[]>([]);
  const transcriptRef = useRef("");
  const transcriptInterrupted = useRef(false);
  const soundRef = useRef<Promise<Blob | null> | null>(null);
  const drillRef = useRef(drill);
  const scriptRef = useRef(script);
  const pinnedRef = useRef<number | null>(null);
  const engineRef = useRef<VoiceEngine | null>(null);
  const recognitionRef = useRef<RecognitionHandle | null>(null);
  const exampleTimer = useRef(0);
  const cueRef = useRef(QUIET);
  const lastUi = useRef(0);
  const stopping = useRef(false);
  const mounted = useRef(true);
  const generation = useRef(0);
  const arming = useRef(false);
  const languageRef = useRef(language);
  const transcriptionRef = useRef<"on" | "off" | "unavailable">("off");
  /** The one note, kept in view for the whole next try. */
  const [retryNote, setRetryNote] = useState<{ text: string; practising: Practising | null } | null>(null);
  const retryNoteRef = useRef(retryNote);
  const phaseRef = useRef(phase);
  const exampleRef = useRef(false);
  const finishRef = useRef<(fromExample: boolean) => void>(() => {});

  drillRef.current = drill;
  scriptRef.current = script;
  phaseRef.current = phase;
  languageRef.current = language;
  retryNoteRef.current = retryNote;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current += 1;
      window.clearInterval(exampleTimer.current);
      engineRef.current?.stop();
      recognitionRef.current?.stop();
      engineRef.current = null;
      recognitionRef.current = null;
      arming.current = false;
      if (phaseRef.current === "live") {
        // Next can retain route state while its effects are disconnected.
        phaseRef.current = "ready";
        exampleRef.current = false;
        resetBuffers();
        setBusy(false);
        setFinishing(false);
        setExample(false);
        setPhase("ready");
        setStatus("The previous pass ended when you left the practice room.");
      }
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && phaseRef.current === "live") finishRef.current(exampleRef.current);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function resetBuffers() {
    samplesRef.current = [];
    wordsRef.current = [];
    transcriptRef.current = "";
    transcriptInterrupted.current = false;
    soundRef.current = null;
    pinnedRef.current = null;
    cueRef.current = QUIET;
    lastUi.current = 0;
    stopping.current = false;
    setTranscript("");
    setInterim("");
    setPinned(false);
    setLive(blankLive());
    setReview(null);
    setSaved(null);
    setInputEnded(false);
    setFinishing(false);
    setTimedOut(false);
  }

  function currentPass() {
    return {
      samples: samplesRef.current,
      words: wordsRef.current,
      transcript: transcriptRef.current,
      transcriptInterrupted: transcriptInterrupted.current,
      drill: drillRef.current,
      pinnedLevel: pinnedRef.current,
      script: scriptRef.current,
      transcription: transcriptionRef.current,
      english: exampleRef.current || languageSupportsWording(languageRef.current),
    };
  }

  function publish(force = false) {
    if (!mounted.current) return;
    const now = performance.now();
    if (!force && now - lastUi.current < 90) return;
    lastUi.current = now;
    const snapshot = deriveLive(currentPass());
    setLive(snapshot);
    setTranscript(transcriptRef.current);
    if (snapshot.elapsedMs >= PASS_LIMIT_MS) {
      setTimedOut(true);
      finish(exampleRef.current);
      return;
    }
    const cue = pickCue(snapshot, drillRef.current, retryNoteRef.current?.practising);
    cueRef.current = stepCue(cueRef.current, cue, snapshot.elapsedMs);
    setCoach(cueRef.current.showing?.text ?? (snapshot.speechMs < 400 ? READY_LINE : ""));
  }

  function appendFinal(text: string) {
    if (!mounted.current || phaseRef.current !== "live") return;
    const tokens = tokenize(text);
    if (tokens.length === 0) return;
    const at = samplesRef.current[samplesRef.current.length - 1]?.t ?? 0;
    const speechStart = samplesRef.current.find((sample) => sample.speaking)?.t ?? 0;
    wordsRef.current.push(...spreadWords(tokens, wordsRef.current, at, speechStart));
    transcriptRef.current = `${transcriptRef.current} ${text}`.replace(/\s+/g, " ").trim();
    setTranscript(transcriptRef.current);
  }

  function finish(fromExample: boolean) {
    if (stopping.current) return;
    if (arming.current) {
      arming.current = false;
      engineRef.current?.stop();
      engineRef.current = null;
      setBusy(false);
      setPhase("ready");
      phaseRef.current = "ready";
      setStatus("Microphone request canceled. Start again when you are ready.");
      return;
    }
    stopping.current = true;
    window.clearInterval(exampleTimer.current);
    engineRef.current?.stop();
    soundRef.current = engineRef.current?.sound() ?? null;
    engineRef.current = null;
    const recognizer = recognitionRef.current;
    if (recognizer) {
      setCoach("");
      setFinishing(true);
      recognizer.finish(() => {
        if (!mounted.current || recognitionRef.current !== recognizer) return;
        recognitionRef.current = null;
        showReview(fromExample);
      });
    } else {
      showReview(fromExample);
    }
  }

  async function showReview(fromExample: boolean) {
    const passGeneration = generation.current;
    const result = reviewSession(currentPass());
    const interrupted = transcriptInterrupted.current;
    const own = drillRef.current.id === "own";
    const outline = own ? outlineOf(samplesRef.current) : [];
    const recorded = soundRef.current;
    soundRef.current = null;
    let sound: Blob | null = null;
    if (own && !result.insufficient) {
      const late = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), SOUND_WAIT_MS));
      sound = await Promise.race([recorded, late]);
      if (!mounted.current || passGeneration !== generation.current) return;
    }
    if (!fromExample && !result.insufficient) {
      try {
        await writeHistory(() => saveSession({
          id: crypto.randomUUID(),
          scoringVersion: SCORING_VERSION,
          language: languageRef.current,
          transcriptInterrupted: interrupted,
          drillId: result.drillId,
          ...(own && { ownWords: ownWords.trim() }),
          createdAt: new Date().toISOString(),
          durationMs: result.durationMs,
          overall: result.overall,
          headline: result.headline,
          transcript: result.transcript,
          dimensions: result.dimensions.map(({ id, label, score }) => ({ id, label, score })),
        }));
        if (!mounted.current || passGeneration !== generation.current) return;
        setSaved("saved");
      } catch (caught) {
        if (!mounted.current || passGeneration !== generation.current) return;
        setSaved(isStorageFull(caught) ? "full" : "failed");
      }
    }
    if (!mounted.current || passGeneration !== generation.current) return;
    if (own && !result.insufficient) setTakes((kept) => keepTake(kept, { sound, review: result, outline }));
    setReview(result);
    setInterim("");
    setBusy(false);
    setFinishing(false);
    setPhase("review");
    phaseRef.current = "review";
  }

  async function start(withWords = transcriptOn) {
    if (phaseRef.current !== "ready" || arming.current) return;
    setTranscriptOn(withWords);
    transcriptionRef.current = !recognitionAvailable() ? "unavailable" : withWords ? "on" : "off";
    arming.current = true;
    setBusy(true);
    setError(null);
    setStatus(null);
    resetBuffers();
    exampleRef.current = false;
    setExample(false);
    setCoach("Waiting for microphone access.");
    setPhase("live");
    phaseRef.current = "live";

    const engine = new VoiceEngine();
    engineRef.current = engine;
    try {
      await engine.start((sample) => {
        if (stopping.current || engineRef.current !== engine) return;
        samplesRef.current.push(sample);
        publish();
      }, () => {
        if (!mounted.current || engineRef.current !== engine) return;
        if (arming.current) {
          finish(false);
          setError("Microphone input ended. Reconnect it and start again.");
        } else {
          setInputEnded(true);
          finish(false);
        }
      }, drillRef.current.id === "own");
    } catch (caught) {
      engine.stop();
      if (!mounted.current || engineRef.current !== engine) return;
      engineRef.current = null;
      setBusy(false);
      setPhase("ready");
      phaseRef.current = "ready";
      setError(micErrorMessage(caught));
      arming.current = false;
      return;
    }
    if (!mounted.current || engineRef.current !== engine) {
      engine.stop();
      return;
    }
    arming.current = false;

    if (stopping.current || phaseRef.current !== "live" || !mounted.current) {
      engine.stop();
      if (engineRef.current === engine) engineRef.current = null;
      return;
    }
    setBusy(false);

    setCoach(READY_LINE);
    if (!withWords) return;
    if (!recognitionAvailable()) {
      setStatus("This browser has no speech recognizer. You still get a note about your voice.");
      return;
    }
    recognitionRef.current = startRecognition({
      onFinal: appendFinal,
      onInterim: (text) => {
        if (!stopping.current) setInterim(text);
      },
      onStatus: (message) => {
        transcriptInterrupted.current = true;
        setInterim("");
        setStatus(message);
      },
    }, languageRef.current);
  }

  function changeLanguage(code: string) {
    persistLanguage(code);
  }

  function startExample() {
    if (phaseRef.current === "live" || arming.current) return;
    resetBuffers();
    const run = makeExample();
    setRetryNote(null);
    setDrillId("level");
    drillRef.current = drillById("level");
    scriptRef.current = drillById("level").passages[0] ?? "";
    exampleRef.current = true;
    setExample(true);
    setError(null);
    setStatus("Simulated example. Your microphone is off.");
    setCoach("");
    setPhase("live");
    phaseRef.current = "live";

    const originalWords = run.transcript.split(/\s+/);
    let index = 0;
    exampleTimer.current = window.setInterval(() => {
      const sample = run.samples[index];
      if (!sample) {
        finish(true);
        return;
      }
      samplesRef.current.push(sample);
      const due = run.words.filter((word) => word.t <= sample.t);
      wordsRef.current = due;
      transcriptRef.current = originalWords.slice(0, due.length).join(" ");
      index += 1;
      publish();
    }, 42);
  }

  function stop() {
    finish(exampleRef.current);
  }

  function pinLevel() {
    const level = currentLevel(samplesRef.current);
    if (level == null) {
      setStatus("Speak a full sentence, then set the level.");
      return;
    }
    pinnedRef.current = level;
    setPinned(true);
    setStatus("Level set to where you are speaking now.");
    publish(true);
  }

  function chooseDrill(id: DrillId) {
    if (phase === "live") return;
    setDrillId(id);
    setPassageIndex(0);
    setPromptIndex(0);
    setTakes([]);
    practiceAgain(false);
  }

  function practiceAgain(keepNote = true) {
    // A pass with too little speech has no note of its own, and the last one still holds.
    if (!keepNote || !review?.insufficient) {
      setRetryNote(keepNote && !example && review?.carriedNote
        ? { text: review.carriedNote, practising: review.practising }
        : null);
    }
    resetBuffers();
    setPhase("ready");
    setReview(null);
    setExample(false);
    exampleRef.current = false;
    setCoach("");
    setStatus(null);
    setError(null);
  }

  function practiceNext() {
    if (review) setDrillId(review.nextDrillId);
    practiceAgain(false);
  }

  /** Other words are another rehearsal: the takes and the note belong to the old ones. */
  function newWords() {
    setOwnWords("");
    setTargetMs(null);
    setTakes([]);
    practiceAgain(false);
  }

  finishRef.current = finish;

  return {
    partialTranscript: transcriptInterrupted.current,
    retryNote: retryNote?.text ?? null,
    inputEnded,
    timedOut,
    finishing,
    showReviewNow() { recognitionRef.current?.finishNow(); },
    drills: DRILLS,
    ownWords,
    setOwnWords,
    targetMs,
    setTargetMs,
    takes,
    newWords,
    drill,
    passage,
    prompt,
    nextPassage() { setRetryNote(null); setPassageIndex(index => index + 1); },
    nextPrompt() { setRetryNote(null); setPromptIndex(index => index + 1); },
    phase,
    transcriptOn,
    setTranscriptOn,
    error,
    status,
    canTranscribe,
    live,
    interim,
    transcript,
    coach,
    review,
    example,
    busy,
    pinned,
    saved,
    start,
    startExample,
    stop,
    pinLevel,
    chooseDrill,
    practiceAgain,
    practiceNext,
    language,
    changeLanguage,
    languageOptions: LANGUAGES,
    wordingFeedback: languageSupportsWording(language),
  };
}
