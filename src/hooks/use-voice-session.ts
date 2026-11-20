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
import { pickCue } from "@/lib/coach/cues";
import {
  blankLive,
  deriveLive,
  reviewSession,
  type LiveSnapshot,
  type Review,
  type Sample,
  type TimedWord,
} from "@/lib/coach/metrics";
import { tokenize } from "@/lib/coach/text";
import { DRILLS, drillById, type DrillId } from "@/lib/drills";
import { makeExample } from "@/lib/example";
import { spreadWords } from "@/lib/format";
import { median } from "@/lib/audio/signal";
import { saveSession } from "@/lib/storage";

export function useVoiceSession() {
  const [drillId, setDrillId] = useState<DrillId>("level");
  const [passageIndex, setPassageIndex] = useState(0);
  const [promptIndex, setPromptIndex] = useState(0);
  const [phase, setPhase] = useState<"ready" | "live" | "review">("ready");
  const [transcriptOn, setTranscriptOn] = useState(true);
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
  const [coach, setCoach] = useState("When you start, the note you need most will land here.");
  const [review, setReview] = useState<Review | null>(null);
  const [example, setExample] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [saved, setSaved] = useState(false);

  const drill = drillById(drillId);
  const passage = drill.passages.length ? drill.passages[passageIndex % drill.passages.length] : null;
  const prompt = drill.prompts.length ? drill.prompts[promptIndex % drill.prompts.length] : null;
  const script = passage ?? "";

  const samplesRef = useRef<Sample[]>([]);
  const wordsRef = useRef<TimedWord[]>([]);
  const transcriptRef = useRef("");
  const drillRef = useRef(drill);
  const scriptRef = useRef(script);
  const pinnedRef = useRef<number | null>(null);
  const engineRef = useRef<VoiceEngine | null>(null);
  const recognitionRef = useRef<RecognitionHandle | null>(null);
  const exampleTimer = useRef(0);
  const cueRef = useRef<{ id: string; at: number; priority: number } | null>(null);
  const lastUi = useRef(0);
  const stopping = useRef(false);
  const mounted = useRef(true);
  const arming = useRef(false);
  const phaseRef = useRef(phase);
  const exampleRef = useRef(false);
  const finishRef = useRef<(fromExample: boolean) => void>(() => {});

  drillRef.current = drill;
  scriptRef.current = script;
  phaseRef.current = phase;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearInterval(exampleTimer.current);
      engineRef.current?.stop();
      recognitionRef.current?.stop();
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
    pinnedRef.current = null;
    cueRef.current = null;
    lastUi.current = 0;
    stopping.current = false;
    setTranscript("");
    setInterim("");
    setPinned(false);
    setLive(blankLive());
    setReview(null);
    setSaved(false);
  }

  function publish(force = false) {
    if (!mounted.current) return;
    const now = performance.now();
    if (!force && now - lastUi.current < 90) return;
    lastUi.current = now;
    const snapshot = deriveLive({
      samples: samplesRef.current,
      words: wordsRef.current,
      transcript: transcriptRef.current,
      drill: drillRef.current,
      pinnedLevel: pinnedRef.current,
      script: scriptRef.current,
    });
    setLive(snapshot);
    setTranscript(transcriptRef.current);
    if (snapshot.elapsedMs > 6 * 60 * 1000) {
      finish(exampleRef.current);
      return;
    }
    const cue = pickCue(snapshot, drillRef.current.id);
    if (!cue) return;
    const last = cueRef.current;
    if (last) {
      const age = snapshot.elapsedMs - last.at;
      if (last.id === cue.id && age < 7000) return;
      if (cue.priority <= last.priority && age < 4500) return;
    }
    cueRef.current = { id: cue.id, at: snapshot.elapsedMs, priority: cue.priority };
    setCoach(cue.text);
  }

  function appendFinal(text: string) {
    if (stopping.current || phaseRef.current !== "live") return;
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
    stopping.current = true;
    window.clearInterval(exampleTimer.current);
    engineRef.current?.stop();
    engineRef.current = null;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    const result = reviewSession({
      samples: samplesRef.current,
      words: wordsRef.current,
      transcript: transcriptRef.current,
      drill: drillRef.current,
      pinnedLevel: pinnedRef.current,
      script: scriptRef.current,
    });
    if (!fromExample && !result.insufficient) {
      try {
        saveSession({
          id: crypto.randomUUID(),
          drillId: drillRef.current.id,
          createdAt: new Date().toISOString(),
          durationMs: result.durationMs,
          overall: result.overall,
          headline: result.headline,
          transcript: result.transcript,
          dimensions: result.dimensions.map(({ id, label, score }) => ({ id, label, score })),
        });
        setSaved(true);
      } catch {
        setSaved(false);
        setStatus("This pass could not be saved in this browser. The review is still here.");
      }
    } else {
      setSaved(false);
    }
    setReview(result);
    setInterim("");
    setBusy(false);
    setPhase("review");
    phaseRef.current = "review";
  }

  async function start() {
    if (phaseRef.current !== "ready" || arming.current) return;
    arming.current = true;
    setBusy(true);
    setError(null);
    setStatus(null);
    resetBuffers();
    exampleRef.current = false;
    setExample(false);
    setCoach("I'm listening. Start when you are ready, at the volume you want to keep.");
    setPhase("live");
    phaseRef.current = "live";

    const engine = new VoiceEngine();
    engineRef.current = engine;
    try {
      await engine.start((sample) => {
        if (stopping.current) return;
        samplesRef.current.push(sample);
        publish();
      });
    } catch (caught) {
      engine.stop();
      engineRef.current = null;
      setBusy(false);
      setPhase("ready");
      phaseRef.current = "ready";
      setError(micErrorMessage(caught));
      arming.current = false;
      return;
    }
    arming.current = false;

    if (stopping.current || phaseRef.current !== "live" || !mounted.current) {
      engine.stop();
      if (engineRef.current === engine) engineRef.current = null;
      return;
    }
    setBusy(false);

    if (!transcriptOn) {
      setStatus("Transcript is off. Warmth, fillers, and diction matching need the words.");
      return;
    }
    if (!recognitionAvailable()) {
      setStatus("This browser has no speech recognizer. Loudness, rashness, melody, and rhythm still run.");
      return;
    }
    recognitionRef.current = startRecognition({
      onFinal: appendFinal,
      onInterim: (text) => {
        if (!stopping.current) setInterim(text);
      },
      onStatus: setStatus,
    });
  }

  function startExample() {
    if (phaseRef.current === "live" || arming.current) return;
    resetBuffers();
    const run = makeExample();
    setDrillId("level");
    drillRef.current = drillById("level");
    scriptRef.current = drillById("level").passages[0] ?? "";
    exampleRef.current = true;
    setExample(true);
    setError(null);
    setStatus("Recorded example. Your microphone is off.");
    setCoach("This is a recorded example, not your microphone.");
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
    const recent = samplesRef.current.filter((sample) => sample.speaking).slice(-12);
    if (recent.length < 4) {
      setStatus("Speak a full sentence, then set the level.");
      return;
    }
    pinnedRef.current = median(recent.map((sample) => sample.dbfs));
    setPinned(true);
    setStatus("Level set to where you are speaking now.");
    publish(true);
  }

  function chooseDrill(id: DrillId) {
    if (phase === "live") return;
    setDrillId(id);
    setPassageIndex(0);
    setPromptIndex(0);
    if (phase === "review") {
      setPhase("ready");
      setReview(null);
    }
  }

  function practiceAgain() {
    setPhase("ready");
    setReview(null);
    setExample(false);
    exampleRef.current = false;
    setCoach("When you start, the note you need most will land here.");
    setStatus(null);
    setError(null);
  }

  function practiceNext() {
    if (review) setDrillId(review.nextDrillId);
    practiceAgain();
  }

  finishRef.current = finish;

  return {
    drills: DRILLS,
    drill,
    passage,
    prompt,
    passageIndex,
    promptIndex,
    setPassageIndex,
    setPromptIndex,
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
  };
}
