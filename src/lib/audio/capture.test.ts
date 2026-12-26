import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { VoiceEngine } from "./engine";
import { startRecognition } from "./recognition";

test("canceling before permission resolves releases the late stream", async (t) => {
  const stopTrack = mock.fn();
  let grant!: (stream: MediaStream) => void;
  const request = new Promise<MediaStream>((resolve) => { grant = resolve; });
  const originals = (["navigator", "window"] as const).map(
    (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  );
  // Node 20 has no global navigator, so there is nothing there to mock.
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { mediaDevices: { getUserMedia: () => request } },
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: { clearInterval } });
  t.after(() => {
    for (const [name, original] of originals) {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    }
  });
  const engine = new VoiceEngine();
  const onSample = mock.fn();
  const opening = engine.start(onSample, assert.fail);
  engine.stop();
  grant({ getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream);
  await opening;
  assert.equal(stopTrack.mock.callCount(), 1);
  assert.equal(onSample.mock.callCount(), 0);
});

test("late recognition events cannot publish into another pass", (t) => {
  class Recognizer {
    static current: Recognizer;
    onresult?: (event: unknown) => void;
    onerror?: (event: unknown) => void;
    constructor() { Recognizer.current = this; }
    start() {}
    abort() {}
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { SpeechRecognition: Recognizer, clearTimeout } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const onFinal = mock.fn(), onInterim = mock.fn(), onStatus = mock.fn();
  const handle = startRecognition({ onFinal, onInterim, onStatus });
  assert.ok(handle);
  handle.stop();
  Recognizer.current.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "late" } }] });
  Recognizer.current.onerror?.({ error: "network" });
  assert.equal(onFinal.mock.callCount(), 0);
  assert.equal(onInterim.mock.callCount(), 0);
  assert.equal(onStatus.mock.callCount(), 0);
});

test("finishing accepts the final words before completing the review", (t) => {
  class Recognizer {
    onend?: () => void;
    onresult?: (event: unknown) => void;
    start() {}
    stop() {
      this.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "last sentence" } }] });
      this.onend?.();
    }
    abort() {}
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { SpeechRecognition: Recognizer, setTimeout, clearTimeout } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const events: string[] = [];
  const handle = startRecognition({ onFinal: text => events.push(text.trim()), onInterim() {}, onStatus() {} });
  assert.ok(handle);
  handle.finish(() => events.push("review"));
  assert.deepEqual(events, ["last sentence", "review"]);
});

test("hands the chosen language to the recognizer", (t) => {
  class Recognizer {
    static current: Recognizer;
    lang = "";
    continuous = false;
    interimResults = false;
    onresult: null = null;
    onerror: null = null;
    onend: null = null;
    constructor() { Recognizer.current = this; }
    start() {}
    stop() {}
    abort() {}
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { SpeechRecognition: Recognizer, setTimeout, clearTimeout } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const handle = startRecognition({ onFinal() {}, onInterim() {}, onStatus() {} }, "fr-FR");
  assert.ok(handle);
  assert.equal(Recognizer.current.lang, "fr-FR");
  handle.stop();
});
