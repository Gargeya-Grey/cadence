import { createGate, type GateState } from "./signal";
import { analyzeFrame, pitchFactorFor } from "./frame";
import { recordStream, type Recording } from "./recorder";
import type { Sample } from "../coach/metrics";

const TICK_MS = 50;

/**
 * Ticks from the audio thread. Chrome slows a page's timers to one a second when
 * another tab is in front, and a pass then misses most of the voice.
 */
const TICKER = `registerProcessor("cadence-ticker", class extends AudioWorkletProcessor {
  constructor() { super(); this.left = 0; }
  process(inputs, outputs) {
    this.left -= outputs[0][0].length;
    if (this.left <= 0) { this.left += sampleRate * ${TICK_MS / 1000}; this.port.postMessage(0); }
    return true;
  }
});`;

export class VoiceEngine {
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private timer = 0;
  private gate: GateState = createGate();
  private lastAt = 0;
  private startedAt = 0;
  private stopped = false;
  private recording: Recording | null = null;

  async start(onSample: (sample: Sample) => void, onInputEnded: () => void, keepSound = false): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("This browser has no microphone API.");
    }

    this.stopped = false;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
      video: false,
    });
    if (this.stopped) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    this.stream = stream;
    const input = stream.getAudioTracks()[0];
    if (!input || input.readyState === "ended") throw new Error("Microphone input ended. Reconnect it and try again.");
    input.addEventListener("ended", () => {
      if (!this.stopped) onInputEnded();
    }, { once: true });

    if (keepSound) this.recording = recordStream(stream);

    const context = new AudioContext();
    this.context = context;
    if (context.state === "suspended") await context.resume();

    if (this.stopped) return;
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.05;
    source.connect(analyser);

    const time = new Float32Array(analyser.fftSize);
    const freq = new Float32Array(analyser.frequencyBinCount);
    const pitchFactor = pitchFactorFor(context.sampleRate);
    this.gate = createGate();
    this.startedAt = performance.now();
    this.lastAt = this.startedAt;

    let ticked = false;
    const tick = () => {
      // Ticks that waited behind a busy page arrive together and would all read the same sound.
      if (this.stopped || (ticked && performance.now() - this.lastAt < TICK_MS / 3)) return;
      ticked = true;
      analyser.getFloatTimeDomainData(time);
      analyser.getFloatFrequencyData(freq);
      const now = performance.now();
      const dt = now - this.lastAt;
      this.lastAt = now;
      const { sample, gate } = analyzeFrame({
        timeDomain: time,
        freqDb: freq,
        sampleRate: context.sampleRate,
        gate: this.gate,
        t: now - this.startedAt,
        dtMs: dt,
        pitchFactor,
      });
      this.gate = gate;
      onSample(sample);
    };

    if (this.stopped) {
      this.stop();
      return;
    }
    const startTimer = () => {
      if (!this.stopped && !this.timer) this.timer = window.setInterval(tick, TICK_MS);
    };
    if (!(await this.tickFromAudio(context, tick))) return startTimer();
    // An audio thread that never ticks must not cost the person their pass.
    window.setTimeout(() => {
      if (!ticked) startTimer();
    }, 1000);
  }

  private async tickFromAudio(context: AudioContext, tick: () => void): Promise<boolean> {
    if (!context.audioWorklet) return false;
    const url = URL.createObjectURL(new Blob([TICKER], { type: "text/javascript" }));
    try {
      await context.audioWorklet.addModule(url);
      if (this.stopped) return true;
      const ticker = new AudioWorkletNode(context, "cadence-ticker", { numberOfInputs: 0, outputChannelCount: [1] });
      ticker.port.onmessage = tick;
      // It plays silence. Without a destination the browser would not run it.
      ticker.connect(context.destination);
      return true;
    } catch {
      return false;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** The sound of this pass, once it is stopped. Null when it was not kept. */
  async sound(): Promise<Blob | null> {
    return this.recording ? this.recording.finish() : null;
  }

  stop(): void {
    this.stopped = true;
    // Before the tracks end, so the last word is in it.
    void this.recording?.finish();
    window.clearInterval(this.timer);
    this.timer = 0;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    const context = this.context;
    this.context = null;
    if (context) void context.close();
    this.gate = createGate();
  }
}

export function micErrorMessage(error: unknown): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "The microphone only works on a secure page. Open the published app, or use localhost.";
  }
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "The microphone is blocked. Allow it for this site in the browser’s site settings, then start again.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No microphone was found. Check the system input, then start again.";
  }
  if (name === "NotReadableError") {
    return "Another app is using the microphone. Close it and try again.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "The microphone did not open. Check the browser permission and try again.";
}
