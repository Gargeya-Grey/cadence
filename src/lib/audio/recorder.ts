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
      recorder.onstop = () => resolve(parts.length ? new Blob(parts, { type: recorder.mimeType }) : null);
    });
    recorder.start();
    return {
      finish() {
        if (recorder.state !== "inactive") recorder.stop();
        return done;
      },
    };
  } catch {
    return null;
  }
}
