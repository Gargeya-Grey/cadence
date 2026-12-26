/** A slow speech service gets this long to write down the last words. */
const LAST_WORDS_MS = 6000;

export type RecognitionHandle = {
  /** Stops listening and waits for the last words. Always completes, late or not. */
  finish: (onComplete: () => void) => void;
  /** Stops waiting for them. Words still being worked out are kept as they are. */
  finishNow: () => void;
  stop: () => void;
};

type RecognitionCtor = new () => RecognitionSession;

type RecognitionSession = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type RecognitionResultEvent = Event & {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

type RecognitionErrorEvent = Event & { error: string };

export function recognitionAvailable(): boolean {
  return getCtor() != null;
}

export function subscribeRecognition(onStoreChange: () => void): () => void {
  void onStoreChange;
  return () => {};
}

export function recognitionSnapshot(): boolean | null {
  return recognitionAvailable();
}

export function recognitionServerSnapshot(): boolean | null {
  return null;
}

export function startRecognition(handlers: {
  onFinal: (text: string) => void;
  onInterim: (text: string) => void;
  onStatus: (message: string | null) => void;
}, language = "en-US"): RecognitionHandle | null {
  const Ctor = getCtor();
  if (!Ctor) return null;

  let session: RecognitionSession;
  try {
    session = new Ctor();
  } catch {
    handlers.onStatus("Transcription is unavailable. Acoustic coaching is still running.");
    return null;
  }
  session.continuous = true;
  session.interimResults = true;
  session.lang = language;

  let live = true;
  let restarts = 0;
  let lastRestart = 0;
  /** Words the service has heard and not settled yet. */
  let unfinished = "";
  let stopped = false;
  let complete = () => {};

  session.onresult = (event) => {
    if (!live) return;
    let interim = "";
    let finals = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const piece = event.results[i][0]?.transcript ?? "";
      if (event.results[i].isFinal) finals += `${piece} `;
      else interim += piece;
    }
    unfinished = interim;
    if (finals.trim()) handlers.onFinal(finals);
    handlers.onInterim(interim);
  };

  function keepUnfinished() {
    const words = unfinished;
    unfinished = "";
    if (words.trim()) handlers.onFinal(words);
    if (words) handlers.onInterim("");
  }

  session.onerror = (event) => {
    if (!live || event.error === "no-speech") return;
    // After Stop there is nothing left to interrupt. The words so far are the transcript.
    if (stopped) return complete();
    keepUnfinished();
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      live = false;
      handlers.onStatus("Transcription is blocked in this browser. Loudness, pace, and melody still run.");
      return;
    }
    live = false;
    handlers.onStatus("Transcription was interrupted. Acoustic coaching is still running.");
  };

  session.onend = () => {
    if (!live) return;
    keepUnfinished();
    const now = performance.now();
    if (now - lastRestart < 400) restarts += 1;
    else restarts = 0;
    lastRestart = now;
    if (restarts > 4) {
      live = false;
      handlers.onStatus("Transcription stopped. Acoustic coaching is still running.");
      return;
    }
    try {
      session.start();
    } catch {
      live = false;
      handlers.onStatus("Transcription stopped. Acoustic coaching is still running.");
    }
  };

  try {
    session.start();
  } catch {
    handlers.onStatus("Transcription could not start. Acoustic coaching is still running.");
    return null;
  }

  let deadline = 0;
  function abort() {
    live = false;
    window.clearTimeout(deadline);
    session.onend = null;
    try {
      session.abort();
    } catch {
      // Some engines already ended after a permission or network error.
    }
  }

  return {
    stop: abort,
    finish(onComplete) {
      stopped = true;
      let done = false;
      complete = () => {
        if (done) return;
        done = true;
        if (live) keepUnfinished();
        abort();
        onComplete();
      };
      if (!live) return complete();
      session.onend = complete;
      deadline = window.setTimeout(complete, LAST_WORDS_MS);
      try {
        session.stop();
      } catch {
        complete();
      }
    },
    finishNow() {
      complete();
    },
  };
}

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}
