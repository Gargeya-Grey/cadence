/** A take kept in memory so the person can hear it. It is never stored or sent. */
export type Recording = { finish: () => Promise<Blob | null> };

/** Null when this browser cannot record. The pass goes on without a take to play. */
export function recordStream(stream: MediaStream): Recording | null {
  if (typeof MediaRecorder === "undefined") return null;
  try {
    const recorder = new MediaRecorder(stream);
    const parts: Blob[] = [];
    const done = new Promise<Blob | null>((resolve) => {
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) parts.push(event.data);
      };
      // An unplugged microphone also ends here, with the part that was heard.
      // Safari can leave the recorder without a type, and then plays only what its parts name.
      const close = () => resolve(parts.length ? new Blob(parts, { type: recorder.mimeType || parts[0].type }) : null);
      recorder.onstop = close;
      recorder.onerror = close;
    });
    recorder.start();
    return {
      finish() {
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch {
          // Losing the playback must not cost the person the pass, or leave the microphone open.
          return Promise.resolve(null);
        }
        return done;
      },
    };
  } catch {
    return null;
  }
}
