export type RecognitionHandle = {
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
}): RecognitionHandle | null {
  const Ctor = getCtor();
  if (!Ctor) return null;

  const session = new Ctor();
  session.continuous = true;
  session.interimResults = true;
  session.lang = "en-US";

  let live = true;
  let restarts = 0;
  let lastRestart = 0;

  session.onresult = (event) => {
    let interim = "";
    let finals = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const piece = event.results[i][0]?.transcript ?? "";
      if (event.results[i].isFinal) finals += `${piece} `;
      else interim += piece;
    }
    if (finals.trim()) handlers.onFinal(finals);
    handlers.onInterim(interim);
  };

  session.onerror = (event) => {
    if (event.error === "aborted" || event.error === "no-speech") return;
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      live = false;
      handlers.onStatus("Transcription is blocked in this browser. Loudness, pace, and melody still run.");
      return;
    }
    if (event.error === "network") {
      handlers.onStatus("The transcript service did not answer. Acoustic coaching is still running.");
    }
  };

  session.onend = () => {
    if (!live) return;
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
    }
  };

  try {
    session.start();
  } catch {
    handlers.onStatus("Transcription could not start. Acoustic coaching is still running.");
    return null;
  }

  return {
    stop() {
      live = false;
      try {
        session.onend = null;
        session.abort();
      } catch {
        try {
          session.stop();
        } catch {
          /* already stopped */
        }
      }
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
