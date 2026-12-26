import { expect, test, type Page } from "@playwright/test";

/**
 * Passes with a real person as the microphone: 13 seconds of LibriSpeech reader
 * 5694, who reads evenly and pauses three times (openslr.org/12, CC BY 4.0).
 * Chromium plays the recording once per pass, then silence.
 */
const SPOKEN = 13_500;

const drill = (page: Page, name: string) =>
  page.getByRole("group", { name: "Drills" }).getByRole("button", { name }).click();
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const headline = (page: Page) => page.getByRole("heading", { level: 2 });
const stop = (page: Page) => button(page, "Stop and review").click();

type Said = { at: number; text: string; final: boolean }[];

/** A speech service that hears `said`, and settles after `finishMs` once stopped. */
async function speechService(page: Page, said: Said, finishMs: number | null, last?: string) {
  await page.addInitScript(({ said, finishMs, last }) => {
    class Recognizer {
      lang = "";
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror = null;
      timers: number[] = [];
      say(text: string, isFinal: boolean) {
        this.onresult?.({ resultIndex: 0, results: [{ isFinal, 0: { transcript: text } }] });
      }
      start() {
        this.timers = said.map(({ at, text, final }) => window.setTimeout(() => this.say(text, final), at));
      }
      stop() {
        if (finishMs == null) return;
        window.setTimeout(() => {
          if (last) this.say(last, true);
          this.onend?.();
        }, finishMs);
      }
      abort() {
        this.timers.forEach((timer) => window.clearTimeout(timer));
      }
    }
    Object.assign(window, { SpeechRecognition: Recognizer, webkitSpeechRecognition: Recognizer });
  }, { said, finishMs, last });
}

test("an even reader is told so, hears nothing wrong on the way, and gets it saved", async ({ page }) => {
  await page.goto("./");
  await drill(page, "Level");
  await button(page, "Start microphone").click();
  const line = page.locator(".dock [aria-live]");
  const caption = page.locator("aside");
  const seen = new Set<string>();
  const until = Date.now() + SPOKEN;
  while (Date.now() < until) {
    seen.add((await line.textContent()) ?? "");
    await page.waitForTimeout(150);
  }
  await expect(caption.getByText("Pauses", { exact: true })).toBeVisible();
  await stop(page);
  await expect(headline(page)).toHaveText("Your volume held steady from the first word to the last.");
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await page.getByText("Measurements and transcript").click();
  await expect.poll(async () => Number(await page.locator("details p").first().textContent())).toBeGreaterThan(80);
  const practice = [...seen].filter((text) => /your level there/.test(text));
  expect(practice.length, [...seen].join(" | ")).toBeLessThanOrEqual(1);
});

test("Unrush counts the pauses without a transcript", async ({ page }) => {
  await page.goto("./");
  await drill(page, "Unrush");
  await button(page, "Start microphone").click();
  await page.waitForTimeout(SPOKEN);
  await stop(page);
  await expect(headline(page)).toContainText(/I heard (two|three|four) pauses/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("cadence.sessions.v1") ?? "[]"));
  expect(saved[0]).toMatchObject({ drillId: "unrush", scoringVersion: 3, language: "en-US" });
  expect(saved[0].overall).toBeGreaterThan(80);
});

test("a pass goes on when the browser slows its timers, as it does behind another tab", async ({ page }) => {
  await page.addInitScript(() => {
    const every = window.setInterval.bind(window);
    window.setInterval = ((run: TimerHandler, ms = 0) => every(run, Math.max(1000, ms))) as typeof window.setInterval;
  });
  await page.goto("./");
  await drill(page, "Level");
  await button(page, "Start microphone").click();
  await page.waitForTimeout(8000);
  await stop(page);
  await expect(headline(page)).not.toContainText(/too little speech|stopped listening/i);
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await expect(page.getByText(/delivered no sound/)).toHaveCount(0);
});

test("a slow speech service costs no words, and the person need not wait for it", async ({ page }) => {
  await speechService(page, [
    { at: 3000, text: "we remained several months but soon", final: true },
    { at: 6000, text: "we were on the tramp again", final: false },
  ], null);
  await page.goto("./");
  await drill(page, "Level");
  await page.getByLabel("Transcribe my words").check();
  await button(page, "Start microphone").click();
  await page.waitForTimeout(7000);
  await stop(page);
  await expect(page.getByText("Writing down your last words…")).toBeVisible();
  await page.waitForTimeout(2000);
  await button(page, "Show my review now").click();
  await page.getByText("Measurements and transcript").click();
  await expect(page.getByText("we remained several months but soon we were on the tramp again")).toBeVisible();
  await expect(page.getByText(/interrupted/i)).toHaveCount(0);
  await expect(page.getByText(/words a minute, pauses included/)).toBeVisible();
});

test("last words that arrive after three seconds are in the review", async ({ page }) => {
  await speechService(page, [{ at: 3000, text: "we remained several months but soon we were", final: true }], 3000, "on the tramp again");
  await page.goto("./");
  await drill(page, "Level");
  await page.getByLabel("Transcribe my words").check();
  await button(page, "Start microphone").click();
  await page.waitForTimeout(6000);
  await stop(page);
  await page.getByText("Measurements and transcript").click();
  await expect(page.getByText("we remained several months but soon we were on the tramp again")).toBeVisible();
});

