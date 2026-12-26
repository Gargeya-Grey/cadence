import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * One interview question, two takes, with LibriSpeech reader 5694 as the
 * microphone. The first take is made to sink by 14 dB on its way into the page.
 * The second is the reader as recorded.
 */
const SPOKEN = 13_500;
const QUESTION = "Tell me about a time you failed.";
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });

async function sinkOnTake(page: Page, sinking: number) {
  await page.addInitScript((sinking) => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let take = 0;
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      const stream = await open(wanted);
      take += 1;
      if (take !== sinking) return stream;
      const context = new AudioContext();
      const gain = context.createGain();
      const out = context.createMediaStreamDestination();
      gain.gain.setValueAtTime(1, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.2, context.currentTime + 13);
      context.createMediaStreamSource(stream).connect(gain).connect(out);
      // The app closes this microphone. Close the real one with it, so the recording starts again next time.
      const [track] = out.stream.getAudioTracks();
      const stop = track.stop.bind(track);
      track.stop = () => { stop(); stream.getTracks().forEach((source) => source.stop()); };
      return out.stream;
    };
  }, sinking);
}

async function speak(page: Page, ms = SPOKEN) {
  await button(page, "Start microphone").click();
  await expect(button(page, "Stop and review")).toBeVisible();
  await page.waitForTimeout(ms);
  await button(page, "Stop and review").click();
}

/** What a player really holds: its length, and how much louder it starts than it ends. */
const soundOf = (page: Page, index: number) =>
  page.locator("audio").nth(index).evaluate(async (audio: HTMLAudioElement) => {
    const data = await (await fetch(audio.src)).arrayBuffer();
    const sound = await new AudioContext().decodeAudioData(data);
    const wave = sound.getChannelData(0);
    const loud = (from: number, to: number) => {
      const part = wave.slice(Math.floor(from * sound.sampleRate), Math.floor(to * sound.sampleRate));
      return 10 * Math.log10(part.reduce((sum, value) => sum + value * value, 0) / part.length + 1e-12);
    };
    return { seconds: sound.duration, start: loud(1, 5), end: loud(8, 12) };
  });

