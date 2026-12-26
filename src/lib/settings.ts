export type LanguageOption = {
  /** BCP-47 tag handed to the browser speech recognizer. */
  code: string;
  label: string;
  /**
   * Whether Cadence's wording feedback (fillers, script match, pace targets) is built
   * for this language. It is not: those heuristics are English phrase lists, so
   * a non-English transcript would be scored against English patterns and read
   * as misleading. Acoustic meters and word pace still work for any language the
   * recognizer supports.
   */
  wordingFeedback: boolean;
};

export const LANGUAGES: LanguageOption[] = [
  { code: "en-US", label: "English (US)", wordingFeedback: true },
  { code: "en-GB", label: "English (UK)", wordingFeedback: true },
  { code: "es-ES", label: "Español", wordingFeedback: false },
  { code: "fr-FR", label: "Français", wordingFeedback: false },
  { code: "de-DE", label: "Deutsch", wordingFeedback: false },
  { code: "pt-BR", label: "Português (Brasil)", wordingFeedback: false },
  { code: "hi-IN", label: "हिन्दी", wordingFeedback: false },
];

export const DEFAULT_LANGUAGE = "en-US";
const KEY = "cadence.language.v1";
const listeners = new Set<() => void>();
// The in-memory choice. setLanguage writes it first so the pick survives a
// blocked localStorage write, and a cross-tab storage change clears it so
// another tab's edit is picked up on the next read.
let current: string | null = null;

function isSupported(code: string | null): code is string {
  return code != null && LANGUAGES.some((language) => language.code === code);
}

/** Reads the saved transcription language. Safe to call before mount or on the server. */
export function getLanguage(): string {
  if (typeof window === "undefined") return DEFAULT_LANGUAGE;
  if (current != null) return current;
  try {
    const stored = window.localStorage.getItem(KEY);
    current = isSupported(stored) ? stored : DEFAULT_LANGUAGE;
  } catch {
    current = DEFAULT_LANGUAGE;
  }
  return current;
}

export function setLanguage(code: string): void {
  if (!isSupported(code)) return;
  // Remember the choice before touching storage so it survives a blocked write.
  current = code;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, code);
  } catch {
    // Storage is blocked; `current` still holds the pick and getLanguage()
    // returns it, so the selector does not snap back to the default.
  }
  for (const listener of listeners) listener();
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === KEY) {
      // Another tab changed it; drop the cache so the next read reflects storage.
      current = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Client snapshot for useSyncExternalStore. */
export function getLanguageSnapshot(): string {
  return getLanguage();
}

/** Server snapshot: the default, since storage is not available during SSR. */
export function getServerLanguageSnapshot(): string {
  return DEFAULT_LANGUAGE;
}

export function languageSupportsWording(code: string): boolean {
  return LANGUAGES.find((language) => language.code === code)?.wordingFeedback ?? false;
}
