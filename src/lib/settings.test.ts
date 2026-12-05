import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  DEFAULT_LANGUAGE,
  getLanguage,
  getServerLanguageSnapshot,
  languageSupportsWording,
  setLanguage,
  subscribeLanguage,
} from "./settings";

describe("transcription language settings", () => {
  let raw: string | null;
  const key = "cadence.language.v1";
  let failWrite = false;
  const storage = {
    getItem: (name: string) => (name === key ? raw : null),
    setItem: (name: string, value: string) => {
      assert.equal(name, key);
      if (failWrite) throw new DOMException("Storage is blocked", "SecurityError");
      raw = value;
    },
    removeItem: (name: string) => {
      assert.equal(name, key);
      raw = null;
    },
  };

  beforeEach(() => {
    raw = null;
    failWrite = false;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { localStorage: storage, addEventListener() {}, removeEventListener() {} },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  it("falls back to the default when nothing valid is stored", () => {
    assert.equal(getLanguage(), DEFAULT_LANGUAGE);
    raw = "not-a-language";
    assert.equal(getLanguage(), DEFAULT_LANGUAGE);
  });

  it("reads back a supported language and ignores unsupported ones", () => {
    setLanguage("fr-FR");
    assert.equal(getLanguage(), "fr-FR");
    assert.equal(raw, "fr-FR");
    setLanguage("kl-GL");
    assert.equal(getLanguage(), "fr-FR", "an unsupported code must not overwrite a good one");
  });

  it("only offers wording feedback for English", () => {
    assert.equal(languageSupportsWording("en-US"), true);
    assert.equal(languageSupportsWording("en-GB"), true);
    assert.equal(languageSupportsWording("hi-IN"), false);
  });

  it("notifies subscribers when the language changes and on cross-tab storage events", () => {
    let calls = 0;
    const win = globalThis.window as unknown as {
      addEventListener: (_: string, fn: (event: StorageEvent) => void) => void;
      removeEventListener: () => void;
    };
    const handlers: ((event: StorageEvent) => void)[] = [];
    win.addEventListener = (_name, fn) => {
      handlers.push(fn);
    };
    const unsubscribe = subscribeLanguage(() => {
      calls += 1;
    });
    setLanguage("de-DE");
    assert.equal(calls, 1);
    handlers[0]({ key } as StorageEvent);
    assert.equal(calls, 2);
    handlers[0]({ key: "other.key" } as StorageEvent);
    assert.equal(calls, 2, "an unrelated storage key must not notify");
    unsubscribe();
    setLanguage("es-ES");
    assert.equal(calls, 2, "no notification after unsubscribe");
  });

  it("serves the default on the server where storage is unavailable", () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "window");
    Reflect.deleteProperty(globalThis, "window");
    assert.equal(getServerLanguageSnapshot(), DEFAULT_LANGUAGE);
    assert.equal(getLanguage(), DEFAULT_LANGUAGE);
    if (original) Object.defineProperty(globalThis, "window", original);
  });

  it("keeps the chosen language in memory when the write is blocked", () => {
    failWrite = true;
    let notified = 0;
    const unsubscribe = subscribeLanguage(() => {
      notified += 1;
    });
    setLanguage("fr-FR");
    assert.equal(getLanguage(), "fr-FR", "the in-memory choice survives a blocked write");
    assert.equal(raw, null, "nothing was written to storage");
    assert.equal(notified, 1, "subscribers still hear the change");
    unsubscribe();
  });
});