async function audit(page: Page, state: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.help}`), state).toEqual([]);
}

test("a person brings a question, hears both takes, and can say the second was better", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const sent: string[] = [];
  page.on("request", (request) => { 
    const url = new URL(request.url());
    const elsewhere = url.protocol.startsWith("http") && url.origin !== new URL(baseURL!).origin;
    if (!["GET", "HEAD"].includes(request.method()) || elsewhere) sent.push(request.url());
  });
  await sinkOnTake(page, 1);
  await page.goto("./");
  await page.getByRole("textbox").fill(QUESTION);
  await page.getByLabel("Target time").selectOption("0:30");
  await speak(page);

  await expect(page.getByRole("heading", { name: "What do you expect to hear?" })).toBeFocused();
  await expect(page.getByText(/ended quieter/)).toHaveCount(0);
  await audit(page, "expecting");
  await button(page, "Clear and steady").click();
  await expect(button(page, "Pause take 1")).toBeVisible();
  const first = await soundOf(page, 0);
  expect(first.seconds).toBeGreaterThan(12);
  expect(first.start - first.end).toBeGreaterThan(6);
  // Leaving stops the voice, and coming back does not start it again.
  await page.getByRole("link", { name: "Method" }).click();
  await page.getByRole("link", { name: "Practice" }).click();
  await expect(button(page, "Play take 1")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(button(page, "Play take 1")).toBeVisible();
  await button(page, "Show my note").click();
  const note = page.getByRole("heading", { level: 2 });
  await expect(note).toContainText("ended quieter than it began");
  await expect(page.getByText("You expected: clear and steady.")).toBeVisible();
  await expect(page.getByText(/You spoke for 0:1\d\. You aimed for 0:30\./)).toBeVisible();

  // Going to another page of the app does not cost the take.
  await page.getByRole("link", { name: "Progress" }).click();
  await expect(page.getByText(QUESTION)).toBeVisible();
  await page.getByRole("link", { name: "Practice" }).click();
  await expect(button(page, "Play take 1")).toBeVisible();

  await button(page, "Say it again").click();
  await expect(page.locator(".reading")).toHaveText(QUESTION);
  await expect(page.locator("article:visible")).toContainText("Bring the last sentence up");
  await speak(page);

  await expect(page.getByRole("heading", { name: "Which take would you keep?" })).toBeFocused();
  await expect(page.getByText(/Cadence heard/)).toHaveCount(0);
  const second = await soundOf(page, 1);
  expect(second.start - second.end).toBeLessThan(4);
  await button(page, "Play take 1").click();
  await button(page, "Play take 2").click();
  await expect(button(page, "Pause take 2")).toBeVisible();
  await expect(button(page, "Play take 1")).toBeVisible();
  await page.getByRole("button", { name: "Take 2", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Cadence heard it too." })).toContainText("Take 2 was steadier.");
  await audit(page, "chosen");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("cadence.sessions.v1") ?? "[]"));
  expect(saved.map((pass: { ownWords: string }) => pass.ownWords)).toEqual([QUESTION, QUESTION]);
  expect(sent).toEqual([]);

  await page.reload();
  await expect(page.getByRole("textbox")).toHaveValue("");
  await expect(page.locator("audio")).toHaveCount(0);
});

test("the same voice twice is not called better", async ({ page }) => {
  test.setTimeout(90_000);
  await sinkOnTake(page, 0);
  await page.goto("./");
  await page.getByRole("textbox").fill(QUESTION);
  await speak(page);
  await button(page, "Skip to my note").click();
  await button(page, "Say it again").click();
  await speak(page);
  await page.getByRole("button", { name: "No difference" }).click();
  await expect(page.getByText(/steadier|heard it too/)).toHaveCount(0);

  await button(page, "New words").click();
  await expect(page.getByRole("textbox")).toHaveValue("");
  await expect(page.getByRole("textbox")).toBeFocused();
});

test("words typed before the page's code arrives are kept", async ({ page }) => {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => { arrive = resolve; });
  await page.route(/\.js/, async (route) => { await arrived; await route.continue(); });
  await page.goto("./", { waitUntil: "commit" });
  await page.getByRole("textbox").click();
  await page.keyboard.type(QUESTION);
  await expect(button(page, "Start microphone")).toBeDisabled();
  arrive();
  await expect(button(page, "Start microphone")).toBeEnabled();
  await expect(page.getByRole("textbox")).toHaveValue(QUESTION);
  await button(page, "Start microphone").click();
  await expect(page.locator(".reading")).toHaveText(QUESTION);
});

test("leaving in the middle of a take closes the microphone", async ({ page }) => {
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (wanted) => Object.assign(window, { heard: await open(wanted) }).heard;
  });
  await page.goto("./");
  await page.getByRole("textbox").fill(QUESTION);
  await button(page, "Start microphone").click();
  await expect(button(page, "Stop and review")).toBeVisible();
  await page.waitForTimeout(1000);
  const state = () => page.evaluate(() => (window as unknown as { heard: MediaStream }).heard.getTracks()[0].readyState);
  expect(await state()).toBe("live");
  await page.getByRole("link", { name: "Method" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What the room is actually hearing.");
  expect(await state()).toBe("ended");
  await page.getByRole("link", { name: "Practice" }).click();
  await expect(page.getByText("The previous pass ended when you left the practice room.")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveValue(QUESTION);
});

test("an empty box asks for words and leaves the microphone closed", async ({ page }) => {
  await page.goto("./");
  await button(page, "Start microphone").click();
  await expect(page.getByText("Type the question or paste your script first.")).toBeVisible();
  await expect(page.getByRole("textbox")).toBeFocused();
  await expect(button(page, "Stop and review")).toHaveCount(0);
});

test("a try that is too short keeps the first take and its note", async ({ page }) => {
  test.setTimeout(90_000);
  await sinkOnTake(page, 1);
  await page.goto("./");
  await page.getByRole("textbox").fill(QUESTION);
  await speak(page);
  await button(page, "Skip to my note").click();
  await button(page, "Say it again").click();
  await speak(page, 1200);
  await expect(page.getByRole("heading", { level: 2 })).toContainText("Too little speech");
  await button(page, "Say it again").click();
  await expect(page.locator("article:visible")).toContainText("Bring the last sentence up");
});

test("a lost microphone is named before anything is asked, and its take plays", async ({ page }) => {
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      const stream = await open(wanted);
      Object.assign(window, { unplug: () => {
        const [track] = stream.getAudioTracks();
        track.stop();
        track.dispatchEvent(new Event("ended"));
      } });
      return stream;
    };
  });
  await page.goto("./");
  await page.getByRole("textbox").fill(QUESTION);
  await button(page, "Start microphone").click();
  await page.waitForTimeout(8000);
  await page.evaluate(() => (window as unknown as { unplug: () => void }).unplug());
  await expect(page.getByRole("heading", { name: "What do you expect to hear?" })).toBeVisible();
  await expect(page.getByText("Microphone input ended.")).toHaveCount(1);
  await button(page, "Too fast").click();
  expect((await soundOf(page, 0)).seconds).toBeGreaterThan(6);
});

test("a recorder that fails costs the playback and not the pass", async ({ page }) => {
  await page.addInitScript(() => { MediaRecorder.prototype.stop = () => { throw new DOMException("gone", "InvalidStateError"); }; });
  await page.goto("./");
  await page.getByRole("textbox").fill(QUESTION);
  await speak(page, 8000);
  await expect(page.getByText("Saved in this browser")).toBeVisible();
});

test("a browser that cannot record still gives the note", async ({ page }) => {
  await page.addInitScript(() => { Reflect.deleteProperty(window, "MediaRecorder"); });
  await page.goto("./");
  await page.getByRole("textbox").fill(QUESTION);
  await speak(page, 8000);
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await expect(page.getByText("This browser could not play back take 1.")).toBeVisible();
});