test("a Diction reading without its last word still gets a score", async ({ page }) => {
  await page.goto("./");
  await drill(page, "Diction");
  const script = (await page.locator(".reading").textContent()) ?? "";
  await speechService(page, [{ at: 4000, text: script.split(" ").slice(0, -1).join(" "), final: true }], 100);
  await page.reload();
  await drill(page, "Diction");
  await button(page, "Turn on transcription and start").click();
  await page.waitForTimeout(6000);
  await stop(page);
  await page.getByText("Measurements and transcript").click();
  await expect(page.getByText(/First difference near “hear”/).first()).toBeVisible();
  await expect.poll(async () => Number(await page.locator("details p").first().textContent())).toBeGreaterThan(50);
});

test("Warmth hands Hindi words back with a question, and keeps it through the next try", async ({ page }) => {
  await speechService(page, [{ at: 3000, text: "मुझे खेद है कि आप अकेले थे", final: true }], 100);
  await page.goto("./");
  await drill(page, "Warmth");
  await page.getByLabel("Language").selectOption("hi-IN");
  await expect(page.locator(".dock")).toContainText("sends the audio to Google");
  await button(page, "Turn on transcription and start").click();
  await page.waitForTimeout(5500);
  await stop(page);
  await expect(headline(page)).toContainText("You began with “मुझे खेद है कि आप अकेले थे”.");
  await expect(page.getByText("What was heard")).toBeVisible();

  await button(page, "Practice Warmth again").click();
  const note = page.locator("article p", { hasText: "Last time:" });
  await expect(note).toContainText("मुझे खेद है");
  await button(page, "Start microphone").click();
  await page.waitForTimeout(4000);
  await expect(note).toContainText("मुझे खेद है");
  await stop(page);
});

for (const name of ["Diction", "Warmth"]) {
  test(`${name} without transcription still ends with a note`, async ({ page }) => {
    await page.goto("./");
    await drill(page, name);
    await button(page, "Start without it").click();
    await page.waitForTimeout(8000);
    await stop(page);
    await expect(headline(page)).toHaveText(
      name === "Warmth" ? /what would you hear\?$/ : /volume held steady|your voice/i,
    );
    await expect(page.getByText("Saved in this browser")).toBeVisible();
  });
}

test("a browser that cannot transcribe says so before the start", async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ["SpeechRecognition", "webkitSpeechRecognition"]) Reflect.deleteProperty(window, name);
  });
  await page.goto("./");
  await drill(page, "Diction");
  await expect(page.getByText("This browser cannot write down your words.")).toBeVisible();
  await expect(button(page, "Start microphone")).toBeVisible();
  await expect(button(page, /Turn on transcription/)).toHaveCount(0);
});

test("a muted microphone is named within a few seconds and in the review", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  });
  await page.goto("./");
  await drill(page, "Level");
  await button(page, "Start microphone").click();
  await expect(page.getByText("I hear nothing from this microphone. Check that it is not muted.")).toBeVisible({ timeout: 5000 });
  await stop(page);
  await expect(headline(page)).toContainText("not muted");
});

test("a full browser says so and points to the export", async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "cadence.sessions.v1") throw new DOMException("full", "QuotaExceededError");
      write.call(this, key, value);
    };
  });
  await page.goto("./");
  await drill(page, "Level");
  await button(page, "Start microphone").click();
  await page.waitForTimeout(6000);
  await stop(page);
  await expect(page.getByText(/storage is full/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Export your passes" })).toHaveAttribute("href", /\/progress\/?$/);
});

test("a pass that reaches six minutes warns first and says why it ended", async ({ page }) => {
  await page.addInitScript(() => {
    // The clock can be moved forward; the microphone goes on as before.
    const now = performance.now.bind(performance);
    let ahead = 0;
    performance.now = () => now() + ahead;
    Object.assign(window, { skip: (ms: number) => { ahead += ms; } });
  });
  await page.goto("./");
  await drill(page, "Level");
  await button(page, "Start microphone").click();
  await page.waitForTimeout(6000);
  const skip = (ms: number) => page.evaluate((by) => (window as unknown as { skip: (ms: number) => void }).skip(by), ms);
  await skip(326_000);
  await expect(page.getByText(/Thirty seconds left/)).toBeVisible();
  await skip(30_000);
  await expect(page.getByText(/ended by itself at six minutes/)).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("start, stop, and the live line stay in reach, and nothing small to tap", async ({ page }) => {
    await page.goto("./");
    for (const name of ["Level", "Diction"]) {
      await drill(page, name);
      const start = button(page, name === "Level" ? "Start microphone" : "Turn on transcription and start");
      await expect(start).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByText(/Press Escape/)).toBeHidden();
    const small = await page.locator("main button, main select, nav a").evaluateAll((items) =>
      items.filter((item) => (item as HTMLElement).offsetParent && item.getBoundingClientRect().height < 43.5).map((item) => item.textContent),
    );
    expect(small).toEqual([]);

    await page.setViewportSize({ width: 320, height: 640 });
    await drill(page, "Diction");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const wide = await button(page, "Turn on transcription and start").evaluate((item) => item.scrollWidth > item.clientWidth);
    expect(wide).toBe(false);
    await page.setViewportSize({ width: 390, height: 844 });

    await drill(page, "Level");
    await button(page, "Start microphone").click();
    await expect(page.locator(".reading")).toBeInViewport({ ratio: 1 });
    await page.mouse.wheel(0, 3000);
    await expect(button(page, "Stop and review")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".dock [aria-live]")).toBeInViewport({ ratio: 1 });
    // The last control on the page is not left under the bar.
    const pin = button(page, "Set this as my level");
    await pin.focus();
    const [bar, box] = await Promise.all([page.locator(".dock").boundingBox(), pin.boundingBox()]);
    expect(box!.y + box!.height).toBeLessThanOrEqual(bar!.y);
    await stop(page);
  });
});
