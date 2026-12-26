import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("the practice room renders with every drill", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "What do you need to say?" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your script, or the question you expect" })).toBeVisible();
  const drills = page.getByRole("group", { name: "Drills" });
  for (const name of ["Level", "Unrush", "Diction", "Warmth", "Open"]) {
    await expect(drills.getByRole("button", { name })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Start microphone" })).toBeVisible();
  await drills.getByRole("button", { name: "Level" }).click();
  await expect(page.getByRole("heading", { name: "Practice one speaking skill at a time." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Watch the Level example" })).toBeVisible();
});

test("navigates between Practice, Progress, and Method", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("link", { name: "Progress" }).click();
  await expect(page.getByRole("heading", { name: "Practice history" })).toBeVisible();
  await page.getByRole("link", { name: "Method" }).click();
  await expect(
    page.getByRole("heading", { name: "What the room is actually hearing." }),
  ).toBeVisible();
  await expect(page.locator('nav [aria-current="page"]')).toHaveText("Method");
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.getByRole("link", { name: "Practice" }).evaluate((link: HTMLElement) => link.click());
  await expect(page.getByRole("heading", { name: "What do you need to say?" })).toBeVisible();
  await expect(page.locator('nav [aria-current="page"]')).toHaveText("Practice");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("the Level example plays through to a review without a microphone", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Level", exact: true }).click();
  await page.getByRole("button", { name: "Watch the Level example" }).click();
  // The example is a ~12s synthetic playback; the review replaces the room.
  await expect(page.getByRole("button", { name: /Practice Level again/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("not your voice, and not saved")).toBeVisible();
  // The example has one mistake in it, and the note has to name it.
  await expect(page.getByRole("heading", { level: 2 })).toContainText("ended quieter than it began");
  await expect(page.getByRole("button", { name: /Practice Level again/ })).toBeVisible();
  await expect(page.getByText("Measurements and transcript")).toBeVisible();

  // The review is the most text- and control-dense state; audit it too.
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious" || v.impact === "moderate",
  );
  expect(
    blocking.map((v) => `${v.id} (${v.impact}): ${v.help}`),
    "Accessibility violations on the review",
  ).toEqual([]);
});

test("a saved session shows on Progress with an export", async ({ page }) => {
  await page.addInitScript(() => {
    const session = {
      id: "seed-1",
      drillId: "level",
      createdAt: "2026-12-01T10:00:00.000Z",
      durationMs: 9000,
      overall: 82,
      headline: "Hold the level through the last word.",
      transcript: "",
      dimensions: [{ id: "loudness", label: "Loudness", score: 82 }],
      scoringVersion: 2,
    };
    window.localStorage.setItem("cadence.sessions.v1", JSON.stringify([session]));
  });
  await page.goto("./progress");
  await expect(page.getByRole("heading", { name: "Practice history" })).toBeVisible();
  await expect(page.getByText("Hold the level through the last word.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Export as JSON" })).toBeVisible();
});

test("an unknown route shows the not-found page", async ({ page }) => {
  await page.goto("./not-a-real-page");
  await expect(page.getByRole("heading", { name: "That page is not here." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to practice" })).toBeVisible();
});
